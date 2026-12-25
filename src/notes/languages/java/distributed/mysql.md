# MySQL 調優與擴展

> 主要整理自《億級流量 Java 高並發與網路編程實戰》，語法更新為 MySQL 8.x。跨資料庫通用的索引與執行計畫方法見[效能最佳化](#/database/performance/overview)。

## 索引與 `EXPLAIN`

### InnoDB 索引結構與回表

- **聚簇索引（Clustered Index，主鍵 B+Tree）**：葉節點直接存放整筆資料列（因此主鍵建議使用**單調遞增且短小的整數**，如自增 BIGINT 或 Snowflake/UUIDv7，減少頁分裂）。
- **輔助索引（Secondary Index）**：葉節點存放「索引鍵 + 主鍵值」。查詢非索引欄位時需拿主鍵再查一次主鍵樹，稱為**回表**；若查詢的所有欄位都已包含在輔助索引中（`EXPLAIN` 的 `Extra` 出現 **`Using index`**），就形成**覆蓋索引（Covering Index）**，省去回表效能極佳！

### `EXPLAIN` 核心欄位

| 欄位 | 關鍵解讀重點 |
| --- | --- |
| `type` | 存取效能由好到壞：**`system` > `const` > `eq_ref` > `ref` > `range` > `index` > `ALL`（全表掃描，亮紅燈！）**，線上查詢應至少達到 `range` 或 `ref` |
| `possible_keys` / `key` | 可能用到的索引 vs MySQL 優化器**實際選用的索引**（若為 `NULL` 表示沒走索引） |
| `key_len` | 實際使用的索引位元組長度（可判斷複合索引到底命中了前幾個欄位） |
| `rows` | 預估需掃描的資料列數（越小越好） |
| `Extra` | ⭐ `Using index`（覆蓋索引，極佳）；⚠️ `Using filesort`（無法用索引排序，需外部排序）；⚠️ `Using temporary`（建立臨時表，常出現在 `GROUP BY`/`ORDER BY` 未建好索引） |

### 索引失效 6 大陷阱

1. **對索引欄位做計算或套用函式**：`WHERE YEAR(created_at) = 2026` → 改寫為範圍查詢 `WHERE created_at >= '2026-01-01' AND created_at < '2027-01-01'`。
2. **隱式型別轉換**：`varchar` 欄位（如手機號）沒加引號寫 `WHERE phone = 0912345678`。
3. **前置萬用字元模糊查詢**：`LIKE '%keyword'` 無法使用 B+Tree（僅 `LIKE 'keyword%'` 可走索引；全文檢索請用 Elasticsearch / OpenSearch）。
4. **違反複合索引「最左前綴原則」**：建立 `(a, b, c)` 卻只查 `WHERE b = ?`（跳過 `a`），或 `a` 用範圍查詢 `>` 後導致 `b` 索引失效。
5. **不當使用 `OR`**：`OR` 兩側有一邊沒有索引會退化為全表掃描。
6. **高重複度欄位**：像 `gender`（只有 2 種值）或返回超過表 20%～30% 資料時，優化器可能主動放棄索引改走全表掃描。

### InnoDB 鎖與 MVCC

InnoDB 透過 Undo Log + ReadView 實現 **MVCC（多版本併發控制）** 讓普通 `SELECT` 讀不加鎖（快照讀）；修改與 `SELECT ... FOR UPDATE` 則使用**記錄鎖（Record Lock）**、**間隙鎖**（Gap Lock）與**臨鍵鎖**（Next-Key Lock）防止併發幻讀（注意：條件若沒走索引，InnoDB 會把掃描過的每一列與間隙都鎖住，**效果近似鎖整張表**；但這不是「鎖升級」，InnoDB 並沒有把行鎖升級為表鎖的機制）。

## 慢查詢排查實戰

> 本節案例整理自《億級流量》第 14 章，語法已更新為 MySQL 8.x。下列結果都在 **MySQL 8.4.13** 實測（`book` 表 20,000 筆）；`EXPLAIN` 會隨版本與資料分布改變，請以自己的環境為準。

### 排查流程

1. **找出慢 SQL**

```sql
SET GLOBAL slow_query_log = ON;
SET GLOBAL long_query_time = 1;                  -- 秒；只對之後建立的新連線生效
SET GLOBAL log_queries_not_using_indexes = ON;   -- 排查期間開啟，平時關閉以免日誌暴增

-- 不必開日誌，直接看累計耗時最高的語句
SELECT query, exec_count, avg_latency, rows_examined_avg
FROM sys.statement_analysis                      -- 這個檢視本身已依總耗時由高到低排序
LIMIT 10;                                        -- 不要再加 ORDER BY total_latency，見下方說明
```

```bash
mysqldumpslow -s t -t 10 slow.log     # -s 排序（t 時間、c 次數、r 回傳列數），-t 取前幾名
```

> ⚠️ `sys.statement_analysis` 的 `total_latency` 是格式化過的**文字**（如 `3.63 s`、`85.51 us`）。加上 `ORDER BY total_latency DESC` 會變成比較字串，實測排第一的是只花 85 微秒的查詢。需要自行排序時，改用原始數值的 `sys.x$statement_analysis`。

> 官方 MySQL 容器映像內沒有 `mysqldumpslow`，要把日誌複製出來分析，或直接使用上面的 `sys` 檢視。

2. **看執行計畫**：`EXPLAIN` 是預估值；`EXPLAIN ANALYZE`（8.0.18+）會**真的執行**並顯示每一步的實際時間與列數。不要對更新語句或極慢的查詢隨意使用。
3. **比較估計與實際的列數**：差距很大時，先執行 `ANALYZE TABLE` 更新統計資訊。
4. **調整索引或改寫 SQL**，再回到第 2 步確認。

> 書中使用的 `SHOW PROFILES` 已被官方棄用，請改用 `EXPLAIN ANALYZE` 與 `performance_schema`。

### 案例：一個索引的三次演進

```sql
SELECT bid FROM book
WHERE typeid IN (2, 3) AND authorid = 1
ORDER BY typeid DESC;
```

| 階段 | 索引 | 結果 | 原因 |
| --- | --- | --- | --- |
| 0 | 無 | `type=ALL` + `Using filesort` | 全表掃描再排序 |
| 1 | `(bid, typeid, authorid)` | `type=index` + `Using filesort` | 最左欄位 `bid` 不在條件中，只能掃完整棵索引 |
| 2 | `(typeid, authorid, bid)` | `type=range`，filesort 消失 | 符合最左前綴；索引已按 `typeid` 排序，且包含查詢的所有欄位 |
| 3 | `(authorid, typeid, bid)` | `type=range` | **等值條件放前面、範圍條件放後面** |

> **與書中不同**：書中第 3 階段是 `ref`，MySQL 8.4 實測是 `range`，而且對這句 SQL 來說，階段 2 與 3 的掃描列數相同。因為 `IN (2, 3)` 會被拆成兩個等值區間，兩種順序都能精準定位。

欄位順序真正拉開差距的是**連續範圍**。同樣 20,000 筆，查詢 `typeid > 500 AND authorid = 1`（`EXPLAIN ANALYZE` 實測）：

| 索引 | `key_len` | 實際掃描列數 | 符合列數 |
| --- | :---: | :---: | :---: |
| `(typeid, authorid)` 範圍在前 | 4（只用到 1 欄） | **10,016** | 45 |
| `(authorid, typeid)` 等值在前 | 8（兩欄都用到） | **45** | 45 |

複合索引的欄位順序口訣：**等值 → 排序 / 範圍 → 只為覆蓋而加的欄位**。

調整索引前後，記得刪除不再需要的舊索引。每多一個索引，寫入都要多維護一棵 B+Tree。

### `EXPLAIN` 判讀補充

- **`key_len` 判斷複合索引用了幾欄**：`utf8mb4` 的 `CHAR(20) NOT NULL` 占 80 bytes；`VARCHAR` 多 2 bytes 記錄長度；欄位允許 `NULL` 再多 1 byte。若 `(a, b)` 各為 80 而 `key_len=80`，表示只用到 `a`。
- **`Using where` 不等於回表**：書中把兩者畫上等號並不精確。它只表示儲存引擎傳回資料後，伺服器層還要再過濾；與 `Using index` 同時出現時就沒有回表。
- **`Using index condition`**：索引條件下推（ICP），在索引層就先過濾，減少回表次數，是好現象。
- **`Using filesort`** 常見成因：`WHERE` 與 `ORDER BY` 的欄位合起來沒有依照索引順序，例如索引是 `(a, b, c)`，查詢卻是 `WHERE a = ? ORDER BY c`（跳過 `b`）。

### 關聯查詢

- 在**被驅動表**的關聯欄位建索引。`LEFT JOIN` 的左表必定是驅動表，所以索引加在右表。
- 以小結果集驅動大表。`INNER JOIN` 的順序由優化器決定，不必手動調整 SQL 順序。
- 兩邊關聯欄位的**型別、字元集、排序規則必須相同**，否則會發生隱式轉換，索引失效。
- 書中「主查詢資料多用 `IN`、子查詢資料多用 `EXISTS`」是舊版的經驗法則。MySQL 8.0.16 起兩者通常都能改寫為 semi-join，請以 `EXPLAIN` 為準。

### 深分頁

```sql
-- ❌ 掃描 1,000,020 列，丟掉前 1,000,000 列
SELECT * FROM orders ORDER BY id LIMIT 1000000, 20;

-- ✅ 游標分頁：記住上一頁最後的 id
SELECT * FROM orders WHERE id > ? ORDER BY id LIMIT 20;
```

110 萬筆資料實測：前者 **216 ms**，後者 **0.05 ms**。游標分頁的代價是不能直接跳到第 N 頁。

### 鎖等待與死結

```sql
SELECT * FROM sys.innodb_lock_waits;      -- 誰在等誰
SHOW ENGINE INNODB STATUS;                -- LATEST DETECTED DEADLOCK 區段
SHOW STATUS LIKE 'innodb_row_lock%';      -- 累計等待次數與時間
```

InnoDB 偵測到死結時會自動回滾其中一個交易，應用程式要**捕捉並重試**（Spring 會轉換為 `PessimisticLockingFailureException` 的子類別，捕捉這個上層型別即可；實測得到的是 `CannotAcquireLockException`）。預防方式：所有交易以相同順序更新資料列、縮短交易、讓條件都走索引以減少鎖定範圍。

## 主從複製、讀寫分離與分庫分表

> 主從複製已用兩個 MySQL 8.4 容器實測；讀寫分離與分庫分表為觀念整理。

### 主從複製（GTID，MySQL 8.0.23+ 語法）

原理：主庫把變更寫入 **binlog** → 從庫的 I/O 執行緒抓回並寫入 **relay log** → 從庫的 SQL 執行緒重放。

```ini
# 主庫 my.cnf
server-id                = 1
log_bin                  = mysql-bin
gtid_mode                = ON
enforce_gtid_consistency = ON
# 從庫：server-id 必須不同，並加上 super_read_only = ON 防止誤寫
```

```sql
-- 主庫
CREATE USER 'repl'@'10.0.%' IDENTIFIED BY '<密碼>';
GRANT REPLICATION SLAVE ON *.* TO 'repl'@'10.0.%';

-- 從庫
CHANGE REPLICATION SOURCE TO
  SOURCE_HOST = '10.0.0.1', SOURCE_USER = 'repl', SOURCE_PASSWORD = '<密碼>',
  SOURCE_AUTO_POSITION = 1, SOURCE_SSL = 1;
START REPLICA;
SHOW REPLICA STATUS\G
-- 檢查 Replica_IO_Running、Replica_SQL_Running 皆為 Yes，並觀察 Seconds_Behind_Source
```

> 書中的 `CHANGE MASTER TO`、`START SLAVE`、`SHOW SLAVE STATUS` 在 MySQL 8.4 已移除，實測都會得到語法錯誤。

> **用容器建立從庫時**，不要一開始就把 `super_read_only = ON` 寫進設定檔。官方映像首次啟動要建立帳號，會因唯讀而失敗退出。應先完成初始化，再執行 `SET PERSIST super_read_only = ON;`。

### 讀寫分離的代價：複製延遲

使用者剛改完暱稱，重新整理卻看到舊的，就是讀到還沒同步的從庫。常見對策：

1. 寫入後的短時間內，或「看自己的資料」時，**強制讀主庫**。
2. 對一致性要求高的查詢（餘額、庫存）永遠讀主庫。
3. Spring 可繼承 `AbstractRoutingDataSource`，依 `@Transactional(readOnly = true)` 決定資料來源，並用 `LazyConnectionDataSourceProxy` 包住，確保交易屬性設定後才取得連線。

**複製不等於備份**：主庫誤刪資料，從庫會在幾毫秒內跟著刪除。備份必須獨立進行，而且要定期演練還原。

### 分庫分表

| 方式 | 做法 | 解決什麼 |
| --- | --- | --- |
| 垂直分庫 | 依業務拆成訂單庫、會員庫 | 業務耦合、單機連線數 |
| 垂直分表 | 把不常用的大欄位移到附表 | 單列過大、快取效率差 |
| 水平分表 / 分庫 | 同一張表依規則分散，如 `user_id % 16` | 單表資料量與寫入量 |

常見分片規則：**取模**（分布均勻，但擴容要搬移大量資料）、**範圍**（如按月，容易擴充但會有熱點）、**一致性雜湊**（擴容時搬移較少）。

代價很高：跨片 `JOIN`、跨片排序分頁、跨片交易與全域唯一 ID 都變得困難。所以順序應該是：**索引優化 → 快取 → 讀寫分離 → 封存歷史資料 → 最後才分片**。分片鍵要選最常出現在查詢條件的欄位；若以 `user_id` 分片，又要用訂單編號查詢，可以把 `user_id` 的後幾碼編進訂單編號。

書中使用的 **MyCat** 是資料庫代理：應用程式連到它就像連到一般 MySQL，由它依設定的邏輯庫、邏輯表與分片規則，把 SQL 轉送到實際節點再合併結果。新專案較常評估 **Apache ShardingSphere**（可當 JDBC 函式庫，也可當代理），或直接採用 TiDB 這類分散式資料庫。

### 延伸：MapReduce 的觀念

分片後要做全量統計，用的就是 MapReduce 的想法：每個節點先各自計算局部結果（**Map**），把相同 key 的資料送到同一處（**Shuffle**），再合併（**Reduce**）。Java 的 `groupingBy` 平行收集器是單機版的同一概念。書中的 Hadoop MapReduce 目前多由 **Apache Spark** 或 **Flink** 取代。
