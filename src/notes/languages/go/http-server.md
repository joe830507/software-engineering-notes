# 第 15 章　HTTP 伺服器

## 15.1 路由 🆕 Go 1.22

原書寫作時，標準函式庫的路由不支援 HTTP 方法和路徑參數，書中在第 17 章示範了 `gorilla/mux`。Go 1.22 起內建就有這些功能：

```go
package main

import (
	"fmt"
	"net/http"
	"net/http/httptest"
)

func main() {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /orders/{id}", func(w http.ResponseWriter, r *http.Request) {
		fmt.Fprint(w, "訂單 ", r.PathValue("id"))
	})
	mux.HandleFunc("GET /orders/latest", func(w http.ResponseWriter, r *http.Request) {
		fmt.Fprint(w, "最新訂單") // 較明確的樣式優先，與註冊順序無關
	})
	mux.HandleFunc("GET /{$}", func(w http.ResponseWriter, r *http.Request) {
		fmt.Fprint(w, "首頁") // {$} 表示只比對 "/"
	})

	for _, t := range [][2]string{
		{"GET", "/"}, {"GET", "/orders/42"}, {"GET", "/orders/latest"},
		{"POST", "/orders/42"}, {"GET", "/nope"},
	} {
		rec := httptest.NewRecorder() // 不開埠就能測試 handler
		mux.ServeHTTP(rec, httptest.NewRequest(t[0], t[1], nil))
		fmt.Printf("%s %s → %d %q\n", t[0], t[1], rec.Code, rec.Body)
	}
}
```

輸出：

```text
GET / → 200 "首頁"
GET /orders/42 → 200 "訂單 42"
GET /orders/latest → 200 "最新訂單"
POST /orders/42 → 405 "Method Not Allowed\n"
GET /nope → 404 "404 page not found\n"
```

- 樣式 `/` 會接住所有沒有比對到的路徑，只想處理首頁請寫 `/{$}`。
- 需要更多功能時可考慮 `chi`，它和標準的 `http.Handler` 完全相容。Gin、Echo 則有自己的 Context 型別。

## 15.2 請求資料

```go
package main

import (
	"fmt"
	"net/http/httptest"
)

func main() {
	r := httptest.NewRequest("GET", "/?name=a,b&name=c&page=2", nil)
	q := r.URL.Query()
	fmt.Printf("%q %q %q\n", q["name"], q.Get("page"), q.Get("missing"))
}
```

輸出：

```text
["a,b" "c"] "2" ""
```

📕 原書說用 `?name=名字1,名字2` 可以傳入多個值。逗號不是分隔符號，那只是**一個**含逗號的字串；多個值要重複寫參數：`?name=a&name=c`。

## 15.3 中介層（middleware）

中介層就是「接收 handler、傳回 handler」的函式：

```go
package main

import (
	"fmt"
	"net/http"
	"net/http/httptest"
)

func logging(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		fmt.Println("→", r.Method, r.URL.Path)
		next.ServeHTTP(w, r)
		fmt.Println("← 完成")
	})
}

func requireToken(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") == "" {
			http.Error(w, "未授權", http.StatusUnauthorized)
			return // ⚠️ 別忘了 return，否則會繼續往下執行
		}
		next.ServeHTTP(w, r)
	})
}

func main() {
	hello := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		fmt.Fprint(w, "hello")
	})
	h := logging(requireToken(hello))

	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest("GET", "/x", nil))
	fmt.Println(rec.Code)
}
```

輸出：

```text
→ GET /x
← 完成
401
```

☕ 用途等同 Servlet Filter 或 Spring 的 `HandlerInterceptor`，但只是普通的函式組合，沒有框架與註解。

## 15.4 模板與靜態檔案

```go
package main

import (
	"html/template"
	"os"
)

// 模板在啟動時解析一次就好，不要在每次請求時解析
var page = template.Must(template.New("page").Parse(
	`<h1>{{.Title}}</h1>{{range .Items}}<li>{{.}}</li>{{else}}<p>沒有資料</p>{{end}}
`))

func main() {
	type data struct {
		Title string
		Items []string
	}
	_ = page.Execute(os.Stdout, data{"<script>alert(1)</script>", []string{"A", "B"}})
	_ = page.Execute(os.Stdout, data{Title: "空"})
}
```

輸出：

```text
<h1>&lt;script&gt;alert(1)&lt;/script&gt;</h1><li>A</li><li>B</li>
<h1>空</h1><p>沒有資料</p>
```

- 產生網頁一定用 `html/template`，它會依內容位置自動跳脫，防止 XSS。`text/template` 不會。
- `{{if .X}}` 判斷的是「非空值」：`0`、`""`、`false`、`nil`、長度 0 的集合都算假。
- 靜態檔案：`mux.Handle("GET /static/", http.StripPrefix("/static/", http.FileServer(http.Dir("static"))))`。

## 15.5 正式環境的必要設定

- ⚠️ `http.ListenAndServe(":8080", nil)` 沒有任何逾時，容易被慢速連線耗盡資源。請建立 `http.Server` 並設定 `ReadHeaderTimeout`、`ReadTimeout`、`WriteTimeout`、`IdleTimeout`。
- 用 `http.MaxBytesReader` 限制請求內容大小。
- 用 `srv.Shutdown(ctx)` 優雅關閉，完整寫法見第 21 章。
- 正式服務避免使用 `http.DefaultServeMux`，任何匯入的套件都可能在上面註冊路徑（例如 `net/http/pprof`）。
- handler 會在各自的 goroutine 並行執行，共用的資料要加鎖。
- 🆕 1.25 的 `http.CrossOriginProtection` 可擋下跨站請求偽造（CSRF）。

## 自我檢測

1. `WriteHeader` 可以呼叫兩次嗎？要在寫入 Body 之前還是之後設定標頭？
2. 為什麼 handler 中修改一般的 `map` 欄位很危險？
