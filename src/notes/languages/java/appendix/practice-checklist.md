# 實戰練習與自我檢核

依序完成練習，再用檢核表確認有沒有遺漏。

## 12 道分級練習題

### 初階：語言與物件思維

1. **型別安全記帳引擎**：使用 `sealed interface Transaction permits Income, Expense, Transfer` 與 `record` 建模，用窮盡 `switch` 計算帳戶結餘，並以 `BigDecimal` 確保零精度誤差。
2. **表單驗證通知系統**：結合 **Notification 樣式** 與 **`Result<T>`**，實作使用者註冊表單驗證（同時檢查 Email Regex、密碼強度、年齡邊界並一次回傳所有錯誤）。
3. **簡易壓縮備份工具**：以 NIO.2 `Files.walk()` + `PathMatcher` 找出目錄下所有 `.md` 檔，並用 `ZipOutputStream` 打包成附帶當天日期（`java.time`）的 ZIP 備份檔。

### 中階：函式式、設計與測試

4. **銀行對帳單分析器（重構實戰）**：先寫一個單檔版本，再逐步重構套用 SRP、OCP（接受 `Predicate`）、策略匯出器（CSV / JSON / Markdown），並補齊 JUnit 5 + AssertJ 測試。
5. **股票移動平均分析器**：使用 **Java 24 `Stream.gather(Gatherers.windowSliding(5))`** 與 `Collectors.teeing` 一次算出 5 日移動平均、最高價與最低價。
6. **業務規則引擎 DSL**：擴充[設計原則](#/languages/java/design/principles)的 `RuleBuilder`，支援多條件 `and`/`or` 組合、優先權排序與批次對 `Facts` 執行，並以 TDD 開發。
7. **六角形架構待辦系統**：核心領域完全零外部依賴，定義 `TaskRepository` Port，分別實作 `InMemoryTaskRepository`（單測用）與 JDBC `PreparedStatement` Adapter。

### 進階：高並發、網路與安全

8. **Virtual Threads 並發爬蟲/API 彙整器**：使用 `Executors.newVirtualThreadPerTaskExecutor()` + `ScopedValue` 傳遞 Request ID（**綁定不會自動傳進 executor 的執行緒，每個任務內要重新 `where(...)`**，見[Scoped Values](#/languages/java/advanced/deadlock-virtual-thread)）+ `HttpClient` 並發呼叫 50 個端點，並用 `Semaphore(5)` 嚴格限制下游最大同時連線數。
9. **Snowflake 壓測與 `ReentrantLock` 練習**：開 16 條執行緒同時向 `SnowflakeIdGenerator` 申請共 160,000 個 ID，驗證零重複且執行時間；另以 `ReentrantLock` + `Condition` 實作固定容量有界阻塞佇列。
10. **加密檔案保險箱**：結合 **Java 25 HKDF KDF API（JEP 510）+ AES-256-GCM + Ed25519 簽章**，實作檔案加密、完整性驗證與解密命令列工具。

### 架構與雲端交付級

11. **抗快取三大災難的商品查詢服務**：以 Spring Boot + MySQL + Redis（或 Testcontainers）實作商品詳情 API，加入隨機 TTL 防雪崩、空值快取防穿透、互斥鎖回源防擊穿，並用 `EXPLAIN` 驗證 SQL 命中覆蓋索引。
12. **全自動雲端原生交付流水線**：為上述服務撰寫多階段 **Java 25 LTS `Dockerfile`**、`.dockerignore`、Kubernetes `Deployment`（含三大 Probe 與優雅停機）以及 CI 品質門（自動執行測試 + 依賴 CVE 掃描 + 映像建置）。

## 能力自我檢核表

- [ ] **平台與工具**：清楚說明 JVM/JDK、ClassLoader 雙親委派、JPMS 模組描述檔與 Maven/Gradle 依賴衝突調解。
- [ ] **語言基礎**：能說明四種巢狀類別的差別、Lambda 與匿名類別的 `this`、`Comparable` 與 `Comparator`、`assert` 的適用範圍。
- [ ] **現代語法**：熟練運用 `record`、`sealed`、模式比對（`switch` + guard + `_`）、`var`、Flexible Constructors、Sequenced Collections。
- [ ] **除錯與基本功**：避開 `Integer` 快取、`double` 算錢、Unicode 代理對、`equals`/`hashCode` 契約違反與資源洩漏。
- [ ] **函式式與串流**：熟練掌握 `Collectors`、自訂 `Collector`、`Stream.gather`、`Optional`、Execute Around，並清楚 `parallelStream` 的地雷。
- [ ] **併發與 JVM**：理解 JMM / Happens-Before、`volatile`、CAS、AQS、`ThreadPoolExecutor`、`CompletableFuture`、**Virtual Threads + Scoped Values** 以及 G1 / 分代 ZGC 選型。
- [ ] **並發實作**：能說出執行緒池第 5、6 個任務會發生什麼事，能替 `CompletableFuture` 加上逾時與備援，知道排程任務拋例外的後果。
- [ ] **網路與分散式**：理解 BIO/NIO/Netty/gRPC/Disruptor、CAP/冪等/限流、快取穿透擊穿雪崩與 Snowflake 分散式 ID。
- [ ] **Spring 與資料存取**：能寫出參數化查詢、交易回滾與批次寫入，能解釋 `@Transactional` 自呼叫失效與 checked exception 不回滾，能為服務寫單元測試與整合測試。
- [ ] **維運**：能從慢查詢日誌走到索引調整，能設定資源配額、HPA 與告警，能說明綱要變更「先擴充、後收縮」的步驟。
- [ ] **設計、資料與交付**：實踐 SOLID、六角形架構、TDD、SQL `EXPLAIN` 與索引調優、Redis 持久化與高可用、DevSecOps 品質門與生產級 Docker / Kubernetes 部署。
