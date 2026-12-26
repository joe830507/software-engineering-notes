# MySQL 8.4 / 9.7 語法速查表

> **適用版本**：MySQL 8.4 LTS / MySQL 9.7 LTS（預設儲存引擎 InnoDB、預設字元集 `utf8mb4`、預設字元定序 `utf8mb4_0900_ai_ci`）  
> **實測狀態**：本表以語法對照為主，範例資料表為示意名稱，未逐段執行；標註「`示意輸出（尚未經本機 MySQL 實測）`」的輸出僅供理解格式。

## 快速導覽

| 類別 | 對應連結 |
| --- | --- |
| 學習總覽 | [總覽 README](#/database/mysql/overview) |
| 基礎與查詢 | [第 0 章 環境準備](#/database/mysql/chapters/00-environment-setup)（[Lab 00](#/database/mysql/labs/00-setup-verify)）｜[第 1 章 SQL 查詢與 DML](#/database/mysql/chapters/01-sql-basics-and-dml)（[Lab 01](#/database/mysql/labs/01-sql-basics-and-dml)） |
| 設計與進階物件 | [第 2 章 資料表設計與型態](#/database/mysql/chapters/02-schema-design-and-types)（[Lab 02](#/database/mysql/labs/02-schema-design-and-types)）｜[第 3 章 進階語法與資料庫物件](#/database/mysql/chapters/03-advanced-sql-and-objects)（[Lab 03](#/database/mysql/labs/03-advanced-sql-and-objects)） |
| 效能、交易與維運 | [第 4 章 索引與效能調校](#/database/mysql/chapters/04-indexing-and-performance)｜[第 5 章 InnoDB、交易與鎖](#/database/mysql/chapters/05-innodb-transactions-and-locks)｜[第 6 章 維運與架構](#/database/mysql/chapters/06-operations-and-architecture) |
| 全部實作腳本 | [Labs 索引](#/database/mysql/labs/overview) |
| 同層速查手冊 | [索引與 EXPLAIN 速查](#/database/mysql/cheatsheets/explain-and-indexing)｜[版本演進與避坑速查](#/database/mysql/cheatsheets/mysql-pitfalls) |

---

> **範例資料表說明**：本表的 `users`、`orders`、`items` 等為示意名稱，用來對照語法，並未附建表資料，無法直接整段執行；要動手練習請使用 [Labs](#/database/mysql/labs/overview)。

## 1. DDL（資料定義語言，Data Definition Language）

> **注意**：DDL 在 MySQL 中會觸發**隱式提交（Implicit Commit）**，執行前會自動提交當前未完成的交易（Transaction），無法透過 `ROLLBACK` 回復。

### 資料庫與資料表操作

```sql
-- 建立資料庫（統一使用 utf8mb4 + utf8mb4_0900_ai_ci）
CREATE DATABASE IF NOT EXISTS app_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_0900_ai_ci;

USE app_db;

-- 建立資料表（示範主鍵、唯一鍵、外鍵、CHECK 約束）
CREATE TABLE orders (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主鍵',
  order_no    VARCHAR(32)     NOT NULL COMMENT '訂單編號',
  user_id     BIGINT UNSIGNED NOT NULL COMMENT '使用者 ID',
  amount      DECIMAL(12, 2)  NOT NULL COMMENT '訂單金額（勿用 FLOAT）',
  status      VARCHAR(20)     NOT NULL DEFAULT 'pending' COMMENT '狀態',
  created_at  DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at  DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
                              ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uk_order_no (order_no),
  KEY idx_user_created (user_id, created_at),
  CONSTRAINT chk_orders_amount CHECK (amount >= 0),
  CONSTRAINT fk_orders_user FOREIGN KEY (user_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 檢視建表語法與欄位結構
SHOW CREATE TABLE orders;
DESCRIBE orders;

-- 刪除（不可輕易於正式環境執行）
DROP TABLE IF EXISTS orders;
DROP DATABASE IF EXISTS app_db;
```

### `ALTER TABLE` 常用語法

```sql
-- 新增欄位（MySQL 8.4/9.7 支援多數情境 INSTANT，顯式指定可避免退化為 COPY 鎖表）
-- 注意：INSTANT 不可再搭配 LOCK=NONE，否則會發生 ERROR 1221
ALTER TABLE orders
  ADD COLUMN memo VARCHAR(200) NULL COMMENT '備註' AFTER status,
  ALGORITHM=INSTANT;

-- 修改欄位型態或預設值（留意可能觸發表重建，勿漏寫原有的 NOT NULL / COMMENT）
ALTER TABLE orders
  MODIFY COLUMN memo VARCHAR(500) NOT NULL DEFAULT '' COMMENT '備註';

-- 重新命名欄位（保留原有型態與屬性）
ALTER TABLE orders
  RENAME COLUMN memo TO note;

-- 刪除欄位
ALTER TABLE orders
  DROP COLUMN note,
  ALGORITHM=INSTANT;

-- 新增／刪除索引
ALTER TABLE orders ADD INDEX idx_status_created (status, created_at);
ALTER TABLE orders DROP INDEX idx_status_created;
```

> `ALGORITHM=INSTANT` 列版本（Row Version）上限：MySQL 8.4 LTS 為 **64**，MySQL 9.1+（含 9.7 LTS）為 **255**。詳見 [版本演進與避坑速查](#/database/mysql/cheatsheets/mysql-pitfalls)。

### `DELETE` vs `TRUNCATE` vs `DROP` 對照

| 比較項目 | `DELETE FROM tbl [WHERE ...]` | `TRUNCATE TABLE tbl` | `DROP TABLE tbl` |
| --- | --- | --- | --- |
| 語言分類 | DML | DDL | DDL |
| 能否加 `WHERE` | 可以 | 不可以（清空整表） | 不可以 |
| 能否 `ROLLBACK` | 交易內可以 | 不可以（隱式提交） | 不可以（隱式提交） |
| 保留表結構與索引 | 是 | 是 | 否（連定義一起刪除） |
| `AUTO_INCREMENT` 重設 | 否 | 是（重設回初始值） | 否（表已刪除） |
| 觸發 `DELETE` 觸發程序 | 是 | 否 | 否 |

### 常用資料型態速選表

| 需求 | 建議型態 | 避開寫法 | 重點備註 |
| --- | --- | --- | --- |
| 主鍵／流水號 | `BIGINT UNSIGNED` | `INT(11)`、`ZEROFILL` | 8.0+ 已棄用顯示寬度；預留成長空間 |
| 金額／精確小數 | `DECIMAL(M, D)` | `FLOAT` / `DOUBLE` | 金額禁浮點，避免二進位精度誤差 |
| 變長字串 | `VARCHAR(n)` | 濫用 `TEXT` 或舊 `utf8` | `utf8mb4` 下 `n` 為字元數 |
| 固定長度代碼 | `CHAR(n)` | `VARCHAR(2)` 存 ISO 國碼 | 如 `'TW'`、`CHAR(36)` 存 UUID 字串 |
| 布林旗標 | `TINYINT UNSIGNED`（0/1） | `BOOL` 誤以為原生布林 | `BOOLEAN` 實際是 `TINYINT(1)` 別名 |
| 日期時間（無時區轉換） | `DATETIME` / `DATETIME(3)` | 忽略 `TIMESTAMP` 2038 上限 | 需自動時區轉換才評估 `TIMESTAMP` |
| 半結構化資料 | `JSON` | 塞進 `TEXT` | 支援 JSON 路徑函式與虛擬產生欄位建索引 |

---

## 2. DML（資料操作語言，Data Manipulation Language）

### `INSERT` 與 Upsert（Row Alias 現代寫法）

```sql
-- 單筆與多筆新增
INSERT INTO products (sku, name, price)
VALUES
  ('SKU-001', '機械式鍵盤', 2990.00),
  ('SKU-002', '無線滑鼠',   1290.00);

-- 唯一鍵衝突時略過（注意：也會吞掉部分資料型態警告）
INSERT IGNORE INTO products (sku, name, price)
VALUES ('SKU-001', '重複商品', 0.00);

-- ✅ 建議寫法（MySQL 8.0.19+ / 8.4 / 9.7）：Row Alias `AS new`
INSERT INTO products (sku, name, price, stock)
VALUES ('SKU-001', '機械式鍵盤（改版）', 3190.00, 10) AS new
ON DUPLICATE KEY UPDATE
  name  = new.name,
  price = new.price,
  stock = products.stock + new.stock;

-- ❌ 舊寫法（已棄用，僅供辨識舊文章，勿在新專案使用）
-- INSERT INTO products (sku, name, price)
-- VALUES ('SKU-001', '舊寫法', 100.00)
-- ON DUPLICATE KEY UPDATE name = VALUES(name);
```

### `UPDATE` 與 `DELETE` 保命寫法

> **保命四步驟**：① 先用相同 `WHERE` 條件跑 `SELECT` ② `START TRANSACTION` 包覆 ③ 執行異動並檢查影響列數 ④ 確認無誤才 `COMMIT`，異常立刻 `ROLLBACK`。

```sql
-- ✅ 標準保命流程
START TRANSACTION;

SELECT id, status FROM orders WHERE id = 1001;          -- ① 先確認命中筆數
UPDATE orders SET status = 'cancelled' WHERE id = 1001; -- ② 主鍵／唯一條件異動
-- 確認影響列數（Rows matched / Changed）為 1 後再提交
COMMIT;
-- 若筆數異常：ROLLBACK;

-- 批次更新／刪除避免一次鎖大量資料列（搭配迴圈分批）
DELETE FROM audit_logs
WHERE created_at < '2025-01-01 00:00:00'
ORDER BY id ASC
LIMIT 1000;

-- 多表關聯更新（MySQL 語法）
UPDATE orders AS o
JOIN users AS u ON u.id = o.user_id
SET o.status = 'vip_pending'
WHERE u.tier = 'VIP' AND o.status = 'pending';
```

> 可在互動式測試工作階段暫時開啟 `SET sql_safe_updates = 1;`，阻止未帶索引條件或無 `WHERE` 的 `UPDATE`／`DELETE`。

---

## 3. DQL（資料查詢語言，Data Query Language）

### 撰寫順序 vs 邏輯執行順序

```mermaid
flowchart LR
  S1["1. FROM / JOIN"] --> S2["2. WHERE"]
  S2 --> S3["3. GROUP BY"]
  S3 --> S4["4. HAVING"]
  S4 --> S5["5. SELECT / 視窗函式"]
  S5 --> S6["6. DISTINCT"]
  S6 --> S7["7. ORDER BY"]
  S7 --> S8["8. LIMIT / OFFSET"]
```

| 撰寫順序 | 子句 | 邏輯執行順序 | 可否使用 `SELECT` 別名 | 常見提醒 |
| :---: | --- | :---: | :---: | --- |
| 1 | `SELECT` | 5 | — | 視窗函式於此階段計算 |
| 2 | `DISTINCT` | 6 | 是 | 對 `SELECT` 後所有欄位組合去重 |
| 3 | `FROM` / `JOIN` | 1 | 否 | 先確認表與關聯條件 |
| 4 | `WHERE` | 2 | 否 | 逐列過濾，不可放聚合函式 |
| 5 | `GROUP BY` | 3 | MySQL 允許，標準 SQL 不建議 | 預設啟用 `ONLY_FULL_GROUP_BY` |
| 6 | `HAVING` | 4 | MySQL 允許，標準 SQL 不建議 | 過濾分組後的聚合結果 |
| 7 | `ORDER BY` | 7 | 是 | 明確寫 `ASC` / `DESC`；`LIMIT` 搭配穩定排序欄位 |
| 8 | `LIMIT` / `OFFSET` | 8 | 否（只接受非負整數常數或 `?` 參數） | 深分頁效能差，見 [索引與 EXPLAIN 速查](#/database/mysql/cheatsheets/explain-and-indexing) |

### 常用篩選運算子

| 運算子 | 範例 | 注意事項 |
| --- | --- | --- |
| `=` / `<>` (`!=`) | `status = 'paid'` | 遇到 `NULL` 一律為 `UNKNOWN`（不被選中） |
| `<=>` | `deleted_at <=> NULL` | NULL-safe 等號；`NULL <=> NULL` 回傳 `1` |
| `IS NULL` / `IS NOT NULL` | `memo IS NULL` | 判斷 `NULL` 的標準寫法 |
| `BETWEEN a AND b` | `price BETWEEN 100 AND 500` | 含兩端點（閉區間 `>= a AND <= b`） |
| `IN (...)` | `status IN ('paid', 'shipped')` | `NOT IN` 子查詢若含任何 `NULL` 會導致整題回傳 0 筆 |
| `LIKE` | `name LIKE '鍵盤%'` | `%` 多字元、`_` 單字元；前綴 `%` 無法走 B+ Tree 索引 |
| `EXISTS` | `WHERE EXISTS (SELECT 1 ...)` | 找到第一筆符合即停止，不受 `NULL` 陷阱影響 |

---

## 4. `JOIN` 多表關聯速查

| 關聯類型 | 語法關鍵字 | 結果集合 | 典型用途 |
| --- | --- | --- | --- |
| 內關聯 | `INNER JOIN`（可簡寫 `JOIN`） | 僅保留兩表皆符合 `ON` 的資料列 | 查有下單的使用者與訂單 |
| 左外關聯 | `LEFT JOIN` | 保留左表全部；右表無符合補 `NULL` | 查所有使用者及其訂單（含沒下單者） |
| 右外關聯 | `RIGHT JOIN` | 保留右表全部；左表無符合補 `NULL` | 實務多半改寫為 `LEFT JOIN` 統一閱讀方向 |
| 笛卡兒積 | `CROSS JOIN` | 兩表列數相乘（無 `ON`） | 產生日期×門市報表骨架 |
| 自關聯 | `FROM emp e LEFT JOIN emp m ON e.mgr_id = m.id` | 同一張表依別名自我關聯 | 組織架構（員工與主管） |
| 反關聯（Anti-Join） | `LEFT JOIN ... ON ... WHERE r.id IS NULL` | 僅留左表在右表找不到對應的資料列 | 找出從未下過單的使用者 |
| 全外關聯 | MySQL **無**原生 `FULL OUTER JOIN` | 用 `LEFT JOIN` `UNION` `RIGHT JOIN` 模擬 | 雙邊差異對帳 |

> **常見陷阱**：使用 `LEFT JOIN` 時，若把**右表的過濾條件**寫進 `WHERE`（而非 `ON`），會把補 `NULL` 的列濾掉，效果退化為 `INNER JOIN`。

```sql
-- 找出從未下過單的使用者（Anti-Join）
SELECT u.id, u.email
FROM users AS u
LEFT JOIN orders AS o ON o.user_id = u.id
WHERE o.id IS NULL;

-- 模擬 FULL OUTER JOIN
SELECT a.id, a.val, b.val AS b_val
FROM tbl_a AS a
LEFT JOIN tbl_b AS b ON b.id = a.id
UNION
SELECT b.id, a.val, b.val AS b_val
FROM tbl_a AS a
RIGHT JOIN tbl_b AS b ON b.id = a.id;
```

---

## 5. 聚合函式（Aggregate Functions）與 `GROUP BY` / `HAVING`

| 函式 | 行為與 `NULL` 處理 | 常見提醒 |
| --- | --- | --- |
| `COUNT(*)` | 計算總資料列數（**含** `NULL`） | 效能最佳的算筆數寫法 |
| `COUNT(col)` | 計算 `col IS NOT NULL` 的筆數 | 會略過 `NULL` |
| `COUNT(DISTINCT col)` | 計算非 `NULL` 相異值數量 | 大資料量排序／去重耗記憶體 |
| `SUM(col)` / `AVG(col)` | 加總／平均（略過 `NULL`） | 無非 `NULL` 列時回傳 `NULL`，可包 `COALESCE(..., 0)` |
| `MIN(col)` / `MAX(col)` | 最小／最大值（略過 `NULL`） | 若有索引可直接取端點 |
| `GROUP_CONCAT(col ORDER BY ... SEPARATOR ',')` | 將組內值串成字串（略過 `NULL`） | 長度受 `group_concat_max_len` 限制（預設 1024 位元組） |

### `WHERE` vs `HAVING`

- **`WHERE`**：分組**前**過濾單一資料列，不能含聚合函式，優先過濾可善用索引減少運算量。
- **`HAVING`**：分組**後**過濾每個群組，通常用來篩選 `COUNT(*)`、`SUM(...)` 等聚合結果。

```sql
-- 預設 sql_mode 含 ONLY_FULL_GROUP_BY：SELECT 中非聚合欄位必須全數出現在 GROUP BY
SELECT user_id, COUNT(*) AS order_cnt, SUM(amount) AS total_amount
FROM orders
WHERE status = 'paid'
GROUP BY user_id
HAVING COUNT(*) >= 3 AND SUM(amount) >= 5000
ORDER BY total_amount DESC;

-- WITH ROLLUP：自動在結果附加總計／小計列（小計對應欄位會是 NULL，可用 GROUPING() 區分）
SELECT status, COUNT(*) AS cnt, GROUPING(status) AS is_total
FROM orders
GROUP BY status WITH ROLLUP;
```

> **版本提醒**：`GROUP BY col DESC/ASC` 已於 MySQL 8.0 **移除**（8.4 / 9.7 語法錯誤），需要排序請務必明確撰寫 `ORDER BY`。

---

## 6. 子查詢與 CTE（公用資料表運算式，Common Table Expressions）

### 子查詢類型速選

| 位置／寫法 | 說明 | 建議替代 |
| --- | --- | --- |
| 純量子查詢（`SELECT` / `WHERE = (...)`） | 回傳單一列單一欄 | 大表關聯時優先改 `JOIN` |
| `EXISTS (SELECT 1 FROM ...)` | 判斷存在性（短路回傳） | 優於可能受 `NULL` 影響的 `NOT IN` |
| 衍生資料表（`FROM (SELECT ...) AS t`） | 臨時結果集合 | 多層嵌套時改寫為 `WITH` CTE 提升可讀性 |

### `WITH` 與 `WITH RECURSIVE`

```sql
-- 多段 CTE（易讀、可重用）
WITH paid_orders AS (
  SELECT user_id, amount
  FROM orders
  WHERE status = 'paid'
),
user_totals AS (
  SELECT user_id, SUM(amount) AS total_amount
  FROM paid_orders
  GROUP BY user_id
)
SELECT u.id, u.name, ut.total_amount
FROM user_totals AS ut
JOIN users AS u ON u.id = ut.user_id
ORDER BY ut.total_amount DESC
LIMIT 10;

-- 遞迴 CTE：展開樹狀分類（預設最大遞迴深度 cte_max_recursion_depth = 1000）
WITH RECURSIVE cat_tree AS (
  -- 錨點成員（Anchor）
  SELECT id, parent_id, name, 0 AS depth, CAST(name AS CHAR(500)) AS path
  FROM categories
  WHERE parent_id IS NULL
  UNION ALL
  -- 遞迴成員（Recursive）
  SELECT c.id, c.parent_id, c.name, t.depth + 1, CONCAT(t.path, ' > ', c.name)
  FROM categories AS c
  JOIN cat_tree AS t ON c.parent_id = t.id
)
SELECT id, depth, path FROM cat_tree ORDER BY path;
```

---

## 7. 視窗函式（Window Functions）

視窗函式「**保留原始每一筆資料列**」，同時跨分組計算排名、偏移值與滾動加總。基本語法：`函式() OVER ([PARTITION BY ...] [ORDER BY ...] [frame_clause])`。

### 常用視窗函式速查

| 函式 | 功用 | 同分處理／注意事項 |
| --- | --- | --- |
| `ROW_NUMBER()` | 連續不重複序號 | `1, 2, 3, 4`（同分會依內部順序給不同號） |
| `RANK()` | 並列排名（跳號） | `1, 1, 3, 4` |
| `DENSE_RANK()` | 並列排名（不跳號） | `1, 1, 2, 3` |
| `NTILE(n)` | 均分為 `n` 個桶（分位組） | 用於分層（如前 25% 客群） |
| `LAG(col, offset, default)` | 讀取當前區段**前** `offset` 列的值 | 適合計算與上一期／前次的差異 |
| `LEAD(col, offset, default)` | 讀取當前區段**後** `offset` 列的值 | 適合計算下次事件間隔 |
| `FIRST_VALUE(col)` / `LAST_VALUE(col)` | 取視窗首列／末列值 | **坑**：預設 frame 到 `CURRENT ROW`，取整體末列須補 `ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING` |
| `SUM(col) OVER (...)` | 累計／移動加總 | 搭配 `ORDER BY` 預設做累計加總 |

### 排名差異示意

```sql
SELECT
  user_id,
  score,
  ROW_NUMBER() OVER (ORDER BY score DESC, user_id ASC) AS rn,
  RANK()       OVER (ORDER BY score DESC)              AS rnk,
  DENSE_RANK() OVER (ORDER BY score DESC)              AS drnk
FROM exam_scores;
```

`示意輸出（尚未經本機 MySQL 實測）`：

| user_id | score | rn | rnk | drnk |
| :---: | :---: | :---: | :---: | :---: |
| 101 | 95 | 1 | 1 | 1 |
| 102 | 95 | 2 | 1 | 1 |
| 103 | 90 | 3 | 3 | 2 |
| 104 | 85 | 4 | 4 | 3 |

### 視窗框架邊界（Frame Clause）速查

| 關鍵字 | 意義 |
| --- | --- |
| `ROWS` vs `RANGE` | `ROWS` 按**實體列數**計算；`RANGE` 按**排序欄位數值／區間**計算（同值會合併納入） |
| `UNBOUNDED PRECEDING` | 當前分區（Partition）第一列 |
| `N PRECEDING` | 往前 `N` 列（或 `RANGE INTERVAL`） |
| `CURRENT ROW` | 當前這一列 |
| `N FOLLOWING` | 往後 `N` 列 |
| `UNBOUNDED FOLLOWING` | 當前分區最後一列 |

```sql
-- 累計營收 + 近 3 天移動平均（含當天）
SELECT
  sale_date,
  revenue,
  SUM(revenue) OVER (
    ORDER BY sale_date
    ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
  ) AS running_total,
  AVG(revenue) OVER (
    ORDER BY sale_date
    ROWS BETWEEN 2 PRECEDING AND CURRENT ROW
  ) AS moving_avg_3d
FROM daily_sales;
```

> **注意**：`WHERE` 與 `GROUP BY` 無法直接篩選視窗函式結果（因為邏輯執行順序較晚），請外包一層 CTE 或子查詢再過濾。

---

## 8. 常用內建函式速查

### 字串函式（特別留意 `LENGTH` vs `CHAR_LENGTH`）

| 函式 | 說明 | 範例（`utf8mb4` 下 `'台灣'`） |
| --- | --- | --- |
| `LENGTH(s)` | 回傳**位元組數（Byte）** | `6`（每個中文字佔 3 bytes；Emoji 多為 4 bytes） |
| `CHAR_LENGTH(s)` | 回傳**字元數（Character）** | `2`（判斷使用者輸入長度必用此函式） |
| `CONCAT(a, b, ...)` | 串接字串；**任一參數為 `NULL` 即回傳 `NULL`** | `CONCAT('A', NULL)` → `NULL` |
| `CONCAT_WS(sep, a, b, ...)` | 帶分隔符號串接（**略過 `NULL`**） | `CONCAT_WS('-', 'A', NULL, 'B')` → `'A-B'` |
| `SUBSTRING(s, pos, len)` | 擷取子字串（`pos` 從 `1` 起始） | `SUBSTRING('MySQL', 1, 2)` → `'My'` |
| `TRIM(s)` / `LTRIM` / `RTRIM` | 去除空白或指定字元 | `TRIM('  hi  ')` → `'hi'` |
| `REPLACE(s, from, to)` | 全部取代 | `REPLACE('a-b-c', '-', '_')` → `'a_b_c'` |
| `LOWER(s)` / `UPPER(s)` | 轉小寫／大寫 | `LOWER('MySQL')` → `'mysql'` |

### 日期與時間函式

| 函式 | 用途 | 範例 |
| --- | --- | --- |
| `NOW()` / `NOW(3)` | 當前日期時間（可帶毫秒精度） | `'2026-12-26 16:00:00'` |
| `CURDATE()` / `CURTIME()` | 當前日期／當前時間 | `'2026-12-26'` |
| `DATE_ADD(d, INTERVAL n UNIT)` | 加時間間隔（或 `DATE_SUB`） | `DATE_ADD(NOW(), INTERVAL 7 DAY)` |
| `DATEDIFF(d1, d2)` | 兩個日期相差的**天數**（`d1 - d2`） | `DATEDIFF('2026-12-31', '2026-12-26')` → `5` |
| `TIMESTAMPDIFF(UNIT, d1, d2)` | 指定單位差距（`d2 - d1`，注意順序相反） | `TIMESTAMPDIFF(HOUR, t1, t2)` |
| `DATE_FORMAT(d, fmt)` | 格式化為字串 | `DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')` |
| `STR_TO_DATE(s, fmt)` | 字串解析為日期 | `STR_TO_DATE('2026/12/26', '%Y/%m/%d')` |

> **索引保命原則**：查詢整個月資料時，勿寫 `WHERE YEAR(created_at) = 2026 AND MONTH(created_at) = 12`（會讓索引失效），改寫為半開區間：  
> `WHERE created_at >= '2026-12-01' AND created_at < '2027-01-01'`

### `NULL` 處理與條件運算式

| 函式／運算子 | 行為 | 範例 |
| --- | --- | --- |
| `COALESCE(a, b, c, ...)` | 回傳第一個非 `NULL` 值（標準 SQL，支援多參數） | `COALESCE(nickname, real_name, '匿名')` |
| `IFNULL(a, b)` | MySQL 專用，若 `a` 為 `NULL` 則回傳 `b` | `IFNULL(discount, 0)` |
| `NULLIF(a, b)` | 若 `a = b` 則回傳 `NULL`，否則回傳 `a`（防除以零） | `total / NULLIF(cnt, 0)` |
| `a <=> b` | NULL-safe 等號，兩邊皆 `NULL` 回傳 `1` | `email <=> old_email` |
| `IF(cond, t, f)` | 簡單二元條件 | `IF(stock > 0, '有貨', '缺貨')` |

```sql
-- 搜尋型 CASE WHEN（彈性最高；ELSE 未寫時預設回傳 NULL）
SELECT
  id,
  amount,
  CASE
    WHEN amount >= 10000 THEN '大額'
    WHEN amount >= 1000  THEN '中額'
    ELSE '小額'
  END AS order_level
FROM orders;

-- 簡單型 CASE（僅限等值比對，無法判斷 NULL）
SELECT
  status,
  CASE status
    WHEN 'pending' THEN '待付款'
    WHEN 'paid'    THEN '已付款'
    ELSE '其他'
  END AS status_label
FROM orders;
```

---

## 9. 資料庫物件（Database Objects）速查

### View（檢視表）

```sql
CREATE OR REPLACE VIEW v_paid_orders AS
SELECT id, user_id, amount, created_at
FROM orders
WHERE status = 'paid'
WITH CHECK OPTION; -- 若對檢視表寫入，強制須符合 WHERE 條件
```

### Stored Procedure（預存程序）

```sql
DELIMITER $$
CREATE PROCEDURE sp_count_user_orders(
  IN  p_user_id BIGINT UNSIGNED,
  OUT p_count   INT
)
BEGIN
  SELECT COUNT(*) INTO p_count
  FROM orders
  WHERE user_id = p_user_id;
END$$
DELIMITER ;

CALL sp_count_user_orders(1, @cnt);
SELECT @cnt;
```

### Stored Function（函式）

> 開啟 Binary Log 時（MySQL 8.4 / 9.7 預設開啟），建立函式必須明確宣告 `DETERMINISTIC`、`NO SQL` 或 `READS SQL DATA` 其一，否則會發生錯誤（`ERROR 1418`）。

```sql
DELIMITER $$
CREATE FUNCTION fn_calc_tax(p_amount DECIMAL(12, 2))
RETURNS DECIMAL(12, 2)
DETERMINISTIC
NO SQL
BEGIN
  RETURN ROUND(p_amount * 0.05, 2);
END$$
DELIMITER ;

SELECT fn_calc_tax(1000.00);
```

### Trigger（觸發程序）

```sql
DELIMITER $$
CREATE TRIGGER trg_orders_after_insert
AFTER INSERT ON orders
FOR EACH ROW
BEGIN
  INSERT INTO audit_logs (action, target_id, created_at)
  VALUES ('ORDER_INSERT', NEW.id, NOW());
END$$
DELIMITER ;
```

| 觸發事件 | `NEW.` 可讀？ | `NEW.` 可改？ | `OLD.` 可讀？ |
| --- | :---: | :---: | :---: |
| `BEFORE INSERT` | 是 | 是 | 否 |
| `AFTER INSERT` | 是 | 否 | 否 |
| `BEFORE UPDATE` | 是 | 是 | 是 |
| `AFTER UPDATE` | 是 | 否 | 是 |
| `BEFORE/AFTER DELETE` | 否 | 否 | 是 |

---

## 10. 交易（Transaction）與鎖基本語法

```sql
-- 檢視與調整自動提交／隔離層級（MySQL 預設 REPEATABLE-READ）
SELECT @@autocommit, @@transaction_isolation;
SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED;

-- 標準交易與儲存點（Savepoint）
START TRANSACTION;
  UPDATE accounts SET balance = balance - 500 WHERE id = 1;
  SAVEPOINT sp_after_debit;
  UPDATE accounts SET balance = balance + 500 WHERE id = 2;
  -- 若需局部回復：ROLLBACK TO SAVEPOINT sp_after_debit;
COMMIT;

-- 悲觀鎖定讀取（須在交易內使用，避免無索引造成鎖表）
SELECT id, stock FROM products WHERE id = 10 FOR UPDATE;             -- 排他鎖（X Lock）
SELECT id, stock FROM products WHERE id = 10 FOR SHARE;              -- 共享鎖（S Lock）
SELECT id FROM job_queue WHERE status = 'pending' LIMIT 1
  FOR UPDATE SKIP LOCKED;                                            -- 跳過已被鎖定的列（佇列常用）
SELECT id FROM products WHERE id = 10 FOR UPDATE NOWAIT;             -- 取不到鎖立刻回傳錯誤
```

> 常見陷阱：對高併發庫存或帳務更新，**切勿**「先 `SELECT` 到應用層算完再 `UPDATE`」而未加鎖或條件檢查（`WHERE stock >= qty`），否則會產生遺失更新（Lost Update）。

---

## 11. 延伸閱讀與外部參考

- [W3Schools SQL Tutorial](https://www.w3schools.com/sql/) — 語法快速查詢與線上小練習
- [MySQL 官方 Reference Manual](https://dev.mysql.com/doc/) — MySQL 8.4 LTS / 9.7 LTS 完整權威語法手冊
