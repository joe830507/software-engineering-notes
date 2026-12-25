# 第 4 章　複合型別

## 4.1 陣列

```go
package main

import "fmt"

func main() {
	a := [3]int{1, 2, 3}
	b := a // 陣列是值，整個複製
	b[0] = 99
	fmt.Println(a, b, a == b)

	c := [...]string{2: "C", 0: "A"} // 指定索引，長度自動推算為 3
	fmt.Printf("%q %d\n", c, len(c))
}
```

輸出：

```text
[1 2 3] [99 2 3] false
["A" "" "C"] 3
```

長度是型別的一部分，`[3]int` 和 `[4]int` 是不同型別。日常幾乎都用切片，陣列主要用於固定長度的資料，例如雜湊值 `[32]byte`。

## 4.2 切片：一定要弄懂的型別

切片本身只有三個欄位：**指向底層陣列的指標、長度 `len`、容量 `cap`**。

```text
s1           (ptr, len=5, cap=5) ──► [ 1 | 2 | 3 | 4 | 5 ]
                                           ▲
s2 = s1[1:3] (ptr, len=2, cap=4) ──────────┘
```

複製切片只會複製這三個欄位，底層陣列是共用的：

```go
package main

import (
	"fmt"
	"slices"
)

func main() {
	s1 := []int{1, 2, 3, 4, 5}
	s2 := s1[1:3]
	fmt.Println(s2, len(s2), cap(s2))

	s2[0] = 20 // 共用底層陣列，s1 也會變
	fmt.Println("修改 s2 後：", s1)

	s2 = append(s2, 99) // ⚠️ 容量還夠，直接蓋掉 s1[3]
	fmt.Println("append 後：", s1)

	s3 := s1[1:3:3] // 第三個數字限制容量，append 一定會配置新陣列
	s3 = append(s3, 777)
	fmt.Println("限制容量後：", s1, s3)

	s4 := slices.Clone(s1) // 🆕 1.21：建立獨立的複本
	s4[0] = -1
	fmt.Println("Clone 後：", s1[0], s4[0])
}
```

輸出：

```text
[2 3] 2 4
修改 s2 後： [1 20 3 4 5]
append 後： [1 20 3 99 5]
限制容量後： [1 20 3 99 5] [20 3 777]
Clone 後： 1 -1
```

`append` 的規則：

- 容量足夠：寫入原本的底層陣列，其他共用者**會受影響**。
- 容量不足：配置更大的新陣列並複製過去，從此和原切片脫鉤。
- 因此一定要寫成 `s = append(s, x)`，用回傳值取代原本的切片。

事先知道大小時，用 `make([]T, 0, n)` 預留容量，可以避免反覆擴充。⚠️ 別寫成 `make([]T, n)` 再 `append`，前面會多出 n 個零值。

| 操作 | 寫法 |
| --- | --- |
| 附加多個 | `s = append(s, 1, 2, 3)`、`s = append(s, other...)` |
| 複製 | `slices.Clone(s)` 🆕 1.21 |
| 刪除第 i 個 | `s = slices.Delete(s, i, i+1)` 🆕 1.21 |
| 插入 | `s = slices.Insert(s, i, v)` 🆕 1.21 |
| 排序 | `slices.Sort(s)`、`slices.SortFunc(s, cmp)` 🆕 1.21 |
| 搜尋 | `slices.Contains(s, v)`、`slices.Index(s, v)` 🆕 1.21 |
| 比較 | `slices.Equal(a, b)` 🆕 1.21（切片不能用 `==` 互比） |
| 清空（保留容量） | `s = s[:0]`；元素含指標時先 `clear(s)` 🆕 1.21 |

`nil` 切片可以直接 `append`、`len`、`range`，不需要先初始化。⚠️ 但編碼成 JSON 時，`nil` 切片是 `null`，空切片 `[]int{}` 才是 `[]`。

⚠️ **切片會讓整個底層陣列無法回收**。只要還有一個小切片指著它，GC 就不能釋放任何一部分：

```go
package main

import (
	"fmt"
	"runtime"
	"slices"
)

func heapMB() uint64 { // 回收後仍存活的堆積大小
	runtime.GC()
	var m runtime.MemStats
	runtime.ReadMemStats(&m)
	return m.HeapAlloc / 1_000_000
}

func main() {
	head := make([]byte, 50_000_000)[:10] // 只需要前 10 個位元組
	fmt.Println("子切片：", heapMB(), "MB")
	head = slices.Clone(head)
	fmt.Println("Clone 後：", heapMB(), "MB")
	runtime.KeepAlive(head)

	imgs := []*[10_000_000]byte{new([10_000_000]byte), new([10_000_000]byte)}
	imgs = imgs[:0] // 長度是 0，但底層陣列仍指著兩個大物件
	fmt.Println("s[:0]：", heapMB(), "MB")
	clear(imgs[:cap(imgs)])
	fmt.Println("clear 後：", heapMB(), "MB")
	runtime.KeepAlive(imgs)
}
```

輸出：

```text
子切片： 50 MB
Clone 後： 0 MB
s[:0]： 20 MB
clear 後： 0 MB
```

- 從大檔案或大回應中取出一小段並長期保存時，先 `slices.Clone`。
- `s = s[:0]` 只改長度，不清除元素。元素是指標，或含有指標（字串、切片、map）時，先 `clear(s)` 再縮短，舊物件才能回收。上例因為已經縮短，所以用 `imgs[:cap(imgs)]` 取回完整範圍。

☕ 切片類似 `ArrayList`，但「子切片」更接近 `List.subList()`：是原資料的視窗，不是複本。

## 4.3 map

```go
package main

import (
	"fmt"
	"maps"
	"slices"
)

func main() {
	stock := map[string]int{"apple": 5, "pear": 0}
	stock["fig"] = 7

	n, ok := stock["pear"] // ok 用來區分「值為 0」和「不存在」
	fmt.Println(n, ok)
	n, ok = stock["kiwi"]
	fmt.Println(n, ok)

	delete(stock, "apple") // 鍵不存在也不會出錯

	for _, k := range slices.Sorted(maps.Keys(stock)) { // 🆕 1.23：依鍵排序走訪
		fmt.Print(k, "=", stock[k], " ")
	}
	fmt.Println()

	seen := map[string]struct{}{} // 用 map 當集合，空結構不占空間
	seen["x"] = struct{}{}
	_, exists := seen["x"]
	fmt.Println(exists)

	var m map[string]int // nil map：可以讀，不能寫
	fmt.Println(m["a"], len(m))
	defer func() { fmt.Println("recover：", recover()) }()
	m["a"] = 1
}
```

輸出：

```text
0 true
0 false
fig=7 pear=0 
true
0 0
recover： assignment to entry in nil map
```

- 走訪順序是**不固定的**，需要順序就先排序鍵。
- 鍵必須是可比較的型別：字串、數字、陣列、只含可比較欄位的結構都可以，切片、map、函式不行。
- ⚠️ map 不是並行安全的，同時讀寫可能直接讓程式中止（`fatal error: concurrent map writes`，無法 `recover`）。請搭配 `sync.RWMutex`。
- ⚠️ 不能修改 map 中結構的欄位：`m["a"].Name = "x"` 無法編譯。要整個取出、修改、放回，或讓 map 存指標。
- 事先知道大約的數量時，用 `make(map[K]V, n)` 預留空間，可以省下反覆擴充的成本（實測見 22.5 節）。
- ⚠️ map **只會變大，不會縮小**。實測放入 50 萬筆（每個值 64 位元組）再全部 `delete`，堆積仍占 84 MB，改用 `clear(m)` 也一樣。長期存在的 map（例如快取）經歷尖峰後想釋放記憶體，要換成新的 map。

## 4.4 結構與內嵌

```go
package main

import "fmt"

type Audit struct {
	CreatedBy string
}

func (a Audit) Summary() string { return "建立者：" + a.CreatedBy }

type Order struct {
	ID    string
	Cents int64
	Audit // 內嵌：欄位和方法都會提升到 Order
}

func main() {
	o := Order{
		ID:    "A001",
		Cents: 1050,
		Audit: Audit{CreatedBy: "joe"}, // 各版本通用的寫法
	}
	o2 := Order{ID: "A002", CreatedBy: "amy"} // 🆕 1.27：可直接指定內嵌的欄位
	fmt.Println(o.CreatedBy, o.Summary())
	fmt.Printf("%+v\n", o)
	fmt.Println(o2.CreatedBy)

	copied := o // 整個結構複製
	copied.ID = "B002"
	fmt.Println(o.ID, copied.ID, o == copied)

	point := struct{ X, Y int }{1, 2} // 匿名結構
	fmt.Println(point.X + point.Y)
}
```

輸出：

```text
joe 建立者：joe
{ID:A001 Cents:1050 Audit:{CreatedBy:joe}}
amy
A001 B002 false
3
```

- 初始化時**寫出欄位名稱**，日後增加欄位才不會出錯。
- 內嵌是**組合，不是繼承**：`Order` 不是一種 `Audit`，不能傳給參數型別為 `Audit` 的函式。
- 所有欄位都可比較時，結構才能用 `==`。
- 📕 原書把「在函式內定義的結構型別」稱為匿名結構，而且說只能有一個變數。匿名結構指的是**沒有名稱的結構型別**，和定義的位置無關。函式內用 `type T struct{...}` 定義的仍是具名型別，可以建立任意多個變數。

## 4.5 方法與接收器

```go
package main

import "fmt"

type Account struct{ balance int64 }

func (a *Account) Deposit(cents int64)      { a.balance += cents } // 指標接收器，能修改
func (a Account) BrokenDeposit(cents int64) { a.balance += cents } // ⚠️ 只改到複本
func (a *Account) Balance() int64           { return a.balance }

func main() {
	acc := Account{} // 變數可定址，呼叫時自動變成 (&acc).Deposit
	acc.Deposit(100)
	acc.BrokenDeposit(900)
	fmt.Println(acc.Balance())
}
```

輸出：

```text
100
```

接收器的選擇原則：

1. 需要修改接收器，或結構內含 `sync.Mutex` 這類不可複製的欄位：用指標。
2. 結構很大：用指標。
3. 小型、不可變的值（如 `time.Time`）：用值。
4. 同一個型別的方法**盡量統一**用同一種，不要混用（上例只是為了示範）。

## 4.6 型別轉換、型別斷言、型別 switch

```go
package main

import "fmt"

type UserID string

func describe(v any) string { // any 是 interface{} 的別名，🆕 1.18
	switch x := v.(type) {
	case nil:
		return "nil"
	case int, int64: // 多個型別時，x 仍是 any
		return fmt.Sprintf("整數 %v", x)
	case string:
		return fmt.Sprintf("字串，長度 %d", len(x)) // x 是 string
	case error:
		return "錯誤：" + x.Error()
	default:
		return fmt.Sprintf("未知型別 %T", x)
	}
}

func main() {
	id := UserID("u-1")
	fmt.Println(string(id) == "u-1") // 自訂型別要明確轉換

	fmt.Println(describe(42), describe("hi"), describe(fmt.Errorf("x")), describe(1.5), describe(nil))

	var v any = "text"
	if n, ok := v.(int); !ok { // 一定要用雙回傳值，否則型別不符會 panic
		fmt.Println("不是 int", n)
	}
}
```

輸出：

```text
true
整數 42 字串，長度 2 錯誤：x 未知型別 float64 nil
不是 int 0
```

📕 原書說型別 switch 一定要寫成 `v := x.(type)`。其實不需要取值時，直接寫 `switch x.(type)` 也可以。

## 自我檢測

1. `s := make([]int, 3); s = append(s, 1)` 之後 `s` 的內容是什麼？
2. 函式收到切片後在裡面 `append`，呼叫端看得到新元素嗎？
3. 為什麼 `map[string]User` 不能直接改 `m["a"].Name`？
