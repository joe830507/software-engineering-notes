[回總覽](#/database/mysql/overview) | [實作練習庫總覽](#/database/mysql/labs/overview) | 對應章節：[第 2 章：資料表設計與型態](#/database/mysql/chapters/02-schema-design-and-types)

# `02-schema-design-and-types.sql` — 第 2 章：資料表設計與型態選擇

> [下載原始 `02-schema-design-and-types.sql` 檔案](mysql/labs/02-schema-design-and-types.sql)

```sql
-- =============================================================================
-- MySQL 完整自學教材 — 第 2 章實作腳本：資料表設計與型態選擇
-- 適用版本：MySQL 8.4 LTS / MySQL 9.7 LTS
-- 測試資料庫：mysql_lab_ch02
-- 執行狀態提醒：未註解區段已於 MySQL 8.4.13 與 9.7.4 實測（2026-12-26）；執行前請先啟動
--               MySQL 8.4 或 9.7 LTS，並於確認可連線後整份順序執行。
-- 重跑安全性：內含依外鍵相反順序執行的 DROP TABLE IF EXISTS，可安全重複執行。
-- =============================================================================

CREATE DATABASE IF NOT EXISTS mysql_lab_ch02
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_0900_ai_ci;

USE mysql_lab_ch02;

-- -----------------------------------------------------------------------------
-- 1. 清理既有資料表（先刪子表，再刪父表，避免外鍵錯誤）
-- -----------------------------------------------------------------------------
DROP TABLE IF EXISTS order_items;
DROP TABLE IF EXISTS orders;
DROP TABLE IF EXISTS products;
DROP TABLE IF EXISTS categories;
DROP TABLE IF EXISTS customers;
DROP TABLE IF EXISTS cities;
DROP TABLE IF EXISTS orders_unnormalized;
DROP TABLE IF EXISTS charset_demo;
DROP TABLE IF EXISTS money_compare;

-- -----------------------------------------------------------------------------
-- 2. 型態驗證：FLOAT 二進位誤差 vs DECIMAL 精確小數
--    註：舊寫法 INT(11)、ZEROFILL、FLOAT(10,2) 已棄用，僅供辨識舊文章，
--        勿在新專案使用，因此本腳本可執行 SQL 絕不使用它們。
-- -----------------------------------------------------------------------------
CREATE TABLE money_compare (
    id      INT UNSIGNED   NOT NULL PRIMARY KEY,
    flt_a   FLOAT          NOT NULL,
    flt_b   FLOAT          NOT NULL,
    flt_sum FLOAT          NOT NULL,
    dec_a   DECIMAL(12, 2) NOT NULL,
    dec_b   DECIMAL(12, 2) NOT NULL,
    dec_sum DECIMAL(12, 2) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO money_compare (id, flt_a, flt_b, flt_sum, dec_a, dec_b, dec_sum)
VALUES
    (1, 0.1, 0.2, 0.3, 0.10, 0.20, 0.30),
    (2, 19.99, 0.01, 20.00, 19.99, 0.01, 20.00),
    (3, 1000000.1, 0.2, 1000000.3, 1000000.10, 0.20, 1000000.30);

-- 觀察重點：float_equals_expected 常出現 0，decimal_equals_expected 恆為 1
SELECT
    id,
    (flt_a + flt_b)           AS float_actual,
    flt_sum                   AS float_expected,
    (flt_a + flt_b = flt_sum) AS float_equals_expected,
    (dec_a + dec_b)           AS decimal_actual,
    dec_sum                   AS decimal_expected,
    (dec_a + dec_b = dec_sum) AS decimal_equals_expected
FROM money_compare
ORDER BY id;

-- -----------------------------------------------------------------------------
-- 3. 字元集與定序驗證：utf8mb4、Emoji 與 4-byte 罕見中文字（如「𠮷」）
--    invite_code 刻意使用 utf8mb4_0900_bin（區分大小寫），其餘欄位沿用預設
--    utf8mb4_0900_ai_ci（不區分大小寫與重音）。
-- -----------------------------------------------------------------------------
CREATE TABLE charset_demo (
    msg_id      BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    invite_code VARCHAR(16) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
    content     VARCHAR(200)    NOT NULL,
    created_at  DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (msg_id),
    UNIQUE KEY uk_charset_demo_code (invite_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO charset_demo (invite_code, content)
VALUES
    ('MySQL84', 'Emoji 測試 🚀🎉，中文測試：資料庫正規化'),
    ('mysql84', '大小寫不同因 bin 定序可共存；罕見字測試：𠮷野家'),
    ('Cafe01',  'cafe'),
    ('Cafe02',  'café');

SELECT
    msg_id,
    invite_code,
    content,
    CHAR_LENGTH(content) AS char_len,
    LENGTH(content)      AS byte_len
FROM charset_demo
ORDER BY msg_id;

-- 觀察 ai_ci 定序下 'cafe' 與 'café' 被視為相等（此查詢會回傳 2 筆）
SELECT msg_id, content
FROM charset_demo
WHERE content = 'cafe';

-- -----------------------------------------------------------------------------
-- 4. 正規化對照示範：未正規化反面教材 vs 3NF 迷你電商結構
-- -----------------------------------------------------------------------------
CREATE TABLE orders_unnormalized (
    order_id         INT UNSIGNED NOT NULL,
    customer_name    VARCHAR(80)  NOT NULL,
    customer_city    VARCHAR(30)  NOT NULL,
    city_region      VARCHAR(20)  NOT NULL,
    items_and_prices VARCHAR(255) NOT NULL COMMENT '違反 1NF：逗號分隔多商品',
    PRIMARY KEY (order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO orders_unnormalized VALUES
    (1001, '王小明', '台北市', '北部', '機械鍵盤:2500,無線滑鼠:800'),
    (1002, '王小明', '新北市', '北部', '螢幕支架:1200'),
    (1003, '陳美華', '高雄市', '南部', '機械鍵盤:2500,USB-C 擴充埠:1500');

-- 觀察：同一位客戶王小明竟出現兩個城市，且查詢「買過機械鍵盤」只能靠 LIKE

-- --- 以下是拆分後的 3NF 設計（含合理單價快照與訂單總額欄位） ---

CREATE TABLE cities (
    city_code CHAR(3)     NOT NULL COMMENT '固定 3 碼城市代號',
    city_name VARCHAR(30) NOT NULL,
    region    VARCHAR(20) NOT NULL,
    PRIMARY KEY (city_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE customers (
    customer_id   BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    customer_name VARCHAR(80)     NOT NULL,
    email         VARCHAR(160)    NOT NULL,
    city_code     CHAR(3)         NULL COMMENT '若城市刪除，允許 SET NULL',
    tags          JSON            NOT NULL DEFAULT (JSON_ARRAY()) COMMENT '8.0.13+ 表達式預設值',
    joined_date   DATE            NOT NULL DEFAULT (CURRENT_DATE) COMMENT '8.0.13+ 表達式預設值',
    PRIMARY KEY (customer_id),
    UNIQUE KEY uk_customers_email (email),
    CONSTRAINT fk_customers_city
        FOREIGN KEY (city_code) REFERENCES cities (city_code)
        ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE categories (
    category_id   INT UNSIGNED NOT NULL AUTO_INCREMENT,
    category_name VARCHAR(50)  NOT NULL,
    PRIMARY KEY (category_id),
    UNIQUE KEY uk_categories_name (category_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE products (
    product_id   BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    sku          CHAR(8)         NOT NULL COMMENT '固定長度料號',
    product_name VARCHAR(120)    NOT NULL,
    category_id  INT UNSIGNED    NOT NULL,
    unit_price   DECIMAL(12, 2)  NOT NULL,
    is_active    TINYINT UNSIGNED NOT NULL DEFAULT 1,
    release_date DATE            NULL,
    PRIMARY KEY (product_id),
    UNIQUE KEY uk_products_sku (sku),
    CONSTRAINT fk_products_category
        FOREIGN KEY (category_id) REFERENCES categories (category_id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_products_price CHECK (unit_price >= 0),
    CONSTRAINT chk_products_active CHECK (is_active IN (0, 1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE orders (
    order_id     BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    customer_id  BIGINT UNSIGNED NOT NULL,
    status       VARCHAR(20)     NOT NULL DEFAULT 'pending',
    total_amount DECIMAL(12, 2)  NOT NULL DEFAULT 0.00 COMMENT '刻意維護之匯總金額欄位',
    created_at   DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    expires_at   DATETIME        NULL COMMENT '刻意用 DATETIME 避免超過 2038 年上限',
    PRIMARY KEY (order_id),
    CONSTRAINT fk_orders_customer
        FOREIGN KEY (customer_id) REFERENCES customers (customer_id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_orders_status
        CHECK (status IN ('pending', 'paid', 'shipped', 'cancelled')),
    CONSTRAINT chk_orders_total
        CHECK (total_amount >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE order_items (
    order_item_id       BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    order_id            BIGINT UNSIGNED NOT NULL,
    product_id          BIGINT UNSIGNED NOT NULL,
    quantity            INT UNSIGNED    NOT NULL,
    unit_price_snapshot DECIMAL(12, 2)  NOT NULL COMMENT '歷史成交單價快照',
    PRIMARY KEY (order_item_id),
    UNIQUE KEY uk_order_items_pair (order_id, product_id),
    CONSTRAINT fk_oi_order
        FOREIGN KEY (order_id) REFERENCES orders (order_id)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_oi_product
        FOREIGN KEY (product_id) REFERENCES products (product_id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_oi_qty CHECK (quantity > 0),
    CONSTRAINT chk_oi_price CHECK (unit_price_snapshot >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- -----------------------------------------------------------------------------
-- 5. 寫入範例資料
-- -----------------------------------------------------------------------------
INSERT INTO cities (city_code, city_name, region) VALUES
    ('TPE', '台北市', '北部'),
    ('NWT', '新北市', '北部'),
    ('TXG', '台中市', '中部'),
    ('KHH', '高雄市', '南部');

INSERT INTO customers (customer_name, email, city_code, tags) VALUES
    ('王小明', 'ming@example.com', 'NWT', JSON_ARRAY('vip', 'early_bird')),
    ('陳美華', 'meihua@example.com', 'KHH', JSON_ARRAY('newsletter')),
    ('林志豪', 'chihhao@example.com', 'TXG', DEFAULT),
    ('張雅雯', 'yawen@example.com', NULL, DEFAULT),
    ('黃建宇', 'jianyu@example.com', 'TPE', JSON_ARRAY('b2b'));

INSERT INTO categories (category_name) VALUES
    ('鍵盤滑鼠'),
    ('螢幕配件'),
    ('擴充連接');

INSERT INTO products (sku, product_name, category_id, unit_price, release_date) VALUES
    ('KB-00001', '機械鍵盤 75%', 1, 2500.00, '2025-10-01'),
    ('MS-00002', '無線靜音滑鼠', 1, 800.00,  '2025-11-15'),
    ('ST-00003', '鋁合金螢幕支架', 2, 1200.00, '2026-01-10'),
    ('HB-00004', 'USB-C 擴充埠', 3, 1500.00, '2026-02-05'),
    ('KB-00005', '薄膜辦公鍵盤', 1, 650.00,  '2024-05-20');

INSERT INTO orders (customer_id, status, total_amount, expires_at) VALUES
    (1, 'paid',    3300.00, '2040-12-31 23:59:59'),
    (1, 'shipped', 1200.00, '2050-06-30 23:59:59'),
    (2, 'paid',    4000.00, NULL),
    (3, 'pending',  800.00, '2026-12-31 23:59:59');

-- 刻意示範：假設產品 1 目前售價已調漲，訂單 1 的 unit_price_snapshot 仍忠實紀錄當時價格
INSERT INTO order_items (order_id, product_id, quantity, unit_price_snapshot) VALUES
    (1, 1, 1, 2500.00),
    (1, 2, 1,  800.00),
    (2, 3, 1, 1200.00),
    (3, 1, 1, 2500.00),
    (3, 4, 1, 1500.00),
    (4, 2, 1,  800.00);

-- -----------------------------------------------------------------------------
-- 6. 檢視表結構、定序與資料整合查詢
-- -----------------------------------------------------------------------------
SELECT
    TABLE_NAME,
    ENGINE,
    TABLE_COLLATION
FROM information_schema.TABLES
WHERE TABLE_SCHEMA = 'mysql_lab_ch02'
ORDER BY TABLE_NAME;

-- 驗證 3NF 多表查詢與金額核對
SELECT
    o.order_id,
    c.customer_name,
    COALESCE(ci.city_name, '未填寫') AS city_name,
    o.status,
    o.total_amount AS header_total,
    SUM(oi.quantity * oi.unit_price_snapshot) AS items_total
FROM orders AS o
INNER JOIN customers AS c  ON c.customer_id = o.customer_id
LEFT JOIN  cities    AS ci ON ci.city_code = c.city_code
INNER JOIN order_items AS oi ON oi.order_id = o.order_id
GROUP BY o.order_id, c.customer_name, ci.city_name, o.status, o.total_amount
ORDER BY o.order_id;

-- -----------------------------------------------------------------------------
-- 7. 約束違規驗證區（預設全部註解掉，確保整份腳本可順利執行到底）
--    請一次取消一行的註解，觀察 MySQL 8.4 / 9.7 LTS 確實擋下髒資料：
-- -----------------------------------------------------------------------------

-- [測試 A] UNIQUE + utf8mb4_0900_ai_ci 不區分大小寫 -> 預期 Duplicate entry (ERROR 1062)
-- INSERT INTO customers (customer_name, email, city_code) VALUES ('重複信箱', 'MING@EXAMPLE.COM', 'TPE');

-- [測試 B] CHECK 約束（8.0.16+ 強制執行）-> 預期 Check constraint violated (ERROR 3819)
-- INSERT INTO products (sku, product_name, category_id, unit_price) VALUES ('BAD-0001', '負價商品', 1, -10.00);

-- [測試 C] CHECK 狀態枚舉 -> 預期 Check constraint violated (ERROR 3819)
-- INSERT INTO orders (customer_id, status, total_amount) VALUES (1, 'unknown_status', 100.00);

-- [測試 D] FOREIGN KEY ON DELETE RESTRICT -> 預期 Cannot delete parent row (ERROR 1451)
-- DELETE FROM customers WHERE customer_id = 1;

-- [測試 E] FOREIGN KEY 參照不存在的父鍵 -> 預期 Cannot add child row (ERROR 1452)
-- INSERT INTO orders (customer_id, status, total_amount) VALUES (9999, 'pending', 100.00);

-- [測試 F] TIMESTAMP 2038 年問題示意（orders.expires_at 用 DATETIME 故可存 2050 年）
-- SELECT CAST('2050-06-30 23:59:59' AS DATETIME) AS valid_datetime;

-- -----------------------------------------------------------------------------
-- 8. 課後練習題（請自行撰寫 SQL 後，再核對下方註解參考解答）
-- -----------------------------------------------------------------------------
-- 練習 1：驗證 UNIQUE 索引允許同時存在多個 NULL。試著在 email 欄位外新增一筆
--         含 NULL 的 city_code（已存在 1 筆），並再新增一筆 NULL 城市對照測試。
--         （若測試 UNIQUE + NULL，可自建一張 temp_unique_null 練習）
-- 練習 2：將商品 'KB-00001' 的 unit_price 調漲為 2800.00，並查詢訂單 1 的明細，
--         確認「目前售價」與「下單當時單價快照」互不影響，再還原為 2500.00。
-- 練習 3：設計一張適合儲存「多國語言優惠券」的資料表 coupons（包含固定 10 碼
--         區分大小寫的優惠碼、折扣金額 DECIMAL、2045 年才過期的到期時間、
--         折扣上限 CHECK >= 0、與 DEFAULT (CURRENT_DATE) 發放日）。
-- 練習 4：查詢目前資料庫中所有欄位名稱與資料型態（透過 information_schema.COLUMNS）。
-- 練習 5：設計一張文章標籤多對多關聯表（posts、tags、post_tags），避免把標籤
--         用逗號塞進單一欄位。

-- -----------------------------------------------------------------------------
-- 9. 練習題參考解答（註解區塊）
-- -----------------------------------------------------------------------------
/*
-- 參考解答 1：
CREATE TABLE temp_unique_null (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    code VARCHAR(10) NULL,
    UNIQUE KEY uk_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
INSERT INTO temp_unique_null (code) VALUES (NULL), (NULL), ('A01');
SELECT * FROM temp_unique_null; -- 兩筆 NULL 皆成功寫入！
DROP TABLE temp_unique_null;

-- 參考解答 2：
UPDATE products SET unit_price = 2800.00 WHERE sku = 'KB-00001';
SELECT oi.order_id, p.product_name, p.unit_price AS current_price, oi.unit_price_snapshot
FROM order_items AS oi
INNER JOIN products AS p ON p.product_id = oi.product_id
WHERE oi.order_id = 1;
UPDATE products SET unit_price = 2500.00 WHERE sku = 'KB-00001';

-- 參考解答 3：
CREATE TABLE coupons (
    coupon_id    BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    coupon_code  CHAR(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
    discount_amt DECIMAL(10, 2)  NOT NULL,
    issued_date  DATE            NOT NULL DEFAULT (CURRENT_DATE),
    expires_at   DATETIME        NOT NULL,
    PRIMARY KEY (coupon_id),
    UNIQUE KEY uk_coupons_code (coupon_code),
    CONSTRAINT chk_coupons_discount CHECK (discount_amt >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 參考解答 4：
SELECT TABLE_NAME, COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_DEFAULT, COLLATION_NAME
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = 'mysql_lab_ch02'
ORDER BY TABLE_NAME, ORDINAL_POSITION;

-- 參考解答 5：
CREATE TABLE posts (
    post_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    title   VARCHAR(150) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE tags (
    tag_id   INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    tag_name VARCHAR(40) NOT NULL,
    UNIQUE KEY uk_tags_name (tag_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE post_tags (
    post_id BIGINT UNSIGNED NOT NULL,
    tag_id  INT UNSIGNED    NOT NULL,
    PRIMARY KEY (post_id, tag_id),
    CONSTRAINT fk_pt_post FOREIGN KEY (post_id) REFERENCES posts (post_id) ON DELETE CASCADE,
    CONSTRAINT fk_pt_tag  FOREIGN KEY (tag_id)  REFERENCES tags (tag_id)  ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
*/

-- -----------------------------------------------------------------------------
-- 10. 清理測試資料庫（預設註解掉，練習結束確認無誤後可手動取消註解執行）
-- -----------------------------------------------------------------------------
-- DROP DATABASE IF EXISTS mysql_lab_ch02;
```
