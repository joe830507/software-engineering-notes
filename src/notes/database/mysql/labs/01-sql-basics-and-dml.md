[回總覽](#/database/mysql/overview) | [實作練習庫總覽](#/database/mysql/labs/overview) | 對應章節：[第 1 章：SQL 查詢與 DML](#/database/mysql/chapters/01-sql-basics-and-dml)

# `01-sql-basics-and-dml.sql` — 第 1 章：SQL 查詢入門與資料操作

> [下載原始 `01-sql-basics-and-dml.sql` 檔案](mysql/labs/01-sql-basics-and-dml.sql)

```sql
-- =============================================================================
-- 檔案名稱：01-sql-basics-and-dml.sql
-- 對應章節：第 1 章〈SQL 查詢入門與資料操作〉
-- 適用版本：MySQL 8.4 LTS / MySQL 9.7 LTS
-- 測試庫名：mysql_lab_ch01
-- 執行提醒：未註解區段已於 MySQL 8.4.13 與 9.7.4 實測（2026-12-26）；執行前請先啟動 MySQL 8.4 / 9.7。
-- 重跑設計：可重複整檔執行，所有未註解 SQL 均符合 ONLY_FULL_GROUP_BY 與 8.4 / 9.7 規範。
-- =============================================================================

CREATE DATABASE IF NOT EXISTS mysql_lab_ch01
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_0900_ai_ci;

USE mysql_lab_ch01;

-- -----------------------------------------------------------------------------
-- 1. 建立資料表結構（依外鍵反向順序刪除，確保可重複執行）
-- -----------------------------------------------------------------------------
DROP TABLE IF EXISTS order_items;
DROP TABLE IF EXISTS orders;
DROP TABLE IF EXISTS products;
DROP TABLE IF EXISTS categories;
DROP TABLE IF EXISTS customers;
DROP TABLE IF EXISTS employees;
DROP TABLE IF EXISTS departments;

CREATE TABLE categories (
    category_id   INT PRIMARY KEY,
    category_name VARCHAR(50) NOT NULL,
    category_en   VARCHAR(50) NOT NULL
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci;

CREATE TABLE products (
    product_id   INT PRIMARY KEY,
    category_id  INT            NOT NULL,
    sku          VARCHAR(20)    NOT NULL UNIQUE,
    product_name VARCHAR(100)   NOT NULL,
    unit_price   DECIMAL(10, 2) NOT NULL,
    stock_qty    INT            NOT NULL DEFAULT 0,
    is_active    TINYINT        NOT NULL DEFAULT 1,
    description  VARCHAR(255)   NULL,
    CONSTRAINT fk_products_category
        FOREIGN KEY (category_id) REFERENCES categories (category_id)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci;

CREATE TABLE customers (
    customer_id INT PRIMARY KEY,
    full_name   VARCHAR(50)  NOT NULL,
    email       VARCHAR(120) NOT NULL UNIQUE,
    city        VARCHAR(50)  NULL,
    phone       VARCHAR(30)  NULL,
    member_tier VARCHAR(20)  NOT NULL DEFAULT 'basic',
    joined_at   DATE         NOT NULL
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci;

CREATE TABLE orders (
    order_id        INT PRIMARY KEY,
    customer_id     INT            NOT NULL,
    order_date      DATETIME       NOT NULL,
    status          VARCHAR(20)    NOT NULL,
    discount_amount DECIMAL(10, 2) NULL,
    note            VARCHAR(200)   NULL,
    CONSTRAINT fk_orders_customer
        FOREIGN KEY (customer_id) REFERENCES customers (customer_id)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci;

CREATE TABLE order_items (
    item_id    INT AUTO_INCREMENT PRIMARY KEY,
    order_id   INT            NOT NULL,
    product_id INT            NOT NULL,
    quantity   INT            NOT NULL,
    unit_price DECIMAL(10, 2) NOT NULL,
    UNIQUE KEY uk_order_product (order_id, product_id),
    CONSTRAINT fk_items_order
        FOREIGN KEY (order_id) REFERENCES orders (order_id),
    CONSTRAINT fk_items_product
        FOREIGN KEY (product_id) REFERENCES products (product_id)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci;

CREATE TABLE departments (
    dept_id   INT PRIMARY KEY,
    dept_name VARCHAR(60) NOT NULL
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci;

CREATE TABLE employees (
    emp_id     INT PRIMARY KEY,
    emp_name   VARCHAR(50)    NOT NULL,
    dept_id    INT            NOT NULL,
    manager_id INT            NULL,
    salary     DECIMAL(10, 2) NOT NULL,
    bonus      DECIMAL(10, 2) NULL,
    CONSTRAINT fk_employees_dept
        FOREIGN KEY (dept_id) REFERENCES departments (dept_id),
    CONSTRAINT fk_employees_manager
        FOREIGN KEY (manager_id) REFERENCES employees (emp_id)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci;

-- -----------------------------------------------------------------------------
-- 2. 寫入輕量中文＋英文範例資料
-- -----------------------------------------------------------------------------
INSERT INTO categories (category_id, category_name, category_en) VALUES
    (1, '咖啡豆',   'Coffee Beans'),
    (2, '沖煮器材', 'Brewing Gear'),
    (3, '茶飲',     'Tea'),
    (4, '甜點',     'Bakery'),
    (5, '禮盒',     'Gift Box'); -- 刻意保留無商品分類，供 LEFT JOIN 練習

INSERT INTO products (product_id, category_id, sku, product_name, unit_price, stock_qty, is_active, description) VALUES
    (101, 1, 'CB-001', '耶加雪菲淺焙豆 Yirgacheffe',   480.00, 35, 1, '花香與柑橘酸質'),
    (102, 1, 'CB-002', '曼特寧深焙豆 Mandheling',     420.00, 28, 1, '厚實堅果與可可尾韻'),
    (103, 1, 'CB-003', '配方義式豆 House Espresso',   380.00, 50, 1, '適合拿鐵與美式'),
    (104, 2, 'BG-001', 'V60 陶瓷濾杯',                590.00, 18, 1, '1 至 2 人份經典款'),
    (105, 2, 'BG-002', '不鏽鋼細口手沖壺',           1280.00, 12, 1, '600ml 精準控水'),
    (106, 2, 'BG-003', '電子手沖秤',                  890.00,  0, 1, '含計時功能，目前缺貨'),
    (107, 3, 'TE-001', '蜜香紅茶葉',                  360.00, 22, 1, '台灣在地小葉種'),
    (108, 3, 'TE-002', '高山烏龍茶包',                300.00, 40, 1, '每盒 15 入'),
    (109, 3, 'TE-003', '冷泡玄米茶',                  260.00, 15, 0, NULL),
    (110, 4, 'BK-001', '焦糖肉桂捲',                  120.00, 20, 1, '每日限量出爐'),
    (111, 4, 'BK-002', '巴斯克乳酪蛋糕',              180.00, 14, 1, '單片冷藏包裝'),
    (112, 4, 'BK-003', '抹茶瑪德蓮',                   95.00, 30, 1, NULL);

INSERT INTO customers (customer_id, full_name, email, city, phone, member_tier, joined_at) VALUES
    (1, '林佳穎', 'chia-ying.lin@example.test',   '台北', '0912-100-001', 'gold',   '2025-01-10'),
    (2, '陳冠宇', 'kuan-yu.chen@example.test',    '台中', '0922-100-002', 'silver', '2025-02-14'),
    (3, '王雅婷', 'ya-ting.wang@example.test',    '高雄', NULL,           'gold',   '2025-03-05'),
    (4, '張家豪', 'chia-hao.chang@example.test',  '台北', '0933-100-004', 'basic',  '2025-04-20'),
    (5, '李怡君', 'yi-chun.lee@example.test',     '台南', '0955-100-005', 'silver', '2025-05-12'),
    (6, '黃志明', 'chih-ming.huang@example.test', NULL,   NULL,           'basic',  '2025-06-01'), -- 無訂單
    (7, '吳佩珊', 'pei-shan.wu@example.test',     '新竹', '0966-100-007', 'basic',  '2025-07-18'), -- 無訂單
    (8, '周柏翰', 'po-han.chou@example.test',     '台北', '0977-100-008', 'gold',   '2025-08-03');

INSERT INTO orders (order_id, customer_id, order_date, status, discount_amount, note) VALUES
    (1001, 1, '2026-01-05 09:30:00', 'shipped',    50.00, '請放警衛室'),
    (1002, 1, '2026-01-20 14:15:00', 'paid',        NULL, NULL),
    (1003, 2, '2026-01-22 11:00:00', 'shipped',     0.00, '需附發票'),
    (1004, 3, '2026-02-02 18:40:00', 'shipped',   100.00, NULL),
    (1005, 4, '2026-02-10 10:05:00', 'cancelled',   NULL, '重複下單'),
    (1006, 1, '2026-02-18 16:20:00', 'paid',       60.00, '急件'),
    (1007, 5, '2026-03-01 08:50:00', 'shipped',     NULL, NULL),
    (1008, 8, '2026-03-04 20:10:00', 'paid',      150.00, '送禮包裝'),
    (1009, 2, '2026-03-11 13:25:00', 'pending',     NULL, '等待匯款'),
    (1010, 3, '2026-03-15 17:00:00', 'shipped',     0.00, NULL),
    (1011, 8, '2026-03-22 12:10:00', 'shipped',    80.00, NULL),
    (1012, 4, '2026-03-28 19:30:00', 'pending',     NULL, '首次購買咖啡器材');

INSERT INTO order_items (order_id, product_id, quantity, unit_price) VALUES
    (1001, 101, 2,  480.00),
    (1001, 110, 2,  120.00),
    (1002, 103, 1,  380.00),
    (1002, 111, 1,  180.00),
    (1003, 104, 1,  590.00),
    (1003, 102, 1,  420.00),
    (1004, 105, 1, 1280.00),
    (1004, 101, 1,  480.00),
    (1005, 107, 1,  360.00),
    (1006, 102, 2,  420.00),
    (1006, 108, 1,  300.00),
    (1007, 107, 2,  360.00),
    (1007, 112, 2,   95.00),
    (1008, 105, 1, 1280.00),
    (1008, 104, 1,  590.00),
    (1008, 101, 2,  480.00),
    (1009, 108, 2,  300.00),
    (1010, 111, 2,  180.00),
    (1010, 110, 3,  120.00),
    (1011, 103, 3,  380.00),
    (1012, 104, 1,  590.00);

INSERT INTO departments (dept_id, dept_name) VALUES
    (10, '技術部 Engineering'),
    (20, '產品部 Product'),
    (30, '營運部 Operations'),
    (40, '法務部 Legal'); -- 刻意保留無員工部門，供 LEFT JOIN 練習

INSERT INTO employees (emp_id, emp_name, dept_id, manager_id, salary, bonus) VALUES
    (1, '林執行', 30, NULL, 95000.00, 15000.00),
    (2, '陳技術', 10,    1, 82000.00, 12000.00),
    (3, '吳後端', 10,    2, 65000.00,  8000.00),
    (4, '黃資料', 10,    2, 68000.00,     NULL),
    (5, '周產品', 20,    1, 75000.00, 10000.00),
    (6, '鄭設計', 20,    5, 58000.00,     0.00),
    (7, '蔡客服', 30,    1, 46000.00,     NULL),
    (8, '劉實習', 10,    3, 36000.00,     0.00);

-- -----------------------------------------------------------------------------
-- 3. 對應 1.1：查詢基本功（SELECT / WHERE / ORDER BY / LIMIT）
-- -----------------------------------------------------------------------------
SELECT
    product_id,
    product_name AS item_name,
    unit_price,
    stock_qty
FROM products
WHERE is_active = 1
  AND unit_price BETWEEN 300 AND 1000
ORDER BY unit_price DESC, product_id ASC
LIMIT 5 OFFSET 0;

SELECT DISTINCT city
FROM customers
WHERE city IS NOT NULL
ORDER BY city ASC;

-- 使用半開區間篩選 2026 年 1 月訂單（避免漏掉月底最後一天的時間戳記）
SELECT order_id, customer_id, order_date, status
FROM orders
WHERE order_date >= '2026-01-01'
  AND order_date <  '2026-02-01'
ORDER BY order_date;

-- -----------------------------------------------------------------------------
-- 4. 對應 1.2：整理與統計資料（GROUP BY / HAVING / ONLY_FULL_GROUP_BY）
-- -----------------------------------------------------------------------------
SELECT
    category_id,
    COUNT(*)                  AS active_product_count,
    ROUND(AVG(unit_price), 2) AS avg_price,
    MAX(unit_price)           AS max_price,
    MIN(unit_price)           AS min_price
FROM products
WHERE is_active = 1
GROUP BY category_id
HAVING AVG(unit_price) >= 300
ORDER BY avg_price DESC;

SELECT
    COUNT(*)                    AS total_rows,
    COUNT(description)          AS rows_with_desc,
    COUNT(DISTINCT category_id) AS distinct_categories
FROM products;

-- 錯誤示範（以下在 MySQL 8.4 / 9.7 預設 ONLY_FULL_GROUP_BY 下會發生 ERROR 1055，切勿直接執行）：
-- SELECT category_id, product_name, COUNT(*) FROM products GROUP BY category_id;
-- 舊寫法示範（GROUP BY 隱式排序已於 MySQL 8.0 移除，切勿使用）：
-- SELECT category_id, COUNT(*) FROM products GROUP BY category_id DESC;

-- -----------------------------------------------------------------------------
-- 5. 對應 1.3：多表關聯查詢（INNER / LEFT / RIGHT 改寫 / CROSS / Self Join）
-- -----------------------------------------------------------------------------
-- INNER JOIN
SELECT
    o.order_id,
    c.full_name,
    p.product_name,
    oi.quantity,
    oi.unit_price,
    oi.quantity * oi.unit_price AS line_amount
FROM orders AS o
INNER JOIN customers   AS c  ON c.customer_id = o.customer_id
INNER JOIN order_items AS oi ON oi.order_id   = o.order_id
INNER JOIN products    AS p  ON p.product_id  = oi.product_id
WHERE o.status = 'shipped'
ORDER BY o.order_id, p.product_id;

-- LEFT JOIN 反查從未下單的顧客
SELECT c.customer_id, c.full_name, c.city
FROM customers AS c
LEFT JOIN orders AS o ON o.customer_id = c.customer_id
WHERE o.order_id IS NULL
ORDER BY c.customer_id;

-- LEFT JOIN 統計所有顧客的已出貨訂單數（狀態條件放 ON，並用 COUNT(o.order_id)）
SELECT
    c.customer_id,
    c.full_name,
    COUNT(o.order_id) AS shipped_orders
FROM customers AS c
LEFT JOIN orders AS o
       ON o.customer_id = c.customer_id
      AND o.status = 'shipped'
GROUP BY c.customer_id, c.full_name
ORDER BY c.customer_id;

-- LEFT JOIN 查看無商品分類（實務上優先將 RIGHT JOIN 反轉改寫為此形式）
SELECT
    cat.category_id,
    cat.category_name,
    COUNT(p.product_id) AS product_count
FROM categories AS cat
LEFT JOIN products AS p ON p.category_id = cat.category_id
GROUP BY cat.category_id, cat.category_name
ORDER BY cat.category_id;

-- Self Join：查詢員工與直屬主管
SELECT
    e.emp_id,
    e.emp_name AS employee_name,
    COALESCE(m.emp_name, '（無直屬主管）') AS manager_name
FROM employees AS e
LEFT JOIN employees AS m ON m.emp_id = e.manager_id
ORDER BY e.emp_id;

-- CROSS JOIN 示範（刻意限制小範圍避免笛卡兒積暴增）
SELECT c.category_name, d.dept_name
FROM categories AS c
CROSS JOIN departments AS d
WHERE c.category_id <= 2
  AND d.dept_id <= 20
ORDER BY c.category_id, d.dept_id;

-- -----------------------------------------------------------------------------
-- 6. 對應 1.4：寫入與異動資料（DML 安全流程與 Row Alias）
-- -----------------------------------------------------------------------------
-- 新增一筆示範顧客（使用 INSERT ... AS new ... ON DUPLICATE KEY UPDATE 取代已棄用的 VALUES(col)）
INSERT INTO customers (customer_id, full_name, email, city, phone, member_tier, joined_at)
VALUES (9, '許雅雯', 'ya-wen.hsu@example.test', '桃園', '0988-100-009', 'basic', '2026-04-01') AS new
ON DUPLICATE KEY UPDATE
    city        = new.city,
    member_tier = new.member_tier;

-- 示範對唯一鍵重複的 order_items 使用 Row Alias（測試後隨即還原）
INSERT INTO order_items (order_id, product_id, quantity, unit_price)
VALUES (1002, 103, 2, 380.00) AS new
ON DUPLICATE KEY UPDATE
    quantity   = order_items.quantity + new.quantity,
    unit_price = new.unit_price;

-- 安全 UPDATE 三步驟示範：先 SELECT -> 再 UPDATE -> 再驗證
SELECT customer_id, full_name, member_tier
FROM customers
WHERE customer_id = 9;

UPDATE customers
SET member_tier = 'silver'
WHERE customer_id = 9;

SELECT customer_id, full_name, member_tier
FROM customers
WHERE customer_id = 9;

-- 安全 DELETE 還原示範資料（確保後續查詢結果與教材內文一致）
SELECT order_id, product_id, quantity, unit_price
FROM order_items
WHERE order_id = 1002 AND product_id = 103;

UPDATE order_items
SET quantity = 1
WHERE order_id = 1002 AND product_id = 103;

SELECT customer_id, full_name
FROM customers
WHERE customer_id = 9;

DELETE FROM customers
WHERE customer_id = 9;

-- 危險示範與已棄用寫法（一律放註解內，嚴禁隨意取消註解執行！）
-- UPDATE customers SET city = '台北';  -- 忘記 WHERE，整張表被覆寫！
-- DELETE FROM orders;                  -- 忘記 WHERE，整張表被清空！
-- INSERT INTO order_items (order_id, product_id, quantity, unit_price)
-- VALUES (1002, 103, 1, 380.00)
-- ON DUPLICATE KEY UPDATE unit_price = VALUES(unit_price); -- VALUES() 已棄用！

-- -----------------------------------------------------------------------------
-- 7. 對應 1.5：進階查詢技巧（Subquery / CTE / CASE WHEN / NULL 三值邏輯）
-- -----------------------------------------------------------------------------
-- 純量子查詢：高於全體平均單價的商品
SELECT product_id, product_name, unit_price
FROM products
WHERE unit_price > (SELECT AVG(unit_price) FROM products)
ORDER BY unit_price DESC;

-- 多段 CTE（WITH 語法）：統計每位顧客的有效訂單數與未扣折扣總消費金額
WITH valid_orders AS (
    SELECT order_id, customer_id, status
    FROM orders
    WHERE status <> 'cancelled'
),
customer_spend AS (
    SELECT
        vo.customer_id,
        COUNT(DISTINCT vo.order_id)      AS order_count,
        SUM(oi.quantity * oi.unit_price) AS gross_spend
    FROM valid_orders AS vo
    INNER JOIN order_items AS oi ON oi.order_id = vo.order_id
    GROUP BY vo.customer_id
)
SELECT
    c.customer_id,
    c.full_name,
    COALESCE(cs.order_count, 0)    AS order_count,
    COALESCE(cs.gross_spend, 0.00) AS gross_spend
FROM customers AS c
LEFT JOIN customer_spend AS cs ON cs.customer_id = c.customer_id
ORDER BY gross_spend DESC, c.customer_id ASC;

-- CASE WHEN：價格帶標示與條件計數
SELECT
    product_id,
    product_name,
    unit_price,
    CASE
        WHEN unit_price >= 800 THEN '高價位'
        WHEN unit_price >= 350 THEN '中價位'
        ELSE '親民價'
    END AS price_band
FROM products
ORDER BY unit_price DESC;

SELECT
    COUNT(*)                                              AS total_orders,
    SUM(CASE WHEN status = 'shipped'   THEN 1 ELSE 0 END) AS shipped_cnt,
    SUM(CASE WHEN status = 'paid'      THEN 1 ELSE 0 END) AS paid_cnt,
    SUM(CASE WHEN status = 'pending'   THEN 1 ELSE 0 END) AS pending_cnt,
    SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled_cnt
FROM orders;

-- NULL 三值邏輯：IS NULL、安全等號 <=>、COALESCE 與 IFNULL
SELECT
    emp_id,
    emp_name,
    bonus,
    COALESCE(bonus, 0.00) AS bonus_or_zero,
    IFNULL(bonus, 0.00)   AS bonus_ifnull,
    bonus <=> NULL        AS is_bonus_null_safe,
    bonus = 0.00          AS equals_zero_raw
FROM employees
ORDER BY emp_id;

-- NOT EXISTS 正確避開 NOT IN 遇到 NULL 的陷阱（找出不是任何人的主管之員工）
SELECT e.emp_id, e.emp_name
FROM employees AS e
WHERE NOT EXISTS (
    SELECT 1
    FROM employees AS sub
    WHERE sub.manager_id = e.emp_id
)
ORDER BY e.emp_id;

-- 陷阱對照（下列查詢因子查詢含 NULL，會回傳 0 筆）：
-- SELECT emp_id, emp_name FROM employees WHERE emp_id NOT IN (SELECT manager_id FROM employees);

-- =============================================================================
-- 8. 本章實作練習題（建議先自行作答，再對照下方註解內的參考解答）
-- =============================================================================
-- 練習 1：查詢所有「目前缺貨（stock_qty = 0）」或「已下架（is_active = 0）」的商品。
-- 練習 2：統計每個城市的顧客數量，並將 city 為 NULL 者顯示為「未填寫」。
-- 練習 3：查詢所有部門（含尚無員工的部門）的員工數與薪資總和（空部門薪資總和顯示 0.00）。
-- 練習 4：查詢「從未被任何非取消訂單購買過」的商品。
-- 練習 5：使用 CTE 計算每筆已出貨訂單的商品總金額（gross_amount），並扣除 discount_amount
--         （若為 NULL 視同 0）得出實付金額（net_amount）。
-- 練習 6：使用 NOT (bonus <=> 10000.00) 查詢獎金不是 10000 元（含 NULL）的所有員工。

-- --- 參考解答 ---
-- 解答 1：
-- SELECT product_id, product_name, stock_qty, is_active
-- FROM products
-- WHERE stock_qty = 0 OR is_active = 0
-- ORDER BY product_id;

-- 解答 2：
-- SELECT COALESCE(city, '未填寫') AS city_label, COUNT(*) AS customer_count
-- FROM customers
-- GROUP BY COALESCE(city, '未填寫')
-- ORDER BY customer_count DESC, city_label ASC;

-- 解答 3：
-- SELECT
--     d.dept_id,
--     d.dept_name,
--     COUNT(e.emp_id)              AS headcount,
--     COALESCE(SUM(e.salary), 0.00) AS total_salary
-- FROM departments AS d
-- LEFT JOIN employees AS e ON e.dept_id = d.dept_id
-- GROUP BY d.dept_id, d.dept_name
-- ORDER BY d.dept_id;

-- 解答 4：
-- SELECT p.product_id, p.product_name
-- FROM products AS p
-- WHERE NOT EXISTS (
--     SELECT 1
--     FROM order_items AS oi
--     INNER JOIN orders AS o ON o.order_id = oi.order_id
--     WHERE oi.product_id = p.product_id
--       AND o.status <> 'cancelled'
-- )
-- ORDER BY p.product_id;

-- 解答 5：
-- WITH shipped_gross AS (
--     SELECT
--         o.order_id,
--         SUM(oi.quantity * oi.unit_price) AS gross_amount,
--         COALESCE(o.discount_amount, 0.00) AS discount_amount
--     FROM orders AS o
--     INNER JOIN order_items AS oi ON oi.order_id = o.order_id
--     WHERE o.status = 'shipped'
--     GROUP BY o.order_id, o.discount_amount
-- )
-- SELECT
--     order_id,
--     gross_amount,
--     discount_amount,
--     gross_amount - discount_amount AS net_amount
-- FROM shipped_gross
-- ORDER BY order_id;

-- 解答 6：
-- SELECT emp_id, emp_name, bonus
-- FROM employees
-- WHERE NOT (bonus <=> 10000.00)
-- ORDER BY emp_id;

-- 清理指令（預設註解；若想移除本章練習庫再取消註解執行）
-- DROP DATABASE IF EXISTS mysql_lab_ch01;
```
