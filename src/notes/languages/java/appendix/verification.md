# 實測驗證紀錄

這是手冊作者整理時的驗證紀錄，說明哪些範例實際執行過、用什麼環境，以及哪些**沒有**驗證。

## 驗證摘要

### 第一批：核心語法（4 支程式、41 個驗證點）

全數於本機 **OpenJDK 25.0.2（Windows）** 編譯執行通過，修訂時已重新執行一次確認：

1. **`CompactDemo.java`（1 案例）**：Java 25 精簡原始檔（JEP 512）＋ `import module java.base;`（JEP 511）＋ `IO.println` ＋ `SequencedCollection` 首尾/反序。
2. **`HandbookVerify.java`（12 案例）**：DOP（`sealed` + `record` + `switch` guard）、Flexible Constructor Bodies（JEP 513）、Notification 樣式、Stream Gatherers（`windowFixed`/`windowSliding`，JEP 485）、Virtual Threads + Scoped Values（JEP 506）、`CompletableFuture` 編排、未命名變數 `_`（JEP 456）、`SequencedSet`、`java.time` 時區轉換、Snowflake 1000 筆唯一 ID 產生、`BigInteger` 20! 階乘與質數篩法、Execute Around 與 `Money` 值物件。
3. **`ModernExtrasVerify.java`（10 案例）**：現代 FizzBuzz、`Collectors.groupingBy` + 下游加總、`Optional` 鏈式處理、`BigDecimal` 舍入、Regex 命名群組、自訂 `ThreadPoolExecutor` + `CountDownLatch` + `AtomicInteger`、`ConcurrentHashMap.merge`、NIO.2 `Files.lines`、Checked Exception Lambda 包裝器、`Integer` 快取陷阱驗證。
4. **`DeepExamplesVerify.java`（18 個驗證點，含 16 大主題）**：介面 `default` 菱形衝突解決、泛型 PECS `copyAll`、策略 `enum` + `EnumSet`/`EnumMap`、自訂 `@Audit` 標註 + 執行期反射 + JDK 動態代理、`StackWalker`、`LinkedHashMap` LRU 快取、`sealed interface Result<T>`、自訂 `Collector.of` + `Collectors.teeing`、`TemporalAdjuster` 最後工作日 + `datesUntil`、NIO `ByteBuffer` `flip`/`compact` 狀態轉換、ZIP 記憶體壓縮解壓往返、現代密碼學（SHA-256 + **Java 25 HKDF KDF API JEP 510** + AES-256-GCM + Ed25519）、`ReentrantLock` + 3 `Condition` 精準喚醒 A→B→C、業務規則引擎 Fluent DSL、Virtual Threads TCP Echo Server + Client。

### 第二批：補充章節

| 頁面 | 內容 | 驗證方式 |
| --- | --- | --- |
| 語言補充 | 語言基礎、排序、序列化、密碼雜湊、收集器、並發 | ✅ 執行通過 |
| [Netty](#/languages/java/network/netty) | Netty 4.2.17 長度前綴伺服器 | ✅ 執行通過（黏包、拆包、閒置斷線） |
| [gRPC](#/languages/java/network/rpc-grpc) | gRPC 1.58.0（protoc 3.24.0） | ✅ 執行通過（Unary、Server streaming、錯誤狀態碼） |
| [測試](#/languages/java/design/testing) | JUnit 6.0.3 + Mockito 5.23 + AssertJ 3.27.7 | ✅ 9 個案例通過 |
| [JDBC](#/languages/java/distributed/jdbc) | JDBC + HikariCP 7.0.2 + H2 2.3.232 | ✅ 執行通過（轉帳回滾、批次、注入對照、儲存點） |
| [Spring Boot](#/languages/java/distributed/spring-boot-order) | Spring Boot 4.1.1 + H2 2.3.232 | ✅ 5 個整合測試通過（REST、交易、快取、非同步事件、探針、代理陷阱） |

### 第三批：以 Docker 與 kind 起真正的服務

| 頁面 | 環境 | 驗證方式 |
| --- | --- | --- |
| 語言、集合、JVM、並行的補充範例 | `eclipse-temurin:25-jdk` 與 JDK 21 容器（Linux） | ✅ 6 支程式在兩個版本都通過 |
| [Disruptor](#/languages/java/network/disruptor-ffm) | Disruptor 4.0.0 | ✅ 鑽石形依賴 5,000 筆事件 |
| [JDBC](#/languages/java/distributed/jdbc)、[Spring Boot](#/languages/java/distributed/spring-boot-order)、[MySQL](#/languages/java/distributed/mysql) | MySQL 8.4.13 | ✅ 下單服務整合測試、批次、更新遺失、死結、執行計畫、慢查詢、深分頁 |
| [RabbitMQ](#/languages/java/distributed/rabbitmq) | RabbitMQ 4 + Spring Boot 4.1.1 | ✅ 收發、去重、重試、死信佇列、confirm |
| [MySQL 擴展](#/languages/java/distributed/mysql) | MySQL 8.4.13 兩個節點 | ✅ GTID 複製、從庫唯讀；讀寫分離與分庫分表 ❌ 未實測 |
| [Redis](#/languages/java/distributed/redis) | Redis 8.2 | ✅ 分散式鎖、`MULTI`/`WATCH`、快取 TTL、複製、`noeviction` |
| [Docker](#/languages/java/delivery/docker) | Docker Engine 29 | ✅ 多階段建置、非 root、優雅停機、GC 選擇 |
| [Kubernetes](#/languages/java/delivery/kubernetes) | kind，Kubernetes 1.36.1 | ✅ 滾動更新零失敗、回滾、配額、HPA、PDB、PVC |
| [工件發布](#/languages/java/delivery/cicd) | Maven 3.9 | ✅ 元資料、可重現建置、`deploy` 到本機目錄；發布到 Maven Central ❌ 未執行（需要帳號與簽章金鑰） |
| [可觀測性](#/languages/java/delivery/observability) | Prometheus | ✅ 抓取指標與 4 句 PromQL；告警與追蹤 ❌ 未實測 |
| [CI](#/languages/java/delivery/cicd) | GitHub Actions | ⚠️ 語法檢查與指令執行通過，未在 GitHub 上觸發 |

## Docker 跨版本驗證指令

> 需要先啟動 Docker Desktop。以下是通用指令樣板，請把 `Demo.java` 換成自己的檔案；第 3 項需在含有 `Dockerfile` 的專案目錄執行。

```bash
# 1. 在乾淨的 Java 25 LTS Linux 容器內執行單檔驗證（UTF-8 原生支援）
docker run --rm -v "${PWD}:/work" -w /work eclipse-temurin:25-jdk java Demo.java

# 2. 在 Java 21 LTS 容器內交叉驗證相容性（確認無誤用 Java 22~25 語法）
docker run --rm -v "${PWD}:/work" -w /work eclipse-temurin:21-jdk java Demo21.java

# 3. 實測多階段 Dockerfile 建置並確認非 root 與記憶體限制行為
docker build -t java-handbook-demo:latest .
docker run --rm -m 512m -p 8080:8080 java-handbook-demo:latest
```
