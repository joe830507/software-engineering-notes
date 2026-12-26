上一章：無（本章為起點） | [回總覽](#/database/postgresql/overview) | 下一章：[第 1 章：基礎語法與核心型別](#/database/postgresql/chapters/01-basics-and-types)

# 第 0 章：學習地圖與免安裝暖身

> **白話學習目標**：不用先在電腦裝一堆軟體，先搞懂 PostgreSQL 裡「伺服器 → 資料庫 → 結構描述 → 資料表」的四層收納邏輯，開啟免費的瀏覽器練習場跑出第一句 SQL（結構化查詢語言），再把本教材專用的「寶島選物」練習資料庫完整匯入。

---

## 本章前置準備

- 一台能上網的電腦與現代瀏覽器（Chrome、Edge、Firefox 或 Safari 皆可）。
- 不需要先安裝 PostgreSQL，也不需要任何資料庫基礎。
- 若你想同步在本機建立長期練習環境，準備好終端機（Windows PowerShell、macOS 終端機或 Linux Shell）與 Docker（容器平台）即可。
- 本章對應練習 SQL 檔：[ch00_practice.sql](#/database/postgresql/sql/ch00-practice)
- 本教材練習資料庫腳本：[00_sample_schema.sql](#/database/postgresql/sql/00-sample-schema)、[01_sample_data.sql](#/database/postgresql/sql/01-sample-data)

---

## 0.1 認識資料庫結構與免費練習環境

### 先用白話比喻：四層收納櫃

剛接觸 PostgreSQL 的人最常混淆的問題是：「我建好的資料表到底跑去哪裡了？」你可以把 PostgreSQL 想像成電腦裡的檔案收納系統：

| PostgreSQL 層級 | 檔案系統比喻 | 白話說明 | 在本教材的對應名稱 |
| :--- | :--- | :--- | :--- |
| **Cluster（叢集）** | 一顆硬碟（或一台檔案伺服器） | 一個執行中的 PostgreSQL 伺服器實例，共用同一組帳號角色與設定。 | 本機 Docker 啟動的 `postgres` 實例 |
| **Database（資料庫）** | 第一層資料夾 | 彼此隔離的資料庫；不同專案通常會各自建立獨立的資料庫。連線時必須指定要連進哪一個。 | `postgres`（Playground 預設）或本機自建的 `formosa_select` |
| **Schema（結構描述）** | 子資料夾（命名空間） | 同一個資料庫內的邏輯分類。不同 Schema 可以有同名的資料表而不會衝突，預設叫做 `public`。 | `public` |
| **Table（資料表）** | 檔案 | 實際存放一筆筆資料列（Row）與欄位（Column）的地方，也是你每天寫 SQL 的主要對象。 | `customers`、`orders`、`products` 等 11 張表 |

> [!TIP]
> 如果你以前學過 MySQL，要特別留意差異：在 MySQL 中「Database」與「Schema」幾乎是同義詞，而且可以跨 Database 直接 `JOIN`。在 PostgreSQL 中，**Database 之間是嚴格隔離的**（一般查詢無法跨 Database 關聯）；想在同一個專案裡分類資料表（例如 `shop`、`analytics`、`audit`），應該在同一個 Database 內建立多個 **Schema**。

### PostgreSQL 層級架構圖

```mermaid
flowchart TD
    Cluster["PostgreSQL Cluster（叢集 / 伺服器實例）"]
    DB1["Database（資料庫）：formosa_select"]
    DB2["Database（資料庫）：postgres（系統預設）"]
    S1["Schema（結構描述）：public（預設）"]
    S2["Schema（結構描述）：analytics（選用分類）"]
    T1["Table（資料表）：customers"]
    T2["Table（資料表）：products"]
    T3["Table（資料表）：orders"]
    T4["Table（資料表）：其餘 8 張練習表"]
    V1["其他物件：View（檢視表）、Index（索引）、Function（函數）"]

    Cluster --> DB1
    Cluster --> DB2
    DB1 --> S1
    DB1 --> S2
    S1 --> T1
    S1 --> T2
    S1 --> T3
    S1 --> T4
    S1 --> V1
```

---

### 雙軌練習環境：免安裝瀏覽器 vs 本機 `psql` / Docker

本教材設計為「雙軌並行」，你可以依照當下的需求挑選最適合的環境，兩邊的 SQL 語法完全相通：

#### 軌道一：免安裝瀏覽器（推薦新手立刻開始）

開啟 [Crunchy Data Postgres Playground](https://www.crunchydata.com/developers/playground)，它會在你的瀏覽器裡啟動一個免費、獨立的 PostgreSQL 環境，完全不用安裝任何軟體，也不會弄亂本機系統。

**使用步驟：**
1. 點開上述連結，等待幾秒鐘讓瀏覽器內的 PostgreSQL 初始化完成。
2. 看到互動式 `psql` 提示字元（例如 `postgres=#`）後，就可以直接貼上 SQL 語句並按下 Enter 執行。
3. 本教材的所有練習 SQL 檔都以純標準 SQL 撰寫，方便你直接複製貼上執行。

> [!WARNING]
> 瀏覽器 Playground 是暫時性的沙盒環境：重新整理分頁或關閉瀏覽器後，之前建好的資料表與匯入的資料可能會被清空重置。這是正常現象，非常適合快速試語法；如果你想要把資料長期留著慢慢練習，請改用下方的軌道二。

#### 軌道二：本機 `psql` 與 Docker（適合長期練習第 2～6 章）

若你打算完整刷完第 0～6 章，尤其到了第 4 章要分析執行計畫、第 5 章要練習 `pg_dump` 備份還原，建議在本機用 Docker 啟動一個獨立的 PostgreSQL 容器：

```bash
# 1. 啟動一個名為 pg-study 的 PostgreSQL 17 容器
#    提醒：此密碼僅供本機隔離練習使用，正式環境請使用強密碼並妥善保管
docker run --name pg-study -e POSTGRES_PASSWORD=study_local -p 5432:5432 -d postgres:17

# 2. 使用容器內建的 psql 連線，建立本教材專屬的 formosa_select 資料庫
docker exec -it pg-study psql -U postgres -c "CREATE DATABASE formosa_select;"

# 3. 連進剛建立的 formosa_select 資料庫
docker exec -it pg-study psql -U postgres -d formosa_select
```

如果你的本機已經直接安裝了 `psql` 用戶端，也可以用以下格式連線（指定主機 `-h`、連接埠 `-p`、帳號 `-U` 與資料庫 `-d`）：

```bash
psql -h 127.0.0.1 -p 5432 -U postgres -d formosa_select
```

> [!TIP]
> 執行 `psql` 時**不需要特別加上 `-W` 參數**。只要伺服器端需要驗證密碼，`psql` 自然會提示你輸入；硬加 `-W` 反而可能在免密碼或使用 `.pgpass` 設定檔的自動化腳本中多出不必要的密碼提示。更多 `psql` 常用指令請參考 [psql 指令速查表](#/database/postgresql/cheatsheets/psql-commands)。

---

### 第一句 SQL 暖身

連上 Crunchy Data Playground 或本機 `psql` 後，先跑這兩句查詢，確認你的伺服器版本與目前所在的層級位置：

```sql
-- 1. 查詢 PostgreSQL 版本與作業系統資訊
SELECT version();

-- 2. 查看目前連線的「資料庫、Schema、帳號、時區與現在時間」
SELECT
    current_database() AS db_name,
    current_schema()   AS schema_name,
    current_user       AS login_role,
    current_setting('TimeZone') AS session_tz,
    CURRENT_TIMESTAMP  AS now_ts;
```

**預期輸出（版本字串與時間會隨你的執行環境與當下時間而不同）：**

```text
                               version
----------------------------------------------------------------------
 PostgreSQL 17.x ... on x86_64-pc-linux-gnu ...
(1 row)

    db_name     | schema_name | login_role | session_tz |              now_ts
----------------+-------------+------------+------------+----------------------------------
 formosa_select | public      | postgres   | UTC        | 2026-12-26 08:00:00.123456+00
(1 row)
```

> [!TIP]
> 看到 `session_tz` 是 `UTC` 了嗎？為了讓本教材中「寶島選物」的台灣訂單時間統一以台灣時間（`+08`）顯示，建議每次新開連線時先執行一次 `SET TimeZone = 'Asia/Taipei';`。這只會改變你「目前這個連線的顯示方式」，不會更動資料庫裡儲存的實際時間點。

---

### 匯入「寶島選物」練習資料庫

從第 1 章到第 6 章，所有範例都會使用同一個模擬台灣電商的練習資料庫 **「寶島選物（Formosa Select）」**，內含 11 張關聯資料表：

| 資料表名稱 | 中文說明 | 預載筆數 | 特別設計的練習用途 |
| :--- | :--- | ---: | :--- |
| `departments` | 部門主檔 | 6 | 部門 6 刻意沒有員工，供 `FULL OUTER JOIN` 練習 |
| `employees` | 員工主檔 | 16 | 含 4 層主管階層；員工 16 無所屬部門 |
| `categories` | 商品分類 | 14 | 4 層樹狀結構；分類 14 為空分類 |
| `products` | 商品主檔 | 36 | 含 `TEXT[]` 陣列、`JSONB` 規格；商品 34–36 未曾售出 |
| `customers` | 會員主檔 | 60 | 含未下單會員 56–60、推薦關係與未清理欄位 |
| `wallets` | 會員錢包 | 60 | 第 3 章交易一致性與轉帳演練 |
| `orders` | 訂單主表 | 1,000 | 訂單 1–3 刻意落在午夜邊界；`coupon_code` 含 `NULL` |
| `order_items` | 訂單明細 | 2,500 | `line_total` 為 `STORED` 產生欄位 |
| `inventory_logs` | 庫存異動紀錄 | 236 | 36 筆期初進貨加上 200 筆扣庫存紀錄 |
| `event_logs` | 行為事件日誌 | 500 | 半結構化 `JSONB` 查詢與 GIN 索引練習 |
| `audit_events` | 稽核紀錄表 | 0 | 保留給第 3 章觸發程序自動寫入 |

#### 匯入步驟

**方法 A：本機 `psql`（將專案根目錄掛載或切至 `docs/sql/` 後執行）**

```bash
# 直接在終端機依序匯入建表腳本與測試資料腳本
psql -h 127.0.0.1 -p 5432 -U postgres -d formosa_select -v ON_ERROR_STOP=1 -f docs/sql/00_sample_schema.sql
psql -h 127.0.0.1 -p 5432 -U postgres -d formosa_select -v ON_ERROR_STOP=1 -f docs/sql/01_sample_data.sql
```

如果你已經在 `psql` 互動介面裡面，則使用 `\i`（注意使用正斜線 `/`，在 Windows 上也最穩定）：

```sql
\i docs/sql/00_sample_schema.sql
\i docs/sql/01_sample_data.sql
```

如果本機沒有安裝 `psql`、只有 Docker，可先把檔案複製進容器再執行（PowerShell 適用；在專案根目錄執行）：

```powershell
docker cp docs/sql/00_sample_schema.sql pg-study:/tmp/
docker cp docs/sql/01_sample_data.sql pg-study:/tmp/
docker exec pg-study psql -X -v ON_ERROR_STOP=1 -U postgres -d formosa_select -f /tmp/00_sample_schema.sql
docker exec pg-study psql -X -v ON_ERROR_STOP=1 -U postgres -d formosa_select -f /tmp/01_sample_data.sql
```

**方法 B：Crunchy Data Postgres Playground**

1. 開啟 [00_sample_schema.sql](#/database/postgresql/sql/00-sample-schema)，全選複製內容，貼進 Playground 執行。
2. 再開啟 [01_sample_data.sql](#/database/postgresql/sql/01-sample-data)，全選複製內容，貼進 Playground 執行。

> [!WARNING]
> **切勿在正式資料庫執行 `00_sample_schema.sql`！** 該腳本開頭包含 `DROP TABLE IF EXISTS ... CASCADE;`，目的是讓你能隨時重置這 11 張練習表，但在正式環境誤執行同名資料表將導致資料遺失。匯入前請先用 `SELECT current_database();` 確認自己連在練習資料庫。

#### 匯入完成驗證

`01_sample_data.sql` 的最後一段會自動執行筆數檢查。你應該會看到以下精確結果：

```text
   table_name   | row_count
----------------+-----------
 audit_events   |         0
 categories     |        14
 customers      |        60
 departments    |         6
 employees      |        16
 event_logs     |       500
 inventory_logs |       236
 order_items    |      2500
 orders         |      1000
 products       |        36
 wallets        |        60
(11 rows)
```

---

### 常見錯誤與除錯提示

- **錯誤訊息：`relation "orders" does not exist`**
  - 原因：可能尚未執行 `00_sample_schema.sql`，或是連進了另一個 Database（例如連到預設 `postgres`，但表建在 `formosa_select`）。
  - 解法：先跑 `SELECT current_database(), current_schema();` 確認所在層級，再確認 `public` Schema 下是否存在資料表。
- **錯誤訊息：`syntax error at or near "\"`**
  - 原因：`\dt`、`\i`、`\` 開頭的指令屬於 `psql` 工具的「中介指令（Meta-command）」，不是標準 SQL。在某些網頁版查詢工具或後端程式驅動程式中直接執行會出現錯誤。
  - 解法：在本教材的 `.sql` 檔中，我們都改用標準 SQL（例如查詢 `information_schema.tables`）取代中介指令，讓任何用戶端都能直接執行。

---

## 實作檢核練習

本章練習題的完整可執行腳本位於 [ch00_practice.sql](#/database/postgresql/sql/ch00-practice)。請先自己試寫，再點開參考解答對照。

### 練習 0-1：確認連線身分與時區
寫一句 SQL，同時查出目前連線的資料庫名稱、預設 Schema、登入角色、搜尋路徑（`search_path`）以及當下時區設定，並將當前連線時區切換為台灣時間 `Asia/Taipei`。

**參考解答**

```sql
SET TimeZone = 'Asia/Taipei';

SELECT
    current_database()           AS database_name,
    current_schema()             AS schema_name,
    current_user                 AS current_role,
    current_setting('search_path') AS search_path,
    current_setting('TimeZone')    AS session_timezone,
    CURRENT_TIMESTAMP            AS current_time_taipei;
```

說明：`SET TimeZone` 只影響當前連線的顯示與日期換算，斷線重連後會恢復伺服器預設值。

### 練習 0-2：列出叢集內所有資料庫
不使用 `psql` 的 `\l` 指令，改用系統目錄 `pg_database` 查詢目前叢集裡有哪些資料庫（排除範本資料庫 `datistemplate = TRUE`），並依名稱升冪排列。

**參考解答**

```sql
SELECT
    datname AS database_name,
    pg_encoding_to_char(encoding) AS encoding
FROM pg_database
WHERE datistemplate = FALSE
ORDER BY datname;
```

預期會看到 `postgres`，以及如果你有自行建立的 `formosa_select`。同時也能順便確認編碼是否為推薦的 `UTF8`。

### 練習 0-3：用標準 SQL 檢視 `public` Schema 底下的所有資料表
不使用 `\dt`，改查 `information_schema.tables`，確認「寶島選物」的 11 張基本資料表（`table_type = 'BASE TABLE'`）都已順利建在 `public` Schema 內。

**參考解答**

```sql
SELECT
    table_schema,
    table_name,
    table_type
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_type = 'BASE TABLE'
ORDER BY table_name;
```

預期結果：共 11 列，分別是 `audit_events`、`categories`、`customers`、`departments`、`employees`、`event_logs`、`inventory_logs`、`order_items`、`orders`、`products`、`wallets`。

### 練習 0-4：使用 Schema 限定名稱驗證訂單總數
刻意寫出完整層級 `public.orders`（Schema 名稱加上資料表名稱），查詢目前訂單總筆數，並同時確認 `public.customers` 的會員總數。

**參考解答**

```sql
SELECT
    (SELECT COUNT(*) FROM public.orders)    AS order_count,
    (SELECT COUNT(*) FROM public.customers) AS customer_count;
```

預期輸出：

```text
 order_count | customer_count
-------------+----------------
        1000 |             60
(1 row)
```

養成在重要腳本加上 `public.`（或自訂 Schema 名稱）的習慣，能避免因 `search_path` 被更改而誤操作其他 Schema 的同名資料表。

---

## 延伸免費資源

- [roadmap.sh — PostgreSQL DBA 學習地圖](https://roadmap.sh/postgresql-dba)（快速俯瞰從 SQL 基礎到資料庫維運的完整技能樹，不必一開始全背，先知道全貌即可）
- [Crunchy Data Postgres Playground](https://www.crunchydata.com/developers/playground)（免安裝瀏覽器實作環境，本章與後續章節的即開即練場地）
- [PostgreSQL Tutorial for Beginners Full Course（YouTube）](https://www.youtube.com/watch?v=u3Xyw6DXm_o)（影片快速暖身，搭配本章實作更容易進入狀況）

---

上一章：無（本章為起點） | [回總覽](#/database/postgresql/overview) | 下一章：[第 1 章：基礎語法與核心型別](#/database/postgresql/chapters/01-basics-and-types)
