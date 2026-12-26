# AWS SAP-C03 總覽、考綱與章節導覽

> 本系列整理 **AWS Certified Solutions Architect - Professional（SAP-C03）** 進階架構筆記，預設讀者已具備 **SAA-C03** 同等雲端基礎（基礎服務速查請見左側「核心服務（SAA-C03）」或 [AWS 總覽](#/cloud/aws/overview)）。
> 全系列共 **11 份**可獨立閱讀的繁體中文 Markdown 筆記，採「學習目標 → 考綱配分 → 核心觀念與決策對照表 → 實務情境判斷題 → 免費資源 → 自我檢核」結構編排。

## 考試基礎資訊總覽

| 項目 | 規格說明 |
| :--- | :--- |
| **版本轉換時程** | 舊版 SAP-C02 已於 **2026-11-16** 退役；新版 **SAP-C03** 自 **2026-11-17** 起全面實施 |
| **考試時間與題數** | **180 分鐘／75 題**（65 題計分、10 題不計分實驗題） |
| **及格標準** | 量表分數 100–1,000，達 **750 分**及格 |
| **建議先備程度** | 具備 SAA-C03 同等雲端基礎與實務概念 |
| **報名費用** | **US$300**（非英語母語者可依規則申請延長 30 分鐘作答） |

### 五大測驗領域配分

| 領域編號 | 領域名稱 | 配分 | 主要對應章節 |
| :--- | :--- | :---: | :--- |
| **領域一** | 雲端原生架構設計與實作（Architecture Design and Implementation Built for the Cloud） | **25%** | [第 2 章](#/cloud/aws/sap-c03/ch02-networking-hybrid-connectivity)（基礎）、[第 3 章](#/cloud/aws/sap-c03/ch03-cloud-native-lakehouse)、[第 4 章](#/cloud/aws/sap-c03/ch04-genai-agentic-ai)（跨領域） |
| **領域二** | 安全、合規與治理（Security, Compliance, and Governance） | **25%** | [第 1 章（上）](#/cloud/aws/sap-c03/ch01a-multi-account-governance)、[第 1 章（下）](#/cloud/aws/sap-c03/ch01b-security-compliance-pqc)、[第 2 章](#/cloud/aws/sap-c03/ch02-networking-hybrid-connectivity)（基礎）、[第 4 章](#/cloud/aws/sap-c03/ch04-genai-agentic-ai)（跨領域） |
| **領域三** | 成本最佳化架構設計（Cost-Optimized Architecture Design） | **15%** | [第 7 章](#/cloud/aws/sap-c03/ch07-cost-optimization)、[第 4 章](#/cloud/aws/sap-c03/ch04-genai-agentic-ai)（AI 成本主章） |
| **領域四** | 韌性、遷移與業務持續性（Resilience, Migration, and Business Continuity） | **15%** | [第 5 章](#/cloud/aws/sap-c03/ch05-resilience-dr-migration) |
| **領域五** | 營運卓越與自動化（Operational Excellence and Automation） | **20%** | [第 6 章](#/cloud/aws/sap-c03/ch06-operational-excellence-observability) |

> **範圍外（Out-of-Scope）界線**：SAP-C03 **不測驗**作業系統底層調校、AI/ML 模型訓練與微調、資安事件數位鑑識，以及應用程式程式碼除錯。

## 教材目錄與建議閱讀動線

全書採線性導覽順序（每章頁首與頁尾皆附「上一章／SAP-C03 總覽／下一章」連結），可直接從第 0 章依序閱讀，亦可依弱點領域單章跳讀：

| 順序 | 章節 | 頁面連結 | 主責領域／角色 | 重點關鍵字與核心主比較表 |
| :---: | :--- | :--- | :--- | :--- |
| 1 | **第 0 章** | [考綱對齊與基準線測試](#/cloud/aws/sap-c03/ch00-exam-alignment) | 導論與基礎 | 考試規格、SAP-C02 vs SAP-C03 差異表、Well-Architected 六大支柱權衡、Out-of-Scope 界線 |
| 2 | **第 1 章（上）** | [企業級多帳戶治理、IAM 與 SCP](#/cloud/aws/sap-c03/ch01a-multi-account-governance) | 領域二（25%） | AWS Organizations、OU 階層、Control Tower 防護欄、**IAM vs SCP vs Permissions Boundary**、RCP 與資料邊界 |
| 3 | **第 1 章（下）** | [集中合規稽核、資料駐留、威脅建模與後量子密碼學](#/cloud/aws/sap-c03/ch01b-security-compliance-pqc) | 領域二（25%） | Security Hub、Config、AWS Artifact、資料駐留、威脅建模、**Secrets Manager vs Parameter Store**、**KMS `ML-DSA` / `ML-KEM`**、工作負載身分、Security Lake |
| 4 | **第 2 章** | [進階網路架構與混合雲連線](#/cloud/aws/sap-c03/ch02-networking-hybrid-connectivity) | 領域一、二基礎 | Transit Gateway、RAM、**Direct Connect vs VPN**、**Interface vs Gateway Endpoint**、**CloudFront vs Global Accelerator**、Network Firewall、VPC Lattice、Cloud WAN |
| 5 | **第 3 章** | [雲端原生架構、現代化應用與資料湖倉](#/cloud/aws/sap-c03/ch03-cloud-native-lakehouse) | 領域一（25%） | 運算／無伺服器、事件驅動與背壓、全球資料庫、**Lake Formation + Apache Iceberg + AWS Clean Rooms**、容器平台、多租戶、專用資料庫 |
| 6 | **第 4 章** | [GenAI 與 Agentic AI 架構整合與成本治理](#/cloud/aws/sap-c03/ch04-genai-agentic-ai) | SAP-C03 新增核心 | **Bedrock vs SageMaker AI**、RAG、Guardrails、**Batch Inference / Prompt Caching / 分層路由 / Token 監控**、**AgentCore**、服務層級與品質評估 |
| 7 | **第 5 章** | [韌性、災難復原與大規模遷移策略](#/cloud/aws/sap-c03/ch05-resilience-dr-migration) | 領域四（15%） | **DR 四策略與 RTO/RPO**、7Rs、Wave Planning、**MGN / DMS / DataSync / Snow Family**、Resilience Hub / FIS / ARC |
| 8 | **第 6 章** | [營運卓越、IaC 自動化與低成本可觀測性](#/cloud/aws/sap-c03/ch06-operational-excellence-observability) | 領域五（20%） | CloudFormation `StackSets` / Hooks / Drift、CDK、跨帳戶管線、容錯模式、藍綠／金絲雀、**低成本可觀測性（CloudWatch / X-Ray / AMP）** |
| 9 | **第 7 章** | [成本最佳化架構設計](#/cloud/aws/sap-c03/ch07-cost-optimization) | 領域三（15%） | FinOps、**On-Demand / Savings Plans / RI / Spot**、S3 Intelligent-Tiering、NAT Gateway 與 Egress 止血、CUR / Budgets / Compute Optimizer、Cost Categories |
| 10 | **第 8 章** | [考前衝刺、解題耐力與弱點補強](#/cloud/aws/sap-c03/ch08-exam-sprint-review) | 跨領域總衝刺 | 180 分鐘 75 題配速、長題幹關鍵字判讀、高混淆服務總複習矩陣、考前 2–4 週計畫 |
| 11 | **附錄 A** | [實作環境防呆與 12 週學習時程規劃](#/cloud/aws/sap-c03/appx-a-sandbox-and-study-plan) | 實作與讀書計畫 | AWS Free Tier 額度規則、Workshop 費用清理清單、12 週學習時程表 |

## SAP-C03 新增與強化重點快速跳轉

* **GenAI / Agentic AI 與 Token 成本治理**：[`Amazon Bedrock`、`AgentCore`、`Prompt Caching`、`Batch Inference`、Token 監控](#/cloud/aws/sap-c03/ch04-genai-agentic-ai)（基礎概念另可搭配 [AIF-C01 生成式 AI 筆記](#/cloud/aws/ai-ml-foundations)）
* **後量子密碼學（PQC）**：[`AWS KMS` `ML-DSA`（數位簽章）與 `ML-KEM`（金鑰封裝）](#/cloud/aws/sap-c03/ch01b-security-compliance-pqc)
* **現代化資料湖倉與隱私協作**：[`AWS Lake Formation`、`Apache Iceberg`、`AWS Clean Rooms`](#/cloud/aws/sap-c03/ch03-cloud-native-lakehouse)
* **資料駐留與合規佐證**：[`AWS Artifact`、資料駐留管控、威脅建模（Threat Modeling）](#/cloud/aws/sap-c03/ch01b-security-compliance-pqc)
* **低成本可觀測性**：[`CloudWatch` 分層與保留期、`X-Ray` 取樣、`AMP` 成本治理](#/cloud/aws/sap-c03/ch06-operational-excellence-observability)
* **資源端護欄與資料邊界**：[`RCP`、宣告式政策、ABAC](#/cloud/aws/sap-c03/ch01a-multi-account-governance)
* **服務網路與全球網路**：[`VPC Lattice`、`Cloud WAN`、`VPC IPAM`](#/cloud/aws/sap-c03/ch02-networking-hybrid-connectivity)
* **韌性驗證與自動化復原**：[`Resilience Hub`、`FIS`、`ARC`](#/cloud/aws/sap-c03/ch05-resilience-dr-migration)

## 免費資源使用原則與費用防呆提醒

* **官方免費連結**：
  * [SAP-C03 官方考綱 (Exam Guide)](https://docs.aws.amazon.com/aws-certification/latest/solutions-architect-professional-03/solutions-architect-professional-03.html)
  * [SAP-C02 與 SAP-C03 差異比較頁](https://docs.aws.amazon.com/aws-certification/latest/solutions-architect-professional-03/sap-03-comparison.html)
  * [AWS Well-Architected Framework（繁體中文版）](https://docs.aws.amazon.com/zh_tw/wellarchitected/latest/framework/the-pillars-of-the-framework.html)
  * [Tutorials Dojo AWS Cheat Sheets](https://tutorialsdojo.com/aws-cheat-sheets/)
* **舊版（SAP-C02）免費資源使用提醒**：
  * `freeCodeCamp / ExamPro YouTube（Andrew Brown）：SAP-C02 完整課程`、`adavoudi.info/aws-sap`、`BrainyBee Learn (SAP-C02)`、`Sector201 (SAP-C02)` 均於引用章節附上版本差異提醒，請務必搭配 [SAP-C02 與 SAP-C03 差異比較頁](https://docs.aws.amazon.com/aws-certification/latest/solutions-architect-professional-03/sap-03-comparison.html) 補強新增考點。
  * 本教材不引用任何轉儲考古題（Exam Dump）網站，且不杜撰個別服務單價或折扣百分比。
* **實作費用防呆**：
  * 新客戶享 6 個月免費方案（註冊 US$100 + 探索最高 US$100，合計最高 US$200 抵用金，支援硬性支出上限）；既有客戶可善用超過 30 項 Always Free 服務。
  * 完成任何 `AWS Workshops` 實作後，請務必依最後一章清理 NAT Gateway、EKS 叢集、OpenSearch 等按小時／按流量計費資源（詳見 [附錄 A](#/cloud/aws/sap-c03/appx-a-sandbox-and-study-plan)）。
* **複核紀錄（2026-12-26）**：已對照官方考綱與 AWS 文件校正領域編號、連結、情境題與服務資訊，並依官方考綱補充第 1 至 7 章缺漏主題；正式設計與備考前仍請以 AWS 官方文件與 Service Quotas 主控台為準。
