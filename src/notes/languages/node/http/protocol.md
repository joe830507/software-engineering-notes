# HTTP 協定基礎

前端角度的 HTTP、快取與跨來源問題，另見 JavaScript 的[網路與安全](#/languages/javascript/advanced/web-network-security)。

## 請求與回應模型

**HTTP（Hypertext Transfer Protocol，超文本傳輸協定）** 是全球資訊網（Web）上瀏覽器、行動 App 與後端伺服器彼此溝通的標準規則。它採用典型的 **主從式架構（Client–Server）**：

- **客戶端（Client）**：主動發起請求的一方，例如瀏覽器、手機 App、前端 `fetch()`、Postman 或終端機的 `curl`。
- **伺服器端（Server）**：持續監聽某個連接埠（Port），等待請求進來、處理業務邏輯（如讀寫資料庫）並回傳結果的一方——也就是我們用 Node.js 撰寫的程式。

```mermaid
sequenceDiagram
    participant C as 客戶端 (瀏覽器 / App / curl)
    participant S as Node.js HTTP 伺服器 (Port 3000)

    Note over C,S: 1. 先透過 DNS 將網域轉成 IP，並建立 TCP 連線 (HTTPS 另加 TLS 加密)
    C->>S: 2. 發送 HTTP Request (方法 + 路徑 + Headers + Body)
    Note over S: 3. 解析請求、執行路由邏輯、存取資料
    S-->>C: 4. 回傳 HTTP Response (狀態碼 + Headers + Body)
    Note over C: 5. 渲染畫面或解析 JSON 資料
```

### 三個新手必懂的網路基礎名詞

| 名詞 | 一句話解釋 | 範例／補充 |
| :--- | :--- | :--- |
| **URL（統一資源定位符）** | 告訴客戶端「去哪一台主機、哪一個入口、找哪一項資源」的完整網址 | `https://example.com:8080/api/notes?done=false#top` |
| **Port（連接埠）** | 同一台電腦上用來區分不同網路服務的「門牌分機號碼」（範圍 `0`～`65535`） | HTTP 預設 `80`、HTTPS 預設 `443`；本機開發常用 `3000`、`8000`、`8080` |
| **HTTPS** | HTTP 加上 **TLS/SSL** 加密層，防止資料在網路傳輸途中被竊聽或竄改 | 正式環境一律使用 HTTPS（實務上常由 Nginx、Cloudflare 或雲端 Load Balancer 終止 TLS，再轉發給 Node.js） |

> **核心特性：HTTP 是「無狀態（Stateless）」的！**
> 伺服器預設**不會記住**上一個請求是誰發的。每個 Request 都必須是獨立且資訊完整的。因此，如果伺服器想知道「這個人剛剛是不是已經登入過？」，就必須透過 Cookie/Session 或 Token（如 JWT）在每次請求中自行帶上身分憑證——細節見 [Session 與 JWT](#/languages/node/security/session-jwt)。

### 拆解一條 URL 的結構

```text
https://api.example.com:8080/api/notes?done=false&limit=10#list
└─┬─┘   └─────┬───────┘ └─┬┘ └───┬───┘ └────────┬────────┘ └─┬─┘
協定        主機名稱    Port   路徑      查詢字串          片段
(protocol)  (hostname)  (port) (pathname) (search / query) (hash)
```

> **關鍵細節**：URL 最後的 `#list`**（fragment / hash）只會留在瀏覽器端使用，不會被送到伺服器**！伺服器實際收到的請求目標（Request Target）只包含路徑與查詢字串：`/api/notes?done=false&limit=10`。

## 報文結構

無論你用什麼語言寫後端，在 TCP 連線裡傳輸的 HTTP/1.1 訊息本質上就是**符合固定格式的純文字（加上選填的二進位 Body）**，而且兩者都由「**四個區塊**」組成：

```text
1. 起始行（Start Line）
2. 標頭區（Headers：多行 Key: Value）
3. 空行（\r\n，用來嚴格分隔 Headers 與 Body）
4. 主體（Body：選填，實際傳送的資料，如 JSON、HTML、表單、圖片）
```

### HTTP Request 範例（客戶端傳給伺服器）

```http
POST /api/notes HTTP/1.1
Host: localhost:3000
Content-Type: application/json
Accept: application/json
Content-Length: 42

{"title":"學會 HTTP 協定與伺服器"}
```

- **請求行（Request Line）**：`POST`（方法） + `/api/notes`（路徑） + `HTTP/1.1`（協定版本）。
- **請求標頭（Headers）**：告訴伺服器額外資訊（例如主機名稱、Body 是 JSON 格式、希望收到什麼格式的回應、資料有幾個 bytes）。
- **請求主體（Body）**：通常是 `POST`、`PUT`、`PATCH` 等需要傳送資料時才會有；`GET` 請求一般**沒有** Body。

### HTTP Response 範例（伺服器回傳給客戶端）

```http
HTTP/1.1 201 Created
Content-Type: application/json; charset=utf-8
Content-Length: 71
Date: Fri, 25 Dec 2026 14:30:00 GMT

{"data":{"id":3,"title":"學會 HTTP 協定與伺服器","done":false}}
```

- **狀態行（Status Line）**：`HTTP/1.1`（版本） + `201`（狀態碼） + `Created`（原因短語，供人類閱讀）。
- **回應標頭（Headers）**：告訴客戶端回應內容的格式、編碼、快取規則、長度等。
- **回應主體（Body）**：實際回傳的 HTML 頁面、JSON 資料、檔案或錯誤訊息。

## HTTP 方法

HTTP 方法表達了客戶端「**想對這項資源做什麼動作**」。後端 API 設計通常會遵守這五個核心方法的語意（對應資料庫的 CRUD）：

| 方法 | 常見用途 | 對應 CRUD | 是否有 Body | 安全性（Safe） | 冪等性（Idempotent） |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **`GET`** | 讀取／查詢資源 | Read | 通常無 | ✅ | ✅ |
| **`POST`** | **新增**資源或觸發非冪等動作（如登入、送出訂單） | Create | 通常有 | ❌ | ❌ |
| **`PUT`** | **完整替換**整筆資源（沒帶到的欄位通常會被清空或覆蓋） | Update / Replace | 通常有 | ❌ | ✅ |
| **`PATCH`** | **局部更新**資源的部分欄位（只改你有傳的欄位） | Update（部分） | 通常有 | ❌ | 視實作而定 |
| **`DELETE`** | **刪除**指定資源 | Delete | 通常無 | ❌ | ✅ |

> **補充：什麼是「安全性（Safe）」與「冪等性（Idempotent）」？**
> - **安全性（Safe）**：呼叫這個方法**不會改變伺服器上的資源狀態**（例如 `GET` 只負責查詢）。
> - **冪等性（Idempotent）**：**同一個請求執行 1 次跟重複執行 10 次，伺服器最終留下的狀態結果完全一樣**。
>   - 想像一下：使用者網路卡頓連按了兩次送出：
>     - `POST /api/orders`（**不冪等**）→ 可能不小心建立出 **2 筆重複訂單**！
>     - `PUT /api/notes/5` 把標題改成 `"完成"`（**冪等**）→ 跑 1 次或 10 次，記事 5 號的標題都是 `"完成"`。
>     - `DELETE /api/notes/5`（**冪等**）→ 記事 5 號最後就是「不存在」（即使第二次回傳 `404` 告知已找不到，伺服器狀態結果依然一致）。
> - 其他偶爾會看到的方法：**`HEAD`**（跟 `GET` 相同但只要 Headers、不要 Body，常用來檢查檔案是否存在或大小）、**`OPTIONS`**（查詢伺服器支援哪些方法，也是瀏覽器 **CORS 預檢請求**會自動發送的方法）。

### `PUT` vs `PATCH` 具體差異

假設資料庫有一筆記事：`{ "id": 1, "title": "買牛奶", "done": false, "note": "全脂" }`

- 用 **`PATCH /api/notes/1`** 傳 `{ "done": true }`：
  - 結果只改 `done`，其他欄位保留：`{ "id": 1, "title": "買牛奶", "done": true, "note": "全脂" }`。
- 用 **`PUT /api/notes/1`** 傳 `{ "title": "買豆漿", "done": true }`：
  - 語意上是**整筆覆蓋替換**，沒提供的 `note` 欄位通常會被重設為 `null` / 預設值（或伺服器要求客戶端必須補齊所有必填欄位，否則回 `400`）。

## 狀態碼

伺服器會用一個 **3 位數狀態碼**，精準告訴客戶端「這次請求結果如何」。先記住五大分類：

| 區間 | 類別 | 意義 |
| :---: | :--- | :--- |
| **`1xx`** | Informational | 資訊性回應，處理中（如 `101 Switching Protocols` 升級成 WebSocket） |
| **`2xx`** | Success | **成功！** 請求已順利接收並處理 |
| **`3xx`** | Redirection | **重新導向**（需要客戶端去另一個 URL 取得資源，或使用快取） |
| **`4xx`** | Client Error | **客戶端錯誤**（通常是你傳的資料、權限或網址有問題） |
| **`5xx`** | Server Error | **伺服器端錯誤**（後端程式當掉、未捕捉例外或上游服務異常） |

### 後端開發最常用的狀態碼速查

| 狀態碼 | 名稱 | 意思與使用時機 |
| :---: | :--- | :--- |
| **`200`** | `OK` | 請求成功（`GET` 查詢、`PATCH`/`PUT` 更新成功最常用） |
| **`201`** | `Created` | **資源建立成功**（`POST` 新增成功後回傳，通常附上新建立的資源與 `Location` Header） |
| **`204`** | `No Content` | 請求成功，但**不需要回傳任何 Body**（`DELETE` 刪除成功非常常見） |
| `301` / `302` | `Moved Permanently` / `Found` | 永久／暫時重新導向（搭配 `Location` Header 指定新網址） |
| `304` | `Not Modified` | 資源沒有更新，告訴瀏覽器直接使用本機快取 |
| **`400`** | `Bad Request` | **請求格式或內容有誤**（例如 JSON 語法壞掉、缺必填欄位、參數型別錯誤） |
| **`401`** | `Unauthorized` | **未通過身分驗證**（你還沒登入、沒帶 Token，或 Token 已過期／無效） |
| **`403`** | `Forbidden` | **已知道你是誰，但你沒有權限**（例如一般會員想呼叫管理員刪除 API） |
| **`404`** | `Not Found` | **找不到資源或路由**（網址打錯，或查詢的 `id` 不存在） |
| `405` | `Method Not Allowed` | 路徑存在，但不支援你用的 HTTP 方法（例如對只開放 `GET` 的路由發 `DELETE`） |
| `409` | `Conflict` | 資源狀態衝突（例如註冊時 Email 已被使用） |
| `413` | `Payload Too Large` | 上傳的 Request Body 超過伺服器允許的大小上限 |
| `422` | `Unprocessable Content` | 語法正確（是合法 JSON），但**欄位值驗證失敗**（例如密碼太短；也有團隊統一回 `400`） |
| `429` | `Too Many Requests` | 請求太頻繁，觸發限流（Rate Limiting） |
| **`500`** | `Internal Server Error` | **伺服器內部未預期錯誤**（程式拋出未處理的 Bug、資料庫斷線等） |
| `502` / `503` | `Bad Gateway` / `Service Unavailable` | 反向代理連不上後端服務，或伺服器暫時過載／維護中 |

> **新手面試必考：`401` vs `403` 怎麼分？**
> 雖然 `401` 的英文名字叫 `Unauthorized`，但它的實際語意其實是 **Unauthenticated**（未驗證身分）！
> - **`401`**：你沒帶識別證（或識別證過期），大樓保全**不知道你是誰** → 請先登入。
> - **`403`**：你刷了識別證，保全**知道你是誰**，但你的門禁等級**進不去機房** → 換帳號或申請權限也無效（除非管理員幫你開權限）。

> **新手易踩陷阱**：千萬不要「不管成功或失敗，全都回 `200 OK` 然後在 JSON 裡面寫 `{ "success": false }`」！善用正確的 HTTP 狀態碼，瀏覽器、前端工具（如 `fetch` 的 `res.ok`）、快取層與監控系統才能正確判斷請求成敗。

## Headers

Headers 就像是信封袋上寫的寄送說明（Metadata），讓雙方不用拆開 Body 就先知道怎麼解讀這份訊息。

| 常見 Header | 方向 | 用途說明 | 範例 |
| :--- | :---: | :--- | :--- |
| **`Content-Type`** | 雙向 | **Body 的資料格式與字元編碼**（MIME Type） | `application/json; charset=utf-8`、`text/html; charset=utf-8`、`multipart/form-data` |
| **`Accept`** | Request | 客戶端希望收到的回應格式 | `application/json` |
| **`Authorization`** | Request | 攜帶身分驗證憑證 | `Bearer eyJhbGciOi...` |
| **`Content-Length`** | 雙向 | Body 的位元組長度（Bytes） | `128` |
| **`Host`** | Request | 目標伺服器網域與 Port（HTTP/1.1 必填） | `localhost:3000` |
| **`User-Agent`** | Request | 發起請求的瀏覽器或工具資訊 | `Mozilla/5.0 ...` 或 `curl/8.x` |
| **`Cookie`** / **`Set-Cookie`** | 雙向 | 傳遞與設定 Cookie（常用於 Session 管理） | `Set-Cookie: sid=abc; HttpOnly; Secure` |
| **`Cache-Control`** | 雙向 | 控制瀏覽器與 CDN 如何快取回應 | `no-store`、`public, max-age=3600` |
| **`Location`** | Response | 搭配 `3xx` 重新導向或 `201` 回傳新資源位置 | `/api/notes/3` |

> **小細節**：HTTP Header 名稱是**大小寫不敏感**的（`Content-Type` 與 `content-type` 等價）。因此在 Node.js 中，`req.headers` 物件的所有 key **都會被自動轉成全小寫**——你必須讀 `req.headers['content-type']`，讀 `req.headers['Content-Type']` 會拿到 `undefined`！

## 用 curl 觀察報文

除了瀏覽器 DevTools 的 **Network（網路）** 分頁之外，後端工程師最常直接用 `curl` 測試 API（`-i` 會連同 Response Headers 一起印出，`-X` 指定方法，`-H` 加標頭，`-d` 帶 Body）：

```bash
# macOS / Linux / Git Bash
curl -i http://localhost:3000/api/notes

# 用 --data-binary @- 從標準輸入讀取 Body（在中文版 Windows 的 Git Bash 用 -d 直接帶中文，伺服器會收到亂碼）
echo '{"title":"測試記事"}' | curl -i -X POST http://localhost:3000/api/notes \
  -H "Content-Type: application/json" \
  --data-binary @-
```

> **Windows PowerShell 特別提醒**：在 Windows PowerShell 5.1 中，`curl` 預設是 `Invoke-WebRequest` 的別名，參數語法跟真正的 curl 完全不同！查詢時請明確改打 **`curl.exe`**；要傳送含中文的 JSON 時，則建議用 PowerShell 內建的 **`Invoke-RestMethod`**（或使用 Node.js 內建的 `fetch()`、VS Code REST Client、Postman、Thunder Client）：
> ```powershell
> curl.exe -i http://localhost:3000/api/notes
> Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/notes -ContentType 'application/json; charset=utf-8' -Body '{"title":"測試記事"}'
> ```
> 不建議用 `curl.exe -d '{\"title\":\"測試記事\"}'`：在中文版 Windows 的 PowerShell 5.1 實測，中文會以 Big5 編碼送出，**伺服器存到的就是亂碼**；標題含空格時，這種跳脫寫法也會出錯。
