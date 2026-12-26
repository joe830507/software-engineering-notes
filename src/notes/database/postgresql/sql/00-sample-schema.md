[回總覽](#/database/postgresql/overview) | 對應頁面：[總覽與學習環境](#/database/postgresql/overview)

# `00_sample_schema.sql` — 寶島選物（Formosa Select）— 建表腳本

> [下載原始 `00_sample_schema.sql` 檔案](postgresql/sql/00_sample_schema.sql)

```sql
-- =============================================================================
-- 寶島選物（Formosa Select）練習資料庫 — 建表腳本
-- 檔案：docs/sql/00_sample_schema.sql
-- 適用版本：PostgreSQL 13+（實作皆避開舊式 SERIAL、TIMESTAMP、CHAR(n)、MONEY）
-- 說明：
--   1. 本腳本建立於預設 schema `public`，可直接貼入 Crunchy Data Postgres
--      Playground 或在本機 psql 執行。
--   2. 為了方便第 4 章進行「建立索引前後」的 EXPLAIN ANALYZE 比較，
--      這裡刻意只保留主鍵（PK）與唯一鍵（UNIQUE）索引，其餘二級索引將在第 4 章建立。
--   3. 警告：開頭的 DROP TABLE 僅清除本教材的 11 張練習表，請勿在正式資料庫執行。
-- =============================================================================

BEGIN;

-- 清除既有的練習表（依外鍵依賴由子表往父表刪除）
DROP TABLE IF EXISTS public.audit_events CASCADE;
DROP TABLE IF EXISTS public.event_logs CASCADE;
DROP TABLE IF EXISTS public.inventory_logs CASCADE;
DROP TABLE IF EXISTS public.order_items CASCADE;
DROP TABLE IF EXISTS public.orders CASCADE;
DROP TABLE IF EXISTS public.wallets CASCADE;
DROP TABLE IF EXISTS public.customers CASCADE;
DROP TABLE IF EXISTS public.products CASCADE;
DROP TABLE IF EXISTS public.categories CASCADE;
DROP TABLE IF EXISTS public.employees CASCADE;
DROP TABLE IF EXISTS public.departments CASCADE;

-- 1. 部門表（departments）
CREATE TABLE public.departments (
    department_id   BIGINT      GENERATED ALWAYS AS IDENTITY,
    department_code TEXT        NOT NULL,
    department_name TEXT        NOT NULL,
    cost_center     TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_departments PRIMARY KEY (department_id),
    CONSTRAINT uq_departments_code UNIQUE (department_code)
);

-- 2. 員工表（employees）— 支援遞迴 CTE 組織圖與 LEFT/FULL OUTER JOIN 練習
CREATE TABLE public.employees (
    employee_id   BIGINT         GENERATED ALWAYS AS IDENTITY,
    employee_code TEXT           NOT NULL,
    full_name     TEXT           NOT NULL,
    email         TEXT           NOT NULL,
    department_id BIGINT,
    manager_id    BIGINT,
    job_title     TEXT           NOT NULL,
    salary        NUMERIC(12, 2) NOT NULL,
    hired_on      DATE           NOT NULL,
    is_active     BOOLEAN        NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_employees PRIMARY KEY (employee_id),
    CONSTRAINT uq_employees_code UNIQUE (employee_code),
    CONSTRAINT uq_employees_email UNIQUE (email),
    CONSTRAINT fk_employees_department FOREIGN KEY (department_id) REFERENCES public.departments (department_id),
    CONSTRAINT fk_employees_manager FOREIGN KEY (manager_id) REFERENCES public.employees (employee_id),
    CONSTRAINT ck_employees_salary_positive CHECK (salary > 0)
);

-- 3. 商品分類表（categories）— 4 層樹狀結構，支援遞迴 CTE 練習
CREATE TABLE public.categories (
    category_id   BIGINT  GENERATED ALWAYS AS IDENTITY,
    category_slug TEXT    NOT NULL,
    category_name TEXT    NOT NULL,
    parent_id     BIGINT,
    sort_order    INTEGER NOT NULL DEFAULT 0,
    is_active     BOOLEAN NOT NULL DEFAULT TRUE,
    CONSTRAINT pk_categories PRIMARY KEY (category_id),
    CONSTRAINT uq_categories_slug UNIQUE (category_slug),
    CONSTRAINT fk_categories_parent FOREIGN KEY (parent_id) REFERENCES public.categories (category_id)
);

-- 4. 商品表（products）— 包含 TEXT[] 陣列與 JSONB 彈性規格欄位
CREATE TABLE public.products (
    product_id      BIGINT         GENERATED ALWAYS AS IDENTITY,
    sku             TEXT           NOT NULL,
    product_name    TEXT           NOT NULL,
    category_id     BIGINT,
    unit_price      NUMERIC(12, 2) NOT NULL,
    cost_price      NUMERIC(12, 2) NOT NULL,
    stock_qty       INTEGER        NOT NULL DEFAULT 0,
    tags            TEXT[]         NOT NULL DEFAULT '{}'::TEXT[],
    attributes      JSONB          NOT NULL DEFAULT '{}'::JSONB,
    is_active       BOOLEAN        NOT NULL DEFAULT TRUE,
    discontinued_at TIMESTAMPTZ,
    created_at      TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_products PRIMARY KEY (product_id),
    CONSTRAINT uq_products_sku UNIQUE (sku),
    CONSTRAINT fk_products_category FOREIGN KEY (category_id) REFERENCES public.categories (category_id),
    CONSTRAINT ck_products_unit_price CHECK (unit_price >= 0),
    CONSTRAINT ck_products_cost_price CHECK (cost_price >= 0),
    CONSTRAINT ck_products_stock_qty CHECK (stock_qty >= 0)
);

-- 5. 會員表（customers）— 含 UUID（PG 18+ 可改用 uuidv7()）、自我推薦與 JSONB 偏好
CREATE TABLE public.customers (
    customer_id   BIGINT      GENERATED ALWAYS AS IDENTITY,
    customer_uuid UUID        NOT NULL DEFAULT gen_random_uuid(),
    email         TEXT        NOT NULL,
    full_name     TEXT        NOT NULL,
    phone         TEXT,
    city          TEXT        NOT NULL,
    tier          TEXT        NOT NULL DEFAULT 'standard',
    referred_by   BIGINT,
    referral_code TEXT,
    interests     TEXT[]      NOT NULL DEFAULT '{}'::TEXT[],
    preferences   JSONB       NOT NULL DEFAULT '{}'::JSONB,
    raw_note      TEXT,
    registered_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_customers PRIMARY KEY (customer_id),
    CONSTRAINT uq_customers_uuid UNIQUE (customer_uuid),
    CONSTRAINT uq_customers_email UNIQUE (email),
    CONSTRAINT uq_customers_referral_code UNIQUE (referral_code),
    CONSTRAINT fk_customers_referred_by FOREIGN KEY (referred_by) REFERENCES public.customers (customer_id),
    CONSTRAINT ck_customers_tier CHECK (tier IN ('standard', 'silver', 'gold', 'platinum'))
);

-- 6. 會員錢包表（wallets）— 第 3 章交易一致性與轉帳演練用
CREATE TABLE public.wallets (
    wallet_id   BIGINT         GENERATED ALWAYS AS IDENTITY,
    customer_id BIGINT         NOT NULL,
    balance     NUMERIC(12, 2) NOT NULL DEFAULT 0,
    updated_at  TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_wallets PRIMARY KEY (wallet_id),
    CONSTRAINT uq_wallets_customer UNIQUE (customer_id),
    CONSTRAINT fk_wallets_customer FOREIGN KEY (customer_id) REFERENCES public.customers (customer_id),
    CONSTRAINT ck_wallets_balance_non_negative CHECK (balance >= 0)
);

-- 7. 訂單主表（orders）— 含可空 coupon_code（示範 NOT IN 陷阱）與 JSONB metadata
CREATE TABLE public.orders (
    order_id        BIGINT         GENERATED ALWAYS AS IDENTITY,
    order_no        TEXT           NOT NULL,
    customer_id     BIGINT         NOT NULL,
    handled_by      BIGINT,
    status          TEXT           NOT NULL,
    coupon_code     TEXT,
    subtotal_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    discount_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    total_amount    NUMERIC(12, 2) NOT NULL DEFAULT 0,
    ordered_at      TIMESTAMPTZ    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    paid_at         TIMESTAMPTZ,
    metadata        JSONB          NOT NULL DEFAULT '{}'::JSONB,
    CONSTRAINT pk_orders PRIMARY KEY (order_id),
    CONSTRAINT uq_orders_order_no UNIQUE (order_no),
    CONSTRAINT fk_orders_customer FOREIGN KEY (customer_id) REFERENCES public.customers (customer_id),
    CONSTRAINT fk_orders_handled_by FOREIGN KEY (handled_by) REFERENCES public.employees (employee_id),
    CONSTRAINT ck_orders_status CHECK (status IN ('pending', 'paid', 'shipped', 'completed', 'cancelled', 'refunded')),
    CONSTRAINT ck_orders_subtotal CHECK (subtotal_amount >= 0),
    CONSTRAINT ck_orders_discount CHECK (discount_amount >= 0),
    CONSTRAINT ck_orders_total CHECK (total_amount >= 0),
    CONSTRAINT ck_orders_total_matches CHECK (total_amount = subtotal_amount - discount_amount)
);

-- 8. 訂單明細表（order_items）
-- 註：PG 12–17 省略 STORED/VIRTUAL 時預設 STORED；PG 18+ 省略時預設 VIRTUAL，
--     這裡明確寫出 STORED 以確保各版本行為一致。
CREATE TABLE public.order_items (
    order_item_id BIGINT         GENERATED ALWAYS AS IDENTITY,
    order_id      BIGINT         NOT NULL,
    product_id    BIGINT         NOT NULL,
    quantity      INTEGER        NOT NULL,
    unit_price    NUMERIC(12, 2) NOT NULL,
    line_total    NUMERIC(12, 2) GENERATED ALWAYS AS (quantity * unit_price) STORED,
    CONSTRAINT pk_order_items PRIMARY KEY (order_item_id),
    CONSTRAINT uq_order_items_order_product UNIQUE (order_id, product_id),
    CONSTRAINT fk_order_items_order FOREIGN KEY (order_id) REFERENCES public.orders (order_id) ON DELETE CASCADE,
    CONSTRAINT fk_order_items_product FOREIGN KEY (product_id) REFERENCES public.products (product_id),
    CONSTRAINT ck_order_items_quantity CHECK (quantity > 0),
    CONSTRAINT ck_order_items_unit_price CHECK (unit_price >= 0)
);

-- 9. 庫存異動紀錄表（inventory_logs）
CREATE TABLE public.inventory_logs (
    log_id             BIGINT      GENERATED ALWAYS AS IDENTITY,
    product_id         BIGINT      NOT NULL,
    change_qty         INTEGER     NOT NULL,
    reason             TEXT        NOT NULL,
    reference_order_id BIGINT,
    recorded_at        TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_inventory_logs PRIMARY KEY (log_id),
    CONSTRAINT fk_inventory_logs_product FOREIGN KEY (product_id) REFERENCES public.products (product_id),
    CONSTRAINT fk_inventory_logs_order FOREIGN KEY (reference_order_id) REFERENCES public.orders (order_id),
    CONSTRAINT ck_inventory_logs_nonzero CHECK (change_qty <> 0),
    CONSTRAINT ck_inventory_logs_reason CHECK (reason IN ('restock', 'order_deduct', 'order_cancel', 'adjustment'))
);

-- 10. 行為事件日誌表（event_logs）— 半結構化 JSONB 查詢與索引實驗用
CREATE TABLE public.event_logs (
    event_id    BIGINT      GENERATED ALWAYS AS IDENTITY,
    event_type  TEXT        NOT NULL,
    customer_id BIGINT,
    severity    TEXT        NOT NULL DEFAULT 'info',
    payload     JSONB       NOT NULL DEFAULT '{}'::JSONB,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_event_logs PRIMARY KEY (event_id),
    CONSTRAINT fk_event_logs_customer FOREIGN KEY (customer_id) REFERENCES public.customers (customer_id),
    CONSTRAINT ck_event_logs_severity CHECK (severity IN ('debug', 'info', 'warn', 'error'))
);

-- 11. 稽核紀錄表（audit_events）— 由第 3 章 Trigger 自動寫入
CREATE TABLE public.audit_events (
    audit_id   BIGINT      GENERATED ALWAYS AS IDENTITY,
    table_name TEXT        NOT NULL,
    action     TEXT        NOT NULL,
    record_pk  TEXT        NOT NULL,
    old_data   JSONB,
    new_data   JSONB,
    changed_by TEXT        NOT NULL DEFAULT CURRENT_USER,
    changed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_audit_events PRIMARY KEY (audit_id),
    CONSTRAINT ck_audit_events_action CHECK (action IN ('INSERT', 'UPDATE', 'DELETE'))
);

-- 補上資料表說明註解（可用 psql 的 \dt+ 檢視）
COMMENT ON TABLE public.departments    IS '部門主檔（含 1 個尚無員工的儲備部門，供 FULL OUTER JOIN 練習）';
COMMENT ON TABLE public.employees      IS '員工主檔（含 manager_id 組織階層與 1 位未指派部門的外部顧問）';
COMMENT ON TABLE public.categories     IS '商品分類（4 層樹狀結構，含 1 個空分類）';
COMMENT ON TABLE public.products       IS '商品主檔（含陣列 tags 與 JSONB attributes）';
COMMENT ON TABLE public.customers      IS '會員主檔（含未下單會員、推薦關係與未清理 raw_note）';
COMMENT ON TABLE public.wallets        IS '會員儲值錢包（第 3 章交易轉帳練習）';
COMMENT ON TABLE public.orders         IS '訂單主表（含邊界時間戳記與可空 coupon_code）';
COMMENT ON TABLE public.order_items    IS '訂單明細（line_total 為 STORED 產生欄位）';
COMMENT ON TABLE public.inventory_logs IS '商品庫存異動紀錄';
COMMENT ON TABLE public.event_logs     IS '前端與 API 事件日誌（JSONB 查詢與 GIN 索引練習）';
COMMENT ON TABLE public.audit_events   IS '資料異動稽核表（供第 3 章觸發程序寫入）';

COMMIT;
```
