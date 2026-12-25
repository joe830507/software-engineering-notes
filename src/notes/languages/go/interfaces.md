# 第 7 章　介面

## 7.1 隱性實作

```go
package main

import "fmt"

type Notifier interface { // 介面由使用的一方定義，越小越好
	Notify(msg string) error
}

type Email struct{ to string }

func (e Email) Notify(msg string) error {
	fmt.Println("寄信給", e.to, "：", msg)
	return nil
}

type SMS struct{ sent int }

func (s *SMS) Notify(msg string) error { // 指標接收器
	s.sent++
	fmt.Println("簡訊 #", s.sent, "：", msg)
	return nil
}

var _ Notifier = (*SMS)(nil) // 編譯期檢查 *SMS 有實作介面

func broadcast(msg string, ns ...Notifier) {
	for _, n := range ns {
		if err := n.Notify(msg); err != nil {
			fmt.Println(err)
		}
	}
}

func main() {
	broadcast("出貨了", Email{"a@example.com"}, &SMS{})
}
```

輸出：

```text
寄信給 a@example.com ： 出貨了
簡訊 # 1 ： 出貨了
```

- 沒有 `implements` 關鍵字，**方法集合符合就算實作**。
- 指標接收器的方法只屬於 `*T`。所以 `SMS{}` 不能當成 `Notifier`，`&SMS{}` 才行；值接收器的方法則 `T` 和 `*T` 都有。
- 編譯期檢查那一行是慣用寫法，重構時能及早發現方法簽章不符。

☕ 和 Java 最大的差別：Go 的介面通常由**使用者**這端定義，只列出自己需要的一兩個方法，不需要實作方知道它的存在。因此不必先為每個類別開一個介面。

## 7.2 設計原則

1. **接受介面，傳回具體型別**。參數用介面讓呼叫端有彈性；傳回結構讓日後增加方法不會破壞相容性。
2. 介面越小越好。標準函式庫最有用的介面多半只有一個方法：`io.Reader`、`io.Writer`、`error`、`fmt.Stringer`。
3. 有第二個實作（或測試需要替身）時再抽介面，不用一開始就設計。

## 7.3 io.Reader：介面的最佳示範

同一個函式可以處理字串、檔案、HTTP 內容：

```go
package main

import (
	"bufio"
	"fmt"
	"io"
	"strings"
)

func countLines(r io.Reader) (int, error) {
	sc := bufio.NewScanner(r)
	n := 0
	for sc.Scan() {
		n++
	}
	return n, sc.Err() // 別忘了檢查掃描過程的錯誤
}

func main() {
	fmt.Println(countLines(strings.NewReader("a\nb\nc")))
	// 也能傳入 *os.File、http.Request.Body、bytes.Buffer ...
}
```

輸出：

```text
3 <nil>
```

⚠️ `bufio.Scanner` 單行上限預設 64 KB，超過會得到 `bufio.ErrTooLong`，可用 `sc.Buffer()` 調高。

## 7.4 空介面 any

`any`（🆕 1.18，等同 `interface{}`）能裝任何值，代價是失去編譯期檢查，取用前必須做型別斷言。優先順序是：具體型別 → 有方法的介面 → 泛型（第 20 章）→ `any`。

📕 原書寫作時 Go 還沒有泛型。許多書中用 `interface{}` 加型別斷言的例子，現在用泛型更合適。

## 自我檢測

1. 為什麼把 `SMS{}` 傳給 `Notifier` 參數會編譯失敗？
2. 「接受介面，傳回結構」有什麼好處？
