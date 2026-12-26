# PostgreSQL 完整自學教材大綱（由淺入深）

這份教材大綱整合了網路上最優質、免費且持續更新的 PostgreSQL 學習資源。每一章節都用淺白的方式說明「這一段到底在學什麼」、「為什麼重要」，並直接標註對應的免費資源連結，方便你邊看邊練，一步步從新手進階到能獨立調校與維運的專家。

---

## 第 0 章：學習地圖與免安裝暖身

在真正開始寫 SQL 之前，先建立整體概念，並用最省力的方式打開第一個可操作的 PostgreSQL 環境。

### 0.1 認識資料庫結構與免費練習環境
* **要學什麼**：搞懂 PostgreSQL 的層級關係（一個伺服器 Cluster 裡面有多個 Database，每個 Database 裡有 Schema，Schema 裡才是 Table）。順便熟悉不用安裝軟體、打開瀏覽器就能直接下 SQL 的練習場。
* **白話重點**：就像電腦裡的「硬碟 → 資料夾 → 子資料夾 → 檔案」，弄清楚這層關係才不會以後找不到自己建的表。
* **對應資源**：
  * [roadmap.sh — PostgreSQL DBA 學習地圖](https://roadmap.sh/postgresql-dba)（快速瀏覽整體技能樹）
  * [Crunchy Data Postgres Playground](https://www.crunchydata.com/developers/playground)（免安裝瀏覽器實作環境）
  * [PostgreSQL Tutorial for Beginners Full Course（YouTube）](https://www.youtube.com/watch?v=u3Xyw6DXm_o)（影片快速暖身）

---

## 第 1 章：基礎語法與核心型別（建立正確習慣）

這一章的目標是能用標準且道地的 PostgreSQL 語法，完成日常的增刪改查（CRUD），並避開跨資料庫轉移者最常犯的錯。

### 1.1 資料型別與避坑指南
* **要學什麼**：認識 PostgreSQL 常用的資料型別，例如 `TEXT`（推薦用來存字串）、`TIMESTAMPTZ`（含時區的時間戳記，絕對優先於不含時區的版本）、`BOOLEAN`、`UUID`，以及自動遞增主鍵的現代寫法（`GENERATED ALWAYS AS IDENTITY`，取代舊式 `SERIAL`）。
* **白話重點**：PostgreSQL 有些「反直覺」但其實很聰明的設計。一開始選對型別，未來能省下無數改資料庫結構的痛苦。
* **對應資源**：
  * [PostgreSQL 正體中文使用手冊（PostgreSQL.TW）](https://docs.postgresql.tw/)（查閱「資料型別」章節）
  * [PostgreSQL Wiki：Don't Do This](https://wiki.postgresql.org/wiki/Don't_Do_This)（新手與轉職者必看的避雷清單）

### 1.2 基本查詢、過濾與資料異動
* **要學什麼**：`SELECT`、`WHERE`、`ORDER BY`、`LIMIT` 的用法，以及 `INSERT`、`UPDATE`、`DELETE`。特別要學會 PostgreSQL 好用的 **`RETURNING`** 子句（新增或修改資料時，順便把剛改好的欄位或 ID 直接回傳給程式，不用再多查一次）。
* **白話重點**：把資料「存進去、找出來、改掉、刪掉」，並學會用 `RETURNING` 讓後端程式少跑一趟查詢。
* **對應資源**：
  * [PostgreSQL Tutorial（Neon 版）— 基礎教學](https://neon.com/postgresql/tutorial)
  * [PGExercises](https://pgexercises.com/)（先完成：基礎查詢 12 題、資料異動 9 題）

---

## 第 2 章：實戰查詢與報表分析（練出肌肉記憶）

當基礎操作沒問題後，這一章訓練你如何處理真實世界中複雜的關聯資料與統計需求。

### 2.1 多表關聯（Join）與子查詢
* **要學什麼**：熟練 `INNER JOIN`、`LEFT JOIN`、`FULL OUTER JOIN` 的差別，知道什麼時候該用 `EXISTS` 而不是 `IN`，以及如何用 `UNION` 合併兩組查詢結果。
* **白話重點**：真實系統的資料不會全塞在同一張表裡，你要學會像拼拼圖一樣，把訂單、會員、商品等不同表格安全又正確地串起來。
* **對應資源**：
  * [PGExercises](https://pgexercises.com/)（完成：Join 與子查詢 8 題）

### 2.2 聚合運算、日期與字串處理
* **要學什麼**：用 `GROUP BY`、`HAVING` 做分類統計（例如每月總營收），學會日期時間的加減與截斷（如 `DATE_TRUNC`），以及常用的字串清理與格式轉換函數。
* **白話重點**：這是做後台報表、數據儀表板每天都會用到的基本功。
* **對應資源**：
  * [PGExercises](https://pgexercises.com/)（完成：日期與時間戳記 10 題、字串處理 7 題）

### 2.3 進階 SQL：CTE、視窗函數與遞迴查詢
* **要學什麼**：
  * **CTE（`WITH` 語法）**：把一長串難懂的查詢拆成一個個有名字的小步驟，讓 SQL 變好讀。
  * **視窗函數（Window Functions）**：如 `ROW_NUMBER()`、`RANK()`、`LAG()`、`LEAD()`，在不壓縮掉明細資料的前提下，同時算出排名或跟上一筆資料的差異。
  * **遞迴查詢（Recursive CTE）**：用來處理樹狀結構（例如無限層級的組織架構、分類選單、留言串）。
* **白話重點**：學會這三招，你的 SQL 功力會從「能動就好」躍升到「能優雅解決複雜業務邏輯」。
* **對應資源**：
  * [PGExercises](https://pgexercises.com/)（完成：聚合與視窗函數 22 題、遞迴查詢 3 題）
  * [Crunchy Data Postgres Playground](https://www.crunchydata.com/developers/playground)（搭配內建的視窗函數與 CTE 引導式教學）

---

## 第 3 章：PostgreSQL 獨門利器與程式化能力

這一章介紹為什麼這麼多開發者愛上 PostgreSQL——它不只是傳統關聯式資料庫，還內建了非常強大的半結構化資料與邏輯處理能力。

### 3.1 `JSONB` 與陣列（Array）
* **要學什麼**：什麼時候該把資料正規化成獨立表格，什麼時候適合直接塞進 `JSONB` 欄位（例如彈性很高的設定檔或第三方 API 回傳內容）；以及怎麼用陣列欄位與對應運算子進行查詢。
* **白話重點**：讓你保有傳統資料庫的穩定與交易安全，同時享有類似 NoSQL 的彈性。
* **對應資源**：
  * [Crunchy Data Postgres Playground](https://www.crunchydata.com/developers/playground)（陣列與 `JSONB` 互動教學）
  * [PostgreSQL 正體中文使用手冊（PostgreSQL.TW）](https://docs.postgresql.tw/)

### 3.2 交易隔離與 PL/pgSQL 基礎
* **要學什麼**：了解交易（Transaction）的 `BEGIN`、`COMMIT`、`ROLLBACK`，以及 PostgreSQL 支援**交易式 DDL**（連建表、改欄位都能在交易失敗時安全復原）。接著認識 `View`、觸發器（Trigger）與 PL/pgSQL 預存程序的基本寫法。
* **白話重點**：確保轉帳、扣庫存這類重要操作「要嘛全部成功，要嘛全部取消」，不會做到一半把資料搞壞。
* **對應資源**：
  * [PostgreSQL Tutorial（Neon 版）— Advanced](https://neon.com/postgresql/advanced)

---

## 第 4 章：索引策略與查詢效能調校（告別慢查詢）

資料量從幾千筆變成幾千萬筆時，寫得不好的 SQL 會讓系統直接卡死。這一章教你如何看懂資料庫的思考方式，並精準加速查詢。

### 4.1 徹底搞懂索引（Index）原理與實戰
* **要學什麼**：理解最常用的 B-Tree 索引是如何工作的、為什麼複合索引的**欄位順序**很重要、哪些寫法（如在欄位上包函數或型別轉型）會讓索引失效。另外認識 PostgreSQL 特色的 **Partial Index（部分索引）**，以及用 **Keyset 分頁**取代拖垮效能的 `OFFSET` 分頁。
* **白話重點**：索引就像書本後面的目錄，但不是目錄建越多越好，建對地方才能秒查又不拖慢寫入速度。
* **對應資源**：
  * [Use The Index, Luke!](https://use-the-index-luke.com/)（英文原版） / [開源中文翻譯版](https://github.com/passionatefool/USE-THE-INDEX-LUKE)

### 4.2 看懂執行計畫（`EXPLAIN ANALYZE`）
* **要學什麼**：學會對慢查詢加上 `EXPLAIN ANALYZE`，分辨「全表掃描（Seq Scan）」與「索引掃描（Index Scan）」，認識三種 Join 演算法（Nested Loop / Hash Join / Sort-Merge Join），找出查詢中真正最耗時的瓶頸點。
* **白話重點**：學會看懂這張「診斷報告」，你優化效能就不再靠猜，而是能直接對症下藥。
* **對應資源**：
  * [PostgreSQL Wiki：Using EXPLAIN](https://wiki.postgresql.org/wiki/Using_EXPLAIN)
  * [Crunchy Data Postgres Playground](https://www.crunchydata.com/developers/playground)（索引、分割表與效能分析單元）

---

## 第 5 章：資料庫管理與日常維運（DBA 基礎）

當你的服務準備上線給真實用戶使用時，需要學會權限控管、備份還原與故障排查。

### 5.1 角色、權限管理與 `psql` 命令列
* **要學什麼**：建立不同的資料庫角色（Role）並賦予最小必要權限（不要讓所有程式都用最高權限 `postgres` 帳號連線），並熟悉終端機工具 `psql` 的常用指令（例如 `\dt`、`\di`、`\d+`、`\timing`）。
* **白話重點**：做好門禁管制避免誤刪資料，並學會用最輕量、線上除錯最可靠的文字介面工具。
* **對應資源**：
  * [PostgreSQL Tutorial（Neon 版）— Administration](https://neon.com/postgresql/administration)
  * [Snowflake Learn Postgres 與全日實作工作坊](https://www.snowflake.com/en/developers/postgres/learn-postgres-tutorials/)

### 5.2 備份、還原與監控排查
* **要學什麼**：學會用 `pg_dump` / `pg_restore` 做邏輯備份與還原，了解基本連線數管理、鎖等待排查與常見的維運除錯流程。
* **白話重點**：硬碟會壞、人會手滑，只有「成功演練過還原」的備份才是真正的備份。
* **對應資源**：
  * [PostgreSQL Tutorial（Neon 版）— Administration](https://neon.com/postgresql/administration)
  * [roadmap.sh — PostgreSQL DBA 學習地圖](https://roadmap.sh/postgresql-dba)

---

## 第 6 章：底層核心架構與新特性（資深工程師深化）

這一章深入引擎內部，解釋為什麼 PostgreSQL 會出現某些行為（例如表膨脹），以及它如何兼顧極致的高併發與資料可靠性。

### 6.1 實體結構、MVCC 與 Vacuum（真空回收）
* **要學什麼**：了解資料在磁碟與記憶體中是怎麼存放的，搞懂 **MVCC（多版本併發控制）** 如何利用 `xmin`、`xmax`、`ctid` 讓「讀寫互不阻塞」，以及為什麼更新或刪除資料後會產生死元組（Dead Tuples），需要靠 **Vacuum / Autovacuum** 定期清理避免表膨脹（Bloat）。
* **白話重點**：終於能聽懂資深工程師常說的「MVCC」與「表膨脹」到底是什麼意思，遇到資料庫莫名變慢或硬碟暴增時知道怎麼抓兇手。
* **對應資源**：
  * [The Internals of PostgreSQL（Hironobu Suzuki）](https://www.interdb.jp/pg/)（圖解極詳盡，可搭配 [GitHub 開源中文翻譯](https://github.com/Vonng/pg-internal)）
  * [PostgreSQL 14 Internals（免費 PDF 專書）](https://edu.postgrespro.com/postgresql_internals-14_en.pdf)

### 6.2 WAL 日誌、PITR、複製與新版本追蹤
* **要學什麼**：理解 **WAL（預寫式日誌）** 如何確保當機時資料不遺失，並延伸出 **PITR（時間點復原）** 與實體 / 邏輯複製（Replication）。同時追蹤最新 PostgreSQL 18 / 19 的重要演進（如 Asynchronous I/O、原生 `REPACK` 在線空間回收、`pg_plan_advice` 等）。
* **白話重點**：弄清楚大型系統是怎麼做到「主機突然斷電資料也不會少一筆」以及「一主多從讀寫分離」。
* **對應資源**：
  * [The Internals of PostgreSQL（Hironobu Suzuki）](https://www.interdb.jp/pg/)（包含邏輯複製與 Asynchronous I/O 新章節）
  * [PostgreSQL 官方英文文件與 Release Notes](https://www.postgresql.org/docs/)

### 6.3 觀念延伸：通用關聯式資料庫原理
* **要學什麼**：跳脫單一產品，從計算機科學的角度把 Buffer Pool、B+Tree、查詢最佳化器、並發控制與故障復原串連起來。
* **白話重點**：一旦打通這層任督二脈，未來無論換到哪一種資料庫（Oracle、MySQL、PostgreSQL 或分散式資料庫），你都能一眼看穿它的設計邏輯。
* **對應資源**：
  * [CMU 15-445（Intro to Database Systems）](https://strongduanmu.com/wiki/cmu_15_445/)

---

## 建議學習檢核表

你可以按照下面的順序打勾追蹤進度：

- [ ] **第 0 章**：能在瀏覽器 Playground 成功執行第一句 SQL
- [ ] **第 1 章**：完成 `PGExercises` 基礎查詢與資料異動題組，看完 *Don't Do This*
- [ ] **第 2 章**：刷完 `PGExercises` 全數 71 題（含視窗函數與遞迴 CTE）
- [ ] **第 3 章**：能實際用 `JSONB` 存儲並查詢半結構化資料，理解交易式 DDL
- [ ] **第 4 章**：讀完 *Use The Index, Luke!*，並能獨立解讀 `EXPLAIN ANALYZE` 輸出
- [ ] **第 5 章**：熟悉 `psql` 常用指令、最小權限角色設定與 `pg_dump` 備份還原
- [ ] **第 6 章**：讀完 *The Internals of PostgreSQL* 核心章節（MVCC、Vacuum、WAL、複製）