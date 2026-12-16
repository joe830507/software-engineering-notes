# 循序圖（Sequence Diagram）：儲存範本

> 循序圖把「**誰在什麼時候呼叫誰**」攤在時間軸上：橫向是參與的物件，縱向是時間，由上往下讀。它最適合說明跨模組、跨服務的互動，例如一次 API 呼叫從前端一路走到資料庫、再帶著結果回來的過程。

| 項目 | 內容 |
|---|---|
| 分類 | 行為圖 |
| 常見對應文件 | [SA](#/examples/spec/sa)、[SDD](#/examples/spec/sdd)、[API 規格書](#/examples/spec/api-spec) |
| 本例情境 | UC-05 儲存範本：新增範本、覆蓋範本 |
| 引用編號 | BR-20 範本名稱不重複、BR-23 樂觀鎖 |

## 符號

### 基本元素

| 元素 | 畫法 | 說明 |
|---|---|---|
| 參與者／物件（Lifeline） | 上方方框 + 往下的直線 | 方框寫物件名稱，直線代表它存在的時間 |
| 同步呼叫 | 實線 + 實心箭頭 `────►` | 呼叫方**等待**對方回應才繼續 |
| 非同步訊息 | 實線 + 開放箭頭 `────>` | 送出後不等待，例如發送事件到佇列 |
| 回應 | 虛線箭頭 `◄╌╌╌╌` | 把結果帶回呼叫方；不重要時可省略 |
| 自我呼叫 | 從自己出發、繞回自己 `──┐ ◄─┘` | 物件內部的步驟，例如驗證 |
| 啟動條（Activation） | 生命線上的細長方框 | 物件正在處理的期間；文字圖中省略 |

### 組合片段（Combined Fragment）

用方框把一段訊息框起來，左上角標示運算子：

| 運算子 | 意義 | 程式對應 |
|---|---|---|
| `alt` | 多選一，每段以 `[條件]` 區隔 | `if / else if / else` |
| `opt` | 條件成立才執行 | 沒有 `else` 的 `if` |
| `loop` | 重複執行 | `for`、`while` |
| `par` | 各段平行執行 | 同時發出多個請求 |
| `ref` | 引用另一張循序圖 | 呼叫一個已經畫過的流程 |

## 範例

### 參與者

| 名稱 | 實際對應 | 所在位置 |
|---|---|---|
| Member | 已登入的成員 | 瀏覽器前 |
| Editor | `OracleTableGenerator.tsx` 產生器畫面 | 前端 |
| templateApi | `templateApi.ts` 範本 API 用戶端 | 前端 |
| Controller | `TemplateController` | template-service |
| Service | `TemplateService`（交易邊界、權限檢查） | template-service |
| Oracle | `SG_TEMPLATE`、`SG_TEMPLATE_TAG` | 資料庫 |

> 為了讓圖聚焦，省略了 API Gateway 與 Repository。需要時可以加回來，或用 `ref` 指向另一張圖。

### 新增範本（POST）

```text
     ┌────────┐        ┌────────┐      ┌─────────────┐   ┌────────────┐      ┌─────────┐       ┌────────┐
     │ Member │        │ Editor │      │ templateApi │   │ Controller │      │ Service │       │ Oracle │
     └────┬───┘        └────┬───┘      └──────┬──────┘   └──────┬─────┘      └────┬────┘       └────┬───┘
          │                 │                 │                 │                 │                 │
          │ 1. save(name, tags, visibility)   │                 │                 │                 │
          │────────────────►│                 │                 │                 │                 │
          │                 │ 2. create(definition, meta)       │                 │                 │
          │                 │────────────────►│                 │                 │                 │
          │                 │                 │ 3. POST /templates                │                 │
          │                 │                 │────────────────►│                 │                 │
          │                 │                 │                 │ 4. verify JWT, validate           │
          │                 │                 │                 │──┐              │                 │
          │                 │                 │                 │◄─┘              │                 │
          │                 │                 │                 │ 5. create(user, req)              │
          │                 │                 │                 │────────────────►│                 │
          │                 │                 │                 │                 │ 6. SELECT by name
          │                 │                 │                 │                 │────────────────►│
          │                 │                 │                 │                 │ 7. count        │
          │                 │                 │                 │                 │◄╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌│
 ┌─ alt [count > 0] ─────────────────────────────────────────────────────────────────────────────────────────┐
 │        │                 │                 │                 │ 8. DuplicatedName                 │        │
 │        │                 │                 │                 │◄╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌│                 │        │
 │        │                 │                 │ 9. 409 NAME_DUPLICATED            │                 │        │
 │        │                 │                 │◄╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌│                 │                 │        │
 │        │                 │ 10. ApiError    │                 │                 │                 │        │
 │        │                 │◄╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌│                 │                 │                 │        │
 │        │ 11. show "name exists"            │                 │                 │                 │        │
 │        │◄╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌│                 │                 │                 │                 │        │
 ├ ─ [count = 0] ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ┤
 │        │                 │                 │                 │                 │ 12. INSERT (1 tx)        │
 │        │                 │                 │                 │                 │────────────────►│        │
 │        │                 │                 │                 │                 │ 13. id = 1025   │        │
 │        │                 │                 │                 │                 │◄╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌│        │
 │        │                 │                 │                 │ 14. Template(v1)│                 │        │
 │        │                 │                 │                 │◄╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌│                 │        │
 │        │                 │                 │ 15. 201 Created, ETag "1"         │                 │        │
 │        │                 │                 │◄╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌│                 │                 │        │
 │        │                 │ 16. { id: 1025, version: 1 }      │                 │                 │        │
 │        │                 │◄╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌│                 │                 │                 │        │
 │        │ 17. show "saved"│                 │                 │                 │                 │        │
 │        │◄╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌│                 │                 │                 │                 │        │
 └───────────────────────────────────────────────────────────────────────────────────────────────────────────┘
          │                 │                 │                 │                 │                 │
```

| 步驟 | 說明 | 規則／規格 |
|---|---|---|
| 1 ~ 3 | 使用者填好名稱、標籤、公開設定後儲存；前端帶 Bearer Token 呼叫 API | [POST /templates](#/examples/spec/api-spec) |
| 4 | Controller 驗證 Token 與請求格式，失敗直接回 401／400（圖中省略） | |
| 6 ~ 7 | 查詢同一擁有者是否已有同名範本（不分大小寫、不含已刪除） | BR-20 |
| 8 ~ 11 | 同名：回 `409 TEMPLATE_NAME_DUPLICATED`，畫面提示「名稱重複」並保留對話框內容 | SA UC-05 例外 4b |
| 12 ~ 17 | 在同一交易內寫入範本與標籤，回 `201`，標頭帶 `ETag: "1"`；前端記住 id 與版本 | SDD 儲存範本流程 |

### 覆蓋範本（PUT）與版本衝突

```text
     ┌────────┐        ┌────────┐      ┌─────────────┐   ┌────────────┐      ┌─────────┐       ┌────────┐
     │ Member │        │ Editor │      │ templateApi │   │ Controller │      │ Service │       │ Oracle │
     └────┬───┘        └────┬───┘      └──────┬──────┘   └──────┬─────┘      └────┬────┘       └────┬───┘
          │                 │                 │                 │                 │                 │
          │ 1. save() [overwrite]             │                 │                 │                 │
          │────────────────►│                 │                 │                 │                 │
          │                 │ 2. update(1024, def, version=3)   │                 │                 │
          │                 │────────────────►│                 │                 │                 │
          │                 │                 │ 3. PUT /templates/1024            │                 │
          │                 │                 │────────────────►│                 │                 │
          │                 │                 │                 │ 4. update(user, id, req, 3)       │
          │                 │                 │                 │────────────────►│                 │
          │                 │                 │                 │                 │ 5. canEdit(user)│
          │                 │                 │                 │                 │──┐              │
          │                 │                 │                 │                 │◄─┘              │
          │                 │                 │                 │                 │ 6. UPDATE WHERE v=3
          │                 │                 │                 │                 │────────────────►│
          │                 │                 │                 │                 │ 7. rows         │
          │                 │                 │                 │                 │◄╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌│
 ┌─ alt [rows = 0] ──────────────────────────────────────────────────────────────────────────────────────────┐
 │        │                 │                 │                 │ 8. VersionConflict                │        │
 │        │                 │                 │                 │◄╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌│                 │        │
 │        │                 │                 │ 9. 412 VERSION_CONFLICT           │                 │        │
 │        │                 │                 │◄╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌│                 │                 │        │
 │        │                 │ 10. ConflictError                 │                 │                 │        │
 │        │                 │◄╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌│                 │                 │                 │        │
 │        │ 11. reload / save as new?         │                 │                 │                 │        │
 │        │◄╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌│                 │                 │                 │                 │        │
 ├ ─ [rows = 1] ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─┤
 │        │                 │                 │                 │ 12. Template(v4)│                 │        │
 │        │                 │                 │                 │◄╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌│                 │        │
 │        │                 │                 │ 13. 200 OK, ETag "4"              │                 │        │
 │        │                 │                 │◄╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌│                 │                 │        │
 │        │                 │ 14. { version: 4 }                │                 │                 │        │
 │        │                 │◄╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌│                 │                 │                 │        │
 │        │ 15. show "saved"│                 │                 │                 │                 │        │
 │        │◄╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌│                 │                 │                 │                 │        │
 └───────────────────────────────────────────────────────────────────────────────────────────────────────────┘
          │                 │                 │                 │                 │                 │
```

| 步驟 | 說明 | 規則／規格 |
|---|---|---|
| 1 ~ 3 | 畫面記得載入時的版本 3，以 `If-Match: "3"` 送出 | [PUT /templates/{id}](#/examples/spec/api-spec) |
| 5 | `TemplatePolicy` 確認目前使用者是擁有者，否則回 403（圖中省略） | SDD 後端設計 |
| 6 ~ 7 | `UPDATE … WHERE TEMPLATE_ID = :id AND VERSION_NO = 3`，以影響筆數判斷是否衝突 | BR-23 |
| 8 ~ 11 | 0 筆：範本已被其他人或其他分頁改過，回 `412`；畫面讓使用者選「重新載入」或「另存新範本」 | SA UC-05 替代 4a |
| 12 ~ 15 | 1 筆：版本加 1，回 `200` 與新的 `ETag: "4"` | |

> 衝突判斷放在 `UPDATE` 的 `WHERE` 條件裡，而不是先 `SELECT` 版本再 `UPDATE`：後者在兩個請求同時進來時仍會互相覆蓋。

### PlantUML

```text
@startuml
actor Member
participant Editor
participant templateApi
participant Controller
participant Service
database Oracle

Member -> Editor : save(name, tags, visibility)
Editor -> templateApi : create(definition, meta)
templateApi -> Controller : POST /templates
Controller -> Controller : verify JWT, validate
Controller -> Service : create(user, req)
Service -> Oracle : SELECT by name
Oracle --> Service : count

alt count > 0
  Service --> Controller : DuplicatedName
  Controller --> templateApi : 409 TEMPLATE_NAME_DUPLICATED
  templateApi --> Editor : ApiError
  Editor --> Member : 顯示「名稱重複」
else count = 0
  Service -> Oracle : INSERT template + tags (1 tx)
  Oracle --> Service : id = 1025
  Service --> Controller : Template(v1)
  Controller --> templateApi : 201 Created, ETag "1"
  templateApi --> Editor : { id: 1025, version: 1 }
  Editor --> Member : 顯示「已儲存」
end
@enduml
```

## 撰寫要點

### 一張圖畫一個情境

循序圖最常見的失敗是「什麼都想畫」：成功、失敗、重試、逾時全塞進一張，結果 `alt` 套 `alt`，沒人看得懂。

| 做法 | 說明 |
|---|---|
| 先畫主要成功路徑 | 讀者先理解正常情況怎麼走 |
| 重要的例外才用 `alt` | 本例只畫同名、版本衝突這兩個**業務上**的分支 |
| 共通錯誤寫在表格 | 401、400、403 每支 API 都有，寫一次在規格書即可 |
| 不同情境分開畫 | 新增與覆蓋分成兩張，而不是用 `alt` 合在一起 |

### 訊息怎麼寫

| 層級 | 訊息寫法 | 範例 |
|---|---|---|
| 給 PM、SA 看 | 業務動作 | 「儲存範本」、「檢查是否同名」 |
| 給工程師看（SDD） | 方法呼叫、HTTP、SQL 摘要 | `create(user, req)`、`POST /templates` |
| 給串接方看（API Spec） | HTTP 方法、路徑、狀態碼、重要標頭 | `PUT /templates/1024`、`If-Match: "3"`、`412` |

> 同一張圖裡用同一個層級。一半寫「儲存範本」、一半寫 `INSERT SG_TEMPLATE`，讀者會不知道該用哪個角度看。

### 常見錯誤

- **回應箭頭畫成實線**：實線是呼叫，虛線是回應。混用會讓人以為 Service 主動呼叫了 Controller。
- **箭頭往上畫**：時間只會往下走，所有箭頭都是水平的。想表達「之後才回來」，就畫在更下面。
- **參與者順序隨意**：依呼叫的先後由左到右排列（使用者在最左、資料庫在最右），箭頭大多會往右，讀起來最順。
- **把流程分支畫成循序圖**：只有一個物件在做事、重點是判斷條件時，請改畫[活動圖](#/examples/uml/activity)。
