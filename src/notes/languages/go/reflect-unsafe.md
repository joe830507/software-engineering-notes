# 第 19 章　反射與 unsafe

## 19.1 reflect

反射讓程式在執行期檢視型別，`encoding/json`、ORM、驗證套件都靠它讀取結構標籤。

```go
package main

import (
	"fmt"
	"reflect"
)

type User struct {
	Name string `validate:"required"`
	Age  int
}

func missing(v any) []string {
	rv := reflect.Indirect(reflect.ValueOf(v)) // 若是指標就取出指向的值
	if rv.Kind() != reflect.Struct {
		return nil
	}
	var out []string
	for i := range rv.NumField() {
		f := rv.Type().Field(i)
		if f.Tag.Get("validate") == "required" && rv.Field(i).IsZero() {
			out = append(out, f.Name)
		}
	}
	return out
}

func main() {
	fmt.Println(missing(User{Age: 3}))

	u := User{Name: "Amy"}
	reflect.ValueOf(&u).Elem().FieldByName("Age").SetInt(20) // 必須傳指標才能修改
	fmt.Println(u)

	t := reflect.TypeOf(u)
	fmt.Println(t, t.Kind()) // Type 是具體型別，Kind 是底層種類
	fmt.Println(reflect.DeepEqual([]int{1}, []int{1}), reflect.DeepEqual([]int(nil), []int{}))
}
```

輸出：

```text
[Name]
{Amy 20}
main.User struct
true false
```

- 反射比直接存取慢、沒有編譯期檢查，寫錯就 panic。應用程式碼中很少需要，優先考慮介面或泛型。
- ⚠️ `reflect.DeepEqual` 認為 `nil` 切片和空切片**不相等**。比較切片和 map 請優先用 `slices.Equal`、`maps.Equal`。

## 19.2 unsafe

`unsafe.Pointer` 可以繞過型別系統，只有在和 C 互動或極端的效能最佳化時才用，而且不受 Go 1 相容性保證。一般開發只需要看得懂：

```go
package main

import (
	"fmt"
	"unsafe"
)

type Bad struct {
	A bool
	B int64
	C bool
}

type Good struct { // 欄位由大到小排列，減少對齊造成的空隙
	B int64
	A bool
	C bool
}

func main() {
	fmt.Println(unsafe.Sizeof(Bad{}), unsafe.Sizeof(Good{}))
}
```

輸出（64 位元平台）：

```text
24 16
```

⚠️ 不要把 `uintptr` 存進變數後再轉回指標：`uintptr` 只是整數，垃圾回收不會把它當成參照，原物件可能已經被移動或回收。

## 自我檢測

1. 為什麼 `reflect.ValueOf(u).Field(0).SetString("x")` 會 panic？
