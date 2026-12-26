# 附錄 A：實作環境、費用防呆與 12 週學習時程規劃

> **導覽**：[上一章：第 8 章：考前衝刺與弱點補強](#/cloud/aws/sap-c03/ch08-exam-sprint-review) ｜ [SAP-C03 總覽](#/cloud/aws/sap-c03/overview)

## 1. 本章學習目標

完成本附錄的規劃與檢核後，你將能夠：

- 依自身屬於 **AWS 新客戶**或**既有客戶**，善用官方 **AWS Free Tier** 免費方案與永久免費服務，安全建立備考練習用的沙盒環境。
- 避開 AWS Workshops 實作後最常見的「忘記刪除資源導致帳單爆增」陷阱，落實實作前後的費用防呆與清理流程。
- 依照 **12 週標準學習時程表**（涵蓋 `ch00` 至 `ch08` 全數章節），安排每週的閱讀、工作坊動手練習與模擬題檢討節奏。
- 根據自己的先備基礎與每週可用時間，彈性切換加速軌、標準軌或穩健軌，確保在考前把時間優先投入高配分領域與 SAP-C03 新增考點。

---

## 2. 對應考綱領域與配分

本附錄整合 SAP-C03 的實作環境防呆原則與 12 週學習時程規劃。它本身並非獨立的測驗領域，而是支撐全教材 **五大測驗領域** 的**實作治理與備考執行藍圖**：

| 支援面向 | 對應 SAP-C03 領域配分 | 在實作與時程規劃中的作用 |
| :--- | :--- | :--- |
| **多帳戶沙盒隔離與預算控制** | 領域二（25%）、領域三（15%） | 以實作體驗 Sandbox 帳戶隔離、費用上限與帳單警示習慣（深度 FinOps 工具詳見 [第 7 章](#/cloud/aws/sap-c03/ch07-cost-optimization)） |
| **核心架構動手驗證** | 領域一（25%）、領域五（20%）、領域四（15%） | 對應 4 個免費 AWS Workshops（治理安全、AgentCore、CloudFormation、One Observability）的部署與清理紀律 |
| **Out-of-Scope 實作提醒** | 不屬於考試範圍之四大禁區 | 實作時間嚴格聚焦架構整合、治理防護欄、IaC 與可觀測性；不耗費時間練習 OS 底層參數調校、AI/ML 模型訓練微調、數位鑑識或應用程式程式碼除錯 |

---

## 3. 核心架構觀念與決策對照表

### 3.1 AWS Free Tier 額度結構與沙盒帳戶安全衛生原則

依據 AWS 官方免費方案說明，備考期間可依你的 AWS 帳戶狀態選擇合適策略（本教材不杜撰未確認之個別服務單價或額外免費額度）：

* **新客戶（AWS Free Tier）**：註冊自動加入 **6 個月免費方案**，享 **註冊 US$100 + 探索最高 US$100（合計最高 US$200 抵用金，支援硬性支出上限）**。建議開啟硬性支出上限與預算提醒，把抵用金集中運用在 4 個官方免費 AWS Workshops 實作體驗。
* **既有客戶**：善用超過 **30 項「Always Free（永久免費）」服務** 的每月免費額度；針對需要短暫啟動付費資源的 Workshop，務必事先設定費用警示並於練習當下立即完成清理。
* **基本安全衛生習慣**：
  * **不要**在公司正式帳戶或存有重要資料的主帳戶執行學習用工作坊；可參考 [第 1 章（上）](#/cloud/aws/sap-c03/ch01a-multi-account-governance) 概念，為實驗用途準備獨立的 Sandbox 帳戶概念與最小權限。
  * 啟用 Root 帳號的 MFA，平時改以具備有限權限的身分登入操作；切勿把存取金鑰寫死在程式碼或上傳至公開儲存庫。

### 3.2 「費用防呆與學習節奏」核心比較表

| 實作／備考模式 | 適用對象 | 費用與風險控管方式 | 適合對應之章節／工作坊 | 關鍵注意事項與權衡 |
| :--- | :--- | :--- | :--- | :--- |
| **新客戶 6 個月免費方案沙盒** | 尚未註冊過個人 AWS 帳戶、想完整體驗 4 個工作坊的考生 | 合計最高 **US$200 抵用金**（註冊 US$100 + 探索最高 US$100），搭配**硬性支出上限** | [ch01a](#/cloud/aws/sap-c03/ch01a-multi-account-governance)、[ch01b](#/cloud/aws/sap-c03/ch01b-security-compliance-pqc)、[ch04](#/cloud/aws/sap-c03/ch04-genai-agentic-ai)、[ch06](#/cloud/aws/sap-c03/ch06-operational-excellence-observability) | 抵用金與 6 個月效期皆有限，仍應每次實作完立即清理，避免提早耗盡抵用金 |
| **既有客戶 Always Free 帳戶** | 已有 AWS 帳戶、偏好控制額外雲端支出的在職工程師 | 善用超過 **30 項 Always Free 服務**每月額度，並於付費工作坊前設定預算警示（參見 [ch07](#/cloud/aws/sap-c03/ch07-cost-optimization)） | [ch03](#/cloud/aws/sap-c03/ch03-cloud-native-lakehouse)、基礎 IAM／CloudFormation 練習 | 需明確區辨哪些資源屬永久免費、哪些屬按小時／按流量計費 |
| **短時集中 Workshop 衝刺** | 時間有限、希望週末一次跑完單一官方工作坊的考生 | 事前選定**單一區域（Region）** 部署；跑完立刻照最後一章清理步驟全數移除 | *Foundational Security*、*AgentCore*、*CloudFormation*、*One Observability* | **風險最高但實感最強**；最忌諱做到一半關電腦、隔週忘記清理 |
| **純閱讀＋架構圖推演（零帳單）** | 無法使用個人帳戶或預算極度吃緊的讀者 | 零雲端資源啟動（搭配閱讀官方文件、Cheat Sheets 與免費模擬題） | [ch00](#/cloud/aws/sap-c03/ch00-exam-alignment)、[ch02](#/cloud/aws/sap-c03/ch02-networking-hybrid-connectivity)、[ch05](#/cloud/aws/sap-c03/ch05-resilience-dr-migration)、[ch08](#/cloud/aws/sap-c03/ch08-exam-sprint-review) | 完全沒有意外帳單風險，但對 IaC、監控與 AgentCore 整合的畫面記憶較弱，建議搭配架構圖自畫演練 |

### 3.3 AWS Workshops 實作生命週期與資源清理清單

> **核心防呆原則**：在自己的 AWS 帳戶進行任何 `AWS Workshops` 實作後，**務必依照工作坊最後一章的清理步驟刪除所有資源**，特別是 **NAT Gateway、EKS 叢集、OpenSearch** 等按小時或按流量計費的服務。

```mermaid
flowchart LR
    S1["1. 實作前防呆 (確認免費方案／上限與單一區域)"] --> S2["2. 執行官方 Workshop (建議記錄所有建立之 Stack)"]
    S2 --> S3["3. 截圖與做架構筆記 (整理權衡重點)"]
    S3 --> S4["4. 依最後一章步驟清理 (優先刪除 NAT / EKS / OpenSearch)"]
    S4 --> S5["5. 跨區域與帳單複查 (確認無殘留執行中資源)"]
```

#### 實作後逐項清理檢查清單

| 資源類別 | 計費特性提醒（不列未確認單價） | 清理檢查重點 |
| :--- | :--- | :--- |
| **NAT Gateway** | 只要存在就會**按小時**計費，經過的流量另**按流量**計費（最常被遺忘的帳單來源） | 確認目標區域與 VPC 內所有 NAT Gateway 皆已刪除；同步釋放不再使用的 Elastic IP |
| **EKS 叢集與底層節點** | 控制平面與底層運算節點均持續**按小時**計費 | 先刪除相關工作負載與 Load Balancer，再刪除 Node Group 與 EKS 叢集本體 |
| **OpenSearch 網域** | 執行個體即使無查詢流量仍持續**按小時**計費 | 實作完成立即刪除測試用網域，確認狀態完成移除而非僅中斷操作 |
| **負載平衡器與 VPC 端點** | Load Balancer 與 VPC Interface Endpoint 等網路資源會持續產生運行或資料處理費用 | 檢查目標區域是否殘留 ALB/NLB、Interface Endpoint 或未掛載的 Elastic IP |
| **資料庫、運算與儲存殘留** | 執行中的 EC2/RDS/快取執行個體與未設保留期限之快照、儲存貯體或日誌群組可能持續累進費用 | 確認測試 EC2/RDS 終止（Terminate 而非僅 Stop）、刪除不再需要的 EBS 磁碟區／快照與測試用 Log Groups |
| **IaC 與多區域殘留** | 透過 `CloudFormation` 建立之堆疊若刪除失敗（`DELETE_FAILED`），底層付費資源可能仍活著 | 檢查 CloudFormation Stacks 與 StackSets 狀態是否真正完成刪除，並切換確認是否曾在其他 Region 誤建資源 |
| **AI / 可觀測性相關資源** | *AgentCore* 與 *One Observability Workshop* 可能同時建立多項追蹤、指標、託管服務或 API 資源 | 嚴格對照各工作坊最後一章的 Cleanup 指引逐項核對移除，並於次日檢視帳單儀表板確認無異常增量 |

### 3.4 建議學習時程規劃表（以 12 週為例）

下表整理 12 週標準備考節奏，並直接連結本教材全部章節：

| 週次 | 對應本教材章節 | 對應考綱重心 | 每週核心任務 |
| :--- | :--- | :--- | :--- |
| **第 1 週** | [第 0 章：考綱對齊與基準線測試](#/cloud/aws/sap-c03/ch00-exam-alignment) | 全領域導論與基準線 | 讀完 SAP-C03 官方考綱與差異比較頁，完成 Skill Builder 1 小時導覽與免費 20 題摸底測驗 |
| **第 2–3 週** | [第 1 章（上）：多帳戶治理](#/cloud/aws/sap-c03/ch01a-multi-account-governance) ＋ [第 1 章（下）：合規、資料駐留與 PQC](#/cloud/aws/sap-c03/ch01b-security-compliance-pqc) | 領域二（25%） | 精熟多帳戶治理、SCP、Control Tower、合規稽核、資料駐留、威脅建模與 KMS 後量子密碼學；完成 *Foundational Security, Identity, and Governance Workshop*（實作後立即清理） |
| **第 4–5 週** | [第 2 章：進階網路與混合雲](#/cloud/aws/sap-c03/ch02-networking-hybrid-connectivity) | 領域一、二基礎 | 精熟 VPC、TGW、Direct Connect、網路防火牆、Route 53 Resolver、PrivateLink 與邊緣加速三組主比較表 |
| **第 6–7 週** | [第 3 章：雲端原生與資料湖倉](#/cloud/aws/sap-c03/ch03-cloud-native-lakehouse) | 領域一（25%） | 掌握無伺服器、事件驅動、跨區資料庫與儲存策略，重點補強 `Lake Formation`、`Apache Iceberg` 與 `AWS Clean Rooms` |
| **第 8 週** | [第 4 章：GenAI 與 Agentic AI](#/cloud/aws/sap-c03/ch04-genai-agentic-ai) | SAP-C03 新增核心 | 掌握 `Amazon Bedrock`、`SageMaker AI`、RAG、Guardrails、Token 監控與成本最佳化；完成 *Getting started with AgentCore* 工作坊（實作後立即清理） |
| **第 9 週** | [第 5 章：韌性、DR 與遷移](#/cloud/aws/sap-c03/ch05-resilience-dr-migration) | 領域四（15%） | 精讀 DR 四大策略白皮書與 *AWS Prescriptive Guidance* 遷移波次規劃（Wave Planning），熟練遷移工具鏈選型 |
| **第 10 週** | [第 6 章：營運卓越與可觀測性](#/cloud/aws/sap-c03/ch06-operational-excellence-observability) ＋ [第 7 章：成本最佳化架構設計](#/cloud/aws/sap-c03/ch07-cost-optimization) | 領域五（20%）、領域三（15%） | 完成 *AWS CloudFormation Workshop* 與 *One Observability Workshop*（實作後立即清理）；精讀 Well-Architected 成本最佳化支柱與計費工具比較 |
| **第 11–12 週** | [第 8 章：考前衝刺與弱點補強](#/cloud/aws/sap-c03/ch08-exam-sprint-review) | 180 分鐘耐力與總複習 | 刷免費模擬題練配速與刪去法、掃視 Cheat Sheets 混淆表、重做官方 20 題 SAP-C03 樣題與弱點回查 |

#### 彈性調整參考（依基礎與可用時間）

| 學習情境 | 建議總週數 | 節奏調整重點 |
| :--- | :--- | :--- |
| **加速軌**（已具實務多帳戶與混合雲經驗） | 8 週 | 壓縮第 2–5 週基礎影音複習時間；把省下時間集中於 SAP-C03 新主題（`ch01b` PQC/資料駐留、`ch03` Lakehouse、`ch04` GenAI/AgentCore、`ch06` 低成本可觀測性）與模擬題配速 |
| **標準軌**（具備 SAA-C03 基礎之在職學習者） | **12 週** | 嚴格依上方 12 週主表推進，週末安排一個集中實作時段並當場完成資源清理 |
| **穩健軌**（缺乏多帳戶或混合雲實戰經驗） | 16 週 | 將第 2–3 週（領域二 25%）、第 4–5 週（網路基礎）與第 6–7 週（領域一 25%）各多保留 1 週消化白皮書與架構圖，確保基礎穩固再進入衝刺 |

---

## 4. 實務情境判斷題／常見陷阱

### 情境題 1：AWS Workshop 實作後費用防呆判斷

> 一位已有 AWS 帳戶（既有客戶）的工程師，週末在個人帳戶的測試區域執行了 *One Observability Workshop* 與相關網路練習，途中建立了 EKS 叢集、OpenSearch 網域、NAT Gateway 以及多組 CloudWatch Log Groups。星期天晚上時間倉促，他僅停掉（Stop）了幾台 EC2 執行個體就關閉電腦，認為「沒有人連線使用就不會產生費用」。請問他應該立刻採取哪一項正確處置？
>
> - A. 無須處理：EKS、OpenSearch 與 NAT Gateway 都包含在超過 30 項 Always Free 服務中，沒有流量就不會計費。
> - B. 保留現有資源並開啟預算警報，等 6 個月免費方案到期時，由 AWS 自動清除所有資源並免除期間費用。
> - C. 刪除工作坊建立的所有 IAM Role 與 Policy，讓 NAT Gateway、EKS 叢集與 OpenSearch 網域因失去權限而自動終止，並停止計費。
> - D. 依工作坊步驟刪除 NAT Gateway、EKS 叢集與 OpenSearch 網域，確認 Stack 已刪除，並跨區域檢查殘留資源。

**正確答案：D**

* **解析**：
  * **為何正確**：**NAT Gateway、EKS 叢集與 OpenSearch** 屬於只要存在即持續按小時（或按流量）計費的服務，單純停掉 EC2 根本不會停止這些服務計費。唯有依照官方工作坊的清理步驟逐項移除，並驗證 CloudFormation 堆疊與多區域狀態，才能確實止血。
  * **干擾選項淘汰**：
    * **A**：Always Free 僅涵蓋特定超過 30 項服務的每月免費額度，**不等於**上述高耗費資源無條件免費。
    * **B**：該工程師是既有客戶，不適用新客戶 6 個月免費方案，而且即使有免費抵用金，未清理的資源仍會持續消耗額度甚至超出上限。
    * **C**：刪除 IAM Role 只會讓授權失效（甚至可能導致某些 CloudFormation Stack 刪除失敗），**絕對不會**自動移除底層的 NAT Gateway、EKS 或 OpenSearch。

### 情境題 2：12 週備考時間壓縮時的優先順序決策

> 一位在職架構師照著 12 週計畫備考，但第 6–8 週因公司上線專案嚴重延誤，進入第 9 週時只剩最後 **4 週** 要上考場，且尚未讀完第 4、5、6、7 章。若他想最大化及格機率，下列哪一種補救策略最合理？
>
> - A. 以倍速看完整套舊版 SAP-C02 課程，鞏固共通的基礎觀念；SAP-C03 新增重點與官方 20 題樣題則略過不做。
> - B. 取消模擬題配速訓練，改用四週深入練習 Python 程式除錯與模型權重微調，以應付可能出現的冷門技術題。
> - C. 依配分與新增重點，先讀第 4 至 7 章的核心比較表，並保留最後兩週做計時模擬題、總複習與官方樣題。
> - D. 只複習配分最高的領域一與領域二，把這兩個領域練到接近滿分，其餘三個領域在考場上以刪去法作答。

**正確答案：C**

* **解析**：
  * **為何正確**：SAP-C03 及格線為 **750 / 1,000 分**，五大領域缺一不可。時間壓縮時應立即切回「**核心決策比較表＋SAP-C03 差異重點＋官方樣題＋配速訓練**」的高投資報酬率策略，既補足領域三、四、五與 GenAI 核心，又守住 180 分鐘／75 題的解題耐力。
  * **干擾選項淘汰**：
    * **A**：純刷舊版 SAP-C02 影音會完全漏掉 SAP-C03 新增的 GenAI、`AgentCore`、Token 監控、PQC 與 Lakehouse 重點，且缺乏主動解題檢討。
    * **B**：把寶貴時間花在 Out-of-Scope 禁區（程式碼除錯、模型微調），屬於嚴重的資源錯配。
    * **D**：領域一與領域二合計只佔 **50%**，忽略另外 **50%** 的領域三、四、五幾乎不可能達到 750 分及格標準。

### 常見陷阱整理

| 常見陷阱 | 造成的後果 | 預防對策 |
| :--- | :--- | :--- |
| **只在主畫面關掉瀏覽器或只 Stop EC2** | NAT Gateway、EKS 叢集、OpenSearch 持續按小時計費 | 設下個人規矩：「**沒照清理步驟刪完並複查，就不算完成該工作坊**」 |
| **跨區域切換後忘記原本部署在哪個 Region** | 以為資源已清空，其實別的區域還在跑測試叢集 | 整套備考練習統一固定在單一慣用 Region（除多區域 DR 練習外），並記錄部署清單 |
| **過度追求把每個免費資源從頭看到尾** | 第 10 週還沒進模擬題，缺乏 180 分鐘耐力與長題幹刪去法 | 嚴守 12 週里程碑；以 [ch00](#/cloud/aws/sap-c03/ch00-exam-alignment) 摸底弱點決定深淺 |
| **忽略新客戶 6 個月與探索抵用金規則** | 未設定硬性支出上限或錯過探索條件，誤以為無限免費 | 開帳即檢查抵用金效期與支出上限提醒（上限總計最高 US$200） |

---

## 5. 本章對應免費資源與實作連結

本附錄彙整實作防呆原則與全套 4 個官方免費工作坊清單：

* **核心官方考綱與差異**：
  * [SAP-C03 官方考綱 (Exam Guide)](https://docs.aws.amazon.com/aws-certification/latest/solutions-architect-professional-03/solutions-architect-professional-03.html)
  * [SAP-C02 與 SAP-C03 差異比較頁](https://docs.aws.amazon.com/aws-certification/latest/solutions-architect-professional-03/sap-03-comparison.html)
* **成本最佳化與治理框架**：[AWS Well-Architected Framework（繁體中文版）](https://docs.aws.amazon.com/zh_tw/wellarchitected/latest/framework/the-pillars-of-the-framework.html)（搭配 [第 7 章](#/cloud/aws/sap-c03/ch07-cost-optimization) 深化成本管理思維）。
* **全教材對應之 4 個 AWS Workshops（實作時程索引）**：
  1. *Foundational Security, Identity, and Governance Workshop* — 建議第 2–3 週執行（對應 [ch01a](#/cloud/aws/sap-c03/ch01a-multi-account-governance)、[ch01b](#/cloud/aws/sap-c03/ch01b-security-compliance-pqc)）。
  2. *Getting started with AgentCore* — 建議第 8 週執行（對應 [ch04](#/cloud/aws/sap-c03/ch04-genai-agentic-ai)）。
  3. *AWS CloudFormation Workshop* — 建議第 10 週執行（對應 [ch06](#/cloud/aws/sap-c03/ch06-operational-excellence-observability)）。
  4. *One Observability Workshop* — 建議第 10 週執行（對應 [ch06](#/cloud/aws/sap-c03/ch06-operational-excellence-observability)）。

> **資源清理與費用防呆提醒**：以上 4 個 AWS Workshops 若在個人 AWS 帳戶執行，務必先確認免費額度／硬性支出上限與獨立沙盒環境；每完成一個工作坊後，**請立即依照該工作坊最後一章的清理步驟刪除所有建立之資源**，特別要複查 **NAT Gateway、EKS 叢集、OpenSearch** 等按小時／按流量計費服務，並確認 CloudFormation Stacks 與跨區域皆無殘留資源。

* **全教材章節快速回顧入口**：[ch00](#/cloud/aws/sap-c03/ch00-exam-alignment) ｜ [ch01a](#/cloud/aws/sap-c03/ch01a-multi-account-governance) ｜ [ch01b](#/cloud/aws/sap-c03/ch01b-security-compliance-pqc) ｜ [ch02](#/cloud/aws/sap-c03/ch02-networking-hybrid-connectivity) ｜ [ch03](#/cloud/aws/sap-c03/ch03-cloud-native-lakehouse) ｜ [ch04](#/cloud/aws/sap-c03/ch04-genai-agentic-ai) ｜ [ch05](#/cloud/aws/sap-c03/ch05-resilience-dr-migration) ｜ [ch06](#/cloud/aws/sap-c03/ch06-operational-excellence-observability) ｜ [ch07](#/cloud/aws/sap-c03/ch07-cost-optimization) ｜ [ch08](#/cloud/aws/sap-c03/ch08-exam-sprint-review)。

---

## 6. 自我檢核清單

- [ ] 我已確認自己屬於 **AWS 新客戶**（6 個月免費方案、註冊 US$100 + 探索最高 US$100 = 合計最高 US$200 抵用金、支援硬性支出上限）或**既有客戶**（超過 30 項 Always Free 永久免費服務），並採取對應防呆策略。
- [ ] 我已養成實作前固定單一區域、並於實作後依工作坊最後一章完整清理資源的習慣。
- [ ] 我清楚記得 **NAT Gateway、EKS 叢集、OpenSearch** 等資源會按小時或按流量持續計費，不能只靠關閉 EC2 或關掉瀏覽器停止計費。
- [ ] 我已根據自己的基礎與每週可用時間，選定 8 週加速軌、12 週標準軌或 16 週穩健軌，並將每週目標對應到 `ch00`–`ch08` 章節。
- [ ] 我已在行事曆預留最後 2 週給 [第 8 章](#/cloud/aws/sap-c03/ch08-exam-sprint-review) 的 180 分鐘耐力配速訓練、Cheat Sheets 總複習與重做官方 20 題 SAP-C03 樣題。

---

> **導覽**：[上一章：第 8 章：考前衝刺與弱點補強](#/cloud/aws/sap-c03/ch08-exam-sprint-review) ｜ [SAP-C03 總覽](#/cloud/aws/sap-c03/overview)
