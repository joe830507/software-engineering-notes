[回總覽](#/database/postgresql/overview) | 對應頁面：[第 2 章：實戰查詢與報表分析](#/database/postgresql/chapters/02-query-and-analytics)

# `ch02_practice.sql` — 第 2 章練習腳本：實戰查詢與報表分析

> [下載原始 `ch02_practice.sql` 檔案](postgresql/sql/ch02_practice.sql)

```sql
-- =============================================================================
-- 第 2 章：實戰查詢與報表分析 — 練習與範例腳本
-- 檔案：docs/sql/ch02_practice.sql
-- 前置條件：請先執行 docs/sql/00_sample_schema.sql 與 docs/sql/01_sample_data.sql
-- 適用版本：PostgreSQL 13–19（PG 19+ 專屬語法僅放在註解內）
-- 說明：本腳本全部為唯讀 SELECT / WITH 查詢，不會異動資料，可重複安全執行。
-- =============================================================================

-- =============================================================================
-- 2.1 多表關聯（Join）與子查詢
-- =============================================================================

-- 2.1.1 FULL OUTER JOIN：同時找出「無員工的部門 6」與「無部門的員工 16」
SELECT
    d.department_id,
    d.department_name,
    e.employee_id,
    e.full_name,
    e.job_title
FROM public.departments AS d
FULL OUTER JOIN public.employees AS e
    ON e.department_id = d.department_id
ORDER BY d.department_id NULLS LAST, e.employee_id NULLS LAST;

-- 2.1.2a LEFT JOIN 反關聯：從未下單的會員（預期 5 筆：56–60）
SELECT
    c.customer_id,
    c.full_name,
    c.email,
    c.city
FROM public.customers AS c
LEFT JOIN public.orders AS o
    ON o.customer_id = c.customer_id
WHERE o.order_id IS NULL
ORDER BY c.customer_id;

-- 2.1.2b LEFT JOIN 反關聯：從未售出的商品（預期 3 筆：34–36）
SELECT
    p.product_id,
    p.sku,
    p.product_name,
    p.is_active
FROM public.products AS p
LEFT JOIN public.order_items AS oi
    ON oi.product_id = p.product_id
WHERE oi.order_item_id IS NULL
ORDER BY p.product_id;

-- 2.1.3 EXISTS vs IN：至少有 1 筆已完成訂單的會員（預期 55 筆）
SELECT c.customer_id, c.full_name, c.tier
FROM public.customers AS c
WHERE EXISTS (
    SELECT 1
    FROM public.orders AS o
    WHERE o.customer_id = c.customer_id
      AND o.status = 'completed'
)
ORDER BY c.customer_id;

SELECT c.customer_id, c.full_name, c.tier
FROM public.customers AS c
WHERE c.customer_id IN (
    SELECT o.customer_id
    FROM public.orders AS o
    WHERE o.status = 'completed'
)
ORDER BY c.customer_id;

-- 2.1.4a NULL 陷阱：NOT IN 遇上 customers.referred_by 含 NULL -> 錯誤回傳 0 筆
SELECT COUNT(*) AS wrong_non_referrer_count
FROM public.customers AS c
WHERE c.customer_id NOT IN (
    SELECT r.referred_by
    FROM public.customers AS r
);

-- 2.1.4b 正確寫法：NOT EXISTS（預期 50 筆）
SELECT COUNT(*) AS safe_non_referrer_count
FROM public.customers AS c
WHERE NOT EXISTS (
    SELECT 1
    FROM public.customers AS r
    WHERE r.referred_by = c.customer_id
);

-- 2.1.4c 第二實證：orders.coupon_code 含 NULL（預期 0 / 91 / 91）
SELECT
    (SELECT COUNT(*)
     FROM public.orders AS o
     WHERE o.coupon_code IS NOT NULL
       AND o.coupon_code NOT IN (
           SELECT o2.coupon_code FROM public.orders AS o2 WHERE o2.order_id <= 11
       )) AS not_in_with_null,
    (SELECT COUNT(*)
     FROM public.orders AS o
     WHERE o.coupon_code IS NOT NULL
       AND NOT EXISTS (
           SELECT 1
           FROM public.orders AS o2
           WHERE o2.order_id <= 11
             AND o2.coupon_code = o.coupon_code
       )) AS not_exists_safe,
    (SELECT COUNT(*)
     FROM public.orders AS o
     WHERE o.coupon_code IS NOT NULL
       AND o.coupon_code NOT IN (
           SELECT o2.coupon_code
           FROM public.orders AS o2
           WHERE o2.order_id <= 11
             AND o2.coupon_code IS NOT NULL
       )) AS not_in_filtered;

-- 2.1.5 UNION ALL vs UNION 筆數比較（預期 16 vs 10）
SELECT
    (SELECT COUNT(*) FROM (
        SELECT customer_id FROM public.customers WHERE tier = 'platinum'
        UNION ALL
        SELECT DISTINCT referred_by FROM public.customers WHERE referred_by IS NOT NULL
    ) AS u_all) AS union_all_count,
    (SELECT COUNT(*) FROM (
        SELECT customer_id FROM public.customers WHERE tier = 'platinum'
        UNION
        SELECT DISTINCT referred_by FROM public.customers WHERE referred_by IS NOT NULL
    ) AS u_distinct) AS union_count;

-- =============================================================================
-- 2.2 聚合運算、日期與字串處理
-- =============================================================================

-- 2.2.1 GROUP BY + HAVING：有效訂單數 >= 105 筆的城市（預期 5 筆）
SELECT
    c.city,
    COUNT(*) AS valid_order_count,
    SUM(o.total_amount) AS valid_revenue
FROM public.orders AS o
INNER JOIN public.customers AS c
    ON c.customer_id = o.customer_id
WHERE o.status IN ('paid', 'shipped', 'completed')
GROUP BY c.city
HAVING COUNT(*) >= 105
ORDER BY valid_revenue DESC;

-- 2.2.2 FILTER (WHERE ...) + DATE_TRUNC（台北時區每月營收報表，預期 18 個月）
SELECT
    TO_CHAR(DATE_TRUNC('month', o.ordered_at AT TIME ZONE 'Asia/Taipei'), 'YYYY-MM') AS ym,
    COUNT(*) AS total_orders,
    COUNT(*) FILTER (WHERE o.status = 'completed') AS completed_orders,
    COUNT(*) FILTER (WHERE o.status = 'cancelled') AS cancelled_orders,
    COUNT(*) FILTER (WHERE o.status = 'pending')   AS pending_orders,
    COUNT(*) FILTER (WHERE o.coupon_code IS NOT NULL) AS coupon_orders,
    SUM(o.total_amount) FILTER (WHERE o.status IN ('paid', 'shipped', 'completed')) AS valid_revenue,
    ROUND(AVG(EXTRACT(EPOCH FROM (o.paid_at - o.ordered_at)) / 60.0)::NUMERIC, 1) AS avg_paid_minutes
FROM public.orders AS o
GROUP BY DATE_TRUNC('month', o.ordered_at AT TIME ZONE 'Asia/Taipei')
ORDER BY ym;

-- 2.2.3a 時區陷阱：Asia/Taipei (54 / 864600.00) vs UTC (55 / 877150.00)
SELECT
    'Asia/Taipei' AS tz_mode,
    COUNT(*) AS feb_orders,
    SUM(o.total_amount) FILTER (WHERE o.status IN ('paid', 'shipped', 'completed')) AS feb_valid_revenue
FROM public.orders AS o
WHERE DATE_TRUNC('month', o.ordered_at AT TIME ZONE 'Asia/Taipei') = TIMESTAMP '2026-02-01 00:00:00'
UNION ALL
SELECT
    'UTC' AS tz_mode,
    COUNT(*) AS feb_orders,
    SUM(o.total_amount) FILTER (WHERE o.status IN ('paid', 'shipped', 'completed')) AS feb_valid_revenue
FROM public.orders AS o
WHERE DATE_TRUNC('month', o.ordered_at AT TIME ZONE 'UTC') = TIMESTAMP '2026-02-01 00:00:00';

-- 2.2.3b BETWEEN vs 半開區間（預期 53 / 55 / 54）
SELECT
    COUNT(*) FILTER (
        WHERE o.ordered_at BETWEEN TIMESTAMPTZ '2026-02-01 00:00:00+08'
                               AND TIMESTAMPTZ '2026-02-28 23:59:59+08'
    ) AS between_235959_missed_ms,
    COUNT(*) FILTER (
        WHERE o.ordered_at BETWEEN TIMESTAMPTZ '2026-02-01 00:00:00+08'
                               AND TIMESTAMPTZ '2026-03-01 00:00:00+08'
    ) AS between_mar01_overcounted,
    COUNT(*) FILTER (
        WHERE o.ordered_at >= TIMESTAMPTZ '2026-02-01 00:00:00+08'
          AND o.ordered_at <  TIMESTAMPTZ '2026-03-01 00:00:00+08'
    ) AS half_open_exact
FROM public.orders AS o;

-- 2.2.4 時間相減（訂單 1–3 付款耗時）
SELECT
    o.order_id,
    o.order_no,
    o.ordered_at AT TIME ZONE 'Asia/Taipei' AS ordered_tpe,
    o.paid_at AT TIME ZONE 'Asia/Taipei'    AS paid_tpe,
    o.paid_at - o.ordered_at                AS payment_latency
FROM public.orders AS o
WHERE o.order_id IN (1, 2, 3)
ORDER BY o.order_id;

-- 2.2.5 字串清理與格式轉換（customers.phone 與 customers.raw_note）
SELECT
    c.customer_id,
    c.full_name,
    COALESCE(
        REGEXP_REPLACE(TRIM(c.phone), '[^0-9]', '', 'g'),
        '(未填寫)'
    ) AS clean_phone,
    COALESCE(
        LOWER(REGEXP_REPLACE(TRIM(c.raw_note), '\s+', ' ', 'g')),
        '(無備註)'
    ) AS clean_note_lower,
    UPPER(c.tier) AS tier_upper,
    TO_CHAR(c.registered_at AT TIME ZONE 'Asia/Taipei', 'YYYY-MM-DD') AS registered_date
FROM public.customers AS c
WHERE c.customer_id IN (1, 3, 4, 5, 6, 10)
ORDER BY c.customer_id;

-- =============================================================================
-- 2.3 進階 SQL：CTE、視窗函數與遞迴查詢
-- =============================================================================

-- 2.3.1 ROW_NUMBER / RANK / DENSE_RANK（unit_price = 2890.00 同分實例）
WITH ranked_products AS (
    SELECT
        p.sku,
        p.product_name,
        p.unit_price,
        ROW_NUMBER() OVER (ORDER BY p.unit_price DESC, p.product_id ASC) AS rn,
        RANK()       OVER (ORDER BY p.unit_price DESC) AS rk,
        DENSE_RANK() OVER (ORDER BY p.unit_price DESC) AS drk
    FROM public.products AS p
)
SELECT *
FROM ranked_products
WHERE rn BETWEEN 13 AND 17
ORDER BY rn;

-- 2.3.2a 每月營收：LAG / LEAD / 月增率 / 累計總和
WITH monthly_rev AS (
    SELECT
        DATE_TRUNC('month', o.ordered_at AT TIME ZONE 'Asia/Taipei')::DATE AS month_start,
        SUM(o.total_amount) AS revenue
    FROM public.orders AS o
    WHERE o.status IN ('paid', 'shipped', 'completed')
    GROUP BY 1
)
SELECT
    TO_CHAR(month_start, 'YYYY-MM') AS ym,
    revenue,
    LAG(revenue)  OVER (ORDER BY month_start) AS prev_rev,
    LEAD(revenue) OVER (ORDER BY month_start) AS next_rev,
    revenue - LAG(revenue) OVER (ORDER BY month_start) AS mom_diff,
    ROUND(
        100.0 * (revenue - LAG(revenue) OVER (ORDER BY month_start))
        / NULLIF(LAG(revenue) OVER (ORDER BY month_start), 0),
        2
    ) AS mom_pct,
    SUM(revenue) OVER (
        ORDER BY month_start
        ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
    ) AS running_revenue
FROM monthly_rev
ORDER BY month_start;

-- 2.3.2b 相容 PG 13–19 的「前一個非 NULL 優惠券」寫法（Count-Group Trick）
-- 註：PostgreSQL 19+ 可直接改寫為：
--   SELECT order_id, coupon_code,
--          LAG(coupon_code) IGNORE NULLS OVER (ORDER BY order_id) AS prev_non_null_coupon
--   FROM public.orders
--   WHERE order_id BETWEEN 11 AND 24
--   ORDER BY order_id;
WITH grouped AS (
    SELECT
        order_id,
        coupon_code,
        COUNT(coupon_code) OVER (
            ORDER BY order_id
            ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
        ) AS grp
    FROM public.orders
    WHERE order_id BETWEEN 11 AND 24
),
filled AS (
    SELECT
        order_id,
        coupon_code,
        MAX(coupon_code) OVER (PARTITION BY grp) AS latest_coupon_incl_self
    FROM grouped
)
SELECT
    order_id,
    coupon_code,
    LAG(latest_coupon_incl_self) OVER (ORDER BY order_id) AS prev_non_null_coupon
FROM filled
ORDER BY order_id;

-- 2.3.3a 遞迴 CTE：4 層商品分類樹（含防循環保護，預期 14 筆）
WITH RECURSIVE category_tree AS (
    SELECT
        c.category_id,
        c.category_name,
        c.parent_id,
        c.sort_order,
        c.is_active,
        1 AS depth,
        c.category_name::TEXT AS breadcrumb,
        ARRAY[c.category_id] AS path_ids,
        ARRAY[c.sort_order, c.category_id::INTEGER] AS sort_path
    FROM public.categories AS c
    WHERE c.parent_id IS NULL

    UNION ALL

    SELECT
        c.category_id,
        c.category_name,
        c.parent_id,
        c.sort_order,
        c.is_active,
        t.depth + 1,
        t.breadcrumb || ' > ' || c.category_name,
        t.path_ids || c.category_id,
        t.sort_path || ARRAY[c.sort_order, c.category_id::INTEGER]
    FROM public.categories AS c
    INNER JOIN category_tree AS t
        ON c.parent_id = t.category_id
    WHERE NOT (c.category_id = ANY(t.path_ids))
      AND t.depth < 10
)
SELECT
    category_id,
    depth,
    is_active,
    REPEAT('  ', depth - 1) || category_name AS indented_name,
    breadcrumb
FROM category_tree
ORDER BY sort_path;

-- 2.3.3b 遞迴 CTE：4 層組織架構樹（保留無部門的員工 16，預期 16 筆）
WITH RECURSIVE org_tree AS (
    SELECT
        e.employee_id,
        e.full_name,
        e.job_title,
        e.department_id,
        1 AS depth,
        e.full_name::TEXT AS reporting_path,
        ARRAY[e.employee_id] AS path_ids
    FROM public.employees AS e
    WHERE e.manager_id IS NULL

    UNION ALL

    SELECT
        e.employee_id,
        e.full_name,
        e.job_title,
        e.department_id,
        t.depth + 1,
        t.reporting_path || ' -> ' || e.full_name,
        t.path_ids || e.employee_id
    FROM public.employees AS e
    INNER JOIN org_tree AS t
        ON e.manager_id = t.employee_id
    WHERE NOT (e.employee_id = ANY(t.path_ids))
      AND t.depth < 10
)
SELECT
    ot.employee_id,
    ot.depth,
    COALESCE(d.department_name, '(未指派部門)') AS department_name,
    ot.job_title,
    ot.reporting_path
FROM org_tree AS ot
LEFT JOIN public.departments AS d
    ON d.department_id = ot.department_id
ORDER BY ot.path_ids;

-- =============================================================================
-- 實作檢核練習（對應 02-query-and-analytics.md）
-- =============================================================================

-- 練習 1：所有部門編制人數與薪資總額（含無員工的部門 6）
SELECT
    d.department_id,
    d.department_name,
    COUNT(e.employee_id) AS employee_count,
    COALESCE(SUM(e.salary), 0.00) AS total_salary
FROM public.departments AS d
LEFT JOIN public.employees AS e
    ON e.department_id = d.department_id
GROUP BY d.department_id, d.department_name
ORDER BY d.department_id;

-- 練習 2：以 NOT EXISTS 找出無訂單會員，並確認是否推薦過他人
SELECT
    c.customer_id,
    c.full_name,
    c.referred_by,
    EXISTS (
        SELECT 1
        FROM public.customers AS r
        WHERE r.referred_by = c.customer_id
    ) AS has_referred_others
FROM public.customers AS c
WHERE NOT EXISTS (
    SELECT 1
    FROM public.orders AS o
    WHERE o.customer_id = c.customer_id
)
ORDER BY c.customer_id;

-- 練習 3：各會員等級有效訂單統計與客單價
SELECT
    c.tier,
    COUNT(*) AS total_orders,
    COUNT(*) FILTER (WHERE o.status IN ('paid', 'shipped', 'completed')) AS valid_orders,
    SUM(o.total_amount) FILTER (WHERE o.status IN ('paid', 'shipped', 'completed')) AS valid_revenue,
    ROUND(
        AVG(o.total_amount) FILTER (WHERE o.status IN ('paid', 'shipped', 'completed')),
        2
    ) AS avg_order_value
FROM public.orders AS o
INNER JOIN public.customers AS c
    ON c.customer_id = o.customer_id
GROUP BY c.tier
ORDER BY valid_revenue DESC;

-- 練習 4：半開區間查詢台灣時間 2026 年 3 月訂單數（預期 59 筆，含訂單 2 與 3）
SELECT
    COUNT(*) AS march_2026_orders,
    COUNT(*) FILTER (WHERE order_id IN (2, 3)) AS includes_boundary_orders
FROM public.orders
WHERE ordered_at >= TIMESTAMPTZ '2026-03-01 00:00:00+08'
  AND ordered_at <  TIMESTAMPTZ '2026-04-01 00:00:00+08';

-- 練習 5：有效消費金額前 5 名會員
WITH customer_spend AS (
    SELECT
        o.customer_id,
        COUNT(*) AS valid_orders,
        SUM(o.total_amount) AS total_spend
    FROM public.orders AS o
    WHERE o.status IN ('paid', 'shipped', 'completed')
    GROUP BY o.customer_id
),
ranked AS (
    SELECT
        RANK() OVER (ORDER BY cs.total_spend DESC) AS spend_rank,
        c.customer_id,
        c.full_name,
        c.tier,
        cs.valid_orders,
        cs.total_spend
    FROM customer_spend AS cs
    INNER JOIN public.customers AS c
        ON c.customer_id = cs.customer_id
)
SELECT *
FROM ranked
WHERE spend_rank <= 5
ORDER BY spend_rank, customer_id;

-- 練習 6：三大根分類（含所有子孫分類）的有效明細金額
-- 注意：使用 CASE WHEN o.order_id IS NOT NULL 確保排除已取消、待付款與已退款訂單明細
WITH RECURSIVE cat_root AS (
    SELECT
        category_id AS root_id,
        category_name AS root_name,
        category_id,
        ARRAY[category_id] AS path_ids
    FROM public.categories
    WHERE parent_id IS NULL

    UNION ALL

    SELECT
        cr.root_id,
        cr.root_name,
        c.category_id,
        cr.path_ids || c.category_id
    FROM public.categories AS c
    INNER JOIN cat_root AS cr
        ON c.parent_id = cr.category_id
    WHERE NOT (c.category_id = ANY(cr.path_ids))
)
SELECT
    cr.root_id,
    cr.root_name,
    COUNT(DISTINCT cr.category_id) AS subtree_category_count,
    COUNT(DISTINCT p.product_id) AS subtree_product_count,
    COALESCE(SUM(CASE WHEN o.order_id IS NOT NULL THEN oi.line_total ELSE 0 END), 0.00) AS valid_line_total
FROM cat_root AS cr
LEFT JOIN public.products AS p
    ON p.category_id = cr.category_id
LEFT JOIN public.order_items AS oi
    ON oi.product_id = p.product_id
LEFT JOIN public.orders AS o
    ON o.order_id = oi.order_id
   AND o.status IN ('paid', 'shipped', 'completed')
GROUP BY cr.root_id, cr.root_name
ORDER BY valid_line_total DESC;
```
