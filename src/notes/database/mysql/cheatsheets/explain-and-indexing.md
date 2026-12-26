# 索引設計原則與 `EXPLAIN` 判讀速查表

> **適用版本**：MySQL 8.4 LTS / MySQL 9.7 LTS（預設儲存引擎 InnoDB）  
> **實測狀態**：主要結論（鍵集分頁、`EXPLAIN ANALYZE` 支援範圍、Hypergraph 限制）已於 2026-12-26 以官方映像檔 `mysql:8.4`（8.4.13）與 `mysql:9.7`（9.7.4）驗證；標註「`示意輸出（尚未經本機 MySQL 實測）`」的輸出僅供理解格式。

## 快速導覽

| 類別 | 對應連結 |
| --- | --- |
| 學習總覽 | [總覽 README](#/database/mysql/overview) |
| 對應章節 | [第 4 章 索引原理與查詢效能調校](#/database/mysql/chapters/04-indexing-and-performance)｜[第 5 章 InnoDB、交易與鎖機制](#/database/mysql/chapters/05-innodb-transactions-and-locks) |
| 對應實作 | [Lab 04 索引與效能](#/database/mysql/labs/04-indexing-and-performance)｜[Labs 索引](#/database/mysql/labs/overview) |
| 同層速查手冊 | [SQL 語法速查](#/database/mysql/cheatsheets/sql-syntax)｜[版本演進與避坑速查](#/database/mysql/cheatsheets/mysql-pitfalls) |

---

## 1. B+ Tree 結構與索引設計檢核清單

InnoDB 採用 **B+ Tree** 儲存索引，所有資料列都按順序存放在葉節點（Leaf Node），且相鄰葉節點透過雙向鏈結串連，因此同時擅長等值查詢與範圍掃描（搜尋複雜度由 `O(n)` 降至 `O(log n)`）。

```mermaid
flowchart TD
  PK["主鍵叢集索引 (Clustered Index): 葉節點存放完整資料列"]
  SK["二級索引 (Secondary Index): 葉節點存放索引鍵 + 主鍵值"]
  SK -->|"若查詢欄位不在該索引中"| Lookup["回表 (Table Lookup): 再查一次叢集索引"]
  SK -->|"若 SELECT 欄位全在該索引內"| Cover["覆蓋索引 (Covering Index): 免回表，Extra 顯示 Using index"]
```

### 索引設計檢核清單

| 檢核項目 | 建議做法 | 原因／風險 |
| --- | --- | --- |
| 主鍵設計 | 簡短、遞增（如 `BIGINT UNSIGNED AUTO_INCREMENT`） | 隨機鍵（如 UUIDv4）會造成分頁分裂（Page Split）；過長主鍵會撐大所有二級索引 |
| 複合索引欄位順序 | 遵守**最左前綴原則（Leftmost Prefix Rule）**，等值查詢欄位放前面、範圍查詢放後面 | `(a, b, c)` 可加速 `a`、`a+b`、`a+b+c`；範圍條件後的欄位無法繼續用來精準定位 |
| 選擇性（Selectivity） | 優先索引高區分度欄位（如 `email`、`order_no`） | 性別／布林等低區分度欄位單獨建索引通常效益低，最佳化器常改走全表掃描 |
| 覆蓋索引 | 讓高頻查詢的 `SELECT`、`WHERE`、`ORDER BY` 欄位都能由同一個索引滿足 | 免回表，大幅減少隨機磁碟 I/O |
| 前綴索引 | 對長 `VARCHAR` / `TEXT` 可視需求建 `INDEX idx_prefix (url(32))` | 省空間，但無法用於覆蓋索引與 `ORDER BY` |
| 外鍵欄位 | 外鍵對應欄位務必有索引（InnoDB 通常會自動建立） | 避免刪除／更新父表資料列時鎖住子表大範圍掃描 |
| 索引數量節制 | 只為真實高頻查詢建立，定期檢視冗餘與未使用索引 | 每次 `INSERT`/`UPDATE`/`DELETE` 都須同步維護 B+ Tree，索引越多寫入越慢 |

### 複合索引 `idx_abc (a, b, c)` 命中判斷矩陣

| 查詢條件（`WHERE`） | 可利用到的索引前綴 | 說明 |
| --- | --- | --- |
| `a = 1` | `a` | 完全命中 |
| `a = 1 AND b = 2` | `a, b` | 完全命中 |
| `a = 1 AND b = 2 AND c = 3` | `a, b, c` | 完全命中 |
| `b = 2 AND c = 3` | **無** | 違反最左前綴（缺 `a`）；少數情況最佳化器可能評估 Index Skip Scan |
| `a = 1 AND c = 3` | `a` | 僅 `a` 參與定位，`c` 在索引過濾（ICP）或回表後篩選 |
| `a = 1 AND b > 10 AND c = 3` | `a, b` | `b` 為範圍條件，其後的 `c` 無法再用於 B+ Tree 等值定位 |
| `c = 3 AND b = 2 AND a = 1` | `a, b, c` | 最佳化器會自動重排 `AND` 條件順序 |

---

## 2. 常見索引失效速查表

| 失效情境 | ❌ 容易失效寫法 | ✅ 建議修正寫法 | 原因說明 |
| --- | --- | --- | --- |
| 欄位套用函式 | `WHERE YEAR(created_at) = 2026` | `WHERE created_at >= '2026-01-01' AND created_at < '2027-01-01'` | 索引存的是原始值，套函式後無法查 B+ Tree |
| 欄位做算術運算 | `WHERE price * 1.05 > 1000` | `WHERE price > 1000 / 1.05` | 同上，把運算移到常數端 |
| 隱式型態轉換 | `WHERE phone = 0912345678`（`phone` 為 `VARCHAR`） | `WHERE phone = '0912345678'` | MySQL 會將字串欄逐列轉浮點數比對，直接讓索引失效 |
| 字元集／定序混比 | `utf8mb4` 表關聯 `utf8mb3` 或不同 collation 表 | 統一資料庫與欄位為 `utf8mb4` / `utf8mb4_0900_ai_ci` | 隱式轉碼導致無法使用被轉碼端索引 |
| `LIKE` 前綴萬用字元 | `WHERE name LIKE '%鍵盤%'` | `WHERE name LIKE '鍵盤%'`；全文檢索改用 `FULLTEXT` 或外部搜尋引擎 | B+ Tree 只能依左側字元排序搜尋 |
| `OR` 含無索引欄位 | `WHERE indexed_col = 1 OR unindexed_col = 2` | 為兩欄皆補索引，或依語意改寫為 `UNION` / `UNION ALL` | 一端須全表掃描時，整體常退化為 `ALL` |
| 違反最左前綴 | `WHERE b = 2`（僅有 `(a, b)` 索引） | 調整查詢帶上 `a`，或視查詢頻率另建 `(b)` 索引 | 無法從樹根開始二分搜尋 |
| 範圍條件後的欄位 | `WHERE a = 1 AND b > 5 AND c = 9`（索引 `(a, b, c)`） | 依查詢分布把等值欄位排前：建 `(a, c, b)` | 範圍查詢後第三欄無法保持全域有序 |
| 負向條件／低選擇性 | `WHERE status != 'deleted'`、`NOT IN`、`IS NOT NULL` | 若目標資料佔比極高，屬正常成本選擇；佔比小則改正向 `IN (...)` | 最佳化器認為走索引加回表成本高於全表掃描時會主動放棄索引 |
| 欄位與欄位直接比較 | `WHERE updated_at > created_at` | 若高頻查詢，可新增產生欄位（Generated Column）存差值並建索引 | 無法在單一索引鍵範圍內定位 |

---

## 3. `EXPLAIN` 傳統輸出 12 欄位速查

> **9.7 使用者**：未指定格式時預設輸出樹狀格式，請先執行 `SET SESSION explain_format = 'TRADITIONAL';` 才會看到下表欄位。

```sql
EXPLAIN
SELECT id, order_no, amount
FROM orders
WHERE user_id = 42 AND status = 'paid'
ORDER BY created_at DESC
LIMIT 20;
```

`示意輸出（尚未經本機 MySQL 實測）`：

| id | select_type | table | partitions | type | possible_keys | key | key_len | ref | rows | filtered | Extra |
| :---: | --- | --- | --- | --- | --- | --- | :---: | --- | :---: | :---: | --- |
| 1 | SIMPLE | orders | NULL | ref | idx_user_status_created | idx_user_status_created | 90 | const,const | 15 | 100.00 | Backward index scan |

### 12 欄位判讀表

| 欄位 | 意義與判讀重點 |
| --- | --- |
| `id` | 查詢執行序號；`id` 相同由上而下、`id` 不同則**越大越先執行** |
| `select_type` | 查詢類型：`SIMPLE`（無子查詢/UNION）、`PRIMARY`（最外層）、`SUBQUERY`、`DERIVED`（衍生表）、`UNION` |
| `table` | 正在存取的資料表（或別名、`<derivedN>`） |
| `partitions` | 命中的分割區；未分割時為 `NULL` |
| `type` | **核心指標之一**：存取類型，等級見下節（最怕看到 `ALL`） |
| `possible_keys` | 最佳化器評估「可能」使用的索引候選清單 |
| `key` | 實際選用的索引名稱；`NULL` 代表未走索引 |
| `key_len` | 實際用上的索引位元組長度（判斷複合索引到底用到第幾欄） |
| `ref` | 與索引比較的對象（如 `const`、欄位名、或 `func`） |
| `rows` | 最佳化器**估算**須掃描的資料列數（統計值，非精準實際列數） |
| `filtered` | 估算符合條件並留存至下一階段的比例（百分比） |
| `Extra` | **核心指標之一**：額外執行資訊，見第 5 節 |

### `key_len` 速算小抄（`utf8mb4`）

| 欄位型態 | 基礎 bytes | 允許 `NULL` | `VARCHAR` 長度標記 |
| --- | :---: | :---: | :---: |
| `TINYINT` / `INT` / `BIGINT` | 1 / 4 / 8 | +1 | — |
| `DATE` / `DATETIME(0)` / `TIMESTAMP(0)` | 3 / 5 / 4 | +1 | — |
| `CHAR(n)`（`utf8mb4`） | `4 × n` | +1 | — |
| `VARCHAR(n)`（`utf8mb4`） | `4 × n` | +1 | +2 |

> 例：`user_id BIGINT UNSIGNED NOT NULL`（8）+ `status VARCHAR(20) NOT NULL`（`20×4+2 = 82`）= `key_len: 90`，代表複合索引兩個等值欄位皆已命中。

---

## 4. `type` 存取類型完整等級表（由快到慢）

| 順序 | `type` | 觸發條件 | 掃描規模（定性） | 判讀建議 |
| :---: | --- | --- | --- | --- |
| 1 | `system` | 系統表或資料表僅有 1 筆資料列 | 常數級 `O(1)` | 最佳（實務少見） |
| 2 | `const` | 透過主鍵或唯一鍵等值查單筆（最多回傳 1 列） | 常數級 `O(1)` | 最佳 |
| 3 | `eq_ref` | 多表 `JOIN` 時，被關聯表使用主鍵或非空唯一鍵等值比對 | 每驅動列 `O(log n)` 精準 1 列 | 優良 |
| 4 | `ref` | 使用非唯一二級索引等值查詢（或複合索引前綴等值） | 依重複度決定 | 良好，留意重複列數 `rows` |
| 5 | `fulltext` | 使用 `FULLTEXT` 全文索引 | 倒排索引 | 全文搜尋情境正常 |
| 6 | `ref_or_null` | 類似 `ref`，外加 `OR col IS NULL` | 依重複度決定 | 可接受，留意 `NULL` 筆數 |
| 7 | `index_merge` | 同時合併多個索引（交集／聯集） | 多索引掃描後合併 | 尚可；高頻查詢常可改建複合索引更佳 |
| 8 | `unique_subquery` | 特定 `IN` 子查詢回傳主鍵／唯一鍵（替代 `eq_ref`） | `O(log n)` | 良好 |
| 9 | `index_subquery` | 類似上者，但使用非唯一索引 | 依重複度決定 | 尚可 |
| 10 | `range` | 索引範圍掃描（`>`, `<`, `BETWEEN`, `IN`, `LIKE 'abc%'`） | 依區間大小決定 | 良好；注意範圍不可過寬 |
| 11 | `index` | 掃描**整棵索引樹**（常見於覆蓋索引但缺 `WHERE` 條件） | 全索引掃描 `O(n)` | 須留意，比 `ALL` 略輕但仍掃全量 |
| 12 | `ALL` | **全表掃描（Full Table Scan）** | 全表 `O(n)` | **警訊**：大表必須排查補索引或改寫 SQL（極小表除外） |

---

## 5. `Extra` 常見關鍵訊號判讀表

| 訊號 | 燈號 | 意義與處置方向 |
| --- | :---: | --- |
| `Using index` | 良好 | **覆蓋索引**生效，免回表直接從二級索引取回資料 |
| `Using index condition` | 良好 | **索引條件下推（ICP）**，在儲存引擎層先篩選減少回表次數 |
| `Select tables optimized away` | 良好 | 直接從索引端點／統計資訊取值（如無 `WHERE` 的 `MIN`/`MAX`） |
| `Using index for group-by` | 良好 | 鬆散索引掃描，免額外掃描全組即可完成 `GROUP BY`/`DISTINCT` |
| `Using index for skip scan` | 良好 | 跳過前綴低基數欄位使用複合索引後段（MySQL 8.0+） |
| `Backward index scan` | 良好 | 反向掃描索引配合 `ORDER BY ... DESC`，免額外排序 |
| `Using where` | 中性 | Server 層對取出資料列執行額外條件過濾；若搭配 `type=ALL` 則屬警訊 |
| `Using intersect/union(...)` | 中性 | 多索引合併結果；高頻情境可評估改建複合索引 |
| `Using filesort` | **警訊** | 無法直接依索引順序輸出，必須額外排序（不一定寫磁碟，但耗 CPU/記憶體） |
| `Using temporary` | **警訊** | 必須建立暫存表（常見於 `GROUP BY`、`DISTINCT`、`UNION` 未對齊索引） |
| `Using join buffer (hash join)` | **警訊** | 關聯欄位缺索引，退化為 Hash Join 緩衝掃描；檢查 `JOIN ON` 欄位索引與型態 |
| `Range checked for each record` | **警訊** | 無法為內表選出固定索引，須對每筆外表列重新評估，極慢 |
| `Impossible WHERE` | 提示 | 條件恆假（如 `1 = 0` 或違反欄位限制），不會讀取資料表 |

---

## 6. `EXPLAIN` 進階格式與 `EXPLAIN ANALYZE`

| 指令 | 輸出內容 | 是否實際執行查詢 | 適用時機 |
| --- | --- | :---: | --- |
| `EXPLAIN FORMAT=TRADITIONAL <sql>` | 傳統 12 欄位表格 | 否（僅估算） | 快速掃視 `type`、`key`、`Extra`（Hypergraph 不支援） |
| `EXPLAIN <sql>` | 依 `explain_format`：8.4 預設傳統表格，**9.7 預設樹狀** | 否（僅估算） | 想固定看表格可先 `SET SESSION explain_format = 'TRADITIONAL';` |
| `EXPLAIN FORMAT=TREE <sql>` | 樹狀迭代器執行步驟與估算成本 | 否（僅估算） | 看清執行先後順序；MySQL 9.7 Hypergraph 預設建議格式 |
| `EXPLAIN FORMAT=JSON <sql>` | 完整 JSON（含 `cost_info` 與最佳化細節） | 否（僅估算） | 工具視覺化與深入比較成本 |
| `EXPLAIN ANALYZE <sql>` | 樹狀計畫＋**實際執行時間與實際列數** | **會實際執行！** | 精準抓出估算列數與實際嚴重失真的步驟 |

> [!CAUTION]
> **`EXPLAIN ANALYZE` 會實際執行整條 SQL！**  
> 不可對正式環境未知成本的長查詢隨意執行。支援範圍為 `SELECT`、`TABLE` 與**多表** `UPDATE` / `DELETE`；單表 `UPDATE` / `DELETE` 只會得到 `<not executable by iterator executor>`。分析寫入語句時，**務必在測試環境並包覆於 `START TRANSACTION; ... ROLLBACK;` 中**，避免誤改真實資料。

`EXPLAIN FORMAT=TREE` 結構示意（非本機實測數據）：

```text
-- 示意輸出（尚未經本機 MySQL 實測）；數值僅為格式佔位符，非實測效能數據
-> Limit: 20 row(s)  (cost=<est> rows=<est>)
    -> Index lookup on orders using idx_user_status_created (user_id=42, status='paid') (reverse)  (cost=<est> rows=<est>)
```

---

## 7. 深分頁最佳化範本（游標分頁 vs 延遲關聯）

傳統 `LIMIT 100000, 20` 的問題在於 MySQL 必須先找出前 **100,020** 筆（且可能大量回表讀取完整欄位），最後才丟棄前 100,000 筆。

### 範本 A：游標分頁（Keyset / Seek Pagination）— 首選

```sql
-- ✅ 單一遞增鍵（穩定且直接跳定位，免掃描跳過舊列）
SELECT id, order_no, amount, created_at
FROM orders
WHERE id > 100000           -- 帶入上一頁最後一筆的 id
ORDER BY id ASC
LIMIT 20;

-- ✅ 非唯一欄位排序（必須搭配主鍵破同分，避免漏列或重複）
-- 建議複合索引：idx_created_id (created_at, id)
SELECT id, order_no, amount, created_at
FROM orders
WHERE created_at <= '2026-12-20 12:00:00'
  AND (created_at < '2026-12-20 12:00:00' OR id < 100000)
ORDER BY created_at DESC, id DESC
LIMIT 20;

-- ❌ 不建議：結果相同，但 MySQL 不會用列建構子的大小比較做索引範圍定位，會從索引尾端逐筆過濾
-- WHERE (created_at, id) < ('2026-12-20 12:00:00', 100000)
```

### 範本 B：延遲關聯（Deferred Join）— 仍須保留跳頁碼時

```sql
-- ✅ 先靠覆蓋索引只撈主鍵（免大量回表），確定 20 筆後再 JOIN 取完整欄位
-- 前提：需有複合索引 idx_status_created_id (status, created_at, id)，子查詢才能只讀索引且免排序
SELECT o.id, o.order_no, o.amount, o.memo, o.created_at
FROM orders AS o
JOIN (
  SELECT id
  FROM orders
  WHERE status = 'paid'
  ORDER BY created_at DESC, id DESC
  LIMIT 100000, 20
) AS page ON page.id = o.id
ORDER BY o.created_at DESC, o.id DESC;
```

| 方案 | 支援「直接跳第 N 頁」 | 深分頁效能趨勢 | 實務適用場景 |
| --- | :---: | --- | --- |
| 傳統 `LIMIT offset, size` | 是 | 隨 offset 線性變慢 `O(offset)` | 後台小資料集（前幾頁） |
| 延遲關聯（Deferred Join） | 是 | 減少無謂回表，仍須掃過索引 offset | 無法取消頁碼的報表／管理後台 |
| 游標分頁（Keyset） | 否（僅上下頁／無限捲動） | 穩定維持 `O(log n + size)` | 動態牆、API 列表、批次匯出 |

---

## 8. Slow Query Log（慢查詢日誌）參數速查

| 系統變數 | 說明與建議方向 |
| --- | --- |
| `slow_query_log` | `ON` 開啟／`OFF` 關閉（建議線上常駐開啟） |
| `long_query_time` | 超過幾秒視為慢查詢（支援小數，如 `0.5` 或 `1`；預設 `10` 通常過寬） |
| `slow_query_log_file` | 輸出檔案路徑（`log_output = 'FILE'` 時生效） |
| `log_output` | `'FILE'`（預設）、`'TABLE'`（寫入 `mysql.slow_log`）或 `'FILE,TABLE'` |
| `log_queries_not_using_indexes` | `ON` 會記錄所有未走索引的查詢（開發／壓測很好用，線上須搭配節流） |
| `log_throttle_queries_not_using_indexes` | 每分鐘最多記錄幾條未使用索引的同類查詢，防止日誌灌爆磁碟 |
| `min_examined_row_limit` | 至少檢查多少列才寫入慢日誌，排除極小表誤報 |

```sql
-- 檢視目前設定（尚未經本機 MySQL 實測）
SHOW VARIABLES LIKE 'slow_query%';
SHOW VARIABLES LIKE 'long_query_time';

-- 快速查出未使用的索引（重啟後統計會歸零，須先跑滿一個業務週期再判斷）
SELECT *
FROM sys.schema_unused_indexes
WHERE object_schema = 'app_db';
```

命令列彙整工具速查：

```bash
# 依總耗時排序取前 10 類慢查詢樣板
# 預設檔名為 <主機名>-slow.log；官方 Docker 映像檔不含此工具，請先 docker cp 取出日誌
mysqldumpslow -s t -t 10 ./mysql-slow.log
```

```sql
-- 免安裝工具的替代做法：直接彙整最耗時的 SQL 樣板
SELECT query, exec_count, total_latency, rows_examined
FROM sys.statement_analysis
LIMIT 10;
```

---

## 9. MySQL 9.7 LTS Hypergraph Optimizer 選項速查

MySQL 9.7.0 LTS 社群版起，**超圖最佳化器（Hypergraph Optimizer）**正式進入全面可用（GA），作為傳統 Join 最佳化器之外的新世代成本最佳化引擎，但預設仍為 **`off`**（採明確 opt-in 啟用）。

```sql
-- ① 單一工作階段啟用（建議先在測試連線比較執行計畫）
SET optimizer_switch = 'hypergraph_optimizer=on';
-- 關閉切回傳統最佳化器
SET optimizer_switch = 'hypergraph_optimizer=off';

-- ② 單條查詢提示（Hint）切換
SELECT /*+ SET_VAR(optimizer_switch='hypergraph_optimizer=on') */ *
FROM orders AS o
JOIN users AS u ON u.id = o.user_id
WHERE o.status = 'paid';

-- ③ 全域／持久化啟用（正式環境須經完整驗證）
-- SET GLOBAL optimizer_switch = 'hypergraph_optimizer=on';
-- SET PERSIST optimizer_switch = 'hypergraph_optimizer=on';

-- ④ 控制 JSON 執行計畫版本（2 對應樹狀存取路徑結構；8.4 預設 1，9.7 預設 2）
SELECT @@explain_json_format_version;
```

> **重要限制**：啟用 `hypergraph_optimizer=on` 時，傳統表格格式的 `EXPLAIN`（`FORMAT=TRADITIONAL`）**不支援**，會回傳 `ERROR 3999 (42000): The hypergraph optimizer does not yet support 'EXPLAIN with TRADITIONAL format'.`（MySQL 9.7.4 實測）。請改用 `EXPLAIN FORMAT=TREE`、`EXPLAIN FORMAT=JSON` 或 `EXPLAIN ANALYZE`。

---

## 10. 延伸閱讀與外部參考

- [Use The Index, Luke!](https://use-the-index-luke.com/) — B+ Tree 索引設計與反模式必讀經典
- [MySQL 官方 Reference Manual](https://dev.mysql.com/doc/) — Chapter 10 Optimization 與 Hypergraph Optimizer 官方說明
