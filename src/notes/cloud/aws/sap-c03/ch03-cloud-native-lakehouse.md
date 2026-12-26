# 第 3 章：雲端原生架構、現代化應用與資料湖倉

> **導覽**：[第 2 章：進階網路與混合雲](#/cloud/aws/sap-c03/ch02-networking-hybrid-connectivity) ｜ [SAP-C03 總覽](#/cloud/aws/sap-c03/overview) ｜ [第 4 章：GenAI 與 Agentic AI](#/cloud/aws/sap-c03/ch04-genai-agentic-ai)

## 1. 本章學習目標

完成本章閱讀後，你應該能具備以下架構師決策能力：

* **運算與無伺服器選型**：依據擴展彈性、延遲敏感度、單次執行時間、容器控制權與維運負擔，在 `Amazon EC2`、`Amazon ECS / AWS Fargate`、`Amazon EKS`、`AWS Lambda`、`AWS Step Functions` 與 `Amazon API Gateway` 之間做出最佳取捨。
* **解耦與事件驅動設計**：正確區分 `Amazon SQS`、`Amazon SNS`、`Amazon EventBridge` 與 `Amazon Kinesis` 的訊息語意、扇出模式與順序保證，並能針對下游瓶頸設計有效的背壓（Backpressure）控制機制。
* **跨區域資料庫與儲存架構**：掌握 `Amazon RDS`、`Amazon Aurora Global Database`、`Amazon DynamoDB Global Tables` 與 `Amazon S3` 儲存分層在一致性、跨區延遲與生命週期上的架構權衡（計費視角與成本最佳化請搭配 [第 7 章](#/cloud/aws/sap-c03/ch07-cost-optimization)）。
* **現代化 Lakehouse 與隱私協作（SAP-C03 新重點）**：理解如何透過 `AWS Lake Formation` 實作細粒度權限治理、以 `Apache Iceberg` 補足資料湖的 ACID 交易與演進能力，並透過 `AWS Clean Rooms` 在不交換原始資料的前提下進行跨組織隱私保護聯合分析。
* **容器、多租戶與混合運算**：設計容器入口、服務互連與擴展，選擇租戶隔離模型、地端運算方案與專用資料庫。

---

## 2. 對應考綱領域與配分

本教材依據官方考綱的領域編號（詳見 [SAP-C03 官方考綱](https://docs.aws.amazon.com/aws-certification/latest/solutions-architect-professional-03/solutions-architect-professional-03.html)），本章主責如下：

| 對應資訊 | 說明 |
| :--- | :--- |
| **對應領域** | **領域一：雲端原生架構設計與實作（Architecture Design and Implementation Built for the Cloud）** |
| **配分比例** | **25%**（與領域二並列最高權重領域） |
| **版本時程** | SAP-C02 已於 **2026-11-16** 退役；SAP-C03 自 **2026-11-17** 全面實施（180 分鐘／75 題，65 題計分、10 題不計分實驗題，750 分及格，報名費 US$300） |
| **跨領域關聯** | 本章的 S3 儲存分層與生命週期聚焦**架構整合面**，計費視角請見 [第 7 章：成本最佳化架構設計](#/cloud/aws/sap-c03/ch07-cost-optimization)（領域三：15%）；跨區災難復原 RTO/RPO 演練請見 [第 5 章：韌性、DR 與遷移](#/cloud/aws/sap-c03/ch05-resilience-dr-migration)（領域四：15%）；細粒度資料駐留與加密金鑰治理請見 [第 1 章（下）](#/cloud/aws/sap-c03/ch01b-security-compliance-pqc)（領域二：25%） |

* **In-Scope（本章重點）**：雲端原生微服務與事件驅動設計、背壓控制、跨區資料庫複寫拓樸、S3 生命週期與湖倉架構整合、`AWS Lake Formation`、`Apache Iceberg` 與 `AWS Clean Rooms` 的企業級選型。
* **Out-of-Scope（明確不考，本章不展開）**：作業系統（OS）核心參數調校、應用程式原始碼層級除錯與語言文法教學、AI/ML 模型從頭訓練或權重微調（GenAI 企業整合見 [第 4 章](#/cloud/aws/sap-c03/ch04-genai-agentic-ai)）。

---

## 3. 核心架構觀念與決策對照表

### 3.1 運算與無伺服器架構選型

在 SAP-C03 考題中，運算層幾乎不會只考「能不能跑起來」，而是同時綁定**維運負擔（Least operational overhead）**、**冷啟動與延遲**、**既有技能投資（例如 Kubernetes）** 與**長流程狀態編排**等限制。下表整理最常出現的運算與無伺服器元件權衡：

| 服務／架構 | 維運責任 | 擴展與冷啟動特性 | 執行時間與狀態特性 | 核心適用場景 | 不適用情境與替代方向 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`Amazon EC2`** | 最高（須管理 OS 修補、AMI、叢集與容量） | 透過 Auto Scaling 擴展，暖機與開機時間較長 | 長駐執行、完全掌控底層環境與本機硬碟 | 需客製 OS 核心、特殊授權軟體、GPU 或既有 VM 搬遷 | 欲降低維運負擔的突發流量或微服務（改用 `Fargate` / `Lambda`） |
| **`Amazon ECS` + `AWS Fargate`** | 低（免管理底層節點，專注任務定義與映像檔） | 容器拉取與啟動需數秒至數十秒；無須預留 idle 節點 | 長駐服務或批次任務、無單次 15 分鐘上限 | AWS 原生團隊、欲低維運執行容器化微服務與長任務 | 跨多雲移植或重度依賴 K8s 生態系與 CRD（改用 `EKS`） |
| **`Amazon EKS`** | 中（控制平面託管；資料平面若搭 `Fargate` 可降維運，若用 EC2 節點則需自行升級維護） | 支援 Horizontal Pod Autoscaler 與節點彈性擴縮 | 適合複雜容器編排、Stateful 工作負載與多租戶命名空間 | 企業已標準化 Kubernetes、混合雲／多雲可攜性或需要豐富 K8s 外掛 | 團隊無 K8s 經驗且僅需部署少數簡單 API（改用 `ECS/Fargate` 或 `Lambda`） |
| **`AWS Lambda`** | 最低（完全無伺服器，按事件與執行量計費） | 毫秒至秒級彈性擴展；需留意 VPC 連線以外之冷啟動考量 | 單次短時、事件驅動、無狀態執行 | 突發且間歇性的事件處理、S3/SQS 觸發器、輕量 API 後端 | 長時間連續運算、高度依賴本機大型暫存狀態或穩定滿載的常駐服務（改用容器） |
| **`AWS Step Functions`** | 最低（託管狀態機，內建重試、退避與視覺化追蹤） | 隨工作流程自動擴展；分 `Standard`（長時間、精確一次稽核）與 `Express`（高吞吐、短時間） | 原生保存執行狀態，可編排人工作業等待、平行分支與錯誤補償（Saga 模式） | 多步驟商業流程、跨服務長流程編排、分散式交易回滾 | 單純無狀態的單一函式轉換（直接用 `Lambda` 即可） |
| **`Amazon API Gateway`** | 最低（託管 API 入口，支援授權、節流、快取與使用方案） | 自動擴展；可依需求選用 REST API（功能最完整）、HTTP API（輕量低成本）或 WebSocket API（雙向即時） | 無狀態入口；整合 `Lambda`、`ECS`、`Step Functions` 或既有後端 | 對外暴露受控 API、需要 API Key/Usage Plan、請求驗證與流量節流 | 僅需極簡單純 L7 轉發至高流量長駐 EC2/ECS 且無 API 管理需求（可評估 `ALB`） |

> **架構師判斷技巧**：題幹若同時出現「多個微服務需協調」、「某一階段失敗必須觸發前段補償動作」與「不可把重試邏輯寫死在單一 `Lambda` 內避免超時」，答案幾乎一律指向 **`AWS Step Functions`** 編排狀態機，而非讓 `Lambda` 彼此同步呼叫（同步鏈式呼叫會同時墊高雙重等待時間與錯誤擴散風險）。

### 3.2 解耦、事件驅動與背壓（Backpressure）控制

當上游流量瞬間暴增、下游資料庫或第三方 API 處理速度有限時，直接同步呼叫會引發連鎖逾時與雪崩。解耦元件不只是「把系統切開」，更關鍵的是**控制速率落差**與**隔離失敗訊息**。

```mermaid
flowchart LR
  P["生產者服務 (API / 裝置 / 微服務)"] --> EB["EventBridge (規則路由與篩選)"]
  P --> SNS["SNS (一對多扇出廣播)"]
  EB --> Q1["SQS 緩衝佇列 (削峰填谷)"]
  SNS --> Q1
  SNS --> Q2["SQS 另一訂閱者佇列"]
  Q1 --> L["Lambda / ECS 消費者 (限制並發上限)"]
  Q1 -.->|"重試逾限隔離"| DLQ["Dead-Letter Queue (DLQ 人工檢視與重送)"]
  L --> DB["下游資料庫 (避免瞬間打爆)"]
```

| 服務 | 核心通訊模型 | 順序與重複語意 | 保留期與重播能力 | 典型背壓控制手段 | 核心適用場景 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`Amazon SQS`（Standard）** | 點對點拉取（Queue，單一訊息通常由單一消費者處理） | 盡力維持順序、至少一次傳遞（At-least-once，消費者須具備冪等性） | 保留期有限但可設定延長；不適合多消費者重複重播歷史事件 | 消費者依自身吞吐量主動拉取、設定 Visibility Timeout、DLQ 隔離毒藥訊息（Poison Pill）、搭配 Lambda 並發上限 | 削峰填谷、任務派發、保護脆弱下游資料庫與外部 API |
| **`Amazon SQS`（FIFO）** | 點對點拉取（搭配 Message Group ID） | 群組內嚴格先進先出、精確一次處理（Exactly-once processing 輔助去重） | 同上，可搭配 FIFO DLQ | 依 Message Group 平行化，同時確保同一實體（如單一訂單 ID）不亂序 | 訂單狀態變更、帳務扣款等對順序與重複極度敏感的流程 |
| **`Amazon SNS`** | 發布／訂閱（Pub/Sub，主動推播扇出 Fan-out） | Standard 主題盡力順序；FIFO 主題支援嚴格順序並可對接 SQS FIFO | 不做長期歷史保存，推播失敗可搭配訂閱者端的 DLQ 留存 | 經典 **SNS + 多個 SQS** 模式：由 SNS 負責扇出，由各自 SQS 吸收速度差異與獨立背壓 | 同一事件須同時通知多個異質下游系統（計費、通知、分析） |
| **`Amazon EventBridge`** | 事件匯流排（Event Bus，內容規則路由與 SaaS 整合） | 無嚴格順序保證 | 支援 **Schema Registry** 與 **Event Archive / Replay**（可針對錯誤修復後重播歷史事件） | 透過事件規則精準過濾（降低無關消費者負載），目標端常接 `SQS` 緩衝或 `Step Functions` | 跨帳戶／跨團隊松耦合整合、第三方 SaaS Webhook、排程與事件內容動態路由 |
| **`Amazon Kinesis Data Streams`** | 即時有序串流日誌（Append-only log，以 Shard 分片擴展） | 單一 Shard 內依 Partition Key 嚴格有序 | 可依設定保留並支援**多消費者獨立進度重播** | 依吞吐量調整 Shard 數量、採用 **Enhanced Fan-Out** 給予每個消費者獨立讀取頻寬、搭配 `Data Firehose` 批次落地至 `S3` | 高吞吐即時遙測、點擊流分析、詐欺偵測與多組即時分析引擎共用同一份串流 |

> **背壓控制三大常見陷阱**：
> 1. **忽略消費者並發上限**：在 `SQS` 前方接 `Lambda` 雖可削峰，但若未設定合適的並發上限（例如 Event Source Mapping 的 `MaximumConcurrency` 或適度批次大小），突發訊息仍會讓 `Lambda` 瞬間拉起大量執行個體，把下游的 `RDS` 連線池打爆。
> 2. **把 `SNS` 直接推給高脆弱度 `HTTP` 或 `Lambda`**：若多個下游系統處理速度不一且需獨立重試與緩衝，應採用 **SNS → 各別 SQS → 消費者**，而非直接讓 SNS 推送。
> 3. **忘記冪等性設計**：無論 `SQS Standard`、`SNS` 或 `Kinesis`，分散式網路環境都可能出現至少一次傳遞；架構層必須搭配唯一鍵或狀態比對（如 `DynamoDB` 條件寫入）防止重複扣款或重複寫入。

### 3.3 資料庫與儲存架構策略（架構整合面）

本節聚焦**延遲、跨區複寫、一致性與資料架構整合**。關於 `S3 Intelligent-Tiering` 的計費權衡與整體 FinOps 成本控管，請參閱 [第 7 章：成本最佳化架構設計](#/cloud/aws/sap-c03/ch07-cost-optimization)；關於多區域災難復原 RTO/RPO 演練，請參閱 [第 5 章：韌性、DR 與遷移](#/cloud/aws/sap-c03/ch05-resilience-dr-migration)。

| 服務 | 資料模型與寫入特性 | 跨區複寫與低延遲讀取 | 一致性與架構整合重點 | 典型適用場景 |
| :--- | :--- | :--- | :--- | :--- |
| **`Amazon RDS`（Multi-AZ）** | 關聯式資料庫（交易型 OLTP）；單區域主備同步寫入 | 區域內高可用為主；跨區需搭配 Read Replica（非同步複寫） | 強一致主庫寫入；需注意高併發短連線時可搭配 `RDS Proxy` 彙整連線池 | 既有商用／開源 RDBMS 負載、區域內高可用交易系統 |
| **`Amazon Aurora Global Database`** | 雲端原生關聯式資料庫（儲存與運算分離） | 專為跨區域設計，透過底層儲存層進行低延遲非同步複寫，提供多區就近讀取與快速跨區災難容錯轉移（亦支援 write forwarding 概念） | 維持單一主區域寫入語意（降低多主寫入衝突風險），適合全球讀取密集、單區主寫且要求極低跨區復原時間的關聯式架構 | 跨洲 SaaS 核心資料庫、全球分散用戶讀取但必須維持 ACID 關聯式一致性 |
| **`Amazon DynamoDB` Global Tables** | 全託管 NoSQL 鍵值／文件型資料庫（無伺服器或預佈建容量） | **多區域 Active-Active 多主寫入**，各區域皆可就近低延遲讀寫 | 區域內支援強一致讀取；跨區域有兩種模式：預設 **MREC**（最終一致性，以 Last Writer Wins 解決衝突），或 **MRSC**（跨區強一致性，RPO 為零，但寫入與強一致讀取延遲較高、須恰好使用三個區域且不支援交易 API）；搭配 `DynamoDB Streams` 驅動事件架構 | 全球分散即時購物車、使用者狀態、高併發低延遲工作階段與多區雙活服務 |
| **`Amazon S3` 儲存分層與生命週期（架構面）** | 高耐久度物件儲存（Lakehouse 與非結構化資料底座） | 透過 `S3 Cross-Region Replication (CRR)` 支援跨區資料保護與合規副本；透過 Prefix / Tag 綁定 Lifecycle 規則自動轉移儲存類別 | 決定**物件還原延遲（即時存取 vs 非同步擷取）** 與資料湖查詢引擎的掃描效率（如熱區資料保留 Standard，冷歸檔資料切離主查詢範圍） | 資料湖底座、日誌歸檔、備份標的、靜態資產與 RAG 知識庫原始檔案存放 |

### 3.4 【SAP-C03 新重點】現代化 Lakehouse 與隱私資料協作

舊版 SAP-C02 常將「資料湖（`S3` + `Glue` + `Athena`）」與「資料倉儲（`Redshift`）」視為獨立模組，但在 **SAP-C03** 中，企業級架構更強調**湖倉一體（Lakehouse）的開放表格格式、細粒度集中授權與跨組織隱私協作**。

```mermaid
flowchart TD
  S1["來源資料 (串流 Firehose / 交易庫 DMS / 批次檔)"] --> S3["Amazon S3 湖倉底座 (Apache Iceberg 開放表格格式)"]
  S3 --> CAT["AWS Glue Data Catalog (統一中繼資料與 Schema 演進)"]
  LF["AWS Lake Formation (LF-Tags 與欄列級/儲存格級權限)"] --> CAT
  LF --> ENG1["Amazon Athena (即席 SQL 查詢)"]
  LF --> ENG2["Amazon Redshift / EMR (大規模分析與 ETL)"]
  S3 -.->|"無須複製原始資料"| CR["AWS Clean Rooms (隱私保護查詢限制與差量隱私)"]
  CR --> PARTNER["外部合作夥伴 (僅取得受控聚合分析結果)"]
```

#### 三大核心支柱解析

1. **`AWS Lake Formation` 細粒度權限控管**
   * **解決痛點**：傳統僅靠 `S3 Bucket Policy` 與 `IAM Policy` 管理多部門資料存取，一旦涉及「業務部只能看自己區域的資料列（Row）且不可看到身分證欄位（Column）」，往往被迫複製出大量資料副本並觸及策略字數上限。
   * **架構機制**：整合 `AWS Glue Data Catalog` 集中註冊資料資產，透過 **`LF-Tags`（基於標籤的存取控制 TBAC）** 一次定義安全分類，並套用**欄級（Column-level）、列級（Row-level）與儲存格級（Cell-level）過濾**。不論分析人員使用 `Athena`、`EMR` 或 `Redshift Spectrum`，都能繼承單一權限邊界。

2. **`Apache Iceberg` 開放表格格式**
   * **解決痛點**：傳統資料湖（如純 Parquet/CSV 目錄）缺乏交易保護，更新或刪除單筆紀錄（例如個資刪除權要求）往往需整份分區覆寫，且併發寫入容易讓讀取端看到半套資料。
   * **架構機制**：
     * **ACID 交易一致性**：透過中繼資料快照（Snapshot）確保讀寫隔離，消除「讀到寫到一半的檔案」風險。
     * **Time Travel（時間旅行）**：可依時間點或快照版本回溯歷史查詢，支援稽核重現與錯誤寫入回滾。
     * **Schema Evolution 與 Partition Evolution**：支援在不全量重寫底層歷史檔案的前提下安全演進欄位與分區策略。
     * **資料湖效能管理**：搭配壓實（Compaction，合併過多小檔案）與 Snapshot 過期清理，維持查詢效能與降低不必要的儲存堆積。

3. **`AWS Clean Rooms` 隱私資料協作**
   * **解決痛點**：企業與合作夥伴（如零售商與品牌供應商、金融機構與行銷夥伴）想進行受眾交集或聯合分析，卻受限於商業機密、合約或法規，**禁止搬移或直接交換原始資料**。
   * **架構機制**：各參與方將資料保留在自有 AWS 帳戶內，透過 `AWS Clean Rooms` 建立受控的協作室（Collaboration）。透過**分析規則（Analysis Rules，例如僅允許聚合查詢、禁止直接 SELECT 明細）** 與**差量隱私（Differential Privacy，須搭配自訂分析規則）** 等保護機制，確保合作夥伴只能取得統計結果，無法從查詢結果反推出單一客戶或敏感紀錄。

#### Lakehouse 核心元件與傳統 Data Lake / Data Warehouse 比較表

| 架構維度 | 傳統 Data Lake（純 `S3` + CSV/Parquet） | 傳統 Data Warehouse（如獨立倉儲） | 現代化 Lakehouse（`S3` + `Apache Iceberg` + `Lake Formation`） | 跨組織協作（`AWS Clean Rooms`） |
| :--- | :--- | :--- | :--- | :--- |
| **資料結構與開放性** | 高（結構化、半結構化與非結構化皆可存放，但缺乏表格交易層） | 偏結構化，受限於特定引擎內部儲存格式 | 高（開放表格格式，多種分析引擎可共享同一份資料） | 依各參與方自有 `S3` / `Glue` 表單註冊（不搬移原始資料） |
| **ACID 交易與更新/刪除** | 弱（更新單筆紀錄常需整批覆寫，容易發生併發讀取不一致） | 強（原生支援 ACID 交易與列更新） | **強**（Iceberg 提供 Snapshot 隔離、列級更新/刪除與 Time Travel） | 以受控唯讀聯合分析為主，不取代原始交易資料庫 |
| **權限控制粒度** | 粗（以 Bucket / Prefix IAM 為主，細粒度常被迫複製資料副本） | 細（原生 SQL 欄/列級授權，但限縮於該倉儲引擎內部） | **細且跨引擎一致**（透過 `Lake Formation` `LF-Tags` 與欄/列/儲存格過濾） | 著重**協作規則與隱私邊界**（聚合限制、差量隱私、禁止明細匯出） |
| **Schema 演進能力** | 較脆弱（變更欄位易導致查詢失敗或需重跑大量檔案） | 需明確 DDL 變更與維護作業 | **彈性高**（Iceberg 原生支援 Schema / Partition Evolution） | 依協作時核准之分析欄位與查詢規則控管 |
| **典型 SAP-C03 考點** | 低成本非結構化原始落地區（Landing Zone） | 高併發、低延遲的 BI 固定報表與複雜關聯查詢 | 解決「免複製資料副本、符合個資刪除、支援歷史快照稽核與細粒度權限」的企業資料平台 | 解決「不交換、不搬移原始資料，防止反推個別使用者」的多方聯合分析 |

### 3.5 容器平台設計：入口、服務互連與擴展

選定 `ECS` 或 `EKS` 之後，SAP-C03 會繼續考流量怎麼進來、服務怎麼互相找到，以及如何擴展。

#### 流量入口選型

| 入口 | 運作層級 | 核心優勢 | 選用條件 | 不適用情境 |
| :--- | :--- | :--- | :--- | :--- |
| **`Application Load Balancer`** | L7 | 路徑與主機路由、`Cognito`／OIDC 驗證、`AWS WAF` | 一般 HTTP(S) 與 gRPC 微服務 | 需要固定 IP 或非 HTTP 協定 |
| **`Network Load Balancer`** | L4 | 極低延遲、每個 AZ 可用固定 IP、保留來源 IP、可作為 `PrivateLink` 提供端 | TCP／UDP、固定 IP、超高連線數 | 需要依路徑路由 |
| **`API Gateway`** | L7 API 管理 | 授權器、節流、使用方案、版本與階段管理 | 對外 API 產品、需要逐用戶限流 | 高流量且無 API 管理需求（評估 `ALB`） |
| **`AWS Load Balancer Controller`** | `EKS` 控制器 | 由 Kubernetes `Ingress`／`Service` 自動建立並管理 `ALB`／`NLB` | `EKS` 團隊以 Kubernetes 資源宣告入口 | `ECS`（由服務定義直接掛載目標群組） |

* **WebSocket**：`API Gateway` WebSocket API 會代管連線並以事件觸發後端，適合即時通知與聊天；連線 ID 通常存放於 `DynamoDB`。`ALB` 也支援 WebSocket，但後端必須自行維持長連線。

#### 服務互連

* **`ECS Service Connect`**：ECS 服務之間的**首選**。以短名稱互連，並提供流量指標與重試，不必自行管理代理程式。
* **ECS 服務探索**：以 Route 53 DNS 登錄服務，適合非 ECS 用戶端也要查詢的情境；故障切換速度受 DNS 快取影響。
* **`Amazon VPC Lattice`**：跨 VPC、跨帳戶或跨運算平台時採用（詳見 [第 2 章](#/cloud/aws/sap-c03/ch02-networking-hybrid-connectivity)）。
* `AWS App Mesh` 已於 2026-09-30 終止服務，看到舊教材推薦時應改選上述方案。

#### 兩層擴展：先擴 Pod／Task，再擴節點

| 層級 | `EKS` | `ECS` | 常見陷阱 |
| :--- | :--- | :--- | :--- |
| **應用層** | Horizontal Pod Autoscaler（HPA） | `Application Auto Scaling`（目標追蹤、步進、排程） | 只擴應用層，節點容量不足時新 Pod 會停在 Pending |
| **節點層** | **`Karpenter`**（直接依 Pod 需求挑選執行個體，並整併閒置節點）或 `Cluster Autoscaler`（調整既有節點群組大小） | Capacity Provider 搭配 Managed Scaling | 工作負載規格多變時仍使用固定節點群組，造成閒置 |
| **免管節點** | `EKS Auto Mode`、`Fargate` | `Fargate` | `Fargate` 不支援 DaemonSet 與 GPU 等需求 |

* **擴展指標要貼近瓶頸**：佇列消費者應以「**每個 Task 的待處理訊息數**」擴展，而不是 CPU；CPU 低不代表沒有積壓。
* **`Application Auto Scaling`** 也能擴展 `DynamoDB`、`Aurora` 複本與 `Lambda` 預佈建並發，不限於容器。
* **`ECR` 治理**：以 Lifecycle Policy 清除舊映像、以跨區複寫支援 DR；**增強掃描**（整合 `Inspector`）會在新漏洞公布後持續重新評估，基本掃描只在推送或手動時執行。
* **`AWS Elastic Beanstalk`**：適合想保留傳統 Web 應用結構、又要降低部署負擔的小型團隊；需要精細容器編排時改用 `ECS` 或 `EKS`。

#### `Step Functions` vs `Lambda` Durable Functions

| 判斷條件 | `AWS Step Functions` | `Lambda` Durable Functions |
| :--- | :--- | :--- |
| **流程定義位置** | 獨立的狀態機，可視覺化檢視 | 寫在函式程式碼內，以檢查點與重播恢復進度 |
| **強項** | 跨多種 AWS 服務編排、營運與稽核人員可讀 | 開發者以熟悉的程式語言處理多步驟邏輯與等待 |
| **等待外部回應** | 支援回呼（Task Token） | 支援回呼；**等待期間不計運算費用**，最長可暫停一年 |
| **選用時機** | 多團隊、多服務的商業流程 | 邏輯集中在單一應用，不想另外維護狀態機定義 |

### 3.6 多租戶隔離與地端／邊緣運算

#### SaaS 多租戶隔離模型

| 模型 | 隔離方式 | 優點 | 代價 | 適用租戶 |
| :--- | :--- | :--- | :--- | :--- |
| **Silo（獨立）** | 每個租戶使用獨立帳戶、VPC 或資料庫 | 隔離最強、成本歸屬清楚、影響範圍小 | 成本與維運負擔最高 | 受高度監管或付費最高的租戶 |
| **Pool（共用）** | 所有租戶共用資源，以 `tenant_id` 區隔 | 成本最低、部署最簡單 | 有「吵鬧鄰居」風險，隔離依賴授權設計 | 大量小型租戶 |
| **Bridge（混合）** | 運算共用、資料分離，或依方案分級 | 可依租戶等級平衡成本與隔離 | 架構較複雜 | 同時服務大型企業與小型客戶 |

* **Pool 模型不能只靠應用程式過濾租戶**：應以 `DynamoDB` 的 `dynamodb:LeadingKeys` 條件、`Aurora PostgreSQL` 資料列層級安全性，或帶有租戶標籤的短期憑證，在資料層強制隔離。
* **吵鬧鄰居**：以 `API Gateway` 使用方案逐租戶限流，或為大型租戶拆分獨立佇列與運算。

#### 地端與邊緣運算選型

| 方案 | 硬體由誰提供 | 控制平面位置 | 選用條件 | 關鍵限制 |
| :--- | :--- | :--- | :--- | :--- |
| **`AWS Outposts`** | AWS | AWS 區域 | 地端極低延遲、資料須留在本地，且要使用相同的 AWS API | **依賴與區域的服務連結**，不適合長期離線 |
| **`AWS Local Zones`** | AWS（位於都會區） | AWS 區域 | 特定都會區需要個位數毫秒延遲 | 可用服務少於完整區域 |
| **`ECS Anywhere`** | 客戶 | AWS 區域 | 以 ECS 統一管理既有地端主機上的容器 | **需要穩定連線**，不支援完全離線 |
| **`EKS Anywhere`** | 客戶 | **地端** | 在地端自行運作 Kubernetes，**可離線或氣隙隔離** | 叢集升級與維運由客戶負責 |

> **判讀順序**：先看能否離線（能離線才成立 → `EKS Anywhere`），再看硬體由誰提供，最後看延遲需求發生在自家機房（`Outposts`）還是某個城市（`Local Zones`）。

### 3.7 專用資料庫、快取與整合服務

#### 專用資料庫與快取

| 服務 | 核心用途 | 選用關鍵字 | 易混淆處 |
| :--- | :--- | :--- | :--- |
| **`Amazon ElastiCache`** | 資料庫前方的快取、工作階段 | 降低資料庫讀取壓力、微秒至毫秒級延遲 | 快取失效策略要由應用設計；通常不作為唯一資料來源 |
| **`Amazon MemoryDB`** | 可作為**主資料庫**的記憶體資料庫 | 相容 Valkey／Redis，並以 Multi-AZ 交易日誌確保持久性 | 只需要快取時，`ElastiCache` 通常較經濟 |
| **`DynamoDB Accelerator (DAX)`** | `DynamoDB` 專用快取 | 幾乎不改程式就能加速重複讀取 | **不加速強一致讀取**，也不能用於其他資料庫 |
| **`Amazon DocumentDB`** | 文件資料庫 | 相容 MongoDB API | 並非所有 MongoDB 功能都支援，須先驗證 |
| **`Amazon Keyspaces`** | 寬欄位資料庫 | 相容 Cassandra、無伺服器 | — |
| **`Amazon Neptune`** | 圖形資料庫 | 關係探索、詐欺關聯、知識圖譜 | 用關聯式資料庫進行多層 JOIN 會使效能惡化 |
| **`Amazon Timestream`** | 時間序列資料庫 | IoT 與營運遙測 | `Timestream for LiveAnalytics` 已不再開放新客戶，新專案評估 `Timestream for InfluxDB` |

#### 串流、整合與檔案服務

| 需求 | 優先選擇 | 判斷理由 |
| :--- | :--- | :--- |
| 既有 Kafka 用戶端與生態系工具 | **`Amazon MSK`** | 保留 Kafka 相容性；不想管理容量時選 `MSK Serverless` |
| 沒有 Kafka 包袱的 AWS 原生串流 | **`Kinesis Data Streams`** | 整合簡單、維運負擔較低 |
| 既有應用使用 JMS、AMQP、MQTT | **`Amazon MQ`** | 遷移時不必改寫協定；全新應用優先 `SQS`／`SNS` |
| SaaS（如 Salesforce）與 AWS 之間搬移資料 | **`Amazon AppFlow`** | 免寫程式、可排程或由事件觸發 |
| 既有 Spark、Hive 等巨量資料處理工作 | **`Amazon EMR`** | 需要控制框架版本與叢集；單純 ETL 優先 `AWS Glue` |
| 地端應用持續以 NFS、SMB、iSCSI 存取雲端儲存 | **`AWS Storage Gateway`** | 混合存取；一次性搬遷應選 `DataSync` |
| 外部夥伴以 SFTP、FTPS、AS2 交換檔案 | **`AWS Transfer Family`** | 夥伴不必更改流程，檔案直接存入 `S3` 或 `EFS` |

---

## 4. 實務情境判斷題／常見陷阱

### 情境題 1：多步驟長流程微服務與高並發 API 解耦

**題幹**：一間跨國電商平台準備重構結帳系統。結帳流程包含「驗證庫存」、「呼叫外部金流扣款」、「開立電子發票」與「觸發倉儲出貨」四個步驟。外部金流 API 偶爾需要等待數十秒回應，且在大促銷期間流量會驟增數十倍；若「開立電子發票」失敗，系統必須自動執行「金流退款補償」。團隊人員精簡，明確要求**最低維運負擔（Least operational overhead）**，且**不可因單一步驟逾時遺失任何訂單**。下列哪種架構最符合需求？

* A. 以 `API Gateway` 同步呼叫單一 `Lambda`，在函式內依序執行四個步驟並以迴圈重試，失敗時由程式執行退款，同時調高記憶體與逾時上限。
* B. 在 `EKS` 部署開源工作流程引擎與四個微服務，並由團隊自行維護補償狀態資料庫、節點升級與重試機制。
* C. 以 `SQS` 緩衝結帳請求，再由 `Step Functions` Standard 依序編排四個步驟，處理重試與補償，失敗訊息送入 `DLQ`。
* D. 以 `API Gateway` 將結帳請求發布至 `SNS` 主題，由四個 `Lambda` 函式同時訂閱並平行執行各步驟，失敗訊息各自送入 `DLQ` 等待重送。

> **正解：C**
>
> **詳解**：
> * **為何選 C**：本題同時命中「多步驟有狀態編排」、「失敗自動補償（Saga 模式）」、「外部慢速呼叫＋大促銷削峰緩衝」與「最低維運負擔」。`Step Functions Standard Workflow` 天生適合長時間、可稽核且內建重試與補償分支的工作流程；前段搭配 `SQS` 與 `DLQ` 可在大促銷期間吸收突發流量並確保訂單不遺失。
> * **為何排除 A**：單一 `Lambda` 串行等待外部慢速 API 極易觸及單次執行上限、白白支付等待時間成本，且重試與補償邏輯寫死在單一函式內脆弱難維運。
> * **為何排除 B**：團隊精簡且要求最低維運負擔，在 `EKS` 自建工作流程引擎與資料庫會大幅拉高營運成本。
> * **為何排除 D**：`SNS` 扇出會讓四個步驟**同時平行執行**，但驗證庫存、扣款、開票與出貨具有嚴格前後相依性，無法平行亂序執行，且 `SNS` 本身不提供多步驟狀態回滾補償。

---

### 情境題 2：高流量串流與下游關聯式資料庫背壓保護

**題幹**：一間物流平台從數萬台車載裝置持續接收 GPS 與溫控事件，要求同時支援兩組獨立系統：(1) 即時冷鏈異常偵測分析（需依車輛 ID 維持事件順序）；(2) 稽核歸檔至 `Amazon S3` 供日後批次分析。同時平台另有一個舊有的 `Amazon RDS` 資料庫需要接收部分高優先級警報寫入，但 `RDS` 連線容量有限，過去尖峰期間曾多次因連線數爆滿而當機。下列哪項設計最合適？

* A. 裝置經 `API Gateway` 與 `Lambda` 同步寫入 `RDS`，再以資料庫觸發器將事件匯出至冷鏈偵測系統，並以排程定期匯出至 `S3` 供稽核使用。
* B. 以 `Kinesis` 依車輛 ID 分區，供偵測與 `Firehose` 歸檔；警報經 `SQS` 緩衝，由限制並發的 `Lambda` 寫入 `RDS`。
* C. 將事件寫入 `SQS Standard`，由偵測、`S3` 歸檔與 `RDS` 寫入三組消費者輪詢同一條佇列，並以 `DLQ` 處理失敗訊息。
* D. 將事件發布至 `SNS Standard`，推送給偵測系統與 `Firehose`，並由不限制並發的 `Lambda` 將警報即時寫入 `RDS`。

> **正解：B**
>
> **詳解**：
> * **為何選 B**：`Kinesis Data Streams` 提供以 Partition Key（車輛 ID）保證的單一分片內順序與多消費者獨立讀取能力，完美滿足冷鏈即時分析與歷史重播需求；`Data Firehose` 可無伺服器批次寫入 `S3`；面對脆弱的 `RDS`，將高優先警報先經 `SQS` 緩衝再以**受限並發的消費者（與 `RDS Proxy`）** 落地，是標準的背壓控制架構。
> * **為何排除 A**：同步寫入將使車載尖峰流量直接衝垮 `RDS`，且無法獨立擴展串流分析。
> * **為何排除 C**：`SQS Standard` 不保證嚴格順序，且同一條佇列若由三個獨立系統共用輪詢，訊息只會被其中一個消費者取走，導致其餘兩個系統漏失資料。
> * **為何排除 D**：`SNS Standard` 不保證車輛 ID 順序，且不設並發上限的 `Lambda` 會在尖峰時段再次打爆 `RDS` 連線池。

---

### 情境題 3：企業級 Lakehouse 權限控管與合規資料更新

**題幹**：一間大型零售企業將所有銷售與客戶資料存放在 `Amazon S3` 並以 `Parquet` 格式儲存。近期面臨兩大挑戰：(1) 不同區域的分析團隊必須存取同一份表單，但**只能讀取所屬區域的資料列，且禁止檢視客戶電子郵件與電話欄位**，過去工程師只好依區域複製數十份 S3 資料副本，造成嚴重重複儲存與同步不一致；(2) 因個資法規要求，平台必須支援**單筆客戶紀錄刪除**，且需保留歷史快照以供內部稽核回溯過去特定時間點的報表結果。下列哪個組合最符合最佳實務？

* A. 維持 `Parquet` 格式，依區域拆分貯體並分別設定 `Bucket Policy`；個資刪除則以每日批次重寫整個歷史資料夾完成。
* B. 在 `EC2` 自建單一資料倉儲，每日全量複製資料，並以資料庫檢視表限制各區域可見的欄位與資料列。
* C. 將資料搬移至 `DynamoDB Global Tables`，以 IAM 條件限制各區域可讀取的項目與屬性，並由報表工具直接查詢。
* D. 將資料表改為 `Apache Iceberg` 格式，並以 `Lake Formation` 設定欄級與列級權限，讓各區域團隊共用同一份資料。

> **正解：D**
>
> **詳解**：
> * **為何選 D**：`Apache Iceberg` 補足了傳統 `S3` 資料湖缺乏的 ACID 交易、單筆更新/刪除與 Time Travel 快照回溯能力（亦免除手動重寫整區歷史檔案）；`AWS Lake Formation` 的 `LF-Tags` 與欄級／列級過濾則徹底消除「為了分權而複製多份 S3 資料」的反模式。
> * **為何排除 A**：`S3 Bucket Policy` 無法做到跨引擎的欄級與列級資料過濾，每日全量重寫也會大幅增加運算與維運風險。
> * **為何排除 B**：單一 `EC2` 自管倉儲兼具單點故障風險、高維運負擔且未能解決開放資料湖的儲存與演進需求。
> * **為何排除 C**：`DynamoDB` 屬於 OLTP 鍵值／文件型資料庫，不適合取代資料湖進行大規模 SQL 分析與跨欄列聚合報表。

---

### 情境題 4：跨組織隱私保護聯合分析

**題幹**：一間航空公司與一間連鎖飯店集團希望共同分析「高頻旅客重疊率與平均消費區間」，藉此評估聯名行銷活動效益。雙方簽訂嚴格的法務合約：**雙方絕不得將原始客戶清單搬移至對方帳戶、也不得透過任何第三方中繼資料庫集中存放明文個資，且必須確保任何查詢結果皆無法反推出單一旅客的消費行為**。下列哪項 AWS 服務設計最能滿足此需求？

* A. 以 `S3` 複寫將飯店資料寫入航空公司的加密貯體，由 `Athena` 執行 `JOIN`，並僅將彙總結果提供給飯店。
* B. 以 `AWS Clean Rooms` 建立協作，原始資料留在各自帳戶，並以分析規則與差量隱私限制查詢輸出。
* C. 以 `Lake Formation` 開放雙方原始資料列的跨帳戶讀取權限，並以保密協議要求分析師只能匯出彙總結果。
* D. 以 `DataSync` 將雙方檔案傳送至獨立的共用 `EC2`，執行比對程式後立即刪除原始檔案，只保留統計結果。

> **正解：B**
>
> **詳解**：
> * **為何選 B**：`AWS Clean Rooms` 專為「互不信任之跨組織協作、不搬移原始資料、防止反推個別資料」而設計。分析規則可強制限制輸出格式與最小聚合門檻，差量隱私則須搭配**自訂（Custom）分析規則**使用；兩者將合規約束從「口頭承諾」提升為「系統級護欄」。
> * **為何排除 A 與 D**：兩者都直接把原始客戶資料搬移或集中至單一方的帳戶／伺服器，直接違反法務合約。
> * **為何排除 C**：開放原始資料列讀取，缺乏技術上的防反推與聚合限制；僅靠協議約束分析師，無法符合企業稽核要求。

---

### 情境題 5：離線工廠容器平台與佇列擴展

**題幹**：一間製造商要在 30 座工廠部署容器化品管系統，並在雲端以 `Amazon ECS` 彙整處理結果。條件如下：(1) 工廠使用**自有伺服器**，部分廠區網路可能**中斷數週**，期間仍須能部署與重新排程容器；(2) 團隊已採用 Kubernetes；(3) 雲端 ECS 服務從 `SQS` 讀取影像工作，CPU 使用率長期偏低，但尖峰時訊息積壓數小時。下列哪種設計最合適？

* A. 工廠使用 `EKS Anywhere`；雲端 ECS 服務依「每個 Task 的待處理訊息數」以目標追蹤方式擴展。
* B. 工廠使用 `ECS Anywhere` 納管自有伺服器；雲端 ECS 服務改以記憶體使用率進行目標追蹤擴展。
* C. 工廠部署 `AWS Outposts` 執行本地容器；雲端 ECS 服務固定維持尖峰所需的 Task 數量，避免訊息積壓。
* D. 工廠改用最近的 `AWS Local Zones` 執行 `EKS` 節點；雲端 ECS 服務降低 CPU 目標值，以提早擴展。

> **正解：A**
>
> **詳解**：
> * **為何選 A**：`EKS Anywhere` 的控制平面位於地端，離線時仍可部署與排程，並可使用自有硬體與既有 Kubernetes 技能。佇列工作受限於 I/O 時，CPU 無法反映積壓，應以每個 Task 的待處理訊息數擴展。
> * **為何排除 B**：`ECS Anywhere` 的控制平面在 AWS 區域，斷線期間無法排程；記憶體使用率同樣不反映佇列積壓。
> * **為何排除 C**：`Outposts` 使用 AWS 硬體，且依賴與區域的連線；固定維持尖峰容量會造成閒置浪費。
> * **為何排除 D**：`Local Zones` 位於都會區而非工廠內，斷網後無法使用；調整 CPU 門檻也沒有對準瓶頸。

---

### 常見陷阱與關鍵字判讀

| 題幹常見關鍵字 | 優先聯想服務／架構 | 易混淆陷阱提醒 |
| :--- | :--- | :--- |
| 「多步驟流程＋失敗補償（Saga）」 | `AWS Step Functions` | 勿選單一 `Lambda` 串行呼叫或 `SNS` 平行廣播 |
| 「削峰填谷＋保護有限連線的 RDBMS」 | `SQS` + 受限並發消費者（可搭 `RDS Proxy`） | 勿忘記控制消費者並發上限，否則尖峰仍會打爆資料庫 |
| 「嚴格順序＋多組獨立分析＋歷史重播」 | `Kinesis Data Streams`（Partition Key / Enhanced Fan-Out） | 勿將所有異質消費者指向同一條 `SQS` 佇列 |
| 「免複製資料副本＋欄級/列級細粒度權限」 | `AWS Lake Formation`（`LF-Tags` + Data Filters） | 勿選 `S3 Bucket Policy`（無法做 SQL 欄/列過濾） |
| 「資料湖支援 ACID、個資單筆刪除、Time Travel」 | `Apache Iceberg` | 傳統純 `Parquet`/`CSV` 不具原生快照與安全列級刪除能力 |
| 「跨組織聯合分析＋不交換原始資料＋防反推」 | `AWS Clean Rooms`（Analysis Rules + 差量隱私） | 勿選 `S3` 複寫或集中搬移至第三方中繼帳戶 |
| 「地端容器＋可能長期離線」 | `EKS Anywhere` | `ECS Anywhere` 與 `Outposts` 都依賴與 AWS 區域的連線 |
| 「佇列積壓但 CPU 很低」 | 依每個 Task 的待處理訊息數擴展 | 勿只用 CPU 目標追蹤 |
| 「記憶體速度＋資料不可遺失＋作為主資料庫」 | `Amazon MemoryDB` | 只需快取時選 `ElastiCache`；`DAX` 僅供 `DynamoDB` |
| 「既有 Kafka／JMS 應用搬遷且不改寫」 | `Amazon MSK`／`Amazon MQ` | 勿為了雲端原生而強迫改寫成 `Kinesis`／`SQS` |

---

## 5. 本章對應免費資源與實作連結

* **官方考綱與差異參考**
  * [SAP-C03 官方考綱 (Exam Guide)](https://docs.aws.amazon.com/aws-certification/latest/solutions-architect-professional-03/solutions-architect-professional-03.html)（對照領域一完整工作任務敘述）
  * [SAP-C02 與 SAP-C03 差異比較頁](https://docs.aws.amazon.com/aws-certification/latest/solutions-architect-professional-03/sap-03-comparison.html)（確認現代化資料湖倉與新增技術清單）
* **官方免費導覽與文件補給**
  * AWS Skill Builder：*Domain 1 Review*（官方領域導覽，建立領域一架構視角）
  * AWS 官方文件：*AWS Lake Formation* 核心架構概述（重點閱讀 `LF-Tags`、欄／列／儲存格層級過濾與資料目錄整合）
  * AWS 官方文件：*AWS Clean Rooms* 核心架構概述（重點閱讀分析規則、差量隱私與無須搬移原始資料之協作模式）
* **免費影音與概念速查（舊版補強來源）**

* freeCodeCamp / ExamPro YouTube（Andrew Brown）：*SAP-C02 完整課程*（觀看 Compute、Storage、Database 與 Analytics 章節，鞏固運算、解耦與資料庫核心概念）

> **版本差異提醒**：此來源基於 SAP-C02，請搭配 [SAP-C02 與 SAP-C03 差異比較頁](https://docs.aws.amazon.com/aws-certification/latest/solutions-architect-professional-03/sap-03-comparison.html) 補強現代化 Lakehouse（`AWS Lake Formation` 細粒度權限、`Apache Iceberg` 表格格式）與 `AWS Clean Rooms` 隱私資料協作等 SAP-C03 新增或強化重點。

* [BrainyBee Learn (SAP-C02)](https://learn.brainybeeapp.com/free/aws-sap-c02)（利用概念對照表與字卡複習運算、佇列與資料庫差異）

> **版本差異提醒**：此來源基於 SAP-C02，請搭配 [SAP-C02 與 SAP-C03 差異比較頁](https://docs.aws.amazon.com/aws-certification/latest/solutions-architect-professional-03/sap-03-comparison.html) 補強 `AWS Lake Formation`、`Apache Iceberg`、`AWS Clean Rooms` 以及串流背壓治理等 SAP-C03 新增或強化重點。

* **跨章節延伸**
  * 若想確認 `S3 Intelligent-Tiering` 與整體成本治理細節，請接著閱讀 [第 7 章：成本最佳化架構設計](#/cloud/aws/sap-c03/ch07-cost-optimization)。
  * 若想確認 `Aurora` / `DynamoDB` 跨區容錯與災難復原策略，請參閱 [第 5 章：韌性、DR 與遷移](#/cloud/aws/sap-c03/ch05-resilience-dr-migration)。

---

## 6. 自我檢核清單

- [ ] 我能清楚說明 `EC2`、`ECS/Fargate`、`EKS`、`Lambda` 與 `Step Functions` 的維運負擔與長短流程選型界線。
- [ ] 我能分辨 `SQS`（Standard / FIFO）、`SNS`、`EventBridge` 與 `Kinesis Data Streams` 的順序保證、重播能力與扇出差異。
- [ ] 我能說出至少三種背壓（Backpressure）控制手段（佇列緩衝、消費者並發限制、`DLQ` 隔離或 `Enhanced Fan-Out`）。
- [ ] 我了解 `Aurora Global Database`（單區主寫＋跨區低延遲讀取）與 `DynamoDB Global Tables`（多區雙活寫入＋可選最終一致 MREC 或強一致 MRSC）的架構差異。
- [ ] 我能說明為何 `AWS Lake Formation`（`LF-Tags`、欄／列級過濾）能消除為分權而複製多份 `S3` 資料的反模式。
- [ ] 我能解釋 `Apache Iceberg` 解決了傳統資料湖的哪些痛點（ACID 交易、單筆刪除、Time Travel、Schema Evolution）。
- [ ] 我能正確辨識 `AWS Clean Rooms` 的適用場景，並了解它與直接跨帳戶複寫資料的本質差異。
- [ ] 我能選擇 `ALB`、`NLB` 與 `API Gateway` 作為入口，並說明 `ECS Service Connect`、HPA、`Karpenter` 與 `Application Auto Scaling` 的角色。
- [ ] 我能比較 Silo、Pool、Bridge 租戶模型，並依離線能力與硬體歸屬選擇 `Outposts`、`Local Zones`、`ECS Anywhere` 或 `EKS Anywhere`。
- [ ] 我能依需求選擇專用資料庫與快取，並分辨 `MSK`、`Amazon MQ`、`AppFlow`、`Storage Gateway` 與 `Transfer Family`。
- [ ] 我已完成本章 5 題情境判斷題，且能清楚指出各個干擾選項被淘汰的核心理由。

---

> **導覽**：[第 2 章：進階網路與混合雲](#/cloud/aws/sap-c03/ch02-networking-hybrid-connectivity) ｜ [SAP-C03 總覽](#/cloud/aws/sap-c03/overview) ｜ [第 4 章：GenAI 與 Agentic AI](#/cloud/aws/sap-c03/ch04-genai-agentic-ai)
