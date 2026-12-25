# 第 20 章　泛型與迭代器（原書沒有的內容）

## 20.1 泛型 🆕 1.18

```go
package main

import (
	"cmp"
	"errors"
	"fmt"
)

// T、U 是型別參數；any 是約束，表示任何型別都可以
func Map[T, U any](in []T, f func(T) U) []U {
	out := make([]U, 0, len(in))
	for _, v := range in {
		out = append(out, f(v))
	}
	return out
}

type Number interface {
	~int | ~int64 | ~float64 // ~ 表示也接受以它為底層型別的自訂型別
}

func Sum[T Number](in ...T) (total T) {
	for _, v := range in {
		total += v
	}
	return total
}

type Cents int64

func MaxOf[T cmp.Ordered](first T, rest ...T) T {
	for _, v := range rest {
		first = max(first, v) // 🆕 1.21：內建 min、max
	}
	return first
}

type Stack[T any] struct{ items []T }

var ErrEmpty = errors.New("堆疊是空的")

func (s *Stack[T]) Push(v T) { s.items = append(s.items, v) }

func (s *Stack[T]) Pop() (T, error) {
	var zero T // 取得 T 的零值
	if len(s.items) == 0 {
		return zero, ErrEmpty
	}
	v := s.items[len(s.items)-1]
	s.items = s.items[:len(s.items)-1]
	return v, nil
}

func main() {
	fmt.Println(Map([]int{1, 2, 3}, func(n int) string { return fmt.Sprintf("#%d", n) }))
	fmt.Println(Sum(Cents(100), Cents(50)), Sum(1.5, 2))
	fmt.Println(MaxOf("b", "c", "a"))

	var s Stack[string]
	s.Push("x")
	fmt.Println(s.Pop())
	_, err := s.Pop()
	fmt.Println(err)
}
```

輸出：

```text
[#1 #2 #3]
150 3.5
c
x <nil>
堆疊是空的
```

使用時機：

- 適合：容器型別、對切片／map 的通用操作、需要保留具體型別的工具函式。
- 不適合：只需要呼叫某個方法時，直接用介面就好。
- 先寫具體版本，出現第二、三次重複時再改成泛型。

☕ 語法類似 Java 泛型，但沒有型別抹除的限制：可以用於 `int` 等基本型別，也能宣告 `var zero T`。沒有 `? extends` 這類萬用字元。

## 20.2 🆕 泛型方法（Go 1.27）

Go 1.27 起，**方法可以有自己的型別參數**，以前只能寫成獨立的函式：

```go
package main

import "fmt"

type List[T any] struct{ items []T }

func (l List[T]) MapTo[U any](f func(T) U) List[U] { // U 是方法自己的型別參數
	var out List[U]
	for _, v := range l.items {
		out.items = append(out.items, f(v))
	}
	return out
}

func main() {
	l := List[int]{items: []int{1, 2, 3}}
	fmt.Println(l.MapTo(func(n int) string { return fmt.Sprintf("<%d>", n) }).items)
}
```

輸出：

```text
[<1> <2> <3>]
```

限制：介面中的方法不能宣告型別參數，泛型方法也不能用來實作介面的方法。

## 20.3 迭代器 🆕 1.23

`for range` 可以走訪函式。自訂的資料來源（分頁 API、資料庫游標）就能用一般迴圈處理，不必一次載入全部：

```go
package main

import (
	"fmt"
	"iter"
	"maps"
	"slices"
)

// Pages 模擬分頁讀取，每次產生頁碼與該頁資料。
func Pages(total, size int) iter.Seq2[int, []int] {
	return func(yield func(int, []int) bool) {
		defer fmt.Println("（清理資源）")
		page := 0
		for start := 1; start <= total; start += size {
			page++
			var rows []int
			for i := start; i <= min(start+size-1, total); i++ {
				rows = append(rows, i)
			}
			if !yield(page, rows) { // 呼叫端 break 時傳回 false，必須停止
				return
			}
		}
	}
}

func main() {
	for page, rows := range Pages(7, 3) {
		fmt.Println(page, rows)
		if page == 2 {
			break
		}
	}

	m := map[string]int{"b": 2, "a": 1}
	fmt.Println(slices.Sorted(maps.Keys(m)), slices.Sorted(maps.Values(m)))
}
```

輸出：

```text
1 [1 2 3]
2 [4 5 6]
（清理資源）
[a b] [1 2]
```

## 自我檢測

1. 約束中的 `~int` 和 `int` 有什麼差別？
2. 迭代器忽略 `yield` 的傳回值會怎樣？
