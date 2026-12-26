# 第 2 章：進階網路架構與混合雲連線

> **導覽**：[第 1 章（下）：合規、資料駐留與 PQC](#/cloud/aws/sap-c03/ch01b-security-compliance-pqc) ｜ [SAP-C03 總覽](#/cloud/aws/sap-c03/overview) ｜ [第 3 章：雲端原生與資料湖倉](#/cloud/aws/sap-c03/ch03-cloud-native-lakehouse)

## 1. 本章學習目標

完成本章後，你應能針對多帳戶、跨區域與地端混合雲場景，完成以下進階網路架構決策：

* **規劃具擴充性的 VPC 與 IP 位址架構**：避免 CIDR 重疊衝突，掌握 Secondary CIDR 擴充、IPv6 雙堆疊規劃以及 `VPC Peering` 的非傳遞性路由限制。
* **設計企業級 `AWS Transit Gateway (TGW)` 輻射狀拓撲**：運用多組 Route Table 進行環境分段隔離（Production / Non-Prod / Shared Services / Inspection），透過 `AWS RAM` 跨帳戶共用 TGW，並掌握跨 AZ 集中檢測所需的 Appliance Mode。
* **權衡混合雲連線與冗餘加密方案**：熟記 **`AWS Direct Connect` vs `Site-to-Site VPN`** 主比較表（SSOT），能結合 `Direct Connect Gateway (DXGW)`、VIF 選型、`MACsec` 與 `VPN over DX` 設計高可用且具傳輸加密的混合雲骨幹。
* **建置縱深防禦的網路過濾架構**：準確區分 **`Security Groups` vs `Network ACL (NACL)` vs `AWS Network Firewall`**，並設計集中式流量檢測 VPC。
* **解決混合雲 DNS 解析難題**：正確區分 `Route 53 Resolver` 的 Inbound Endpoint 與 Outbound Endpoint 方向，並透過 `AWS RAM` 跨帳戶共用轉發規則。
* **掌握私有連線與全球流量加速選型**：熟記 **`VPC Interface Endpoint (PrivateLink)` vs `Gateway Endpoint`** 及 **`Amazon CloudFront` vs `AWS Global Accelerator`** 兩組主比較表（SSOT），能依據協定、快取、固定 IP、地端存取與成本考量精準選型。
* **選擇服務層與全球網路方案**：判斷何時採用 `VPC Lattice`、`Cloud WAN`、`VPC IPAM` 與 IPv6 轉換機制。

---

## 2. 對應考綱領域與配分

* **考試版本基準**：SAP-C02 已於 **2026-11-16** 退役，SAP-C03 自 **2026-11-17** 全面實施（考試 **180 分鐘／75 題**，含 **65 題計分題、10 題不計分實驗題**；量表分數 100–1,000，達 **750 分**及格；報名費 **US$300**，非英語母語者可依規則申請延長 30 分鐘）。
* **對應領域與定位**：依 [SAP-C03 官方考綱](https://docs.aws.amazon.com/aws-certification/latest/solutions-architect-professional-03/solutions-architect-professional-03.html) 編號，本章為兩大高權重領域之核心基礎：
  * **領域一：雲端原生架構設計與實作 — 25%**（VPC、私有連線、全球加速與跨區路由）
  * **領域二：安全、合規與治理 — 25%**（網路分段隔離、流量過濾、混合雲加密連線）
  * 亦間接支撐 **領域三：成本最佳化架構設計 — 15%**（例如減少 NAT Gateway 處理費與降低 Egress 流量費，成本量化決策交叉連結至 [第 7 章：成本最佳化架構設計](#/cloud/aws/sap-c03/ch07-cost-optimization)）及 **領域四：韌性、遷移與業務持續性 — 15%**（詳見 [第 5 章：韌性、DR 與遷移](#/cloud/aws/sap-c03/ch05-resilience-dr-migration)）。
* **全教材單一事實來源（SSOT）**：本章主責以下三組核心主比較表，其他章節僅做引用回連：
  1. **`AWS Direct Connect` vs `Site-to-Site VPN`**
  2. **`VPC Interface Endpoint (AWS PrivateLink)` vs `VPC Gateway Endpoint`**
  3. **`Amazon CloudFront` vs `AWS Global Accelerator`**

| 範圍判定 | 本章涵蓋／排除項目 | 說明 |
| :--- | :--- | :--- |
| **In-Scope（必考重點）** | VPC CIDR 規劃、TGW 分段與 `AWS RAM` 共用、DX / DXGW / VPN 冗餘加密、Network Firewall / SG / NACL、Route 53 Resolver、PrivateLink / VPC Endpoints、CloudFront / Global Accelerator | 聚焦高可用、路由對稱性、最小維運負擔與安全邊界架構設計 |
| **Out-of-Scope（明確不考）** | 作業系統底層網路參數調校（如 Linux 核心參數）、地端實體路由器品牌專屬 CLI 除錯、應用程式 Socket 程式碼除錯、資安事件封包鑑識 | 考試聚焦於雲端與混合雲「架構選型與流量路徑」，不考底層設備指令 |

---

## 3. 核心架構觀念與決策對照表

### 3.1 VPC 進階設計與 CIDR 規劃

在企業級多帳戶架構中，**IP 位址規劃失誤是日後擴張與併購整合最昂貴的技術債**。架構師在設計 Landing Zone 網路層時應掌握下列原則：

* **避免 CIDR 重疊（Non-Overlapping CIDRs）**：所有預計透過 `VPC Peering`、`Transit Gateway`、`Site-to-Site VPN` 或 `Direct Connect` 互連的 VPC 與地端網段，原則上都不得重疊。若企業已遭遇既有網段重疊（常見於企業併購），可行解方包含：使用 **`AWS PrivateLink`** 提供單向服務存取（不需雙向路由，可容忍重疊 CIDR）、在 NAT/代理層進行位址轉譯，或規劃 Secondary CIDR 重新切分工作負載子網。
* **保留彈性空間與 Secondary CIDR**：規劃 VPC 時不應把單一 RFC 1918 私有區塊一次切滿，並應預留未來新增 Region、環境或 EKS Pod 網段的連續區塊（利於路由匯總 Route Summarization）。若既有 VPC IPv4 不足且不想重建，可附加 **Secondary IPv4 CIDR Block**（不得與 VPC 本身或對等網路重疊）。
* **IPv6 規劃概念**：針對面臨 IPv4 枯竭或行動／IoT 大規模連線的架構，可為 VPC 啟用雙堆疊（Dual-Stack），由 AWS 分配或自行帶入（BYOIP）公有 IPv6 CIDR（每 VPC 常見 `/56`、每子網 `/64`）。**重要安全差異**：IPv6 位址皆具全球可路由性，因此**不需使用 NAT Gateway**；若要讓私有子網資源「只能主動向外連線、禁止外部主動連入」，應部署 **`Egress-Only Internet Gateway (EIGW)`**。
* **`VPC Peering` 的非傳遞性限制**：`VPC Peering` 屬於點對點連線，**不支援傳遞性路由（Transitive Routing）**（若 A 與 B 對等、B 與 C 對等，A 無法經由 B 存取 C）。當互連 VPC 數量成長（全網狀 Full Mesh 呈幾何級數增加），必須改採 **`AWS Transit Gateway`** 輻射狀拓撲。

---

### 3.2 Transit Gateway（TGW）輻射狀架構與集中式檢測

`AWS Transit Gateway (TGW)` 是雲端與混合雲的區域級中央路由器（Regional Hub），能將數十至數千個 VPC、`Site-to-Site VPN` 與 `Direct Connect` 集中串聯，消除複雜的網狀 `VPC Peering`。

#### 核心設計機制
* **多帳戶共用**：於網路／共享服務帳戶建立 TGW，再透過 **`AWS Resource Access Manager (RAM)`** 共用至 `AWS Organizations` 內的 OU 或指定成員帳戶。各成員帳戶僅需建立各自的 VPC Attachment，減少重複建置成本與維運複雜度。
* **Route Table 分段隔離（Segmentation）**：透過為不同環境建立獨立的 TGW Route Table，並精細控制 **Association（關聯：決定流量進入後查哪張表）** 與 **Propagation（傳播：決定某個 Attachment 的 CIDR 自動寫入哪張表）**，即可實現嚴格隔離（例如：讓開發 VPC 與生產 VPC 互不相通，但兩者都能經由集中檢測 VPC 存取 Shared Services 或地端網路）。
* **集中式檢測 VPC 與 `Appliance Mode`**：當流量須經由 `AWS Network Firewall` 或第三方有狀態虛擬設備（搭配 `Gateway Load Balancer`）進行深度封包檢測時，**務必在檢測 VPC 的 TGW Attachment 上啟用 `Appliance Mode`**。否則跨 AZ 流量可能「去程走 AZ-a 防火牆、回程走 AZ-b 防火牆」，造成**非對稱路由（Asymmetric Routing）** 而被有狀態防火牆誤丟棄。
* **跨區域互連（TGW Peering）**：TGW 本身是單一 Region 資源；要讓不同 Region 的 VPC 彼此直通，必須建立 **TGW Peering Attachment** 並設定**靜態路由（Static Routes）**。

```mermaid
flowchart TB
    subgraph OnPrem["地端資料中心"]
        DC["地端核心路由器（BGP）"]
    end

    subgraph Hybrid["混合雲接入層"]
        DX["Direct Connect + DXGW（Transit VIF）"]
        VPN["Site-to-Site VPN 備援（IPsec）"]
    end

    subgraph NetworkAcct["Network 專用帳戶（透過 AWS RAM 共用 TGW）"]
        TGW["AWS Transit Gateway（分段路由表：Prod / Non-Prod / Inspection）"]
        subgraph InspVPC["集中式檢測 VPC（TGW Appliance Mode 已啟用）"]
            NFW["AWS Network Firewall（跨 AZ 有狀態檢測）"]
            NAT["集中式 Egress NAT Gateway"]
        end
    end

    subgraph Spokes["成員帳戶 Spoke VPC"]
        PROD["Production VPC（私有子網）"]
        NONPROD["Non-Prod VPC（私有子網）"]
        SHARED["Shared Services VPC（DNS Resolver / AD / 工具）"]
    end

    DC --> DX
    DC --> VPN
    DX --> TGW
    VPN --> TGW
    TGW <-->|"東西向與南北向必經檢測"| NFW
    NFW --> NAT
    TGW --- PROD
    TGW --- NONPROD
    TGW --- SHARED
```

---

### 3.3 混合雲連線選型、Direct Connect Gateway 與冗餘加密設計

混合雲架構必須同時回答三個問題：**連線頻寬與穩定度夠不夠？是否需要傳輸層加密？單一線路或單一站點故障時如何無感切換？**

#### 主比較表 (1)（SSOT）：`AWS Direct Connect` vs `Site-to-Site VPN`

| 比較維度 | `AWS Direct Connect (DX)` | `AWS Site-to-Site VPN` |
| :--- | :--- | :--- |
| **傳輸路徑** | 透過合作夥伴或專線實體光纖直連 AWS 骨幹（不經過公有網際網路） | 經由公有網際網路建立邏輯 IPsec 加密通道 |
| **建置與開通時間** | 較長（通常需數週至數月協調實體線路與 DX 站點介接；Hosted Connection 相對較快） | 極快（分鐘級完成雲端與地端設定即可上線） |
| **頻寬與延遲表現** | 高頻寬、低且**高度穩定一致的網路延遲**，適合大容量與延遲敏感型應用 | 受限於公網擁塞與延遲抖動；**單一 VPN 通道頻寬有限**（搭配 TGW + **ECMP** 可水平聚合多條通道頻寬） |
| **傳輸中加密** | **預設不加密傳輸內容！** 須依需求搭配 **`MACsec`**（L2 加密，僅限支援之 Dedicated Connection）或 **`VPN over DX`**（L3 IPsec 端到端加密） | **原生內建 IPsec 加密**（開箱即用滿足傳輸加密合規） |
| **可用性與冗餘** | 單條專線無內建備援；高可用建議於**兩個獨立 DX 站點**佈建雙專線，或搭配 **Site-to-Site VPN 作為低成本備援** | 單一 VPN 連線內建兩條分佈於不同端點的 IPsec 通道（Active/Passive 或搭配 TGW ECMP Active/Active） |
| **跨帳戶與跨區域能力** | 透過 **`Direct Connect Gateway (DXGW)`** 跨帳戶且跨多個 Region 連接 VGW / TGW（**DXGW 本身不支援 VPC-to-VPC 互連轉送**） | 可直接終止於各 VPC 的 VGW 或跨帳戶共用之 TGW |
| **成本結構特性** | 具固定連接埠費與資料傳輸費用特性（整體而言，高流量傳輸出站時較網際網路傳輸具可預測性） | 起步固定成本極低、按連線時間與出站流量彈性計費 |
| **典型 SAP-C03 場景** | 大規模資料遷移、高頻交易／ERP 核心、大量混合雲流量、要求穩定低延遲；常要求額外說明加密與冗餘補齊 | 快速 POC／過渡期連線、低頻寬分支機構、**作為 `Direct Connect` 的加密自動容錯備援線路** |

#### Direct Connect 虛擬介面（VIF）選型速查

| VIF 類型 | 連接目標 | 典型用途 |
| :--- | :--- | :--- |
| **`Private VIF`** | 單一 VPC 的 `Virtual Private Gateway (VGW)`，或透過 `DXGW` 連接多個 VPC 的 VGW | 單一或少數 VPC 之私有位址直連（**不可連 TGW**） |
| **`Transit VIF`** | 必須透過 **`Direct Connect Gateway (DXGW)`** 連接至 `AWS Transit Gateway (TGW)` | 企業多帳戶、數十至數百個 VPC 輻射狀架構的標準混合雲接法 |
| **`Public VIF`** | AWS 公開服務端點（如 `S3`、`DynamoDB`、`CloudFront` 公開 IP，無需經由 VPC） | 經專線存取 AWS 公有服務，或**以公有 IP 建立 IPsec `VPN over DX` 加密通道**（可終止於 VGW 或 TGW） |

#### 加密與高可用實務關鍵
* **`MACsec` vs `VPN over DX`**：
  * `MACsec` 提供 **Layer 2** 逐跳加密（保護地端設備至 AWS DX 端點之實體光纖），僅支援特定高頻寬 **Dedicated Connection**（**不支援 Hosted Connection**）。
  * `VPN over DX` 在 DX 之上再建立 IPsec 通道，提供地端閘道至 AWS 端點之間的 **Layer 3 加密**，適用於無法使用 `MACsec` 的專線類型。有兩種做法：
    * **`Transit VIF` + Private IP VPN**：以 `DXGW` 與 `Transit VIF` 為底層傳輸，使用私有 IP 終止於 `TGW`。
    * **`Public VIF` + Site-to-Site VPN**：使用公有 IP，可終止於 `VGW` 或 `TGW`。
  * **Hosted Connection 限制**：每條 Hosted Connection **只支援一個 VIF**（Private、Public 或 Transit 三選一），不能同時建立 `Transit VIF` 與 `Public VIF`。
* **DX + VPN 備援與 BGP 陷阱**：使用雙 DX 站點可達成最高實體韌性；若預算考量改用「DX 主線＋VPN 備援」，必須透過 BGP 屬性（如雲端至地端調整 `AS-PATH` prepending / 地端至雲端調整 Local Preference）確保去回程皆優先走 DX，避免發生**去程走 DX、回程走 VPN 的非對稱路由問題**。

---

### 3.4 網路安全與流量過濾：SG vs NACL vs AWS Network Firewall

| 比較維度 | `Security Groups (SG)` | `Network ACL (NACL)` | `AWS Network Firewall` |
| :--- | :--- | :--- | :--- |
| **作用層級** | **ENI（彈性網路介面）／執行個體層級** | **子網（Subnet）層級** | **VPC／網路邊界或集中式檢測 VPC** |
| **狀態性** | **有狀態（Stateful）**：允許入站即自動放行對應回傳流量 | **無狀態（Stateless）**：必須**同時明確設定**入站與出站規則（含臨時連接埠 Ephemeral Ports） | 支援**無狀態與有狀態（Stateless & Stateful）** 雙引擎 |
| **規則類型** | **僅支援允許（Allow）規則**（無明確 Deny 規則） | 支援**允許（Allow）與拒絕（Deny）規則**（可快速封鎖惡意單一 IP） | 支援 Allow / Drop / Alert、相容 **Suricata** 規則、**FQDN 網域過濾**、IDS/IPS 與 TLS 深度檢測 |
| **規則評估順序** | 綜合評估**所有規則**後決定是否放行 | **依規則編號由小到大評估**，命中第一條即停止 | 無狀態規則優先於有狀態規則，支援自訂順序與託管威脅情報規則群組 |
| **OSI 層級與檢測深度** | L3 / L4（IP、協定、連接埠） | L3 / L4（IP、協定、連接埠） | L3–L7（深度封包檢測 DPI、網域名稱與協定特徵分析） |
| **集中管理能力** | 預設為 VPC 範圍；可結合 `AWS Firewall Manager` 跨帳戶稽核強制套用 | VPC 內各子網獨立套用 | **原生整合 `AWS Firewall Manager`**，非常適合在 TGW 集中檢測 VPC 跨帳戶套用統一政策 |
| **典型 SAP-C03 場景** | 應用程式層最小權限控制（如僅允許 ALB SG 存取後端 ECS SG） | 緊急封鎖特定外部惡意 IP 區塊、提供子網邊界第二道無狀態防線 | 合規要求 **FQDN 輸出白名單控制**、IDS/IPS 偵測阻斷、集中式南北向／東西向深層檢測 |

> **補充：何時改用 `Gateway Load Balancer (GWLB)`？** 若企業法遵或資安政策規定「必須繼續沿用既有的**第三方商業虛擬防火牆品牌（Appliance）**」（如既有授權與操作規則無法遷移至 `AWS Network Firewall`），應將第三方防火牆部署於檢測 VPC 內並置於 **`Gateway Load Balancer (GWLB)`** 後方，搭配 GENEVE 封裝實現透明化高可用橫向擴展。

---

### 3.5 DNS 混合解析：Route 53 Resolver Inbound / Outbound Endpoints

混合雲環境最常見的考點是把 **Inbound** 與 **Outbound** 的方向搞反。請牢記：**「方向永遠是以 AWS VPC（Route 53 Resolver）為基準！」**

| 端點類型 | 查詢流量方向（誰問誰？） | 核心用途與關鍵元件 |
| :--- | :--- | :--- |
| **`Route 53 Resolver Inbound Endpoint`** | **地端 → AWS 雲端** | 讓地端 DNS 伺服器或主機透過 DX/VPN 查詢 **AWS Private Hosted Zones**（端點在 VPC 子網建立至少 2 個跨 AZ 的 ENI IP，地端 DNS 將特定網域條件式轉發至這些 IP） |
| **`Route 53 Resolver Outbound Endpoint`** | **AWS 雲端 → 地端** | 讓 AWS VPC 內的工作負載透過 **Resolver Forwarding Rules（轉發規則）** 查詢**地端私有網域**（規則將目標網域導向地端 DNS 伺服器 IP） |

* **跨帳戶集中化最佳實務**：切勿在數十個 Spoke VPC 中各自重複建立大量 Resolver Endpoints（既增加成本又難維護）。標準做法是在 **Shared Services / Network 帳戶**建立一組高可用 Inbound + Outbound Endpoints 與 Resolver Rules，再透過 **`AWS RAM`** 將 **Forwarding Rules** 共用至組織內所有關聯的 VPC。
* **搭配 Private Hosted Zone**：亦可從 Shared Services 帳戶將 Private Hosted Zone 跨帳戶關聯（Associate）至其他帳戶的 VPC，達成全企業統一私有 DNS 解析。

---

### 3.6 私有連線主比較表 (2)（SSOT）：VPC Interface Endpoint (PrivateLink) vs Gateway Endpoint

本節為全教材針對 **`VPC Interface Endpoint (AWS PrivateLink)` vs `VPC Gateway Endpoint`** 的**單一事實來源（SSOT）**，成本面削減 `NAT Gateway` 費用之議題交叉連結至 [第 7 章：成本最佳化架構設計](#/cloud/aws/sap-c03/ch07-cost-optimization)。

| 比較維度 | `VPC Interface Endpoint (AWS PrivateLink)` | `VPC Gateway Endpoint` |
| :--- | :--- | :--- |
| **支援服務範圍** | 涵蓋**絕大多數 AWS 服務**（如 `KMS`、`Secrets Manager`、`SSM`、`SQS`、`ECR`、`S3` 等）、**合作夥伴 SaaS 服務**，以及**企業自建服務（`NLB` + Endpoint Service）** | **僅支援 `Amazon S3` 與 `Amazon DynamoDB`** |
| **底層實作機制** | 在指定子網建立 **ENI（彈性網路介面）並指派私有 IP**（通常搭配 Private DNS 名稱覆寫，應用程式無須改寫端點） | 於 **VPC Route Table** 中自動加入指向 AWS 服務 Prefix List 的路由目標（無 ENI、無子網 IP 消耗） |
| **存取控制方式** | 同時支援 **Security Groups** 與 **VPC Endpoint Policy**（並與 IAM / 資源策略交集） | **不支援 Security Groups**；透過 **VPC Endpoint Policy** 與 IAM / Bucket / Table 策略控管 |
| **跨 VPC 與地端存取能力** | **支援！** 可透過 `Direct Connect`、`Site-to-Site VPN`、`VPC Peering` 或 `TGW` 由地端與其他 VPC 私有存取 | **不支援直接跨網路存取**（僅限該 Endpoint 所在 VPC 內之資源透過路由表直接使用；地端無法經 DX/VPN 直達 Gateway Endpoint） |
| **重疊 CIDR 容忍度** | **自建 `PrivateLink`（Endpoint Service）可完全克服跨帳戶／SaaS 端 CIDR 重疊問題**（單向連線、無須雙向路由） | 僅限單一 VPC 內部路由，不涉及跨帳戶 CIDR 互連 |
| **費用結構特性** | 具**每個 AZ 端點運行費與資料處理費**（成本較高，但可替代高昂的 `NAT Gateway` 處理費或公網風險） | **無額外端點小時費與資料處理費**（同 Region 內存取 `S3` / `DynamoDB` 最經濟首選） |
| **典型 SAP-C03 場景** | 私有子網存取 `SSM`/`KMS`/`Secrets Manager`、**地端系統須經 DX 私有存取 `S3`**、跨帳戶／合作夥伴發佈單向私有 API（尤其有 CIDR 重疊時） | **VPC 內部資源（EC2 / Lambda / EKS）大量讀寫同 Region 之 `S3` 或 `DynamoDB`**（消除經過 `NAT Gateway` 之流量費與延遲） |

> **高頻考點：`S3` 到底該用 Gateway 還是 Interface Endpoint？**
> * **純 VPC 內部存取同 Region `S3`** → 一律優先選免費的 **`Gateway Endpoint`**。
> * **需要從地端（經 `Direct Connect` / `VPN`）或跨區域／跨帳戶對等 VPC 私有存取 `S3`** → 必須選 **`S3 Interface Endpoint`**（或視需求透過代理架構轉發，但 Interface Endpoint 為維運負擔最低之託管解方）。

---

### 3.7 邊緣與全球流量加速主比較表 (3)（SSOT）：CloudFront vs Global Accelerator

本節為全教材針對 **`Amazon CloudFront` vs `AWS Global Accelerator`** 的**單一事實來源（SSOT）**，降低源站 Egress 流量成本之視角回連本表並參閱 [第 7 章](#/cloud/aws/sap-c03/ch07-cost-optimization)。

| 比較維度 | `Amazon CloudFront` | `AWS Global Accelerator` |
| :--- | :--- | :--- |
| **運作層級與核心架構** | **Layer 7（HTTP / HTTPS）** 全球內容傳遞網路（CDN） | **Layer 4（TCP / UDP）** 全球 Anycast 網路加速與路由代理 |
| **快取能力（Caching）** | **原生支援邊緣快取**（靜態物件、動態內容最佳化與回源合併） | **完全不快取**（所有封包即時透通轉送至後端區域端點） |
| **IP 位址特性** | 預設使用動態的全球邊緣 IP；可另行申請並付費使用專屬的 **Anycast 靜態 IP** 供白名單（僅適用 CloudFront 支援的 HTTP 類流量） | 提供**2 個固定專屬的 Anycast 靜態 IPv4 位址**（可直接交由客戶加入防火牆白名單） |
| **支援協定** | 專注 **HTTP / HTTPS / WebSocket** | 支援 **任意 TCP / UDP 協定**（包含非 HTTP 應用如遊戲伺服器、VoIP、IoT/MQTT、即時財經推播） |
| **TLS 終止與安全整合** | 在邊緣 PoP 終止 TLS；無縫整合 **`AWS WAF`**、**`AWS Shield`**、`OAC`（保護私有 `S3` 源站）、`CloudFront Functions` / `Lambda@Edge` | 預設不做 L7 TLS 終止（加密維持透通至後端 ALB/NLB/EC2）；支援網路層 DDoS 防護（`AWS Shield`），但**不直接整合 `AWS WAF`** |
| **加速原理與回源網路** | 透過邊緣快取就近回應，或經由 AWS 骨幹最佳化動態 HTTP 回源 | 用戶流量在**最近的邊緣節點進入 AWS 全球私有骨幹**，避開公網多跳路由擁塞與抖動 |
| **跨區域容錯移轉** | 支援 Origin Group（主備源站容錯切換） | **持續進行健康檢查，可在一分鐘內切換**至次佳健康區域端點，**完全不受用戶端 DNS 快取 TTL 延遲影響** |
| **成本與 Egress 影響** | 透過快取命中與較佳的邊緣出站費率結構，常可**顯著降低源站（如 `S3` / `ALB`）直接對外之 Egress 流量成本** | 不快取重複資料；以改善延遲穩定度、固定 IP 管理與極速區域容錯移轉為核心價值 |
| **典型 SAP-C03 場景** | 網站與 REST/GraphQL API 加速、靜態媒體分發、需 `AWS WAF` 邊緣防護與 `OAC` 鎖定 `S3`、要求降低源站外送流量費 | **非 HTTP 協定（TCP/UDP）**、**客戶要求固定 IP 白名單**、**消除 DNS 快取延遲以達成跨區極速容錯切換** |

> **補充搭配**：兩者並非永遠互斥，但也不應無條件疊加。若是全球 HTTP/HTTPS 網站，通常以 **`CloudFront` + `AWS WAF`** 為主；若 HTTP/HTTPS 網站只是需要固定 IP 白名單，可評估 CloudFront Anycast 靜態 IP；遇到「非 HTTP TCP/UDP / 消除 DNS 切換延遲」，或非 HTTP 服務需要固定 IP 時，才選 **`Global Accelerator`**（或搭配 `Route 53` 路由策略依情境設計）。

### 3.8 服務層連線與全球網路：VPC Lattice 與 Cloud WAN

`Transit Gateway` 與 `PrivateLink` 之外，SAP-C03 新增兩項選擇：**`Amazon VPC Lattice`** 處理應用服務之間的連線，**`AWS Cloud WAN`** 以政策管理全球網路。先判斷題目要連的是「**網路**」還是「**服務**」，答案通常就會浮現。

| 比較維度 | `Transit Gateway` | `AWS Cloud WAN` | `AWS PrivateLink` | `Amazon VPC Lattice` |
| :--- | :--- | :--- | :--- | :--- |
| **連線對象** | 網路對網路（L3） | 跨區域的全球網路（L3） | 消費端對單一服務（單向） | 多個服務之間（應用層，亦支援 TCP 資源） |
| **範圍** | 單一區域；跨區須自建 Peering | 多區域，由核心網路自動串接 | 以端點為單位 | 區域性服務網路 |
| **設定方式** | 自行管理路由表與 Peering | 以**核心網路政策**定義區段（Segment）與路由 | 提供端建立 Endpoint Service，消費端建立端點 | 把服務與 VPC 關聯至**服務網路（Service Network）** |
| **CIDR 重疊** | 不容許直接路由 | 不容許直接路由 | **容許** | **容許** |
| **身分授權** | 無（以路由與防火牆控管） | 無（以區段隔離） | Endpoint Policy、Security Group | **以 IAM 為基礎的 Auth Policy** |
| **應用層路由** | 無 | 無 | 無 | **支援路徑、標頭與權重分流** |
| **最適情境** | 少數區域、想自行掌控路由 | 多區域、多據點、希望集中政策與自動化 | 對外或跨帳戶提供單一私有服務 | 多帳戶微服務互通，橫跨 `ECS`、`EKS`、`EC2`、`Lambda` |

* **`VPC Lattice` 不取代 `Transit Gateway`**：它只連服務，不提供整個網段的互通。地端用戶端可經 `Direct Connect` 或 VPN，連到 VPC 內的**服務網路端點**來存取。
* **`Cloud WAN` 的取捨**：區域少且路由單純時，`Transit Gateway` 就已足夠；區域、據點與隔離需求變多，手動維護 Peering 與靜態路由成為負擔時，才有明顯效益。兩者可以互連，便於漸進遷移。

### 3.9 IP 位址治理與 IPv6 轉換

* **`Amazon VPC IP Address Manager (IPAM)`**：集中規劃、分配與監控多帳戶、多區域的 CIDR。以階層式位址集區（例如區域 → 環境 → 團隊）分配，再透過 `AWS RAM` 共用給成員帳戶，**從源頭避免 CIDR 重疊**。應由網路帳戶擔任委派管理員。
* **IPv6 導入順序**：先為 VPC 與子網啟用**雙堆疊**，再升級負載平衡器與應用，最後才評估純 IPv6 子網。`Security Groups`、`NACL` 與路由表都要**另外加入 IPv6 規則**，只設定 IPv4 會留下漏洞或造成斷線。
* **純 IPv6 工作負載存取 IPv4 服務**：在子網啟用 **DNS64**，並將 `64:ff9b::/96` 路由至 `NAT Gateway` 執行 **NAT64**。`EIGW` 只處理 IPv6 對外流量，**不做協定轉換**。
* **適用時機**：`EKS` Pod 大量消耗 IPv4 位址時，IPv6 叢集是長期解法；短期可用 Secondary CIDR 緩解。
* **Split-horizon DNS**：同一網域同時建立公有與私有託管區域，內部查詢取得私有 IP、外部查詢取得公有 IP，不需要兩套網域名稱。

---

## 4. 實務情境判斷題／常見陷阱

以下模擬 **SAP-C03 長題幹風格**設計 5 題情境判斷練習，建議先抓出題幹中的限制條件，再檢視詳解。

### 情境題 1：Direct Connect 加密、多帳戶接入與高可用備援
**題幹**：
一家跨國製造企業在 `us-east-1`、`eu-west-1` 與 `ap-northeast-1` 三個 Region 各自管理多個 AWS 帳戶（透過 `AWS Organizations` 與 `TGW` 連接），目前計畫將地端總部資料中心接入雲端。架構必須同時滿足以下要求：
1. 日常傳輸具備高頻寬與穩定低延遲，且能透過**單一管理點**橋接三個 Region 的 `TGW`。
2. 由於採購的是合作夥伴提供的 **Hosted Connection**，無法啟用 `MACsec`，但法遵強制要求「**所有經由專線的敏感業務流量必須端到端加密**」。
3. 若專線因電信施工中斷，系統須能自動容錯切換至備援連線，且要求維持合理成本（暫不建置第二條實體專線）。

下列哪一個架構設計**最能符合**上述所有限制？

* **A.** 以 `Private VIF` 將專線直接連接三個區域的 `TGW`，並視專線為實體隔離而不另外加密；專線中斷時，由維運人員執行腳本改建 `VPC Peering` 作為備援。
* **B.** 以 `Transit VIF` 經 `DXGW` 連接三個 `TGW`，並在其上建立 Private IP VPN 加密；另以公網 `Site-to-Site VPN` 自動備援。
* **C.** 在 Hosted Connection 啟用 `MACsec` 加密，並以 `Transit VIF` 經 `DXGW` 連接三個 `TGW`，由 `DXGW` 直接轉送各區域 `TGW` 之間的流量。
* **D.** 在三個區域各建立一條公網 `Site-to-Site VPN` 通道取代專線，以 IPsec 加密流量，並由 `TGW` 提供與專線相同的穩定低延遲。

* **正確答案：B**
* **為何正確**：
  * **跨區域多 TGW 橋接**：`Direct Connect Gateway (DXGW)` 搭配 **`Transit VIF`** 是連結多個帳戶與多個 Region 之 `TGW` 的標準方案。
  * **Hosted Connection 加密解法**：`MACsec` 不支援 Hosted Connection，且每條 Hosted Connection **只支援一個 VIF**，無法在 `Transit VIF` 之外再加建 `Public VIF`。因此以既有的 `Transit VIF` 承載 **Private IP VPN**，讓專線流量全程經 IPsec 加密。
  * **成本合理的自動容錯備援**：經公網之 `Site-to-Site VPN` 作為 DX 斷線備援兼具內建加密與低成本，並以 BGP 屬性規劃確保無非對稱路由。
* **為何其他選項不適任**：
  * **A 錯誤**：`Private VIF` **無法直接連接 TGW**；`Direct Connect` 預設不加密，不能免除加密直接符合法遵；手動腳本改建 `VPC Peering` 違反自動化容錯需求。
  * **C 錯誤**：`MACsec` 僅支援特定 Dedicated Connection，不支援 Hosted Connection；此外 **`DXGW` 不支援在多個關聯 TGW/VPC 之間直接轉送流量**（雲端跨區互連仍需 `TGW Peering`）。
  * **D 錯誤**：公網 `Site-to-Site VPN` 易受網際網路擁塞影響，無法保證與專線等同的穩定低延遲，且單一通道頻寬有限。
* **關鍵字判讀**：「多 Region TGW + DX」→ `DXGW` + `Transit VIF`；「Hosted Connection + 必須加密」→ `Transit VIF` + Private IP VPN（只能有一個 VIF）；「低成本自動備援」→ 公網 `Site-to-Site VPN`。

---

### 情境題 2：集中式檢測 VPC（Appliance Mode）與混合 DNS 解析方向
**題幹**：
某金融機構以集中式 `Network` 帳戶建置 `AWS Transit Gateway (TGW)` 並透過 `AWS RAM` 共用至數十個成員帳戶。資安規定所有跨 VPC 東西向流量與對外輸出流量，都必須經由位於獨立 `Inspection VPC` 的 **`AWS Network Firewall`**（跨多個 AZ 部署）進行深度封包檢測與 FQDN 白名單過濾。此外，系統還有兩項 DNS 需求：
* 地端總部的使用者必須能透過 `Direct Connect` 解析雲端內部的私有網域（`cloud.internal`）。
* 雲端 `EC2` 應用程式必須能解析地端資料中心託管的內部網域（`corp.local`）。

系統上線後，維運團隊回報部分跨 AZ 連線間歇性斷線，且混合 DNS 無法雙向解析。下列哪一組修正方案**最正確**？

* **A.** 在檢測 VPC 的 `TGW` 連接啟用 `Appliance Mode`；地端查詢使用 `Inbound Endpoint`，雲端查詢使用 `Outbound Endpoint` 與轉發規則。
* **B.** 以 `NACL` 取代防火牆的有狀態檢測，避免連線中斷；地端查詢使用 `Outbound Endpoint`，雲端查詢使用 `Inbound Endpoint` 與轉發規則。
* **C.** 停用 `TGW` 路由表分段，讓所有流量直接互通以避免斷線；並在每個成員帳戶的 VPC 各自建立 `Inbound Endpoint` 與 `Outbound Endpoint`，分別處理查詢。
* **D.** 將 `Network Firewall` 縮減為單一 AZ，以避免跨 AZ 斷線；並以 `VPC Peering` 連接各 VPC 繞過 `TGW`，讓雲端與地端共用同一組 DNS 伺服器設定。

* **正確答案：A**
* **為何正確**：
  * **間歇性斷線根因**：跨 AZ 經過有狀態 `AWS Network Firewall` 時，若未啟用 `TGW` 的 **`Appliance Mode`**，去程與回程流量可能經由不同 AZ 的防火牆 ENI，導致**非對稱路由與封包遭丟棄**。
  * **混合 DNS 方向正確**：地端 → AWS 查私有 Hosted Zone 用 **`Inbound Endpoint`**；AWS → 地端查私有網域用 **`Outbound Endpoint` + Forwarding Rules**，並透過 `AWS RAM` 集中共用，兼顧高可用與最低維運負擔。
* **為何其他選項不適任**：
  * **B 錯誤**：`NACL` 無法提供 FQDN 網域過濾與深度封包檢測；且 **Inbound / Outbound 方向完全寫反**。
  * **C 錯誤**：每帳戶重複建立端點會大幅墊高成本與維運負擔；停用分段違反資安隔離原則。
  * **D 錯誤**：縮為單一 AZ 製造嚴重單點故障（SPOF）；改用 `VPC Peering` 網狀連接無法擴展且無法強制集中檢測。
* **關鍵字判讀**：「跨 AZ 經過集中有狀態防火牆間歇斷線」→ **`TGW Appliance Mode`**；「地端查雲端」→ `Inbound`；「雲端查地端」→ `Outbound` + `RAM` 共用規則。

---

### 情境題 3：PrivateLink、CIDR 重疊與地端私有存取 S3
**題幹**：
某集團剛併購一家新創公司，雙方網路架構師發現「母公司核心帳戶的 `VPC` 與新創公司的 `VPC` 存在 **完全重疊的 IPv4 CIDR 區塊**」。短期內不允許重新規劃 CIDR，但要求：
1. 母公司 `VPC` 必須能單向安全呼叫新創公司部署於私有子網中的結帳微服務 API（禁止開放公有網際網路）。
2. 母公司位於地端資料中心的報表主機，必須透過 **`Direct Connect`** 以完全**私有 IP（不經公網）** 的方式讀取雲端 `Amazon S3` 內的歸檔資料。
3. 新創公司位於私有子網內的 `EC2` 執行個體，須以**最低成本**且不經過 `NAT Gateway` 的方式大量存取同 Region 之 `S3` 貯體。

下列哪一個組合方案**最符合**上述三項需求？

* **A.** 需求 1 使用 `VPC Peering` 並限制 Security Group；需求 2 與需求 3 共用一個 `S3 Gateway Endpoint`，並將地端路由經 `Direct Connect` 指向該端點。
* **B.** 需求 1 以 `Route 53 Resolver` 將結帳 API 的呼叫轉發至新創公司；需求 2 與需求 3 都使用母公司 VPC 的 `S3 Gateway Endpoint`，由地端與新創公司共用。
* **C.** 需求 1 以 `Transit Gateway` 連接兩個 VPC；需求 2 使用限制來源 IP 的公開 `S3` 貯體；需求 3 擴充 `NAT Gateway` 的容量。
* **D.** 需求 1 使用 `NLB` 搭配 `PrivateLink`；需求 2 使用 `S3 Interface Endpoint`；需求 3 使用新創公司 VPC 的 `S3 Gateway Endpoint`。

* **正確答案：D**
* **為何正確**：
  * 需求 1：兩 VPC CIDR 完全重疊，**無法使用 `VPC Peering` 或標準 `TGW` 路由互連**；`AWS PrivateLink`（`NLB` + Endpoint Service ↔ `Interface Endpoint`）採單向 ENI 映射，**原生免疫 CIDR 重疊**且無須開放公網。
  * 需求 2：**`Gateway Endpoint` 無法被地端經 `Direct Connect` 直接存取**，因此地端私有存取 `S3` 必須建立 **`S3 Interface Endpoint`**（具備私有 IP）。
  * 需求 3：同 Region 的 VPC 內部 `EC2` 大量讀寫 `S3`，使用免費且不產生資料處理費的 **`S3 Gateway Endpoint`** 是最低成本且消除 `NAT Gateway` 瓶頸的最佳解。
* **為何其他選項不適任**：
  * **A 錯誤**：重疊 CIDR 不能建立 `VPC Peering`；地端無法直接透過 `Gateway Endpoint` 存取 `S3`。
  * **B 錯誤**：`Gateway Endpoint` 僅限所屬 VPC 內部路由，且 `Route 53 Resolver` 僅負責 DNS 解析而非轉送 HTTP/API 流量。
  * **C 錯誤**：標準 `TGW` 路由亦不支援兩端完全重疊之 CIDR 直通；開啟 Public Bucket 違反私有連線原則；放大 `NAT Gateway` 徒增高額處理費。
* **關鍵字判讀**：「CIDR 重疊＋單向 API 存取」→ `PrivateLink`；「地端經 DX 私有讀 `S3`」→ `S3 Interface Endpoint`；「VPC 內讀 `S3`＋最低成本」→ `S3 Gateway Endpoint`。

---

### 情境題 4：CloudFront vs Global Accelerator 選型
**題幹**：
一家全球即時多人線上對戰平台在 `us-west-2`、`eu-central-1` 與 `ap-southeast-1` 三個 Region 部署應用程式，包含兩套完全不同的對外入口：
1. **即時遊戲連線服務**：採用自訂 **UDP 協定**進行低延遲狀態同步，部分企業網段合作夥伴要求將入口 IP **永久加入防火牆固定白名單**，且單一 Region 發生異常時必須在**一分鐘內完成流量轉移**（不可受用戶端 DNS TTL 快取影響）。
2. **遊戲官網與資產下載中心**：純 **HTTPS 流量**（含大量靜態貼圖與動態 API），須在邊緣防禦常見 L7 攻擊（如 SQL Injection / Bot 濫用），並保護底層私有 `S3` 資源貯體且**盡可能降低源站 Egress 流量成本**。

架構師應如何設計這兩套入口？

* **A.** 兩個入口都使用 `CloudFront`：入口 1 啟用 Anycast 靜態 IP 供白名單使用，入口 2 搭配 `AWS WAF` 與 `OAC` 保護 `S3`。
* **B.** 兩個入口都使用 `Global Accelerator`：入口 1 取得固定 IP，入口 2 啟用其邊緣快取與 `AWS WAF`，並直接以 `S3` 作為端點。
* **C.** 入口 1 使用 `Global Accelerator`，取得固定 IP 與快速切換；入口 2 使用 `CloudFront`，搭配 `AWS WAF` 與 `OAC` 保護 `S3`。
* **D.** 入口 1 使用 `Route 53` 地理位置路由，並將 TTL 設為 300 秒；入口 2 讓使用者直接存取 `S3` 區域端點，以減少中間層。

* **正確答案：C**
* **為何正確**：
  * 入口 1 同時命中 **`AWS Global Accelerator`** 的三大關鍵優勢：**非 HTTP（UDP）協定支援、固定 2 個專屬 Anycast 靜態 IP、以健康檢查在一分鐘內切換，不受 DNS TTL 影響**。
  * 入口 2 命中 **`Amazon CloudFront`** 的核心優勢：**HTTPS L7 邊緣快取降低源站 Egress 成本、`AWS WAF` 邊緣防護、以及 `OAC` 鎖定私有 `S3`**。
* **為何其他選項不適任**：
  * **A 錯誤**：`CloudFront` 不支援遊戲自訂的 UDP 協定，即使啟用 Anycast 靜態 IP 也無法承載入口 1；入口 2 的設計雖然正確，整體仍不符需求。
  * **B 錯誤**：`Global Accelerator` **完全不具備快取功能**，也無法透過 `OAC` 直接加速私有 `S3` 靜態資產與直接整合 `AWS WAF`。
  * **D 錯誤**：`Route 53` 300 秒 TTL 無法達成「一分鐘內切換且不受用戶端快取影響」，且無法提供固定靜態 IP；直連 `S3` 喪失快取、L7 WAF 防護且增加源站 Egress 風險。
* **關鍵字判讀**：「UDP/TCP＋固定靜態 IP＋避開 DNS TTL 快速切換」→ `Global Accelerator`；「HTTP/HTTPS＋快取＋WAF＋OAC 私有 S3」→ `CloudFront`。

### 情境題 5：多帳戶微服務互通與全球網路治理
**題幹**：
某集團併購多家公司後，面臨兩個獨立問題：
1. 40 個帳戶中的微服務分別執行於 `ECS`、`EKS` 與 `Lambda`，**多個 VPC 的 CIDR 重疊且無法重新編號**。服務之間需要依路徑路由，並以 IAM 控制哪些服務可以互相呼叫。
2. 網路遍布 6 個區域與數十個據點。目前以人工維護 `Transit Gateway` Peering 與靜態路由，經常出錯。集團希望**以單一政策定義生產、開發與共用服務的隔離**，新 VPC 能依標籤自動歸入正確區段。

哪一種設計最合適？

* **A.** 以全網狀 `VPC Peering` 連接所有 VPC，並以 Security Groups 控制服務呼叫；跨區域沿用現有的 `TGW` Peering。
* **B.** 為每一組服務呼叫建立 `PrivateLink` 端點；全球網路改用 `AWS Global Accelerator` 串接各區域 VPC。
* **C.** 所有流量改走 `Transit Gateway`，並以 `AWS Network Firewall` 依 HTTP 路徑轉送至目標服務。
* **D.** 微服務使用 `Amazon VPC Lattice` 服務網路與 Auth Policy；全球網路使用 `AWS Cloud WAN` 核心網路政策。

* **正確答案：D**
* **為何正確**：
  * `VPC Lattice` 容許 CIDR 重疊，支援路徑路由與以 IAM 為基礎的授權，並能同時納入 `ECS`、`EKS` 與 `Lambda`。
  * `Cloud WAN` 以宣告式政策定義區段，可依標籤自動對應連線，並代管跨區串接。
* **為何其他選項不適任**：
  * **A 錯誤**：`VPC Peering` 不允許 CIDR 重疊，全網狀架構也難以維護。
  * **B 錯誤**：`PrivateLink` 雖可容許重疊，但逐一建立端點難以維運，也沒有路徑路由；`Global Accelerator` 用於加速使用者流量，不負責 VPC 互連。
  * **C 錯誤**：`Transit Gateway` 無法直接路由重疊網段；`Network Firewall` 負責檢測與過濾，不是應用層路由器。
* **關鍵字判讀**：「服務對服務＋IAM 授權＋CIDR 重疊」→ `VPC Lattice`；「多區域＋單一網路政策＋區段」→ `Cloud WAN`。

---

### 常見陷阱與關鍵字判讀速查

| 常見混淆／題幹關鍵字 | 常見錯誤直覺 | 正確架構判讀 |
| :--- | :--- | :--- |
| 「`VPC Peering` 三方 A-B-C 互通」 | 以為 A 能穿過 B 連到 C | **無傳遞性路由**；多 VPC 改用 **`AWS Transit Gateway`** |
| 「`Direct Connect` 是否預設加密？」 | 以為走實體專線就代表加密 | **預設不加密**；Dedicated 支援 `MACsec`，Hosted 搭 **`VPN over DX`**（接 `TGW` 時用 `Transit VIF` + Private IP VPN；每條僅限一個 VIF） |
| 「透過 `DXGW` 讓兩個 Region 的 VPC 直通」 | 把 `DXGW` 當成全球路由器 | `DXGW` 僅供地端連多 Region VPC/TGW，**不支援 VPC-to-VPC 轉送**（須 `TGW Peering`） |
| 「`NACL` 設定完成但回應流量不通」 | 只開了入站 Port 443 | `NACL` **無狀態**，務必同步開放出站 Ephemeral Ports |
| 「`Route 53 Resolver` 地端查雲端」 | 誤選 Outbound Endpoint | **以 AWS 為基準**：地端→AWS 為 **`Inbound`**；AWS→地端為 **`Outbound`** |
| 「VPC 內存取 `S3` 卻產生高昂 `NAT Gateway` 費用」 | 隨便建 `S3 Interface Endpoint` | 純 VPC 內同區存取優先選免費的 **`S3 Gateway Endpoint`** |
| 「`Global Accelerator` 拿來加速靜態網頁圖片快取」 | 以為 Global Accelerator 就是進階版 CDN | Global Accelerator **無快取**；HTTP/HTTPS 快取與 `WAF` 選 **`CloudFront`** |
| 「多帳戶微服務互通＋IAM 授權＋CIDR 重疊」 | 建 `Transit Gateway` 打通所有網段 | **`Amazon VPC Lattice`**（連服務，不連整個網路） |
| 「多區域網路以單一政策管理區段」 | 手動建立大量 `TGW Peering` | **`AWS Cloud WAN`** 核心網路政策 |
| 「多帳戶 CIDR 分配與防重疊」 | 用試算表登記 | **`VPC IPAM`** 位址集區＋`AWS RAM` 共用 |
| 「純 IPv6 子網要連 IPv4 服務」 | 選 `Egress-Only Internet Gateway` | **DNS64 + `NAT Gateway` 的 NAT64** |

---

## 5. 本章對應免費資源與實作連結

以下資源均嚴格選自本教材允許之免費資源白名單：

1. **免費影音課程（搭配版本差異補充）**：
   * **freeCodeCamp / ExamPro YouTube（Andrew Brown）**：*SAP-C02 完整課程*（Networking & Hybrid Connectivity 章節：強化 VPC、TGW、Direct Connect、VPN 與 Route 53 基礎）

> **版本差異提醒**：此來源基於 SAP-C02，請搭配 [SAP-C02 與 SAP-C03 差異比較頁](https://docs.aws.amazon.com/aws-certification/latest/solutions-architect-professional-03/sap-03-comparison.html) 補強 SAP-C03 在跨領域整合（如多帳戶網路與安全治理連動、低成本可觀測性、網路 Egress 與 AI 私有端點整合）上的最新考點。

2. **網路架構速查筆記（搭配版本差異補充）**：
   * [adavoudi.info/aws-sap](https://adavoudi.info/aws-sap/)（網路架構速查筆記，適合快速回顧進階網路拓撲與路由邏輯）

> **版本差異提醒**：此來源基於 SAP-C02，請搭配 [SAP-C02 與 SAP-C03 差異比較頁](https://docs.aws.amazon.com/aws-certification/latest/solutions-architect-professional-03/sap-03-comparison.html) 補強 SAP-C03 新增與強化重點（如雲端原生湖倉、GenAI / Agentic AI、後量子密碼學與低成本可觀測性等跨章整合要求）。

3. **核心比較表速查（SSOT 複習必看）**：
   * [Tutorials Dojo AWS Cheat Sheets](https://tutorialsdojo.com/aws-cheat-sheets/)（本章對應重點：**Global Accelerator vs CloudFront**、**Interface vs Gateway Endpoint**、**Direct Connect vs VPN**）
4. **官方考綱與架構支柱**：
   * [SAP-C03 官方考綱 (Exam Guide)](https://docs.aws.amazon.com/aws-certification/latest/solutions-architect-professional-03/solutions-architect-professional-03.html)
   * [SAP-C02 與 SAP-C03 差異比較頁](https://docs.aws.amazon.com/aws-certification/latest/solutions-architect-professional-03/sap-03-comparison.html)
   * [AWS Well-Architected Framework（繁體中文版）](https://docs.aws.amazon.com/zh_tw/wellarchitected/latest/framework/the-pillars-of-the-framework.html)

* 跨章延伸：若欲深入探討 `VPC Endpoint` 與 `CloudFront` 如何降低 `NAT Gateway` 與 Egress 帳單，請繼續對照 [第 7 章：成本最佳化架構設計](#/cloud/aws/sap-c03/ch07-cost-optimization)；若欲回顧第 2 章在整體教材的定位，請參閱 [SAP-C03 總覽](#/cloud/aws/sap-c03/overview)。

---

## 6. 自我檢核清單

請逐項確認你已具備以下進階網路與混合雲決策能力：

- [ ] 我能規劃無重疊的 VPC CIDR、說明 Secondary CIDR 與 IPv6 `Egress-Only Internet Gateway` 的用途，並清楚 `VPC Peering` 無傳遞性路由。
- [ ] 我能繪製並解釋結合 `AWS RAM` 跨帳戶共用、多 Route Table 分段隔離、集中式檢測 VPC 與 **`Appliance Mode`** 的 `Transit Gateway` 架構。
- [ ] 我能默寫 **`AWS Direct Connect` vs `Site-to-Site VPN`** 的核心權衡，並區分 `Private VIF`、`Public VIF`、`Transit VIF` 與 `DXGW` 的適用限制。
- [ ] 我了解 `Direct Connect` 預設不加密，能針對 Dedicated vs Hosted Connection 正確選擇 **`MACsec`** 或 **`VPN over DX`**，並設計避免非對稱路由的備援方案。
- [ ] 我能準確比較 **`Security Groups` vs `NACL` vs `AWS Network Firewall`**，並辨識何時應搭配 `Gateway Load Balancer` 部署第三方防火牆。
- [ ] 我不會再混淆 **`Route 53 Resolver Inbound Endpoint`**（地端 → AWS）與 **`Outbound Endpoint`**（AWS → 地端），且懂得透過 `AWS RAM` 共用轉發規則。
- [ ] 我能掌握 **`VPC Interface Endpoint (PrivateLink)` vs `Gateway Endpoint`** 的所有差異（尤其是 CIDR 重疊存取與地端私有存取 `S3` 之選型）。
- [ ] 我能掌握 **`Amazon CloudFront` vs `AWS Global Accelerator`** 的所有差異（L7 快取／WAF／OAC vs L4 TCP/UDP／固定 Anycast IP／不受 DNS TTL 影響的快速容錯）。
- [ ] 我能依「連網路或連服務」區分 **`Transit Gateway`、`Cloud WAN`、`PrivateLink` 與 `VPC Lattice`**，並知道哪些方案容許 CIDR 重疊。
- [ ] 我能以 `VPC IPAM` 規劃多帳戶位址，並說明雙堆疊、`EIGW` 與 DNS64／NAT64 的用途。
- [ ] 我已完成本章 5 題情境判斷練習，並理解所有 SAP-C02 參考資源皆須搭配官方差異比較頁使用。

---

> **導覽**：[第 1 章（下）：合規、資料駐留與 PQC](#/cloud/aws/sap-c03/ch01b-security-compliance-pqc) ｜ [SAP-C03 總覽](#/cloud/aws/sap-c03/overview) ｜ [第 3 章：雲端原生與資料湖倉](#/cloud/aws/sap-c03/ch03-cloud-native-lakehouse)
