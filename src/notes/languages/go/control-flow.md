# 第 2 章　條件判斷與迴圈

## 2.1 if 與起始敘述

```go
package main

import (
	"errors"
	"fmt"
)

func validate(age int) error {
	if age < 0 {
		return errors.New("年齡不可為負數")
	}
	return nil
}

func main() {
	if err := validate(-1); err != nil { // err 只活在這個 if 區塊
		fmt.Println("錯誤：", err)
		return
	}
	fmt.Println("通過")
}
```

輸出：

```text
錯誤： 年齡不可為負數
```

慣例是**先處理錯誤並提早 return**，讓主要流程維持在最左邊，避免層層的 `else`。條件不用括號，但大括號不能省略，而且條件必須是 `bool`（不能寫 `if 1`）。

## 2.2 switch

```go
package main

import "fmt"

func shipping(weight int, region string) string {
	switch region { // 比對值，一個 case 可列多個
	case "離島", "海外":
		return "專人報價"
	}

	switch { // 沒有運算式，等同 if-else 鏈
	case weight <= 0:
		return "重量錯誤"
	case weight < 5:
		return "標準運費"
	default:
		return "大型運費"
	}
}

func main() {
	fmt.Println(shipping(3, "台北"))
	fmt.Println(shipping(9, "台北"))
	fmt.Println(shipping(3, "海外"))
}
```

輸出：

```text
標準運費
大型運費
專人報價
```

☕ Go 的 `case` 執行完**自動跳出**，不用寫 `break`。真的要往下執行才寫 `fallthrough`，實務上很少用。

## 2.3 for：唯一的迴圈

```go
package main

import "fmt"

func main() {
	for i := 0; i < 2; i++ { // 傳統三段式
		fmt.Print(i, " ")
	}
	n := 10
	for n > 5 { // 等同 while
		n -= 3
	}
	fmt.Println("n =", n)

	for i := range 3 { // 🆕 1.22：走訪整數 0,1,2
		fmt.Print(i, " ")
	}
	fmt.Println()

	for i, name := range []string{"Amy", "Bob"} { // 索引與值
		fmt.Print(i, name, " ")
	}
	fmt.Println()

outer: // 標籤，用來跳出多層迴圈
	for i := range 3 {
		for j := range 3 {
			if j == 1 {
				continue outer
			}
			if i == 2 {
				break outer
			}
			fmt.Print("(", i, j, ")")
		}
	}
	fmt.Println()
}
```

輸出：

```text
0 1 n = 4
0 1 2 
0Amy 1Bob 
(0 0)(1 0)
```

- `for { }` 是無窮迴圈，用 `break` 或 `return` 離開。
- 用 `_` 忽略不需要的索引或值：`for _, v := range items`。只要索引時寫 `for i := range items`。
- ⚠️ 在 `for` 裡的 `switch` 或 `select` 中寫 `break`，只會跳出 `switch`／`select`，要跳出迴圈得用標籤。

## 2.4 🆕 迴圈變數的重要改變（Go 1.22）

```go
package main

import "fmt"

func main() {
	var funcs []func()
	for i := 0; i < 3; i++ {
		funcs = append(funcs, func() { fmt.Print(i, " ") })
	}
	for _, f := range funcs {
		f()
	}
	fmt.Println()
}
```

輸出：

```text
0 1 2 
```

Go 1.21 以前，所有迭代共用同一個 `i`，上面會印出 `3 3 3`，所以舊文章常見 `i := i` 這種補救寫法。Go 1.22 起**每次迭代都是新變數**。行為由 `go.mod` 的 `go` 版本決定，宣告 `go 1.21` 以下的舊專案仍是舊行為。

## 自我檢測

1. `switch` 的 `case` 執行完會不會繼續往下？
2. 如何用 `for` 寫出 `while (true)`？
3. 維護 `go.mod` 寫著 `go 1.20` 的專案時，迴圈中的閉包要注意什麼？
