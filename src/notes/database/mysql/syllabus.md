# MySQL 完整自學教學材料大綱（由淺入深）

> **適用對象**：想從零開始，一路學到實務開發、效能調校與 InnoDB 底層原理的學習者。
> **建議環境**：使用 **Docker** 架設 **MySQL 8.4 LTS** 或 **9.7 LTS**，避免被網路上停留在 5.7 的舊文章誤導。
> **核心原則**：先求寫得出來（語法），再求設計得對（正規化與型態），接著求跑得快（索引與調校），最後求看得懂底層（InnoDB 與維運）。

---

## 第 0 章：環境準備與起手式（預計 1～2 天）
**學習目標**：把練習場地架起來，不要卡在安裝環境的挫折感裡。

* **0.1 認識關聯式資料庫**
  * 用「很多張互相關聯的 Excel 表格」來理解資料庫（Database）、資料表（Table）、欄位（Column）、資料列（Row）。
* **0.2 安裝與連線**
  * 學習用 Docker 快速啟動一個 MySQL 8.4 LTS / 9.7 LTS 容器，並安裝圖形介面工具 **MySQL Workbench**（或 DBeaver）連進去。
* **0.3 匯入練習資料庫**
  * 匯入 `classicmodels`（經典商業訂單資料）與官方的 **Sakila**（影視租賃系統），之後所有語法都直接拿它們來練手。
* **搭配資源**
  * [彭彭的教學影片（MySQL 資料庫全攻略）](https://www.youtube.com/watch?v=u7hp4UBN_CE)（快速看懂關聯式資料庫與 Workbench 連線）
  * [MySQLTutorial.org](https://www.mysqltutorial.org/)（下載 `classicmodels`）
  * [Sakila Sample Database](https://dev.mysql.com/doc/sakila/en/)

---

## 第 1 章：SQL 查詢入門與資料操作（預計 1～2 週）
**學習目標**：學會對資料庫「發問」，能順利取出、新增、修改、刪除想要的資料。

* **1.1 查詢基本功（SELECT）**
  * 撈出指定欄位、用 `WHERE` 下條件篩選、用 `ORDER BY` 排序、用 `LIMIT` 限制筆數（做分頁的第一步）。
* **1.2 整理與統計資料**
  * 學會用 `COUNT`、`SUM`、`AVG`、`MAX`、`MIN` 做加總統計。
  * 弄懂 `GROUP BY`（分組）和 `HAVING`（對分組後的結果再篩選）跟 `WHERE` 有什麼不同。
* **1.3 多表關聯查詢（JOIN）**
  * 這是關聯式資料庫的靈魂。用生活化的集合概念搞懂 `INNER JOIN`（交集）、`LEFT JOIN`（保留左邊全部）以及為什麼實務上很少用 `RIGHT JOIN`。
* **1.4 寫入與異動資料（DML）**
  * 練習 `INSERT`（新增）、`UPDATE`（修改）、`DELETE`（刪除）。
  * **保命提醒**：養成下 `UPDATE` / `DELETE` 前先用相同 `WHERE` 條件跑一次 `SELECT` 確認影響範圍的習慣。
* **1.5 進階查詢技巧**
  * 學會「查詢裡面包查詢」（子查詢 Subquery），以及更像寫程式、易讀性更高的 **CTE（`WITH` 語法）**。
  * 認識 `CASE WHEN`（在 SQL 裡寫 if-else）與 `NULL` 的判斷陷阱（為什麼要用 `IS NULL` 而不是 `= NULL`）。
* **搭配資源**
  * [SQLBolt](https://sqlbolt.com/)（零基礎必刷，瀏覽器直接打字練習）
  * [SQLZOO](https://sqlzoo.net/wiki/SQL_Tutorial)（補強 `JOIN`、子查詢與統計題型）
  * [W3Schools SQL Tutorial](https://www.w3schools.com/sql/)（忘記語法時當字典查）
  * [MySQL.tw](https://www.mysql.tw/)（需要中文概念對照時翻閱）

---

## 第 2 章：資料表設計與型態選擇（預計 1 週）
**學習目標**：知道怎麼從零設計出一組「不容易出錯、好維護、不浪費空間」的資料表。

* **2.1 選對資料型態**
  * 數字（`INT` / `BIGINT`）、小數金額（為什麼千萬別用 `FLOAT`，要用 `DECIMAL`）、字串（`CHAR` 固定長度 vs `VARCHAR` 變動長度）、時間（`DATE` / `DATETIME` / `TIMESTAMP` 時區差異）。
* **2.2 字元集與定序（Charset & Collation）**
  * 只要記住一個黃金原則：建立資料庫與表時一律用 **`utf8mb4`**，才不會遇到存 Emoji 或罕見中文字報錯的問題。
* **2.3 約束條件（Constraints）與主鍵**
  * 設定 `PRIMARY KEY`（主鍵，通常搭 `AUTO_INCREMENT`）、`NOT NULL`、`UNIQUE`（唯一值）、`DEFAULT`（預設值）與 `FOREIGN KEY`（外鍵，保護資料一致性）。
* **2.4 資料庫正規化（Normalization）**
  * 用白話理解 **1NF、2NF、3NF**：目標是減少資料重複存放，避免改一個地址要改十張表，同時知道實務上為了效能有時會刻意「反正規化」。
* **搭配資源**
  * [MySQLTutorial.org](https://www.mysqltutorial.org/)（Data Types 與 Table 設計章節）
  * [MySQL for Developers (PlanetScale)](https://planetscale.com/learn/courses/mysql-for-developers)（Schema 設計與型態取捨章節）

---

## 第 3 章：MySQL 進階語法與資料庫物件（預計 1～2 週）
**學習目標**：把複雜的資料整理工作交給資料庫內建工具，並寫出更優雅的查詢。

* **3.1 視窗函數（Window Functions）**
  * 在「不壓縮資料列」的前提下做排名（`ROW_NUMBER`、`RANK`）、累計加總與抓上一筆/下一筆（`LAG`、`LEAD`），是資料分析與後端報表神器。
* **3.2 檢視表（View）**
  * 把一段又臭又長但常用的查詢存成一張「虛擬表格」，方便重複使用與控管權限。
* **3.3 預存程序、函數與觸發器**
  * 簡單認識 `Stored Procedure`（預存程序）、`Function`（自訂函數）與 `Trigger`（觸發器）能做什麼，以及現代後端開發為什麼通常會節制使用（避免商業邏輯散落在資料庫裡難以版控）。
* **3.4 實戰刷題驗收**
  * 用題目檢驗前幾章的語法是否扎實，特別注意字串長度（`LENGTH` vs `CHAR_LENGTH`）、日期運算與 `NULL` 處理。
* **搭配資源**
  * [MySQLTutorial.org](https://www.mysqltutorial.org/)（Views、Stored Procedures、Triggers、Window Functions）
  * [sql-practice.com](https://www.sql-practice.com/)（貼近實務情境的免費練習）
  * [HackerRank SQL](https://www.hackerrank.com/domains/sql)（記得切換為 MySQL 語法）
  * [LeetCode SQL 50](https://anuraggoel.in/data-structures-algorithms/leetcode-sql-50/)（面試與實戰常見陷阱大集合）

---

## 第 4 章：索引原理與查詢效能調校（預計 2～3 週）
**學習目標**：從「查詢有結果就好」進階到「資料量有幾百萬筆時依然秒開」。

* **4.1 索引（Index）到底是什麼**
  * 把索引想像成「書本最後面的目錄」。理解 **B+ Tree** 結構為什麼能讓資料庫不用一筆一筆翻完整張表。
* **4.2 寫出會走索引的 SQL**
  * 搞懂**複合索引與最左前綴原則**（欄位順序放錯就白建了）。
  * 認識**覆蓋索引（Covering Index）**，讓查詢連「回表」都省下來。
  * 避開讓索引失效的常見寫法（例如：在索引欄位上做函式計算、`LIKE '%關鍵字'` 前綴萬用字元、隱式型態轉換）。
* **4.3 看懂執行計畫（EXPLAIN）**
  * 學會用 `EXPLAIN` 檢查自己的 SQL。重點先看懂 `type`（是不是最慘的 `ALL` 全表掃描）、`key`（實際用到哪個索引）、`rows`（估計掃了多少筆）和 `Extra`（有沒有出現 `Using filesort` 或 `Using temporary`）。
* **4.4 實務常見效能地雷**
  * 解決**深分頁問題**（`LIMIT 1000000, 10` 為什麼超慢？怎麼用 Cursor 分頁優化）。
  * 認識 **Slow Query Log（慢查詢日誌）**，學會揪出系統裡拖慢大家的那條 SQL。
* **搭配資源**
  * [MySQL for Developers (PlanetScale)](https://planetscale.com/learn/courses/mysql-for-developers)（**必看**，把索引與 `EXPLAIN` 講得非常透徹）
  * [Use The Index, Luke!](https://use-the-index-luke.com/)（經典免費線上書，專攻開發者視角的索引思維）
  * [Employees Sample Database](https://dev.mysql.com/doc/employee/en/)（資料量較大，用來實際測試加索引前後的速度差異）
  * [MySQL 官方手冊 — Chapter 10 Optimization](https://dev.mysql.com/doc/)

---

## 第 5 章：InnoDB 底層引擎、交易與鎖機制（預計 2～3 週）
**學習目標**：理解多人同時讀寫資料庫時，MySQL 怎麼保證資料不會亂掉、當機也不會遺失。

* **5.1 交易（Transaction）與 ACID**
  * 學會用 `BEGIN`、`COMMIT`、`ROLLBACK` 保護「要嘛全部成功、要嘛全部撤銷」的操作（經典例子：銀行轉帳）。
* **5.2 隔離級別與 MVCC**
  * 用白話弄懂髒讀（Dirty Read）、不可重複讀、幻讀。
  * 認識 MySQL 預設的 `REPEATABLE READ` 隔離級別，以及它背後的功臣 **MVCC（Read View + Undo Log）**——為什麼大家同時讀寫時不用互相卡死。
* **5.3 鎖機制與死鎖排查**
  * 區分表鎖、列鎖，以及 InnoDB 獨有的 **Record Lock、Gap Lock、Next-Key Lock**。
  * 知道什麼情況會發生死鎖（Deadlock），以及怎麼看 `SHOW ENGINE INNODB STATUS` 找出兇手。
* **5.4 日誌系統與緩衝池（Buffer Pool）**
  * 認識 **Buffer Pool**（記憶體快取）、**Redo Log**（當機復原用）、**Undo Log**（回滾與 MVCC 用）、**Binlog**（歸檔與主從複製用）。
* **5.5 叢集索引 vs 二級索引**
  * 了解 InnoDB 是怎麼把整筆資料直接放在主鍵 B+ Tree 的葉子節點上，以及為什麼建議主鍵保持遞增且簡短（避免頻繁的頁分裂）。
* **搭配資源**
  * [小林 coding — MySQL 圖解專欄](https://www.xiaolincoding.com/mysql/index/index_interview.html)（大量圖解，當作看官方文件前的觀念暖身）
  * [MySQL 官方手冊 — Chapter 17 The InnoDB Storage Engine](https://dev.mysql.com/doc/)（最權威的第一手資料）
  * [Jeremy Cole 的 InnoDB 技術部落格](https://blog.jcole.us/2013/01/03/the-basics-of-innodb-space-file-layout/)（想深挖底層檔案格式時必讀）

---

## 第 6 章：維運管理、備份與架構進階（長期深耕）
**學習目標**：具備上線環境的基本管理與救火能力，完成整體知識地圖。

* **6.1 帳號權限與安全性**
  * 遵守最小權限原則（別讓應用程式直接用 `root` 連線），學會用 `CREATE USER` 與 `GRANT` 控管讀寫權限。
* **6.2 備份與還原**
  * 學會用 `mysqldump` 做邏輯備份與還原，理解定期演練還原比「有備份」更重要。
* **6.3 主從複製（Replication）與讀寫分離**
  * 了解一台主庫（Primary）怎麼透過 Binlog 與 GTID 把資料同步給多台從庫（Replica），做到讀寫分離與高可用性。
* **6.4 Online DDL 觀念**
  * 知道在有大量流量的正式線上表格「加欄位、加索引」可能引發鎖表風險，預先了解 Online DDL 的限制。
* **6.5 整體檢核**
  * 打開學習地圖，打勾確認自己是否還有遺漏的基礎知識點。
* **搭配資源**
  * [MySQL 官方 Reference Manual（8.4 / 9.7）](https://dev.mysql.com/doc/)
  * [roadmap.sh/sql](https://roadmap.sh/sql)（學習地圖總檢核）