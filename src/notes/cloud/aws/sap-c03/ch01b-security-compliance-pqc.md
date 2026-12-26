# 第 1 章（下）：集中合規稽核、資料駐留、威脅建模與後量子密碼學

> **導覽**：[第 1 章（上）：多帳戶治理](#/cloud/aws/sap-c03/ch01a-multi-account-governance) ｜ [SAP-C03 總覽](#/cloud/aws/sap-c03/overview) ｜ [第 2 章：進階網路與混合雲](#/cloud/aws/sap-c03/ch02-networking-hybrid-connectivity)

## 1. 本章學習目標

完成本章後，你應能以企業解決方案架構師的視角，做出以下核心安全與合規決策：

* **區分多帳戶集中合規工具鏈的職責**：能準確說明 `AWS Security Hub`、`AWS Config` 與 `AWS Artifact` 在持續稽核、自動補救與法規佐證中的分工，並與 [第 1 章（上）：多帳戶治理](#/cloud/aws/sap-c03/ch01a-multi-account-governance) 的預防性治理（`Organizations`、`SCP`、`Control Tower` 防護欄）串聯成完整防線。
* **設計可稽核的資料駐留（Data Residency）架構**：結合 Region 選型、跨區域複寫限制、預防性控制與稽核證據，滿足嚴格的法規與合約地域要求。
* **制定資料加密與金鑰生命週期策略**：掌握傳輸中與靜態加密、信封加密（Envelope Encryption）、`AWS KMS`（Key Policy、Grants、Rotation、Multi-Region Keys）與 `AWS CloudHSM` 的架構選型界線。
* **正確選型機密與組態管理服務**：熟記 **`AWS Secrets Manager` vs `AWS Systems Manager Parameter Store`** 主比較表（全教材單一事實來源 SSOT），依據輪替需求、跨帳戶共用與成本權衡做出最佳判斷。
* **掌握 SAP-C03 新增重點 — AWS KMS 後量子密碼學（PQC）**：理解量子運算對傳統非對稱演算法帶來的「先收集、後解密（Harvest Now, Decrypt Later）」風險，辨識 `ML-DSA` 與 `ML-KEM` 的定位、差異與企業適用場景。
* **運用架構層級威脅建模（Threat Modeling）**：在系統設計階段識別信任邊界、攻擊面與風險緩解控制措施，並清楚區分事前架構防護與不考範圍（如事後數位鑑識）。
* **選擇應用程式與工作負載身分**：依對象選用 `Cognito`、`Verified Access`、`IAM Roles Anywhere` 與 `EKS Pod Identity`，並以 `Security Lake`、`Inspector` 建立集中日誌與弱點修補流程。

---

## 2. 對應考綱領域與配分

* **考試版本基準**：SAP-C02 已於 **2026-11-16** 退役，SAP-C03 自 **2026-11-17** 全面實施（考試 **180 分鐘／75 題**，含 **65 題計分題、10 題不計分實驗題**；量表分數 100–1,000，達 **750 分**及格；報名費 **US$300**，非英語母語者可依規則申請延長 30 分鐘）。
* **對應領域**：依 [SAP-C03 官方考綱](https://docs.aws.amazon.com/aws-certification/latest/solutions-architect-professional-03/solutions-architect-professional-03.html) 編號，本章直接對應 **領域二：安全、合規與治理（Security, Compliance, and Governance）— 25%**。
* **跨章互斥邊界**：
  * **已由第 1 章（上）涵蓋、本章不重複教學**：`AWS Organizations`、OU 階層設計、Security / Log Archive 專用帳戶規劃、`SCP`、`IAM Identity Center`、Permission Boundaries、跨帳戶角色與策略評估邏輯、`AWS Control Tower` 自動化防護欄（Guardrails）。如需複習上述基礎，請前往 [第 1 章（上）：多帳戶治理](#/cloud/aws/sap-c03/ch01a-multi-account-governance)。
  * **本章主責範圍（SSOT）**：集中合規稽核（`Security Hub`、`AWS Config`、`AWS Artifact`）、資料駐留管控、加密與 `AWS KMS` / `CloudHSM` 策略、**`Secrets Manager` vs `Parameter Store` 主比較表**、**`AWS KMS` 後量子密碼學（`ML-DSA` / `ML-KEM`）**、**威脅建模（Threat Modeling）**。
  * **關聯支柱**：對應 [AWS Well-Architected Framework（繁體中文版）](https://docs.aws.amazon.com/zh_tw/wellarchitected/latest/framework/the-pillars-of-the-framework.html) 之「安全（Security）」支柱，並與「營運卓越（Operational Excellence）」及「成本最佳化（Cost Optimization）」支柱交會。

| 範圍判定 | 本章涵蓋／排除項目 | 說明 |
| :--- | :--- | :--- |
| **In-Scope（必考重點）** | 集中安全態勢與合規稽核、資料駐留設計、KMS / CloudHSM 選型、Secrets 管理、KMS 後量子演算法選型、架構層級威脅建模 | 聚焦跨帳戶、自動化、最小維運負擔、合規佐證與風險緩解架構決策 |
| **Out-of-Scope（明確不考）** | 資安事件數位鑑識（Forensics 採證流程、記憶體傾印分析）、作業系統底層安全參數調校、應用程式原始碼層級除錯、AI/ML 模型訓練與微調 | 本章僅於威脅建模節次界定邊界，不展開上述四大禁區之技術教學 |

---

## 3. 核心架構觀念與決策對照表

### 3.1 集中合規稽核三支柱：Security Hub、AWS Config 與 AWS Artifact

在企業多帳戶環境中，僅依賴預防性控制（如 [第 1 章（上）](#/cloud/aws/sap-c03/ch01a-multi-account-governance) 的 `SCP` 與 `Control Tower` 防護欄）仍不足以應對組態漂移與外部法規稽核。架構師必須將**偵測性評估、集中告警彙整與稽核佐證報告**整合成閉環治理：

```mermaid
flowchart LR
    subgraph Members["成員帳戶（生產 / 開發 / 共享服務）"]
        CFG1["AWS Config（資源組態與合規評估）"]
        GD1["安全偵測來源（如 GuardDuty / Inspector / Macie）"]
    end

    subgraph SecurityAcct["Security / Audit 專用帳戶（委派管理員）"]
        CFGAGG["Config Aggregator（跨帳戶 / 跨區域合規視圖）"]
        SH["AWS Security Hub（安全態勢聚合與標準比對）"]
        REM["自動化補救（EventBridge + Systems Manager / Lambda）"]
    end

    subgraph AuditLayer["外部法規與稽核佐證"]
        ART["AWS Artifact（隨選報告與法規協定）"]
        AUD["法遵團隊 / 外部稽核人員"]
    end

    CFG1 -->|"組態快照與合規結果"| CFGAGG
    CFG1 -->|"控制項結果"| SH
    GD1 -->|"安全發現（Findings）"| SH
    SH -->|"高風險告警事件"| REM
    CFGAGG -->|"稽核報表與漂移追蹤"| AUD
    SH -->|"統一安全態勢儀表板"| AUD
    ART -->|"AWS 底層基礎設施合規報告"| AUD
```

| 比較維度 | `AWS Security Hub` | `AWS Config` | `AWS Artifact` |
| :--- | :--- | :--- | :--- |
| **核心定位** | **集中安全態勢管理（CSPM）與發現聚合中心** | **持續組態紀錄、合規規則評估與自動補救引擎** | **隨選合規報告下載與 AWS 法規協定管理入口** |
| **責任共擔視角** | 協助客戶監控「**在雲端內部**」的安全狀態與最佳實務符合度 | 協助客戶追蹤「**在雲端內部**」資源組態是否漂移或違規 | 提供「**雲端本身（AWS 基礎設施）**」經第三方稽核的合規證據 |
| **關鍵輸入／產出** | 彙整 `GuardDuty`、`Inspector`、`Macie`、`Config` 等標準化發現，並對照安全標準（如 CIS、AWS FSBP）產生分數 | 紀錄資源組態變更歷史（Configuration History）、比對 Managed/Custom Rules，觸發 `SSM Automation` 自動補救 | 隨選取得 SOC 報告、ISO 認證、PCI DSS 證明，並線上簽署 BAA（HIPAA）、DPA 等法律協定 |
| **跨帳戶／跨區域模式** | 透過 `Organizations` 指定委派管理員，開啟跨帳戶與跨區域聚合（Aggregation Region） | 使用 `Config Aggregator` 彙整多帳戶與多區域合規狀態；可透過 `Conformance Packs` 批次部署規則集 | 支援在 `Organizations` 管理帳戶統一接受協定並套用至整個組織或指定成員帳戶 |
| **典型 SAP-C03 場景** | 題幹要求「跨數十個帳戶於單一儀表板查看所有安全發現並依嚴重度自動派發告警」 | 題幹要求「偵測 S3 未加密或 EC2 暴露連接埠的組態漂移，留存變更軌跡並**自動修正**」 | 題幹要求「向外部稽核員證明 AWS 資料中心符合 ISO/SOC 要求，或須為整個組織簽署資料處理／法規協定」 |
| **成本與維運考量** | 依安全檢查項目與擷取發現數量計費；聚合多帳戶時須規劃單一目標區域以集中檢視 | 依組態紀錄項目（CIs）與規則評估次數計費；**避免在高變動暫存環境過度開啟全資源紀錄**以控制成本 | 入口與報告下載免額外授權費，主要為法遵與簽核流程管理 |

> **架構師補充**：`Security Hub` 並不是「產生所有原始掃描」的工具，而是**聚合與標準化平台**；若未開啟對應的偵測服務（如 `AWS Config` 作為部分安全標準的前提、`GuardDuty` 負責威脅偵測），安全發現的涵蓋面將出現盲區。

---

### 3.2 資料駐留管控（Data Residency）

在金融、醫療、政府與跨國 SaaS 場景中，法規常強制要求資料「不得離開特定國家或地理區域」，且必須同時具備**技術阻擋**與**稽核佐證**。單靠工程師的開發紀律無法滿足 SAP-C03 要求的企業級管控，必須採用多層防禦：

| 管控層級 | 關鍵設計措施與對應 AWS 服務 | 架構目的與常見盲區 |
| :--- | :--- | :--- |
| **1. Region 選型與資料落地** | 將主資料、備份、日誌與 `KMS` 金鑰全部建立在合規 Region；必要時確認 `AWS CloudTrail` 與 `Security Hub` 聚合區域亦須符合駐留範圍 | **常見盲區**：主資料庫放在歐盟區，但 `S3` 複寫、`RDS` 跨區快照或 `Security Hub` 跨區聚合卻將資料送往非核准 Region |
| **2. 預防性區域鎖定** | 搭配 [第 1 章（上）](#/cloud/aws/sap-c03/ch01a-multi-account-governance) 之 `SCP`（`aws:RequestedRegion` 條件）與 `Control Tower` 資料駐留防護欄，禁止在非核准 Region 建立資源或啟用跨區複寫 | **例外清單設計**：必須明確排除全域服務（如 `IAM`、`Route 53`、`CloudFront`、`AWS Organizations`、`STS` 全域端點），否則會導致管理操作中斷 |
| **3. 持續偵測與組態稽核** | 利用 `AWS Config` 規則檢查 `S3` Replication、`RDS` 自動備份與 `EBS` / `AWS Backup` 計畫是否違反目標區域限制，並同步至 `Security Hub` | 抓出「先前已存在」或「透過核准服務間接引發」的跨區複製風險 |
| **4. 傳輸與處理邊界檢視** | 針對全球加速與內容傳遞服務（如 `CloudFront`、`Global Accelerator`、AI 推論之跨區路由），確認是否會將敏感資料快取或轉送至境外節點 | 若法規嚴格禁止任何暫存資料離境，須限制 Edge 地理分佈或將敏感請求固定導向境內區域端點 |
| **5. 外部稽核佐證** | 透過 `AWS Artifact` 取得對應區域與服務之合規報告、服務範疇聲明與資料處理協定（DPA），供法遵審查存檔 | 區分「AWS 基礎設施合規證明（`Artifact`）」與「客戶自身資源組態合規（`Config` / `Security Hub`）」 |

> **關鍵提醒**：啟用 **`AWS KMS` Multi-Region Keys（MRK）** 僅跨區共用相同的金鑰材料（Key Material）以便本機加解密，**不會自動複製資料**；但若企業法規禁止「任何金鑰材料副本離開特定國家」，架構師仍須評估是否應避免將 MRK 複寫至境外 Region。

---

### 3.3 資料加密策略、AWS KMS 金鑰管理與 CloudHSM 選型

企業加密設計需同時涵蓋**傳輸中加密（Encryption in Transit）** 與**靜態加密（Encryption at Rest）**。對於大型檔案與資料庫，AWS 普遍採用**信封加密（Envelope Encryption）**：由 `AWS KMS` 中的 KMS Key 加密較小的資料金鑰（Data Key），再由明文 Data Key 高速加解密實際資料；運算完成後立即清除記憶體中的明文 Data Key，僅將「加密後的 Data Key 與密文資料」一併儲存。此模式兼顧高效能與金鑰集中控管。

#### AWS KMS 核心機制設計要點
* **Key Policy vs IAM Policy vs Grants**：
  * **Key Policy** 是 KMS 金鑰最核心的**資源型策略**，即使 IAM Policy 允許 `kms:*`，若 Key Policy **未明確授權帳戶 Root（`arn:aws:iam::<account-id>:root`）或特定主體**，該金鑰將無法被該帳戶內的 IAM 角色使用。
  * **Grants** 用於臨時、細粒度且程式化的權限委派（例如讓某個 `Auto Scaling` 服務、EMR 叢集或 `EBS` 掛載流程在特定條件下呼叫加解密），無須頻繁修改整份 Key Policy（適合超過 Key Policy 大小上限或動態授權場景）。
* **金鑰類型選型**：
  * **AWS Owned Key**：由 AWS 服務內部管理與共用（如預設保護機制），客戶無須支付金鑰月費，但無法檢視稽核軌跡或自訂輪替與權限。
  * **AWS Managed Key**：由 AWS 為特定服務在客戶帳戶建立並自動管理（如 `aws/s3`、`aws/rds`），可透過 `CloudTrail` 稽核使用情況，但無法修改 Key Policy，亦**無法跨帳戶直接共用**。
  * **Customer Managed Key（CMK）**：由客戶完全掌控 Key Policy、Grants、輪替週期、啟用／停用／排程刪除與跨帳戶分享。**凡涉及「跨帳戶分享加密快照／S3 物件」、「嚴格最小權限控管」或「自訂金鑰輪替週期」，必須選用 CMK。**
* **金鑰輪替（Key Rotation）**：對稱式 CMK 支援 AWS 代管的自動輪替（輪替時保留舊金鑰材料，既有密文無須立即重新加密，未來寫入才會使用新版本金鑰材料），亦支援匯入外部金鑰材料（Imported Key Material，須自行負責備份、過期監控與手動輪替）。
* **Multi-Region Keys（MRK）**：為分散於不同 Region 的一組互相關聯 KMS 金鑰（共用相同 Key ID 與金鑰材料）。適用於 **Global Database / DynamoDB Global Tables / 跨區備份災難復原**情境，讓異地系統能直接以當地 MRK 解密複製過來的密文，降低跨區呼叫 KMS 的延遲與單區依賴風險。

#### `AWS KMS` vs `AWS CloudHSM` 選型比較表

| 比較維度 | `AWS KMS` | `AWS CloudHSM` |
| :--- | :--- | :--- |
| **硬體與租戶隔離** | 受驗證的**多租戶** HSM 叢集（共用硬體，邏輯隔離） | **單租戶專屬** HSM 執行個體（客戶獨享硬體與根金鑰控制權） |
| **金鑰控制權** | AWS 管理底層 HSM 可用性與修補；客戶透過 Key Policy / IAM / Grants 控制存取 | 客戶完全掌控 HSM 管理員憑證、金鑰產生與存取（**AWS 無法接觸客戶金鑰**） |
| **合規與驗證需求** | 滿足多數企業法遵要求（如 PCI DSS、HIPAA、ISO 等） | 適用於法規或合約明確強制「**單租戶硬體隔離**」或 FIPS 最高專屬控制之場景 |
| **標準協定與演算法支援** | 專為 AWS 原生服務深度整合設計（REST API） | 支援業界標準介面（如 PKCS#11、JCE、CNG）與**自訂／非標準密碼學需求**（如 TLS Offloading、私有 CA 底層簽章） |
| **高可用性與維運負擔** | 全託管、內建跨 AZ 高可用與自動擴展；**維運負擔極低** | 需自行規劃多 AZ 叢集部署、備份與 HSM 客戶端管理；**維運負擔較高** |
| **成本結構特性** | 依金鑰數量與 API 請求量彈性計費（低起步門檻） | 依部署的專屬 HSM 執行個體數量按小時計費（**固定成本顯著較高**） |
| **混合架構整合** | 可透過 **Custom Key Store（CKS）** 將 `AWS KMS` 整合至 `CloudHSM` 叢集或外部 HSM（XKS），兼得原生整合與專屬金鑰存放 | 常作為 TLS 卸載、自建 PKI 或 KMS Custom Key Store 的底層信任根 |

> **考題判讀訣竅**：若題幹僅說「需要加密並控管金鑰權限、與 S3/RDS 無縫整合、最小維運成本」，優先選 **`AWS KMS` CMK**；唯有明確出現「**single-tenant HSM**」、「**AWS 不能接觸金鑰**」、「**PKCS#11 / JCE / 自訂密碼學**」或「合約強制專屬硬體」等關鍵字，才考慮 **`AWS CloudHSM`**（若同時需要 AWS 服務原生加密整合，則進一步評估 KMS Custom Key Store）。

---

### 3.4 機密與組態管理主比較表（全教材 SSOT）：Secrets Manager vs Parameter Store

本節為全教材針對 **`AWS Secrets Manager` vs `AWS Systems Manager Parameter Store`** 的**單一事實來源（SSOT）**，其他章節涉及應用程式組態或資料庫憑證管理時，均回連本表。

| 比較維度 | `AWS Secrets Manager` | `AWS Systems Manager Parameter Store` |
| :--- | :--- | :--- |
| **核心設計定位** | 專為**高敏感機密資訊**設計（資料庫密碼、API 金鑰、OAuth Token、憑證），主打**自動化生命週期管理** | 集中儲存**應用程式組態參數**與**中低複雜度機密**（環境變數、功能開關、端點 URL、授權字串、簡單加密參數） |
| **靜態加密機制** | 強制整合 `AWS KMS` 加密所有機密（不支援明文儲存） | 支援明文（`String`、`StringList`）與透過 `AWS KMS` 加密的 `SecureString` |
| **自動輪替（Auto Rotation）** | **原生內建自動輪替**（提供針對 `RDS`、`Aurora`、`DocumentDB`、`Redshift` 等服務之託管輪替範本，亦可搭配 `Lambda` 自訂輪替邏輯） | **無原生自動輪替機制**（若需定期更換，須自行建置 `EventBridge` + `Lambda` 排程更新，增加維運成本） |
| **密碼產生與版本控制** | 內建亂數密碼產生器與多版本狀態標記（Staging Labels，如 `AWSCURRENT`、`AWSPENDING`），支援輪替期間零停機雙憑證過渡 | 支援版本歷史紀錄，但無內建自動輪替 Staging Label 工作流 |
| **跨帳戶與跨區域共用** | **原生支援資源型策略（Resource-based Policy）** 直接跨帳戶分享，並支援**多區域自動複寫（Multi-Region Replication）**，非常適合災難復原與多帳戶架構 | **進階層級（Advanced Tier）參數可透過 `AWS RAM` 跨帳戶共用**；標準層級則需搭配 `IAM Role` AssumeRole 等方式。無原生多區域自動複寫 |
| **存取稽核與追蹤** | 完整整合 `AWS CloudTrail` 與 `AWS Config`（可稽核機密是否啟用輪替與最長未輪替天數） | 整合 `CloudTrail`、`EventBridge` 與 `Config`（參數變更可觸發自動化流程） |
| **階層結構與成本特性** | 採路徑命名；**按儲存的機密數量與 API 呼叫量計費**，成本高於標準參數儲存 | 支援階層路徑（如 `/prod/app/db-host`）批次讀取；標準層級（Standard Tier）成本極低（僅有進階層級 Advanced Tier 支援較大內容與過期政策而另行計費） |
| **典型 SAP-C03 適用情境** | 生產環境資料庫憑證、須符合合規自動定期輪替、跨區域 DR 同步機密、需直接跨帳戶安全讀取憑證、**最低維運負擔（Least operational overhead）** | 非機密設定檔與環境旗標、靜態或極少變動之金鑰、無自動輪替需求且強調**最低成本（Lowest cost）** 之架構 |

> **常見整合誤區**：當題幹同時要求「**儲存資料庫密碼、每 30 天自動輪替、跨帳戶讀取、維運負擔最小**」時，即使 `Parameter Store` 成本更低，正確答案仍是 **`AWS Secrets Manager`**；反之，若是「**儲存數十組非敏感的 API 端點 URL 或環境變數，要求最低成本**」，選 **`Parameter Store`（Standard Tier）** 即可，切勿過度設計。

---

### 3.5 【SAP-C03 新重點】AWS KMS 後量子密碼學（Post-Quantum Cryptography, PQC）

隨著容錯式量子電腦的長期發展，傳統依賴「大質數分解」或「離散對數問題」的**非對稱式密碼學（如 RSA、ECC / ECDH / ECDSA）** 面臨被量子演算法破解的風險。更迫切的威脅在於「**先收集、後解密（Harvest Now, Decrypt Later, HNDL）**」攻擊：攻擊者今天先側錄並封存已加密的敏感網路流量或機密交換資料，等待未來量子運算能力成熟後再一舉解密。

對於資料保密壽命長達數十年的產業（金融交易核心、國防政府、醫療病歷、智慧財產與長期韌體信任根），架構師必須在 **SAP-C03** 範疇內理解 AWS 整合 **NIST 標準化後量子密碼學（PQC）演算法** 的整體防護策略：

1. **先釐清加密類型對量子威脅的敏感度**：
   * **對稱式加密（如 AES-256）**：足夠長的金鑰已普遍被認為具備抗量子運算暴力破解的能力，因此「靜態資料本體加密」在正確金鑰長度下風險相對較低。
   * **非對稱式加密（RSA / ECC）**：用於**金鑰協商／封裝**與**數位簽章**，才是量子運算的主要衝擊點，也是導入 `ML-KEM` 與 `ML-DSA` 的核心目標。
2. **兩大 NIST 標準化後量子演算法（整合於 AWS KMS）**：
   * **`ML-DSA`（Module-Lattice-Based Digital Signature Algorithm，NIST FIPS 204）**：**後量子數位簽章演算法**。私鑰安全隔離於經過驗證的 FIPS 140-3 Level 3 HSM 中，用於產生與驗證**長期不可否認的數位簽章**（如程式碼簽章、韌體、作業系統映像、軟體供應鏈產物、部署後難以外部更新的嵌入式／離線設備信任根）。
   * **`ML-KEM`（Module-Lattice-Based Key-Encapsulation Mechanism，NIST FIPS 203）**：**後量子金鑰封裝機制**（涵蓋 `ML-KEM-512`、`ML-KEM-768`、`ML-KEM-1024` 三種 NIST 參數集）。用於**建立共享秘密金鑰（Shared Secret）** 並取代傳統 ECDH / RSA 金鑰傳輸，直接防禦「先收集、後解密」攻擊；KMS 內的私鑰同樣受 FIPS 140-3 Level 3 HSM 保護。
3. **傳輸中資料的混合式防護（Hybrid Post-Quantum TLS）**：
   * 為了在過渡期兼顧既有驗證成熟度與未來抗量子能力，AWS 針對服務 API 連線與傳輸層導入**混合式後量子 TLS（結合傳統 ECDH 與 `ML-KEM`）**，即使單一演算法未來出現弱點，另一層仍能維持機密性。

#### `ML-DSA` vs `ML-KEM` vs 傳統演算法比較表（SSOT）

| 比較維度 | `ML-DSA`（FIPS 204） | `ML-KEM`（FIPS 203） | 傳統非對稱演算法（`RSA` / `ECC`） | 對稱式演算法（如 `AES-256`） |
| :--- | :--- | :--- | :--- | :--- |
| **演算法類別與數學基礎** | 後量子非對稱（格密碼學 Module-Lattice） | 後量子非對稱（格密碼學 Module-Lattice） | 傳統非對稱（質數分解／橢圓曲線離散對數） | 對稱式區塊加密（單一共用金鑰） |
| **核心安全用途** | **數位簽章與驗證**（真實性、完整性、不可否認性） | **金鑰封裝與金鑰建立**（安全協商共用秘密金鑰） | 簽章驗證與金鑰交換／傳輸（依用途區分） | **高速加解密大量資料本體**（靜態資料、Envelope Encryption 之 Data Key） |
| **能否直接對抗「先收集、後解密」？** | 否（簽章防護重點在於防偽造／防竄改與長期信任根，非加密機密內容） | **是**（保護金鑰交換過程，避免今日側錄流量日後遭量子電腦解開共用金鑰） | **否**（量子電腦成熟後可能還原私鑰與解密過往交換之金鑰） | 配合足夠金鑰長度（如 AES-256）可維持抗量子強度；但**關鍵在金鑰如何安全交換** |
| **與 `AWS KMS` 的架構關係** | 私鑰駐留於 KMS 託管之 FIPS 140-3 Level 3 HSM，提供長期簽章／驗章信任根 | 私鑰駐留於 KMS 託管之 FIPS 140-3 Level 3 HSM，搭配公鑰分發與封裝／解封裝建立共用秘密 | 支援既有系統廣泛相容，但對長期機密或不可更新信任根須規劃遷移路線 | 作為 KMS 信封加密與 AWS 服務靜態加密的預設核心資料加密層 |
| **效能與系統考量** | 簽章與公鑰尺寸通常大於傳統 ECC，須評估憑證鏈、儲存空間與嵌入式裝置傳輸限制 | 提供 `512` / `768` / `1024` 參數集以平衡安全強度與封包尺寸；實務常搭配混合模式過渡 | 生態系相容性最高，封包與金鑰體積小（特別是 ECC），但須評估量子遷移風險 | 運算效能極高、體積開銷最小，適合海量資料與高吞吐串流 |
| **典型 SAP-C03 情境** | **韌體／程式碼簽章、長期合約與憑證簽發、部署後難以更換信任根之硬體設備** | **長期機密資料交換、跨組織安全金鑰建立、防禦 HNDL 攻擊之敏感通訊系統** | 短期效期或尚受限於舊式用戶端相容性、無長期抗量子需求之既有介接 | `S3`、`EBS`、`RDS` 等靜態資料加密與信封加密中的資料加密層 |

> **架構遷移建議**：導入 PQC 時應優先執行「密碼學資產盤點（Cryptographic Inventory）」，依**資料保密期限**排序：會被長期保存且具高商業價值的傳輸資料，優先評估**混合式 PQ-TLS 與 `ML-KEM`**；需要長期驗證且部署後難以更新根憑證的簽章體系，優先規劃 **`ML-DSA`**。

---

### 3.6 威脅建模（Threat Modeling）的架構師視角

**威脅建模**是在**系統實作或上線之前**，透過結構化方法主動辨識架構風險並設計緩解措施的工程流程。對 SAP-C03 考生而言，威脅建模考驗的不是如何撰寫滲透測試腳本，而是「**看到一張系統架構圖，能否找出最薄弱的信任邊界並配對成本合理且維運負擔低的 AWS 原生控制措施**」。

#### 四步驟架構審查思考流程
1. **盤點我們在建置什麼（Assets & Data Flow）**：畫出資料流圖，標示高價值資產（PII、金鑰、交易資料庫、AI Prompt 與知識庫資料）與外部相依介面。
2. **識別信任邊界與攻擊面（Trust Boundaries & Attack Surface）**：凡是權限層級、網路網段、帳戶或外部第三方發生轉換處，都是信任邊界（例如：網際網路 → CloudFront/ALB、公開子網 → 私有子網、成員帳戶 → 共享服務帳戶、企業 VPC → SaaS／外部 API）。
3. **系統化識別威脅（例如 STRIDE 分類）**：逐一檢查每個邊界可能發生的風險類型。
4. **決定緩解策略與持續驗證**：將緩解方式對應至「接受／規避／轉移／降低風險」，並透過 `AWS Config`、`Security Hub` 或 IaC 防護欄持續驗證控制措施是否生效。

#### STRIDE 威脅類別與 AWS 架構緩解措施對照表

| STRIDE 類別 | 核心威脅意義 | 常見雲端攻擊面範例 | 架構層級 AWS 緩解控制措施 |
| :--- | :--- | :--- | :--- |
| **S**poofing（偽造身分） | 冒充合法使用者、服務或帳戶 | 洩漏長期 Access Key、跨帳戶 Confused Deputy 問題 | `IAM Identity Center`（短期憑證）、IAM Role、`ExternalId` 條件、MFA、`API Gateway` 授權器、`ML-DSA` 簽章驗證 |
| **T**ampering（竄改） | 未授權修改傳輸中資料、儲存物件或部署產物 | 修改 `S3` 稽核日誌、竄改容器映像或 CI/CD 建置產物 | TLS / Hybrid PQ-TLS、`S3 Object Lock`、映像與程式碼簽章、IaC 漂移偵測（`Config` / `CloudFormation` Drift） |
| **R**epudiation（否認性） | 事後無法證明「誰在何時做了什麼操作」 | 管理員刪除稽核紀錄或未保留存取軌跡 | 組織級多區域 `CloudTrail` 寫入獨立 `Log Archive` 帳戶＋日誌檔完整性驗證、不可竄改儲存（`Object Lock`） |
| **I**nformation Disclosure（資訊洩漏） | 未授權讀取敏感資料、憑證或流量 | 公開 `S3` Bucket、未加密快照、側錄流量執行 HNDL 攻擊 | `S3 Block Public Access`、`AWS KMS` CMK、`Secrets Manager`、`VPC PrivateLink`、`ML-KEM` / 混合 PQ-TLS、`Macie` 敏感資料探索 |
| **D**enial of Service（阻斷服務） | 耗盡頻寬、算力或配額導致合法用戶無法存取 | L3/L4 流量洪泛、L7 HTTP/API 濫用、AI Token 配額耗盡 | `AWS Shield`、`AWS WAF`（速率限制規則）、`CloudFront` 邊緣吸收、`API Gateway` Throttling、Multi-AZ 彈性擴展 |
| **E**levation of Privilege（權限提升） | 取得超出授權範圍的執行或管理權限 | 開發者建立高權限 IAM 角色並自我附加、容器逃逸 | 最小權限原則、`SCP` + `Permissions Boundary`（詳見 [第 1 章（上）](#/cloud/aws/sap-c03/ch01a-multi-account-governance)）、`IAM Access Analyzer` 持續檢查 |

> **範圍邊界提醒（Out-of-Scope）**：威脅建模聚焦於**事前設計階段的架構控制措施選型**。至於「遭入侵後的磁碟映像採證、記憶體傾印鑑識分析（Forensics）」或「逐行檢查程式碼漏洞／除錯」均屬於 SAP-C03 **不考範圍**，切勿投入過多備考時間。

### 3.7 應用程式與工作負載身分：誰在存取、用什麼身分

員工登入 AWS 帳戶由 `IAM Identity Center` 處理（見 [第 1 章（上）](#/cloud/aws/sap-c03/ch01a-multi-account-governance)）。本節處理其他身分：**應用程式的終端使用者、地端主機、Kubernetes Pod，以及需要進入內部系統的遠端人員**。

| 服務／機制 | 服務對象 | 核心能力 | 選用條件 | 常見誤用 |
| :--- | :--- | :--- | :--- | :--- |
| **`Cognito` User Pool** | 應用程式的終端使用者 | 註冊、登入、MFA、社群與企業 IdP 聯合，簽發 OAuth 2.0／OIDC Token | App 或 API 需要**驗證使用者身分** | 用來管理員工登入多個 AWS 帳戶 |
| **`Cognito` Identity Pool** | 已登入或訪客使用者 | 把身分換成**短期 AWS 憑證** | 用戶端需直接呼叫 `S3` 等 AWS 服務 | 以為它負責使用者註冊與密碼 |
| **`Amazon Verified Permissions`** | 應用程式內部授權 | 以 **Cedar** 政策集中判斷「此使用者能否對此資源執行此動作」 | 多個應用需要一致、可稽核的 RBAC／ABAC | 用來取代 IAM 控管 AWS API |
| **`AWS Verified Access`** | 遠端員工與外包人員 | 免 VPN 存取內部應用，**逐次請求**評估身分與裝置狀態；支援 HTTP(S) 與 SSH、RDP 等 TCP 應用 | 零信任、只開放單一應用而非整個網段 | 用於站對站網路互連（應選 VPN／`Direct Connect`） |
| **`IAM Roles Anywhere`** | 地端主機、其他雲端的工作負載 | 以 **X.509 憑證**換取短期 AWS 憑證；信任錨點可用 `AWS Private CA` 或企業既有 CA | 地端程式呼叫 AWS API，且要淘汰長期 Access Key | 用於人員登入 |
| **`EKS Pod Identity`** | `EKS` 內執行於 **Linux EC2 節點**的 Pod | 由 EKS 將 IAM Role 對應至 Service Account，**不需為每個叢集建立 OIDC Provider** | 多叢集共用角色、希望簡化信任政策 | 讓 Pod 共用節點的執行個體角色 |
| **IRSA** | 各類 Kubernetes 叢集的 Pod | 透過叢集 OIDC Provider 取得角色 | Pod Identity 不支援的環境（`Fargate`、Windows 節點、`Outposts`、`EKS Anywhere`、自建叢集） | 每新增一個叢集卻忘記更新信任政策 |

> **易混淆提醒**：`Verified Access` 管「**人能不能連到這個應用**」，`Verified Permissions` 管「**進入應用後能做什麼**」，兩者可以搭配使用。

#### 傳輸加密的憑證管理

* **`AWS Certificate Manager (ACM)`**：簽發並自動續約公有憑證，直接整合 `ALB`、`CloudFront`、`API Gateway`。供 `CloudFront` 使用的憑證必須位於 `us-east-1`。
* **`AWS Private CA`**：建立企業私有 CA，用於內部服務 TLS、mTLS 與裝置憑證。只有對外網站需要公開信任的憑證時，不需要建置私有 CA。
* **TLS 1.3**：在負載平衡器與 `CloudFront` 選用支援 TLS 1.3 的安全政策；仍有舊用戶端時，保留 TLS 1.2 相容性。

### 3.8 集中安全資料與弱點修補

| 服務 | 回答的問題 | 輸入與輸出 | 在架構中的角色 |
| :--- | :--- | :--- | :--- |
| **`Amazon GuardDuty`** | 是否有**正在發生的威脅**？ | 分析 `CloudTrail`、VPC Flow Logs、DNS 等紀錄，產生威脅發現 | 威脅偵測 |
| **`Amazon Inspector`** | 有哪些**已知漏洞**？ | 持續掃描 `EC2`、`ECR` 映像檔與 `Lambda`，產生弱點發現 | 弱點管理 |
| **`AWS Systems Manager Patch Manager`** | 如何**修補**？ | 依修補基準與維護時段執行，回報合規狀態 | 修補執行 |
| **`AWS Security Hub`** | 整體態勢如何、先處理哪一項？ | 彙整並排序各服務的發現 | 態勢與優先順序 |
| **`Amazon Security Lake`** | 如何**長期保存並跨來源分析**原始安全日誌？ | 將 AWS、第三方與自訂來源轉為 **OCSF** 格式，存放於自有帳戶的 `S3` | 安全資料湖 |

* **`Security Hub` vs `Security Lake`**：前者處理「發現（Findings）」，後者集中「原始日誌」供 `Athena`、`OpenSearch` 或第三方 SIEM 查詢。題幹出現「OCSF」、「安全資料湖」或「多來源日誌標準化」時選 `Security Lake`。
* **跨帳戶設計**：兩者都應指定**委派管理員**，不要在管理帳戶直接操作。`Security Lake` 可將多個區域匯總至 Rollup Region，但**跨區匯總前必須先確認資料駐留限制**。
* **弱點閉環**：`Inspector` 找出漏洞 → `Security Hub` 排序 → `EventBridge` 觸發 `Systems Manager` 修補 → `Inspector` 重新掃描確認。`Inspector` 本身不負責修補。

> **服務現況**：`AWS Audit Manager` 與 `CloudTrail Lake` 已**不再開放新客戶**。新架構可用 `AWS Config`、`Security Hub` 與 `AWS Artifact` 收集合規證據，並將 `CloudTrail` 組織軌跡存入 `S3`，以 `Athena` 或 `Security Lake` 分析。

---

## 4. 實務情境判斷題／常見陷阱

以下模擬 **SAP-C03 長題幹風格**設計 5 題情境判斷練習，建議先自行判讀題幹中的限制條件（關鍵字），再核對解析。

### 情境題 1：AWS KMS 後量子密碼學（PQC）演算法選型
**題幹**：
一家受嚴格監管的醫療與基因體研究機構，計畫在 AWS 上建置一套跨組織協作系統，需同時滿足兩項保存期限超過 25 年的安全要求：
1. 外部醫療院所定期透過跨網域安全交換機制傳送高敏感研究索引，機構安全長特別擔心未來量子電腦成熟後，攻擊者將今日側錄的交換資料還原破解（「先收集、後解密」風險），要求採用 NIST 標準化的後量子金鑰建立機制，且私鑰必須留在受 FIPS 140-3 Level 3 驗證的 HSM 中。
2. 機構必須對發行給離線邊緣分析設備的韌體映像進行簽章，該設備部署後長達 15 年無法遠端替換根信任憑證，需採用抗量子數位簽章演算法以防止未來簽章遭偽造。

作為解決方案架構師，下列哪一項設計組合**最能符合**上述兩項需求？

* **A.** 需求 1 與需求 2 都使用 `AWS KMS` 的 `ML-DSA` 金鑰，以數位簽章保護交換的索引資料，並驗證韌體映像的完整性。
* **B.** 需求 1 使用 `AWS KMS` 的 `ML-KEM` 金鑰建立共享秘密；需求 2 使用 `AWS KMS` 的 `ML-DSA` 金鑰簽署韌體映像。
* **C.** 需求 1 以 `RSA-2048` 交換 `AES-256` 金鑰後加密資料；需求 2 使用 `ECDSA` 簽署韌體，並啟用年度金鑰輪替。
* **D.** 需求 1 與需求 2 都使用 `AWS KMS` 的 `ML-KEM` 金鑰，以金鑰封裝保護交換的索引資料，並以同一機制簽署韌體映像與提供不可否認性。

* **正確答案：B**
* **為何正確**：
  * 需求 1 的核心威脅是「先收集、後解密（HNDL）」與安全建立共用秘密金鑰，對應 NIST FIPS 203 的 **`ML-KEM`**（金鑰封裝機制），且 `AWS KMS` 私鑰駐留於 FIPS 140-3 Level 3 驗證的 HSM 內，完全符合需求。
  * 需求 2 需要針對長期離線、難以外部更新信任根的韌體映像提供不可否認性與防偽造，對應 NIST FIPS 204 的 **`ML-DSA`**（數位簽章演算法）。
* **為何其他選項不適任**：
  * **A 錯誤**：`ML-DSA` 是數位簽章演算法，不負責金鑰封裝／秘密金鑰協商，無法直接解決需求 1 的 HNDL 金鑰交換解密風險。
  * **C 錯誤**：雖然 `AES-256` 本身具抗量子能力，但透過傳統 `RSA-2048` 交換金鑰仍暴露於量子破解風險（攻擊者可先側錄 RSA 密文，日後還原 AES 金鑰）；`ECDSA` 同樣屬於傳統非對稱演算法，不符長期抗量子簽章需求，且「年度輪替」無法保護部署後無法更新根信任憑證的離線設備。
  * **D 錯誤**：`ML-KEM` 用於金鑰建立，不具備數位簽章與不可否認性功能，不能取代 `ML-DSA` 進行韌體簽章。
* **關鍵字判讀**：「先收集、後解密／金鑰建立」→ `ML-KEM`；「長期離線韌體／不可否認性／數位簽章」→ `ML-DSA`。

---

### 情境題 2：資料駐留管控與集中合規稽核（Config、Security Hub、Artifact）
**題幹**：
一家歐洲金融服務公司在 `AWS Organizations` 下管理超過 80 個 AWS 帳戶，法規要求所有歐盟客戶個人資料、備份與安全稽核紀錄都**不得離開歐盟境內的 AWS Regions**。公司同時必須在下季順利完成外部稽核審查：
* 稽核員要求確認「AWS 底層歐盟資料中心符合 ISO 與 SOC 合規標準」，並要求集團統一簽署適用的資料處理協定（DPA）。
* 稽核員同時要求證明「客戶自身的所有帳戶若出現未經授權的 `S3` 跨區複寫至美國區，系統能在第一時間被偵測、集中通報至安全團隊帳戶，並自動留存資源組態變更歷史」。

下列哪一個組合方案**最符合低維運負擔與完整稽核要求**？

* **A.** 以 `Artifact` 取得報告並簽署協定；以 `SCP` 限制區域；以 `Config` 與聚合於歐盟的 `Security Hub` 監控並留存紀錄。
* **B.** 以 `Artifact` 取得報告並簽署協定，再啟用其資料駐留阻擋功能，禁止成員帳戶跨區複寫；以 `Inspector` 留存 `S3` 組態變更歷史。
* **C.** 以 `Artifact` 取得報告並簽署協定；各帳戶手動啟用 `Security Hub` 並聚合至 `us-east-1`；每季匯出截圖供稽核員查閱。
* **D.** 以自建 `EC2` 定期掃描各帳戶的 `S3` 規則並通知安全團隊，報表存放於美國區備份貯體；AWS 合規證明則由公司自行撰寫說明書提供。

* **正確答案：A**
* **為何正確**：
  * **責任共擔正確對位**：`AWS Artifact` 負責提供 AWS 底層基礎設施的隨選稽核報告與線上協定（如 DPA）簽署；`SCP` 擔任預防性邊界控制（且注意排除全域服務例外）；`AWS Config` + `Aggregator` 負責留存組態變更歷史與偵測違規複寫；`Security Hub` 集中聚合安全發現，且**刻意將聚合區域設於歐盟區**，避免監控資料本身違反資料駐留。
* **為何其他選項不適任**：
  * **B 錯誤**：`AWS Artifact` 是報告與協定管理入口，**不具備阻擋 API 或禁止建立資源的技術控制能力**；`Inspector` 主要用於漏洞掃描而非資源組態歷史紀錄。
  * **C 錯誤**：將 `Security Hub` 聚合區域設在 `us-east-1` 直接違反「安全稽核紀錄不得離開歐盟」的駐留要求，且手動逐戶查看與截圖維運負擔過高。
  * **D 錯誤**：將報表備份至美國區違反資料駐留，自建 `EC2` 掃描增加不必要維運成本，且自寫說明書無法取代具公信力的第三方稽核報告（`AWS Artifact`）。
* **關鍵字判讀**：「AWS 底層合規報告與協定簽署」→ `AWS Artifact`；「組態變更歷史與合規評估」→ `AWS Config`；「跨帳戶集中態勢＋不得離開指定區域」→ `Security Hub` 聚合區域設於核准 Region。

---

### 情境題 3：Secrets Manager vs Parameter Store 跨帳戶與自動輪替
**題幹**：
某電商平台將核心訂單微服務部署在帳戶 A，並將 `Amazon Aurora` 資料庫部署在帳戶 B，兩者均須支援災害發生時快速切換至次要區域（Multi-Region DR）。資安合規部門要求：
* 資料庫憑證必須**每 30 天自動輪替**，且輪替過程**不得造成訂單微服務中斷**。
* 帳戶 A 的微服務必須能以**最小維運負擔**直接讀取帳戶 B 管理的資料庫憑證，同時次要區域也必須具備同步後的最新憑證副本。
* 另一方面，平台還有約 200 組非敏感的 UI 顯示文字與 API 逾時設定參數，不會頻繁異動，主管要求以**最低成本**集中管理。

架構師應如何選型？

* **A.** 憑證與 200 組設定都存放於 `Secrets Manager`，啟用自動輪替與多區域複寫，並以資源型政策授權帳戶 A 讀取。
* **B.** 憑證與 200 組設定都存放於 `Parameter Store`（Standard），並以 `EventBridge` 與 `Lambda` 自行處理每 30 天輪替與跨區同步。
* **C.** 憑證存放於 `Secrets Manager`，啟用自動輪替、跨帳戶政策與多區域複寫；200 組設定存放於 `Parameter Store`（Standard）。
* **D.** 憑證存放於 `Parameter Store`（Advanced），並透過 `AWS Artifact` 與帳戶 A 共用；200 組設定則寫入容器映像，隨應用程式發布。

* **正確答案：C**
* **為何正確**：
  * 資料庫憑證同時要求「原生自動輪替且零停機（Staging Labels）」、「資源型策略直接跨帳戶存取」、「多區域自動複寫」與「最小維運負擔」，完全符合 **`AWS Secrets Manager`** 的核心優勢。
  * 實作時須注意兩點：跨帳戶讀取的機密必須以 Customer Managed Key 加密，不能使用 `aws/secretsmanager`；由 Aurora 代管的主要使用者密碼不支援 Aurora Global Database，跨區 DR 應改用 `Secrets Manager` 的 `Lambda` 輪替。
  * 200 組非敏感且少變動的組態強調「最低成本」，選擇 **`Parameter Store`（Standard Tier）** 可大幅降低不必要支出，且支援階層化路徑讀取。
* **為何其他選項不適任**：
  * **A 錯誤**：將 200 組非敏感設定放入 `Secrets Manager` 會產生過多不必要的機密儲存成本，違反最低成本原則。
  * **B 錯誤**：`Parameter Store` 無原生自動輪替與多區域自動複寫能力，自建 `EventBridge` + `Lambda` 需自行維護零停機雙憑證過渡邏輯、錯誤重試與跨區同步，違反「最小維運負擔」。
  * **D 錯誤**：`AWS Artifact` 不能用於共用憑證或組態，且將參數寫死在容器映像不利於動態管理與變更。
* **關鍵字判讀**：「資料庫自動輪替＋跨帳戶資源策略＋多區複寫＋最小維運」→ `Secrets Manager`；「非敏感參數＋最低成本」→ `Parameter Store`。

---

### 情境題 4：威脅建模、信任邊界與 KMS / CloudHSM 選型界線
**題幹**：
架構審查團隊正在評估一套新設計的跨銀行對帳平台，該平台於 `VPC` 內處理交易資料並將分析摘要寫入 `S3`，且須與合作夥伴 API 透過網際網路溝通。審查會同時面臨兩項決策：
1. 法遵單位表示「交易資料必須使用 `AWS KMS` CMK 加密，並嚴格限制僅能由特定處理角色解密，且必須保留所有 API 操作紀錄以防止否認性（Repudiation）」，但**未要求**單租戶專屬硬體或自訂 `PKCS#11` 演算法。
2. 團隊發現某個內部排程元件直接以靜態 IAM Access Key 呼叫外部系統與跨帳戶讀取 `S3`，缺乏任何邊界控管。

從威脅建模與架構最佳實務出發，下列哪項建議最為合理？

* **A.** 採用雙 AZ `AWS CloudHSM` 叢集加密交易資料，以取得最高等級的金鑰隔離；並建立記憶體傾印採證流程，作為靜態金鑰外洩時的主要防禦。
* **B.** 先以現有設計上線，待發生安全事件後再依程式碼除錯結果建立威脅模型，並逐步收斂 IAM 權限與加密設定。
* **C.** 採用 AWS 受管金鑰 `aws/s3` 加密，於 Key Policy 授權合作夥伴帳戶解密，並關閉 `S3` 版本控制以節省成本。
* **D.** 採用 KMS Customer Managed Key 與最小權限政策，集中保存 `CloudTrail`，並以 IAM Role 取代靜態金鑰。

* **正確答案：D**
* **為何正確**：
  * 未出現單租戶專屬硬體或 `PKCS#11` 等需求時，`AWS KMS` CMK 搭配嚴格 Key Policy 即能以低維運負擔與合理成本達成細粒度權限與稽核要求。
  * 針對 **Repudiation（否認性）**，多區域組織級 `CloudTrail` 寫入隔離的 `Log Archive` 帳戶並開啟日誌完整性驗證是標準防禦。
  * 針對 **Spoofing / Information Disclosure**，移除長期靜態 Access Key，改用 IAM Role 短期憑證（跨帳戶情境搭配 `ExternalId` 防止 Confused Deputy），並將外部 API 金鑰交由 `Secrets Manager` 保護與稽核。
* **為何其他選項不適任**：
  * **A 錯誤**：過度採購 `CloudHSM` 帶來高固定成本與維運負擔，違反權衡原則；且「事後數位鑑識」無法預防風險，也偏離事前威脅建模（同時數位鑑識屬於 SAP-C03 Out-of-Scope）。
  * **B 錯誤**：威脅建模屬於設計階段的事前風險控制，而非事後補救；程式碼層級除錯亦非架構設計替代方案。
  * **C 錯誤**：`AWS Managed Key` 無法自行編輯 Key Policy 或直接進行跨帳戶細粒度分享，關閉版本控制亦削弱防竄改與復原能力。
* **關鍵字判讀**：「未要求單租戶硬體／PKCS#11」→ 選 `KMS` CMK，不盲選 `CloudHSM`；「防止否認性」→ 集中不可竄改 `CloudTrail`。

### 情境題 5：混合雲工作負載身分與零信任存取
**題幹**：
某製造商正在汰除所有長期 Access Key，並提出三項需求：
1. 地端數百台批次伺服器須將檔案上傳至 `S3`。企業已有自建 PKI，能為每台主機簽發 X.509 憑證。
2. 外包人員須以瀏覽器使用部署在私有子網的內部系統，**不得建置 VPN**，且每次請求都要檢查身分與裝置狀態。
3. 數十個使用 Linux `EC2` 節點的 `EKS` 叢集，其 Pod 各需不同權限，平台團隊不想為每個叢集建立 OIDC Provider 並反覆修改信任政策。

下列哪一種組合最符合需求？

* **A.** 地端伺服器使用 IAM User 並自動輪替金鑰；外包人員使用 `AWS Client VPN`；Pod 共用節點的執行個體角色。
* **B.** 地端伺服器使用 `Cognito` User Pool；外包人員使用 `Amazon Verified Permissions`；Pod 使用 IRSA。
* **C.** 地端伺服器使用 `IAM Roles Anywhere`；外包人員使用 `AWS Verified Access`；Pod 使用 `EKS Pod Identity`。
* **D.** 地端伺服器使用 `IAM Identity Center`；外包人員透過公開的 `ALB` 直接連入；Pod 從 `Secrets Manager` 讀取 Access Key。

* **正確答案：C**
* **為何正確**：
  * `IAM Roles Anywhere` 可信任企業既有 CA，讓主機以 X.509 憑證換取短期憑證。
  * `Verified Access` 免 VPN，並依身分與裝置狀態逐次評估請求。
  * `EKS Pod Identity` 的角色只需信任一次 EKS 服務主體，不必為各叢集建立 OIDC Provider。
* **為何其他選項不適任**：
  * **A 錯誤**：仍保留長期金鑰，並建置了題幹禁止的 VPN；Pod 共用節點角色也違反最小權限。
  * **B 錯誤**：`Cognito` 服務對象是應用程式使用者；`Verified Permissions` 只做應用內授權，不提供網路存取；IRSA 需要各叢集的 OIDC Provider。
  * **D 錯誤**：`Identity Center` 用於人員登入；公開 `ALB` 不會檢查裝置狀態；`Secrets Manager` 中的 Access Key 仍是長期憑證。
* **關鍵字判讀**：「地端＋X.509＋短期憑證」→ `IAM Roles Anywhere`；「免 VPN＋裝置狀態」→ `Verified Access`；「多叢集 Pod 權限」→ `EKS Pod Identity`。

---

### 常見陷阱與關鍵字判讀速查

| 常見混淆／題幹關鍵字 | 常見錯誤直覺 | 正確架構判讀 |
| :--- | :--- | :--- |
| 「需要 SOC / ISO 稽核報告與簽署 BAA / DPA」 | 打開 `Security Hub` 或 `Config` 匯出 | **`AWS Artifact`**（負責雲端本身合規報告與協定） |
| 「偵測組態漂移並自動補救」 | 只靠 `SCP` 或 `Artifact` | **`AWS Config` + Remediation**（搭配 `Security Hub` 聚合） |
| 「啟用 `SCP` 限制特定 Region」 | 封鎖所有 Region 而未留例外 | **務必保留全域服務例外**，並同步檢查備份、`S3` 複寫與 `Security Hub` 聚合區域 |
| 「更嚴格的安全需求」 | 一律選 `AWS CloudHSM` | 除非明載「單租戶專屬 HSM、PKCS#11 / JCE / 自訂演算法、AWS 不可接觸金鑰」，否則選 **`AWS KMS` CMK** |
| 「KMS Key Policy 漏加帳戶 Root」 | 以為 IAM Policy 夠寬鬆就一定能存取 | **KMS 以 Key Policy 為必要門檻**，未授權則該帳戶 IAM 權限將無法生效 |
| 「MRK（Multi-Region Keys）」 | 誤以為能自動複製 `S3`/`RDS` 密文 | MRK 僅共享金鑰材料以供異地本機加解密，**資料複寫仍需靠各服務自身功能** |
| 「抗量子保護金鑰交換 vs 簽章」 | 把 `ML-DSA` 與 `ML-KEM` 用途對調 | **`ML-KEM` = 金鑰封裝（防 HNDL）；`ML-DSA` = 數位簽章（長期信任根與防偽造）** |
| 「KMS 金鑰安全輪替與自動密碼管理」 | 以為 `Parameter Store` 內建資料庫自動輪替 | 自動輪替＋跨區複寫＋跨帳戶資源策略 → **`AWS Secrets Manager`** |
| 「地端伺服器呼叫 AWS API，不可用長期金鑰」 | 建立 IAM User 並定期輪替 Access Key | **`IAM Roles Anywhere`**（X.509 憑證換短期憑證） |
| 「`Verified Access` vs `Verified Permissions`」 | 看到 Verified 就混用 | 前者管**連線到應用**（免 VPN）；後者管**應用內授權**（Cedar 政策） |
| 「集中多來源安全日誌並標準化為 OCSF」 | 選 `Security Hub` | **`Amazon Security Lake`**；`Security Hub` 處理的是發現與態勢 |
| 「找出漏洞並修補」 | 以為 `Inspector` 會自動修補 | `Inspector` 負責掃描，**`Patch Manager`** 負責修補 |

---

## 5. 本章對應免費資源與實作連結

以下資源均嚴格選自本教材允許之免費資源白名單：

1. **官方考綱與差異比較（必讀）**：
   * [SAP-C03 官方考綱 (Exam Guide)](https://docs.aws.amazon.com/aws-certification/latest/solutions-architect-professional-03/solutions-architect-professional-03.html)（對照領域二：安全、合規與治理 25% 之細項任務聲明）
   * [SAP-C02 與 SAP-C03 差異比較頁](https://docs.aws.amazon.com/aws-certification/latest/solutions-architect-professional-03/sap-03-comparison.html)（重點對照後量子密碼學、威脅建模與資料駐留稽核等新增／強化考點）
   * [AWS Well-Architected Framework（繁體中文版）](https://docs.aws.amazon.com/zh_tw/wellarchitected/latest/framework/the-pillars-of-the-framework.html)（重點閱讀：Security 支柱最佳實務）
2. **速查比較表**：
   * [Tutorials Dojo AWS Cheat Sheets](https://tutorialsdojo.com/aws-cheat-sheets/)（本章對應重點：檢視 **Secrets Manager vs Parameter Store**、KMS 與合規服務邊界整理）
3. **免費影音課程（搭配版本差異補充）**：
   * **freeCodeCamp / ExamPro YouTube（Andrew Brown）**：*SAP-C02 完整課程*（Security 章節：用來鞏固 `Security Hub`、`Config`、`Artifact`、`KMS`、`CloudHSM` 與機密管理基礎）

> **版本差異提醒**：此來源基於 SAP-C02，請搭配 [SAP-C02 與 SAP-C03 差異比較頁](https://docs.aws.amazon.com/aws-certification/latest/solutions-architect-professional-03/sap-03-comparison.html) 補強 **AWS KMS 後量子密碼學（`ML-DSA` / `ML-KEM`）、威脅建模（Threat Modeling）架構審查視角與資料駐留合規佐證（`AWS Artifact` + 跨帳戶管控連動）**。

4. **免費動手實作工作坊（本章聚焦 `Security Hub` 部分）**：
   * **AWS Workshops**：*Foundational Security, Identity, and Governance Workshop*（本章聚焦 **Security Hub** 集中安全態勢聚合與合規檢視實作；`Control Tower` 與 `IAM` 部分請對照 [第 1 章（上）：多帳戶治理](#/cloud/aws/sap-c03/ch01a-multi-account-governance) 實作）。

> **資源清理與費用防呆提醒**：在個人 AWS 帳戶進行 `AWS Workshops` 實作後，**務必依照工作坊最後一章的清理步驟刪除所有建立的資源**（尤其是 `NAT Gateway`、`EKS` 叢集、`OpenSearch` 等按小時／按流量計費之服務，以及不需要繼續留存的 `AWS Config` 持續紀錄與 `Security Hub` 安全標準評估），以免產生持續費用。詳見 [附錄 A：實作環境與 12 週時程](#/cloud/aws/sap-c03/appx-a-sandbox-and-study-plan)。

* 延伸參考：返回 [SAP-C03 總覽](#/cloud/aws/sap-c03/overview) 或 [第 1 章（上）](#/cloud/aws/sap-c03/ch01a-multi-account-governance) 核對第 1 章完整學習範圍。

---

## 6. 自我檢核清單

請逐項確認你已具備以下架構判斷能力，未達標項目建議回頭重讀對應小節：

- [ ] 我能清楚區分 **`AWS Security Hub`**（態勢聚合）、**`AWS Config`**（組態追蹤與自動補救）與 **`AWS Artifact`**（AWS 基礎設施合規報告與協定），不會混淆責任共擔兩側。
- [ ] 我能設計符合法規的**資料駐留（Data Residency）** 多層架構，並記得排除全域服務例外、限制備份／複寫區域與 `Security Hub` 聚合區域。
- [ ] 我理解 `AWS KMS` 的信封加密、Key Policy vs IAM Policy vs Grants、CMK vs AWS Managed Key 與 Multi-Region Keys（MRK）的真實作用（不自動複製資料）。
- [ ] 我能依據「單租戶專屬 HSM、PKCS#11 / JCE、AWS 無法接觸金鑰」等條件判斷何時選 **`AWS CloudHSM`**，何時選 **`AWS KMS` CMK**（以最小維運負擔優先）。
- [ ] 我能不看筆記說出 **`AWS Secrets Manager` vs `Parameter Store`** 的核心差異（自動輪替、跨帳戶資源策略、多區複寫 vs 低成本非敏感參數）。
- [ ] 我能準確區分 **`ML-DSA`（FIPS 204，數位簽章／長期信任根）** 與 **`ML-KEM`（FIPS 203，金鑰封裝／防範「先收集、後解密」）**，並理解對稱式 `AES-256` 與混合式 PQ-TLS 在整體 PQC 策略中的位置。
- [ ] 我能以架構師視角對系統圖進行**威脅建模**（識別信任邊界、攻擊面與 STRIDE 威脅，對應 AWS 控制措施），且不會將備考時間誤投入資安事件數位鑑識或程式碼除錯等不考範圍。
- [ ] 我能依對象選擇 **`Cognito`、`Verified Permissions`、`Verified Access`、`IAM Roles Anywhere` 與 `EKS Pod Identity`**，並分辨 User Pool 與 Identity Pool。
- [ ] 我能說明 `ACM` 與 `AWS Private CA` 的分工，以及 `GuardDuty`、`Inspector`、`Patch Manager`、`Security Hub`、`Security Lake` 各自負責的環節。
- [ ] 我已完成本章 5 題情境判斷練習，並確認自己已了解免費資源中的 SAP-C02 差異提醒與 Workshop 清理注意事項。

---

> **導覽**：[第 1 章（上）：多帳戶治理](#/cloud/aws/sap-c03/ch01a-multi-account-governance) ｜ [SAP-C03 總覽](#/cloud/aws/sap-c03/overview) ｜ [第 2 章：進階網路與混合雲](#/cloud/aws/sap-c03/ch02-networking-hybrid-connectivity)
