# 第 1 章（上）：企業級多帳戶治理、IAM 與 SCP

> **導覽**：[上一章：第 0 章：考綱對齊](#/cloud/aws/sap-c03/ch00-exam-alignment) ｜ [SAP-C03 總覽](#/cloud/aws/sap-c03/overview) ｜ [下一章：第 1 章（下）：合規、資料駐留與 PQC](#/cloud/aws/sap-c03/ch01b-security-compliance-pqc)

## 1. 本章學習目標

完成本章後，你將能夠從「單一帳戶管理」思維升級為「企業級多帳戶 Landing Zone 架構師」思維，並掌握以下能力：

- 依據安全隔離、爆炸半徑、法規與計費歸屬原則，設計 **`AWS Organizations`** 的 OU（Organizational Unit）階層與專用核心帳戶（Security / Audit、Log Archive）。
- 運用 **`Service Control Policies (SCP)`** 建立組織級最高權限護欄，正確掌握 SCP 對管理帳戶、成員帳戶 Root 使用者與 Service-Linked Role 的效力邊界。
- 透過 **`IAM Identity Center`** 集中管理多帳戶員工身分聯合與權限集合，淘汰長期有效的 IAM User Access Keys。
- 結合 **`IAM Permissions Boundaries`** 與跨帳戶角色（`sts:AssumeRole`），設計安全且具備防權限提升機制的委派管理（Delegated Administration）模式。
- 精通 AWS IAM 策略評估邏輯（含跨帳戶評估與 Explicit Deny 優先原則），不再混淆 **IAM Policy、SCP 與 Permissions Boundary** 的職責差異。
- 正確區分 **`AWS Control Tower`** 三類自動化防護欄（Preventive、Detective、Proactive），依攔截時機與營運負擔選型。
- 以 **RCP**、宣告式政策與資料邊界補足 SCP 無法約束外部主體的缺口，並運用 ABAC 簡化大規模授權。

---

## 2. 對應考綱領域與配分

* **主要對應領域**：**領域二：安全、合規與治理（Security, Compliance, and Governance）— 25%**（SAP-C03 佔比最高之兩大領域之一）。
* **跨領域關聯**：多帳戶 Landing Zone 同時是網路集中治理（領域一／二基礎，見 [第 2 章](#/cloud/aws/sap-c03/ch02-networking-hybrid-connectivity)）、自動化部署（領域五，見 [第 6 章](#/cloud/aws/sap-c03/ch06-operational-excellence-observability)）與成本分帳（領域三，見 [第 7 章](#/cloud/aws/sap-c03/ch07-cost-optimization)）的共通底座。

### 本章與第 1 章（下）之範圍切分（互斥不重複）

為維持架構清晰，第 1 章拆分為上下兩篇，各自聚焦明確邊界：

| 範圍區分 | 本章（`ch01a`）涵蓋範圍 | 下篇（`ch01b`）涵蓋範圍 |
| :--- | :--- | :--- |
| **核心焦點** | `AWS Organizations`、OU 階層、專用核心帳戶、SCP、`IAM Identity Center`、Permissions Boundary、跨帳戶角色與評估邏輯、`AWS Control Tower` 防護欄 | `Security Hub`、`AWS Config` 持續稽核與自動補救、`AWS Artifact`、資料駐留（Data Residency）、KMS 加密與後量子密碼學（`ML-DSA`／`ML-KEM`）、威脅建模、`Secrets Manager` vs `Parameter Store` |
| **導覽連結** | （本章） | [第 1 章（下）：合規、資料駐留與 PQC](#/cloud/aws/sap-c03/ch01b-security-compliance-pqc) |
| **Out-of-Scope 提醒** | 不探討應用程式內部 RBAC 程式寫法、OS 帳號管理或資安事件數位鑑識採證流程 | 同左，嚴守 [第 0 章](#/cloud/aws/sap-c03/ch00-exam-alignment) 四大禁區 |

---

## 3. 核心架構觀念與決策對照表

### 3.1 AWS Organizations 與企業級 Landing Zone OU 階層設計

在企業規模下，將開發、測試、正式環境與資安稽核系統全部塞進同一個 AWS 帳戶，會導致「爆炸半徑過大、權限邊界混亂、資源配額互搶與帳單難拆分」。AWS 官方建議使用 **`AWS Organizations`** 建立多帳戶 **Landing Zone（登陸區）**，透過帳戶邊界達成最強的原生資源與權限隔離。

#### 核心設計原則
1. **Management Account（管理帳戶）保持純淨**：僅用於管理組織結構、掛載 SCP、統合帳單（Consolidated Billing）與啟用組織級信任存取；**絕對不要**在管理帳戶部署一般應用程式工作負載，也不應日常以 Root 使用者操作。
2. **Security OU 拆出兩大專用核心帳戶**：
   * **Log Archive Account（日誌封存帳戶）**：集中接收來自所有成員帳戶的稽核與操作日誌（如 CloudTrail 組織追蹤日誌），作為不可變（Immutable）的唯寫／長期稽核儲存庫。任何業務帳戶管理員都無權修改或刪除其中日誌。
   * **Security / Audit Account（安全／稽核帳戶）**：作為安全服務的委派管理員（Delegated Administrator），集中檢視跨帳戶安全態勢與合規狀態，供資安團隊唯讀巡檢或跨帳戶稽核。`Security Hub`、`AWS Config` 與 `AWS Artifact` 的詳細架構設計請見 [第 1 章（下）](#/cloud/aws/sap-c03/ch01b-security-compliance-pqc)。
3. **Infrastructure OU 集中共用基礎設施**：獨立部署 **Network Account**（集中管理混合雲連線與核心網路元件，詳見 [第 2 章](#/cloud/aws/sap-c03/ch02-networking-hybrid-connectivity)）與 **Shared Services Account**（CI/CD 工具鏈、共用映像與自動化服務）。
4. **Workloads OU 依環境與風險分群**：以 `Prod` 與 `Non-Prod / SDLC` 區隔，並額外設置 **Policy Staging OU**（先驗證新 SCP 再推播至正式帳戶，避免誤鎖線上服務）、**Sandbox OU**（鼓勵實驗、嚴控費用與外連風險），以及 **Suspended OU**（收納已停用待退役的帳戶，掛上全面拒絕動作的 SCP）。

```mermaid
flowchart TD
    Root["Organization Root (管理層級)"] --> Mgmt["Management Account (純治理與統合帳單，禁跑業務負載)"]
    Root --> SecOU["Security OU (核心安全與稽核)"]
    Root --> InfraOU["Infrastructure OU (共用基礎設施)"]
    Root --> WlOU["Workloads OU (業務工作負載)"]
    Root --> PolicyOU["Policy Staging OU (SCP 先行驗證)"]
    Root --> SandboxOU["Sandbox OU (開發實驗與嚴控預算)"]
    Root --> SuspOU["Suspended OU (停用帳戶隔離)"]

    SecOU --> LogAcc["Log Archive Account (不可變集中日誌封存)"]
    SecOU --> AuditAcc["Security / Audit Account (安全服務委派管理)"]
    InfraOU --> NetAcc["Network Account (集中網路與混合雲)"]
    InfraOU --> SharedAcc["Shared Services Account (共用平台工具)"]
    WlOU --> ProdOU["Prod OU (正式環境，嚴格防護欄)"]
    WlOU --> NonProdOU["Non-Prod / SDLC OU (開發與測試環境)"]
```

#### 何時該開新 AWS 帳戶 vs 只開新 VPC？

| 評估面向 | 拆分成獨立 AWS 帳戶（建議企業預設） | 僅在同帳戶內拆分 VPC |
| :--- | :--- | :--- |
| **權限與爆炸半徑** | **最強隔離**：預設無法互訪，單一帳戶誤刪或外洩不波及他處 | 需靠精細 IAM Policy 與標籤條件隔離，人為誤設定風險高 |
| **Service Quotas（配額）** | 各帳戶享有獨立配額，適合大規模或尖峰負載 | 所有團隊共用同一組區域配額，容易互相影響 |
| **法規與資料駐留** | 便於依國別／法規套用不同 OU 與 SCP 限制 | 難以只針對單一部門強制區分組織級政策 |
| **成本與分帳** | 透過 Consolidated Billing 天然按帳戶分帳 | 須高度依賴嚴格 Tagging 紀律才能拆帳 |
| **適用情境** | 不同業務團隊、正式 vs 非正式環境、高法規要求系統 | 相同團隊、相同生命週期與相同安全等級的微型元件 |

> **架構提示**：SCP 與 `Control Tower` 的部署單位通常是 **OU** 而非單一帳戶。若某個業務需要獨特的鬆綁或收緊規則，應優先調整 **OU 階層設計**，而不是到處為單一帳戶堆疊零散例外。

---

### 3.2 IAM Policy、SCP、Permissions Boundary 與跨帳戶角色

在 SAP-C03 考場中，多數安全治理題都在測試你是否真正理解 **「誰能授與權限」** 與 **「誰只是設下上限」**。

#### 四大機制定位
1. **IAM Identity-based Policy（身分型政策）**：附加在 IAM User、Group 或 Role 上，用來**實際授予**（Allow）或明確拒絕（Deny）權限。
2. **Service Control Policies (SCP)**：附加在 `AWS Organizations` 的 Root、OU 或成員帳戶上，用來定義該範圍內**允許執行的最大權限邊界（Guardrail）**。SCP **絕對不會主動授予任何權限**；即使 SCP 允許 `FullAWSAccess`，若主體沒有 IAM Policy 授權，依舊無法執行動作。
3. **IAM Permissions Boundary（權限邊界）**：附加在單一 IAM User 或 Role 上的受管政策，設定該身分**最高能擁有的有效權限上限**。企業最常用的場景是**委派管理（Delegated Administration）**：允許開發主管自行建立 Lambda 執行角色，但強制每個新建角色都必須掛上 Permissions Boundary，防止其建立出比自己更高權限的角色（避免 Privilege Escalation 權限提升）。
4. **IAM Identity Center（原 AWS SSO）與跨帳戶角色（Cross-Account Role）**：
   * 企業員工存取多個 AWS 帳戶時，應透過 **`IAM Identity Center`** 串接既有企業身分提供者（IdP），以 **Permission Sets** 集中分配多帳戶角色權限，取代在每個帳戶手動建立 IAM User 與長期 Access Keys。
   * 跨帳戶系統整合（例如外部稽核工具或第三方 SaaS 存取特定資源）應使用 **Cross-Account IAM Role（`sts:AssumeRole`）** 搭配 **Trust Policy（信任政策）**；若對象為第三方廠商，務必加上 **`sts:ExternalId` 條件鍵**，防範 **Confused Deputy（混淆代理人）** 風險。

#### 核心主比較表：IAM Policy vs SCP vs Permissions Boundary（SSOT）

> 本表為全教材關於 IAM、SCP 與 Permissions Boundary 的單一事實來源（SSOT）比較表；後續章節僅做引用，不重複展開。

| 比較維度 | IAM Identity-based Policy | Service Control Policies (SCP) | IAM Permissions Boundary |
| :--- | :--- | :--- | :--- |
| **附加對象** | IAM User、Group、Role | Organization Root、OU、成員帳戶 | 個別 IAM User 或 IAM Role（不可附加於 Group） |
| **能否主動授予權限？** | **可以**（唯一的身分授權來源之一） | **不可以**（僅設定最大權限上限） | **不可以**（僅設定單一身分的最大權限上限） |
| **與其他政策的評估關係** | 決定身分想做什麼；需與 SCP、Boundary 取**交集** | 與 IAM Policy 取**交集**；多層 OU 之間由上而下逐層限縮 | 與 IAM Policy 取**交集**（並仍受 SCP 限制） |
| **對 Management Account 效力** | **有效** | **無效**（永遠不受 SCP 限制） | **有效**（若該身分有附加 Boundary） |
| **對 Member Account Root 效力** | 不直接附加於 Root（Root 預設具完整權限） | **有效**（可限制成員帳戶 Root 禁止特定動作或區域） | 不適用（無法附加於 Root） |
| **對 Service-Linked Role (SLR) 效力** | 依 SLR 定義之權限執行 | **無效**（SCP 不會阻擋 AWS 受管 SLR 執行必要工作） | 不適用 |
| **對跨帳戶 Resource-Based Policy 效力** | 跨帳戶時須雙方各自允許（同帳戶內有例外） | **僅約束受管帳戶內之 IAM 主體**：受管帳戶主體向外呼叫他帳戶資源時，會受自身帳戶 SCP 約束；但外部帳戶主體透過 Resource-Based Policy 存取本帳戶資源時，本帳戶 SCP **不會**攔截該外部主體 | 僅限制該身分的 IAM 權限上限，不直接附加於資源本身 |
| **典型企業使用情境** | 賦予工程師或應用程式日常操作權限 | 禁止停用 CloudTrail、限制僅能部署核准區域、阻擋未授權服務 | 委派開發者自行建立 IAM Role，同時防止權限提升 |
| **常見錯誤認知** | 誤以為只要 IAM 給 `AdministratorAccess` 就能無視 SCP | 誤以為掛上 SCP 就能「取代 IAM」賦予員工存取權；或誤以為可限制管理帳戶 | 誤以為 Boundary 可以取代 IAM Role 的實際授權，或附加到 IAM Group |

#### SCP 設計策略：Deny-List vs Allow-List

| 策略類型 | 運作方式 | 優點 | 風險與維運考量 |
| :--- | :--- | :--- | :--- |
| **Deny-List（黑名單，多數企業預設）** | 保留 AWS 預設附加的 `FullAWSAccess` SCP，另行掛載「明確拒絕（Explicit Deny）」特定高風險動作的 SCP（例如禁止離開組織或關閉稽核日誌、禁止部署至未核准區域） | 新推出且無害的 AWS 服務不會立刻無法使用，維運負擔低 | 若漏列新服務的高風險動作，可能出現未預期的使用空間 |
| **Allow-List（白名單，高法規嚴控環境）** | 移除 `FullAWSAccess`，改為僅明確允許核准清單中的 AWS 服務與動作 | 控管極嚴格、只有通過內部資安審查的服務能被呼叫 | 每當 AWS 推出新功能或相依服務更新，都需要手動維護白名單，維運負擔高 |

> **跨帳戶補充 — Resource-Based Policy（資源型政策）**：附加在 S3 Bucket、KMS Key、SQS Queue 等資源上，直接指定「哪個 Principal 能存取此資源」。若跨帳戶呼叫，通常**信任方（資源端）與被信任方（呼叫端）皆須允許**，且無任何 Explicit Deny。關於 KMS 金鑰政策細節請見 [第 1 章（下）](#/cloud/aws/sap-c03/ch01b-security-compliance-pqc)。

---

### 3.3 IAM 策略評估邏輯（Policy Evaluation Logic）

評估單一請求是否放行時，永遠記住兩個鐵律：**（1）任何地方出現 Explicit Deny（明確拒絕），立即拒絕、無可翻盤**；**（2）預設為 Implicit Deny（隱式拒絕），必須通過每一層相關邊界且至少有一處 Explicit Allow**。

```mermaid
flowchart TD
    Start["收到 API 請求"] --> Deny{"任一適用政策包含 Explicit Deny?"}
    Deny -- "是" --> FinalDeny["最終結果：拒絕 (Explicit Deny 絕對優先)"]
    Deny -- "否" --> SCPCheck{"成員帳戶之適用 SCP 是否允許?"}
    SCPCheck -- "否" --> FinalDeny
    SCPCheck -- "是" --> ResOrId{"IAM Identity Policy 或同帳戶 Resource Policy 是否允許?"}
    ResOrId -- "否" --> FinalDeny
    ResOrId -- "是" --> BoundCheck{"是否附加 Permissions Boundary 且允許?"}
    BoundCheck -- "否 (有 Boundary 但未允許)" --> FinalDeny
    BoundCheck -- "是 (或無 Boundary)" --> SessCheck{"是否含 Session Policy 且允許?"}
    SessCheck -- "否 (有 Session Policy 但未允許)" --> FinalDeny
    SessCheck -- "是 (或無 Session Policy)" --> FinalAllow["最終結果：允許 (Allow)"]
```

* **跨帳戶評估簡化記法**：若帳戶 A 的 IAM Role 要存取帳戶 B 的資源，帳戶 A 的 Identity Policy（以及 A 的 SCP、Boundary）**必須允許**，同時帳戶 B 的 Resource-Based Policy 也**必須允許**，且兩側皆不得存在 Explicit Deny（注意：SCP 僅限制呼叫主體所屬之帳戶 A，不會限制來自外部帳戶的存取受帳戶 B 之 SCP 約束）。

---

### 3.4 AWS Control Tower 自動化防護欄（Guardrails / Controls）

手動維護數十個帳戶的 OU 建立、日誌轉送、SCP 推送與合規偵測非常容易出錯。**`AWS Control Tower`** 在 `AWS Organizations` 之上提供自動化 **Landing Zone** 編排、**Account Factory**（標準化新帳戶開立流程）以及開箱即用的 **Guardrails（防護欄，現官方亦稱 Controls）**。

#### Control Tower 三大防護欄比較表

| 防護欄類型 | 攔截／運作時機 | 底層實作機制 | 典型企業應用範例 | 優點與限制權衡 |
| :--- | :--- | :--- | :--- | :--- |
| **Preventive（預防性）** | **API 呼叫當下（部署前阻擋）** | **SCP**（`AWS Organizations`） | 禁止在成員帳戶關閉 CloudTrail、禁止在未核准區域啟動資源、禁止修改集中式治理角色 | 強制力最強，可確保不合規行為根本不會發生；但部分複雜條件（例如檢查某個資源標籤或欄位細節）難以單靠 SCP 表達 |
| **Detective（偵測性）** | **資源建立或變更後（持續稽核）** | **`AWS Config` Rules**（細部合規規則詳見 [ch01b](#/cloud/aws/sap-c03/ch01b-security-compliance-pqc)） | 偵測是否有 S3 儲存貯體被設為公開存取、偵測是否有未啟用加密的儲存磁碟區 | 涵蓋面廣、可追蹤歷史合規趨勢並觸發告警或補救；但無法在第一時間攔截違規資源建立 |
| **Proactive（主動性）** | **透過 IaC 部署資源之前** | **`AWS CloudFormation` Hooks**（IaC 佈建前驗證） | 在 CloudFormation 範本正式建立資源前，阻擋未啟用靜態加密或不符合企業標準設定的資源宣告 | 把合規左移（Shift-left）到 CI/CD 階段，避免先建後拆；但只攔截經由受支援 IaC 路徑發起的佈建，若繞過 IaC 直接呼叫 API 仍須仰賴 Preventive／Detective |

> **架構師最佳實踐**：三類防護欄不是「三選一」，而是**縱深防禦（Defense in Depth）** 的組合。高風險底線（如禁止刪除稽核日誌、限制核准區域）交給 **Preventive**；開發團隊自助部署前的範本檢查交給 **Proactive**；全組織資源狀態持續盤點交給 **Detective**（並可與 `ch01b` 討論的集中安全態勢服務整合）。

### 3.5 資源端護欄與資料邊界：RCP、宣告式政策與 ABAC

SCP 只約束**自己組織內的主體**。若某成員帳戶把 `S3` 貯體政策誤開給外部帳戶，SCP 攔不住該外部主體。SAP-C03 因此明確納入 **`Resource Control Policies (RCP)`**，從資源端補上這個缺口。

#### SCP vs RCP vs 宣告式政策比較表

| 比較維度 | SCP | RCP | 宣告式政策（Declarative Policies） |
| :--- | :--- | :--- | :--- |
| **約束對象** | 成員帳戶內的 IAM 主體 | 成員帳戶內的資源 | 服務本身的組態 |
| **能否攔截組織外主體** | 不能 | **能**（外部主體存取受管資源時生效） | 不適用（不以主體評估） |
| **能否授予權限** | 不能，只設定上限 | 不能，只設定上限 | 不涉及授權 |
| **對管理帳戶的效力** | 無效 | 無效（不影響管理帳戶內的資源） | 依政策附加範圍而定 |
| **涵蓋範圍** | 涵蓋大多數 AWS 服務動作 | **僅支援部分服務**（如 `S3`、`STS`、`KMS`、`SQS`、`Secrets Manager`），使用前須確認支援清單 | 僅支援特定服務屬性（如封鎖 VPC 網際網路存取、封鎖 AMI 公開共用） |
| **典型情境** | 禁止關閉稽核日誌、限制可用區域 | 即使貯體政策寫錯，也只允許組織內主體存取 | 強制維持基準組態，AWS 推出新 API 時仍有效 |
| **常見誤用** | 想用來擋外部帳戶讀取本組織資源 | 忘記為 AWS 服務主體與合法外部夥伴保留例外 | 當成 IAM 授權工具 |

> **設計重點**：以 RCP 建立「只信任本組織」的底線時，通常以 `aws:PrincipalOrgID` 判斷主體，並以 `aws:PrincipalIsAWSService` 排除 AWS 服務呼叫，避免阻斷日誌寫入等正常作業。上線前同樣要先在 **Policy Staging OU** 測試。

#### 資料邊界（Data Perimeter）的三個面向

資料邊界的目標是：**只有可信任的身分，能從預期的網路，存取可信任的資源**。單一政策無法全部達成，必須組合使用：

| 控制面向 | 要回答的問題 | 主要控制措施 |
| :--- | :--- | :--- |
| **身分邊界** | 存取我方資源的是不是本組織的主體？ | RCP、資源型政策（`aws:PrincipalOrgID`） |
| **資源邊界** | 我方主體是否把資料寫到外部帳戶？ | SCP、`VPC Endpoint Policy`（`aws:ResourceOrgID`） |
| **網路邊界** | 請求是否來自預期的網路？ | SCP 或 RCP 搭配 `aws:SourceVpc`、`aws:SourceIp`，並保留 AWS 服務代為呼叫的例外 |

* **`IAM Access Analyzer`** 負責**驗證**：找出開放給信任範圍（Zone of Trust）以外的資源，也能找出未使用的權限。它是分析工具，**不會主動封鎖**存取。
* **`AWS RAM`** 負責**受控共用**：在組織內共用 `Transit Gateway`、子網、Resolver 規則等資源，避免在每個帳戶重複建置。

#### ABAC 與 Session Policy

* **ABAC（屬性型存取控制）**：以標籤比對授權，例如只有 `Project` 標籤相同的主體才能操作該資源（`aws:PrincipalTag` 對 `aws:ResourceTag`）。專案頻繁增減時，不必逐一新增角色與政策。前提是必須用 SCP 或 Tag Policies **防止使用者任意修改標籤**，否則等同自行提升權限。
* **Session Policy**：呼叫 `AssumeRole` 時傳入，把該次工作階段的權限再縮小。它只能縮小，**無法擴大**角色原有權限。
* **SCIM**：`IAM Identity Center` 可透過 SCIM 自動同步 IdP 的使用者與群組，員工離職後能及時停用。SAML 2.0 負責登入聯合，SCIM 負責帳號佈建，兩者用途不同。

---

## 4. 實務情境判斷題／常見陷阱

### 情境題 1：SCP 效力邊界與評估邏輯陷阱

> 一家企業已啟用 `AWS Organizations`，並將安全團隊設計的「禁止在 `ap-northeast-1` 以外區域啟動 EC2 執行個體」SCP 附加到 Organization Root。上線後，安全主管卻回報兩項異常：（1）管理帳戶中的某名工程師依然成功在其他區域啟動了一台測試執行個體；（2）某成員帳戶內的開發主管擁有 `AdministratorAccess` IAM Policy，卻無法在非核准區域啟動執行個體。請問下列哪一項說明與改善方案最正確？
>
> - A. SCP 設定有誤：`AdministratorAccess` 應優先於 SCP 的拒絕規則，應修正政策，讓成員帳戶的管理員不受區域限制。
> - B. 成員帳戶的限制可以解除：為開發主管的角色附加允許全區域的 Permissions Boundary，即可讓該角色不受 SCP 的區域限制。
> - C. SCP 附加位置有誤：應改為直接附加至 Management Account，才能同時限制管理帳戶與所有成員帳戶在非核准區域建立資源。
> - D. 兩項行為皆符合設計：SCP 不限制 Management Account，應將其工作負載移至成員帳戶，並嚴格控管管理帳戶權限。

**正確答案：D**

* **解析**：
  * **為何正確**：SCP 的核心特性就是「**永遠不影響 Management Account**」，但「**會限制所有受其管轄的成員帳戶**（包含擁有 `AdministratorAccess` 的身分與成員帳戶 Root）」。因此異常（2）其實是正確運作，而異常（1）的根因是有人直接在 Management Account 跑業務工作負載。最佳做法是保持管理帳戶純淨，僅用於組織治理。
  * **干擾選項淘汰**：
    * **A**：觀念完全相反，SCP 的 Explicit Deny 與上限永遠無法被 IAM Policy 的 `AdministratorAccess` 推翻。
    * **B**：IAM Policy、Permissions Boundary 與 SCP 是取**交集**關係，Boundary 絕對不能突破 SCP 設下的上限。
    * **C**：即使把 SCP 直接掛在 Management Account，對管理帳戶本身依然無效。

### 情境題 2：Delegated Administration 與防權限提升

> 某大型電商企業的多個產品開發團隊皆擁有各自的 AWS 成員帳戶，為了加速開發，平台團隊想允許各團隊的資深工程師**自行建立 IAM Role** 供無伺服器函式使用。然而，資安部門強烈要求：這些自行建立的 IAM Role **絕對不能**取得修改 `AWS CloudTrail` 或讀取集中稽核儲存貯體的權限，也不得建立比資深工程師權限更大的角色。請問下列哪一組架構設計最符合需求且維運負擔較低？
>
> - A. 發給資深工程師具 `AdministratorAccess` 的共用長期金鑰，搭配書面規範與事後稽核，要求不得建立高權限角色或修改稽核設定。
> - B. 授予委派角色建立 IAM Role 的權限，並以條件鍵要求每個新角色都必須附加指定的 Permissions Boundary。
> - C. 移除各團隊建立角色的權限，改由中央資安團隊依工單審查需求，並在每週固定的維護時段統一手動建立、調整與停用各帳戶的角色。
> - D. 將 Permissions Boundary 附加至各團隊的 IAM Group，讓群組成員與其後續建立的角色自動繼承相同的權限上限。

**正確答案：B**

* **解析**：
  * **為何正確**：委派管理搭配 **Permissions Boundary**（以及 IAM Condition 強制新生角色必須掛載該 Boundary）是 AWS 解決「允許團隊自建角色但防止權限提升」的標準架構，同時兼顧敏捷性與低中央維運瓶頸。
  * **干擾選項淘汰**：
    * **A**：共用長期 Access Keys 與依賴人工自律嚴重違反安全性原則。
    * **C**：雖然安全，但造成嚴重開發瓶頸與中央手動維運負擔，並非最佳架構設計。
    * **D**：技術事實錯誤——**IAM Permissions Boundary 無法附加在 IAM Group 上**，只能附加於個別 IAM User 或 IAM Role。

### 情境題 3：多帳戶員工存取集中化與第三方跨帳戶安全整合

> 一家跨國保險公司近期併購了兩家子公司，組織內超過 40 個 AWS 帳戶，目前各帳戶仍散落數百組長期有效的 IAM User Access Keys。同時，公司委託一家外部資安 SaaS 廠商定期對指定帳戶進行自動化合規組態盤點。請問哪一種架構設計最符合 SAP-C03 的安全最佳實踐？
>
> - A. 員工透過 `IAM Identity Center` 串接既有 IdP；廠商使用跨帳戶 IAM Role，並在信任政策要求 `sts:ExternalId`。
> - B. 在每個帳戶建立同名 IAM User 供員工與廠商共用，啟用 MFA，並由工程師每季手動輪替密碼與 Access Key。
> - C. 員工透過 `IAM Identity Center` 登入；廠商則以 Management Account 的 Root 帳號集中盤點，以減少需要管理的角色。
> - D. 以附加在 Root 的單一 SCP 授予員工與廠商跨帳戶唯讀權限，取代 Permission Sets 與跨帳戶角色，並由管理帳戶集中維護與定期檢視。

**正確答案：A**

* **解析**：
  * **為何正確**：`IAM Identity Center` 消除了分散的長期 IAM User 與金鑰管理風險；對外部第三方廠商採用跨帳戶 Role 搭配 **`ExternalId`**，能有效防範 **Confused Deputy（混淆代理人）** 攻擊。
  * **干擾選項淘汰**：
    * **B**：分散管理大量長期憑證與共用帳號，維運成本高且風險極大。
    * **C**：共用 Management Account Root 屬於最嚴重的架構反模式。
    * **D**：**SCP 不會主動授予任何權限**，無法取代 IAM 授權或 Permission Sets。

### 情境題 4：Control Tower 防護欄（Guardrails）縱深選型

> 某受高度監管的企業導入 `AWS Control Tower` 管理上百個業務帳戶。安全長提出三項要求：（1）**絕對禁止**任何成員帳戶關閉核心日誌追蹤；（2）開發團隊透過 `CloudFormation` 範本部署基礎設施時，**在資源實際建立之前**就先擋下未符合加密標準的範本；（3）針對已經存在於帳戶中的既有資源，若有人手動變更設定導致偏離合規標準，能持續發出違規狀態提醒。下列防護欄組合何者最精準對應這三項要求？
>
> - A. （1）Detective（AWS Config Rules）、（2）Preventive（SCP）、（3）Proactive（CloudFormation Hooks）。
> - B. （1）Proactive（CloudFormation Hooks）、（2）Detective（AWS Config Rules）、（3）Preventive（SCP）。
> - C. （1）Preventive（SCP）、（2）Proactive（CloudFormation Hooks）、（3）Detective（AWS Config Rules）。
> - D. 三項皆使用 Preventive（SCP），以條件鍵檢查範本內容與既有資源，並由拒絕紀錄產生合規報表。

**正確答案：C**

* **解析**：
  * **為何正確**：
    * （1）絕對禁止關閉日誌 → API 層事前阻擋 → **Preventive（SCP）**。
    * （2）`CloudFormation` 部署前驗證 → IaC 佈建前左移檢查 → **Proactive（CloudFormation Hooks）**。
    * （3）持續盤點既有資源偏離 → 部署後持續稽核 → **Detective（AWS Config Rules）**。
  * **干擾選項淘汰**：
    * **A** 與 **B**：將三類防護欄的攔截時機與底層機制完全混淆。
    * **D**：SCP 無法單獨針對既有資源產生合規報表，也無法在範本送交建立資源前完整解析複雜的範本屬性細節，必須搭配三類防護欄形成縱深防禦。

### 情境題 5：防止組織外主體存取企業資料

> 某企業有兩百多個成員帳戶。稽核發現，曾有開發人員把 `S3` 貯體政策誤設為允許外部帳戶讀取。資安團隊要求：（1）即使未來再有人寫錯貯體政策，組織外的主體也**無法**讀取資料；（2）由中央統一套用，不依賴各帳戶自律；（3）不得影響 AWS 服務將日誌寫入貯體。下列哪一種做法最合適？
>
> - A. 在 Organization Root 附加 SCP，拒絕 `aws:PrincipalOrgID` 不符的主體執行 `s3:GetObject`。
> - B. 啟用 RCP 並附加至適當的 OU，拒絕不屬於本組織的主體存取 `S3`，同時為 AWS 服務主體保留例外。
> - C. 為所有開發人員的 IAM Role 加上 Permissions Boundary，禁止呼叫 `s3:GetObject` 與修改貯體政策。
> - D. 啟用 `IAM Access Analyzer` 並以整個組織為信任範圍，由它自動封鎖所有對外開放的貯體。

**正確答案：B**

* **解析**：
  * **為何正確**：RCP 從資源端設定權限上限，連組織外主體也受約束，且由組織集中套用。以 `aws:PrincipalIsAWSService` 保留例外，可避免中斷日誌寫入。
  * **干擾選項淘汰**：
    * **A**：SCP 只約束本組織成員帳戶的主體，外部帳戶的主體完全不受影響。
    * **C**：Permissions Boundary 只限制內部角色，擋不住外部主體，還會妨礙正常讀取。
    * **D**：Access Analyzer 只產生分析結果，本身不會封鎖存取，且屬於事後偵測。

---

### 常見陷阱與關鍵字判讀

| 常見陷阱描述 | 正確關鍵觀念 |
| :--- | :--- |
| 認為「把 `FullAWSAccess` SCP 拿掉會比較安全，但忘記補 Allow-List」 | 會導致整個 OU 內所有呼叫（含成員帳戶 Root）立即全面遭到隱式拒絕。變更 SCP 一律先在 **Policy Staging OU** 測試。 |
| 誤以為 SCP 會攔截 AWS Service-Linked Role (SLR) | SCP **不影響** Service-Linked Role，也不影響 Management Account。 |
| 誤以為「Explicit Allow」可以覆蓋「Explicit Deny」 | 評估邏輯中 **Explicit Deny 永遠優先**，無任何例外。 |
| 忘記跨帳戶呼叫需要「雙向允許」 | 除非少數同帳戶特例，跨帳戶存取資源需要呼叫方 IAM 政策與資源方 Resource-Based Policy 同時允許，且均不受 Explicit Deny / SCP 阻擋。 |
| 想用 SCP 阻擋外部帳戶讀取本組織的 `S3` 資料 | SCP 只約束組織內主體；資源端防護要用 **RCP**（並確認服務支援、保留 AWS 服務例外）。 |
| 把 `IAM Access Analyzer` 當成阻擋工具 | 它負責找出外部存取與未使用權限，**不會主動封鎖**；封鎖要靠 RCP、SCP 或資源型政策。 |

---

## 5. 本章對應免費資源與實作連結

本章引用之資源均來自官方文件、工作坊與免費學習資源（完整索引見 [SAP-C03 總覽](#/cloud/aws/sap-c03/overview)），請依序搭配閱讀與實作：

* **核心官方白皮書**：*Organizing Your AWS Environment Using Multiple Accounts* — 必讀！完整掌握多帳戶 OU 階層、Security / Log Archive 與 Infrastructure 帳戶設計原則。
* **影音課程**：freeCodeCamp / ExamPro YouTube（Andrew Brown）：*SAP-C02 完整課程*（Security & Organizations 章節）— 用於系統性複習 IAM、Organizations、SCP 與 SSO 基礎觀念。

> **版本差異提醒**：此來源基於 SAP-C02，請搭配 [SAP-C02 與 SAP-C03 差異比較頁](https://docs.aws.amazon.com/aws-certification/latest/solutions-architect-professional-03/sap-03-comparison.html) 補強 SAP-C03 新增或強化重點（包含領域二新增的 `AWS KMS` 後量子密碼學 `ML-DSA`／`ML-KEM`、威脅建模、`AWS Artifact` 資料駐留佐證，以及跨領域的 AI／`AgentCore`、Lakehouse 與低成本可觀測性）。

* **免費動手實作**：AWS Workshops：*Foundational Security, Identity, and Governance Workshop*（本章聚焦 **Control Tower 與 IAM** 實作；該工作坊中的 `Security Hub` 合規稽核部分將於 [第 1 章（下）](#/cloud/aws/sap-c03/ch01b-security-compliance-pqc) 銜接）。

> **資源清理與費用防呆提醒**：在個人 AWS 帳戶執行任何 AWS Workshops 實作前，建議先確認預算上限或使用獨立 Sandbox 帳戶；完成練習後**務必依照工作坊最後一章的清理步驟刪除所有建立之資源**（尤其留意 NAT Gateway、EKS 叢集、OpenSearch 等按小時／按流量計費的服務，避免產生非預期帳單）。完整清理清單與免費方案防呆請見 [附錄 A：實作環境與 12 週時程](#/cloud/aws/sap-c03/appx-a-sandbox-and-study-plan)。

* **速查比較筆記**：[Tutorials Dojo AWS Cheat Sheets](https://tutorialsdojo.com/aws-cheat-sheets/) — 本章重點閱讀 **IAM vs SCP vs Permissions Boundary**（另一組重點 **Secrets Manager vs Parameter Store** 請見 [第 1 章（下）](#/cloud/aws/sap-c03/ch01b-security-compliance-pqc)）。
* **銜接下一章**：完成治理骨架後，請前往 [第 1 章（下）：合規、資料駐留與 PQC](#/cloud/aws/sap-c03/ch01b-security-compliance-pqc) 掌握 `Security Hub`、`AWS Config`、`AWS Artifact`、資料駐留、威脅建模與 `AWS KMS` 後量子密碼學。

---

## 6. 自我檢核清單

- [ ] 我能獨立畫出包含 Management Account、Security OU（Log Archive / Audit）、Infrastructure OU、Workloads OU（Prod / Non-Prod）、Policy Staging、Sandbox 與 Suspended OU 的企業 Landing Zone 架構。
- [ ] 我能解釋為何不應在 Management Account 部署工作負載，以及何時應該拆分新帳戶而非只拆分新 VPC。
- [ ] 我能清楚比較 **IAM Identity-based Policy、SCP 與 Permissions Boundary** 在授權能力、Management Account 效力、Member Root 效力與 SLR 效力上的差異。
- [ ] 我能不看圖推演出含 Explicit Deny、SCP、Identity Policy、Permissions Boundary 與跨帳戶 Resource-Based Policy 的最終允許／拒絕結果。
- [ ] 我知道如何用 `IAM Identity Center` 取代長期 IAM User Access Keys，以及如何用 `sts:ExternalId` 保護第三方跨帳戶角色。
- [ ] 我能精準區分 `AWS Control Tower` 的 **Preventive（SCP）、Detective（AWS Config Rules）與 Proactive（CloudFormation Hooks）** 防護欄適用時機。
- [ ] 我能區分 **SCP（約束主體）、RCP（約束資源）與宣告式政策（維持服務組態）**，並能組合身分、資源、網路三種控制建立資料邊界。
- [ ] 我了解 ABAC、Session Policy 與 SCIM 的用途，且知道 ABAC 必須防止標籤遭任意修改。
- [ ] 我已了解本章與 [第 1 章（下）](#/cloud/aws/sap-c03/ch01b-security-compliance-pqc) 的分工，不會遺漏 `Security Hub`、`AWS Artifact`、資料駐留、威脅建模與 PQC 考點。

---

> **導覽**：[上一章：第 0 章：考綱對齊](#/cloud/aws/sap-c03/ch00-exam-alignment) ｜ [SAP-C03 總覽](#/cloud/aws/sap-c03/overview) ｜ [下一章：第 1 章（下）：合規、資料駐留與 PQC](#/cloud/aws/sap-c03/ch01b-security-compliance-pqc)
