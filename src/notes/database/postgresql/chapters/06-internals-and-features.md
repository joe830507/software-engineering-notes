上一章：[第 5 章：資料庫管理與日常維運](#/database/postgresql/chapters/05-dba-and-operations) | [回總覽](#/database/postgresql/overview) | 下一章：無（本章為最終章）

# 第 6 章：底層核心架構與新特性（資深工程師深化）

> **白話學習目標**：揭開 PostgreSQL 引擎的黑盒子，理解資料如何存放在記憶體與 8 KB 資料頁裡、為什麼「讀寫互不阻塞」、為什麼刪改資料後會出現「表膨脹（Table Bloat）」、系統突然斷電為什麼資料不會掉，以及一主多從怎麼運作；最後掌握 PostgreSQL 18 與 19 的重要新特性，並將這些觀念串連成所有關聯式資料庫共通的底層地圖。

---

## 本章前置準備

1. **練習資料庫**：請確認已依序載入 [`00_sample_schema.sql`](#/database/postgresql/sql/00-sample-schema) 與 [`01_sample_data.sql`](#/database/postgresql/sql/01-sample-data)（共 11 張「寶島選物」練習表，包含 1,000 筆 `orders`、2,500 筆 `order_items` 等確定性資料）。
2. **配套練習檔**：本章所有安全可執行的觀測查詢與進階版本註解範例，皆整理於 [`ch06_practice.sql`](#/database/postgresql/sql/ch06-practice)。
3. **版本相容性說明**：
   * 6.1 與 6.2 的基礎觀測範例相容 **PostgreSQL 13–19**（少數統計檢視表如 `pg_stat_wal` 為 **PostgreSQL 14+**，會在範例中標註）。
   * **PostgreSQL 18** 與 **PostgreSQL 19** 的專屬語法、參數與檢視表，皆會在標題與 SQL 註解明確標示版本號，避免在舊版環境誤執行而出錯。
   * 部分系統檢視表（如 `pg_stat_replication` 的細部欄位）需要超級使用者或 `pg_monitor` 角色才能看到完整資訊；若你在瀏覽器 Playground 或一般權限帳號執行，看到空列或 `NULL` 屬正常現象。
4. **安全守則**：本章涉及 `UPDATE` / `DELETE` 的 MVCC 觀察範例，一律使用**暫存表（Temporary Table）**或包在 `BEGIN; ... ROLLBACK;` 交易中，確保共用資料集保持乾淨。

---

## 6.1 實體結構、MVCC 與 Vacuum（真空回收）

### 白話比喻：圖書館的閱覽桌、書頁與夜間整理員

把 PostgreSQL 想像成一座超級忙碌的圖書館：

* **磁碟（Disk）**是倉庫裡一整排鐵架，每本書都切成固定 **8 KB** 的標準書頁。
* **記憶體（Shared Buffers，共享緩衝池）**是閱覽大廳的桌子——要看書或改書時，不能直接在倉庫翻，必須先把那幾頁搬到桌上操作。
* **MVCC（Multi-Version Concurrency Control，多版本並行控制）**則是圖書館的「不塗改鐵律」：有人要改某行字時，不准直接用修正帶蓋掉舊字（否則正在閱讀同一頁的人會看到前後矛盾的內容），而是**在旁邊空白處抄一份新版本**，並在舊版本上貼一張「已作廢」標籤。
* **Vacuum（真空回收）**就是定期巡場的整理員：等確認現場沒有任何讀者還需要看舊版本後，把作廢的欄位清出來，標記「這裡以後可以寫新資料」，避免書架無限膨脹。

---

### 6.1.1 記憶體與磁碟架構

當應用程式透過 TCP/IP 連線進來時，PostgreSQL 會為每條連線配置一個 **Backend Process（後端工作程序）**（多數情況下會搭配連線池控制總程序數）。資料的讀寫必須經過多層記憶體與磁碟路徑：

```mermaid
flowchart TD
    Client["應用程式 (Client / App Server)"] --> Backend["Backend Process (後端連線工作程序)"]

    subgraph SharedMem["共享記憶體 (Shared Memory)"]
        SB["Shared Buffers (共享緩衝池，預設 128 MB，常見設為 25% RAM)"]
        WB["WAL Buffers (預寫式日誌緩衝區)"]
        CLOG["CLOG / pg_xact (交易提交狀態快取)"]
    end

    Backend --> SB
    Backend --> WB
    Backend --> CLOG

    subgraph Background["背景核心程序 (Background Processes)"]
        BGW["Background Writer (背景寫出髒頁)"]
        CKPT["Checkpointer (檢查點程序)"]
        WALW["WAL Writer (日誌寫入程序)"]
        AV["Autovacuum (自動真空回收)"]
    end

    SB <--> BGW
    SB <--> CKPT
    SB <--> AV
    WB --> WALW

    subgraph OS["作業系統層 (Operating System)"]
        OSCache["OS Page Cache (作業系統頁面快取)"]
    end

    BGW --> OSCache
    CKPT --> OSCache
    WALW --> DiskWAL["pg_wal/ (WAL 日誌檔案，循序寫入)"]
    OSCache --> DiskData["Data Directory / base/db_oid/ (資料表與索引實體檔)"]
```

**關鍵組件速記**：

| 組件 | 所在位置 | 核心職責 |
| :--- | :--- | :--- |
| **Shared Buffers** | 共享記憶體 | 快取資料表與索引的 8 KB 資料頁（Page）；所有工作程序共同存取。 |
| **WAL Buffers** | 共享記憶體 | 暫存尚未寫入磁碟的 WAL（Write-Ahead Log，預寫式日誌）紀錄，滿了或交易 `COMMIT` 時刷盤。 |
| **OS Page Cache** | 作業系統記憶體 | PostgreSQL 預設走一般檔案系統 I/O，讀寫資料檔時會經過作業系統快取，形成「雙層快取」。 |
| **Data Directory** | 磁碟（如 `$PGDATA`） | 存放資料庫實體檔案：`base/<資料庫 OID>/<relfilenode>`。每張表除了主資料檔外，還會有 `_fsm`（Free Space Map，可用空間地圖）與 `_vm`（Visibility Map，可見度地圖）等輔助檔（Fork Files）。 |
| **`pg_wal/`** | 磁碟 | 存放預寫式日誌區段檔（預設每個 16 MB），供當機復原、PITR 與複製使用。 |

---

### 6.1.2 8 KB Page（資料頁）內部結構

PostgreSQL 資料表（Heap Table，堆積表）預設切分為固定大小的 **8 KB Page（資料頁，又稱 Block）**，內部採用經典的 **Slotted Page（插槽式資料頁）** 設計，指標從上方往下長、實際資料從下方往上長，中間夾著空白區：

```mermaid
flowchart TD
    subgraph Page["8 KB 資料頁 (Slotted Page，預設 8192 bytes)"]
        Header["PageHeaderData (約 24 bytes)：LSN、Checksum、lower/upper 偏移量、頁面旗標"]
        LP["Item Pointer Array (行指標陣列 lp)：lp_1、lp_2、lp_3... 由頁首往下增長，指向實際 Tuple 位置"]
        Free["Free Space (可用空白空間)：頁內新增或更新資料時優先使用"]
        Tuple["Tuples (元組資料)：t_xmin、t_xmax、t_ctid、Null Bitmap、欄位值；由頁尾往上增長"]
        Special["Special Space (特殊空間)：Heap 表通常為 0；B-Tree 索引會在此存放左右兄弟頁指標"]
    end

    Header --> LP --> Free --> Tuple --> Special
```

每個 **Tuple（元組，即一筆實體資料列版本）** 的檔頭（HeapTupleHeader）藏有三個理解 MVCC 的核心系統欄位：

* **`ctid`**：該版本在磁碟上的實體座標 `(page_number, line_pointer_offset)`。例如 `(0, 1)` 代表第 0 頁的第 1 個行指標（`lp_1`）。
* **`xmin`（內部為 `t_xmin`）**：建立此版本的交易 ID（Transaction ID，簡稱 XID）。
* **`xmax`（內部為 `t_xmax`）**：刪除或更新此版本的交易 ID；若為 `0`，表示尚未被任何交易刪除或更新（也可能是無列鎖）。

#### 動手觀察實體檔案與大小

以下查詢皆為唯讀，可安全在「寶島選物」資料庫執行（對應 [`ch06_practice.sql`](#/database/postgresql/sql/ch06-practice) 第 1 節）：

```sql
SELECT
    current_setting('block_size') AS block_size_bytes,
    pg_relation_filepath('public.orders') AS rel_filepath,
    pg_size_pretty(pg_relation_size('public.orders')) AS heap_size,
    pg_size_pretty(pg_indexes_size('public.orders')) AS indexes_size,
    pg_size_pretty(pg_total_relation_size('public.orders')) AS total_size;
```

預期輸出（示意，實際 `OID`、`relfilenode` 與空間大小會隨建立順序、填充率及 PostgreSQL 版本略異）：

```text
 block_size_bytes |   rel_filepath    | heap_size | indexes_size | total_size
------------------+-------------------+-----------+--------------+------------
 8192             | base/16384/16450  | 576 kB    | 152 kB       | 768 kB
```

> [!TIP]
> `pg_relation_size()` 只算主資料檔（Heap）；若資料表有超過約 2 KB 的大欄位（例如長 `TEXT` 或 `JSONB`），PostgreSQL 會自動把大值搬到 **TOAST（The Oversized-Attribute Storage Technique，超大屬性壓縮儲存技術）** 表。想把主表、索引、FSM、VM、TOAST 全部算進去，務必使用 **`pg_total_relation_size()`**。

---

### 6.1.3 MVCC（多版本並行控制）如何讓讀寫互不阻塞

在傳統只靠鎖定（Locking）的資料庫模型裡，如果 A 正在修改某筆訂單，B 想讀同一筆訂單就必須等 A 結束。PostgreSQL 的 **MVCC** 改用「資料多版本 + 快照（Snapshot）」解決這個問題：

1. **每個查詢（Read Committed）或交易（Repeatable Read / Serializable）開始時會取得一張 Snapshot（快照）**：記錄當下已提交的最大交易 ID，以及「此刻仍在進行中、還沒提交」的活躍交易 ID 清單。
2. **`UPDATE` 不是原地覆寫**：而是在資料頁中**新增一筆新 Tuple**（填上新交易的 `xmin`），並將**舊 Tuple 的 `xmax` 標記為新交易 ID**。
3. **可見度判斷（Visibility Check）**：讀者掃描頁面時，會拿自己的 Snapshot 比對每筆 Tuple 的 `xmin` / `xmax` 與 `CLOG` 提交狀態，只挑出「對自己來說已生效且尚未被刪除」的版本。因此：
   * **讀不阻塞寫（Readers don't block writers）**：B 在讀舊版本 `(0,1)` 時，A 可以同時寫出新版本 `(0,2)`。
   * **寫不阻塞讀（Writers don't block readers）**：A 寫入 `(0,2)` 尚未 `COMMIT` 時，B 仍能安心讀到 `(0,1)`，不用等待。
   * **只有「寫 vs 寫」同一筆資料列才會彼此等待**（透過 Row-level Lock，列級鎖確保不會遺失更新）。

以下用 Mermaid 時序圖呈現整個 `UPDATE` 與 Snapshot 可見度變化：

```mermaid
sequenceDiagram
    participant T1 as "交易 T1 (XID=101，查詢 Snapshot)"
    participant Page as "8 KB 資料頁 (Page 0)"
    participant T2 as "交易 T2 (XID=102，更新資料)"

    Note over Page: 初始狀態：Tuple (0,1) xmin=100, xmax=0, status=pending
    T1->>Page: 1. SELECT (Snapshot 看不見 >=101)
    Page-->>T1: 回傳 (0,1) status=pending (讀到舊版)

    T2->>Page: 2. UPDATE SET status=paid
    Note over Page: 舊版 (0,1) 標記 xmax=102 (不直接覆寫舊欄位)
    Note over Page: 新增新版 (0,2) xmin=102, xmax=0, status=paid

    T1->>Page: 3. 再次 SELECT (T2 尚未 COMMIT)
    Note over T1: 對 T1 快照而言 XID=102 尚未提交
    Page-->>T1: 仍回傳 (0,1) status=pending (讀寫互不阻塞)

    T2->>Page: 4. COMMIT (XID=102 標記為已提交)
    Note over Page: 新查詢可看見 (0,2) (Repeatable Read 下 T1 仍見舊版)
    Note over Page: 等所有舊快照結束後，(0,1) 才會成為可回收 Dead Tuple
```

#### 動手觀察 `ctid`、`xmin`、`xmax`

請用以下暫存表範例親眼看 Tuple 版本分裂的過程（不會動到 `public.orders`；完整版含 `public.orders` 的 `BEGIN; ... ROLLBACK;` 演練見 [`ch06_practice.sql`](#/database/postgresql/sql/ch06-practice) 第 2 節）：

```sql
CREATE TEMP TABLE mvcc_demo (
    id     INTEGER PRIMARY KEY,
    status TEXT NOT NULL
);

INSERT INTO mvcc_demo (id, status) VALUES (1, 'pending');

SELECT ctid, xmin, xmax, id, status FROM mvcc_demo;

-- 執行一次 UPDATE（未在同一個明確交易內，會自動提交成為新 XID）
UPDATE mvcc_demo SET status = 'paid' WHERE id = 1;

SELECT ctid, xmin, xmax, id, status FROM mvcc_demo;

-- 也可以順便在 rollback 交易內觀察「尚未提交」時的狀態
BEGIN;
SELECT pg_current_xact_id() AS my_xid;
UPDATE mvcc_demo SET status = 'shipped' WHERE id = 1;
SELECT ctid, xmin, xmax, id, status FROM mvcc_demo;
ROLLBACK;

-- 回復後確認資料狀態仍是 'paid'，且 ctid 仍是 (0,2)
SELECT ctid, xmin, xmax, id, status FROM mvcc_demo;
```

預期輸出（示意，`xmin` 數值依你的資料庫目前交易 ID 而異）：

```text
-- INSERT 後：
 ctid  | xmin | xmax | id | status
-------+------+------+----+---------
 (0,1) | 742  |    0 |  1 | pending

-- UPDATE 成 'paid' 後（注意 ctid 從 (0,1) 變成 (0,2)，xmin 前進！）：
 ctid  | xmin | xmax | id | status
-------+------+------+----+---------
 (0,2) | 743  |    0 |  1 | paid

-- BEGIN + UPDATE 成 'shipped' 後（交易尚未提交）：
 ctid  | xmin | xmax | id | status
-------+------+------+----+---------
 (0,3) | 744  |    0 |  1 | shipped

-- ROLLBACK 後（回到原本有效版本 (0,2)，但剛才的 (0,3) 已留在頁裡等待回收）：
 ctid  | xmin | xmax | id | status
-------+------+------+----+---------
 (0,2) | 743  |    0 |  1 | paid
```

> [!WARNING]
> **常見誤解：`xmax` 不等於 0 就一定是被刪除了嗎？**
> 不一定！`xmax > 0` 可能有四種情況：(1) 被另一個**尚未提交**的交易更新或刪除；(2) 被另一個**已中止（ROLLBACK）**的交易嘗試修改；(3) 被 `SELECT ... FOR UPDATE` / `FOR SHARE` 加上了**列鎖**（需搭配 `t_infomask` 旗標判斷）；(4) 被已提交的交易刪除或更新，但你的舊快照仍看得到它。

> [!TIP]
> **資深工程師延伸：HOT（Heap-Only Tuple，僅限堆積表更新）最佳化**
> 每次 `UPDATE` 產生新 `ctid` 時，理論上所有索引都要新增一筆指向新 `ctid` 的紀錄。但若符合兩個條件：(1) **沒有修改任何索引欄位**；(2) **同一張 8 KB 資料頁還有足夠空白空間**，PostgreSQL 就會啟動 **HOT 更新**——把新版本放在同頁，並由舊 Tuple 的內部指標串過去，**完全不用重寫索引**！因此對高頻更新表（例如狀態欄位）適度調低 `fillfactor`（如 `80` 或 `90`）並避免無謂索引，往往能顯著降低寫入放大與表膨脹。

---

### 6.1.4 Dead Tuples、Table Bloat、Vacuum / Autovacuum 與 XID Wraparound

當 `UPDATE` 留下舊版本、或 `DELETE` / `ROLLBACK` 留下廢棄版本後，一旦沒有任何執行中的快照還可能看到它們，這些資料列就變成 **Dead Tuples（死元組）**。

若沒有定期清理，會引發兩個嚴重問題：

1. **Table Bloat（表膨脹）**：資料頁塞滿了死元組，實體檔案越來越大；全表掃描（`Seq Scan`）與索引掃描（`Index Scan`）被迫讀入大量無效資料頁，快取命中率雪崩、查詢變慢、磁碟空間暴增。
2. **Transaction ID Wraparound（交易 ID 繞回）**：PostgreSQL 的 XID 是 **32 位元無號整數**（約 42 億個編號），而且採「環狀比較」——大約一半（約 21 億筆交易）被視為「過去」，另一半被視為「未來」。如果一筆很久以前寫入的資料一直沒做標記處理，當系統交易數累積超過 21 億次後，那筆舊資料的 `xmin` 看起來會變成「未來的交易」，導致整張表的歷史資料突然「消失」！

**`FREEZE`（凍結）機制如何解決繞回？**
* Vacuum 在掃描資料頁時，會將足夠老舊（超過 `vacuum_freeze_min_age` 等門檻）且確定所有快照都可見的 Tuple 標記為 **Frozen（凍結狀態）**（現代 PostgreSQL 透過 `HEAP_XMIN_FROZEN` 旗標標記，保留原始 `xmin` 方便除錯）。
* 被凍結的資料列永遠被視為「比所有未來交易都更早」，不再受繞回影響。
* 當某張表的未凍結最老 XID 年齡（`age(relfrozenxid)`）逼近 **`autovacuum_freeze_max_age`（預設 2 億）**時，Autovacuum 會強制觸發 **Anti-Wraparound Vacuum（防繞回真空回收）**，即使手動關閉了一般 `autovacuum` 也會硬性執行，避免資料庫被迫進入停機保護模式。

下圖呈現 Dead Tuple 從產生到被 Autovacuum 回收的完整流程：

```mermaid
flowchart TD
    DML["執行 UPDATE / DELETE / ROLLBACK"] --> Dead["舊版本失去所有快照參照，成為 Dead Tuple (死元組)"]
    Dead --> Stats["累積統計 (n_dead_tup / n_mod_since_analyze)"]
    Stats --> Check{"達到 Autovacuum 門檻或 Freeze 年齡？"}
    Check -- "否" --> Wait["等待下一次檢查 (autovacuum_naptime)"]
    Check -- "是" --> Worker["啟動 Autovacuum Worker (背景回收程序)"]
    Worker --> HeapScan["掃描 Heap 資料頁：標記 Dead Tuple 與凍結老舊 XID (FREEZE)"]
    HeapScan --> IndexClean["清理所有關聯索引項目 (PG 19+ 支援並行索引清理)"]
    IndexClean --> UpdateMaps["更新 FSM (可用空間地圖) 與 VM (可見度地圖)"]
    UpdateMaps --> Reuse["原資料頁空間標記為可重複使用 (一般情況不縮小磁碟檔)"]
    Reuse --> Tail{"檔案尾端是否有連續完全空白頁？"}
    Tail -- "是" --> Truncate["截斷尾端空白頁還給作業系統"]
    Tail -- "否" --> Stay["保留檔案大小，供後續 INSERT / UPDATE 覆用"]
```

> **觸發公式小抄**：當資料表死元組數超過 `autovacuum_vacuum_threshold + autovacuum_vacuum_scale_factor * reltuples`（預設約 `50 + 0.2 * 總筆數`；PG 13+ 另有針對純新增表的 `insert_threshold`），或未凍結最老 XID 年齡 `age(relfrozenxid)` 達到 `autovacuum_freeze_max_age`（預設 2 億）時，便會觸發 Autovacuum。

#### 監控 Dead Tuples 與 XID 年齡

直接查詢 `pg_stat_user_tables` 即可找出最需要關注的資料表（對應 [`ch06_practice.sql`](#/database/postgresql/sql/ch06-practice) 第 3、4 節）：

```sql
SELECT
    schemaname,
    relname,
    n_live_tup,
    n_dead_tup,
    CASE
        WHEN (n_live_tup + n_dead_tup) = 0 THEN 0
        ELSE ROUND(100.0 * n_dead_tup / (n_live_tup + n_dead_tup), 2)
    END AS dead_tuple_pct,
    last_autovacuum,
    last_autoanalyze,
    autovacuum_count
FROM pg_stat_user_tables
ORDER BY n_dead_tup DESC, relname;
```

預期輸出（示意，匯入初始確定性資料且剛執行 `ANALYZE` 後 `n_dead_tup` 通常為 `0`）：

```text
 schemaname |    relname     | n_live_tup | n_dead_tup | dead_tuple_pct | last_autovacuum | last_autoanalyze | autovacuum_count
------------+----------------+------------+------------+----------------+-----------------+------------------+------------------
 public     | audit_events   |          0 |          0 |           0.00 |                 |                  |                0
 public     | categories     |         14 |          0 |           0.00 |                 |                  |                0
 public     | customers      |         60 |          0 |           0.00 |                 |                  |                0
 public     | order_items    |       2500 |          0 |           0.00 |                 |                  |                0
 public     | orders         |       1000 |          0 |           0.00 |                 |                  |                0
```

> [!WARNING]
> **致命維運雷區：長交易（Long-running Transaction）會卡死 Vacuum！**
> 如果後端有一條忘記 `COMMIT` 或 `ROLLBACK` 的 `idle in transaction` 連線停留了好幾個小時，Autovacuum **不能**回收比那條交易更晚產生的任何 Dead Tuple（因為它隨時可能查舊快照）。此時就算你手動跑幾十次 `VACUUM`，`n_dead_tup` 還是紋風不動，硬碟很快就會被膨脹撐爆！排查時請先搭配第 5 章的 `pg_stat_activity` 找長交易。

---

### 6.1.5 空間回收四種工具大比較：`VACUUM` vs `VACUUM FULL` vs `pg_repack` vs `REPACK (CONCURRENTLY)`

理解一般 `VACUUM` 不會把資料頁中間的空洞還給作業系統後，當表已經嚴重膨脹（例如 100 GB 裡有 80 GB 都是空洞），該選哪個工具？

| 工具 / 指令 | 適用版本 | 是否歸還空間給 OS | 鎖表風險 | 額外磁碟需求 | 核心特性與限制 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`VACUUM`** | PG 全版本 | 通常不會（僅截斷檔尾空頁） | 極低（不阻塞一般讀寫） | 無 | 日常首選；標記空間供資料庫自己重複使用，並更新 FSM / VM 與凍結 XID。 |
| **`VACUUM FULL`** | PG 全版本 | 是 | **極高**（全程 `ACCESS EXCLUSIVE` 鎖，**阻塞所有讀寫！**） | 約需 1 倍新表空間（重建期間共存） | 正式線上環境大表嚴禁隨意執行，等同強制停機。 |
| **`pg_repack`**（外部延伸模組） | 需額外安裝套件（PG 13–18 常見方案） | 是 | 極低（僅最後切換瞬間短鎖） | 約需 2 倍磁碟空間 | 靠 Trigger 記錄期間異動、在背景重建新表再對調；需表具備 PK 或 NOT NULL 唯一索引。 |
| **`REPACK (CONCURRENTLY)`** | **PostgreSQL 19+ 原生** | 是 | 極低（複製期間為 `ShareUpdateExclusiveLock`，僅最後切換瞬間短暫 `ACCESS EXCLUSIVE`） | 暫需約 2 倍磁碟空間 | 內建於核心、不需額外安裝套件；可搭 `VERBOSE`、`ANALYZE`、`USING INDEX index_name`。**限制**：限標準 heap 表、需 PK（或已設為 replica identity 的唯一索引）、同時執行數受 `max_repack_replication_slots` 限制、不可在交易區塊內執行，且非 MVCC-safe（見 6.2.4）。 |

> [!WARNING]
> 在正式環境絕對不要為了「清理膨脹」直接對核心大表下 `VACUUM FULL`！即便表不大，在等鎖期間也會把後方所有 `SELECT` / `INSERT` / `UPDATE` 全部堵住造成連線池打滿。

---

## 6.2 WAL 日誌、PITR、複製與新版本追蹤

### 白話比喻：飛機黑盒子與廚房點菜單

想像一家高級餐廳：如果服務生每改一筆帳就跑去銀行保險箱鎖現金（隨機寫入磁碟資料檔），速度慢到客人會翻桌。所以餐廳採用聰明的做法——**先把點菜與結帳明細照順序寫進櫃檯流水帳（WAL，循序寫入磁碟超快）**，再慢慢趁離峰時間整理總帳本（Checkpoint）。萬一突然停電，只要開啟流水帳從上一次整理好的點位開始重算一遍，一毛錢都不會漏。

---

### 6.2.1 WAL（預寫式日誌）、Checkpoint 與 Crash Recovery

**WAL（Write-Ahead Logging，預寫式日誌）** 的鐵律只有一句話：**任何資料頁的修改要落盤之前，描述這次修改的 WAL 紀錄必須先成功刷寫（`fsync`）進磁碟。**

```mermaid
flowchart TD
    Write["交易執行 INSERT / UPDATE / DELETE"] --> ModBuf["1. 修改 Shared Buffers 中的資料頁 (標記為 Dirty Page 髒頁)"]
    ModBuf --> WriteWALBuf["2. 產生 WAL 紀錄並寫入 WAL Buffers"]
    WriteWALBuf --> Commit["3. 交易執行 COMMIT"]
    Commit --> FlushWAL["4. 將 WAL 循序 fsync 寫入 pg_wal/ (快！)"]
    FlushWAL --> Ack["5. 回傳成功給用戶端 (此時 Dirty Page 可仍在記憶體中)"]

    ModBuf --> CKPT["定期觸發 Checkpoint (checkpoint_timeout / max_wal_size)"]
    CKPT --> FlushData["將所有 Dirty Pages 寫回資料檔並記錄 REDO Point"]

    FlushWAL -. "若系統突然斷電 / Crash" .-> Recover["重啟進入 Crash Recovery (當機復原)"]
    FlushData -. "讀取上一次成功 Checkpoint 位置" .-> Recover
    Recover --> Replay["從 REDO Point 依序重放 pg_wal/ 內的紀錄，還原一致性狀態"]
```

**兩個關鍵概念**：
* **Checkpoint（檢查點）**：將記憶體裡的髒頁（Dirty Pages）全部寫回資料檔並更新控制檔（`pg_control`）的 REDO 起始位置。距離太密會拖累磁碟 I/O；太疏則會讓當機復原時間拉長。相關參數包含 `checkpoint_timeout`、`max_wal_size`、`checkpoint_completion_target`。
* **Full Page Writes（整頁寫入，`full_page_writes = on`）**：Checkpoint 之後某個 8 KB 資料頁第一次被修改時，PostgreSQL 會把**整個 8 KB 頁面快照**寫入 WAL，防止斷電造成只寫入一半的 Torn Page（撕裂頁）無法修復。

#### 唯讀觀測 WAL 狀態

以下查詢在 Primary 與 Standby 皆安全可用（`pg_stat_wal` 為 **PostgreSQL 14+** 新增檢視表；對應 [`ch06_practice.sql`](#/database/postgresql/sql/ch06-practice) 第 5 節）：

```sql
-- 安全取得目前 WAL 位置（主庫看 current LSN，備機看 replay LSN）
SELECT
    pg_is_in_recovery() AS is_standby,
    CASE
        WHEN pg_is_in_recovery() THEN pg_last_wal_replay_lsn()
        ELSE pg_current_wal_lsn()
    END AS lsn_position,
    current_setting('wal_level') AS wal_level,
    current_setting('archive_mode') AS archive_mode,
    current_setting('checkpoint_timeout') AS checkpoint_timeout,
    current_setting('max_wal_size') AS max_wal_size;

-- [PostgreSQL 14+] 累積 WAL 統計
SELECT
    wal_records,
    wal_fpi,
    pg_size_pretty(wal_bytes) AS wal_total_size,
    wal_buffers_full,
    stats_reset
FROM pg_stat_wal;
```

預期輸出（示意，數據隨資料庫執行時間與寫入量增加）：

```text
 is_standby | lsn_position | wal_level | archive_mode | checkpoint_timeout | max_wal_size
------------+--------------+-----------+--------------+--------------------+--------------
 f          | 0/1A84F20    | replica   | off          | 5min               | 1GB
```

---

### 6.2.2 PITR（Point-in-Time Recovery，時間點復原）

第 5 章學過的 `pg_dump` 只能還原到「備份當下」那一刻；如果下午 14:32 有人手滑執行了沒加 `WHERE` 的 `DELETE FROM orders;`，而備份是凌晨 03:00 跑的，你要怎麼救回 14:31:59 的資料？答案就是 **PITR**：

> **公式**：**實體基礎備份（Base Backup） + 連續歸檔的 WAL 日誌（WAL Archive） → 還原到指定時間點**

```mermaid
flowchart LR
    Base["03:00 Base Backup (pg_basebackup 實體備份)"] --> Restore["1. 還原基礎備份到空白資料目錄"]
    WALArch["WAL Archive 歸檔儲存 (S3 / NFS / 備份主機)"] --> Replay["2. 透過 restore_command 重放 WAL 至 recovery_target_time"]
    Restore --> Sig["建立 recovery.signal 並設定 postgresql.conf"]
    Sig --> Replay
    Replay --> Target["停在 14:31:59 (事故前一秒) 並 promote 為可寫主庫"]
```

**PITR 關鍵參數一覽（`postgresql.conf`）**：

| 參數 | 設定階段 | 用途說明 | 範例 |
| :--- | :--- | :--- | :--- |
| **`archive_mode`** | 平常備份（主庫） | 開啟 WAL 歸檔功能（修改後需重啟）。 | `archive_mode = on` |
| **`archive_command`** | 平常備份（主庫） | 每當一個 WAL 區段寫滿時執行的歸檔指令（回傳 exit code `0` 才算成功，否則會保留不刪）。 | `archive_command = 'test ! -f /archive/%f && cp %p /archive/%f'`（正式環境建議用成熟工具如 pgBackRest / Barman） |
| **`restore_command`** | 災難還原 | 復原啟動時，從歸檔儲存把指定的 WAL 檔抓回來的指令。 | `restore_command = 'cp /archive/%f %p'` |
| **`recovery_target_time`** | 災難還原 | 指定停止重放的時間點（務必明確帶上時區！）。 | `recovery_target_time = '2026-12-26 14:31:59+08'` |
| **`recovery_target_action`** | 災難還原 | 抵達目標時間後要做什麼：`pause`（暫停讓你先檢查）、`promote`（直接升為主庫）、`shutdown`。 | `recovery_target_action = 'promote'` |

> [!WARNING]
> **實務最常見的磁碟塞爆原因**：開啟 `archive_mode = on` 卻設定了失敗的 `archive_command`（例如備份目錄權限不足或遠端斷線），PostgreSQL 為了怕遺失資料，會**無限累積未歸檔的 WAL 在 `pg_wal/`**，直到硬碟 100% 寫滿當機！務必定期監控 `pg_stat_archiver` 的 `failed_count` 與 `pg_wal/` 空間。

---

### 6.2.3 Physical Replication（實體複製）與 Logical Replication（邏輯複製）

在大型系統中，我們透過「複製（Replication）」來達成高可用（High Availability，HA）與讀寫分離。PostgreSQL 原生提供兩大類複製機制：

```mermaid
flowchart LR
    subgraph Primary["Primary / Publisher (主庫)"]
        DataP["Data Files (8 KB Pages)"]
        WALP["WAL 日誌產生 (wal_level)"]
        WS["WAL Sender (傳送程序)"]
        DataP --> WALP --> WS
    end

    subgraph PhysStandby["Physical Standby (實體備機)"]
        WR["WAL Receiver (接收程序)"]
        Startup["Startup Replay (整庫位元級重放)"]
        ReadOnly["唯讀查詢 (Hot Standby)"]
        WR --> Startup --> ReadOnly
    end

    subgraph LogSub["Logical Subscriber (邏輯訂閱端)"]
        Decode["Logical Decoding (解碼為 INSERT/UPDATE/DELETE)"]
        Apply["Apply Worker (套用資料變更，可部分表)"]
        WriteSub["可寫入 / 跨版本 / 可建額外索引"]
        Decode --> Apply --> WriteSub
    end

    WS -- "實體串流複製 (WAL Byte Stream)" --> WR
    WS -- "邏輯複製 (Publication -> Subscription)" --> Decode
```

**兩大複製機制對照表**：

| 比較項目 | Physical Replication（實體／主從串流複製） | Logical Replication（邏輯複製） |
| :--- | :--- | :--- |
| **複製粒度** | 磁碟資料頁位元級（Byte-for-byte），**整座 Cluster 完全鏡像**。 | 資料列層級（Row-level DML），透過 `PUBLICATION` / `SUBSCRIPTION` 選擇特定資料表（甚至特定欄位或 `WHERE` 列過濾）。 |
| **跨大版本升級** | **不支援**（主備須同大版本與相同架構）。 | **支援**（常見用於 PG 15 → PG 18/19 零停機大版本升級）。 |
| **DDL 同步** | 自動同步（因為是 WAL 實體紀錄）。 | 傳統預設**不同步 DDL**（建表/改欄位需另行處理）。 |
| **備機可寫性** | 只能**唯讀**（Hot Standby），升格為主庫後才可寫。 | 訂閱端**可讀寫**，並可自由建立額外索引或彙總表。 |
| **序列（Sequences）** | 自動同步。 | PG 18 以前需手動同步；**PG 19+ 原生支援序列複製**。 |
| **前置 `wal_level`** | `replica`（預設）。 | PG 18 以前需設 `logical` 並**重啟**；**PG 19+ 建立第一個邏輯複製槽時免重啟自動啟用**。 |
| **典型場景** | 災難備援（HA）、讀寫分離分攤查詢壓力。 | 跨版本升級、微服務資料同步、將部分核心表送往分析資料庫。 |

#### 唯讀檢查複製狀態

```sql
-- 1. 主庫端：查看目前連線中的實體或邏輯備機
SELECT
    pid,
    application_name,
    client_addr,
    state,
    sync_state,
    sent_lsn,
    write_lsn,
    flush_lsn,
    replay_lsn
FROM pg_stat_replication;

-- 2. 查看複製槽（注意 inactive 且 retained WAL 持續變大時會撐爆磁碟！）
SELECT
    slot_name,
    slot_type,
    active,
    restart_lsn,
    confirmed_flush_lsn
FROM pg_replication_slots;
```

> [!TIP]
> 在單機練習環境中，上述兩個查詢回傳 `0` 筆屬完全正常。到了正式環境，如果某個複製槽（Replication Slot）長時間顯示 `active = f`（未連線），主庫會為了等它而保留所有後續 WAL，非常容易把磁碟灌爆——務必設定告警與 `max_slot_wal_keep_size` 上限！

---

### 6.2.4 PostgreSQL 18 與 19 重要新特性追蹤

> [!NOTE]
> 以下每項特性均清楚標註所屬版本號。若你的環境仍是 PostgreSQL 13–17，請將 SQL 範例視為未來升級評估參考，切勿直接貼入舊版資料庫執行。

#### PostgreSQL 18（2025 年 9 月發布）三大亮點

1. **Asynchronous I/O（非同步 I/O，AIO 子系統）**
   * 過去幾十年 PostgreSQL 幾乎都依賴同步阻塞 I/O（讀一個區塊就要等磁碟回來），在高延遲雲端區塊儲存上容易卡在 I/O 等待。
   * **PG 18+** 新增原生 AIO 子系統與參數 **`io_method`**：
     * `worker`（**新預設值**）：透過背景 I/O worker 程序非同步讀取。
     * `io_uring`：在支援的 Linux 核心上直接呼叫 `io_uring` 介面，追求極致吞吐。
     * `sync`：退回傳統同步 I/O 行為。
   * 主要加速**讀取密集操作**：`Seq Scan`（全表掃描）、`Bitmap Heap Scan`（點陣圖堆積掃描）與 `VACUUM`（寫入路徑現階段仍維持同步）。
   * 搭配全新系統檢視表 **`pg_aios`** 觀察目前進行中的非同步 I/O 請求。

2. **原生 `uuidv7()` 函數**
   * 過去內建的 `gen_random_uuid()`（UUIDv4）完全隨機，當作主鍵或 B-Tree 索引時容易造成嚴重的隨機頁面分裂與快取失效。
   * **PG 18+** 原生提供 **`uuidv7()`**，在高位元嵌入時間戳記，兼顧**全域唯一性**與**時間遞增排序**，大幅改善 B-Tree 索引寫入與快取局部性。

3. **`VIRTUAL` 產生欄位成為預設**
   * PG 12–17 建立產生欄位（Generated Columns）時只支援 `STORED`（寫入時算出並佔用磁碟空間）。
   * **PG 18+** 新增 **`VIRTUAL` 產生欄位**（讀取時即時計算、不佔實體儲存空間），並將其設為省略關鍵字時的**預設行為**。（這也是為什麼本教材 [`00_sample_schema.sql`](#/database/postgresql/sql/00-sample-schema) 在 `order_items.line_total` 刻意明確寫出 `STORED`，確保跨版本行為一致！）

```sql
-- [PostgreSQL 18+ 專屬] 檢視非同步 I/O 設定與執行中請求
SHOW io_method;
SELECT * FROM pg_aios;

-- [PostgreSQL 18+ 專屬] 產生時間有序 UUIDv7
SELECT uuidv7();

-- [PostgreSQL 18+ 專屬] 省略修飾詞時預設為 VIRTUAL（讀取時計算、不佔空間）
-- CREATE TABLE orders_v18_demo (
--     id         UUID PRIMARY KEY DEFAULT uuidv7(),
--     qty        INTEGER NOT NULL,
--     unit_price NUMERIC(12, 2) NOT NULL,
--     line_total NUMERIC(12, 2) GENERATED ALWAYS AS (qty * unit_price) -- PG 18+ 預設 VIRTUAL
-- );
```

#### PostgreSQL 19（2026 年 11 月發布）核心演進

1. **原生 `REPACK` 與 `REPACK (CONCURRENTLY)`**
   * 將過去需要外部安裝 `pg_repack` 的線上空間回收能力納入核心，並可取代日常會鎖表的 `VACUUM FULL` / `CLUSTER`。
   * 常用選項：`CONCURRENTLY`（不阻塞一般讀寫）、`VERBOSE`（輸出詳情）、`ANALYZE`（完成後更新統計資訊）、`USING INDEX index_name`（依指定索引實體重排資料列）。
   * **務必記住的限制條件**：
     * 僅限**標準 heap 表**。
     * `CONCURRENTLY` 模式需要資料表具備 **Primary Key**；若沒有主鍵，須先用 `ALTER TABLE ... REPLICA IDENTITY USING INDEX ...` 把唯一索引設為 replica identity（用以搭配邏輯解碼追蹤期間異動），只有唯一索引並不夠。分割表、`UNLOGGED` 表與系統目錄也不支援。
     * 重建期間**暫需約 2 倍磁碟空間**。
     * 每個 concurrent repack 會占用一個複製槽，**同時執行數受 `max_repack_replication_slots` 限制**。
     * **不是 MVCC-safe**：若其他交易的快照早於 repack 開始，在 repack 提交後查這張表可能會看到**空表**，執行前請避開長交易（如 `REPEATABLE READ` 報表）。
     * 不可包在 `BEGIN ... COMMIT` 交易區塊內執行；最後對調新舊檔案的瞬間仍會取得極短暫的 `ACCESS EXCLUSIVE` 鎖。
   * 可透過 **`pg_stat_progress_repack`** 系統檢視表即時追蹤進度。

2. **`pg_plan_advice`、`pg_stash_advice` 延伸套件與 `EXPLAIN (PLAN_ADVICE)`**
   * 讓 DBA 能在**不修改應用程式 SQL 原始碼**的情況下，匯出並穩定執行計畫（Plan Pinning）。
   * 透過 `EXPLAIN (PLAN_ADVICE)` 取得最佳化器目前的建議字串；搭配 `pg_stash_advice` 將該建議綁定至特定 `query_id` 存放在共享記憶體中自動套用，解決偶發的執行計畫退化（Plan Regression）。

3. **並行 Autovacuum（Parallel Autovacuum）**
   * 新增伺服器參數 **`autovacuum_max_parallel_workers`**（以及單表參數 `autovacuum_parallel_workers`），允許 Autovacuum 呼叫多個背景工作程序**並行清理大型資料表的索引**，並導入評分機制（`pg_stat_autovacuum_scores`）智慧決定優先清理順序。

4. **邏輯複製支援序列與免重啟啟用**
   * 原生支援**序列（Sequences）邏輯複製**（`CREATE PUBLICATION ... FOR ALL SEQUENCES` 與 `ALTER SUBSCRIPTION ... REFRESH SEQUENCES`），減少切換升級後的序列對齊痛苦。
   * **免重啟啟用邏輯複製**：當系統建立第一個邏輯複製槽時，PostgreSQL 會自動動態拉升有效 WAL 等級（可由 `effective_wal_level` 觀察），不再需要修改 `postgresql.conf` 並重啟整個服務。

5. **實體備機 `WAIT` 指令（Read-Your-Writes 一致性）**
   * 新增 **`WAIT FOR LSN`** 指令，讓應用程式在主庫寫入取得 LSN 後，連線到實體備機時等待重放追上該 LSN 再查詢，不用為了少數關鍵讀取就把整條複製設成同步模式。

6. **視窗函數 `IGNORE NULLS`**
   * `lead()`、`lag()`、`first_value()`、`last_value()`、`nth_value()` 原生支援 SQL 標準的 `IGNORE NULLS`（以及 `RESPECT NULLS`），處理缺漏值填充更簡潔。

7. **`COPY` 支援 JSON 格式輸出**
   * 原生支援 `COPY ... TO ... (FORMAT JSON)`，並可搭配 `FORCE_ARRAY TRUE` 直接輸出成單一合法 JSON 陣列文件，不再需要手動包一層 `json_agg()` 或 `row_to_json()`。

8. **全新可觀測性檢視表：`pg_stat_lock` 與 `pg_stat_recovery`**
   * **`pg_stat_lock`**：累積紀錄叢集層級的鎖統計（依鎖類型分組的等待次數、等待時間、fast-path 使用情形），補足過去 `pg_locks` 只能看當下快照的盲點。
   * **`pg_stat_recovery`**：統一檢視當機復原或備機重放進度、目前 timeline 與暫停狀態。

```sql
-- [PostgreSQL 19+ 專屬] 原生線上空間回收（請勿放在 BEGIN ... COMMIT 內！）
-- REPACK (CONCURRENTLY, VERBOSE, ANALYZE) public.orders USING INDEX pk_orders;
-- SELECT * FROM pg_stat_progress_repack;

-- [PostgreSQL 19+ 專屬] 取得執行計畫建議字串（需載入 pg_plan_advice）
-- EXPLAIN (PLAN_ADVICE) SELECT * FROM public.orders WHERE customer_id = 1;

-- [PostgreSQL 19+ 專屬] 檢視並行 Autovacuum 與新增監控檢視表
-- SHOW autovacuum_max_parallel_workers;
-- SELECT * FROM pg_stat_lock;
-- SELECT * FROM pg_stat_recovery;

-- [PostgreSQL 19+ 專屬] 實體備機等待追上指定 LSN（於備機執行）
-- WAIT FOR LSN '0/1A84F20' WITH (MODE 'standby_replay', TIMEOUT '5s');

-- [PostgreSQL 19+ 專屬] 視窗函數 IGNORE NULLS 範例
-- SELECT order_id,
--        coupon_code,
--        last_value(coupon_code) IGNORE NULLS OVER (ORDER BY order_id) AS last_non_null_coupon
-- FROM public.orders
-- ORDER BY order_id
-- LIMIT 25;

-- [PostgreSQL 19+ 專屬] COPY 原生輸出 JSON
-- COPY (SELECT order_id, order_no, total_amount FROM public.orders ORDER BY order_id LIMIT 5)
-- TO STDOUT (FORMAT JSON, FORCE_ARRAY TRUE);
```

---

## 6.3 觀念延伸：通用關聯式資料庫原理

### 白話比喻：換品牌不換物理定律

無論你未來操作的是 **PostgreSQL、Oracle、MySQL（InnoDB）**，還是現代分散式資料庫（例如 Google Spanner、CockroachDB、TiDB），每一座資料庫引擎都在面對完全相同的五道物理難題：**磁碟比記憶體慢幾個數量級、全表掃描太慢、同一個查詢有上萬種執行順序、成百上千人同時讀寫、隨時可能斷電**。

下面這張通用系統架構圖，把整本教材學到的核心元件全部串成一張藍圖：

```mermaid
flowchart TD
    SQL["SQL 查詢與異動請求"] --> Parser["語法解析與改寫 (Parser / Rewriter)"]
    Parser --> Opt["Query Optimizer (查詢最佳化器：依統計資訊估算成本，挑選最佳路徑)"]
    Opt --> Exec["Execution Engine (執行引擎)"]

    Exec <--> CC["Concurrency Control (並行控制：2PL 兩階段鎖定 / MVCC 多版本並行控制)"]
    Exec --> Access["Access Methods (資料存取層)"]

    Access --> BTree["B+Tree Index (B+Tree 索引引擎：O(log N) 快速定位)"]
    Access --> Heap["Table Storage (資料表儲存：Heap 或 Clustered Index)"]

    BTree --> BP["Buffer Pool (記憶體緩衝池：減緩磁碟延遲)"]
    Heap --> BP
    BP <--> Disk["Persistent Storage (磁碟資料檔)"]

    Exec --> Recovery["Crash Recovery (ARIES / WAL 預寫式日誌復原)"]
    BP --> Recovery
    Recovery --> WALDisk["Write-Ahead Log (循序日誌檔)"]
```

**跨資料庫設計哲學對照表**：

| 核心模組 | 解決的根本問題 | PostgreSQL | Oracle | MySQL（InnoDB） | 分散式關聯式資料庫（概念層） |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Buffer Pool（記憶體緩衝池）** | 磁碟 I/O 遠慢於記憶體，如何留住熱點頁？ | `Shared Buffers` + OS Page Cache（雙層快取） | `SGA Buffer Cache` | `InnoDB Buffer Pool`（常設 60–80% RAM） | 各節點本地 Buffer / Block Cache |
| **B+Tree 索引與表組織** | 如何用 `O(log N)` 找到資料與支援範圍掃描？ | **Heap 表**（無聚類主鍵）；B-Tree 索引葉節點存 `ctid` | 預設 Heap 表（另支援 IOT 索引組織表） | **Clustered Index（聚類索引）**；資料就放在主鍵 B+Tree 葉節點 | 依 Range / Hash 分片後，各分片內多採 LSM-Tree 或 B+Tree |
| **Query Optimizer（查詢最佳化器）** | 如何決定掃描方式與 Join 順序？ | Cost-Based（成本模型）；PG 19+ 新增 `pg_plan_advice` | Cost-Based，內建成熟 Hint 與 SQL Plan Baselines | Cost-Based，支援有限度 Optimizer Hints | 分散式 Cost-Based，需額外考量跨節點網路傳輸成本 |
| **Concurrency Control（並行控制）** | 多人同時讀寫時如何兼顧吞吐量與正確性？ | **MVCC（舊版直接留在 Heap）** + 行級鎖 + SSI 真正可序列化 | **MVCC（舊版移至 Undo Segment）** + 行級鎖 | **MVCC（舊版移至 Undo Log）** + 2PL / Gap Lock 防幻讀 | MVCC + 樂觀/悲觀分散式鎖 + HLC / TrueTime 邏輯時鐘 |
| **Crash Recovery（故障復原）** | 斷電當機後如何確保 ACID 的持久性與原子性？ | **WAL**（類 ARIES 思想）+ Checkpoint + FPW | **Redo Log** + Undo Log | **Redo Log** + Undo Log + Doublewrite Buffer | **Raft / Paxos** 多副本共識日誌 + 本地 WAL |

> [!TIP]
> **一句話打通任督二脈**：為什麼 PostgreSQL 有明顯的「表膨脹與 Vacuum 議題」，而 Oracle / MySQL 比較少被提到「表膨脹」？關鍵就在**舊版本放哪裡**——PostgreSQL 選擇把新舊版本都留在 Heap 主表裡（讓 `ROLLBACK` 瞬間完成且不必維護獨立 Undo），代價是需要 Vacuum 定期掃除主表的死元組；Oracle / InnoDB 則選擇把舊版本搬進獨立的 Undo 空間（主表較不易膨脹），代價是 `ROLLBACK` 要把 Undo 倒推回去，而且長交易同樣會導致 Undo 空間暴增！沒有完美的架構，只有權衡（Trade-off）。

---

## 實作檢核練習

請搭配 [`ch06_practice.sql`](#/database/postgresql/sql/ch06-practice) 逐題實作與核對觀念。

### 練習 1：查出 `public.order_items` 的實體檔案與總空間構成

寫一句唯讀 SQL，同時列出 `public.order_items` 的主資料檔路徑、主表大小、索引大小與總大小（含 TOAST 與輔助檔）。

**參考解答**

```sql
SELECT
    pg_relation_filepath('public.order_items') AS rel_filepath,
    pg_size_pretty(pg_relation_size('public.order_items')) AS heap_size,
    pg_size_pretty(pg_indexes_size('public.order_items')) AS indexes_size,
    pg_size_pretty(pg_total_relation_size('public.order_items')) AS total_size;
```

補充觀察：`order_items` 在 `00_sample_schema.sql` 中設有主鍵 `pk_order_items` 與唯一鍵 `uq_order_items_order_product`，因此 `indexes_size` 會反映這兩張 B-Tree 索引所佔用的空間。

### 練習 2：利用 `BEGIN; ... ROLLBACK;` 安全觀察 `public.orders` 的 MVCC 版本變化

在不改變資料集最終結果的前提下，更新 `order_id = 1` 的 `metadata`（新增一個 `note` 欄位），並比較更新前後的 `ctid`、`xmin`、`xmax`。提示：不要單獨改動 `discount_amount`，以免違反 `ck_orders_total_matches` 檢查條件。

**參考解答**

```sql
-- 更新前
SELECT ctid, xmin, xmax, order_id, order_no, metadata -> 'note' AS note
FROM public.orders
WHERE order_id = 1;

BEGIN;
UPDATE public.orders
SET metadata = jsonb_set(metadata, '{note}', '"mvcc_test"'::JSONB)
WHERE order_id = 1;

-- 更新後（尚未提交）：ctid 會指向新的槽位，xmin 等於目前交易 ID
SELECT ctid, xmin, xmax, order_id, order_no, metadata -> 'note' AS note
FROM public.orders
WHERE order_id = 1;
ROLLBACK;

-- 復原後：回到原本有效的 ctid 與 NULL note
SELECT ctid, xmin, xmax, order_id, order_no, metadata -> 'note' AS note
FROM public.orders
WHERE order_id = 1;
```

### 練習 3：找出目前 `n_dead_tup` 占比最高的資料表

撰寫監控查詢，列出 `public` schema 下所有資料表的 `n_live_tup`、`n_dead_tup`、死元組百分比、`last_autovacuum`，並由死元組數量高到低排序。

**參考解答**

```sql
SELECT
    relname,
    n_live_tup,
    n_dead_tup,
    CASE
        WHEN (n_live_tup + n_dead_tup) = 0 THEN 0
        ELSE ROUND(100.0 * n_dead_tup / (n_live_tup + n_dead_tup), 2)
    END AS dead_tuple_pct,
    last_autovacuum
FROM pg_stat_user_tables
WHERE schemaname = 'public'
ORDER BY n_dead_tup DESC, relname;
```

提示：若你在練習 2 多次執行並 `ROLLBACK`，可能會看到 `orders` 的 `n_dead_tup` 增加——因為被 `ROLLBACK` 放棄的新版本同樣會成為等待回收的死元組！

### 練習 4：檢查各資料表與資料庫的交易 ID 年齡（XID Wraparound 風險）

寫一句唯讀 SQL，列出所有資料庫與 `public` schema 一般資料表的 `age(datfrozenxid)` / `age(relfrozenxid)`，用來確認是否逼近 `autovacuum_freeze_max_age`（預設 2 億）。

**參考解答**

```sql
-- 1. 檢視資料庫層級最老未凍結 XID 年齡
SELECT
    datname,
    age(datfrozenxid) AS db_xid_age,
    current_setting('autovacuum_freeze_max_age') AS freeze_max_age
FROM pg_database
WHERE datallowconn
ORDER BY db_xid_age DESC;

-- 2. 檢視 public schema 各一般資料表（relkind = 'r'）的 XID 年齡
SELECT
    relname,
    age(relfrozenxid) AS table_xid_age,
    pg_size_pretty(pg_total_relation_size(oid)) AS total_size
FROM pg_class
WHERE relnamespace = 'public'::regnamespace
  AND relkind = 'r'
ORDER BY table_xid_age DESC, relname;
```

### 練習 5：判斷回收與新版本選型情境

請針對以下三個線上維運情境，回答最合適的處理方式與原因：

1. 一張 80 GB 的高寫入訂單表已有 60 GB 是空洞，服務必須 24 小時線上不中斷；資料庫版本為 **PostgreSQL 19**。
2. 同上，但資料庫版本仍為 **PostgreSQL 16**，且不能停機。
3. 一張新建的大型事件表使用 `UUID` 當主鍵，預計部署於 **PostgreSQL 18**，希望減少 B-Tree 頁面分裂與隨機寫入。

**參考解答**

1. **PostgreSQL 19**：使用原生 **`REPACK (CONCURRENTLY, VERBOSE, ANALYZE) 表名;`**。事前確認：(a) 該表是標準 heap 表且有 PK（或已設為 replica identity 的唯一索引）；(b) 磁碟至少有約 **2 倍**表大小的剩餘空間；(c) `max_repack_replication_slots` 仍有空位；(d) 不包在 `BEGIN ... COMMIT` 內執行；(e) 沒有持有舊快照的長交易會再讀這張表（非 MVCC-safe）。最後對調檔案時仍會有極短暫的 `ACCESS EXCLUSIVE` 鎖。
2. **PostgreSQL 16**：不能執行 `VACUUM FULL`（會全程鎖表阻斷所有讀寫！），也沒有內建 `REPACK`。應評估使用外部延伸套件 **`pg_repack`** 線上重建並歸還空間；日常則搭配檢查長交易與調整 Autovacuum 門檻防止再度膨脹。
3. **PostgreSQL 18**：將主鍵預設值由隨機的 `gen_random_uuid()`（UUIDv4）改為原生的 **`uuidv7()`**，讓新產生的主鍵具備時間遞增順序，改善 B-Tree 索引聚類與寫入效能。

---

## 延伸免費資源

* [The Internals of PostgreSQL（Hironobu Suzuki）](https://www.interdb.jp/pg/)（圖解極詳盡的權威網站，涵蓋實體儲存、MVCC、Vacuum、WAL、複製與 Asynchronous I/O 等新章節）
* [The Internals of PostgreSQL 開源中文翻譯（GitHub）](https://github.com/Vonng/pg-internal)（搭配英文原版閱讀，大幅降低底層術語門檻）
* [PostgreSQL 14 Internals（免費 PDF 專書，PostgresPro）](https://edu.postgrespro.com/postgresql_internals-14_en.pdf)（深入剖析 Heap 頁面、Snapshot 可見度與 Autovacuum 演算法）
* [PostgreSQL 官方英文文件與 Release Notes](https://www.postgresql.org/docs/)（追蹤 PostgreSQL 18 / 19 最新參數、`REPACK`、`pg_plan_advice`、`WAIT FOR LSN` 權威定義）
* [CMU 15-445（Intro to Database Systems 學習筆記）](https://strongduanmu.com/wiki/cmu_15_445/)（從計算機科學視角打通 Buffer Pool、B+Tree、查詢最佳化器、並行控制與 ARIES 復原原理）

---

上一章：[第 5 章：資料庫管理與日常維運](#/database/postgresql/chapters/05-dba-and-operations) | [回總覽](#/database/postgresql/overview) | 下一章：無（本章為最終章）
