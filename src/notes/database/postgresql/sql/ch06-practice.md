[回總覽](#/database/postgresql/overview) | 對應頁面：[第 6 章：底層核心架構與新特性](#/database/postgresql/chapters/06-internals-and-features)

# `ch06_practice.sql` — 第 6 章練習腳本：底層核心架構與新特性

> [下載原始 `ch06_practice.sql` 檔案](postgresql/sql/ch06_practice.sql)

```sql
-- =============================================================================
-- 第 6 章實作練習：底層核心架構、MVCC、Vacuum、WAL 與新特性追蹤
-- 檔案：docs/sql/ch06_practice.sql
-- 前置條件：請先執行 docs/sql/00_sample_schema.sql 與 docs/sql/01_sample_data.sql
-- 相容性說明：
--   - 第 1–5 節為安全唯讀查詢或暫存表 / ROLLBACK 演練，相容 PostgreSQL 14–19
--     （pg_stat_wal 自 PostgreSQL 14 起提供，若使用 PG 13 請略過該單句）。
--   - 第 6、7 節分別為 PostgreSQL 18+ 與 PostgreSQL 19+ 專屬範例，
--     已全部放入註解區段，避免在 PostgreSQL 14–17 執行時出錯。
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. 觀察實體檔案路徑、資料頁大小與空間構成（唯讀，對應練習 1）
-- -----------------------------------------------------------------------------
SELECT
    current_setting('block_size') AS block_size_bytes,
    current_setting('shared_buffers') AS shared_buffers,
    current_setting('wal_buffers') AS wal_buffers,
    current_setting('autovacuum') AS autovacuum_enabled;

SELECT
    t.table_name,
    pg_relation_filepath('public.' || t.table_name) AS rel_filepath,
    pg_size_pretty(pg_relation_size('public.' || t.table_name)) AS heap_size,
    pg_size_pretty(pg_indexes_size('public.' || t.table_name)) AS indexes_size,
    pg_size_pretty(pg_total_relation_size('public.' || t.table_name)) AS total_size
FROM (
    VALUES
        ('orders'),
        ('order_items'),
        ('event_logs'),
        ('products'),
        ('customers')
) AS t(table_name)
ORDER BY pg_total_relation_size('public.' || t.table_name) DESC;


-- -----------------------------------------------------------------------------
-- 2. 觀察 MVCC 系統欄位：ctid、xmin、xmax（安全演練，對應練習 2）
-- -----------------------------------------------------------------------------

-- 2a. 使用暫存表完整示範 INSERT -> UPDATE -> BEGIN/UPDATE/ROLLBACK
CREATE TEMP TABLE mvcc_demo (
    id     INTEGER PRIMARY KEY,
    status TEXT NOT NULL
);

INSERT INTO mvcc_demo (id, status) VALUES (1, 'pending');

SELECT 'after_insert' AS step, ctid, xmin, xmax, id, status
FROM mvcc_demo;

UPDATE mvcc_demo SET status = 'paid' WHERE id = 1;

SELECT 'after_update_commit' AS step, ctid, xmin, xmax, id, status
FROM mvcc_demo;

BEGIN;
SELECT pg_current_xact_id() AS uncommitted_xid;
UPDATE mvcc_demo SET status = 'shipped' WHERE id = 1;
SELECT 'inside_uncommitted_tx' AS step, ctid, xmin, xmax, id, status
FROM mvcc_demo;
ROLLBACK;

SELECT 'after_rollback' AS step, ctid, xmin, xmax, id, status
FROM mvcc_demo;

DROP TABLE mvcc_demo;

-- 2b. 在 public.orders 上以 BEGIN ... ROLLBACK 安全觀察（不污染共用資料）
-- 注意：不要單獨改動 discount_amount，以免違反 ck_orders_total_matches 條件。
SELECT 'orders_before' AS step, ctid, xmin, xmax, order_id, order_no, metadata -> 'note' AS note
FROM public.orders
WHERE order_id = 1;

BEGIN;
UPDATE public.orders
SET metadata = jsonb_set(metadata, '{note}', '"mvcc_test"'::JSONB)
WHERE order_id = 1;

SELECT 'orders_inside_tx' AS step, ctid, xmin, xmax, order_id, order_no, metadata -> 'note' AS note
FROM public.orders
WHERE order_id = 1;
ROLLBACK;

SELECT 'orders_after_rollback' AS step, ctid, xmin, xmax, order_id, order_no, metadata -> 'note' AS note
FROM public.orders
WHERE order_id = 1;


-- -----------------------------------------------------------------------------
-- 3. 監控 Dead Tuples 與 Autovacuum 狀態（唯讀，對應練習 3）
-- -----------------------------------------------------------------------------
SELECT
    schemaname,
    relname,
    n_live_tup,
    n_dead_tup,
    CASE
        WHEN (n_live_tup + n_dead_tup) = 0 THEN 0
        ELSE ROUND(100.0 * n_dead_tup / (n_live_tup + n_dead_tup), 2)
    END AS dead_tuple_pct,
    n_tup_ins,
    n_tup_upd,
    n_tup_del,
    last_vacuum,
    last_autovacuum,
    last_analyze,
    last_autoanalyze,
    autovacuum_count
FROM pg_stat_user_tables
WHERE schemaname = 'public'
ORDER BY n_dead_tup DESC, relname;


-- -----------------------------------------------------------------------------
-- 4. 檢查交易 ID 年齡與 Wraparound 預防（唯讀，對應練習 4）
-- -----------------------------------------------------------------------------
SELECT
    datname,
    age(datfrozenxid) AS db_xid_age,
    current_setting('autovacuum_freeze_max_age') AS freeze_max_age
FROM pg_database
WHERE datallowconn
ORDER BY db_xid_age DESC;

SELECT
    relname,
    age(relfrozenxid) AS table_xid_age,
    pg_size_pretty(pg_total_relation_size(oid)) AS total_size
FROM pg_class
WHERE relnamespace = 'public'::regnamespace
  AND relkind = 'r'
ORDER BY table_xid_age DESC, relname;


-- -----------------------------------------------------------------------------
-- 5. 唯讀檢視 WAL、封存與複製狀態
-- -----------------------------------------------------------------------------
SELECT
    pg_is_in_recovery() AS is_standby,
    CASE
        WHEN pg_is_in_recovery() THEN pg_last_wal_replay_lsn()
        ELSE pg_current_wal_lsn()
    END AS lsn_position,
    current_setting('wal_level') AS wal_level,
    current_setting('archive_mode') AS archive_mode,
    current_setting('checkpoint_timeout') AS checkpoint_timeout,
    current_setting('max_wal_size') AS max_wal_size,
    current_setting('full_page_writes') AS full_page_writes;

-- [PostgreSQL 14+] WAL 累積統計檢視表（PG 13 請略過本段）
SELECT
    wal_records,
    wal_fpi,
    pg_size_pretty(wal_bytes) AS wal_total_size,
    wal_buffers_full,
    stats_reset
FROM pg_stat_wal;

-- WAL 歸檔狀態（確認 failed_count 未持續上升）
SELECT
    archived_count,
    last_archived_wal,
    last_archived_time,
    failed_count,
    last_failed_wal,
    last_failed_time
FROM pg_stat_archiver;

-- 主庫連線中的複製端點（單機練習環境回傳 0 筆屬正常）
SELECT
    pid,
    application_name,
    client_addr,
    state,
    sync_state,
    sent_lsn,
    write_lsn,
    flush_lsn,
    replay_lsn
FROM pg_stat_replication;

-- 複製槽狀態（正式環境請留意 active = false 且累積大量 WAL 的槽）
SELECT
    slot_name,
    slot_type,
    active,
    restart_lsn,
    confirmed_flush_lsn
FROM pg_replication_slots;


-- -----------------------------------------------------------------------------
-- 6. [PostgreSQL 18+ 專屬] 新特性範例（請僅於 PG 18+ 取消註解執行）
-- -----------------------------------------------------------------------------
/*
-- 6a. Asynchronous I/O（AIO）：io_method 預設為 worker，可改 io_uring（Linux）或 sync
SHOW io_method;
SELECT * FROM pg_aios;

-- 6b. 原生時間有序 UUIDv7（取代隨機 gen_random_uuid() 以降低 B-Tree 分裂）
SELECT uuidv7() AS ordered_uuid_v7;

-- 6c. VIRTUAL 產生欄位成為預設（讀取時計算、不佔磁碟空間）
CREATE TEMP TABLE orders_v18_demo (
    id         UUID PRIMARY KEY DEFAULT uuidv7(),
    qty        INTEGER NOT NULL,
    unit_price NUMERIC(12, 2) NOT NULL,
    line_total NUMERIC(12, 2) GENERATED ALWAYS AS (qty * unit_price) -- PG 18+ 預設 VIRTUAL
);
INSERT INTO orders_v18_demo (qty, unit_price) VALUES (3, 1200.00);
SELECT * FROM orders_v18_demo;
DROP TABLE orders_v18_demo;
*/


-- -----------------------------------------------------------------------------
-- 7. [PostgreSQL 19+ 專屬] 新特性範例（請僅於 PG 19+ 取消註解執行）
-- -----------------------------------------------------------------------------
/*
-- 7a. 原生線上空間回收 REPACK / REPACK (CONCURRENTLY)
-- 限制：限標準 heap 表、需 PK（或已設為 replica identity 的唯一索引）、暫需約 2 倍磁碟空間、
--       同時執行數受 max_repack_replication_slots 限制、不可放在 BEGIN ... COMMIT 交易內！
-- 注意：CONCURRENTLY 不是 MVCC-safe，快照早於 repack 的交易之後可能看到空表。
REPACK (CONCURRENTLY, VERBOSE, ANALYZE) public.orders USING INDEX pk_orders;
SELECT * FROM pg_stat_progress_repack;

-- 7b. pg_plan_advice / pg_stash_advice 與 EXPLAIN (PLAN_ADVICE)
-- 需先於 shared_preload_libraries 載入對應延伸模組
EXPLAIN (PLAN_ADVICE)
SELECT order_id, order_no, total_amount
FROM public.orders
WHERE customer_id = 1;

-- 7c. 並行 Autovacuum 與評分檢視表
SHOW autovacuum_max_parallel_workers;
SELECT * FROM pg_stat_autovacuum_scores LIMIT 10;

-- 7d. 邏輯複製免重啟啟用與原生序列複製
SHOW effective_wal_level;
-- CREATE PUBLICATION pub_all_seq FOR ALL SEQUENCES;
-- ALTER SUBSCRIPTION sub_example REFRESH SEQUENCES;

-- 7e. 實體備機 WAIT 指令（於備機執行，實現 read-your-writes 一致性）
-- WAIT FOR LSN '0/1A84F20' WITH (MODE 'standby_replay', TIMEOUT '5s');

-- 7f. 視窗函數 IGNORE NULLS
SELECT
    order_id,
    coupon_code,
    last_value(coupon_code) IGNORE NULLS OVER (ORDER BY order_id) AS last_non_null_coupon
FROM public.orders
ORDER BY order_id
LIMIT 25;

-- 7g. COPY 原生 JSON 輸出
COPY (
    SELECT order_id, order_no, total_amount
    FROM public.orders
    ORDER BY order_id
    LIMIT 5
) TO STDOUT (FORMAT JSON, FORCE_ARRAY TRUE);

-- 7h. 新增可觀測性檢視表
SELECT * FROM pg_stat_lock;
SELECT * FROM pg_stat_recovery;
*/
```
