# 第 21 章　綜合實作：REST 服務

把前面的內容組合起來：路由、JSON、錯誤對應、並行安全、逾時、日誌、優雅關閉、測試，全部只用標準函式庫。

`go.mod`：

```text
module example.com/todo

go 1.27.0
```

`store.go`：

```go
package main

import (
	"context"
	"errors"
	"sync"
)

var ErrNotFound = errors.New("找不到待辦事項")

type Todo struct {
	ID    int64  `json:"id"`
	Title string `json:"title"`
	Done  bool   `json:"done"`
}

// MemoryStore 是記憶體版本的儲存區，可並行使用。
type MemoryStore struct {
	mu     sync.RWMutex
	nextID int64
	items  map[int64]Todo
}

func NewMemoryStore() *MemoryStore {
	return &MemoryStore{items: map[int64]Todo{}}
}

func (s *MemoryStore) Create(_ context.Context, title string) (Todo, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.nextID++
	t := Todo{ID: s.nextID, Title: title}
	s.items[t.ID] = t
	return t, nil
}

func (s *MemoryStore) Get(_ context.Context, id int64) (Todo, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	t, ok := s.items[id]
	if !ok {
		return Todo{}, ErrNotFound
	}
	return t, nil
}
```

`api.go`：

```go
package main

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"strconv"
	"strings"
	"time"
)

// Store 由使用端定義，換成資料庫版本時不必修改這個檔案。
type Store interface {
	Create(ctx context.Context, title string) (Todo, error)
	Get(ctx context.Context, id int64) (Todo, error)
}

type API struct {
	store Store
	log   *slog.Logger
}

func (a *API) Routes() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusNoContent)
	})
	mux.HandleFunc("POST /todos", a.create)
	mux.HandleFunc("GET /todos/{id}", a.get)
	return a.logging(mux)
}

func (a *API) create(w http.ResponseWriter, r *http.Request) {
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<20)) // 最多 1 MB
	dec.DisallowUnknownFields()
	var in struct {
		Title string `json:"title"`
	}
	if err := dec.Decode(&in); err != nil {
		if _, ok := errors.AsType[*http.MaxBytesError](err); ok {
			a.writeError(w, http.StatusRequestEntityTooLarge, "請求內容過大")
			return
		}
		a.writeError(w, http.StatusBadRequest, "JSON 格式錯誤")
		return
	}
	if err := dec.Decode(&struct{}{}); !errors.Is(err, io.EOF) {
		a.writeError(w, http.StatusBadRequest, "JSON 尾端不可有多餘內容")
		return
	}
	if in.Title = strings.TrimSpace(in.Title); in.Title == "" {
		a.writeError(w, http.StatusUnprocessableEntity, "title 不可為空")
		return
	}
	t, err := a.store.Create(r.Context(), in.Title)
	if err != nil {
		a.handleError(w, r, err)
		return
	}
	w.Header().Set("Location", "/todos/"+strconv.FormatInt(t.ID, 10))
	a.writeJSON(w, http.StatusCreated, t)
}

func (a *API) get(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		a.writeError(w, http.StatusBadRequest, "id 必須是整數")
		return
	}
	t, err := a.store.Get(r.Context(), id)
	if err != nil {
		a.handleError(w, r, err)
		return
	}
	a.writeJSON(w, http.StatusOK, t)
}

// handleError 集中把內部錯誤對應到 HTTP 狀態碼，不把細節洩漏給客戶端。
func (a *API) handleError(w http.ResponseWriter, r *http.Request, err error) {
	if errors.Is(err, ErrNotFound) {
		a.writeError(w, http.StatusNotFound, ErrNotFound.Error())
		return
	}
	a.log.ErrorContext(r.Context(), "未預期的錯誤", "err", err, "path", r.URL.Path)
	a.writeError(w, http.StatusInternalServerError, "伺服器內部錯誤")
}

func (a *API) writeError(w http.ResponseWriter, status int, msg string) {
	a.writeJSON(w, status, map[string]string{"error": msg})
}

func (a *API) writeJSON(w http.ResponseWriter, status int, v any) {
	b, err := json.Marshal(v) // 先編碼再送出狀態碼，失敗時才來得及改回 500
	if err != nil {
		a.log.Error("編碼回應失敗", "err", err)
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusInternalServerError)
		_, _ = w.Write([]byte("{\"error\":\"伺服器內部錯誤\"}\n"))
		return
	}
	w.Header().Set("Content-Type", "application/json") // 標頭要在 WriteHeader 之前設定
	w.WriteHeader(status)
	if _, err := w.Write(append(b, '\n')); err != nil {
		a.log.Error("寫入回應失敗", "err", err)
	}
}

func (a *API) logging(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		next.ServeHTTP(w, r)
		a.log.Info("request", "method", r.Method, "path", r.URL.Path, "took", time.Since(start))
	})
}
```

`main.go`：

```go
package main

import (
	"cmp"
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"
)

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	if err := run(logger); err != nil { // 邏輯放在 run，裡面的 defer 才會執行
		logger.Error("服務異常結束", "err", err)
		os.Exit(1)
	}
}

func run(logger *slog.Logger) error {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	api := &API{store: NewMemoryStore(), log: logger}
	srv := &http.Server{
		Addr:              cmp.Or(os.Getenv("ADDR"), ":8080"), // 🆕 1.22：第一個非零值
		Handler:           api.Routes(),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       10 * time.Second,
		WriteTimeout:      15 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	errCh := make(chan error, 1) // 有緩衝，即使沒人讀取也不會洩漏 goroutine
	go func() {
		logger.Info("服務啟動", "addr", srv.Addr)
		errCh <- srv.ListenAndServe()
	}()

	select {
	case err := <-errCh: // 啟動失敗，例如埠號被占用
		return err
	case <-ctx.Done():
	}

	logger.Info("開始關閉")
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := srv.Shutdown(shutdownCtx); err != nil { // 停止接新請求，並等待處理中的請求完成
		return err
	}
	if err := <-errCh; !errors.Is(err, http.ErrServerClosed) {
		return err
	}
	logger.Info("已完成關閉")
	return nil
}
```

`api_test.go`：

```go
package main

import (
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
)

func newTestAPI() http.Handler {
	return (&API{store: NewMemoryStore(), log: slog.New(slog.DiscardHandler)}).Routes() // 🆕 1.24
}

func do(h http.Handler, method, path, body string) *httptest.ResponseRecorder {
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(method, path, strings.NewReader(body)))
	return rec
}

func TestAPI(t *testing.T) {
	h := newTestAPI()
	tests := []struct {
		name, method, path, body string
		status                   int
		contains                 string
	}{
		{"建立", "POST", "/todos", `{"title":"學 Go"}`, 201, `"id":1`},
		{"查詢", "GET", "/todos/1", "", 200, `學 Go`},
		{"不存在", "GET", "/todos/99", "", 404, `找不到`},
		{"id格式錯誤", "GET", "/todos/abc", "", 400, `整數`},
		{"空標題", "POST", "/todos", `{"title":"  "}`, 422, `title`},
		{"未知欄位", "POST", "/todos", `{"titel":"x"}`, 400, `JSON`},
		{"方法不允許", "DELETE", "/todos/1", "", 405, ``},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			rec := do(h, tt.method, tt.path, tt.body)
			if rec.Code != tt.status || !strings.Contains(rec.Body.String(), tt.contains) {
				t.Errorf("得到 %d %s，預期 %d 且包含 %q", rec.Code, rec.Body, tt.status, tt.contains)
			}
		})
	}
}

func TestConcurrentCreate(t *testing.T) { // 搭配 -race 驗證並行安全
	h := newTestAPI()
	var wg sync.WaitGroup
	for range 50 {
		wg.Go(func() { do(h, "POST", "/todos", `{"title":"x"}`) })
	}
	wg.Wait()
	if rec := do(h, "GET", "/todos/50", ""); rec.Code != http.StatusOK {
		t.Errorf("預期有 50 筆，狀態碼卻是 %d", rec.Code)
	}
}
```

執行 `go test -race -v .` 的輸出（節錄，時間以 0.00s 取代）：

```text
--- PASS: TestAPI (0.00s)
    --- PASS: TestAPI/建立 (0.00s)
    --- PASS: TestAPI/查詢 (0.00s)
    --- PASS: TestAPI/不存在 (0.00s)
    --- PASS: TestAPI/id格式錯誤 (0.00s)
    --- PASS: TestAPI/空標題 (0.00s)
    --- PASS: TestAPI/未知欄位 (0.00s)
    --- PASS: TestAPI/方法不允許 (0.00s)
--- PASS: TestConcurrentCreate (0.00s)
PASS
ok  	example.com/todo	0.00s
```

實際啟動服務，用 `curl` 建立並查詢一筆資料，再送出 `SIGTERM`（省略 `Date` 標頭，日誌只列出 `msg`）：

```text
HTTP/1.1 201 Created
Content-Type: application/json
Location: /todos/1
Content-Length: 39

{"id":1,"title":"學 Go","done":false}
{"id":1,"title":"學 Go","done":false}
結束代碼 0
"msg":"服務啟動"
"msg":"request"
"msg":"request"
"msg":"開始關閉"
"msg":"已完成關閉"
```

要正式上線還缺：身分驗證、持久化儲存、指標監控、速率限制。效能分析端點與容器的記憶體設定見[第 22 章](#/languages/go/performance)。

## 延伸練習

1. 加入 `GET /todos`（支援分頁）和 `PATCH /todos/{id}`。
2. 用第 13 章的 `database/sql` 實作 `Store`，`api.go` 應該不需要修改。
3. 寫一個替身 `Store` 永遠傳回錯誤，測試 500 回應沒有洩漏內部訊息。
4. 加入產生 request ID 的中介層，用 `context` 傳到日誌。
5. 用 17.3 節的 Dockerfile 打包。
