# 第 10 章　時間處理

## 10.1 格式化：記住參考時間

Go 不用 `yyyy-MM-dd`，而是用一個**固定的參考時間**示範你要的樣子：

```text
2006-01-02 15:04:05 -0700
年   月 日 時 分 秒 時區     （依美式順序是 01/02 03:04:05PM '06 -0700，即 1 2 3 4 5 6 7）
```

```go
package main

import (
	"fmt"
	"time"
	_ "time/tzdata" // 把時區資料編進執行檔，精簡的容器映像檔才找得到時區
)

func main() {
	taipei, err := time.LoadLocation("Asia/Taipei")
	if err != nil {
		panic(err)
	}
	t := time.Date(2026, time.March, 5, 14, 7, 9, 0, taipei)

	fmt.Println(t.Format(time.RFC3339))
	fmt.Println(t.Format(time.DateTime)) // 🆕 1.20：2006-01-02 15:04:05
	fmt.Println(t.Format("2006/1/2 03:04 PM"))
	fmt.Println(t.UTC().Format(time.RFC3339))

	p, _ := time.Parse(time.DateTime, "2026-03-05 14:07:09")
	fmt.Println("Parse 沒有時區資訊時視為 UTC：", p.Equal(t))
	p, _ = time.ParseInLocation(time.DateTime, "2026-03-05 14:07:09", taipei)
	fmt.Println("ParseInLocation：", p.Equal(t))
}
```

輸出：

```text
2026-03-05T14:07:09+08:00
2026-03-05 14:07:09
2026/3/5 02:07 PM
2026-03-05T06:07:09Z
Parse 沒有時區資訊時視為 UTC： false
ParseInLocation： true
```

⚠️ 比較時間用 `t1.Equal(t2)`，不要用 `==`。`==` 還會比較時區指標和單調時鐘，同一個時刻也可能不相等。

📕 原書說格式字串中「日一定是 2 位數、年一定是 4 位數」。實際上 `2` 不補零、`02` 補零、`_2` 補空白，年份用 `06` 就是兩位數。

## 10.2 運算與 Duration

```go
package main

import (
	"fmt"
	"time"
)

func main() {
	t := time.Date(2026, 1, 31, 0, 0, 0, 0, time.UTC)
	fmt.Println(t.Add(36 * time.Hour).Format(time.DateTime))
	fmt.Println("一月底加一個月：", t.AddDate(0, 1, 0).Format(time.DateOnly)) // ⚠️

	d := 1500 * time.Millisecond
	fmt.Println(d, d.Seconds(), d.Milliseconds())

	sec := 3
	fmt.Println(time.Duration(sec) * time.Second) // 變數要先轉型

	deadline := t.Add(time.Hour)
	fmt.Println(t.Before(deadline), deadline.Sub(t))
}
```

輸出：

```text
2026-02-01 12:00:00
一月底加一個月： 2026-03-03
1.5s 1.5 1500
3s
true 1h0m0s
```

- ⚠️ `AddDate` 會把超出的日期**往後推**：1 月 31 日加一個月是 3 月 3 日，不是 2 月底。計算帳單週期時要自己處理。
- 測量耗時：`start := time.Now()` 之後用 `time.Since(start)`。它使用單調時鐘，不受系統校時影響。
- 存資料庫與傳輸時一律用 UTC，顯示時才轉換時區。
- 📕 原書說 `Duration.String()` 的單位是毫秒。實際上會自動選用合適的單位，例如 `1.5s`、`1h30m0s`。
- 🆕 1.23 起，不再使用的 `Timer`、`Ticker` 即使沒有呼叫 `Stop` 也能被回收，在迴圈中用 `time.After` 不再有舊版的洩漏疑慮。

☕ `time.Time` 相當於 `ZonedDateTime`，`time.Duration` 相當於 `Duration`。沒有對應 `LocalDate` 的型別。

## 自我檢測

1. 寫出 `2026年03月05日` 的格式字串。
2. 為什麼 `time.Sleep(n * time.Second)`（`n` 是 `int` 變數）無法編譯？
