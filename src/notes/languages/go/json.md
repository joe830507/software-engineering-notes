# 第 11 章　JSON

## 11.1 編碼與解碼

```go
package main

import (
	"encoding/json"
	"fmt"
	"time"
)

type Item struct {
	SKU string `json:"sku"`
	Qty int    `json:"qty"`
}

type Order struct {
	ID       string    `json:"id"`
	Items    []Item    `json:"items"`
	Note     string    `json:"note,omitempty"`   // 空字串時省略
	PaidAt   time.Time `json:"paid_at,omitzero"` // 🆕 1.24：零值時省略
	Discount *int      `json:"discount"`         // 指標可區分 null 和 0
	Password string    `json:"-"`                // 永遠不輸出
	Total    int64     `json:"total,string"`     // 以字串表示，避免 JavaScript 失去精確度
	NoTag    bool      // 沒有標籤也會輸出，鍵就是欄位名
	internal int       // 小寫欄位：完全忽略
}

func main() {
	o := Order{ID: "A001", Discount: new(0), Password: "secret", Total: 9007199254740993, internal: 1}
	b, err := json.MarshalIndent(o, "", "  ")
	if err != nil {
		panic(err)
	}
	fmt.Println(string(b))

	var got Order
	err = json.Unmarshal([]byte(`{"ID":"B002","items":[{"sku":"X","qty":2}],"unknown":1,"discount":null}`), &got)
	fmt.Println(got.ID, got.Items, got.Discount == nil, err)

	err = json.Unmarshal([]byte(`{"id": 123}`), &got)
	fmt.Println(err != nil)
}
```

輸出：

```text
{
  "id": "A001",
  "items": null,
  "discount": 0,
  "total": "9007199254740993",
  "NoTag": false
}
B002 [{X 2}] true <nil>
true
```

- 📕 原書說「帶有標籤的欄位才會被加入」、「多重欄位都沒有標籤會全數忽略」。這是錯的：**所有公開欄位都會輸出**，標籤只是用來改名或加選項（見上例的 `NoTag`）。
- `omitempty` 對結構型別無效（例如 `time.Time`），請改用 `omitzero`。
- 解碼時鍵名不分大小寫，未知的鍵預設忽略。
- `nil` 切片輸出成 `null`（見上例的 `items`）。要輸出 `[]`，就初始化成空切片。

## 11.2 串流與嚴格模式

處理 HTTP 內容或檔案時用 `Decoder`／`Encoder`，直接接 `io.Reader`／`io.Writer`：

```go
package main

import (
	"encoding/json"
	"fmt"
	"strings"
)

func main() {
	dec := json.NewDecoder(strings.NewReader(`{"name":"Amy","agee":30}`))
	dec.DisallowUnknownFields() // 拒絕未知欄位，能及早發現打錯的鍵
	var u struct {
		Name string `json:"name"`
		Age  int    `json:"age"`
	}
	fmt.Println(dec.Decode(&u) != nil)

	var m map[string]any // 結構未知時
	_ = json.Unmarshal([]byte(`{"n": 9007199254740993, "tags": ["a"]}`), &m)
	fmt.Printf("%T %.0f %T\n", m["n"], m["n"], m["tags"]) // ⚠️ 數字變成 float64

	var m2 map[string]any // 不要重複解碼到已填值的 map，否則舊鍵會被保留
	dec = json.NewDecoder(strings.NewReader(`{"n": 9007199254740993}`))
	dec.UseNumber() // 保留原始數字
	_ = dec.Decode(&m2)
	fmt.Println(m2["n"])
}
```

輸出：

```text
true
float64 9007199254740992 []interface {}
9007199254740993
```

⚠️ 解碼到 `any` 時，數字一律是 `float64`，超過 2⁵³ 的整數（例如雪花 ID）會失真。

## 11.3 🆕 encoding/json/v2（Go 1.27）

Go 1.27 正式加入 `encoding/json/v2`，預設比 v1 更嚴格且修正了幾個常見地雷：拒絕重複的鍵、拒絕無效的 UTF-8、欄位名稱比對**區分大小寫**、`nil` 切片與 `nil` map 預設輸出為 `[]` 與 `{}`（不再是 `null`），`omitempty` 也改依編碼後的空值判斷。舊的 `encoding/json` 底層同樣改用新實作，行為維持相容，但**錯誤訊息文字可能不同**，所以測試不要比對訊息內容。舊 API 會持續支援，不需要急著遷移。

## 11.4 gob

`encoding/gob` 是 Go 專用的二進位格式，只適合 Go 程式之間交換資料。跨語言的服務請用 JSON 或 Protocol Buffers。

## 自我檢測

1. 為什麼 API 的 64 位元 ID 常用字串傳輸？
2. `omitempty` 和 `omitzero` 的差異？
3. 如何區分「沒有傳 `discount`」和「傳了 0」？
