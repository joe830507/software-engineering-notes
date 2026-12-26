上一章：[第 4 章：索引策略與查詢效能調校](#/database/postgresql/chapters/04-indexing-and-tuning) | [回總覽](#/database/postgresql/overview) | 下一章：[第 6 章：底層核心架構與新特性](#/database/postgresql/chapters/06-internals-and-features)

# 第 5 章：資料庫管理與日常維運（DBA 基礎）

> **白話學習目標**：學完本章後，你將能用「最小權限原則」替應用程式、唯讀報表與管理者分別建立安全帳號、避開危險的 `pg_hba.conf` 設定、熟練最輕量可靠的 `psql` 命令列工具，並能獨立執行 `pg_dump` / `pg_restore` 備份還原演練、排查連線數與鎖等待問題，從容處理線上慢查詢危機。

---

## 本章前置準備

在開始實作前，請確認以下環境條件：

1. **已建立練習資料庫「寶島選物（Formosa Select）」**：已依序執行 [`00_sample_schema.sql`](#/database/postgresql/sql/00-sample-schema) 與 [`01_sample_data.sql`](#/database/postgresql/sql/01-sample-data)。
2. **權限與環境提醒**：
   - 本章 **5.1 節的角色管理指令**（`CREATE ROLE`、`GRANT`、`REVOKE`、`ALTER DEFAULT PRIVILEGES`）需要具備超級使用者（Superuser）或 `CREATEROLE` 權限的帳號才能執行；瀏覽器 Playground 等受限環境可能不允許建立角色，建議在本機 PostgreSQL 或 Docker 練習容器實作。
   - **5.2 節的備份與還原指令**（`pg_dump`、`pg_restore`、`pg_dumpall`）需在**作業系統終端機（Bash / PowerShell）**執行，而不是在 `psql` 提示字元內執行。
   - **5.2 節的監控查詢**（`pg_stat_activity`、`pg_locks`、`pg_blocking_pids()`）為純 SQL，可直接執行觀察（若無足夠權限，部分欄位會顯示 `<insufficient privilege>`，屬正常保護機制）。
3. **搭配練習 SQL 檔**：本章 SQL 範例、角色演練（包在 `BEGIN; ... ROLLBACK;` 內避免殘留測試帳號）與監控查詢皆收錄於 [`ch05_practice.sql`](#/database/postgresql/sql/ch05-practice)。
4. **延伸速查表**：操作命令列時，可搭配 [psql 常用指令速查表](#/database/postgresql/cheatsheets/psql-commands) 隨時查閱。

---

## 5.1 角色、權限管理與 `psql` 命令列

### 白話比喻：公司大樓的門禁卡，而不是把萬能鑰匙發給每個人

剛開始開發時，很多人嫌麻煩，直接讓後端 API、排程腳本、BI 報表工具甚至工程師本機都用最高權限的 `postgres` 帳號連線。這就像把「整棟大樓的總管萬能鑰匙」發給工讀生、外包商與訪客——只要有一支程式有 SQL 注入漏洞，或有人手滑打錯一行 `DROP TABLE`，整座資料庫就會瞬間蒸發。

正確的做法是依**最小權限原則（Principle of Least Privilege）**發放不同的門禁卡：需要讀資料的人只能讀，需要寫訂單的 API 只能增刪改資料而不能刪表。

---

### Role 與 User 的觀念

在 PostgreSQL 中，**`Role`（角色）與 `User`（使用者）其實是同一個底層概念**，差別只在於有沒有 `LOGIN`（允許登入）屬性：

- **`CREATE USER app_user ...`** 本質上完全等於 **`CREATE ROLE app_user LOGIN ...`**。
- **`NOLOGIN` 角色**常用來當作「**群組角色（Group Role）**」，先把一組權限授予群組，再把真實登入帳號加入該群組，未來人員異動或輪替帳號時只需調整成員關係，管理起來非常乾淨。

#### 三類常見帳號分工（最小權限範例）

| 帳號類型 | 建議角色命名 | 是否允許登入 | 最小必要權限 |
| :--- | :--- | :---: | :--- |
| 管理 / 遷移帳號 | `formosa_migrator`（或 `db_owner`） | 是（部署時使用） | 擁有資料表、執行 DDL 結構變更（但**不是** `SUPERUSER`） |
| 應用程式帳號 | `formosa_app` | 是 | 僅對必要 Schema `USAGE`、對資料表 `SELECT/INSERT/UPDATE/DELETE`、對序列 `USAGE, SELECT` |
| 唯讀查詢 / BI 帳號 | `formosa_ro`（群組）+ `analyst_alice`（成員） | 群組否／成員是 | 僅 `USAGE` 與 `SELECT`，禁止任何寫入與 DDL |

---

### 建立角色、`GRANT`、`REVOKE` 與 `ALTER DEFAULT PRIVILEGES`

> [!IMPORTANT]
> **PostgreSQL 15+ 重大安全變更：`public` Schema 權限收緊**
> 從 **PostgreSQL 15 開始**，官方預設已**撤銷一般角色（`PUBLIC`）在 `public` schema 上的 `CREATE` 權限**，只有資料庫擁有者（Database Owner）可以在 `public` 內建表；這是為了防範惡意帳號建立同名物件劫持查詢路徑。在 PG 13–14 或自行管理的多租戶環境中，建議手動確認並執行 `REVOKE CREATE ON SCHEMA public FROM PUBLIC;`。

以下示範如何在 `formosa_select` 資料庫建立標準的「遷移擁有者 + 應用程式 + 唯讀群組」三層權限模型（在 `ch05_practice.sql` 中已包在 `BEGIN; ... ROLLBACK;` 避免留下測試角色）：

```sql
-- 需具備 SUPERUSER 或適當授權權限（請將範例密碼換成強密碼，實務勿硬編碼進版控）
-- 1. 建立角色：遷移帳號（擁有表）、唯讀群組（不可登入）、應用程式帳號、分析師帳號
CREATE ROLE formosa_migrator LOGIN PASSWORD 'replace_with_strong_pw_1';
CREATE ROLE formosa_ro NOLOGIN;
CREATE ROLE formosa_app LOGIN PASSWORD 'replace_with_strong_pw_2';
CREATE ROLE analyst_alice LOGIN PASSWORD 'replace_with_strong_pw_3';

-- 將分析師帳號加入唯讀群組
GRANT formosa_ro TO analyst_alice;

-- 2. 收緊預設公開權限（PG 15+ 預設已無 CREATE ON SCHEMA public，明確寫出更安全）
REVOKE CREATE ON SCHEMA public FROM PUBLIC;

-- 3. 授權連線與 Schema 存取（請將 formosa_select 替換為你的資料庫名稱）
-- GRANT CONNECT ON DATABASE formosa_select TO formosa_app, formosa_ro;
GRANT USAGE ON SCHEMA public TO formosa_app, formosa_ro;

--    遷移帳號要能在 public 建表（PG 15+ 不再預設開放），並接手既有資料表的擁有權，
--    否則它無法 ALTER / DROP 這些表，用它執行 pg_dump 也會 permission denied
--    （Identity 欄位的序列會跟著資料表一起轉移；此段請只在練習資料庫執行）
GRANT USAGE, CREATE ON SCHEMA public TO formosa_migrator;
DO $$
DECLARE
    t RECORD;
BEGIN
    FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
        EXECUTE format('ALTER TABLE public.%I OWNER TO formosa_migrator', t.tablename);
    END LOOP;
END;
$$;

-- 4. 針對「已經存在」的資料表與序列授權
GRANT SELECT ON ALL TABLES IN SCHEMA public TO formosa_ro;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO formosa_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO formosa_app;

-- 5. 設定「未來新建」物件的預設權限（極常漏掉的一步！）
--    必須指定 FOR ROLE <建表者>，未來由 formosa_migrator 建立的表與序列才會自動套用
ALTER DEFAULT PRIVILEGES FOR ROLE formosa_migrator IN SCHEMA public
    GRANT SELECT ON TABLES TO formosa_ro;

ALTER DEFAULT PRIVILEGES FOR ROLE formosa_migrator IN SCHEMA public
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO formosa_app;

ALTER DEFAULT PRIVILEGES FOR ROLE formosa_migrator IN SCHEMA public
    GRANT USAGE, SELECT ON SEQUENCES TO formosa_app;

-- 6. 欄位級權限正確做法：先撤銷整表 SELECT，再明確列出允許唯讀群組查詢的非敏感欄位（排除 salary）
REVOKE SELECT ON public.employees FROM formosa_ro;
GRANT SELECT (
    employee_id, employee_code, full_name, email,
    department_id, manager_id, job_title, hired_on, is_active
) ON public.employees TO formosa_ro;

-- 稽核紀錄表僅允許應用程式寫入/查詢，禁止竄改或刪除歷史紀錄
REVOKE UPDATE, DELETE ON public.audit_events FROM formosa_app;
```

> [!WARNING]
> **新手最常踩的兩個權限雷區**
> 1. **`ALTER DEFAULT PRIVILEGES` 只影響指定角色「未來建立」的物件**：它不會回頭修改既有的資料表，而且如果省略 `FOR ROLE formosa_migrator`，預設只會套用到「**執行該指令當下的角色**」（例如 `postgres`）日後建的表——結果之後 CI/CD 用 `formosa_migrator` 跑遷移建了新表，應用程式依然噴 `permission denied for table ...`！
> 2. **欄位級權限不會「從整表權限中挖洞」**：先 `GRANT SELECT ON public.employees` 再 `REVOKE SELECT (salary)` 並**不會**擋住 `salary` 查詢！正確做法是先 `REVOKE SELECT ON public.employees FROM formosa_ro;`，再明確列出允許查詢的欄位：`GRANT SELECT (employee_id, full_name, department_id, job_title) ON public.employees TO formosa_ro;`。

---

### `pg_hba.conf` 驗證安全提醒

`pg_hba.conf`（Host-Based Authentication 設定檔）決定「誰可以從哪個 IP、連到哪個資料庫、用什麼方式驗證身分」。

```text
# 格式：TYPE   DATABASE   USER          ADDRESS          METHOD

# 本機 Unix Socket 管理連線（peer：對齊作業系統帳號）
local   all             postgres                        peer

# ✅ 正確：TCP/IP 連線使用 scram-sha-256（現代加鹽雜湊驗證，優於舊式 md5）
host    formosa_select  formosa_app     10.0.0.0/24     scram-sha-256
hostssl all             all             0.0.0.0/0       scram-sha-256

# ❌ 嚴禁：千萬不要在 TCP/IP（host）使用 trust（免密碼直接登入！）
# host  all             all             0.0.0.0/0       trust
```

> [!WARNING]
> **關於 `pg_hba.conf` 的三個保命原則**
> 1. **絕對禁止對 TCP/IP（`host`）使用 `trust`**：`trust` 等於大門完全不上鎖，任何連得到 `5432` 連接埠的人都能直接用 `postgres` 登入。
> 2. **優先使用 `scram-sha-256`**：PostgreSQL 14+ 已預設採用 `scram-sha-256`，不要再新增舊式 `md5` 或明文 `password`。
> 3. **規則由上而下、第一條符合即生效（First Match Wins）**：修改後不會自動生效，必須執行 `SELECT pg_reload_conf();`（或系統層 `systemctl reload postgresql`）重新載入，且建議立刻開**第二個終端機**測試登入確認不會把自己鎖在門外。

---

### `psql` 命令列：工程師與 DBA 最可靠的文字工具

當線上系統卡死、圖形介面連不上或需要批次跑遷移腳本時，內建的 **`psql`** 是永遠最輕量可靠的武器。完整指令對照請見 [psql 常用指令速查表](#/database/postgresql/cheatsheets/psql-commands)。

#### 連線方式（以及安全提醒）

```bash
# 基本連線（輸入密碼時會由伺服器要求提示，無須加 -W）
psql -h localhost -p 5432 -U formosa_app -d formosa_select

# 批次執行腳本：遇到任何錯誤立刻停止（避免前面失敗後面繼續跑出災難！）
# 注意：此腳本會刪除並重建 11 張表，跑完要重新匯入資料，並重做上方步驟 6 的欄位級權限
psql -v ON_ERROR_STOP=1 -U formosa_migrator -d formosa_select -f docs/sql/00_sample_schema.sql
```

> [!TIP]
> **不要養成亂加 `-W` 或在指令列寫死密碼的習慣**：
> - `-W` 會強制要求互動輸入密碼，就算本機已設定免密的 `peer` 或 `~/.pgpass` 檔也會被逼著打密碼，在自動化腳本裡更會卡死。
> - 不要在共用主機用 `PGPASSWORD=... psql` 避免密碼外洩，自動化排程應使用權限設為 `chmod 600` 的 `~/.pgpass` 檔案。

#### 高頻元指令（Meta-commands，注意不加分號 `;`）

| 指令 | 功能說明 | 實戰小提醒 |
| :--- | :--- | :--- |
| `\l` | 列出伺服器內所有資料庫 | 加 `+`（`\l+`）可看大小與編碼 |
| `\c dbname` | 切換連線到另一個資料庫 | 例如 `\c formosa_select` |
| `\dn` | 列出目前資料庫所有 Schema | 加 `+` 可看擁有者與權限 |
| `\dt` | 列出目前 `search_path` 內的資料表 | `\dt+` 額外顯示表大小與註解（可看到 `00_sample_schema.sql` 寫的中文說明！） |
| `\di` | 列出所有索引 | `\di+` 可看索引磁碟大小，抓出肥大索引超好用 |
| `\d+ table_name` | 查看資料表完整結構 | 含欄位型別、預設值、約束、索引、觸發程序與註解 |
| `\du` | 列出所有角色（Role）與屬性 | 快速檢查誰誤拿到 `Superuser` 或 `Bypass RLS` |
| `\timing` | 切換顯示每條 SQL 的執行耗時 | 效能測試必開（顯示 `Time: 1.234 ms`） |
| `\x` | 切換直向擴展顯示（Expanded Display） | 欄位很多（如 `pg_stat_activity`）時改用 `\x auto` 超級好讀 |
| `\i path.sql` | 在目前 `psql` 連線中執行外部 SQL 檔 | 適合載入 `00_sample_schema.sql` 與 `01_sample_data.sql` |
| `\copy` | **用戶端** CSV 匯入 / 匯出 | 不需要超級使用者權限，讀寫的是**你本機電腦**的檔案（有別於伺服器端的 `COPY`） |

示範：用 `\copy` 安全匯出訂單報表到本機 CSV，以及開啟 `\timing` 與 `\x`：

```text
formosa_select=> \timing on
Timing is on.
formosa_select=> \copy (SELECT order_id, order_no, status, total_amount FROM public.orders WHERE status = 'pending' ORDER BY order_id) TO 'pending_orders.csv' WITH (FORMAT csv, HEADER true);
COPY 50
Time: 2.185 ms
```

---

## 5.2 備份、還原與監控排查

### 白話比喻：沒有演練過還原的備份，只是安慰劑

硬碟會故障、工程師會手滑執行沒有 `WHERE` 的 `DELETE`、升級腳本會跑一半失敗。就像買了火災保險卻沒檢查保單是否有效一樣，**只有定期把備份檔真正還原到獨立測試庫、並驗證筆數與查詢正常，才算是「真正的備份」。**

---

### 邏輯備份與還原：`pg_dump`、`pg_restore` 與 `pg_dumpall`

以下指令皆在**作業系統終端機（Bash / PowerShell）**執行。範例使用的 `formosa_migrator` 必須實際存在且擁有這些資料表（即已執行並保留 5.1 節的設定；`ch05_practice.sql` 會 `ROLLBACK`，不會留下角色）。若尚未建立，請先改用 `-U postgres`：

#### 1. `pg_dump` 三種常見備份方式

```bash
# 方式 A（最推薦日常邏輯備份）：Custom Format (-Fc)，內建壓縮且支援選擇性與並行還原
pg_dump -h localhost -U formosa_migrator -d formosa_select -Fc -f formosa_backup.dump

# 方式 B：Plain SQL 文字格式 (-Fp，預設)，可直接用文字編輯器閱讀或交給 psql 還原
pg_dump -h localhost -U formosa_migrator -d formosa_select -Fp -f formosa_backup.sql

# 方式 C：只備份單張資料表（例如異動前的 orders 安全快照）
pg_dump -h localhost -U formosa_migrator -d formosa_select -Fc -t public.orders -f orders_only.dump

# 方式 D：超大型資料庫想加速「備份」本身，可改用目錄格式 (-Fd) 搭配並行 (-j 4)
pg_dump -h localhost -U formosa_migrator -d formosa_select -Fd -j 4 -f formosa_backup_dir
```

#### 2. `pg_dumpall --globals-only`（千萬別漏掉這一步！）

> [!WARNING]
> **常見盲點：單庫 `pg_dump` 不包含角色（Role）與密碼！**
> `pg_dump` 只備份「單一資料庫內部的物件與資料」，不會備份伺服器層級的 `CREATE ROLE`、密碼與 Tablespace。災難重建新主機時，若只靠 `formosa_backup.dump`，還原會因為找不到 `formosa_app`、`formosa_ro` 而出現大量授權錯誤！務必定期另存全域物件：
> ```bash
> pg_dumpall -h localhost -U postgres --globals-only -f globals_roles.sql
> ```

#### 3. `pg_restore` 並行還原與**演練驗證 SOP**

```bash
# 步驟 1：建立乾淨的演練目標資料庫
createdb -h localhost -U postgres formosa_restore_test

# 步驟 2：先檢視備份檔目錄（TOC），確認檔案未損毀
pg_restore -l formosa_backup.dump | head -n 20
# Windows PowerShell 請改用：pg_restore -l formosa_backup.dump | Select-Object -First 20

# 步驟 3：若在全新主機重建，先還原全域角色（演練於同主機可跳過避免角色衝突）
# psql -v ON_ERROR_STOP=1 -h localhost -U postgres -f globals_roles.sql

# 步驟 4：使用 -j 4 並行還原（僅支援 -Fc 與 -Fd；遇到錯誤即報警檢視）
pg_restore -h localhost -U postgres -d formosa_restore_test -j 4 --exit-on-error formosa_backup.dump

# 步驟 5：驗證關鍵資料表筆數（orders 應為 1000、order_items 應為 2500、event_logs 應為 500）
psql -h localhost -U postgres -d formosa_restore_test -c "
SELECT 'orders' AS tbl, COUNT(*) FROM public.orders
UNION ALL SELECT 'order_items', COUNT(*) FROM public.order_items
UNION ALL SELECT 'event_logs', COUNT(*) FROM public.event_logs;"

# 步驟 6：確認演練通過後刪除暫存測試庫
dropdb -h localhost -U postgres formosa_restore_test
```

預期驗證輸出：

```text
     tbl     | count
-------------+-------
 orders      |  1000
 order_items |  2500
 event_logs  |   500
(3 rows)
```

> [!TIP]
> **補充說明**：若備份檔是用 Plain SQL 格式（`-Fp`）產生的，不要用 `pg_restore`，而應改用 `psql -v ON_ERROR_STOP=1 -d formosa_restore_test -f formosa_backup.sql` 還原。另注意：若資料庫包含大型生產資料需要「秒級時間點復原（PITR）」，只靠邏輯備份是不夠的，第 6 章會介紹底層的 WAL 實體備份與 PITR。

---

### 連線數管理（`max_connections` 與連線池概念）

PostgreSQL 採用**每個連線一個獨立後端行程（Process-per-Connection）**的架構。每開一條連線，就會佔用記憶體（通常數 MB 起跳）與作業系統排程成本。

如果隨手把 `max_connections` 調到 `2000` 讓幾十台微服務同時直連資料庫，一旦尖峰湧入，CPU 上下文切換（Context Switch）與鎖競爭反而會讓整體效能斷崖式崩潰！

正確做法是搭配**連線池（Connection Pooler，例如 PgBouncer 或應用程式端連線池）**，讓上千個前端請求排隊共用 **20～100 條**真正連到 PostgreSQL 的持久連線。可用以下 SQL 檢查目前連線數健康度：

```sql
SELECT
    current_setting('max_connections')::INTEGER AS max_conn,
    COUNT(*) FILTER (WHERE backend_type = 'client backend') AS current_client_conns,
    COUNT(*) FILTER (WHERE state = 'active' AND backend_type = 'client backend') AS active_queries,
    COUNT(*) FILTER (WHERE state = 'idle in transaction') AS idle_in_tx,
    ROUND(
        100.0 * COUNT(*) FILTER (WHERE backend_type = 'client backend')
        / current_setting('max_connections')::INTEGER,
        1
    ) AS usage_pct
FROM pg_stat_activity;
```

示意輸出：

```text
 max_conn | current_client_conns | active_queries | idle_in_tx | usage_pct
----------+----------------------+----------------+------------+-----------
      100 |                    6 |              1 |          0 |       6.0
(1 row)
```

> [!WARNING]
> **特別盯緊 `idle in transaction`！**
> 這代表某個程式下了 `BEGIN` 並執行了部分查詢或修改，之後卻**忘了 `COMMIT` 或 `ROLLBACK`**（例如在交易內卡著去呼叫慢速的外部 HTTP API）。它會默默咬住資料鎖不放，還會阻止 Vacuum 回收死元組，是線上事故的頭號隱形殺手！實務上強烈建議設定 `idle_in_transaction_session_timeout`（例如 `60s`）。

---

### 鎖等待排查：`pg_stat_activity`、`pg_locks` 與 `pg_blocking_pids()`

當用戶回報「點下結帳按鈕一直轉圈圈卡住」，很可能是某條查詢被另一條未提交的交易**鎖住（Lock Waiting）**。

#### 1. 一鍵找出誰卡住誰（最實戰的救火 SQL）

```sql
SELECT
    blocked.pid AS blocked_pid,
    blocked.usename AS blocked_user,
    pg_blocking_pids(blocked.pid) AS blocking_pids,
    now() - blocked.query_start AS blocked_duration,
    blocked.wait_event_type,
    blocked.wait_event,
    LEFT(blocked.query, 80) AS blocked_query,
    blocker.state AS blocker_state,
    now() - blocker.xact_start AS blocker_xact_age,
    LEFT(blocker.query, 80) AS blocker_query
FROM pg_stat_activity AS blocked
LEFT JOIN LATERAL unnest(pg_blocking_pids(blocked.pid)) AS b_pid ON TRUE
LEFT JOIN pg_stat_activity AS blocker ON blocker.pid = b_pid
WHERE cardinality(pg_blocking_pids(blocked.pid)) > 0
ORDER BY blocked.query_start ASC;
```

示意輸出（模擬一個 `idle in transaction` 交易改了訂單 1，導致另一個更新卡住）：

```text
 blocked_pid | blocked_user | blocking_pids | blocked_duration | wait_event_type | wait_event    | blocked_query                                | blocker_state       | blocker_xact_age | blocker_query
-------------+--------------+---------------+------------------+-----------------+---------------+----------------------------------------------+---------------------+------------------+----------------------------------------------
       18452 | formosa_app  | {18390}       | 00:00:42.118     | Lock            | transactionid | UPDATE public.orders SET status = 'shipped'  | idle in transaction | 00:02:15.402     | UPDATE public.orders SET status = 'paid' ...
(1 row)
```

#### 2. 深入檢視持鎖細節（`pg_locks`）

若需要看是哪張表、哪種鎖模式（例如 `AccessExclusiveLock` 代表有 DDL 正在等鎖或持鎖）：

```sql
SELECT
    l.pid,
    l.locktype,
    l.relation::regclass AS target_relation,
    l.mode,
    l.granted,
    a.state,
    LEFT(a.query, 60) AS query_snippet
FROM pg_locks AS l
INNER JOIN pg_stat_activity AS a ON a.pid = l.pid
WHERE NOT l.granted
   OR l.pid IN (
       SELECT unnest(pg_blocking_pids(pid))
       FROM pg_stat_activity
       WHERE cardinality(pg_blocking_pids(pid)) > 0
   )
ORDER BY l.granted ASC, l.pid;
```

> [!NOTE]
> **PostgreSQL 19+ 新監控檢視表預告**：PostgreSQL 19（2026 年 11 月發布）新增了 **`pg_stat_lock`**（累積統計各類鎖等待次數與耗時）與 **`pg_stat_recovery`**（追蹤備機復原進度）。若你使用的是 PG 19+，除了看「當下快照」的 `pg_locks`，還能直接從 `pg_stat_lock` 觀察長期的鎖爭用熱點。

---

### 溫和取消 vs 強制踢除：`pg_cancel_backend` vs `pg_terminate_backend`

確認抓到兇手 PID 後，請依照「**先溫和、後強制**」原則處理：

| 函數 | 底層訊號 | 效果 | 適用情境 |
| :--- | :--- | :--- | :--- |
| `SELECT pg_cancel_backend(pid);` | `SIGINT` | **只取消目前正在跑的那一條查詢**，保留連線不中斷 | 有人誤跑超大型報表查詢把 CPU 吃滿 |
| `SELECT pg_terminate_backend(pid);` | `SIGTERM` | **強制中斷整個資料庫連線**，並自動復原該連線未提交的交易 | 查詢對 cancel 無反應，或兇手處於 `idle in transaction` 卡死不放 |

> [!TIP]
> **安全實戰習慣**：執行 `pg_cancel_backend` 或 `pg_terminate_backend` 前，先確認 PID 對應的 `query`、`usename` 與 `application_name`，且不要對系統背景行程（如 `autovacuum`、`checkpointer`）亂下終止指令。同時，若你正在跑 DDL 變更（如 `ALTER TABLE`），建議先設短一點的逾時：`SET lock_timeout = '3s'; SET statement_timeout = '30s';`，避免 DDL 拿不到鎖時順便把後面整排正常請求全部堵死！

---

### 線上維運除錯 SOP（6 步救火流程圖）

```mermaid
flowchart TD
    S1["1. 收到告警: API 逾時或資料庫 CPU/連線飆高"]
    S2["2. 檢視總覽: 查 pg_stat_activity 連線數與 active / idle in tx"]
    S3{"是否有鎖等待? (pg_blocking_pids 非空)"}
    S4["3A. 找出阻塞源頭 PID 與 SQL (確認是否為 idle in transaction 或 DDL)"]
    S5["4A. 協調應用程式，先 pg_cancel_backend 無效再 pg_terminate_backend"]
    S6["3B. 找出執行最久的 SQL (檢查 wait_event_type: IO / CPU / Lock)"]
    S7["4B. 對慢查詢跑 EXPLAIN (BUFFERS)，緊急時先取消失控查詢"]
    S8["5. 恢復後根因改善: 補索引 / 調優 SQL / 設 timeout / 加連線池"]
    S9["6. 補寫檢討與監控告警，確認備份與還原機制正常"]

    S1 --> S2
    S2 --> S3
    S3 -->|"是"| S4
    S4 --> S5
    S5 --> S8
    S3 -->|"否"| S6
    S6 --> S7
    S7 --> S8
    S8 --> S9
```

---

## 實作檢核練習

以下練習可搭配 [`ch05_practice.sql`](#/database/postgresql/sql/ch05-practice) 操作與驗證。

### 練習 1：為新進資料分析師規劃最小權限
團隊新來一位資料分析師 `analyst_bob`，需求如下：
- 只能查詢 `public` schema 內的所有業務資料表（含未來新建的表），不能新增、修改或刪除任何資料。
- 未來團隊還會加入其他分析師，希望管理越簡單越好。

請寫出完整 SQL（假設未來負責建表的帳號是 `formosa_migrator`）。

**參考解答**

```sql
-- 1. 建立不可登入的唯讀群組（若已存在可跳過）與個人帳號
CREATE ROLE formosa_ro NOLOGIN;
CREATE ROLE analyst_bob LOGIN PASSWORD 'replace_with_strong_pw';
GRANT formosa_ro TO analyst_bob;

-- 2. 授權 Schema USAGE 與既有資料表 SELECT
GRANT USAGE ON SCHEMA public TO formosa_ro;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO formosa_ro;

-- 3. 關鍵：設定未來由 formosa_migrator 建立的新表自動授予 SELECT
ALTER DEFAULT PRIVILEGES FOR ROLE formosa_migrator IN SCHEMA public
    GRANT SELECT ON TABLES TO formosa_ro;
```

（若 `analyst_bob` 未來離職，只需停用或移除 `analyst_bob` 並回收群組關係，不必逐表修改權限。）

### 練習 2：判斷「已撤銷欄位權限卻仍能查到薪資」的陷阱
同事對 `formosa_ro` 執行了：

```sql
GRANT SELECT ON public.employees TO formosa_ro;
REVOKE SELECT (salary) ON public.employees FROM formosa_ro;
```

結果測試時，`analyst_bob` 執行 `SELECT salary FROM public.employees;` 竟然還是成功了！為什麼？該怎麼修？

**參考解答**

在 PostgreSQL 中，整表級的 `GRANT SELECT ON public.employees` 與欄位級權限是分開計算的，對已被整表授權的角色單獨執行 `REVOKE SELECT (salary)` **不會**把 `salary` 從整表權限中排除。

正確做法是先撤銷整表 `SELECT`，再**明確列出允許查詢的欄位**：

```sql
REVOKE SELECT ON public.employees FROM formosa_ro;
GRANT SELECT (
    employee_id, employee_code, full_name, email,
    department_id, manager_id, job_title, hired_on, is_active
) ON public.employees TO formosa_ro;
```

（實務上更推薦搭配建立不包含敏感欄位的 `VIEW`，讓授權與維護更容易。）

### 練習 3：災難復原少了什麼？
工程師每天凌晨都用 `pg_dump -Fc -d formosa_select -f backup.dump` 備份，覺得高枕無憂。某天正式機硬碟全毀，他在一台全新的 PostgreSQL 主機執行 `pg_restore` 後卻發現噴出一堆 `ERROR: role "formosa_app" does not exist`，請問漏了哪一步？該怎麼補救？

**參考解答**

單一資料庫的 `pg_dump` **不會**備份叢集（Cluster）層級的全域物件（如角色 `ROLE`、密碼、權限屬性與 Tablespace）。

正確做法是日常備份排程除了 `pg_dump -Fc`，也要同時執行：

```bash
pg_dumpall -h localhost -U postgres --globals-only -f globals_roles.sql
```

還原到新主機時，順序為：先用 `psql -v ON_ERROR_STOP=1 -f globals_roles.sql` 還原角色，再建立目標資料庫並用 `pg_restore -j 4` 還原資料庫內容，最後抽樣驗證筆數與應用程式連線。

### 練習 4：現場實測 `pg_blocking_pids()` 抓出鎖等待
如果你有兩個本機 `psql` 視窗，請試著重現一次鎖等待並用本章 SQL 抓出阻塞源頭：
1. **視窗 A**：`BEGIN; UPDATE public.orders SET status = 'paid' WHERE order_id = 1;`（先不 `COMMIT`！）
2. **視窗 B**：`UPDATE public.orders SET status = 'shipped' WHERE order_id = 1;`（會卡住等待）
3. **視窗 C**：執行 `ch05_practice.sql` 中的「找出誰卡住誰」監控 SQL，確認能否看到視窗 A 的 PID。
4. 最後記得在視窗 A 執行 `ROLLBACK;`，視窗 B 就會瞬間解除等待並完成（視窗 B 若也想復原可包在 `BEGIN; ... ROLLBACK;`）。

**參考解答**

視窗 C 執行後會看到 `blocked_pid` 為視窗 B 的 PID、`blocking_pids` 陣列包含視窗 A 的 PID、`wait_event_type = 'Lock'`、`wait_event = 'transactionid'`，且 `blocker_state = 'idle in transaction'`。

若在真實線上環境視窗 A 已無人管理或程式卡死，可確認影響範圍後在視窗 C 執行 `SELECT pg_terminate_backend(<視窗 A 的 PID>);` 強制釋放鎖。

---

## 延伸免費資源

- [PostgreSQL Tutorial（Neon 版）— Administration](https://neon.com/postgresql/administration)（系統化介紹角色管理、`psql` 與備份還原）
- [Snowflake Learn Postgres 與全日實作工作坊](https://www.snowflake.com/en/developers/postgres/learn-postgres-tutorials/)（實作導向的維運與管理課程）
- [roadmap.sh — PostgreSQL DBA 學習地圖](https://roadmap.sh/postgresql-dba)（對照檢視自己的 DBA 維運技能缺口）
- [PostgreSQL 正體中文使用手冊（PostgreSQL.TW）](https://docs.postgresql.tw/)（查閱「資料庫管理」、「備份與還原」及「用戶端驗證」章節）
- [Crunchy Data Postgres Playground](https://www.crunchydata.com/developers/playground)（瀏覽器免安裝練習 SQL 基礎與監控查詢）

---

上一章：[第 4 章：索引策略與查詢效能調校](#/database/postgresql/chapters/04-indexing-and-tuning) | [回總覽](#/database/postgresql/overview) | 下一章：[第 6 章：底層核心架構與新特性](#/database/postgresql/chapters/06-internals-and-features)
