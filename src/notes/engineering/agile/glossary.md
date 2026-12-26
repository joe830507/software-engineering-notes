# 敏捷開發（Agile）核心術語表

[返回教材目錄](#/engineering/agile/overview) ｜ [原始大綱 agile.md](#/engineering/agile/syllabus) ｜ [從第 0 章開始閱讀](#/engineering/agile/00-agile-mindset)

本術語表彙整 `docs/00-agile-mindset.md` ～ `docs/06-assessments-and-ai-collaboration.md` 與 `docs/agile.md` 中出現的核心中英術語。全系列統一採用**繁體中文與台灣習慣譯名**；業界慣用英文專有名詞（如 `Scrum`、`Kanban`、`Scrum Master`、`DevOps`）保留原文並附上白話說明。

---

## 一、敏捷心態與底層哲學（第 0 章）

| 英文術語 | 繁體中文譯名 | 白話一句話解釋 | 主要章節連結 |
| :--- | :--- | :--- | :--- |
| Agile | 敏捷開發／敏捷 | 承認環境充滿不確定性，透過小步交付、頻繁檢視與持續調整來降低風險的工作心態。 | [第 0 章](#/engineering/agile/00-agile-mindset) |
| Doing Agile / Being Agile | 做敏捷／是敏捷 | 前者是照做流程、會議與工具（載體）；後者是把透明、檢視、調適內化進日常判斷（根基）。 | [第 0 章](#/engineering/agile/00-agile-mindset) |
| Waterfall | 傳統瀑布式／瀑布式開發 | 假設需求穩定、前期把規格一次寫死並依序推進，通常到專案後段才一次上線驗證。 | [第 0 章](#/engineering/agile/00-agile-mindset) |
| Empiricism | 經驗主義 | 不只靠事前猜測，而是根據已經發生的真實證據與結果來做決策與調整。 | [第 0 章](#/engineering/agile/00-agile-mindset) |
| Transparency | 透明 | 讓所有人看到同一份真實的進度、問題與完成的定義，不報喜不報憂。 | [第 0 章](#/engineering/agile/00-agile-mindset) |
| Inspection | 檢視 | 定期停下來檢查做出來的成果與協作流程，確認有沒有偏離目標或卡關。 | [第 0 章](#/engineering/agile/00-agile-mindset) |
| Adaptation | 調適 | 一旦檢視發現偏差或阻礙就立刻調整方向與做法，不等整個專案結束才檢討。 | [第 0 章](#/engineering/agile/00-agile-mindset) |
| Agile Manifesto | 敏捷軟體開發宣言 | 2001 年發表的敏捷源頭文件，提出 4 大價值觀（「左側重於右側」）與 12 項原則。 | [第 0 章](#/engineering/agile/00-agile-mindset) |
| Self-managing / Self-organizing | 自我管理／自組織 | 由最懂細節的團隊自己決定誰做、何時做與怎麼做，而非等主管把每張任務指派到人頭上。 | [第 0 章](#/engineering/agile/00-agile-mindset) / [第 1 章](#/engineering/agile/01-scrum-basics) |

---

## 二、Scrum 核心框架（第 1 章）

| 英文術語 | 繁體中文譯名 | 白話一句話解釋 | 主要章節連結 |
| :--- | :--- | :--- | :--- |
| Scrum | Scrum（輕量敏捷框架） | 以固定短週期實踐經驗主義的遊戲規則，包含 3 種責任分工、5 個固定活動與 3 個核心工件。 | [第 1 章](#/engineering/agile/01-scrum-basics) |
| Sprint | 短衝 | 固定長度在 1 個月以內（常見 1～4 週）的小週期，包住其餘活動並穩定產出可用增量。 | [第 1 章](#/engineering/agile/01-scrum-basics) |
| Timebox | 時間上限／時間盒 | 替每個 Scrum 活動設定的最高時限，讓團隊把溝通集中在聚焦時段而非無止盡開會。 | [第 1 章](#/engineering/agile/01-scrum-basics) |
| Sprint Planning | 短衝規劃會議 | 短衝開場活動，對齊「為什麼做（短衝目標）、做什麼（待辦事項）、怎麼做（執行計畫）」。 | [第 1 章](#/engineering/agile/01-scrum-basics) |
| Daily Scrum | 每日站立會議（每日站會） | 每天嚴格限時 15 分鐘的協作會議，由開發者檢視離短衝目標多遠並調整當天計畫。 | [第 1 章](#/engineering/agile/01-scrum-basics) / [第 2 章](#/engineering/agile/02-kanban-and-flow) |
| Sprint Review | 短衝檢視會議 | 與利害關係人直接操作可用成品、收集回饋並更新產品待辦清單的活動。 | [第 1 章](#/engineering/agile/01-scrum-basics) |
| Sprint Retrospective | 短衝自省會議（自省會議） | 僅限 Scrum 團隊檢討合作方式、流程、工具與 DoD，並訂出 1～2 項改善行動的活動。 | [第 1 章](#/engineering/agile/01-scrum-basics) / [第 2 章](#/engineering/agile/02-kanban-and-flow) |
| Product Backlog | 產品待辦清單 | 由產品負責人管理、動態更新並排好優先順序的所有產品需求清單。 | [第 1 章](#/engineering/agile/01-scrum-basics) / [第 3 章](#/engineering/agile/03-backlog-slicing-and-estimation) |
| Product Backlog Item (PBI) | 產品待辦項目 | 產品待辦清單中的單一項目，涵蓋新功能、臭蟲修正或技術改善等工作。 | [第 3 章](#/engineering/agile/03-backlog-slicing-and-estimation) |
| Sprint Backlog | 短衝待辦清單 | 屬於開發者的本輪工作集合，包含短衝目標、挑出的工作項目與當輪執行計畫。 | [第 1 章](#/engineering/agile/01-scrum-basics) |
| Increment | 產品增量 | 已達到 DoD、可與先前成果整合並真正可用的階段性產品成果。 | [第 1 章](#/engineering/agile/01-scrum-basics) |
| Product Goal | 產品目標 | 產品待辦清單對應的承諾，描繪團隊朝向的中長期產品願景與方向。 | [第 1 章](#/engineering/agile/01-scrum-basics) |
| Sprint Goal | 短衝目標 | 短衝待辦清單對應的承諾，說明這個短衝為什麼要做這些工作、要達成什麼核心價值。 | [第 1 章](#/engineering/agile/01-scrum-basics) |
| Product Owner (PO) | 產品負責人 | 負責訂定產品目標、排序待辦清單與最大化產品價值的單一責任人。 | [第 1 章](#/engineering/agile/01-scrum-basics) |
| Scrum Master | Scrum Master（敏捷教練與障礙排除手） | 確保團隊理解並遵守 Scrum 規則、引導改善協作並協助排除流程障礙的責任角色。 | [第 1 章](#/engineering/agile/01-scrum-basics) |
| Developers | 開發者 | 實際打造可用增量並守住品質的跨職能成員，不限寫程式者，也包含設計、測試與維運等。 | [第 1 章](#/engineering/agile/01-scrum-basics) |
| Definition of Done (DoD) | 完成的定義 | 所有工作項目共通的品質底線與客觀檢核標準，避免每個人對「做完了」解讀不同而吵架。 | [第 1 章](#/engineering/agile/01-scrum-basics) / [第 6 章](#/engineering/agile/06-assessments-and-ai-collaboration) |
| Scrum Values | Scrum 五大價值觀 | 承諾、專注、開放、尊重、勇氣；團隊越能落實，透明、檢視、調適就越有效。 | [第 1 章](#/engineering/agile/01-scrum-basics) |
| Cross-functional | 跨職能 | 單一團隊內部具備完成交付所需的各種專長，不必事事排隊等外部支援。 | [第 1 章](#/engineering/agile/01-scrum-basics) / [第 5 章](#/engineering/agile/05-metrics-and-scaling) |
| Artifact / Commitment | 工件／承諾 | 工件讓工作狀態保持透明（如三大清單與增量）；承諾則提供一致的檢視基準（目標與 DoD）。 | [第 1 章](#/engineering/agile/01-scrum-basics) |

---

## 三、Kanban 看板與流動指標（第 2 章）

| 英文術語 | 繁體中文譯名 | 白話一句話解釋 | 主要章節連結 |
| :--- | :--- | :--- | :--- |
| Kanban | Kanban（看板） | 把工作流階段視覺化並限制在製品數量，讓每件工作順暢流動、更快完成的實務方法。 | [第 2 章](#/engineering/agile/02-kanban-and-flow) |
| WIP Limit | 在製品上限（WIP 上限） | 規定看板各欄同時最多只能處理幾件工作，避免半成品堆積與頻繁切換造成塞車。 | [第 2 章](#/engineering/agile/02-kanban-and-flow) |
| Pull System / Push System | 拉式系統／推式系統 | 拉式是在下游有空位時才拉入下一張卡；推式則是上游不管下游多忙都硬塞工作進去。 | [第 2 章](#/engineering/agile/02-kanban-and-flow) |
| Lead Time | 前置時間 | 從需求進入承諾區起算，到真正交付給使用者的總時間（含排隊等待時間）。 | [第 2 章](#/engineering/agile/02-kanban-and-flow) |
| Cycle Time | 週期時間 | 團隊實際開始動手處理這件工作，到交付完成的內部耗時。 | [第 2 章](#/engineering/agile/02-kanban-and-flow) |
| Throughput | 吞吐量 | 固定時間區間內（如每週）真正完成交付的工作項目數量，只看做完不看開了幾張。 | [第 2 章](#/engineering/agile/02-kanban-and-flow) |
| Work Item Age | 工作項目年齡 | 尚未完成的進行中卡片，從開工到今天經過的總天數（不等於卡住的天數），用來在站會及早發現異常。 | [第 2 章](#/engineering/agile/02-kanban-and-flow) |
| Scrumban | Scrumban（Scrum 與看板混用） | 保留 Scrum 角色與定期會議節奏，並在短衝內導入看板 WIP 上限與流動指標的混用做法。 | [第 2 章](#/engineering/agile/02-kanban-and-flow) |
| Swimlane | 泳道 | 看板上的橫向分道，用來區分不同類型的工作（如新功能與緊急維運）並各自約定容量規則。 | [第 2 章](#/engineering/agile/02-kanban-and-flow) |

---

## 四、需求拆解、相對估算與價值衡量（第 3 章）

| 英文術語 | 繁體中文譯名 | 白話一句話解釋 | 主要章節連結 |
| :--- | :--- | :--- | :--- |
| User Story | 使用者故事 | 用「身為誰、想要什麼、以便獲得什麼價值」描述需求並開啟團隊對話的簡短句型。 | [第 3 章](#/engineering/agile/03-backlog-slicing-and-estimation) |
| Acceptance Criteria (AC) | 驗收條件 | 針對單一使用者故事寫出的具體檢核條件（常用「假設－當－那麼」），定義該功能做到哪裡算做好。 | [第 3 章](#/engineering/agile/03-backlog-slicing-and-estimation) |
| Epic | 史詩／大型需求 | 單一短衝做不完的大型功能構想，會隨開發接近而逐步細切成較小的工作項目。 | [第 3 章](#/engineering/agile/03-backlog-slicing-and-estimation) |
| Backlog Refinement | 待辦清單精煉（梳理） | 持續將靠近前排的需求拆小、釐清價值、補齊驗收條件並提前抓出相依性的協作習慣。 | [第 3 章](#/engineering/agile/03-backlog-slicing-and-estimation) |
| Vertical Slicing / Horizontal Slicing | 垂直切片／水平切片 | 垂直切是每次都打通前端、後端與資料庫的最小可用功能；水平切則是分層做完、最後才看得到成品。 | [第 3 章](#/engineering/agile/03-backlog-slicing-and-estimation) |
| Relative Estimation | 相對估算 | 不猜精確工時，改用熟悉的基準任務比較「B 大概是 A 的幾倍難」以降低預測失真。 | [第 3 章](#/engineering/agile/03-backlog-slicing-and-estimation) |
| Story Points | 故事點數 | 綜合衡量工作量、複雜度與不確定性的相對單位，不可換算工時、考核個人或跨隊比較。 | [第 3 章](#/engineering/agile/03-backlog-slicing-and-estimation) / [第 5 章](#/engineering/agile/05-metrics-and-scaling) |
| Fibonacci Sequence | 費氏數列 | 常見的估點刻度（`1, 2, 3, 5, 8, 13, 21…`），數字越大間距越寬，提醒不追求假精準。 | [第 3 章](#/engineering/agile/03-backlog-slicing-and-estimation) |
| Planning Poker | 估點撲克 | 團隊先各自蓋牌、倒數同時亮出點數的估算遊戲，透過討論落差逼出隱藏風險與不同假設。 | [第 3 章](#/engineering/agile/03-backlog-slicing-and-estimation) |
| Anchoring Effect | 錨定效應 | 資深成員先喊數字會影響他人不敢表達不同判斷的心理偏差，同步亮牌就是為了避開它。 | [第 3 章](#/engineering/agile/03-backlog-slicing-and-estimation) |
| Velocity | 速率 | 單一團隊在一個短衝內「完成且符合 DoD」的故事點數總和，僅供該團隊規劃自身短期容量。 | [第 3 章](#/engineering/agile/03-backlog-slicing-and-estimation) / [第 5 章](#/engineering/agile/05-metrics-and-scaling) |
| Output / Outcome | 產出／成果 | 產出是團隊做了多少東西（如上線功能數）；成果是使用者因此獲得什麼正向改變。 | [第 0 章](#/engineering/agile/00-agile-mindset) / [第 3 章](#/engineering/agile/03-backlog-slicing-and-estimation) |
| User Story Mapping / Impact Mapping | 使用者故事地圖／影響地圖 | 協助團隊攤開使用者旅程或從業務目標反推需求的視覺化工作坊技巧（詳見 `openpracticelibrary.com`）。 | [第 3 章](#/engineering/agile/03-backlog-slicing-and-estimation) |

---

## 五、工程實踐、測試與 DevOps（第 4 章）

| 英文術語 | 繁體中文譯名 | 白話一句話解釋 | 主要章節連結 |
| :--- | :--- | :--- | :--- |
| Extreme Programming (XP) | 極限編程 | 強調小步重構、結對程式設計、持續整合與 TDD 等日常工程紀律的敏捷開發方法。 | [第 4 章](#/engineering/agile/04-engineering-practices-and-devops) |
| Refactoring | 重構 | 在不改變外部行為的前提下整理程式碼內部結構，讓系統保持好讀又好改。 | [第 4 章](#/engineering/agile/04-engineering-practices-and-devops) |
| Boy Scout Rule | 童子軍原則 | 每次修改程式碼時順手讓它比打開時乾淨一點，將重構融入日常而非等系統垮掉才搶救。 | [第 4 章](#/engineering/agile/04-engineering-practices-and-devops) |
| Pair Programming | 結對程式設計 | 兩人共用螢幕合作並輪換「駕駛」與「領航員」，即時抓出盲點並讓知識在團隊內流通。 | [第 4 章](#/engineering/agile/04-engineering-practices-and-devops) |
| Test-Driven Development (TDD) | 測試驅動開發 | 遵循「紅燈（先寫會失敗的測試）→ 綠燈（寫剛好夠用的程式碼）→ 重構」循環的開發方式。 | [第 4 章](#/engineering/agile/04-engineering-practices-and-devops) |
| Test Pyramid | 測試金字塔 | 建議測試比例由多到少為：底層單元測試、中層整合測試、頂層少量端到端（E2E）測試。 | [第 4 章](#/engineering/agile/04-engineering-practices-and-devops) |
| Unit Test | 單元測試 | 隔離外部資料庫與網路、單獨驗證最小函式或邏輯的測試，數量最多、速度最快且除錯成本最低。 | [第 4 章](#/engineering/agile/04-engineering-practices-and-devops) |
| Integration Test | 整合測試 | 驗證多個模組之間、資料庫讀寫或外部介面（API）串接是否順暢合作的適量測試。 | [第 4 章](#/engineering/agile/04-engineering-practices-and-devops) |
| E2E Test (End-to-End Test) | 端到端測試 | 模擬真實使用者從頭到尾操作關鍵流程（如登入、結帳）的測試，執行最慢因此數量宜少。 | [第 4 章](#/engineering/agile/04-engineering-practices-and-devops) |
| Inverted Test Pyramid (Ice Cream Cone) | 倒金字塔／冰淇淋甜筒反模式 | 缺少單元測試、過度依賴脆弱 E2E 或人工點擊的失衡測試形狀，會拖垮短衝節奏。 | [第 4 章](#/engineering/agile/04-engineering-practices-and-devops) |
| Continuous Integration (CI) | 持續整合 | 團隊每天小步將程式碼合併回主線，交由系統自動建置並執行測試以提早發現衝突與錯誤。 | [第 4 章](#/engineering/agile/04-engineering-practices-and-devops) |
| Continuous Delivery (CD) | 持續交付 | 接續 CI 自動部署至預備環境並完成驗證，讓主線隨時處於可由人工核准安全上線的狀態。 | [第 4 章](#/engineering/agile/04-engineering-practices-and-devops) |
| Continuous Deployment (CD) | 持續部署 | 所有自動化檢查關卡全部過關後，無須人工核准即自動發布至正式環境的策略。 | [第 4 章](#/engineering/agile/04-engineering-practices-and-devops) |
| Technical Debt | 技術債 | 為了先求快或缺乏測試而留下的結構問題；若只借不還，未來每次修改都要支付額外利息成本。 | [第 4 章](#/engineering/agile/04-engineering-practices-and-devops) |
| DevOps | DevOps（開發維運協作文化） | 拆掉開發與維運的高牆，共同對穩定交付負責並結合自動化管線、監控與無指責改善的文化。 | [第 4 章](#/engineering/agile/04-engineering-practices-and-devops) |

---

## 六、度量指標與大規模敏捷（第 5 章）

| 英文術語 | 繁體中文譯名 | 白話一句話解釋 | 主要章節連結 |
| :--- | :--- | :--- | :--- |
| DORA Metrics | DORA 五大指標 | 同時衡量交付速度與穩定度的五把尺，避免團隊只追快不顧穩或完全不敢上線。 | [第 5 章](#/engineering/agile/05-metrics-and-scaling) |
| Deployment Frequency | 部署頻率 | DORA 速度指標：團隊多常能把程式碼順利推到正式環境。 | [第 5 章](#/engineering/agile/05-metrics-and-scaling) |
| Lead Time for Changes | 變更前置時間 | DORA 速度指標：程式碼改完提交後，要等多久才能真正跑在正式環境上。 | [第 5 章](#/engineering/agile/05-metrics-and-scaling) |
| Change Failure Rate | 變更失敗率 | DORA 穩定指標：每次部署至正式環境後，有多少比例會導致異常、需要回滾或緊急修補。 | [第 5 章](#/engineering/agile/05-metrics-and-scaling) |
| Failed Deployment Recovery Time | 失敗部署恢復時間 | DORA 速度指標：部署出問題、需要立刻處理時，團隊要花多久才能恢復正常運作（取代早期的 MTTR）。 | [第 5 章](#/engineering/agile/05-metrics-and-scaling) |
| Deployment Rework Rate | 部署重工率 | DORA 穩定指標：所有部署中，計畫外、為了處理正式環境事故而做的比例。 | [第 5 章](#/engineering/agile/05-metrics-and-scaling) |
| Evidence-Based Management (EBM) | 證據導向管理 | 將經驗主義延伸至組織層級，用真實市場與客戶價值數據取代感覺或簡報來決定投資方向。 | [第 5 章](#/engineering/agile/05-metrics-and-scaling) |
| Key Value Areas (KVA) | 關鍵價值領域 | EBM 四個觀察面向：目前價值、未實現價值、上市時間、創新能力。 | [第 5 章](#/engineering/agile/05-metrics-and-scaling) |
| Vanity Metrics / Outcome Metrics | 虛榮指標／結果指標 | 虛榮指標看似熱鬧卻難反映真實價值（如關單數、程式行數）；結果指標直接檢視客戶價值與交付健康。 | [第 5 章](#/engineering/agile/05-metrics-and-scaling) / [第 6 章](#/engineering/agile/06-assessments-and-ai-collaboration) |
| Goodhart's Law | 古德哈特定律 | 當一個衡量指標被當成考核或獎懲目標時，團隊會開始最佳化數字而非解決真問題，指標因而失真。 | [第 5 章](#/engineering/agile/05-metrics-and-scaling) |
| Nexus | Nexus（多團隊 Scrum 框架） | 適合約 3～9 組 Scrum 團隊共用一份待辦清單、一位 PO 並每輪產出整合增量的精簡多團隊框架。 | [第 5 章](#/engineering/agile/05-metrics-and-scaling) |
| LeSS (Large-Scale Scrum) | 大型 Scrum 框架（LeSS） | 主張「用更少框架解決更大規模」，優先消除多餘層級與架構相依性，並組成跨職能功能團隊。 | [第 5 章](#/engineering/agile/05-metrics-and-scaling) |
| Modern Agile | Modern Agile（現代敏捷原則） | 四項高階原則：成就他人、讓安全成為前提、快速實驗與學習、持續交付價值。 | [第 5 章](#/engineering/agile/05-metrics-and-scaling) |
| Coupling / Dependency | 耦合／相依性 | 系統模組或團隊之間互相牽制、必須彼此等待的程度；耦合越高，變更與協作越容易卡死。 | [第 5 章](#/engineering/agile/05-metrics-and-scaling) |
| Component Team / Feature Team | 元件團隊／功能團隊 | 元件團隊按前端／後端／資料庫分工容易互相等待；功能團隊跨職能端到端交付完整垂直切片。 | [第 5 章](#/engineering/agile/05-metrics-and-scaling) |

---

## 七、實力驗收與 AI 時代協作（第 6 章）

| 英文術語 | 繁體中文譯名 | 白話一句話解釋 | 主要章節連結 |
| :--- | :--- | :--- | :--- |
| AI Fluency | AI 素養 | 不只是背提示詞，而是懂得判斷 AI 何時可靠、辨識錯誤產出，並守住人類不能外包的把關責任。 | [第 6 章](#/engineering/agile/06-assessments-and-ai-collaboration) |
| Open Assessments | 免費開放測驗 | Scrum.org 提供的免費情境測驗（含 Scrum、PO、Developer、Kanban、Nexus/EBM 與 AI 延伸），適合抓出盲點。 | [第 6 章](#/engineering/agile/06-assessments-and-ai-collaboration) |

---

## 八、易混淆詞彙速查

| 易混淆組合 | 核心差別 | 一句話記憶法 | 參考章節 |
| :--- | :--- | :--- | :--- |
| **DoD vs. AC**（完成的定義 vs. 驗收條件） | **DoD** 是**所有**待辦項目共通的品質底線（如測試執行成功、無寫死密碼）；**AC** 是**單一**故事專屬的功能檢核條件（如幾點前可取消訂單）。 | **DoD 管全隊品質門檻，AC 管這一張單的功能邊界。** | [第 1 章](#/engineering/agile/01-scrum-basics) / [第 3 章](#/engineering/agile/03-backlog-slicing-and-estimation) |
| **Lead Time vs. Cycle Time**（前置時間 vs. 週期時間） | 看板的 **Lead Time** 從進入承諾區算到交付（含排隊）；**Cycle Time** 只算實際開工到交付。另外 DORA 的**變更前置時間**則專指「程式碼改完提交到上線正式環境」。 | **Lead Time 是需求方感覺等了多久，Cycle Time 是團隊實際做了多久。** | [第 2 章](#/engineering/agile/02-kanban-and-flow) / [第 5 章](#/engineering/agile/05-metrics-and-scaling) |
| **Output vs. Outcome**（產出 vs. 成果） | **Output** 是做了多少功能或關了幾張單（偏虛榮指標）；**Outcome** 是使用者行為與問題有沒有真的改善（偏結果指標）。 | **Output 問「我們做了多少」，Outcome 問「到底有沒有用」。** | [第 0 章](#/engineering/agile/00-agile-mindset) / [第 3 章](#/engineering/agile/03-backlog-slicing-and-estimation) / [第 5 章](#/engineering/agile/05-metrics-and-scaling) |
| **CI vs. 持續交付 vs. 持續部署** | **CI** 自動建置與測試；**持續交付**再把版本送到預備環境維持隨時可上線（人工按發布鈕）；**持續部署**則是關卡全過後直接自動上正式環境。 | **CI 驗對錯，持續交付是隨時能上線，持續部署是自動上線。** | [第 4 章](#/engineering/agile/04-engineering-practices-and-devops) |
| **Scrum vs. Kanban**（與 Scrumban 混用） | **Scrum** 用固定短衝與角色節奏交付新產品增量；**Kanban** 不切固定週期，靠 WIP 上限維持連續流動；兩者混用（**Scrumban**）可同時顧目標與插單。 | **目標明確用 Scrum，高變動維運用 Kanban，兩者都要就混用。** | [第 1 章](#/engineering/agile/01-scrum-basics) / [第 2 章](#/engineering/agile/02-kanban-and-flow) |
| **Doing Agile vs. Being Agile** | **Doing Agile** 只有架起看板與開會議等外在儀式；**Being Agile** 是面對變化時真正依照透明、檢視與調適做決策。 | **Doing 是招式，Being 是內功。** | [第 0 章](#/engineering/agile/00-agile-mindset) |
| **垂直切片 vs. 水平切片** | **垂直切片**每刀都貫穿前後端與資料庫，立刻能操作驗證；**水平切片**一次只做一層（如先做完所有資料表），最後才能看到東西。 | **千層蛋糕要由上往下切一小口，別先吃完一整層餅皮。** | [第 3 章](#/engineering/agile/03-backlog-slicing-and-estimation) |
| **元件團隊 vs. 功能團隊** | **元件團隊**按技術層分組（前端組、後端組），做一個功能常互等；**功能團隊**跨職能，能自己從頭到尾交付一個完整垂直切片。 | **元件團隊容易排隊交棒，功能團隊直接端到端跑完。** | [第 5 章](#/engineering/agile/05-metrics-and-scaling) |

---

[返回教材目錄](#/engineering/agile/overview) ｜ [原始大綱 agile.md](#/engineering/agile/syllabus) ｜ [從第 0 章開始閱讀](#/engineering/agile/00-agile-mindset)
