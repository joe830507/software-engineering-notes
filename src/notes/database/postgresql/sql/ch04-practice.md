[回總覽](#/database/postgresql/overview) | 對應頁面：[第 4 章：索引策略與查詢效能調校](#/database/postgresql/chapters/04-indexing-and-tuning)

# `ch04_practice.sql` — 第 4 章練習腳本：索引策略與查詢效能調校

> [下載原始 `ch04_practice.sql` 檔案](postgresql/sql/ch04_practice.sql)

```sql
-- =============================================================================
-- 第 4 章練習腳本：索引策略與查詢效能調校（告別慢查詢）
-- 檔案：docs/sql/ch04_practice.sql
-- 前置條件：請先執行 00_sample_schema.sql 與 01_sample_data.sql
-- 相容版本：PostgreSQL 13–19（PG 19+ 專屬語法僅放在註解範例中）
-- 設計原則：
--   1. 共用資料表（public.orders 等）的實驗索引統一包在 BEGIN ... ROLLBACK，
--      或於檔案尾端提供註解清理指令，確保執行後不會污染共用 Schema。
--   2. 另提供「20 萬筆暫存表 orders_bench」選用實驗，讓你能明顯觀察
--      Seq Scan 與 Index Scan / Partial Index 在 Buffers 與耗時上的差距。
--   3. 提醒：實務上建立大型正式表索引應改用 CREATE INDEX CONCURRENTLY，
--      但 CONCURRENTLY 無法放在 BEGIN ... COMMIT 交易區塊內執行！
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. 檢視目前 public.orders 既有的索引（應僅有 PK 與 UNIQUE 共 2 個）
-- -----------------------------------------------------------------------------
SELECT
    indexname,
    indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename = 'orders'
ORDER BY indexname;

-- -----------------------------------------------------------------------------
-- 2. 複合索引、部分索引、運算式索引與 GIN 索引實驗（安全復原區）
--    註：若想將索引保留下來手動練習，可移除 BEGIN / ROLLBACK，
--        並於練習完成後執行檔尾「清理區」的 DROP INDEX 指令。
-- -----------------------------------------------------------------------------
BEGIN;

-- (2a) 複合索引：等值欄位 (customer_id) 在前，範圍/排序欄位 (ordered_at DESC) 在後
CREATE INDEX idx_orders_customer_ordered_at
    ON public.orders (customer_id, ordered_at DESC);

-- (2b) 覆蓋索引範例（INCLUDE 欄位不參與排序鍵，但可支援 Index Only Scan）
CREATE INDEX idx_orders_customer_ordered_cover
    ON public.orders (customer_id, ordered_at DESC)
    INCLUDE (status, total_amount);

-- (2c) 部分索引：只索引 status = 'pending'（50 / 1,000 筆，體積大幅縮小）
CREATE INDEX idx_orders_pending_ordered_at
    ON public.orders (ordered_at DESC, order_id DESC)
    WHERE status = 'pending';

-- (2d) 運算式索引：支援不分大小寫的 Email 查詢
CREATE INDEX idx_customers_lower_email
    ON public.customers (LOWER(email));

-- (2e) Keyset 分頁支援索引
CREATE INDEX idx_orders_ordered_at_order_id
    ON public.orders (ordered_at DESC, order_id DESC);

-- (2f) GIN 索引：陣列與 JSONB 包含查詢
CREATE INDEX idx_products_tags_gin
    ON public.products USING GIN (tags);

CREATE INDEX idx_event_logs_payload_gin
    ON public.event_logs USING GIN (payload);

-- 僅需要 @> 包含查詢時，亦可改用體積更小的 jsonb_path_ops：
-- CREATE INDEX idx_event_logs_payload_path_gin
--     ON public.event_logs USING GIN (payload jsonb_path_ops);

-- 更新統計資訊（讓 planner 反映最新狀態）
ANALYZE public.orders;
ANALYZE public.customers;
ANALYZE public.products;
ANALYZE public.event_logs;

-- 驗證：查詢 customer_id = 1 在 2026 年最新 5 筆訂單（總符合筆數 14 筆）
EXPLAIN (ANALYZE, BUFFERS)
SELECT order_id, order_no, status, total_amount, ordered_at
FROM public.orders
WHERE customer_id = 1
  AND ordered_at >= TIMESTAMPTZ '2026-01-01 00:00:00+08'
ORDER BY ordered_at DESC
LIMIT 5;

-- 驗證：部分索引查詢待處理訂單前 5 筆（order_id: 620, 40, 660, 80, 700）
EXPLAIN (ANALYZE, BUFFERS)
SELECT order_id, order_no, customer_id, ordered_at
FROM public.orders
WHERE status = 'pending'
ORDER BY ordered_at DESC, order_id DESC
LIMIT 5;

-- 驗證：運算式索引查詢不分大小寫 Email
EXPLAIN (ANALYZE, BUFFERS)
SELECT customer_id, full_name, email
FROM public.customers
WHERE LOWER(email) = 'member001@example.tw';

-- 驗證：GIN 索引查詢包含「無線」標籤的商品（預期 8 筆）
EXPLAIN (ANALYZE, BUFFERS)
SELECT product_id, sku, product_name, tags
FROM public.products
WHERE tags @> ARRAY['無線']
ORDER BY product_id;

-- 驗證：GIN 索引查詢 JSONB error_code = 'TIMEOUT' 的事件（預期 11 筆）
EXPLAIN (ANALYZE, BUFFERS)
SELECT event_id, event_type, severity, payload
FROM public.event_logs
WHERE payload @> '{"error_code": "TIMEOUT"}'::JSONB
ORDER BY event_id;

-- 驗證：Keyset 分頁第 1 頁與第 2 頁
SELECT order_id, order_no, total_amount, ordered_at
FROM public.orders
ORDER BY ordered_at DESC, order_id DESC
LIMIT 5;

SELECT order_id, order_no, total_amount, ordered_at
FROM public.orders
WHERE (ordered_at, order_id) < (TIMESTAMPTZ '2026-12-19 00:35:00+08', 455)
ORDER BY ordered_at DESC, order_id DESC
LIMIT 5;

-- 安全回復：移除本次交易建立的所有測試索引，維持共用表乾淨
ROLLBACK;

-- -----------------------------------------------------------------------------
-- 3. 索引失效陷阱對照（半開區間 vs 欄位包函數）
-- -----------------------------------------------------------------------------
-- 寫法 A（不佳）：欄位包進 TO_CHAR，導致一般 B-Tree 索引無法命中
EXPLAIN (ANALYZE, BUFFERS)
SELECT COUNT(*)
FROM public.orders
WHERE TO_CHAR(ordered_at AT TIME ZONE 'Asia/Taipei', 'YYYY-MM-DD') = '2026-03-01';

-- 寫法 B（推薦）：保留欄位原貌，使用半開區間（預期 2 筆：訂單 2 與訂單 3）
EXPLAIN (ANALYZE, BUFFERS)
SELECT COUNT(*)
FROM public.orders
WHERE ordered_at >= TIMESTAMPTZ '2026-03-01 00:00:00+08'
  AND ordered_at <  TIMESTAMPTZ '2026-03-02 00:00:00+08';

-- 寫法 C（不佳）：將 BIGINT 欄位強制轉成 TEXT 比較，導致索引（如複合索引 idx_orders_customer_ordered_at）失效
EXPLAIN (ANALYZE, BUFFERS)
SELECT order_id, order_no
FROM public.orders
WHERE customer_id::TEXT = '1';

-- -----------------------------------------------------------------------------
-- 4. 修改類查詢安全執行 EXPLAIN ANALYZE（務必包在 BEGIN ... ROLLBACK）
-- -----------------------------------------------------------------------------
BEGIN;

EXPLAIN (ANALYZE, BUFFERS)
UPDATE public.orders
SET status = 'cancelled'
WHERE status = 'pending'
  AND ordered_at < TIMESTAMPTZ '2025-08-01 00:00:00+08';

ROLLBACK;

-- -----------------------------------------------------------------------------
-- 5. 選用大量資料暫存表實驗（20 萬筆 orders_bench）
--    說明：1,000 筆的 orders 在磁碟只有數十頁，最佳化器常合理選擇 Seq Scan。
--          透過以下 TEMP TABLE（僅存在當前連線，斷線自動消失）可親眼比較
--          Seq Scan vs Index Scan / Partial Index / Keyset vs OFFSET 的巨大差異！
--    提醒：在瀏覽器 Playground 等資源受限環境執行前，可把 200000 改小為 50000。
-- -----------------------------------------------------------------------------
DROP TABLE IF EXISTS pg_temp.orders_bench;

CREATE TEMP TABLE orders_bench AS
SELECT
    g AS order_id,
    'BENCH-' || LPAD(g::TEXT, 7, '0') AS order_no,
    1 + ((g - 1) % 100) AS customer_id,
    CASE
        WHEN g % 20 = 0 THEN 'pending'
        WHEN g % 8  = 0 THEN 'cancelled'
        ELSE 'completed'
    END AS status,
    ROUND((200 + ((g * 37) % 15000))::NUMERIC, 2) AS total_amount,
    TIMESTAMPTZ '2025-01-01 00:00:00+08'
        + ((g * 17) % 730) * INTERVAL '1 day'
        + ((g * 31) % 1440) * INTERVAL '1 minute' AS ordered_at
FROM generate_series(1, 200000) AS g;

ANALYZE orders_bench;

-- [建索引前] 查特定會員 2026 年最新 10 筆（觀察 Seq Scan + Rows Removed by Filter）
EXPLAIN (ANALYZE, BUFFERS)
SELECT order_id, order_no, status, total_amount
FROM orders_bench
WHERE customer_id = 1
  AND ordered_at >= TIMESTAMPTZ '2026-01-01 00:00:00+08'
ORDER BY ordered_at DESC
LIMIT 10;

-- 建立複合索引與部分索引
CREATE INDEX idx_orders_bench_customer_ordered
    ON orders_bench (customer_id, ordered_at DESC);

CREATE INDEX idx_orders_bench_pending_ordered
    ON orders_bench (ordered_at DESC, order_id DESC)
    WHERE status = 'pending';

CREATE INDEX idx_orders_bench_ordered_id
    ON orders_bench (ordered_at DESC, order_id DESC);

ANALYZE orders_bench;

-- [建索引後] 同一個查詢（觀察 Index Scan、Buffers 大幅下降、Sort 消失）
EXPLAIN (ANALYZE, BUFFERS)
SELECT order_id, order_no, status, total_amount
FROM orders_bench
WHERE customer_id = 1
  AND ordered_at >= TIMESTAMPTZ '2026-01-01 00:00:00+08'
ORDER BY ordered_at DESC
LIMIT 10;

-- 比較 Index Only Scan（若加上覆蓋欄位並先執行 VACUUM）
VACUUM orders_bench;

-- [OFFSET 分頁 vs Keyset 分頁] 深分頁對照
EXPLAIN (ANALYZE, BUFFERS)
SELECT order_id, order_no, total_amount, ordered_at
FROM orders_bench
ORDER BY ordered_at DESC, order_id DESC
LIMIT 20 OFFSET 150000;

EXPLAIN (ANALYZE, BUFFERS)
SELECT order_id, order_no, total_amount, ordered_at
FROM orders_bench
WHERE (ordered_at, order_id) < (TIMESTAMPTZ '2025-07-01 00:00:00+08', 100000)
ORDER BY ordered_at DESC, order_id DESC
LIMIT 20;

-- [觀察部分索引大小 vs 全欄位索引大小]
SELECT
    indexname,
    pg_size_pretty(pg_relation_size((quote_ident(schemaname) || '.' || quote_ident(indexname))::regclass)) AS index_size
FROM pg_indexes
WHERE tablename = 'orders_bench'
ORDER BY indexname;

-- 清理暫存表（即使不手動刪除，連線結束時也會自動回收）
DROP TABLE IF EXISTS pg_temp.orders_bench;

-- -----------------------------------------------------------------------------
-- 6. JOIN 執行計畫觀察（Hash Join + HashAggregate）
-- -----------------------------------------------------------------------------
EXPLAIN (ANALYZE, BUFFERS)
SELECT c.full_name, COUNT(*) AS order_count, SUM(o.total_amount) AS total_spent
FROM public.orders AS o
INNER JOIN public.customers AS c ON c.customer_id = o.customer_id
WHERE o.status = 'completed'
GROUP BY c.customer_id, c.full_name
ORDER BY total_spent DESC
LIMIT 5;

-- -----------------------------------------------------------------------------
-- 7. 檢核練習解答區（對應 04-indexing-and-tuning.md）
-- -----------------------------------------------------------------------------
-- 練習 1：半開區間改寫（預期 2 筆）
SELECT COUNT(*)
FROM public.orders
WHERE ordered_at >= TIMESTAMPTZ '2026-03-01 00:00:00+08'
  AND ordered_at <  TIMESTAMPTZ '2026-03-02 00:00:00+08';

-- 練習 3：待處理訂單 Keyset 分頁第 2 頁（第 1 頁最後一筆為 order_id = 660）
SELECT order_id, order_no, customer_id, total_amount, ordered_at
FROM public.orders
WHERE status = 'pending'
  AND (ordered_at, order_id) < (TIMESTAMPTZ '2026-11-24 07:00:00+08', 660)
ORDER BY ordered_at DESC, order_id DESC
LIMIT 3;

-- -----------------------------------------------------------------------------
-- 8. PG 19+ 專屬功能註解範例（PG 13–18 請勿取消註解執行）
-- -----------------------------------------------------------------------------
-- PostgreSQL 19 新增 EXPLAIN (PLAN_ADVICE)（搭配 pg_plan_advice 延伸套件）：
-- EXPLAIN (PLAN_ADVICE)
-- SELECT order_id, total_amount
-- FROM public.orders
-- WHERE customer_id = 1;

-- -----------------------------------------------------------------------------
-- 9. 實務大型正式表建立索引提醒與手動清理指令（註解保留）
-- -----------------------------------------------------------------------------
-- 正式環境建索引（不可放在 BEGIN ... COMMIT 內，避免鎖住寫入）：
-- CREATE INDEX CONCURRENTLY idx_orders_customer_ordered_at
--     ON public.orders (customer_id, ordered_at DESC);
--
-- 若你曾移除第 2 段的 BEGIN / ROLLBACK，可用以下指令清除實驗索引：
-- DROP INDEX IF EXISTS public.idx_orders_customer_ordered_at;
-- DROP INDEX IF EXISTS public.idx_orders_customer_ordered_cover;
-- DROP INDEX IF EXISTS public.idx_orders_pending_ordered_at;
-- DROP INDEX IF EXISTS public.idx_customers_lower_email;
-- DROP INDEX IF EXISTS public.idx_orders_ordered_at_order_id;
-- DROP INDEX IF EXISTS public.idx_products_tags_gin;
-- DROP INDEX IF EXISTS public.idx_event_logs_payload_gin;
-- DROP INDEX IF EXISTS public.idx_orders_order_no_prefix;
```
