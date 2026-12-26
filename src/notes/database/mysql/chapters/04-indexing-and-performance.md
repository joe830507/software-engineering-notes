# 第 4 章：索引原理與查詢效能調校

> **版本基準**：MySQL 8.4 LTS 與 MySQL 9.7 LTS
> **實測狀態**：2026-12-26 以官方映像檔 `mysql:8.4`（8.4.13）與 `mysql:9.7`（9.7.4）逐段執行本章 SQL 並核對 `EXPLAIN` 結果；標註「實測輸出」者為 8.4.13 的實際結果，標註「示意輸出（尚未經本機 MySQL 實測）」者僅供理解格式。成本與估算列數會隨統計資訊略有差異；本章不提供查詢毫秒數、TPS 或 QPS 數字。

---

## 1. 本章定位與學習目標

- **預估學習時間**：2～3 週
- **在學習路徑中的位置**：前三章讓你「寫得出正確的查詢、設計得出合理且乾淨的資料表」；本章開始邁入效能層——目標從「查詢有結果就好」進階到「資料表成長到數百萬筆時依然快速回應」，並為第 5 章理解 InnoDB 叢集索引、鎖範圍與緩衝池打好基礎。

完成本章後，你應該能做到：

1. 解釋 B+ Tree 索引（Index）的結構，並說出為什麼關聯式資料庫範圍查詢普遍採用 B+ Tree，而不是雜湊表（Hash Table）或一般二元搜尋樹（Binary Search Tree）。
2. 正確設計複合索引（Composite Index），熟練運用最左前綴原則（Leftmost Prefix Principle）與覆蓋索引（Covering Index），避免不必要的回表（Bookmark Lookup）。
3. 辨識常見的索引失效寫法（欄位套用函式、前綴萬用字元、隱式型態轉換、`OR` 條件一側無索引、範圍條件後的欄位斷鏈）。
4. 讀懂 `EXPLAIN`（傳統表格、`FORMAT=TREE`、`FORMAT=JSON`）與安全使用 `EXPLAIN ANALYZE`，能指出全表掃描、索引失效與多餘排序等瓶頸。
5. 解決深分頁（Deep Pagination）效能問題（改用游標/鍵集分頁或延遲關聯），並知道如何開啟與分析慢查詢日誌（Slow Query Log）。

---

## 2. 先備知識與本章對應資源

### 先備知識

- 熟悉 `SELECT`、`WHERE`、`ORDER BY`、`GROUP BY`、`JOIN` 與 CTE 寫法（見第 1、3 章）。
- 理解主鍵（Primary Key）、唯一鍵（Unique Key）、外鍵（Foreign Key）與基本資料型態大小差異（見第 2 章）。

### 本章對應專案資源

- 實作腳本：[04-indexing-and-performance.sql](#/database/mysql/labs/04-indexing-and-performance)（測試庫：`mysql_lab_ch04`）
- 實作庫說明：[labs/README.md](#/database/mysql/labs/overview)
- 跨章速查：[explain-and-indexing.md](#/database/mysql/cheatsheets/explain-and-indexing)、[mysql-pitfalls.md](#/database/mysql/cheatsheets/mysql-pitfalls)

### 外部延伸閱讀資源（白名單）

- [MySQL for Developers (PlanetScale)](https://planetscale.com/learn/courses/mysql-for-developers) — 深入淺出的索引設計與 `EXPLAIN` 實務解讀課程。
- [Use The Index, Luke!](https://use-the-index-luke.com/) — 經典的 SQL 索引原理圖解指南（涵蓋 B+ Tree、複合索引、排序與分頁）。
- [Employees Sample Database](https://dev.mysql.com/doc/employee/en/) — MySQL 官方提供的中大型練習資料庫，適合搭配本章感受較大量資料的查詢計畫變化。
- [MySQL Reference Manual](https://dev.mysql.com/doc/) — 請參閱對應版本（8.4 / 9.7）手冊中的 Chapter 10 Optimization 章節。

---

## 3. 核心概念逐段教學

### 4.1 索引（Index）到底是什麼

#### 淺白比喻與為什麼需要它

想像一本一千頁的技術書。沒有目錄索引時，想找「`EXPLAIN` 怎麼看」，你只能從第 1 頁翻到第 1000 頁——在資料庫裡，這叫做**全表掃描（Full Table Scan）**，時間複雜度是 O(n)。資料量翻 100 倍，要讀的資料頁也大約翻 100 倍。

索引就像書末的「關鍵字索引頁」：它按照排序規則整理好關鍵字，旁邊標明「出現在哪一頁」。查詢時只要透過索引快速跳轉，時間複雜度降為 O(log n) 加上掃描命中資料的成本，不需要把整本資料庫都搬進記憶體（Memory）。

#### 精準原理：為什麼選 B+ Tree，而不是 Hash 或二元樹？

在 InnoDB 儲存引擎中，一般建立的索引預設都是 **B+ Tree（B+ 樹）**。我們可以把幾種常見資料結構放在一起比較：

| 資料結構 | 等值查詢 | 範圍查詢（`>`、`<`、`BETWEEN`） | 排序（`ORDER BY`） | 磁碟 I/O 友善度 |
| --- | --- | --- | --- | --- |
| **雜湊表（Hash Table）** | 平均 O(1) | **不支援**（雜湊打散順序，只能掃全表） | **不支援** | 隨機跳躍多，無法利用鄰近頁順序讀取 |
| **平衡二元搜尋樹（AVL / 紅黑樹）** | O(log₂ n) | 支援，但需在樹中上下回溯 | 需中序走訪 | **差**：每個節點只存 1 筆鍵值，樹高隨資料量暴增，磁碟 I/O 次數多 |
| **B Tree** | O(logₘ n) | 支援，但非葉節點也存整列資料 | 需中序走訪 | 中等：資料塞在內部節點，單頁能容納的分支指標較少 |
| **B+ Tree（InnoDB 採用）** | O(logₘ n) | **極佳**（葉節點彼此以雙向鏈結串列相連） | **極佳**（鍵值有序，可順著葉節點掃描） | **極佳**：非葉節點只存鍵值與子頁指標，單頁扇出度（Fan-out）高，樹非常矮胖 |

```mermaid
flowchart TD
    Root["根節點（Root Page 16KB）：只存分隔鍵值與子頁指標"]
    I1["內部節點 A（鍵值 1～500）"]
    I2["內部節點 B（鍵值 501～1000）"]
    L1["葉節點 1（1～250）"]
    L2["葉節點 2（251～500）"]
    L3["葉節點 3（501～750）"]
    L4["葉節點 4（751～1000）"]

    Root --> I1
    Root --> I2
    I1 --> L1
    I1 --> L2
    I2 --> L3
    I2 --> L4
    L1 <--> L2
    L2 <--> L3
    L3 <--> L4
```

**B+ Tree 的兩個關鍵優勢：**

1. **樹很矮，磁碟讀取次數極少**：InnoDB 的資料頁（Page）預設大小為 `16 KB`。由於非葉節點不存完整資料列，只存「索引鍵值 + 頁指標」，單一非葉節點可以容納數百到上千個分支指標（實際數量取決於鍵值長度）。這表示即使資料表來到百萬甚至千萬列等級，B+ Tree 通常也只有 3～4 層高；而且上層節點幾乎常駐在緩衝池（Buffer Pool）中，查詢時真正需要讀取磁碟的次數非常有限。
2. **葉節點有序且雙向串連**：當你查 `WHERE created_at BETWEEN '2025-01-01' AND '2025-01-31'` 時，引擎先從根節點定位到 `'2025-01-01'` 所在的葉節點，接著只要沿著葉節點的雙向鏈結「往右讀」到超過 `'2025-01-31'` 為止；反向 `ORDER BY ... DESC` 也能直接往左讀。

> [!NOTE]
> InnoDB 內部其實有一個名為 **Adaptive Hash Index（AHI）** 的自動化記憶體最佳化機制，會針對熱點等值查詢在背景建立雜湊加速結構，但不影響使用者建立與依賴 B+ Tree 索引的方式。**MySQL 8.4 起 `innodb_adaptive_hash_index` 預設為 `OFF`**（8.0 預設為 `ON`），需要時應先以實際負載測試，再決定是否開啟。

#### 可執行 SQL 範例：認識本章練習資料表結構

本章與實作腳本 [04-indexing-and-performance.sql](#/database/mysql/labs/04-indexing-and-performance) 使用同一組資料表（`mysql_lab_ch04`）：

> 若已執行過 [Lab 04](#/database/mysql/labs/04-indexing-and-performance)，下列物件已經存在，**只需閱讀、不必重建**（重複建立會出現「already exists」錯誤）。

```sql
CREATE TABLE orders (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    order_no VARCHAR(32) NOT NULL,
    customer_id BIGINT UNSIGNED NOT NULL,
    status VARCHAR(20) NOT NULL,
    amount DECIMAL(12, 2) NOT NULL,
    note VARCHAR(255) NULL,
    created_at DATETIME NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_orders_order_no (order_no),
    KEY idx_orders_cust_status_created (customer_id, status, created_at),
    KEY idx_orders_created_id (created_at, id),
    CONSTRAINT fk_orders_customer FOREIGN KEY (customer_id) REFERENCES customers (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
```

查看這張表目前擁有哪些索引：

```sql
SHOW INDEX FROM orders;
```

> 實測輸出（MySQL 8.4.13）

| Table | Non_unique | Key_name | Seq_in_index | Column_name | Cardinality | Index_type |
| --- | --- | --- | --- | --- | --- | --- |
| orders | 0 | PRIMARY | 1 | id | 2000 | BTREE |
| orders | 0 | uk_orders_order_no | 1 | order_no | 2000 | BTREE |
| orders | 1 | idx_orders_cust_status_created | 1 | customer_id | 200 | BTREE |
| orders | 1 | idx_orders_cust_status_created | 2 | status | 800 | BTREE |
| orders | 1 | idx_orders_cust_status_created | 3 | created_at | 2000 | BTREE |
| orders | 1 | idx_orders_created_id | 1 | created_at | 2000 | BTREE |
| orders | 1 | idx_orders_created_id | 2 | id | 2000 | BTREE |

#### 常見誤區與 MySQL 8.4 / 9.7 版本提醒

- **誤區 1：「索引建越多，查詢越快。」** 錯。每多一個二級索引（Secondary Index），每次 `INSERT` / `UPDATE` / `DELETE` 都必須同步維護那棵 B+ Tree，寫入成本上升、磁碟與 Buffer Pool 空間也被稀釋，且查詢最佳化器（Optimizer）評估執行計畫時也要多花時間。
- **誤區 2：「`SELECT *` 有建索引就一定會走索引。」** 當命中比例過高（例如這張表只有 2,000 列，條件卻抓出其中大半）時，最佳化器評估「透過二級索引逐筆回表」的成本可能比「直接順序全表掃描」還高，因此主動選擇 `type = ALL` 反而是正確決策。
- **版本提醒（8.4 / 9.7 LTS）**：
  - 建表請使用 `BIGINT UNSIGNED` 而非 `BIGINT(20)` 等已棄用顯示寬度語法。
  - MySQL 8.0+（含 8.4 / 9.7）支援**降冪索引（Descending Index）**與**函式索引（Functional Index）**，必要時可對計算表達式或混合升降序（如 `col1 ASC, col2 DESC`）建立索引。

---

### 4.2 寫出會走索引的 SQL

#### 淺白比喻與為什麼需要它

複合索引就像「**先按姓氏、再按名字、最後按生日**」排好的電話簿。

- 你只知道「姓陳」→ 可以快速翻到所有陳姓人士。
- 你知道「陳 + 小明」→ 定位更精準。
- 你知道「陳 + 小明 + 生日」→ 直接鎖定唯一那個人。
- 但如果你**只知道「叫小明」卻不知道姓什麼**→ 每個姓氏底下都可能有小明，電話簿的排序幫不上忙，只好從頭翻到尾。

這就是**最左前綴原則（Leftmost Prefix Principle）**。

#### 精準原理一：複合索引與最左前綴原則

對於複合索引 `idx_orders_cust_status_created (customer_id, status, created_at)`：

| `WHERE` 條件組合 | 是否能利用索引前綴 | 說明 |
| --- | --- | --- |
| `customer_id = 10` | ✅ 可以 | 命中第 1 欄 |
| `customer_id = 10 AND status = 'paid'` | ✅ 可以 | 命中第 1、2 欄 |
| `customer_id = 10 AND status = 'paid' AND created_at >= '2025-02-01'` | ✅ 可以 | 命中第 1、2、3 欄 |
| `status = 'paid' AND customer_id = 10` | ✅ 可以 | **最佳化器會自動重排 `AND` 條件順序**，不等於沒用最左欄 |
| `customer_id = 10 AND created_at >= '2025-02-01'` | ⚠️ 僅第 1 欄 | 跳過了 `status`，`customer_id` 走索引定位，`created_at` 無法做 B+ Tree 等值續查（但可用 **Index Condition Pushdown, ICP** 在索引層先篩選減少回表） |
| `status = 'paid'` | ❌ 無法使用 | 缺乏最左欄 `customer_id`（除非資料表極適合觸發 MySQL 8.0+ 的 **Skip Scan**，但一般前提下不應依賴） |
| `customer_id > 10 AND status = 'paid'` | ⚠️ 僅第 1 欄 | 範圍條件 `>` 之後，`status` 在樹內不再保持整體連續有序，無法繼續用等值匹配縮窄範圍 |

**欄位順序設計口訣**：將**等值條件**放前面、**範圍條件**放後面；在都是等值條件時，通常把**篩選度（區分度，Cardinality / Selectivity）高**的欄位放前面，同時兼顧能否支援常見的 `GROUP BY` / `ORDER BY` 與覆蓋查詢需求。

#### 精準原理二：覆蓋索引（Covering Index）與回表（Bookmark Lookup）

在 InnoDB 中，二級索引的葉節點只儲存「**索引欄位值 + 主鍵值 `id`**」，並沒有存 `amount` 或 `note`。

- 當查詢需要 `note`（不在二級索引裡）時，引擎會先查 `idx_orders_cust_status_created` 取得符合條件的 `id`，**再拿這些 `id` 回到叢集索引（主鍵 B+ Tree）逐筆讀取整列資料**。這個「二次查找」的動作叫做**回表（Bookmark Lookup / Lookup）**。
- 當查詢所需要的所有欄位（包含 `SELECT`、`WHERE`、`ORDER BY`、`GROUP BY`）**全部都已經在同一個二級索引（含自動附帶的主鍵 `id`）裡**時，引擎不需要回表，直接把結果交還給你，這叫做**覆蓋索引（Covering Index）**。在 `EXPLAIN` 的 `Extra` 欄位會看到 `Using index`。

```mermaid
flowchart LR
    Q["查詢 SELECT id, customer_id, status, created_at"] --> S1["二級索引 B+ Tree（葉節點含 customer_id, status, created_at, id）"]
    S1 -->|"覆蓋索引：欄位齊全，免回表"| R1["直接回傳結果（Using index）"]

    Q2["查詢 SELECT *（包含 note, amount）"] --> S2["二級索引 B+ Tree"]
    S2 -->|"取得主鍵 id，執行回表"| PK["叢集索引 B+ Tree（讀完整資料列）"]
    PK --> R2["組裝後回傳結果"]
```

#### 精準原理三：常見索引失效（或無法完整使用）的 5 大寫法

1. **對索引欄位套用函式或運算**：
   - 索引樹存的是原始欄位值，不是運算結果。寫 `YEAR(created_at) = 2025` 或 `customer_id + 1 = 11`，引擎無法直接定位樹節點，只能全掃。
   - **解法**：把運算移到等號右側，改寫成範圍條件（讓查詢保持「可搜尋性」，即 SARGable）。
2. **前綴 `%` 萬用字元模糊查詢**：
   - `LIKE '20250000%'` 可以走索引前綴範圍掃描；但 `LIKE '%0012'` 或 `LIKE '%0012%'` 無法從字元開頭排序定位，索引失效。
   - **解法**：若確實需要任意子字串搜尋，評估全文索引（`FULLTEXT`）或專用搜尋引擎。
3. **隱式型態轉換（Implicit Type Conversion）**：
   - `order_no` 是 `VARCHAR(32)`，卻寫成 `WHERE order_no = 2025000010`（傳入數字）。MySQL 規定字串與數字比較時會**把字串轉成數字**（相當於在欄位上套用了隱式函式 `CAST(order_no AS DOUBLE)`），導致 `uk_orders_order_no` 索引失效！
   - 反過來：若欄位是數字 `id`，傳入字串 `'10'`，通常是把常數轉成數字，尚可走索引，但仍強烈建議保持型態一致。
4. **`OR` 條件一側沒有索引**：
   - `WHERE customer_id = 10 OR note = '急件'`。因為 `note` 沒有索引，就算先查完 `customer_id = 10`，還是得全表掃一次才能確認沒有其他列滿足 `note = '急件'`，所以最佳化器通常直接放棄索引走全表掃描。
   - **解法**：確認兩側都有索引（有機會觸發 `index_merge`），或依業務邏輯改寫為 `UNION`（需留意去重）。
5. **範圍條件後的複合索引欄位無法繼續用等值匹配**：
   - 例如 `WHERE customer_id > 10 AND status = 'paid'`。`customer_id` 用了範圍條件後，後續的 `status` 在這段葉節點區間內並未單獨排序，因此 `status` 不能繼續用於 B+ Tree 鍵值等值定位；同理 `BETWEEN`、`<`、`<=`、`>`、`>=` 都會截斷後方的等值匹配。
   - *(補充：`IN (...)` 在 MySQL 中通常可視為多組等值範圍查表；若範圍條件欄位放到索引最後面，如 `(status, customer_id)` 查 `status = 'paid' AND customer_id > 10`，兩個欄位就能一起好好利用索引。)*

#### 可執行 SQL 範例：覆蓋索引 vs 回表、正確改寫失效寫法

```sql
-- 1. 覆蓋索引：所有欄位都在 idx_orders_cust_status_created（含自動附帶的主鍵 id）
EXPLAIN
SELECT id, customer_id, status, created_at
FROM orders
WHERE customer_id = 10 AND status = 'paid';

-- 2. 需要回表：多查了未在索引內的 amount 與 note
EXPLAIN
SELECT id, customer_id, status, amount, note
FROM orders
WHERE customer_id = 10 AND status = 'paid';

-- 3. 錯誤寫法（欄位套用函式，無法走 idx_orders_created_id）
EXPLAIN
SELECT id, order_no, created_at
FROM orders
WHERE YEAR(created_at) = 2025 AND MONTH(created_at) = 3;

-- 4. 建議改寫（範圍條件保留欄位原樣，可走 idx_orders_created_id）
EXPLAIN
SELECT id, order_no, created_at
FROM orders
WHERE created_at >= '2025-03-01 00:00:00'
  AND created_at <  '2025-04-01 00:00:00';

-- 5. 隱式型態轉換陷阱（order_no 為 VARCHAR(32)）
-- 錯誤：傳入整數，導致字串欄位被隱式轉型，索引失效
EXPLAIN SELECT id, order_no FROM orders WHERE order_no = 2025000010;
-- 正確：傳入字串
EXPLAIN SELECT id, order_no FROM orders WHERE order_no = '2025000010';
```

#### 常見誤區與 MySQL 8.4 / 9.7 版本提醒

- **誤區**：「`!=`、`<>` 或 `IS NOT NULL` 一定會讓索引失效。」其實這取決於最佳化器估算的成本與資料分布——如果符合條件的資料列很少（低比例），最佳化器仍可能使用索引範圍掃描；若是大部分資料都符合，就會選擇全表掃描。請一律以 `EXPLAIN` 實際判斷為準，不要死背口號。
- **版本提醒（8.4 / 9.7 LTS）**：
  - 在 `utf8mb4` 定序下，若查詢字串與欄位定序不相容（例如 `utf8mb4_unicode_ci` 與 `utf8mb4_0900_ai_ci` 混表 `JOIN`），也可能引發隱式轉型與索引失效！第 2 章建議全庫統一 `utf8mb4_0900_ai_ci` 正是為了避開這顆雷。
  - 若確實無法避免對特定表達式查詢，MySQL 8.0+（含 8.4 / 9.7）可建立**函式索引**（例如 `KEY idx_month ((DATE_FORMAT(created_at, '%Y-%m')))`），但優先順序仍建議「先改寫 SQL 為範圍條件」。

---

### 4.3 看懂執行計畫（EXPLAIN）

#### 淺白比喻與為什麼需要它

`EXPLAIN` 就像是導航軟體在出發前給你的「**路線預覽**」：它不急著真的開車上路，而是告訴你 MySQL 的最佳化器打算走哪一條高速公路（索引）、預計要經過幾個路口（掃描列數）、需不需要繞路去停車場調頭（回表或額外排序）。

#### 精準原理一：傳統表格模式重點欄位

> **版本差異（重要）**：未指定格式的 `EXPLAIN`，**8.4 預設輸出傳統表格，9.7 預設輸出樹狀格式（`TREE`）**，由 `explain_format` 變數決定。使用 9.7 時，請先執行 `SET SESSION explain_format = 'TRADITIONAL';`，或直接寫 `EXPLAIN FORMAT=TRADITIONAL SELECT ...`，才會看到下列欄位（8.4 也適用）。

執行 `EXPLAIN SELECT ...` 時，傳統表格最關鍵的 6 個欄位如下：

| 欄位 | 代表意義 | 關注重點 |
| --- | --- | --- |
| **`type`** | 存取類型（Access Type） | 效率大致由好至差：`system` > `const` > `eq_ref` > `ref` > `range` > `index` > `ALL`（詳見下表） |
| **`key`** | 實際選用的索引名稱 | 為 `NULL` 表示沒用到索引；若 `possible_keys` 有值但 `key` 是 `NULL`，代表最佳化器評估走全表更划算或型態/條件不匹配 |
| **`key_len`** | 使用到的索引鍵長度（位元組） | 判斷複合索引**到底用到第幾欄**的關鍵證據！（`utf8mb4` 最多 4 bytes/字元，`VARCHAR` 另加 2 bytes 長度標記，可為 `NULL` 再加 1 byte） |
| **`rows`** | **預估**需要檢查的資料列數 | 來自統計資訊的估值，非精確結果，但越小通常越理想 |
| **`filtered`** | 條件過濾後保留比例（%） | 例如 `rows=1000, filtered=10.00` 表示預估最終約留 100 列進入下一階段 `JOIN` |
| **`Extra`** | 關鍵補充訊號 | 看到 `Using index` 是好訊號；看到 `Using filesort` 或 `Using temporary` 則要警覺是否有額外排序或暫存表開銷 |

**`type` 等級速覽（最常見的 6 級）：**

- **`const`**：透過主鍵或唯一鍵（`UNIQUE`）做等值查詢，最多命中 1 列（例如 `WHERE order_no = '2025000010'`）。
- **`eq_ref`**：多表 `JOIN` 時，被驅動表透過主鍵或非空唯一鍵精確對上 1 列。
- **`ref`**：透過非唯一索引做等值查詢，可能命中多列（例如 `WHERE customer_id = 10`）。
- **`range`**：索引範圍掃描（如 `BETWEEN`、`>`、`<`、`IN`、前綴 `LIKE 'abc%'`）。
- **`index`**：全索引掃描（掃描整棵二級索引樹，雖然比 `ALL` 窄但仍非理想）。
- **`ALL`**：全表掃描（Full Table Scan，大表查詢的頭號警訊）。

**`key_len` 計算實例（以本章 `orders` 表為例）：**

複合索引 `idx_orders_cust_status_created (customer_id, status, created_at)` 皆為 `NOT NULL`：

- `customer_id`（`BIGINT UNSIGNED`）= `8` bytes
- `status`（`VARCHAR(20)`，`utf8mb4`）= `20 × 4 + 2` = `82` bytes
- `created_at`（`DATETIME`）= `5` bytes

因此：
- `key_len = 8` → 只用到第 1 欄（`customer_id`）
- `key_len = 90` → 用到第 1、2 欄（`customer_id` + `status`）
- `key_len = 95` → 用到全部 3 欄（`customer_id` + `status` + `created_at`）

**常見 `Extra` 訊號：**

- **`Using index`**：✅ 覆蓋索引，免回表。
- **`Using index condition`**：✅ 啟用了 ICP（Index Condition Pushdown），在索引層先過濾剩餘條件，減少回表次數。
- **`Backward index scan`**：✅ 反向掃描索引（例如 `ORDER BY created_at DESC` 善用了正向索引）。
- **`Using where`**：代表儲存引擎回傳列後，MySQL 伺服器層還需要套用 `WHERE` 過濾。
- **`Using filesort`**：⚠️ 無法直接靠索引順序滿足 `ORDER BY`，需要額外排序（不一定真的寫磁碟，若超過 `sort_buffer_size` 才會落盤，但仍消耗 CPU / 記憶體）。
- **`Using temporary`**：⚠️ 為了 `GROUP BY`、`DISTINCT` 或子查詢建立了暫存表，通常需要檢視索引與查詢改寫。

#### 精準原理二：三種進階輸出格式與 `EXPLAIN ANALYZE` 警告

1. **`EXPLAIN FORMAT=TREE`**：以樹狀文字呈現「迭代器（Iterator）」的實際執行順序與預估成本（`cost`、`rows`），非常適合看多表 `JOIN` 誰驅動誰、哪一層先過濾。
2. **`EXPLAIN FORMAT=JSON`**：最詳盡的機器可讀格式，包含 `query_cost`、`used_key_parts`、`attached_condition`、是否使用 `filesort`（以及記憶體/磁碟細節）等完整資訊。
3. **`EXPLAIN ANALYZE`**：MySQL 8.0.18+（含 8.4 / 9.7）支援，會在 `FORMAT=TREE` 基礎上**實際執行整條查詢**，並並排顯示「預估值」與「實際值（`actual time`、`rows`、`loops`）」，方便找出統計資訊失真的地方。

> [!CAUTION]
> **`EXPLAIN ANALYZE` 會真實執行 SQL！**
> - 在正式環境對極慢查詢執行 `EXPLAIN ANALYZE`，可能真的把資料庫拖垮或長時間佔用連線。
> - `EXPLAIN ANALYZE` 支援 `SELECT`、`TABLE` 與**多表** `UPDATE` / `DELETE`；單表 `UPDATE` / `DELETE` 不會產生可用的分析結果。切勿在正式資料上對寫入語句嘗試。請先用一般 `EXPLAIN`（只估算、不執行）檢查，確定安全後才在測試環境使用 `EXPLAIN ANALYZE`。

#### 可執行 SQL 範例：比較三種 `EXPLAIN` 輸出

```sql
-- 傳統表格模式：快速檢視 type / key / key_len / rows / filtered / Extra
EXPLAIN
SELECT id, customer_id, status, created_at
FROM orders
WHERE customer_id = 10
  AND status = 'paid'
  AND created_at >= '2025-02-01 00:00:00';

-- 樹狀模式：觀察執行步驟與估算成本
EXPLAIN FORMAT=TREE
SELECT id, customer_id, status, created_at
FROM orders
WHERE customer_id = 10
  AND status = 'paid'
  AND created_at >= '2025-02-01 00:00:00';

-- JSON 模式：查看 used_key_parts 與 query_cost
EXPLAIN FORMAT=JSON
SELECT id, customer_id, status, created_at
FROM orders
WHERE customer_id = 10
  AND status = 'paid'
  AND created_at >= '2025-02-01 00:00:00';
```

> 實測輸出（MySQL 8.4.13）

| id | select_type | table | partitions | type | possible_keys | key | key_len | ref | rows | filtered | Extra |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | SIMPLE | orders | NULL | range | idx_orders_cust_status_created,idx_orders_created_id | idx_orders_cust_status_created | 95 | NULL | 3 | 100.00 | Using where; Using index |

> 實測輸出（MySQL 8.4.13）— `EXPLAIN FORMAT=TREE` 片段（省略外層 `Filter` 與成本數值）

```text
-> Covering index range scan on orders using idx_orders_cust_status_created
   over (customer_id = 10 AND status = 'paid' AND '2025-02-01 00:00:00' <= created_at)
   (cost=... rows=3)
```

> 實測輸出（MySQL 8.4.13）— `EXPLAIN FORMAT=JSON` 重點欄位摘錄（省略成本數值）

```json
{
  "query_block": {
    "select_id": 1,
    "cost_info": { "query_cost": "..." },
    "table": {
      "table_name": "orders",
      "access_type": "range",
      "key": "idx_orders_cust_status_created",
      "used_key_parts": ["customer_id", "status", "created_at"],
      "key_length": "95",
      "rows_examined_per_scan": 3,
      "filtered": "100.00",
      "using_index": true
    }
  }
}
```

#### 常見誤區與 MySQL 8.4 / 9.7 版本提醒

- **誤區**：「統計資訊永遠準確。」InnoDB 的 `rows` 估值來自抽樣，大量匯入或刪除資料後可能偏離實際分布，導致最佳化器誤判計畫；此時可執行 `ANALYZE TABLE orders;` 重新收集統計資訊（一般只更新統計資料，但仍建議避開尖峰時段）。
- **版本提醒（MySQL 8.4 / 9.7 LTS 與 Hypergraph Optimizer）**：
  - **JSON 格式版本不同**：`explain_json_format_version` 在 8.4 預設為 `1`（即上方範例），在 9.7 預設為 `2`，會改為 `query_plan` 樹狀結構，沒有 `query_block`、`used_key_parts` 與 `query_cost`。想在 9.7 看到上方格式，可先執行 `SET SESSION explain_json_format_version = 1;`。
  - 傳統 MySQL 最佳化器採用較早期的成本模型；在 **MySQL 9.7 LTS** 中，社群版已開放 **Hypergraph Optimizer（超圖最佳化器）** 供評估（8.4 的正式版執行檔無法啟用，會回傳 `ERROR 3999`），針對多表複雜 `JOIN` 查詢能產生更精準的連線順序與執行計畫。
  - 若想在測試環境進行比較評估，可透過工作階段變數動態開啟：
    ```sql
    SET SESSION optimizer_switch = 'hypergraph_optimizer=on';
    EXPLAIN FORMAT=TREE SELECT ...;
    ```
  - 提醒：啟用前務必在測試庫比對查詢計畫與結果正確性，切勿未經評估直接在正式環境全域開啟。

---

### 4.4 實務常見效能地雷

#### 淺白比喻與為什麼需要它

有些 SQL 語句在開發環境（500 筆資料）完全看不出異狀，一上線遇到百萬筆資料就把伺服器（Server）CPU 與磁碟 I/O 打滿。最典型的地雷包括：**誤信已不存在的 Query Cache、深分頁（Deep Pagination）、缺乏慢查詢監控**。

#### 精準原理一：Query Cache 已於 MySQL 8.0 移除，勿再依賴

許多網路舊文章還會教你「調大 `query_cache_size` 就能加速重複查詢」。請注意：**MySQL 的 Query Cache（查詢快取）早在 8.0 版本就已徹底移除，MySQL 8.4 LTS 與 9.7 LTS 皆不存在此功能**。若在新版設定檔硬塞 `query_cache_type` 或 `query_cache_size`，伺服器甚至會直接啟動失敗。

**為什麼官方要移除它？**
因為 Query Cache 採用整張資料表為單位失效：在高並行寫入環境中，只要這張表有任一列被修改，該表的所有查詢快取就得全部清空，且內部鎖競爭嚴重，反而拖慢效能。現代架構應改由：
1. **寫好索引與執行計畫**（從根源降低每次查詢成本）；
2. **應用層或專用快取**（如 Redis 等記憶體快取）負責熱點結果快取；
3. **InnoDB Buffer Pool**（第 5 章詳述）負責快取熱點資料頁與索引頁。

#### 精準原理二：深分頁（`LIMIT 1000000, 10`）與兩種標準最佳化

當使用者翻到第 100,001 頁：

```sql
-- 效能地雷：深分頁
SELECT id, order_no, customer_id, status, amount, note, created_at
FROM orders
ORDER BY created_at DESC, id DESC
LIMIT 1000000, 10;
```

**為什麼很慢？**
MySQL 並不知道第 1,000,001 筆在哪裡，它必須先照排序掃描出前 `1,000,010` 筆（包含大量回表動作讀取 `amount`、`note` 等欄位），然後**把前面 1,000,000 筆整批丟掉**，只留下最後 10 筆給你！隨著 `OFFSET` 線性增加，成本呈現 O(offset + limit) 惡化。

**兩種實務解法：**

1. **游標 / 鍵集分頁（Keyset / Cursor Pagination）**——**最推薦**
   - 如果產品介面是「上一頁／下一頁」或無限捲動，記住上一頁最後一筆的 `(created_at, id)`，下一頁直接用 `WHERE` 條件跳過前面所有資料列：
   ```sql
   -- 假設上一頁最後一筆為 created_at = '2025-02-17 12:00:00', id = 1520
   SELECT id, order_no, customer_id, status, amount, note, created_at
   FROM orders
   WHERE created_at <= '2025-02-17 12:00:00'
     AND (created_at < '2025-02-17 12:00:00' OR id < 1520)
   ORDER BY created_at DESC, id DESC
   LIMIT 10;
   ```
   - 配合索引 `idx_orders_created_id (created_at, id)`，每次翻頁都直接用 B+ Tree 定位到游標位置再往回掃 10 筆，複雜度維持穩定的 O(log n + limit)，不會隨頁數增加而變慢。
   - **寫法陷阱**：`WHERE (created_at, id) < (?, ?)` 看起來更簡潔，結果也相同，但 MySQL **不會**用這種列建構子（Row Constructor）的大小比較做索引範圍定位，而是從索引尾端逐筆過濾，翻得越深掃得越多。以本章 2,000 筆資料、游標停在第 129 筆為例，8.4.13 與 9.7.4 的 `EXPLAIN ANALYZE` 都顯示：列建構子寫法讀取 1,882 個索引項目，上面的寫法只讀取 10 個。
   - **關鍵提醒**：排序欄位必須具**唯一性**（所以尾端補上主鍵 `id`），否則時間戳相同時會漏資料或重複資料。

2. **延遲關聯（Deferred Join）**——**適用於必須跳頁的後台情境**
   - 若業務需求硬性要求支援「輸入頁碼跳至第 N 頁」，先在子查詢中**只用覆蓋索引取回目標的 10 個主鍵 `id`**（避免前 1,000,000 筆回表），再與原表做 `INNER JOIN` 補齊完整欄位：
   ```sql
   SELECT o.id, o.order_no, o.customer_id, o.status, o.amount, o.note, o.created_at
   FROM orders AS o
   INNER JOIN (
       SELECT id
       FROM orders
       ORDER BY created_at DESC, id DESC
       LIMIT 1000000, 10
   ) AS page_ids ON o.id = page_ids.id
   ORDER BY o.created_at DESC, o.id DESC;
   ```
   - 雖然仍須在索引樹掃過 1,000,010 個索引項目，但大幅減少了 1,000,000 次昂貴的回表 I/O。（若 `OFFSET` 更極端，產品層面仍建議限制最大可查詢頁數。）

#### 精準原理三：慢查詢日誌（Slow Query Log）與 `mysqldumpslow`

猜測效能瓶頸永遠不如直接量測。MySQL 內建**慢查詢日誌（Slow Query Log）**能自動記錄執行時間超過門檻的 SQL，是維運與開發排查的第一道雷達。

| 關鍵參數 | 建議觀念與用途 |
| --- | --- |
| `slow_query_log` | `ON` / `OFF`，決定是否啟用慢查詢日誌 |
| `slow_query_log_file` | 慢查詢日誌檔案輸出路徑 |
| `long_query_time` | 單位為秒（支援小數，如 `0.5` 或 `1`）；預設為 `10`，正式環境通常會依需求調低 |
| `log_queries_not_using_indexes` | 設為 `ON` 時會記錄「未使用索引」的查詢（即使未超過 `long_query_time`）；建議搭配 `log_throttle_queries_not_using_indexes` 節流，避免小表輪詢把磁碟寫爆 |

檢視目前設定（單機唯讀、安全）：

```sql
SHOW VARIABLES WHERE Variable_name IN (
    'slow_query_log',
    'slow_query_log_file',
    'long_query_time',
    'log_queries_not_using_indexes',
    'log_throttle_queries_not_using_indexes'
);
```

在測試環境動態開啟（正式環境建議同步寫入設定檔 `my.cnf` 以免重啟失效；**註：`long_query_time` 修改只對新建立的連線生效**）：

```sql
SET GLOBAL slow_query_log = 'ON';
SET GLOBAL long_query_time = 1;
SET GLOBAL log_queries_not_using_indexes = 'ON';
```

使用 MySQL 發行套件附帶的 `mysqldumpslow`（Perl 腳本）在命令列彙整慢查詢排行（例如找出最耗時的 10 種查詢模板）：

```bash
# 先用 SHOW VARIABLES LIKE 'slow_query_log_file'; 查出實際路徑（預設檔名為 <主機名>-slow.log）
# -s t：依總耗時排序；-t 10：顯示前 10 筆
mysqldumpslow -s t -t 10 ./mysql-slow.log

# -s c：依出現次數排序，找出高頻率問題查詢
mysqldumpslow -s c -t 10 ./mysql-slow.log
```

> **Docker 使用者注意**：官方 `mysql:8.4`／`mysql:9.7` 映像檔**不含** `mysqldumpslow` 與 Perl。請先用 `docker cp mysql84:<日誌路徑> ./mysql-slow.log` 取出檔案，再於裝有該工具的主機分析；或不裝工具，直接查詢 `sys` 綱要：
>
> ```sql
> SELECT query, exec_count, total_latency, rows_examined
> FROM sys.statement_analysis
> LIMIT 10;
> ```

> 示意輸出（尚未經本機 MySQL 實測）

```text
Count: 42  Time=...  Lock=...  Rows=10.0  app_user[app_user]@...
  SELECT * FROM orders WHERE customer_id = N AND note LIKE '%S%' ORDER BY created_at DESC LIMIT N, N
```

#### 其他常見小地雷速檢

- **不要依賴 `SQL_CALC_FOUND_ROWS` + `FOUND_ROWS()`**：已於 MySQL 8.0 棄用（在 8.4 / 9.7 舊專案遷移時務必移除），改用獨立的 `SELECT COUNT(*)` 或估算總數／無限捲動。
- **避免隨手寫 `SELECT *`**：除了容易破壞覆蓋索引，還會搬運不必要的大型 `TEXT` / `BLOB` 欄位，增加網路與記憶體傳輸成本。
- **警惕大量 `IN (...)` 清單與隱式字元集轉換**：跨表 `JOIN` 時兩邊關聯欄位的型態、字元集與定序務必一致。

---

## 4. 本章實作練習與自我檢核

### 實作練習指引

請開啟並執行 [04-indexing-and-performance.sql](#/database/mysql/labs/04-indexing-and-performance)（搭配 [labs/README.md](#/database/mysql/labs/overview) 說明啟動 MySQL 8.4 或 9.7 容器）：

1. 腳本會自動建立 `mysql_lab_ch04` 資料庫、`customers` 與 `orders` 資料表，並以低遞迴深度的 `CROSS JOIN` 安全產生 200 位顧客與 2,000 筆訂單（不會觸及預設 `cte_max_recursion_depth = 1000` 上限）。
2. 逐段觀察覆蓋索引 vs 回表、函式失效、前綴 `%` 萬用字元、隱式型態轉換、`OR` 無索引、範圍截斷等 `EXPLAIN` 差異。
3. 比較傳統 `LIMIT offset, size`、延遲關聯與游標分頁三種寫法的 `EXPLAIN FORMAT=TREE` 差異。
4. 若想在更大量資料上觀察穩定執行計畫，可參考腳本內的註解說明擴增測試資料，或匯入官方 [Employees Sample Database](https://dev.mysql.com/doc/employee/en/) 演練。

### 自我檢核題

1. **資料結構觀念**：為什麼 InnoDB 選擇 B+ Tree 作為主要索引結構，而不選雜湊表（Hash Table）或紅黑樹（Red-Black Tree）？

**參考解答**

- **相較雜湊表**：雜湊會打散資料的順序性，無法支援範圍查詢（`>`、`<`、`BETWEEN`）、前綴模糊匹配與 `ORDER BY` 排序，只能針對等值查詢加速。
- **相較紅黑樹 / 平衡二元樹**：每個二元樹節點只存 1 筆鍵值、最多 2 個子節點，百萬筆資料會讓樹高達到約 20 層，每次跳層都可能發生磁碟隨機 I/O。
- **B+ Tree 優勢**：配合 InnoDB 預設 16 KB 資料頁，非葉節點不存完整資料列，能存放大量鍵值與指標，使樹高保持在極少層級（通常 3～4 層）；且葉節點依鍵值排序並以雙向鏈結串連，範圍掃描與反向排序效率極佳。

2. **複合索引與 `key_len`**：已知 `orders` 表有複合索引 `idx_orders_cust_status_created (customer_id, status, created_at)`（三欄皆 `NOT NULL`，型態分別為 `BIGINT UNSIGNED`、`VARCHAR(20)` `utf8mb4`、`DATETIME`）。若某查詢的 `EXPLAIN` 顯示 `key_len = 90`，代表用到哪幾個欄位？若條件是 `WHERE status = 'paid' AND customer_id = 5` 會用到幾個欄位？

**參考解答**

- `customer_id`（`BIGINT UNSIGNED`）占 `8` bytes；`status`（`VARCHAR(20)`，`utf8mb4`）占 `20 × 4 + 2 = 82` bytes；兩者合計 `8 + 82 = 90` bytes。因此 `key_len = 90` 代表**用到前兩欄 `customer_id` 與 `status`**，沒有用到 `created_at`。
- 條件寫成 `WHERE status = 'paid' AND customer_id = 5` 時，最佳化器會自動重排 `AND` 條件的判斷順序，仍符合最左前綴原則，因此同樣會用到 `customer_id` 與 `status` 兩個欄位（`key_len = 90`）。

3. **索引失效判斷**：以下兩條查詢都有針對 `order_no`（型態為 `VARCHAR(32)`，有唯一索引 `uk_orders_order_no`）做篩選，哪一條可能導致索引失效？為什麼？
   - (A) `SELECT id, order_no FROM orders WHERE order_no = '2025000010';`
   - (B) `SELECT id, order_no FROM orders WHERE order_no = 2025000010;`

**參考解答**

- **(B) 會導致索引失效**。因為 `order_no` 是字串欄位，傳入整數常數時，MySQL 會將字串欄位轉成數字再比較，等同在索引欄位上套用隱式函式，無法直接用 B+ Tree 定位，容易退化成全表掃描。
- **(A) 正確**，字串對字串型態一致，可走唯一索引（`type = const`）。

4. **`EXPLAIN ANALYZE` 風險**：一般 `EXPLAIN` 與 `EXPLAIN ANALYZE` 最大的差別是什麼？在正式環境使用時有哪些注意事項？

**參考解答**

- 一般 `EXPLAIN` 只是透過統計資訊與成本模型「預估」執行計畫，**不會實際執行查詢**。
- `EXPLAIN ANALYZE` 會**真正執行該 SQL**，並輸出每個執行步驟的實際耗時、實際回傳列數與迴圈次數，用來比對估算是否失真。
- 正式環境務必注意：不可對未知效能的慢查詢或尚未確認安全的異動語句隨便執行 `EXPLAIN ANALYZE`，以免長時間佔用資源或引發鎖等待與效能事故。

5. **深分頁與 Query Cache**：為什麼 `LIMIT 1000000, 10` 越往後翻頁越慢？此外，如果有人建議「打開 MySQL Query Cache 就能解決重複查詢慢的問題」，你會怎麼回應？

**參考解答**

- `LIMIT 1000000, 10` 需要先掃描並排序前 `1,000,010` 筆（常伴隨大量回表讀取完整欄位），最後丟棄前 `1,000,000` 筆只留 10 筆，複雜度隨 `OFFSET` 線性增加。應改用**游標/鍵集分頁**（`WHERE created_at <= ? AND (created_at < ? OR id < ?) ORDER BY created_at DESC, id DESC LIMIT 10`，前兩個參數都帶入游標時間），若必須支援跳頁則可使用**延遲關聯**先取 `id` 再回表 `JOIN`。
- Query Cache **已於 MySQL 8.0 移除**，8.4 LTS 與 9.7 LTS 皆無此功能，設定舊參數甚至會導致啟動失敗。正確方向是最佳化索引與 SQL、依賴 InnoDB Buffer Pool，並在需要時於應用層引入外部快取（如 Redis）。

---

## 5. 前後章導覽

| 上一章 | 返回總覽 | 下一章 |
| --- | --- | --- |
| [第 3 章：MySQL 進階語法與資料庫物件](#/database/mysql/chapters/03-advanced-sql-and-objects) | [課程總覽](#/database/mysql/overview) | [第 5 章：InnoDB 底層引擎、交易與鎖機制](#/database/mysql/chapters/05-innodb-transactions-and-locks) |
