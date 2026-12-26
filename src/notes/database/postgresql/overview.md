# PostgreSQL 完整自學教材（由淺入深・台灣繁體中文實戰版）

歡迎來到這套以「先建立正確習慣，再深入底層引擎」為核心設計的 PostgreSQL 完整自學教材。全書依據 [原始學習大綱（postgreSQL.md）](#/database/postgresql/syllabus) 編撰，從第 0 章的免安裝暖身一路銜接到第 6 章的 MVCC、VACUUM、WAL、複製機制與 PostgreSQL 18 / 19 最新特性，並統一搭配同一套模擬台灣電商的練習資料庫 **「寶島選物（Formosa Select）」** 與 4 份實務速查表。

---

## 教材設計原則

1. **只教現代、道地的 PostgreSQL 寫法**：建表與範例全面採用 `TEXT`、`TIMESTAMPTZ`、`NUMERIC`、`BIGINT GENERATED ALWAYS AS IDENTITY` 與 `JSONB`，從第一天避開 `SERIAL`、`TIMESTAMP`（無時區）、`CHAR(n)`、`MONEY` 與 `NOT IN`／時間戳記 `BETWEEN` 陷阱。
2. **版本標示清楚、預設相容 PG 13–19**：所有核心練習 SQL 均可在 PostgreSQL 13 以上直接執行；涉及 **PG 18+**（如 `uuidv7()`、`VIRTUAL` 產生欄位、`io_method`）或 **PG 19+**（如原生 `REPACK (CONCURRENTLY)`、`pg_plan_advice`／`EXPLAIN (PLAN_ADVICE)`、`IGNORE NULLS`、`pg_stat_lock`）的新特性，皆明確標示版本並獨立放在註解保護區段，避免在舊版環境跑錯。註：PG 13 與 PG 14 已分別於 2025-11-13、2026-11-12 終止官方支援，新專案請選用 PG 15 以上（見 [官方版本支援時程](https://www.postgresql.org/support/versioning/)）。
3. **練習腳本安全、可重複執行**：寫入、DDL、Trigger、索引與角色實驗皆透過 `BEGIN; ... ROLLBACK;` 或暫存表保護，搭配 `-v ON_ERROR_STOP=1`，讓你放心試錯又不弄髒練習庫。
4. **確定性資料、可核對結果**：`01_sample_data.sql` 不使用亂數，所有筆數、金額與午夜時間邊界皆可重現，方便對照各章範例與摺疊解答。
5. **精選免費延伸資源**：每章皆串連官方文件與社群公認的免費教材，不依賴付費課程。

---

## 雙軌練習環境

兩套環境使用完全相同的 SQL 語法，你可以先用瀏覽器秒開體驗，確定要長期練習第 2～6 章時再切回本機 Docker。

### 軌道一：瀏覽器免安裝（新手暖身首選）

1. 開啟 [Crunchy Data Postgres Playground](https://www.crunchydata.com/developers/playground)，等待幾秒鐘初始化。
2. 看到互動式提示字元（如 `postgres=#`）後，即可依序貼上 `00_sample_schema.sql`、`01_sample_data.sql` 與各章練習 SQL。
3. 提醒：瀏覽器沙盒屬於暫時性環境，重新整理或關閉分頁可能重置資料，適合快速驗證語法。

### 軌道二：本機 `psql`／Docker 官方映像（第 2～6 章推薦）

```bash
# 1. 啟動名為 pg-study 的 PostgreSQL 17 容器（若想實測 PG 18/19 專屬註解區段，可改用對應版本映像標籤）
#    提醒：此密碼僅供本機隔離練習使用，正式環境請改用強密碼並限制來源網段
docker run --name pg-study -e POSTGRES_PASSWORD=study_local -p 5432:5432 -d postgres:17

# 2. 建立專屬練習資料庫 formosa_select
docker exec -it pg-study psql -U postgres -c "CREATE DATABASE formosa_select;"

# 3. 連線進入 formosa_select
docker exec -it pg-study psql -U postgres -d formosa_select
```

若本機已安裝 `psql` 用戶端，也可以直接連線（省略 `-W`，避免在 `.pgpass` 或無密碼驗證環境下強制卡住提示輸入）：

```bash
psql -h 127.0.0.1 -p 5432 -U postgres -d formosa_select
```

> **時區建議**：為使查詢輸出與各章範例的台灣時間（`+08`）一致，每次開新連線後建議先執行：
> ```sql
> SET TimeZone = 'Asia/Taipei';
> ```

---

## 練習資料庫：「寶島選物（Formosa Select）」

整套教材共用 11 張關聯資料表，涵蓋組織樹、商品分類樹、半結構化 `JSONB`、陣列 `TEXT[]` 與刻意保留的邊界資料。

### 載入順序與指令

請**務必**先建表、再匯入資料（僅保留主鍵與唯一鍵索引，二級索引刻意留給第 4 章比較 `EXPLAIN ANALYZE` 差異；開頭含 `DROP TABLE`，**切勿在正式資料庫執行**）：

```bash
# 方式一：透過本機 psql 依序載入（加上 -v ON_ERROR_STOP=1 確保出錯即停）
psql -X -v ON_ERROR_STOP=1 -h 127.0.0.1 -p 5432 -U postgres -d formosa_select -f docs/sql/00_sample_schema.sql
psql -X -v ON_ERROR_STOP=1 -h 127.0.0.1 -p 5432 -U postgres -d formosa_select -f docs/sql/01_sample_data.sql

# 方式二：透過 Docker 容器匯入（Bash／Git Bash／macOS／Linux）
docker exec -i pg-study psql -X -v ON_ERROR_STOP=1 -U postgres -d formosa_select < docs/sql/00_sample_schema.sql
docker exec -i pg-study psql -X -v ON_ERROR_STOP=1 -U postgres -d formosa_select < docs/sql/01_sample_data.sql
```

PowerShell 不支援 `<` 輸入重新導向，請改為先把檔案複製進容器再執行（也能避免管線傳輸造成中文亂碼）：

```powershell
# 方式三：Windows PowerShell 使用 Docker 容器匯入
docker cp docs/sql/00_sample_schema.sql pg-study:/tmp/
docker cp docs/sql/01_sample_data.sql pg-study:/tmp/
docker exec pg-study psql -X -v ON_ERROR_STOP=1 -U postgres -d formosa_select -f /tmp/00_sample_schema.sql
docker exec pg-study psql -X -v ON_ERROR_STOP=1 -U postgres -d formosa_select -f /tmp/01_sample_data.sql
```

- 建表腳本：[sql/00_sample_schema.sql](#/database/postgresql/sql/00-sample-schema)
- 測試資料腳本：[sql/01_sample_data.sql](#/database/postgresql/sql/01-sample-data)

### 11 張資料表結構簡介

| # | 資料表名稱 | 說明 | 預載筆數 | 教學設計重點 |
| ---: | :--- | :--- | ---: | :--- |
| 1 | `public.departments` | 部門主檔 | 6 | 部門 6 尚無員工，供 `FULL OUTER JOIN` 練習 |
| 2 | `public.employees` | 員工主檔 | 16 | 4 層主管階層（`manager_id`）；員工 16 無所屬部門 |
| 3 | `public.categories` | 商品分類 | 14 | 4 層樹狀結構（`parent_id`）；分類 14 為空分類 |
| 4 | `public.products` | 商品主檔 | 36 | 含 `TEXT[]` `tags` 與 `JSONB` `attributes`；35 未分類、36 已停售、34–36 未售出 |
| 5 | `public.customers` | 會員主檔 | 60 | 含 `UUID`、推薦關係、未清理 `phone`／`raw_note`；會員 56–60 從未下單 |
| 6 | `public.wallets` | 會員錢包 | 60 | 第 3 章交易一致性、鎖定順序與轉帳演練 |
| 7 | `public.orders` | 訂單主表 | 1,000 | 訂單 1–3 落在午夜邊界（示範 `BETWEEN` 誤差）；`coupon_code` 含 `NULL`（示範 `NOT IN` 陷阱） |
| 8 | `public.order_items` | 訂單明細 | 2,500 | `line_total` 明確宣告為 `STORED` 產生欄位，確保 PG 12–19 行為一致 |
| 9 | `public.inventory_logs` | 庫存異動紀錄 | 236 | 36 筆期初進貨加上前 200 筆明細扣庫存紀錄 |
| 10 | `public.event_logs` | 行為事件日誌 | 500 | 多樣化 `JSONB` `payload`，供第 3 章解析與第 4 章 GIN 索引實驗 |
| 11 | `public.audit_events` | 稽核紀錄表 | 0 | 保留給第 3 章 Trigger 自動寫入演練 |

---

## 完整章節導覽

原始整體規劃與章節目標請見：[postgreSQL.md（教材總大綱）](#/database/postgresql/syllabus)。

| 章節 | 教材頁面 | 對應練習 SQL | 核心主題摘要 |
| :---: | :--- | :--- | :--- |
| 第 0 章 | [第 0 章：學習地圖與免安裝暖身](#/database/postgresql/chapters/00-learning-map) | [sql/ch00_practice.sql](#/database/postgresql/sql/ch00-practice) | Cluster／Database／Schema／Table 四層架構、雙軌環境啟動與寶島選物匯入驗證 |
| 第 1 章 | [第 1 章：基礎語法與核心型別](#/database/postgresql/chapters/01-basics-and-types) | [sql/ch01_practice.sql](#/database/postgresql/sql/ch01-practice) | 核心資料型別、17 項 Don't Do This 避坑清單、半開區間時間過濾與 `RETURNING` |
| 第 2 章 | [第 2 章：實戰查詢與報表分析](#/database/postgresql/chapters/02-query-and-analytics) | [sql/ch02_practice.sql](#/database/postgresql/sql/ch02-practice) | 多表 Join、`NOT EXISTS` vs `NOT IN`、`GROUP BY`／時區報表、CTE、視窗函數與遞迴查詢（含 PG 19+ `IGNORE NULLS` 註記） |
| 第 3 章 | [第 3 章：PostgreSQL 獨門利器與程式化能力](#/database/postgresql/chapters/03-jsonb-and-plpgsql) | [sql/ch03_practice.sql](#/database/postgresql/sql/ch03-practice) | `JSONB` 與 `TEXT[]`、交易隔離、交易式 DDL、`SAVEPOINT`、`VIEW`、`TRIGGER` 與 PL/pgSQL |
| 第 4 章 | [第 4 章：索引策略與查詢效能調校](#/database/postgresql/chapters/04-indexing-and-tuning) | [sql/ch04_practice.sql](#/database/postgresql/sql/ch04-practice) | B-Tree／複合／部分／運算式／GIN 索引、Keyset 分頁、`EXPLAIN (ANALYZE, BUFFERS)`（含 PG 19+ `PLAN_ADVICE`） |
| 第 5 章 | [第 5 章：資料庫管理與日常維運](#/database/postgresql/chapters/05-dba-and-operations) | [sql/ch05_practice.sql](#/database/postgresql/sql/ch05-practice) | 角色與最小權限、`pg_hba.conf`、`psql` 維運、`pg_dump`／`pg_restore` 演練、鎖等待排查與救火 SOP |
| 第 6 章 | [第 6 章：底層核心架構與新特性](#/database/postgresql/chapters/06-internals-and-features) | [sql/ch06_practice.sql](#/database/postgresql/sql/ch06-practice) | 8 KB Page、MVCC、VACUUM／Autovacuum、WAL／PITR、複製、PG 18／19 新特性與通用資料庫原理 |

---

## 速查表導覽

寫 SQL、查指令、調效能或處理跨庫遷移時，隨時開啟這 4 份獨立速查表：

| 速查表 | 適用情境與內容重點 |
| :--- | :--- |
| [`psql` 常用指令與備份還原速查表](#/database/postgresql/cheatsheets/psql-commands) | 連線參數與 `-W` 提醒、`.pgpass`、`\l`/`\dt+`/`\d+`/`\sf` 物件檢視、排版除錯、`\copy` vs `COPY`、安全腳本寫法與 `pg_dump`／`pg_restore` |
| [常用資料型別與「Don't Do This」避坑清單](#/database/postgresql/cheatsheets/data-types-and-gotchas) | 12 類推薦型別（含 PG 13+ `gen_random_uuid()`、PG 18+ `uuidv7()` 與 `VIRTUAL`／`STORED` 產生欄位）及 17 項 ❌／✅ 避坑對照 |
| [`EXPLAIN ANALYZE` 執行計畫解讀與調校速查表](#/database/postgresql/cheatsheets/explain-analyze-guide) | 交易包裹安全提醒、指標解讀、5 類掃描與 3 種 Join 比較、PG 19+ `EXPLAIN (PLAN_ADVICE)`、診斷訊號表與 Mermaid 排查流程圖 |
| [Oracle 轉 PostgreSQL 語法與行為差異速查表](#/database/postgresql/cheatsheets/oracle-to-postgresql) | `NULL` 與 `''`、Identity、`DATE` 精度、無 `FROM DUAL`、交易式 DDL、`EXCEPTION` 隱式 savepoint、`MERGE INTO`（PG 15+）、`WITH RECURSIVE` 與 Hint vs `pg_plan_advice` |

---

## 建議學習節奏與總檢核表

建議以 **6～8 週**（每週投入 4～6 小時）穩步推進：

| 週次 | 建議進度 | 實作目標 |
| :---: | :--- | :--- |
| 第 1 週 | 第 0 章 ＋ 第 1 章 | 建好雙軌環境、載入寶島選物 11 張表、讀完 Don't Do This 避坑清單 |
| 第 2～3 週 | 第 2 章 | 跑完 `ch02_practice.sql` 並刷完 `PGExercises` 全數 71 題，建立分析查詢手感 |
| 第 4 週 | 第 3 章 | 完成 `JSONB`、`TEXT[]`、`wallets` 轉帳交易、`audit_events` Trigger 實作 |
| 第 5 週 | 第 4 章 | 比較建立 B-Tree／Partial／GIN 索引前後的 `EXPLAIN (ANALYZE, BUFFERS)` 差異 |
| 第 6 週 | 第 5 章 | 演練最小權限角色設定、`pg_dump`／`pg_restore` 完整還原與鎖等待排查查詢 |
| 第 7～8 週 | 第 6 章 | 精讀 MVCC、Vacuum、WAL、複製架構與 PG 18／19 新演進，延伸了解通用資料庫原理 |

### 7 項學習總檢核表（對應 [postgreSQL.md](#/database/postgresql/syllabus)）

- [ ] **第 0 章**：能在瀏覽器 Playground 成功執行第一句 SQL
- [ ] **第 1 章**：完成 `PGExercises` 基礎查詢與資料異動題組，看完 *Don't Do This*
- [ ] **第 2 章**：刷完 `PGExercises` 全數 71 題（含視窗函數與遞迴 CTE）
- [ ] **第 3 章**：能實際用 `JSONB` 存儲並查詢半結構化資料，理解交易式 DDL
- [ ] **第 4 章**：讀完 *Use The Index, Luke!*，並能獨立解讀 `EXPLAIN ANALYZE` 輸出
- [ ] **第 5 章**：熟悉 `psql` 常用指令、最小權限角色設定與 `pg_dump` 備份還原
- [ ] **第 6 章**：讀完 *The Internals of PostgreSQL* 核心章節（MVCC、Vacuum、WAL、複製）

---

## 延伸免費資源總索引

以下彙整本教材大綱（[postgreSQL.md](#/database/postgresql/syllabus)）所收錄的 18 個免費學習資源：

| 分類 | 資源名稱 | 對應章節 | 說明 |
| :--- | :--- | :---: | :--- |
| 學習地圖與入門 | [roadmap.sh — PostgreSQL DBA 學習地圖](https://roadmap.sh/postgresql-dba) | 第 0、5 章 | 整體 DBA 技能樹與進階路線參考 |
| 學習地圖與入門 | [Crunchy Data Postgres Playground](https://www.crunchydata.com/developers/playground) | 第 0、2、3、4 章 | 免安裝瀏覽器實作環境與引導式教學 |
| 學習地圖與入門 | [PostgreSQL Tutorial for Beginners Full Course（YouTube）](https://www.youtube.com/watch?v=u3Xyw6DXm_o) | 第 0 章 | 新手影片快速暖身課程 |
| 官方文件與避坑 | [PostgreSQL 正體中文使用手冊（PostgreSQL.TW）](https://docs.postgresql.tw/) | 第 1、3 章 | 台灣正體中文譯本，查閱型別與語法首選 |
| 官方文件與避坑 | [PostgreSQL 官方英文文件與 Release Notes](https://www.postgresql.org/docs/) | 第 6 章與全書 | 權威官方文件與各版本發行說明 |
| 官方文件與避坑 | [PostgreSQL Wiki：Don't Do This](https://wiki.postgresql.org/wiki/Don't_Do_This) | 第 1 章 | 官方整理的新手與跨庫遷移者避雷清單 |
| 系統教學與刷題 | [PostgreSQL Tutorial（Neon 版）— 基礎教學](https://neon.com/postgresql/tutorial) | 第 1 章 | 淺顯清晰的基礎 SQL 與資料異動教學 |
| 系統教學與刷題 | [PGExercises](https://pgexercises.com/) | 第 1、2 章 | 互動式線上刷題平台（全數 71 題） |
| 系統教學與刷題 | [PostgreSQL Tutorial（Neon 版）— Advanced](https://neon.com/postgresql/advanced) | 第 3 章 | 交易、View、Trigger 與 PL/pgSQL 進階教學 |
| 索引與效能調校 | [Use The Index, Luke!](https://use-the-index-luke.com/) | 第 4 章 | 開發者必讀的 SQL 索引與效能經典（英文原版） |
| 索引與效能調校 | [Use The Index, Luke!（開源中文翻譯版）](https://github.com/passionatefool/USE-THE-INDEX-LUKE) | 第 4 章 | 上述經典書籍的社群中文翻譯版 |
| 索引與效能調校 | [PostgreSQL Wiki：Using EXPLAIN](https://wiki.postgresql.org/wiki/Using_EXPLAIN) | 第 4 章 | 官方社群整理的執行計畫閱讀指南 |
| 管理與維運 | [PostgreSQL Tutorial（Neon 版）— Administration](https://neon.com/postgresql/administration) | 第 5 章 | 角色權限、備份還原與資料庫管理教學 |
| 管理與維運 | [Snowflake Learn Postgres 與全日實作工作坊](https://www.snowflake.com/en/developers/postgres/learn-postgres-tutorials/) | 第 5 章 | 整合實作與維運導向的免費工作坊教材 |
| 底層核心與原理 | [The Internals of PostgreSQL（Hironobu Suzuki）](https://www.interdb.jp/pg/) | 第 6 章 | 圖解詳盡的底層架構教材（含邏輯複製與 Asynchronous I/O） |
| 底層核心與原理 | [The Internals of PostgreSQL（GitHub 開源中文翻譯）](https://github.com/Vonng/pg-internal) | 第 6 章 | 社群維護的中文翻譯專案，可與英文原版對照 |
| 底層核心與原理 | [PostgreSQL 14 Internals（免費 PDF 專書）](https://edu.postgrespro.com/postgresql_internals-14_en.pdf) | 第 6 章 | 免費開放下載的深度內部架構專書 |
| 底層核心與原理 | [CMU 15-445（Intro to Database Systems）](https://strongduanmu.com/wiki/cmu_15_445/) | 第 6 章 | 通用關聯式資料庫核心原理導讀筆記 |
