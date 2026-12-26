[回總覽](#/database/mysql/overview) | [實作練習庫總覽](#/database/mysql/labs/overview) | 對應章節：[第 3 章：進階語法與物件](#/database/mysql/chapters/03-advanced-sql-and-objects)

# `03-advanced-sql-and-objects.sql` — 第 3 章：MySQL 進階語法與資料庫物件

> [下載原始 `03-advanced-sql-and-objects.sql` 檔案](mysql/labs/03-advanced-sql-and-objects.sql)

```sql
-- =============================================================================
-- MySQL 完整自學教材 — 第 3 章實作腳本：MySQL 進階語法與資料庫物件
-- 適用版本：MySQL 8.4 LTS / MySQL 9.7 LTS
-- 測試資料庫：mysql_lab_ch03
-- 執行狀態提醒：未註解區段已於 MySQL 8.4.13 與 9.7.4 實測（2026-12-26）；執行前請先啟動
--               MySQL 8.4 或 9.7 LTS。
-- 工具提醒：本腳本包含 DELIMITER $$ 區段（用於 Procedure / Function / Trigger）。
--   - mysql CLI / MySQL Workbench：直接整份執行即可。
--   - DBeaver：請使用「執行 SQL 腳本」（Alt+X），勿單獨反白部分內含 ; 的區段；
--              如遇工具解析差異，請於 DBeaver SQL 編輯器設定確認啟用 script delimiter。
-- 重跑安全性：先 DROP TRIGGER/PROCEDURE/FUNCTION/VIEW/TABLE IF EXISTS，可安全重跑。
-- =============================================================================

CREATE DATABASE IF NOT EXISTS mysql_lab_ch03
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_0900_ai_ci;

USE mysql_lab_ch03;

-- -----------------------------------------------------------------------------
-- 1. 清理既有物件與資料表（注意依賴與外鍵順序）
-- -----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_orders_after_status_update;
DROP TRIGGER IF EXISTS trg_customers_before_insert;
DROP PROCEDURE IF EXISTS sp_update_order_status;
DROP PROCEDURE IF EXISTS sp_get_dept_top_earners;
DROP FUNCTION IF EXISTS fn_get_customer_order_count;
DROP FUNCTION IF EXISTS fn_calc_discount_price;

DROP VIEW IF EXISTS v_dept_salary_summary;
DROP VIEW IF EXISTS v_paid_orders_editable;
DROP VIEW IF EXISTS v_customer_public;

DROP TABLE IF EXISTS order_status_audit;
DROP TABLE IF EXISTS vip_blacklist;
DROP TABLE IF EXISTS login_logs;
DROP TABLE IF EXISTS raw_contacts;
DROP TABLE IF EXISTS number_seq;
DROP TABLE IF EXISTS orders;
DROP TABLE IF EXISTS customers;
DROP TABLE IF EXISTS employees;
DROP TABLE IF EXISTS departments;

-- -----------------------------------------------------------------------------
-- 2. 建立測試資料表與輕量範例資料
-- -----------------------------------------------------------------------------
CREATE TABLE departments (
    dept_id   INT UNSIGNED NOT NULL AUTO_INCREMENT,
    dept_name VARCHAR(50)  NOT NULL,
    PRIMARY KEY (dept_id),
    UNIQUE KEY uk_departments_name (dept_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE employees (
    emp_id    BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    emp_name  VARCHAR(60)     NOT NULL,
    dept_id   INT UNSIGNED    NOT NULL,
    salary    DECIMAL(12, 2)  NOT NULL,
    hire_date DATE            NOT NULL,
    PRIMARY KEY (emp_id),
    CONSTRAINT fk_employees_dept
        FOREIGN KEY (dept_id) REFERENCES departments (dept_id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_employees_salary CHECK (salary > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE customers (
    customer_id   BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    customer_name VARCHAR(60)     NOT NULL,
    email         VARCHAR(160)    NOT NULL,
    city          VARCHAR(30)     NOT NULL,
    registered_at DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (customer_id),
    UNIQUE KEY uk_customers_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE orders (
    order_id     BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    customer_id  BIGINT UNSIGNED NOT NULL,
    order_date   DATE            NOT NULL,
    total_amount DECIMAL(12, 2)  NOT NULL,
    status       VARCHAR(20)     NOT NULL DEFAULT 'pending',
    PRIMARY KEY (order_id),
    CONSTRAINT fk_orders_customer
        FOREIGN KEY (customer_id) REFERENCES customers (customer_id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_orders_status CHECK (status IN ('pending', 'paid', 'shipped', 'cancelled')),
    CONSTRAINT chk_orders_amount CHECK (total_amount >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE order_status_audit (
    audit_id   BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    order_id   BIGINT UNSIGNED NOT NULL,
    old_status VARCHAR(20)     NOT NULL,
    new_status VARCHAR(20)     NOT NULL,
    changed_at DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (audit_id),
    CONSTRAINT fk_audit_order
        FOREIGN KEY (order_id) REFERENCES orders (order_id)
        ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE vip_blacklist (
    entry_id    INT UNSIGNED    NOT NULL AUTO_INCREMENT PRIMARY KEY,
    customer_id BIGINT UNSIGNED NULL COMMENT '刻意允許 NULL 以演示 NOT IN 陷阱',
    reason      VARCHAR(100)    NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE login_logs (
    log_id      BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    customer_id BIGINT UNSIGNED NOT NULL,
    login_date  DATE            NOT NULL,
    UNIQUE KEY uk_login_daily (customer_id, login_date),
    CONSTRAINT fk_login_customer
        FOREIGN KEY (customer_id) REFERENCES customers (customer_id)
        ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE raw_contacts (
    row_id     INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    email      VARCHAR(160) NOT NULL,
    created_at DATETIME     NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE number_seq (
    id  INT UNSIGNED NOT NULL PRIMARY KEY,
    num INT          NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 寫入測試資料
INSERT INTO departments (dept_name) VALUES ('研發部'), ('行銷部'), ('業務部');

INSERT INTO employees (emp_name, dept_id, salary, hire_date) VALUES
    ('林志明', 1, 95000.00, '2022-03-01'),
    ('王詩涵', 1, 95000.00, '2022-06-15'),
    ('陳冠宇', 1, 82000.00, '2023-01-10'),
    ('黃郁婷', 1, 70000.00, '2024-02-20'),
    ('張家豪', 2, 68000.00, '2021-11-05'),
    ('李佳蓉', 2, 62000.00, '2023-04-12'),
    ('吳承翰', 2, 62000.00, '2023-08-01'),
    ('劉佩珊', 2, 54000.00, '2025-01-03'),
    ('蔡宗佑', 3, 78000.00, '2022-09-18'),
    ('鄭雅心', 3, 66000.00, '2023-07-22');

INSERT INTO customers (customer_name, email, city) VALUES
    ('王小明', 'ming@example.com', '台北市'),
    ('陳美華', 'meihua@example.com', '高雄市'),
    ('林志豪', 'chihhao@example.com', '台中市'),
    ('張雅雯', 'yawen@example.com', '新北市'),
    ('黃建宇', 'jianyu@example.com', '台南市');

INSERT INTO orders (customer_id, order_date, total_amount, status) VALUES
    (1, '2026-03-01', 1500.00, 'paid'),
    (2, '2026-03-01', 1200.00, 'paid'),
    (3, '2026-03-02', 3000.00, 'paid'),
    (1, '2026-03-03', 2400.00, 'paid'),
    (4, '2026-03-04',    0.00, 'cancelled'),
    (2, '2026-03-05', 1800.00, 'paid'),
    (5, '2026-03-06', 2700.00, 'pending'),
    (1, '2026-03-07', 3600.00, 'paid');

-- 刻意放入一筆 customer_id 為 NULL 的資料，演示 NOT IN 陷阱
INSERT INTO vip_blacklist (customer_id, reason) VALUES
    (5, '測試黑名單'),
    (NULL, '未綁定會員編號的舊異常紀錄');

INSERT INTO login_logs (customer_id, login_date) VALUES
    (1, '2026-03-01'), (1, '2026-03-02'), (1, '2026-03-03'), (1, '2026-03-04'),
    (1, '2026-03-07'), (1, '2026-03-08'),
    (2, '2026-03-02'), (2, '2026-03-04'), (2, '2026-03-05'), (2, '2026-03-06');

INSERT INTO raw_contacts (email, created_at) VALUES
    ('a@example.com', '2026-01-01 10:00:00'),
    ('a@example.com', '2026-01-02 11:00:00'),
    ('b@example.com', '2026-01-03 09:30:00'),
    ('c@example.com', '2026-01-04 08:00:00'),
    ('c@example.com', '2026-01-05 15:00:00'),
    ('c@example.com', '2026-01-06 16:00:00');

INSERT INTO number_seq (id, num) VALUES
    (1, 5), (2, 5), (3, 5), (4, 2), (5, 7), (6, 7), (7, 8), (8, 8), (9, 8), (10, 8);

-- -----------------------------------------------------------------------------
-- 3.1 視窗函式（Window Functions）示範
-- -----------------------------------------------------------------------------

-- [A] ROW_NUMBER / RANK / DENSE_RANK / NTILE 對照（含命名視窗 WINDOW）
SELECT
    d.dept_name,
    e.emp_name,
    e.salary,
    ROW_NUMBER() OVER w_seq AS row_num,
    RANK()       OVER w     AS rnk,
    DENSE_RANK() OVER w     AS dense_rnk,
    NTILE(2)     OVER w_seq AS dept_half
FROM employees AS e
INNER JOIN departments AS d ON d.dept_id = e.dept_id
WINDOW
    -- 排名只看薪資，同薪才會並列；若加上 emp_id，RANK / DENSE_RANK 會變得和 ROW_NUMBER 一樣
    w     AS (PARTITION BY e.dept_id ORDER BY e.salary DESC),
    -- 需要固定順序的函式才加上 emp_id 破同分
    w_seq AS (PARTITION BY e.dept_id ORDER BY e.salary DESC, e.emp_id ASC)
ORDER BY d.dept_name, row_num;

-- [B] Top-N per group：取出各部門前 2 個最高薪資等級的所有員工
WITH ranked_emp AS (
    SELECT
        d.dept_name,
        e.emp_name,
        e.salary,
        DENSE_RANK() OVER (PARTITION BY e.dept_id ORDER BY e.salary DESC) AS dense_rnk
    FROM employees AS e
    INNER JOIN departments AS d ON d.dept_id = e.dept_id
)
SELECT dept_name, emp_name, salary, dense_rnk
FROM ranked_emp
WHERE dense_rnk <= 2
ORDER BY dept_name, dense_rnk, salary DESC;

-- [C] ROWS vs RANGE 框架差異示範（2026-03-01 同日有兩筆已付款訂單！）
SELECT
    order_id,
    order_date,
    total_amount,
    SUM(total_amount) OVER (
        ORDER BY order_date
        RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
    ) AS running_range_default,
    SUM(total_amount) OVER (
        ORDER BY order_date, order_id
        ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
    ) AS running_rows_exact
FROM orders
WHERE status = 'paid'
ORDER BY order_date, order_id;

-- [D] 每日營收：累計加總、近 3 日滑動平均、LAG/LEAD 與成長率
WITH daily_rev AS (
    SELECT
        order_date,
        SUM(total_amount) AS rev
    FROM orders
    WHERE status = 'paid'
    GROUP BY order_date
)
SELECT
    order_date,
    rev,
    SUM(rev) OVER (
        ORDER BY order_date
        ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
    ) AS running_total,
    ROUND(AVG(rev) OVER (
        ORDER BY order_date
        ROWS BETWEEN 2 PRECEDING AND CURRENT ROW
    ), 2) AS moving_avg_3d,
    LAG(rev, 1)  OVER (ORDER BY order_date) AS prev_rev,
    LEAD(rev, 1) OVER (ORDER BY order_date) AS next_rev,
    ROUND(
        (rev - LAG(rev, 1) OVER (ORDER BY order_date)) * 100.0
        / NULLIF(LAG(rev, 1) OVER (ORDER BY order_date), 0),
        2
    ) AS pct_change
FROM daily_rev
ORDER BY order_date;

-- -----------------------------------------------------------------------------
-- 3.2 檢視表（View）示範
-- -----------------------------------------------------------------------------

-- 權限隔離與封裝：隱藏 email
CREATE OR REPLACE ALGORITHM = MERGE SQL SECURITY INVOKER VIEW v_customer_public AS
SELECT customer_id, customer_name, city, registered_at
FROM customers;

-- 可更新檢視表 + WITH CASCADED CHECK OPTION
CREATE OR REPLACE VIEW v_paid_orders_editable AS
SELECT order_id, customer_id, order_date, total_amount, status
FROM orders
WHERE status = 'paid'
WITH CASCADED CHECK OPTION;

-- 聚合檢視表（不可更新，僅供報表查詢）
CREATE OR REPLACE VIEW v_dept_salary_summary AS
SELECT
    d.dept_name,
    COUNT(e.emp_id)         AS headcount,
    ROUND(AVG(e.salary), 2) AS avg_salary,
    MAX(e.salary)           AS max_salary
FROM departments AS d
LEFT JOIN employees AS e ON e.dept_id = d.dept_id
GROUP BY d.dept_id, d.dept_name;

SELECT * FROM v_customer_public ORDER BY customer_id;
SELECT * FROM v_paid_orders_editable ORDER BY order_date, order_id;
SELECT * FROM v_dept_salary_summary ORDER BY dept_name;

-- 若取消下列註解執行，將因 WITH CHECK OPTION 觸發 ERROR 1369：
-- INSERT INTO v_paid_orders_editable (customer_id, order_date, total_amount, status)
-- VALUES (1, '2026-03-10', 999.00, 'pending');

-- -----------------------------------------------------------------------------
-- 3.3 預存程序、函式與觸發程序（使用 DELIMITER $$）
--     注意：MySQL 8.4 / 9.7 LTS 預設啟用 Binlog 且
--           log_bin_trust_function_creators = 0，建立 Function 必須宣告
--           DETERMINISTIC / NO SQL / READS SQL DATA 至少其一！
-- -----------------------------------------------------------------------------
DELIMITER $$

-- 自訂函式 1：純計算，宣告 DETERMINISTIC 與 NO SQL
CREATE FUNCTION fn_calc_discount_price(
    p_price DECIMAL(12, 2),
    p_discount_rate DECIMAL(5, 4)
)
RETURNS DECIMAL(12, 2)
DETERMINISTIC
NO SQL
BEGIN
    RETURN ROUND(p_price * (1 - p_discount_rate), 2);
END$$

-- 自訂函式 2：查詢資料表，必須宣告 READS SQL DATA（不可假裝 DETERMINISTIC）
CREATE FUNCTION fn_get_customer_order_count(p_customer_id BIGINT UNSIGNED)
RETURNS INT
READS SQL DATA
BEGIN
    DECLARE v_cnt INT DEFAULT 0;
    SELECT COUNT(*) INTO v_cnt
    FROM orders
    WHERE customer_id = p_customer_id;
    RETURN v_cnt;
END$$

-- 觸發程序 1：BEFORE INSERT 正規化輸入 email 為小寫去空白
CREATE TRIGGER trg_customers_before_insert
BEFORE INSERT ON customers
FOR EACH ROW
BEGIN
    SET NEW.email = LOWER(TRIM(NEW.email));
END$$

-- 觸發程序 2：AFTER UPDATE 寫入訂單狀態異動至稽核表（不修改 orders 本身）
CREATE TRIGGER trg_orders_after_status_update
AFTER UPDATE ON orders
FOR EACH ROW
BEGIN
    IF OLD.status <> NEW.status THEN
        INSERT INTO order_status_audit (order_id, old_status, new_status)
        VALUES (NEW.order_id, OLD.status, NEW.status);
    END IF;
END$$

-- 預存程序 1：查詢指定部門薪資前 N 高（示範 IN 參數與 CTE 結合）
CREATE PROCEDURE sp_get_dept_top_earners(
    IN p_dept_name VARCHAR(50),
    IN p_top_n     INT
)
BEGIN
    WITH dept_ranked AS (
        SELECT
            e.emp_name,
            e.salary,
            ROW_NUMBER() OVER (ORDER BY e.salary DESC, e.emp_id ASC) AS rn
        FROM employees AS e
        INNER JOIN departments AS d ON d.dept_id = e.dept_id
        WHERE d.dept_name = p_dept_name
    )
    SELECT emp_name, salary, rn
    FROM dept_ranked
    WHERE rn <= p_top_n
    ORDER BY rn;
END$$

-- 預存程序 2：更新訂單狀態並透過 OUT 參數回傳影響列數（會連帶觸發稽核觸發程序）
CREATE PROCEDURE sp_update_order_status(
    IN  p_order_id   BIGINT UNSIGNED,
    IN  p_new_status VARCHAR(20),
    OUT p_affected   INT
)
BEGIN
    UPDATE orders
    SET status = p_new_status
    WHERE order_id = p_order_id;
    SET p_affected = ROW_COUNT();
END$$

DELIMITER ;

-- 驗證函式、預存程序與觸發程序
SELECT
    fn_calc_discount_price(1000.00, 0.1500) AS discounted_price,
    fn_get_customer_order_count(1)          AS customer_1_orders;

CALL sp_get_dept_top_earners('研發部', 2);

SET @affected = 0;
CALL sp_update_order_status(7, 'paid', @affected);
SELECT @affected AS affected_rows;

-- 觀察觸發程序寫入的稽核紀錄
SELECT * FROM order_status_audit ORDER BY audit_id;

-- -----------------------------------------------------------------------------
-- 3.4 實戰刷題驗收（LENGTH、日期運算、NULL 陷阱、連號、去重複）
-- -----------------------------------------------------------------------------

-- [1] LENGTH (位元組) vs CHAR_LENGTH (字元數) in utf8mb4
SELECT
    sample_text,
    CHAR_LENGTH(sample_text) AS char_len,
    LENGTH(sample_text)      AS byte_len
FROM (
    SELECT 'abc' AS sample_text
    UNION ALL SELECT '資料庫'
    UNION ALL SELECT '🚀'
    UNION ALL SELECT '𠮷'
) AS t;

-- [2] 日期運算：DATE_ADD、DATEDIFF vs TIMESTAMPDIFF（注意參數順序相反！）、DATE_TRUNC 替代法
SELECT
    DATE_ADD('2026-03-01', INTERVAL 7 DAY)                                          AS plus_7_days,
    DATEDIFF('2026-03-02 00:05:00', '2026-03-01 23:55:00')                          AS datediff_ignores_time,
    TIMESTAMPDIFF(DAY, '2026-03-01 23:55:00', '2026-03-02 00:05:00')                AS timestampdiff_full_days,
    CAST(DATE_FORMAT('2026-03-19 14:35:20', '%Y-%m-01') AS DATE)                    AS trunc_to_month,
    DATE_SUB(DATE('2026-03-19 14:35:20'), INTERVAL DAYOFMONTH('2026-03-19') - 1 DAY) AS trunc_month_alt,
    CAST(DATE_FORMAT('2026-03-19 14:35:20', '%Y-%m-%d %H:00:00') AS DATETIME)       AS trunc_to_hour;

-- [3] NULL 陷阱：NOT IN (含 NULL 子查詢) 會回傳 0 筆 vs NOT EXISTS 正常回傳
SELECT customer_id, customer_name
FROM customers
WHERE customer_id NOT IN (SELECT customer_id FROM vip_blacklist);

SELECT c.customer_id, c.customer_name
FROM customers AS c
WHERE NOT EXISTS (
    SELECT 1
    FROM vip_blacklist AS b
    WHERE b.customer_id = c.customer_id
)
ORDER BY c.customer_id;

-- [4] COUNT(*) vs COUNT(col) vs AVG(col) vs AVG(COALESCE(col, 0))
SELECT
    COUNT(*)                        AS total_rows,
    COUNT(customer_id)              AS non_null_ids,
    AVG(customer_id)                AS avg_ignore_null,
    AVG(COALESCE(customer_id, 0))   AS avg_treat_null_as_zero
FROM vip_blacklist;

-- [5] 經典題型：連續登入至少 3 天（Gaps & Islands）
WITH numbered AS (
    SELECT
        customer_id,
        login_date,
        ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY login_date) AS rn
    FROM login_logs
),
grouped AS (
    SELECT
        customer_id,
        login_date,
        DATE_SUB(login_date, INTERVAL rn DAY) AS grp_date
    FROM numbered
)
SELECT
    customer_id,
    MIN(login_date) AS streak_start,
    MAX(login_date) AS streak_end,
    COUNT(*)        AS streak_days
FROM grouped
GROUP BY customer_id, grp_date
HAVING COUNT(*) >= 3
ORDER BY customer_id, streak_start;

-- [6] 經典題型：找出連續出現至少 3 次的相同數字
WITH seq_lag AS (
    SELECT
        id,
        num,
        LAG(num, 1) OVER (ORDER BY id) AS prev_1,
        LAG(num, 2) OVER (ORDER BY id) AS prev_2
    FROM number_seq
)
SELECT DISTINCT num AS consecutive_num
FROM seq_lag
WHERE num = prev_1 AND num = prev_2
ORDER BY consecutive_num;

-- [7] 經典題型：去重複檢視（每個 email 僅保留最早建立的一筆）
WITH ranked_contacts AS (
    SELECT
        row_id,
        email,
        created_at,
        ROW_NUMBER() OVER (PARTITION BY email ORDER BY created_at ASC, row_id ASC) AS rn
    FROM raw_contacts
)
SELECT row_id, email, created_at
FROM ranked_contacts
WHERE rn = 1
ORDER BY row_id;

-- -----------------------------------------------------------------------------
-- 4. 課後練習題（請自行撰寫 SQL 後，再核對下方註解參考解答）
-- -----------------------------------------------------------------------------
-- 練習 1：利用視窗函式列出所有員工的薪資，以及「該員工薪資與其所屬部門最高薪資的差額」。
-- 練習 2：使用 LEAD() 找出 login_logs 中，同一位客戶「相鄰兩次登入間隔超過 1 天」的日期區間。
-- 練習 3：改寫 3.4 的 NOT EXISTS 查詢，用 LEFT JOIN ... WHERE ... IS NULL 達到完全相同效果。
-- 練習 4：建立一個檢視表 v_monthly_paid_rev，統計每個月（以 DATE_FORMAT 截斷）已付款
--         訂單的筆數與總金額。
-- 練習 5：寫一個自訂函式 fn_email_domain(p_email VARCHAR(160)) 回傳 Email @ 後方的網域名稱，
--         別忘了標註適合的 Binlog 特性宣告！

-- -----------------------------------------------------------------------------
-- 5. 練習題參考解答（註解區塊）
-- -----------------------------------------------------------------------------
/*
-- 參考解答 1：
SELECT
    d.dept_name,
    e.emp_name,
    e.salary,
    MAX(e.salary) OVER (PARTITION BY e.dept_id) AS dept_max_salary,
    MAX(e.salary) OVER (PARTITION BY e.dept_id) - e.salary AS gap_to_max
FROM employees AS e
INNER JOIN departments AS d ON d.dept_id = e.dept_id
ORDER BY d.dept_name, gap_to_max ASC;

-- 參考解答 2：
WITH next_login AS (
    SELECT
        customer_id,
        login_date,
        LEAD(login_date, 1) OVER (PARTITION BY customer_id ORDER BY login_date) AS next_date
    FROM login_logs
)
SELECT
    customer_id,
    login_date,
    next_date,
    DATEDIFF(next_date, login_date) AS days_gap
FROM next_login
WHERE next_date IS NOT NULL
  AND DATEDIFF(next_date, login_date) > 1
ORDER BY customer_id, login_date;

-- 參考解答 3：
SELECT c.customer_id, c.customer_name
FROM customers AS c
LEFT JOIN vip_blacklist AS b ON b.customer_id = c.customer_id
WHERE b.customer_id IS NULL
ORDER BY c.customer_id;

-- 參考解答 4：
CREATE OR REPLACE VIEW v_monthly_paid_rev AS
SELECT
    DATE_FORMAT(order_date, '%Y-%m') AS ym,
    COUNT(*)                         AS order_cnt,
    SUM(total_amount)                AS total_rev
FROM orders
WHERE status = 'paid'
GROUP BY DATE_FORMAT(order_date, '%Y-%m');

-- 參考解答 5：
DELIMITER $$
CREATE FUNCTION fn_email_domain(p_email VARCHAR(160))
RETURNS VARCHAR(160)
DETERMINISTIC
NO SQL
BEGIN
    IF p_email IS NULL OR LOCATE('@', p_email) = 0 THEN
        RETURN NULL;
    END IF;
    RETURN LOWER(SUBSTRING_INDEX(p_email, '@', -1));
END$$
DELIMITER ;
SELECT fn_email_domain('Alice@Example.COM');
*/

-- -----------------------------------------------------------------------------
-- 6. 清理測試資料庫（預設註解掉，練習結束確認無誤後可手動取消註解執行）
-- -----------------------------------------------------------------------------
-- DROP DATABASE IF EXISTS mysql_lab_ch03;
```
