# 第 0 章：考綱對齊與基準線測試（第 1 週）

> **導覽**：[SAP-C03 總覽](#/cloud/aws/sap-c03/overview) ｜ [下一章：第 1 章（上）：多帳戶治理](#/cloud/aws/sap-c03/ch01a-multi-account-governance)

## 1. 本章學習目標

完成本章後，你將具備以下備考策略與架構判讀能力：

- 掌握 **SAP-C03** 正式考試規格、及格標準與五大測驗領域的配分權重，能依配分安排 12 週學習重心。
- 釐清 **SAP-C02**（已於 **2026-11-16** 退役）與 **SAP-C03**（自 **2026-11-17** 全面實施）之間的關鍵差異，知道哪些新主題必須透過官方文件與工作坊補強，避免只讀舊版教材造成盲點。
- 明確辨識 **In-Scope（必考架構設計範圍）** 與 **Out-of-Scope（四大不考禁區）**，把有限時間投資在真正計分的系統架構權衡。
- 內化 **AWS Well-Architected Framework** 六大支柱的設計權衡思維，特別強化營運卓越、安全性、可靠性與成本最佳化四大核心支柱。
- 建立長篇情境題的商業限制判讀框架，並完成官方免費 20 題摸底測驗，建立自己的弱點基準線。

---

## 2. 對應考綱領域與配分

本章為全教材的**總體導論與考綱對齊基準**，同時涵蓋 SAP-C03「考試規格與領域配分總覽」與「第 0 章：考綱對齊與基準線測試（第 1 週）」。本章不單獨隸屬某一測驗領域，而是橫跨並統整五大領域的配分比例、範圍邊界與作答原則。

### 2.1 SAP-C03 考試規格總覽

| 規格面向 | 官方基準說明 | 備考提醒 |
| :--- | :--- | :--- |
| **舊版退役日期** | **2026-11-16**（SAP-C02 退役） | 參考網路舊心得或舊課程時，務必留意版本差異 |
| **新版生效日期** | **2026-11-17**（SAP-C03 全面實施） | 本教材所有章節皆以 SAP-C03 官方考綱為主軸 |
| **考試時間與題數** | **180 分鐘／75 題**（**65 題計分、10 題不計分實驗題**） | 平均每題約 **2.4 分鐘**；長題幹耐力與刪去法為關鍵 |
| **及格標準** | 量表分數 100–1,000，達 **750 分**及格 | 非線性答對比例；切勿在單一實驗題耗時過久 |
| **報名費用** | **US$300** | 非英語母語者可依規則申請延長 **30 分鐘**作答時間 |
| **建議先備程度** | 具備 **SAA-C03** 同等雲端基礎與實務概念 | 本教材預設讀者已熟悉 VPC、EC2、S3、IAM、RDS 等基本概念 |

### 2.2 五大測驗領域配分與教材對應

下表依 [SAP-C03 官方考綱](https://docs.aws.amazon.com/aws-certification/latest/solutions-architect-professional-03/solutions-architect-professional-03.html) 的領域編號與配分編排，協助你建立「配分—章節」地圖：

| 領域編號與名稱 | 考試配分 | 本教材主要對應章節 |
| :--- | :--- | :--- |
| **領域一**：雲端原生架構設計與實作（Architecture Design and Implementation Built for the Cloud） | **25%** | [第 2 章：進階網路與混合雲](#/cloud/aws/sap-c03/ch02-networking-hybrid-connectivity)（基礎）、[第 3 章：雲端原生與資料湖倉](#/cloud/aws/sap-c03/ch03-cloud-native-lakehouse)、[第 4 章：GenAI 與 Agentic AI](#/cloud/aws/sap-c03/ch04-genai-agentic-ai) |
| **領域二**：安全、合規與治理（Security, Compliance, and Governance） | **25%** | [第 1 章（上）：多帳戶治理](#/cloud/aws/sap-c03/ch01a-multi-account-governance)、[第 1 章（下）：合規、資料駐留與 PQC](#/cloud/aws/sap-c03/ch01b-security-compliance-pqc)、[第 2 章：進階網路與混合雲](#/cloud/aws/sap-c03/ch02-networking-hybrid-connectivity)（網路安全） |
| **領域三**：成本最佳化架構設計（Cost-Optimized Architecture Design） | **15%** | [第 7 章：成本最佳化架構設計](#/cloud/aws/sap-c03/ch07-cost-optimization)、[第 4 章：GenAI 與 Agentic AI](#/cloud/aws/sap-c03/ch04-genai-agentic-ai)（推論與快取成本） |
| **領域四**：韌性、遷移與業務持續性（Resilience, Migration, and Business Continuity） | **15%** | [第 5 章：韌性、DR 與遷移](#/cloud/aws/sap-c03/ch05-resilience-dr-migration) |
| **領域五**：營運卓越與自動化（Operational Excellence and Automation） | **20%** | [第 6 章：營運卓越與可觀測性](#/cloud/aws/sap-c03/ch06-operational-excellence-observability)、[第 4 章：GenAI 與 Agentic AI](#/cloud/aws/sap-c03/ch04-genai-agentic-ai)（Token 監控與護欄營運） |
| **全領域整合與實作管理** | 跨領域支援 | [第 8 章：考前衝刺與弱點補強](#/cloud/aws/sap-c03/ch08-exam-sprint-review)、[附錄 A：實作環境與 12 週時程](#/cloud/aws/sap-c03/appx-a-sandbox-and-study-plan) |

> **配分觀察**：領域一（25%）與領域二（25%）合計即佔 **50%**，加上領域五（20%）已達 **70%**。備考前期務必把多帳戶治理、網路邊界、雲端原生架構、GenAI 企業整合與現代化資料湖倉基礎打穩。

### 2.3 In-Scope 與 Out-of-Scope 明確界線

SAP-C03 聚焦於**解決方案架構師層級的系統設計、整合與權衡決策**。下表列出明確的範圍界線，閱讀全教材與外部資料時，請主動排除四大不考禁區，切勿離題投入過深技術細節：

| 範圍分類 | 涵蓋或排除之主題 | 架構師備考策略 |
| :--- | :--- | :--- |
| **In-Scope（核心必考）** | 跨帳戶治理、安全與合規、混合雲網路路由、雲端原生微服務與事件驅動、Lakehouse 資料架構、GenAI 與 Agentic AI 企業整合與成本治理、IaC 自動化與低成本可觀測性、FinOps 成本最佳化、DR 韌性與大規模遷移波次規劃 | 熟悉服務定位、整合邊界、硬性限制與成本／維運／韌性權衡 |
| **Out-of-Scope 禁區 1** | **作業系統（OS）底層參數調校**（例如核心參數微調、驅動程式排障） | 僅辨識「非架構師職責」，不背誦 OS 指令或核心參數 |
| **Out-of-Scope 禁區 2** | **AI/ML 模型訓練、演算法實作與權重微調**（Pre-training / Fine-tuning） | 考試聚焦企業級整合（RAG、Guardrails、AgentCore）與推論成本治理，不考模型訓練 |
| **Out-of-Scope 禁區 3** | **資安事件數位鑑識**（Forensics 採證流程、記憶體傾印分析） | 考試聚焦預防、偵測、合規稽核與威脅建模，不考鑑識採證手法 |
| **Out-of-Scope 禁區 4** | **應用程式原始碼層級除錯與程式語言文法教學** | 理解 API 串接、部署與分散式追蹤架構概念即可，不研究語法細節 |

---

## 3. 核心架構觀念與決策對照表

### 3.1 SAP-C02 vs SAP-C03 差異總覽表

SAP-C03 並未推翻多帳戶治理、VPC 混合雲網路、無伺服器解耦與災難復原等經典基礎，而是反映現代企業上雲的新痛點：**生成式與代理式 AI 落地、後量子密碼遷移風險、資料湖倉協作隱私、法規資料駐留，以及可觀測性帳單失控**。下表整理關鍵差異與本教材補強位置：

| 比較面向 | SAP-C02 舊版重心 | SAP-C03 新版新增或強化重點 | 本教材補強章節 |
| :--- | :--- | :--- | :--- |
| **AI 與 Agentic AI 整合** | 偏重傳統受管 AI 服務與基礎架構串接 | **新增核心**：`Amazon Bedrock` 與 `SageMaker AI` 選型、RAG 與 Guardrails 安全護欄、`Bedrock AgentCore` 串接內部 API、**Token 監控**、Prompt Caching、Batch Inference 與模型分層路由 | [第 4 章：GenAI 與 Agentic AI](#/cloud/aws/sap-c03/ch04-genai-agentic-ai) |
| **後量子密碼學（PQC）** | 著重傳統 KMS 金鑰管理、輪替與加密策略 | **新增重點**：`AWS KMS` 支援之後量子密碼學 **`ML-DSA`** 與 **`ML-KEM`** 概念與適用場景，因應長期機密資料的密碼學演進風險 | [第 1 章（下）：合規、資料駐留與 PQC](#/cloud/aws/sap-c03/ch01b-security-compliance-pqc) |
| **現代化資料湖倉（Lakehouse）** | 著重傳統資料湖儲存、ETL 與查詢服務組合 | **新增重點**：`AWS Lake Formation` 細粒度權限控管、`Apache Iceberg` 開放表格格式、`AWS Clean Rooms` 隱私保護資料協作 | [第 3 章：雲端原生與資料湖倉](#/cloud/aws/sap-c03/ch03-cloud-native-lakehouse) |
| **資料駐留與合規佐證** | 聚焦多帳戶 SCP、Security Hub 與 Config 稽核 | **強化重點**：結合區域限制、跨區複寫控管與 **`AWS Artifact`** 取得合規報告與協定佐證，滿足**資料駐留（Data Residency）** 需求 | [第 1 章（下）：合規、資料駐留與 PQC](#/cloud/aws/sap-c03/ch01b-security-compliance-pqc) |
| **威脅建模（Threat Modeling）** | 偏重控制措施選型與事後合規偵測 | **新增重點**：在架構設計早期辨識信任邊界、攻擊面與風險緩解機制，落實主動式安全設計（不考數位鑑識） | [第 1 章（下）：合規、資料駐留與 PQC](#/cloud/aws/sap-c03/ch01b-security-compliance-pqc) |
| **低成本可觀測性** | 著重收集 CloudWatch Logs、指標與 X-Ray 追蹤 | **強化重點**：在確保可視性前提下控制觀測成本（`CloudWatch` 日誌分層與保留生命週期、指標與追蹤成本最佳化、`Amazon Managed Service for Prometheus`） | [第 6 章：營運卓越與可觀測性](#/cloud/aws/sap-c03/ch06-operational-excellence-observability) |
| **資源端護欄與零信任身分** | 以 SCP、IAM 角色與聯合登入為主 | **考綱涵蓋**：`RCP`、資料邊界、`Verified Access`、`IAM Roles Anywhere`、`EKS Pod Identity` 與 `Security Lake` | [ch01a](#/cloud/aws/sap-c03/ch01a-multi-account-governance)、[ch01b](#/cloud/aws/sap-c03/ch01b-security-compliance-pqc) |
| **服務網路與現代化運算** | 以 Transit Gateway、PrivateLink 與基本容器選型為主 | **考綱涵蓋**：`VPC Lattice`、`Cloud WAN`、`ECS Service Connect`、`Lambda` Durable Functions 與多租戶隔離 | [ch02](#/cloud/aws/sap-c03/ch02-networking-hybrid-connectivity)、[ch03](#/cloud/aws/sap-c03/ch03-cloud-native-lakehouse) |
| **韌性驗證與自動化維運** | 以 DR 策略與部署回滾為主 | **考綱涵蓋**：`Resilience Hub`、`FIS`、`ARC`、`CloudFormation Hooks`、`Application Signals` 與斷路器模式 | [ch05](#/cloud/aws/sap-c03/ch05-resilience-dr-migration)、[ch06](#/cloud/aws/sap-c03/ch06-operational-excellence-observability) |
| **多帳戶、網路、DR 與 FinOps 基礎** | 完整涵蓋 Organizations、TGW、DR 四策略、CloudFormation 與成本工具 | 保留經典架構核心，並與 AI 成本治理、資料駐留及低成本觀測需求交叉整合 | [ch01a](#/cloud/aws/sap-c03/ch01a-multi-account-governance)、[ch02](#/cloud/aws/sap-c03/ch02-networking-hybrid-connectivity)、[ch05](#/cloud/aws/sap-c03/ch05-resilience-dr-migration)、[ch07](#/cloud/aws/sap-c03/ch07-cost-optimization) |

> **如何善用免費 SAP-C02 資源**：網路上仍以基於 SAP-C02 的免費資源最為完整（例如本教材後續章節引用的 *freeCodeCamp / ExamPro* `SAP-C02` 課程、`BrainyBee Learn (SAP-C02)`、`Sector201 (SAP-C02)` 與 `adavoudi.info/aws-sap`）。它們非常適合用來鞏固多帳戶、網路與 DR 基礎，但絕不可當成唯一教材。

> **版本差異提醒**：上述舊版免費來源皆基於 SAP-C02，請務必搭配 [SAP-C02 與 SAP-C03 差異比較頁](https://docs.aws.amazon.com/aws-certification/latest/solutions-architect-professional-03/sap-03-comparison.html) 補強 AI／`AgentCore`／Token 監控、`AWS KMS` 後量子密碼學（`ML-DSA`／`ML-KEM`）、Lakehouse（`Lake Formation`／`Apache Iceberg`／`AWS Clean Rooms`）、`AWS Artifact` 資料駐留、威脅建模與低成本可觀測性。

### 3.2 AWS Well-Architected Framework 六大支柱架構權衡表

SAP-C03 的難題往往不是「哪個方案能動」，而是「四個選項技術上都能動，哪一個在題幹限制下取得**最佳支柱平衡**」。本節引用 [AWS Well-Architected Framework（繁體中文版）](https://docs.aws.amazon.com/zh_tw/wellarchitected/latest/framework/the-pillars-of-the-framework.html) 整理六大支柱；原大綱特別提醒優先精熟標註 **★** 的四大核心支柱：

| 支柱名稱 | 核心設計精神 | 常見架構權衡（Trade-offs） | 主要對應領域與章節 |
| :--- | :--- | :--- | :--- |
| **★ 營運卓越（Operational Excellence）** | 基礎設施即程式碼（IaC）、自動化部署與回滾、從失敗中持續學習、以最少人工負擔維運系統 | 導入自動化 IaC 與 CI/CD 初期建置門檻較高，但可顯著降低人為誤動作與長期維運人力成本 | 領域五（20%）；[ch06](#/cloud/aws/sap-c03/ch06-operational-excellence-observability) |
| **★ 安全性（Security）** | 零信任與最小權限、多帳戶隔離、全層級防護（傳輸中與靜態加密）、可稽核與威脅建模 | 安全控制越嚴格（如集中式檢測防火牆、PrivateLink、KMS 細粒度授權），架構複雜度與資料處理／網路成本可能同步上升 | 領域二（25%）；[ch01a](#/cloud/aws/sap-c03/ch01a-multi-account-governance)、[ch01b](#/cloud/aws/sap-c03/ch01b-security-compliance-pqc) |
| **★ 可靠性（Reliability）** | 預先設計故障隔離與自動復原、多可用區／多區域冗餘、明確定義 RTO 與 RPO | 追求極短 RTO/RPO（例如 Multi-site Active/Active）會大幅推升跨區運算、資料庫與流量成本；須依商業容忍度選型 | 領域四（15%）；[ch05](#/cloud/aws/sap-c03/ch05-resilience-dr-migration)、[ch02](#/cloud/aws/sap-c03/ch02-networking-hybrid-connectivity) |
| **★ 成本最佳化（Cost Optimization）** | 避免非必要支出、善用受管與按用量計費模型、將財務營運（FinOps）融入架構決策 | 極致壓低成本（例如 Backup & Restore、Spot 執行個體或批次推論）可能犧牲即時性、復原速度或彈性，需確認是否違反硬性 SLA | 領域三（15%）；[ch07](#/cloud/aws/sap-c03/ch07-cost-optimization)、[ch04](#/cloud/aws/sap-c03/ch04-genai-agentic-ai) |
| **效能效率（Performance Efficiency）** | 依負載特徵選擇合適的運算、儲存與資料庫，持續量測延遲與吞吐量並隨新服務演進 | 為極端尖峰保留過多常駐資源會違反成本最佳化；優先考慮彈性擴展、快取與分層路由 | 領域一（25%）；[ch03](#/cloud/aws/sap-c03/ch03-cloud-native-lakehouse)、[ch02](#/cloud/aws/sap-c03/ch02-networking-hybrid-connectivity) |
| **永續性（Sustainability）** | 最小化雲端工作負載的環境影響，提高資源使用率並移除閒置資產 | 與成本最佳化高度同向：消除閒置執行個體、採用無伺服器與資料分層生命週期，可同時省錢與減碳 | 跨領域補強；[ch03](#/cloud/aws/sap-c03/ch03-cloud-native-lakehouse)、[ch07](#/cloud/aws/sap-c03/ch07-cost-optimization) |

> **考場口訣**：若題幹要求「最低成本」，先砍掉無必要的常駐冗餘與自建元件，但**絕不能**為了省錢違反題幹中的合規、資料駐留或 RTO/RPO 硬性條件！

### 3.3 長題幹商業限制判讀框架

SAP-C03 的題幹通常長達 6–12 行，閱讀時建議採用「**四步掃描法**」，避免被冗長背景描述牽著走：

1. **抓商業目標（Goal）**：這題到底要解決什麼問題？（遷移、合規、降低成本、導入 AI 助理、跨公司資料協作？）
2. **圈硬性限制（Hard Constraints）**：哪些條件是「**必須滿足、不可妥協**」的？（例如資料駐留特定區域、零停機、不可更改地端應用程式、RPO 小於 15 分鐘、禁止資料經由公網。）只要選項違反任一條硬性限制，直接刪除。
3. **鎖定最佳化關鍵字（Optimization Target）**：最後一句問的是 *MOST cost-effective*（最低成本）、*LEAST operational overhead*（最低維運負擔）、*HIGHEST availability*（最高可用性），還是 *FASTEST to implement*（最快上線）？這個詞決定「剩下兩個都合法的選項」該選誰。
4. **檢查現有環境前提（Existing Footprint）**：企業是否已經採用 `AWS Organizations`、`Direct Connect`、`CloudFormation` 或 `Amazon Bedrock`？通常優先沿用既有投資並以原生受管服務擴充。

| 題幹常見關鍵字 | 優先傾向的架構方向 | 常見淘汰對象（非最佳解） |
| :--- | :--- | :--- |
| **Least operational overhead**（最低維運負擔） | AWS 原生受管服務、無伺服器、集中式治理防護欄 | 在 EC2 上自建代理、自管資料庫叢集、自行撰寫排程腳本 |
| **Lowest cost / MOST cost-effective**（最低成本） | 按用量計費、Batch Inference、Prompt Caching、生命週期分層、符合 SLA 的最輕量 DR | 過度設計的 Multi-site Active/Active、未設限制的高規格常駐叢集 |
| **Strict compliance / Data residency**（嚴格合規／駐留） | 多帳戶隔離、SCP 區域限制、稽核報告佐證、加密與私有連線 | 只依賴人工流程規範、允許跨區備援至未核准區域 |
| **Zero downtime / Minimal disruption**（零停機／最低中斷） | 藍綠／金絲雀部署、持續資料複寫切換、無縫網路容錯移轉 | 需要長時間停機維護視窗的一次性搬遷或覆寫更新 |

（完整的考前 180 分鐘配速與長題幹關鍵字總複習矩陣，將於 [第 8 章：考前衝刺與弱點補強](#/cloud/aws/sap-c03/ch08-exam-sprint-review) 深入演練。）

### 3.4 第 1 週基準線測試執行流程

先測驗、再精讀，能讓你立刻看見自己停留在 SAA-C03 思維的盲點。建議按以下流程度過第 1 週：

```mermaid
flowchart LR
    A["閱讀官方 Exam Guide (掌握五大領域)"] --> B["閱讀 SAP-C02 vs C03 差異頁 (標記新增主題)"]
    B --> C["完成 Skill Builder 1 小時導覽 (Exam Prep Overview)"]
    C --> D["作答官方免費 20 題摸底測驗 (不查資料計時)"]
    D --> E["整理錯題所屬領域 (建立弱點基準線)"]
    E --> F["進入第 1 至第 8 章 (依配分與弱點分配時間)"]
```

* **不要在意第一次摸底分數高低**：這 20 題的目的不是檢驗你「現在能不能及格」，而是幫你校準 SAP-C03 的題幹長度、敘事口吻以及選項的干擾方式。
* **建立錯題標籤**：記錄每題答錯原因是「沒看懂商業限制」、「不熟新考點（例如 AgentCore / Iceberg / PQC）」、「混淆兩個相似服務」，還是「閱讀太慢來不及刪去」。

---

## 4. 實務情境判斷題／常見陷阱

### 情境題 1：辨識 SAP-C03 考綱邊界與架構決策焦點

> 一家跨國金融科技公司準備導入生成式 AI 客服助理，計畫使用企業內部產品知識庫回答客戶問題。技術團隊同時提出四項工作提案，主管希望解決方案架構師優先鎖定**雲端解決方案架構設計階段**最關鍵且屬於企業級系統整合的決策。請問下列哪一項做法最符合 SAP-C03 架構師的核心職責與設計原則？
>
> - A. 撰寫訓練腳本並調整模型權重，以企業內部客服紀錄從頭訓練專屬語言模型，提升回答流暢度與用語一致性。
> - B. 調校 API 伺服器的 Linux 核心排程與記憶體參數以降低回應延遲，並編寫記憶體傾印分析手冊，供資安團隊在未來發生事件時採證與還原攻擊過程使用。
> - C. 以 `Amazon Bedrock` 搭配 RAG 串接知識庫，以 Guardrails 控管輸出，並以快取與 Token 監控管理成本。
> - D. 逐行審查客服網頁的條件判斷邏輯，重寫例外處理函式並消除語法警告，確保前端能正確顯示模型的回答。

**正確答案：C**

* **解析**：
  * **為何正確**：SAP-C03（以及企業級解決方案架構師的真實職責）聚焦於雲端服務整合、安全性邊界（Guardrails）、成本治理（Prompt Caching 與 Token 監控）與資料架構（RAG）。選項 C 完全命中 SAP-C03 新增核心範圍（詳見 [第 4 章](#/cloud/aws/sap-c03/ch04-genai-agentic-ai)）。
  * **干擾選項淘汰**：
    * **A**：屬於「AI/ML 模型訓練與權重微調」（Out-of-Scope 禁區 2），不僅偏離架構整合重點，從頭訓練模型也大幅增加維運與成本。
    * **B**：同時踩到「OS 底層參數調校」（禁區 1）與「資安事件數位鑑識採證」（禁區 3），均不屬架構師核心考點。
    * **D**：屬於「應用程式原始碼除錯與語法教學」（禁區 4）。

### 情境題 2：Well-Architected 六大支柱之商業限制權衡

> 一家醫療 SaaS 供應商為歐洲與亞太客戶提供病歷查詢平台。法務規定「客戶病歷資料絕對不可離開所屬指定 AWS 區域」，同時營運團隊只有 3 名雲端工程師，主管要求「**最低維運負擔（Least operational overhead）**」且「**在合規前提下兼顧成本最佳化**」。面對下列架構方向，架構師應優先選擇哪一個？
>
> - A. 以多帳戶與區域限制確保病歷不離開核准區域，優先採用受管服務，並依實際 SLA 決定備援等級與資源規格。
> - B. 在單一歐洲區域以 EC2 自建高可用資料庫，集中存放歐洲與亞太客戶的病歷，以降低授權與跨區維運成本。
> - C. 部署跨洲 Multi-site Active/Active 資料庫，將完整病歷同步複寫至美國、歐洲與亞太，讓任一區域故障時仍可服務。
> - D. 各區域獨立部署受管服務，但停用集中式日誌與稽核以節省費用，改由工程師每月登入各系統人工檢查存取紀錄。

**正確答案：A**

* **解析**：
  * **為何正確**：選項 A 同時滿足**硬性限制**（資料駐留核准區域，不違反法規），並對齊最佳化目標（受管服務＝最低維運負擔；依實際 SLA 決定備援等級與資源分層＝在合規前提下最佳化成本）。
  * **干擾選項淘汰**：
    * **B** 與 **C**：兩者都直接違反題幹的**硬性限制**（資料不可離開所屬區域）——選項 B 把跨洲際客戶資料集中單一區域，選項 C 把病歷同步複寫至所有區域。只要違反硬性限制，無論成本多低或可靠性多高都必須立即淘汰。
    * **D**：為了極端壓低成本而犧牲安全性支柱與合規稽核能力，同時把人工登入檢查變成極高維運負擔，違反兩大核心條件。

### 情境題 3：長題幹版本差異與新增服務領域辨識

> 一家零售企業欲與外部合作夥伴共同分析雙方去識別化的消費趨勢，但法務嚴格禁止兩邊交換或匯出彼此的原始客戶明細資料。團隊同時打算以可長期演進、支援交易一致性與細粒度存取控制的開放資料格式來管理雲端資料湖。下列哪一組架構概念最符合 SAP-C03 的設計方向？
>
> - A. 雙方將原始明細上傳至共用的 `S3` 貯體並啟用加密與版本控制，以同一組 IAM 使用者帳號存取，再由 `Athena` 合併查詢並產出報表。
> - B. 將雙方資料複製到單一共用的 RDS 資料庫，以 SQL 執行聯合查詢，並開放合作夥伴管理員權限以加快上線。
> - C. 雙方各自在 EC2 維護分析資料庫，每晚以電子郵件交換加密壓縮檔並人工匯入，再各自產出報表進行比對。
> - D. 以 `Lake Formation` 與 `Apache Iceberg` 管理資料湖，並以 `AWS Clean Rooms` 進行聯合分析。

**正確答案：D**

* **解析**：
  * **為何正確**：`AWS Lake Formation`、`Apache Iceberg` 與 `AWS Clean Rooms` 正是 SAP-C03 針對領域一（25%）強化的現代化 Lakehouse 核心能力，專門解決開放表格治理、細粒度權限與跨組織隱私協作（詳見 [第 3 章](#/cloud/aws/sap-c03/ch03-cloud-native-lakehouse)）。
  * **干擾選項淘汰**：
    * **A** 與 **B**：違反最小權限與資料隱私要求（共用帳號、開放管理員權限），且集中或複製原始資料違反法務限制。
    * **C**：人工寄送檔案維運負擔高、缺乏稽核軌跡，且仍外洩原始明細資料。

### 常見陷阱與關鍵字判讀

| 常見備考／讀題陷阱 | 為什麼容易失分 | 正確應對方式 |
| :--- | :--- | :--- |
| **直接從選項開始看，沒圈硬性限制** | 長題幹把關鍵限制藏在中間（如資料駐留、不可改程式），容易被看似「技術最炫」的選項吸引 | 先讀最後一句問題目標，再回頭圈出 `MUST` / `cannot` / 區域與合規限制 |
| **把「高可靠性」當成無腦標準答案** | 若題幹只要求 RPO 數小時且預算有限，硬選 Active/Active 會因不符合成本最佳化而答錯 | 對照 Well-Architected 六大支柱權衡表，選「剛好達標且最符目標」的方案 |
| **只讀 SAP-C02 舊資料，跳過官方差異頁** | 漏掉 GenAI / `AgentCore` / Token 監控、`ML-DSA` / `ML-KEM`、Lakehouse、`AWS Artifact` 與低成本可觀測性 | 每次使用舊版資源後，回頭核對 SAP-C02 與 SAP-C03 差異比較頁 |
| **在 10 題不計分實驗題卡關太久** | 考生無法分辨哪 10 題是實驗題，若遇冷門題目猶豫 8 分鐘，將壓縮後續計分題時間 | 單題超過約 2.5 分鐘就先標記、挑最合理選項往下一題推進，最後有時間再回看 |

---

## 5. 本章對應免費資源與實作連結

本章整理自 [SAP-C03 總覽與章節導覽](#/cloud/aws/sap-c03/overview) 收錄的官方免費資源，無須額外付費，也不會產生雲端資源費用：

* **官方考綱**：[SAP-C03 官方考綱 (Exam Guide)](https://docs.aws.amazon.com/aws-certification/latest/solutions-architect-professional-03/solutions-architect-professional-03.html) — 核對五大領域細項、目標服務與 In-Scope／Out-of-Scope 定義。
* **版本差異比較**：[SAP-C02 與 SAP-C03 差異比較頁](https://docs.aws.amazon.com/aws-certification/latest/solutions-architect-professional-03/sap-03-comparison.html) — 逐項標記需額外補強的新考點。
* **架構權衡核心**：[AWS Well-Architected Framework（繁體中文版）](https://docs.aws.amazon.com/zh_tw/wellarchitected/latest/framework/the-pillars-of-the-framework.html) — 優先精讀營運卓越、安全性、可靠性與成本最佳化四大支柱。
* **AWS Skill Builder（官方免費課程與題組）**：
  * *Exam Prep Overview: SAP-C03*（免費 1 小時導覽）— 快速掌握考試題型與官方建議準備路線。
  * *Official Practice Question Set: SAP-C03*（免費 20 題摸底測驗）— 第 1 週務必計時完成，建立初始強弱項基準線。
* **延伸對照**：完成本章後，若想先規劃沙盒帳戶與 12 週進度，可搭配閱讀 [附錄 A：實作環境與 12 週時程](#/cloud/aws/sap-c03/appx-a-sandbox-and-study-plan)。

---

## 6. 自我檢核清單

完成本章與第 1 週任務前，請逐項勾選確認：

- [ ] 我已清楚掌握 SAP-C03 考試規格（**180 分鐘／75 題**、65 計分 + 10 實驗、750 分及格、US$300、非英語母語者可申請延長 30 分鐘）。
- [ ] 我能說出五大測驗領域的正確配分（領域一 25%、領域二 25%、領域三 15%、領域四 15%、領域五 20%）與對應的本教材章節。
- [ ] 我已讀完官方 SAP-C03 考綱與 SAP-C02／SAP-C03 差異比較頁，能列舉至少 5 項新版新增或強化主題。
- [ ] 我能明確區分四大 Out-of-Scope 禁區（OS 底層調校、模型訓練微調、資安數位鑑識、原始碼除錯），避免備考離題。
- [ ] 我能運用 Well-Architected 六大支柱與「四步掃描法」分析長題幹中的硬性限制與最佳化關鍵字。
- [ ] 我已完成 AWS Skill Builder 的 *Exam Prep Overview: SAP-C03* 與免費 20 題摸底測驗，並記錄了初步弱點領域。

---

> **導覽**：[SAP-C03 總覽](#/cloud/aws/sap-c03/overview) ｜ [下一章：第 1 章（上）：多帳戶治理](#/cloud/aws/sap-c03/ch01a-multi-account-governance)
