# 第 5 章　函式

## 5.1 多重傳回值、具名傳回值、不定參數

```go
package main

import (
	"errors"
	"fmt"
)

func divide(a, b int) (int, error) { // 慣例：error 放最後一個
	if b == 0 {
		return 0, errors.New("除數不可為 0")
	}
	return a / b, nil
}

func sum(base int, nums ...int) int { // nums 在函式內是 []int
	for _, n := range nums {
		base += n
	}
	return base
}

func main() {
	q, err := divide(7, 2)
	fmt.Println(q, err)
	_, err = divide(1, 0)
	fmt.Println(err)

	values := []int{1, 2, 3}
	fmt.Println(sum(0), sum(10, 1, 2), sum(10, values...))
}
```

輸出：

```text
3 <nil>
除數不可為 0
0 13 16
```

- Go 沒有函式多載、沒有預設參數。選項很多時，傳入設定結構，或用 5.2 節的函式選項模式。
- 具名傳回值搭配空的 `return`（naked return）可讀性差，只適合很短的函式。具名傳回值真正有用的場合，是讓 `defer` 能修改傳回值（見 5.3）。

## 5.2 函式是一等公民：閉包與函式選項模式

```go
package main

import (
	"fmt"
	"time"
)

func counter() func() int {
	n := 0
	return func() int { n++; return n } // 閉包保留了 n
}

type Server struct {
	addr    string
	timeout time.Duration
}

type Option func(*Server) // 自訂函式型別

func WithTimeout(d time.Duration) Option {
	return func(s *Server) { s.timeout = d }
}

func NewServer(addr string, opts ...Option) *Server {
	s := &Server{addr: addr, timeout: 30 * time.Second} // 預設值
	for _, opt := range opts {
		opt(s)
	}
	return s
}

func main() {
	next := counter()
	next()
	fmt.Println(next(), counter()()) // 每次呼叫 counter 都是獨立的 n

	fmt.Println(*NewServer(":80"))
	fmt.Println(*NewServer(":80", WithTimeout(5*time.Second)))
}
```

輸出：

```text
2 1
{:80 30000000000}
{:80 5000000000}
```

☕ 函式選項模式的用途等同 Java 的 Builder，在 Go 的函式庫（例如 gRPC）中很常見。

## 5.3 defer

```go
package main

import (
	"errors"
	"fmt"
)

func order() {
	for i := range 3 {
		defer fmt.Print(i, " ") // 後進先出
	}
}

func argsEvaluatedNow() {
	x := 1
	defer fmt.Println("引數當下就求值：", x)
	defer func() { fmt.Println("閉包看到最新的值：", x) }()
	x = 2
}

func save() (err error) { // 具名傳回值，讓 defer 能補上 Close 的錯誤
	closeFile := func() error { return errors.New("關閉失敗") }
	defer func() { err = errors.Join(err, closeFile()) }()
	return nil
}

func main() {
	order()
	fmt.Println()
	argsEvaluatedNow()
	fmt.Println("save：", save())
}
```

輸出：

```text
2 1 0 
閉包看到最新的值： 2
引數當下就求值： 1
save： 關閉失敗
```

- `defer` 在**函式結束時**執行，不是區塊結束時。⚠️ 在迴圈裡 `defer f.Close()` 會累積到函式結束才關檔，請把迴圈內容抽成函式。
- 取得資源並確認沒有錯誤後，馬上寫 `defer` 釋放。
- `os.Exit` 和 `log.Fatal` 會**跳過所有 defer**。
- ⚠️ 引數當下求值的規則也會影響效能：`defer pool.Put(buf)` 之後若 `append` 讓 `buf` 換了底層陣列，放回去的仍是舊的那個，等於沒有重用（見 22.5 節）。

☕ `defer` 的用途等同 `try-with-resources` 或 `finally`。

## 自我檢測

1. `defer fmt.Println(time.Now())` 印出的是什麼時候的時間？
2. 三個 `defer` 依序寫下 A、B、C，執行順序為何？
3. 為什麼在處理一萬個檔案的迴圈裡直接 `defer f.Close()` 很危險？
