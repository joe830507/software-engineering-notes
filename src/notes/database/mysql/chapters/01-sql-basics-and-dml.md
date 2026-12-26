# 第 1 章：SQL 查詢入門與資料操作

> **預估學習時間**：1～2 週
> **適用版本**：MySQL 8.4 LTS / 9.7 LTS
> **實測狀態**：2026-12-26 以官方映像檔 `mysql:8.4`（8.4.13）與 `mysql:9.7`（9.7.4）逐段執行本章 SQL 並核對表格；標註「實測輸出」者為 8.4.13 的實際結果，標註「示意輸出（尚未經本機 MySQL 實測）」者僅供理解格式。

---

## 1. 本章定位與學習目標

本章位於學習路線第一階段「**先求寫得出來（語法）**」。SQL 是你跟關聯式資料庫對話的語言——你只需要告訴資料庫「想要什麼結果」，不必自己寫迴圈一筆一筆翻找檔案。

完成本章後，你將能夠：

- 熟練使用 `SELECT`、`WHERE`、`ORDER BY`、`LIMIT` 取出、篩選、排序與分頁資料。
- 使用 `COUNT`、`SUM`、`AVG`、`MAX`、`MIN` 搭配 `GROUP BY` 與 `HAVING` 完成統計分析，並理解 MySQL 8.4 / 9.7 預設的 `ONLY_FULL_GROUP_BY` 規則。
- 用集合思維寫出正確的 `INNER JOIN`、`LEFT JOIN`、`CROSS JOIN` 與自我關聯（Self Join），並知道實務上為何較少用 `RIGHT JOIN`。
- 安全執行 `INSERT`、`UPDATE`、`DELETE`（含 `ON DUPLICATE KEY UPDATE` 的現代 Row Alias 寫法、更新／刪除前先跑 `SELECT` 的保命習慣與 `SQL_SAFE_UPDATES`）。
- 運用子查詢（Subquery）、CTE（Common Table Expression，`WITH` 語法）、`CASE WHEN` 條件判斷，並避開 `NULL` 三值邏輯帶來的查詢陷阱。

---

## 2. 先備知識與本章對應資源

### 先備知識

- 已完成 [第 0 章：環境準備與起手式](#/database/mysql/chapters/00-environment-setup)，能正常連線到 MySQL 8.4 或 9.7。
- 理解資料庫、資料表、欄位、資料列與主鍵／外鍵的基本概念。

### 外部參考資源

- [SQLBolt](https://sqlbolt.com/) — 零基礎必刷，直接在瀏覽器打字練習每一個基礎語法。
- [SQLZOO](https://sqlzoo.net/wiki/SQL_Tutorial) — 補強 `JOIN`、子查詢與分組統計題型。
- [W3Schools SQL Tutorial](https://www.w3schools.com/sql/) — 臨時忘記關鍵字順序時當字典查閱。
- [MySQL.tw](https://www.mysql.tw/) — 需要繁體中文概念對照時翻閱。

### 本教材對應檔案

- 本章實作腳本：[01-sql-basics-and-dml.sql](#/database/mysql/labs/01-sql-basics-and-dml)（測試資料庫：`mysql_lab_ch01`）
- 所有實作腳本總覽：[labs/README.md](#/database/mysql/labs/overview)
- SQL 語法速查表：[sql-syntax.md](#/database/mysql/cheatsheets/sql-syntax)
- 跨章避雷速查表：[mysql-pitfalls.md](#/database/mysql/cheatsheets/mysql-pitfalls)

---

## 3. 核心概念逐段教學

本章所有 SQL 範例皆直接對應 [01-sql-basics-and-dml.sql](#/database/mysql/labs/01-sql-basics-and-dml) 建立的電商與內部員工資料表（`mysql_lab_ch01`）。你可以一邊讀一邊對照實作腳本執行。

```mermaid
erDiagram
    CATEGORIES ||--o{ PRODUCTS : "分類"
    CUSTOMERS ||--o{ ORDERS : "下單"
    ORDERS ||--|{ ORDER_ITEMS : "明細"
    PRODUCTS ||--o{ ORDER_ITEMS : "商品"
    DEPARTMENTS ||--o{ EMPLOYEES : "所屬"
    EMPLOYEES ||--o{ EMPLOYEES : "直屬主管"
```

---

### 1.1 查詢基本功（SELECT）

#### 淺白比喻：像對倉庫管理員開一張明確的取貨清單

你不會對倉管喊「把整個倉庫搬出來給我挑！」，而是會說「幫我挑出咖啡豆分類、單價 400 元以上的商品，只列出商品名稱跟價格，從貴到便宜排好，先拿前 5 樣」。這就是 `SELECT`、`FROM`、`WHERE`、`ORDER BY`、`LIMIT` 的分工。

#### 精準原理：基本子句與用途

| 子句 | 功能 | 關鍵注意事項 |
| :--- | :--- | :--- |
| `SELECT 欄位1, 欄位2` | 指定要取出的欄位 | 實務上少用 `SELECT *`，明確列出欄位能減少網路傳輸並避免表格新增欄位時程式壞掉。 |
| `AS 別名` | 為輸出欄位取更好讀的名字 | 含空白或保留字時需用反引號 `` `...` ``，平常建議用英文字母與底線。 |
| `DISTINCT` | 去除結果中完全重複的資料列 | 作用於整個 `SELECT` 清單，而不是只針對第一個欄位。 |
| `WHERE 條件` | 篩選符合條件的資料列 | 支援 `=`、`!=`（或 `<>`）、`<`、`>`、`AND`、`OR`、`NOT`、`IN`、`BETWEEN`、`LIKE`、`IS NULL`。 |
| `ORDER BY 欄位` | 排序輸出結果 | `ASC` 升冪（預設）、`DESC` 降冪；可指定多個欄位。未寫 `ORDER BY` 時，**資料庫不保證回傳順序**。 |
| `LIMIT n OFFSET m` | 限制回傳筆數與跳過前 `m` 筆 | 分頁入門寫法（`LIMIT 10 OFFSET 20` 等同 `LIMIT 20, 10`）；深分頁效能地雷將於第 4 章細談。 |

#### 可執行 SQL 範例

```sql
USE mysql_lab_ch01;

-- 1) 查詢上架中、單價介於 300 到 1000 元之間的商品，由貴到便宜取前 5 筆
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
```

**實測輸出（MySQL 8.4.13）**：

| product_id | item_name | unit_price | stock_qty |
| :--- | :--- | :--- | :--- |
| 106 | 電子手沖秤 | 890.00 | 0 |
| 104 | V60 陶瓷濾杯 | 590.00 | 18 |
| 101 | 耶加雪菲淺焙豆 Yirgacheffe | 480.00 | 35 |
| 102 | 曼特寧深焙豆 Mandheling | 420.00 | 28 |
| 103 | 配方義式豆 House Espresso | 380.00 | 50 |

```sql
-- 2) 組合 AND / OR 時務必加括號，並示範 DISTINCT 與 LIKE
SELECT DISTINCT city
FROM customers
WHERE city IS NOT NULL
ORDER BY city ASC;

SELECT product_id, product_name, unit_price
FROM products
WHERE (category_id = 1 OR category_id = 3)
  AND is_active = 1
  AND product_name LIKE '%茶%';
```

#### 常見誤區與 MySQL 8.4 / 9.7 版本提醒

- **`AND` 優先權高於 `OR`**：寫 `WHERE category_id = 1 OR category_id = 3 AND is_active = 1` 會被解析成「分類 1 的全部，或分類 3 且上架中」。只要混用 `AND` 與 `OR`，一律用小括號明確分組。
- **`BETWEEN` 是雙閉區間（含頭尾）**：`unit_price BETWEEN 300 AND 1000` 等同 `unit_price >= 300 AND unit_price <= 1000`。若欄位是 `DATETIME`（例如 `order_date`），查一整天時別寫 `BETWEEN '2026-01-01' AND '2026-01-31'`（會漏掉 1 月 31 日 00:00:01 之後的訂單），建議用半開區間：`order_date >= '2026-01-01' AND order_date < '2026-02-01'`。
- **預設不區分大小寫**：在 `utf8mb4_0900_ai_ci` 定序下，`'coffee'` 與 `'COFFEE'` 會被視為相等；若確實需要區分大小寫，需調整欄位定序或使用適當的比對規則（詳見第 2 章）。
- **避免舊式 `SQL_CALC_FOUND_ROWS`**：MySQL 8.0 起已棄用 `SELECT SQL_CALC_FOUND_ROWS ...` 搭配 `FOUND_ROWS()` 來算分頁總筆數，請改寫成獨立的 `SELECT COUNT(*) ...`。

---

### 1.2 整理與統計資料

#### 淺白比喻：先分類疊放，再分別按計算機

桌上有一疊 20 張收據。你要計算「每個訂單狀態各自有幾張、總金額多少」，直覺會先把收據按狀態（`shipped`、`paid`、`pending`、`cancelled`）分成四疊（`GROUP BY`），再對每一疊各自按計算機統計（`COUNT`、`SUM`）。如果只想留下「訂單數 >= 2 疊的狀態」，再挑掉只剩 1 張的那疊（`HAVING`）。

#### 精準原理：常用聚合函式與 SQL 邏輯執行順序

常用聚合函式（Aggregate Functions）：

| 函式 | 用途 | 對 `NULL` 的處理 |
| :--- | :--- | :--- |
| `COUNT(*)` | 計算資料列總數 | **不忽略 `NULL`**，只要有該列就算 1 筆。 |
| `COUNT(col)` | 計算該欄位非 `NULL` 的筆數 | **忽略 `NULL`**。 |
| `COUNT(DISTINCT col)` | 計算該欄位不重複且非 `NULL` 的筆數 | **忽略 `NULL`**。 |
| `SUM(col)` | 加總數值欄位 | **忽略 `NULL`**（若全為 `NULL` 則回傳 `NULL`）。 |
| `AVG(col)` | 平均值 | **忽略 `NULL`**（分母只算非 `NULL` 列數！）。 |
| `MAX(col)` / `MIN(col)` | 最大值／最小值 | **忽略 `NULL`**。 |

**務必牢記 `WHERE` vs `GROUP BY` vs `HAVING` 的邏輯執行順序**：

```mermaid
flowchart LR
    A["1. FROM / JOIN"] --> B["2. WHERE (分組前篩列)"]
    B --> C["3. GROUP BY (分組)"]
    C --> D["4. 聚合函式 (COUNT/SUM)"]
    D --> E["5. HAVING (分組後篩組)"]
    E --> F["6. SELECT (挑選欄位與別名)"]
    F --> G["7. DISTINCT"]
    G --> H["8. ORDER BY"]
    H --> I["9. LIMIT / OFFSET"]
```

- **`WHERE`**：在**分組之前**過濾單筆原始資料列，所以 `WHERE` 裡**不能**放 `COUNT(*)` 或 `SUM(...)` 這類聚合函式。
- **`HAVING`**：在**分組之後**過濾群組統計結果，裡面可以寫聚合條件（例如 `HAVING SUM(quantity * unit_price) >= 1000`）。
- **寫作訣竅**：能用 `WHERE` 先排除的資料（例如排除 `status = 'cancelled'`）就放在 `WHERE`，不要拖到 `HAVING` 才篩，既語意清楚又減少分組計算量。

#### 可執行 SQL 範例

```sql
-- 統計每個商品分類的「上架中商品數」與平均單價，只保留平均單價 >= 300 的分類
SELECT
    category_id,
    COUNT(*)                AS active_product_count,
    ROUND(AVG(unit_price), 2) AS avg_price,
    MAX(unit_price)         AS max_price,
    MIN(unit_price)         AS min_price
FROM products
WHERE is_active = 1
GROUP BY category_id
HAVING AVG(unit_price) >= 300
ORDER BY avg_price DESC;
```

**實測輸出（MySQL 8.4.13）**：

| category_id | active_product_count | avg_price | max_price | min_price |
| :--- | :--- | :--- | :--- | :--- |
| 2 | 3 | 920.00 | 1280.00 | 590.00 |
| 1 | 3 | 426.67 | 480.00 | 380.00 |
| 3 | 2 | 330.00 | 360.00 | 300.00 |

```sql
-- 觀察 COUNT(*) 與 COUNT(欄位) 的差異（products 表中有 2 筆 description 為 NULL）
SELECT
    COUNT(*)           AS total_rows,
    COUNT(description) AS rows_with_desc,
    COUNT(DISTINCT category_id) AS distinct_categories
FROM products;
```

**實測輸出（MySQL 8.4.13）**：

| total_rows | rows_with_desc | distinct_categories |
| :--- | :--- | :--- |
| 12 | 10 | 4 |

#### 常見誤區與 MySQL 8.4 / 9.7 版本提醒：`ONLY_FULL_GROUP_BY`

如果你曾看過 MySQL 5.7 早期或更舊部落格上的這種寫法（**僅供辨識舊文章，在 8.4 / 9.7 會直接發生錯誤**）：

```sql
-- 錯誤示範：product_name 既不在 GROUP BY 中，也沒有包在聚合函式裡，且與 category_id 非函數相依
SELECT category_id, product_name, COUNT(*)
FROM products
GROUP BY category_id;
```

在 MySQL 8.4 / 9.7 預設的 `sql_mode` 下（內含 `ONLY_FULL_GROUP_BY`），伺服器會直接拒絕執行：

> **錯誤訊息（實測輸出（MySQL 8.4.13））**：
> ```text
> ERROR 1055 (42000): Expression #2 of SELECT list is not in GROUP BY clause and contains nonaggregated column 'mysql_lab_ch01.products.product_name' which is not functionally dependent on columns in GROUP BY clause; this is incompatible with sql_mode=only_full_group_by
> ```

**為什麼 MySQL 嚴格要求這樣？**
因為同一個 `category_id` 底下有多筆不同的 `product_name`（例如分類 1 有耶加雪菲、曼特寧、配方豆），隨機抓第一筆出來配給統計總數，在邏輯上是不明確且不可靠的。

**正確解法有三種**：

1. **補齊 `GROUP BY`**：如果本來就要依兩個欄位細分，就都放進 `GROUP BY`。
2. **包進聚合函式**：若想看代表值，改用 `MIN(product_name)`、`MAX(product_name)` 或 `GROUP_CONCAT(product_name)`。
3. **明確使用 `ANY_VALUE(col)`**：只有當你完全確定業務上任取一值都合理時才用它（而非關掉全域 `ONLY_FULL_GROUP_BY`！）。
4. 補充：如果 `GROUP BY` 的是某張表的主鍵（例如 `customers.customer_id`），MySQL 能透過函數相依性（Functional Dependency）識別同表的 `customers.full_name` 必然唯一，這種情況即使沒寫進 `GROUP BY` 也合法。

- **另一個 8.0+ 已移除的舊寫法**：`GROUP BY category_id DESC`（隱式排序）已在 8.0 移除，8.4 / 9.7 一律改用明確的 `GROUP BY category_id ORDER BY category_id DESC`。

---

### 1.3 多表關聯查詢（JOIN）

#### 淺白比喻：拿編號去翻對應的名冊

`orders` 表裡只記著 `customer_id = 1`，沒有直接記姓名。關聯查詢（`JOIN`）就像拿著訂單上的「顧客編號」，去 `customers` 名冊翻出 `1` 號叫「林佳穎」，把兩張表橫向拼在一起看。

#### 精準原理：四種常見 JOIN 集合概念

```mermaid
flowchart LR
    subgraph INNER["INNER JOIN (交集)"]
        I1["只留下兩張表<br/>都匹配得到的資料列"]
    end
    subgraph LEFT["LEFT JOIN (保留左表全部)"]
        L1["左表全部保留<br/>右表無匹配則補 NULL"]
    end
    subgraph RIGHT["RIGHT JOIN (保留右表全部)"]
        R1["實務少用：對調左右表<br/>即可改寫為 LEFT JOIN"]
    end
    subgraph CROSS["CROSS JOIN (笛卡兒積)"]
        C1["左表 M 列 × 右表 N 列<br/>每種可能配對全列出"]
    end
```

| 語法 | 行為說明 | 常見使用場景 |
| :--- | :--- | :--- |
| `INNER JOIN`（簡寫 `JOIN`） | 只保留左右兩表 `ON` 條件匹配成功的資料列。 | 查「每筆訂單的顧客姓名」。 |
| `LEFT JOIN` | 保留左表所有資料列；右表找不到對應時，右表欄位全部補 `NULL`。 | 查「所有顧客以及他們的訂單數（包含 0 單顧客）」，或搭 `WHERE 右表.PK IS NULL` 找**沒有關聯資料的列**。 |
| `RIGHT JOIN` | 與 `LEFT JOIN` 左右對稱相反，保留右表全部。 | **實務上很少用**：因為閱讀習慣是由左到右、由主表出發，只要把兩張表位置對調寫成 `LEFT JOIN`，整段 SQL 的方向就能保持一致。 |
| `CROSS JOIN` | 不做配對過濾，產生 M × N 種組合。 | 產生所有「尺寸 × 顏色」SKU 組合或日期矩陣。**絕不可誤用於一般查詢**。 |
| Self Join（自我關聯） | 同一張表透過兩個不同別名自己 `JOIN` 自己。 | 員工表查「每位員工與他的直屬主管姓名」。 |

#### 可執行 SQL 範例

```sql
-- 1) INNER JOIN：查詢每筆已出貨訂單的顧客姓名與商品明細小計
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
```

```sql
-- 2) LEFT JOIN 經典反查（Anti-Join）：找出「從未下過單的顧客」
SELECT
    c.customer_id,
    c.full_name,
    c.city
FROM customers AS c
LEFT JOIN orders AS o ON o.customer_id = c.customer_id
WHERE o.order_id IS NULL
ORDER BY c.customer_id;
```

**實測輸出（MySQL 8.4.13）**：

| customer_id | full_name | city |
| :--- | :--- | :--- |
| 6 | 黃志明 | NULL |
| 7 | 吳佩珊 | 新竹 |

```sql
-- 3) LEFT JOIN 統計所有顧客的有效訂單數：注意狀態條件要放在 ON 而非 WHERE！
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
```

**實測輸出（MySQL 8.4.13）**：

| customer_id | full_name | shipped_orders |
| :--- | :--- | :--- |
| 1 | 林佳穎 | 1 |
| 2 | 陳冠宇 | 1 |
| 3 | 王雅婷 | 2 |
| 4 | 張家豪 | 0 |
| 5 | 李怡君 | 1 |
| 6 | 黃志明 | 0 |
| 7 | 吳佩珊 | 0 |
| 8 | 周柏翰 | 1 |

> **觀察 `張家豪`（4 號）**：他雖然下過單（`pending` 與 `cancelled`），但沒有已出貨訂單。如果把 `o.status = 'shipped'` 寫到 `WHERE` 裡，左表保留下來的補 `NULL` 資料列會在 `WHERE` 階段被整列濾掉，結果 `張家豪`、`黃志明`、`吳佩珊` 都會消失——這等於**不小心把 `LEFT JOIN` 退化成了 `INNER JOIN`**！

```sql
-- 4) Self Join：查詢每位員工與直屬主管姓名
SELECT
    e.emp_id,
    e.emp_name AS employee_name,
    COALESCE(m.emp_name, '（無直屬主管）') AS manager_name
FROM employees AS e
LEFT JOIN employees AS m ON m.emp_id = e.manager_id
ORDER BY e.emp_id;
```

#### 常見誤區

- **一對多關聯造成加總金額膨脹**：把 `orders` 直接 `JOIN order_items` 後，如果對 `orders.discount_amount` 下 `SUM()`，一張有 3 項商品的訂單會讓折扣被重複加總 3 次！解法是先對子表依 `order_id` 分組匯總後再 `JOIN`（或用 CTE 分步驟算）。
- **忘記寫 `ON` 條件**：`FROM customers JOIN orders` 在資料表各有 1 萬列時會爆炸成 1 億列組合。
- **欄位模糊錯誤（`ERROR 1052: Column 'order_id' in field list is ambiguous`）**：多表都有同名欄位時，一律加上表別名前綴（例如 `o.order_id`）。
- **誤用 `COUNT(*)` 統計左表關聯筆數**：在 `LEFT JOIN` 中，沒下單的顧客仍會佔 1 列（右表欄位為 `NULL`），所以 `COUNT(*)` 會回傳 `1` 而不是 `0`！必須改寫成 `COUNT(o.order_id)`。

---

### 1.4 寫入與異動資料（DML）

#### 淺白比喻：拿紅筆直接改正式帳本

查詢（`SELECT`）像在看報表，怎麼看都不會改壞資料；但資料操作語言（DML：`INSERT`、`UPDATE`、`DELETE`）會**直接改動帳本內容**。養成「下筆修改前先複查範圍」的習慣，能救你免於無數次職涯驚魂。

#### 精準原理：新增、修改、刪除與 Upsert 現代寫法

##### 1. `INSERT`（新增）與 Row Alias（Upsert）

- 永遠**明確列出目標欄位名稱**（`INSERT INTO table (col1, col2) VALUES (...)`），避免日後資料表新增欄位時舊 SQL 直接失敗或塞錯欄位。
- 當資料可能已存在（觸發主鍵或 `UNIQUE` 唯一鍵衝突）想改成更新時，**MySQL 8.4 / 9.7 必須改用 Row Alias 語法（`AS new`）**，取代已棄用的 `VALUES(col)` 函式：

```sql
-- 建議寫法（MySQL 8.0.19+ / 8.4 LTS / 9.7 LTS）：使用 Row Alias（AS new）
-- 練習時包在交易內並以 ROLLBACK 還原，讓後續小節的範例輸出保持一致；正式異動請改為 COMMIT
START TRANSACTION;

INSERT INTO order_items (order_id, product_id, quantity, unit_price)
VALUES (1002, 103, 2, 380.00) AS new
ON DUPLICATE KEY UPDATE
    quantity   = order_items.quantity + new.quantity,
    unit_price = new.unit_price;

ROLLBACK;
```

> **版本提醒**：Row Alias 自 MySQL 8.0.19 起支援。舊文章常見的 `ON DUPLICATE KEY UPDATE unit_price = VALUES(unit_price)` 在 MySQL 8.0.20 起已**棄用**（Deprecation Warning），僅供辨識舊文章，新專案請一律改用 Row Alias（`AS new`）。`new` 在 MySQL 中並非保留字，官方範例亦常使用 `AS new`；若想避免與觸發程序（Trigger）內的 `NEW` 混淆，也可改命名為 `AS incoming` 或 `AS new_row`。

##### 2. `UPDATE` 與 `DELETE` 的三步驟保命流程

在執行任何 `UPDATE` 或 `DELETE` 之前，**強制執行以下三步驟**：

1. **先用一模一樣的 `WHERE` 條件跑一次 `SELECT`**：確認筆數與每一列是不是真的你要改／要刪的對象。
2. **確認目標欄位與新值後再執行異動**（正式環境可包在 `BEGIN; ... COMMIT/ROLLBACK;` 交易內，詳見第 5 章）。
3. **執行完再查一次結果**，確認影響筆數與預期一致。

```sql
-- 步驟 1：先確認影響範圍（應該剛好 1 筆：訂單 1009）
SELECT order_id, customer_id, status, note
FROM orders
WHERE order_id = 1009 AND status = 'pending';

-- 步驟 2：確認無誤後才執行 UPDATE（練習時先開交易，最後用 ROLLBACK 還原）
START TRANSACTION;

UPDATE orders
SET status = 'paid',
    note   = '已確認匯款'
WHERE order_id = 1009
  AND status = 'pending';

-- 步驟 3：再查一次確認結果
SELECT order_id, status, note
FROM orders
WHERE order_id = 1009;

ROLLBACK;  -- 正式異動且結果正確時，改為 COMMIT;
```

```sql
-- DELETE 同理：先 SELECT 再 DELETE
SELECT * FROM order_items WHERE order_id = 1002 AND product_id = 103;
-- 確認無誤後再刪除（練習時同樣用 ROLLBACK 還原）
START TRANSACTION;
DELETE FROM order_items WHERE order_id = 1002 AND product_id = 103;
ROLLBACK;  -- 正式異動且影響筆數正確時，改為 COMMIT;
```

##### 3. MySQL Workbench 的安全防護：`SQL_SAFE_UPDATES`

MySQL Workbench 預設會開啟 Safe Updates 模式（等同於 `SET SQL_SAFE_UPDATES = 1;`）。當你執行以下語句時會被擋下來：

- `UPDATE` 或 `DELETE` **沒有寫 `WHERE`**。
- 有寫 `WHERE`，但條件**沒有用到主鍵或索引欄位**，且也沒搭配 `LIMIT`。

> **錯誤訊息（示意輸出（尚未經本機 MySQL 實測））**：
> ```text
> Error Code: 1175. You are using safe update mode and you tried to update a table without a WHERE that uses a KEY column.
> ```

**千萬不要養成反射動作關掉 `SQL_SAFE_UPDATES`！** 它正是保護你不要手滑忘記寫 `WHERE` 而把整張資料表清空的安全帶。

##### 4. `DELETE` vs `TRUNCATE TABLE` 小比較

| 項目 | `DELETE FROM table [WHERE ...]` | `TRUNCATE TABLE table` |
| :--- | :--- | :--- |
| 能否加 `WHERE` | 可以，可只刪部分資料列 | 不行，一律清空整張表 |
| 指令類別 | DML（資料操作） | DDL（資料定義） |
| 回復（Rollback） | 在交易中可回復 | 會隱式提交，通常無法回復 |
| `AUTO_INCREMENT` | 保留原計數 | 重設回起始值 |
| 觸發程序（Trigger） | 會觸發 | 不會觸發 |

#### 常見誤區

- **忘記 `WHERE` 整表覆寫**：`UPDATE customers SET city = '台北';` 一按執行，全台所有顧客的地址都會變成台北。
- **使用 `!=` 篩選時以為會包含 `NULL`**：`DELETE FROM customers WHERE city != '台北';` **不會**刪掉 `city IS NULL` 的顧客（原因見 1.5 節 `NULL` 三值邏輯）。
- **誤把 `VALUES(col)` 寫在新程式碼裡**：8.4 / 9.7 會持續發出棄用警告，應全面改用 Row Alias。

---

### 1.5 進階查詢技巧

#### A. 子查詢（Subquery）vs CTE（`WITH` 語法）

**淺白比喻**：子查詢像「俄羅斯套娃」，一層包一層，寫到第三層時連自己都要數括號；**CTE（Common Table Expression，公用資料表運算式）**使用 `WITH` 關鍵字，像寫程式時先宣告有名字的中間變數，由上而下閱讀一目了然。

```sql
-- 寫法一：子查詢（找出高於「全體平均單價」的商品）
SELECT product_id, product_name, unit_price
FROM products
WHERE unit_price > (SELECT AVG(unit_price) FROM products)
ORDER BY unit_price DESC;

-- 寫法二：CTE（多步驟統計各顧客「非取消訂單總額」，再篩選 VIP 級別）
WITH valid_orders AS (
    SELECT order_id, customer_id, status
    FROM orders
    WHERE status <> 'cancelled'
),
customer_spend AS (
    SELECT
        vo.customer_id,
        COUNT(DISTINCT vo.order_id) AS order_count,
        SUM(oi.quantity * oi.unit_price) AS gross_spend
    FROM valid_orders AS vo
    INNER JOIN order_items AS oi ON oi.order_id = vo.order_id
    GROUP BY vo.customer_id
)
SELECT
    c.customer_id,
    c.full_name,
    COALESCE(cs.order_count, 0) AS order_count,
    COALESCE(cs.gross_spend, 0.00) AS gross_spend
FROM customers AS c
LEFT JOIN customer_spend AS cs ON cs.customer_id = c.customer_id
ORDER BY gross_spend DESC, c.customer_id ASC;
```

**實測輸出（MySQL 8.4.13）**：

| customer_id | full_name | order_count | gross_spend |
| :--- | :--- | :--- | :--- |
| 8 | 周柏翰 | 2 | 3970.00 |
| 1 | 林佳穎 | 3 | 2900.00 |
| 3 | 王雅婷 | 2 | 2480.00 |
| 2 | 陳冠宇 | 2 | 1610.00 |
| 5 | 李怡君 | 1 | 910.00 |
| 4 | 張家豪 | 1 | 590.00 |
| 6 | 黃志明 | 0 | 0.00 |
| 7 | 吳佩珊 | 0 | 0.00 |

> **版本提醒**：CTE（`WITH` / `WITH RECURSIVE`）自 MySQL 8.0 起支援，MySQL 8.4 / 9.7 皆完整可用；若在 5.7 的舊文章裡看到「MySQL 不支援 `WITH`」，那已經是過時資訊。

#### B. `CASE WHEN`（在 SQL 裡寫 if-else）

`CASE WHEN` 由上往下逐條判斷，符合第一條就立刻回傳對應值；如果漏寫 `ELSE`，所有條件都不符合時會回傳 `NULL`。它也能包進 `SUM()` 做樞紐統計（Conditional Aggregation）：

```sql
-- 1) 搜尋式 CASE WHEN：依商品單價標示價格帶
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

-- 2) 條件聚合：一張報表同時統計各狀態的訂單數量
SELECT
    COUNT(*) AS total_orders,
    SUM(CASE WHEN status = 'shipped'   THEN 1 ELSE 0 END) AS shipped_cnt,
    SUM(CASE WHEN status = 'paid'      THEN 1 ELSE 0 END) AS paid_cnt,
    SUM(CASE WHEN status = 'pending'   THEN 1 ELSE 0 END) AS pending_cnt,
    SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled_cnt
FROM orders;
```

**實測輸出（MySQL 8.4.13）**：

| total_orders | shipped_cnt | paid_cnt | pending_cnt | cancelled_cnt |
| :--- | :--- | :--- | :--- | :--- |
| 12 | 6 | 3 | 2 | 1 |

#### C. `NULL` 三值邏輯（Three-Valued Logic）與經典陷阱

**淺白比喻**：`NULL` **不是**數字 `0`，**不是**空字串 `""`，也不是 `FALSE`——它代表「**未知／尚未填寫**」。問資料庫「一位尚未填寫電話的顧客，他的電話等於 `NULL` 嗎？」答案不是 TRUE 也不是 FALSE，而是 **UNKNOWN（不知道）**！

在 SQL 的三值邏輯（`TRUE` / `FALSE` / `UNKNOWN`）中，`WHERE` **只會留下結果為 `TRUE` 的資料列**，`FALSE` 與 `UNKNOWN` 一律被丟掉。

| 運算式 | 結果 |
| :--- | :--- |
| `NULL = NULL` | `UNKNOWN`（不是 `TRUE`！） |
| `NULL != 100` | `UNKNOWN`（不是 `TRUE`！） |
| `NULL IS NULL` | `TRUE` |
| `NULL IS NOT NULL` | `FALSE` |
| `NULL <=> NULL`（安全等號） | `1`（`TRUE`！） |
| `TRUE AND UNKNOWN` | `UNKNOWN` |
| `FALSE AND UNKNOWN` | `FALSE` |
| `TRUE OR UNKNOWN` | `TRUE` |
| `FALSE OR UNKNOWN` | `UNKNOWN` |
| `NOT UNKNOWN` | `UNKNOWN` |

**必學 4 個處理 `NULL` 的工具**：

1. **`IS NULL` / `IS NOT NULL`**：判斷是否為空值的唯一標準寫法。
2. **`<=>`（NULL-safe equal，安全等號）**：當兩邊都是 `NULL` 時回傳 `1`，只有一邊是 `NULL` 時回傳 `0`，兩邊都非 `NULL` 時等同 `=`。很適合用於比對兩個都可能為 `NULL` 的欄位是否「相同」。
3. **`COALESCE(a, b, c, ...)`**：ANSI SQL 標準函式，回傳參數列表中**第一個非 `NULL` 的值**（可跨資料庫使用）。
4. **`IFNULL(a, b)`**：MySQL 專屬簡寫（相當於雙參數版 `COALESCE(a, b)`）。

```sql
-- 1) 示範 IS NULL、COALESCE 與安全等號 <=>
SELECT
    emp_id,
    emp_name,
    bonus,
    COALESCE(bonus, 0.00) AS bonus_or_zero,
    bonus <=> NULL        AS is_bonus_null_safe,
    bonus = 0.00          AS equals_zero_raw
FROM employees
ORDER BY emp_id;
```

**實測輸出（MySQL 8.4.13）**：

| emp_id | emp_name | bonus | bonus_or_zero | is_bonus_null_safe | equals_zero_raw |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | 林執行 | 15000.00 | 15000.00 | 0 | 0 |
| 2 | 陳技術 | 12000.00 | 12000.00 | 0 | 0 |
| 3 | 吳後端 | 8000.00 | 8000.00 | 0 | 0 |
| 4 | 黃資料 | NULL | 0.00 | 1 | NULL |
| 5 | 周產品 | 10000.00 | 10000.00 | 0 | 0 |
| 6 | 鄭設計 | 0.00 | 0.00 | 0 | 1 |
| 7 | 蔡客服 | NULL | 0.00 | 1 | NULL |
| 8 | 劉實習 | 0.00 | 0.00 | 0 | 1 |

##### 經典核爆陷阱：`NOT IN` 遇到子查詢含 `NULL` 會回傳 0 筆！

`employees` 表中，`emp_id = 1`（林執行）的 `manager_id` 是 `NULL`。假設你想找出「不是任何人的主管」的員工：

```sql
-- 陷阱寫法：回傳 0 筆（因為等價於 emp_id != 1 AND emp_id != 2 AND ... AND emp_id != NULL）
SELECT emp_id, emp_name
FROM employees
WHERE emp_id NOT IN (SELECT manager_id FROM employees);

-- 正確寫法一（推薦）：使用 NOT EXISTS（不受子查詢 NULL 影響）
SELECT e.emp_id, e.emp_name
FROM employees AS e
WHERE NOT EXISTS (
    SELECT 1
    FROM employees AS sub
    WHERE sub.manager_id = e.emp_id
)
ORDER BY e.emp_id;

-- 正確寫法二：先過濾子查詢中的 NULL（WHERE manager_id IS NOT NULL）
SELECT emp_id, emp_name
FROM employees
WHERE emp_id NOT IN (
    SELECT manager_id
    FROM employees
    WHERE manager_id IS NOT NULL
)
ORDER BY emp_id;
```

**正確寫法的實測輸出（MySQL 8.4.13）**：

| emp_id | emp_name |
| :--- | :--- |
| 4 | 黃資料 |
| 6 | 鄭設計 |
| 7 | 蔡客服 |
| 8 | 劉實習 |

---

## 4. 本章實作練習與自我檢核題

### 動手實作

請開啟並執行本章實作腳本：[01-sql-basics-and-dml.sql](#/database/mysql/labs/01-sql-basics-and-dml)（執行方式總覽見 [labs/README.md](#/database/mysql/labs/overview)）。腳本內已建立 `mysql_lab_ch01` 資料庫、7 張表與完整中文＋英文示範資料，並附有對應 1.1～1.5 的可執行範例以及多道練習題與註解解答。

### 自我檢核題

**題目 1**：以下查詢在 MySQL 8.4 / 9.7 預設環境下會發生什麼事？為什麼？應該如何修正？

```sql
SELECT status, order_date, COUNT(*)
FROM orders
GROUP BY status;
```

**參考解答**

會發生 `ERROR 1055 (42000)`，因為預設 `sql_mode` 包含 `ONLY_FULL_GROUP_BY`。`order_date` 既未出現在 `GROUP BY` 子句中，也不是聚合函式，且不函數相依於 `status`（同一個狀態有多筆不同日期的訂單）。修正方式視業務需求：
- 若想看每個狀態「最近一筆訂單時間」：`SELECT status, MAX(order_date) AS latest_order, COUNT(*) FROM orders GROUP BY status;`
- 若想依狀態與日期分別統計：將 `order_date`（或 `DATE(order_date)`）也放進 `GROUP BY`。

**題目 2**：`WHERE` 與 `HAVING` 都能寫篩選條件，請說明兩者在邏輯執行順序上的差別，以及「統計各顧客**已出貨**訂單數，只留下出貨達 2 筆以上的顧客」這題應把兩個條件各放在哪裡？

**參考解答**

`WHERE` 在 `GROUP BY` **之前**執行，用來篩選單筆資料列，不能包含聚合函式；`HAVING` 在 `GROUP BY` 與聚合計算**之後**執行，用來篩選群組結果。因此：
- `status = 'shipped'` 應放在 **`WHERE`**（分組前排除非出貨訂單）。
- `COUNT(*) >= 2` 應放在 **`HAVING`**（分組後篩選訂單數達標者）。

**題目 3**：使用 `LEFT JOIN` 查詢「所有商品分類與其上架中商品數量」時，如果把 `p.is_active = 1` 寫在 `WHERE` 而不是 `ON`，會造成什麼錯誤結果？又如果用了 `COUNT(*)` 而不是 `COUNT(p.product_id)` 會怎樣？

**參考解答**

1. 把 `p.is_active = 1` 寫在 `WHERE` 會將「沒有任何商品」或「只有下架商品」的分類（右表欄位為 `NULL` 或 `is_active = 0`）整列過濾掉，讓 `LEFT JOIN` 退化回類似 `INNER JOIN` 的行為。
2. 即使正確寫在 `ON`，若用 `COUNT(*)`，沒有上架商品的分類仍會因左表保留了 1 列而回傳 `1`，而非正確的 `0`。必須改用 `COUNT(p.product_id)`。

**題目 4**：為什麼 `SELECT emp_id FROM employees WHERE bonus != 10000;` 不會回傳 `bonus` 為 `NULL` 的員工？如果想把 `NULL` 員工也納入結果，應怎麼改寫？

**參考解答**

在 SQL 三值邏輯中，`NULL != 10000` 的結果不是 `TRUE` 而是 `UNKNOWN`，而 `WHERE` 只會保留結果為 `TRUE` 的資料列。改寫方式：
- `WHERE bonus != 10000 OR bonus IS NULL`
- 或使用安全等號取反：`WHERE NOT (bonus <=> 10000)`
- 或使用 `COALESCE`（當確定 `NULL` 可視為 `0` 時）：`WHERE COALESCE(bonus, 0) != 10000`

**題目 5**：想把 `order_items` 寫入資料，若 `(order_id, product_id)` 唯一鍵重複就改為累加數量並更新單價，MySQL 8.4 / 9.7 建議的寫法是什麼？舊寫法哪裡有問題？

**參考解答**

應使用 Row Alias 語法（例如 `AS new`）：
```sql
INSERT INTO order_items (order_id, product_id, quantity, unit_price)
VALUES (1002, 103, 2, 380.00) AS new
ON DUPLICATE KEY UPDATE
    quantity   = order_items.quantity + new.quantity,
    unit_price = new.unit_price;
```
舊寫法 `VALUES(quantity)` 在 MySQL 8.0.20 起已棄用（會產生棄用警告），不應再用於新專案。

**題目 6**：要對正式資料庫執行一筆 `UPDATE` 把某批訂單改為已取消，請寫出完整的安全操作步驟；另說明為什麼 `employees` 表用 `NOT IN (SELECT manager_id FROM employees)` 會查不到任何資料。

**參考解答**

1. 安全操作步驟：(a) 先用完全相同的 `WHERE` 條件執行 `SELECT` 確認影響列數與資料內容；(b) 不要隨意關閉 `SQL_SAFE_UPDATES`；(c) 確認無誤後才執行 `UPDATE`（建議在交易內進行，詳見第 5 章）；(d) 完成後再 `SELECT` 驗證結果。
2. 因為 `employees.manager_id` 包含 `NULL`（頂層主管），`x NOT IN (1, 2, 3, 5, NULL)` 等價於 `x != 1 AND x != 2 AND x != 3 AND x != 5 AND x != NULL`，最後一項永遠是 `UNKNOWN`，導致整個 `AND` 結果永遠不是 `TRUE`，因此回傳 0 筆。應改用 `NOT EXISTS` 或在子查詢補上 `WHERE manager_id IS NOT NULL`。

---

## 5. 前後章導覽

| 上一章 | 返回總覽 | 下一章 |
| :--- | :--- | :--- |
| [第 0 章：環境準備與起手式](#/database/mysql/chapters/00-environment-setup) | [教材總覽](#/database/mysql/overview) | [第 2 章：資料表設計與型態選擇](#/database/mysql/chapters/02-schema-design-and-types) |
