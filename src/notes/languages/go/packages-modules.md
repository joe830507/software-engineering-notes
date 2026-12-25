# 第 8 章　套件與模組

## 8.1 名詞

| 名詞 | 說明 |
| --- | --- |
| 套件（package） | 同一個資料夾內的 `.go` 檔，是編譯與封裝的單位 |
| 模組（module） | 一組一起發布版本的套件，根目錄有 `go.mod` |
| `go.mod` | 模組路徑、Go 版本、相依套件 |
| `go.sum` | 相依套件的雜湊值，**要提交到版本控制** |

可見性只看首字母：**大寫開頭**表示對外公開，小寫只在套件內可見。`internal/` 資料夾內的套件，只有其上層目錄底下的程式能匯入。

☕ 沒有 `protected`，也沒有「類別私有」。同一個套件的所有檔案可以存取彼此的小寫成員。

## 8.2 常見的專案結構

```text
shop/
├── go.mod
├── cmd/
│   └── api/main.go        # 執行檔進入點，只做組裝
└── internal/
    ├── order/             # 依「業務」分套件
    └── payment/
```

- 套件名稱用小寫單字，不用底線或駝峰；避免 `util`、`common` 這類沒有意義的名字。
- 呼叫時會帶套件名，所以寫 `order.New()`，不要寫成 `order.NewOrder()`。
- 不允許循環匯入。遇到時通常代表需要重新劃分，或在使用端定義介面。
- 小專案一個 `main.go` 就夠，不必一開始就套用上面的結構。

## 8.3 兩個套件的範例

`go.mod`：

```text
module example.com/shop

go 1.27.0
```

`internal/price/price.go`：

```go
// Package price 提供金額計算。
package price

import "fmt"

func init() { fmt.Println("1. price 的 init") }

// WithTax 傳回含稅金額（單位：分，假設金額非負），四捨五入。
func WithTax(cents int64, ratePercent int64) int64 {
	return roundDiv(cents*(100+ratePercent), 100)
}

func roundDiv(a, b int64) int64 { return (a + b/2) / b } // 小寫：套件外看不到
```

`cmd/api/main.go`：

```go
package main

import (
	"fmt"

	"example.com/shop/internal/price" // 模組路徑 + 資料夾路徑
)

var greeting = func() string { fmt.Println("2. main 的套件變數"); return "hi" }()

func init() { fmt.Println("3. main 的 init") }

func main() {
	fmt.Println("4. main()", greeting, price.WithTax(999, 5))
}
```

輸出：

```text
1. price 的 init
2. main 的套件變數
3. main 的 init
4. main() hi 1049
```

📕 **初始化順序**：被匯入的套件會先**完整**初始化（套件變數 → `init`），才輪到匯入它的套件。原書說「先初始化所有套件的變數，再依序呼叫 `init`」，與上面的實測結果不符。

⚠️ 少用 `init()`：它無法傳回錯誤、不易測試、執行時機隱晦。在 `main` 裡明確呼叫建構函式比較好。

## 8.4 管理相依套件

```bash
go get github.com/go-sql-driver/mysql@latest   # 新增或升級
go get github.com/go-sql-driver/mysql@v1.9.0   # 指定版本
go mod tidy                                    # 依程式碼增刪相依套件
go list -m -u all                              # 查看可升級的版本
go mod why -m 模組路徑                          # 為什麼需要它
go install golang.org/x/vuln/cmd/govulncheck@latest  # 安裝命令列工具
go get -tool golang.org/x/tools/cmd/stringer   # 🆕 1.24：把工具記錄在 go.mod
go tool stringer -help                         # 執行記錄在 go.mod 的工具
```

- 📕 `go get` 自 Go 1.18 起**只管理 go.mod**，不再編譯或安裝執行檔。安裝工具要用 `go install 路徑@版本`。
- 📕 原書的範例套件 `golang.org/x/example/stringutil` 已經不存在，照做會失敗。
- 📕 原書說 Go 1.17 起會忽略 `GO111MODULE`。實測 Go 1.27 設定 `GO111MODULE=off` 仍能以 GOPATH 模式執行，但新專案沒有理由這樣做。
- 主版本 v2 以上，模組路徑結尾要加 `/v2`。
- 🆕 1.21 起，`go.mod` 的 `go` 行是**最低版本要求**；本機版本較舊時，`go` 命令預設會自動下載對應的工具鏈。
- 同時開發多個模組時，用 `go work init ./a ./b` 建立工作區（🆕 1.18），不必在 `go.mod` 寫 `replace`。

☕ `go.mod` 相當於 `pom.xml`，但版本選擇規則不同：Go 採「最小版本選擇」，取所有相依要求中**最高的那個最低版本**，不會自動抓最新版，所以結果可重現。

## 自我檢測

1. `go.sum` 要不要提交到 Git？
2. `internal/price` 能不能被別的模組匯入？
3. `go get` 和 `go install` 現在各自負責什麼？
