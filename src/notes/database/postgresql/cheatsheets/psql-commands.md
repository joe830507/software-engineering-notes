[回總覽](#/database/postgresql/overview)

# `psql` 常用指令與備份還原速查表

`psql` 是 PostgreSQL 官方內建的命令列用戶端，輕量、穩定、支援腳本自動化，也是線上除錯最可靠的介面。本速查表整理日常連線、物件檢視、排版控制、計時除錯、匯入匯出、安全腳本與 `pg_dump`／`pg_restore` 常用組合，範例多以練習資料庫「寶島選物」（`public` schema）為對象。

> 延伸參考：[PostgreSQL 正體中文使用手冊（PostgreSQL.TW）](https://docs.postgresql.tw/) ｜ [PostgreSQL 官方英文文件](https://www.postgresql.org/docs/) ｜ [PostgreSQL Tutorial（Neon 版）— Administration](https://neon.com/postgresql/administration)

---

## 1. 連線參數與認證最佳實踐

### 1.1 常用連線旗標

| 旗標 | 說明 | 範例 |
| :--- | :--- | :--- |
| `-h` / `--host` | 主機名稱、IP 或 Unix Socket 目錄 | `psql -h localhost` |
| `-p` / `--port` | 連接埠（預設 `5432`） | `psql -p 5432` |
| `-U` / `--username` | 資料庫角色名稱（未指定時預設同系統帳號） | `psql -U app_reader` |
| `-d` / `--dbname` | 目標資料庫名稱（未指定時預設同角色名稱） | `psql -d formosa_select` |
| `-c` / `--command` | 執行單一 SQL 或 meta-command 後離開 | `psql -d formosa_select -c "\dt"` |
| `-f` / `--file` | 執行 SQL 腳本檔案 | `psql -d formosa_select -f docs/sql/00_sample_schema.sql` |
| `-X` / `--no-psqlrc` | 忽略個人 `~/.psqlrc` 設定（寫腳本建議加上） | `psql -X -f migrate.sql` |
| `--csv` | 以 CSV 格式輸出查詢結果（PG 12+） | `psql -d formosa_select --csv -c "SELECT * FROM public.departments"` |

完整連線範例（標準參數與 URI 兩種寫法）：

```bash
# 標準參數寫法
psql -h localhost -p 5432 -U postgres -d formosa_select

# Connection URI 寫法
psql "postgresql://app_reader@localhost:5432/formosa_select?sslmode=require"
```

### 1.2 不要亂加 `-W`（密碼提示陷阱）

> **重要提醒**：`psql -W`（`--password`）的作用是「**強制**在連線前要求手動輸入密碼」，即使伺服器使用 `peer`／憑證驗證，或本機已設定 `.pgpass` 免密碼檔，加上 `-W` 仍會卡住等待人工輸入。詳見 [PostgreSQL Wiki：Don't Do This](https://wiki.postgresql.org/wiki/Don't_Do_This)。

- **互動操作**：直接省略 `-W`。伺服器需要密碼時，`psql` 會自行提示輸入。
- **自動化腳本與日常多組連線**：改用密碼檔或環境變數。
  - Linux／macOS：`~/.pgpass`（權限必須設為 `chmod 600 ~/.pgpass`）
  - Windows：`%APPDATA%\postgresql\pgpass.conf`
  - 檔案格式：`hostname:port:database:username:password`
  - 常用環境變數：`PGHOST`、`PGPORT`、`PGUSER`、`PGDATABASE`、`PGAPPNAME`（方便在 `pg_stat_activity` 識別來源程式）

```text
# .pgpass 範例（localhost 的 formosa_select 資料庫）
localhost:5432:formosa_select:app_reader:your_strong_password
```

---

## 2. 資料庫、Schema 與物件檢視

所有以反斜線 `\` 開頭的指令稱為 **meta-command**，結尾不需要加分號 `;`。加上 `+` 通常會顯示更詳細的資訊（容量、註解、定義或權限）；加上 `S`（如 `\dtS`）會連同系統內建物件一起列出。

| 指令 | 功能說明 | 實務範例與補充 |
| :--- | :--- | :--- |
| `\l` / `\l+` | 列出所有資料庫（名稱、擁有者、編碼、Collation、容量） | 確認資料庫編碼是否為 `UTF8` |
| `\c dbname [user]` | 切換至另一個資料庫（可同時指定角色） | `\c formosa_select` |
| `\conninfo` | 顯示目前連線資訊（資料庫、角色、主機、埠號、SSL） | 動手改資料前先確認連對環境 |
| `\dn` / `\dn+` | 列出所有 Schema（`+` 含權限與註解） | 檢視 `public` 與業務自訂 Schema |
| `\dt` / `\dt+` | 列出資料表（`+` 顯示磁碟大小與 `COMMENT ON TABLE` 說明） | `\dt+ public.*`（檢視寶島選物 11 張表與容量） |
| `\di` / `\di+` | 列出索引（`+` 顯示大小與所屬資料表） | `\di+ public.orders*` |
| `\dv` / `\dv+` | 列出檢視表（View） | `\dv public.*` |
| `\dm` / `\dm+` | 列出實體化檢視表（Materialized View） | `\dm+ public.*` |
| `\df` / `\df+` | 列出函數與預存程序（`+` 顯示語言、安全性與程式碼） | `\df public.*` |
| `\du` / `\du+` | 列出角色（Role）與屬性（`Superuser`、`Bypass RLS` 等） | 稽核帳號是否遵守最小權限 |
| `\d 物件名稱` | 檢視資料表／檢視表／索引／序列結構（欄位、型別、約束、索引） | `\d public.orders` |
| `\d+ 物件名稱` | 進階檢視（額外顯示 Storage、壓縮方法、Statistics、註解、子表） | `\d+ public.order_items`（可見 `STORED` 產生欄位） |
| `\sf 函數名稱` | 輸出函數完整 `CREATE OR REPLACE FUNCTION` 原始碼 | `\sf public.sp_transfer_wallet`（第 3 章的範例程序，需先建立且未 `ROLLBACK`；`\sf+` 會顯示行號） |
| `\ef 函數名稱` | 在外部編輯器中直接開啟並修改函數定義 | 搭配環境變數 `PSQL_EDITOR` |
| `\h SQL關鍵字` | 查詢內建 SQL 語法說明 | `\h EXPLAIN`、`\h ALTER TABLE` |
| `\?` | 列出所有 `psql` meta-command 說明 | 忘記縮寫時直接查 |
| `\q` | 離開 `psql` | 亦可使用 `Ctrl+D` |

> 小技巧：檢視多張表時可用萬用字元搭配 schema，例如 `\dt public.order*` 只看 `orders` 與 `order_items`。

---

## 3. 輸出格式與排版控制

| 指令 | 作用 | 常用組合 |
| :--- | :--- | :--- |
| `\x` | 切換「擴展顯示」（垂直列出每一欄，適合欄位寬的表） | `\x on`、`\x off`、`\x auto`（僅在螢幕太寬時自動轉垂直） |
| `\pset 選項 值` | 調整排版參數 | 見下方常用清單 |
| `\a` | 切換「對齊／未對齊」模式（Aligned / Unaligned） | 搭配 `\t` 產出乾淨純文字供 Shell 串接 |
| `\t` | 切換「僅顯示資料列」（Tuples only，隱藏表頭與筆數列） | `\t on`、`\t off` |
| `\g` / `\gx` | 重新執行查詢；`\gx` 會以單次垂直模式顯示結果 | `SELECT * FROM public.products WHERE product_id = 1 \gx` |
| `\gset 前綴` | 將單列查詢結果存成 `psql` 變數 | `SELECT COUNT(*) AS total FROM public.orders \gset cnt_` |

常用 `\pset` 參數：

```sql
\pset pager off           -- 關閉分頁器（less），結果直接印出
\pset null '(NULL)'       -- 將 NULL 明確顯示出來，避免與空字串 '' 混淆
\pset linestyle unicode   -- 使用細線邊框，閱讀報表更清晰
\pset border 2            -- 顯示完整外框與分隔線
\pset format csv          -- 改用 CSV 格式輸出（也可用 wrapped / html / latex）
\pset expanded auto       -- 等同 \x auto
```

---

## 4. 計時、互動除錯與 Shell 整合

| 指令 | 說明 | 範例 |
| :--- | :--- | :--- |
| `\timing` | 切換顯示每道 SQL 的用戶端往返執行時間（毫秒） | `\timing on`（註：含網路延遲，效能剖析請用 `EXPLAIN ANALYZE`） |
| `\echo 文字` | 在輸出中印出提示訊息（寫腳本記錄階段進度） | `\echo === 開始載入寶島選物資料 ===` |
| `\set 變數 值` | 設定 `psql` 內部變數（大小寫有區分） | `\set ON_ERROR_STOP on` |
| `\set`（無參數） | 檢視目前所有 `psql` 變數與值 | 除錯腳本變數時使用 |
| `ON_ERROR_STOP` | 遇到 SQL 錯誤立即停止並回傳非零結束碼 | `\set ON_ERROR_STOP on` 或命令列 `-v ON_ERROR_STOP=1` |
| `VERBOSITY` | 控制錯誤訊息詳細度（`default`、`verbose`、`terse`） | `\set VERBOSITY verbose`（顯示 SQLSTATE 錯誤碼） |
| `\!` | 在不離開 `psql` 的情況下執行作業系統指令 | `\! pwd`、`\! ls`（Windows 可用 `\! dir`） |
| `\e` | 開啟編輯器編寫多行 SQL，儲存關閉後自動載入緩衝區 | 寫複雜 CTE 時比單行游標好改 |
| `\watch 秒數` | 每隔 N 秒重跑上一道查詢（監控鎖等待或連線數超好用） | `\watch 2`（按 `Ctrl+C` 停止） |
| `\setenv 變數 值` | 在 `psql` 內設定環境變數（影響 `\!` 呼叫） | `\setenv PAGER less` |

---

## 5. 匯入、匯出與檔案讀寫

### 5.1 `\i` 與 `\o`

| 指令 | 功能 | 範例 |
| :--- | :--- | :--- |
| `\i 檔案路徑` | 讀取並執行本機 SQL 腳本 | `\i docs/sql/00_sample_schema.sql` |
| `\ir 檔案路徑` | 相對於「目前正在執行的腳本目錄」引用其他腳本 | 主部署腳本內寫 `\ir 01_sample_data.sql` |
| `\o 檔案路徑` | 將後續查詢結果導向檔案（無參數 `\o` 代表恢復螢幕輸出） | `\o report.csv` |
| `\w 檔案路徑` | 將查詢緩衝區內容寫入檔案 | 保留除錯中的長查詢 |

匯出 CSV 報表標準流程：

```sql
\pset format csv
\o orders_summary.csv
SELECT status, COUNT(*) AS order_count, SUM(total_amount) AS revenue
FROM public.orders
GROUP BY status
ORDER BY status;
\o
\pset format aligned
```

### 5.2 `\copy` 與 `COPY` 的關鍵差異

兩者底層走同樣的高速資料串流協定，但**檔案所在位置與權限需求完全不同**：

| 比較項目 | 伺服器端 `COPY` | 用戶端 `\copy`（`psql` 指令） |
| :--- | :--- | :--- |
| 檔案讀取／寫入位置 | **資料庫伺服器**磁碟 | **執行 `psql` 的本機電腦**磁碟 |
| 所需權限 | 需具備 `pg_read_server_files`／`pg_write_server_files` 或 Superuser 權限 | 只需要對目標資料表的 `SELECT`／`INSERT` 權限 |
| 遠端／雲端資料庫可用性 | 通常**無法**直接存取雲端主機檔案系統 | **完全可用**，透過網路串流傳輸 |
| 支援 `PROGRAM` 子句 | 支援（僅限高權限角色） | 支援（在用戶端本機執行） |
| 結尾分號 | 需要分號 `;`（標準 SQL） | **不可**加分號（meta-command） |
| 寫入語法限制 | 可跨多行排版 | 必須寫在同一行 |

實戰範例（匯出與匯入寶島選物商品資料）：

```sql
-- 匯出本機 CSV（含標題列）
\copy (SELECT product_id, sku, product_name, unit_price FROM public.products ORDER BY product_id) TO 'products_export.csv' WITH (FORMAT csv, HEADER true, ENCODING 'UTF8')

-- 匯入本機 CSV（請先在測試表驗證欄位順序與編碼）
\copy public.products_staging (sku, product_name, unit_price) FROM 'products_import.csv' WITH (FORMAT csv, HEADER true, ENCODING 'UTF8')
```

---

## 6. `psql` 安全腳本寫法

在自動化部署、CI/CD 或資料遷移中，最怕「中間某句出錯卻繼續往下跑，留下半成品資料庫」。請遵守以下標準寫法：

```bash
psql \
  -X \
  -v ON_ERROR_STOP=1 \
  --single-transaction \
  -v target_city='台北市' \
  -v target_table='orders' \
  -d formosa_select \
  -f scripts/export_city_orders.sql
```

關鍵安全機制說明：

1. **`-X`**：忽略環境差異大的 `~/.psqlrc`，確保行為可重現。
2. **`-v ON_ERROR_STOP=1`**：任何一道 SQL 失敗即刻中止並回傳退出碼 `3`（預設行為是印出錯誤後繼續執行後續語句）。
3. **`--single-transaction`（`-1`）**：自動把整支腳本包進單一 `BEGIN; ... COMMIT;` 交易；配合 PostgreSQL 的**交易式 DDL**，出錯會整批復原（注意：`CREATE INDEX CONCURRENTLY`、`VACUUM`、`CREATE DATABASE` 不可放在交易內）。
4. **安全引用變數防 SQL Injection**：字串值一律寫 `:'var'`、識別字一律寫 `:"var"`，由 `psql` 自動加引號並跳脫；不要裸寫 `:var` 拼進 SQL，也不要寫成 `':var'`（放在一般引號內的變數不會被代換）。

```sql
-- scripts/export_city_orders.sql
\echo 查詢目標資料表：:target_table，篩選城市：:target_city

-- :"識別字" 會自動加上雙引號跳脫；:'字串值' 會自動加上單引號跳脫
SELECT order_id, order_no, total_amount
FROM public.:"target_table" AS o
INNER JOIN public.customers AS c ON c.customer_id = o.customer_id
WHERE c.city = :'target_city'
ORDER BY o.order_id
LIMIT 20;
```

---

## 7. `pg_dump` 與 `pg_restore` 快速參考

> **原則**：只有「**實際演練過還原**」的備份才是真正的備份。`pg_dump` 負責**邏輯備份**（單一資料庫），執行時不阻塞一般讀寫，但不會備份叢集層級的角色與 tablespace。

### 7.1 `pg_dump` 常用旗標

| 旗標 | 說明 |
| :--- | :--- |
| `-Fc`（`--format=custom`） | **最推薦**。壓縮二進位格式，可搭配 `pg_restore` 選擇性還原與並行加速 |
| `-Fd`（`--format=directory`） | 目錄格式，支援搭配 `-j` 進行**並行備份**（大型資料庫適用） |
| `-Fp`（`--format=plain`） | 純文字 SQL 腳本，直接用 `psql -f` 還原（適合小資料庫或檢查 DDL） |
| `-f 路徑` | 指定輸出檔或目錄 |
| `-n schema` / `-N schema` | 只備份／排除特定 Schema（可重複指定） |
| `-t table` / `-T table` | 只備份／排除特定資料表（可重複指定） |
| `--schema-only`（`-s`） | 只匯出結構（DDL），不含資料 |
| `--data-only`（`-a`） | 只匯出資料，不含 DDL |
| `--no-owner` / `--no-privileges` | 不輸出 `ALTER ... OWNER` 與 `GRANT`/`REVOKE`，方便跨環境還原 |
| `-j N` | 並行 worker 數量（僅 `-Fd` 目錄格式支援） |

### 7.2 常用備份與還原指令

> 本頁多行指令以 Bash 的 `\` 換行；在 PowerShell 請改用反引號 `` ` `` 換行，或合併成一行執行。

```bash
# 1. 備份單一資料庫為 Custom 格式（建議日常使用）
pg_dump -h localhost -U postgres -Fc -d formosa_select -f formosa_select_20261226.dump

# 2. 只備份某張表的結構（方便版本控制追蹤）
pg_dump -h localhost -U postgres --schema-only -t public.orders -d formosa_select -f orders_schema.sql

# 3. 備份叢集層級的角色與權限（搭配單庫備份）
pg_dumpall -h localhost -U postgres --globals-only -f cluster_globals.sql

# 4. 檢視 .dump 內容清單（不真正寫入資料庫）
pg_restore --list formosa_select_20261226.dump

# 5. 還原到全新的目標資料庫（先建空庫，再以並行 4 執行緒與出錯即停還原）
createdb -h localhost -U postgres formosa_select_restore
pg_restore -h localhost -U postgres \
  -d formosa_select_restore \
  --no-owner --no-privileges \
  --exit-on-error \
  -j 4 \
  formosa_select_20261226.dump

# 6. 僅從備份檔還原單一資料表（還原到另一個空庫，避免與步驟 5 已還原的資料主鍵重複）
#    注意：-t 只還原該表的結構與資料，不含主鍵、外鍵與索引，適合用來撈回誤刪資料
createdb -h localhost -U postgres formosa_select_orders_only
pg_restore -h localhost -U postgres \
  -d formosa_select_orders_only \
  --no-owner --no-privileges \
  -t orders \
  formosa_select_20261226.dump

# 7. 若備份檔為純文字 SQL（-Fp），改用 psql 還原
psql -X -v ON_ERROR_STOP=1 -h localhost -U postgres -d formosa_select_restore -f backup_plain.sql
```

> **還原後必做**：`pg_restore` 完畢後，請執行 `ANALYZE;` 更新統計資訊，避免查詢最佳化器因缺乏統計資訊而誤選全表掃描。
