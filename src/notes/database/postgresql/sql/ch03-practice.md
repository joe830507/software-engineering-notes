[回總覽](#/database/postgresql/overview) | 對應頁面：[第 3 章：PostgreSQL 獨門利器與程式化能力](#/database/postgresql/chapters/03-jsonb-and-plpgsql)

# `ch03_practice.sql` — 第 3 章練習腳本：JSONB、交易與 PL/pgSQL

> [下載原始 `ch03_practice.sql` 檔案](postgresql/sql/ch03_practice.sql)

```sql
-- =============================================================================
-- 第 3 章：PostgreSQL 獨門利器與程式化能力 — 練習與範例腳本
-- 檔案：docs/sql/ch03_practice.sql
-- 前置條件：請先執行 docs/sql/00_sample_schema.sql 與 docs/sql/01_sample_data.sql
-- 適用版本：PostgreSQL 13–19
-- 說明：所有寫入資料、DDL、VIEW、TRIGGER 與 PROCEDURE 演練皆包於 BEGIN; ... ROLLBACK;
--       內，執行完畢後資料庫保持乾淨狀態，可重複安全執行（含 ON_ERROR_STOP=1）。
-- =============================================================================

-- =============================================================================
-- 3.1 JSONB 與陣列（Array）
-- =============================================================================

-- 3.1.3a orders.metadata：-> / ->> / #> / #>> / @>
SELECT
    o.order_no,
    o.metadata -> 'channel'           AS channel_jsonb,
    o.metadata ->> 'channel'          AS channel_text,
    o.metadata #> '{utm,source}'      AS utm_source_jsonb,
    o.metadata #>> '{utm,source}'     AS utm_source_text,
    o.metadata @> '{"is_gift": true}'::JSONB AS is_gift_match
FROM public.orders AS o
WHERE o.order_id IN (1, 15)
ORDER BY o.order_id;

-- 3.1.3b products.attributes：@> / ? / ?| / ?&（預期 7 / 3 / 3 / 5）
SELECT
    (SELECT COUNT(*) FROM public.products
     WHERE attributes @> '{"brand": "山岳"}'::JSONB) AS brand_mountain,
    (SELECT COUNT(*) FROM public.products
     WHERE attributes ? 'wireless') AS has_wireless_key,
    (SELECT COUNT(*) FROM public.products
     WHERE attributes ?| ARRAY['hot_swap', 'anc']) AS has_hotswap_or_anc,
    (SELECT COUNT(*) FROM public.products
     WHERE attributes ?& ARRAY['brand', 'weight_g']) AS has_brand_and_weight;

-- 3.1.3c event_logs.payload：統計金流失敗事件（預期 3 筆，合計 31 筆）
SELECT
    e.payload ->> 'gateway'    AS gateway,
    e.payload ->> 'error_code' AS error_code,
    COUNT(*) AS fail_count,
    COUNT(*) FILTER (WHERE (e.payload ->> 'retryable')::BOOLEAN) AS retryable_count
FROM public.event_logs AS e
WHERE e.event_type = 'payment_failed'
GROUP BY 1, 2
ORDER BY fail_count DESC, gateway;

-- 3.1.4a jsonb_array_elements_text 展開 wireless（預期 6 筆）
SELECT
    p.sku,
    p.product_name,
    elem AS wireless_mode
FROM public.products AS p
CROSS JOIN LATERAL jsonb_array_elements_text(p.attributes -> 'wireless') AS elem
WHERE jsonb_typeof(p.attributes -> 'wireless') = 'array'
ORDER BY p.product_id, elem;

-- 3.1.4b 展開 event_logs.payload.tags（預期 6 筆）
SELECT
    tag,
    COUNT(*) AS event_count
FROM public.event_logs AS e
CROSS JOIN LATERAL jsonb_array_elements_text(e.payload -> 'tags') AS tag
WHERE jsonb_typeof(e.payload -> 'tags') = 'array'
GROUP BY tag
ORDER BY event_count DESC, tag;

-- 3.1.4c jsonb_set 寫入示範（ROLLBACK 復原）
BEGIN;
UPDATE public.products
SET attributes = jsonb_set(
    jsonb_set(attributes, '{weight_g}', '910'::JSONB),
    '{verified}',
    'true'::JSONB
)
WHERE sku = 'SKU-KB-001'
RETURNING sku, attributes;
ROLLBACK;

-- 3.1.5a TEXT[] 陣列運算子（預期 2 / 9 / 2 / 3）
SELECT
    (SELECT COUNT(*) FROM public.products WHERE tags @> ARRAY['無線', '熱銷']) AS contains_all,
    (SELECT COUNT(*) FROM public.products WHERE tags && ARRAY['咖啡', '露營']) AS overlaps_any,
    (SELECT COUNT(*) FROM public.products WHERE tags <@ ARRAY['咖啡', '入門', '台灣製', '限量', '收藏']) AS contained_by,
    (SELECT COUNT(*) FROM public.products WHERE '旗艦' = ANY(tags)) AS has_flagship;

-- 3.1.5b unnest 統計熱門商品標籤前 6 名
SELECT
    t.tag,
    COUNT(*) AS product_count
FROM public.products AS p
CROSS JOIN LATERAL unnest(p.tags) AS t(tag)
GROUP BY t.tag
ORDER BY product_count DESC, t.tag
LIMIT 6;

-- =============================================================================
-- 3.2 交易隔離與 PL/pgSQL 基礎
-- =============================================================================

-- 3.2.1 交易式 DDL + SAVEPOINT 演練
BEGIN;

CREATE TABLE public.tmp_ddl_demo (
    demo_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    note    TEXT NOT NULL
);

ALTER TABLE public.tmp_ddl_demo
    ADD COLUMN created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;

INSERT INTO public.tmp_ddl_demo (note) VALUES ('第一筆有效紀錄');

SAVEPOINT sp_after_first;
INSERT INTO public.tmp_ddl_demo (note) VALUES ('這筆等一下要單獨撤銷');
ROLLBACK TO SAVEPOINT sp_after_first;
RELEASE SAVEPOINT sp_after_first;

SELECT demo_id, note FROM public.tmp_ddl_demo;

ROLLBACK;

-- 驗證表已完全復原（預期 NULL）
SELECT to_regclass('public.tmp_ddl_demo') AS demo_table_exists;

-- 3.2.3 錢包轉帳一致性演練（固定順序加鎖防止死結，最後 ROLLBACK）
BEGIN;

SELECT customer_id, balance FROM public.wallets WHERE customer_id IN (1, 2) ORDER BY customer_id;

SELECT customer_id, balance
FROM public.wallets
WHERE customer_id IN (1, 2)
ORDER BY customer_id
FOR UPDATE;

UPDATE public.wallets
SET balance = balance - 200.00, updated_at = CURRENT_TIMESTAMP
WHERE customer_id = 1;

UPDATE public.wallets
SET balance = balance + 200.00, updated_at = CURRENT_TIMESTAMP
WHERE customer_id = 2;

SELECT customer_id, balance FROM public.wallets WHERE customer_id IN (1, 2) ORDER BY customer_id;

ROLLBACK;

-- 3.2.4 VIEW 示範（最後 ROLLBACK；不保留多餘物件）
BEGIN;

CREATE VIEW public.v_monthly_revenue AS
SELECT
    TO_CHAR(DATE_TRUNC('month', o.ordered_at AT TIME ZONE 'Asia/Taipei'), 'YYYY-MM') AS ym,
    COUNT(*) FILTER (WHERE o.status IN ('paid', 'shipped', 'completed')) AS valid_orders,
    SUM(o.total_amount) FILTER (WHERE o.status IN ('paid', 'shipped', 'completed')) AS valid_revenue
FROM public.orders AS o
GROUP BY DATE_TRUNC('month', o.ordered_at AT TIME ZONE 'Asia/Taipei');

SELECT * FROM public.v_monthly_revenue ORDER BY ym LIMIT 4;

ROLLBACK;

-- 3.2.5 TRIGGER 搭配 audit_events 自動記錄異動（最後 ROLLBACK）
BEGIN;

CREATE OR REPLACE FUNCTION public.fn_audit_product_change()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        INSERT INTO public.audit_events (table_name, action, record_pk, old_data, new_data)
        VALUES (TG_TABLE_NAME, TG_OP, NEW.product_id::TEXT, NULL, to_jsonb(NEW));
        RETURN NEW;
    ELSIF TG_OP = 'UPDATE' THEN
        INSERT INTO public.audit_events (table_name, action, record_pk, old_data, new_data)
        VALUES (TG_TABLE_NAME, TG_OP, NEW.product_id::TEXT, to_jsonb(OLD), to_jsonb(NEW));
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO public.audit_events (table_name, action, record_pk, old_data, new_data)
        VALUES (TG_TABLE_NAME, TG_OP, OLD.product_id::TEXT, to_jsonb(OLD), NULL);
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$;

CREATE TRIGGER trg_products_audit
AFTER INSERT OR UPDATE OR DELETE ON public.products
FOR EACH ROW
EXECUTE FUNCTION public.fn_audit_product_change();

UPDATE public.products
SET unit_price = 2590.00
WHERE product_id = 1;

SELECT
    table_name,
    action,
    record_pk,
    (old_data ->> 'unit_price')::NUMERIC AS old_price,
    (new_data ->> 'unit_price')::NUMERIC AS new_price,
    changed_by
FROM public.audit_events;

ROLLBACK;

-- 3.2.6 PL/pgSQL FUNCTION 與 PROCEDURE（呼叫端位於交易內，最後 ROLLBACK）
BEGIN;

CREATE OR REPLACE FUNCTION public.fn_calc_vip_price(
    p_tier   TEXT,
    p_amount NUMERIC
)
RETURNS NUMERIC
LANGUAGE plpgsql
AS $$
DECLARE
    v_rate NUMERIC;
BEGIN
    IF p_amount < 0 THEN
        RAISE EXCEPTION '金額不可為負數，收到：%', p_amount;
    END IF;

    v_rate := CASE p_tier
        WHEN 'platinum' THEN 0.85
        WHEN 'gold'     THEN 0.90
        WHEN 'silver'   THEN 0.95
        ELSE 1.00
    END;

    RETURN ROUND(p_amount * v_rate, 2);
END;
$$;

SELECT
    customer_id,
    full_name,
    tier,
    public.fn_calc_vip_price(tier, 1000.00) AS discounted_price
FROM public.customers
WHERE customer_id IN (1, 10, 20, 40)
ORDER BY customer_id;

CREATE OR REPLACE PROCEDURE public.sp_transfer_wallet(
    p_from_customer_id BIGINT,
    p_to_customer_id   BIGINT,
    p_amount           NUMERIC
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_from_balance NUMERIC;
BEGIN
    IF p_from_customer_id = p_to_customer_id THEN
        RAISE EXCEPTION '轉出與轉入會員不可相同';
    END IF;
    IF p_amount <= 0 THEN
        RAISE EXCEPTION '轉帳金額必須大於 0，收到：%', p_amount;
    END IF;

    PERFORM 1
    FROM public.wallets
    WHERE customer_id IN (p_from_customer_id, p_to_customer_id)
    ORDER BY customer_id
    FOR UPDATE;

    SELECT balance INTO v_from_balance
    FROM public.wallets
    WHERE customer_id = p_from_customer_id;

    IF v_from_balance IS NULL THEN
        RAISE EXCEPTION '找不到轉出會員 % 的錢包', p_from_customer_id;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.wallets WHERE customer_id = p_to_customer_id) THEN
        RAISE EXCEPTION '找不到轉入會員 % 的錢包', p_to_customer_id;
    END IF;
    IF v_from_balance < p_amount THEN
        RAISE EXCEPTION '餘額不足：目前餘額 %，欲轉出 %', v_from_balance, p_amount;
    END IF;

    UPDATE public.wallets
    SET balance = balance - p_amount, updated_at = CURRENT_TIMESTAMP
    WHERE customer_id = p_from_customer_id;

    UPDATE public.wallets
    SET balance = balance + p_amount, updated_at = CURRENT_TIMESTAMP
    WHERE customer_id = p_to_customer_id;
END;
$$;

CALL public.sp_transfer_wallet(1, 2, 100.00);

SELECT customer_id, balance
FROM public.wallets
WHERE customer_id IN (1, 2)
ORDER BY customer_id;

ROLLBACK;

-- 補充說明（需在交易區塊外執行，故保留為註解範例）：
-- 若 PROCEDURE 內部需要執行 COMMIT（例如批次更新每 100 筆提交一次）：
--   CREATE OR REPLACE PROCEDURE public.sp_batch_demo()
--   LANGUAGE plpgsql AS $$
--   BEGIN
--       -- 執行第一批更新
--       COMMIT;
--       -- 執行第二批更新
--       COMMIT;
--   END; $$;
--   CALL public.sp_batch_demo();  -- 不可包在 BEGIN; ... ROLLBACK; 內！

-- =============================================================================
-- 實作檢核練習（對應 03-jsonb-and-plpgsql.md）
-- =============================================================================

-- 練習 1：可重試且延遲超過 2,500ms 的金流失敗事件（預期 12 筆）
SELECT
    event_id,
    payload ->> 'gateway' AS gateway,
    payload ->> 'error_code' AS error_code,
    (payload ->> 'latency_ms')::INTEGER AS latency_ms
FROM public.event_logs
WHERE event_type = 'payment_failed'
  AND payload @> '{"retryable": true}'::JSONB
  AND (payload ->> 'latency_ms')::INTEGER > 2500
ORDER BY latency_ms DESC;

-- 練習 2：同時含 brand 與 weight_g 鍵且 weight_g > 500 的商品（預期 3 筆）
SELECT
    sku,
    product_name,
    attributes ->> 'brand' AS brand,
    (attributes ->> 'weight_g')::INTEGER AS weight_g
FROM public.products
WHERE attributes ?& ARRAY['brand', 'weight_g']
  AND (attributes ->> 'weight_g')::INTEGER > 500
ORDER BY weight_g DESC;

-- 練習 3：JSONB 偏好與 TEXT[] 陣列交集統計（預期 10 / 9）
SELECT
    (SELECT COUNT(*)
     FROM public.customers
     WHERE preferences @> '{"newsletter": true, "invoice_type": "cloud"}'::JSONB) AS nl_cloud_customers,
    (SELECT COUNT(*)
     FROM public.products
     WHERE tags && ARRAY['咖啡', '露營']) AS coffee_or_camping_products;

-- 練習 4：防透支 CHECK 約束驗證（以 EXCEPTION 捕捉避免中斷腳本）
BEGIN;
DO $$
BEGIN
    UPDATE public.wallets
    SET balance = balance - 1000.00
    WHERE customer_id = 1;
EXCEPTION
    WHEN check_violation THEN
        RAISE NOTICE '已依 CHECK 約束成功擋下透支轉帳！';
END;
$$;
SELECT customer_id, balance FROM public.wallets WHERE customer_id = 1;
ROLLBACK;

-- 練習 5：交易式 DDL — ALTER TABLE 後 ROLLBACK 驗證欄位消失（預期 1 / 0）
BEGIN;
ALTER TABLE public.departments ADD COLUMN tmp_note TEXT;
SELECT COUNT(*) AS exists_inside_tx
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'departments' AND column_name = 'tmp_note';
ROLLBACK;

SELECT COUNT(*) AS exists_after_rollback
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'departments' AND column_name = 'tmp_note';

-- 練習 6：wallets 餘額異動稽核觸發程序（只在 balance 真正改變時寫入）
BEGIN;

CREATE OR REPLACE FUNCTION public.fn_audit_wallet_balance()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF OLD.balance IS DISTINCT FROM NEW.balance THEN
        INSERT INTO public.audit_events (table_name, action, record_pk, old_data, new_data)
        VALUES (TG_TABLE_NAME, TG_OP, NEW.wallet_id::TEXT, to_jsonb(OLD), to_jsonb(NEW));
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_wallets_balance_audit
AFTER UPDATE ON public.wallets
FOR EACH ROW
EXECUTE FUNCTION public.fn_audit_wallet_balance();

UPDATE public.wallets SET updated_at = CURRENT_TIMESTAMP WHERE customer_id = 1;
UPDATE public.wallets SET balance = balance + 50.00 WHERE customer_id = 1;

SELECT table_name, action, record_pk,
       (old_data ->> 'balance')::NUMERIC AS old_balance,
       (new_data ->> 'balance')::NUMERIC AS new_balance
FROM public.audit_events;

ROLLBACK;

-- 最後確認共用表保持乾淨狀態（audit_events = 0、wallets[1] = 673.00）
SELECT
    (SELECT COUNT(*) FROM public.audit_events) AS audit_event_count,
    (SELECT balance FROM public.wallets WHERE customer_id = 1) AS customer_1_balance;
```
