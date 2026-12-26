[回總覽](#/database/postgresql/overview) | 對應頁面：[第 1 章：基礎語法與核心型別](#/database/postgresql/chapters/01-basics-and-types)

# `ch01_practice.sql` — 第 1 章練習腳本：基礎語法與核心型別

> [下載原始 `ch01_practice.sql` 檔案](postgresql/sql/ch01_practice.sql)

```sql
-- =============================================================================
-- 第 1 章練習腳本：基礎語法與核心型別（建立正確習慣）
-- 檔案：docs/sql/ch01_practice.sql
-- 對應章節：docs/chapters/01-basics-and-types.md
-- 前置條件：請先依序執行 00_sample_schema.sql 與 01_sample_data.sql
-- 相容版本：PostgreSQL 13–19
-- 說明：所有資料異動與建表示範皆以 BEGIN; ... ROLLBACK; 包裹，執行後資料集維持原狀。
--       提醒：PostgreSQL 的 Identity 序列計數器不受 ROLLBACK 回復影響，跳號屬正常現象。
-- =============================================================================

-- 統一連線顯示時區為台灣時間
SET TimeZone = 'Asia/Taipei';

-- -----------------------------------------------------------------------------
-- 1.1 資料型別檢視與 PG 18+ 新語法註解參考
-- -----------------------------------------------------------------------------
SELECT
    table_name,
    column_name,
    data_type,
    is_nullable,
    is_identity,
    is_generated
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name IN ('customers', 'order_items')
  AND column_name IN (
      'customer_id', 'customer_uuid', 'email',
      'registered_at', 'line_total'
  )
ORDER BY table_name, ordinal_position;

-- 觀察 TIMESTAMPTZ 的時區顯示與 pg_typeof() 型別確認
SELECT
    order_id,
    ordered_at                    AS taipei_display,
    ordered_at AT TIME ZONE 'UTC' AS utc_wall_clock,
    pg_typeof(ordered_at)         AS col_type,
    pg_typeof(total_amount)       AS money_type
FROM public.orders
WHERE order_id = 1;

-- PostgreSQL 18+ 新特性參考（僅供 PG 18+ 使用，在此保持註解以相容 PG 13–17）：
-- SELECT uuidv7();
--
-- CREATE TABLE public.demo_pg18_items (
--     item_id    UUID           PRIMARY KEY DEFAULT uuidv7(),
--     unit_price NUMERIC(12, 2) NOT NULL CHECK (unit_price >= 0),
--     qty        INTEGER        NOT NULL CHECK (qty > 0),
--     -- PG 18+ 省略 VIRTUAL/STORED 時預設為 VIRTUAL
--     line_total NUMERIC(12, 2) GENERATED ALWAYS AS (unit_price * qty) VIRTUAL
-- );

-- -----------------------------------------------------------------------------
-- 1.2 基礎查詢、排序與半開區間（訂單 1–3 午夜邊界實證）
-- -----------------------------------------------------------------------------
-- 低庫存上架商品
SELECT
    product_id,
    sku,
    product_name,
    unit_price,
    stock_qty
FROM public.products
WHERE is_active = TRUE
  AND stock_qty < 30
ORDER BY stock_qty ASC, product_id ASC;

-- 單價最高前 5 項上架商品
SELECT
    product_id,
    sku,
    product_name,
    unit_price
FROM public.products
WHERE is_active = TRUE
ORDER BY unit_price DESC, product_id ASC
LIMIT 5 OFFSET 0;

-- 檢查訂單 1–3 的午夜邊界時間戳記
SELECT
    order_id,
    order_no,
    status,
    total_amount,
    ordered_at
FROM public.orders
WHERE order_id IN (1, 2, 3)
ORDER BY order_id;

-- 對比 BETWEEN 誤差 vs 半開區間 >= AND <（統計 2026 年 2 月整月訂單）
SELECT
    'bad_between_235959' AS query_case,
    COUNT(*)             AS order_count,
    SUM(total_amount)    AS total_revenue
FROM public.orders
WHERE ordered_at BETWEEN TIMESTAMPTZ '2026-02-01 00:00:00+08'
                     AND TIMESTAMPTZ '2026-02-28 23:59:59+08'
UNION ALL
SELECT
    'bad_between_0301',
    COUNT(*),
    SUM(total_amount)
FROM public.orders
WHERE ordered_at BETWEEN TIMESTAMPTZ '2026-02-01 00:00:00+08'
                     AND TIMESTAMPTZ '2026-03-01 00:00:00+08'
UNION ALL
SELECT
    'good_half_open',
    COUNT(*),
    SUM(total_amount)
FROM public.orders
WHERE ordered_at >= TIMESTAMPTZ '2026-02-01 00:00:00+08'
  AND ordered_at <  TIMESTAMPTZ '2026-03-01 00:00:00+08';

-- -----------------------------------------------------------------------------
-- 1.2 資料異動演練：INSERT / UPDATE / DELETE 與 RETURNING（交易保護）
-- -----------------------------------------------------------------------------
BEGIN;

INSERT INTO public.products (
    sku, product_name, category_id, unit_price, cost_price, stock_qty, tags, attributes
)
VALUES (
    'SKU-DEMO-001',
    '試作陶瓷馬克杯',
    6,
    580.00,
    240.00,
    30,
    ARRAY['試作', '廚房'],
    '{"capacity_ml": 350, "dishwasher_safe": true}'::JSONB
)
RETURNING product_id, sku, product_name, unit_price, created_at;

UPDATE public.products
SET unit_price = 850.00
WHERE sku = 'SKU-CF-002'
RETURNING product_id, sku, product_name, unit_price;

DELETE FROM public.products
WHERE sku = 'SKU-DEMO-001'
RETURNING product_id, sku, product_name;

ROLLBACK;

-- -----------------------------------------------------------------------------
-- 實作檢核練習解答
-- -----------------------------------------------------------------------------
-- 練習 1-1：空值判斷與 OR 條件
SELECT customer_id, full_name, email
FROM public.customers
WHERE phone IS NULL
ORDER BY customer_id;

SELECT product_id, sku, product_name, category_id, is_active
FROM public.products
WHERE category_id IS NULL
   OR is_active = FALSE
ORDER BY product_id;

-- 練習 1-2：複合條件與括號
SELECT customer_id, full_name, city, tier
FROM public.customers
WHERE tier = 'gold'
  AND city IN ('台北市', '新北市')
ORDER BY customer_id;

-- 練習 1-3：排序與第二頁分頁（第 6–10 名）
SELECT product_id, sku, product_name, unit_price
FROM public.products
WHERE is_active = TRUE
ORDER BY unit_price DESC, product_id ASC
LIMIT 5 OFFSET 5;

-- 練習 1-4：跨午夜邊界訂單（2026-02-28 台灣時間整日）
SELECT order_id, order_no, total_amount, ordered_at
FROM public.orders
WHERE ordered_at >= TIMESTAMPTZ '2026-02-28 00:00:00+08'
  AND ordered_at <  TIMESTAMPTZ '2026-03-01 00:00:00+08'
ORDER BY ordered_at ASC, order_id ASC;

-- 練習 1-5：最高金額的已付款訂單前 3 筆
SELECT order_id, order_no, status, total_amount, ordered_at
FROM public.orders
WHERE status = 'paid'
  AND total_amount >= 30000
ORDER BY total_amount DESC, order_id ASC
LIMIT 3;

-- 練習 1-6：交易內完成 INSERT -> UPDATE -> DELETE + RETURNING
BEGIN;

INSERT INTO public.customers (email, full_name, city)
VALUES ('learner.pg@example.tw', '王小新', '台中市')
RETURNING customer_id, customer_uuid, tier;

UPDATE public.customers
SET tier = 'silver'
WHERE email = 'learner.pg@example.tw'
RETURNING customer_id, email, tier;

DELETE FROM public.customers
WHERE email = 'learner.pg@example.tw'
RETURNING customer_id, email;

ROLLBACK;
```
