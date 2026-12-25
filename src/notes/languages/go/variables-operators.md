# 第 1 章　變數與算符

## 1.1 程式的基本樣貌

```go
package main // 可執行程式一定是 main 套件

import (
	"fmt"
	"math/rand/v2" // 🆕 1.22：新版亂數套件
)

func main() { // 程式進入點
	greetings := []string{"你好", "Hello", "こんにちは"}
	i := rand.IntN(len(greetings)) // 0 到 len-1 的亂數，不需要設定種子
	fmt.Println(greetings[i])
}
```

輸出範例（每次不同）：

```text
Hello
```

- 沒用到的 `import` 和沒用到的區域變數都是**編譯錯誤**，不是警告。
- 行尾不用分號，但左大括號 `{` 必須和 `func`、`if`、`for` 同一行。
- 📕 原書每次都呼叫 `rand.Seed(time.Now().UnixNano())`。從 Go 1.20 起全域亂數會自動設定種子，`rand.Seed` 已標為 deprecated，不要再用。

## 1.2 宣告變數的四種寫法

```go
package main

import (
	"fmt"
	"time"
)

var appName = "shop" // 套件層級只能用 var，不能用 :=

func main() {
	var retries int = 3 // 完整寫法
	var timeout = 2.5   // 省略型別，推斷為 float64
	var debug bool      // 省略初始值，得到零值 false
	start := time.Now() // 短變數宣告，函式內最常用

	// 左邊只要有一個新變數，:= 就合法，其餘已存在的變數是重新賦值
	retries, limit := 5, 100

	fmt.Println(appName, retries, timeout, debug, limit, start.IsZero())
}
```

輸出：

```text
shop 5 2.5 false 100 false
```

選擇原則：函式內預設用 `:=`；需要零值或要指定型別時用 `var`；套件層級只能用 `var`。

## 1.3 零值

Go 沒有「未初始化」的變數，宣告後一定有零值：

| 型別 | 零值 |
| --- | --- |
| 數字 | `0` |
| `string` | `""` |
| `bool` | `false` |
| 指標、切片、map、通道、函式、介面 | `nil` |
| 陣列、結構 | 每個元素或欄位各自為零值 |

好的 Go 型別會設計成「零值就能用」，例如 `sync.Mutex`、`bytes.Buffer`、`strings.Builder` 都不需要建構函式。

☕ Java 的 `String` 預設是 `null`；Go 的 `string` 不可能是 `nil`，只會是空字串。

## 1.4 算符

算術 `+ - * / %`、比較 `== != < <= > >=`、邏輯 `&& || !`、位元 `& | ^ &^ << >>`，都和 C 系語言相近。差異在於：

- `i++`、`i--` 是**敘述**而不是運算式，所以 `x = i++` 不合法，也沒有 `++i`。
- 整數相除會捨去小數：`7 / 2` 是 `3`。
- 不同型別不能直接運算，`int` 加 `int64` 要先轉型。
- 沒有三元算符 `? :`，請用 `if`。

## 1.5 指標

```go
package main

import "fmt"

func addByValue(n int)    { n += 5 }
func addByPointer(n *int) { *n += 5 }

func main() {
	count := 10
	addByValue(count)
	fmt.Println("傳值：", count)
	addByPointer(&count)
	fmt.Println("傳指標：", count)

	p, q := &count, &count
	fmt.Println("指向同一變數：", p == q)

	age := new(30) // 🆕 1.26：new 可以直接給初始值
	fmt.Println(*age)

	var none *int
	if none != nil { // 解參照前先檢查，否則會 panic
		fmt.Println(*none)
	}
}
```

輸出：

```text
傳值： 10
傳指標： 15
指向同一變數： true
30
```

- `&x` 取位址，`*p` 取值。Go 沒有指標運算。
- Go **只有傳值**。傳指標時，複製的是位址。
- 使用指標的時機：需要修改呼叫端的變數、結構很大、或需要用 `nil` 表示「沒有值」。
- 📕 原書說兩個指標互比「結果一定是 false」，這不正確：**指向同一個變數的指標相等**。
- 📕 原書說對變數取指標，值就會放進堆積（heap）。實際上由編譯器的逃逸分析決定，沒有逃出函式的變數仍可留在堆疊。可以用 `go build -gcflags=-m` 觀察。

☕ Java 的物件變數本身就是參考；Go 的結構變數就是值，賦值會**整個複製**。想要 Java 那種共享行為，就用指標。

## 1.6 常數與 iota

```go
package main

import "fmt"

type Level int

const (
	Debug Level = iota // 0
	Info               // 1
	Warn               // 2
)

const (
	_  = iota // 略過 0
	KB = 1 << (10 * iota)
	MB
	GB
)

func (l Level) String() string {
	switch l {
	case Debug:
		return "DEBUG"
	case Info:
		return "INFO"
	case Warn:
		return "WARN"
	default:
		return fmt.Sprintf("Level(%d)", l)
	}
}

func main() {
	const big = 1 << 40 // 無型別常數，用到時才決定型別
	fmt.Println(Info, Warn)
	fmt.Println(KB, MB, GB)
	fmt.Println(big/GB, "GB")
}
```

輸出：

```text
INFO WARN
1024 1048576 1073741824
1024 GB
```

⚠️ Go 沒有真正的 enum。`Level(99)` 是合法的值，收到外部輸入時要自己驗證範圍。

## 1.7 作用範圍與變數遮蔽

```go
package main

import (
	"fmt"
	"strconv"
)

func main() {
	total := 0
	if n, err := strconv.Atoi("42"); err == nil {
		total := n // ⚠️ 這裡是新變數，遮蔽了外層的 total
		_ = total
	}
	fmt.Println("用 := ：", total)

	if n, err := strconv.Atoi("42"); err == nil {
		total = n // 正確：對外層變數賦值
	}
	fmt.Println("用 = ：", total)
}
```

輸出：

```text
用 := ： 0
用 = ： 42
```

最常見的遮蔽事故是 `err`：在內層用 `:=` 產生了新的 `err`，外層的 `err` 仍是 `nil`。

## 自我檢測

1. `x := 1` 能不能寫在函式外面？
2. `a, err := f1()` 之後緊接 `b, err := f2()`，為什麼不會編譯錯誤？
3. `var m map[string]int` 的值是什麼？
