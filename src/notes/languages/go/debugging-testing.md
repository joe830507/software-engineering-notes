# 第 9 章　除錯：格式化、日誌與測試

## 9.1 fmt 常用動詞

```go
package main

import "fmt"

type P struct {
	Name string
	Age  int
}

func main() {
	p := P{"Amy", 30}
	fmt.Printf("%v | %+v | %#v | %T\n", p, p, p, p)
	fmt.Printf("%q | %x | %08b | %5d| %-5d|\n", "hi", 255, 5, 42, 42)
	fmt.Printf("%.2f | %8.2f | %t | %%\n", 3.14159, 3.14159, true)
}
```

輸出：

```text
{Amy 30} | {Name:Amy Age:30} | main.P{Name:"Amy", Age:30} | main.P
"hi" | ff | 00000101 |    42| 42   |
3.14 |     3.14 | true | %
```

除錯時最好用的是 `%+v`（有欄位名）、`%T`（型別）、`%q`（看得出字串裡的空白與特殊字元）。

## 9.2 結構化日誌：log/slog 🆕 1.21

原書只介紹 `log`。新專案建議用標準函式庫的 `log/slog`，輸出的鍵值對可直接被日誌平台解析：

```go
package main

import (
	"log/slog"
	"os"
)

func main() {
	opts := &slog.HandlerOptions{
		Level: slog.LevelInfo, // 低於 Info 的不輸出
		ReplaceAttr: func(_ []string, a slog.Attr) slog.Attr {
			if a.Key == slog.TimeKey {
				return slog.Attr{} // 為了讓範例輸出固定，移除時間
			}
			return a
		},
	}
	logger := slog.New(slog.NewJSONHandler(os.Stdout, opts))

	logger.Debug("不會出現")
	reqLog := logger.With("request_id", "r-123") // 附帶共用欄位
	reqLog.Info("訂單成立", "order_id", "A001", "cents", 1050)
	reqLog.Error("付款失敗", "err", os.ErrDeadlineExceeded)
}
```

輸出：

```text
{"level":"INFO","msg":"訂單成立","request_id":"r-123","order_id":"A001","cents":1050}
{"level":"ERROR","msg":"付款失敗","request_id":"r-123","err":"i/o timeout"}
```

⚠️ `log.Fatal` 會呼叫 `os.Exit(1)`，`defer` 不會執行。只在 `main` 使用。

## 9.3 單元測試：表格驅動

測試檔名以 `_test.go` 結尾，函式名稱為 `TestXxx`。

`go.mod`：

```text
module example.com/calc

go 1.27.0
```

`calc.go`：

```go
package calc

import "errors"

var ErrNegative = errors.New("數量不可為負數")

// Total 計算總價，滿 10 件打 9 折。
func Total(cents, qty int64) (int64, error) {
	if qty < 0 {
		return 0, ErrNegative
	}
	total := cents * qty
	if qty >= 10 {
		total = total * 90 / 100
	}
	return total, nil
}
```

`calc_test.go`：

```go
package calc

import (
	"errors"
	"testing"
)

func TestTotal(t *testing.T) {
	tests := []struct {
		name       string
		cents, qty int64
		want       int64
		wantErr    error
	}{
		{"一般", 100, 3, 300, nil},
		{"剛好達到折扣門檻", 100, 10, 900, nil},
		{"數量為零", 100, 0, 0, nil},
		{"負數", 100, -1, 0, ErrNegative},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, err := Total(tt.cents, tt.qty)
			if !errors.Is(err, tt.wantErr) {
				t.Fatalf("err = %v，預期 %v", err, tt.wantErr)
			}
			if got != tt.want {
				t.Errorf("Total() = %d，預期 %d", got, tt.want)
			}
		})
	}
}

func BenchmarkTotal(b *testing.B) {
	for b.Loop() { // 🆕 1.24：取代 for i := 0; i < b.N; i++，原因見 22.2 節
		Total(100, 12)
	}
}

func FuzzTotal(f *testing.F) { // 🆕 1.18：模糊測試
	f.Add(int64(100), int64(3))
	f.Fuzz(func(t *testing.T, cents, qty int64) {
		cents, qty = cents%1_000_000, qty%1_000 // 限制範圍，避免溢位
		got, err := Total(cents, qty)
		if err == nil && cents >= 0 && got < 0 {
			t.Errorf("Total(%d, %d) = %d，不應為負", cents, qty, got)
		}
	})
}
```

執行 `go test -v -run TestTotal .` 的輸出（時間以 0.00s 取代）：

```text
=== RUN   TestTotal
=== RUN   TestTotal/一般
=== RUN   TestTotal/剛好達到折扣門檻
=== RUN   TestTotal/數量為零
=== RUN   TestTotal/負數
--- PASS: TestTotal (0.00s)
    --- PASS: TestTotal/一般 (0.00s)
    --- PASS: TestTotal/剛好達到折扣門檻 (0.00s)
    --- PASS: TestTotal/數量為零 (0.00s)
    --- PASS: TestTotal/負數 (0.00s)
PASS
ok  	example.com/calc	0.00s
```

| 指令 | 用途 |
| --- | --- |
| `go test ./...` | 測試整個模組 |
| `go test -run 'TestTotal/負數' .` | 只跑特定子測試 |
| `go test -race ./...` | 偵測資料競爭，CI 建議必跑 |
| `go test -cover ./...` | 顯示覆蓋率 |
| `go test -bench . -benchmem` | 效能測試 |
| `go test -fuzz FuzzTotal -fuzztime 30s` | 模糊測試 |
| `go test -count=1 ./...` | 不使用快取結果 |

常用的 `testing.T` 方法：

| 方法 | 行為 |
| --- | --- |
| `t.Error` / `t.Errorf` | 標記失敗，**繼續**執行 |
| `t.Fatal` / `t.Fatalf` | 標記失敗，結束**目前這個測試函式** |
| `t.Skip` | 略過目前這個測試函式 |
| `t.Helper()` | 標記為輔助函式，錯誤行號會指向呼叫端 |
| `t.Cleanup(f)` | 測試結束時執行清理 |
| `t.TempDir()` | 自動清除的暫存目錄 |
| `t.Context()` 🆕 1.24 | 測試結束前自動取消的 context |

📕 原書的表格說 `SkipNow`、`FailNow` 會「停止整個測試」。實測它們**只停止目前的測試函式**，後面的測試照常執行。

標準函式庫沒有斷言，用 `if` 就好；想要斷言語法可用 `github.com/stretchr/testify`。測試替身通常直接手寫一個實作介面的小結構，不一定要用 mock 框架。

## 9.4 除錯工具

- `dlv debug`（Delve）是標準的除錯器，VS Code 與 GoLand 都內建整合。
- 效能分析用 `pprof`：`go test -cpuprofile cpu.out -bench .`，再用 `go tool pprof -http=: cpu.out` 查看。完整流程見[第 22 章](#/languages/go/performance)。

## 自我檢測

1. `t.Errorf` 和 `t.Fatalf` 分別在什麼情況使用？
2. 為什麼在一般函式中呼叫 `log.Fatal` 是壞習慣？
