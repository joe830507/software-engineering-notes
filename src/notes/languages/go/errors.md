# 第 6 章　錯誤處理

## 6.1 錯誤就是值

`error` 只是一個介面：

```go
type error interface {
	Error() string
}
```

Go 沒有例外機制。可能失敗的函式把 `error` 當成最後一個傳回值，呼叫端立刻檢查。

## 6.2 包裝、判斷與取出錯誤

```go
package main

import (
	"errors"
	"fmt"
)

var ErrNotFound = errors.New("找不到資料") // 哨兵錯誤，以 Err 開頭

type InsufficientFundsError struct { // 需要附帶資料時，自訂型別
	Need, Have int64
}

func (e *InsufficientFundsError) Error() string {
	return fmt.Sprintf("餘額不足：需要 %d，只有 %d", e.Need, e.Have)
}

func find(id string) error {
	if id == "" {
		return ErrNotFound
	}
	return &InsufficientFundsError{Need: 100, Have: 30}
}

func pay(id string) error {
	if err := find(id); err != nil {
		return fmt.Errorf("付款 %q: %w", id, err) // %w 保留原始錯誤
	}
	return nil
}

func main() {
	err := pay("")
	fmt.Println(err)
	fmt.Println("直接 ==：", err == ErrNotFound)
	fmt.Println("errors.Is：", errors.Is(err, ErrNotFound))

	err = pay("u1")
	var target *InsufficientFundsError
	if errors.As(err, &target) { // 傳統寫法，1.13 起可用
		fmt.Println("還差", target.Need-target.Have)
	}
	if e, ok := errors.AsType[*InsufficientFundsError](err); ok { // 🆕 1.26
		fmt.Println("還差", e.Need-e.Have)
	}

	joined := errors.Join(ErrNotFound, errors.New("連線逾時")) // 🆕 1.20：合併多個錯誤
	fmt.Println(errors.Is(joined, ErrNotFound))
}
```

輸出：

```text
付款 "": 找不到資料
直接 ==： false
errors.Is： true
還差 70
還差 70
true
```

| 需求 | 用法 |
| --- | --- |
| 是不是某個特定的錯誤 | `errors.Is(err, ErrXxx)` |
| 是不是某種型別，並取出欄位 | `errors.As` 或 `errors.AsType` 🆕 1.26 |
| 加上說明，並保留原因 | `fmt.Errorf("...: %w", err)` |
| 加上說明，但**不想**讓呼叫端依賴底層錯誤 | `fmt.Errorf("...: %v", err)` |

## 6.3 撰寫錯誤的慣例

- 英文錯誤訊息用小寫開頭、結尾不加標點，因為會被串接在其他訊息中。
- 每一層加上**這一層才知道的資訊**（操作名稱、ID），不要只寫 "failed"。
- 錯誤**只處理一次**：要嘛記錄日誌，要嘛往上傳，不要兩者都做。
- 不要比對錯誤字串。

⚠️ 經典陷阱：傳回具體型別的 nil 指標，介面不會是 `nil`。

```go
package main

import "fmt"

type MyErr struct{}

func (*MyErr) Error() string { return "my error" }

func bad() error {
	var e *MyErr // nil 指標
	return e     // 介面裡有型別資訊，所以介面不是 nil
}

func good() error {
	return nil // 沒有錯誤就直接傳回 nil
}

func main() {
	fmt.Println(bad() == nil, good() == nil)
}
```

輸出：

```text
false true
```

## 6.4 panic 與 recover

```go
package main

import "fmt"

func safely(f func()) (err error) {
	defer func() {
		if r := recover(); r != nil { // recover 只在 defer 的函式中有效
			err = fmt.Errorf("攔截到 panic: %v", r)
		}
	}()
	f()
	return nil
}

func main() {
	fmt.Println(safely(func() {
		var s []int
		_ = s[5]
	}))
	fmt.Println(safely(func() { panic("狀態不一致") }))
	fmt.Println(safely(func() {}))
}
```

輸出：

```text
攔截到 panic: runtime error: index out of range [5] with length 0
攔截到 panic: 狀態不一致
<nil>
```

- `panic` 只用於**程式本身的錯誤**（索引越界、不可能發生的狀態）或啟動階段的致命問題。使用者輸入錯誤、網路失敗都該傳回 `error`。
- 函式庫不應該讓 `panic` 傳到呼叫端。
- ⚠️ `recover` 只能攔截**同一個 goroutine** 的 panic。你自己啟動的 goroutine 若 panic 而沒有攔截，**整個程式**都會結束。
- `net/http` 伺服器會自動攔截請求處理函式的 panic，但不包含你在裡面另外啟動的 goroutine。
- 🆕 1.21 起，`panic(nil)` 會變成 `*runtime.PanicNilError`，所以 `recover()` 傳回 `nil` 就代表沒有 panic。

☕ `error` 對應「預期中的失敗」，`panic` 對應 Java 的 `Error` 或程式錯誤型的 `RuntimeException`。不要把 `panic`/`recover` 當成 `throw`/`catch` 用。

## 自我檢測

1. `%w` 和 `%v` 的差別是什麼？
2. 為什麼 `err == ErrNotFound` 在錯誤被包裝後會失效？
3. 在主程式寫 `defer recover()`，能不能攔截其他 goroutine 的 panic？
