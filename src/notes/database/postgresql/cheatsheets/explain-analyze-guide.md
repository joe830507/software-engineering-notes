[回總覽](#/database/postgresql/overview)

# `EXPLAIN ANALYZE` 執行計畫解讀與調校速查表

最佳化慢查詢最忌諱靠感覺猜測。`EXPLAIN ANALYZE` 能直接攤開 PostgreSQL 查詢最佳化器選擇的路徑與真實消耗，幫你精準判斷問題出在「統計資訊過期」、「缺乏合適索引」、「資料量溢寫磁碟」還是「Join 順序錯誤」。

> 延伸參考：[PostgreSQL Wiki：Using EXPLAIN](https://wiki.postgresql.org/wiki/Using_EXPLAIN) ｜ [Use The Index, Luke!](https://use-the-index-luke.com/)（[開源中文翻譯版](https://github.com/passionatefool/USE-THE-INDEX-LUKE)）｜ [PostgreSQL 官方英文文件](https://www.postgresql.org/docs/)

---

## 1. 安全提醒：修改語句務必包在交易內復原

> **警告**：只要加上 `ANALYZE`，PostgreSQL 就**真的會執行該道 SQL**。如果對象是 `INSERT`、`UPDATE`、`DELETE` 或 `MERGE`，資料會直接被改動！正式庫或練習庫進行效能檢測時，一律使用 `BEGIN; ... ROLLBACK;` 包裹。

```sql
BEGIN;

EXPLAIN (ANALYZE, BUFFERS)
UPDATE public.products
SET stock_qty = stock_qty - 1
WHERE product_id = 1;

-- 看完執行計畫後立刻復原，不會留下任何異動
ROLLBACK;
```

---

## 2. 常用 `EXPLAIN` 指令與選項

| 指令寫法 | 是否實際執行 | 用途與說明 |
| :--- | :--- | :--- |
| `EXPLAIN SELECT ...;` | 否 | 僅顯示估計計畫與成本；適合完全不能承擔執行風險或會卡死的大查詢 |
| `EXPLAIN ANALYZE SELECT ...;` | **是** | 實際執行並列出真實耗時（ms）、真實列數與迴圈次數，與估計值並排比對 |
| `EXPLAIN (ANALYZE, BUFFERS) SELECT ...;` | **是** | **實務首選**（**PG 18+** 的 `EXPLAIN ANALYZE` 已預設包含 `BUFFERS`，明寫可兼顧舊版）。額外回報記憶體快取命中、磁碟讀取與暫存檔讀寫頁數 |
| `EXPLAIN (FORMAT JSON) SELECT ...;` | 依是否加 `ANALYZE` | 輸出結構化 JSON，適合程式解析或貼進執行計畫視覺化分析工具 |
| `EXPLAIN (PLAN_ADVICE) SELECT ...;` | 否（可搭 `ANALYZE`） | **PG 19+ 專屬**。需先載入內建模組 `LOAD 'pg_plan_advice';`，輸出對應此計畫的 plan advice 字串，用於計畫穩定與診斷（見第 6 節） |

其他實用布林選項（可自由組合在括號內）：

- `VERBOSE`：輸出每個節點回傳的欄位列表與完整 schema 名稱。
- `COSTS OFF`：隱藏 `cost` 數字（做結構對比或寫教材時更清爽）。
- `SETTINGS`：列出連線中被修改且影響計畫的 GUC 參數（例如 `work_mem`、`random_page_cost`）。
- `WAL`：搭配 `ANALYZE` 使用，顯示寫入語句產生的 WAL records 與位元組量。
- `TIMING OFF`：在計時開銷特別高的環境下關閉逐節點計時，僅保留總執行時間。
- `SUMMARY`：是否顯示結尾的 `Planning Time` 與 `Execution Time`（`ANALYZE` 時預設開啟）。

---

## 3. 關鍵指標解讀表

假設看到以下節點輸出：

```text
Index Scan using idx_orders_customer_ordered on orders  (cost=0.28..12.40 rows=18 width=148) (actual time=0.025..0.091 rows=20 loops=1)
  Index Cond: (customer_id = 1)
  Filter: (status = 'completed'::text)
  Rows Removed by Filter: 3
  Buffers: shared hit=9 read=2
Planning Time: 0.412 ms
Execution Time: 0.148 ms
```

| 指標 | 含義與閱讀重點 |
| :--- | :--- |
| `cost=啟動..總計` | **相對成本單位（非毫秒）**。左值為吐出「第一筆」資料前的成本（啟動成本），右值為吐出「全部」預估資料的成本 |
| `rows`（左：估計／右：實際） | 兩者差距若超過 **10 倍以上**，代表統計資訊可能過期或欄位高度相關，導致最佳化器選錯計畫 |
| `width` | 估計單一列回傳的平均位元組寬度（`SELECT *` 或寬 JSONB 欄位會讓數值暴增，增加記憶體與排序負擔） |
| `actual time=啟動..總計` | **毫秒（ms）**，且表示「**單一次迴圈（per loop）**」的平均耗時，看總消耗必須乘以 `loops` |
| `loops` | 該節點被執行的次數（常見於 Nested Loop 內層）。實際總列數 ≈ `actual rows × loops`，總時間 ≈ `actual time 總計 × loops` |
| `Buffers: shared hit` | 直接在 PostgreSQL Shared Buffers 記憶體命中的資料頁數（預設每頁 **8 KB**） |
| `Buffers: shared read` | 未命中 Shared Buffers，需向作業系統快取或磁碟讀取的頁數（冷快取首次執行會偏高，建議測兩次觀察） |
| `Buffers: shared dirtied` | 這次查詢修改了多少資料頁使其成為髒頁（例如更新 Hint Bits 或 DML 修改） |
| `Buffers: shared written` | 這次查詢被迫自己把髒頁寫出到作業系統的頁數（常暗示記憶體壓力大） |
| `temp read / written` | 因 `work_mem` 不足，排序（Sort）或雜湊（Hash）溢寫到磁碟暫存檔的頁數——看到它通常就是瓶頸警訊 |
| `Planning Time` | 最佳化器產生執行計畫所花的時間；若遠大於 `Execution Time`，應檢查是否分割表過多或 SQL 過度巢狀 |
| `Execution Time` | 執行器完成查詢所花的總時間（含啟動與收尾，不包含結果傳回用戶端的網路延遲） |
| `Rows Removed by Filter` | 讀出來之後才被 `Filter` 丟掉的列數。若此值遠大於最後回傳的 `rows`，代表索引條件不夠精準 |
| `Heap Fetches` | 僅出現在 `Index Only Scan`，代表因為 Visibility Map 未標記該頁 all-visible，被迫回主表確認 MVCC 可見性的次數 |

> **閱讀順序口訣**：先縮排最深、最內層的節點開始往外看；再抓出「`actual time × loops` 最大」與「`Buffers` 讀寫最大」的熱點節點。

---

## 4. 掃描類型對照（Scan Nodes）

| 掃描節點 | 運作方式 | 適合情境 | 常見誤解與注意 |
| :--- | :--- | :--- | :--- |
| `Seq Scan` | 從頭到尾循序讀取整張表（Heap）的所有資料頁 | 小表（如寶島選物 6 筆的 `departments`）、或是查詢會篩出超過約 15–30% 的資料 | **不等於「壞查詢」**。資料表很小或選取率很高時，循序掃描反而比隨機讀索引更快 |
| `Index Scan` | 走 B-Tree 索引找到符合條件的指標（CTID），再逐筆回 Heap 取出資料列 | 高選擇性查詢（少量筆數），或需要順便利用索引順序免除額外 `Sort` | 若查詢結果很多但卻走 `Index Scan`，大量隨機 I/O 會拖垮效能 |
| `Index Only Scan` | 所有查詢需要的欄位都在索引內（含 `INCLUDE` 覆蓋索引），目標是直接讀索引就完成 | 報表統計、只查主鍵或覆蓋欄位的熱點查詢 | 必須搭配 **Visibility Map（VM）** 確認資料頁全員可見（all-visible）；若表剛被大量更新還沒 `VACUUM`，`Heap Fetches` 會飆高，實際退化成回表查詢 |
| `Bitmap Index Scan` + `Bitmap Heap Scan` | 先掃描一個或多個索引建立「資料頁點陣圖（Bitmap）」，再依照磁碟頁順序批次讀取 Heap | 中等選擇性（回傳數百至數萬筆），或同時合併多個獨立索引（`BitmapAnd` / `BitmapOr`） | 若 `work_mem` 不足，點陣圖會從 `exact` 退化成 `lossy`（以整頁為單位再過濾 `Recheck Cond`），增加 CPU 消耗 |
| `TID Scan` | 直接依照實體位址 `ctid`（頁號, 偏移量）定位單一資料列 | 除錯觀察 MVCC 實體位置、系統內部定位或批次清理工具 | `ctid` 會隨 `UPDATE` 或 `VACUUM FULL` 改變，業務程式不可將它當作永久主鍵 |

---

## 5. Join 演算法比較

| 演算法 | 原理簡述 | 最擅長情境 | 效能警訊 |
| :--- | :--- | :--- | :--- |
| `Nested Loop` | 外層每讀一筆資料，就對內層執行一次查找（通常搭配內層索引） | 外層結果集非常小（例如幾十筆以內），且內層連接鍵有高效索引 | 外層估計 1 筆但實際有 10 萬筆時，`loops=100000` 會直接把查詢拖到逾時 |
| `Hash Join` | 把較小的那張表（Build side）放進記憶體建立雜湊表，再掃描另一張表逐筆探測（Probe） | 等值連接（`=`），且兩表資料量中～大型、無現成排序索引 | 出現 `Batches: 2`（以上）與 `temp written`，代表雜湊表塞爆 `work_mem` 溢寫磁碟 |
| `Merge Join` | 兩側輸入先依照連接鍵排序（Sort 或利用 B-Tree 索引順序），再雙指標同步掃描合併 | 大型資料集且兩側剛好已有對應索引順序，或要求結果依連接鍵排序 | 若輸入未預先排序，會多出昂貴的 `Sort` 節點與記憶體／暫存檔消耗 |

---

## 6. PG 19+ 進階：`EXPLAIN (PLAN_ADVICE)` 與 `pg_plan_advice`

**PostgreSQL 19+** 新增了選用內建 contrib 模組 `pg_plan_advice`（無須 `CREATE EXTENSION`，直接以 `LOAD` 或 preload 載入），可用來匯出與約束最佳化器的 Join 順序、Join 方式、掃描方式與平行化決策，搭配伴生模組 `pg_stash_advice` 還能依 `queryid` 持久化套用計畫規則。

```sql
-- 需在 PostgreSQL 19+ 環境執行
LOAD 'pg_plan_advice';

-- 產生執行計畫與對應的 plan advice 字串
EXPLAIN (COSTS OFF, PLAN_ADVICE)
SELECT o.order_id, c.full_name
FROM public.orders AS o
INNER JOIN public.customers AS c ON c.customer_id = o.customer_id
WHERE o.status = 'completed';

-- 需要針對該連線約束特定計畫方向時使用
SET pg_plan_advice.advice = 'JOIN_ORDER(o c) HASH_JOIN(c) SEQ_SCAN(o c) NO_GATHER(o c)';
```

> **原則**：即使在 PG 19+，第一優先永遠是修正統計資訊、索引設計與 SQL 寫法；`pg_plan_advice` 適合用來緊急穩定已經發生迴歸（Plan Regression）的關鍵查詢。

---

## 7. 常見診斷訊號與排查流程圖

### 7.1 訊號對照速查

| 看到的異常訊號 | 最可能原因 | 優先處置動作 |
| :--- | :--- | :--- |
| 估計 `rows` 與 `actual rows` 差距 > 10 倍 | 統計資訊過期、欄位分布高度傾斜或兩欄高度相關 | 執行 `ANALYZE 表格名稱;`；相關欄位考慮建立 `CREATE STATISTICS`（多變量統計）或調高該欄統計目標 |
| `Rows Removed by Filter` 極高 | 索引欄位順序不佳、缺條件欄位，或在欄位上包了函數／轉型 | 建立**複合索引**（等值欄位放前、範圍欄位放後）或**部分索引**（Partial Index）；確認條件符合 SARGable |
| `Index Only Scan` 但 `Heap Fetches` 很高 | 資料頁尚未被標記為 all-visible（Visibility Map 過舊） | 執行 `VACUUM 表格名稱;`，並檢視該表 autovacuum 門檻是否過鬆 |
| `temp read` / `temp written` > 0 或 `Hash Join Batches > 1` | `work_mem` 不足以容納排序或雜湊表 | 在單一連線測試 `SET LOCAL work_mem = '64MB';` 驗證改善幅度；同時檢查是否能透過索引免除 Sort 或縮減欄位寬度 |
| `actual time` 小但 `loops` 達數萬次 | Nested Loop 外層估計錯誤或缺乏批次 Join 機會 | 檢查外層估計誤差（`ANALYZE`），確認內層連接鍵有索引，避免相關子查詢逐列重複掃描 |
| `shared read` 很高、`shared hit` 很低 | 首次冷快取讀取，或整體工作集大於 Shared Buffers | 重複執行一次比較熱快取結果；若仍高，思考縮小查詢範圍（如 Keyset 分頁、日期分區裁剪） |

### 7.2 系統化排查流程圖

```mermaid
flowchart TD
    A["執行 EXPLAIN (ANALYZE, BUFFERS)"] --> B{"估計 rows 與實際 rows 差超過 10 倍?"}
    B -- 是 --> B1["執行 ANALYZE 更新統計資訊"]
    B1 --> B2["若仍失準：檢查欄位關聯並建立 CREATE STATISTICS"]
    B2 --> A
    B -- 否 --> C{"出現 temp written 或 Hash Batches > 1?"}
    C -- 是 --> C1["精簡回傳欄位與排序資料量，或測試調高 work_mem"]
    C1 --> A
    C -- 否 --> D{"有大量 Rows Removed by Filter?"}
    D -- 是 --> D1["檢查 SARGable 寫法（勿對欄位包函數）"]
    D1 --> D2["評估複合索引順序或 Partial Index"]
    D2 --> A
    D -- 否 --> E{"Index Only Scan 的 Heap Fetches 偏高?"}
    E -- 是 --> E1["執行 VACUUM 更新 Visibility Map"]
    E1 --> A
    E -- 否 --> F{"Nested Loop 內層 loops 過高?"}
    F -- 是 --> F1["確認外層條件與內層連接鍵索引"]
    F1 --> F2["若屬計畫迴歸且為 PG 19+：評估 pg_plan_advice"]
    F -- 否 --> G["檢視 Buffers 總頁數與執行時間是否達標"]
```

---

## 8. 寶島選物實戰診斷範例

```sql
-- 範例 1：觀察建立二級索引前，篩選特定會員已完成訂單的執行計畫
EXPLAIN (ANALYZE, BUFFERS)
SELECT order_id, order_no, total_amount, ordered_at
FROM public.orders
WHERE customer_id = 1
  AND status = 'completed'
  AND ordered_at >= TIMESTAMPTZ '2026-01-01 00:00:00+08'
  AND ordered_at <  TIMESTAMPTZ '2027-01-01 00:00:00+08'
ORDER BY ordered_at DESC;

-- 範例 2：觀察 JSONB 條件查詢（建立 GIN 索引前後對照 Buffers 與耗時）
EXPLAIN (ANALYZE, BUFFERS)
SELECT event_id, event_type, occurred_at
FROM public.event_logs
WHERE payload @> '{"gateway": "ecpay"}'::JSONB;
```
