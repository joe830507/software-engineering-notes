[回總覽](#/database/postgresql/overview) | 對應頁面：[第 0 章：學習地圖與免安裝暖身](#/database/postgresql/chapters/00-learning-map)

# `ch00_practice.sql` — 第 0 章練習腳本：學習地圖與免安裝暖身

> [下載原始 `ch00_practice.sql` 檔案](postgresql/sql/ch00_practice.sql)

```sql
-- =============================================================================
-- 第 0 章練習腳本：學習地圖與免安裝暖身
-- 檔案：docs/sql/ch00_practice.sql
-- 對應章節：docs/chapters/00-learning-map.md
-- 前置條件：請先依序執行 00_sample_schema.sql 與 01_sample_data.sql
-- 相容版本：PostgreSQL 13–19（純標準 SQL，可在 psql 與 Playground 直接執行）
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 0.1 暖身：確認伺服器版本、目前所在層級與時區
-- -----------------------------------------------------------------------------
SELECT version();

-- 將目前連線時區設為台灣時間（僅影響目前連線顯示，不修改資料庫儲存內容）
SET TimeZone = 'Asia/Taipei';

SELECT
    current_database()             AS db_name,
    current_schema()               AS schema_name,
    current_user                   AS login_role,
    current_setting('search_path') AS search_path,
    current_setting('TimeZone')    AS session_tz,
    CURRENT_TIMESTAMP              AS now_ts;

-- -----------------------------------------------------------------------------
-- 練習 0-2：列出叢集內所有非範本資料庫與編碼（psql 對應中介指令：\l）
-- -----------------------------------------------------------------------------
SELECT
    datname                       AS database_name,
    pg_encoding_to_char(encoding) AS encoding
FROM pg_database
WHERE datistemplate = FALSE
ORDER BY datname;

-- -----------------------------------------------------------------------------
-- 練習 0-3：檢視 public Schema 底下的所有資料表（psql 對應中介指令：\dt）
-- -----------------------------------------------------------------------------
SELECT
    table_schema,
    table_name,
    table_type
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_type = 'BASE TABLE'
ORDER BY table_name;

-- -----------------------------------------------------------------------------
-- 練習 0-4：使用 Schema 限定名稱驗證核心資料表筆數
-- -----------------------------------------------------------------------------
SELECT
    (SELECT COUNT(*) FROM public.orders)    AS order_count,
    (SELECT COUNT(*) FROM public.customers) AS customer_count;

-- 完整 11 張練習表筆數核對
SELECT 'audit_events'      AS table_name, COUNT(*) AS row_count FROM public.audit_events
UNION ALL SELECT 'categories',     COUNT(*) FROM public.categories
UNION ALL SELECT 'customers',      COUNT(*) FROM public.customers
UNION ALL SELECT 'departments',    COUNT(*) FROM public.departments
UNION ALL SELECT 'employees',      COUNT(*) FROM public.employees
UNION ALL SELECT 'event_logs',     COUNT(*) FROM public.event_logs
UNION ALL SELECT 'inventory_logs', COUNT(*) FROM public.inventory_logs
UNION ALL SELECT 'order_items',    COUNT(*) FROM public.order_items
UNION ALL SELECT 'orders',         COUNT(*) FROM public.orders
UNION ALL SELECT 'products',       COUNT(*) FROM public.products
UNION ALL SELECT 'wallets',        COUNT(*) FROM public.wallets
ORDER BY table_name;
```
