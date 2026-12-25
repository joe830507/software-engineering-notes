# 第 3 章　核心型別

## 3.1 數字

| 型別 | 說明 |
| --- | --- |
| `int` / `uint` | 依平台為 32 或 64 位元。一般整數用 `int` 就好 |
| `int8` `int16` `int32` `int64`（及 `uint` 版本） | 固定長度，用於協定、檔案格式或大量資料 |
| `byte` | `uint8` 的別名 |
| `rune` | **`int32`** 的別名，代表一個 Unicode 碼位 |
| `float32` / `float64` | 預設用 `float64` |

📕 原書的表格把 `rune` 寫成 `uint32` 的別名，正確是 `int32`。

```go
package main

import (
	"fmt"
	"math"
	"math/big"
)

func main() {
	var n int8 = math.MaxInt8
	n++ // 執行期溢位不會報錯，直接繞回
	fmt.Println("int8 溢位：", n)

	a, b := 0.1, 0.2
	fmt.Println("浮點誤差：", a+b, a+b == 0.3)

	// 金額用最小單位的整數（例如「分」）計算
	priceCents, qty := int64(1999), int64(3)
	total := priceCents * qty
	fmt.Printf("總額：%d.%02d\n", total/100, total%100)

	// 超過 int64 的整數用 math/big
	x := big.NewInt(math.MaxInt64)
	x.Add(x, big.NewInt(1))
	fmt.Println("big.Int：", x)
}
```

輸出：

```text
int8 溢位： -128
浮點誤差： 0.30000000000000004 false
總額：59.97
big.Int： 9223372036854775808
```

- ⚠️ 常數溢位（`var n int8 = 128`）是編譯錯誤，但**執行期溢位完全沒有提示**。處理外部輸入時要自己檢查範圍。
- ⚠️ 不要用浮點數存金額。用最小貨幣單位的整數，或用第三方的 decimal 套件。
- 轉型要明寫：`float64(i)`、`int(f)`（捨去小數）、`int8(x)`（可能繞回）。`int64` 轉 `float64` 不會溢位，但超過 2⁵³ 會**失去精確度**。

☕ Go 沒有內建的 `BigDecimal`。`math/big` 有 `Int`、`Rat`、`Float`，但沒有十進位定點數。

## 3.2 字串、byte 與 rune

```go
package main

import (
	"fmt"
	"unicode/utf8"
)

func main() {
	s := "Go語言"
	fmt.Println("位元組數：", len(s))
	fmt.Println("字元數：", utf8.RuneCountInString(s))

	for i, r := range s { // range 會逐一解碼 UTF-8
		fmt.Printf("%d:%c ", i, r)
	}
	fmt.Println()

	fmt.Printf("s[2] 是位元組：%#x\n", s[2])
	rs := []rune(s)
	fmt.Println("前三個字：", string(rs[:3]))
}
```

輸出：

```text
位元組數： 8
字元數： 4
0:G 1:o 2:語 5:言 
s[2] 是位元組：0xe8
前三個字： Go語
```

- 字串是**唯讀的位元組序列**，內容通常是 UTF-8，但語言不強制。
- `len(s)` 和 `s[i]` 的單位都是**位元組**；`for range` 的單位是 **rune**，索引是位元組位置，所以會跳號。
- 對字串做切片 `s[:4]` 可能切斷中文字，需要按字元處理時先轉成 `[]rune`。
- ⚠️ 子字串和原字串共用記憶體。從很大的字串切出一小段並長期保存時，用 `strings.Clone`（🆕 1.18）複製出來，否則整個大字串都無法回收（實測見 4.2 節的切片版本）。
- 📕 原書說用 `for i` 走訪 `[]rune` 能正確顯示，是因為編譯器自動改寫成 `for range`。其實是因為轉成 `[]rune` 後，每個元素本來就是完整的字元。
- 雙引號字串會處理 `\n`、`\t` 等跳脫；反引號字串保留原貌且可以跨行，適合放 SQL、JSON、正規表示式。

```go
package main

import (
	"fmt"
	"strconv"
	"strings"
)

func main() {
	var sb strings.Builder // 大量串接時用 Builder，避免反覆複製
	for i := range 3 {
		sb.WriteString(strconv.Itoa(i))
		sb.WriteByte(',')
	}
	fmt.Println(strings.TrimSuffix(sb.String(), ","))

	key, value, found := strings.Cut("host=localhost", "=") // 🆕 1.18
	fmt.Println(key, value, found)

	for part := range strings.SplitSeq("a,b,c", ",") { // 🆕 1.24：迭代器版本
		fmt.Print(part, " ")
	}
	fmt.Println()

	n, err := strconv.Atoi("12x")
	fmt.Println(n, err)
}
```

輸出：

```text
0,1,2
host localhost true
a b c 
0 strconv.Atoi: parsing "12x": invalid syntax
```

⚠️ `string(65)` 得到的是 `"A"`，不是 `"65"`。數字轉字串請用 `strconv.Itoa` 或 `fmt.Sprint`，`go vet` 會抓這個錯誤。

## 自我檢測

1. `len("數位")` 是多少？
2. 為什麼 `0.1 + 0.2 == 0.3` 以常數寫在 Go 程式裡是 `true`，用變數卻是 `false`？
3. 如何檢查兩個 `int64` 相加會不會溢位？
