# 系統設計文件（SDD）：SQL 產生器

> SDD 回答「**怎麼做**」：架構、模組怎麼拆、資料結構長怎樣、關鍵流程的實作細節。讀者是工程師，可以直接談框架、檔案與函式。v1.0 的內容對應本站實際程式碼。

| 項目 | 內容 |
|---|---|
| 文件版本 | v1.1（2026-12-16） |
| 依據 | [SRS v1.1](#/examples/spec/srs)、[SA v1.1](#/examples/spec/sa) |
| 撰寫 | 系統架構師、前端與後端工程師 |
| 相關決策 | [ADR-001 ~ ADR-003](#/examples/spec/adr) |

## 架構總覽

### 技術選型

| 層 | 技術 | 說明 |
|---|---|---|
| 前端框架 | React 19 + TypeScript | 與本站其他頁面共用 |
| 建置 | Vite | 產出靜態檔案 |
| 路由 | React Router（HashRouter） | GitHub Pages 無法設定伺服器端路由，用 `#/` 避免重新整理 404 |
| 語法上色 | highlight.js（core + sql） | 只載入 SQL 語言，減少體積 |
| 部署 | GitHub Pages + GitHub Actions | push 到 `main` 自動建置部署 |
| 後端（v1.1） | Spring Boot 3、Java 21 | 見 ADR-003 |
| 資料庫（v1.1） | Oracle 19c | 公司既有授權與 DBA 支援 |
| 驗證（v1.1） | 公司 SSO（OIDC），後端驗 JWT | |

### 部署架構

```text
v1.0
  瀏覽器 ──HTTPS──▶ GitHub Pages（靜態檔案）
  └ 所有運算在瀏覽器完成，資料只存 localStorage

v1.1
  瀏覽器 ──HTTPS──▶ GitHub Pages（靜態檔案）
     │
     ├──OIDC──▶ 公司 SSO（取得 Access Token）
     │
     └──HTTPS + Bearer Token──▶ API Gateway
                                   ▼
                          template-service（Spring Boot，2 個實例）
                                   ▼
                          Oracle 19c（SG_ 系列資料表）
```

### 分層

| 層 | 職責 | v1.0 對應 |
|---|---|---|
| 頁面殼層 | 側邊欄、頂部列、路由 | `App.tsx`、`Sidebar.tsx`、`NotePage.tsx` |
| 工具註冊 | 路徑 → 工具元件 | `tools/registry.ts` |
| 畫面元件 | 表單狀態、事件、呈現 | `OracleTableGenerator.tsx` |
| 領域邏輯 | 型別定義、產生 SQL、檢核（純函式） | `generate.ts` |
| 儲存 | 草稿保存 | `localStorage`；v1.1 加上 `templateApi.ts` |

## 模組設計

### 前端檔案結構

```text
src/
├─ navigation.ts                 側邊欄設定；tools 分類指向工具頁
├─ components/
│  └─ NotePage.tsx               先查工具註冊表，找到就渲染工具，否則讀 Markdown
└─ tools/
   ├─ registry.ts                「group/slug」→ 元件
   ├─ tools.css                  工具頁共用樣式
   └─ oracle-table/
      ├─ generate.ts             型別表、generateSql、validate（無 React 依賴）
      ├─ OracleTableGenerator.tsx 畫面
      └─ templateApi.ts          （v1.1）範本 API 用戶端
```

### 工具註冊機制

工具頁不是 Markdown，以註冊表接到既有路由，不另開路由規則（NFR-032）：

```ts
// tools/registry.ts
const tools: Record<string, ComponentType> = {
  'tools/sql-generator/oracle-table': OracleTableGenerator,
}

// components/NotePage.tsx
const Tool = getTool(group, slug)
if (Tool) return <Tool key={`${group}/${slug}`} />
```

新增工具只要兩步：在 `navigation.ts` 加項目、在 `registry.ts` 註冊元件。

### generate.ts 公開介面

| 函式 | 輸入 → 輸出 | 說明 |
|---|---|---|
| `generateSql(t)` | `TableDef` → `string` | 產生完整 DDL |
| `validate(t)` | `TableDef` → `Issue[]` | 回傳錯誤與提醒 |
| `renderType(col)` | `Column` → `string` | 例如 `VARCHAR2(20 CHAR)`、`NUMBER(*,2)` |
| `changeType(col, type)` | `Column` → `Column` | 換型別並清除不適用的設定 |
| `sizeLabels(spec)` | `TypeSpec` → `[string?, string?]` | 長度、小數位輸入框的提示；`undefined` 代表停用 |
| `newColumn`、`emptyTable`、`sampleTable` | — | 建立預設資料 |

全部是純函式：同樣輸入一定得到同樣輸出，不讀寫畫面或儲存，可以直接寫單元測試（NFR-030）。

### 畫面元件

- **單一狀態**：整張表的定義放在一個 `useState<TableDef>`；所有修改都透過 `set`（表格層級）與 `updateCol`（欄位層級）產生新物件，不直接修改。
- **衍生資料用 `useMemo`**：`sql`、`issues`、上色後的 `html` 都由 `table` 推導，不另存狀態，避免不同步。
- **展開狀態分開存**：哪些欄位展開進階設定是純畫面狀態，放在 `expanded`，不保存。
- **游標移動**：新增欄位時把新欄位 id 放進 `useRef`，下一次渲染後找 `[data-col="id"]` 聚焦。

## 資料結構

### TableDef 與 Column

```ts
interface TableDef {
  schema: string
  name: string
  comment: string
  tablespace: string
  pkName: string        // 空白 = 自動命名 PK_表名
  version: number       // 11、12、19、21、23
  upper: boolean        // 名稱轉大寫
  quote: boolean        // 加上雙引號
  drop: boolean         // 先刪除舊表
  ifNotExists: boolean
  columns: Column[]
}

interface Column {
  id: string            // 畫面用的唯一鍵，不輸出
  name: string
  type: string          // TYPES 中的名稱
  size: string          // 保留字串，讓使用者能輸入到一半
  scale: string
  semantics: '' | 'BYTE' | 'CHAR'
  pk: boolean
  notNull: boolean
  unique: boolean
  defaultValue: string
  defaultOnNull: boolean
  identity: '' | 'ALWAYS' | 'BY DEFAULT' | 'BY DEFAULT ON NULL'
  identityStart: string
  identityIncrement: string
  check: string
  fkTable: string
  fkColumn: string
  fkOnDelete: '' | 'CASCADE' | 'SET NULL'
  comment: string
}
```

> `size`、`scale` 用字串而非數字：使用者輸入「-」或清空時不會被強制轉成 0，合法性交給 `validate`。

### 型別表

每種型別以 `TypeSpec` 描述，畫面與產生邏輯都查這張表，新增型別只改一處：

| 屬性 | 用途 | 範例 |
|---|---|---|
| `args` | 參數種類：`none`、`len`、`num`、`prec`、`frac`、`ivl-ym`、`ivl-ds` | `NUMBER` 為 `num` |
| `required` | 長度必填 | `VARCHAR2` |
| `max` | 一般設定下的長度上限 | `VARCHAR2` 4000 |
| `semantics` | 可指定 BYTE／CHAR | `VARCHAR2`、`CHAR` |
| `numeric` | 可設 IDENTITY | `NUMBER`、`INTEGER` |
| `lob` | 不可當主鍵或唯一鍵 | `CLOB`、`BLOB`、`JSON` |
| `since` | 最低支援版本 | `JSON` 21、`BOOLEAN` 23 |
| `defaultSize` | 換到此型別時預帶的長度 | `CHAR` 1 |

### 草稿保存

- 鍵值 `tool:oracle-table`，內容為 `TableDef` 的 JSON。
- 載入時與 `emptyTable()` 合併，每個欄位再經 `newColumn()` 補齊缺漏屬性並重發 id。日後新增屬性時，舊資料也能載入，不需要版本遷移。
- 讀寫包在 `try/catch`，無痕模式或容量不足時靜默略過。

## 關鍵流程

### 產生 SQL

`generateSql` 的步驟：

1. 過濾掉名稱空白的欄位。
2. 計算表格參照名稱：`[SCHEMA.]TABLE`，套用大寫與引號設定。
3. 若勾選刪除舊表，依版本輸出 `DROP TABLE IF EXISTS` 或 PL/SQL 區塊。
4. 先算出每欄的名稱字串與型別字串，取最大寬度，用 `padEnd` 對齊。
5. 每欄依序附加：IDENTITY 子句或 `DEFAULT [ON NULL]`，再附加 `NOT NULL`（`notNull || pk || identity`）。
6. 依序附加主鍵、唯一鍵、CHECK、外鍵約束，名稱由 `cname(prefix, col)` 產生。
7. 附加 `TABLESPACE`、`COMMENT`，字串常值用 `literal()` 把 `'` 轉成 `''`。

### 檢核

`validate` 以一個 `checkIdent(raw, what)` 處理所有識別字：長度（以 UTF-8 bytes 計）→ 引號模式下是否含 `"` → 非引號模式下的字元規則與保留字。其餘依欄位逐項檢查型別、範圍、約束組合，最後檢查跨欄規則（IDENTITY 數量、約束名稱長度）。

### 儲存範本（v1.1）

| 步驟 | 從 → 到 | 動作 |
|---|---|---|
| 1 | 使用者 → 產生器畫面 | 按「存成範本」，填寫名稱、標籤、公開設定後儲存 |
| 2 | 產生器畫面 → templateApi | `save(definition, meta)` |
| 3 | templateApi → template-service | `POST /api/v1/templates`，帶 Bearer Token |
| 4 | template-service | 驗證 JWT、檢查格式與大小、檢查同名 |
| 5 | template-service → Oracle | 同一交易內 `INSERT` 範本與標籤 |
| 6 | template-service → templateApi | `201 Created`，標頭帶 `Location` 與 `ETag`（版本號） |
| 7 | 產生器畫面 | 記住範本 id 與版本，顯示「已儲存」 |

修改時送 `If-Match: 版本號`，伺服器以 `UPDATE … WHERE ID = ? AND VERSION_NO = ?` 實作樂觀鎖；影響筆數為 0 時回 `412`（BR-23）。

## 後端設計（v1.1）

### 套件結構

```text
com.example.sqlgen.template
├─ api/          TemplateController、TemplateRequest/Response、ExceptionHandler
├─ application/  TemplateService（交易邊界、權限檢查）
├─ domain/       Template、TemplateDefinition、Visibility、TemplatePolicy
└─ infra/        TemplateRepository（JdbcClient）、TagRepository、FavoriteRepository
```

- **權限集中在 `TemplatePolicy`**：`canView(user, template)`、`canEdit(user, template)`，Controller 不寫權限判斷。
- **定義內容不解析**：後端只驗證 JSON 結構與大小（NFR-023），不重新產生 SQL；SQL 產生邏輯只存在前端一份（ADR-001）。
- **資料存取用 `JdbcClient`**：查詢以搜尋與分頁為主，直接寫 SQL 比 JPA 容易控制執行計畫。

### 錯誤處理

| 情況 | HTTP | 錯誤碼 |
|---|---|---|
| 欄位驗證失敗 | 400 | `VALIDATION_FAILED` |
| 未登入或 Token 過期 | 401 | `UNAUTHENTICATED` |
| 無權限 | 403 | `FORBIDDEN` |
| 範本不存在或已刪除 | 404 | `TEMPLATE_NOT_FOUND` |
| 同名範本 | 409 | `TEMPLATE_NAME_DUPLICATED` |
| 版本衝突 | 412 | `VERSION_CONFLICT` |
| 內容過大 | 413 | `PAYLOAD_TOO_LARGE` |

格式見 [API 規格書](#/examples/spec/api-spec)。

### 擴充其他方言（v2.0 預留）

把 `generate.ts` 中與 Oracle 相關的部分抽成介面，每種資料庫一個實作，畫面依選擇的方言取用（NFR-031）：

```ts
interface Dialect {
  id: 'oracle' | 'mysql' | 'postgresql'
  types: TypeSpec[]
  versions: { value: number; label: string }[]
  generate(t: TableDef): string
  validate(t: TableDef): Issue[]
}
```

## 異動紀錄

| 版本 | 日期 | 說明 |
|---|---|---|
| v1.0 | 2026-12-02 | 初版：前端架構、模組、資料結構 |
| v1.1 | 2026-12-16 | 新增範本庫的部署架構、後端設計、儲存流程；方言擴充預留 |
