# 第 14 章　HTTP 客戶端

## 14.1 正確的基本寫法

範例用 `httptest` 在程式內啟動測試伺服器，不需要外部網路：

```go
package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"time"
)

type Client struct {
	base string
	http *http.Client
}

func (c *Client) Echo(ctx context.Context, msg string) (string, error) {
	body, err := json.Marshal(map[string]string{"message": msg})
	if err != nil {
		return "", err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.base+"/echo", bytes.NewReader(body))
	if err != nil {
		return "", err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer demo-token")

	resp, err := c.http.Do(req)
	if err != nil {
		return "", fmt.Errorf("呼叫 echo: %w", err)
	}
	defer resp.Body.Close() // 一定要關閉，否則連線會洩漏

	if resp.StatusCode != http.StatusOK { // 4xx、5xx 不會產生 err
		b, _ := io.ReadAll(io.LimitReader(resp.Body, 1024))
		return "", fmt.Errorf("echo 回應 %d: %s", resp.StatusCode, bytes.TrimSpace(b))
	}
	var out struct {
		Message string `json:"message"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&out); err != nil {
		return "", fmt.Errorf("解析回應: %w", err)
	}
	return out.Message, nil
}

func main() {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var in map[string]string
		_ = json.NewDecoder(r.Body).Decode(&in)
		switch in["message"] {
		case "slow":
			time.Sleep(300 * time.Millisecond)
		case "bad":
			http.Error(w, "不接受的內容", http.StatusBadRequest)
			return
		}
		_ = json.NewEncoder(w).Encode(in)
	}))
	defer srv.Close()

	c := &Client{base: srv.URL, http: &http.Client{Timeout: 5 * time.Second}}

	fmt.Println(c.Echo(context.Background(), "hi"))
	_, err := c.Echo(context.Background(), "bad")
	fmt.Println(err)

	ctx, cancel := context.WithTimeout(context.Background(), 50*time.Millisecond)
	defer cancel()
	_, err = c.Echo(ctx, "slow")
	fmt.Println("逾時：", errors.Is(err, context.DeadlineExceeded))
}
```

輸出：

```text
hi <nil>
echo 回應 400: 不接受的內容
逾時： true
```

## 14.2 重點

- ⚠️ `http.Get` 使用的 `http.DefaultClient` **沒有逾時**，對方不回應就會永遠卡住。正式環境一定要設定 `Timeout` 或使用 `context`。
- `http.Client` 可並行使用並會重用連線，建立一次、共用即可。
- 連線要重用，Body 必須讀完並 `Close`。🆕 1.27 起 HTTP/1 的 `Close` 會自動讀掉剩餘內容，但最多只讀 256 KB、50 毫秒；超過的話連線就會被丟棄。Go 1.26 以前要自己先 `io.Copy(io.Discard, resp.Body)`。
- 📕 原書說 `Response.Body` 符合 `io.Writer`。它是 `io.ReadCloser`，只能讀；伺服器端寫回應用的是 `http.ResponseWriter`。
- 上傳檔案用 `mime/multipart` 的 `multipart.NewWriter`，記得在送出前 `Close` 這個 writer，並用 `FormDataContentType()` 設定標頭。
- 重試只適用於可重複執行的請求（GET，或帶有冪等鍵的 POST），而且要有次數上限與退避時間。
- 查詢參數用 `url.Values` 組合，不要自己串字串：

```go
package main

import (
	"fmt"
	"net/url"
)

func main() {
	q := url.Values{}
	q.Set("name", "王 小明")
	q.Add("tag", "a&b")
	fmt.Println("https://example.com/search?" + q.Encode())
}
```

輸出：

```text
https://example.com/search?name=%E7%8E%8B+%E5%B0%8F%E6%98%8E&tag=a%26b
```

## 自我檢測

1. 伺服器回應 500 時，`http.Get` 傳回的 `err` 是什麼？
2. `Client.Timeout` 和 `context` 逾時如何取捨？
