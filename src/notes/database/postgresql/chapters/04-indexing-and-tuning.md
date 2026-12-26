上一章：[第 3 章：PostgreSQL 獨門利器與程式化能力](#/database/postgresql/chapters/03-jsonb-and-plpgsql) | [回總覽](#/database/postgresql/overview) | 下一章：[第 5 章：資料庫管理與日常維運](#/database/postgresql/chapters/05-dba-and-operations)

# 第 4 章：索引策略與查詢效能調校（告別慢查詢）

> **白話學習目標**：學完本章後，你將能說出索引為什麼能讓查詢從「翻整本書」變成「查目錄秒跳頁」、正確設計複合索引與部分索引、避開常見的索引失效寫法、用 Keyset 分頁取代拖垮效能的 `OFFSET`，並能看懂 `EXPLAIN (ANALYZE, BUFFERS)` 執行計畫，靠數據而不是靠猜來解決慢查詢。

---

## 本章前置準備

在開始實作前，請確認已完成以下準備：

1. **已載入練習資料庫「寶島選物（Formosa Select）」**：先依序執行 [`00_sample_schema.sql`](#/database/postgresql/sql/00-sample-schema) 與 [`01_sample_data.sql`](#/database/postgresql/sql/01-sample-data)。
   - `00_sample_schema.sql` 刻意**沒有建立任何二級索引（Secondary Index）**，僅保留主鍵（Primary Key）與唯一鍵（Unique Constraint）自帶的索引，方便本章進行「建索引前 vs 建索引後」的對照實驗。
   - 主要實驗資料表規模：`orders` 1,000 筆、`order_items` 2,500 筆、`event_logs` 500 筆、`customers` 60 筆、`products` 36 筆。
2. **搭配練習 SQL 檔**：本章範例與檢核練習解答皆收錄於 [`ch04_practice.sql`](#/database/postgresql/sql/ch04-practice)。檔案使用暫存表（Temporary Table）或 `BEGIN; ... ROLLBACK;` 與註解清理指令，避免在共用的練習表上留下多餘索引。
3. **延伸速查表**：閱讀本章 4.2 節時，可同時開啟 [EXPLAIN ANALYZE 診斷速查表](#/database/postgresql/cheatsheets/explain-analyze-guide) 方便對照各項指標。
4. **執行環境**：本機 `psql`、DBeaver、pgAdmin 或 Crunchy Data Postgres Playground 皆可執行本章絕大多數 SQL；若要觀察明顯的「毫秒 vs 微秒」差距，4.1 節與 `ch04_practice.sql` 提供選用的 20 萬筆暫存表實驗。

```sql
-- 確認目前 public.orders 只有主鍵與唯一鍵索引（共 2 個）
SELECT
    indexname,
    indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename = 'orders'
ORDER BY indexname;
```

預期輸出（建索引前）：

```text
      indexname       |                                       indexdef
----------------------+--------------------------------------------------------------------------------------
 pk_orders            | CREATE UNIQUE INDEX pk_orders ON public.orders USING btree (order_id)
 uq_orders_order_no   | CREATE UNIQUE INDEX uq_orders_order_no ON public.orders USING btree (order_no)
(2 rows)
```

---

## 4.1 徹底搞懂索引（Index）原理與實戰

### 白話比喻：書本後面的索引目錄

想像你手上有一本 2,000 頁的《寶島選物年度訂單總冊》，每筆訂單依建立順序隨意排在裡面。如果老闆問：「請找出 `customer_id = 1` 的所有訂單」，沒有索引時，資料庫只好從第 1 頁翻到第 2,000 頁，這就是**全表掃描（Seq Scan，Sequential Scan）**。

如果書本後面附了一本按 `customer_id` 排好序的**索引（Index）**目錄，每個項目旁邊記著「去第幾頁、第幾行找」，你只要翻幾次目錄就能直接跳到目標頁面，速度會快上數十甚至數千倍。

但索引不是免費的午餐：

- **寫入變慢**：每新增、修改或刪除一筆資料，除了改動原本的資料表，還得同步維護所有相關索引。
- **佔用磁碟與記憶體空間**：建了十幾個很少用到的索引，反而會稀釋快取（Buffer Cache）的可用空間。

所以本章的核心原則只有一句：**為高頻且篩選性高的查詢建對索引，而不是把每個欄位都建一遍。**

---

### B-Tree（平衡樹）索引原理

PostgreSQL 預設且最常用的索引類型是 **B-Tree（Balanced Tree，平衡樹，實作上採用 Lehman/Yao B+-Tree 變體）**。它把索引鍵值由小到大排序，維持「每個葉節點深度完全一致」的矮胖樹狀結構：

- **根節點（Root Node）**與**內部節點（Internal Node）**：存放鍵值範圍與指向下一層節點的指標，幫助快速二分搜尋。
- **葉節點（Leaf Node）**：依序存放所有索引鍵值與對應資料列的實體位置指標 **`ctid`（Tuple Identifier，包含資料頁編號與頁內偏移量）**，且相鄰葉節點彼此以雙向指標串連，非常適合**範圍查詢（Range Scan）**與**排序（`ORDER BY`）**。

```mermaid
flowchart TD
    Root["Root 根節點: 鍵值分隔點 (30)"]
    I1["內部節點 A: (1..29)"]
    I2["內部節點 B: (30..55)"]
    L1["Leaf 葉節點: customer_id 1..10 -> 對應 ctid"]
    L2["Leaf 葉節點: customer_id 11..29 -> 對應 ctid"]
    L3["Leaf 葉節點: customer_id 30..42 -> 對應 ctid"]
    L4["Leaf 葉節點: customer_id 43..55 -> 對應 ctid"]
    Heap["Heap 資料表頁面 (8 KB Pages): 讀取完整訂單欄位"]

    Root --> I1
    Root --> I2
    I1 --> L1
    I1 --> L2
    I2 --> L3
    I2 --> L4
    L1 -.-> L2
    L2 -.-> L3
    L3 -.-> L4
    L1 --> Heap
```

正因為 B-Tree 是「排好序的矮樹」，即使資料表有 **1,000 萬筆**資料，樹高通常也只有 **3 到 4 層**——也就是說，查一筆特定訂單最多只需要讀 3～4 個索引頁，加上 1 次資料頁存取！

#### B-Tree 適合與不適合的運算子

| 適合使用 B-Tree | 不適合直接用一般 B-Tree |
| :--- | :--- |
| 等值查詢：`=`、`IS NULL`、`IS NOT NULL` | 前置萬用字元：`LIKE '%鍵盤'` |
| 範圍查詢：`<`、`<=`、`>`、`>=`、`BETWEEN` | 陣列/JSONB 包含查詢：`tags @> ARRAY['無線']`、`payload @> '{...}'`（請改用 GIN） |
| 前綴比對：`LIKE 'FS-202612-%'`（見下方提醒） | 全文檢索或模糊相似度搜尋（請改用 GIN / `pg_trgm`） |
| 排序與分組：`ORDER BY`、`DISTINCT`、`MIN` / `MAX` | 空間幾何範圍查詢（請改用 GiST） |

> [!TIP]
> 在非 `C` 語系（例如 `en_US.UTF-8` 或 `zh_TW.UTF-8`）的資料庫中，一般 B-Tree 索引不一定能加速 `LIKE 'FS-202612-%'` 這種**前綴比對**。若要支援前綴 `LIKE`，建立索引時請明確加上運算子類別（Operator Class）`text_pattern_ops`：
> ```sql
> CREATE INDEX idx_orders_order_no_prefix
>     ON public.orders (order_no text_pattern_ops);
> ```

---

### 複合索引（Composite Index）與欄位順序

當查詢同時有兩個以上的條件，例如「查某位會員在某段時間內的訂單」：

```sql
SELECT order_id, order_no, status, total_amount, ordered_at
FROM public.orders
WHERE customer_id = 1
  AND ordered_at >= TIMESTAMPTZ '2026-01-01 00:00:00+08'
ORDER BY ordered_at DESC;
```

你可以把複合索引想像成**電話簿**：先按「姓氏（第一欄）」排序，同姓氏裡再按「名字（第二欄）」排序。這衍生出兩個黃金法則：

1. **最左前綴原則（Leftmost Prefix Rule）**：對 `(customer_id, ordered_at)` 建的索引，能有效加速「只查 `customer_id`」以及「同時查 `customer_id` + `ordered_at`」；但若查詢**只查 `ordered_at`**（跳過第一欄），這本索引就排不上用場（註：PG 18+ 在前導欄位低基數時引入了 B-Tree skip scan 最佳化，但設計索引仍應優先遵守最左前綴原則，才最穩定且不浪費 I/O）。
2. **等值條件放前面，範圍條件放後面（Equality First, Range Second）**：
   - ✅ `(customer_id, ordered_at DESC)`：先鎖定 `customer_id = 1` 這一小段連續區域，區域內的 `ordered_at` **全部已經排好序**，掃到範圍邊界就立刻停下來，連額外排序都省了！
   - ❌ `(ordered_at, customer_id)`：先切出「2026 年全年」這一大段範圍（658 筆，在真實大表可能是數百萬筆），裡面夾雜所有會員的訂單，資料庫還得在整段範圍裡逐筆過濾 `customer_id = 1`。

```sql
-- 推薦寫法：等值欄位 (customer_id) 在前，範圍/排序欄位 (ordered_at DESC) 在後
CREATE INDEX idx_orders_customer_ordered_at
    ON public.orders (customer_id, ordered_at DESC);

-- 驗證查詢：customer_id = 1 在 2026 年共有 14 筆訂單
SELECT order_id, order_no, status, total_amount, ordered_at
FROM public.orders
WHERE customer_id = 1
  AND ordered_at >= TIMESTAMPTZ '2026-01-01 00:00:00+08'
ORDER BY ordered_at DESC
LIMIT 5;
```

預期輸出（依 `01_sample_data.sql` 確定性資料計算，顯示前 5 筆）：

```text
 order_id |    order_no     |  status   | total_amount |       ordered_at
----------+-----------------+-----------+--------------+------------------------
      331 | FS-202612-00331 | paid      |     18410.00 | 2026-12-20 20:07:00+08
      496 | FS-202612-00496 | cancelled |      7780.00 | 2026-12-14 01:52:00+08
      661 | FS-202612-00661 | paid      |     15850.00 | 2026-12-07 07:37:00+08
      826 | FS-202611-00826 | completed |     16630.00 | 2026-11-29 13:22:00+08
      991 | FS-202611-00991 | paid      |     18410.00 | 2026-11-22 19:07:00+08
(5 rows)
```

> [!TIP]
> 在實務正式環境的**大型資料表**建立索引時，一般 `CREATE INDEX` 會鎖住寫入（阻擋 `INSERT/UPDATE/DELETE`），應改用 `CREATE INDEX CONCURRENTLY`，但它**不能放在交易區塊（`BEGIN; ... COMMIT;`）內執行**。

#### 覆蓋索引（Covering Index：`INCLUDE`）

如果查詢「只需要的欄位」全都已經在索引裡，資料庫就能進行 **Index Only Scan（僅索引掃描）**，甚至不必回到主表讀資料頁！PostgreSQL 支援用 `INCLUDE` 把額外要回傳、但不參與排序搜尋的欄位「順便帶在葉節點」：

```sql
CREATE INDEX idx_orders_customer_ordered_cover
    ON public.orders (customer_id, ordered_at DESC)
    INCLUDE (status, total_amount);
```

---

### 四大常見索引失效陷阱

即使你辛苦建了索引，寫法不對一樣會讓資料庫放棄使用它，退回全表掃描。

#### 陷阱 1：在索引欄位上包函數或運算

- ❌ **失效寫法**：索引存的是原始的 `ordered_at` 或 `email`，你在 `WHERE` 裡把它包進函數，資料庫不知道「套用函數後的值」排在哪裡。

```sql
-- 錯誤：把欄位包進 DATE_TRUNC / EXTRACT / LOWER
SELECT order_id, ordered_at
FROM public.orders
WHERE EXTRACT(YEAR FROM ordered_at) = 2026
  AND EXTRACT(MONTH FROM ordered_at) = 2;

SELECT customer_id, email
FROM public.customers
WHERE LOWER(email) = 'member001@example.tw';
```

- ✅ **正確寫法**：日期條件改寫成**可索引的半開區間（Sargable Predicate）**；字串不分大小寫查詢則搭配下方介紹的 **Expression Index（運算式索引）**。

```sql
-- 正確：保留欄位原貌，讓 B-Tree 可以直接定位區間（2026 年 2 月共 54 筆）
SELECT order_id, ordered_at
FROM public.orders
WHERE ordered_at >= TIMESTAMPTZ '2026-02-01 00:00:00+08'
  AND ordered_at <  TIMESTAMPTZ '2026-03-01 00:00:00+08';
```

#### 陷阱 2：隱式型別轉型（Implicit Type Cast）

假設 `order_no` 型別是 `TEXT`，如果你傳入數字；或 `customer_id` 型別是 `BIGINT`，但應用程式誤把參數轉型或比較成不相容型別，PostgreSQL 可能必須把索引欄位的每一筆都轉型後才能比較，導致索引無法命中：

```sql
-- 假設 customer_id 是 BIGINT，但強制把欄位轉成 TEXT 比較 -> 索引失效！
SELECT order_id FROM public.orders WHERE customer_id::TEXT = '1';

-- 假設 order_no 是 TEXT，比較時若型別不符會出現錯誤或轉型；正確應永遠對齊欄位型別
SELECT order_id FROM public.orders WHERE order_no = 'FS-202612-00331';
```

> [!WARNING]
> **ORM 與驅動程式常踩的雷**：某些後端框架會把整數參數預設送成 `VARCHAR`，或把 `DATE` 欄位跟 `TIMESTAMPTZ` 參數比較，這在 PostgreSQL 中容易造成無法預期的轉型成本甚至索引失效。永遠確保參數型別與欄位定義一致。

#### 陷阱 3：前置萬用字元 `LIKE '%kw'`

B-Tree 是由左向右排序的，就像查英文字典：要找「`ap` 開頭的字（`LIKE 'ap%'`）」超快；但要找「`ing` 結尾的字（`LIKE '%ing'`）」或「中間包含 `KB` 的商品（`LIKE '%KB%'`）」，只能從頭翻到尾。若業務確實需要模糊包含搜尋，應啟用 `pg_trgm` 擴充套件並建立 GIN 三元組（Trigram）索引。

#### 陷阱 4：選擇度過低（Low Selectivity）

`orders` 表中 `status = 'completed'` 佔了 **557 / 1,000（55.7%）**；反觀 `status = 'pending'` 只有 **50 / 1,000（5%）**。

當查詢結果佔全表比例太高（經驗法則通常超過 **10%～20%**，視資料頁大小與分散程度而定），查詢最佳化器（Query Planner）會評估：「先跳索引樹再隨機跳資料頁讀取 557 筆，比直接循序掃完所有資料頁還要慢！」於是**聰明地主動放棄索引**，改走 `Seq Scan`。

> [!NOTE]
> **為什麼在 1,000 筆的 `orders` 表上，建了索引有時還是看到 `Seq Scan`？**
> 1,000 筆訂單在磁碟上只有約數十個 8 KB 資料頁，全部一次讀完只要零點幾毫秒。PostgreSQL 會依據**成本估算**決定是否走索引，而不是「有索引就一定用」。想親眼體驗索引加速的威力，請搭配 `ch04_practice.sql` 選用的 **20 萬筆暫存表實驗**！

---

### Partial Index（部分索引）：PostgreSQL 超強特色

如果後台「待處理訂單作業佇列」每天執行上萬次這個查詢：

```sql
SELECT order_id, order_no, customer_id, ordered_at
FROM public.orders
WHERE status = 'pending'
ORDER BY ordered_at DESC
LIMIT 20;
```

回顧 `01_sample_data.sql` 中 `orders.status` 的分布：

| status | 筆數 | 佔比 |
| :--- | ---: | ---: |
| `completed` | 557 | 55.7% |
| `shipped` | 170 | 17.0% |
| `cancelled` | 97 | 9.7% |
| `paid` | 97 | 9.7% |
| `pending` | **50** | **5.0%** |
| `refunded` | 29 | 2.9% |

把已經結案、永遠不會再被待辦佇列撈出來的 `completed` / `shipped` 訂單全都塞進索引，只是白白浪費空間與寫入成本！**Partial Index（部分索引）**允許你在 `CREATE INDEX` 加上 `WHERE` 條件，只索引你真正關心的那 5% 資料：

```sql
-- 只索引尚未付款/待處理的訂單，索引體積可縮小約 95%！
CREATE INDEX idx_orders_pending_ordered_at
    ON public.orders (ordered_at DESC, order_id DESC)
    WHERE status = 'pending';

-- 查詢條件必須「邏輯上能推導出包含 WHERE 條件」，才會命中這個部分索引
SELECT order_id, order_no, customer_id, ordered_at
FROM public.orders
WHERE status = 'pending'
ORDER BY ordered_at DESC, order_id DESC
LIMIT 5;
```

預期輸出（顯示前 5 筆）：

```text
 order_id |    order_no     | customer_id |       ordered_at
----------+-----------------+-------------+------------------------
      620 | FS-202612-00620 |          15 | 2026-12-12 06:20:00+08
       40 | FS-202612-00040 |          40 | 2026-12-03 08:40:00+08
      660 | FS-202611-00660 |          55 | 2026-11-24 07:00:00+08
       80 | FS-202611-00080 |          25 | 2026-11-15 09:20:00+08
      700 | FS-202611-00700 |          40 | 2026-11-06 07:40:00+08
(5 rows)
```

> [!TIP]
> 部分索引也很適合用來實作「**條件式唯一約束**」。例如允許同一個會員歷史上有多筆已取消訂單，但進行中的待付款訂單同時只能有一筆，或者只針對 `coupon_code IS NOT NULL` 建立索引，省下大量 `NULL` 項目的空間（`orders` 中有 819 筆 `coupon_code` 為 `NULL`，只有 181 筆有值！）。

---

### Expression Index（運算式索引）

當你**真的需要**用「轉換後的結果」查詢，例如會員登入時忽略 Email 大小寫，可以對整個運算式建立索引：

```sql
-- 針對 LOWER(email) 建立運算式索引
CREATE INDEX idx_customers_lower_email
    ON public.customers (LOWER(email));

-- 查詢中的運算式必須與索引定義完全一致，才會命中索引
SELECT customer_id, full_name, email
FROM public.customers
WHERE LOWER(email) = 'member001@example.tw';
```

> [!WARNING]
> **Expression Index 限制**：只有被標記為 `IMMUTABLE`（不可變函數，相同輸入永遠產生相同輸出）的運算式才能拿來建索引。像 `TIMESTAMPTZ` 直接轉 `DATE` 會受當下連線時區 `TimeZone` 影響，因此 PostgreSQL 會拒絕直接對 `ordered_at::DATE` 建索引，必須明確指定時區（例如 `(ordered_at AT TIME ZONE 'Asia/Taipei')::DATE`）才屬於不可變結果——但更推薦的做法仍是把 `WHERE` 改寫成半開區間！

---

### GIN 索引簡述：陣列與 `JSONB` 的最佳拍檔

第 3 章介紹過 `products.tags`（`TEXT[]`）與 `event_logs.payload`（`JSONB`）。B-Tree 只能排序單一純量值，沒辦法把「一篇包含多個標籤的陣列」或「巢狀 JSON 文件」有效拆解索引。這時要登場的是 **GIN（Generalized Inverted Index，廣義倒排索引）**——它像書後的「關鍵字對照頁碼表」，把每個標籤或 JSON 鍵值單獨建項，反查包含它的所有資料列：

```sql
-- 1. 針對商品標籤陣列建 GIN 索引（加速 tags @> ARRAY['無線']，本資料集共 8 筆商品）
CREATE INDEX idx_products_tags_gin
    ON public.products USING GIN (tags);

SELECT product_id, sku, product_name, tags
FROM public.products
WHERE tags @> ARRAY['無線']
ORDER BY product_id;

-- 2. 針對事件日誌 JSONB 建 GIN 索引
--    預設 jsonb_ops 支援 @>、?、?|、?& 四種運算子
CREATE INDEX idx_event_logs_payload_gin
    ON public.event_logs USING GIN (payload);

-- 若查詢「只會用到 @> 包含運算子」，可改用 jsonb_path_ops，索引體積更小且查詢更快：
-- CREATE INDEX idx_event_logs_payload_path_gin
--     ON public.event_logs USING GIN (payload jsonb_path_ops);

-- 找出所有金流逾時事件（本資料集共 11 筆）
SELECT event_id, event_type, severity, payload
FROM public.event_logs
WHERE payload @> '{"error_code": "TIMEOUT"}'::JSONB
ORDER BY event_id;
```

> [!TIP]
> **GIN 的取捨**：GIN 查詢極快，但寫入與更新維護成本高於 B-Tree（PostgreSQL 透過內建 `fastupdate` 暫存清單緩衝寫入，定期合併）。因此不要對更新極度頻繁、且很少用於搜尋的 `JSONB` 欄位盲目加 GIN 索引。

---

### Keyset 分頁（鍵集分頁）：告別拖垮效能的 `OFFSET`

後台與 App 常見「依下單時間新到舊，每頁 5 筆（或 20 筆）」的列表。許多新手會寫：

```sql
-- 傳統 OFFSET 分頁：翻到第 10,000 頁時（OFFSET 199980 LIMIT 20），
-- 資料庫仍必須找出並排序前 200,000 筆資料，然後把前 199,980 筆全部丟掉！
SELECT order_id, order_no, total_amount, ordered_at
FROM public.orders
ORDER BY ordered_at DESC, order_id DESC
LIMIT 5 OFFSET 5;
```

除了越往後翻越慢，當有人在你看第 1 頁時新下一筆訂單，點第 2 頁還會出現**重複或漏筆**！

解決方案是 **Keyset Pagination（鍵集分頁，又稱 Cursor Pagination 游標分頁）**：記住「上一頁最後一筆」的排序鍵組合 `(ordered_at, order_id)`，下一頁直接用**列值比較（Row-Value Comparison）**精準從索引切入：

```sql
-- 搭配索引（若只按時間新到舊查詢，可直接建立）
CREATE INDEX idx_orders_ordered_at_order_id
    ON public.orders (ordered_at DESC, order_id DESC);

-- 第 1 頁（最前面 5 筆）
SELECT order_id, order_no, total_amount, ordered_at
FROM public.orders
ORDER BY ordered_at DESC, order_id DESC
LIMIT 5;
```

第 1 頁預期輸出：

```text
 order_id |    order_no     | total_amount |       ordered_at
----------+-----------------+--------------+------------------------
      331 | FS-202612-00331 |     18410.00 | 2026-12-20 20:07:00+08
      869 | FS-202612-00869 |     21560.00 | 2026-12-20 15:53:00+08
      124 | FS-202612-00124 |      1980.00 | 2026-12-19 12:28:00+08
      662 | FS-202612-00662 |     19240.00 | 2026-12-19 08:14:00+08
      455 | FS-202612-00455 |     17850.00 | 2026-12-19 00:35:00+08
(5 rows)
```

把最後一筆游標 `(ordered_at, order_id) = ('2026-12-19 00:35:00+08', 455)` 帶入下一頁查詢：

```sql
-- 第 2 頁：利用 row-value 比較直接跳到游標之後，無論翻到第幾萬頁速度都一樣穩！
SELECT order_id, order_no, total_amount, ordered_at
FROM public.orders
WHERE (ordered_at, order_id) < (TIMESTAMPTZ '2026-12-19 00:35:00+08', 455)
ORDER BY ordered_at DESC, order_id DESC
LIMIT 5;
```

第 2 頁預期輸出：

```text
 order_id |    order_no     | total_amount |       ordered_at
----------+-----------------+--------------+------------------------
      993 | FS-202612-00993 |      1990.00 | 2026-12-18 20:21:00+08
      248 | FS-202612-00248 |      8670.00 | 2026-12-17 16:56:00+08
      786 | FS-202612-00786 |     12640.00 | 2026-12-17 12:42:00+08
      579 | FS-202612-00579 |     26510.00 | 2026-12-17 05:03:00+08
       41 | FS-202612-00041 |     12860.00 | 2026-12-16 09:17:00+08
(5 rows)
```

> [!WARNING]
> **Keyset 分頁必加 Tie-breaker（唯一決勝欄位）**：如果只寫 `WHERE ordered_at < ...`，當同一毫秒有兩筆訂單時就會漏掉資料！務必把主鍵 `order_id` 一起放進 `ORDER BY` 與索引，並確認所有排序方向一致（都是 `DESC` 或都是 `ASC`），否則 row-value 比較會無法命中單一範圍掃描。

---

## 4.2 看懂執行計畫（`EXPLAIN ANALYZE`）

### 白話比喻：查詢的 GPS 路線規劃 vs 實際行車紀錄

當你開啟導航軟體，它會先給你一條「**預估路線與預計抵達時間**」——這就是 `EXPLAIN`。等你真的踩油門開完一趟，行車紀錄器記下「**實際每個路口塞了幾分鐘、耗掉多少油**」——這就是 `EXPLAIN (ANALYZE, BUFFERS)`。

最佳化慢查詢的第一鐵律：**不要猜，先看執行計畫！** 完整欄位對照可隨時參考 [EXPLAIN ANALYZE 診斷速查表](#/database/postgresql/cheatsheets/explain-analyze-guide)。

---

### `EXPLAIN` 的常見模式比較

| 指令 | 是否真的執行查詢 | 顯示內容與用途 |
| :--- | :---: | :--- |
| `EXPLAIN <SQL>` | 否 | 僅顯示**預估**計畫與 cost（安全，不會動到資料） |
| `EXPLAIN ANALYZE <SQL>` | **是** | 實際執行並補上 `actual time`、`rows`、`loops` 與總耗時 |
| `EXPLAIN (ANALYZE, BUFFERS) <SQL>` | **是** | **實務最推薦**（**PG 18+** 的 `EXPLAIN ANALYZE` 已預設包含 `BUFFERS`，明寫可兼顧舊版）：額外顯示記憶體命中（`hit`）與磁碟讀取（`read`）的 8 KB 頁面數 |
| `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) <SQL>` | **是** | 輸出 JSON 格式，方便丟給視覺化工具分析 |
| `EXPLAIN (PLAN_ADVICE) <SQL>`（**PG 19+**） | 否（可搭 `ANALYZE`） | **PostgreSQL 19 新增**：配合 `pg_plan_advice` 延伸套件產生計畫固定建議字串，協助鎖定關鍵查詢計畫 |

> [!WARNING]
> **極度重要安全提醒：`EXPLAIN ANALYZE` 會實際執行 `INSERT`、`UPDATE`、`DELETE`！**
> 若你要分析資料異動語句的效能，務必把它包在交易裡最後 `ROLLBACK`：
> ```sql
> BEGIN;
> EXPLAIN (ANALYZE, BUFFERS)
> UPDATE public.orders
> SET status = 'cancelled'
> WHERE status = 'pending'
>   AND ordered_at < TIMESTAMPTZ '2025-08-01 00:00:00+08';
> ROLLBACK;
> ```

---

### 核心指標讀法（一張表看懂所有數字）

| 指標 | 單位 / 意義 | 判讀重點 |
| :--- | :--- | :--- |
| `cost=a..b` | 任意單位的**預估成本**（`a` = 啟動成本，取出第 1 筆前；`b` = 總成本，取出全部） | 只能在**同一個資料庫、同一組參數**下比較高低，不等於毫秒！ |
| `rows=N` | 預估回傳筆數 | 跟 `actual` 的 `rows` 差超過 **10 倍**時，代表統計資訊過期（跑 `ANALYZE`）或欄位高度相關（可建延伸統計資訊） |
| `width=W` | 預估每列平均位元組（bytes） | `SELECT *` 會讓 `width` 變大，增加記憶體與排序負擔 |
| `actual time=x..y` | **實際毫秒（ms）**：取出第 1 筆時間 .. 取出該節點最後一筆時間 | 注意是「**單一次 loop**」的平均值，若 `loops > 1`，總時間要乘以 `loops`！ |
| `actual rows=M` | 該節點單次 loop 實際回傳筆數 | 若 `loops=100` 且 `rows=5`，實際總共流出了 `100 × 5 = 500` 列 |
| `Rows Removed by Filter` | 讀進來卻被 `WHERE` 篩掉的筆數 | 這個數字很大（例如讀 200,000 筆卻濾掉 199,950 筆），代表缺乏合適的索引或複合/部分索引 |
| `Buffers: shared hit=H read=R` | 8 KB 資料頁存取次數（`hit` = 命中快取，`read` = 向作業系統/磁碟讀取） | **比 `Execution Time` 更客觀**：快取冷熱會讓耗時跳動，但減少總頁數（`hit + read`）代表實質減少工作量 |
| `Buffers: temp read=... written=...` | 排序或 Hash 操作超過 `work_mem` 而**溢出到磁碟暫存檔** | 出現大量 `temp written` 會拖垮查詢，可檢查是否能減少資料量、加索引免排序，或針對該連線（Session）微調 `work_mem` |
| `Heap Fetches` | `Index Only Scan` 仍不得不回主表確認可見度的次數 | 數字偏高代表該資料頁尚未被標記全可見（All-Visible），執行 `VACUUM` 可大幅改善 |

---

### 四種掃描方式（Scan Node）一秒辨識

1. **`Seq Scan`（全表掃描）**：從頭到尾掃描整張表。查小表或取回大部分資料時其實最快；但從百萬筆表撈 5 筆卻走 `Seq Scan`，就是典型的效能警報。
2. **`Index Scan`（索引掃描）**：先沿著 B-Tree 找符合條件的鍵值，再逐筆拿著指標回主表（Heap）抓完整資料列。適合**少量精準查詢**。
3. **`Index Only Scan`（僅索引掃描）**：所需欄位全都在索引裡，而且 **Visibility Map（可見度映射表）**確認該頁所有交易對當前查詢都可見，**完全不必回主表**！這是最省 I/O 的掃描方式。
4. **`Bitmap Index Scan` + `Bitmap Heap Scan`（點陣圖掃描）**：當符合條件的筆數「中等偏多」（太多以致逐筆隨機回主表太慢，又沒多到該掃全表），PostgreSQL 會先把所有命中的資料頁位置畫成一張「勾選清單（Bitmap）」，排好頁碼順序後再**一次循序讀出每頁**，避免同一頁被重複隨機跳讀；也非常擅長合併多個索引的 `AND` / `OR` 條件。

---

### 三種 Join 演算法：資料庫如何拼起兩張表

執行計畫裡只要出現 `JOIN`，查詢最佳化器就會根據資料量、排序狀態與索引，從三種經典演算法中挑一種：

```mermaid
flowchart TD
    Start["需要 JOIN 兩張資料表 (Outer 與 Inner)"]
    Q1{"Outer 筆數很少，且 Inner 連接鍵有索引?"}
    NL["Nested Loop Join (巢狀迴圈)：逐筆拿 Outer 查 Inner 索引 (適合少對多點查)"]
    Q2{"兩邊已按連接鍵排好序，或資料極大難放入記憶體?"}
    MJ["Sort-Merge Join (排序合併)：雙指標並行推進 (適合大表等值連接與已排序輸入)"]
    HJ["Hash Join (雜湊連接)：小表建記憶體 Hash Table 再掃大表 (適合無索引等值連接)"]

    Start --> Q1
    Q1 -->|"是"| NL
    Q1 -->|"否"| Q2
    Q2 -->|"是"| MJ
    Q2 -->|"否"| HJ
```

| 演算法 | 白話比喻 | 最佳場景 | 注意事項 |
| :--- | :--- | :--- | :--- |
| **Nested Loop** | 拿著 5 張會員名單，一張一張去查訂單目錄 | 外層結果集很小、內層有索引 | 若統計錯誤把 10 萬筆估成 5 筆，誤選 Nested Loop 會導致查詢慢到卡死！ |
| **Hash Join** | 把小表做成「記憶體查詢字典」，再拿大表一筆筆翻字典 | 中大型資料表等值連接（`=`）且無合適排序 | 若 Hash Table 超過 `work_mem`，會分成多批（`Batches > 1`）寫到磁碟暫存檔 |
| **Merge Join** | 兩疊已經排好學號的考卷，兩隻手同時由小往大核對 | 大表連接、輸入端已走索引排好序，或兩邊都太大 | 若沒預先排序，會先多出兩個 `Sort` 節點消耗 CPU/記憶體 |

---

### 實戰對照：讀懂範例執行計畫（逐行解讀）

> **誠實標註**：以下執行計畫為**示意輸出**，實際 `cost`、`actual time`、`Buffers` 與是否觸發 `Seq Scan` 會隨資料量、統計資訊、PostgreSQL 版本與硬體而異。建議在 `ch04_practice.sql` 的 20 萬筆暫存表 `orders_bench` 親自執行對照！範例 A、B 使用暫存表，因此 `Buffers` 顯示為 `local`；一般資料表則顯示為 `shared`。PG 18+ 的 `actual rows` 會帶小數（如 `rows=10.00`），並多出 `Index Searches` 一行。

#### 範例 A：建索引**前**（查詢某會員 2026 年的訂單）

```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT order_id, order_no, status, total_amount
FROM orders_bench
WHERE customer_id = 1
  AND ordered_at >= TIMESTAMPTZ '2026-01-01 00:00:00+08'
ORDER BY ordered_at DESC
LIMIT 10;
```

示意輸出：

```text
Limit  (cost=5006.15..5006.17 rows=10 width=40) (actual time=45.424..45.440 rows=10 loops=1)
  Buffers: local read=1984
  ->  Sort  (cost=5006.15..5008.71 rows=1025 width=40) (actual time=45.412..45.419 rows=10 loops=1)
        Sort Key: ordered_at DESC
        Sort Method: top-N heapsort  Memory: 26kB
        Buffers: local read=1984
        ->  Seq Scan on orders_bench  (cost=0.00..4984.00 rows=1025 width=40) (actual time=0.379..43.313 rows=1016 loops=1)
              Filter: ((ordered_at >= '2026-01-01 00:00:00+08'::timestamptz) AND (customer_id = 1))
              Rows Removed by Filter: 198984
              Buffers: local read=1984
Planning Time: 0.239 ms
Execution Time: 45.565 ms
```

**逐行解讀**（由縮排最深往外讀，因為資料是由底層往上層流動！）：

1. **`Seq Scan on orders_bench`**：沒有索引，只好把整張表 20 萬筆全掃一遍。
2. **`Filter` + `Rows Removed by Filter: 198984`**：掃描 200,000 筆卻丟掉 198,984 筆，只留下 1,016 筆（精準度僅 0.5%，典型**漏建複合索引**訊號！）。
3. **`Buffers: local read=1984`**：為了找 10 筆資料，總共讀了 **1,984 個 8 KB 資料頁（約 15.5 MB）**。
4. **`Sort Method: top-N heapsort`**：因為只需要前 10 筆，PostgreSQL 很聰明只維護 10 筆大小的小堆排序，省下全部排序的記憶體（只用 26 kB），但前提仍是得先掃完 20 萬筆。
5. **`Limit` + `Execution Time: 45.565 ms`**：最終回傳 10 筆，耗時 45.57 ms。

#### 範例 B：建好複合索引**後**

```sql
CREATE INDEX idx_orders_bench_customer_ordered
    ON orders_bench (customer_id, ordered_at DESC);

ANALYZE orders_bench;

EXPLAIN (ANALYZE, BUFFERS)
SELECT order_id, order_no, status, total_amount
FROM orders_bench
WHERE customer_id = 1
  AND ordered_at >= TIMESTAMPTZ '2026-01-01 00:00:00+08'
ORDER BY ordered_at DESC
LIMIT 10;
```

示意輸出：

```text
Limit  (cost=0.42..32.55 rows=10 width=40) (actual time=0.034..0.061 rows=10 loops=1)
  Buffers: local hit=13
  ->  Index Scan using idx_orders_bench_customer_ordered on orders_bench  (cost=0.42..3312.53 rows=1031 width=40) (actual time=0.031..0.048 rows=10 loops=1)
        Index Cond: ((customer_id = 1) AND (ordered_at >= '2026-01-01 00:00:00+08'::timestamptz))
        Buffers: local hit=13
Planning Time: 0.115 ms
Execution Time: 0.090 ms
```

**前後對照驚人差異**：

- **`Index Cond` 取代了 `Filter`**：`customer_id = 1` 與 `ordered_at >= ...` 直接在 B-Tree 邊界條件內完成定位，**沒有任何被白讀後丟掉的列**。
- **`Sort` 節點直接消失**：索引本身就依 `ordered_at DESC` 排好了，掃到第 10 筆就立刻 `Limit` 收工！
- **`Buffers` 總頁數（`hit + read`）從 `1984` 降到 `13`**：工作量減少了 **99.3%**（約 153 倍）！
- **`Execution Time` 從 `45.565 ms` 降到 `0.090 ms`**：快了約 **500 倍**，且資料表長大到 2,000 萬筆時差距只會更懸殊。

#### 範例 C：觀察 `JOIN` 與 `Hash Join`

```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT c.full_name, COUNT(*) AS order_count, SUM(o.total_amount) AS total_spent
FROM public.orders AS o
INNER JOIN public.customers AS c ON c.customer_id = o.customer_id
WHERE o.status = 'completed'
GROUP BY c.customer_id, c.full_name
ORDER BY total_spent DESC
LIMIT 5;
```

示意輸出（依 `01_sample_data.sql` 確定性規模：`completed` 557 筆、`customers` 60 筆）：

```text
Limit  (cost=96.19..96.21 rows=5 width=58) (actual time=0.812..0.814 rows=5 loops=1)
  Buffers: shared hit=75
  ->  Sort  (cost=96.19..96.33 rows=55 width=58) (actual time=0.811..0.812 rows=5 loops=1)
        Sort Key: (sum(o.total_amount)) DESC
        Sort Method: top-N heapsort  Memory: 25kB
        Buffers: shared hit=75
        ->  HashAggregate  (cost=94.59..95.28 rows=55 width=58) (actual time=0.774..0.790 rows=55 loops=1)
              Group Key: c.customer_id
              Batches: 1  Memory Usage: 40kB
              Buffers: shared hit=75
              ->  Hash Join  (cost=4.35..90.41 rows=557 width=24) (actual time=0.048..0.520 rows=557 loops=1)
                    Hash Cond: (o.customer_id = c.customer_id)
                    Buffers: shared hit=75
                    ->  Seq Scan on orders o  (cost=0.00..84.50 rows=557 width=14) (actual time=0.015..0.281 rows=557 loops=1)
                          Filter: (status = 'completed'::text)
                          Rows Removed by Filter: 443
                          Buffers: shared hit=72
                    ->  Hash  (cost=3.60..3.60 rows=60 width=18) (actual time=0.025..0.026 rows=60 loops=1)
                          Buckets: 1024  Batches: 1  Memory Usage: 10kB
                          Buffers: shared hit=3
                          ->  Seq Scan on customers c  (cost=0.00..3.60 rows=60 width=18) (actual time=0.008..0.015 rows=60 loops=1)
                                Buffers: shared hit=3
Planning Time: 0.210 ms
Execution Time: 0.875 ms
```

注意兩個精彩細節：
1. `Hash` 節點把較小的 `customers`（60 筆、3 頁）做成記憶體雜湊表（`Batches: 1`，沒有溢出磁碟），再拿 `orders` 的 557 筆逐筆對照。
2. `orders` 掃描走 `Seq Scan` 是**完全合理**的決定，因為 `completed` 佔了 55.7%，全表只有約 72 個資料頁（剛匯入時含更新留下的空洞，重整後約 36 頁），強迫走索引反而更慢！

PG 19 可能會先在 `orders` 端做部分彙總（`Partial HashAggregate`）再 Join，節點順序會與上面不同，屬正常現象。

> [!TIP]
> **實務調校小工具：統計資訊更新**
> 若你剛大量匯入或刪除資料，發現執行計畫的估計 `rows` 與 `actual rows` 差很多，先執行 `ANALYZE public.orders;` 更新統計資訊。PostgreSQL 的成本估算高度依賴 `pg_statistic` 中的分布資訊。

---

## 實作檢核練習

以下題目皆可搭配 [`ch04_practice.sql`](#/database/postgresql/sql/ch04-practice) 進行實作與驗證。

### 練習 1：找出索引失效的原因並修正
同事寫了以下查詢來統計 2026 年 3 月 1 日當天的訂單總數，即使你在 `ordered_at` 建了 B-Tree 索引，執行計畫還是顯示 `Seq Scan`：

```sql
SELECT COUNT(*)
FROM public.orders
WHERE TO_CHAR(ordered_at AT TIME ZONE 'Asia/Taipei', 'YYYY-MM-DD') = '2026-03-01';
```

請改寫成可有效命中 `ordered_at` 索引的查詢（預期結果為 `2` 筆，包含邊界時間的訂單 2 與訂單 3）。

**參考解答**

把包住 `ordered_at` 的 `TO_CHAR(...)` 移除，改為**半開區間**（`>=` 且 `<`）：

```sql
SELECT COUNT(*)
FROM public.orders
WHERE ordered_at >= TIMESTAMPTZ '2026-03-01 00:00:00+08'
  AND ordered_at <  TIMESTAMPTZ '2026-03-02 00:00:00+08';
-- 預期結果：2
```

### 練習 2：設計複合索引與部分索引
系統有兩支高頻 API：
1. **會員訂單頁**：查特定 `customer_id` 且特定 `status`（如 `'paid'`），並只撈 `ordered_at >= '2026-01-01 00:00:00+08'` 的訂單，依 `ordered_at DESC` 排序。
2. **待付款追蹤排程**：定期撈取所有 `status = 'pending'` 且超過一定時間未付款的訂單（已知 `pending` 佔比僅約 5%）。

請問這兩支 API 分別應該建什麼索引？欄位順序為何？

**參考解答**

```sql
-- 1. 複合索引：兩個等值欄位放前面，範圍/排序欄位放最後
--    （若高頻查詢也會只查 customer_id，把 customer_id 放第一欄可兼顧最左前綴）
CREATE INDEX idx_orders_cust_status_ordered
    ON public.orders (customer_id, status, ordered_at DESC);

-- 2. 部分索引：只索引 status = 'pending'，大幅縮減體積與寫入成本
CREATE INDEX idx_orders_pending_ordered
    ON public.orders (ordered_at ASC, order_id ASC)
    WHERE status = 'pending';
```

提醒：實務大型正式表建立索引時應改用 `CREATE INDEX CONCURRENTLY`（且不可包在 `BEGIN ... COMMIT` 交易區塊內）。

### 練習 3：實作 Keyset 分頁
承接本章 `orders` 列表範例，請寫出查詢「**`status = 'pending'` 的第 2 頁（每頁 3 筆）**」的 Keyset 分頁 SQL，已知第 1 頁最後一筆為 `order_id = 660`、`ordered_at = '2026-11-24 07:00:00+08'`。

**參考解答**

```sql
SELECT order_id, order_no, customer_id, total_amount, ordered_at
FROM public.orders
WHERE status = 'pending'
  AND (ordered_at, order_id) < (TIMESTAMPTZ '2026-11-24 07:00:00+08', 660)
ORDER BY ordered_at DESC, order_id DESC
LIMIT 3;
```

預期會依序取回：
1. `order_id = 80`（`FS-202611-00080`，`2026-11-15 09:20:00+08`，金額 `2640.00`）
2. `order_id = 700`（`FS-202611-00700`，`2026-11-06 07:40:00+08`，金額 `4380.00`）
3. `order_id = 120`（`FS-202610-00120`，`2026-10-28 10:00:00+08`，金額 `2290.00`）

且可直接命中搭配 `DESC` 排序的 `idx_orders_pending_ordered_at` 部分索引。

### 練習 4：在 20 萬筆暫存表觀察執行計畫差異
請參考 `ch04_practice.sql` 第 5 段，建立 20 萬筆 `orders_bench` 暫存表，分別在建立索引前後執行 `EXPLAIN (ANALYZE, BUFFERS)`，比較 `Buffers`（暫存表顯示為 `local hit` / `local read`）、`Rows Removed by Filter` 與 `Execution Time` 的變化，並回答：「為什麼修改類 SQL（如 `UPDATE`）做 `EXPLAIN ANALYZE` 時必須包在 `BEGIN; ... ROLLBACK;`？」

**參考解答**

因為 `EXPLAIN ANALYZE` 為了量測真實耗時與實際影響列數，**會真正執行該 SQL**。若對 `INSERT`、`UPDATE`、`DELETE` 直接下 `EXPLAIN ANALYZE` 且未開交易復原，資料就會被永久修改或刪除！正確做法是：

```sql
BEGIN;
EXPLAIN (ANALYZE, BUFFERS)
DELETE FROM orders_bench WHERE order_id = 12345;
ROLLBACK;
```

（若想避免連 `TRIGGER` 或主鍵序列副作用都被執行，務必同時留意序列 `nextval` 不會隨 `ROLLBACK` 復原。）

---

## 延伸免費資源

- [Use The Index, Luke!](https://use-the-index-luke.com/)（英文原版，最經典的跨資料庫索引設計聖經）
- [Use The Index, Luke! 開源中文翻譯版](https://github.com/passionatefool/USE-THE-INDEX-LUKE)（方便快速掌握 B-Tree、複合索引與分頁）
- [PostgreSQL Wiki：Using EXPLAIN](https://wiki.postgresql.org/wiki/Using_EXPLAIN)（官方社群整理的執行計畫判讀重點）
- [Crunchy Data Postgres Playground](https://www.crunchydata.com/developers/playground)（瀏覽器免安裝實作索引與效能分析單元）
- [PostgreSQL 正體中文使用手冊（PostgreSQL.TW）](https://docs.postgresql.tw/)（查閱「索引」與「使用 EXPLAIN」官方章節）

---

上一章：[第 3 章：PostgreSQL 獨門利器與程式化能力](#/database/postgresql/chapters/03-jsonb-and-plpgsql) | [回總覽](#/database/postgresql/overview) | 下一章：[第 5 章：資料庫管理與日常維運](#/database/postgresql/chapters/05-dba-and-operations)
