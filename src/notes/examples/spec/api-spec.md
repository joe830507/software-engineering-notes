# API 規格書：範本庫 API v1

> API 規格書是前後端（或服務之間）的**契約**：路徑、參數、回應格式、錯誤碼都寫死在這裡，雙方各自照著實作，前端可以先用假資料開發。改契約要升版本或公告，不能只改程式。

| 項目 | 內容 |
|---|---|
| 服務 | template-service |
| API 版本 | v1 |
| 文件版本 | v1.0（2026-12-16，草案） |
| 依據 | [SRS](#/examples/spec/srs) FR-100 ~ FR-107、[SDD](#/examples/spec/sdd) |
| 負責人 | 後端工程師 |

## 共通規範

### 基本資訊

| 項目 | 內容 |
|---|---|
| Base URL | `https://api.example.com/sqlgen/api/v1`（測試環境：`https://api-staging.example.com/sqlgen/api/v1`） |
| 協定 | HTTPS，TLS 1.2 以上 |
| 格式 | `application/json; charset=utf-8` |
| 時間 | ISO 8601、UTC，例如 `2026-12-16T08:30:00Z` |
| 命名 | JSON 屬性用 camelCase；列舉值用全大寫，例如 `PUBLIC` |
| 版本 | 路徑帶主版本 `/v1`；只新增選用屬性不算破壞性變更，不升版 |

### 驗證

除標示「免登入」的端點外，都需要帶公司 SSO 取得的 Access Token：

```http
Authorization: Bearer eyJhbGciOiJSUzI1NiIs...
```

| 情況 | 回應 |
|---|---|
| 沒帶 Token 或 Token 無效、過期 | `401` |
| 免登入端點帶了有效 Token | 視為登入者，回應會多出個人化屬性（例如 `favorited`） |

### 分頁

列表端點使用頁碼分頁：

| 參數 | 型別 | 預設 | 說明 |
|---|---|---|---|
| `page` | integer | 0 | 從 0 開始 |
| `size` | integer | 20 | 1–100 |

```json
{
  "items": [],
  "page": 0,
  "size": 20,
  "totalItems": 135,
  "totalPages": 7
}
```

### 錯誤格式

採 RFC 9457（Problem Details），另加 `code` 供程式判斷：

```json
{
  "type": "https://api.example.com/problems/validation-failed",
  "title": "輸入資料驗證失敗",
  "status": 400,
  "code": "VALIDATION_FAILED",
  "detail": "有 2 個欄位不符合規則",
  "instance": "/sqlgen/api/v1/templates",
  "traceId": "4bf92f3577b34da6",
  "errors": [
    { "field": "name", "message": "長度須為 1–100 字" },
    { "field": "tags[2]", "message": "只能包含中英文、數字與 -" }
  ]
}
```

| HTTP | code | 說明 |
|---|---|---|
| 400 | `VALIDATION_FAILED` | 參數或內容不符規則，`errors` 列出各欄位 |
| 401 | `UNAUTHENTICATED` | 未登入或 Token 失效 |
| 403 | `FORBIDDEN` | 已登入但無權限，例如修改他人範本 |
| 404 | `TEMPLATE_NOT_FOUND` | 範本不存在、已刪除，或為他人的私人範本（不透露存在與否） |
| 409 | `TEMPLATE_NAME_DUPLICATED` | 同一擁有者已有同名範本 |
| 412 | `VERSION_CONFLICT` | `If-Match` 版本與目前不符 |
| 413 | `PAYLOAD_TOO_LARGE` | 定義內容超過 256 KB |
| 428 | `PRECONDITION_REQUIRED` | 修改時沒帶 `If-Match` |
| 429 | `TOO_MANY_REQUESTS` | 超過頻率限制，`Retry-After` 標頭指出幾秒後重試 |
| 500 | `INTERNAL_ERROR` | 伺服器錯誤，回報時請附 `traceId` |

### 頻率限制

| 對象 | 限制 |
|---|---|
| 登入者 | 每人每分鐘 120 次 |
| 未登入 | 每個 IP 每分鐘 60 次 |

回應標頭帶 `RateLimit-Limit`、`RateLimit-Remaining`、`RateLimit-Reset`。

## 資料模型

### Template

| 屬性 | 型別 | 說明 |
|---|---|---|
| `id` | integer | 範本編號 |
| `name` | string | 1–100 字 |
| `description` | string \| null | 0–500 字 |
| `visibility` | `PUBLIC` \| `PRIVATE` | 公開或私人 |
| `tags` | string[] | 0–5 個，每個 1–20 字 |
| `owner` | `{ id, name }` | 擁有者 |
| `favoriteCount` | integer | 收藏數 |
| `favorited` | boolean | 目前使用者是否已收藏；未登入時固定 `false` |
| `version` | integer | 版本號，每次修改加 1，用於樂觀鎖 |
| `createdAt`、`updatedAt` | string | ISO 8601 |
| `definition` | TableDefinition | **只在單筆查詢回傳**，列表不含 |

### TableDefinition

與前端產生器的 `TableDef` 相同（見 [SDD 資料結構](#/examples/spec/sdd)），另加 `schemaVersion`。後端只驗證下列項目，其餘屬性原樣保存（[ADR-004](#/examples/spec/adr)）：

| 規則 | 說明 |
|---|---|
| 必須是 JSON 物件 | |
| `schemaVersion` | 必填，目前為 `1` |
| `columns` | 必填陣列，0–500 個元素 |
| 大小 | 序列化後不超過 256 KB |

```json
{
  "schemaVersion": 1,
  "schema": "",
  "name": "EMPLOYEE",
  "comment": "員工基本資料",
  "version": 19,
  "upper": true,
  "quote": false,
  "columns": [
    { "name": "EMP_ID", "type": "NUMBER", "size": "10", "pk": true, "identity": "BY DEFAULT ON NULL", "comment": "員工流水號" },
    { "name": "EMP_NAME", "type": "NVARCHAR2", "size": "50", "notNull": true, "comment": "姓名" }
  ]
}
```

## 端點

### 端點一覽

| 方法 | 路徑 | 說明 | 登入 |
|---|---|---|---|
| GET | `/templates` | 搜尋範本 | 免登入 |
| GET | `/templates/{id}` | 取得單筆範本 | 免登入 |
| POST | `/templates` | 新增範本 | 需要 |
| PUT | `/templates/{id}` | 修改範本 | 需要（擁有者） |
| DELETE | `/templates/{id}` | 刪除範本 | 需要（擁有者） |
| PUT | `/templates/{id}/favorite` | 收藏 | 需要 |
| DELETE | `/templates/{id}/favorite` | 取消收藏 | 需要 |
| GET | `/tags` | 熱門標籤 | 免登入 |
| GET | `/me` | 目前使用者 | 需要 |

### GET /templates

搜尋範本。未登入只回傳公開範本；登入者另外看得到自己的私人範本。

| 參數 | 型別 | 說明 |
|---|---|---|
| `q` | string | 關鍵字，比對名稱與說明，不分大小寫，2–50 字 |
| `tag` | string | 標籤，可重複帶，多個時須全部符合 |
| `owner` | string | `me` 表示只看自己的；需登入 |
| `sort` | string | `updatedAt`（預設，新到舊）、`favoriteCount`（多到少）、`name` |
| `page`、`size` | integer | 見分頁 |

```http
GET /sqlgen/api/v1/templates?q=員工&tag=hr&sort=favoriteCount&page=0&size=20
```

```json
{
  "items": [
    {
      "id": 1024,
      "name": "員工主檔",
      "description": "含 IDENTITY 主鍵、稽核欄位",
      "visibility": "PUBLIC",
      "tags": ["hr", "master"],
      "owner": { "id": "u0123", "name": "王小明" },
      "favoriteCount": 12,
      "favorited": false,
      "version": 3,
      "createdAt": "2026-12-01T02:10:00Z",
      "updatedAt": "2026-12-15T09:42:00Z"
    }
  ],
  "page": 0,
  "size": 20,
  "totalItems": 1,
  "totalPages": 1
}
```

| 狀態 | 情況 |
|---|---|
| 200 | 成功；沒有結果時 `items` 為空陣列 |
| 400 | `q` 長度不符、`size` 超出範圍、`sort` 不是允許值 |
| 401 | `owner=me` 但未登入 |

### GET /templates/{id}

```http
GET /sqlgen/api/v1/templates/1024
```

回應 `200`，內容為完整 Template（含 `definition`），並帶標頭：

```http
ETag: "3"
```

| 狀態 | 情況 |
|---|---|
| 200 | 成功 |
| 404 | 不存在、已刪除、或為他人的私人範本 |

### POST /templates

```http
POST /sqlgen/api/v1/templates
Authorization: Bearer ...
Content-Type: application/json

{
  "name": "員工主檔",
  "description": "含 IDENTITY 主鍵、稽核欄位",
  "visibility": "PUBLIC",
  "tags": ["hr", "master"],
  "definition": { "schemaVersion": 1, "name": "EMPLOYEE", "columns": [] }
}
```

| 欄位 | 必填 | 規則 |
|---|---|---|
| `name` | 是 | 1–100 字；去除前後空白；同一擁有者不重複（不分大小寫） |
| `description` | 否 | 0–500 字 |
| `visibility` | 是 | `PUBLIC` 或 `PRIVATE` |
| `tags` | 否 | 0–5 個；每個 1–20 字，`[\p{L}\p{N}-]+`；自動轉小寫並去重 |
| `definition` | 是 | 見 TableDefinition |

回應 `201 Created`，內容為完整 Template，標頭：

```http
Location: /sqlgen/api/v1/templates/1025
ETag: "1"
```

| 狀態 | 情況 |
|---|---|
| 201 | 成功 |
| 400 | 欄位驗證失敗 |
| 401 | 未登入 |
| 409 | 同名範本 |
| 413 | 定義內容過大 |

### PUT /templates/{id}

整份取代，欄位與 POST 相同。必須帶讀取時的版本號：

```http
PUT /sqlgen/api/v1/templates/1024
If-Match: "3"
```

| 狀態 | 情況 |
|---|---|
| 200 | 成功，`version` 加 1，回傳新的 `ETag` |
| 403 | 不是擁有者 |
| 404 | 不存在或已刪除 |
| 409 | 改名後與自己的其他範本同名 |
| 412 | 版本不符：已被其他人或其他分頁修改，請重新讀取 |
| 428 | 沒帶 `If-Match` |

### DELETE /templates/{id}

軟刪除，30 天後實體刪除。

| 狀態 | 情況 |
|---|---|
| 204 | 成功；對已刪除的範本再刪一次也回 204（冪等） |
| 403 | 不是擁有者 |
| 404 | 不存在 |

### 收藏

```http
PUT    /sqlgen/api/v1/templates/1024/favorite
DELETE /sqlgen/api/v1/templates/1024/favorite
```

| 狀態 | 情況 |
|---|---|
| 204 | 成功；重複收藏或取消未收藏的範本也回 204（冪等） |
| 404 | 範本不存在，或為他人的私人範本 |

### GET /tags

回傳公開範本中使用次數最多的標籤，供搜尋頁顯示。

| 參數 | 型別 | 說明 |
|---|---|---|
| `q` | string | 前綴比對，用於輸入時自動完成 |
| `limit` | integer | 預設 20，最多 50 |

```json
{ "items": [ { "name": "hr", "count": 18 }, { "name": "audit", "count": 11 } ] }
```

### GET /me

```json
{ "id": "u0123", "name": "王小明", "templateCount": 7, "favoriteCount": 4 }
```

## OpenAPI 摘要

### 片段

正式契約以 OpenAPI 3.1 檔案為準（`template-service/openapi.yaml`），由 CI 檢查實作與契約一致。以下為節錄：

```yaml
openapi: 3.1.0
info:
  title: SQL Generator Template API
  version: 1.0.0
servers:
  - url: https://api.example.com/sqlgen/api/v1
paths:
  /templates/{id}:
    put:
      summary: 修改範本
      security: [{ bearerAuth: [] }]
      parameters:
        - { name: id, in: path, required: true, schema: { type: integer } }
        - { name: If-Match, in: header, required: true, schema: { type: string } }
      requestBody:
        required: true
        content:
          application/json:
            schema: { $ref: '#/components/schemas/TemplateRequest' }
      responses:
        '200': { $ref: '#/components/responses/Template' }
        '403': { $ref: '#/components/responses/Problem' }
        '404': { $ref: '#/components/responses/Problem' }
        '412': { $ref: '#/components/responses/Problem' }
components:
  securitySchemes:
    bearerAuth: { type: http, scheme: bearer, bearerFormat: JWT }
  schemas:
    TemplateRequest:
      type: object
      required: [name, visibility, definition]
      properties:
        name: { type: string, minLength: 1, maxLength: 100 }
        description: { type: [string, 'null'], maxLength: 500 }
        visibility: { type: string, enum: [PUBLIC, PRIVATE] }
        tags:
          type: array
          maxItems: 5
          items: { type: string, minLength: 1, maxLength: 20 }
        definition: { $ref: '#/components/schemas/TableDefinition' }
```

## 異動紀錄

| 版本 | 日期 | 說明 |
|---|---|---|
| v1.0 草案 | 2026-12-16 | 初版，待 2027-01-08 設計審查 |
