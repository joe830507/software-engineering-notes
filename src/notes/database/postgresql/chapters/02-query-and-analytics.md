上一章：[第 1 章：基礎語法與核心型別](#/database/postgresql/chapters/01-basics-and-types) | [回總覽](#/database/postgresql/overview) | 下一章：[第 3 章：PostgreSQL 獨門利器與程式化能力](#/database/postgresql/chapters/03-jsonb-and-plpgsql)

# 第 2 章：實戰查詢與報表分析（練出肌肉記憶）

> **白話學習目標**：學會像拼拼圖一樣把多張資料表安全地串起來、避開會讓結果憑空歸零的 `NULL` 與時間邊界陷阱，並運用 `GROUP BY`、`FILTER`、CTE（通用資料表運算式）、視窗函數（Window Function）與遞迴查詢（Recursive CTE），寫出主管與後端工程師每天都會用到的真實報表。

---

## 本章前置準備

本章所有範例皆使用「寶島選物（Formosa Select）」練習資料庫，並相容 **PostgreSQL 13–19**（少數僅限 PostgreSQL 19+ 的語法會特別標註並提供相容替代寫法）。請確認你已完成以下步驟：

1. 已依序執行 [`docs/sql/00_sample_schema.sql`](#/database/postgresql/sql/00-sample-schema) 與 [`docs/sql/01_sample_data.sql`](#/database/postgresql/sql/01-sample-data)（或直接貼入 Crunchy Data Postgres Playground 執行）。
2. 特別留意測試資料中的「刻意邊界設計」，本章會反覆用它們重現實務常見問題：
   - **部門 6（儲備專案部）**：尚無任何員工。
   - **員工 16（周佩珊）**：外部法務顧問，`department_id` 為 `NULL`。
   - **分類 14（季節特賣保留區）**：停用中且尚無任何商品。
   - **商品 34–36**：從未出現在任何訂單明細中；商品 35 的 `category_id` 為 `NULL`。
   - **會員 56–60**：從未下過任何訂單；部分會員的 `referred_by`、`phone` 與 `raw_note` 為 `NULL` 或包含多餘空白與連字號。
   - **訂單 1–3**：時間分別落在 `2026-02-28 23:59:59.500+08`、`2026-03-01 00:00:00+08` 與 `2026-03-01 00:00:00.001+08`，用來檢驗跨日與跨時區邊界。
   - **`orders.coupon_code`**：共 819 筆為 `NULL`，其餘 181 筆使用 `WELCOME100`、`VIP200` 或 `FREESHIP`。
3. 你可以搭配開啟本章練習腳本 [`docs/sql/ch02_practice.sql`](#/database/postgresql/sql/ch02-practice)，一邊閱讀一邊逐段執行驗證。

> [!NOTE]
> 本文所有「預期輸出」皆依 `01_sample_data.sql` 的確定性測試資料推導；若查詢結果筆數較多，僅展示前幾筆並明確標示總筆數與顯示筆數。

---

## 2.1 多表關聯（Join）與子查詢

**白話比喻**：真實世界的系統不會把所有資料硬塞進同一張 Excel 大表，而是拆成「部門表」、「員工表」、「會員表」、「訂單表」等各自獨立的資料夾。`JOIN`（關聯）就像**拼拼圖**：你要決定「只留兩邊都對得上的拼圖」（`INNER JOIN`）、「保留左邊全部、右邊對不到先留白」（`LEFT JOIN`），還是「兩邊一塊都不准丟」（`FULL OUTER JOIN`）。

### 2.1.1 `INNER JOIN`、`LEFT JOIN`、`FULL OUTER JOIN` 比較

| 關聯類型 | 白話規則 | 部門（6 筆）關聯員工（16 筆）結果 | 常見應用場景 |
| :--- | :--- | :--- | :--- |
| `INNER JOIN` | 只留兩邊都配對成功的資料列 | **15 筆**（少了部門 6 與員工 16） | 查詢有效訂單與其會員名稱 |
| `LEFT JOIN` | 左表全保留，右表配不到補 `NULL` | **16 筆**（若以 `employees` 為左表，保留員工 16，部門欄為 `NULL`） | 找出從未下單的會員、從未售出的商品 |
| `FULL OUTER JOIN` | 左右兩表都保留，各自配不到補 `NULL` | **17 筆**（同時保留部門 6 與員工 16） | 雙向資料稽核、對帳差異比對 |

先用 `FULL OUTER JOIN` 一次看清楚部門 6 與員工 16 的差異：

```sql
-- 2.1.1 雙向對帳：同時找出「無員工的部門」與「無部門的員工」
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
```

**預期輸出（共 17 筆，此處列出頭尾關鍵的 8 筆，其餘為部門 3–5 員工）**：

| department_id | department_name | employee_id | full_name | job_title |
| :---: | :--- | :---: | :--- | :--- |
| 1 | 經營管理部 | 1 | 陳志明 | 執行長 |
| 2 | 平台研發部 | 2 | 林雅婷 | 技術副總 |
| 2 | 平台研發部 | 6 | 黃詩涵 | 後端架構師 |
| 2 | 平台研發部 | 7 | 吳承翰 | 資料工程師 |
| 2 | 平台研發部 | 8 | 蔡佳穎 | 資料庫管理師 |
| 2 | 平台研發部 | 9 | 許哲銘 | 全端工程師 |
| 6 | 儲備專案部 | `NULL` | `NULL` | `NULL` |
| `NULL` | `NULL` | 16 | 周佩珊 | 外部法務顧問 |

若把 `FULL OUTER JOIN` 換成 `INNER JOIN`，上表最後兩列會直接消失，只剩下 15 筆。

### 2.1.2 反關聯（Anti-Join）：找出「沒有紀錄」的資料

想知道哪些會員註冊後從未下過單，或哪些商品上架後從未售出，最經典的寫法是 `LEFT JOIN` 搭配 `IS NULL`：

```sql
-- 2.1.2a 找出從未下單的會員（共 5 筆）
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
```

**預期輸出（共 5 筆）**：

| customer_id | full_name | email | city |
| :---: | :--- | :--- | :--- |
| 56 | 王佩君 | `member056@example.tw` | 嘉義市 |
| 57 | 吳建廷 | `member057@example.tw` | 台北市 |
| 58 | 劉怡芳 | `member058@example.tw` | 新北市 |
| 59 | 蔡志偉 | `member059@example.tw` | 桃園市 |
| 60 | 楊詩婷 | `member060@example.tw` | 台中市 |

同樣套用在商品表與訂單明細表，就能抓出從未售出的商品 34–36（3 筆）：

```sql
-- 2.1.2b 找出從未出現在訂單明細的商品（共 3 筆）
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
```

**預期輸出（共 3 筆）**：

| product_id | sku | product_name | is_active |
| :---: | :--- | :--- | :---: |
| 34 | `SKU-EX-001` | 限量紀念純銅濾架（未售） | `true` |
| 35 | `SKU-EX-002` | 待分類樣品展示組 | `true` |
| 36 | `SKU-EX-003` | 舊版藍牙耳機初代（停售） | `false` |

### 2.1.3 半關聯（Semi-Join）：`EXISTS` vs `IN`

假設行銷部門要撈出「至少有 1 筆已完成（`completed`）訂單的會員名單」，每人只列一次。如果直接寫 `INNER JOIN orders`，一位下過 10 單的會員就會重複出現 10 次；這時應該用 **`EXISTS`** 或 **`IN`**：

```sql
-- 2.1.3 推薦寫法：EXISTS（找到第 1 筆符合條件即可停止掃描）
SELECT c.customer_id, c.full_name, c.tier
FROM public.customers AS c
WHERE EXISTS (
    SELECT 1
    FROM public.orders AS o
    WHERE o.customer_id = c.customer_id
      AND o.status = 'completed'
)
ORDER BY c.customer_id;

-- 等價寫法：IN（子查詢不含 NULL 時結果相同）
SELECT c.customer_id, c.full_name, c.tier
FROM public.customers AS c
WHERE c.customer_id IN (
    SELECT o.customer_id
    FROM public.orders AS o
    WHERE o.status = 'completed'
)
ORDER BY c.customer_id;
```

**預期輸出（兩者皆為 55 筆，即會員 1–55；此處顯示前 5 筆）**：

| customer_id | full_name | tier |
| :---: | :--- | :--- |
| 1 | 陳小明 | platinum |
| 2 | 林佳慧 | platinum |
| 3 | 黃俊傑 | platinum |
| 4 | 張雅雯 | platinum |
| 5 | 李家豪 | platinum |

> [!TIP]
> 在 PostgreSQL 中，查詢最佳化器（Planner）常會把 `EXISTS` 與（無 `NULL` 風險的）`IN` 都轉成相同的 Semi-Join 執行計畫，但當子查詢表很大或條件含多欄位比對時，**`EXISTS` 的語意更直覺，也不怕欄位出現 `NULL`**。

### 2.1.4 經典地雷：`NOT EXISTS` vs `NOT IN` 的 `NULL` 陷阱

在 SQL 的三值邏輯（Three-Valued Logic：`TRUE` / `FALSE` / `UNKNOWN`）裡，`x NOT IN (1, 2, NULL)` 會展開成 `x <> 1 AND x <> 2 AND x <> NULL`。由於「與 `NULL` 比較」的結果永遠是 `UNKNOWN`，整串 `AND` 的結果不是 `FALSE` 就是 `UNKNOWN`，**永遠不會是 `TRUE`**，最後查詢會回傳 **0 筆**！

我們直接用資料庫中兩個可空欄位實證：`customers.referred_by`（有 17 筆 `NULL`）與 `orders.coupon_code`（有 819 筆 `NULL`）。

```sql
-- 2.1.4a 錯誤示範（customers.referred_by 含 NULL）：回傳 0 筆！
SELECT COUNT(*) AS wrong_non_referrer_count
FROM public.customers AS c
WHERE c.customer_id NOT IN (
    SELECT r.referred_by
    FROM public.customers AS r
);

-- 2.1.4b 正確寫法：NOT EXISTS（回傳 50 筆）
SELECT COUNT(*) AS safe_non_referrer_count
FROM public.customers AS c
WHERE NOT EXISTS (
    SELECT 1
    FROM public.customers AS r
    WHERE r.referred_by = c.customer_id
);

-- 2.1.4c 第二實證（orders.coupon_code 含 NULL）：
-- 目標：找出有使用優惠券、但該券種「沒出現在前 11 筆訂單」的訂單數
-- 前 11 筆訂單中，1–10 號的 coupon_code 為 NULL，11 號為 'WELCOME100'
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
```

**預期輸出**：

| wrong_non_referrer_count |
| :---: |
| 0 |

| safe_non_referrer_count |
| :---: |
| 50 |

| not_in_with_null | not_exists_safe | not_in_filtered |
| :---: | :---: | :---: |
| 0 | 91 | 91 |

> 數字驗證：`VIP200` 共 53 筆 + `FREESHIP` 共 38 筆 = **91 筆**。只要子查詢少寫一行 `IS NOT NULL`，`NOT IN` 就會安靜地交出 0 筆，完全不會出現錯誤！

### 2.1.5 `UNION` vs `UNION ALL`

兩者都能把**欄位數相同且型別相容**的兩個查詢結果「垂直疊起來」：
- **`UNION`**：自動去掉重複列（內部需要額外排序或雜湊去重，較耗資源）。
- **`UNION ALL`**：原封不動保留所有列（速度較快）。

```sql
-- 2.1.5 合併「白金會員（1–6）」與「曾成功推薦他人的會員（1–10）」
-- UNION ALL：6 + 10 = 16 筆（會員 1–6 重複出現兩次）
SELECT c.customer_id, 'platinum' AS source_tag
FROM public.customers AS c
WHERE c.tier = 'platinum'
UNION ALL
SELECT DISTINCT c.referred_by, 'referrer' AS source_tag
FROM public.customers AS c
WHERE c.referred_by IS NOT NULL;

-- 比較只取 customer_id 時的筆數差異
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
```

**預期輸出（筆數比較）**：

| union_all_count | union_count |
| :---: | :---: |
| 16 | 10 |

> [!WARNING]
> **新手最常犯的 3 個 JOIN 錯誤**：
> 1. **在 `WHERE` 裡過濾 `LEFT JOIN` 右表**：例如 `LEFT JOIN orders o ON ... WHERE o.status = 'completed'`，會把沒有訂單（`o.status IS NULL`）的會員全濾掉，等於悄悄退化成 `INNER JOIN`。若要保留會員、只串已完成訂單，條件要寫在 **`ON` 子句**裡。
> 2. **忽略一對多展開（Fan-out）**：把 `orders` 直接 `JOIN order_items` 後再 `SUM(o.total_amount)`，一張含 4 項商品的訂單金額會被重複加 4 次！
> 3. **養成習慣用 `NOT EXISTS` 取代 `NOT IN`**：尤其當對方欄位沒有 `NOT NULL` 約束（像 `referred_by`、`coupon_code`）時，永遠不要冒 `NOT IN` 歸零的風險。

> [!TIP]
> 確定兩組結果不會重複、或業務上需要保留全部明細（例如合併「本月訂單」與「歷史封存訂單」）時，一律優先寫 **`UNION ALL`**，省下不必要的去重成本。

---

## 2.2 聚合運算、日期與字串處理

**白話比喻**：做報表就像會計月底結帳：先把散落的發票**依月份放進資料夾**（`GROUP BY`）、丟掉總額不到門檻的資料夾（`HAVING`）、用不同顏色的螢光筆分開計算「已成交」和「已取消」（`FILTER (WHERE ...)`），再統一以**台北牆上的時鐘**（`AT TIME ZONE 'Asia/Taipei'`）對準月初與月底，最後把寫得亂七八糟的電話與備註清理乾淨。

### 2.2.1 `GROUP BY` 與 `HAVING`

- `WHERE`：在**分組前**過濾單筆明細列（不能放 `SUM()`、`COUNT()` 等聚合函數）。
- `HAVING`：在**分組後**過濾整個群組（針對聚合結果設門檻）。

```sql
-- 2.2.1 統計有效訂單（paid / shipped / completed）在各城市的營收，
-- 僅保留有效訂單數 >= 105 筆的城市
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
```

**預期輸出（共 5 筆；其餘 3 個城市新竹市 104 筆、台北市 100 筆、嘉義市 89 筆被 `HAVING` 篩掉）**：

| city | valid_order_count | valid_revenue |
| :--- | :---: | :---: |
| 台中市 | 105 | 1864150.00 |
| 桃園市 | 105 | 1831620.00 |
| 高雄市 | 106 | 1768160.00 |
| 新北市 | 108 | 1766910.00 |
| 台南市 | 107 | 1730620.00 |

### 2.2.2 `FILTER (WHERE ...)` 條件聚合與每月營收統計

在傳統 SQL 裡，想在同一列同時統計「全部訂單」、「已完成」、「已取消」與「有用優惠券」，往往要寫一長串 `SUM(CASE WHEN ... THEN 1 ELSE 0 END)`。PostgreSQL 內建的 **`FILTER (WHERE ...)`** 語法更短、更好讀，也能直接套在 `SUM`、`AVG`、`COUNT` 等任何聚合函數後面。

同時，由於 `orders.ordered_at` 是 `TIMESTAMPTZ`（含時區的時間戳記），做「台灣每月報表」時**必須先轉成 `Asia/Taipei` 再截斷到月**（`DATE_TRUNC('month', ...)`）：

```sql
-- 2.2.2 每月訂單結構與有效營收報表（以台北時區為準）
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
```

**預期輸出（共 18 個月，涵蓋 `2025-07` 至 `2026-12`；此處顯示前 6 筆與 `2026-02`–`2026-03` 焦點月份）**：

| ym | total_orders | completed_orders | cancelled_orders | pending_orders | coupon_orders | valid_revenue | avg_paid_minutes |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| 2025-07 | 57 | 32 | 7 | 2 | 11 | 944760.00 | 28.9 |
| 2025-08 | 58 | 36 | 7 | 1 | 9 | 768450.00 | 26.8 |
| 2025-09 | 58 | 34 | 5 | 3 | 11 | 757760.00 | 27.3 |
| 2025-10 | 57 | 32 | 7 | 3 | 10 | 807840.00 | 27.0 |
| 2025-11 | 55 | 29 | 5 | 3 | 10 | 802130.00 | 27.1 |
| 2025-12 | 57 | 31 | 5 | 4 | 12 | 729340.00 | 27.4 |
| 2026-02 | 54 | 32 | 5 | 3 | 10 | 864600.00 | 26.4 |
| 2026-03 | 59 | 32 | 5 | 3 | 9 | 833110.00 | 26.9 |

*(註：上表展示 18 個月中的 8 列以供核對；`2025-07` 至 `2026-12` 全期有效訂單合計 **824 筆**、總有效營收 **14,108,460.00** 元。)*

### 2.2.3 時區與半開區間（Half-Open Interval）實戰驗證

為什麼 `AT TIME ZONE 'Asia/Taipei'` 和半開區間 `>= 開始 AND < 結束` 這麼重要？直接拿測試資料裡的邊界訂單來對帳！

```sql
-- 2.2.3a 比較 UTC 與台北時區在 2026-02 的差異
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

-- 2.2.3b 比較 BETWEEN 與半開區間對 2026-02 訂單筆數的影響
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
```

**預期輸出**：

| tz_mode | feb_orders | feb_valid_revenue |
| :--- | :---: | :---: |
| Asia/Taipei | 54 | 864600.00 |
| UTC | 55 | 877150.00 |

| between_235959_missed_ms | between_mar01_overcounted | half_open_exact |
| :---: | :---: | :---: |
| 53 | 55 | 54 |

> **差額去哪了？**
> - 用 `UTC` 截斷時，訂單 2（`2026-03-01 00:00:00+08`，19,240 元）與訂單 3（`2026-03-01 00:00:00.001+08`，9,450 元）的 UTC 時間是 `2026-02-28 16:00`，會被錯塞進二月；同時訂單 182（`2026-02-01 00:14:00+08`，16,140 元）則掉回一月。兩相抵消後，二月營收多出 `19,240 + 9,450 - 16,140 = 12,550` 元！
> - 用 `BETWEEN ... 23:59:59+08` 會漏掉 **訂單 1**（`23:59:59.500+08`），少算 1 筆；改寫到 `03-01 00:00:00+08` 又會誤抓 **訂單 2**，多算 1 筆。只有**半開區間 `>= '2026-02-01 00:00:00+08' AND < '2026-03-01 00:00:00+08'`** 永遠精準且不重不漏！

### 2.2.4 時間加減與間隔（`INTERVAL`）

在 PostgreSQL 中，兩個 `TIMESTAMPTZ` 相減會得到 `INTERVAL`（時間間隔）；反過來也可以在時間上加減 `INTERVAL`：

```sql
-- 2.2.4 觀察訂單 1–3 的付款耗時，並計算全部已付款訂單的平均付款時間
SELECT
    o.order_id,
    o.order_no,
    o.ordered_at AT TIME ZONE 'Asia/Taipei' AS ordered_tpe,
    o.paid_at AT TIME ZONE 'Asia/Taipei'    AS paid_tpe,
    o.paid_at - o.ordered_at                AS payment_latency
FROM public.orders AS o
WHERE o.order_id IN (1, 2, 3)
ORDER BY o.order_id;
```

**預期輸出（共 3 筆）**：

| order_id | order_no | ordered_tpe | paid_tpe | payment_latency |
| :---: | :--- | :--- | :--- | :--- |
| 1 | `FS-202602-00001` | `2026-02-28 23:59:59.5` | `2026-03-01 00:05:59.5` | `00:06:00` |
| 2 | `FS-202603-00002` | `2026-03-01 00:00:00` | `2026-03-01 00:07:00` | `00:07:00` |
| 3 | `FS-202603-00003` | `2026-03-01 00:00:00.001` | `2026-03-01 00:08:00.001` | `00:08:00` |

> 補充：全部 853 筆 `paid_at IS NOT NULL` 的訂單中，平均付款時間約為 **26.93 分鐘**（含 `paid`、`shipped`、`completed` 與 `refunded`）。

### 2.2.5 字串清理與格式轉換

匯入外部名單時，手機號碼和備註欄常混雜前後空白、連字號、大小寫不一與 `NULL`。善用 `TRIM`、`REGEXP_REPLACE`、`LOWER`、`UPPER`、`COALESCE` 與 `TO_CHAR`，就能直接在查詢層清出標準格式：

```sql
-- 2.2.5 清理 customers.phone 與 customers.raw_note（顯示前 6 筆與第 10 筆）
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
```

**預期輸出（共 6 筆）**：

| customer_id | full_name | clean_phone | clean_note_lower | tier_upper | registered_date |
| :---: | :--- | :--- | :--- | :--- | :--- |
| 1 | 陳小明 | `0920011111` | `平日上班時間收件` | `PLATINUM` | `2024-01-19` |
| 3 | 黃俊傑 | `0913103203` | `(無備註)` | `PLATINUM` | `2024-02-06` |
| 4 | 張雅雯 | `0920044444` | `phone_verify: ok` | `PLATINUM` | `2024-02-15` |
| 5 | 李家豪 | `0910061725` | `偏好週末配送` | `PLATINUM` | `2024-02-24` |
| 6 | 王心怡 | `0916106206` | `vip 優先出貨 / vip_tag` | `PLATINUM` | `2024-03-04` |
| 10 | 楊怡芳 | `(未填寫)` | `phone_verify: ok` | `GOLD` | `2024-04-09` |

*(註：上述 `clean_phone` 在 60 位會員中共有 6 位顯示 `(未填寫)`；`clean_note_lower` 共有 10 位顯示 `(無備註)`。第 4 個參數 `'g'` 代表 global 全部替換，沒寫 `'g'` 時 `REGEXP_REPLACE` 只會替換第 1 個符合處！)*

> [!WARNING]
> **常見錯誤與除錯提示**：
> - **`SELECT` 出現未聚合欄位**：`column "o.order_id" must appear in the GROUP BY clause or be used in an aggregate function`。記住：`SELECT` 中除了聚合函數外，每個欄位都必須寫在 `GROUP BY` 裡。
> - **`COUNT(*)` vs `COUNT(欄位)`**：`COUNT(*)` 計算總列數；`COUNT(o.coupon_code)` 會**自動跳過 `NULL`**（所以 `orders` 上 `COUNT(*)` 是 1,000，`COUNT(coupon_code)` 只有 181）。
> - **`REGEXP_REPLACE` 忘了 `'g'`**：處理 `0913-103-203` 若沒加 `'g'`，只會刪掉第一個連字號，變成 `0913103-203`。
> - **對時間欄位做 `DATE_TRUNC` 忘了轉時區**：若伺服器時區是 UTC，直接 `DATE_TRUNC('month', ordered_at)` 就會讓台灣凌晨 00:00–07:59 的訂單全部「提早一天」掉進上個月。

---

## 2.3 進階 SQL：CTE、視窗函數與遞迴查詢

**白話比喻**：
- **CTE（Common Table Expression，通用資料表運算式，`WITH` 語法）**：像做菜前的「備料小碗」，把一長串難讀的子查詢拆成一個個有清楚名稱的步驟，由上往下讀一目了然。
- **視窗函數（Window Functions）**：像從旁邊「偷看」隔壁幾張牌——不像 `GROUP BY` 會把明細壓扁成一列，視窗函數**保留原本的每一列**，同時幫你加上排名、上個月業績與累計總額。
- **遞迴查詢（Recursive CTE）**：像沿著族譜或資料夾一路往下展開，不管商品分類或主管層級有幾層，一段 SQL 就能全部走完。

### 2.3.1 CTE（`WITH`）與視窗函數基礎：`ROW_NUMBER`、`RANK`、`DENSE_RANK`

當數值出現**平手（並列）**時，三個排名函數的差別最明顯。我們用 `products.unit_price` 實證（`SKU-KB-002` 與 `SKU-KT-001` 的單價都是 `2890.00`）：

```sql
-- 2.3.1 比較 ROW_NUMBER、RANK、DENSE_RANK 在同分（2890.00）時的行為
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
```

**預期輸出（共 5 筆，聚焦於同分區段）**：

| sku | product_name | unit_price | rn | rk | drk |
| :--- | :--- | :---: | :---: | :---: | :---: |
| `SKU-WK-002` | 矮軸便攜無線鍵盤 | 2990.00 | 13 | 13 | 13 |
| `SKU-KB-002` | 紅軸靜音機械鍵盤 104 鍵 | 2890.00 | 14 | 14 | 14 |
| `SKU-KT-001` | 日本鑄鐵平底煎鍋 26cm | 2890.00 | 15 | 14 | 14 |
| `SKU-OD-001` | 防潑水登山後背包 30L | 2790.00 | 16 | **16** | **15** |
| `SKU-HP-002` | 真無線通勤藍牙耳機 | 2690.00 | 17 | 17 | 16 |

一眼就看懂三者差別：
- `ROW_NUMBER()`：不允許平手，硬排出 `13, 14, 15, 16, 17`（記得加上第二排序鍵 `product_id` 確保每次執行順序穩定）。
- `RANK()`：允許並列，但**會跳號**（`14, 14, 16`）。
- `DENSE_RANK()`：允許並列，且**不跳號**（`14, 14, 15`）。

> [!NOTE]
> 在 PostgreSQL 12+（涵蓋 13–19）中，單純只被引用一次且沒有副作用的 CTE 預設會被查詢最佳化器「內聯（Inline）」以爭取更快效能。若你刻意想把某個步驟先算好再重用，可以寫 `WITH name AS MATERIALIZED (...)`。

### 2.3.2 跨列比較與累計總和：`LAG()`、`LEAD()`、`SUM(...) OVER`

把每月營收計算拆進 CTE，再用 `LAG()` 取上月營收、`LEAD()` 取下月營收，並用 `SUM(...) OVER (ORDER BY ym ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)` 計算累計營收：

```sql
-- 2.3.2 每月營收：月增率（MoM）、前／後月比較與累計營收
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
```

**預期輸出（共 18 筆，此處顯示前 6 筆）**：

| ym | revenue | prev_rev | next_rev | mom_diff | mom_pct | running_revenue |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| 2025-07 | 944760.00 | `NULL` | 768450.00 | `NULL` | `NULL` | 944760.00 |
| 2025-08 | 768450.00 | 944760.00 | 757760.00 | -176310.00 | -18.66 | 1713210.00 |
| 2025-09 | 757760.00 | 768450.00 | 807840.00 | -10690.00 | -1.39 | 2470970.00 |
| 2025-10 | 807840.00 | 757760.00 | 802130.00 | 50080.00 | 6.61 | 3278810.00 |
| 2025-11 | 802130.00 | 807840.00 | 729340.00 | -5710.00 | -0.71 | 4080940.00 |
| 2025-12 | 729340.00 | 802130.00 | 693490.00 | -72790.00 | -9.07 | 4810280.00 |

*(註：最後一個月 `2026-12` 的 `running_revenue` 為 `14108460.00`，`next_rev` 為 `NULL`。)*

#### 版本註記：PostgreSQL 19+ `IGNORE NULLS`

實務上常遇到「往前找**上一個非 `NULL`** 的值」，例如觀察訂單 11–24 時，想知道「上一張**有使用優惠券**的訂單用了哪張券」。

- **PostgreSQL 19+** 原生支援 SQL 標準的 `IGNORE NULLS` / `RESPECT NULLS` 子句（預設為 `RESPECT NULLS`），語法位置在函數括號之後、`OVER` 之前，支援 `LAG`、`LEAD`、`FIRST_VALUE`、`LAST_VALUE`、`NTH_VALUE`：

```sql
-- 僅適用於 PostgreSQL 19+（PG 13–18 請改用下方相容寫法）
SELECT
    order_id,
    coupon_code,
    LAG(coupon_code) IGNORE NULLS OVER (ORDER BY order_id) AS last_non_null_coupon
FROM public.orders
WHERE order_id BETWEEN 11 AND 24
ORDER BY order_id;
```

- **PostgreSQL 13–18 通用寫法（計數分群法，Count-Group Trick）**：

```sql
-- 2.3.2b 相容 PG 13–19：找出「含本筆之前」最近一次出現的非 NULL 優惠券
-- （若要嚴格等價於 LAG，可在外層再套一層 LAG(filled_coupon) OVER (ORDER BY order_id)）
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
```

**預期輸出（顯示 `order_id` 11、12、13、17、18、22、23、24）**：

| order_id | coupon_code | prev_non_null_coupon |
| :---: | :--- | :--- |
| 11 | `WELCOME100` | `NULL` |
| 12 | `NULL` | `WELCOME100` |
| 13 | `NULL` | `WELCOME100` |
| 17 | `VIP200` | `WELCOME100` |
| 18 | `NULL` | `VIP200` |
| 22 | `WELCOME100` | `VIP200` |
| 23 | `FREESHIP` | `WELCOME100` |
| 24 | `NULL` | `FREESHIP` |

*(註：上例因 `order_id` 1–10 的 `coupon_code` 全為 `NULL`，所以從 11 開始計算與從 1 開始計算結果完全相同。)*

### 2.3.3 遞迴查詢（`WITH RECURSIVE`）：商品分類樹與組織架構樹

`WITH RECURSIVE` 由兩段組成，中間用 `UNION ALL` 連接：
1. **錨點查詢（Anchor Member）**：決定從哪裡出發（例如 `parent_id IS NULL` 的最頂層）。
2. **遞迴查詢（Recursive Member）**：拿上一層的結果去接下一層子節點，直到接不到新資料為止。

#### 實例一：4 層商品分類樹（`categories`）

```mermaid
flowchart TD
    C1["1 電子產品"] --> C4["4 電腦與周邊"]
    C1 --> C5["5 影音設備"]
    C4 --> C9["9 機械式鍵盤"]
    C4 --> C10["10 顯示器"]
    C9 --> C13["13 無線機械鍵盤 (第4層)"]
    C5 --> C11["11 耳機"]
    C2["2 居家生活"] --> C6["6 廚房用品"]
    C2 --> C7["7 寢具織品"]
    C6 --> C12["12 手沖咖啡器具"]
    C3["3 戶外休閒"] --> C8["8 露營裝備"]
    C3 --> C14["14 季節特賣保留區 (空分類/停用)"]
```

```sql
-- 2.3.3a 遞迴展開 4 層商品分類樹（含 path_ids 防循環保護）
WITH RECURSIVE category_tree AS (
    -- 錨點：最頂層分類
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

    -- 遞迴：往下串接子分類，同時檢查是否走進循環或超過深度上限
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
```

**預期輸出（共 14 筆，此處列出前 8 筆與分類 14）**：

| category_id | depth | is_active | indented_name | breadcrumb |
| :---: | :---: | :---: | :--- | :--- |
| 1 | 1 | `true` | 電子產品 | 電子產品 |
| 4 | 2 | `true` | `  電腦與周邊` | 電子產品 > 電腦與周邊 |
| 9 | 3 | `true` | `    機械式鍵盤` | 電子產品 > 電腦與周邊 > 機械式鍵盤 |
| 13 | 4 | `true` | `      無線機械鍵盤` | 電子產品 > 電腦與周邊 > 機械式鍵盤 > 無線機械鍵盤 |
| 10 | 3 | `true` | `    顯示器` | 電子產品 > 電腦與周邊 > 顯示器 |
| 5 | 2 | `true` | `  影音設備` | 電子產品 > 影音設備 |
| 11 | 3 | `true` | `    耳機` | 電子產品 > 影音設備 > 耳機 |
| 2 | 1 | `true` | 居家生活 | 居家生活 |
| 14 | 2 | `false` | `  季節特賣保留區` | 戶外休閒 > 季節特賣保留區 |

#### 實例二：4 層組織架構樹（`employees`）

```mermaid
flowchart TD
    E1["1 陳志明 (執行長)"] --> E2["2 林雅婷 (技術副總)"]
    E1 --> E3["3 王建豪 (行銷總監)"]
    E1 --> E4["4 張淑芬 (營運總監)"]
    E1 --> E16["16 周佩珊 (外部法務顧問 / 無部門)"]
    E2 --> E6["6 黃詩涵 (後端架構師)"]
    E2 --> E7["7 吳承翰 (資料工程師)"]
    E6 --> E8["8 蔡佳穎 (資料庫管理師)"]
    E6 --> E9["9 許哲銘 (全端工程師)"]
    E3 --> E10["10 鄭宛臻 (數位行銷專員)"]
    E3 --> E11["11 謝明軒 (內容企劃專員)"]
    E4 --> E5["5 李俊傑 (客服經理)"]
    E4 --> E12["12 楊詠晴 (倉儲調度專員)"]
    E4 --> E13["13 劉家豪 (供應鏈專員)"]
    E5 --> E14["14 郭怡君 (資深客服專員)"]
    E5 --> E15["15 賴柏宇 (客服專員 / 離職)"]
```

```sql
-- 2.3.3b 遞迴展開 4 層員工組織圖（以 LEFT JOIN 保留無部門的員工 16）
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
```

**預期輸出（共 16 筆，此處顯示前 6 筆與員工 16）**：

| employee_id | depth | department_name | job_title | reporting_path |
| :---: | :---: | :--- | :--- | :--- |
| 1 | 1 | 經營管理部 | 執行長 | 陳志明 |
| 2 | 2 | 平台研發部 | 技術副總 | 陳志明 -> 林雅婷 |
| 6 | 3 | 平台研發部 | 後端架構師 | 陳志明 -> 林雅婷 -> 黃詩涵 |
| 8 | 4 | 平台研發部 | 資料庫管理師 | 陳志明 -> 林雅婷 -> 黃詩涵 -> 蔡佳穎 |
| 9 | 4 | 平台研發部 | 全端工程師 | 陳志明 -> 林雅婷 -> 黃詩涵 -> 許哲銘 |
| 7 | 3 | 平台研發部 | 資料工程師 | 陳志明 -> 林雅婷 -> 吳承翰 |
| 16 | 2 | (未指派部門) | 外部法務顧問 | 陳志明 -> 周佩珊 |

> [!WARNING]
> **防範遞迴無窮迴圈**：如果髒資料造成「A 的主管是 B，B 的主管又是 A」，沒有防護的 `WITH RECURSIVE` 會一路展開直到塞爆記憶體或觸發逾時！務必加上 `path_ids` 循環檢查（`NOT (id = ANY(path_ids))`）與合理深度上限（`depth < 10`）。在 **PostgreSQL 14+** 中，也可以使用 SQL 標準的 `CYCLE category_id SET is_cycle USING path` 與 `SEARCH DEPTH FIRST` 內建子句簡化寫法。

> [!TIP]
> **不能在 `WHERE` 裡直接篩選視窗函數**：像 `WHERE ROW_NUMBER() OVER (...) = 1` 會直接出現錯誤（`window functions are not allowed in WHERE`）。正確做法是先包進 CTE（如 2.3.1 範例），再於外層 `WHERE rn = 1` 過濾。另外，計算累計總和時明確寫出 `ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`，可避免排序欄有重複值時，預設 `RANGE` 框架把同值列一起加總。

---

## 實作檢核練習

請先在 [`docs/sql/ch02_practice.sql`](#/database/postgresql/sql/ch02-practice) 中親自完成以下 6 題，再展開核對解答：

### 練習 1（Join 稽核）：列出所有部門的編制人數與薪資總額
請顯示所有 6 個部門（包含沒有任何員工的部門 6），輸出 `department_id`、`department_name`、員工人數 `employee_count` 與薪資總額 `total_salary`（無員工時顯示 `0.00`）。

**參考解答**

```sql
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
```

**預期輸出（共 6 筆）**：部門 1（1 人 / `180000.00`）、部門 2（5 人 / `528000.00`）、部門 3（3 人 / `240000.00`）、部門 4（3 人 / `238000.00`）、部門 5（3 人 / `188000.00`）、部門 6（**0 人 / `0.00`**）。注意必須寫 `COUNT(e.employee_id)` 而非 `COUNT(*)`，否則部門 6 會被誤算成 1 人！

### 練習 2（`NOT EXISTS` 與防 `NULL` 陷阱）：找出所有「無下單紀錄」的會員，並驗證他們是否推薦過別人
請用 `NOT EXISTS`（不可使用 `NOT IN`）找出從未下過任何訂單的會員，並標註這些會員是否曾出現在別人的 `referred_by` 中。

**參考解答**

```sql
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
```

**預期輸出（共 5 筆）**：會員 56（`referred_by` 為 `NULL`）、57（6）、58（7）、59（8）、60（9），且 `has_referred_others` 全為 `false`。

### 練習 3（聚合與 `FILTER`）：各會員等級的有效訂單統計與客單價
請統計四個會員等級（`platinum` / `gold` / `silver` / `standard`）的「總訂單數」、「有效訂單數（`paid`/`shipped`/`completed`）」、「有效營收」與「平均有效客單價（四捨五入至小數 2 位）」。

**參考解答**

```sql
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
```

**預期輸出（共 4 筆）**：

| tier | total_orders | valid_orders | valid_revenue | avg_order_value |
| :--- | :---: | :---: | :---: | :---: |
| standard | 342 | 281 | 4849930.00 | 17259.54 |
| silver | 324 | 265 | 4588250.00 | 17314.15 |
| gold | 220 | 181 | 3174730.00 | 17539.94 |
| platinum | 114 | 97 | 1495550.00 | 15418.04 |

### 練習 4（日期邊界）：查詢台灣時間 2026 年 3 月的所有訂單數量
請使用「半開區間」查詢台灣時間（`+08`）2026 年 3 月的總訂單數，確認訂單 2 與訂單 3 都有被正確算入。

**參考解答**

```sql
SELECT
    COUNT(*) AS march_2026_orders,
    COUNT(*) FILTER (WHERE order_id IN (2, 3)) AS includes_boundary_orders
FROM public.orders
WHERE ordered_at >= TIMESTAMPTZ '2026-03-01 00:00:00+08'
  AND ordered_at <  TIMESTAMPTZ '2026-04-01 00:00:00+08';
```

**預期輸出**：`march_2026_orders = 59`、`includes_boundary_orders = 2`。

### 練習 5（CTE + 視窗函數）：找出消費金額前 5 名的會員
請只計算有效訂單（`paid`/`shipped`/`completed`），列出累計消費金額最高的前 5 位會員（含名次 `RANK()`、會員姓名、等級、訂單數與總消費額）。

**參考解答**

```sql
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
```

**預期輸出（共 5 筆）**：

| spend_rank | customer_id | full_name | tier | valid_orders | total_spend |
| :---: | :---: | :--- | :--- | :---: | :---: |
| 1 | 8 | 劉佩君 | gold | 16 | 440820.00 |
| 2 | 19 | 蔡冠宇 | silver | 16 | 414210.00 |
| 3 | 30 | 楊心怡 | silver | 14 | 405270.00 |
| 4 | 52 | 林雅雯 | standard | 16 | 396990.00 |
| 5 | 41 | 陳家豪 | standard | 15 | 369960.00 |

### 練習 6（遞迴 CTE 統計）：計算三大根分類各自「含所有子孫分類」的有效商品明細金額
請將商品分類 `1`（電子產品）、`2`（居家生活）、`3`（戶外休閒）底下所有層級的子分類歸戶回對應根分類，彙總有效訂單的 `order_items.line_total`（提示：這是扣優惠券折扣前的商品明細總額）。

**參考解答**

```sql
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

**預期輸出（共 3 筆；提醒：下方加總 `14,124,480.00` = 有效訂單總金額 `14,108,460.00` + 有效訂單優惠券折扣 `16,020.00`）**：

| root_id | root_name | subtree_category_count | subtree_product_count | valid_line_total |
| :---: | :--- | :---: | :---: | :---: |
| 1 | 電子產品 | 7 | 17 | 9362460.00 |
| 2 | 居家生活 | 4 | 12 | 2810370.00 |
| 3 | 戶外休閒 | 3 | 6 | 1951650.00 |

*(註：上述 `CASE WHEN o.order_id IS NOT NULL` 非常關鍵！若直接寫 `SUM(oi.line_total)`，因為 `LEFT JOIN orders` 條件只放在 `ON` 裡，未匹配到有效訂單（如已取消、待付款、已退款）的 `oi` 列依然會被保留並加進總額中。)*

---

## 延伸免費資源

- [PGExercises](https://pgexercises.com/)：本章建議依序刷完下列題組：
  - Join 與子查詢（8 題）
  - 日期與時間戳記（10 題）
  - 字串處理（7 題）
  - 聚合與視窗函數（22 題）
  - 遞迴查詢（3 題）
- [Crunchy Data Postgres Playground](https://www.crunchydata.com/developers/playground)：搭配平台內建的視窗函數與 CTE 引導式互動教學，免安裝即可實作。

---

上一章：[第 1 章：基礎語法與核心型別](#/database/postgresql/chapters/01-basics-and-types) | [回總覽](#/database/postgresql/overview) | 下一章：[第 3 章：PostgreSQL 獨門利器與程式化能力](#/database/postgresql/chapters/03-jsonb-and-plpgsql)
