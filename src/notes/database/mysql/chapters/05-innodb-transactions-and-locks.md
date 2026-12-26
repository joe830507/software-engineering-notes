# 第 5 章：InnoDB 底層引擎、交易與鎖機制

> **版本基準**：MySQL 8.4 LTS 與 MySQL 9.7 LTS
> **實測狀態**：2026-12-26 以官方映像檔 `mysql:8.4`（8.4.13）與 `mysql:9.7`（9.7.4）執行本章 SQL，並以雙工作階段重現 Gap Lock 阻塞與死鎖（`ERROR 1213`）；`SHOW ENGINE INNODB STATUS` 節錄仍為**示意輸出（尚未經本機 MySQL 實測）**，不提供 TPS、QPS 或延遲數值。

---

## 1. 本章定位與學習目標

- **預估學習時間**：2～3 週
- **在學習路徑中的位置**：第 4 章解決「單條查詢怎麼跑得快」，本章進一步揭開 InnoDB 儲存引擎的黑盒子，回答最關鍵的系統工程問題——「當幾百位使用者同時讀寫、甚至伺服器突然斷電當機時，MySQL 憑什麼保證資料不會錯亂也不會憑空消失？」

完成本章後，你應該能做到：

1. 正確使用交易（Transaction）指令，說出 ACID 四大特性與 DDL 隱式提交的風險。
2. 解釋四種交易隔離級別（Isolation Level）與髒讀、不可重複讀、幻讀的關係，並能畫出 InnoDB 的 MVCC 運作流程（`Read View`、`Undo Log`、`DB_TRX_ID`、`DB_ROLL_PTR`），區分快照讀（Snapshot Read）與當前讀（Current Read）。
3. 區分表鎖、意向鎖（IS / IX）、列鎖（Row Lock）以及 Record Lock / Gap Lock / Next-Key Lock 的行為差異，並會用 `SHOW ENGINE INNODB STATUS` 與 `performance_schema.data_locks` 排查鎖等待與死鎖。
4. 說明 Buffer Pool（young / old 改良 LRU、Change Buffer）、Redo Log（WAL 與 `innodb_redo_log_capacity`）、Undo Log 與 Binlog（兩階段提交 2PC 與雙 1 設定）如何分工協作。
5. 清楚辨別叢集索引（Clustered Index）與二級索引（Secondary Index），並能推論為何 InnoDB 主鍵建議「遞增且簡短」。

---

## 2. 先備知識與本章對應資源

### 先備知識

- 熟悉基本 `SELECT`、`INSERT`、`UPDATE`、`DELETE` 與多表 `JOIN` 操作（見第 1 章）。
- 理解 B+ Tree 索引結構、覆蓋索引與回表（見第 4 章）。

### 本章對應專案資源

- 實作腳本：[05-innodb-transactions-and-locks.sql](#/database/mysql/labs/05-innodb-transactions-and-locks)（測試庫：`mysql_lab_ch05`）
- 實作庫說明：[labs/README.md](#/database/mysql/labs/overview)
- 跨章速查：[explain-and-indexing.md](#/database/mysql/cheatsheets/explain-and-indexing)、[mysql-pitfalls.md](#/database/mysql/cheatsheets/mysql-pitfalls)

### 外部延伸閱讀資源（白名單）

- [小林 coding — MySQL 圖解專欄](https://www.xiaolincoding.com/mysql/index/index_interview.html) — 以大量流程圖解說索引、交易、鎖與日誌系統。（**提醒**：該網站為**簡體中文**內容，閱讀時請對照台灣術語，並將其用語對應回本章使用的「交易、回復、列鎖、主從複寫、欄位、日誌」等台灣慣用術語。）
- [MySQL Reference Manual](https://dev.mysql.com/doc/) — 請參閱對應版本（8.4 / 9.7）手冊中的 Chapter 17 The InnoDB Storage Engine 章節。
- [Jeremy Cole — The Basics of InnoDB Space File Layout](https://blog.jcole.us/2013/01/03/the-basics-of-innodb-space-file-layout/) — 經典的 InnoDB 實體檔案與頁結構佈局底層解析文章。

---

## 3. 核心概念逐段教學

### 5.1 交易（Transaction）與 ACID

#### 淺白比喻與為什麼需要它

想像「A 帳戶轉帳 1,000 元給 B 帳戶」這個動作：第一步是 A 扣 1,000 元，第二步是 B 加 1,000 元。如果沒有交易機制，當第一步執行完、第二步執行前伺服器剛好當機，就會出現「A 的錢不見了、B 也沒收到」的災難。

**交易（Transaction）**就像一個「**全部成功才算數，任何一步失敗就整包作廢**」的密封信封。

#### 精準原理：ACID 四大特性

| 特性 | 中文名稱 | 核心意義 | InnoDB 主要實現機制 |
| --- | --- | --- | --- |
| **A** | **原子性（Atomicity）** | 交易中的所有操作要麼全部成功，要麼全部失敗回復（Rollback） | **Undo Log** |
| **C** | **一致性（Consistency）** | 交易前後，資料庫必須維持合法的業務與完整性狀態（如餘額不為負、外鍵正確） | 原子性＋隔離性＋持久性＋約束條件（`CHECK` / `FK` / 應用程式邏輯） |
| **I** | **隔離性（Isolation）** | 多個同時執行的交易彼此互不干擾（依隔離級別決定程度） | **MVCC（多版本並行控制）＋ 鎖機制** |
| **D** | **持久性（Durability）** | 交易一旦 `COMMIT` 成功，即使立刻斷電也不會遺失 | **Redo Log（WAL）＋ 雙 1 刷盤設定** |

#### 可執行 SQL 範例：基本交易與儲存點（`SAVEPOINT`）

本章與實作腳本 [05-innodb-transactions-and-locks.sql](#/database/mysql/labs/05-innodb-transactions-and-locks) 使用銀行帳戶表 `accounts` 與庫存表 `inventory`。

```sql
-- 標準轉帳交易（MySQL 預設 autocommit = 1，顯式開啟交易後才會整包提交或回復）
START TRANSACTION;

UPDATE accounts
SET balance = balance - 1000.00
WHERE account_no = 'ACC-001' AND balance >= 1000.00;

UPDATE accounts
SET balance = balance + 1000.00
WHERE account_no = 'ACC-002';

INSERT INTO transfer_logs (from_account_id, to_account_id, amount, memo)
VALUES (1, 2, 1000.00, '正常轉帳範例');

-- 確認所有步驟皆如預期，才正式提交
COMMIT;
```

若中途想取消整筆交易，執行 `ROLLBACK;`；若只想回復到交易內某個中間狀態，可使用 `SAVEPOINT`：

```sql
START TRANSACTION;

UPDATE inventory SET stock = stock - 1 WHERE sku = 'SKU-KEYBOARD';
SAVEPOINT sp_after_keyboard;

UPDATE inventory SET stock = stock - 5 WHERE sku = 'SKU-MOUSE';
-- 發現滑鼠數量填錯，只回復到 sp_after_keyboard，保留鍵盤扣庫存
ROLLBACK TO SAVEPOINT sp_after_keyboard;

RELEASE SAVEPOINT sp_after_keyboard;
COMMIT;
```

*(註：`BEGIN;` 與 `START TRANSACTION;` 在互動操作中效果相近；若需要同時指定快照模式，如 `START TRANSACTION WITH CONSISTENT SNAPSHOT;`，則需使用 `START TRANSACTION`。)*

#### 常見誤區與 MySQL 8.4 / 9.7 版本提醒

- **誤區 1（重大地雷）：以為交易內執行 DDL 也能 `ROLLBACK`**。
  - 在 MySQL 中，**所有 DDL 語句（如 `CREATE TABLE`、`ALTER TABLE`、`DROP TABLE`、`TRUNCATE TABLE`）都會觸發隱式提交（Implicit Commit）**！換句話說，只要你在交易中途執行了 `ALTER TABLE`，前面還沒提交的 `UPDATE` 就會被強制提交，再也無法回復。
- **誤區 2**：忘記檢查 `UPDATE ... WHERE balance >= 1000.00` 的受影響列數（`ROW_COUNT()`）。即使餘額不足導致第一條只影響 0 列，SQL 不會發生錯誤，第二條加錢仍可能照跑；實務上務必在應用程式檢查受影響列數或配合 `CHECK` 約束。
- **版本提醒（8.4 / 9.7 LTS）**：`CHECK` 約束在 MySQL 8.0.16 起正式強制生效（5.7 以前會被忽略），本章 `accounts` 表使用 `CHECK (balance >= 0)` 即可由資料庫層把關。

---

### 5.2 隔離級別與 MVCC

#### 淺白比喻與為什麼需要它

想像你在圖書館查閱一本財務帳本，同時會計正在另一張桌子修改數字：
- 如果你看到他「還沒寫完、等一下又擦掉」的草稿 → **髒讀（Dirty Read）**。
- 如果你同一趟閱讀裡，第一次翻第 5 頁是 100 元，過一秒再翻一次變成 200 元（他剛改完交卷了）→ **不可重複讀（Non-repeatable Read）**。
- 如果你第一次統計「金額大於 100 元的帳目」有 3 筆，再統計一次突然多出第 4 筆（他剛新增了一筆並交卷）→ **幻讀（Phantom Read）**。

#### 精準原理一：SQL 標準四種隔離級別

| 隔離級別（Isolation Level） | 髒讀（Dirty Read） | 不可重複讀（Non-repeatable Read） | 幻讀（Phantom Read） |
| --- | --- | --- | --- |
| `READ UNCOMMITTED`（讀取未提交） | 可能發生 | 可能發生 | 可能發生 |
| `READ COMMITTED`（讀取已提交，RC） | 不會發生 | 可能發生 | 可能發生 |
| **`REPEATABLE READ`（可重複讀，RR — MySQL 預設）** | 不會發生 | 不會發生 | 快照讀通常避免；**當前讀配合 Next-Key Lock 防止** |
| `SERIALIZABLE`（序列化） | 不會發生 | 不會發生 | 不會發生（讀寫廣泛加鎖，並行度最低） |

#### 精準原理二：MVCC（多版本並行控制）怎麼運作？

InnoDB 之所以能讓「讀不阻塞寫、寫不阻塞讀」，靠的就是 **MVCC（Multi-Version Concurrency Control，多版本並行控制）**。它像幫每一列資料保留了一串「歷史版本修訂紀錄」：

1. **三個隱藏欄位**：InnoDB 會在每筆叢集索引資料列裡自動維護：
   - `DB_TRX_ID`：最後修改這筆資料列的交易 ID（6 bytes）。
   - `DB_ROLL_PTR`：回復指標（Rollback Pointer，7 bytes），指向 **Undo Log** 中的上一個歷史版本，串成一條**版本鏈（Version Chain）**。
   - `DB_ROW_ID`：僅在資料表沒有任何顯式主鍵與非空唯一索引時自動產生（6 bytes）。
2. **`Undo Log` 版本鏈**：每次更新資料列時，舊值會被寫進 Undo Log，新資料列的 `DB_ROLL_PTR` 指回舊版本。
3. **`Read View`（一致性讀檢視）**：當執行快照讀時，InnoDB 會建立一張「拍快照瞬間有哪些活躍交易還沒提交」的名單：
   - `m_ids`：建立 Read View 當下尚未提交的活躍交易 ID 清單。
   - `min_trx_id`：`m_ids` 中的最小值。
   - `max_trx_id`：系統下一個即將分配的交易 ID（**並非** `m_ids` 的最大值加一）。
   - `creator_trx_id`：建立這個 Read View 的交易自身 ID。

判斷某一版本的 `DB_TRX_ID` 對我「看不看得到」的規則：
1. 若 `DB_TRX_ID == creator_trx_id` → ✅ 自己改的，看得到。
2. 若 `DB_TRX_ID < min_trx_id` → ✅ 拍快照前就已提交，看得到。
3. 若 `DB_TRX_ID >= max_trx_id` → ❌ 拍快照後才啟動的交易，看不到，沿 `DB_ROLL_PTR` 往舊版本找。
4. 若介於 `min_trx_id` 與 `max_trx_id` 之間：若存在於 `m_ids`（當時未提交）→ ❌ 看不到，繼續往舊版本找；不在 `m_ids` → ✅ 當時已提交，看得到。

```mermaid
sequenceDiagram
    participant RC as READ COMMITTED 模式
    participant RR as REPEATABLE READ 模式（預設）
    participant MVCC as Read View + Undo 版本鏈

    Note over RC,RR: 每次執行一般 SELECT（快照讀）
    RC->>MVCC: 第 1 次 SELECT：產生新的 Read View #1
    RC->>MVCC: 第 2 次 SELECT：再產生新的 Read View #2（看得到剛 COMMIT 的交易）
    RR->>MVCC: 第 1 次 SELECT：產生 Read View #1
    RR->>MVCC: 第 2 次 SELECT：重用 Read View #1（維持一致快照）
```

> **`READ COMMITTED` 與 `REPEATABLE READ` 在 MVCC 上最核心的差別**：就是 **Read View 產生的時機**！
> - `RC`：**每執行一次快照讀**就重新建立一個 Read View。
> - `RR`：**只在交易內第一次執行快照讀時**建立 Read View，之後一路沿用。

#### 精準原理三：快照讀（Snapshot Read）vs 當前讀（Current Read）

這是最容易混淆的觀念，請務必分清楚：

- **快照讀（Snapshot Read）**：普通的 `SELECT ... FROM ...`（不加鎖）。透過 MVCC 讀取歷史版本，不會加列鎖，也不會被別人的寫入鎖擋住。
- **當前讀（Current Read）**：讀取資料的「**最新已提交版本**」，並且會**加鎖**保護！包含：
  - `SELECT ... FOR UPDATE`
  - `SELECT ... FOR SHARE`（取代舊寫法 `LOCK IN SHARE MODE`）
  - `INSERT`、`UPDATE`、`DELETE`（修改資料前當然必須先讀最新版並鎖住）

> [!WARNING]
> **經典陷阱：「為什麼我在 RR 隔離級別下還是遇到了幻讀？」**
> 如果你在同一個 RR 交易內：第 1 次用快照讀 `SELECT` 看到 2 筆，接著其他交易插入第 3 筆並提交，然後你執行了一次當前讀（例如 `UPDATE` 不小心改到了新插入的那筆，更新了該列的 `DB_TRX_ID` 為自己），接下來你第 2 次快照讀就會因為「自己改的資料列看得到」，突然冒出第 3 筆！解決辦法是：需要強一致更新前，一開始就用 `SELECT ... FOR UPDATE` 做當前讀，搭配 Next-Key Lock 鎖住範圍。

#### 可執行 SQL 範例：檢視與切換隔離級別

```sql
-- 查詢目前全域與工作階段的隔離級別（預設應為 REPEATABLE-READ）
SELECT @@GLOBAL.transaction_isolation, @@SESSION.transaction_isolation;

-- 僅在目前工作階段示範切換為 READ-COMMITTED（影響下一個交易）
SET SESSION transaction_isolation = 'READ-COMMITTED';
-- 切回預設
SET SESSION transaction_isolation = 'REPEATABLE-READ';
```

*(註：請勿使用已在 MySQL 8.0 移除的舊變數名稱 `tx_isolation`！)*

#### 常見誤區與 MySQL 8.4 / 9.7 版本提醒

- **誤區**：「`START TRANSACTION` 一執行就立刻拍好快照了。」錯！只有執行**第一個快照讀語句**時才會建立 Read View（除非你明確使用 `START TRANSACTION WITH CONSISTENT SNAPSHOT`）。
- **版本提醒（8.4 / 9.7 LTS）**：統一使用 `transaction_isolation` 與 `transaction_read_only`（舊名 `tx_isolation`、`tx_read_only` 已移除）；共用鎖語法建議使用 `FOR SHARE` 而非 `LOCK IN SHARE MODE`（`FOR UPDATE` / `FOR SHARE` 也支援 8.0+ 的 `NOWAIT` 與 `SKIP LOCKED`）。

---

### 5.3 鎖機制與死鎖排查

#### 淺白比喻與為什麼需要它

如果 MVCC 負責讓「純讀取」互不打擾，那「**大家都要修改同一份資料**」時就必須靠**鎖（Lock）**來排隊。你可以把鎖想成會議室門鎖：
- **表鎖（Table Lock）**：把整層辦公室鎖起來，安全但所有人都在門口乾等。
- **列鎖（Row Lock）**：只鎖住你正在改的那一張辦公桌，其他人可以繼續改別張桌子。
- **意向鎖（Intention Lock）**：在辦公室門口掛一塊小牌子「裡面有人鎖了某張桌子」，這樣想鎖整層樓的管理員（表鎖）不用一張張巡查桌子，看門口牌子就知道要等。

#### 精準原理一：鎖的粒度與意向鎖（IS / IX）

- **表級鎖（Table-level Lock）**：如 `LOCK TABLES`、Metadata Lock（MDL，詳見第 6 章 Online DDL）。
- **意向鎖（Intention Lock — 屬於表級鎖）**：由 InnoDB 自動管理，使用者無需手動加上：
  - **意向共享鎖（IS）**：交易打算對某些資料列加共享列鎖（S 鎖）前，先在表上加 IS。
  - **意向獨占鎖（IX）**：交易打算對某些資料列加獨占列鎖（X 鎖）前，先在表上加 IX。
  - `IS` 與 `IX` 彼此**相容**（不同列可以各自加列鎖），只在與表級 S / X 鎖衝突時發揮快速判斷作用。
- **列鎖（Row-level Lock）**：InnoDB **鎖的其實是索引項目**！如果查詢條件沒有命中任何可用的索引，InnoDB 掃描整個叢集索引時可能鎖住大量甚至全部資料列（看似像鎖整張表）。

#### 精準原理二：Record Lock、Gap Lock 與 Next-Key Lock

在預設的 `REPEATABLE READ` 下，InnoDB 的列鎖細分為三種（以本章 `lock_demo` 表主鍵 `1, 5, 10, 20, 30` 為例）：

| 鎖名稱 | 鎖住範圍 | 白話說明 |
| --- | --- | --- |
| **Record Lock（記錄鎖）** | 單一索引紀錄本身 | 例如只鎖住 `id = 10` 這一列 |
| **Gap Lock（間隙鎖）** | 索引紀錄之間的**開區間** | 例如 `(5, 10)`：不鎖 `5` 也不鎖 `10`，只禁止別人在中間 `INSERT` 像 `7` 這種新紀錄 |
| **Next-Key Lock（臨鍵鎖）** | **左開右閉區間**（Gap + Record） | InnoDB **預設加鎖單位**，例如 `(5, 10]`：同時鎖住間隙 `(5, 10)` 與紀錄 `10` |

**常見退化規則（`REPEATABLE READ` 下，簡化核心判斷）：**

1. **唯一索引等值查詢，且「命中」資料列**：Next-Key Lock 退化為 **Record Lock**（如 `WHERE id = 10 FOR UPDATE`，只鎖 `10`，不鎖間隙，別人仍可插入 `7` 或 `12`）。
2. **唯一索引等值查詢，但「找不到」資料列**：Next-Key Lock 退化為 **Gap Lock**（如 `WHERE id = 7 FOR UPDATE`，找不到 `7`，於是鎖住間隙 `(5, 10)`，防止別人插入 `7` 造成幻讀）。
3. **非唯一二級索引等值查詢或範圍查詢**：原則上以 Next-Key Lock 保護，並可能往後多鎖一段間隙（例如 `code = 20` 需防止在兩側再插入新的 `20`，因此除了鎖紀錄本身也會鎖住相鄰間隙）。

**為什麼 `READ COMMITTED`（RC）隔離級別通常沒有 Gap Lock？**
因為 RC 本來就允許不可重複讀與幻讀，不需要用 Gap Lock 來阻擋別人在間隙裡 `INSERT`（僅在**外鍵檢查**與**唯一鍵衝突檢查**時仍會短暫使用 Gap Lock）。因此部分對高並行寫入敏感、且能接受 RC 語意的業務會評估切換到 RC（需留意 Binlog 預設應使用 `ROW` 格式）。

#### 精準原理三：死鎖（Deadlock）成因與排查工具

**經典死鎖劇本（交叉等待）**：
- 工作階段 A 持有 `id = 1` 的 X 鎖，接著想鎖 `id = 5`；
- 工作階段 B 持有 `id = 5` 的 X 鎖，接著想鎖 `id = 1`；
- 雙方互等、誰也不放手，InnoDB 的死鎖偵測機制（`innodb_deadlock_detect = ON`）會主動挑一個代價較低的交易執行 **Rollback**（Error 1213），讓另一個交易得以繼續。

```mermaid
sequenceDiagram
    participant A as Session A
    participant DB as InnoDB 鎖管理器
    participant B as Session B

    A->>DB: UPDATE lock_demo SET ... WHERE id = 1（持有 X 鎖 id=1）
    B->>DB: UPDATE lock_demo SET ... WHERE id = 5（持有 X 鎖 id=5）
    A->>DB: UPDATE lock_demo SET ... WHERE id = 5（等待 B 釋放）
    B->>DB: UPDATE lock_demo SET ... WHERE id = 1（等待 A 釋放）
    DB-->>B: 偵測到循環等待！中止並回復（Error 1213）
    DB-->>A: 取得 id=5 鎖並完成更新
```

**預防死鎖的三大鐵律：**
1. 所有交易以**一致的順序**存取資料表與主鍵（例如一律先鎖小 `id` 再鎖大 `id`）。
2. **縮短交易時間**：絕不要在開啟交易後去呼叫外部 API 或等待使用者輸入。
3. 為 `WHERE` 條件建立正確索引，縮小鎖定範圍。

#### 可執行 SQL 範例：死鎖與鎖等待排查查詢

> **重要版本提醒**：舊文章常提到的 `INFORMATION_SCHEMA.INNODB_LOCKS` 與 `INFORMATION_SCHEMA.INNODB_LOCK_WAITS` **已於 MySQL 8.0 移除**！在 MySQL 8.4 LTS 與 9.7 LTS 中，請一律改用 **`performance_schema.data_locks`** 與 **`performance_schema.data_lock_waits`**。

```sql
-- 1. 查看目前執行中的交易
SELECT trx_id, trx_state, trx_started, trx_mysql_thread_id, trx_rows_locked, trx_query
FROM information_schema.INNODB_TRX;

-- 2. 查看目前持有的鎖與等待中的鎖（取代已移除的 INNODB_LOCKS）
SELECT
    ENGINE_TRANSACTION_ID,
    OBJECT_SCHEMA,
    OBJECT_NAME,
    INDEX_NAME,
    LOCK_TYPE,
    LOCK_MODE,
    LOCK_STATUS,
    LOCK_DATA
FROM performance_schema.data_locks
WHERE OBJECT_SCHEMA = 'mysql_lab_ch05';

-- 3. 查看誰正在擋住誰（取代已移除的 INNODB_LOCK_WAITS）
SELECT
    r.REQUESTING_ENGINE_TRANSACTION_ID AS waiting_trx_id,
    r.BLOCKING_ENGINE_TRANSACTION_ID   AS blocking_trx_id,
    w.LOCK_DATA                        AS waiting_lock_data
FROM performance_schema.data_lock_waits AS r
JOIN performance_schema.data_locks AS w
  ON r.REQUESTING_ENGINE_LOCK_ID = w.ENGINE_LOCK_ID;

-- 4. 查看最近一次偵測到的死鎖詳情（需 PROCESS 權限）
SHOW ENGINE INNODB STATUS;
```

> 示意輸出（尚未經本機 MySQL 實測）— `SHOW ENGINE INNODB STATUS` 中 `LATEST DETECTED DEADLOCK` 區塊摘錄

```text
------------------------
LATEST DETECTED DEADLOCK
------------------------
*** (1) TRANSACTION:
TRANSACTION 42101, ACTIVE 8 sec starting index read
mysql tables in use 1, locked 1
LOCK WAIT 2 lock struct(s), heap size 1128, 1 row lock(s)
UPDATE lock_demo SET label = 'A2' WHERE id = 5
*** (1) HOLDS THE LOCK(S):
RECORD LOCKS space id 45 page no 4 n bits 72 index PRIMARY of table `mysql_lab_ch05`.`lock_demo` trx id 42101 lock_mode X locks rec but not gap
*** (1) WAITING FOR THIS LOCK TO BE GRANTED:
RECORD LOCKS space id 45 page no 4 n bits 72 index PRIMARY of table `mysql_lab_ch05`.`lock_demo` trx id 42101 lock_mode X locks rec but not gap
*** (2) TRANSACTION:
TRANSACTION 42102, ACTIVE 5 sec starting index read
UPDATE lock_demo SET label = 'B2' WHERE id = 1
*** WE ROLL BACK TRANSACTION (2)
```

*(判讀重點：看到 `locks rec but not gap` 代表是純 Record Lock；看到 `locks gap before rec` 代表 Gap Lock；沒寫 `rec but not gap` 也沒寫 `gap before rec` 的記錄鎖通常是 Next-Key Lock。)*

---

### 5.4 日誌系統與緩衝池（Buffer Pool）

#### 淺白比喻與為什麼需要它

想像一間忙碌的餐廳櫃檯：
- **緩衝池（Buffer Pool）**：櫃檯手邊的「常用食材保溫盒」——常賣的資料直接放在記憶體裡，不用每次都跑去後面冷凍庫（磁碟）。
- **Redo Log（重做日誌）**：店員每接一筆單就先在收銀紙捲（**順序寫入**）記一筆，不用立刻跑去翻改厚重的總帳本（**隨機寫入**）；就算突然停電，來電後對著紙捲就能補回所有已收款的訂單。這叫做 **WAL（Write-Ahead Logging，預寫式日誌）**。
- **Undo Log（回復日誌）**：橡皮擦加上舊稿副本，負責把做到一半的訂單復原，也支援 MVCC 讓別人看舊版本。
- **Binlog（二進位日誌）**：Server 層的「總店營業歸檔紀錄」，用來做**時間點復原（PITR）**與**主從複寫（Replication）**。

#### 精準原理一：Buffer Pool（改良 LRU 與 Change Buffer）

1. **改良式 LRU（Least Recently Used）清單**：
   - 傳統 LRU 有個大缺點：如果有人突然跑了一次全表掃描，大量冷資料湧進來會把熱資料全部擠出記憶體（**快取汙染**）。
   - InnoDB 把 LRU 鏈結串列切成兩區：**`young` 區（熱區，預設約占 5/8）** 與 **`old` 區（冷區，預設由 `innodb_old_blocks_pct = 37` 控制，約 3/8）**。
   - 新讀入的資料頁會先放進 **`old` 區的頭部**；只有當這個頁在 `old` 區停留超過 **`innodb_old_blocks_time`（預設 1000 毫秒）** 後**再次被存取**，才會被晉升到 `young` 區頭部！如此一來，一次性全表掃描只會刷過 `old` 區，保護了熱資料。
2. **Change Buffer（變更緩衝區）**：
   - 當你要 `INSERT` / `UPDATE` / `DELETE` 某個**非唯一二級索引**，但目標索引頁剛好不在 Buffer Pool 中時，InnoDB 不急著先花一次隨機磁碟 I/O 把該頁讀上來，而是先把變更暫記在 Buffer Pool 內的 **Change Buffer**（同時寫 Redo Log 保安全）；等未來真的有查詢把該頁讀進記憶體時，才一次合併（Merge）。
   - *(補充：唯一索引不適用 Change Buffer，因為寫入當下必須立即確認該鍵值沒有重複，無可避免要檢查索引頁。)*
   - **版本提醒**：`innodb_change_buffering` 的預設值依版本而異——8.0 為 `all`，**8.4 改為 `none`（預設不使用 Change Buffer）**，9.7 實測又是 `all`。請用 `SHOW VARIABLES LIKE 'innodb_change_buffering';` 確認自己的環境，不要假設它一定有作用。

#### 精準原理二：Redo Log、Undo Log 與 Binlog 關鍵參數

| 日誌 | 歸屬層級 | 主要職責 | 寫入特性與關鍵參數（8.4 / 9.7 LTS） |
| --- | --- | --- | --- |
| **Redo Log** | InnoDB 引擎層 | 崩潰復原（Crash Recovery），保證持久性（D） | 實體頁變更日誌、循環寫入。**`innodb_redo_log_capacity`**（預設 **100 MB**，可線上動態調整，**取代已棄用的 `innodb_log_file_size` 與 `innodb_log_files_in_group`**） |
| **Undo Log** | InnoDB 引擎層 | 交易回復（Rollback，保證原子性 A）與 MVCC 版本鏈 | 邏輯反向操作；由背景 Purge 執行緒在無 Read View 參照後回收 |
| **Binlog** | MySQL Server 層 | **主從複寫（Replication）**、備份後的時間點復原（PITR） | 邏輯日誌（建議使用 `ROW` 格式）、追加寫入 |

**`innodb_flush_method` 刷盤方式（防止雙重快取）：**
- **MySQL 8.4 LTS Linux 預設**：`O_DIRECT`（繞過作業系統 Page Cache 直接寫磁碟，避免 Buffer Pool 與 OS 快取重複存放同一份資料頁）。
- **MySQL 8.4 LTS Windows 預設**：`unbuffered`。

#### 精準原理三：兩階段提交（Two-Phase Commit, 2PC）與「雙 1」設定

為什麼需要 **2PC**？因為 Redo Log 在 InnoDB 層、Binlog 在 Server 層。如果先寫完 Redo 就當機，本機資料有改但複本節點沒收到，主從資料就分叉；反過來先寫 Binlog 就當機，複本節點有這筆但本機卻沒這筆！

```mermaid
sequenceDiagram
    participant E as InnoDB 執行緒
    participant R as Redo Log（引擎層）
    participant B as Binlog（Server 層）

    E->>R: 1. 寫入 Redo Log，標記狀態為 prepare（第一階段）
    R-->>E: 準備完成
    E->>B: 2. 寫入 Binlog 並刷盤（fsync）
    B-->>E: Binlog 持久化完成
    E->>R: 3. 將 Redo Log 標記為 commit（第二階段）
    R-->>E: 交易提交完成，回應用戶端
```

**崩潰復原判斷邏輯**：
- 若 Redo Log 為 `prepare` 且 **Binlog 完整存在該交易**：自動補提交（Commit），本機與複本一致。
- 若 Redo Log 為 `prepare` 且 **Binlog 缺失**：直接回復（Rollback），本機與複本一致。

**正式環境「雙 1」高安全設定：**
- **`innodb_flush_log_at_trx_commit = 1`**：每次 `COMMIT` 都將 Redo Log 寫入並 `fsync` 落盤（設為 `0` 或 `2` 雖可減少刷盤次數，但當機可能遺失約 1 秒內的已提交資料）。
- **`sync_binlog = 1`**：每次 `COMMIT` 都將 Binlog 同步 `fsync` 落盤（確保主從複寫與時間點復原不丟交易）。

#### 可執行 SQL 範例：檢視 InnoDB 核心參數

```sql
SHOW VARIABLES WHERE Variable_name IN (
    'innodb_buffer_pool_size',
    'innodb_old_blocks_pct',
    'innodb_old_blocks_time',
    'innodb_change_buffering',
    'innodb_redo_log_capacity',
    'innodb_flush_method',
    'innodb_flush_log_at_trx_commit',
    'sync_binlog'
);
```

#### 常見誤區與 MySQL 8.4 / 9.7 版本提醒

- **誤區**：「還在設定檔寫 `innodb_log_file_size` 與 `innodb_log_files_in_group` 調 Redo Log 大小。」這兩個參數在 8.4 已棄用、**在 9.7 已移除**（MySQL 8.0.30 起改為 `innodb_redo_log_capacity`，於 8.4 / 9.7 LTS 應統一使用 `innodb_redo_log_capacity`，而且不用重啟 MySQL 即可用 `SET GLOBAL` 動態調整，如 `SET GLOBAL innodb_redo_log_capacity = 536870912;` 代表 512 MB）。
- **誤區**：「有了 `innodb_buffer_pool_size` 調越大越好。」通常專屬資料庫伺服器會分配實體記憶體的一定比例（需保留足夠空間給作業系統、連線執行緒緩衝區與其他行程），絕不可設到讓 OS 觸發 OOM Killer。

---

### 5.5 叢集索引 vs 二級索引

#### 淺白比喻與為什麼需要它

- **叢集索引（Clustered Index）**：就像一本「**按學號順序裝訂好的學生資料冊**」——翻到索引那一頁，整份學生個人資料就貼在那一頁上，不用再找第二次。
- **二級索引（Secondary Index）**：就像另一份「**按姓名排列的通訊錄小抄**」——小抄上只有「姓名 → 學號」，想看完整地址與成績，必須拿著學號翻回那本資料冊（這就是第 4 章的**回表**）。

#### 精準原理：InnoDB 如何決定叢集索引？

在 InnoDB 中，每張資料表**有且僅有一棵**叢集索引 B+ Tree，葉節點存放**完整資料列**。主鍵的選擇優先順序為：
1. 若明確定義了 `PRIMARY KEY` → 就用它。
2. 否則選第一個「所有欄位皆為 `NOT NULL`」的 `UNIQUE` 索引。
3. 否則 InnoDB 會在內部自動建立一個隱藏的 6-byte `DB_ROW_ID` 欄位作為叢集索引。

```mermaid
flowchart TD
    SEC["二級索引：葉節點只存（索引欄位值, 主鍵 id）"]
    PK["叢集索引（PRIMARY KEY）：葉節點存放完整資料列"]
    SEC -->|"非覆蓋查詢時，拿主鍵 id 回表"| PK
```

#### 為什麼 InnoDB 主鍵強烈建議「遞增」且「簡短」？

1. **為什麼要遞增（例如 `BIGINT UNSIGNED AUTO_INCREMENT` 或具備時間序的有序 ID）？**
   - 如果主鍵是隨機字串（如毫無順序的 **UUIDv4**），每新增一筆資料都得插進 B+ Tree 中間某個位置；一旦目標 16 KB 資料頁已滿，InnoDB 就必須執行昂貴的**頁分裂（Page Split）**：搬移一半資料到新頁、重新調整指標，導致大量磁碟隨機寫入與頁面空間利用率下降（碎片化）。
   - 若主鍵單調遞增，新資料總是順著最後一個資料頁往後追加，寫滿才開新頁，幾乎不會觸發中間頁分裂，空間緊湊、插入順暢。
2. **為什麼要簡短？**
   - 記住：**表上每一個二級索引的葉節點，都必須附帶一份主鍵值！**
   - 假設一張表有 5 個二級索引，如果你把 36 bytes 的字串 UUID 當主鍵，這 5 個二級索引的**每一列**都要多存這幾十個位元組，整體索引體積膨脹，能塞進同一個 16 KB 資料頁的索引項目變少，樹可能長高、Buffer Pool 命中率也跟著下降。
   - 若用 `BIGINT UNSIGNED`（8 bytes），每個指標緊湊得多。（如果對外 API 不想暴露流水號，實務上常見做法是內部主鍵維持 `AUTO_INCREMENT`，另外加一個 `UNIQUE` 的 `public_id` / UUID 欄位給外部使用；或評估時間序 UUIDv7 的二進位 `BINARY(16)` 儲存方式。）

#### 常見誤區與 MySQL 8.4 / 9.7 版本提醒

- **誤區**：「沒設 `PRIMARY KEY` 也沒關係，反正 InnoDB 會幫忙生隱藏主鍵。」隱藏 `DB_ROW_ID` 採用全域序列計數，高並行插入時會有競爭問題，而且無法在應用層使用主鍵快速回表、不利主從複寫（Row 格式下無主鍵或唯一鍵會降低複本應用效率）。每張 InnoDB 表都應該明確定義 `PRIMARY KEY`！

---

## 4. 本章實作練習與自我檢核

### 實作練習指引

請開啟並執行 [05-innodb-transactions-and-locks.sql](#/database/mysql/labs/05-innodb-transactions-and-locks)（搭配 [labs/README.md](#/database/mysql/labs/overview)）：

1. 腳本會自動建立 `mysql_lab_ch05` 資料庫與 `accounts`、`inventory`、`transfer_logs`、`lock_demo` 四張資料表。
2. **單機直接執行區塊**：安全演練 `START TRANSACTION` / `COMMIT`、`ROLLBACK`、`SAVEPOINT`，並檢視 `transaction_isolation`、`innodb_redo_log_capacity`、`innodb_flush_method`、`innodb_flush_log_at_trx_commit`、`sync_binlog` 等關鍵參數。
3. **雙工作階段互動演練（放在註解區塊內）**：依指示開兩個終端機（Session A / Session B），親手重現：
   - MVCC 快照讀在 `REPEATABLE READ` vs `READ COMMITTED` 的差異；
   - `lock_demo` 的 Record Lock（`id = 10` 命中）與 Gap Lock（`id = 7` 未命中）；
   - 經典交叉死鎖，並透過 `performance_schema.data_locks`、`data_lock_waits` 與 `SHOW ENGINE INNODB STATUS` 讀懂鎖狀態與死鎖報告。

### 自我檢核題

1. **DDL 與交易**：若你在 `START TRANSACTION;` 後先執行了一筆 `UPDATE` 把帳戶餘額扣掉，接著執行 `ALTER TABLE` 新增欄位，最後才決定取消而輸入 `ROLLBACK;`——請問這筆 `UPDATE` 會被回復嗎？為什麼？

**參考解答**

**不會。** 在 MySQL 中，DDL 語句（如 `ALTER TABLE`、`CREATE TABLE`、`DROP TABLE`、`TRUNCATE TABLE`）會觸發**隱式提交（Implicit Commit）**，導致前面尚未提交的 `UPDATE` 已經被強制提交，後面的 `ROLLBACK` 無法將它回復。

2. **MVCC 與隔離級別**：在 MVCC 中，`READ COMMITTED` 與 `REPEATABLE READ` 最核心的差異是什麼？另外，快照讀與當前讀分別有哪些常見語句？

**參考解答**

- **Read View 建立時機不同**：`READ COMMITTED` 在交易內**每一次**執行快照讀時都會建立新的 Read View；`REPEATABLE READ` 只在**第一次**執行快照讀時建立，並一路沿用至交易結束。
- **快照讀**：不加鎖的一般 `SELECT`（讀取 MVCC 版本鏈）。
- **當前讀**：讀取最新版本並加鎖，包含 `SELECT ... FOR UPDATE`、`SELECT ... FOR SHARE`、`INSERT`、`UPDATE`、`DELETE`。

3. **鎖退化情境**：在 `REPEATABLE READ` 下，針對主鍵值為 `1, 5, 10, 20, 30` 的 `lock_demo` 表：
   - (A) `SELECT * FROM lock_demo WHERE id = 10 FOR UPDATE;`
   - (B) `SELECT * FROM lock_demo WHERE id = 7 FOR UPDATE;`
   這兩條各自會加什麼鎖？另一條工作階段分別執行 `INSERT INTO lock_demo VALUES (8, 25, 'x')` 會不會被擋住？

**參考解答**

- **(A)** 唯一索引等值查詢且**命中**資料列 → Next-Key Lock 退化為 **Record Lock**，只鎖住 `id = 10` 本身；另一個工作階段插入 `id = 8` **不會被擋住**。
- **(B)** 唯一索引等值查詢但**未命中**資料列 → Next-Key Lock 退化為 **Gap Lock**，鎖住開區間 `(5, 10)`；另一個工作階段插入 `id = 8` **會被擋住**。

4. **死鎖排查工具**：在 MySQL 8.4 / 9.7 中，過去 5.7 常用的 `INFORMATION_SCHEMA.INNODB_LOCKS` 還能不能查？應改用哪兩張表與哪條指令排查死鎖？

**參考解答**

不能，`INFORMATION_SCHEMA.INNODB_LOCKS` 與 `INNODB_LOCK_WAITS` 已於 MySQL 8.0 移除。在 8.4 / 9.7 中應改用：
- `performance_schema.data_locks`（檢視持有與等待的鎖）
- `performance_schema.data_lock_waits`（檢視誰擋住誰）
- `SHOW ENGINE INNODB STATUS;`（檢視 `LATEST DETECTED DEADLOCK` 區塊，需 `PROCESS` 權限）。

5. **日誌與雙 1**：為什麼 MySQL 同時有 Redo Log 與 Binlog 還需要「兩階段提交（2PC）」？另外，在 8.4 / 9.7 應該用哪個參數調整 Redo Log 容量，取代舊參數 `innodb_log_file_size`？

**參考解答**

- Redo Log 位於 InnoDB 引擎層（負責崩潰復原），Binlog 位於 Server 層（負責主從複寫與時間點復原）。若沒有兩階段提交（`prepare` → Binlog 落盤 → `commit`），任一時刻當機都可能導致兩份日誌不一致，使本機資料與複本節點分叉。搭配 `innodb_flush_log_at_trx_commit = 1` 與 `sync_binlog = 1`（雙 1）可把當機丟失風險降到最低。
- 應改用動態參數 **`innodb_redo_log_capacity`**（預設 100 MB），取代已棄用的 `innodb_log_file_size` 與 `innodb_log_files_in_group`。

6. **主鍵設計**：為什麼不建議在 InnoDB 中直接拿 36 字元的隨機字串 UUIDv4 當作資料表主鍵？

**參考解答**

- **非遞增**：隨機主鍵會讓新資料不斷插入 B+ Tree 中間頁，引發頻繁的**頁分裂（Page Split）**與碎片化，增加隨機磁碟 I/O。
- **不夠簡短**：InnoDB 的每個二級索引葉節點都會存放主鍵值，長字串主鍵會讓整張表的所有二級索引一起膨脹，降低 Buffer Pool 快取效率。

---

## 5. 前後章導覽

| 上一章 | 返回總覽 | 下一章 |
| --- | --- | --- |
| [第 4 章：索引原理與查詢效能調校](#/database/mysql/chapters/04-indexing-and-performance) | [課程總覽](#/database/mysql/overview) | [第 6 章：維運管理、備份與架構進階](#/database/mysql/chapters/06-operations-and-architecture) |
