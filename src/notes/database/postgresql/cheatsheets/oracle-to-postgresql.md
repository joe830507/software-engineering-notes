[回總覽](#/database/postgresql/overview)

# Oracle 轉 PostgreSQL 語法與行為差異速查表

從 Oracle 轉到 PostgreSQL，最容易出錯的不是拼寫，而是「**看起來很像、底層行為卻完全不同**」的設計（例如空字串、交易式 DDL、`DATE` 精度、大小寫折疊與例外處理）。本表整理 14 大核心差異與改寫範例，幫助遷移與跨庫開發少踩地雷。

> 延伸參考：[PostgreSQL 正體中文使用手冊（PostgreSQL.TW）](https://docs.postgresql.tw/) ｜ [PostgreSQL 官方英文文件](https://www.postgresql.org/docs/) ｜ [PostgreSQL Wiki：Don't Do This](https://wiki.postgresql.org/wiki/Don't_Do_This) ｜ [PostgreSQL Wiki：Using EXPLAIN](https://wiki.postgresql.org/wiki/Using_EXPLAIN)

---

## 1. 核心差異總覽對照表

| 主題 | Oracle 行為／語法 | PostgreSQL 行為／語法 | 遷移注意重點 |
| :--- | :--- | :--- | :--- |
| 空字串 `''` 與 `NULL` | 把 `''` 當作 `NULL`（`'' IS NULL` 為 **TRUE**） | `''` 是長度 0 的非空字串（`'' IS NULL` 為 **FALSE**，`'' <> NULL` 為 `UNKNOWN`） | 所有 `WHERE col IS NULL` 條件都需檢查是否原本靠此行為抓空字串 |
| 自動遞增主鍵 | `SEQUENCE.NEXTVAL` + Trigger（12c+ 有 `IDENTITY`） | `BIGINT GENERATED ALWAYS AS IDENTITY` | 不要改用舊式 `SERIAL`／`BIGSERIAL`；指定值寫 `OVERRIDING SYSTEM VALUE` |
| 不查表的純運算 | 必須寫 `FROM DUAL` | **無 `FROM DUAL`**，直接 `SELECT 1;` | 批量轉換時移除多餘 `FROM DUAL` |
| 字串折疊大小寫 | 未加雙引號轉為**大寫**（`FOO`） | 未加雙引號轉為**小寫**（`foo`） | 雙引號內兩者皆區分大小寫；統一改用小寫 `snake_case` |
| 交易式 DDL | DDL 前後會**隱式 `COMMIT`**，無法復原 | 多數 DDL 可在交易內安全 **`ROLLBACK`** | 部署腳本可用 `BEGIN; ... COMMIT;` 原子化（例外：`CREATE INDEX CONCURRENTLY`、`VACUUM`、`CREATE DATABASE`） |
| `DATE` 型別 | 包含**年-月-日 時:分:秒** | **僅含年-月-日**（不含時間） | 若業務依賴時分秒，務必轉為 `TIMESTAMPTZ`（勿誤用 `DATE` 或無時區 `TIMESTAMP`） |
| 物件組織架構 | User = Schema；有 Package、Public Synonym | Role 與 Schema 分離；無內建 Package／Synonym | 以 Schema + 函式命名組織，並妥善管理 `search_path` |
| 例外處理效能 | PL/SQL `BEGIN ... EXCEPTION` 開銷極低 | PL/pgSQL `EXCEPTION` 會建立**隱式 savepoint（子交易）** | **嚴禁**在大型迴圈內頻繁觸發 `EXCEPTION`，否則嚴重拖慢並耗盡 subxid |
| 執行計畫提示 | 支援註解式 Hint（`/*+ INDEX(...) */`） | 預設不支援 Oracle 註解式 Hint；**PG 19+** 新增選用模組 `pg_plan_advice` | 優先靠統計資訊、索引與重寫 SQL 調校 |

---

## 2. 資料型別與內建函數對照

| Oracle | PostgreSQL 推薦寫法 | 補充說明 |
| :--- | :--- | :--- |
| `VARCHAR2(n)` / `NVARCHAR2(n)` | `TEXT`（必要時加 `CHECK (char_length(col) <= n)`） | PostgreSQL 原生支援 UTF-8，`TEXT` 效能等同 `VARCHAR` |
| `CHAR(n)` | `TEXT`（搭配 `CHECK` 長度驗證） | 避免 `char(n)` 空白補齊陷阱 |
| `NUMBER` / `NUMBER(p, s)` | `BIGINT` / `INTEGER`（整數）或 `NUMERIC(p, s)`（精準小數） | 金額與精準計算切勿轉成浮點數 `DOUBLE PRECISION` |
| `DATE`（含時分秒） | `TIMESTAMPTZ`（純日期才用 `DATE`） | 最常漏掉的遷移地雷，務必逐欄確認 |
| `TIMESTAMP` / `TIMESTAMP WITH TIME ZONE` | `TIMESTAMPTZ` | 除非特殊需求，一律含時區 |
| `CLOB` / `NCLOB` | `TEXT` | PostgreSQL 透過 TOAST 自動壓縮與存放大文字（單欄上限 1 GB） |
| `BLOB` | `BYTEA` | 大型靜態檔案通常建議改放物件儲存（僅存 URL／中繼資料） |
| `RAW(16)` | `UUID` | PG 13+ 內建 `gen_random_uuid()`；PG 18+ 內建可排序 `uuidv7()` |
| `SYSDATE` / `SYSTIMESTAMP` | `CURRENT_TIMESTAMP` | PG 預設回傳交易開始時間（`transaction_timestamp()`）；要真實當下時間改用 `clock_timestamp()` |
| `NVL(a, b)` | `COALESCE(a, b)` | SQL 標準，支援多個參數依序取第一個非 `NULL` 值 |
| `NVL2(x, a, b)` | `CASE WHEN x IS NOT NULL THEN a ELSE b END` | 語意清楚且無轉型陷阱 |
| `DECODE(expr, v1, r1, ..., def)` | `CASE expr WHEN v1 THEN r1 ... ELSE def END` | `CASE WHEN` 對 `NULL` 比對規則更明確 |
| `TRUNC(date_col, 'MM')` | `DATE_TRUNC('month', timestamptz_col)` | 可搭配 `AT TIME ZONE 'Asia/Taipei'` 指定切月時區 |
| `LISTAGG(col, ',') WITHIN GROUP (ORDER BY x)` | `STRING_AGG(col, ',' ORDER BY x)` | PostgreSQL 直接在函數括號內寫 `ORDER BY` |
| `TO_DATE` / `TO_CHAR` | `TO_DATE` / `TO_CHAR` / 明確轉型 `::TIMESTAMPTZ` | 格式碼大體相近，但注意 PG 中 `MI` 為分鐘、`MM` 為月份、`FM` 去除前導空白 |

---

## 3. 高風險行為與語法改寫詳解

### 3.1 `NULL` 與空字串 `''` 行為

Oracle 會把空字串悄悄轉成 `NULL`，導致程式遷移到 PostgreSQL 後，`''` 不再被 `IS NULL` 抓到，而 `'' <> NULL` 會得到 `UNKNOWN`（不是 `TRUE`！）。

```sql
-- 在 PostgreSQL 中驗證差異：
SELECT
    '' IS NULL       AS empty_is_null,        -- FALSE（Oracle 為 TRUE）
    '' IS NOT NULL   AS empty_is_not_null,    -- TRUE
    '' <> NULL       AS empty_ne_null,        -- NULL (UNKNOWN)
    NULLIF('', '')   IS NULL AS nullif_check; -- TRUE

-- 遷移時若想同時檢查 NULL 與空字串：
SELECT customer_id, full_name
FROM public.customers
WHERE NULLIF(BTRIM(phone), '') IS NULL;
```

### 3.2 無 `FROM DUAL` 與自動遞增（Identity / Sequence）

```sql
-- Oracle：SELECT MY_SEQ.NEXTVAL FROM DUAL;
-- PostgreSQL：直接省略 FROM DUAL，建表使用 Identity
BEGIN;  -- 包在交易內示範，避免改動練習資料

CREATE TABLE public.demo_tickets (
    ticket_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    title     TEXT   NOT NULL
);

-- 若手動使用 Sequence 物件：
SELECT nextval('public.demo_tickets_ticket_id_seq');
SELECT currval('public.demo_tickets_ticket_id_seq'); -- 同連線呼叫過 nextval 才可用

ROLLBACK;
```

### 3.3 分頁：`ROWNUM`／`FETCH FIRST` vs `LIMIT`／`OFFSET` 與 Keyset 分頁

Oracle 舊寫法常用巢狀子查詢包 `ROWNUM`；PostgreSQL 同時支援 `LIMIT / OFFSET` 與 SQL 標準 `FETCH FIRST n ROWS ONLY`，但**大表深層分頁請改用 Keyset 分頁**，避免跳過前面數萬筆資料浪費 I/O。

```sql
-- 一般淺層分頁（PG 習慣寫法）
SELECT order_id, order_no, ordered_at
FROM public.orders
ORDER BY ordered_at DESC, order_id DESC
LIMIT 20 OFFSET 0;

-- SQL 標準寫法（Oracle 12c+ 與 PostgreSQL 皆支援）
SELECT order_id, order_no, ordered_at
FROM public.orders
ORDER BY ordered_at DESC, order_id DESC
FETCH FIRST 20 ROWS ONLY;

-- 推薦：Keyset（Seek）分頁（傳入上一頁最後一筆的 ordered_at 與 order_id）
SELECT order_id, order_no, ordered_at
FROM public.orders
WHERE (ordered_at, order_id) < (TIMESTAMPTZ '2026-10-15 12:00:00+08', 500)
ORDER BY ordered_at DESC, order_id DESC
LIMIT 20;
```

### 3.4 交易式 DDL

在 Oracle 中，執行 `CREATE TABLE` 或 `ALTER TABLE` 會直接把你前面還沒 `COMMIT` 的資料永久送出。PostgreSQL 則支援把 DDL 與 DML 一起包在單一交易內，出錯時**整批安全復原**。

```sql
BEGIN;
    ALTER TABLE public.departments ADD COLUMN floor_no INTEGER;
    UPDATE public.departments SET floor_no = 10 WHERE department_code = 'ENG';
    -- 驗證有誤，直接全部復原：連新增欄位 floor_no 都會消失！
ROLLBACK;
```

> 少數不可在交易區塊內執行的例外：`CREATE INDEX CONCURRENTLY`、`VACUUM`、`CREATE DATABASE`、`DROP DATABASE`、`ALTER SYSTEM`。

### 3.5 `BEGIN ... EXCEPTION` 隱式 Savepoint 與效能陷阱

在 PL/pgSQL 中，每進入一次包含 `EXCEPTION` 區塊的程式段，PostgreSQL 都會在底層建立一個**子交易（Subtransaction / Savepoint）**。高並行或迴圈處理十萬筆資料時，大量建立子交易會引發 `SubtransSLRU` 爭搶與嚴重的效能崩潰。

```sql
-- ❌ 避免在批次迴圈內靠 EXCEPTION 處理重複鍵
-- ✅ 推薦改用原生的 INSERT ... ON CONFLICT
BEGIN;  -- 包在交易內示範，避免改動練習資料

INSERT INTO public.departments (department_code, department_name, cost_center)
VALUES ('ENG', '平台研發部', 'CC-200')
ON CONFLICT (department_code) DO UPDATE
SET department_name = EXCLUDED.department_name,
    cost_center     = EXCLUDED.cost_center;

ROLLBACK;
```

### 3.6 `MERGE INTO`（PG 15+）

PostgreSQL 自 **15 版**起原生支援 SQL 標準的 `MERGE INTO`（**PG 17+** 進一步支援 `MERGE ... RETURNING` 與 `merge_action()`）。若只是單表依主鍵或唯一鍵處理 UPSERT，通常用 `INSERT ... ON CONFLICT` 更精簡且對高並行重複寫入更直覺；若需同時處理 `MATCHED` 更新／刪除與 `NOT MATCHED` 新增等多重分支，則使用 `MERGE INTO`。

```sql
-- PostgreSQL 15+ 原生 MERGE 範例（以寶島選物 departments 為例）
BEGIN;  -- 包在交易內示範，避免改動練習資料

MERGE INTO public.departments AS tgt
USING (
    VALUES
        ('ENG', '平台研發部', 'CC-201'),
        ('AI',  '人工智慧部', 'CC-700')
) AS src (department_code, department_name, cost_center)
ON tgt.department_code = src.department_code
WHEN MATCHED THEN
    UPDATE SET
        department_name = src.department_name,
        cost_center     = src.cost_center
WHEN NOT MATCHED THEN
    INSERT (department_code, department_name, cost_center)
    VALUES (src.department_code, src.department_name, src.cost_center);

ROLLBACK;
```

### 3.7 `RETURNING`（單列與多列回傳）

PostgreSQL 支援直接在 `INSERT`、`UPDATE`、`DELETE` 後加 `RETURNING`，不需要先改資料再多發一道 `SELECT`。在 PL/pgSQL 內使用 `RETURNING ... INTO 變數` 承接單列結果。

```sql
-- SQL 直接回傳剛異動的列（多列亦直接支援，無需 Oracle BULK COLLECT）
BEGIN;  -- 包在交易內示範，避免改動練習資料

UPDATE public.products
SET stock_qty = stock_qty + 10
WHERE sku = 'SKU-KB-001'
RETURNING product_id, sku, stock_qty;

ROLLBACK;
```

### 3.8 Updatable View 與 CTE 物化行為

- **可更新 View**：單一資料表、不含聚合／`DISTINCT`／`GROUP BY`／`UNION` 的簡單 View，在 PostgreSQL 預設即可直接 `INSERT`／`UPDATE`／`DELETE`（可加 `WITH CHECK OPTION` 防止寫入不符合 View 條件的資料）。複雜 View 若要支援異動，請搭配 `INSTEAD OF` Trigger。
- **CTE（`WITH`）行為**：PostgreSQL **12 版起**，非遞迴且只被引用一次、無副作用的 CTE 預設允許最佳化器「內聯展開（inlined）」，與 Oracle 最佳化方向一致；必要時可用 `AS MATERIALIZED` 或 `AS NOT MATERIALIZED` 明確控制。

### 3.9 `LISTAGG` → `STRING_AGG`

```sql
-- 統計每個部門有哪些員工姓名（依員工編號排序）
SELECT
    d.department_name,
    STRING_AGG(e.full_name, '、' ORDER BY e.employee_id) AS members
FROM public.departments AS d
LEFT JOIN public.employees AS e ON e.department_id = d.department_id
GROUP BY d.department_id, d.department_name
ORDER BY d.department_id;
```

### 3.10 `CONNECT BY` → `WITH RECURSIVE`

Oracle 專屬的 `START WITH ... CONNECT BY PRIOR`、`LEVEL` 與 `SYS_CONNECT_BY_PATH`，在 PostgreSQL 一律改寫為標準 SQL 的遞迴 CTE（`WITH RECURSIVE`）。以下以寶島選物的 4 層商品分類樹 `public.categories` 為例：

```sql
-- Oracle 概念：
-- SELECT category_id, category_name, LEVEL, SYS_CONNECT_BY_PATH(category_name, ' > ')
-- FROM categories START WITH parent_id IS NULL CONNECT BY PRIOR category_id = parent_id;

-- PostgreSQL 標準寫法：
WITH RECURSIVE category_tree AS (
    -- 錨點查詢（相當於 START WITH parent_id IS NULL）
    SELECT
        category_id,
        parent_id,
        category_name,
        1 AS depth,
        category_name::TEXT AS full_path
    FROM public.categories
    WHERE parent_id IS NULL

    UNION ALL

    -- 遞迴查詢（相當於 CONNECT BY PRIOR category_id = parent_id）
    SELECT
        c.category_id,
        c.parent_id,
        c.category_name,
        ct.depth + 1 AS depth,
        ct.full_path || ' > ' || c.category_name AS full_path
    FROM public.categories AS c
    INNER JOIN category_tree AS ct ON c.parent_id = ct.category_id
)
SELECT category_id, depth, full_path
FROM category_tree
ORDER BY full_path;
```

### 3.11 套件（Package）、Schema 與 Synonym 觀念

| Oracle 概念 | PostgreSQL 對應作法 |
| :--- | :--- |
| User 與 Schema 一對一綁定 | 角色（Role）與 Schema **完全獨立**；一個角色可以存取或擁有跨多個 Schema 的物件 |
| Package（把相關變數、私有／公開程序打包） | **無內建 Package**。以獨立 Schema 群組相關函數，搭配命名前綴；套件層級狀態改用暫存表或連線級自訂參數（需注意連線池重置風險） |
| Public / Private Synonym（別名） | **無內建 Synonym**。以 `search_path` 指定預設查找順序，或在跨庫整合時透過 View 封裝底層表名 |

### 3.12 Hint 與 Query Planner（含 PG 19+ `pg_plan_advice`）

- **Oracle 哲學**：工程師常在 SQL 內加上 `/*+ FULL(t) */`、`/*+ INDEX(t idx_a) */` 直接指定計畫。
- **PostgreSQL 哲學**：刻意**不支援**註解式 Hint，避免 SQL 綁死過時的執行路徑；遇到計畫不理想，優先依序檢查：
  1. `ANALYZE` 更新統計資訊（高度相關欄位加 `CREATE STATISTICS`）。
  2. 檢查條件是否 SARGable、建立合適的複合索引或 Partial Index。
  3. 透過 `EXPLAIN (ANALYZE, BUFFERS)` 檢查估計列數誤差與 `work_mem`。
- **PG 19+ 計畫穩定利器（`pg_plan_advice`）**：若在 PostgreSQL 19+ 環境遇到關鍵查詢的計畫迴歸，可載入官方內建選用模組 `pg_plan_advice`，透過 `EXPLAIN (PLAN_ADVICE)` 匯出現行計畫描述，並以 `SET pg_plan_advice.advice = '...';`（或伴生模組 `pg_stash_advice` 依 `queryid` 套用）在不改寫應用程式 SQL 的前提下約束 Join 順序、Join 方式與掃描方式。

---

## 4. Oracle 遷移至 PostgreSQL 實戰檢核表

- 盤點所有原 Oracle `DATE` 欄位，逐一確認是否含有時分秒，含者改為 `TIMESTAMPTZ`。
- 檢查所有空字串 `''` 判斷與 `NOT NULL` 邏輯，區分 `NULL` 與 `''`。
- 將未正規化的識別字統一轉為小寫 `snake_case`，避免雙引號大小寫地獄。
- 將原本依賴 Oracle 隱式 `COMMIT` 的部署腳本重新審查交易邊界，善用 PostgreSQL 交易式 DDL。
- 移除迴圈內依賴 `EXCEPTION WHEN dup_val_on_index` 的寫法，改用 `INSERT ... ON CONFLICT` 或 `MERGE INTO`（PG 15+）。
- 將 `ROWNUM` 分頁與 `CONNECT BY` 改寫為 Keyset 分頁／`LIMIT` 與 `WITH RECURSIVE`，並以 `EXPLAIN (ANALYZE, BUFFERS)` 實測效能。
