# 第 5 章：韌性、災難復原與大規模遷移策略

> **導覽**：[第 4 章：GenAI 與 Agentic AI](#/cloud/aws/sap-c03/ch04-genai-agentic-ai) ｜ [SAP-C03 總覽](#/cloud/aws/sap-c03/overview) ｜ [第 6 章：營運卓越與可觀測性](#/cloud/aws/sap-c03/ch06-operational-excellence-observability)

## 1. 本章學習目標

完成本章閱讀後，你應具備以下企業級架構決策與考題判讀能力：

* 根據業務對停機時間與資料遺失的容忍度，在四大災難復原（DR）策略（`Backup & Restore`、`Pilot Light`、`Warm Standby`、`Multi-site Active/Active`）之間做出符合 RTO/RPO 與成本效益的權衡。
* 釐清高可用性（Multi-AZ）、災難復原（Multi-Region）與防勒索軟體備份三者的邊界，並規劃跨區域資料複寫、運算啟用、DNS 故障轉移與回復（Failback）的完整配套。
* 運用遷移 **7Rs 策略**（`Rehost`、`Relocate`、`Replatform`、`Refactor`、`Repurchase`、`Retire`、`Retain`）評估混合式資產組合，在資料中心退場期限與現代化目標之間設計兩階段遷移路徑。
* 掌握**資產組合評估（Portfolio Assessment）** 與**波次規劃（Wave Planning）** 的實務原則，能依系統相依性、風險層級、停機窗口與網路頻寬安排遷移順序。
* 精準選型核心遷移工具鏈（`AWS MGN`、`AWS DMS` 搭配 `SCT`、`AWS DataSync`、`AWS Snow Family`），並能設計「離線初始載入＋線上增量同步（Seed + Delta）」方案。
* 以 `Resilience Hub`、`FIS` 與 `ARC` 評估、演練並自動化復原，並選擇合適的備份治理與漸進式現代化模式。

---

## 2. 對應考綱領域與配分

| 項目 | 說明 |
| :--- | :--- |
| **主要對應領域** | **領域四：韌性、遷移與業務持續性（Resilience, Migration, and Business Continuity）— 15%**（領域編號已對齊 SAP-C03 官方考綱） |
| **考試基準對齊** | SAP-C03（2026-11-17 全面實施；SAP-C02 已於 2026-11-16 退役），180 分鐘／75 題（65 題計分、10 題不計分實驗題），及格門檻 750 分 |
| **跨領域關聯** | 跨區域資料庫複寫詳見 [第 3 章：雲端原生與資料湖倉](#/cloud/aws/sap-c03/ch03-cloud-native-lakehouse)；跨區域網路與邊緣路由詳見 [第 2 章：進階網路與混合雲](#/cloud/aws/sap-c03/ch02-networking-hybrid-connectivity)；多區域金鑰與資料駐留合規詳見 [第 1 章（下）：合規、資料駐留與 PQC](#/cloud/aws/sap-c03/ch01b-security-compliance-pqc)；DR 環境自動化部署詳見 [第 6 章：營運卓越與可觀測性](#/cloud/aws/sap-c03/ch06-operational-excellence-observability)；DR 與遷移成本權衡詳見 [第 7 章：成本最佳化架構設計](#/cloud/aws/sap-c03/ch07-cost-optimization) |
| **In-Scope 範圍** | DR 策略選型、RTO/RPO 設計、故障轉移與回復流程、勒索軟體防禦備份架構、7Rs 與 Wave Planning、遷移工具鏈架構選型 |
| **Out-of-Scope 邊界** | **不包含**作業系統（OS）底層核心參數調校、應用程式原始碼層級除錯與重構實作細節、AI/ML 模型訓練／微調、資安事件數位鑑識（採證分析流程） |

---

## 3. 核心架構觀念與決策對照表

### 3.1 災難復原（DR）基礎概念：RTO、RPO 與三大易混淆觀念

在進行架構設計前，必須先對齊兩個衡量業務持續性的核心指標：

* **RPO（Recovery Point Objective，復原點目標）**：發生災難時，業務最多能容忍遺失**多久時間內的資料**（聚焦於資料複寫頻率或備份間隔）。
* **RTO（Recovery Time Objective，復原時間目標）**：發生災難後，系統必須在**多久時間內恢復服務**（聚焦於基礎設施啟動、資料還原與流量切換速度）。

此外，SAP-C03 考題非常擅長混用下列三個不同層級的概念：

1. **高可用性（High Availability, Multi-AZ）≠ 災難復原（Disaster Recovery, Multi-Region）**：`Multi-AZ` 防範單一機房電力、網路或硬體異常；若整個 AWS Region 發生區域級災害或法規要求跨地理區域備援，才需要 `Multi-Region` DR 架構。
2. **資料複寫（Replication）≠ 不可變備份（Backup）**：即時同步複寫會把「人為誤刪表格」或「勒索軟體加密後的檔案」一併同步到備援區域。防範邏輯錯誤與勒索攻擊必須依賴具備版本保留與不可變防護的備份機制（如 `AWS Backup` Vault Lock 或 `S3 Object Lock`）。
3. **主動／被動（Active/Passive）≠ 主動／主動（Active/Active）**：前三大 DR 策略屬主動／被動（平常只有主區域承載正式流量）；只有 `Multi-site Active/Active` 才由多個區域同時對外服務。

```mermaid
flowchart LR
    A["Backup & Restore：最低常態成本 / RPO・RTO 最長"] --> B["Pilot Light：資料即時複寫・運算關閉"]
    B --> C["Warm Standby：縮小比例全堆疊持續運作"]
    C --> D["Multi-site Active/Active：最高常態成本 / RPO・RTO 近乎零"]
```

### 3.2 四大災難復原（DR）策略決策對照表

依據官方白皮書 *Disaster Recovery of Workloads on AWS: Recovery in the Cloud*，四大 DR 策略在資料層、運算層、成本與故障轉移上的關鍵權衡如下：

| 比較維度 | Backup & Restore（備份與還原） | Pilot Light（導引燈） | Warm Standby（溫備援） | Multi-site Active/Active（多點雙活） |
| :--- | :--- | :--- | :--- | :--- |
| **常態資料層狀態** | 定期備份快照並跨區複製至 `S3` / `AWS Backup` / `RDS` Snapshot | 核心資料層**即時或近即時跨區複寫**（處於就緒狀態） | 核心資料層**即時跨區複寫** | 多區域資料層**同時讀寫並跨區同步**（須處理衝突與一致性） |
| **常態運算層狀態** | 備援區域**無**常駐運算資源，災難發生時才從零部署 | 關鍵應用運算資源**平常關閉或未部署**，僅備妥映像檔（AMI）與自動化腳本（IaC） | **縮小比例（Scaled-down）** 的完整應用堆疊持續運作，可立即處理部分測試或健康檢查流量 | 多區域皆以**全規模（Full-scale）** 同時承載正式生產流量 |
| **常見 RPO 級距** | 數小時（取決於備份排程頻率） | 數分鐘（取決於複寫延遲） | 秒級至數分鐘 | 近乎零（依賴同步或極低延遲複寫） |
| **常見 RTO 級距** | 數小時至數天 | 數十分鐘（須等待運算資源啟動與擴展） | 數分鐘（已啟動，主要等待 DNS 切換與橫向擴容） | 近乎零（毫秒至數秒內流量自動導向健康區域） |
| **常態待機成本** | 最低（僅支付跨區備份儲存與傳輸費） | 低（資料層持續計費，運算層幾乎無待機費） | 中高（資料層加上最小規模運算與負載平衡器常駐費） | 最高（多區域全規模基礎設施同時運作） |
| **維運複雜度** | 低（但須定期執行完整還原演練驗證 IaC 與備份完整性） | 中（需維持 AMI、IaC 與主區域一致，並管理升主步驟） | 中高（需持續同步兩區組態、驗證縮放上限與定期故障轉移演練） | 高（涉及多區域路由、資料衝突解決、配額管理與跨區一致性設計） |
| **故障轉移（Failover）機制** | 由 `CloudFormation`／IaC 重建資源、還原資料後切換 `Route 53` | 觸發資料庫升主（Promote）、透過 Auto Scaling／IaC 啟動並擴展運算層，再切換 `Route 53` | 執行資料庫升主、透過 `Route 53` Health Check 切轉流量，同時由 Auto Scaling 擴充運算容量至全規模 | `Route 53`（Latency／Geoproximity／Weighted）或 `AWS Global Accelerator` 自動剔除異常區域並由其餘區域接手 |
| **典型適用場景** | 內部歸檔系統、非關鍵批次報表、可接受長停機之開發／測試平台 | 中等關鍵度企業應用、停機窗口可接受數十分鐘但要求低待機成本與少資料遺失 | 關鍵對外營運系統、核心電商或 API 服務（要求數分鐘內復原但預算不足以支撐雙活） | 全球性金融交易、核心醫療／支付平台、對停機零容忍的關鍵服務 |

> **關鍵架構師辨析（Pilot Light vs Warm Standby）**：
> 在 SAP-C03 考題中，最常混淆的是 `Pilot Light` 與 `Warm Standby`。判讀核心在於「**備援區域的應用程式運算層平常有沒有開機運作**」：
> * **Pilot Light** 的運算層平常是「關閉／未啟動」的（僅保留已複寫好的資料庫與 IaC 藍圖，災害發生時才拉起執行個體或容器）。
> * **Warm Standby** 的運算層平常已「以最小規模開機運作」，能持續回報健康狀態並承載極少量流量，災難時只需水平擴容（Scale out）與切換流量，因此 RTO 顯著低於 `Pilot Light`。

### 3.3 跨區域資料、運算與輔助服務複寫配套

選擇 DR 策略後，架構師必須確保整條依賴鏈都能在備援區域運作。常見配套與跨章連結如下：

* **資料層跨區複寫**（完整資料庫選型與比較表請參閱 [第 3 章：雲端原生與資料湖倉](#/cloud/aws/sap-c03/ch03-cloud-native-lakehouse)）：
  * `Amazon Aurora Global Database`：透過底層儲存複寫支援低延遲跨區讀取，主區域故障時可執行快速切換／升主。
  * `Amazon RDS` 跨區讀取複本（Cross-Region Read Replica）：適用於 `Pilot Light`／`Warm Standby`，災害時須手動或自動化觸發 **Promote** 為獨立主資料庫並更新應用連線端點（建議結合 `Secrets Manager` 或動態端點管理，參見 [第 1 章（下）：合規、資料駐留與 PQC](#/cloud/aws/sap-c03/ch01b-security-compliance-pqc)）。
  * `Amazon DynamoDB Global Tables`：提供多區域主動／主動寫入複寫，原生契合 `Multi-site Active/Active`。
  * `Amazon S3` 跨區複寫（CRR）：預設為非同步；若業務要求可預期之短 RPO，可啟用 **Replication Time Control (RTC)**。防勒索軟體則須額外搭配 `S3 Versioning` 與 `S3 Object Lock`（或透過 `AWS Backup` 跨帳戶＋跨區域的 **Vault Lock**）。
  * `Amazon EBS` Snapshot 跨區複製與 `Amazon EFS` 跨區複寫：確保區塊與共享檔案層級資料不滯留於單一區域。
* **運算與伺服器持續複寫（`AWS Elastic Disaster Recovery, AWS DRS`）**：
  * 對於尚未容器化／無伺服器化的傳統地端或 `EC2` 應用，`AWS DRS` 提供**區塊層級（Block-level）持續非同步複寫**，平常在備援區域僅維持低成本的 Staging Area（輕量複寫執行個體與磁碟），災難時數分鐘內啟動目標執行個體。這是實作 `Pilot Light` 的常見託管工具，且與後文遷移工具 `AWS MGN` 共享相似的底層複寫技術思維，但定位不同（**DRS 用於持續 DR 容錯移轉與 Failback；MGN 用於一次性退場遷移**）。
* **全域 vs 區域性相依服務盲點**：
  * `IAM`、`Route 53`、`CloudFront` 屬全域服務，不會隨單一應用區域中斷而完全失效；但 **KMS 金鑰**、**VPC 網路拓撲**、**Security Groups** 與 **Service Quotas（服務配額）** 皆具區域性（Regional）。
  * 設計時必須預先確認備援區域已部署 `KMS Multi-Region Keys`（或建立對應加密副本，連至 [第 1 章（下）](#/cloud/aws/sap-c03/ch01b-security-compliance-pqc)），並事前申請足夠的執行個體配額，避免災難切換瞬間遭遇容量／配額不足。
  * 流量切換設計（`Route 53` TTL 控制、健康檢查搭配 `AWS Global Accelerator` 的靜態 IP 容錯特性）請見 [第 2 章：進階網路與混合雲](#/cloud/aws/sap-c03/ch02-networking-hybrid-connectivity)。
* **IaC 同步與 Failback（回復主區域）**：
  * 若使用 `Backup & Restore` 或 `Pilot Light`，應將基礎設施版本化管理（如 `AWS CloudFormation StackSets` 跨區部署，參見 [第 6 章：營運卓越與可觀測性](#/cloud/aws/sap-c03/ch06-operational-excellence-observability)），防止「主區更新設定、備援區仍停留在舊版本」。
  * 災難排除後必須執行 **Failback**：先建立從「暫時升主之備援區」**逆向複寫**回原主區的資料流，待資料追平後於維護窗口切回流量，避免逆向覆蓋導致新寫入資料遺失。

---

### 3.4 遷移評估與 7Rs 策略決策對照表

依據 *AWS Prescriptive Guidance* 的遷移旅程，大規模企業上雲通常分為三個階段：**評估（Assess）→ 動員（Mobilize）→ 遷移與現代化（Migrate & Modernize）**。在進入搬遷前，每一項應用都必須歸類至最適合的 **7Rs 策略**之一：

| 7Rs 策略 | 策略定義 | 架構變更程度 | 遷移速度與風險 | 常見 AWS 目標與典型情境 | 何時優先選用／避免誤用 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Rehost**（原地承接 / Lift-and-Shift） | 原封不動將伺服器與工作負載搬至雲端 | 極低 | 最快、風險最低 | 使用 `AWS MGN` 將實體機或 VM 遷至 `EC2` | 資料中心租約即將到期、缺乏雲端改造時間或人力；**注意**長期維持原貌未必能發揮最大雲端成本彈性 |
| **Relocate**（虛擬化層重定位 / Hypervisor-level） | 在虛擬化或容器平台層級直接搬移，不變更底層 OS、應用或運作模式 | 極低 | 最快、對應用幾乎零改動 | 將地端 VMware 環境搬移至相容的託管雲端虛擬化環境，或既有相容工作負載之平台重定位 | 大規模 VMware 機房急需快速退出且暫無人力改造；不適用於計畫立即擺脫虛擬化授權之情境 |
| **Replatform**（微調上雲 / Lift-tinker-and-shift） | 核心應用架構不變，但以 AWS 託管服務取代部分底層元件 | 低至中 | 中等、風險可控 | 地端自管 MySQL 遷至 `Amazon RDS`／`Aurora`；自管訊息佇列改為 `Amazon SQS`；舊 Web 層容器化至 `ECS` | 希望減輕修補備份維運負擔，卻無預算全面重寫程式碼 |
| **Refactor / Re-architect**（重構 / 重新設計） | 徹底運用雲端原生設計重新打造應用架構 | 高 | 最慢、初期風險與投資較高 | 單體應用拆分為微服務（`Lambda`、`ECS/Fargate`、`Step Functions`、事件驅動與 `Lakehouse`，見 [第 3 章](#/cloud/aws/sap-c03/ch03-cloud-native-lakehouse)） | 需要極高彈性擴展、低維運負荷或新產品商業創新；**嚴禁**在極短機房退場期限下要求核心大系統一步到位重構 |
| **Repurchase**（重新採購 / Drop-and-shop） | 停止自維舊系統，改採第三方 SaaS 或新商業產品 | 中（資料格式與流程整合） | 中等 | 地端老舊 CRM／電子郵件／人資系統轉移至成熟 SaaS 平台 | 屬於標準化支援流程、缺乏客製化競爭優勢且舊系統授權維護成本高昂 |
| **Retire**（汰除 / 下線） | 確認已無商業價值或已被取代，直接下線歸檔 | 無 | 最省成本 | 長年無人使用的報表伺服器、重複功能的過時工具 | 每次盤點常可汰除一定比例的殭屍資產；下線前須完成法規稽核備份歸檔 |
| **Retain**（暫留 / Revisit） | 評估後暫時保留在地端，不納入本階段遷移 | 無 | 無搬遷變動 | 受嚴格資料駐留法規限制（見 [第 1 章（下）](#/cloud/aws/sap-c03/ch01b-security-compliance-pqc)）、超低延遲硬體綁定，或即將隨組織重組淘汰之系統 | 硬遷將違反合規或負報酬的系統；須規劃其與已上雲系統之間的混合雲安全連線（見 [第 2 章](#/cloud/aws/sap-c03/ch02-networking-hybrid-connectivity)） |

> **SAP-C03 經典解題模式：兩階段遷移（Two-Phase Migration）**
> 若題幹同時出現「**極短期限退出資料中心**（例如數個月內租約到期）」與「**期望達成雲端原生現代化、降低長期維運負擔**」，正確解答幾乎都是**先以 `Rehost`（搭配 `AWS MGN`）快速脫離地端機房，待穩定運作後再於 AWS 上分批進行 `Replatform`（如轉移至託管資料庫）或 `Refactor`**，切勿於緊迫期限內同時進行大規模程式碼重構。

---

### 3.5 資產組合評估（Portfolio Assessment）與波次規劃（Wave Planning）

面對數百甚至數千台伺服器時，一次全部切轉（Big Bang）的失敗風險極高。依據 *AWS Prescriptive Guidance*，必須先做資產組合評估，再展開波次規劃。

#### 資產組合評估（Portfolio Assessment）關鍵步驟

1. **自動化盤點與探索**：透過 `AWS Application Discovery Service`（可選 Agentless 用於虛擬化環境效能盤點，或 Agent-based 蒐集較細的處理程序與網路連線相依性）或彙整既有 CMDB，將結果集中至 `AWS Migration Hub` 追蹤全體進度。**服務現況**：這兩項服務自 2025-11-07 起不再開放新客戶，並預定於 2027 年初終止；新專案應改用 **`AWS Transform`** 進行探索、評估與波次規劃。
2. **相依性拓撲繪製**：識別哪些應用共用了同一個資料庫、認證目錄（Active Directory）或批次檔案共享，並區分哪些是跨系統高頻呼叫。
3. **商業與合規分級**：納入業務關鍵度、資料駐留規範、軟體授權條款（自備授權 BYOL vs 隨附授權 License Included，影響是否使用 Dedicated Hosts）與預估停機容忍度。
4. **7Rs 分類與去蕪存菁**：優先標記 `Retire`（立即省下遷移工時）與 `Retain`（定義混合雲邊界），將剩餘資產分派至各波次。

#### 波次規劃（Wave Planning）實務原則

```mermaid
flowchart LR
    P["Portfolio Assessment：探索盤點與相依性分析"] --> W0["Wave 0 (Landing Zone)：多帳戶・網路・IAM・監控"]
    W0 --> W1["Wave 1 (Quick Wins)：低耦合・非關鍵・驗證流程"]
    W1 --> W2["Wave 2 (Standard Apps)：中等相依・批次擴充產能"]
    W2 --> WN["Wave N (Mission-Critical)：高耦合核心・嚴密停機窗口"]
    WN --> M["Post-Migration：穩定後 Replatform / Refactor"]
```

| 波次層級 | 典型納入工作負載 | 相依性與規劃重點 | 停機與風險控制策略 | 驗收與回復（Rollback）重點 |
| :--- | :--- | :--- | :--- | :--- |
| **Wave 0（基礎平台）** | 多帳戶架構（`AWS Organizations`／`Control Tower`）、網路骨幹（`TGW`／`DX`）、`IAM`、集中日誌與備份（連至 [ch01a](#/cloud/aws/sap-c03/ch01a-multi-account-governance)、[ch02](#/cloud/aws/sap-c03/ch02-networking-hybrid-connectivity)） | 先行就緒，不得與業務系統混在同一切轉窗口 | 獨立驗證連通性與資安防護欄（Guardrails） | 完成網路路由、DNS 解析與跨帳戶權限煙霧測試 |
| **Wave 1（試點 / Quick Wins）** | 低風險、無狀態、對外相依性極少的內部網站、測試或次要報表系統 | **先易後難**：驗證遷移工廠（Migration Factory）工具鏈、Runbook、監控與團隊協作默契 | 排在離峰時段，保守預留回切時間 | 確認效能基準與監控警報正常，檢討 Runbook 缺陷再推進下一波 |
| **Wave 2（標準擴展）** | 中等規模應用與其相依資料庫，依「應用群組（Move Group）」整包搬移 | **相依性分群**：高耦合前端＋後端＋DB 必須同波搬移，避免跨混合雲來回呼叫造成高延遲 | 預先執行 `Seed` 同步，壓縮切轉窗口並嚴控同時搬移數量以免塞爆混合雲頻寬 | 定義明確的 Go/No-Go 檢查點與分層煙霧測試 |
| **Wave N（核心關鍵）** | 核心 ERP、高併發交易資料庫、法規稽核重點系統 | 避開財務月結／雙十一等**業務凍結期（Freeze Windows）**；提前完成至少 1 次完整切轉彩排（Dry Run） | 最小停機窗口（`MGN` 切轉或 `DMS CDC` 同步追平後短暫切換） | 維持地端原系統一段觀察期並定義精準 DNS／資料回切條件（留意切換後新增資料如何保留） |

---

### 3.6 遷移工具鏈選型對照表

選對遷移工具決定了搬遷速度、停機時間與頻寬衝擊。以下整理 SAP-C03 最核心的四類遷移工具比較：

| 工具名稱 | 主要遷移對象 | 傳輸模式 | 適用資料量與頻寬條件 | 停機時間與持續同步能力 | 異質轉換與關鍵限制 | 典型考題關鍵字 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **AWS MGN**（現名 `AWS Transform MGN`，原 Application Migration Service） | 實體機、VMware／Hyper-V 虛擬機或其他雲端執行個體（整機 `Rehost`） | 線上持續複寫（透過網路或 `Direct Connect` / `VPN`） | 依賴穩定網路頻寬以維持低複寫延遲（不適合極大容量且頻寬嚴重受限的純離線搬移） | **極短停機**：底層區塊持續同步，切轉時僅需短暫停止寫入並啟動目標 `EC2` | 維持原 OS 與應用（`Rehost`）；支援啟動後範本（Post-launch actions）搭配自動化，但**不負責**異質資料庫 Schema 改寫 | Lift-and-Shift、整機搬移、最小停機、非侵入式持續區塊複寫、不改寫應用程式 |
| **AWS DMS**（Database Migration Service）＋ **SCT**（Schema Conversion Tool） | 關聯式資料庫、NoSQL、資料倉儲（支援同質與異質引擎） | 線上（Full Load＋持續變更資料擷取 **CDC**） | 適合中小至中大型資料庫；若初始資料量極大，可結合 `Snowball Edge` 做初始載入後再接 `DMS CDC` | **近乎零停機**：先完整載入，再由 `CDC` 即時追平異動，於維護窗口短暫切換連線字串 | **關鍵搭配**：同質遷移（如 MySQL → RDS MySQL）可直接以 `DMS` 完成；**異質遷移**（如商業 Oracle → `Aurora PostgreSQL`）必須先用 **`SCT`（或 DMS Schema Conversion 能力）** 轉換表格結構、檢視表與預存程序 | 異質資料庫轉換、Oracle/SQL Server 遷 Aurora、Full Load + CDC、近乎零停機資料庫遷移 |
| **AWS DataSync** | 地端檔案系統（NFS／SMB）、HDFS、物件儲存（相容 S3 API）遷移至 `S3`、`EFS`、`FSx`（亦支援跨 AWS 區域／跨雲同步） | 線上高速加密傳輸（代理程式／最佳化協定與平行化傳輸） | 適合**有足夠網路頻寬**的中大量檔案搬移與定期增量同步（可設定頻寬節流以免影響業務流量） | **低停機**：支援排程定期增量同步、驗證資料完整性與保留檔案系統中繼資料（權限／時間戳） | 屬於檔案／物件層搬移工具，**不負責**開機碟整機 OS 遷移或關聯式資料庫交易級 CDC | NFS/SMB 檔案伺服器遷 FSx/EFS/S3、頻寬節流、自動完整性校驗、保留 POSIX/SMB 權限 |
| **AWS Snow Family**（如 `Snowball Edge Storage Optimized` / `Compute Optimized`；**僅限既有客戶**） | 超大量非結構化檔案、冷資料、歷史備份，或網路嚴重受限之偏遠站點／邊緣環境 | **實體裝置離線寄送**（防竄改加密硬體寄回 AWS 資料中心匯入 `S3`） | 適合**數十 TB 至 PB 級**、或頻寬極低導致線上傳輸需耗費數週／數月以上的場景 | **單靠離線會有時間差**：寄送期間產生的增量新資料無法自動追平，**常須搭配 `DataSync` 或 `DMS CDC`（Seed + Delta 模式）** | 若需於無網路邊緣先做前處理運算可評估 `Compute Optimized`；須確認實體物流時間與裝置安全鎖定、加密金鑰管理 | 頻寬受限、偏遠工廠／海上平台、數十至數百 TB 離線搬移、網路傳輸耗時數月、初始種子載入 |

> **`AWS Snow Family` 服務現況**：`Snowball Edge` 已**不再開放新客戶**，僅既有客戶可繼續使用。新客戶的替代方案為：頻寬足夠時用 **`AWS DataSync`**；頻寬受限時自備儲存裝置，預約 **`AWS Data Transfer Terminal`** 實體據點上傳（目前限 Enterprise Support 客戶，其他客戶須洽 AWS Support），或採用 AWS Partner 方案；邊緣運算則評估 `AWS Outposts`。

> **易混淆工具快速辨析（非一次性遷移核心，常作為干擾選項）**：
> * **`AWS Storage Gateway`**：定位是讓地端持續以**混合雲方式存取 AWS 儲存**（快取或延伸），並非純粹一次性大量搬遷並退場的優先工具。
> * **`AWS Transfer Family`**：託管式 SFTP／FTPS／FTP／AS2 檔案傳輸介面，適用於外部夥伴長期交換檔案或無法安裝代理程式之協定整合，非大規模機房檔案系統同步首選。
> * **`AWS DRS` vs `AWS MGN`**：`DRS` 聚焦**持續災難復原與 Failback**；`MGN` 聚焦**搬遷到雲端後即切換並退役地端**。

#### 黃金組合：Seed + Delta 混合遷移模式

當企業有「**超大容量歷史資料 ＋ 低可用頻寬 ＋ 短停機窗口**」三個限制同時存在時，單純靠線上或單純靠離線都無法滿足要求。標準架構做法是：

1. **Seed（離線初始載入）**：既有客戶可申請 `AWS Snowball Edge Storage Optimized`，新客戶可評估 `AWS Data Transfer Terminal` 或 AWS Partner 方案，將絕大多數靜態／歷史資料離線加密匯入目標 `S3`（或再銜接至 `EFS`/`FSx`）。
2. **Delta（線上增量追平）**：於離線裝置寄送期間，地端系統仍繼續產生新資料；待種子資料入雲後，啟動 **`AWS DataSync`**（針對檔案）或 **`AWS DMS` CDC**（針對資料庫）透過既有 `VPN` / `Direct Connect` 僅同步「差異增量」，於維護窗口短暫凍結寫入完成最終追平與切換。

> **範圍邊界提醒**：SAP-C03 聚焦於上述架構層級的策略與工具選型，不會考驗作業系統底層參數調校或應用程式原始碼層級除錯。

### 3.7 韌性驗證與自動化復原：Resilience Hub、FIS 與 ARC

寫好 DR 計畫不等於真的能復原。SAP-C03 要求架構師能**評估、演練並自動化**復原流程。

| 服務 | 回答的問題 | 核心能力 | 不負責的事 |
| :--- | :--- | :--- | :--- |
| **`AWS Resilience Hub`** | 目前架構能否達到 RTO／RPO 目標？ | 以韌性政策評估應用，指出缺口並建議警報、SOP 與 FIS 實驗；可納入 CI/CD | 不會自動執行跨區切換 |
| **`AWS Fault Injection Service (FIS)`** | 真的發生故障時，系統是否如預期運作？ | 受控注入執行個體終止、AZ 中斷、網路延遲等故障，並以**停止條件**限制影響 | 不負責備份或復原 |
| **`ARC` Zonal Shift／Autoshift** | 單一 AZ 異常時，如何快速移開流量？ | 將負載平衡器流量移出異常 AZ；Autoshift 可授權 AWS 自動執行 | 不處理跨區域切換 |
| **`ARC` Routing Control** | 如何可靠地切換區域流量？ | 以高可用資料平面控制 Route 53 流量，並以安全規則防止兩區同時關閉 | 不負責資料複寫與擴展運算 |
| **`ARC` Region Switch** | 如何依序協調整個應用的跨區切換？ | 以復原計畫編排擴展運算、資料庫切換與流量轉移，並記錄實際復原時間 | 備援區仍須事先具備資料與基礎設施 |

> **服務現況**：`ARC` 的 **Readiness Check** 功能已不再開放新客戶，其他 ARC 功能不受影響。

* **混沌工程步驟**：定義**穩態指標**（例如結帳成功率）→ 提出假設 → 從小範圍開始注入故障 → 觸發停止條件時中止 → 修正後重新驗證。先在非正式環境演練，再逐步擴大。
* **資料平面優先**：災難期間，控制平面操作（建立資源、修改設定）較可能失敗。切換動作應盡量依賴資料平面，並**預先建立容量（靜態穩定性）**。
* **AZ 移轉前提**：其餘 AZ 必須有足夠容量承接流量，否則移轉只會把故障擴散出去。

#### 容器平台的跨區 DR

* **叢集狀態以 GitOps 或 IaC 重建**：在兩個區域各自建立 `EKS`／`ECS` 叢集，由同一份版本化設定部署，不要嘗試延伸單一叢集跨區。
* **映像與機密**：以 `ECR` 跨區複寫映像，`Secrets Manager` 複寫機密，避免備援區仍依賴主區。
* **有狀態資料**：優先移至 `Aurora Global Database`、`DynamoDB Global Tables` 等受管服務；仍在磁碟區上的資料則以 `AWS Backup` 保護（支援 `EKS` 叢集狀態與持久性儲存）。

### 3.8 備份治理與現代化遷移模式

#### 備份工具選型

| 比較維度 | `Amazon Data Lifecycle Manager (DLM)` | `AWS Backup` |
| :--- | :--- | :--- |
| **保護範圍** | `EBS` 快照與 `EBS` 支援的 AMI | `EBS`、`RDS`、`DynamoDB`、`EFS`、`S3` 等多種服務 |
| **治理能力** | 依標籤自動建立、保留與刪除 | 組織級備份政策、跨帳戶與跨區複本、稽核報告、還原測試 |
| **不可變保護** | 搭配 `EBS Snapshot Lock` | `Vault Lock`、邏輯氣隙保存庫 |
| **選用條件** | 只需簡單管理 EBS 快照 | 多服務、多帳戶、有合規或勒索軟體防護要求 |

* **鎖定模式**：Governance 模式可由具權限者解除；Compliance 模式在冷靜期結束後，連帳戶 Root 也無法提前刪除。題幹出現「任何人都不能刪除」時選 **Compliance**。
* **還原測試**：備份成功不代表可以還原，應定期自動執行還原測試，並比對實際 RTO。

#### `AWS Transform` 與漸進式現代化

* **`AWS Transform`**：以代理式 AI 協助盤點、相依性分組與波次規劃，並支援 VMware、.NET 與**大型主機**工作負載的遷移及現代化。原本的 `Application Migration Service` 已更名為 **`AWS Transform MGN`**，複寫功能相同；考題或舊文件可能仍寫作 `AWS MGN`。
* **Strangler Fig（絞殺者模式）**：在舊系統前方放置 `API Gateway` 或 `ALB`，依路徑把功能**逐一**導向新的微服務，最後才停用舊系統。適合無法一次切換、又必須持續交付的單體應用。
* **反腐層（Anti-corruption Layer）**：新舊系統資料模型不同時，以轉接層隔離，避免舊模型滲入新服務。

---

## 4. 實務情境判斷題／常見陷阱

### 情境題 1：四大 DR 策略之 RTO/RPO 與待機成本權衡

**題幹**：
一間跨國 B2B 物流平台將核心訂單追蹤系統部署於單一 AWS 區域（`us-east-1`），採用 `ALB` + `Auto Scaling` (`EC2`) + `Amazon RDS for PostgreSQL`（Multi-AZ）。近期稽核與大型客戶合約新增要求：即使發生整個 AWS 區域級故障，系統也必須在 **RPO 不超過數分鐘、RTO 不超過 10 分鐘**內恢復全球訂單查詢與更新，同時管理層明確要求 **「盡可能壓低備援區域日常待機成本，避免為極少發生的區域故障維持雙倍全規模算力」**。此外，資料已透過 `AWS KMS` 加密。下列哪一組架構最符合所有商業與技術要求？

* **A.** 每日以 `AWS Backup` 將 RDS 快照與 AMI 複製至 `us-west-2`；災難時以 `CloudFormation` 建立完整環境並還原資料庫，再切換 `Route 53`。
* **B.** 在 `us-west-2` 維持 `RDS` 跨區讀取複本，並備妥 AMI 與啟動範本，但平時不啟動運算；故障時手動升主並拉起整個叢集，再切換 `Route 53`。
* **C.** 在兩個區域維持可承載全部峰值流量的運算叢集，資料庫改為雙區同時寫入，並以 `Route 53` 延遲路由分配全球流量。
* **D.** 在 `us-west-2` 維持 `RDS` 跨區讀取複本與縮小規模的應用堆疊，並備妥 KMS 金鑰；故障時自動升主、切換流量並擴展至全規模。

> **正解與解析：D**
> * **為何選 D**：題幹同時設下三個關鍵限制：「區域級故障」、「RPO 數分鐘／RTO 10 分鐘內」以及「壓低日常待機成本、不維持雙倍全規模算力」。`Warm Standby` 在備援區域保持資料即時／近即時複寫（達成低 RPO）並維持最小規模且運作中的應用堆疊（省去從零部署時間，可於數分鐘內透過 DNS 切換與 Auto Scaling 擴容達標低 RTO），同時補齊了區域性 `KMS` 金鑰與 `Service Quotas` 檢查，精準平衡成本與韌性。
> * **干擾選項排除**：
>   * **A 不適任**：屬 `Backup & Restore`，每日備份無法滿足「RPO 數分鐘」，災難後從零部署與還原資料庫通常需數小時，違反 RTO 10 分鐘限制。
>   * **B 不適任**：屬 `Pilot Light`（運算層平時關閉）；從零啟動整個運算叢集並完成健康檢查、預熱與升主切換，實務上 RTO 通常落在數十分鐘級距，難以穩定保證 10 分鐘內全面復原（且未處理 KMS 金鑰跨區域可用性）。
>   * **C 不適任**：`Multi-site Active/Active` 雖然 RPO/RTO 最短，但要求雙區常駐全規模算力，違背「壓低日常待機成本、避免雙倍全規模算力」的明確商業限制，且將單寫 `RDS` 強改雙寫大幅提高改造風險與維運複雜度。

---

### 情境題 2：緊迫機房退場期限下的 7Rs 與波次規劃（Wave Planning）

**題幹**：
某零售集團將於 **5 個月後**面臨地端資料中心租約到期，且違約金極高。CIO 指示架構團隊「必須準時退出機房，且長期目標是將企業應用全面現代化為雲端原生架構」。資產盤點後發現三類系統：
1. 12 套幾乎無外部相依性、低負載的內部測試與行政工具（其中 3 套近一年零存取）。
2. 1 套高耦合的核心 ERP 系統（前端網頁、排程與後端資料庫高度頻繁通訊）。
3. 1 套依法規契約規定短期內必須駐留於特定實體專機的客戶憑證管理設備（另有獨立小型託管機櫃可承載）。

請問最符合風險控制與時程限制的遷移策略為何？

* **A.** 依長期目標將所有系統重構為無伺服器架構後再遷移，並於租約到期前一個月一次完成切換，以避免先搬遷再改造的重複投入。
* **B.** 汰除零存取系統、保留憑證設備；其餘先 `Rehost`、日後再現代化，並以低耦合工具試點後，整組搬遷 ERP。
* **C.** 以 `AWS MGN` 複寫所有系統，包含零存取系統與憑證設備，並在同一週末完成切換，以減少規劃與管理不同波次的負擔。
* **D.** 先將 ERP 資料庫搬移至 AWS，前端與排程暫留地端三個月，待資料庫穩定後再分批搬遷，以降低單次切換風險。

> **正解與解析：B**
> * **為何選 B**：完美結合 7Rs 精準分類（`Retire` 消滅無效資產、`Retain` 遵守法規硬限制、兩階段 `Rehost → Modernize` 化解「5 個月硬期限 vs 長期現代化」衝突）與 `Wave Planning` 核心原則（`Wave 0` 基礎就緒 → `Wave 1` 先易後難試點驗證 → `Wave N` 將高耦合核心系統依相依性整包同波遷移並完成彩排）。
> * **干擾選項排除**：
>   * **A 不適任**：5 個月內全面重構核心系統並採用 Big Bang 切換，技術與時程風險極高，幾乎必然導致機房逾期違約。
>   * **C 不適任**：違規搬遷法規限制設備（忽略 `Retain`）、浪費工時遷移廢棄系統（忽略 `Retire`），且忽略波次驗證導致全站風險同時爆發。
>   * **D 不適任**：硬拆高耦合核心 ERP（前端與資料庫分離於地端與雲端），將產生嚴重的跨混合雲網路延遲與碎裂呼叫（Chattiness），直接拖垮 ERP 交易效能並提高故障面。

---

### 情境題 3：受限頻寬下的異質資料庫與超大容量檔案遷移工具選型

**題幹**：
一間製造業公司需要將地端資料中心的兩大資產遷至 AWS：
1. 約 **180 TB** 存放於 SMB 檔案伺服器的歷年 CAD 設計圖與品質影像（大部分為靜態歷史檔，但每日仍有少量新增檔案持續寫入），目標儲存為 `Amazon S3` 並供分析與 `FSx` 使用。
2. 一套關鍵 **Oracle** 資料庫，計畫遷移至 **`Amazon Aurora PostgreSQL`** 以降低長期授權成本，但業務僅允許最多 **2 小時**的資料庫切轉停機窗口。

該工廠對外網路可用頻寬有限，若純靠網路搬移 180 TB 資料將耗時數個月，嚴重超出現行專案排程。該公司是 `AWS Snowball Edge` 的既有客戶，仍可訂購裝置。下列哪一組工具鏈組合最為合適？

* **A.** 以 `AWS MGN` 將檔案伺服器與 Oracle 伺服器整機複寫至 `EC2`，利用持續區塊複寫縮短停機時間，並沿用現有資料庫引擎。
* **B.** 建立 `Site-to-Site VPN` 以提高傳輸速度，在 2 小時停機窗口內複製全部圖檔與 Oracle 原生備份檔，再匯入 Aurora。
* **C.** 以 `Transfer Family` 批次上傳 180 TB 檔案至 `S3`，並以 `DataSync` 將 Oracle 資料檔直接同步至 `Aurora PostgreSQL`。
* **D.** 以 `Snowball Edge` 搬運歷史檔案，並以 `DataSync` 追平增量；以 `SCT` 轉換結構，再以 `DMS` 完整載入並持續 CDC。

> **正解與解析：D**
> * **為何選 D**：精準運用了 **Seed + Delta** 與**異質資料庫遷移**雙重黃金模式：以 `Snowball Edge Storage Optimized` 克服受限頻寬下的 180 TB 歷史冷資料搬運，再由 `DataSync` 自動校驗並追平寄送期間的新增檔案；Oracle → `Aurora PostgreSQL` 屬跨引擎異質遷移，必須先由 `SCT` 轉換資料庫結構與程式邏輯，再交給 `DMS`（Full Load + CDC）將切換停機窗口壓縮至 2 小時內。
> * **干擾選項排除**：
>   * **A 不適任**：`MGN` 僅能原貌搬遷至 `EC2`（`Rehost`），既無法解決受限頻寬下 180 TB 的長時網路同步瓶頸，也無法達成「從 Oracle 轉移至 `Aurora PostgreSQL` 消除商業授權」的需求。
>   * **B 不適任**：`Site-to-Site VPN` 仍受限於工廠既有對外實體頻寬（無法憑空加速），且 Oracle 原生備份檔無法直接匯入 `Aurora PostgreSQL`；2 小時內搬完 180 TB 在此條件下完全不可行。
>   * **C 不適任**：`Transfer Family` 屬 SFTP/FTPS 等協定閘道，無助突破工廠物理頻寬限制；且 `DataSync` 是檔案／物件層同步工具，無法解析並轉換關聯式資料庫引擎的交易與 Schema。

---

### 情境題 4：勒索軟體防禦與跨區域災難復原之盲點辨識

**題幹**：
一間金融服務新創將客戶合約 PDF 存放於單一區域（`ap-northeast-1`）的 `Amazon S3` 儲存貯體，並已啟用 `S3 Versioning` 與跨區域複寫（`CRR`）至 `ap-southeast-1`。法遵團隊審核時指出：「若正式環境遭到惡意勒索軟體攻擊或最高權限管理員帳號誤遭盜用，攻擊者仍可能永久刪除物件版本，或將已加密之受損檔案覆寫並複寫至備援區域」。請問應如何補強才最符合高韌性最佳實踐？

* **A.** 將 `CRR` 改為雙向複寫，讓兩個區域都可讀寫；任一區域的檔案出現異常時，立即從另一個區域讀回原始版本。
* **B.** 每日將合約複製至同一帳戶的 `EC2` 磁碟，並每週建立 `EBS` 快照，另以 IAM 政策限制一般使用者刪除磁碟與快照。
* **C.** 以 `AWS Backup` 將備份複製至獨立帳戶與其他區域，啟用合規模式的 `Vault Lock`，並定期演練還原。
* **D.** 停用 `S3 Versioning` 以避免複寫受損版本，改由排程每小時將檔案複製至同一貯體的 `/backup/` 前綴。

> **正解與解析：C**
> * **為何選 C**：`S3 CRR` 本質是「複寫」，若缺乏不可變鎖定與帳戶隔離，攻擊者入侵正式帳戶後仍可破壞版本或觸發受損覆寫。結合**跨區域**（防區域災害）＋**跨帳戶隔離**（縮減爆炸半徑，連至 [第 1 章（上）：多帳戶治理](#/cloud/aws/sap-c03/ch01a-multi-account-governance)）＋**不可變鎖定（`Vault Lock` / `Object Lock` Compliance Mode）**，才能同時抵禦天災、邏輯誤刪與帳號盜用勒索。
> * **干擾選項排除**：
>   * **A 不適任**：雙向複寫只會把毀損或惡意覆寫更快擴散至兩個區域，無法提供時間點防篡改保護。
>   * **B 不適任**：仍位於「同一個遭入侵的帳戶」，且自行以 `EC2` 維護備份缺乏不可變保障並增加維運負擔。
>   * **D 不適任**：停用版本控制並放在同貯體前綴，遭勒索或刪除時將瞬間全數毀滅。

---

### 情境題 5：驗證並自動化跨區復原

**題幹**：
某訂票平台已在兩個區域部署 `Warm Standby`，資料庫也完成跨區複寫。去年演練時，工程師依照文件手動執行 40 個步驟，因順序錯誤而超出 RTO。管理層提出三項要求：（1）持續檢查架構是否仍符合 RTO／RPO 目標；（2）在受控範圍內驗證故障時的實際行為，異常時能自動中止；（3）依固定順序協調擴展運算、切換資料庫與轉移流量，並留下實際復原時間紀錄。請問哪一種組合最合適？

* **A.** 以 `AWS Resilience Hub` 評估目標、以 `AWS FIS` 搭配停止條件執行實驗，並以 `ARC` Region Switch 計畫協調跨區切換。
* **B.** 以 `AWS Trusted Advisor` 評估目標、以正式環境壓力測試取代故障注入，並以 `ARC` Zonal Shift 執行跨區切換。
* **C.** 以 `AWS Config` 評估 RTO、以 `AWS Backup` 還原測試取代故障實驗，並降低 `Route 53` TTL，以簡化並完成所有切換步驟。
* **D.** 將備援區升級為 `Multi-site Active/Active`，讓兩個區域同時承載正式流量，即可免除後續的評估、演練與切換流程。

> **正解與解析：A**
> * **為何選 A**：`Resilience Hub` 依韌性政策評估目標；`FIS` 的停止條件可限制實驗影響；Region Switch 以計畫編排多個步驟，並記錄實際復原時間，三者各自對應一項要求。
> * **干擾選項排除**：
>   * **B 不適任**：`Trusted Advisor` 不會依應用的 RTO／RPO 進行評估；Zonal Shift 只處理單一 AZ，不能跨區切換。
>   * **C 不適任**：`Config` 評估資源組態而非復原時間；還原測試只涵蓋備份；降低 TTL 無法擴展運算或切換資料庫。
>   * **D 不適任**：Active/Active 仍須評估與演練，且大幅增加成本與資料一致性的複雜度。

---

### 常見陷阱與題幹關鍵字判讀表

| 常見陷阱／關鍵字 | 正確判讀原則 |
| :--- | :--- |
| 「防範單一機房停電」vs「區域級災害」 | 前者選 `Multi-AZ`（高可用性）；後者必須跨 Region（DR 災難復原） |
| `Pilot Light` vs `Warm Standby` | 關鍵在備援區運算層是否「常駐開機」：`Pilot Light` 平時**關閉**；`Warm Standby` 平時**縮小比例運作** |
| 「複寫已完成，就不怕誤刪／勒索」 | **錯！** 複寫會忠實傳播誤刪與加密；防誤刪與勒索必須靠**不可變備份（Vault Lock / Object Lock）與跨帳戶隔離** |
| 「期限極短＋想現代化」 | 標準答案為**兩階段遷移**：先 `Rehost`（`MGN`）離場，穩定後再 `Replatform`／`Refactor` |
| 「Oracle／SQL Server 遷至 Aurora」 | 異質資料庫遷移，務必確認答案包含 **`SCT`（或 DMS Schema Conversion）＋ `DMS`（Full Load + CDC）** |
| 「大量歷史冷資料＋低頻寬＋持續寫入」 | 優先辨識 **Seed + Delta**（既有客戶用 `Snowball Edge`、新客戶評估 `Data Transfer Terminal` 離線載入＋`DataSync`／`DMS CDC` 追平） |
| `AWS MGN` vs `AWS DRS` | 退場上雲搬遷選 `MGN`；長期持續容錯移轉與 Failback 選 `DRS` |
| 頻寬計算陷阱（Mbps vs MB/s） | 題幹若給頻寬 `Mbps` 與資料量 `TB`，務必先將 `bits` 與 `Bytes` 單位換算一致再判斷是否會超時（不可直接相除） |
| 「評估是否達到 RTO／RPO」vs「實際驗證故障行為」 | 前者選 `Resilience Hub`；後者選 `FIS`（務必設定停止條件） |
| 「移開異常 AZ」vs「切換區域」 | 前者選 `ARC` Zonal Shift；後者選 `ARC` Routing Control 或 Region Switch |
| 「單體應用不能一次切換，要逐步拆分」 | **Strangler Fig**：以 `API Gateway`／`ALB` 依路徑逐步導流 |
| 「任何人（包含 Root）都不能刪除備份」 | 選 **Compliance** 模式；Governance 模式仍可由具權限者解除 |

---

## 5. 本章對應免費資源與實作連結

* **核心官方白皮書**：*Disaster Recovery of Workloads on AWS: Recovery in the Cloud*（精讀四大 DR 策略之架構定義、Active/Passive 與 Active/Active 資料層複寫設計、故障轉移與 Failback 流程）
* **官方遷移指引**：*AWS Prescriptive Guidance*（遷移專區：重點研讀 `Portfolio Assessment`、`7Rs` 決策樹與 `Wave Planning` 分群實務）
* **影音課程補強**：freeCodeCamp / ExamPro YouTube（Andrew Brown）：*SAP-C02 完整課程*（Migration & DR 章節，協助建立 `MGN`、`DMS`、`DataSync`、`Snow Family` 與 DR 策略基礎心智模型）

> **版本差異提醒**：此來源基於 SAP-C02，請搭配 [SAP-C02 與 SAP-C03 差異比較頁](https://docs.aws.amazon.com/aws-certification/latest/solutions-architect-professional-03/sap-03-comparison.html) 補強 SAP-C03 在跨區域韌性與現代化治理上的強化重點（包含與資料駐留、多區域後量子加密金鑰、現代化 Lakehouse 及 AI 工作負載韌性相關之跨領域整合要求）。

* **考綱與框架對照**：
  * [SAP-C03 官方考綱 (Exam Guide)](https://docs.aws.amazon.com/aws-certification/latest/solutions-architect-professional-03/solutions-architect-professional-03.html)（對照領域四 15% 之子項目描述）
  * [AWS Well-Architected Framework（繁體中文版）](https://docs.aws.amazon.com/zh_tw/wellarchitected/latest/framework/the-pillars-of-the-framework.html)（延伸對照 Reliability 支柱）

---

## 6. 自我檢核清單

- [ ] 我能明確區分 `Multi-AZ` 高可用性、`Multi-Region` 災難復原與不可變防勒索備份三者的不同保護對象。
- [ ] 我能完整說明 `Backup & Restore`、`Pilot Light`、`Warm Standby`、`Multi-site Active/Active` 在常態運算狀態、RPO/RTO 級距與成本上的差異。
- [ ] 我知道規劃跨區域 DR 時，除了資料庫複寫外還必須檢查 `KMS` 跨區域金鑰、`Service Quotas`、DNS TTL、IaC 版本同步與 Failback 逆向複寫機制。
- [ ] 我能逐一說出 **7Rs** 的適用條件，並知道遇到「機房退場硬期限＋長期現代化」時應採用兩階段遷移策略。
- [ ] 我掌握 `Portfolio Assessment` 與 `Wave Planning` 的三大核心：相依性分群、先易後難（Pilot Wave）、停機窗口與頻寬評估。
- [ ] 我能準確區分 `AWS MGN`、`AWS DRS`、`AWS DMS`（含 `SCT`）、`AWS DataSync` 與 `AWS Snow Family` 的選型邊界，以及何時採用 Seed + Delta 混合模式。
- [ ] 我能說明 `Resilience Hub`、`FIS` 與 `ARC`（Zonal Shift、Routing Control、Region Switch）各自負責評估、演練與切換的哪個環節。
- [ ] 我能選擇 `DLM` 或 `AWS Backup`、區分 Governance 與 Compliance 鎖定，並說明 Strangler Fig 與 `AWS Transform` 的適用情境。
- [ ] 我已練習並釐清本章 5 題情境判斷題與常見陷阱，並確認本章未越界展開 OS 底層調校或程式碼除錯細節。

---

> **導覽**：[第 4 章：GenAI 與 Agentic AI](#/cloud/aws/sap-c03/ch04-genai-agentic-ai) ｜ [SAP-C03 總覽](#/cloud/aws/sap-c03/overview) ｜ [第 6 章：營運卓越與可觀測性](#/cloud/aws/sap-c03/ch06-operational-excellence-observability)
