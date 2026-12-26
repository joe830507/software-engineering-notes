# 第 3 章：MySQL 進階語法與資料庫物件

> **適用版本**：MySQL 8.4 LTS / MySQL 9.7 LTS
> **實測狀態**：2026-12-26 以官方映像檔 `mysql:8.4`（8.4.13）與 `mysql:9.7`（9.7.4）逐段執行本章 SQL 並核對表格；標註「實測輸出」者為 8.4.13 的實際結果，標註「示意輸出（尚未經本機 MySQL 實測）」者僅供理解格式。輸出以執行完 [Lab 03](#/database/mysql/labs/03-advanced-sql-and-objects) 後的資料為準。

---

## 1. 本章定位與學習目標

* **預估時間**：1～2 週
* **在學習路線中的位置**：核心原則「**語法** → 設計 → 效能 → 底層維運」的進階收尾與驗收站。在打好基礎查詢與資料表設計後，學會用視窗函式（Window Functions）優雅解決報表與排名問題，並認識檢視表（View）、預存程序（Stored Procedure）、自訂函式（Function）與觸發程序（Trigger）的適用邊界。
* **學習目標**：
  1. 熟練運用 `OVER (PARTITION BY ... ORDER BY ...)`、`ROW_NUMBER` / `RANK` / `DENSE_RANK` / `NTILE`、累計與滑動視窗（Window Frame），以及 `LAG` / `LEAD`。
  2. 理解檢視表（View）的用途、權限控管、可更新限制、`WITH CHECK OPTION` 與 `ALGORITHM` 選項。
  3. 掌握預存程序、函式與觸發程序的基本語法（含 `DELIMITER` 與 Binlog 函式特性宣告），並理解現代後端為何對其節制使用。
  4. 透過實戰題型克服 `LENGTH` vs `CHAR_LENGTH`、日期運算、`NULL` 三值邏輯陷阱與連號／Top-N 查詢。

---

## 2. 先備知識與本章對應資源

### 先備知識
* 熟悉 `SELECT`、`GROUP BY`、`HAVING`、`JOIN`、子查詢、CTE（`WITH`）與 `CASE WHEN`（見 [第 1 章](#/database/mysql/chapters/01-sql-basics-and-dml)）。
* 理解 `utf8mb4`、`DECIMAL` 與時間型態差異（見 [第 2 章](#/database/mysql/chapters/02-schema-design-and-types)）。

### 本章對應資源
* **外部學習資源**：
  * [MySQLTutorial.org](https://www.mysqltutorial.org/)（建議閱讀 Views、Stored Procedures、Triggers、Window Functions 單元）
  * [sql-practice.com](https://www.sql-practice.com/)（貼近實務情境的免費練習平台）
  * [HackerRank SQL](https://www.hackerrank.com/domains/sql)（作答前記得將語言切換為 MySQL）
  * [LeetCode 官方 Top SQL 50](https://leetcode.com/studyplan/top-sql-50/)（面試與實戰常見陷阱集合；另可參考[第三方部落格整理](https://anuraggoel.in/data-structures-algorithms/leetcode-sql-50/)）
* **本章實作腳本與速查表**：
  * 本章實作腳本：[03-advanced-sql-and-objects.sql](#/database/mysql/labs/03-advanced-sql-and-objects)（測試資料庫：`mysql_lab_ch03`）
  * 所有實作腳本說明：[labs/README.md](#/database/mysql/labs/overview)
  * 語法快速查閱：[sql-syntax.md](#/database/mysql/cheatsheets/sql-syntax)
  * 常見陷阱與版本地雷：[mysql-pitfalls.md](#/database/mysql/cheatsheets/mysql-pitfalls)

---

## 3. 核心概念逐段教學

### 3.1 視窗函式（Window Functions）

#### 為什麼需要它？（淺白比喻）
`GROUP BY` 就像把一班同學的成績「壓縮成一張只剩全班平均的紙條」——原本每位同學的資料列都不見了。**視窗函式**則像在每一位同學的成績單旁邊「開一扇小窗戶」：它看得到同班同學（`PARTITION BY`）的分數，能幫你寫上「全班第幾名」、「與前一名的分差」、「累計分數」，同時**完整保留每一筆原始資料列**！

#### 精準原理
標準語法：
```sql
視窗函式(...) OVER (
    [PARTITION BY 分組欄位]
    [ORDER BY 排序欄位 ASC|DESC]
    [視窗框架 frame_clause]
)
```
如果同一查詢內有多個視窗函式共用相同分組與排序，可以使用命名視窗 `WINDOW w AS (PARTITION BY ... ORDER BY ...)` 減少重複撰寫。

##### (1) 排名與分桶函式
| 函式 | 分數 `[100, 100, 90, 80]` 對應結果 | 特性與用途 |
| :--- | :---: | :--- |
| `ROW_NUMBER()` | `1, 2, 3, 4` | 絕對不重複（遇同分依順序或額外排序決定），適合「分頁取唯一」、「去重複」 |
| `RANK()` | `1, 1, 3, 4` | 並列同名次，**跳號**（奧運獎牌榜模式） |
| `DENSE_RANK()` | `1, 1, 2, 3` | 並列同名次，**不跳號**（適合「找出各部門前 3 高薪資等級」） |
| `NTILE(n)` | 分進 `1..n` 桶 | 盡可能平均切成 `n` 個等分桶（如四分位數 `NTILE(4)` 做會員價值分層） |

##### (2) 累計加總與滑動視窗（Window Frame）
搭配 `SUM()`、`AVG()`、`COUNT()` 等聚合函式加 `OVER (...)` 使用。關鍵在於**視窗框架（Frame）**的兩種基準：
* `ROWS BETWEEN ... AND ...`：以**實體資料列數**計算（例如 `ROWS BETWEEN 2 PRECEDING AND CURRENT ROW` 為「含目前列在內的近 3 筆移動平均」）。
* `RANGE BETWEEN ... AND ...`：以**`ORDER BY` 欄位值相等範圍**計算。

> **常見大陷阱**：只要寫了 `OVER (ORDER BY col)` 卻**沒有**明確寫出 `frame_clause`，SQL 標準與 MySQL 預設的框架是 **`RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`**！這代表如果兩筆資料列的 `ORDER BY` 值相同（例如同一天下單兩筆訂單），兩筆金額會被同時算進彼此的「累計加總」裡。若要嚴格「逐列累計」，請明確寫 `ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`。同理，使用 `LAST_VALUE()` 時，因為預設框架只到 `CURRENT ROW`，若不寫 `BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING`，結果常常只會回傳自己那一列！

##### (3) 前後列取值：`LAG()` 與 `LEAD()`
* `LAG(expr, offset, default)`：往**前**抓第 `offset` 列（預設 `1`）的值，抓不到（第一列）時回傳 `default`（預設 `NULL`）。
* `LEAD(expr, offset, default)`：往**後**抓第 `offset` 列的值。
* 非常適合計算月增率（MoM）、連續兩筆事件的時間間隔，或偵測異常跳動。

#### 可執行 SQL 範例

```sql
-- 1) 部門薪資排名對照與分組 Top-2（注意：視窗函式結果不可直接寫在 WHERE，需包在 CTE）
WITH ranked_emp AS (
    SELECT
        dept_id,
        emp_name,
        salary,
        ROW_NUMBER() OVER w_seq AS row_num,
        RANK()       OVER w     AS rnk,
        DENSE_RANK() OVER w     AS dense_rnk,
        NTILE(2)     OVER w_seq AS salary_half
    FROM employees
    WINDOW
        -- 排名只看薪資，同薪才會並列
        w     AS (PARTITION BY dept_id ORDER BY salary DESC),
        -- 加上 emp_id 破同分，讓流水號與分桶結果固定
        w_seq AS (PARTITION BY dept_id ORDER BY salary DESC, emp_id ASC)
)
SELECT *
FROM ranked_emp
WHERE dense_rnk <= 2
ORDER BY dept_id, dense_rnk, emp_name;

-- 2) 每日營收累計加總、近 3 筆移動平均與前一期對比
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
    LAG(rev, 1) OVER (ORDER BY order_date) AS prev_day_rev,
    ROUND(
        (rev - LAG(rev, 1) OVER (ORDER BY order_date)) * 100.0
        / NULLIF(LAG(rev, 1) OVER (ORDER BY order_date), 0),
        2
    ) AS pct_change
FROM daily_rev
ORDER BY order_date;
```

範例 1 — 實測輸出（MySQL 8.4.13）（只列研發部；兩人同為 95000，`RANK` 之後跳號、`DENSE_RANK` 不跳號）：

| dept_id | emp_name | salary | row_num | rnk | dense_rnk | salary_half |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: |
| 1 | 林志明 | 95000.00 | 1 | 1 | 1 | 1 |
| 1 | 王詩涵 | 95000.00 | 2 | 1 | 1 | 1 |
| 1 | 陳冠宇 | 82000.00 | 3 | 3 | 2 | 2 |

範例 2 — 實測輸出（MySQL 8.4.13）：

| order_date | rev | running_total | moving_avg_3d | prev_day_rev | pct_change |
| :--- | :---: | :---: | :---: | :---: | :---: |
| 2026-03-01 | 2700.00 | 2700.00 | 2700.00 | NULL | NULL |
| 2026-03-02 | 3000.00 | 5700.00 | 2850.00 | 2700.00 | 11.11 |
| 2026-03-03 | 2400.00 | 8100.00 | 2700.00 | 3000.00 | -20.00 |
| 2026-03-05 | 1800.00 | 9900.00 | 2400.00 | 2400.00 | -25.00 |
| 2026-03-06 | 2700.00 | 12600.00 | 2300.00 | 1800.00 | 50.00 |
| 2026-03-07 | 3600.00 | 16200.00 | 2700.00 | 2700.00 | 33.33 |

*(3 月 4 日沒有已付款訂單，所以「前一期」是上一個有營收的日期，不一定是前一天。`2026-03-06` 那筆是 Lab 03 後段呼叫預存程序、把訂單 7 改為 `paid` 後才出現。)*

#### 常見誤區與版本提醒
* **誤區 1**：直接寫 `SELECT ... WHERE ROW_NUMBER() OVER (...) <= 3` → MySQL 會發生錯誤，因為 SQL 執行順序中 `WHERE` 早於視窗函式（`FROM → WHERE → GROUP BY → HAVING → 視窗函式 / SELECT → ORDER BY → LIMIT`）。請改用 **CTE（`WITH`）或子查詢**包裹後再於外層篩選。
* **誤區 2**：在 `GROUP BY` 查詢裡混用視窗函式時，忘記 `ONLY_FULL_GROUP_BY`（MySQL 8.4 / 9.7 預設開啟）——視窗函式引數內只能參考已分組欄位或聚合結果（例如上面範例先在 CTE 做 `GROUP BY`，外層再做 `LAG` 最清晰）。
* **版本提醒**：視窗函式自 MySQL 8.0 引入，8.4 / 9.7 LTS 皆完整支援。若舊專案仍停在 5.7，無法執行上述語法。

---

### 3.2 檢視表（View）

#### 為什麼需要它？（淺白比喻）
檢視表就像把一段又長又常重複使用的查詢存成一個「**命名的查詢捷徑（虛擬資料表）**」。它本身通常**不額外儲存一份實體資料**，而像是一面濾鏡——每次你對它下 `SELECT`，資料庫就會透過這面濾鏡去讀取底層真實資料表。

#### 精準原理
1. **三大常見用途**：
   * **封裝複雜度**：將多表 `JOIN` 與固定篩選條件收斂在檢視表裡，報表人員只需 `SELECT * FROM v_sales_summary`。
   * **欄位與資料列權限控管**：例如員工表含有薪資與身分證字號，可以建立僅投影姓名與部門的 `v_employee_directory`，再把 `SELECT` 權限只授權在檢視表上（`GRANT SELECT ON db.v_employee_directory TO 'app_reader'@'%'`），隱藏機密欄位。
   * **介面緩衝**：底層資料表調整欄位時，若檢視表仍維持相同輸出欄位名稱，舊的唯讀報表可以暫時不受影響。
2. **可更新檢視表（Updatable View）限制**：
   * 單純的單表選欄／篩選檢視表可以對其執行 `INSERT`、`UPDATE`、`DELETE`（實際寫入底層資料表）。
   * 若檢視表定義包含以下任一項，則**不可更新**：聚合函式（`SUM`/`COUNT`/`AVG` 等）、`DISTINCT`、`GROUP BY`、`HAVING`、`UNION`/`UNION ALL`、視窗函式、含特定子查詢的 `SELECT` 列表、非鍵關聯的複雜 `JOIN` 或 `ALGORITHM = TEMPTABLE`。
3. **`WITH CHECK OPTION`**：
   * 建立帶有 `WHERE status = 'paid'` 的可更新檢視表時，預設情況下你甚至能透過它 `INSERT` 一筆 `status = 'cancelled'` 的資料——寫進去後馬上從檢視表裡「消失」！
   * 加上 **`WITH CHECK OPTION`**（預設為 `CASCADED`，亦檢查下層嵌套檢視表條件；另有 `LOCAL` 僅檢查本層）後，會強制擋下不符合 `WHERE` 條件的寫入或修改。
4. **`ALGORITHM` 與 `SQL SECURITY` 簡介**：
   * `ALGORITHM = MERGE`：MySQL 會把檢視表定義與外層查詢合併後再做最佳化（可享受條件下推與索引，且允許更新）。
   * `ALGORITHM = TEMPTABLE`：MySQL 先將檢視表結果物化至暫存表，再跑外層查詢（不可更新，且容易失去部分外層索引最佳化）。
   * `ALGORITHM = UNDEFINED`（預設）：交給 MySQL 自動判斷，能用 `MERGE` 時優先用 `MERGE`。
   * `SQL SECURITY DEFINER`（預設）以建立者權限執行；`INVOKER` 以呼叫者權限執行。在做權限隔離時應明確規劃使用哪一種。

#### 可執行 SQL 範例

```sql
-- 1) 隱藏敏感資訊（不暴露 email）的唯讀對外檢視表
CREATE OR REPLACE ALGORITHM = MERGE SQL SECURITY INVOKER VIEW v_customer_public AS
SELECT
    customer_id,
    customer_name,
    city,
    registered_at
FROM customers;

-- 2) 可更新檢視表 + WITH CHECK OPTION：限制只能透過此檢視表維護已付款訂單
CREATE OR REPLACE VIEW v_paid_orders_editable AS
SELECT order_id, customer_id, order_date, total_amount, status
FROM orders
WHERE status = 'paid'
WITH CASCADED CHECK OPTION;

SELECT * FROM v_paid_orders_editable ORDER BY order_date;
```

若嘗試透過 `v_paid_orders_editable` 插入 `status = 'pending'` 的資料：
```sql
-- INSERT INTO v_paid_orders_editable (customer_id, order_date, total_amount, status)
-- VALUES (1, '2026-03-10', 500.00, 'pending');
```
錯誤訊息 — 實測輸出（MySQL 8.4.13）：
```text
ERROR 1369 (HY000): CHECK OPTION failed 'mysql_lab_ch03.v_paid_orders_editable'
```

#### 常見誤區與版本提醒
* **誤區 1**：誤以為檢視表會「自動快取結果、讓慢查詢變快」→ **不會！** MySQL 的檢視表**不是**實體化檢視表（Materialized View），每次查詢依然會重新執行底層 SQL（而且 Query Cache 早在 MySQL 8.0 就已移除，8.4 / 9.7 皆無）。若只把超慢查詢包進檢視表，效能不會變好，甚至因 `TEMPTABLE` 或巢狀多層檢視表變得更慢。
* **誤區 2**：在檢視表裡塞 `ORDER BY` 還指望外層永遠照排 → 外層若未指定 `ORDER BY`，結果順序並無保證。

---

### 3.3 預存程序、函式與觸發程序

#### 為什麼需要它？（淺白比喻）
* **預存程序（Stored Procedure）**：像寫在資料庫裡的「一批自動化作業流程」，用 `CALL` 呼叫，可以收發多個參數（`IN` / `OUT` / `INOUT`）並執行多段 SQL。
* **自訂函式（Stored Function）**：像自己新增一個內建函式，輸入參數後回傳**單一值**，能直接寫在 `SELECT` 或 `WHERE` 裡呼叫。
* **觸發程序（Trigger）**：像裝在資料表門框上的「紅外線感應器」，每當發生 `INSERT`、`UPDATE`、`DELETE` 的前後（`BEFORE` / `AFTER`），自動觸發一段動作（例如寫入異動稽核表）。

#### 精準原理與關鍵規則

1. **為什麼一定要寫 `DELIMITER $$`？**
   * MySQL 預設用分號 `;` 判斷「一條 SQL 結束，可以送給伺服器執行了」。
   * 可是預存程序／函式／觸發程序的 `BEGIN ... END` 區塊內部本身有很多 `;`。如果不先暫時把結尾符號改成 `$$`（或其他少見符號如 `//`），用戶端會在第一個內部分號就截斷送出，導致語法錯誤！
   * 定義完畢後，務必寫 `DELIMITER ;` 把結束符號恢復原狀。
   * **工具提醒**：`DELIMITER` 是用戶端指令（如 `mysql` CLI 與 MySQL Workbench），並非伺服器 SQL 語法。若使用 **DBeaver**，請以「執行 SQL 腳本」（Execute SQL Script，`Alt+X`）執行整段，或確認 DBeaver 已正確辨識分隔符設定。
2. **啟用 Binlog 時建立自訂函式的強制宣告（極易踩雷！）**
   * 在 MySQL 8.4 / 9.7 LTS 中，**二進位日誌（Binary Log，Binlog）預設為開啟**，且安全參數 `log_bin_trust_function_creators` 預設為 `0`。
   * 因此執行 `CREATE FUNCTION` 時，**必須**明確標註下列至少一個特性，否則會觸發 Error 1418：
     * `DETERMINISTIC`：相同輸入永遠產生相同輸出（如純數學折扣公式）。
     * `NO SQL`：函式內完全不含 SQL 敘述。
     * `READS SQL DATA`：函式內只讀取資料表，不修改資料（**查詢資料表時請標註此項，切勿偽造 `DETERMINISTIC`**，否則會破壞主從複寫資料一致性！）。
3. **觸發程序的關鍵限制**
   * `BEFORE` 觸發程序可讀取與修改 `NEW.欄位`（用來正規化輸入，例如將 Email 轉小寫）；`AFTER` 觸發程序只能讀取 `NEW` 與 `OLD`，不能修改。
   * `INSERT` 只有 `NEW`、`DELETE` 只有 `OLD`、`UPDATE` 兩者皆有。
   * **禁止自修改遞迴**：觸發程序不可對「正在觸發自己的同一張資料表」執行 `INSERT`/`UPDATE`/`DELETE`，否則會發生 Error 1442。

```mermaid
flowchart LR
    C["應用程式執行 UPDATE orders"] --> B["BEFORE UPDATE Trigger (檢查或修正 NEW)"]
    B --> W["InnoDB 寫入 orders 資料列"]
    W --> A["AFTER UPDATE Trigger (讀取 OLD / NEW)"]
    A --> L["INSERT INTO order_status_audit (寫入稽核紀錄)"]
```

#### 可執行 SQL 範例

> 若已執行過 [Lab 03](#/database/mysql/labs/03-advanced-sql-and-objects)，下列物件已經存在，**只需閱讀、不必重建**（重複建立會出現「already exists」錯誤）。

```sql
DELIMITER $$

-- 1) 純計算函式：明確標註 DETERMINISTIC 與 NO SQL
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

-- 2) 讀表函式：明確標註 READS SQL DATA（不可假裝 DETERMINISTIC）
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

-- 3) 觸發程序：訂單狀態變更時寫入稽核紀錄
CREATE TRIGGER trg_orders_after_status_update
AFTER UPDATE ON orders
FOR EACH ROW
BEGIN
    IF OLD.status <> NEW.status THEN
        INSERT INTO order_status_audit (order_id, old_status, new_status)
        VALUES (NEW.order_id, OLD.status, NEW.status);
    END IF;
END$$

-- 4) 預存程序：含 IN 與 OUT 參數，安全更新訂單狀態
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

-- 呼叫示範
SELECT fn_calc_discount_price(1000.00, 0.1500) AS discounted_price;
CALL sp_update_order_status(1, 'shipped', @affected_rows);
SELECT @affected_rows AS affected_rows;
```

錯誤訊息（若函式忘記宣告特性）— 實測輸出（MySQL 8.4.13）：
```text
ERROR 1418 (HY000): This function has none of DETERMINISTIC, NO SQL, or READS SQL DATA in its declaration and binary logging is enabled (you *might* want to use the less safe log_bin_trust_function_creators variable)
```

#### 為什麼現代後端開發通常會「節制使用」？
1. **難以版控與程式碼審查（Code Review）**：商業邏輯分散在應用程式與資料庫物件兩處，改版部署容易漏掉同步，回復（Rollback）也比回退應用程式映像檔困難得多。
2. **難以除錯與單元測試**：資料庫除錯工具與測試生態遠不如現代後端語言（Java / Go / Python / TypeScript）成熟。
3. **「看不見的副作用」**：觸發程序讓一句看似單純的 `UPDATE` 背後暗中寫入多張表，新進成員或排查效能慢查詢時非常難追蹤。
4. **擴展瓶頸與廠商鎖定**：資料庫 CPU 是整體架構中最難水平擴展的資源，把大量運算邏輯放進預存程序會讓資料庫更早撐不住；此外不同資料庫語法差異巨大，日後遷移成本極高。

*合理使用時機*：極嚴格的法規稽核日誌（確保連 DBA 手動改資料都留痕跡）、低頻率的內部資料庫維運腳本、或既有遺留系統相容。

---

### 3.4 實戰刷題驗收（高頻陷阱與經典題型）

#### (1) `LENGTH()` vs `CHAR_LENGTH()`（`utf8mb4` 位元組差異）
* **`CHAR_LENGTH(str)`**：回傳**字元數**（推薦用於驗證使用者暱稱、留言字數上限）。
* **`LENGTH(str)`**：回傳**位元組數（Bytes）**（常用於估算儲存空間或偵測是否包含多位元組字元）。

| 測試字串 | `CHAR_LENGTH()`（字元） | `LENGTH()`（`utf8mb4` 位元組） | 原因說明 |
| :--- | :---: | :---: | :--- |
| `'abc'` | `3` | `3` | ASCII 每字元 1 byte |
| `'資料庫'` | `3` | `9` | 常用中文字每字元 3 bytes |
| `'🚀'` | `1` | `4` | Emoji 需 4 bytes |
| `'𠮷'` | `1` | `4` | CJK 擴充 B 區罕見字需 4 bytes |

*(上表依 UTF-8 編碼規格計算。)*

#### (2) 日期運算：`DATE_ADD` / `DATEDIFF` / `TIMESTAMPDIFF` 與 `DATE_TRUNC` 概念
* `DATE_ADD(d, INTERVAL 7 DAY)` / `DATE_SUB(d, INTERVAL 1 MONTH)`：加減時間間隔。
* `DATEDIFF(end_date, start_date)`：回傳「`end_date - start_date`」的**整數天數差**（**只看日期部分，忽略時分秒**！例如 `2026-03-02 00:01` 與 `2026-03-01 23:59` 相差 `1` 天）。
* `TIMESTAMPDIFF(unit, start_dt, end_dt)`：支援 `SECOND`、`MINUTE`、`HOUR`、`DAY`、`MONTH`、`YEAR`。**特別小心參數順序與 `DATEDIFF` 剛好相反！**（`DATEDIFF` 是「後減前」，`TIMESTAMPDIFF` 是「前到後」）。
* **關於 `DATE_TRUNC` 概念**：PostgreSQL 或部分 SQL 教學常使用 `DATE_TRUNC('month', dt)` 將日期截斷至月初（或小時、週初）；**MySQL 目前並無內建 `DATE_TRUNC()` 函式**。在 MySQL 中可用下列等價寫法：
  * 截斷到當月 1 日：`DATE_FORMAT(dt, '%Y-%m-01')`（回傳字串，若需參與日期索引比較請包 `CAST(... AS DATE)`，或用 `DATE_SUB(DATE(dt), INTERVAL DAYOFMONTH(dt) - 1 DAY)`）。
  * 截斷到整點：`CAST(DATE_FORMAT(dt, '%Y-%m-%d %H:00:00') AS DATETIME)`。

#### (3) `NULL` 的致命陷阱（尤其是 `NOT IN`！）
* **等於／不等於陷阱**：`col = NULL` 與 `col != NULL` 永遠得到 `UNKNOWN`（不會進入結果），必須用 `IS NULL` / `IS NOT NULL`，或 MySQL 安全等號 `<=>`（`NULL <=> NULL` 為 `1`）。
* **`NOT IN (含 NULL 子查詢)` 導致整張查詢回傳 0 筆**：
  * `id NOT IN (1, 2, NULL)` 等價於 `id != 1 AND id != 2 AND id != NULL`。最後一項永遠是 `UNKNOWN`，因此整句 `WHERE` 條件永遠不成立！
  * **正解**：改寫為 **`NOT EXISTS`**（或 `LEFT JOIN ... WHERE 右表主鍵 IS NULL`）。
* **聚合陷阱**：`COUNT(*)` 計算所有資料列（含 `NULL`）；`COUNT(col)` 與 `AVG(col)` 會**自動跳過 `NULL`**。若業務上「缺值等同 0 分」，計算平均時要寫 `AVG(COALESCE(score, 0))`！

#### (4) 經典面試與實戰題型

```sql
-- 陷阱修正：排除黑名單客戶（假設 vip_blacklist.customer_id 內含 NULL）
-- 錯誤寫法（回傳 0 筆！）：
-- SELECT customer_name FROM customers WHERE customer_id NOT IN (SELECT customer_id FROM vip_blacklist);

-- 正確寫法：使用 NOT EXISTS
SELECT c.customer_name
FROM customers AS c
WHERE NOT EXISTS (
    SELECT 1
    FROM vip_blacklist AS b
    WHERE b.customer_id = c.customer_id
);

-- 經典題 1：連號 / 連續登入天數（Gaps & Islands 演算法）
-- 原理：將 login_date 減去「依時間排列的序號 ROW_NUMBER」，連續日期會算出同一個錨點日期 grp_date！
WITH numbered_logins AS (
    SELECT
        customer_id,
        login_date,
        ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY login_date) AS rn
    FROM (SELECT DISTINCT customer_id, login_date FROM login_logs) AS dedup
),
grouped AS (
    SELECT
        customer_id,
        login_date,
        DATE_SUB(login_date, INTERVAL rn DAY) AS grp_date
    FROM numbered_logins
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

-- 經典題 2：找出連續出現至少 3 次的相同數字
WITH seq_check AS (
    SELECT
        id,
        num,
        LAG(num, 1) OVER (ORDER BY id) AS prev_1,
        LAG(num, 2) OVER (ORDER BY id) AS prev_2
    FROM number_seq
)
SELECT DISTINCT num AS consecutive_num
FROM seq_check
WHERE num = prev_1 AND num = prev_2;
```

連續登入範例 — 實測輸出（MySQL 8.4.13）：

| customer_id | streak_start | streak_end | streak_days |
| :---: | :---: | :---: | :---: |
| 1 | 2026-03-01 | 2026-03-04 | 4 |
| 2 | 2026-03-04 | 2026-03-06 | 3 |

> **刷題提醒**：前往 [HackerRank SQL](https://www.hackerrank.com/domains/sql) 與 [LeetCode 官方 Top SQL 50](https://leetcode.com/studyplan/top-sql-50/) 練習時，務必留意切換為 **MySQL** 方言，並且養成在每一道 `NOT IN`、日期差與 `GROUP BY` 查詢上自我檢查 `NULL` 與 `ONLY_FULL_GROUP_BY` 的習慣。

---

## 4. 本章實作練習與檢核題

### 動手實作
請打開並順序執行 [03-advanced-sql-and-objects.sql](#/database/mysql/labs/03-advanced-sql-and-objects)（測試庫：`mysql_lab_ch03`）。腳本涵蓋：
* 視窗函式排名、分桶、累計加總、滑動視窗、`ROWS` vs `RANGE` 差異與 `LAG` 月增率
* 可更新檢視表與 `WITH CASCADED CHECK OPTION`、非更新聚合檢視表與權限隔離檢視表
* 含 `DELIMITER $$` 的 2 個函式（`DETERMINISTIC NO SQL` 與 `READS SQL DATA`）、2 個觸發程序（含 `AFTER UPDATE` 稽核）與 2 個預存程序（含 `OUT` 參數示範）
* 3.4 全部實戰陷阱驗證（`LENGTH` vs `CHAR_LENGTH`、日期截斷、`NOT IN` 含 `NULL`、連續登入 Gaps & Islands、連續數字與去重複），另附 5 道練習題與註解參考解答

### 自我檢核題

**題 1**：請說明 `ROW_NUMBER()`、`RANK()` 與 `DENSE_RANK()` 在面對分數 `[95, 95, 90]` 時各自的輸出，以及若想找出「每個部門薪資排名前 3 高的員工（遇同薪資並列皆列出，且要涵蓋前 3 種不同薪資等級）」該用哪一個？

**參考解答**

* `ROW_NUMBER()`：`1, 2, 3`（不並列、強制連續編號）
* `RANK()`：`1, 1, 3`（並列同名次、後續跳號）
* `DENSE_RANK()`：`1, 1, 2`（並列同名次、後續不跳號）
要涵蓋「前 3 種不同薪資等級且並列皆列出」，應選擇 **`DENSE_RANK() <= 3`**，並將視窗函式包裹於 CTE 或子查詢中再於外層 `WHERE` 篩選。

**題 2**：為什麼許多人寫 `SUM(amount) OVER (ORDER BY order_date)` 做累計加總時，同一天有兩筆訂單會得到相同的累計數字？該怎麼修？

**參考解答**

因為指定 `ORDER BY` 卻省略視窗框架（Frame）時，MySQL 預設採用 **`RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`**。`RANGE` 會將 `order_date` 值完全相同的資料列歸為同一個範圍一併加總。修正方式是明確指定實體列框架：
```sql
SUM(amount) OVER (
    ORDER BY order_date, order_id
    ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
)
```
建議同時補上唯一鍵（如 `order_id`）確保同日多筆訂單的順序穩定可重現。

**題 3**：在預設參數的 MySQL 8.4 / 9.7 LTS 執行個體上建立自訂函式 `CREATE FUNCTION` 時，出現 `ERROR 1418` 是為什麼？如果該函式內部有 `SELECT COUNT(*) FROM orders`，應該怎麼處理才正確安全？

**參考解答**

因為 MySQL 8.4 / 9.7 預設開啟 Binlog（二進位日誌）且 `log_bin_trust_function_creators = 0`，為防止主從複寫產生資料不一致，系統要求建立函式時必須宣告特性。由於此函式會讀取會隨時間變動的資料表，正確且安全的寫法是在函式宣告處補上 **`READS SQL DATA`**，**不要**隨便亂標 `DETERMINISTIC` 或直接全域關閉檢查。

**題 4**：這句查詢在實務上常讓人抓破頭——`black_list` 表有 3 筆資料 `(10), (20), (NULL)`，執行 `SELECT id FROM users WHERE id NOT IN (SELECT user_id FROM black_list);` 會回傳什麼？請寫出正確替代方案。

**參考解答**

會回傳 **0 筆（空集合）**。因為展開後等於 `id != 10 AND id != 20 AND id != NULL`，而 `id != NULL` 的結果永遠是 `UNKNOWN`，導致整個 `AND` 條件無法為 `TRUE`。正確替代方案為使用 `NOT EXISTS`（或在子查詢加上 `WHERE user_id IS NOT NULL`，但 `NOT EXISTS` 更不易漏掉）：
```sql
SELECT u.id
FROM users AS u
WHERE NOT EXISTS (
    SELECT 1 FROM black_list AS b WHERE b.user_id = u.id
);
```

**題 5**：比較 `DATEDIFF('2026-03-02 00:05:00', '2026-03-01 23:55:00')` 與 `TIMESTAMPDIFF(DAY, '2026-03-01 23:55:00', '2026-03-02 00:05:00')` 的結果是否相同？為什麼？

**參考解答**

**不相同！**
* `DATEDIFF` 只計算「日期部分」之差（`2026-03-02` 減 `2026-03-01`），因此回傳 **`1`**。
* `TIMESTAMPDIFF(DAY, start, end)` 會精確計算完整經過的 24 小時天數，兩者只相隔 10 分鐘、未滿 1 天，因此回傳 **`0`**。另外注意兩者的起訖參數順序也相反！

**題 6**：為什麼現代後端團隊常禁止在核心服務裡大量使用觸發程序（Trigger）與預存程序（Stored Procedure）？請舉出三個理由。

**參考解答**

1. 商業邏輯散落在程式碼庫與資料庫兩側，難以做統一的版控、Code Review 與回退部署。
2. 除錯與自動化單元測試支援薄弱，且觸發程序會製造「隱性副作用」，讓排查資料異常與效能問題非常困難。
3. 將運算集中在資料庫會消耗最難水平擴展的資料庫 CPU，且造成 SQL 方言廠商鎖定。

---

## 5. 前後章導覽

| 上一章 | 返回總覽 | 下一章 |
| :--- | :---: | ---: |
| [第 2 章：資料表設計與型態選擇](#/database/mysql/chapters/02-schema-design-and-types) | [docs/README.md](#/database/mysql/overview) | [第 4 章：索引原理與查詢效能調校](#/database/mysql/chapters/04-indexing-and-performance) |
