[回總覽](#/database/mysql/overview) | [實作練習庫總覽](#/database/mysql/labs/overview) | 對應章節：[第 4 章：索引原理與效能調校](#/database/mysql/chapters/04-indexing-and-performance)

# `04-indexing-and-performance.sql` — 第 4 章：索引原理與查詢效能調校

> [下載原始 `04-indexing-and-performance.sql` 檔案](mysql/labs/04-indexing-and-performance.sql)

```sql
-- =====================================================================
-- 實作腳本：第 4 章 索引原理與查詢效能調校
-- 對應章節：docs/chapters/04-indexing-and-performance.md
-- 適用版本：MySQL 8.4 LTS / MySQL 9.7 LTS
-- 測試資料庫：mysql_lab_ch04
-- 執行提醒：未註解區段已於 MySQL 8.4.13 與 9.7.4 實測（2026-12-26）；執行前請先啟動 MySQL 8.4 / 9.7。
-- 安全特性：單機順序執行不會發生錯誤、不會卡住，亦可在同一個資料庫重複執行（可重跑）。
--           資料生成採用低遞迴深度（深度 10）的 CROSS JOIN，不超過預設
--           cte_max_recursion_depth = 1000 上限。
-- =====================================================================

-- 1. 建立並切換至本章專屬測試資料庫（統一採用 utf8mb4 / utf8mb4_0900_ai_ci）
CREATE DATABASE IF NOT EXISTS mysql_lab_ch04
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_0900_ai_ci;

USE mysql_lab_ch04;

-- 2. 清理舊表（注意外鍵順序：先刪除子表 orders，再刪除父表 customers）
DROP TABLE IF EXISTS orders;
DROP TABLE IF EXISTS customers;

-- 3. 建立資料表（不使用已棄用的 INT 顯示寬度或 ZEROFILL）
CREATE TABLE customers (
    id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    email      VARCHAR(120)    NOT NULL,
    full_name  VARCHAR(80)     NOT NULL,
    city       VARCHAR(40)     NOT NULL,
    tier       VARCHAR(20)     NOT NULL DEFAULT 'standard',
    created_at DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uk_customers_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE orders (
    id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    order_no    VARCHAR(32)     NOT NULL,
    customer_id BIGINT UNSIGNED NOT NULL,
    status      VARCHAR(20)     NOT NULL,
    amount      DECIMAL(12, 2)  NOT NULL,
    note        VARCHAR(255)    NULL,
    created_at  DATETIME        NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_orders_order_no (order_no),
    -- 複合索引：符合最左前綴原則（customer_id 8 + status 82 + created_at 5 = 95 bytes）
    KEY idx_orders_cust_status_created (customer_id, status, created_at),
    -- 分頁與時間排序索引
    KEY idx_orders_created_id (created_at, id),
    CONSTRAINT fk_orders_customer FOREIGN KEY (customer_id) REFERENCES customers (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 4. 以低遞迴深度 CTE（0..9，遞迴深度僅 10）透過 CROSS JOIN 產生測試資料
--    - customers：200 筆（2 × 10 × 10）
--    - orders：2,000 筆（2 × 10 × 10 × 10）
--    （若想在更大量資料觀察計畫，可參考文末註解說明擴增。）
--    語法提醒：MySQL 的 CTE 必須寫在 INSERT INTO ... 之後、SELECT 之前；
--              寫成 WITH ... INSERT INTO ... SELECT 會發生 ERROR 1064。

INSERT INTO customers (email, full_name, city, tier, created_at)
WITH RECURSIVE digits AS (
    SELECT 0 AS d
    UNION ALL
    SELECT d + 1 FROM digits WHERE d < 9
),
seq_200 AS (
    SELECT (h.d * 100 + t.d * 10 + u.d) + 1 AS n
    FROM digits AS h
    CROSS JOIN digits AS t
    CROSS JOIN digits AS u
    WHERE h.d < 2
)
SELECT
    CONCAT('user', LPAD(n, 4, '0'), '@example.test'),
    CONCAT('測試客戶-', LPAD(n, 4, '0')),
    CASE (n % 5)
        WHEN 0 THEN '台北市'
        WHEN 1 THEN '新北市'
        WHEN 2 THEN '台中市'
        WHEN 3 THEN '台南市'
        ELSE '高雄市'
    END,
    CASE WHEN n % 10 = 0 THEN 'vip' ELSE 'standard' END,
    DATE_ADD('2025-01-01 09:00:00', INTERVAL n * 6 HOUR)
FROM seq_200
ORDER BY n;

INSERT INTO orders (order_no, customer_id, status, amount, note, created_at)
WITH RECURSIVE digits AS (
    SELECT 0 AS d
    UNION ALL
    SELECT d + 1 FROM digits WHERE d < 9
),
seq_2000 AS (
    SELECT (k.d * 1000 + h.d * 100 + t.d * 10 + u.d) + 1 AS n
    FROM digits AS k
    CROSS JOIN digits AS h
    CROSS JOIN digits AS t
    CROSS JOIN digits AS u
    WHERE k.d < 2
)
SELECT
    CONCAT('2025', LPAD(n, 6, '0')),
    ((n - 1) % 200) + 1,
    CASE (n % 7)
        WHEN 0 THEN 'cancelled'
        WHEN 1 THEN 'pending'
        WHEN 2 THEN 'shipped'
        ELSE 'paid'
    END,
    ROUND(100.00 + ((n * 73) % 5000) + ((n % 97) / 100), 2),
    CASE
        WHEN n % 25 = 0 THEN '急件，請優先出貨'
        WHEN n % 17 = 0 THEN '需附統一編號'
        ELSE NULL
    END,
    DATE_ADD('2025-01-01 00:00:00', INTERVAL n * 45 MINUTE)
FROM seq_2000
ORDER BY n;

-- 更新統計資訊，讓最佳化器的估算更貼近實際分布
ANALYZE TABLE customers, orders;

-- 確認資料筆數與索引結構
SELECT 'customers' AS table_name, COUNT(*) AS row_count FROM customers
UNION ALL
SELECT 'orders', COUNT(*) FROM orders;

SHOW INDEX FROM orders;

-- =====================================================================
-- 5. EXPLAIN 實戰觀察區（提醒：以下輸出結果須自行於 MySQL 執行觀察）
--    註：因資料表僅 2,000 筆，部分查詢的成本估算可能與百萬級大表略有差異，
--        請重點觀察 possible_keys、key、key_len 與 Extra 欄位。
-- =====================================================================

-- 9.7 的 EXPLAIN 預設輸出樹狀格式（TREE），8.4 預設為傳統表格；這裡統一為表格，兩版都能看到 key、key_len 等欄位
SET SESSION explain_format = 'TRADITIONAL';

-- 5.1 覆蓋索引（Using index，免回表）
EXPLAIN
SELECT id, customer_id, status, created_at
FROM orders
WHERE customer_id = 10
  AND status = 'paid'
  AND created_at >= '2025-02-01 00:00:00';

-- 5.2 需要回表（多選了未在 idx_orders_cust_status_created 內的 amount 與 note）
EXPLAIN
SELECT id, customer_id, status, amount, note
FROM orders
WHERE customer_id = 10
  AND status = 'paid'
  AND created_at >= '2025-02-01 00:00:00';

-- 5.3 最左前綴原則對照
--     (a) 只查第 1 欄（key_len 約 8）
EXPLAIN SELECT id, customer_id FROM orders WHERE customer_id = 10;
--     (b) 查第 1、2 欄（key_len 約 90；條件寫反順序仍可命中）
EXPLAIN SELECT id, customer_id, status FROM orders WHERE status = 'paid' AND customer_id = 10;
--     (c) 跳過第 2 欄只查第 1、3 欄（僅第 1 欄定位，第 3 欄可觀察 ICP）
EXPLAIN SELECT id, customer_id, created_at FROM orders WHERE customer_id = 10 AND created_at >= '2025-02-01 00:00:00';
--     (d) 範圍條件後的欄位無法繼續等值匹配
EXPLAIN SELECT id, customer_id, status FROM orders WHERE customer_id > 100 AND status = 'paid';

-- 5.4 索引失效 4 大常見寫法對照
--     (a) 欄位套用函式（無法利用 idx_orders_created_id）
EXPLAIN SELECT id, order_no, created_at FROM orders WHERE YEAR(created_at) = 2025 AND MONTH(created_at) = 2;
--         改寫為範圍條件
EXPLAIN SELECT id, order_no, created_at FROM orders WHERE created_at >= '2025-02-01 00:00:00' AND created_at < '2025-03-01 00:00:00';

--     (b) 前綴 % 萬用字元（無法利用 uk_orders_order_no）
EXPLAIN SELECT id, order_no FROM orders WHERE order_no LIKE '%0010';
--         後綴萬用字元可走索引範圍掃描
EXPLAIN SELECT id, order_no FROM orders WHERE order_no LIKE '20250001%';

--     (c) 隱式型態轉換（order_no 為 VARCHAR(32)，傳整數會導致索引失效）
EXPLAIN SELECT id, order_no FROM orders WHERE order_no = 2025000010;
--         傳字串保持型態一致（type = const）
EXPLAIN SELECT id, order_no FROM orders WHERE order_no = '2025000010';

--     (d) OR 一側無索引（note 無索引，易退化為全表掃描）
EXPLAIN SELECT id, customer_id, note FROM orders WHERE customer_id = 10 OR note = '急件，請優先出貨';

-- 5.5 三種 EXPLAIN 格式比較
EXPLAIN FORMAT=TREE
SELECT id, customer_id, status, created_at
FROM orders
WHERE customer_id = 10 AND status = 'paid';

EXPLAIN FORMAT=JSON
SELECT id, customer_id, status, created_at
FROM orders
WHERE customer_id = 10 AND status = 'paid';

-- 提醒：EXPLAIN ANALYZE 會「實際執行查詢」，在正式環境對慢查詢請務必謹慎！
-- 以下為本練習庫唯讀小表查詢，取消註解即可體驗實際與預估對照：
-- EXPLAIN ANALYZE
-- SELECT id, customer_id, status, created_at
-- FROM orders
-- WHERE customer_id = 10 AND status = 'paid';

-- =====================================================================
-- 6. 深分頁最佳化比較（示範 OFFSET = 1500，取 10 筆）
-- =====================================================================

-- 6.1 傳統深分頁（OFFSET 越大越慢，且易觸發大量無用回表）
EXPLAIN FORMAT=TREE
SELECT id, order_no, customer_id, status, amount, note, created_at
FROM orders
ORDER BY created_at DESC, id DESC
LIMIT 1500, 10;

-- 6.2 延遲關聯（Deferred Join）：先透過覆蓋索引取得 10 個 id，再回表 JOIN
EXPLAIN FORMAT=TREE
SELECT o.id, o.order_no, o.customer_id, o.status, o.amount, o.note, o.created_at
FROM orders AS o
INNER JOIN (
    SELECT id
    FROM orders
    ORDER BY created_at DESC, id DESC
    LIMIT 1500, 10
) AS page_ids ON o.id = page_ids.id
ORDER BY o.created_at DESC, o.id DESC;

-- 6.3 游標 / 鍵集分頁（Keyset / Cursor Pagination，最推薦）
--     假設上一頁最後一筆為 ('2025-02-01 00:00:00', 992)
--     created_at <= ... 讓索引直接定位到游標；括號內的 OR 再排除同時間、已看過的資料列。
EXPLAIN FORMAT=TREE
SELECT id, order_no, customer_id, status, amount, note, created_at
FROM orders
WHERE created_at <= '2025-02-01 00:00:00'
  AND (created_at < '2025-02-01 00:00:00' OR id < 992)
ORDER BY created_at DESC, id DESC
LIMIT 10;

-- 6.4 對照：列建構子（Row Constructor）寫法結果相同，但 MySQL 不會用它做索引範圍定位，
--     而是從索引尾端開始逐筆過濾（計畫顯示 Index scan，而非 Index range scan）。
EXPLAIN FORMAT=TREE
SELECT id, order_no, customer_id, status, amount, note, created_at
FROM orders
WHERE (created_at, id) < ('2025-02-01 00:00:00', 992)
ORDER BY created_at DESC, id DESC
LIMIT 10;

-- =====================================================================
-- 7. 慢查詢日誌參數檢視（唯讀，單機安全）
-- =====================================================================
SHOW VARIABLES WHERE Variable_name IN (
    'slow_query_log',
    'slow_query_log_file',
    'long_query_time',
    'log_queries_not_using_indexes',
    'log_throttle_queries_not_using_indexes'
);

/*
-- [選用] 動態開啟慢查詢日誌（需要系統管理權限；long_query_time 僅對新連線生效）
SET GLOBAL slow_query_log = 'ON';
SET GLOBAL long_query_time = 0.5;
SET GLOBAL log_queries_not_using_indexes = 'ON';
SET GLOBAL log_throttle_queries_not_using_indexes = 10;

-- 不需額外工具：直接用 sys 綱要彙整最耗時的 SQL 樣板
-- SELECT query, exec_count, total_latency, rows_examined FROM sys.statement_analysis LIMIT 10;

-- 終端機分析慢查詢日誌指令（預設檔名為 <主機名>-slow.log，請替換為實際 slow_query_log_file 路徑）
-- 注意：官方 Docker 映像檔不含 mysqldumpslow 與 perl，請先 docker cp 取出日誌，再於裝有該工具的主機執行。
-- mysqldumpslow -s t -t 10 ./mysql-slow.log
-- mysqldumpslow -s c -t 10 ./mysql-slow.log

-- [選用] MySQL 9.7 LTS 社群版 Hypergraph Optimizer 評估（僅建議於測試環境比較）
-- SET SESSION optimizer_switch = 'hypergraph_optimizer=on';
-- EXPLAIN FORMAT=TREE
-- SELECT c.city, COUNT(*) AS order_cnt, SUM(o.amount) AS total_amount
-- FROM customers AS c
-- INNER JOIN orders AS o ON c.id = o.customer_id
-- WHERE o.status = 'paid'
-- GROUP BY c.city;
-- SET SESSION optimizer_switch = 'hypergraph_optimizer=off';

-- [選用] 若想用單一遞迴 CTE 產生超過 1000 筆資料（例如 10000 筆），
--        需先於工作階段調高上限，以免觸發 Error 3636 (Recursive query aborted)：
-- SET SESSION cte_max_recursion_depth = 10000;
*/

-- =====================================================================
-- 8. 課後練習題（請自行撰寫 SQL 並用 EXPLAIN 驗證）
-- =====================================================================
-- 練習 1：撰寫一條查詢，找出 customer_id = 15 且狀態為 'shipped' 的所有訂單，
--         回傳 id、customer_id、status、created_at，並確認 Extra 出現 Using index。
-- 練習 2：將下列「會讓索引失效」的查詢改寫成能走索引的形式：
--         SELECT id, order_no FROM orders WHERE order_no = 2025000500;
--         SELECT id, created_at FROM orders WHERE DATE(created_at) = '2025-01-15';
-- 練習 3：若業務高頻查詢為「依 status 篩選並依 amount 降冪排序取前 20 筆」，
--         請問應該新增什麼複合索引？欄位順序如何安排？
-- 練習 4：實作游標分頁：先查出最新 5 筆訂單（ORDER BY created_at DESC, id DESC LIMIT 5），
--         記下第 5 筆的 (created_at, id)，再撰寫查詢取出緊接著的下 5 筆。

/*
-- ---------------------------------------------------------------------
-- 參考解答
-- ---------------------------------------------------------------------
-- 練習 1：
EXPLAIN
SELECT id, customer_id, status, created_at
FROM orders
WHERE customer_id = 15 AND status = 'shipped';

-- 練習 2：
EXPLAIN
SELECT id, order_no
FROM orders
WHERE order_no = '2025000500';

EXPLAIN
SELECT id, created_at
FROM orders
WHERE created_at >= '2025-01-15 00:00:00'
  AND created_at <  '2025-01-16 00:00:00';

-- 練習 3：
-- 應建立 (status, amount) 複合索引：等值條件 status 放前面，範圍／排序欄位 amount 放後面。
-- CREATE INDEX idx_orders_status_amount ON orders (status, amount);
-- 若查詢只需要 id, status, amount，該索引亦兼顧覆蓋索引。

-- 練習 4：
SELECT id, created_at
FROM orders
ORDER BY created_at DESC, id DESC
LIMIT 5;
-- 假設第 5 筆回傳值為 (@last_created, @last_id)，代入下式：
-- SELECT id, order_no, amount, created_at
-- FROM orders
-- WHERE created_at <= @last_created
--   AND (created_at < @last_created OR id < @last_id)
-- ORDER BY created_at DESC, id DESC
-- LIMIT 5;
*/

-- =====================================================================
-- 9. 清理練習環境（預設註解，避免誤刪；確認不再需要時才取消註解執行）
-- =====================================================================
-- DROP DATABASE IF EXISTS mysql_lab_ch04;
```
