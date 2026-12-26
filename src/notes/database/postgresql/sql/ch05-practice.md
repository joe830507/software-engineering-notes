[回總覽](#/database/postgresql/overview) | 對應頁面：[第 5 章：資料庫管理與日常維運](#/database/postgresql/chapters/05-dba-and-operations)

# `ch05_practice.sql` — 第 5 章練習腳本：資料庫管理與日常維運

> [下載原始 `ch05_practice.sql` 檔案](postgresql/sql/ch05_practice.sql)

```sql
-- =============================================================================
-- 第 5 章練習腳本：資料庫管理與日常維運（DBA 基礎）
-- 檔案：docs/sql/ch05_practice.sql
-- 前置條件：請先執行 00_sample_schema.sql 與 01_sample_data.sql
-- 相容版本：PostgreSQL 13–19（PG 19+ 專屬檢視表僅放在註解範例中）
-- 執行提醒：
--   1. 第 1 段「角色與權限演練」需要 SUPERUSER 或 CREATEROLE 等足夠權限，
--      若在受限的線上 Playground 執行可能會報 permission denied。
--   2. 第 1 段整段包在 BEGIN ... ROLLBACK 內，執行完畢後不會留下任何測試角色！
--      （PostgreSQL 支援交易式 DDL，連 CREATE ROLE / GRANT / REVOKE 都能安全復原。）
--   3. 第 2–4 段監控查詢為安全唯讀 SQL，可直接整檔或逐段執行。
--   4. psql 元指令（\dt、\di 等）與 pg_dump/pg_restore 指令放置於註解區，
--      確保本檔案可安全通過 psql -v ON_ERROR_STOP=1 -f 執行而不發生語法錯誤。
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. 角色建立、最小權限、ALTER DEFAULT PRIVILEGES 演練（需要足夠權限！）
--    整段包在 BEGIN ... ROLLBACK 內，不會污染目前伺服器的角色清單。
--    請勿將範例密碼用於正式環境。
-- -----------------------------------------------------------------------------
BEGIN;

-- (1a) 建立四個範例角色：遷移擁有者、唯讀群組（NOLOGIN）、應用程式、分析師
CREATE ROLE formosa_migrator LOGIN PASSWORD 'replace_with_strong_pw_1';
CREATE ROLE formosa_ro NOLOGIN;
CREATE ROLE formosa_app LOGIN PASSWORD 'replace_with_strong_pw_2';
CREATE ROLE analyst_alice LOGIN PASSWORD 'replace_with_strong_pw_3';

-- 將分析師加入唯讀群組
GRANT formosa_ro TO analyst_alice;

-- (1b) 收緊 public schema 預設建立權限（PG 15+ 預設已撤銷 CREATE，明確執行更安全）
REVOKE CREATE ON SCHEMA public FROM PUBLIC;

-- 授權 Schema 使用權
GRANT USAGE ON SCHEMA public TO formosa_app, formosa_ro;

-- 遷移帳號需要在 public 建表的權限，並接手既有資料表的擁有權（才能 ALTER / DROP / pg_dump）
GRANT USAGE, CREATE ON SCHEMA public TO formosa_migrator;
DO $$
DECLARE
    t RECORD;
BEGIN
    FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
        EXECUTE format('ALTER TABLE public.%I OWNER TO formosa_migrator', t.tablename);
    END LOOP;
END;
$$;

-- (1c) 授權「既有」資料表與序列
GRANT SELECT ON ALL TABLES IN SCHEMA public TO formosa_ro;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO formosa_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO formosa_app;

-- (1d) 設定「未來由 formosa_migrator 新建」物件的預設權限
--      提醒：若省略 FOR ROLE，只會套用到執行此指令當下的角色所建物件！
ALTER DEFAULT PRIVILEGES FOR ROLE formosa_migrator IN SCHEMA public
    GRANT SELECT ON TABLES TO formosa_ro;

ALTER DEFAULT PRIVILEGES FOR ROLE formosa_migrator IN SCHEMA public
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO formosa_app;

ALTER DEFAULT PRIVILEGES FOR ROLE formosa_migrator IN SCHEMA public
    GRANT USAGE, SELECT ON SEQUENCES TO formosa_app;

-- (1e) 欄位級權限正確做法：先撤銷整表 SELECT，再明確列出允許查詢的非敏感欄位
REVOKE SELECT ON public.employees FROM formosa_ro;
GRANT SELECT (
    employee_id, employee_code, full_name, email,
    department_id, manager_id, job_title, hired_on, is_active
) ON public.employees TO formosa_ro;

-- 檢視本次交易中建立的測試角色與成員關係
SELECT
    r.rolname,
    r.rolcanlogin,
    r.rolsuper,
    r.rolcreaterole
FROM pg_roles AS r
WHERE r.rolname IN ('formosa_migrator', 'formosa_ro', 'formosa_app', 'analyst_alice')
ORDER BY r.rolname;

-- 檢視 public.employees 的欄位權限結果（確認不含 salary）
SELECT
    grantee,
    column_name,
    privilege_type
FROM information_schema.column_privileges
WHERE table_schema = 'public'
  AND table_name = 'employees'
  AND grantee = 'formosa_ro'
ORDER BY column_name;

-- 安全復原：移除以上所有測試角色與授權
ROLLBACK;

-- -----------------------------------------------------------------------------
-- 若你曾逐行執行第 1 段（未包在 BEGIN ... ROLLBACK 內），請手動執行以下清理：
-- -----------------------------------------------------------------------------
-- ALTER DEFAULT PRIVILEGES FOR ROLE formosa_migrator IN SCHEMA public
--     REVOKE SELECT ON TABLES FROM formosa_ro;
-- ALTER DEFAULT PRIVILEGES FOR ROLE formosa_migrator IN SCHEMA public
--     REVOKE SELECT, INSERT, UPDATE, DELETE ON TABLES FROM formosa_app;
-- ALTER DEFAULT PRIVILEGES FOR ROLE formosa_migrator IN SCHEMA public
--     REVOKE USAGE, SELECT ON SEQUENCES FROM formosa_app;
-- REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM formosa_app;
-- REVOKE ALL ON ALL TABLES IN SCHEMA public FROM formosa_app, formosa_ro;
-- REVOKE USAGE ON SCHEMA public FROM formosa_app, formosa_ro;
-- REVOKE formosa_ro FROM analyst_alice;
-- REASSIGN OWNED BY formosa_migrator TO CURRENT_USER;  -- 把資料表擁有權交還給目前帳號
-- REVOKE USAGE, CREATE ON SCHEMA public FROM formosa_migrator;
-- DROP ROLE IF EXISTS analyst_alice;
-- DROP ROLE IF EXISTS formosa_app;
-- DROP ROLE IF EXISTS formosa_ro;
-- DROP ROLE IF EXISTS formosa_migrator;

-- -----------------------------------------------------------------------------
-- 2. 連線數健康度與 idle in transaction 監控（安全唯讀，可直接執行）
-- -----------------------------------------------------------------------------
SELECT
    current_setting('max_connections')::INTEGER AS max_conn,
    COUNT(*) FILTER (WHERE backend_type = 'client backend') AS current_client_conns,
    COUNT(*) FILTER (WHERE state = 'active' AND backend_type = 'client backend') AS active_queries,
    COUNT(*) FILTER (WHERE state = 'idle' AND backend_type = 'client backend') AS idle_conns,
    COUNT(*) FILTER (WHERE state = 'idle in transaction') AS idle_in_tx,
    ROUND(
        100.0 * COUNT(*) FILTER (WHERE backend_type = 'client backend')
        / current_setting('max_connections')::INTEGER,
        1
    ) AS usage_pct
FROM pg_stat_activity;

-- 查看目前所有用戶端連線明細（按交易開始時間排序，最久的排最前面）
SELECT
    pid,
    usename,
    application_name,
    client_addr,
    state,
    wait_event_type,
    wait_event,
    now() - xact_start AS xact_duration,
    now() - query_start AS query_duration,
    LEFT(query, 80) AS query_snippet
FROM pg_stat_activity
WHERE backend_type = 'client backend'
ORDER BY xact_start ASC NULLS LAST, query_start ASC NULLS LAST;

-- -----------------------------------------------------------------------------
-- 3. 鎖等待排查：一鍵找出誰卡住誰（安全唯讀，可直接執行）
-- -----------------------------------------------------------------------------
SELECT
    blocked.pid AS blocked_pid,
    blocked.usename AS blocked_user,
    pg_blocking_pids(blocked.pid) AS blocking_pids,
    now() - blocked.query_start AS blocked_duration,
    blocked.wait_event_type,
    blocked.wait_event,
    LEFT(blocked.query, 80) AS blocked_query,
    blocker.state AS blocker_state,
    now() - blocker.xact_start AS blocker_xact_age,
    LEFT(blocker.query, 80) AS blocker_query
FROM pg_stat_activity AS blocked
LEFT JOIN LATERAL unnest(pg_blocking_pids(blocked.pid)) AS b_pid ON TRUE
LEFT JOIN pg_stat_activity AS blocker ON blocker.pid = b_pid
WHERE cardinality(pg_blocking_pids(blocked.pid)) > 0
ORDER BY blocked.query_start ASC;

-- 查看未取得鎖與其阻塞者的 pg_locks 明細
SELECT
    l.pid,
    l.locktype,
    l.relation::regclass AS target_relation,
    l.mode,
    l.granted,
    a.state,
    LEFT(a.query, 60) AS query_snippet
FROM pg_locks AS l
INNER JOIN pg_stat_activity AS a ON a.pid = l.pid
WHERE NOT l.granted
   OR l.pid IN (
       SELECT unnest(pg_blocking_pids(pid))
       FROM pg_stat_activity
       WHERE cardinality(pg_blocking_pids(pid)) > 0
   )
ORDER BY l.granted ASC, l.pid;

-- -----------------------------------------------------------------------------
-- 4. 取消與終止慢查詢指令（註解保留，務必核對 PID 後再執行！）
-- -----------------------------------------------------------------------------
-- 溫和取消目前單一查詢（保留連線）：
-- SELECT pg_cancel_backend(12345);
--
-- 強制終止整個連線並自動復原未提交交易（對付無回應查詢或 idle in transaction）：
-- SELECT pg_terminate_backend(12345);
--
-- 實務 DDL 變更安全保護（避免搶鎖堵死線上請求）：
-- SET lock_timeout = '3s';
-- SET statement_timeout = '30s';

-- -----------------------------------------------------------------------------
-- 5. PG 19+ 新增監控檢視表（PG 13–18 請勿取消註解執行）
-- -----------------------------------------------------------------------------
-- PostgreSQL 19 新增 pg_stat_lock（累積統計鎖等待次數與耗時）：
-- SELECT * FROM pg_stat_lock;
--
-- PostgreSQL 19 新增 pg_stat_recovery（備機復原進度追蹤）：
-- SELECT * FROM pg_stat_recovery;

-- -----------------------------------------------------------------------------
-- 6. 備份驗證 SQL（還原到測試庫後，核對核心表筆數）
-- -----------------------------------------------------------------------------
SELECT 'orders'         AS tbl, COUNT(*) AS row_count FROM public.orders
UNION ALL SELECT 'order_items', COUNT(*) FROM public.order_items
UNION ALL SELECT 'event_logs',  COUNT(*) FROM public.event_logs
UNION ALL SELECT 'customers',   COUNT(*) FROM public.customers
UNION ALL SELECT 'products',    COUNT(*) FROM public.products
ORDER BY tbl;

-- -----------------------------------------------------------------------------
-- 7. 常用 psql 元指令與備份還原終端機指令參考（請於互動式終端機手動執行）
-- -----------------------------------------------------------------------------
-- [psql 互動元指令 — 在 psql 提示字元內執行，不加分號]
--   \l                         列出所有資料庫（\l+ 含大小）
--   \c formosa_select          切換資料庫
--   \dn                        列出所有 Schema
--   \dt                        列出目前 search_path 的資料表（\dt+ 含大小與註解）
--   \di                        列出所有索引（\di+ 含大小）
--   \d+ public.orders          查看資料表完整結構與註解
--   \du                        列出所有角色與權限屬性
--   \timing on                 開啟 SQL 執行計時
--   \x auto                    自動切換直向擴展顯示（適合寬表）
--   \i docs/sql/00_sample_schema.sql
--   \copy (SELECT order_id, order_no, status, total_amount FROM public.orders WHERE status = 'pending' ORDER BY order_id) TO 'pending_orders.csv' WITH (FORMAT csv, HEADER true)
--
-- [終端機指令 — 在 Bash / PowerShell 執行，勿於 psql 內執行]
--   psql -v ON_ERROR_STOP=1 -U formosa_migrator -d formosa_select -f docs/sql/00_sample_schema.sql
--   pg_dump -h localhost -U formosa_migrator -d formosa_select -Fc -f formosa_backup.dump
--   pg_dump -h localhost -U formosa_migrator -d formosa_select -Fp -f formosa_backup.sql
--   pg_dump -h localhost -U formosa_migrator -d formosa_select -Fc -t public.orders -f orders_only.dump
--   pg_dumpall -h localhost -U postgres --globals-only -f globals_roles.sql
--   createdb -h localhost -U postgres formosa_restore_test
--   pg_restore -l formosa_backup.dump
--   pg_restore -h localhost -U postgres -d formosa_restore_test -j 4 --exit-on-error formosa_backup.dump
--   dropdb -h localhost -U postgres formosa_restore_test
```
