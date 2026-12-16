# 類別圖（Class Diagram）：資料結構與範本模組

> 類別圖描述程式的**靜態結構**：有哪些類別（或介面）、各有哪些屬性與方法、彼此之間是繼承、實作、組成還是依賴。它是最接近程式碼的 UML 圖，常放在 SDD 的低階設計（LLD），讓工程師在動手前就對齊模組的形狀。

| 項目 | 內容 |
|---|---|
| 分類 | 結構圖 |
| 常見對應文件 | [SDD（LLD）](#/examples/spec/sdd) |
| 本例範圍 | 前端 `generate.ts` 的資料結構與 v2.0 方言介面；後端範本模組 |
| 對應程式 | 前端與[工具頁](#/tools/sql-generator/oracle-table)的實際程式一致；後端為 v1.1 設計 |

## 符號

### 類別方框

類別分三格：名稱、屬性、方法。不需要時可以省略下面兩格。

```text
┌──────────────────────────────┐
│ «interface»                  │  ← 構造型：interface、enumeration、abstract…
│ TemplateRepository           │  ← 名稱；抽象類別用斜體或 {abstract}
├──────────────────────────────┤
│ - id: long                   │  ← 屬性：可見性 名稱: 型別
│ + name: String               │
├──────────────────────────────┤
│ + findById(id): Template     │  ← 方法：可見性 名稱(參數): 回傳型別
│ + insert(t: Template): long  │
└──────────────────────────────┘
```

| 可見性 | 符號 | Java／TypeScript |
|---|---|---|
| 公開 | `+` | `public` |
| 私有 | `-` | `private` |
| 保護 | `#` | `protected` |
| 套件 | `~` | Java 不寫修飾字（package-private） |

### 關係

由弱到強排列：

| 關係 | 畫法 | 意義 | 程式對應 |
|---|---|---|---|
| 依賴（Dependency） | 虛線 + 開放箭頭 `╌╌╌►` | 暫時用到：參數、區域變數、回傳值 | `validate(t: TableDef)` |
| 關聯（Association） | 實線 `────►` | 長期持有對方的參照 | 欄位 `private Repository repo` |
| 聚合（Aggregation） | 空心菱形 `◊────` | 整體與部分，部分**可以獨立存在** | 方言引用共用的型別表 |
| 組成（Composition） | 實心菱形 `♦────` | 整體與部分，部分**隨整體消滅** | 資料表與它的欄位 |
| 一般化（Generalization） | 實線 + 空心三角形 `────▷` | 繼承 | `extends` |
| 實現（Realization） | 虛線 + 空心三角形 `╌╌╌▷` | 實作介面 | `implements` |

> 菱形畫在「整體」那一端，三角形指向「父類別或介面」。多重性（`1`、`0..*`、`1..*`）寫在線的兩端，表示「一個 A 對應幾個 B」。

## 範例

### 前端資料結構

```text
┌─────────────────────────────┐ 1          0..* ┌─────────────────────────────┐
│ «interface»                 │                 │ «interface»                 │
│ TableDef                    │♦───────────────►│ Column                      │
├─────────────────────────────┤     columns     ├─────────────────────────────┤
│ + schema: string            │                 │ + id: string                │
│ + name: string              │                 │ + name: string              │
│ + version: number           │                 │ + type: string              │
│ + upper: boolean            │                 │ + size: string              │
│ + quote: boolean            │                 │ + pk: boolean               │
│ + columns: Column[]         │                 │ + identity: Identity        │
│ ...                         │                 │ ...                         │
└─────────────────────────────┘                 └──────────────┬──────────────┘
               ▲                                               ┆
               ┆ «use»                                         ┆ type = TypeSpec.name
               ┆                                               ▼
┌──────────────┴──────────────┐ 1             * ┌─────────────────────────────┐
│ «interface»                 │                 │ «interface»                 │
│ Dialect                (v2) │◊───────────────►│ TypeSpec                    │
├─────────────────────────────┤      types      ├─────────────────────────────┤
│ + id: DialectId             │                 │ + name: string              │
│ + types: TypeSpec[]         │                 │ + args: ArgKind             │
├─────────────────────────────┤                 │ + max?: number              │
│ + generate(t): string       │                 │ + lob?: boolean             │
│ + validate(t): Issue[]      │╌╌╌╌╌╌╌╌┐        │ + since?: number            │
└─────────────────────────────┘        ┆        └─────────────────────────────┘
               ∆                       ┆ «create»
               ┆                       ▼
       ┌╌╌╌╌╌╌╌┴╌╌╌╌╌╌╌┐             ┌───────────────────────┐
       ┆               ┆             │ «interface»           │
┌──────┴────────┐ ┌────┴─────────┐   │ Issue                 │
│ OracleDialect │ │ MySqlDialect │   ├───────────────────────┤
└───────────────┘ └──────────────┘   │ + level: error | warn │
                                     │ + msg: string         │
                                     └───────────────────────┘
```

| 關係 | 種類 | 為什麼這樣畫 |
|---|---|---|
| TableDef ♦── Column | 組成，`1` 對 `0..*` | 欄位不能脫離資料表存在；刪掉資料表，欄位一起消失。新表可以沒有欄位，所以是 `0..*` |
| Column ╌╌► TypeSpec | 依賴 | `Column.type` 只存型別名稱字串，用到時才以 `typeSpec(name)` 查表，不持有物件參照 |
| Dialect ◊── TypeSpec | 聚合 | 方言引用一份型別表；型別表是獨立的常數，不屬於某個方言實例 |
| Dialect ╌╌► TableDef | 依賴 «use» | `generate`、`validate` 以參數接收 `TableDef`，不保存 |
| Dialect ╌╌► Issue | 依賴 «create» | `validate` 產生並回傳 `Issue` |
| OracleDialect ╌╌▷ Dialect | 實現 | v2.0 把 Oracle 邏輯抽成介面的一個實作，見 [SDD 擴充其他方言](#/examples/spec/sdd) |

> v1.0 還沒有 `Dialect`：`generateSql`、`validate` 是 `generate.ts` 的頂層函式。類別圖可以同時畫「現況」與「規劃」，但要像圖上的 `(v2)` 一樣標清楚，避免讀者以為已經實作。

### 後端範本模組

```text
┌──────────────────────────┐     ┌──────────────────────────┐       ┌──────────────────────────┐
│ TemplateController       │────►│ TemplateService          │──────►│ «interface»              │
├──────────────────────────┤     ├──────────────────────────┤       │ TemplateRepository       │
│ + create(req)            │     │ + create(user, req)      │       ├──────────────────────────┤
│ + update(id, req, etag)  │     │ + update(user, id, req,  │       │ + findById(id)           │
│ + delete(id)             │     │          version)        │       │ + insert(t): long        │
└──────────────────────────┘     │ + delete(user, id)       │       │ + update(t, ver): int    │
                                 └─────┬──────────────┬─────┘       └──────────────────────────┘
                                       │              ┆                           ∆
                                       ▼              ┆ «use»                     ┆
                     ┌──────────────────────────┐     ┆             ┌─────────────┴────────────┐
                     │ TemplatePolicy           │     ┆             │ JdbcTemplateRepository   │
                     ├──────────────────────────┤     ┆             ├──────────────────────────┤
                     │ + canView(user, t): bool │     ┆             │ - jdbc: JdbcClient       │
                     │ + canEdit(user, t): bool │     ┆             └──────────────────────────┘
                     └──────────────────────────┘     ┆
                                                      ▼
┌──────────────────────────┐  1           1 ┌──────────────────────────────┐
│ TemplateDefinition       │◄──────────────♦│ Template                     │
├──────────────────────────┤   definition   ├──────────────────────────────┤
│ - json: String           │                │ - id: long                   │
├──────────────────────────┤                │ - ownerId: String            │
│ + schemaVersion(): int   │                │ - name: String               │
│ + sizeInBytes(): int     │                │ - visibility: Visibility     │
└──────────────────────────┘                │ - tags: List<String>         │
                                            │ - versionNo: int             │
┌──────────────────────────┐                │ - deletedAt: Instant         │
│ «enumeration»            │            1   ├──────────────────────────────┤
│ Visibility               │◄───────────────│ + state(): TemplateState     │
├──────────────────────────┤   visibility   │ + changeVisibility(v)        │
│ PUBLIC                   │                │ + markDeleted(now)           │
│ PRIVATE                  │                └──────────────────────────────┘
└──────────────────────────┘
```

| 類別 | 職責 | 設計重點 |
|---|---|---|
| `TemplateController` | HTTP 轉換：請求 → 參數、例外 → 錯誤碼 | 不寫權限、不寫業務規則 |
| `TemplateService` | 交易邊界、流程協調 | 依賴**介面** `TemplateRepository`，測試時可換成假實作 |
| `TemplatePolicy` | 權限判斷集中一處 | 「誰能看、誰能改」只在這裡寫一次 |
| `TemplateRepository` | 資料存取介面 | `update` 回傳影響筆數，0 代表版本衝突（BR-23） |
| `Template` | 領域物件，持有狀態與狀態轉換 | 狀態由 `visibility` 與 `deletedAt` 推導，見[狀態機圖](#/examples/uml/state-machine) |
| `TemplateDefinition` | 包裝前端的 `TableDef` JSON | 後端不解析內容，只驗證版本與大小（ADR-004） |

> 依賴方向一律由外往內：Controller → Service → Repository 介面 ← Jdbc 實作。資料庫換成別的實作時，Service 一行都不用改，這就是依賴反轉（DIP）。

### PlantUML

```text
@startuml
interface TableDef {
  + schema: string
  + name: string
  + version: number
  + columns: Column[]
}
interface Column {
  + name: string
  + type: string
  + pk: boolean
  + identity: Identity
}
interface TypeSpec {
  + name: string
  + args: ArgKind
  + since?: number
}
interface Dialect <<v2>> {
  + types: TypeSpec[]
  + generate(t: TableDef): string
  + validate(t: TableDef): Issue[]
}
interface Issue {
  + level: 'error' | 'warn'
  + msg: string
}

TableDef "1" *--> "0..*" Column : columns
Column ..> TypeSpec : type = TypeSpec.name
Dialect "1" o--> "*" TypeSpec : types
Dialect ..> TableDef : <<use>>
Dialect ..> Issue : <<create>>
class OracleDialect implements Dialect
class MySqlDialect implements Dialect
@enduml
```

## 撰寫要點

### 畫到多細

| 讀者 | 畫什麼 | 省略什麼 |
|---|---|---|
| 架構討論 | 類別名稱、關係 | 屬性、方法 |
| SDD 低階設計 | 關鍵屬性、公開方法、多重性 | getter／setter、私有輔助方法 |
| 程式碼導覽 | 由工具從程式碼產生 | 手畫的版本很快會過時 |

> 類別圖不是程式碼的複本。屬性多到要捲動時，用 `...` 代表其餘欄位，完整定義交給程式碼或 SDD 的資料結構章節。

### 組成、聚合、關聯怎麼選

依序問三個問題：

1. **它們是「整體與部分」嗎？** 不是 → 關聯（或只是依賴）。
2. **整體消失時，部分也一起消失嗎？** 是 → 組成 `♦`。
3. **部分能被多個整體共用、或獨立存在嗎？** 是 → 聚合 `◊`。

> 拿不準時就畫關聯。聚合與組成的差別常引起爭論，但對實作影響最大的其實是**多重性**與**箭頭方向**（誰持有誰的參照）。

### 常見錯誤

- **繼承用來共用程式碼**：`MySqlDialect extends OracleDialect` 只為了重用幾個函式，是錯的繼承。兩者都實作 `Dialect`，共用邏輯抽成輔助函式。
- **雙向箭頭到處畫**：A 持有 B、B 又持有 A，會造成循環依賴。大多數關聯只需要單向。
- **和程式碼不同步**：改了程式沒改圖，圖就失去信任。只畫穩定的核心結構，或用工具從程式碼產生。
- **把資料表畫成類別圖**：資料表欄位、主鍵外鍵用 ERD 表示，見[資料庫設計文件](#/examples/spec/db-design)。類別圖描述的是程式裡的物件。
