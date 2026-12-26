# MySQL 完整自學教材總覽

> **適用對象**：想從零開始，一路學到實務開發、效能調校與 InnoDB 底層原理的學習者。
> **版本基準**：**MySQL 8.4 LTS** 與 **MySQL 9.7 LTS**（避免被網路上停留在 5.7 時期的舊文章誤導；全系列統一採用 InnoDB、`utf8mb4`、`utf8mb4_0900_ai_ci` 與 `caching_sha2_password`）。
> **版本編號提醒**：9.7 LTS 之後，MySQL 改用「年.月.修補」版號（如 26.7、26.10），屬創新版（Innovation）；本教材仍以兩個 LTS 版本為準。
> **核心原則**：先求寫得出來（**語法**），再求設計得對（**設計**），接著求跑得快（**效能**），最後求看得懂底層（**底層與維運**）。

> [!WARNING]
> **實測狀態**：7 份 `.sql` 腳本與第 1～6 章 SQL 範例已於 2026-12-26 以官方映像檔 `mysql:8.4`（8.4.13）與 `mysql:9.7`（9.7.4）執行驗證。標註「實測輸出」者為 8.4.13 的實際結果；仍標註「`示意輸出（尚未經本機 MySQL 實測）`」者僅供理解格式。GUI 操作與 `mysqlbinlog` 時間點復原尚未實測，完整範圍請見 [QA_REPORT.md](#/database/mysql/qa-report)。教材不含查詢毫秒數、TPS 或 QPS 基準資料。

---

## 一、快速開始

1. **先閱讀第 0 章**：前往 [00-environment-setup.md](#/database/mysql/chapters/00-environment-setup)，建立關聯式資料庫觀念，並了解如何以 Docker 啟動 `mysql:8.4` 或 `mysql:9.7` 容器與設定 MySQL Workbench／DBeaver 連線。
2. **啟動本機容器並執行實作腳本**：依照 [實作練習庫總覽（labs/README.md）](#/database/mysql/labs/overview) 的步驟，先匯入並執行 [00-setup-verify.sql](#/database/mysql/labs/00-setup-verify) 驗證環境與 `utf8mb4` 中文／Emoji 支援。
3. **照路線逐章推進**：每章都遵循「淺白比喻 → 精準原理 → 可執行 SQL 範例 → 常見誤區與版本提醒 → 實作練習與參考解答」結構，搭配三份速查表隨時檢索：
   - [SQL 語法速查表](#/database/mysql/cheatsheets/sql-syntax)
   - [索引設計與 EXPLAIN 判讀速查表](#/database/mysql/cheatsheets/explain-and-indexing)
   - [MySQL 版本演進避坑與常見踩雷速查表](#/database/mysql/cheatsheets/mysql-pitfalls)
4. **查看品質驗收紀錄**：若想確認本教材的涵蓋率、靜態檢查結果與待本機實測清單，請參閱 [QA_REPORT.md](#/database/mysql/qa-report)。

---

## 二、學習路線圖

核心學習脈絡：**語法 → 設計 → 效能 → 底層與維運**

```mermaid
flowchart LR
    CH0["第 0 章：環境準備 (1~2 天)"] --> CH1["第 1 章：語法與 DML (1~2 週)"]
    CH1 --> CH2["第 2 章：資料表設計 (1 週)"]
    CH2 --> CH3["第 3 章：進階語法與物件 (1~2 週)"]
    CH3 --> CH4["第 4 章：索引與效能 (2~3 週)"]
    CH4 --> CH5["第 5 章：InnoDB、交易與鎖 (2~3 週)"]
    CH5 --> CH6["第 6 章：維運與架構進階 (長期深耕)"]

    subgraph P1["第一階段：語法"]
        CH0
        CH1
    end
    subgraph P2["第二階段：設計與進階查詢"]
        CH2
        CH3
    end
    subgraph P3["第三階段：效能調校"]
        CH4
    end
    subgraph P4["第四階段：底層與維運"]
        CH5
        CH6
    end
```

---

## 三、完整章節對照與自學進度檢核表（7 章／30 小節）

> 使用方式：每完成一小節或實作腳本，就將 `- [ ]` 勾選為 `- [x]`。預估總學習時程約 **8～13 週以上**（第 6 章屬長期深耕主題）。

### 第 0 章：環境準備與起手式（預估 1～2 天）
- **教材**：[00-environment-setup.md](#/database/mysql/chapters/00-environment-setup)｜**實作腳本**：[00-setup-verify.sql](#/database/mysql/labs/00-setup-verify)（測試庫：`mysql_lab_ch00`）
- **學習目標**：把練習場地架起來，不要卡在安裝環境的挫折感裡。
- [ ] **0.1** 認識關聯式資料庫
- [ ] **0.2** 安裝與連線
- [ ] **0.3** 匯入練習資料庫
- [ ] 完成 [00-setup-verify.sql](#/database/mysql/labs/00-setup-verify) 實作與章末自我檢核題

### 第 1 章：SQL 查詢入門與資料操作（預估 1～2 週）
- **教材**：[01-sql-basics-and-dml.md](#/database/mysql/chapters/01-sql-basics-and-dml)｜**實作腳本**：[01-sql-basics-and-dml.sql](#/database/mysql/labs/01-sql-basics-and-dml)（測試庫：`mysql_lab_ch01`）
- **學習目標**：學會對資料庫「發問」，能順利取出、新增、修改、刪除想要的資料。
- [ ] **1.1** 查詢基本功（`SELECT`）
- [ ] **1.2** 整理與統計資料（`GROUP BY`、`HAVING`、`ONLY_FULL_GROUP_BY`）
- [ ] **1.3** 多表關聯查詢（`JOIN`）
- [ ] **1.4** 寫入與異動資料（DML）
- [ ] **1.5** 進階查詢技巧（子查詢、CTE、`CASE WHEN`、`NULL` 陷阱）
- [ ] 完成 [01-sql-basics-and-dml.sql](#/database/mysql/labs/01-sql-basics-and-dml) 實作與章末自我檢核題

### 第 2 章：資料表設計與型態選擇（預估 1 週）
- **教材**：[02-schema-design-and-types.md](#/database/mysql/chapters/02-schema-design-and-types)｜**實作腳本**：[02-schema-design-and-types.sql](#/database/mysql/labs/02-schema-design-and-types)（測試庫：`mysql_lab_ch02`）
- **學習目標**：知道怎麼從零設計出一組「不容易出錯、好維護、不浪費空間」的資料表。
- [ ] **2.1** 選對資料型態
- [ ] **2.2** 字元集與定序（Charset & Collation）
- [ ] **2.3** 約束條件（Constraints）與主鍵
- [ ] **2.4** 資料庫正規化（Normalization）
- [ ] 完成 [02-schema-design-and-types.sql](#/database/mysql/labs/02-schema-design-and-types) 實作與章末自我檢核題

### 第 3 章：MySQL 進階語法與資料庫物件（預估 1～2 週）
- **教材**：[03-advanced-sql-and-objects.md](#/database/mysql/chapters/03-advanced-sql-and-objects)｜**實作腳本**：[03-advanced-sql-and-objects.sql](#/database/mysql/labs/03-advanced-sql-and-objects)（測試庫：`mysql_lab_ch03`）
- **學習目標**：把複雜的資料整理工作交給資料庫內建工具，並寫出更優雅的查詢。
- [ ] **3.1** 視窗函式（Window Functions）
- [ ] **3.2** 檢視表（View）
- [ ] **3.3** 預存程序、函式與觸發程序
- [ ] **3.4** 實戰刷題驗收（`LENGTH` vs `CHAR_LENGTH`、日期運算、`NULL` 處理）
- [ ] 完成 [03-advanced-sql-and-objects.sql](#/database/mysql/labs/03-advanced-sql-and-objects) 實作與章末自我檢核題

### 第 4 章：索引原理與查詢效能調校（預估 2～3 週）
- **教材**：[04-indexing-and-performance.md](#/database/mysql/chapters/04-indexing-and-performance)｜**實作腳本**：[04-indexing-and-performance.sql](#/database/mysql/labs/04-indexing-and-performance)（測試庫：`mysql_lab_ch04`）
- **學習目標**：從「查詢有結果就好」進階到「資料量有幾百萬筆時依然秒開」。
- [ ] **4.1** 索引（Index）到底是什麼
- [ ] **4.2** 寫出會走索引的 SQL（複合索引、最左前綴、覆蓋索引、失效寫法）
- [ ] **4.3** 看懂執行計畫（`EXPLAIN`）
- [ ] **4.4** 實務常見效能地雷（深分頁游標最佳化、Slow Query Log）
- [ ] 完成 [04-indexing-and-performance.sql](#/database/mysql/labs/04-indexing-and-performance) 實作與章末自我檢核題

### 第 5 章：InnoDB 底層引擎、交易與鎖機制（預估 2～3 週）
- **教材**：[05-innodb-transactions-and-locks.md](#/database/mysql/chapters/05-innodb-transactions-and-locks)｜**實作腳本**：[05-innodb-transactions-and-locks.sql](#/database/mysql/labs/05-innodb-transactions-and-locks)（測試庫：`mysql_lab_ch05`）
- **學習目標**：理解多人同時讀寫資料庫時，MySQL 怎麼保證資料不會亂掉、當機也不會遺失。
- [ ] **5.1** 交易（Transaction）與 ACID
- [ ] **5.2** 隔離級別與 MVCC
- [ ] **5.3** 鎖機制與死鎖排查
- [ ] **5.4** 日誌系統與緩衝池（Buffer Pool）
- [ ] **5.5** 叢集索引 vs 二級索引
- [ ] 完成 [05-innodb-transactions-and-locks.sql](#/database/mysql/labs/05-innodb-transactions-and-locks) 單機與雙工作階段演練

### 第 6 章：維運管理、備份與架構進階（長期深耕）
- **教材**：[06-operations-and-architecture.md](#/database/mysql/chapters/06-operations-and-architecture)｜**實作腳本**：[06-operations-and-architecture.sql](#/database/mysql/labs/06-operations-and-architecture)（測試庫：`mysql_lab_ch06`）
- **學習目標**：具備上線環境的基本管理與救火能力，完成整體知識地圖。
- [ ] **6.1** 帳號權限與安全性
- [ ] **6.2** 備份與還原
- [ ] **6.3** 主從複寫（Replication）與讀寫分離
- [ ] **6.4** Online DDL 觀念
- [ ] **6.5** 整體檢核
- [ ] 完成 [06-operations-and-architecture.sql](#/database/mysql/labs/06-operations-and-architecture) 單機檢查與註解式演練

> **術語說明**：原始大綱 [MySQL.md](#/database/mysql/syllabus) 偶有 `函數`、`觸發器`、`主從複製`、`優化`、`回滾` 等寫法；為維持閱讀一致性，全系列新產出教材、實作腳本與速查表已統一採用台灣慣用技術術語（**函式、觸發程序、主從複寫、最佳化、回復**）。

---

## 四、完整檔案索引（共 21 檔：1 份原檔＋20 份新增檔）

### 總覽、原大綱與驗收報告
| 檔案 | 說明 |
| :--- | :--- |
| [MySQL.md](#/database/mysql/syllabus) | 原始自學教材大綱（唯讀保留，未做任何修改） |
| [README.md](#/database/mysql/overview) | 本頁：學習總導覽、路線圖、進度檢核與檔案索引 |
| [QA_REPORT.md](#/database/mysql/qa-report) | 最終品質驗收報告（完整性、覆蓋率、連結、術語、SQL 靜態審查與待實測清單） |

### 各章教材（`docs/chapters/`）
| 章節 | 檔案 | 預估時間 |
| :--- | :--- | :--- |
| 第 0 章 | [00-environment-setup.md](#/database/mysql/chapters/00-environment-setup) | 1～2 天 |
| 第 1 章 | [01-sql-basics-and-dml.md](#/database/mysql/chapters/01-sql-basics-and-dml) | 1～2 週 |
| 第 2 章 | [02-schema-design-and-types.md](#/database/mysql/chapters/02-schema-design-and-types) | 1 週 |
| 第 3 章 | [03-advanced-sql-and-objects.md](#/database/mysql/chapters/03-advanced-sql-and-objects) | 1～2 週 |
| 第 4 章 | [04-indexing-and-performance.md](#/database/mysql/chapters/04-indexing-and-performance) | 2～3 週 |
| 第 5 章 | [05-innodb-transactions-and-locks.md](#/database/mysql/chapters/05-innodb-transactions-and-locks) | 2～3 週 |
| 第 6 章 | [06-operations-and-architecture.md](#/database/mysql/chapters/06-operations-and-architecture) | 長期深耕 |

### 實作練習庫（`docs/labs/`）
| 項目 | 檔案 | 測試資料庫 / 說明 |
| :--- | :--- | :--- |
| 實作總覽 | [labs/README.md](#/database/mysql/labs/overview) | Docker 啟動指令、匯入方式（含 PowerShell 注意事項）、進階官方範例庫與清理指引 |
| Lab 00 | [00-setup-verify.sql](#/database/mysql/labs/00-setup-verify) | `mysql_lab_ch00`（環境、`utf8mb4` 中文與 Emoji 驗證） |
| Lab 01 | [01-sql-basics-and-dml.sql](#/database/mysql/labs/01-sql-basics-and-dml) | `mysql_lab_ch01`（查詢、聚合、`JOIN`、DML、CTE、`CASE WHEN`、`NULL`） |
| Lab 02 | [02-schema-design-and-types.sql](#/database/mysql/labs/02-schema-design-and-types) | `mysql_lab_ch02`（型態比較、字元集與定序、約束條件、正規化） |
| Lab 03 | [03-advanced-sql-and-objects.sql](#/database/mysql/labs/03-advanced-sql-and-objects) | `mysql_lab_ch03`（視窗函式、檢視表、預存程序／函式／觸發程序、刷題驗收） |
| Lab 04 | [04-indexing-and-performance.sql](#/database/mysql/labs/04-indexing-and-performance) | `mysql_lab_ch04`（索引、`EXPLAIN`、覆蓋索引、深分頁與 Slow Query Log 參數） |
| Lab 05 | [05-innodb-transactions-and-locks.sql](#/database/mysql/labs/05-innodb-transactions-and-locks) | `mysql_lab_ch05`（交易與雙工作階段 MVCC／鎖競爭／死鎖註解劇本） |
| Lab 06 | [06-operations-and-architecture.sql](#/database/mysql/labs/06-operations-and-architecture) | `mysql_lab_ch06`（權限角色、`mysqldump`／PITR、8.4/9.7 複寫與 Online DDL 註解演練） |

### 跨章速查表（`docs/cheatsheets/`）
| 檔案 | 說明 |
| :--- | :--- |
| [sql-syntax.md](#/database/mysql/cheatsheets/sql-syntax) | DDL／DML／DQL、JOIN、聚合、CTE、視窗函式、常用函式、資料庫物件與交易指令 |
| [explain-and-indexing.md](#/database/mysql/cheatsheets/explain-and-indexing) | B+ Tree、最左前綴、覆蓋索引、`EXPLAIN` 欄位／`type`／`Extra`、深分頁、Slow Query Log 與 MySQL 9.7 Hypergraph Optimizer |
| [mysql-pitfalls.md](#/database/mysql/cheatsheets/mysql-pitfalls) | MySQL 5.7 → 8.0 → 8.4 LTS → 9.7 LTS 移除與棄用總表、高頻踩雷與升級檢核清單 |

---

## 五、外部資源總索引（完整收錄 `docs/MySQL.md` 17 個不重複連結）

| # | 資源名稱 | 連結 | 對應章節 | 說明 |
| :---: | :--- | :--- | :--- | :--- |
| 1 | 彭彭的教學影片（MySQL 資料庫全攻略） | https://www.youtube.com/watch?v=u7hp4UBN_CE | 第 0 章 | 快速看懂關聯式資料庫與 Workbench 連線 |
| 2 | MySQLTutorial.org | https://www.mysqltutorial.org/ | 第 0、2、3 章 | 下載 `classicmodels`、型態與資料表設計、檢視表／預存程序／觸發程序／視窗函式 |
| 3 | Sakila Sample Database | https://dev.mysql.com/doc/sakila/en/ | 第 0 章 | 官方影視租賃系統範例資料庫 |
| 4 | SQLBolt | https://sqlbolt.com/ | 第 1 章 | 零基礎瀏覽器互動練習 |
| 5 | SQLZOO | https://sqlzoo.net/wiki/SQL_Tutorial | 第 1 章 | 補強 `JOIN`、子查詢與統計題型 |
| 6 | W3Schools SQL Tutorial | https://www.w3schools.com/sql/ | 第 1 章 | 語法快速查詢參考 |
| 7 | MySQL.tw | https://www.mysql.tw/ | 第 1 章 | 中文概念對照閱讀 |
| 8 | MySQL for Developers (PlanetScale) | https://planetscale.com/learn/courses/mysql-for-developers | 第 2、4 章 | Schema 設計、型態取捨、索引與 `EXPLAIN` 課程 |
| 9 | sql-practice.com | https://www.sql-practice.com/ | 第 3 章 | 貼近實務情境的免費練習 |
| 10 | HackerRank SQL | https://www.hackerrank.com/domains/sql | 第 3 章 | 刷題練習（記得切換為 MySQL 語法） |
| 11 | LeetCode SQL 50（第三方部落格整理） | https://anuraggoel.in/data-structures-algorithms/leetcode-sql-50/ | 第 3 章 | 面試與實戰常見陷阱整理；官方題單請見 https://leetcode.com/studyplan/top-sql-50/ |
| 12 | Use The Index, Luke! | https://use-the-index-luke.com/ | 第 4 章 | 開發者視角的索引設計免費線上書 |
| 13 | Employees Sample Database | https://dev.mysql.com/doc/employee/en/ | 第 4 章 | 資料量較大的官方範例庫，適合觀察索引前後差異 |
| 14 | MySQL 官方 Reference Manual | https://dev.mysql.com/doc/ | 第 4、5、6 章 | 官方權威手冊（Chapter 10 Optimization、Chapter 17 InnoDB、8.4／9.7 完整參考） |
| 15 | 小林 coding — MySQL 圖解專欄 | https://www.xiaolincoding.com/mysql/index/index_interview.html | 第 5 章 | 大量圖解暖身（網站為簡體中文，閱讀時請留意與台灣術語的對照） |
| 16 | Jeremy Cole 的 InnoDB 技術部落格 | https://blog.jcole.us/2013/01/03/the-basics-of-innodb-space-file-layout/ | 第 5 章 | 深挖 InnoDB 空間與檔案格式 |
| 17 | roadmap.sh/sql | https://roadmap.sh/sql | 第 6 章 | SQL 與資料庫學習地圖總檢核 |
