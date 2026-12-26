[回總覽](#/database/postgresql/overview)

# PostgreSQL 常用資料型別與「Don't Do This」避坑清單

一開始選對資料型別與設計習慣，能省下未來資料量成長後改 Schema 的巨大成本。本速查表分為兩部分：第一部分為日常建表最常使用的推薦型別；第二部分完整對應官方 [PostgreSQL Wiki：Don't Do This](https://wiki.postgresql.org/wiki/Don't_Do_This) 與實務踩雷清單，每項皆附對照範例。

> 延伸參考：[PostgreSQL 正體中文使用手冊（PostgreSQL.TW）](https://docs.postgresql.tw/) ｜ [PostgreSQL 官方英文文件](https://www.postgresql.org/docs/) ｜ [PostgreSQL Wiki：Don't Do This](https://wiki.postgresql.org/wiki/Don't_Do_This)

---

## 1. 常用資料型別推薦表

| 使用情境 | 推薦型別 | 版本與重點說明 | 寶島選物對應欄位 |
| :--- | :--- | :--- | :--- |
| 一般文字、名稱、Email、備註 | `TEXT` | PostgreSQL 內部儲存與 `VARCHAR` 相同，無額外效能差異；需限制長度時改掛 `CHECK (char_length(col) <= N)` | `customers.email`、`products.product_name` |
| 發生時間、建立時間、付款時間 | `TIMESTAMPTZ` | 內部固定以 UTC 微秒儲存，查詢時依連線時區轉換顯示；跨國與夏令時間唯一正確選擇 | `orders.ordered_at`、`orders.paid_at` |
| 純日曆日期（生日、到職日） | `DATE` | 不含時間與時區；若欄位需要時分秒，務必改用 `TIMESTAMPTZ` | `employees.hired_on` |
| 金額、單價、匯率、精準小數 | `NUMERIC(p, s)` | 精準十進位運算，避免 `DOUBLE PRECISION`/`REAL` 浮點數誤差；另搭配幣別欄位（如 `TEXT` 存 ISO 4217 代碼） | `orders.total_amount`、`wallets.balance` |
| 是／否旗標 | `BOOLEAN` | 原生支援 `TRUE` / `FALSE` / `NULL`，不要用 `CHAR(1)` 存 `'Y'`/`'N'` 或 `INTEGER` 存 `0`/`1` | `products.is_active`、`employees.is_active` |
| 內部自動遞增主鍵 | `BIGINT GENERATED ALWAYS AS IDENTITY` | PG 10+ 標準寫法，取代舊式 `SERIAL`/`BIGSERIAL`；預設拒絕手動誤塞 ID，匯入指定 ID 時須明確寫 `OVERRIDING SYSTEM VALUE` | `orders.order_id`、`customers.customer_id` |
| 對外識別碼、分散式主鍵 | `UUID` | 128-bit 固定長度。**PG 13+** 內建 `gen_random_uuid()`（UUIDv4 隨機）；**PG 18+** 新增原生 `uuidv7()`（含毫秒時間戳記、可循序寫入 B-Tree，大幅降低索引頁分裂） | `customers.customer_uuid` |
| 彈性規格、設定檔、API 事件內容 | `JSONB` | 二進位分解格式，支援 GIN 索引與 `@>`、`?`、`->>` 運算子；效能與功能全面優於純文字 `JSON` | `products.attributes`、`event_logs.payload` |
| 簡單多值標籤清單 | `TEXT[]` | 原生陣列型別，支援 GIN 索引與 `@>`、`&&` 運算子；若標籤需要額外屬性或外鍵約束，改拆正規化關聯表 | `products.tags`、`customers.interests` |
| IP 位址與網段 | `INET` | 原生支援 IPv4/IPv6 格式驗證與子網段包含運算（`<<`、`>>=`）；純網段可用 `CIDR` | 稽核來源 IP、防火牆規則欄位 |
| 含時區的時間區間 | `TSTZRANGE` | 可直接表示有效期間或預約時段，支援重疊運算子 `&&` 與 GiST Exclusion Constraint 防止時段衝突 | 優惠活動期間、會議室預約時段 |
| 產生欄位（Generated Columns） | `GENERATED ALWAYS AS (...) STORED` / `VIRTUAL` | **PG 12+** 支援 `STORED`（寫入時計算並存於磁碟，PG 12–17 預設）；**PG 18+** 新增 `VIRTUAL`（查詢時即時計算、不佔磁碟空間，並成為 **PG 18+ 省略關鍵字時的預設值**）。跨版本腳本建議明確寫出 `STORED` 或 `VIRTUAL` | `order_items.line_total`（明確宣告 `STORED`） |

PG 18+ `uuidv7()` 與 `VIRTUAL` 產生欄位範例：

```sql
-- 僅適用於 PostgreSQL 18+
CREATE TABLE public.api_invoices (
    invoice_id   UUID           PRIMARY KEY DEFAULT uuidv7(),
    subtotal     NUMERIC(12, 2) NOT NULL,
    tax_rate     NUMERIC(5, 4)  NOT NULL DEFAULT 0.0500,
    -- PG 18+ 省略關鍵字時預設為 VIRTUAL（查詢時即時計算，不額外佔用磁碟）
    tax_amount   NUMERIC(12, 2) GENERATED ALWAYS AS (ROUND(subtotal * tax_rate, 2)) VIRTUAL,
    -- 若需要持久化寫入磁碟或建立索引，請明確宣告為 STORED
    total_amount NUMERIC(12, 2) GENERATED ALWAYS AS (subtotal + ROUND(subtotal * tax_rate, 2)) STORED
);
```

---

## 2. PostgreSQL Wiki「Don't Do This」完整避坑清單

以下整理官方清單中的 17 項高風險寫法與正確替代方案，每項皆附對照程式碼。

### 2.1 時間與時區相關

#### (1) 不要使用 `timestamp` without time zone

`TIMESTAMP`（無時區）不會記錄任何時區基準，一旦跨區部署、夏令時間切換或連線時區不同，時間值就會發生無法回溯的錯亂。

```sql
-- ❌ 避免寫法
CREATE TABLE bad_events (
    occurred_at TIMESTAMP NOT NULL
);

-- ✅ 推薦寫法
CREATE TABLE good_events (
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
```

#### (2) 不要使用 `timetz`（`TIME WITH TIME ZONE`）

`TIMETZ` 沒有日期資訊，無法處理夏令時間切換，連 PostgreSQL 官方文件也明示其語意容易混淆，僅為滿足 SQL 標準而保留。

```sql
-- ❌ 避免寫法
CREATE TABLE bad_shifts (
    shift_start TIMETZ NOT NULL
);

-- ✅ 推薦寫法（純牆上時間搭配獨立 IANA 時區欄位，或直接使用 TIMESTAMPTZ）
CREATE TABLE good_shifts (
    shift_start TIME NOT NULL,
    time_zone   TEXT NOT NULL DEFAULT 'Asia/Taipei'
);
```

#### (3) 不要使用 `CURRENT_TIME`

`CURRENT_TIME` 回傳的正是上一項應避免的 `TIMETZ` 型別；改用含日期與時區的 `CURRENT_TIMESTAMP`（或 `now()`），若確實只需要時間則明確轉型並指定時區。

```sql
-- ❌ 避免寫法
SELECT CURRENT_TIME;

-- ✅ 推薦寫法
SELECT CURRENT_TIMESTAMP;
SELECT (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Taipei')::TIME AS taipei_time;
```

#### (4) 不要使用 `timestamp(0)` 或截斷精度

加上 `(0)` 看似整潔，卻會在寫入時直接四捨五入掉毫秒與微秒，除了造成事件排序失真，更可能讓 `23:59:59.600` 被進位成**隔天 `00:00:00`**。

```sql
-- ❌ 避免寫法
CREATE TABLE bad_logs (
    created_at TIMESTAMP(0) NOT NULL
);

-- ✅ 推薦寫法（保留完整微秒精度；前端顯示時再格式化）
CREATE TABLE good_logs (
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
SELECT TO_CHAR(ordered_at AT TIME ZONE 'Asia/Taipei', 'YYYY-MM-DD HH24:MI:SS')
FROM public.orders LIMIT 5;
```

#### (5) 不要使用 `+/-HH:mm` 或含糊偏移字串設定時區

POSIX 格式的偏移字串（如 `UTC+8`）符號方向與直覺**相反**（`UTC+8` 在 POSIX 代表 UTC **減** 8 小時！），且不隨夏令時間調整。一律使用 IANA 時區名稱（如 `'Asia/Taipei'`、`'America/New_York'`）。

```sql
-- ❌ 避免寫法（POSIX 規則下符號方向易誤判，且無夏令時間資訊）
SET TIME ZONE 'UTC+8';
SELECT TIMESTAMPTZ '2026-03-01 00:00:00' AT TIME ZONE '+08:00';

-- ✅ 推薦寫法（使用完整 IANA 時區名稱）
SET TIME ZONE 'Asia/Taipei';
SELECT ordered_at AT TIME ZONE 'Asia/Taipei' AS taipei_ordered_at
FROM public.orders LIMIT 5;
```

---

### 2.2 編碼與字串／數值型別

#### (6) 不要使用 `SQL_ASCII` 編碼

`SQL_ASCII` 其實等於「不做任何編碼驗證」，會讓混合編碼的髒資料悄悄寫入資料庫，導致日後中文亂碼、匯出失敗與遷移惡夢。

```sql
-- ❌ 避免寫法
CREATE DATABASE legacy_db WITH ENCODING 'SQL_ASCII';

-- ✅ 推薦寫法
CREATE DATABASE app_db WITH ENCODING 'UTF8' TEMPLATE template0;
```

#### (7) 不要使用 `char(n)`（`CHARACTER(n)`）

`char(n)` 會用空白字元強制補滿固定長度，既浪費磁碟與索引空間，在比對與串接時還容易出現反直覺的空白行為；在 PostgreSQL 中也沒有比 `TEXT` 更快。

```sql
-- ❌ 避免寫法
CREATE TABLE bad_codes (
    country_code CHAR(2) NOT NULL
);

-- ✅ 推薦寫法
CREATE TABLE good_codes (
    country_code TEXT NOT NULL,
    CONSTRAINT ck_country_code_len CHECK (char_length(country_code) = 2)
);
```

#### (8) 不要無故使用 `varchar(n)`

PostgreSQL 的 `varchar(n)` 效能與 `TEXT` 完全一樣，卻讓你每次業務規則調整上限（如姓名從 20 字放寬到 50 字）時必須煩惱變更約束。若確實需要上限驗證，用 `TEXT` 加 `CHECK` 約束更容易調整（PG 修改 `CHECK` 寫法清楚且與 `TEXT` 解耦）。

```sql
-- ❌ 避免寫法
CREATE TABLE bad_profiles (
    nickname VARCHAR(20) NOT NULL
);

-- ✅ 推薦寫法
CREATE TABLE good_profiles (
    nickname TEXT NOT NULL,
    CONSTRAINT ck_nickname_len CHECK (char_length(nickname) <= 20)
);
```

#### (9) 不要使用 `money` 型別

`money` 仰賴資料庫的 `lc_monetary` 語系設定，無法在同一張表儲存多幣別，不同伺服器語系還原後可能直接改掉幣別符號或小數位數，運算與精度控制也非常受限。

```sql
-- ❌ 避免寫法
CREATE TABLE bad_prices (
    unit_price MONEY NOT NULL
);

-- ✅ 推薦寫法（明確精度 + ISO 4217 幣別代碼）
CREATE TABLE good_prices (
    unit_price    NUMERIC(12, 2) NOT NULL CHECK (unit_price >= 0),
    currency_code TEXT           NOT NULL DEFAULT 'TWD'
                  CHECK (currency_code ~ '^[A-Z]{3}$')
);
```

---

### 2.3 主鍵與查詢邏輯陷阱

#### (10) 不要使用 `serial`／`bigserial`

`serial` 只是舊式語法糖，缺乏標準 SQL 相容性，且建立的序列權限與 `CREATE TABLE ... LIKE` 複製行為容易出錯，也不會阻擋應用程式誤寫主鍵。

```sql
-- ❌ 避免寫法
CREATE TABLE bad_orders (
    order_id BIGSERIAL PRIMARY KEY
);

-- ✅ 推薦寫法（PG 10+ SQL 標準 Identity 欄位）
CREATE TABLE good_orders (
    order_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY
);
-- 若測試腳本確實需要指定 ID，明確寫 OVERRIDING SYSTEM VALUE：
-- INSERT INTO good_orders (order_id) OVERRIDING SYSTEM VALUE VALUES (1);
```

#### (11) 不要在可能含 `NULL` 的子查詢使用 `NOT IN`

在 SQL 三值邏輯中，只要 `NOT IN (...)` 的結果集裡包含**哪怕一筆 `NULL`**，整個條件就會變成 `UNKNOWN`，導致回傳 **0 筆資料**！在寶島選物中，`public.orders.coupon_code` 刻意包含 `NULL`，最能重現這個錯誤。

```sql
-- ❌ 避免寫法（orders.coupon_code 含 NULL，結果會直接變成 0 筆！）
SELECT c.customer_id, c.full_name
FROM public.customers AS c
WHERE c.referral_code NOT IN (SELECT o.coupon_code FROM public.orders AS o);

-- ✅ 推薦寫法（改用 NOT EXISTS，安全且執行計畫通常更佳）
SELECT c.customer_id, c.full_name
FROM public.customers AS c
WHERE NOT EXISTS (
    SELECT 1
    FROM public.orders AS o
    WHERE o.coupon_code = c.referral_code
);
```

#### (12) 不要用 `BETWEEN` 篩選時間戳記區間

`BETWEEN` 是**雙閉區間**（`>= 起點 AND <= 終點`）。在寶島選物中，訂單 `order_id = 1` 是 `2026-02-28 23:59:59.500+08`，訂單 `order_id = 2` 是 `2026-03-01 00:00:00+08`。用 `BETWEEN ... '2026-02-28 23:59:59+08'` 會漏掉 `order_id = 1`；改寫成 `BETWEEN ... '2026-03-01 00:00:00+08'` 又會把 `order_id = 2` 同時算進二月與三月！

```sql
-- ❌ 避免寫法（漏掉微秒／毫秒尾巴，或造成跨月邊界重複計算）
SELECT order_id, ordered_at
FROM public.orders
WHERE ordered_at BETWEEN TIMESTAMPTZ '2026-02-01 00:00:00+08'
                     AND TIMESTAMPTZ '2026-02-28 23:59:59+08';

-- ✅ 推薦寫法（永遠使用半開區間 [起點, 下一個邊界)）
SELECT order_id, ordered_at
FROM public.orders
WHERE ordered_at >= TIMESTAMPTZ '2026-02-01 00:00:00+08'
  AND ordered_at <  TIMESTAMPTZ '2026-03-01 00:00:00+08';
```

---

### 2.4 命名、進階舊機制與安全性

#### (13) 不要使用大寫或駝峰式未正規化識別字

PostgreSQL 會將**未加雙引號**的識別字全部折疊成**小寫**；一旦建表時加了雙引號 `"UserOrders"`，以後每一道 SQL 都必須永遠記得加雙引號，否則就會出現錯誤 `relation "userorders" does not exist`。

```sql
-- ❌ 避免寫法
CREATE TABLE "UserOrders" (
    "OrderId" BIGINT,
    "CreatedAt" TIMESTAMPTZ
);

-- ✅ 推薦寫法（統一使用小寫 snake_case，完全不需雙引號）
CREATE TABLE user_orders (
    order_id   BIGINT,
    created_at TIMESTAMPTZ
);
```

#### (14) 不要使用 Table Inheritance（表繼承）

PostgreSQL 早期提供的 `INHERITS (...)` 無法讓 `PRIMARY KEY`、`UNIQUE` 與 `FOREIGN KEY` 跨父子表自動維持完整性，許多 ORM 與工具也支援不佳。

```sql
-- ❌ 避免寫法
CREATE TABLE bad_base_events (event_id BIGINT, occurred_at TIMESTAMPTZ);
CREATE TABLE bad_click_events (url TEXT) INHERITS (bad_base_events);

-- ✅ 推薦寫法（依需求二選一：多型物件改正規化外鍵／JSONB；時間切割改用宣告式分割表）
CREATE TABLE good_events (
    event_id    BIGINT      NOT NULL,
    occurred_at TIMESTAMPTZ NOT NULL,
    payload     JSONB       NOT NULL DEFAULT '{}'::JSONB,
    PRIMARY KEY (event_id, occurred_at)
) PARTITION BY RANGE (occurred_at);
```

#### (15) 不要使用 Rules（`CREATE RULE`）

`RULE` 是在查詢**重寫階段**修改 SQL 抽象語法樹（AST），在 `INSERT ... RETURNING`、帶 `volatile` 函數（如 `random()`、`nextval()`）或多列異動時極易產生難以排查的錯誤結果。

```sql
-- ❌ 避免寫法
CREATE RULE bad_audit_rule AS ON UPDATE TO public.wallets
DO ALSO INSERT INTO public.audit_events (table_name, action, record_pk)
        VALUES ('wallets', 'UPDATE', NEW.wallet_id::TEXT);

-- ✅ 推薦寫法（改用 Trigger 紀錄稽核，或用標準可更新 View）
-- 需先建立第 3 章練習 6 的觸發函數 public.fn_audit_wallet_balance()
CREATE TRIGGER trg_wallets_balance_audit
AFTER UPDATE ON public.wallets
FOR EACH ROW EXECUTE FUNCTION public.fn_audit_wallet_balance();
```

#### (16) 不要對 TCP/IP 連線使用 `trust` 驗證

`pg_hba.conf` 中若將 TCP/IP（如 `127.0.0.1/32` 或 `0.0.0.0/0`）設為 `trust`，代表**任何能連到該連接埠的程式都能冒充 `postgres` 超級管理員且不需密碼**。

```text
# ❌ 避免寫法（pg_hba.conf）
host    all    all    0.0.0.0/0      trust
host    all    all    127.0.0.1/32   trust

# ✅ 推薦寫法（強制使用 scram-sha-256 並限制來源網段）
hostssl all    all    10.0.0.0/8     scram-sha-256
host    all    all    127.0.0.1/32   scram-sha-256
```

#### (17) 不要在日常指令或腳本亂加 `psql -W`

如 `psql_commands.md` 所述，`-W` 會強制 `psql` 即使在已設定 `.pgpass` 或 `peer`／憑證驗證的環境下仍要求互動輸入密碼，造成腳本掛起或養成把密碼貼進腳本的壞習慣。

```bash
# ❌ 避免寫法
psql -h localhost -U app_reader -d formosa_select -W

# ✅ 推薦寫法（交由伺服器驗證需求決定提示，或使用受保護的 .pgpass）
psql -h localhost -U app_reader -d formosa_select
```
