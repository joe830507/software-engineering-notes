# 設計原則與架構

> 主要整理自《高生產力軟體開發實務》：以銀行對帳單分析器、文件管理系統、業務規則引擎、Twootr 訊息系統四個專案驅動。設計模式見[軟體工程 → 設計模式](#/engineering/design-patterns/overview)，整潔架構見[系統設計](#/engineering/system-design/clean-architecture)。

## 內聚與耦合

初學者最常寫出「把讀檔、解析 CSV、商業統計、格式化輸出全塞進一個 `main()`」的**神級類別（God Class）**。重構的兩把核心尺規是**內聚**（Cohesion）與**耦合（Coupling）**：

### 六種內聚方式（依原書分為高、中、低三級）

1. **功能內聚（Functional）**【高】⭐：類別/方法內的所有元素都為了完成單一明確的業務目標（例如 `BankStatementProcessor` 專責計算交易統計）。
2. **資訊內聚（Informational）**【中】：圍繞同一領域資料結構的操作集中在一起（例如標準 CRUD DAO / Repository）；代價是只需要其中一個操作的使用者也得依賴整個類別。
3. **順序內聚（Sequential）**【中】：前一步輸出直接作為下一步輸入（若流程過長，可拆成清晰管線）。
4. **邏輯內聚（Logical）**【中】：依「類別相似」而非業務目標歸在一起（例如把 CSV/JSON/XML 三種無關解析邏輯塞進同一個 `Parser` 類別），容易違反單一職責。
5. **公用程式內聚（Utility）**【低】：把毫不相干的靜態方法全塞進 `CommonUtils`（容易膨脹成垃圾桶，應謹慎控制）。
6. **時間內聚（Temporal）**【低】❌：僅因剛好在同一時間點執行（如啟動時）就綁在同一個方法裡，最難單獨測試與重用。

## SOLID 與 API 設計

| 原則 | 核心精神 | 反例（壞味道） | 正例（改進策略） |
| --- | --- | --- | --- |
| **S — 單一職責（SRP）** | 一個類別只有一個改變的理由 | `BankAnalyzer` 同時管 CSV 格式、統計公式、HTML 報表 | 拆為 `CsvParser`、`TransactionProcessor`、`HtmlExporter` |
| **O — 開放封閉（OCP）** | 對擴展開放、對修改封閉 | 每次新增查詢條件就回頭複製貼上新方法或狂加 `if/else` | 接受 `@FunctionalInterface`（如 `Predicate<BankTransaction>`）傳入策略 |
| **L — 里氏替換（LSP）** | 子類別能完全替代父類別 | `Square extends Rectangle` 改寬度卻連高度一起改，破壞父類前置/後置條件 | 優先用**組合**或共同介面 `Shape` 而非勉強繼承 |
| **I — 介面隔離（ISP）** | 不強迫實作方依賴用不到的方法 | 「神級介面」塞 20 個方法，實作類別被迫寫一堆 `throw UnsupportedOperationException` | 依角色拆成精簡小介面（但切忌「過度細分」到每個方法都一個介面！） |
| **D — 依賴反轉（DIP）** | 高層業務與低層實作皆依賴抽象介面 | `OrderService` 內部直接 `new MySqlOrderDao()` | 透過建構子注入介面 `OrderRepository` |

### 領域設計三大實務提醒

- **顯式 API vs 隱式 API**：像 `findTransactionsInMonth(Month.FEBRUARY)` 是顯式 API（好理解但擴充性差）；`findTransactions(Predicate<BankTransaction>)` 是隱式泛用 API（彈性高但可能稍抽象）。實務上常**並存**：用泛用方法作核心底層，為最常見查詢提供語意清晰的顯式便利方法！
- **避免基本型別偏執（Primitive Obsession）**：金額、Email、郵遞區號、日期區間別永遠只用 `double` / `String` 到處傳，包成精簡不可變的**值物件（`record Money` / `record Email`）**，把驗證邏輯一次鎖死在建構子裡。

## 連貫 API 與規則引擎

當業務邏輯常變動（例如行銷折扣規則、CRM 客戶分級），與其把條件寫死在層層 `if/else`，不如用 **Builder + 函式介面** 設計出讓業務人員都看得懂的連貫 DSL：

```java
static class Facts {
    private final Map<String, String> data = new HashMap<>();
    Facts add(String k, String v) { data.put(k, v); return this; }
    String get(String k) { return data.get(k); }
}

record Rule(Predicate<Facts> condition, Consumer<Facts> action) {
    void perform(Facts facts) {
        if (condition.test(facts)) action.accept(facts);
    }
}

static class RuleBuilder {
    private final Predicate<Facts> condition;
    private RuleBuilder(Predicate<Facts> condition) { this.condition = condition; }

    static RuleBuilder when(Predicate<Facts> condition) { return new RuleBuilder(condition); }
    Rule then(Consumer<Facts> action) { return new Rule(condition, action); }
}

// 讀起來就像自然語言的業務規則！
Rule vipRule = RuleBuilder
        .when(f -> "VIP".equals(f.get("tier")))
        .then(f -> notifyAccountManager(f.get("user")));
vipRule.perform(new Facts().add("tier", "VIP").add("user", "Bob"));
```

## 六角形架構與倉儲模式

由 Alistair Cockburn 提出的六角形架構，核心哲學是**將「核心業務領域」與「所有外部技術細節（Web 框架、資料庫、訊息佇列、第三方 API）」徹底解耦**：

```text
REST Controller ─┐   ┌────────────────┐   ┌─→ MySQL / JDBC
                 │   │  Input Port    │   │
CLI / Batch ─────┼──→│      ↓         │   │
                 │   │  Domain Model  │──→┼─→ Redis
WebSocket ───────┘   │      ↓         │   │
                     │  Output Port   │   │
                     └────────────────┘   └─→ Email / SMS
```

- **左側（驅動側 Adapter）**：從外部觸發核心。
- **中間（應用程式核心）**：純 Java、零框架依賴。Input Port 是 Use Case 介面，Output Port 是 Repository、Notifier 等介面。
- **右側（被驅動側 Adapter）**：由核心呼叫的外部系統。

實務要點：

- **切分原則**：關鍵業務規則放在核心內；任何涉及外部通訊或特定技術選型的細節都放在 Port 介面之外。
- **Repository（儲存庫）+ Query Object**：領域層只認識 `UserRepository`（以領域語言命名如 `findActiveUsersAfter(Instant)`），完全不知道底下是 MySQL、PostgreSQL 還是測試用的 `InMemoryUserRepository`。
- **推播（Push）vs 牽引（Pull）**：像即時訊息系統（Twootr）採事件驅動推播（Server 透過 WebSocket 主動推送新事件給在線用戶），比客戶端高頻輪詢（Polling）更省頻寬且低延遲。
