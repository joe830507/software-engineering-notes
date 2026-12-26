# 第 6 章：營運卓越、IaC 自動化與低成本可觀測性

> **導覽**：[第 5 章：韌性、DR 與遷移](#/cloud/aws/sap-c03/ch05-resilience-dr-migration) ｜ [SAP-C03 總覽](#/cloud/aws/sap-c03/overview) ｜ [第 7 章：成本最佳化架構設計](#/cloud/aws/sap-c03/ch07-cost-optimization)

## 1. 本章學習目標

完成本章閱讀後，你應該能具備以下營運卓越與自動化架構能力：

* **企業級 IaC 與治理選型**：熟練運用 `AWS CloudFormation` 的 `StackSets`（跨帳戶／跨區域）、`Nested Stacks`、`Drift Detection` 與 `Hooks`，並能判斷何時以 `AWS CDK` 建立可重用的標準元件。
* **CI/CD 安全部署與回滾設計**：依據停機容忍度、回滾速度、額外算力成本與風險暴露範圍，在藍綠部署（Blue/Green）、金絲雀部署（Canary）、線性（Linear）與滾動／就地部署之間做出正確取捨，並整合 `AWS CodePipeline` / `AWS CodeDeploy` 與自動回滾。
* **低成本可觀測性架構（SAP-C03 強化重點）**：透過 `CloudWatch Logs` 類型分層與保留期歸檔、避免高基數（High-cardinality）自訂指標、運用 `Metric Filter` / `EMF`、`AWS X-Ray` 取樣控制與 `Amazon Managed Service for Prometheus (AMP)` 分工，打造兼顧可視度與預算紀律的監控架構。
* **安全交付與可靠性自動化**：設計跨帳戶交付管線、政策即程式碼、使用者體驗監測、分散式容錯模式與自動化維運。

---

## 2. 對應考綱領域與配分

本教材依據官方考綱的領域編號（詳見 [SAP-C03 官方考綱](https://docs.aws.amazon.com/aws-certification/latest/solutions-architect-professional-03/solutions-architect-professional-03.html)），本章主責如下：

| 對應資訊 | 說明 |
| :--- | :--- |
| **對應領域** | **領域五：營運卓越與自動化（Operational Excellence and Automation）** |
| **配分比例** | **20%** |
| **版本時程** | SAP-C02 已於 **2026-11-16** 退役；SAP-C03 自 **2026-11-17** 全面實施（180 分鐘／75 題，65 題計分、10 題不計分實驗題，750 分及格，報名費 US$300） |
| **SSOT 邊界分工** | 本章為 **`CloudWatch` / `AWS X-Ray` / `AMP` 低成本可觀測性主責章節**；`Amazon Bedrock` 的 Token 用量追蹤請參閱 [第 4 章](#/cloud/aws/sap-c03/ch04-genai-agentic-ai)；整體企業預算與帳單分析（`CUR` / `AWS Budgets` / `Cost Explorer`）請參閱 [第 7 章](#/cloud/aws/sap-c03/ch07-cost-optimization)；`AWS Organizations` 與 `SCP` 治理底座請參閱 [第 1 章（上）](#/cloud/aws/sap-c03/ch01a-multi-account-governance) |

* **In-Scope（本章重點）**：跨帳戶／跨區域 IaC 規模化部署、組態漂移偵測、自助服務治理、CI/CD 部署與自動回滾策略、低成本日誌／指標／分散式追蹤架構治理。
* **Out-of-Scope（明確不考，本章不展開）**：作業系統（OS）底層參數調校、應用程式原始碼層級除錯與語言文法教學、資安事件數位鑑識（Forensics）。

---

## 3. 核心架構觀念與決策對照表

### 3.1 `AWS CloudFormation` 進階與 `AWS CDK` 規模化治理

當企業從單一帳戶成長為數十甚至數百個 AWS 帳戶時，手動套用範本會立刻失控。架構師必須清楚區分「**平台團隊集中推送基準設施**」與「**開發團隊以標準元件自行部署應用**」兩種治理情境。

* **`AWS CloudFormation` 核心規模化機制**：
  * **`StackSets`（跨帳戶／跨區域部署）**：單一操作即可將統一的基線資源（如 VPC 護欄、IAM Role、稽核設定、監控警報）部署至整個組織多個帳戶與多個區域。整合 `AWS Organizations` 的 **`Service-managed` 權限模式**時，甚至能做到**新帳戶一加入指定 OU 就自動部署**，並在帳戶移出時自動清理；若無整合 Organizations 則採 `Self-managed` 模式（需自行預置跨帳戶執行角色）。
  * **`Nested Stacks`（巢狀堆疊）**：將龐大單體範本依生命週期與職責拆解為可重用的子範本（例如網路層、資料庫層、應用層），既可避免超過單一範本資源上限，也能提升模組重用率與縮減變更影響半徑。
  * **`Drift Detection`（漂移偵測）**：主動比對實際運作中的資源狀態與 CloudFormation 範本預期狀態，即時揪出工程師在 Console 手動修改（ClickOps）造成的組態漂移。
  * **安全變更防呆**：透過 **`Change Sets`（變更集）** 事前預覽「更新會就地修改還是會刪除重建有狀態資源」，並對核心資料庫／`S3` 加上 `DeletionPolicy: Retain` 與 `Stack Policy` 防止誤刪。
* **`AWS CDK`（以程式語言定義基礎設施）**：
  * 使用 TypeScript、Python 等語言撰寫，**合成（Synthesize）為 `CloudFormation` 範本後部署**，因此仍具備 Change Sets、回滾與漂移偵測能力。
  * **核心價值**：平台團隊可將加密、日誌與標籤等標準封裝為共用 Construct，讓各團隊重用。以 **CDK Aspects** 在合成階段檢查規範，再由 `CloudFormation Hooks` 於佈建前強制把關。
  * **部署前提**：每個目標帳戶與區域須先完成 **Bootstrap**，跨帳戶部署時還要設定信任關係。

#### `StackSets` vs `Nested Stacks` vs `AWS CDK` 比較表

| 比較維度 | `CloudFormation StackSets` | `CloudFormation Nested Stacks` | `AWS CDK` |
| :--- | :--- | :--- | :--- |
| **核心定位** | **由上而下集中推送**至多個帳戶與區域 | 單一應用範本的**模組化拆分** | 以程式語言**撰寫並重用**基礎設施元件 |
| **誰觸發部署** | 平台團隊；新帳戶加入 OU 時可自動部署 | 主堆疊一併編排 | 應用團隊或 CI/CD 管線 |
| **權限特性** | `Service-managed`（Organizations）或 `Self-managed` 執行角色 | 沿用根堆疊的執行角色 | 使用 Bootstrap 建立的部署角色，可依帳戶限縮 |
| **典型適用場景** | 全組織安全角色、`Config`、監控與 Hooks 基線 | 拆解大型範本、重用網路或資料庫模組 | 多團隊共用標準元件、需要迴圈與條件等程式邏輯 |
| **不適用情境** | 各團隊自行決定何時建立的應用環境 | 批次部署至多個帳戶與區域 | 只需少量靜態資源，或團隊不熟悉程式語言 |

> **`AWS Service Catalog` 補充**：它可將核准的範本包裝成產品，並以 Launch Constraint 讓使用者在沒有底層建立權限的情況下自助部署。此服務**未列入 SAP-C03 官方範圍清單**，只需認得名稱與定位，不必投入大量時間。

### 3.2 CI/CD 自動化部署與安全回滾策略

SAP-C03 針對部署策略的常見考法是「同時限制**零停機（Zero downtime）**、**最小化壞版本影響範圍**、**快速自動回滾**與**避免雙倍閒置資源長期存在**」。

```mermaid
flowchart LR
  SRC["原始碼變更"] --> CP["AWS CodePipeline (編排管線)"]
  CP --> CB["AWS CodeBuild (測試與建置映像檔)"]
  CB --> CD["AWS CodeDeploy (藍綠 / 金絲雀 / 線性切換)"]
  CD --> VER["小比例真實流量驗證"]
  VER --> CW["CloudWatch Alarms (錯誤率 / 延遲監控)"]
  CW -->|"指標正常"| FULL["逐步擴展至全量流量"]
  CW -.->|"觸發異常警報"| RB["自動回滾 (切回舊版本並保留稽核軌跡)"]
```

#### CI/CD 部署與回滾策略比較表

| 部署策略 | 停機時間 | 回滾速度與方式 | 額外資源成本 | 故障影響範圍（Blast Radius） | 典型適用場景與 AWS 支援 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **就地／滾動部署（In-place / Rolling）** | 極低至無（但批次不足時可能短暫降級） | 慢（需重新部署舊版程式碼或映像檔，且容易殘留舊狀態） | **最低**（重複使用既有執行個體） | 中至高（若健康檢查未及時攔截，多台會陸續覆寫） | 非核心內部工具、對預算極敏感且可接受較慢回滾之 `EC2` / `ASG` 工作負載 |
| **不可變部署（Immutable）** | 無停機 | 中（新執行個體群未達標可直接捨棄並保留原群組） | 中（部署期間暫時新增一組執行個體） | 低（驗證完成前不汰換舊執行個體） | 需確保每台伺服器狀態乾淨一致、避免版本疊加漂移之環境 |
| **藍綠部署（Blue/Green）** | **零停機**（透過負載平衡器／目標群組／Route 53 切換） | **極快**（直接將流量切回尚未銷毀的藍環境） | **高（短暫雙倍資源）**（切換驗證期兩套並存，確認穩定後再釋放舊環境） | 全量切換瞬間若未先驗證，全數用戶可能同時撞到新版異常 | 核心服務大版本升級、要求瞬間切回之 `ECS` / `EC2` / `RDS` 情境 |
| **金絲雀部署（Canary）** | **零停機** | **極快**（異常即停止導流並退回舊版） | 低至中（依平台機制僅分流極小比例流量至新版） | **最小**（僅極少數真實用戶先承擔驗證風險） | 搭配 `CodeDeploy`（`Lambda` / `ECS`）進行高風險新功能小比例實測；`API Gateway` 則使用自身的 canary release 功能 |
| **線性部署（Linear）** | **零停機** | **快**（任一階段警報觸發即自動停止並回滾） | 低至中 | 可控（依固定百分比與間隔時間漸進放量） | 希望平滑觀察新版本在高流量階段的效能與錯誤率，避免一次跳轉至全量 |

> **資料庫 Schema 變更的隱藏陷阱**：運算層雖然可以瞬間把流量從綠環境切回藍環境，但若新版本順手執行了「刪除欄位」等具破壞性的資料庫結構變更，舊版本切回去就會立刻當機。正確實務是採 **Expand-and-Contract（先擴充相容、待舊版完全退役後再移除舊欄位）** 的兩階段演進原則。

### 3.3 【SAP-C03 強化】低成本可觀測性架構設計（全教材 SSOT）

在舊版思維中，工程師常將所有除錯日誌與高細粒度自訂指標無上限送進 `CloudWatch`，直到月底帳單暴增才驚覺可觀測性費用甚至超越運算本身。**SAP-C03 顯著強化了「如何在保留故障排除能力的前提下控制可觀測性成本」的架構判斷**。

#### 四大低成本可觀測性治理支柱

1. **`CloudWatch Logs` 類型分層與生命週期歸檔**
   * **Log Class 分層選型**：依據查詢頻率與即時分析需求將 Log Group 分流——需要即時 Subscription Filter、即時指標萃取（Metric Filter）與異常偵測的核心交易日誌採用 `Standard`；僅供偶爾資安查核或事故追查、不需要即時告警串流的大容量除錯／存取日誌，改用攝取成本更低的 **`Essentials`** 類型（原名 `Infrequent Access`，IA）。此類型不支援 Subscription Filter、Metric Filter 與 `EMF`，且類型只能在建立 Log Group 時指定，既有群組須另建新群組。
   * **強制 Retention 保留期限**：**絕對不要讓所有 Log Group 停留在預設的「永不過期（Never expire）」**。依合規需求將短期熱資料留在 `CloudWatch Logs`，超期冷資料透過匯出歸檔至 `Amazon S3` 並搭配 Lifecycle 策略轉移至低成本歸檔類別（架構整合與計費視角分別詳見 [第 3 章](#/cloud/aws/sap-c03/ch03-cloud-native-lakehouse) 與 [第 7 章](#/cloud/aws/sap-c03/ch07-cost-optimization)）。
2. **`CloudWatch Metrics` 高基數陷阱與 `EMF` / `Metric Filter`**
   * **杜絕高基數（High-cardinality）Dimension**：每一個獨特的指標名稱＋維度組合（Dimension combination）都會被視為一條獨立自訂指標計費。**千萬不要把 `user_id`、`request_id`、`order_id` 或隨機 Session ID 放進自訂指標 Dimension**，否則會產生數百萬條昂貴且幾乎無法做趨勢告警的碎片指標。高基數明細應寫入結構化 JSON 日誌，需要時才透過 `CloudWatch Logs Insights` 臨時查詢。
   * **善用 `Embedded Metric Format (EMF)` 與 `Metric Filter`**：與其在程式碼內對每個事件同步呼叫 `PutMetricData` API（同時產生額外呼叫費用與網路延遲），應直接輸出符合 EMF 規範的結構化日誌（由背景非同步萃取彙總指標），或由 `Metric Filter` 從 `Standard` 日誌群組中擷取真正需要觸發告警的關鍵指標（例如 HTTP 5xx 次數）。
3. **`CloudWatch Alarms` 與告警疲勞降噪**
   * 善用 **`Composite Alarms`（複合警報）** 將多個高度相關的子系統條件（例如「延遲飆高 **AND** 錯誤率升高」）組合成單一告警，減少大量重複通知與不必要的值班干擾。
4. **分散式追蹤與容器指標合理分工（`AWS X-Ray` 與 `AMP`）**
   * **`AWS X-Ray`（與 OpenTelemetry / ADOT）**：生產環境**切勿無腦設定 100% 全量追蹤取樣**！應設定分層 **Sampling Rules（取樣規則）**——例如一般成功健康檢查採極低取樣率，而關鍵交易路徑或發生異常錯誤的請求提高保留比例。同時區分：需要用來篩選搜尋的欄位設為 **Annotation**，僅供展開檢視除錯上下文的資料設為 **Metadata**。
   * **`Amazon Managed Service for Prometheus (AMP)`**：針對大規模 `Amazon EKS` / Kubernetes 叢集與既有採用 **PromQL** 生態系的雲端原生團隊，將大量容器與微服務時間序列指標集中送往受管相容 Prometheus 的 `AMP`，能避免在 `CloudWatch` 自管大量高維度容器指標，同時保留原生開源生態整合彈性。

#### 可觀測性工具與低成本治理比較表

| 工具／機制 | 核心用途 | 主要成本驅動因子 | 低成本治理最佳實務 | 典型適用場景與限制 |
| :--- | :--- | :--- | :--- | :--- |
| **`CloudWatch Logs`（`Standard` vs `Essentials`，原 `Infrequent Access`）** | 集中收集、保存與查詢文字／結構化日誌（`Logs Insights`） | 日誌攝取量（Ingestion）、儲存量與即時查詢掃描量 | 高頻告警日誌用 `Standard`、大容量低頻查詢日誌分流至 **`Essentials`（原 IA）**；**明確設定 Retention**，冷資料歸檔至 `S3` | 注意：`Essentials` 不支援 Subscription Filter、Metric Filter 與 `EMF`，不可誤用於需即時串流處理的關鍵日誌 |
| **`CloudWatch Metrics`（含 `Metric Filter` / `EMF`）** | 數值趨勢監控、自動化擴縮與告警依據 | 獨特自訂指標數量（指標名 × Dimension 組合數）與 API 呼叫次數 | **嚴禁高基數 Dimension**（如 `user_id`、`request_id`）；改以 **`EMF`** 或 `Metric Filter` 萃取低基數彙總指標 | 適合核心業務與基礎設施 SLI（延遲、錯誤率、飽和度）；明細追查改回 `Logs Insights` |
| **`CloudWatch Alarms` / `Composite Alarms`** | 狀態異常偵測、觸發 SNS 通知與部署自動回滾 | 啟用之警報數量與解析度（標準 vs 高解析度） | 僅針對真正影響用戶體驗的關鍵指標設高解析度；以 **`Composite Alarms`** 合併相關條件降低雜訊 | 搭配 `CodeDeploy` 達成部署失敗自動回滾 |
| **`AWS X-Ray`（搭配 ADOT / OTel）** | 跨微服務分散式追蹤、瓶頸與相依性拓樸分析 | 記錄與掃描之追蹤片段（Traces）數量 | 設定 **Sampling Rules 取樣率**（常態低取樣＋關鍵／錯誤路徑重點保留）；正確區分 Annotation 與 Metadata | 適合無伺服器與微服務延遲追查；不建議生產高流量全量無條件 100% 取樣 |
| **`Amazon Managed Service for Prometheus (AMP)`** | 受管 Prometheus 相容指標後端（支援 PromQL） | 攝取樣本數、查詢量與儲存量 | 調整 Scrape 間隔與丟棄無用指標（Relabeling 過濾高基數標籤），統一交由受管服務降低自建維運 | 適合大規模 `EKS` / Kubernetes 與重度使用 PromQL 團隊；搭配 `Amazon Managed Grafana` 可視化 |

### 3.4 安全軟體供應鏈與跨帳戶交付管線

#### 政策即程式碼：越早攔截，修正成本越低

| 檢查時機 | 機制 | 能否強制 | 限制 |
| :--- | :--- | :--- | :--- |
| **開發與建置階段** | CDK Aspects、`cfn-guard`、`CodeBuild` 測試 | 只對經過該管線的變更有效 | 繞過管線就不會檢查 |
| **佈建當下** | **`CloudFormation Hooks`**（以 Guard 規則、`Lambda` 或 Control Tower 主動控制項撰寫） | 可設為警告或**阻擋** | 只涵蓋 `CloudFormation` 與 `Cloud Control API` 路徑 |
| **API 呼叫當下** | `SCP`／`RCP` | **強制** | 難以檢查複雜的資源屬性 |
| **佈建之後** | `AWS Config` | 偵測並可自動補救 | 違規資源已短暫存在 |

以 `StackSets` 將 Hooks 部署至整個 OU，新帳戶加入時也會自動取得相同規則。

#### 映像與產物安全

* **掃描**：在管線以 `Amazon Inspector` 掃描映像，嚴重漏洞超過門檻就讓階段失敗；推送至 `ECR` 後以增強掃描持續檢查新公布的漏洞。
* **簽章**：以 `AWS Signer` 簽署容器映像或 `Lambda` 程式碼，部署端驗證簽章，確保產物來自核准管線。**掃描確認有沒有漏洞，簽章確認來源與完整性**，兩者不能互相取代。
* **不可變標籤**：啟用 `ECR` 不可變標籤，並以摘要（Digest）部署，避免同一標籤被覆寫。

#### 跨帳戶升級（Promotion）

1. 管線與產物貯體放在**工具帳戶**，產物以**客戶受管 KMS 金鑰**加密，並授權目標帳戶使用。AWS 受管金鑰無法跨帳戶授權。
2. 管線以 `AssumeRole` 進入開發、測試、正式帳戶的部署角色，各角色只具備部署所需權限。
3. **只建置一次，沿用同一產物**逐環境升級；若每個環境重新建置，就無法保證測試過的版本等同上線版本。
4. 正式環境前加入人工核准與自動化測試；變更凍結期可停用階段轉換。

使用 CDK 時，目標帳戶與區域須先執行 **Bootstrap** 並信任工具帳戶，CDK Pipelines 才能跨帳戶部署。原始碼可使用 `CodeCommit`，或以 `CodeConnections` 連接 GitHub、GitLab 等外部儲存庫。

### 3.5 使用者體驗與跨帳戶可觀測性

3.3 節處理成本；本節處理「該觀測什麼、從哪裡觀測」。

| 工具 | 資料來源 | 回答的問題 | 選用關鍵字 |
| :--- | :--- | :--- | :--- |
| **`CloudWatch Synthetics`** | 排程執行的模擬腳本 | 沒有使用者時，關鍵流程是否仍正常？ | 主動監測、夜間低流量、搶先發現故障 |
| **`CloudWatch RUM`** | 真實使用者的瀏覽器或行動裝置 | 實際使用者遇到的載入時間與錯誤是什麼？ | 依地區、裝置、瀏覽器分析 |
| **`CloudWatch Application Signals`** | 應用自動儀表化（ADOT） | 各服務是否達成 **SLO**？ | 服務健康、錯誤預算、減少手動儀表化 |
| **`CloudWatch Container Insights`** | `ECS`／`EKS` 指標與日誌 | 叢集、節點與 Pod 的資源瓶頸在哪裡？ | 容器效能與容量 |

* **集中檢視**：以 **CloudWatch 跨帳戶可觀測性**將來源帳戶連結至監控帳戶，可在同一區域直接查詢指標、日誌與追蹤，**不必複製資料**。
* **集中保存**：需要把日誌實際複製到日誌帳戶（例如跨區彙整、獨立保存）時，使用 CloudWatch 日誌集中規則，或以 Subscription Filter 經 `Data Firehose` 傳送至 `S3`。集中複製會增加傳輸與儲存成本。
* **以 SLO 告警**：告警應反映使用者受影響的程度（錯誤率、延遲），而非每台主機的 CPU。

### 3.6 可靠性模式與自動化維運

#### 分散式系統容錯模式

| 模式 | 解決的問題 | AWS 實作方式 | 常見誤用 |
| :--- | :--- | :--- | :--- |
| **指數退避＋抖動** | 暫時性錯誤與限流 | AWS SDK 內建重試、`Step Functions` Retry | 所有用戶端同時立即重試，形成重試風暴 |
| **斷路器（Circuit Breaker）** | 下游**持續故障**時仍不斷呼叫 | 以 `DynamoDB`（TTL）記錄狀態，由 `Step Functions` 判斷是否快速失敗 | 下游已停擺仍只靠重試 |
| **艙壁隔離（Bulkhead）** | 單一租戶或功能耗盡共用資源 | 分開佇列、`Lambda` 保留並發、分開 Target Group 或 Cell | 所有工作共用同一個執行緒池或佇列 |
| **速率限制與卸載** | 流量超過安全容量 | `API Gateway` 節流、`AWS WAF` 速率規則、`SQS` 緩衝 | 無限制接收請求，導致整體雪崩 |
| **冪等性** | 重試造成重複處理 | 冪等鍵＋ `DynamoDB` 條件寫入 | 加了重試卻沒有處理重複扣款 |

> **重試與斷路器的分界**：短暫錯誤用退避重試；錯誤持續發生時由斷路器停止呼叫，讓下游有時間恢復。

#### `EC2 Auto Scaling` 政策選型

| 政策 | 適用流量 | 注意事項 |
| :--- | :--- | :--- |
| **目標追蹤** | 大多數一般負載（預設首選） | 指標必須隨容量增加而下降 |
| **步進調整** | 需要依超標幅度採取不同反應 | 門檻須自行調校 |
| **排程調整** | 已知時間的尖峰 | 突發流量仍需搭配動態政策 |
| **預測調整** | 有規律週期、啟動時間較長的負載 | 依歷史模式提前擴展；應搭配目標追蹤處理意外流量 |

#### 維運自動化

* **`Systems Manager` Automation**：把操作手冊寫成可重複執行的 Runbook，由 `EventBridge` 或警報觸發，並可跨帳戶、跨區域執行；高風險步驟可加入核准。
* **`Patch Manager`**：以修補基準、維護時段與分批執行降低風險。無狀態執行個體應優先**重建映像並輪替**，不要就地修補。
* **`Session Manager`**：以 IAM 控制並記錄主機登入，不需要開放 SSH 連接埠或維護跳板機。
* **`Service Quotas`**：監控配額使用率並設定警報，**擴展或 DR 切換前**先申請調高；也可用配額請求範本套用至新帳戶。

> **服務現況**：`Systems Manager` 的 **Change Manager** 與 **Incident Manager** 已不再開放新客戶。新架構以 Automation 核准步驟、`EventBridge` 與既有 ITSM 或值班系統整合。

---

## 4. 實務情境判斷題／常見陷阱

### 情境題 1：多帳戶基線自動部署與佈建前強制檢查

**題幹**：一間大型企業已導入 `AWS Organizations`，旗下有上百個業務帳戶，每週仍會新增數個。平台團隊有兩項需求：(1) 屬於「Production」或「Sandbox」OU 的新舊帳戶，**必須自動取得統一的監控警報與安全角色**，不得仰賴人工補裝；(2) 各應用小組可用 `AWS CDK` 自行部署，但**未加密的資料庫與儲存資源必須在建立前就被阻擋**，且不能因小組略過自己的管線檢查而失效。下列哪種組合最適合？

* A. 要求各小組在新帳戶執行基線範本；並在共用 CDK 函式庫提供加密預設值，由各小組在自己的管線執行 `cfn-guard` 檢查，未通過時停止部署。
* B. 以啟用自動部署的 `Service-managed` `StackSets`，對目標 OU 部署基線與阻擋模式的 `CloudFormation Hooks`。
* C. 將所有業務帳戶合併為單一帳戶，以一個大型 `Nested Stack` 統一部署基線與應用環境，並在父範本中設定加密參數。
* D. 以 `Drift Detection` 找出缺少基線的帳戶並通知補建；以 `AWS Config` 規則在資源建立後，自動補救未加密的設定。

> **正解：B**
>
> **詳解**：
> * **為何選 B**：`Service-managed` StackSets 可隨 OU 成員變動自動部署基線。CDK 最終透過 `CloudFormation` 佈建，因此帳戶端的 Hooks 會在建立資源前檢查，即使略過管線檢查仍然有效。
> * **為何排除 A**：手動執行無法涵蓋新帳戶；函式庫預設值與管線檢查都可能被小組略過，不具強制力。
> * **為何排除 C**：合併帳戶會破壞影響範圍隔離，違背多帳戶最佳實務（詳見 [第 1 章（上）](#/cloud/aws/sap-c03/ch01a-multi-account-governance)）。
> * **為何排除 D**：`Drift Detection` 只能比對既有堆疊的偏移；`Config` 在建立後才評估，不符合「建立前阻擋」。
>
> **延伸提醒**：Hooks 不檢查直接呼叫服務 API 或主控台建立的資源，仍應搭配 `SCP` 限制，並以 `Config` 持續偵測。

---

### 情境題 2：高風險生產部署之零停機、小範圍驗證與自動回滾

**題幹**：一間金融科技公司將核心帳務 API 部署在 `Amazon ECS`（`AWS Fargate`）與 `AWS Lambda` 上。近期一次改版因未察覺的相依性設定錯誤，在一次全量更新後導致所有用戶同時受到影響，且花費超過 20 分鐘才人工重新部署舊版。團隊希望下次發布符合：(1) **零停機**；(2) 新版上線時**先讓極小比例的真實流量驗證數分鐘**，避免全量受災；(3) 一旦 5xx 錯誤率升高即**自動即時回滾**，且**無須開發人員半夜手動介入**。下列哪種設計最符合？

* A. 採用就地滾動部署，加大每批替換數量以縮短發布時間，並移除健康檢查，避免新版因暖機較慢而被誤判為失敗，再由值班人員確認結果。
* B. 將服務移至 `EC2`，以 SSH 腳本逐台更新程式碼，並由值班工程師觀察一小時，發現異常時再手動還原舊版。
* C. 採用藍綠部署，一次將全部流量切換至綠環境，確認部署成功後立即刪除藍環境，以減少雙倍資源的成本。
* D. 以 `CodeDeploy` 進行金絲雀部署，並綁定 5xx 錯誤率的 `CloudWatch Alarm` 以自動回滾。

> **正解：D**
>
> **詳解**：
> * **為何選 D**：`CodePipeline` + `CodeDeploy` 的金絲雀／線性部署搭配 `CloudWatch Alarm` 自動回滾，完美滿足零停機、小比例先驗（縮小爆炸半徑）與無人值守快速回復；同時兼顧資料庫 Schema 相容性避免運算回滾後反而與新 Schema 衝突。
> * **為何排除 A**：移除健康檢查與加速全量覆寫只會讓災難擴大更快且回滾極慢。
> * **為何排除 B**：手動 SSH 逐台操作容易發生組態漂移且不符合自動化營運卓越要求。
> * **為何排除 C**：一次 100% 切換會讓全體用戶同時曝險，且立刻刪除藍環境將失去快速切回退路。

---

### 情境題 3：`CloudWatch Logs` 與自訂指標帳單暴增止血

**題幹**：一間迅速成長的電商平台發現近三個月 `CloudWatch` 帳單飆漲至原本的數倍。架構盤查後發現三個主因：(1) 應用程式將每一筆交易的 `user_id` 與 `order_id` 當成自訂指標的 **Dimension** 直接透過 `PutMetricData` 上報；(2) 所有微服務的除錯與稽核日誌皆使用 `CloudWatch Logs Standard` 且保留期限維持預設的「**永不過期**」，即使部分大容量日誌幾乎只有在罕見事故時才會被翻查；(3) 上百條獨立警報彼此高度重疊，值班人員每天被大量重複通知疲勞轟炸。下列哪組重構方案最能同時**大幅降本並保留故障排除能力**？

* A. 將高基數明細移至結構化日誌，並以 `EMF` 產生彙總指標；低頻日誌改用 `Essentials`（原 IA）並設定保留期限；以複合警報合併通知。
* B. 停用所有 `CloudWatch` 指標、日誌與警報，紀錄僅保留於容器本機；發生客訴時，再由值班人員登入容器查看暫存檔。
* C. 保留 `user_id` 與 `order_id` 維度以便追查；將所有日誌改存至 `RDS` 並啟用多區域複寫；重複警報改寄至不同群組。
* D. 將自訂指標全部升級為高解析度，以更快發現異常；日誌保留期限統一設為 10 年；重複警報則縮短評估週期。

> **正解：A**
>
> **詳解**：
> * **為何選 A**：精準命中低成本可觀測性的三大核心槓桿——消除高基數自訂指標爆炸並改用 `EMF` / 結構化日誌；善用 `Essentials`（原 `IA`）分層與 Retention + `S3` 歸檔控制日誌成本；導入 `Composite Alarms` 治理警報噪音。
> * **為何排除 B**：完全關閉監控將使系統陷入盲飛，嚴重違反可靠性與營運卓越支柱。
> * **為何排除 C**：把海量除錯日誌塞進昂貴的關聯式資料庫（`RDS`）並多區複寫是極度昂貴的反模式。
> * **為何排除 D**：升級高解析度指標與延長 10 年留存只會讓帳單進一步惡化。

---

### 情境題 4：`EKS` 指標與分散式追蹤取樣成本控制

**題幹**：一間媒體串流公司將數十個高流量的微服務部署於 `Amazon EKS`，並已在多個既有專案中大量使用 **PromQL** 撰寫儀表板與查詢規則。目前開發團隊為了追查跨服務延遲，將 `AWS X-Ray` / OpenTelemetry 取樣率直接設定為 **100%**，同時把大量細碎的容器標籤無過濾全數推向高基數自訂指標，導致可觀測性支出過高且自建監控叢集維運吃重。下列哪項架構調整最符合「低維運、低成本且保留 PromQL 相容性」？

* A. 在 `EC2` 自建高可用的 Prometheus 與追蹤資料庫，沿用既有 PromQL，並維持 100% 取樣，以保留完整的診斷資料。
* B. 以 `AMP` 接收指標並沿用 PromQL，在收集器過濾高基數標籤；`X-Ray` 改用取樣規則，提高關鍵路徑的取樣比例。
* C. 停用 PromQL 規則，改以排程每分鐘將容器資源用量輸出為 CSV，寄送給維運團隊，並由人工比對跨服務延遲。
* D. 停用 `X-Ray` 與 Prometheus 指標，改以 `CloudWatch Alarms` 高頻檢查各服務延遲，並由警報順序推斷瓶頸位置。

> **正解：B**
>
> **詳解**：
> * **為何選 B**：`AMP` 兼顧「受管低維運」與「相容既有 PromQL 資產」，加上 Relabeling 濾除無效高基數標籤與 `X-Ray` 智慧取樣規則（Sampling Rules），能精準把追蹤與指標費用壓回健康水位而不犧牲故障診斷能力。
> * **為何排除 A**：自建高可用監控叢集大幅拉高維運負擔，且未解決 100% 取樣與標籤膨脹成本。
> * **為何排除 C 與 D**：寄送 CSV 或用警報取代分散式追蹤皆無法在現代化微服務架構中定位跨服務延遲瓶頸。

---

### 情境題 5：下游持續故障與使用者體驗監測

**題幹**：一個電商平台以 `Lambda` 呼叫第三方物流 API。該 API 昨晚停擺兩小時，所有函式不斷重試，耗盡帳戶並發，連結帳功能也一併中斷。此外，故障發生在凌晨低流量時段，團隊直到早上才接到客訴。下列哪種改善組合最合適？

* A. 提高帳戶並發上限並增加重試次數，以度過下游停擺期間；以 `CloudWatch RUM` 監測凌晨時段的使用者體驗。
* B. 將物流呼叫改為同步並延長逾時，等待下游恢復；以 `AWS X-Ray` 100% 取樣，找出凌晨發生的故障。
* C. 為物流呼叫加入斷路器，並為結帳函式設定保留並發；以 `CloudWatch Synthetics` 排程測試關鍵流程並發出警報。
* D. 為物流函式設定預佈建並發，避免冷啟動拖慢處理；以 `CloudWatch Container Insights` 監測第三方 API 的可用狀態。

> **正解：C**
>
> **詳解**：
> * **為何選 C**：斷路器在下游持續故障時快速失敗，停止無效重試；保留並發形成艙壁，確保結帳容量不被占用；Synthetics 不依賴真實流量，低流量時段也能發現問題。
> * **為何排除 A**：更多並發與重試只會放大重試風暴；RUM 依賴真實使用者，凌晨的資料量不足。
> * **為何排除 B**：延長逾時會讓函式占用並發更久；追蹤只在有請求時產生，且全量取樣成本過高。
> * **為何排除 D**：預佈建並發處理冷啟動，無法隔離故障；Container Insights 用於容器叢集，不監測第三方 API。

---

### 常見陷阱與關鍵字判讀

| 題幹常見關鍵字 | 優先聯想服務／機制 | 易混淆陷阱提醒 |
| :--- | :--- | :--- |
| 「跨數十上百帳戶／新帳戶加入 OU 自動部署基線」 | `CloudFormation StackSets`（`Service-managed`） | 勿選逐帳戶手動部署或 `Drift Detection` |
| 「以程式語言重用標準基礎設施元件」 | `AWS CDK`（合成為 `CloudFormation`） | 目標帳戶須先 Bootstrap；跨帳戶基線仍用 `StackSets` |
| 「偵測主控台手動修改造成的環境不一致」 | `CloudFormation Drift Detection` | 偵測不等於自動跨帳戶部署基線 |
| 「零停機＋小流量先驗＋警報自動回滾」 | `CodeDeploy`（Canary / Linear）+ `CloudWatch Alarm` | 勿忘資料庫 Schema 須先相容擴充，勿直接破壞舊欄位 |
| 「自訂指標費用暴增（含 `user_id` / `request_id`）」 | 移除高基數 Dimension、改結構化日誌 + `EMF` | 勿保留高基數 Dimension 並調高解析度 |
| 「大容量低頻查詢日誌降本（不需即時 Filter）」 | `CloudWatch Logs Essentials`（原 IA）+ Retention + `S3` 歸檔 | `Essentials` 不支援 Subscription Filter、Metric Filter 與 `EMF` |
| 「大規模 `EKS`＋重度既有 PromQL 查詢」 | `Amazon Managed Service for Prometheus (AMP)` | 勿忽略收集器層過濾無用高基數標籤 |
| 「微服務追蹤帳單過高」 | `AWS X-Ray` Sampling Rules 智慧取樣 | 切勿生產環境高流量一律 100% 全量取樣 |
| 「佈建前阻擋不合規範本」 | `CloudFormation Hooks` | `Config` 屬於佈建後偵測；`Drift Detection` 只比對偏移 |
| 「跨帳戶管線無法解密產物」 | 改用**客戶受管 KMS 金鑰**並授權目標帳戶 | AWS 受管金鑰無法跨帳戶授權 |
| 「低流量時段也要主動發現故障」 | `CloudWatch Synthetics` | `RUM` 需要真實使用者流量 |
| 「下游持續故障，重試拖垮整個系統」 | 斷路器＋艙壁隔離 | 勿只增加重試次數或並發 |
| 「規律尖峰且執行個體啟動較慢」 | 預測調整＋目標追蹤 | 單用動態調整會來不及 |

---

## 5. 本章對應免費資源與實作連結

* **官方考綱與差異參考**
  * [SAP-C03 官方考綱 (Exam Guide)](https://docs.aws.amazon.com/aws-certification/latest/solutions-architect-professional-03/solutions-architect-professional-03.html)（對照領域五營運卓越與自動化工作任務）
  * [SAP-C02 與 SAP-C03 差異比較頁](https://docs.aws.amazon.com/aws-certification/latest/solutions-architect-professional-03/sap-03-comparison.html)（確認低成本可觀測性等強化考點）
* **官方免費動手體驗工作坊**
  * AWS Workshops：*AWS CloudFormation Workshop*（實作模組化範本、變更集與進階管理能力）
  * AWS Workshops：*One Observability Workshop*（實作 `CloudWatch`、`Amazon Managed Service for Prometheus` 與 `AWS X-Ray` 分散式追蹤整合）

> **資源清理防呆提醒**：在自己的 AWS 帳戶執行上述兩項 AWS Workshops 實作後，務必依照工作坊最後一章的清理步驟完整刪除所有已建立資源（尤其是 `EKS` 叢集、`NAT Gateway`、`OpenSearch`、持續收集資料的 `AMP` 工作區與測試用 `CloudWatch Logs` / 追蹤資源，避免留下按小時或按流量計費的孤兒資源）。

* **免費影音課程（舊版補強來源）**
  * freeCodeCamp / ExamPro YouTube（Andrew Brown）：*SAP-C02 完整課程*（觀看 Deployment & Operations 章節，鞏固 CloudFormation、CI/CD 與監控核心機制）

> **版本差異提醒**：此來源基於 SAP-C02，請搭配 [SAP-C02 與 SAP-C03 差異比較頁](https://docs.aws.amazon.com/aws-certification/latest/solutions-architect-professional-03/sap-03-comparison.html) 補強低成本可觀測性（`CloudWatch Logs` 分層與保留期歸檔、高基數指標控管、`AMP` 與 `X-Ray` 取樣治理）等 SAP-C03 新增或強化重點。

* **跨章節延伸**
  * 整體企業 FinOps、帳單可見度與 `CUR` / `Budgets` 監控，請接著閱讀 [第 7 章：成本最佳化架構設計](#/cloud/aws/sap-c03/ch07-cost-optimization)。
  * `Amazon Bedrock` 呼叫 Token 用量追蹤與配額限流治理，請回看 [第 4 章：GenAI 與 Agentic AI](#/cloud/aws/sap-c03/ch04-genai-agentic-ai)。

---

## 6. 自我檢核清單

- [ ] 我能精準區分 `CloudFormation StackSets`（集中推送）、`Nested Stacks`（模組拆分）與 `AWS CDK`（程式化重用），並知道 `Hooks` 如何在佈建前強制檢查。
- [ ] 我知道 `StackSets` 的 `Service-managed` 模式可與 `AWS Organizations` 整合達成新帳戶自動部署基線。
- [ ] 我能比較滾動、不可變、藍綠、金絲雀與線性部署在停機時間、回滾速度、成本與風險暴露範圍的差異。
- [ ] 我理解為何高風險改版必須搭配 `CloudWatch Alarm` 自動回滾與資料庫 Schema Expand-and-Contract 相容原則。
- [ ] 我能辨識並修復 `CloudWatch` 自訂指標的高基數 Dimension 爆炸陷阱，善用結構化日誌、`EMF` 與 `Metric Filter`。
- [ ] 我清楚 `CloudWatch Logs Standard` 與 `Essentials`（原 `Infrequent Access`）的功能差異、Retention 保留期與冷資料歸檔至 `S3` 的必要性。
- [ ] 我能說明 `AWS X-Ray` 取樣規則（Sampling Rules）與 `Amazon Managed Service for Prometheus (AMP)` 如何降低可觀測性成本。
- [ ] 我能設計跨帳戶交付管線（單次建置、客戶受管 KMS 金鑰、部署角色），並說明映像掃描與簽章的不同目的。
- [ ] 我能選擇 `Synthetics`、`RUM`、`Application Signals` 與 `Container Insights`，並區分跨帳戶「連結檢視」與「複製集中」。
- [ ] 我能分辨退避重試、斷路器、艙壁與限流的適用時機，並選擇合適的 Auto Scaling 政策。
- [ ] 我已完成本章 5 題情境判斷題，且明白所有干擾選項的淘汰原因。

---

> **導覽**：[第 5 章：韌性、DR 與遷移](#/cloud/aws/sap-c03/ch05-resilience-dr-migration) ｜ [SAP-C03 總覽](#/cloud/aws/sap-c03/overview) ｜ [第 7 章：成本最佳化架構設計](#/cloud/aws/sap-c03/ch07-cost-optimization)
