# 第 16 章　並行性運算

## 16.1 基本觀念

- **並行**（concurrency）是把工作拆成可獨立進行的結構；**平行**（parallelism）是同一時刻真的在多個核心上執行。
- goroutine 由 Go 執行環境排程到少量的作業系統執行緒上，初始堆疊只有幾 KB，開上萬個很正常。
- `main` 一結束，所有 goroutine 就跟著結束，不會等待。
- 📕 原書說「Goroutine 程序不會共用記憶體」。事實上所有 goroutine **共用同一個位址空間**，所以才會有資料競爭。「藉由溝通來共享記憶體」是建議的設計方式，不是語言的限制。
- 🆕 1.25 起，在 Linux 容器中 `GOMAXPROCS` 預設會參考 cgroup 的 CPU 上限，不再一律等於主機的邏輯核心數，通常不需要再用 `automaxprocs` 這類套件。

☕ goroutine 類似 Java 21 的虛擬執行緒。沒有 `ThreadLocal`，請求範圍的資料用 `context` 明確傳遞。

## 16.2 WaitGroup 與 Mutex

```go
package main

import (
	"fmt"
	"sync"
	"sync/atomic"
)

type Counter struct {
	mu sync.Mutex // 慣例：鎖放在它所保護的欄位上方
	m  map[string]int
}

func (c *Counter) Inc(key string) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.m[key]++
}

func main() {
	var wg sync.WaitGroup
	var hits atomic.Int64 // 🆕 1.19：型別化的原子變數
	c := Counter{m: map[string]int{}}

	for range 100 {
		wg.Go(func() { // 🆕 1.25：自動處理 Add 與 Done
			c.Inc("a")
			hits.Add(1)
		})
	}
	wg.Wait()
	fmt.Println(c.m["a"], hits.Load())
}
```

輸出：

```text
100 100
```

Go 1.24 以前要自己寫 `wg.Add(1)`（⚠️ 必須在 `go` 之前）和 `defer wg.Done()`。

- ⚠️ 含有 `Mutex`、`WaitGroup` 的結構**不可複製**，請用指標傳遞，`go vet` 會檢查。
- 讀多寫少時可考慮 `sync.RWMutex`；只需執行一次的初始化用 `sync.OnceValue`（🆕 1.21）。
- 鎖住的範圍越小越好，不要在持有鎖時做網路或磁碟 I/O。

## 16.3 通道

```go
package main

import "fmt"

func main() {
	ch := make(chan int, 2) // 緩衝區大小 2
	ch <- 1
	ch <- 2
	close(ch) // 由傳送端關閉，表示不會再有資料

	for v := range ch { // 讀到關閉且清空為止
		fmt.Print(v, " ")
	}
	v, ok := <-ch // 從已關閉的通道讀取：立刻得到零值與 false
	fmt.Println(v, ok)
}
```

輸出：

```text
1 2 0 false
```

| 操作 | nil 通道 | 已關閉的通道 |
| --- | --- | --- |
| 傳送 | 永遠阻塞 | **panic** |
| 接收 | 永遠阻塞 | 先讀完緩衝區，之後立刻得到零值 |
| `close` | **panic** | **panic** |

- 無緩衝通道：傳送與接收雙方同時就緒才會完成，本身就是同步點。
- 有緩衝通道：緩衝區滿了才會阻塞傳送端。
- 通道不一定要關閉。只有接收端需要知道「沒有資料了」（例如用 `range`）才要關。
- 單向通道讓函式的意圖更清楚，箭頭的位置表示資料流向：

| 型別 | 意義 |
| --- | --- |
| `<-chan int` | 只能**接收**（從通道讀出） |
| `chan<- int` | 只能**傳送**（寫入通道） |

📕 原書這一節的註解把兩者寫反了，請以上表為準（原書後面的範例程式則是正確的）。

## 16.4 工作池（worker pool）

```go
package main

import (
	"fmt"
	"sync"
)

func worker(jobs <-chan int, results chan<- int) {
	for n := range jobs { // jobs 關閉後自動結束
		results <- n * n
	}
}

func main() {
	jobs := make(chan int)
	results := make(chan int)

	var wg sync.WaitGroup
	for range 4 { // 固定 4 個 worker，控制並行數量
		wg.Go(func() { worker(jobs, results) })
	}

	go func() { // 產生工作
		defer close(jobs)
		for i := 1; i <= 100; i++ {
			jobs <- i
		}
	}()
	go func() { // 全部 worker 結束後，由「單一」協調者關閉 results
		wg.Wait()
		close(results)
	}()

	sum := 0
	for r := range results {
		sum += r
	}
	fmt.Println(sum)
}
```

輸出：

```text
338350
```

📕 原書練習 16.10 讓每個 worker 在結束時自己判斷「我是不是最後一個」並關閉通道，但判斷時沒有持有鎖。實測用 `-race` 執行會回報資料競爭，重複執行多次會出現 `panic: close of closed channel`。**由單一協調者負責關閉**，如上例，才是安全的做法。

⚠️ 每份工作要夠大，才值得交給另一個 goroutine。上例的 `n * n` 只是示範語法，實際上通道傳遞的成本遠高於乘法本身。實測比較見 22.6 節。

## 16.5 select 與 context

`select` 會等待多個通道操作，選擇其中一個就緒的執行；同時有多個就緒時隨機選擇。

```go
package main

import (
	"context"
	"errors"
	"fmt"
	"time"
)

var ErrShutdown = errors.New("系統關閉中")

func poll(ctx context.Context, every time.Duration) (int, error) {
	ticker := time.NewTicker(every)
	defer ticker.Stop()
	count := 0
	for {
		select {
		case <-ctx.Done(): // 取消或逾時
			return count, context.Cause(ctx)
		case <-ticker.C:
			count++
		}
	}
}

func main() {
	ctx, cancel := context.WithTimeout(context.Background(), 250*time.Millisecond)
	defer cancel() // 一定要呼叫，否則會占用資源到逾時為止
	n, err := poll(ctx, 100*time.Millisecond)
	fmt.Println(n, err)

	ctx2, cancel2 := context.WithCancelCause(context.Background()) // 🆕 1.20：可附上原因
	defer cancel2(nil)
	time.AfterFunc(10*time.Millisecond, func() { cancel2(ErrShutdown) })
	_, err = poll(ctx2, time.Hour)
	fmt.Println(err)
}
```

輸出：

```text
2 context deadline exceeded
系統關閉中
```

`context` 的使用規則：

1. 當作函式的**第一個參數**，命名為 `ctx`，不要存在結構裡。
2. 取消是**合作式**的：函式必須自己檢查 `ctx.Done()`，或把 `ctx` 傳給支援它的函式。`time.Sleep` 不會被打斷。
3. 不知道該傳什麼時用 `context.TODO()`，最上層用 `context.Background()`，不要傳 `nil`。
4. `context.WithValue` 只放請求範圍的資料（追蹤 ID、登入者），不要拿來傳一般參數。

📕 原書稱 context 為結構變數，它其實是**介面**。另外原書的 HTTP 逾時範例先 `Sleep` 3 秒才檢查 `ctx.Done()`，所以仍會等滿 3 秒；正確做法是像上例用 `select` 同時等待。

## 16.6 並行執行並收集錯誤

實務上很常用官方維護的擴充套件 `errgroup`：任一工作失敗就取消其餘工作，並傳回第一個錯誤。

`go.mod`：

```text
module example.com/eg

go 1.27.0
```

`main.go`：

```go
package main

import (
	"context"
	"fmt"
	"time"

	"golang.org/x/sync/errgroup"
)

func fetch(ctx context.Context, id int) (string, error) {
	if id == 3 {
		return "", fmt.Errorf("商品 %d 不存在", id)
	}
	select {
	case <-time.After(time.Duration(id) * 10 * time.Millisecond):
		return fmt.Sprint("商品", id), nil
	case <-ctx.Done():
		return "", ctx.Err()
	}
}

func fetchAll(ctx context.Context, ids []int) ([]string, error) {
	g, ctx := errgroup.WithContext(ctx)
	g.SetLimit(4) // 限制同時執行的數量
	out := make([]string, len(ids))
	for i, id := range ids {
		g.Go(func() error {
			s, err := fetch(ctx, id)
			out[i] = s // 各自寫入不同索引，不需要鎖
			return err
		})
	}
	if err := g.Wait(); err != nil {
		return nil, err
	}
	return out, nil
}

func main() {
	fmt.Println(fetchAll(context.Background(), []int{1, 2}))
	fmt.Println(fetchAll(context.Background(), []int{1, 2, 3}))
}
```

執行 `go mod tidy && go run .` 的輸出：

```text
[商品1 商品2] <nil>
[] 商品 3 不存在
```

## 16.7 常見問題與診斷

| 問題 | 說明與對策 |
| --- | --- |
| 資料競爭 | 兩個 goroutine 同時存取、至少一個寫入。用 `go test -race` 偵測 |
| goroutine 洩漏 | 永遠卡在通道上。每次寫 `go` 時先想清楚**它何時結束**。🆕 1.27 的 `goroutineleak` profile 可協助找出 |
| 死結 | 全部 goroutine 都在等待時，執行環境會回報 `all goroutines are asleep - deadlock!` |
| 難以測試 | 🆕 1.25 的 `testing/synctest` 提供虛擬時鐘，測試逾時邏輯不用真的等待 |

**通道還是鎖？** 傳遞資料的所有權、分派工作、通知事件：用通道。保護快取、計數器等共用狀態：用 `Mutex`，通常更簡單。

**找出洩漏的 goroutine**：🆕 1.27 的 `goroutineleak` profile 會列出「永遠不可能被喚醒」的 goroutine 和卡住的位置：

```go
package main

import (
	"context"
	"fmt"
	"os"
	"runtime/pprof"
	"time"
)

func query(ctx context.Context) (int, error) {
	ch := make(chan int) // ⚠️ 沒有緩衝
	go func() {
		time.Sleep(10 * time.Millisecond)
		ch <- 42 // 呼叫端已經離開，永遠卡在這裡
	}()
	select {
	case v := <-ch:
		return v, nil
	case <-ctx.Done():
		return 0, ctx.Err()
	}
}

func main() {
	ctx, cancel := context.WithTimeout(context.Background(), time.Millisecond)
	defer cancel()
	for range 3 {
		query(ctx)
	}
	time.Sleep(50 * time.Millisecond)
	if err := pprof.Lookup("goroutineleak").WriteTo(os.Stdout, 1); err != nil {
		fmt.Println(err)
	}
}
```

輸出範例（位址每次不同）：

```text
goroutineleak profile: total 3
3 @ 0x47f86a 0x41485c 0x414457 0x4e3cd6 0x485781
#	0x4e3cd5	main.query.func1+0x35	/app/main.go:15
```

- 第 15 行就是卡住的 `ch <- 42`。修正方式是改用 `make(chan int, 1)`，讓傳送端不必等人接收。
- 緩衝區只解決「永遠卡住」，逾時後那份計算仍會白白跑完。真正的查詢還要把 `ctx` 傳進去，讓它能提早停止。
- 服務執行中可以從 `/debug/pprof/goroutineleak` 取得（設定方式見 22.3 節）。單元測試中常用第三方的 `go.uber.org/goleak`。

`-race` 在 Windows 上需要先安裝 C 編譯器；也可以用 Docker 執行，映像檔已內含：

```bash
docker run --rm -v "$PWD":/app -w /app golang:1.27 go test -race ./...
```

## 自我檢測

1. 如何保證 `results` 通道只被關閉一次？
2. 呼叫 `cancel()` 後，goroutine 會立刻停止嗎？
3. `go func() { ch <- compute() }()`：若 `ch` 沒有緩衝，而呼叫端可能因為逾時不再讀取，會有什麼問題？
