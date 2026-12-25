# Java 總覽與學習地圖

> 內容由兩份筆記合併：原本的面試導向筆記，以及《Java 完整學習與實戰手冊》（整理自 6 本 Java 書，補充到 Java 17 / 21 / 25 LTS，兼顧 26 / 27）。這是**重點整理，不是原書的替代品**，完整的推導與練習請回到原書。
>
> 文中寫「實測」的結果，是手冊作者在 OpenJDK 25.0.2、Docker 與 kind 上得到的，環境與未驗證的項目列在[實測驗證紀錄](#/languages/java/appendix/verification)。

## 學習路線

| 階段 | 頁面 | 目標 |
| --- | --- | --- |
| 一、語言與平台根基 | [平台與模組化](#/languages/java/platform-modules)、[Maven 與 Gradle](#/languages/java/build-tools)、[基礎語法](#/languages/java/basics)、[流程控制與陣列](#/languages/java/control-arrays)、[字串](#/languages/java/string)、[物件導向](#/languages/java/oop) | 型態、OOP、`record` / `sealed`、模組與依賴 |
| 二、標準庫與現代風格 | [例外處理](#/languages/java/exception)、[集合框架](#/languages/java/collections)、[泛型與 Lambda](#/languages/java/generics-lambda)、[Stream 進階](#/languages/java/stream-advanced)、[日期時間](#/languages/java/time-versions)、[I/O](#/languages/java/io-nio)、[密碼學](#/languages/java/security-crypto) | 例外、集合、NIO.2、`java.time`、Stream |
| 三、設計與測試 | [設計原則與架構](#/languages/java/design/principles)、[測試與 TDD](#/languages/java/design/testing) | SOLID、內聚耦合、六角形架構、TDD |
| 四、並行、JVM 與網路 | 「進階」各頁、[Netty](#/languages/java/network/netty)、[gRPC](#/languages/java/network/rpc-grpc)、[Disruptor](#/languages/java/network/disruptor-ffm) | JMM、AQS、執行緒池、虛擬執行緒、GC |
| 五、分散式與資料層 | [分散式架構](#/languages/java/distributed/architecture)、[JDBC](#/languages/java/distributed/jdbc)、[MySQL](#/languages/java/distributed/mysql)、[Redis](#/languages/java/distributed/redis)、[Spring Boot](#/languages/java/distributed/spring-boot-order)、[RabbitMQ](#/languages/java/distributed/rabbitmq) | 限流、快取、交易、索引、訊息佇列 |
| 六、雲端交付 | [CI/CD](#/languages/java/delivery/cicd)、[Docker](#/languages/java/delivery/docker)、[Kubernetes](#/languages/java/delivery/kubernetes)、[可觀測性](#/languages/java/delivery/observability) | 流水線、安全掃描、部署、監控 |

階段三與四可以並行，都完成後再進入階段五。最後用[練習題與檢核表](#/languages/java/appendix/practice-checklist)確認有沒有遺漏。

## 來源書籍

| 書籍 | 作者 | 核心價值 | 主要對應頁面 |
| --- | --- | --- | --- |
| 《Java SE 14 技術手冊》 | 林信良（良葛格） | JVM / JDK 觀念、類別載入、JPMS 與 `jlink`、型態與裝箱、Unicode、例外、集合泛型、NIO.2、JDBC、反射與動態代理 | [平台](#/languages/java/platform-modules)、[物件導向](#/languages/java/oop)、[集合](#/languages/java/collections)、[JDBC](#/languages/java/distributed/jdbc) |
| 《現代 Java：輕鬆解決 Java 8 與 9 的難題》 | Ken Kousen | Lambda、方法參考、Stream 與 `Collector`、`default` 衝突規則、`Optional`、`java.time`、`CompletableFuture` | [Lambda](#/languages/java/generics-lambda)、[Stream 進階](#/languages/java/stream-advanced)、[日期時間](#/languages/java/time-versions) |
| 《高生產力軟體開發實務：以 Java 專案驅動的基礎指南》 | Raoul-Gabriel Urma、Richard Warburton | 內聚與耦合、SOLID、通知樣式、Execute Around、連貫 API、六角形架構、TDD、密碼儲存 | [設計原則](#/languages/java/design/principles)、[測試](#/languages/java/design/testing)、[密碼儲存](#/languages/java/security-crypto) |
| 《Java 經典範例 IN A NUTSHELL》（2/e） | David Flanagan | 演算法基本功、ZIP、Socket、密碼學、序列化、歷史技術定位 | [I/O](#/languages/java/io-nio)、[序列化](#/languages/java/advanced/reflection-serialization)、[經典範例](#/languages/java/appendix/classics-deprecated) |
| 《億級流量 Java 高並發與網路編程實戰》 | 顏群 | 大型系統演進、限流、快取災難、Snowflake、JMM、AQS、Netty / gRPC / Disruptor、MySQL 與 Redis | 「進階」、「網路與高效能」、「分散式與資料」各頁 |
| 《Java 開發者的 DevOps 工具》 | Stephen Chin、Melissa McKay、Ixchel Ruiz、Baruch Sadogursky | Git 分支流、套件與元資料治理、品質門、Docker / Jib、K8s 探針、持續更新 | [Maven 與 Gradle](#/languages/java/build-tools)、「工程化與交付」各頁 |
