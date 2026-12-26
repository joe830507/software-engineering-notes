# 第 7 章：成本最佳化架構設計

> **導覽**：[第 6 章：營運卓越與可觀測性](#/cloud/aws/sap-c03/ch06-operational-excellence-observability) ｜ [SAP-C03 總覽](#/cloud/aws/sap-c03/overview) ｜ [第 8 章：考前衝刺與弱點補強](#/cloud/aws/sap-c03/ch08-exam-sprint-review)

## 1. 本章學習目標

完成本章閱讀後，你應具備以下企業級財務營運（FinOps）與成本最佳化架構決策能力：

* 深化理解 AWS Well-Architected **Cost Optimization 支柱**，能在滿足安全、韌性與延遲目標的前提下，將 FinOps 循環（Inform → Optimize → Operate）融入日常架構決策。
* 依工作負載穩定度、運算平台演進計畫與中斷容忍度，設計 `On-Demand`、`Savings Plans`、`Reserved Instances` 與 `Spot Instances` 的混合計費組合，並釐清承諾折扣與容量保留的差異。
* 從「帳單與計費止血」視角最佳化儲存與網路支出：判斷 `S3 Intelligent-Tiering` 與生命週期政策的適用邊界，並運用 `VPC Endpoint` 消除 `NAT Gateway` 資料處理費、運用 `CloudFront` 降低 Origin Egress 流量費。
* 精準搭配成本可見度與治理工具（`Cost Explorer`、`AWS Budgets`、`CUR`、`Compute Optimizer`、`Cost Anomaly Detection`、`Tagging` 策略），建立企業多帳戶成本分攤（Showback / Chargeback）與預警機制。
* 掌握企業級 AI 工作負載的 FinOps 治理總覽（帳戶隔離、預算警報、配額控制與成本歸屬），並能銜接第 4 章的推論最佳化技術。
* 依工作負載特性選擇資料庫、儲存與無伺服器計費模式，並拆分共用叢集與共用服務成本。

---

## 2. 對應考綱領域與配分

| 項目 | 說明 |
| :--- | :--- |
| **主要對應領域** | **領域三：成本最佳化架構設計（Cost-Optimized Architecture Design）— 15%**（領域編號已對齊 SAP-C03 官方考綱） |
| **考試基準對齊** | SAP-C03（2026-11-17 全面實施；SAP-C02 已於 2026-11-16 退役），180 分鐘／75 題（65 題計分、10 題不計分實驗題），及格門檻 750 分 |
| **單一事實來源（SSOT）分工** | 六大支柱全貌詳見 [第 0 章：考綱對齊](#/cloud/aws/sap-c03/ch00-exam-alignment)（本章專注深化 Cost Optimization 支柱）；`VPC Endpoint`／`CloudFront`／`Global Accelerator`／`DX` 網路技術特性主比較表詳見 [第 2 章：進階網路與混合雲](#/cloud/aws/sap-c03/ch02-networking-hybrid-connectivity)；`S3` 儲存分層與湖倉架構整合面詳見 [第 3 章：雲端原生與資料湖倉](#/cloud/aws/sap-c03/ch03-cloud-native-lakehouse)；AI `Prompt Caching`／`Batch Inference`／Token 監控技術細節主責於 [第 4 章：GenAI 與 Agentic AI](#/cloud/aws/sap-c03/ch04-genai-agentic-ai)；可觀測性（CloudWatch／X-Ray／Prometheus）自身成本控制主責於 [第 6 章：營運卓越與可觀測性](#/cloud/aws/sap-c03/ch06-operational-excellence-observability) |
| **In-Scope 範圍** | FinOps 架構思維、算力計費模型混合組合、儲存與網路資料傳輸費用止血、企業成本可見度與多帳戶分攤治理、AI FinOps 治理總結 |
| **Out-of-Scope 邊界** | **不包含**個別服務即時單價背誦（本教材不杜撰單價與未確認折扣率）、OS 底層調校、AI/ML 模型訓練微調、資安事件數位鑑識、應用程式程式碼除錯 |

---

## 3. 核心架構觀念與決策對照表

### 3.1 Well-Architected Cost Optimization 支柱深化與 FinOps 思維

成本最佳化在 SAP-C03 中**並不等於「永遠選最便宜的資源」**，而是在滿足業務 SLA、安全性、法規合規與 RTO/RPO（見 [第 5 章：韌性、DR 與遷移](#/cloud/aws/sap-c03/ch05-resilience-dr-migration)）的前提下，將資源支出轉化為最高的商業價值。延續 [第 0 章](#/cloud/aws/sap-c03/ch00-exam-alignment) 對六大支柱的總覽，**Cost Optimization 支柱**五大設計原則對應架構實務如下：

1. **落實雲端財務管理（Cloud Financial Management / FinOps）**：將工程、架構與財務納入共同責任，定期追蹤單位商業指標成本（例如「每千筆訂單的基礎設施成本」），而非只看總帳單金額。
2. **採用消費式計費模式（Consumption Model）**：依實際需求開關非生產環境（如開發／測試叢集於下班時段自動排程關閉），消除閒置資源的固定開銷。
3. **衡量整體效率（Measure Overall Efficiency）**：同時監控業務產出與雲端支出，驗證現代化或最佳化措施是否真正提升效能成本比。
4. **停止在無差異化繁重工作上花錢（Stop Spending Money on Undifferentiated Heavy Lifting）**：能以託管服務（如 `RDS`、`Fargate`、`Lambda`）替代繁瑣自維叢集，應將總擁有成本（TCO，含人力維運）一併納入計算。
5. **分析與歸屬支出（Analyze and Attribute Expenditure）**：透過多帳戶隔離與標籤治理，讓每個專案與團隊看得見自己產生的費用，建立成本問責文化。

```mermaid
flowchart LR
    I["Inform (可見度)：Tagging・CUR・Cost Explorer"] --> O["Optimize (最佳化)：Right-sizing・SP/RI/Spot・Egress 止血"]
    O --> P["Operate (持續治理)：Budgets・異常偵測・自動化防護"]
    P --> I
```

---

### 3.2 算力計費模型選型與混合組合

在算力支出上，企業不應將所有負載押注單一計費模式。以下整理四大算力計費模型之核心決策權衡（註：實際折讓幅度依區域、服務與承諾年限浮動，架構選型應著重**彈性、適用範圍與風險特性**，而非死背百分比）：

| 計費模型 | 承諾條件與彈性 | 適用服務範圍 | 是否提供容量保留（Capacity Reservation） | 成本折讓定位 | 中斷風險 | 最佳適用工作負載 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **On-Demand**（隨需計費） | 無承諾、隨開隨用、隨時停止 | 所有運算服務 | 否（需另搭 `On-Demand Capacity Reservation`） | 基準牌價（無承諾折讓） | 無 | 新上線尚無歷史用量基準之工作負載、難以預測之短期尖峰流量 |
| **Compute Savings Plans** | 承諾固定年限（1 年或 3 年）內每小時固定**支出金額**；**最高彈性**（可跨區域、跨執行個體系列、跨 OS 與租賃模式） | `EC2`、`AWS Fargate`、`AWS Lambda` | 否（僅屬帳單折扣機制） | 相較隨需具顯著承諾折讓（彈性高於 EC2 Instance SP，折讓定位略保守） | 無 | 穩定基準負載且**未來計畫遷移區域、更換執行個體世代或現代化轉向 `Fargate`／`Lambda`** 之企業 |
| **EC2 Instance Savings Plans** | 承諾固定年限內於**指定區域＋指定執行個體系列**之每小時支出金額（可彈性切換尺寸、OS、租賃模式） | 僅限 `EC2`（該指定區域與系列） | 否（僅屬帳單折扣機制） | 相較 `Compute Savings Plans` 具更高承諾折讓定位（因鎖定區域與系列） | 無 | 長期固定部署於特定區域與特定運算系列（如通用型／記憶體最佳化型）的穩定 `EC2` 叢集 |
| **Database Savings Plans** | 承諾 1 年內每小時固定支出金額；可跨引擎、執行個體系列、尺寸與區域 | `RDS`、`Aurora`、`DynamoDB`、`ElastiCache` 等資料庫服務（限符合資格的用量，佈建型執行個體以較新世代為主） | 否（僅屬帳單折扣機制） | 具承諾折讓；同一份用量不可與 `RDS RI` 或 `DynamoDB` 預留容量疊加 | 無 | 穩定的資料庫用量，且可能更換引擎、執行個體世代、區域或改用無伺服器 |
| **Standard Reserved Instances (RI)** | 承諾 1 年或 3 年特定區域與屬性；可選擇 **Regional RI**（具尺寸彈性）或 **Zonal RI**（鎖定 AZ）；部分條件可於 Marketplace 轉售 | `EC2`（以及 `RDS`、`ElastiCache`、`Redshift` 等非 EC2 服務專屬 RI） | **僅 `Zonal RI` 提供**；`Regional RI` 不提供容量保留 | 高承諾折讓定位（適合長期完全不變的固定規格） | 無 | 規格與區域高度確定之常駐型 `RDS`／`ElastiCache` 或須明確保證特定 AZ 容量之 `EC2` 節點 |
| **Convertible Reserved Instances (RI)** | 承諾 1 年或 3 年，**可更換**執行個體系列、OS 或租賃模式，但不支援於 Marketplace 轉售 | `EC2` | **僅 Zonal 範圍提供**；Regional 範圍不提供容量保留 | 中高承諾折讓定位（換取轉換彈性，略低於 Standard RI） | 無 | 確定長期使用 `EC2` 但可能於合約期間調整執行個體系列之舊型管理策略（新架構多優先評估 `Compute Savings Plans`） |
| **Spot Instances** | 無長期承諾、利用 AWS 閒置運算容量動態定價 | `EC2`（及相容工作節點如 `ECS`、`EKS`、`Batch`、`EMR`） | 否 | 所有模型中**最具價格優勢的折讓定位** | **高**（AWS 回收容量前會發出中斷通知，工作負載須能 gracefully 結束或重試） | 無狀態 Web 擴充池、可中斷／支援 Checkpoint 的批次運算、CI/CD 建置節點、測試環境、平行模擬運算 |

> **常見失分盲點：「承諾折扣」≠「容量保留」**
> * 購買 `Savings Plans` 或 `Regional RI` **只會在帳單層面抵扣費率**，並不會在機房替你預留實體容量。
> * 若題幹同時要求「**保證關鍵災害時一定開得出指定 AZ 資源**」與「**壓低長期費用**」，必須搭配 **`Zonal RI`** 或額外購買 **`On-Demand Capacity Reservation (ODCR)`** 並套用 `Savings Plans` 折扣。

#### 企業級混合策略（Blended Compute Strategy）

實務上最佳成本結構通常將單一工作負載拆為三層：

1. **穩態基準層（Baseline / Always-on）**：分析過去穩定波谷用量，以 `Compute Savings Plans`（若預期會演進至容器／無伺服器或跨區域）覆蓋運算；資料庫則以 `RI`（規格固定）或 `Database Savings Plans`（可能更換引擎、世代或區域）覆蓋。
2. **彈性突發層（Unpredictable Spikes）**：短暫且無法容忍中斷的流量高峰由 `On-Demand` 承接。
3. **容錯批次與無狀態彈性層（Fault-tolerant Elastic Capacity）**：透過 `EC2 Auto Scaling` 的 **Mixed Instances Policy** 混合多個執行個體系列與多個 AZ 啟動 `Spot Instances`（搭配 `SQS` 佇列解耦重試，詳見 [第 3 章](#/cloud/aws/sap-c03/ch03-cloud-native-lakehouse)），降低單一容量池被回收的風險。

此外，別忘了**先 Right-sizing（規格適切化）再買承諾**：在還沒透過 `Compute Optimizer` 檢視並縮減過度組態（Over-provisioned）的資源或評估遷移至更高性價比處理器架構（如 `AWS Graviton`）前就簽下長期承諾，容易把浪費鎖死數年。

---

### 3.3 儲存與網路成本最佳化（計費與止血視角）

#### 1. 儲存成本計費視角：`S3 Intelligent-Tiering` vs `S3 Lifecycle Policies`

（`S3` 儲存類別在湖倉與架構整合面的完整設計表，請參閱 [第 3 章：雲端原生與資料湖倉](#/cloud/aws/sap-c03/ch03-cloud-native-lakehouse)；本節專注於**帳單與計費決策權衡**。）

* **何時選用 `S3 Intelligent-Tiering`**：
  * 當資料的**存取頻率無法預測、隨專案週期反覆變化**，且不想承擔「誤把熱資料放進冷層而引發高額取回費（Retrieval Fee）」的風險時最為合適。
  * **計費特性與陷阱**：`S3 Intelligent-Tiering` **不收跨層取回費**，但會依物件數量收取微小的**月度監控與自動化費用**；**小於 128 KB 的物件不收監控費，但也不會自動分層**，一律以 Frequent Access 層計價，因此對大量微檔案沒有節省效果。物件略大於 128 KB 且數量龐大時，則須試算監控費是否抵銷分層節省。此外，若將資料進一步開啟選擇性之非同步封存層級，仍須留意取回延遲特性。
* **何時改用明確的 `S3 Lifecycle Policies`**：
  * 當資料生命週期**高度可預測**（例如：合規稽核日誌前 30 天高頻讀取、之後極少讀取且數年後必須刪除），直接使用 Lifecycle Policy 排程轉冷與到期刪除，可完全避開監控與自動化費用。
  * **小物件限制**：Lifecycle **預設不會轉移小於 128 KB 的物件**。雖可用物件大小篩選條件覆寫，但會產生逐物件的轉移請求費，部分冷層還有最小計費大小或中繼資料開銷；通常應先將小檔**聚合成較大物件**再轉冷。到期刪除不受此大小限制。
  * **常見隱形帳單**：務必留意**最小儲存天數（Minimum Storage Duration）**（若提前刪除冷層物件仍會被補收剩餘天數費用），並設定 Lifecycle 規則定期自動清除**未完成的 Multipart Upload（分段上傳殘檔）**，以及清理長期未附掛的孤兒 `EBS` 磁碟區／過期 Snapshot。另可評估將老舊 `gp2` 磁碟區升級至 `gp3`，把容量與 IOPS／吞吐量解耦獨立調整以避免為了追求 IOPS 而過度放大磁碟容量。

#### 2. 網路與資料傳輸（Egress）成本止血決策表

（`Interface Endpoint` vs `Gateway Endpoint`、`CloudFront` vs `Global Accelerator`、`Direct Connect` vs `Site-to-Site VPN` 之完整網路技術特性比較表，請參閱 [第 2 章：進階網路與混合雲](#/cloud/aws/sap-c03/ch02-networking-hybrid-connectivity)；下表聚焦**費用外洩點與架構止血對策**。）

```mermaid
flowchart TD
    subgraph S1["高成本路徑 (費用外洩)"]
        P1["私有子網 EC2 / 容器"] --> N1["NAT Gateway (收小時費 + 資料處理費)"] --> S3A["S3 / DynamoDB"]
        U1["全球終端使用者"] --> O1["S3 / ALB Origin (高比例 Internet Egress 費)"]
    end
    subgraph S2["成本最佳化路徑 (止血後)"]
        P2["私有子網 EC2 / 容器"] --> G2["Gateway VPC Endpoint (免小時費與資料處理費)"] --> S3B["S3 / DynamoDB"]
        U2["全球終端使用者"] --> CF["Amazon CloudFront 快取 (大幅降低回源與 Egress 費)"] --> O2["S3 / ALB Origin"]
    end
```

| 常見成本外洩情境 | 為何會推高帳單（計費結構） | 建議止血架構對策 | 權衡與注意要點（含跨章導引） |
| :--- | :--- | :--- | :--- |
| **私有子網大量存取 `S3` / `DynamoDB` 卻走 `NAT Gateway`** | `NAT Gateway` 除了固定小時費，還會針對**所有流經的資料量（含存取同區域 S3）收取每 GB 資料處理費** | 在該 VPC 路由表新增 **`Gateway VPC Endpoint`**（支援 `S3` 與 `DynamoDB`） | 無額外端點小時費與資料處理費，是投資報酬率最高的止血手段（詳見 [第 2 章](#/cloud/aws/sap-c03/ch02-networking-hybrid-connectivity)） |
| **私有子網高流量存取 `ECR`、`Bedrock`、`SSM` 等 AWS API** | 流量經過 `NAT Gateway` 產生高額資料處理費，且多跨出公網路由 | 評估建立 **`Interface VPC Endpoint`（`AWS PrivateLink`）** | 須做**損益兩平試算**：`Interface Endpoint` 會按 AZ 收取固定端點小時費與資料處理費；流量高或具私有連線合規需求時極具優勢，若流量極低且遍布大量 VPC，過度濫建端點反而會拉高固定費用（可考慮集中共用或按需求規劃，見 [第 2 章](#/cloud/aws/sap-c03/ch02-networking-hybrid-connectivity)） |
| **靜態／可快取媒體與 API 直接自 `S3` / `ALB` 輸出全球網際網路** | 直接從區域 Origin 對外傳輸會累積可觀的 Internet Egress 流量費 | 於前端部署 **`Amazon CloudFront`**，提高快取命中率（Cache Hit Ratio） | 善用邊緣快取吸收重複請求，降低 Origin 負載與直接 Egress 費用；注意 `Global Accelerator` 主要解決網路路徑延遲與靜態 IP 容錯，**非快取降本工具**（比較詳見 [第 2 章](#/cloud/aws/sap-c03/ch02-networking-hybrid-connectivity)） |
| **多 AZ 微服務／分散式叢集頻繁跨 AZ 通訊** | AWS 跨 Availability Zone 的區域內資料傳輸同樣會產生計費 | 在不犧牲高可用性的前提下，評估 **AZ 親和性路由（AZ-aware Routing / Topology Aware Hints）** 或同 AZ 批次壓縮 | 過度強制單 AZ 流量將犧牲單點容錯韌性，須與 HA 需求權衡 |
| **長期大量資料穩定回傳地端資料中心** | 走公有網際網路 / `VPN` 的 Internet Egress 結構較不利於持續性大量傳輸 | 評估透過 **`AWS Direct Connect`** 搭配專屬連線流量模式 | 同時享有穩定頻寬與較低資料輸出費率結構，但須攤提專線建置／月租費與冗餘設計成本（見 [第 2 章](#/cloud/aws/sap-c03/ch02-networking-hybrid-connectivity)） |
| **閒置固定資源（未附掛 EIP、無用 NAT GW、閒置負載平衡器）** | 即使零業務流量，許多資源仍按小時持續計費 | 結合自動化清查腳本與 `AWS Config`／`Trusted Advisor` 定期回收 | 特別適合搭配多帳戶沙盒定期清理機制（見 [附錄 A](#/cloud/aws/sap-c03/appx-a-sandbox-and-study-plan)） |

---

### 3.4 成本可見度與治理工具比較

沒有量測就沒有最佳化。SAP-C03 經常要求你在多個外觀相似的計費與治理工具之間選出正確組合：

| 工具／機制 | 核心功能與資料顆粒度 | 更新頻率／歷史與預測 | 主動告警與自動化能力 | 企業多帳戶整合能力 | 維運負擔與成本定位 | 典型 SAP-C03 考題場景 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **AWS Cost Explorer** | 圖形化互動式成本視覺化與趨勢分析（支援依服務、帳戶、標籤篩選） | 每日更新；支援檢視歷史趨勢與短期支出預測，並提供 `Savings Plans`／`RI` 購買建議 | 主要作為分析介面（無細粒度即時動作執行，需搭配 Budgets） | 支援於管理帳戶檢視全組織彙總資料 | 低（開箱即用，API 呼叫需留意計費） | 「需要快速透過網頁儀表板檢視過去數月成本趨勢並評估應購買多少 Savings Plans」 |
| **AWS Budgets** | 自訂成本、使用量、以及 `RI`／`Savings Plans` **利用率與覆蓋率（Utilization / Coverage）** 閾值 | 每日評估多次；支援**實際支出（Actual）** 與**預測支出（Forecasted）** 雙模式 | **強**：可觸發 `SNS`／Email 告警，亦可整合 **Budget Actions** 自動套用 `IAM`／`SCP` 限制或停機動作 | 支援跨組織與依成本分配標籤／帳戶設定個別預算 | 低 | 「在月底結帳前，當預測支出即將超過門檻時自動通知財務與團隊並限制開立新資源」 |
| **AWS Cost and Usage Report (CUR)**（與 `Data Exports` 整合輸出） | **顆粒度最細**的官方帳單資料集（可細至每小時、每個資源 ID 與標籤明細） | 定期匯出為 Parquet／CSV 至指定 `Amazon S3` 貯體 | 本身屬原始資料輸出，須串接 **`Athena`** + **`QuickSight`**（或 Lakehouse，見 [第 3 章](#/cloud/aws/sap-c03/ch03-cloud-native-lakehouse)）建置自訂儀表板與自動查詢 | 統一由組織管理帳戶匯出並包含所有成員帳戶之最完整攤銷與明細 | 中（需設計 S3 存放與 Athena 查詢管道，最適合企業 FinOps 團隊） | 「財務長要求產出資源層級與每小時顆粒度的跨部門精確分帳報表（Chargeback）並整合既有 BI 系統」 |
| **AWS Compute Optimizer** | 運用歷史利用率指標分析 `EC2`、`Auto Scaling Groups`、`EBS`、`Lambda`、`ECS on Fargate`、`RDS` 之規格適切度 | 定期分析最近歷史監控指標（可結合 `CloudWatch Agent` 取得**記憶體**指標以提升建議精準度） | 提供過大（Over-provisioned）、過小（Under-provisioned）調整建議與預估改善方向，可匯出至 `S3` | 支援跨整個 `AWS Organizations` 集中檢視各成員帳戶建議 | 低（核心建議免額外授權費，開啟延長回溯指標等進階項目才另計） | 「在不犧牲效能的前提下，自動辨識所有利用率過低的 EC2／Lambda／EBS 並產出規格調整（Right-sizing）清單」 |
| **AWS Cost Anomaly Detection** | 運用機器學習自動偵測異常的費用暴增，並附根因分析（指出哪個帳戶、服務或區域異常） | 持續分析成本變化 | 依閾值自動寄發警報（支援 `SNS` 串接事件通知或工單系統） | 可依組織帳戶、成本類別、服務或標籤監控 | 低 | 「不需要手動預先推測每個微服務上限，但希望服務意外發生無窮迴圈或暴增時自動偵測並指出根因」 |
| **Tagging 策略與 Cost Allocation Tags** | 透過鍵值對（如 `CostCenter`、`Project`、`Environment`）將共享資源與帳單歸屬至業務單位 | 預設從**啟用（Activate）之後**生效；可由管理帳戶申請**回填（Backfill）最多 12 個月** | 搭配 `AWS Organizations` **Tag Policies** 強制命名規範，並搭配 **`SCP`** 阻擋未貼標即啟動資源，輔以 `AWS Config` 偵測合規缺口（見 [ch01a](#/cloud/aws/sap-c03/ch01a-multi-account-governance)、[ch01b](#/cloud/aws/sap-c03/ch01b-security-compliance-pqc)） | 可於管理帳戶統一啟用 AWS-generated 與 User-defined 標籤 | 中（需要前期組織治理規範，長期效益最高） | 「跨數十個專案共用帳戶，要求依部門成本中心自動分帳並防範工程師漏貼或拼錯標籤大小寫」 |

> **Tagging 必考陷阱提醒**：
> 1. 貼好資源標籤（Tags）**不會**自動出現在帳單報表中——你必須先到 Billing 管理介面手動**啟用（Activate）為 `Cost Allocation Tags`**。
> 2. `Cost Allocation Tags` **預設不會自動回溯**，但可由管理帳戶申請**回填最多 12 個月**。回填只補上標籤的啟用狀態：資源在當時尚未貼標的期間，費用仍會是未標記。
> 3. **Showback vs Chargeback**：`Showback` 僅將費用明細呈現給各團隊提升成本意識（較軟性）；`Chargeback` 則將實際帳單金額透過 `CUR` 精確分攤扣回各部門預算（需要嚴謹的 Tag 規範、共用網路／共享資源拆分規則與 `Tag Policies` 支撐）。

---

### 3.5 AI 工作負載的 FinOps 成本治理總結（交叉引用）

在 SAP-C03 中，生成式 AI（GenAI）與 Agentic AI 是極具代表性的新型可變成本來源。遵循教材單一事實來源（SSOT）原則，本節**不重複展開** `Amazon Bedrock` 推論層技術（如 `Prompt Caching`、`Batch Inference`、模型大小分層路由與 Token 級監控指標實作），該部分請完整參閱 **[第 4 章：GenAI 與 Agentic AI 架構整合與成本治理](#/cloud/aws/sap-c03/ch04-genai-agentic-ai)**。

以下僅從 **FinOps 企業成本治理視角**總結四項跨帳戶與組織控管重點：

1. **多帳戶與標籤隔離**：為不同業務部門或高流量 AI 應用規劃獨立 AWS 帳戶／OU（見 [第 1 章（上）](#/cloud/aws/sap-c03/ch01a-multi-account-governance)），並強制套用 `Cost Allocation Tags`（例如 `ModelTier`、`UseCase`、`CostCenter`），將推論費用匯入 `CUR` 精準歸屬至各產品線，避免 AI 成本淪為共用池黑洞。
2. **動態預算警報與異常偵測**：AI 推論按用量彈性波動（如提示迴圈、突發長上下文呼叫可能瞬間拉高支出）。除了依部門設定 `AWS Budgets` 的「實際＋預測」分段警報外，應同步啟用 **`AWS Cost Anomaly Detection`** 以在日級異常飆升當下即通知工程團隊止血。
3. **預防性權限與配額護欄**：搭配 `IAM`、`SCP` 與 `Service Quotas`（見 [第 1 章（上）](#/cloud/aws/sap-c03/ch01a-multi-account-governance)）限制各環境（尤其是開發／測試帳戶）能存取的高成本基礎模型清單與呼叫吞吐上限，將費用控制前移至架構防護欄。
4. **單位商業價值對帳與定期最佳化檢視**：在定期 FinOps 檢視會議中，將各部門的 AI 帳單與實際商業成果掛鉤（例如「每筆成功自動結案客服單的 AI 成本」），並依 [第 4 章](#/cloud/aws/sap-c03/ch04-genai-agentic-ai) 所列機制持續檢核快取命中率、離線批次轉移比例與小型模型路由覆蓋率。

> **可觀測性成本分工提示**：若題幹焦點是 `CloudWatch Logs` 儲存分層、自訂指標過多（高基數）或追蹤取樣率調整所引發的帳單飆升，其主責架構策略請參閱 [第 6 章：營運卓越與可觀測性](#/cloud/aws/sap-c03/ch06-operational-excellence-observability)。

### 3.6 運算、資料庫與無伺服器的細部成本決策

#### 資料庫與儲存

| 決策 | 選項一 | 選項二 | 判斷依據 |
| :--- | :--- | :--- | :--- |
| **`DynamoDB` 容量模式** | **On-demand**：流量不可預測、新應用或間歇使用 | **Provisioned**＋自動擴展：流量穩定可預測，可再搭配預留容量 | 突發且低平均用量選前者；高利用率選後者 |
| **`Aurora` 儲存組態** | **Standard**：I/O 適中 | **I/O-Optimized**：I/O 密集，不另收 I/O 費，但運算與儲存單價較高 | AWS 建議 I/O 費用達 `Aurora` 總支出 **25% 以上**時評估後者 |
| **`Aurora` 運算** | **Serverless**：負載起伏大、開發測試 | **預佈建**執行個體：長時間穩定負載，可搭配承諾折扣 | 持續高負載時 Serverless 未必較省 |
| **`EBS` 磁碟類型** | **`gp3`**：容量與效能可分開設定 | `gp2`：效能隨容量增加 | 新磁碟區優先選 `gp3` |
| **`EBS` 快照保留** | 以 `DLM` 自動刪除過期快照 | 長期極少還原者移至 Snapshot Archive | Archive 還原較慢且有最短保存期間 |
| **`EFS` 儲存** | 啟用 Lifecycle 移至 IA 或 Archive | 全數保留在 Standard | 多數檔案久未讀取時效益最高；讀取冷層須付存取費 |

#### 運算與無伺服器

* **`Fargate Spot`**：適合可中斷的批次與佇列工作；以 Capacity Provider 混合一般 `Fargate` 保留基本容量。
* **`AWS Graviton`**：適用於 `EC2`、`Fargate`、`Lambda`、`RDS` 等，通常有較佳性價比；必須先確認相依套件與映像支援 Arm64。先遷移架構，再購買承諾。
* **`Step Functions` 類型**：**Standard 依狀態轉換次數**計費，適合長流程；**Express 依執行次數、時間與記憶體**計費，適合高頻、五分鐘內完成且具冪等性的流程。高頻短流程誤用 Standard，常是帳單暴增的原因。
* **`Lambda`**：調高記憶體也會增加 CPU，執行時間縮短後總成本可能更低，應以實測找出最佳值。
* **`CloudFront` Origin Shield**：在源站前增加集中快取層，減少多個區域重複回源；它**會另外計費**，適合回源成本高或源站承載力有限的情境。

### 3.7 共用成本拆分：Cost Categories 與容器分帳

標籤只能處理能歸屬單一團隊的資源；共用網路、支援費用與多團隊叢集需要另外拆分。

| 機制 | 解決的問題 | 限制 |
| :--- | :--- | :--- |
| **Cost Categories** | 以規則將帳戶、標籤、服務彙整成業務單位，**不必更改資源標籤** | 規則須隨組織調整維護 |
| **Cost Categories 分攤規則（Split Charge）** | 依比例、固定百分比或平均方式分攤共用成本 | 分攤結果只在 Cost Categories 詳細頁與其匯出檔顯示，**不會出現在 `CUR`、`Cost Explorer` 或 `Budgets`** |
| **Split Cost Allocation Data** | 將共用 `EC2` 節點成本拆分至 `ECS` Task 或 `EKS` Pod | 須先在成本管理偏好設定啟用，並在 `CUR` 匯出設定中納入 |
| **`CUR`＋`Athena`** | 依自訂邏輯產生正式 Chargeback 報表 | 需要自行維護查詢與報表 |

> **判讀提示**：「多團隊共用同一個 `EKS` 叢集，要知道各 Pod 成本」→ **Split Cost Allocation Data**；「依業務單位重新分組，但無法逐一補標籤」→ **Cost Categories**。

---

## 4. 實務情境判斷題／常見陷阱

### 情境題 1：算力承諾混合組合與現代化演進彈性

**題幹**：
一間電商平台目前的生產環境包含：(1) 長年穩定 24×7 運作的 `EC2` 應用程式伺服器叢集，但研發團隊已定案在 **8 個月內**將這些服務逐步遷移至 **`ECS on AWS Fargate`** 與 **`AWS Lambda`**，且部分系統可能擴展至第二區域；(2) 數個全年無休且規格不變的 `Amazon RDS for MySQL` 資料庫；(3) 每日夜間執行的無狀態商品影像轉檔批次作業，可容許中途被中斷並由 `SQS` 佇列自動重派任務。架構師應推薦下列哪一種算力計費組合，以兼顧最大化節省與長期架構彈性？

* **A.** `EC2` 基準用量購買 `Compute Savings Plans`，`RDS` 購買預留執行個體，夜間批次使用 `Spot`，突發尖峰使用 `On-Demand`。
* **B.** `EC2` 與 `RDS` 都購買 3 年期 `Standard RI`，以取得較高折扣並固定未來支出；夜間批次使用 `On-Demand`，確保轉檔作業能在固定時間完成。
* **C.** `EC2` 購買鎖定單一區域與系列的 `EC2 Instance Savings Plans`，`RDS` 購買預留執行個體，遷移後再另購 `Compute Savings Plans`。
* **D.** `EC2`、`RDS` 與夜間批次全部使用 `Spot`，搭配多個執行個體系列與 AZ，以分散回收風險並取得最高折扣。

> **正解與解析：A**
> * **為何選 A**：精準符合三類負載特性——`Compute Savings Plans` 支援跨運算服務（`EC2` → `Fargate` / `Lambda`）與跨區域彈性，不會讓 8 個月後的現代化改造變成浪費的沉沒承諾；`RDS` 不在 `Compute Savings Plans` 範圍內，且本題資料庫規格長年不變，故獨立採用 `RDS RI`（若預期更換引擎、世代或區域，則應評估 `Database Savings Plans`）；可中斷且具 `SQS` 解耦重試機制的批次作業最適合以 `Spot Instances` 壓低成本，突發大促則交由 `On-Demand` 吸收。
> * **干擾選項排除**：
>   * **B 不適任**：`EC2 Standard RI` 鎖死運算平台、區域與規格，遷移至 `Fargate`/`Lambda` 後將難以完全抵扣；夜間可容錯批次用 `On-Demand` 則白白放棄省錢機會。
>   * **C 不適任**：`EC2 Instance Savings Plans` 不涵蓋 `Fargate`、`Lambda` 與跨區域變更，8 個月後將產生重複承諾與閒置浪費。
>   * **D 不適任**：`Spot Instances` 具隨時回收風險，不可承載關鍵 24×7 無備援生產服務，且不適用於 `RDS` 託管資料庫執行個體。

---

### 情境題 2：NAT Gateway 資料處理費與 Origin Egress 成本止血

**題幹**：
某資料分析 SaaS 公司檢視上個月的 AWS 帳單後大為震驚：儘管 `EC2` 與 `S3` 本身用量未明顯增長，但 **「網路與資料傳輸」相關費用暴增**。調查發現有兩大現象：
1. 私有子網內的大量分析容器每隔數分鐘就頻繁從**同區域**的 `Amazon S3` 讀寫數 TB 的中繼資料檔，所有連線目前都經由公有子網中的 `NAT Gateway` 出站。
2. 全球客戶每天大量重複下載儲存在 `S3` 中的公開靜態 PDF 產業報告，目前客戶皆直接透過 `S3` 區域端點下載。

在不降低資安邊界（容器不得移至公有子網、不得開放直接對外公網 IP）的前提下，應優先採取哪一項架構改善？

* **A.** 在各私有子網對應的 AZ 增加 `NAT Gateway`，以分散 `S3` 流量並避免跨 AZ 傳輸；報告下載維持使用 `S3` 區域端點，並啟用傳輸加密。
* **B.** 將報告複寫至多個區域的 `S3` 貯體，讓客戶就近下載；分析容器維持經由 `NAT Gateway` 讀寫同區域的 `S3`。
* **C.** 以 `Global Accelerator` 加速報告下載；將分析容器遷入公有子網，並以嚴格的 Security Group 限制連入流量。
* **D.** 新增 `S3 Gateway Endpoint` 供私有子網存取 `S3`，並以 `CloudFront` 快取報告，減少源站直接輸出的流量。

> **正解與解析：D**
> * **為何選 D**：精準命中兩大網路費用外洩主因——`Gateway VPC Endpoint` 免小時費且免資料處理費，能立即砍除私有容器讀寫同區域 `S3` 時累積的高額 `NAT Gateway` 資料處理費，同時維持完全私有連線；`CloudFront` 邊緣快取可吸收大量重複下載請求，直接壓低從 `S3` Origin 對網際網路的輸出費用並改善全球下載延遲（技術比較詳見 [第 2 章](#/cloud/aws/sap-c03/ch02-networking-hybrid-connectivity)）。
> * **干擾選項排除**：
>   * **A 不適任**：增開更多 `NAT Gateway` 不僅無法減少每 GB 資料處理費，還會再疊加額外的固定小時費。
>   * **B 不適任**：跨區複製反而增加額外儲存與跨區複寫費，且完全未止住 `NAT Gateway` 處理費漏洞。
>   * **C 不適任**：違反題幹「容器不得移至公有子網」的資安要求；且 `Global Accelerator` 主要提供靜態 IP 與網路加速，**沒有邊緣快取功能**，無法替重複下載的靜態 PDF 減少 Origin Egress 費用。

---

### 情境題 3：企業多帳戶 FinOps 分帳（CUR、Tagging、Budgets 與 Compute Optimizer）

**題幹**：
一間大型企業在 `AWS Organizations` 下管理超過 40 個業務部門帳戶。財務長提出四項治理需求：
1. 必須產出**精確到資源 ID 與每小時層級**的成本明細，依據各部門「成本中心（`CostCenter`）」與「專案代碼」整合進企業既有 BI 系統做嚴格分帳（Chargeback）。
2. 嚴防未來各團隊開立新 `EC2`／`RDS` 資源時漏貼或拼錯 `CostCenter` 標籤大小寫。
3. 在每月月底前，若任何部門的**預測支出**即將超過核定預算，系統必須自動發出通知並視情況啟動權限限制。
4. 自動掃描所有帳戶中利用率過低的 `EC2`、`EBS` 與 `Lambda`，提供規格調整（Right-sizing）建議。

下列哪一套組合最能完整滿足上述四項需求？

* **A.** 以 `Cost Explorer` 讓各部門手動下載月報並匯入 BI；以內部公告要求貼標；預算與規格調整則由各部門自行檢查。
* **B.** 以 `CUR` 提供分帳明細；以 `Tag Policies` 與 `SCP` 管理標籤；以 `Budgets` 預警；以 `Compute Optimizer` 提供規格建議。
* **C.** 以 `CloudTrail` 紀錄推算各部門的成本；並在每個成員帳戶手動建立 CPU 使用率警報，找出低利用率資源並通知財務團隊。
* **D.** 以 `Cost Anomaly Detection` 產出每小時資源級明細並發送預算通知；以 `Cost Explorer` 阻擋未貼標籤的資源啟動。

> **正解與解析：B**
> * **為何選 B**：四項工具各司其職、缺一不可：`CUR` 可長期提供各服務資源 ID 與每小時顆粒度的明細供 BI 嚴格 Chargeback（`Cost Explorer` 的每小時資料僅回溯 14 天，且資源層級只涵蓋 `EC2`）；`Cost Allocation Tags`（手動啟用）＋ `Tag Policies` ＋ `SCP` 從源頭確保標籤品質與強制合規；`AWS Budgets` 支援「預測支出（Forecasted）」告警與自動化防護動作；`Compute Optimizer` 原生支援全組織跨帳戶 Right-sizing 建議。
> * **干擾選項排除**：
>   * **A 不適任**：`Cost Explorer` 預設月報無法提供穩定、自動化的每小時資源級 Chargeback 明細；口頭宣導無法防範漏標與大小寫錯誤。
>   * **C 不適任**：`CloudTrail` 記錄的是 API 操作稽核軌跡而非財務帳單明細；手動在 40 多個帳戶建立 CPU 警報維運成本高且缺乏綜合記憶體／IOPS 與成本調整建議。
>   * **D 不適任**：`Cost Anomaly Detection` 用於偵測異常費用暴增，**並非**資源級分帳資料倉儲；`Cost Explorer` 也無權阻擋未貼標籤的資源啟動。

---

### 情境題 4：S3 Intelligent-Tiering vs Lifecycle Policy 成本權衡

**題幹**：
一間企業管理兩座位於 `Amazon S3` 的資料貯體：
* **貯體甲（合規文字日誌）**：儲存數億個體積極小的應用程式紀錄檔（多為數 KB），依明確法規與稽核經驗，寫入後前 30 天偶爾查閱，之後幾乎不會被讀取，滿 7 年後強制刪除。
* **貯體乙（媒體專案母帶與設計檔）**：儲存大量數十 MB 至數 GB 的大型檔案，但專案可能會因客戶續約或重製而**隨時突然再次被高頻讀取**，歷史熱度變化完全無法預測，團隊不希望因誤判轉冷而遭遇意外取回費。

請問從成本最佳化角度，應如何設定這兩座貯體？

* **A.** 兩座貯體都使用 `S3 Standard`，避免監控費、取回費與最短儲存天數的限制，並在 7 年後刪除貯體甲的物件。
* **B.** 兩座貯體都使用 `S3 Intelligent-Tiering`，由服務依存取頻率自動分層，省去為兩種資料分別設計規則的負擔。
* **C.** 貯體甲先聚合小檔，再以 `S3 Lifecycle` 轉冷並到期刪除；貯體乙使用 `S3 Intelligent-Tiering` 自動分層。
* **D.** 貯體甲使用 `S3 Intelligent-Tiering` 並於 7 年後刪除；貯體乙於隔天轉入最深層封存，以降低大型檔案的儲存費。

> **正解與解析：C**
> * **為何選 C**：體現了 `S3` 計費視角的關鍵判斷：貯體甲存取生命週期**高度可預測**，且含數億個**極小物件**——小於 128 KB 的物件在 `S3 Intelligent-Tiering` 中不會自動分層，`Lifecycle` 預設也不會轉移它們。因此須先聚合成較大物件，再以明確的 `Lifecycle Policy` 轉冷並於 7 年後刪除（架構面見 [第 3 章](#/cloud/aws/sap-c03/ch03-cloud-native-lakehouse)）。貯體乙為**大尺寸且熱度無法預測**的資產，`S3 Intelligent-Tiering` 僅付極低相對比例的監控費即可免除取回費並自動追隨熱度升降層。
> * **干擾選項排除**：
>   * **A 不適任**：將長達 7 年的冷合規日誌長期留在 `S3 Standard` 會造成嚴重不必要的儲存開銷。
>   * **B 與 D 不適任**：兩者都讓貯體甲的微小物件使用 `Intelligent-Tiering`，但小於 128 KB 的物件不會自動分層，無法降低儲存費；D 還將隨時可能熱讀的檔案塞入深層冷封存，一旦客戶要求重製將承受高昂取回費與極長等待延遲。

---

### 情境題 5：共用叢集分帳與細部成本異常

**題幹**：
某 SaaS 公司的 FinOps 團隊發現三個問題：（1）五個產品團隊共用同一個以 `EC2` 節點執行的 `EKS` 叢集，財務部門需要在 `CUR` 看到**每個 Pod** 的成本；（2）一個每日執行數百萬次、每次數秒完成且已具冪等性的資料轉換流程，使用 `Step Functions` Standard，狀態轉換費用偏高；（3）`Aurora` Standard 叢集的 I/O 費用約占該資料庫總支出的 40%。請問哪一種組合最合適？

* **A.** 啟用 Split Cost Allocation Data；將流程改用 `Step Functions` Express；評估將叢集改為 `Aurora I/O-Optimized`。
* **B.** 在節點加上團隊標籤並啟用 `Cost Allocation Tags`；將流程改為單一長時間執行的 `EC2`；購買 `Aurora` 預留執行個體以抵銷 I/O 費用。
* **C.** 建立 Cost Categories 分攤規則並從 `CUR` 讀取結果；將流程改用 `Lambda` 預佈建並發；將資料庫移至單一 AZ。
* **D.** 為每個團隊建立獨立叢集以分開帳單；流程維持 Standard 並增加平行分支；以 `ElastiCache` 取代 `Aurora`，省去 I/O 費用。

> **正解與解析：A**
> * **為何選 A**：Split Cost Allocation Data 可在 `CUR` 提供 Pod 層級成本；高頻、短時間且冪等的流程符合 Express 特性；I/O 占比已超過 AWS 建議的評估門檻，應比較 I/O-Optimized 的總成本。
> * **干擾選項排除**：
>   * **B 不適任**：節點標籤無法拆分同一節點上的多個 Pod；預留執行個體折扣不適用於 I/O 費用。
>   * **C 不適任**：分攤規則結果不會出現在 `CUR`；預佈建並發會增加固定成本；移除 Multi-AZ 則犧牲可用性。
>   * **D 不適任**：獨立叢集會提高固定成本與維運負擔；平行分支會增加狀態轉換；快取不能直接取代交易資料庫。

---

### 常見陷阱與題幹關鍵字判讀表

| 常見陷阱／關鍵字 | 正確判讀原則 |
| :--- | :--- |
| 「`Savings Plans` / `Regional RI` 等於保證拿得到機器」 | **錯！** 兩者僅提供計費折扣；保證特定 AZ 容量須搭配 `Zonal RI` 或 `ODCR` |
| 「未來會轉向 `Fargate`／`Lambda` 或跨區域」 | 優先選 **`Compute Savings Plans`**，勿用鎖死範圍的 `Standard RI` 或 `EC2 Instance Savings Plans` |
| 「`NAT Gateway` 只算固定小時費」 | **錯！** `NAT Gateway` 還按流經資料量收費；存取同區域 `S3`/`DynamoDB` 必加 **`Gateway VPC Endpoint`** 止血 |
| 「`Global Accelerator` 可以降低 `S3` 下載的 Egress 費」 | **錯！** `Global Accelerator` 無快取功能；要減少重複回源與 Origin Egress 費必用 **`CloudFront`** |
| 「資源貼完 Tag 馬上就能查過去半年部門帳單」 | **錯！** 須於 Billing 手動啟用為 `Cost Allocation Tags`，歷史月份須另外申請**回填（最多 12 個月）**；且只有**當時已貼標**的用量能被拆分，剛貼的標籤無法補回過去 |
| 「需要資源級每小時 Chargeback 明細」 | 優先選 **`CUR`（+ `S3` + `Athena` / `QuickSight`）**，而非僅依賴 `Cost Explorer` 預設視圖 |
| 「`S3 Intelligent-Tiering` 適合所有貯體」 | **錯！** 存取可預測時應評估 **`S3 Lifecycle Policies`**；小於 128 KB 的物件不會自動分層，`Lifecycle` 預設也不轉移，應先**聚合小檔** |
| 「考題問 Bedrock Prompt Caching／Batch Inference 實作」 | 屬 [第 4 章](#/cloud/aws/sap-c03/ch04-genai-agentic-ai) 範疇；本章聚焦跨帳戶分帳、預算警報與配額治理 |
| 「共用 `EKS`／`ECS` 叢集要依 Pod 或 Task 分帳」 | 選 **Split Cost Allocation Data**；節點標籤無法拆到 Pod 層級 |
| 「Cost Categories 分攤結果可以從 `CUR` 查詢」 | **錯！** 分攤規則結果只在 Cost Categories 詳細頁與其匯出檔顯示 |
| 「高頻短流程的 `Step Functions` 費用偏高」 | 具冪等性且五分鐘內完成時改用 **Express**；Standard 依狀態轉換計費 |
| 「`Aurora` 帳單以 I/O 為主」 | 評估 **I/O-Optimized**；預留執行個體折扣不涵蓋 I/O 費用 |

---

## 5. 本章對應免費資源與實作連結

* **核心官方框架**：[AWS Well-Architected Framework（繁體中文版）](https://docs.aws.amazon.com/zh_tw/wellarchitected/latest/framework/the-pillars-of-the-framework.html)（重點研讀：Cost Optimization 支柱五大設計原則與最佳實務）
* **速查比較表**：[Tutorials Dojo AWS Cheat Sheets](https://tutorialsdojo.com/aws-cheat-sheets/)（重點研讀：計費模型、`Savings Plans` vs `Reserved Instances`、`Cost Explorer` / `AWS Budgets` / `CUR` 成本管理工具比較）
* **考綱對照**：[SAP-C03 官方考綱 (Exam Guide)](https://docs.aws.amazon.com/aws-certification/latest/solutions-architect-professional-03/solutions-architect-professional-03.html)（對照領域三 15% 之子項目描述）
* **跨章節單一事實來源（SSOT）導引**：
  * AI 推論最佳化（`Prompt Caching`、`Batch Inference`、模型分層路由、Token 監控）：[第 4 章：GenAI 與 Agentic AI](#/cloud/aws/sap-c03/ch04-genai-agentic-ai)
  * 網路端點與邊緣加速主比較表：[第 2 章：進階網路與混合雲](#/cloud/aws/sap-c03/ch02-networking-hybrid-connectivity)
  * `S3` 儲存分層與湖倉整合架構面：[第 3 章：雲端原生與資料湖倉](#/cloud/aws/sap-c03/ch03-cloud-native-lakehouse)
  * 可觀測性日誌與指標成本控管：[第 6 章：營運卓越與可觀測性](#/cloud/aws/sap-c03/ch06-operational-excellence-observability)
  * 免費方案抵用金上限與實作清理提醒：[附錄 A：實作環境與 12 週時程](#/cloud/aws/sap-c03/appx-a-sandbox-and-study-plan)

---

## 6. 自我檢核清單

- [ ] 我能說明 Cost Optimization 支柱的五大設計原則，並理解為何成本最佳化不等同於盲目選擇最便宜方案。
- [ ] 我能清楚比較 `On-Demand`、`Compute Savings Plans`、`EC2 Instance Savings Plans`、`Database Savings Plans`、`Standard RI`、`Convertible RI` 與 `Spot Instances`，並能為不同穩定度負載設計混合計費組合。
- [ ] 我能明確區分「帳單承諾折扣」與「容量保留（`Zonal RI`／`ODCR`）」。
- [ ] 我能從計費角度說明何時優先選用 `S3 Intelligent-Tiering`、何時改用 `S3 Lifecycle Policies`（含 128 KB 門檻與小檔聚合、最小儲存天數與未完成分段上傳殘檔清理）。
- [ ] 我能辨識 `NAT Gateway` 資料處理費與 Origin Egress 兩大費用外洩點，並分別透過 `Gateway VPC Endpoint`／`Interface VPC Endpoint` 與 `CloudFront` 止血。
- [ ] 我能準確搭配 `Cost Explorer`、`AWS Budgets`、`CUR`、`Compute Optimizer`、`Cost Anomaly Detection` 與 `Cost Allocation Tags`（含須手動啟用、回填上限與當時須已貼標的限制）。
- [ ] 我掌握企業 AI 工作負載的 FinOps 治理架構（帳戶隔離、標籤分攤、預算與異常警報、配額護欄），且清楚詳細推論最佳化技術應回查 [第 4 章](#/cloud/aws/sap-c03/ch04-genai-agentic-ai)。
- [ ] 我能依流量與 I/O 特性選擇 `DynamoDB` 容量模式、`Aurora` 組態、`Step Functions` 類型與 `Fargate Spot`／`Graviton`。
- [ ] 我能區分 Cost Categories、分攤規則與 Split Cost Allocation Data，並知道各自結果會出現在哪些報表。
- [ ] 我已練習並釐清本章 5 題情境判斷題與常見陷阱，並確認本章未包含任何未確認之折扣率或服務單價。

---

> **導覽**：[第 6 章：營運卓越與可觀測性](#/cloud/aws/sap-c03/ch06-operational-excellence-observability) ｜ [SAP-C03 總覽](#/cloud/aws/sap-c03/overview) ｜ [第 8 章：考前衝刺與弱點補強](#/cloud/aws/sap-c03/ch08-exam-sprint-review)
