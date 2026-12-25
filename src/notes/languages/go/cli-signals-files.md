# 第 12 章　命令列、訊號與檔案

## 12.1 旗標

`go.mod`：

```text
module example.com/flagdemo

go 1.27.0
```

`main.go`：

```go
package main

import (
	"flag"
	"fmt"
	"time"
)

func main() {
	port := flag.Int("port", 8080, "監聽的埠號")
	verbose := flag.Bool("v", false, "顯示詳細訊息")
	timeout := flag.Duration("timeout", 5*time.Second, "逾時時間")
	flag.Parse() // 沒有呼叫的話，永遠是預設值

	fmt.Println(*port, *verbose, *timeout, flag.Args())
}
```

執行 `go run . -port 9000 -v -timeout 1m30s a.txt b.txt` 的輸出：

```text
9000 true 1m30s [a.txt b.txt]
```

⚠️ 布林旗標要指定值時必須寫 `-v=false`，寫成 `-v false` 會把 `false` 當成一般引數。子命令很多的工具可考慮 `github.com/spf13/cobra`。

## 12.2 訊號與優雅結束

```go
package main

import (
	"context"
	"fmt"
	"os"
	"os/signal"
	"syscall"
	"time"
)

func main() {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	go func() { // 示範用：模擬使用者按下 Ctrl+C
		time.Sleep(100 * time.Millisecond)
		p, _ := os.FindProcess(os.Getpid())
		_ = p.Signal(os.Interrupt)
	}()

	fmt.Println("執行中...")
	<-ctx.Done() // 等待訊號
	fmt.Println("收到訊號，清理資源後結束")
}
```

輸出：

```text
執行中...
收到訊號，清理資源後結束
```

`signal.NotifyContext`（Go 1.16）比原書用的 `signal.Notify` 加通道更簡潔，而且能把取消動作一路傳給資料庫與 HTTP 呼叫。容器平台（Docker、Kubernetes）停止服務時送的是 `SIGTERM`，所以一定要處理它。上例的自我送訊號只適用於 Linux／macOS，Windows 上請直接按 Ctrl+C 測試。

## 12.3 讀寫檔案

```go
package main

import (
	"bufio"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
)

func appendLine(path, line string) (err error) {
	f, err := os.OpenFile(path, os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0o644)
	if err != nil {
		return err
	}
	defer func() { err = errors.Join(err, f.Close()) }() // 寫入時要檢查 Close 的錯誤
	_, err = fmt.Fprintln(f, line)
	return err
}

func main() {
	dir, err := os.MkdirTemp("", "demo")
	if err != nil {
		panic(err)
	}
	defer os.RemoveAll(dir)
	path := filepath.Join(dir, "log.txt") // 不要自己用 + 串路徑

	if _, err := os.Stat(path); errors.Is(err, fs.ErrNotExist) {
		fmt.Println("檔案不存在")
	}
	if err := os.WriteFile(path, []byte("第一行\n"), 0o600); err != nil { // 會覆蓋舊內容
		panic(err)
	}
	if err := appendLine(path, "第二行"); err != nil {
		panic(err)
	}

	data, _ := os.ReadFile(path) // 小檔案：一次讀完
	fmt.Printf("%d 位元組\n", len(data))

	f, err := os.Open(path) // 大檔案：逐行讀
	if err != nil {
		panic(err)
	}
	defer f.Close()
	sc := bufio.NewScanner(f)
	for sc.Scan() {
		fmt.Println(sc.Text())
	}
	if err := sc.Err(); err != nil {
		panic(err)
	}
}
```

輸出：

```text
檔案不存在
20 位元組
第一行
第二行
```

| 權限 | 意義 |
| --- | --- |
| `0o600` | 只有擁有者可讀寫（放機密資料） |
| `0o644` | 擁有者可讀寫，其他人唯讀 |
| `0o755` | 執行檔、目錄常用 |

- 三個數字依序是擁有者、群組、其他人，每個數字是 r(4) + w(2) + x(1) 的總和。實際權限還會被系統的 umask 遮掉一部分。Windows 只支援唯讀與否。
- 📕 原書的權限表把執行權限的符號寫成 `e`，正確是 `x`；並把檔案擁有人說成「也稱為 root user」，其實擁有者和 root 是兩回事。
- 📕 `io/ioutil` 套件已淘汰，改用 `os.ReadFile`、`os.WriteFile`、`io.ReadAll`、`os.ReadDir`。
- 大量的小筆寫入要包一層 `bufio.NewWriter(f)`，減少系統呼叫（22.5 節實測快約 100 倍）。⚠️ 結束前一定要 `Flush()` 並檢查錯誤，否則最後一段資料不會寫出。
- ⚠️ 檔名來自使用者輸入時，`filepath.Join` **擋不住** `../`。🆕 1.24 的 `os.Root` 可以把存取限制在指定目錄內：

```go
package main

import (
	"fmt"
	"os"
)

func main() {
	dir, _ := os.MkdirTemp("", "root")
	defer os.RemoveAll(dir)

	root, err := os.OpenRoot(dir)
	if err != nil {
		panic(err)
	}
	defer root.Close()

	_, err = root.Open("../../etc/passwd")
	fmt.Println(err)
}
```

輸出：

```text
openat ../../etc/passwd: path escapes from parent
```

## 12.4 CSV 與內嵌檔案

```go
package main

import (
	"encoding/csv"
	"errors"
	"fmt"
	"io"
	"os"
	"strings"
)

func main() {
	r := csv.NewReader(strings.NewReader("id,name\n1,\"Lee, Amy\"\n2,Bob\n"))
	for {
		row, err := r.Read()
		if errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			panic(err)
		}
		fmt.Printf("%q\n", row)
	}

	w := csv.NewWriter(os.Stdout)
	_ = w.Write([]string{"3", "含,逗號"})
	w.Flush() // ⚠️ 忘記 Flush 就不會寫出
	fmt.Println(w.Error())
}
```

輸出：

```text
["id" "name"]
["1" "Lee, Amy"]
["2" "Bob"]
3,"含,逗號"
<nil>
```

`//go:embed`（Go 1.16）能把檔案編進執行檔，適合放 SQL、模板、靜態網頁，部署時只需要一個檔案：

```go
//go:embed templates/*.html
var templates embed.FS
```

## 自我檢測

1. 為什麼寫檔時要檢查 `Close()` 的錯誤，讀檔時通常不用？
2. `os.O_APPEND|os.O_CREATE|os.O_WRONLY` 代表什麼？
