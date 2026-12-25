# 第 22 章　效能：先測量再優化

> 這一章的數字都在同一台電腦上用 Docker 測得（AMD Ryzen 7 7700，`-cpu 4`）。換一台機器數字就不同，請看**相對差距**，並在自己的環境重測。

## 22.1 流程

1. **先寫對，再寫快**。功能測試通過後才開始優化。
2. **訂出目標**：例如「1 萬筆資料要在 200 毫秒內處理完，記憶體不超過 50 MB」。沒有目標，就不知道何時該停。
3. **測量**：寫基準測試，或在接近正式環境的條件下壓測。已經達標就結束。
4. **找瓶頸**：用 `pprof` 找出占用最多的地方，不要用猜的。
5. **一次只改一處**，重新測試功能，再測量一次。沒有明顯改善就還原。

優化的層次由大到小是：系統設計 → 演算法與資料結構 → 程式碼細節。少查一次資料庫，通常勝過所有程式碼層級的技巧。先用概略的延遲估算，判斷時間花在哪個層級：

| 操作 | 大約延遲 |
| --- | --- |
| 互斥鎖上鎖與解鎖 | 17 ns |
| 隨機讀取記憶體 | 50 ns |
| 系統呼叫 | 500 ns |
| SSD 隨機讀取 8 KB | 100 μs |
| 同一區域的網路往返 | 250 μs |
| 查詢 MySQL 或 Redis | 500 μs |
| 跨太平洋的網路往返 | 180 ms |

（數字取自《高效能 Go 程式設計》附錄 A，只用來判斷數量級。）

**不必測量就可以做**的，是不影響可讀性的好習慣：預留容量、關閉資源、正規表示式只編譯一次。**必須有測量結果支持**的，是會讓程式變複雜的手法：`sync.Pool`、`unsafe`、自己重寫標準函式庫的功能。

## 22.2 可信的基準測試

`b.Loop()` 不只是比較好寫。舊的 `b.N` 寫法可能整段被編譯器刪掉，測到的只是空迴圈：

`go.mod`：

```text
module example.com/dce

go 1.27.0
```

`dce_test.go`：

```go
package dce

import "testing"

func square(x int) int { return x * x }

func BenchmarkOld(b *testing.B) {
	for i := 0; i < b.N; i++ {
		square(12345) // 結果沒人用，可能整個被刪掉
	}
}

func BenchmarkLoop(b *testing.B) {
	for b.Loop() {
		square(12345)
	}
}
```

執行 `go test -bench . -cpu 4` 的輸出範例（節錄）：

```text
BenchmarkOld-4    	1000000000	         0.2036 ns/op
BenchmarkLoop-4   	840854678	         1.472 ns/op
```

⚠️ 看到執行 10 億次、每次不到 1 奈秒，就要懷疑測試沒有真的執行到程式碼。`b.Loop()` 會保留迴圈內的呼叫結果，而且迴圈前的準備工作不計時，不需要 `b.ResetTimer()`。

**比較兩種做法**。下面把「全部讀進記憶體」和「逐行處理」放在同一個基準測試裡，再用官方的 `benchstat` 比較：

`go.mod`：

```text
module example.com/sum

go 1.27.0
```

`sum.go`：

```go
package sum

import (
	"bufio"
	"bytes"
	"io"
	"strconv"
)

// All 把內容全部讀進記憶體，再切成一行一行。
func All(r io.Reader) (total int64, err error) {
	b, err := io.ReadAll(r)
	if err != nil {
		return 0, err
	}
	for _, line := range bytes.Fields(b) {
		n, err := strconv.ParseInt(string(line), 10, 64)
		if err != nil {
			return 0, err
		}
		total += n
	}
	return total, nil
}

// Stream 一次只處理一行，記憶體用量與檔案大小無關。
func Stream(r io.Reader) (total int64, err error) {
	sc := bufio.NewScanner(r)
	for sc.Scan() {
		n, err := strconv.ParseInt(sc.Text(), 10, 64)
		if err != nil {
			return 0, err
		}
		total += n
	}
	return total, sc.Err()
}
```

`sum_test.go`：

```go
package sum

import (
	"bytes"
	"fmt"
	"io"
	"testing"
)

func BenchmarkSum(b *testing.B) {
	var buf bytes.Buffer
	var want int64
	for i := range int64(1_000_000) {
		fmt.Fprintln(&buf, i)
		want += i
	}
	impls := []struct {
		name string
		f    func(io.Reader) (int64, error)
	}{{"all", All}, {"stream", Stream}}

	for _, impl := range impls {
		b.Run("impl="+impl.name, func(b *testing.B) {
			b.ReportAllocs() // 等同 -benchmem
			for b.Loop() {   // 迴圈前的準備工作不計時
				got, err := impl.f(bytes.NewReader(buf.Bytes()))
				if err != nil || got != want { // 確認測的是正確的結果
					b.Fatal(got, err)
				}
			}
		})
	}
}
```

```bash
go install golang.org/x/perf/cmd/benchstat@latest
go test -run '^$' -bench Sum -count 10 -cpu 4 . > result.txt   # -run '^$' 表示不跑一般測試
benchstat -col /impl result.txt                                # 以 impl= 的值分欄比較
```

輸出範例（節錄）：

```text
      │     all     │               stream               │
      │   sec/op    │   sec/op     vs base               │
Sum-4   21.47m ± 2%   20.70m ± 1%  -3.61% (p=0.000 n=10)

      │       all        │                stream                │
      │       B/op       │     B/op      vs base                │
Sum-4   38639.807Ki ± 0%   4.047Ki ± 0%  -99.99% (p=0.000 n=10)

      │     all     │               stream               │
      │  allocs/op  │ allocs/op   vs base                │
Sum-4   31.000 ± 0%   2.000 ± 0%  -93.55% (p=0.000 n=10)
```

時間差不多，記憶體卻從 38 MB 降到 4 KB。判讀方式：

- `±` 是結果的變動幅度，超過 5% 就先關掉其他程式、增加 `-benchtime` 再測。
- `p` 小於 0.05 才算有差異；顯示 `~` 表示看不出差別。因此至少要 `-count 6`，建議 10。
- 比較修改前後時，分別存成 `old.txt`、`new.txt`，執行 `benchstat old.txt new.txt`。
- ⚠️ `B/op` 是**累計**配置量，不是記憶體尖峰。尖峰用量要實際執行程式才看得出來。

☕ 用途等同 JMH。Go 沒有 JIT，不需要暖機，但一樣要防止編譯器刪掉沒用到的結果。

## 22.3 用 pprof 找瓶頸

```bash
go test -run '^$' -bench Sum/impl=all -cpuprofile cpu.out -memprofile mem.out .
go tool pprof -http=: cpu.out                           # 用瀏覽器看火焰圖
go tool pprof -sample_index=alloc_space -top mem.out    # 在終端機列出排名
```

最後一行的輸出範例（節錄）：

```text
Showing nodes accounting for 2071.80MB, 99.77% of 2076.67MB total
      flat  flat%   sum%        cum   cum%
 1236.09MB 59.52% 59.52%  1236.09MB 59.52%  bytes.Fields
  810.22MB 39.02% 98.54%   810.22MB 39.02%  io.ReadAll
         0     0% 99.77%  2046.31MB 98.54%  example.com/sum.All
```

- `flat` 是函式**自己**的用量，`cum` 包含它呼叫的函式。`All` 的 `flat` 是 0、`cum` 是 98%，表示問題在它呼叫的 `Fields` 和 `ReadAll`。
- 在 pprof 互動模式輸入 `list All`，可以看到每一行程式碼的用量。

| Profile | 回答的問題 | 備註 |
| --- | --- | --- |
| CPU（`profile`） | 時間花在哪些運算 | 看不到等待 I/O 的時間 |
| `heap` 的 `inuse_space` | **現在**誰占用記憶體 | 查記憶體洩漏 |
| `heap` 的 `alloc_space` | **累計**誰配置最多 | 查 GC 負擔 |
| `goroutine` | 有多少 goroutine、停在哪裡 | 數量持續增加就是洩漏 |
| `goroutineleak` 🆕 1.27 | 哪些 goroutine 永遠不會醒來 | 見 16.7 節 |
| `block`、`mutex` | 卡在通道或鎖多久 | 預設關閉，要先呼叫 `runtime.SetBlockProfileRate`、`runtime.SetMutexProfileFraction` |
| `trace` | 排程、GC 與等待的時間軸 | 用 `go tool trace` 查看 |

CPU 用量不高、回應卻很慢，表示時間花在**等待**，這時看 `block`、`mutex`、`trace`，或先檢查資料庫與外部服務。

**在執行中的服務上分析**，要另外開一個只給內部使用的埠：

```go
package main

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/http/pprof"
)

func debugHandler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /debug/pprof/", pprof.Index) // heap、goroutine、goroutineleak 等都由它處理
	mux.HandleFunc("GET /debug/pprof/profile", pprof.Profile)
	mux.HandleFunc("GET /debug/pprof/trace", pprof.Trace)
	return mux
}

func main() {
	// 實際使用時另開一個只給內部連線的埠，不要掛在對外的 mux 上：
	// go http.ListenAndServe("localhost:6060", debugHandler())
	for _, path := range []string{"/debug/pprof/heap", "/debug/pprof/profile?seconds=1"} {
		rec := httptest.NewRecorder()
		debugHandler().ServeHTTP(rec, httptest.NewRequest("GET", path, nil))
		fmt.Println(path, rec.Code, rec.Body.Len() > 0)
	}
}
```

輸出：

```text
/debug/pprof/heap 200 true
/debug/pprof/profile?seconds=1 200 true
```

```bash
go tool pprof -http=: 'http://localhost:6060/debug/pprof/profile?seconds=30'
go tool pprof -http=: 'http://localhost:6060/debug/pprof/heap'
```

- ⚠️ **絕對不要把 pprof 開放到外網**：會洩漏程式內部資訊，也能被用來消耗 CPU。
- ⚠️ 只要匯入 `net/http/pprof`，它就會自動在 `http.DefaultServeMux` 註冊路徑，所以對外的伺服器一定要用自己的 `ServeMux`（見 15.5 節）。
- 🆕 1.25 的 `trace.FlightRecorder` 會在記憶體中保留最近幾秒的執行軌跡，發現異常時再寫出，適合抓偶發的延遲。

## 22.4 GC 與容器設定

Go 的 GC 和程式並行執行，暫停時間很短，但標記存活物件要花 CPU。主要的調整項目只有兩個：

| 環境變數 | 意義 | 預設 |
| --- | --- | --- |
| `GOGC` | 堆積比上次回收後增加多少百分比時，再次回收。調大：省 CPU、多用記憶體 | `100` |
| `GOMEMLIMIT` 🆕 1.19 | 記憶體的**軟性**上限，接近時會更積極回收 | 無上限 |

`GOGC=100` 表示存活資料有 120 MB 時，堆積會長到約 240 MB 才回收。容器上限若是 200 MB，就會先被系統強制終止：

```go
package main

import (
	"bytes"
	"fmt"
	"runtime"
)

var (
	live [][]byte // 一直存活的資料，約 120 MB
	sink []byte
)

func main() {
	for range 120 {
		live = append(live, bytes.Repeat([]byte{1}, 1<<20))
	}
	for range 3000 {
		sink = bytes.Repeat([]byte{1}, 1<<20) // 不斷產生垃圾
	}
	var m runtime.MemStats
	runtime.ReadMemStats(&m)
	fmt.Println("完成，GC 次數：", m.NumGC)
}
```

```bash
GOOS=linux CGO_ENABLED=0 go build -o lim main.go
docker run --rm -m 200m --memory-swap 200m -v "$PWD":/app golang:1.27 /app/lim; echo "結束代碼 $?"
docker run --rm -m 200m --memory-swap 200m -e GOMEMLIMIT=180MiB -v "$PWD":/app golang:1.27 /app/lim; echo "結束代碼 $?"
```

輸出範例：

```text
結束代碼 137
完成，GC 次數： 78
結束代碼 0
```

- 137 表示被 `SIGKILL` 終止，在 Kubernetes 上就是 `OOMKilled`。
- 官方建議保留 5～10% 給執行環境不知道的用量，也就是把 `GOMEMLIMIT` 設成容器上限的 90～95%。Go **不會**自動讀取容器的記憶體上限，要自己設定。
- ⚠️ `GOMEMLIMIT` 不是解藥。如果存活資料本身就接近上限，GC 會不停執行、拖慢程式，這時應該減少用量或調高容器上限。
- CPU 方面不用設定：🆕 1.25 起 `GOMAXPROCS` 會參考容器的 CPU 上限。實測 `--cpus=2` 時，Go 1.24 是 16（主機核心數），Go 1.27 是 2。
- 🆕 1.26 起預設使用新的 Green Tea GC。官方估計大量使用 GC 的程式，GC 成本可降低 10～40%，升級版本就能得到。

☕ `GOMEMLIMIT` 類似 `-Xmx`，但 `-Xmx` 是硬上限，超過會丟出 `OutOfMemoryError`；`GOMEMLIMIT` 超過了仍會繼續配置。

## 22.5 減少配置

每次在堆積上配置，都要付出兩次代價：配置當下，以及之後的 GC。改善記憶體效率的順序是**減少 → 重用 → 調整 GC**。

`go.mod`：

```text
module example.com/alloc

go 1.27.0
```

`alloc_test.go`：

```go
package alloc

import (
	"bufio"
	"io"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"testing"
)

const n = 100_000

func BenchmarkSlice(b *testing.B) {
	b.Run("逐步擴充", func(b *testing.B) {
		for b.Loop() {
			var s []int
			for i := range n {
				s = append(s, i)
			}
		}
	})
	b.Run("預留容量", func(b *testing.B) {
		for b.Loop() {
			s := make([]int, 0, n)
			for i := range n {
				s = append(s, i)
			}
		}
	})
}

func BenchmarkMap(b *testing.B) {
	b.Run("逐步擴充", func(b *testing.B) {
		for b.Loop() {
			m := map[int]int{}
			for i := range n {
				m[i] = i
			}
		}
	})
	b.Run("預留容量", func(b *testing.B) {
		for b.Loop() {
			m := make(map[int]int, n)
			for i := range n {
				m[i] = i
			}
		}
	})
}

func BenchmarkConcat(b *testing.B) {
	b.Run("加號", func(b *testing.B) {
		for b.Loop() {
			s := ""
			for range 1000 {
				s += "x"
			}
		}
	})
	b.Run("Builder", func(b *testing.B) {
		for b.Loop() {
			var sb strings.Builder
			for range 1000 {
				sb.WriteString("x")
			}
			_ = sb.String()
		}
	})
}

const pattern = `^[a-z]+-\d+$`

var re = regexp.MustCompile(pattern) // 套件層級，只編譯一次

func BenchmarkRegexp(b *testing.B) {
	b.Run("每次編譯", func(b *testing.B) {
		for b.Loop() {
			regexp.MustCompile(pattern).MatchString("order-123")
		}
	})
	b.Run("編譯一次", func(b *testing.B) {
		for b.Loop() {
			re.MatchString("order-123")
		}
	})
}

func BenchmarkWrite(b *testing.B) { // 寫 1000 行短文字
	f, err := os.Create(filepath.Join(b.TempDir(), "out.txt"))
	if err != nil {
		b.Fatal(err)
	}
	defer f.Close()
	b.Run("直接寫檔", func(b *testing.B) {
		for b.Loop() {
			f.Seek(0, io.SeekStart) // 回到開頭，避免檔案越來越大
			for range 1000 {
				f.WriteString("hello\n") // 每次都是一個系統呼叫
			}
		}
	})
	b.Run("bufio", func(b *testing.B) {
		for b.Loop() {
			f.Seek(0, io.SeekStart)
			w := bufio.NewWriter(f)
			for range 1000 {
				w.WriteString("hello\n")
			}
			if err := w.Flush(); err != nil {
				b.Fatal(err)
			}
		}
	})
}
```

執行 `go test -bench . -benchmem -cpu 4 .` 的輸出範例（節錄，省略執行次數）：

```text
BenchmarkSlice/逐步擴充-4 	 1039439 ns/op	  4101432 B/op	  28 allocs/op
BenchmarkSlice/預留容量-4 	  326511 ns/op	   802831 B/op	   1 allocs/op
BenchmarkMap/逐步擴充-4   	 7260690 ns/op	  4729606 B/op	 530 allocs/op
BenchmarkMap/預留容量-4   	 3514491 ns/op	  2364678 B/op	 257 allocs/op
BenchmarkConcat/加號-4    	  132807 ns/op	   530281 B/op	 999 allocs/op
BenchmarkConcat/Builder-4 	    2315 ns/op	     3320 B/op	   9 allocs/op
BenchmarkRegexp/每次編譯-4	    2605 ns/op	     4016 B/op	  45 allocs/op
BenchmarkRegexp/編譯一次-4	   102.5 ns/op	        0 B/op	   0 allocs/op
BenchmarkWrite/直接寫檔-4 	  925403 ns/op	        0 B/op	   0 allocs/op
BenchmarkWrite/bufio-4    	    9578 ns/op	     4096 B/op	   1 allocs/op
```

前四組幾乎不影響可讀性，應該養成習慣。寫檔那組慢在系統呼叫，所以配置次數是 0，時間卻很長。

用 `go build -gcflags=-m` 可以看到哪些變數逃逸到堆積。常見原因有：傳回區域變數的指標、把值轉成介面（例如傳給 `fmt.Println`）、被活得更久的閉包或 goroutine 使用。小型結構直接傳值，通常比傳指標更省。

**重用：`sync.Pool`**。適合在多個 goroutine 之間，頻繁重用大型的暫存緩衝區：

```go
package main

import (
	"bytes"
	"fmt"
	"sync"
	"testing"
)

var line = bytes.Repeat([]byte("x"), 1000)

// 錯誤：Put 的引數在 defer 當下就求值，放回去的是擴充前的空切片
var badPool = sync.Pool{New: func() any { return []byte{} }}

func bad() {
	buf := badPool.Get().([]byte)[:0]
	defer badPool.Put(buf)
	for range 100 {
		buf = append(buf, line...)
	}
}

// 正確：池中放指標，擴充後的緩衝區才會留下來
var goodPool = sync.Pool{New: func() any { return new(bytes.Buffer) }}

func good() {
	buf := goodPool.Get().(*bytes.Buffer)
	buf.Reset() // 取出的物件可能有上次的內容
	defer goodPool.Put(buf)
	for range 100 {
		buf.Write(line)
	}
}

func main() {
	fmt.Println("錯誤寫法每次配置超過 100 KB：", bytesPerOp(bad) > 100_000)
	fmt.Println("正確寫法每次配置超過 1 KB：", bytesPerOp(good) > 1_000)
}

func bytesPerOp(f func()) int64 {
	return testing.Benchmark(func(b *testing.B) {
		b.ReportAllocs()
		for b.Loop() {
			f()
		}
	}).AllocedBytesPerOp()
}
```

輸出：

```text
錯誤寫法每次配置超過 100 KB： true
正確寫法每次配置超過 1 KB： false
```

- ⚠️ 取出後要先重設；放回後不可再使用，也不可把緩衝區的內容（如 `buf.Bytes()`）傳出去，否則會和下一個使用者互相覆寫。
- 池中的物件會被 GC 清除，所以它**不是快取**，也不能存放連線這類資源。
- 先考慮更簡單的做法：同一個 goroutine 內，在迴圈外宣告一個緩衝區重複使用就好。
- 在微觀基準測試中變快，不代表整個服務會變好，要用壓測確認。

## 22.6 並行不一定比較快

加總 100 萬個數字的三種寫法：

`go.mod`：

```text
module example.com/conc

go 1.27.0
```

`conc_test.go`：

```go
package conc

import (
	"slices"
	"sync"
	"sync/atomic"
	"testing"
)

var nums = make([]int64, 1_000_000)

func sum(s []int64) (total int64) {
	for _, v := range s {
		total += v
	}
	return total
}

func BenchmarkSum(b *testing.B) {
	b.Run("單純迴圈", func(b *testing.B) {
		for b.Loop() {
			sum(nums)
		}
	})
	b.Run("每個元素一個goroutine", func(b *testing.B) {
		for b.Loop() {
			var total atomic.Int64
			var wg sync.WaitGroup
			for _, v := range nums {
				wg.Go(func() { total.Add(v) })
			}
			wg.Wait()
		}
	})
	b.Run("切成4段", func(b *testing.B) {
		for b.Loop() {
			var total atomic.Int64
			var wg sync.WaitGroup
			for part := range slices.Chunk(nums, len(nums)/4) { // 🆕 1.23
				wg.Go(func() { total.Add(sum(part)) }) // 各自加總，最後才合併一次
			}
			wg.Wait()
		}
	})
}
```

執行 `go test -bench . -cpu 4 .` 的輸出範例（節錄）：

```text
BenchmarkSum/單純迴圈-4                 	    2958	    408343 ns/op
BenchmarkSum/每個元素一個goroutine-4     	       6	 181692209 ns/op
BenchmarkSum/切成4段-4                  	    8803	    138867 ns/op
```

- 每個元素開一個 goroutine，比單純迴圈**慢了 400 多倍**：建立、排程與同步的成本遠大於一次加法。
- 切成和核心數相當的幾大段，各自算完再合併，才真的變快（約 3 倍）。實際處理任意長度的切片時，分段大小建議算成 `max((len(nums)+workers-1)/workers, 1)`，避免長度小於 `workers` 時 `slices.Chunk` 因傳入 0 而 panic，或除不盡時多出一段。
- 純運算的工作，並行數量以 `runtime.GOMAXPROCS(0)` 為準；等待 I/O 的工作可以更多，但要用 `errgroup` 的 `SetLimit` 設上限（見 16.6 節），以免壓垮下游。
- 並行會讓程式更難測試與除錯，先把循序版本優化好再考慮。

## 22.7 PGO：讓編譯器參考實際用量 🆕 1.21

把正式環境收集的 CPU profile 存成 `default.pgo`，放在 `main` 套件的資料夾並提交到 Git，`go build` 就會自動針對常用路徑優化：

```bash
curl -o cmd/api/default.pgo 'http://localhost:6060/debug/pprof/profile?seconds=30'
go build ./cmd/api
```

官方在 Go 1.22 的測試中，代表性程式的執行速度提升約 2～14%。不需要修改程式碼，適合 CPU 用量高的服務。程式改動很大之後，要重新收集 profile。

## 自我檢測

1. 基準測試顯示 `0.2 ns/op`，最可能的原因是什麼？
2. 服務的記憶體持續上升，該看 `inuse_space` 還是 `alloc_space`？
3. 容器上限是 512 MB，`GOMEMLIMIT` 大約該設多少？設了之後就不會 OOM 嗎？
4. CPU 使用率只有 5%，但 API 回應很慢，為什麼 CPU profile 幫助不大？
