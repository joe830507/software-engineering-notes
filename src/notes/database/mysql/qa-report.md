# MySQL 自學教材品質驗收報告（QA Report）

> **驗收日期**：2026-12-26
> **驗收角色**：`integrator-qa`（整合總覽與品質驗收工程師）
> **版本基準**：MySQL 8.4 LTS 與 MySQL 9.7 LTS
> **初版驗收方式**：Python 自動化靜態掃描（於記憶體中執行，未在專案目錄產生任何暫存檔）＋ 人工語境覆核
> **實測狀態聲明**：初版驗收時未啟動 MySQL，僅完成靜態審查；同日已補做實機驗證，結果見「〇、實機驗證更新」。

---

## 〇、實機驗證更新（2026-12-26，取代下文「待實測」結論）

初版報告只做過靜態審查，部分「通過」結論經實機執行後不成立。本節為修正後的最新結果；第五節保留初版修正紀錄供追溯。

**環境**：官方映像檔 `mysql:8.4`（8.4.13）與 `mysql:9.7`（9.7.4），Docker 隔離容器。

| 驗證項目 | 8.4.13 | 9.7.4 | 說明 |
| :--- | :---: | :---: | :--- |
| 7 份 `.sql` 各整檔執行兩次 | ✅ | ✅ | 修正 `labs/04` 後全部成功 |
| 第 1～6 章 `sql` 範例逐段執行 | ✅ | ✅ | 僅刻意示範的錯誤、語法骨架與重複建表會報錯；結果表格與標註「實測輸出」的內容相符 |
| 鍵集分頁讀取量 | ✅ | ✅ | 列建構子寫法讀取 1,882 個索引項目，改寫後為 10 個 |
| 帳號、角色與 `SHOW GRANTS ... USING` | ✅ | ✅ | 已改用實際輸出 |
| `mysqldump` 備份並還原至另一容器 | ✅ | ✅ | 以 `mysql_lab_ch03` 核對資料表／檢視表、程序／函式與觸發程序數量；`--output-as-version` 可執行 |
| GTID 一主一從複寫 | ✅ | ✅ | 複寫執行緒皆為 `Yes`，資料已同步 |
| Gap Lock 阻塞、交叉死鎖、MDL 逾時 | ✅ | ✅ | 依序得到 `ERROR 1205`、`ERROR 1213`、`ERROR 1205` |
| Hypergraph Optimizer | 不可用 | ✅ | 8.4 正式版回傳 `ERROR 3999` |

**實測後修正的主要問題**：

- `labs/04`：`WITH ... INSERT` 語序錯誤（`ERROR 1064`），整份腳本原本無法執行。
- `ALGORITHM=INSTANT, LOCK=NONE` 併用會發生 `ERROR 1221`，已移除 `LOCK=NONE`。
- 鍵集分頁的列建構子寫法無法做索引範圍定位，已全面改寫。
- 第 0 章與 `labs/README.md` 的容器名稱、密碼已統一；修正密碼會被重導向內容取代的匯入指令。
- 第 1～4 章與實際資料不符的表格、範例值與排名示範。
- 補上 8.4 與 9.7 的預設值差異：`explain_format`、`explain_json_format_version`、`innodb_change_buffering`、`gtid_mode`、`mysql --commands`。

**尚未實測**：`mysqlbinlog` 時間點復原與 `mysqldumpslow`（官方映像檔不含這兩個工具）、Workbench／DBeaver 操作、Mermaid 實際顯示、`classicmodels`／Sakila／Employees 匯入、第 5 章其餘雙工作階段劇本。

---

## 一、驗收總結

| 檢核面向 | 結果 | 關鍵數據 |
| :--- | :---: | :--- |
| 路徑邊界與檔案數量 | ✅ 通過 | `d:\Programming\MySQL` 僅含 `docs/`；總計 **21 檔**（1 份唯讀原檔＋20 份新增檔） |
| 原始大綱完整性 | ✅ 通過 | `docs/MySQL.md` SHA-256 與基準值完全相符，未遭修改 |
| 章節／小節／時數／目標覆蓋率 | ✅ 通過 | **7 章 / 30 小節** 100% 覆蓋，預估時間與學習目標完整對照 |
| 外部 URL 檢查 | ✅ 通過 | 原綱 17 個 URL 全數收錄；另增 1 個 LeetCode 官方題單連結 |
| 相對連結檢查 | ✅ 通過 | 全站跨檔相對連結（含 [README.md](#/database/mysql/overview) 與本報告互連）全數有效，**0 個斷鏈** |
| Markdown 結構／折疊／UTF-8 | ✅ 通過 | 程式碼圍欄 0 未閉合、38 組 `<details>`／`<summary>` 配對、0 個 `U+FFFD`；19 張 Mermaid 圖僅做語法檢視，未實際渲染 |
| 語言與術語審查 | ✅ 通過（已補修） | 初版漏列 1 個錯字（`干等` → `乾等`）與數處大陸用語（`隊列`、`環比`、`標量`、`客戶端`、`葉子節點`），已修正；原始大綱 `MySQL.md` 維持原樣 |
| SQL 語法與版本相容性 | ✅ 通過（實測後修正） | 初版靜態審查漏掉 `labs/04` 的語法錯誤與 `INSTANT` 併用 `LOCK` 的問題，修正後於兩版實測成功 |
| 輸出標註與效能數據誠實性 | ✅ 通過 | 已實測者標為「實測輸出（MySQL 8.4.13）」，其餘維持示意標註；無虛構毫秒數／TPS／QPS |
| 本機 MySQL 實機執行 | ✅ 主要項目通過 | 範圍與未測項目見「〇、實機驗證更新」 |

---

## 二、路徑邊界與原檔完整性

- **工作區根目錄檢查**：`d:\Programming\MySQL` 僅包含單一子目錄 `docs/`，無任何暫存檔或額外專案外檔案。
- **原始大綱 `docs/MySQL.md` 雜湊值**：
  - 預期 SHA-256：`DC60B93F06A14A91A4093A4CACE71343A8E72DA84D5C54D5E1C4E731D23A70B9`
  - 實測 SHA-256：`DC60B93F06A14A91A4093A4CACE71343A8E72DA84D5C54D5E1C4E731D23A70B9`
  - 結果：**完全相符（未被修改）**
- **檔案清點（21 檔）**：
  - 原檔（1）：[MySQL.md](#/database/mysql/syllabus)（10,877 bytes）
  - 整合與驗收（2）：[README.md](#/database/mysql/overview)（191 行 / 14,942 bytes）、[QA_REPORT.md](#/database/mysql/qa-report)（本檔）
  - 章節教材（7）：`docs/chapters/00-environment-setup.md` ～ `06-operations-and-architecture.md`
  - 實作總覽與腳本（8）：[labs/README.md](#/database/mysql/labs/overview) ＋ `docs/labs/00-setup-verify.sql` ～ `06-operations-and-architecture.sql`
  - 跨章速查表（3）：[sql-syntax.md](#/database/mysql/cheatsheets/sql-syntax)、[explain-and-indexing.md](#/database/mysql/cheatsheets/explain-and-indexing)、[mysql-pitfalls.md](#/database/mysql/cheatsheets/mysql-pitfalls)

---

## 三、覆蓋率核對（對照 `docs/MySQL.md`）

### 3.1 章節、小節、學習目標與預估時間（7 章 / 30 小節）

| 章號 | 預估時間（原綱） | 學習目標對照 | 小節清單（共 30 節） | 對應教材 | 對應 Lab |
| :---: | :--- | :--- | :--- | :--- | :--- |
| 第 0 章 | 1～2 天 | 架好練習場地，不卡安裝挫折感（已涵蓋） | `0.1` 認識關聯式資料庫、`0.2` 安裝與連線、`0.3` 匯入練習資料庫 | [00-environment-setup.md](#/database/mysql/chapters/00-environment-setup)（432 行） | [00-setup-verify.sql](#/database/mysql/labs/00-setup-verify)（130 行） |
| 第 1 章 | 1～2 週 | 學會對資料庫發問與 CRUD（已涵蓋） | `1.1` SELECT、`1.2` 整理與統計、`1.3` JOIN、`1.4` DML、`1.5` 進階查詢技巧 | [01-sql-basics-and-dml.md](#/database/mysql/chapters/01-sql-basics-and-dml)（725 行） | [01-sql-basics-and-dml.sql](#/database/mysql/labs/01-sql-basics-and-dml)（520 行） |
| 第 2 章 | 1 週 | 設計不出錯、好維護、不浪費空間的資料表（已涵蓋） | `2.1` 選對資料型態、`2.2` 字元集與定序、`2.3` 約束條件與主鍵、`2.4` 資料庫正規化 *(原誤標 `3.1`～`3.4`，本次已修正)* | [02-schema-design-and-types.md](#/database/mysql/chapters/02-schema-design-and-types)（456 行） | [02-schema-design-and-types.sql](#/database/mysql/labs/02-schema-design-and-types)（369 行） |
| 第 3 章 | 1～2 週 | 活用資料庫內建物件與優雅查詢（已涵蓋） | `3.1` 視窗函式、`3.2` 檢視表、`3.3` 預存程序、函式與觸發程序、`3.4` 實戰刷題驗收 *(術語已轉台灣用語)* | [03-advanced-sql-and-objects.md](#/database/mysql/chapters/03-advanced-sql-and-objects)（515 行） | [03-advanced-sql-and-objects.sql](#/database/mysql/labs/03-advanced-sql-and-objects)（583 行） |
| 第 4 章 | 2～3 週 | 從能查出結果進階至百萬級資料快速回應（已涵蓋） | `4.1` 索引是什麼、`4.2` 會走索引的 SQL、`4.3` EXPLAIN 執行計畫、`4.4` 實務常見效能地雷 | [04-indexing-and-performance.md](#/database/mysql/chapters/04-indexing-and-performance)（596 行） | [04-indexing-and-performance.sql](#/database/mysql/labs/04-indexing-and-performance)（343 行） |
| 第 5 章 | 2～3 週 | 理解並行讀寫一致性與當機不遺失機制（已涵蓋） | `5.1` 交易與 ACID、`5.2` 隔離級別與 MVCC、`5.3` 鎖機制與死鎖排查、`5.4` 日誌系統與緩衝池、`5.5` 叢集索引 vs 二級索引 | [05-innodb-transactions-and-locks.md](#/database/mysql/chapters/05-innodb-transactions-and-locks)（531 行） | [05-innodb-transactions-and-locks.sql](#/database/mysql/labs/05-innodb-transactions-and-locks)（350 行） |
| 第 6 章 | 長期深耕 | 具備上線環境管理救火能力與知識地圖總檢核（已涵蓋） | `6.1` 帳號權限與安全性、`6.2` 備份與還原、`6.3` 主從複寫與讀寫分離、`6.4` Online DDL 觀念、`6.5` 整體檢核 *(術語已轉台灣用語)* | [06-operations-and-architecture.md](#/database/mysql/chapters/06-operations-and-architecture)（631 行） | [06-operations-and-architecture.sql](#/database/mysql/labs/06-operations-and-architecture)（414 行） |

### 3.2 原綱外部 URL 覆蓋率（17/17，另增 1 個官方 URL）

| # | URL | 收錄檔案 |
| :---: | :--- | :--- |
| 1 | https://www.youtube.com/watch?v=u7hp4UBN_CE | `chapters/00-environment-setup.md`、`README.md` |
| 2 | https://www.mysqltutorial.org/ | `chapters/00`、`chapters/02`、`chapters/03`、`labs/README.md`、`README.md` |
| 3 | https://dev.mysql.com/doc/sakila/en/ | `chapters/00`、`labs/README.md`、`README.md` |
| 4 | https://sqlbolt.com/ | `chapters/01`、`README.md` |
| 5 | https://sqlzoo.net/wiki/SQL_Tutorial | `chapters/01`、`README.md` |
| 6 | https://www.w3schools.com/sql/ | `chapters/01`、`cheatsheets/sql-syntax.md`、`README.md` |
| 7 | https://www.mysql.tw/ | `chapters/01`、`README.md` |
| 8 | https://planetscale.com/learn/courses/mysql-for-developers | `chapters/02`、`chapters/04`、`README.md` |
| 9 | https://www.sql-practice.com/ | `chapters/03`、`README.md` |
| 10 | https://www.hackerrank.com/domains/sql | `chapters/03`、`README.md` |
| 11 | https://anuraggoel.in/data-structures-algorithms/leetcode-sql-50/ （第三方；另增官方題單 https://leetcode.com/studyplan/top-sql-50/ ） | `chapters/03`、`README.md` |
| 12 | https://use-the-index-luke.com/ | `chapters/04`、`cheatsheets/explain-and-indexing.md`、`README.md` |
| 13 | https://dev.mysql.com/doc/employee/en/ | `chapters/04`、`labs/README.md`、`README.md` |
| 14 | https://dev.mysql.com/doc/ | `chapters/04`、`chapters/05`、`chapters/06`、`cheatsheets/`（3 檔）、`labs/README.md`、`README.md` |
| 15 | https://www.xiaolincoding.com/mysql/index/index_interview.html | `chapters/05`、`README.md` |
| 16 | https://blog.jcole.us/2013/01/03/the-basics-of-innodb-space-file-layout/ | `chapters/05`、`README.md` |
| 17 | https://roadmap.sh/sql | `chapters/06`、`README.md` |

---

## 四、Markdown 結構、連結、語言與 SQL 靜態審查

### 4.1 各檔案結構指標明細

| 檔案 | 行數 | Bytes | `<details>` / `<summary>` | Mermaid 圖表 | 相對連結數 | `示意輸出（尚未經本機 MySQL 實測）` 次數 |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `README.md` | 191 | 14,942 | 0 / 0 | 1 | 51 | 1 |
| `chapters/00-environment-setup.md` | 432 | 25,011 | 5 / 5 | 1 | 9 | 3 |
| `chapters/01-sql-basics-and-dml.md` | 725 | 33,651 | 6 / 6 | 3 | 11 | 2 |
| `chapters/02-schema-design-and-types.md` | 456 | 32,957 | 5 / 5 | 2 | 14 | 1 |
| `chapters/03-advanced-sql-and-objects.md` | 515 | 29,633 | 6 / 6 | 1 | 12 | 1 |
| `chapters/04-indexing-and-performance.md` | 596 | 39,186 | 5 / 5 | 2 | 11 | 2 |
| `chapters/05-innodb-transactions-and-locks.md` | 531 | 35,461 | 6 / 6 | 4 | 10 | 2 |
| `chapters/06-operations-and-architecture.md` | 631 | 46,633 | 5 / 5 | 3 | 14 | 4 |
| `cheatsheets/explain-and-indexing.md` | 307 | 18,751 | 0 / 0 | 1 | 7 | 3 |
| `cheatsheets/mysql-pitfalls.md` | 154 | 13,406 | 0 / 0 | 0 | 11 | 2 |
| `cheatsheets/sql-syntax.md` | 567 | 23,596 | 0 / 0 | 1 | 18 | 2 |
| `labs/README.md` | 236 | 14,335 | 0 / 0 | 0 | 22 | 0 |

- **程式碼區塊圍欄**：全數成對閉合（0 異常）。
- **Mermaid 語法檢查**：19 張圖表皆屬支援圖型（`flowchart` / `erDiagram` / `sequenceDiagram`），第 1 章以 `<br/>` 換行，含括號節點標籤皆以雙引號包住。
- **編碼檢查**：20 份新增檔皆為合法 UTF-8，0 個 `U+FFFD` 替代字元。

### 4.2 語言與台灣術語審查

以常見簡體專屬字對照表與禁用大陸術語清單掃描全部新產出檔案，人工覆核命中結果如下：
- **簡體字殘留**：初版漏列第 5 章「干等」1 處，已改為「乾等」（`凌` 為 `凌晨`，屬合法繁體常用字）。
- **已修正禁用術語（1 處）**：`chapters/06-operations-and-architecture.md` 第 500 行 `複製延遲效應` → 已修正為 `複寫延遲效應`。
- **經語境判讀為合法台灣用法、予以保留**：
  - `函數`（3 處，位於第 1 章）：皆為資料庫正規化／`ONLY_FULL_GROUP_BY` 學術術語「函數相依（Functional Dependency）」，非程式或 SQL 函式。
  - `複製`（6 處，位於第 0、6 章與 `labs/06`、`labs/README.md`）：皆指複製檔案或複製貼上文字，非 Replication 複寫語境。
  - `用戶`（5 處）：皆為「用戶端（Client）」標準名詞。
  - `文件`（7 處）：皆為「官方文件／本文件／相關文件」，指說明文件而非電腦檔案。
  - `代碼`（2 處）：`促銷代碼`、`固定長度代碼`，屬合法台灣詞彙。
  - `導入`（2 處，位於第 6 章）：`導入 OpenTelemetry`、`導入讀寫分離`，屬導入技術／架構之動詞用法。
  - `回報錯誤`（2 處，位於第 6 章）：屬台灣「回報＋錯誤」動詞片語，非大陸名詞「報錯」。
  - `數據`（3 處，位於 `cheatsheets/explain-and-indexing.md`）：指「實測效能數據」。

### 4.3 7 份 `.sql` 腳本靜態審查明細

| 腳本 | 行數 | Bytes | 區塊註解 `/* */` | 引號未閉合 | 括號配對 | `utf8mb4_0900_ai_ci` 建庫 | 實測狀態說明 | 結尾註解 `DROP DATABASE` | `DELIMITER` | 棄用／移除語法 |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `00-setup-verify.sql` | 130 | 5,486 | 0/0 | 否 | 24/24 | ✅ | ✅ | ✅ | 無 | 0 |
| `01-sql-basics-and-dml.sql` | 520 | 20,726 | 0/0 | 否 | 169/169 | ✅ | ✅ | ✅ | 無 | 0 |
| `02-schema-design-and-types.sql` | 369 | 17,596 | 1/1 | 否 | 167/167 | ✅ | ✅ | ✅ | 無 | 0 |
| `03-advanced-sql-and-objects.sql` | 583 | 21,808 | 1/1 | 否 | 236/236 | ✅ | ✅ | ✅ | `$$` → `;` ✅ | 0 |
| `04-indexing-and-performance.sql` | 343 | 14,525 | 2/2 | 否 | 71/71 | ✅ | ✅ | ✅ | 無 | 0 |
| `05-innodb-transactions-and-locks.sql` | 350 | 15,093 | 2/2 | 否 | 69/69 | ✅ | ✅ | ✅ | 無 | 0 |
| `06-operations-and-architecture.sql` | 414 | 20,188 | 5/5 | 否 | 67/67 | ✅ | ✅ | ✅ | 無 | 0 |

- **已驗證無過時／移除語法**：未註解可執行區與 Markdown 的 ` ```sql ` 區塊皆未出現 `utf8mb3`／3-byte `utf8`、`QUERY_CACHE`／`SQL_CACHE`、`mysql_native_password`、`default_authentication_plugin`、`CHANGE MASTER`、`SHOW SLAVE`、`SHOW MASTER`、`START/STOP/RESET SLAVE`、`RESET MASTER`、`--master-data`、`innodb_log_file_size`、`innodb_log_files_in_group`、`INNODB_LOCKS`、`SQL_CALC_FOUND_ROWS`、`ZEROFILL`、`INT(11)`／`BIGINT(20)`、`FLOAT(M,D)`、`ON DUPLICATE KEY UPDATE ... VALUES(`。
  - *(註：`01-sql-basics-and-dml.sql` 已確認採用 Row Alias `AS new`；`06-operations-and-architecture.sql` 第 233～261 行之 `--single-transaction` 等為註解區塊內的 `mysqldump`／`mysqlbinlog` CLI 參數，非 SQL 註解。)*
- **重跑安全性確認**：`labs/00` ～ `06` 皆依相依性相反順序（先 Trigger／Procedure／Function／View，再依 FK 反序 Table）執行 `DROP ... IF EXISTS`；`labs/02` 與 `labs/03` 中額外物件皆位於參考解答註解區塊內；`labs/04` 採低遞迴深度（深度 10）的 `CROSS JOIN` 生成示範資料，不超過預設 `cte_max_recursion_depth = 1000`。
- **效能基準數值誠實性確認**：掃描命中第 5 章之 `1000 毫秒`（`innodb_old_blocks_time` 官方預設參數值）與 `約 1 秒內`（`innodb_flush_log_at_trx_commit = 0/2` 官方定義刷盤間隔），均為規格參數說明，**無任何虛構的查詢耗時、TPS 或 QPS 基準資料**。

---

## 五、本次 QA 修正紀錄（共 4 個檔案 / 10 處修正）

| 檔案 | 行號 | 原內容 | 修正後內容 | 問題類型 |
| :--- | :---: | :--- | :--- | :--- |
| `chapters/02-schema-design-and-types.md` | 40 | `### 3.1 選對資料型態（Data Types）` | `### 2.1 選對資料型態（Data Types）` | 小節編號誤植 |
| `chapters/02-schema-design-and-types.md` | 140 | `### 3.2 字元集與定序（Charset & Collation）` | `### 2.2 字元集與定序（Charset & Collation）` | 小節編號誤植 |
| `chapters/02-schema-design-and-types.md` | 197 | `### 3.3 約束條件（Constraints）與主鍵` | `### 2.3 約束條件（Constraints）與主鍵` | 小節編號誤植 |
| `chapters/02-schema-design-and-types.md` | 297 | `示意錯誤訊息（尚未經本機 MySQL 實測）：` | `示意錯誤訊息 — 示意輸出（尚未經本機 MySQL 實測）：` | 標註格式統一 |
| `chapters/02-schema-design-and-types.md` | 309 | `### 3.4 資料庫正規化（Normalization）與合理反正規化` | `### 2.4 資料庫正規化（Normalization）與合理反正規化` | 小節編號誤植 |
| `chapters/03-advanced-sql-and-objects.md` | 193 | `示意錯誤訊息（尚未經本機 MySQL 實測）：` | `示意錯誤訊息 — 示意輸出（尚未經本機 MySQL 實測）：` | 標註格式統一 |
| `chapters/03-advanced-sql-and-objects.md` | 298 | `示意錯誤訊息（若函式忘記宣告特性，尚未經本機 MySQL 實測）：` | `示意錯誤訊息（若函式忘記宣告特性）— 示意輸出（尚未經本機 MySQL 實測）：` | 標註格式統一 |
| `chapters/03-advanced-sql-and-objects.md` | 399 | `示意輸出（連續登入範例，尚未經本機 MySQL 實測）：` | `連續登入範例 — 示意輸出（尚未經本機 MySQL 實測）：` | 標註格式統一 |
| `chapters/06-operations-and-architecture.md` | 500 | `測不出 MDL 排隊與複製延遲效應。` | `測不出 MDL 排隊與複寫延遲效應。` | 台灣術語統一 |
| `cheatsheets/explain-and-indexing.md` | 285 | `（示意錯誤訊息，尚未經本機 MySQL 實測）` | `（錯誤訊息之示意輸出（尚未經本機 MySQL 實測））` | 標註格式統一 |

*(以上 10 處修正皆為精準局部修訂，修正後已重跑自動化驗證確認零異常。)*

---

## 六、本機實測清單（已勾選者完成）

啟動 Docker Desktop 並依 [labs/README.md](#/database/mysql/labs/overview) 建立 `mysql:8.4`（及選用 `mysql:9.7`）容器後，請依序完成下列實測項目：

### 6.1 7 份 `.sql` 腳本整檔匯入與重跑驗證
*(Windows PowerShell 5.1 請避開 `<` 重導向，改用 `docker cp` ＋ 容器內 `sh -c` 執行。)*

- [x] `labs/00-setup-verify.sql`：確認 `utf8mb4`、`utf8mb4_0900_ai_ci`、中文＋Emoji＋罕見字（`𠮷`）正常寫入與讀回，重複執行第二次無錯誤。
- [x] `labs/01-sql-basics-and-dml.sql`：確認全部 `SELECT`、`GROUP BY`／`HAVING`（符合 `ONLY_FULL_GROUP_BY`）、`JOIN`、Row Alias `ON DUPLICATE KEY UPDATE`、CTE 與 `CASE WHEN` 結果與第 1 章示意表格一致，重複執行無錯誤。
- [x] `labs/02-schema-design-and-types.sql`：確認 `FLOAT` vs `DECIMAL` 精度差異、4-byte UTF-8 字元長度（`LENGTH` vs `CHAR_LENGTH`）、3NF 建表與註解區 `CHECK` 違規（預期 `ERROR 3819`）。
- [x] `labs/03-advanced-sql-and-objects.sql`：測試 `DELIMITER $$` 區段於 `mysql` CLI 整檔執行無誤（Workbench 與 DBeaver 未測）；驗證 `v_paid_orders_editable` 的 `WITH CHECK OPTION`（預期 `ERROR 1369`）、觸發程序與函式／預存程序呼叫，及註解區 `ERROR 1418` 說明。
- [x] `labs/04-indexing-and-performance.sql`：確認 `CROSS JOIN` 產生 200 筆客戶與 2,000 筆訂單順利完成，逐一檢視三種 `EXPLAIN`（傳統表格、`FORMAT=TREE`、`FORMAT=JSON`）與深分頁寫法輸出。
- [x] `labs/05-innodb-transactions-and-locks.sql`：確認單機段 `COMMIT`／`ROLLBACK`／`SAVEPOINT` 與系統變數查詢（`innodb_redo_log_capacity`、`innodb_flush_method` 等）無錯誤。
- [x] `labs/06-operations-and-architecture.sql`：確認單機建表、檢視表與唯讀環境變數檢查無錯誤。

### 6.2 雙工作階段（Session A / B）與進階維運演練
- [ ] **第 5 章雙工作階段演練**（`labs/05-innodb-transactions-and-locks.sql` 註解區塊）：
  - [ ] MVCC 快照讀 vs 當前讀（`REPEATABLE READ`）
  - [x] Record Lock、Gap Lock、Next-Key Lock 阻塞觀察與 `performance_schema.data_locks`／`data_lock_waits` 查詢（已測 Gap Lock；其餘未測）
  - [x] 死鎖重現與 `SHOW ENGINE INNODB STATUS`（`LATEST DETECTED DEADLOCK`）判讀（已重現死鎖；狀態輸出判讀未測）
- [ ] **第 6 章註解式演練**（`labs/06-operations-and-architecture.sql` 註解區塊）：
  - [x] 最小權限帳號／`ROLE` 建立與 `SHOW GRANTS` 驗證
  - [x] `mysqldump --single-transaction --routines --triggers --events --source-data=2` 備份與隔離容器還原演練
  - [ ] `mysqlbinlog` PITR 時間點還原演練
  - [x] 主從複寫（Primary → Replica，`CHANGE REPLICATION SOURCE TO`、`START REPLICA`、`SHOW REPLICA STATUS\G`、`SHOW BINARY LOG STATUS\G`）
  - [x] `ALGORITHM=INSTANT` 與雙工作階段 MDL 阻塞觀察

### 6.3 執行計畫與 MySQL 9.7 LTS 差異驗證
- [x] 對照 [04-indexing-and-performance.md](#/database/mysql/chapters/04-indexing-and-performance) 與 [explain-and-indexing.md](#/database/mysql/cheatsheets/explain-and-indexing) 中的 `EXPLAIN` 示意輸出，確認實際 `type`、`key`、`key_len`、`rows`、`Extra`（若資料量小，最佳化器可能選擇 `ALL` 全表掃描，屬正常現象；可搭配官方 `Employees` 範例庫觀察差異）。
- [x] 若同時啟動 `mysql:9.7` 容器：實測 `mysql_native_password` 已完全移除、`optimizer_switch='hypergraph_optimizer=on'` 下 `EXPLAIN FORMAT=TRADITIONAL` 回傳 `ERROR 3999` 與 `FORMAT=TREE`／`JSON` 之輸出差異。
- [x] 實際輸出與示意內容的落差已回填，並更新各章狀態標籤。
