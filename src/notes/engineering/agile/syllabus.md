# 敏捷開發（Agile）由淺入深教學材料大綱

這份自學大綱整合了全球最扎實的免費官方規範、繁體中文導讀與工程實踐網站，將敏捷開發拆解為 **7 個由淺入深的章節**（第 0 章～第 6 章）。每個章節都以淺白語言說明「這一段到底在學什麼」與「讀完後該檢核自己會不會」，適合利用碎片時間循序漸進完成。

---

## 第 0 章：起點——為什麼需要敏捷？

### 這一章在學什麼
過去做軟體或專案，常常習慣先把所有規格一次寫死、照表操課，等半年後做完才發現市場變了或使用者根本不想要。這一章要幫你建立「擁抱變化、小步快跑、持續修正」的底層心態，並釐清常見誤區（例如：敏捷**不是**不寫文件，也**不是**不用做長期規劃）。

### 核心觀念
* **傳統瀑布式 vs. 敏捷式**：一個假設「環境很穩定、計畫不會變」，一個承認「環境充滿不確定、需要邊做邊學」。
* **經驗主義三大支柱**：
  1. **透明（Transparency）**：讓所有人看到一樣的現況與進度，不報喜不報憂。
  2. **檢視（Inspection）**：定期停下來檢查成果與流程有沒有偏離方向。
  3. **調適（Adaptation）**：發現問題就立刻調整，而不是等整個專案結束才檢討。
* **敏捷 4 大價值觀與 12 項原則**：理解為什麼敏捷強調「互動勝過流程」、「可用軟體勝過詳盡文件」、「回應變化勝過遵循計畫」。

### 對應免費資源
* [Agile Manifesto《敏捷軟體開發宣言》（繁中）](https://agilemanifesto.org/iso/zhcht/manifesto.html)
* [Agile Manifesto《敏捷宣言 12 項原則》（繁中）](https://agilemanifesto.org/iso/zhcht/principles.html)
* [IBM SkillsBuild：Agile Explorer 數位徽章路徑](https://skillsbuild.org/digital-credentials)（約 7 小時，適合作為整體概念熱身）

### 學習檢核點
- [ ] 能用自己的話向沒聽過敏捷的朋友解釋：「為什麼小步交付比一次做完更好？」
- [ ] 能說出「做敏捷（Doing Agile）」和「是敏捷（Being Agile）」的差別。

---

## 第 1 章：團隊怎麼跑？——Scrum 基礎框架

### 這一章在學什麼
光有心態不夠，團隊需要一套清楚的「遊戲規則」來協作。Scrum 是目前最普及的敏捷框架，它把工作切成固定長度的小週期（短衝／Sprint，通常 1～4 週），每個週期結束都必須端出一點「真正能用的東西」。

### 核心觀念
* **3 種責任分工**：
  * **產品負責人（Product Owner, PO）**：決定「要做什麼」以及「先後順序」，確保團隊做的是最有價值的事。
  * **Scrum Master**：確保大家理解並遵守規則，幫忙排除流程障礙與改善協作。
  * **開發者（Developers）**：真正動手把東西做出來、測試並確保品質的跨職能成員。
* **5 個固定活動**：短衝（Sprint）本身、短衝規劃會議、每日站立會議（不是向主管報進度，而是團隊對齊今天怎麼合作）、短衝檢視會議（看成品、聽回饋）、短衝自省會議（檢討怎麼合作得更順）。
* **3 個核心工件**：產品待辦清單、短衝待辦清單、產品增量（Increment）。
* **5 大價值觀**：承諾、專注、開放、尊重、勇氣。

### 對應免費資源
* [官方《Scrum 指南》2020 年 11 月版繁中 PDF](https://scrumguides.org/docs/scrumguide/v2020/2020-Scrum-Guide-Chinese-Traditional.pdf)（建議完整精讀至少兩遍）
* [鈦坦科技「敏捷工具技」](https://titansoft.com/tw/agile_toolkits)（特別推薦先看 Scrum 基礎與各類會議介紹）
* [Visual Paradigm 繁體中文 Scrum 專區](https://www.visual-paradigm.com/tw/scrum/)（搭配圖解快速記住角色與流程）

### 學習檢核點
- [ ] 能不看筆記畫出 Scrum 循環圖（包含產品待辦清單、短衝規劃、每日站會、檢視會議、自省會議）。
- [ ] 能說出「完成的定義（Definition of Done, DoD）」為什麼可以避免團隊吵架。

---

## 第 2 章：讓工作順暢流動——Kanban 看板與混用技巧

### 這一章在學什麼
不是所有工作都適合每兩週切一次週期（例如客服修 Bug 或突發維運任務）。這一章會教你用「看板（Kanban）」把工作流視覺化，重點不再是「短衝內塞多少事」，而是**限制同時進行的工作量**，讓每件事都更快做完。

### 核心觀念
* **可視化工作流**：把「待辦 → 分析 → 開發 → 測試 → 完成」攤在陽光下，一眼看出哪裡塞車。
* **在製品上限（WIP Limit）**：與其同時開 10 個半成品，不如規定每個欄位最多只能放 3 件，做完一件才能再拉下一件進來（拉式系統）。
* **關鍵時間指標**：
  * **前置時間（Lead Time）**：從需求被提出、進入承諾區，到真正交付出去的總時間。
  * **週期時間（Cycle Time）**：團隊實際動手處理這件工作所花的時間。
* **常見會議反模式**：學會辨識「把每日站會開成輪流報告昨天做了什麼」、「自省會議只會抱怨卻沒有改善行動」等假敏捷現象。

### 對應免費資源
* [The Kanban Guide（官方看板指南，2025 年 5 月版）](https://kanbanguides.org/the-kanban-guide/)
* [Atlassian Agile Coach：Scrum 指南](https://www.atlassian.com/agile/scrum) ／ [Kanban 指南](https://www.atlassian.com/agile/kanban)
* [Atlassian：Jira Scrum 免費實戰教學](https://www.atlassian.com/agile/tutorials/how-to-do-scrum-with-jira)
* [Mountain Goat Software：Scrum 完整指南](https://www.mountaingoatsoftware.com/agile/scrum)（看常見實務問題與反模式）
* [鈦坦科技「短衝自省會議」](https://titansoft.com/tw/agile_toolkits/sprint-retrospective)

### 學習檢核點
- [ ] 能判斷「高變動的線上維運」和「目標明確的新產品開發」分別適合 Kanban 還是 Scrum。
- [ ] 能替自己日常的工作或專案設計一面包含 WIP 上限的簡易看板。

---

## 第 3 章：切對需求才不會白忙——需求拆解與相對估算

### 這一章在學什麼
很多團隊流程跑得很標準，但還是常常做不出東西，原因通常是「需求切得太大」或「一直在做沒人要的功能」。這一章教你怎麼把龐大的想法，切成一塊塊「小而完整、可獨立驗收」的任務，並學會用相對大小來估算工作量。

### 核心觀念
* **使用者故事（User Story）與驗收條件**：用「誰、想要什麼、為了達成什麼目的」來描述需求，而不是一上來就只寫技術規格。
* **垂直切片（Vertical Slicing）**：
  * *錯誤切法（水平切）*：這個禮拜只做資料庫，下個禮拜做後端，第三週做前端——前兩週完全沒東西能給使用者看。
  * *正確切法（垂直切）*：先做出一個極簡但「前後端與資料庫都打通」的陽春功能，馬上就能測試與收回饋。
* **相對估算（Story Points）**：人類不擅長猜「這件事要花 13.5 小時」，但很擅長比較「B 任務大概是 A 任務的兩倍難」。重點是團隊達成共識，**絕對不能**拿點數來等同工時或考核個人績效。
* **產出（Output） vs. 成果（Outcome）**：重點不是這季寫了多少功能，而是使用者有沒有真的因此解決問題。

### 對應免費資源
* [Mountain Goat Software 免費敏捷工具集](https://www.mountaingoatsoftware.com/tools)（直接試玩 **Planning Poker** 線上估點、**Story Critic** 使用者故事健檢）
* [Atlassian Agile Coach](https://www.atlassian.com/agile) 內的 User Stories、Epics 與 Backlog 管理單元
* **Open Practice Library**（搜尋 `openpracticelibrary.com`，學習 User Story Mapping、Impact Mapping 等工作坊技巧）

### 學習檢核點
- [ ] 拿到一個大需求時，能將它拆成至少 3 個可以獨立演示、各自帶有價值的垂直切片。
- [ ] 能向主管或夥伴說明「為什麼不能比較 A 團隊跟 B 團隊的 Story Points 總數」。

---

## 第 4 章：工程底子決定能走多遠——技術實踐與 DevOps

### 這一章在學什麼
這是敏捷開發最容易被非技術背景的人忽略、卻最關鍵的一章。如果程式碼改一處壞三處、每次上線都要靠人工點好幾天測試，那「每兩週穩定交付」最後只會變成靠加班硬撐。這一章教你如何靠工程紀律與自動化工具撐住敏捷的快節奏。

### 核心觀念
* **極限編程（XP）日常實踐**：小步重構（讓程式碼保持好改）、結對程式設計（Pair Programming，即時交流與減少盲點）、持續整合（每天把程式碼合併並自動檢查）。
* **測試金字塔**：
  * **底層（單元測試）**：數量最多、跑得最快、成本最低，幫你擋掉大部分邏輯錯誤。
  * **中層（整合測試）**：適量驗證不同模組或資料庫之間能不能好好合作。
  * **頂層（E2E 端到端測試）**：數量最少，只守住最關鍵的使用者操作流程，避免測試又慢又容易誤報。
* **CI/CD 自動化交付管線**：把「建置 → 測試 → 部署」自動化，降低人工出錯機率，並搭配技術債治理，把重構當成日常工作而不是等系統垮掉才搶救。

### 對應免費資源
* [Martin Fowler〈Agile Software Guide〉](https://martinfowler.com/agile.html)（工程師必讀經典彙整：涵蓋 XP、Refactoring、Self-Testing Code、Continuous Delivery）
* [Atlassian 敏捷開發者指南](https://www.atlassian.com/agile/software-development/developer)
* [Microsoft Learn：DevOps 與敏捷入門模組](https://learn.microsoft.com/en-us/training/modules/introduction-to-devops/)
* [Microsoft Learn：DevOps 工程師學習路徑](https://learn.microsoft.com/en-us/training/career-paths/devops-engineer)
* [Scrum.org 數位學習路徑](https://www.scrum.org/resources/scrum-digital-learning-paths) 中的 **Software Developer** 路線

### 學習檢核點
- [ ] 能解釋為什麼「自動化測試倒金字塔（幾乎只靠手動或 E2E 測試）」會拖垮短衝節奏。
- [ ] 能理解 CI（持續整合）與 CD（持續交付／部署）如何降低每次改動上線的恐懼感。

---

## 第 5 章：從一組團隊到整個組織——度量指標與大規模敏捷

### 這一章在學什麼
當產品變大、需要好幾組團隊同時開發時，問題會從「單一團隊怎麼合作」變成「怎麼減少跨團隊互相等待」以及「管理層該看什麼數據才不會扭曲團隊行為」。

### 核心觀念
* **健康交付指標（DORA 指標）**：觀察團隊整體交付效能與穩定度的五把尺——部署頻率、變更前置時間、失敗部署恢復時間、變更失敗率、部署重工率。
* **證據導向管理（EBM）**：不靠感覺或寫了多少文件做決策，而是透過真實的市場與客戶價值數據來驗證投資方向。
* **大規模敏捷思維（Nexus / LeSS）**：面對多團隊互相卡依賴時，優先思考「能不能簡化產品架構、減少程式碼耦合」，而不是直覺透過增加更多跨團隊開會層級來硬撐。

### 對應免費資源
* **DORA 官方網站**（搜尋 `dora.dev`，查閱指標定義與研究分析）
* [Scrum.org 數位學習路徑](https://www.scrum.org/resources/scrum-digital-learning-paths)（延伸閱讀 **Nexus Guide** 多團隊框架與 **EBM Guide** 證據導向管理）
* **LeSS 官方網站**（搜尋 `less.works`，免費且深入的大規模敏捷原則與系統思考圖解）
* **Modern Agile**（搜尋 `modernagile.org`，精煉的四項高階敏捷原則）

### 學習檢核點
- [ ] 能分辨「虛榮指標」（例如：團隊開了多少張單、程式碼寫了幾行）與「結果指標」（例如：客戶滿意度、變更失敗率）。
- [ ] 遇到多團隊總是互相等待時，能先從「架構相依性」與「需求邊界」找原因。

---

## 第 6 章：驗收實力——免費刷題、情境模擬與 AI 時代協作

### 這一章在學什麼
看懂文章跟實際遇到兩難情境是兩回事。這一章透過免費的權威模擬測驗與虛擬專案情境，幫你抓出還殘留在腦中的傳統瀑布式盲點，並補上 AI 工具進入團隊後的新協作觀念。

### 核心觀念
* **情境判斷與權責邊界**：練習在「老闆臨時插單」、「需求還很模糊」、「團隊估不準」等真實情境下，依據經驗主義與自組織原則做出合理決策。
* **AI 與敏捷協作**：了解當 AI 參與需求梳理、測試生成與開發輔助後，團隊成員的角色重點與檢視標準如何演進。

### 對應免費資源
* [Scrum.org Open Assessments 免費開放測驗](https://www.scrum.org/open-assessments)（推薦順序：Scrum Open → Product Owner Open / Scrum Developer Open → Scrum with Kanban Open → Nexus / EBM Open，以及 **SM AI**、**PO AI**、**AI Fluency for Product Team Members Open**）
* [Simplilearn SkillUp 免費敏捷課程專區](https://www.simplilearn.com/skillup-free-online-courses/agile-and-scrum)（每堂約 2～5 小時，適合用影音快速複習並取得入門結業證書）
* [Forage 遠端模擬專案](https://www.theforage.com/simulations?companies=jpmorgan)（約 5～6 小時體驗大型企業開發團隊的協作情境，是否涵蓋敏捷流程依各專案大綱為準）

### 學習檢核點
- [ ] 在 **Scrum Open** 與 **Scrum Developer Open** 測驗中，能穩定答對 85%～90% 以上，並且說得出每一題「其他錯誤選項錯在哪裡」。

---

## 附錄：自學避坑與節奏建議

* **搭配實戰最快**：每天花 30～60 分鐘推進一個小節，同時拿手上正在進行的一張需求單、一面任務看板或一個小專案來對照套用。
* **別掉進舊文章的免費課陷阱**：網路上很多舊文章仍推薦「去 Coursera 免費旁聽敏捷課程」，但 **Coursera 已於 2025 年 8 月 8 日取消多數課程的免費旁聽（Audit）機制**；若想零成本完整學完，直接依照本大綱的完全免費資源前進即可。