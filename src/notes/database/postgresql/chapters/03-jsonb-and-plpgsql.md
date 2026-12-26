上一章：[第 2 章：實戰查詢與報表分析](#/database/postgresql/chapters/02-query-and-analytics) | [回總覽](#/database/postgresql/overview) | 下一章：[第 4 章：索引策略與查詢效能調校](#/database/postgresql/chapters/04-indexing-and-tuning)

# 第 3 章：PostgreSQL 獨門利器與程式化能力

> **白話學習目標**：弄懂什麼時候該把資料拆成正規化資料表、什麼時候適合交給 `JSONB` 與陣列（Array）欄位，並掌握 PostgreSQL 最讓人安心的核心能力——交易（Transaction）、隔離層級、**交易式 DDL**（連建表改欄位都能安全復原），以及檢視表（View）、觸發程序（Trigger）與 PL/pgSQL 函數／預存程序（Procedure）的基礎寫法。

---

## 本章前置準備

本章所有範例皆相容 **PostgreSQL 13–19**，並沿用「寶島選物」練習資料庫：

1. 請確認已依序執行 [`docs/sql/00_sample_schema.sql`](#/database/postgresql/sql/00-sample-schema) 與 [`docs/sql/01_sample_data.sql`](#/database/postgresql/sql/01-sample-data)。
2. 確認 `public.audit_events` 目前為 **0 筆**（本章觸發程序演練會自動寫入這張表）。
3. **安全與可重複執行設計**：本章涉及資料異動、`UPDATE`、`CREATE TABLE`、建置 `VIEW` / `TRIGGER` / `PROCEDURE` 的示範，在 [`docs/sql/ch03_practice.sql`](#/database/postgresql/sql/ch03-practice) 中皆以 **`BEGIN; ... ROLLBACK;`** 包裹，執行完畢後資料庫會自動恢復乾淨狀態，可放心重複執行。

> [!NOTE]
> 本文所有「預期輸出」皆依 `01_sample_data.sql` 的確定性測試資料推導；若查詢結果筆數較多，會明確標示總筆數與顯示筆數。

---

## 3.1 `JSONB` 與陣列（Array）

**白話比喻**：
- **正規化資料表（Normalized Tables）**：像「分類整齊的檔案櫃」，每一格都有固定欄位與嚴格檢查（型別、外鍵、金額不得為負）。
- **`JSONB`（二進位 JSON）**：像檔案夾裡附的「彈性夾鏈袋」，適合放規格各不相同的東西（鍵盤有軸體、螢幕有解析度、咖啡秤有精度、金流有各自回傳的錯誤碼），不用每賣一種新商品就加 20 個大多數是 `NULL` 的欄位。
- **陣列（Array，`TEXT[]`）**：像貼在商品外盒上的「多張標籤貼紙」，例如 `ARRAY['無線', '熱銷', '機械鍵盤']`。

### 3.1.1 正規化 vs `JSONB` 選型原則

| 判斷面向 | 建議正規化（獨立欄位／資料表） | 建議使用 `JSONB` |
| :--- | :--- | :--- |
| **查詢與統計頻率** | 幾乎每張報表都會 `JOIN`、`GROUP BY`、`SUM` 的核心欄位（如金額、狀態、下單時間、外鍵 ID） | 偶爾查詢、構造不固定的延伸屬性（如商品詳細規格 `products.attributes`） |
| **資料完整性要求** | 需要外鍵約束（FK）、嚴格型別或跨列唯一性 | 第三方 API 原始回傳、前端追蹤事件（如 `event_logs.payload`） |
| **欄位變動速度** | 欄位穩定、各筆資料結構幾乎一致 | 不同類別屬性差異大、常新增選填欄位（如 `orders.metadata` 的 `utm`） |

> **最佳實踐是「混合設計」**：就像 `products`、`orders` 與 `event_logs` 一樣，將**關鍵識別碼、金額、狀態與時間**保留為正規化欄位，把**變動快速或異質的附屬資訊**放進 `JSONB`。

### 3.1.2 `JSON` vs `JSONB` 差異

| 比較項目 | `JSON` | `JSONB`（實務首選） |
| :--- | :--- | :--- |
| **儲存方式** | 原樣保存文字字串 | 解析後轉存二進位結構 |
| **寫入速度** | 略快（不需解析重組） | 略慢（寫入時需解析） |
| **讀取與查詢速度** | 每次讀取都要重新解析 | **快很多**（直接定位鍵值） |
| **空白、鍵順序與重複鍵** | 原樣保留（包含重複鍵） | 去除空白、不保留鍵順序、重複鍵以最後一個為準 |
| **索引支援（GIN）** | 不支援 | **原生支援 GIN 索引**（詳見第 4 章） |
| **`@>`、`?`、`?\|`、`?&` 運算子** | 不支援 | **原生支援** |

### 3.1.3 `JSONB` 常用取值與篩選運算子

| 運算子 | 回傳型別 | 用途說明 |
| :--- | :---: | :--- |
| `->` | `JSONB` | 取物件鍵值或陣列索引（保留 JSON 引號與型別） |
| `->>` | `TEXT` | 取物件鍵值或陣列索引並轉成純文字（拿來比對文字或轉型用） |
| `#>` | `JSONB` | 依路徑陣列取巢狀值，例如 `metadata #> '{utm,source}'` |
| `#>>` | `TEXT` | 依路徑陣列取巢狀純文字，例如 `metadata #>> '{utm,source}'` |
| `@>` | `BOOLEAN` | 左側是否**包含（Contains）**右側的 JSON 結構（可吃 GIN 索引） |
| `?` | `BOOLEAN` | 頂層是否包含指定鍵名（或字串陣列含指定元素） |
| `?\|` | `BOOLEAN` | 頂層是否包含 `ARRAY[...]` 中的**任一**鍵名 |
| `?&` | `BOOLEAN` | 頂層是否包含 `ARRAY[...]` 中的**全部**鍵名 |

```sql
-- 3.1.3a 搭配 orders.metadata 示範 ->、->>、#>、#>>、@>
SELECT
    o.order_no,
    o.metadata -> 'channel'           AS channel_jsonb,
    o.metadata ->> 'channel'          AS channel_text,
    o.metadata #> '{utm,source}'      AS utm_source_jsonb,
    o.metadata #>> '{utm,source}'     AS utm_source_text,
    o.metadata @> '{"is_gift": true}'::JSONB AS is_gift_match
FROM public.orders AS o
WHERE o.order_id IN (1, 15)
ORDER BY o.order_id;
```

**預期輸出（共 2 筆）**：

| order_no | channel_jsonb | channel_text | utm_source_jsonb | utm_source_text | is_gift_match |
| :--- | :--- | :--- | :--- | :--- | :---: |
| `FS-202602-00001` | `"ios_app"` | `ios_app` | `"google"` | `google` | `false` |
| `FS-202601-00015` | `"line_mini"` | `line_mini` | `"instagram"` | `instagram` | `true` |

```sql
-- 3.1.3b 搭配 products.attributes 示範 @>、?、?|、?&
SELECT
    (SELECT COUNT(*) FROM public.products
     WHERE attributes @> '{"brand": "山岳"}'::JSONB) AS brand_mountain,
    (SELECT COUNT(*) FROM public.products
     WHERE attributes ? 'wireless') AS has_wireless_key,
    (SELECT COUNT(*) FROM public.products
     WHERE attributes ?| ARRAY['hot_swap', 'anc']) AS has_hotswap_or_anc,
    (SELECT COUNT(*) FROM public.products
     WHERE attributes ?& ARRAY['brand', 'weight_g']) AS has_brand_and_weight;
```

**預期輸出**：

| brand_mountain | has_wireless_key | has_hotswap_or_anc | has_brand_and_weight |
| :---: | :---: | :---: | :---: |
| 7 | 3 | 3 | 5 |

*(註：包含 `wireless` 鍵的 3 項商品為 `SKU-WK-001`、`SKU-WK-002`、`SKU-CP-001`；同時擁有 `brand` 與 `weight_g` 的 5 項商品為商品 1、2、4、19、33。)*

接著搭配 `event_logs.payload` 統計金流失敗（`payment_failed`）原因：

```sql
-- 3.1.3c 解析 event_logs.payload 中的金流失敗事件（共 31 筆）
SELECT
    e.payload ->> 'gateway'    AS gateway,
    e.payload ->> 'error_code' AS error_code,
    COUNT(*) AS fail_count,
    COUNT(*) FILTER (WHERE (e.payload ->> 'retryable')::BOOLEAN) AS retryable_count
FROM public.event_logs AS e
WHERE e.event_type = 'payment_failed'
GROUP BY 1, 2
ORDER BY fail_count DESC, gateway;
```

**預期輸出（共 3 筆，合計 31 筆失敗事件，其中 21 筆可重試）**：

| gateway | error_code | fail_count | retryable_count |
| :--- | :--- | :---: | :---: |
| `newebpay` | `TIMEOUT` | 11 | 11 |
| `ecpay` | `CARD_DECLINED` | 10 | 0 |
| `line_pay` | `3DS_FAILED` | 10 | 10 |

### 3.1.4 展開與修改 `JSONB`：`jsonb_array_elements` 與 `jsonb_set`

- **`jsonb_array_elements(jsonb)`**（保留 `JSONB`）與 **`jsonb_array_elements_text(jsonb)`**（轉成 `TEXT`）：把 JSON 陣列拆成多列，方便做分組統計。
- **`jsonb_set(target, path, new_value [, create_if_missing])`**：回傳更新指定路徑後的新 `JSONB`（不會原地修改，須搭配 `UPDATE` 寫回；`create_if_missing` 預設為 `true`）。

```sql
-- 3.1.4a 展開 products.attributes 中的 wireless JSON 陣列（以 jsonb_typeof 防呆）
SELECT
    p.sku,
    p.product_name,
    elem AS wireless_mode
FROM public.products AS p
CROSS JOIN LATERAL jsonb_array_elements_text(p.attributes -> 'wireless') AS elem
WHERE jsonb_typeof(p.attributes -> 'wireless') = 'array'
ORDER BY p.product_id, elem;

-- 3.1.4b 統計 event_logs.payload.tags 的標籤出現次數（共 500 筆事件，每筆 2 個標籤）
SELECT
    tag,
    COUNT(*) AS event_count
FROM public.event_logs AS e
CROSS JOIN LATERAL jsonb_array_elements_text(e.payload -> 'tags') AS tag
WHERE jsonb_typeof(e.payload -> 'tags') = 'array'
GROUP BY tag
ORDER BY event_count DESC, tag;

-- 3.1.4c 使用 jsonb_set 預覽更新並寫回（以交易包覆確保資料保持乾淨）
BEGIN;
UPDATE public.products
SET attributes = jsonb_set(
    jsonb_set(attributes, '{weight_g}', '910'::JSONB),
    '{verified}',
    'true'::JSONB
)
WHERE sku = 'SKU-KB-001'
RETURNING sku, attributes;
ROLLBACK;
```

**預期輸出（3.1.4a 共 6 筆；3.1.4b 共 6 筆；3.1.4c 回傳 1 筆）**：

*3.1.4a*：

| sku | product_name | wireless_mode |
| :--- | :--- | :--- |
| `SKU-WK-001` | 三模無線茶軸鍵盤 75% | `2.4g` |
| `SKU-WK-001` | 三模無線茶軸鍵盤 75% | `bluetooth` |
| `SKU-WK-002` | 矮軸便攜無線鍵盤 | `2.4g` |
| `SKU-WK-002` | 矮軸便攜無線鍵盤 | `bluetooth` |
| `SKU-CP-001` | 人體工學垂直滑鼠 | `2.4g` |
| `SKU-CP-001` | 人體工學垂直滑鼠 | `bluetooth` |

*3.1.4b*：`funnel`（375）、`page_view`（200）、`add_to_cart`（100）、`search`（94）、`web`（94）、`checkout_start`（75）。

*3.1.4c*：`SKU-KB-001` 的 `attributes` 變為 `{"brand": "極光", "layout": "87", "switch": "blue", "verified": true, "weight_g": 910, "warranty_months": 24}`，接著 `ROLLBACK` 會自動復原為原本的 `weight_g: 890` 且無 `verified` 鍵。

### 3.1.5 陣列（`TEXT[]`）常用運算子與 `unnest`

當欄位的值是一組單純的同型別清單（如商品標籤 `products.tags`、會員興趣 `customers.interests`），使用原生陣列 **`TEXT[]`** 比 `JSONB` 更緊湊、型別更嚴格！

| 運算子／函數 | 白話含義 | 範例 |
| :--- | :--- | :--- |
| `@>` | 包含右側**全部**元素 | `tags @> ARRAY['無線', '熱銷']` |
| `<@` | 左側所有元素都**包含於**右側集合 | `tags <@ ARRAY['咖啡', '入門', '台灣製', '限量', '收藏']` |
| `&&` | 兩個陣列有**交集**（至少重疊 1 個元素） | `tags && ARRAY['咖啡', '露營']` |
| `值 = ANY(陣列)` | 陣列中是否包含某個單一值 | `'旗艦' = ANY(tags)` |
| `unnest(陣列)` | 把陣列拆成多列（方便 `GROUP BY` 排行） | `CROSS JOIN LATERAL unnest(tags) AS t(tag)` |

```sql
-- 3.1.5a 一次演練四種陣列運算子
SELECT
    (SELECT COUNT(*) FROM public.products WHERE tags @> ARRAY['無線', '熱銷']) AS contains_all,
    (SELECT COUNT(*) FROM public.products WHERE tags && ARRAY['咖啡', '露營']) AS overlaps_any,
    (SELECT COUNT(*) FROM public.products WHERE tags <@ ARRAY['咖啡', '入門', '台灣製', '限量', '收藏']) AS contained_by,
    (SELECT COUNT(*) FROM public.products WHERE '旗艦' = ANY(tags)) AS has_flagship;

-- 3.1.5b 使用 unnest 統計最熱門的前 6 個商品標籤
SELECT
    t.tag,
    COUNT(*) AS product_count
FROM public.products AS p
CROSS JOIN LATERAL unnest(p.tags) AS t(tag)
GROUP BY t.tag
ORDER BY product_count DESC, t.tag
LIMIT 6;
```

**預期輸出**：

| contains_all | overlaps_any | contained_by | has_flagship |
| :---: | :---: | :---: | :---: |
| 2 | 9 | 2 | 3 |

| tag | product_count |
| :--- | :---: |
| 無線 | 8 |
| 熱銷 | 7 |
| 辦公 | 7 |
| 咖啡 | 5 |
| 居家 | 5 |
| 輕量 | 5 |

*(註：`contains_all` 為商品 3 與 12；`contained_by` 為商品 18 與 34；`has_flagship` 為商品 5、7 與 19；`輕量` 與 `露營` 並列 5 筆，依排序顯示 `輕量`。)*

> [!WARNING]
> **使用 `JSONB` 與陣列常見陷阱**：
> 1. **混淆 `->` 與 `->>`**：`payload -> 'latency_ms'` 回傳的是 `JSONB`，直接拿來和整數比較會報型別錯誤。請改用 `(payload ->> 'latency_ms')::INTEGER > 2500`（前提是該鍵確實為數字格式）。
> 2. **`jsonb_array_elements` 遇到非陣列會直接出現錯誤**：值是字串、數字或物件時會報錯（例如 `cannot extract elements from a scalar`）；若只是缺少該鍵（如 `payment_failed` 的 `payload` 沒有 `tags`），則不會報錯，只是展開成 0 筆。同一個鍵可能混有不同格式時，先用 `WHERE jsonb_typeof(payload -> 'tags') = 'array'` 防呆最安全。
> 3. **`jsonb_set` 的兩個坑**：① 若**中間層**路徑不存在（例如更新 `{specs,color}` 但沒有 `specs` 鍵），它會默默不做任何修改；② 只要傳入任何一個 SQL `NULL` 參數（例如想放空值卻忘記寫 `'null'::JSONB`），**整個回傳值會變成 SQL `NULL`**，直接把原本整個欄位清空！

---

## 3.2 交易隔離與 PL/pgSQL 基礎

**白話比喻**：
- **交易（Transaction）**：像把「扣我 200 元」和「加對方 200 元」兩張紙條放進同一個**封口信封**——要嘛兩張一起生效（`COMMIT`），要嘛整包作廢（`ROLLBACK`），絕不會出現「扣了錢卻沒入帳」。
- **儲存點（`SAVEPOINT`）**：像玩 RPG 的「存檔點」，支線打輸了只退回剛才的存檔點，不必整個遊戲重來。
- **交易式 DDL**：連「蓋房間（`CREATE TABLE`）」和「改格局（`ALTER TABLE`）」都裝得進那個信封裡，失敗或反悔時整棟建築直接回復原狀！
- **觸發程序（Trigger）**：像金庫門口的「自動監視器」，只要有人 `INSERT`/`UPDATE`/`DELETE` 資料，就默默把變更前後的快照抄進 `audit_events`。

### 3.2.1 `BEGIN`、`COMMIT`、`ROLLBACK`、`SAVEPOINT` 與交易式 DDL

```mermaid
flowchart LR
    Start["BEGIN 開始交易"] --> Ddl["CREATE TABLE / ALTER TABLE"]
    Ddl --> Sp["SAVEPOINT sp_before_bad"]
    Sp --> Bad["可疑異動或測試寫入"]
    Bad --> RbSp["ROLLBACK TO SAVEPOINT sp_before_bad"]
    RbSp --> Safe["保留先前成功步驟"]
    Safe --> End{"決定提交或放棄"}
    End -->|"一切正確"| Commit["COMMIT 永久生效"]
    End -->|"測試演練/發生錯誤"| Rollback["ROLLBACK 包含 DDL 全部復原"]
```

和部分其他資料庫（如 Oracle、MySQL 常見引擎中 DDL 會自動提交）不同，**PostgreSQL 幾乎所有 DDL 都支援交易**（`TRUNCATE`、`CREATE TABLE`、`ALTER TABLE`、`DROP TABLE`、`CREATE INDEX` 等皆可包進交易復原；少數例外如 `CREATE INDEX CONCURRENTLY`、`VACUUM` 不可在交易區塊內執行）。

```sql
-- 3.2.1 交易式 DDL + SAVEPOINT 演練（執行後完全不留下任何測試表）
BEGIN;

CREATE TABLE public.tmp_ddl_demo (
    demo_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    note    TEXT NOT NULL
);

ALTER TABLE public.tmp_ddl_demo
    ADD COLUMN created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;

INSERT INTO public.tmp_ddl_demo (note) VALUES ('第一筆有效紀錄');

SAVEPOINT sp_after_first;

INSERT INTO public.tmp_ddl_demo (note) VALUES ('這筆等一下要單獨撤銷');

-- 退回存檔點：只撤銷第二筆，保留第一筆與資料表結構
ROLLBACK TO SAVEPOINT sp_after_first;
RELEASE SAVEPOINT sp_after_first;

SELECT demo_id, note FROM public.tmp_ddl_demo;

-- 整筆交易 ROLLBACK：連 CREATE TABLE 與 ALTER TABLE 都會一起消失！
ROLLBACK;

-- 驗證：應回傳 NULL（代表 public.tmp_ddl_demo 完全不存在）
SELECT to_regclass('public.tmp_ddl_demo') AS demo_table_exists;
```

**預期輸出**：交易內 `SELECT` 顯示 **1 筆**（`第一筆有效紀錄`）；`ROLLBACK` 後 `demo_table_exists` 為 **`NULL`**。

### 3.2.2 交易隔離層級（Transaction Isolation Levels）

PostgreSQL 採用 **MVCC（多版本並行控制，第 6 章會深入剖析）**，做到「讀不阻塞寫、寫不阻塞讀」。同時提供四個 SQL 標準隔離層級（實際行為有三種）：

| 隔離層級 | 髒讀（Dirty Read） | 不可重複讀（Non-repeatable Read） | 幻讀（Phantom Read） | 序列化異常（Write Skew 等） | 備註 |
| :--- | :---: | :---: | :---: | :---: | :--- |
| `READ UNCOMMITTED` | 不會 | 可能 | 可能 | 可能 | 在 PostgreSQL 中**等同 `READ COMMITTED`** |
| `READ COMMITTED`（**預設**） | 不會 | 可能 | 可能 | 可能 | 每句 SQL 看到該句開始時已提交的最新快照 |
| `REPEATABLE READ` | 不會 | 不會 | 不會 | 可能 | 整個交易共用**同一份**快照；並行修改同一列可能觸發衝突錯誤 |
| `SERIALIZABLE` | 不會 | 不會 | 不會 | **不會** | 最嚴格（SSI 機制），偵測到衝突會拋錯並要求應用程式重試 |

> [!TIP]
> 在 `REPEATABLE READ` 或 `SERIALIZABLE` 下，應用程式**必須實作重試邏輯（Retry Loop）**。一旦捕捉到錯誤代碼 `40001`（`could not serialize access due to concurrent update` / `dependencies`），只要整筆交易重跑一次即可。設定方式：`BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ;`（或 `SERIALIZABLE`）。

### 3.2.3 錢包轉帳一致性演練（`wallets` + 防止死結）

實務做轉帳時，要同時照顧三件事：
1. **原子性（Atomicity）**：扣款與入帳在同一個交易中完成，並依賴 `ck_wallets_balance_non_negative`（`balance >= 0`）把關。
2. **鎖列防競態（Lost Update）**：使用 `SELECT ... FOR UPDATE` 鎖住參與轉帳的錢包列。
3. **固定加鎖順序防死結（Deadlock）**：永遠先鎖 `customer_id` 較小的錢包（例如無論 1→2 還是 2→1，都先鎖 1 再鎖 2）。

在測試資料中，會員 1（陳小明）錢包初始餘額為 **`673.00`**，會員 2（林佳慧）為 **`846.00`**。

```sql
-- 3.2.3 錢包轉帳 200 元演練（使用固定順序鎖定，最後 ROLLBACK 保持初始資料）
BEGIN;

-- 確認轉帳前餘額（673.00 / 846.00）
SELECT customer_id, balance FROM public.wallets WHERE customer_id IN (1, 2) ORDER BY customer_id;

-- 依 customer_id 由小到大鎖定兩筆錢包列，避免雙方互鎖造成 Deadlock
SELECT customer_id, balance
FROM public.wallets
WHERE customer_id IN (1, 2)
ORDER BY customer_id
FOR UPDATE;

-- 扣款與入帳（會員 1 -> 會員 2：200.00 元）
UPDATE public.wallets
SET balance = balance - 200.00, updated_at = CURRENT_TIMESTAMP
WHERE customer_id = 1;

UPDATE public.wallets
SET balance = balance + 200.00, updated_at = CURRENT_TIMESTAMP
WHERE customer_id = 2;

-- 確認轉帳後餘額（473.00 / 1046.00，總和仍是 1519.00）
SELECT customer_id, balance FROM public.wallets WHERE customer_id IN (1, 2) ORDER BY customer_id;

ROLLBACK;
```

**預期輸出**：
- 轉帳前：會員 1 = `673.00`、會員 2 = `846.00`（總和 `1519.00`）。
- 轉帳後：會員 1 = `473.00`、會員 2 = `1046.00`（總和 `1519.00`）。
- `ROLLBACK` 後：恢復初始餘額 `673.00` 與 `846.00`。

### 3.2.4 檢視表（`VIEW`）與實體化檢視表（`MATERIALIZED VIEW`）

- **`VIEW`（一般檢視表）**：像存下來的「常用查詢捷徑」，**不額外佔空間**，每次查它都會即時跑底層 SQL 讀最新資料。
- **`MATERIALIZED VIEW`（實體化檢視表）**：像「拍好存進磁碟的報表照片」，查詢超快但資料不會自動更新，需手動或排程執行 `REFRESH MATERIALIZED VIEW`（若想刷新時不阻塞讀取，需加上 `CONCURRENTLY`，且必須先建好涵蓋所有列的 `UNIQUE INDEX`）。

```sql
-- 3.2.4 建立每月營收檢視表（包於交易中示範，最後 ROLLBACK 不留下多餘物件）
BEGIN;

CREATE VIEW public.v_monthly_revenue AS
SELECT
    TO_CHAR(DATE_TRUNC('month', o.ordered_at AT TIME ZONE 'Asia/Taipei'), 'YYYY-MM') AS ym,
    COUNT(*) FILTER (WHERE o.status IN ('paid', 'shipped', 'completed')) AS valid_orders,
    SUM(o.total_amount) FILTER (WHERE o.status IN ('paid', 'shipped', 'completed')) AS valid_revenue
FROM public.orders AS o
GROUP BY DATE_TRUNC('month', o.ordered_at AT TIME ZONE 'Asia/Taipei');

SELECT * FROM public.v_monthly_revenue ORDER BY ym LIMIT 4;

ROLLBACK;
```

**預期輸出（顯示前 4 筆）**：`2025-07`（`944760.00`）、`2025-08`（`768450.00`）、`2025-09`（`757760.00`）、`2025-10`（`807840.00`）。

### 3.2.5 觸發程序（`TRIGGER`）搭配 `audit_events` 自動記錄異動

PostgreSQL 的觸發程序分成兩步：先寫一個回傳 `TRIGGER` 型別的函數，再用 `CREATE TRIGGER` 把它掛到指定資料表上。函數中會用到幾個內建變數：
- `TG_TABLE_NAME`：觸發的資料表名稱。
- `TG_OP`：操作類型（`'INSERT'` / `'UPDATE'` / `'DELETE'`）。
- `OLD` / `NEW`：異動前與異動後的該列資料（用 `to_jsonb(OLD)`、`to_jsonb(NEW)` 轉存稽核快照再合適不過！）。

```sql
-- 3.2.5 為 products 掛上稽核觸發程序，自動寫入 audit_events（最後 ROLLBACK）
BEGIN;

CREATE OR REPLACE FUNCTION public.fn_audit_product_change()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        INSERT INTO public.audit_events (table_name, action, record_pk, old_data, new_data)
        VALUES (TG_TABLE_NAME, TG_OP, NEW.product_id::TEXT, NULL, to_jsonb(NEW));
        RETURN NEW;
    ELSIF TG_OP = 'UPDATE' THEN
        INSERT INTO public.audit_events (table_name, action, record_pk, old_data, new_data)
        VALUES (TG_TABLE_NAME, TG_OP, NEW.product_id::TEXT, to_jsonb(OLD), to_jsonb(NEW));
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO public.audit_events (table_name, action, record_pk, old_data, new_data)
        VALUES (TG_TABLE_NAME, TG_OP, OLD.product_id::TEXT, to_jsonb(OLD), NULL);
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$;

CREATE TRIGGER trg_products_audit
AFTER INSERT OR UPDATE OR DELETE ON public.products
FOR EACH ROW
EXECUTE FUNCTION public.fn_audit_product_change();

-- 試著調漲商品 1 的單價
UPDATE public.products
SET unit_price = 2590.00
WHERE product_id = 1;

-- 觀察 audit_events 自動記錄了異動前後價格
SELECT
    table_name,
    action,
    record_pk,
    (old_data ->> 'unit_price')::NUMERIC AS old_price,
    (new_data ->> 'unit_price')::NUMERIC AS new_price,
    changed_by
FROM public.audit_events;

ROLLBACK;
```

**預期輸出（交易內回傳 1 筆，`ROLLBACK` 後 `audit_events` 恢復為 0 筆）**：`table_name = 'products'`、`action = 'UPDATE'`、`record_pk = '1'`、`old_price = 2490.00`、`new_price = 2590.00`。

### 3.2.6 PL/pgSQL 函數（`FUNCTION`）與預存程序（`PROCEDURE`）

| 比較項目 | `FUNCTION` | `PROCEDURE`（PG 11+） |
| :--- | :--- | :--- |
| **呼叫方式** | 在 SQL 中呼叫：`SELECT fn(...)` | 用專屬指令：`CALL sp(...)` |
| **回傳值** | 可回傳單值、表格（`RETURNS TABLE`）或 `TRIGGER` | 無直接回傳值（可搭配 `INOUT` 參數） |
| **交易控制（`COMMIT`/`ROLLBACK`）** | **不允許** | **允許**（但呼叫端不可包在顯式 `BEGIN; ...` 區塊內） |
| **常見用途** | 計算邏輯、觸發程序、查詢封裝 | 批次轉帳、定期資料搬移等流程控制 |

```sql
-- 3.2.6a 函數範例：依會員等級計算折扣後金額
BEGIN;

CREATE OR REPLACE FUNCTION public.fn_calc_vip_price(
    p_tier   TEXT,
    p_amount NUMERIC
)
RETURNS NUMERIC
LANGUAGE plpgsql
AS $$
DECLARE
    v_rate NUMERIC;
BEGIN
    IF p_amount < 0 THEN
        RAISE EXCEPTION '金額不可為負數，收到：%', p_amount;
    END IF;

    v_rate := CASE p_tier
        WHEN 'platinum' THEN 0.85
        WHEN 'gold'     THEN 0.90
        WHEN 'silver'   THEN 0.95
        ELSE 1.00
    END;

    RETURN ROUND(p_amount * v_rate, 2);
END;
$$;

SELECT
    customer_id,
    full_name,
    tier,
    public.fn_calc_vip_price(tier, 1000.00) AS discounted_price
FROM public.customers
WHERE customer_id IN (1, 10, 20, 40)
ORDER BY customer_id;

-- 3.2.6b 預存程序範例：安全錢包轉帳（無內部 COMMIT，可於交易內測試並 ROLLBACK）
CREATE OR REPLACE PROCEDURE public.sp_transfer_wallet(
    p_from_customer_id BIGINT,
    p_to_customer_id   BIGINT,
    p_amount           NUMERIC
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_from_balance NUMERIC;
BEGIN
    IF p_from_customer_id = p_to_customer_id THEN
        RAISE EXCEPTION '轉出與轉入會員不可相同';
    END IF;
    IF p_amount <= 0 THEN
        RAISE EXCEPTION '轉帳金額必須大於 0，收到：%', p_amount;
    END IF;

    -- 依 ID 由小到大加鎖，避免死結
    PERFORM 1
    FROM public.wallets
    WHERE customer_id IN (p_from_customer_id, p_to_customer_id)
    ORDER BY customer_id
    FOR UPDATE;

    SELECT balance INTO v_from_balance
    FROM public.wallets
    WHERE customer_id = p_from_customer_id;

    IF v_from_balance IS NULL THEN
        RAISE EXCEPTION '找不到轉出會員 % 的錢包', p_from_customer_id;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.wallets WHERE customer_id = p_to_customer_id) THEN
        RAISE EXCEPTION '找不到轉入會員 % 的錢包', p_to_customer_id;
    END IF;
    IF v_from_balance < p_amount THEN
        RAISE EXCEPTION '餘額不足：目前餘額 %，欲轉出 %', v_from_balance, p_amount;
    END IF;

    UPDATE public.wallets
    SET balance = balance - p_amount, updated_at = CURRENT_TIMESTAMP
    WHERE customer_id = p_from_customer_id;

    UPDATE public.wallets
    SET balance = balance + p_amount, updated_at = CURRENT_TIMESTAMP
    WHERE customer_id = p_to_customer_id;
END;
$$;

CALL public.sp_transfer_wallet(1, 2, 100.00);

SELECT customer_id, balance
FROM public.wallets
WHERE customer_id IN (1, 2)
ORDER BY customer_id;

ROLLBACK;
```

**預期輸出**：
- `fn_calc_vip_price`：會員 1（`platinum` → `850.00`）、會員 10（`gold` → `900.00`）、會員 20（`silver` → `950.00`）、會員 40（`standard` → `1000.00`）。
- `CALL sp_transfer_wallet(1, 2, 100.00)` 後：會員 1 = `573.00`、會員 2 = `946.00`；`ROLLBACK` 後復原。

> [!WARNING]
> **交易與 PL/pgSQL 常見地雷**：
> 1. **忘記結束交易（`idle in transaction`）**：在 `psql` 或程式裡下了 `BEGIN;` 卻沒 `COMMIT` 或 `ROLLBACK`，連線會一直卡住並阻止 Vacuum 回收舊版本（第 6 章重點），嚴重時甚至導致整張表鎖等待雪崩。
> 2. **過度使用 `BEGIN ... EXCEPTION`**：PL/pgSQL 中每個 `EXCEPTION` 區塊底層都會建立一個隱式 `SAVEPOINT`（子交易），放在迴圈裡跑上萬次會大幅拖慢效能並消耗交易識別碼。
> 3. **呼叫含內部 `COMMIT` 的 `PROCEDURE`**：這類程序**不可**在顯式 `BEGIN; ... ROLLBACK;` 區塊裡呼叫，否則會報 `invalid transaction termination`。
> 4. **正式環境的 DDL 鎖風險**：即使支援交易式 DDL，在線上交易尖峰執行 `ALTER TABLE` 仍可能持有高強度鎖（`ACCESS EXCLUSIVE`），建議離峰執行並搭配 `SET lock_timeout = '3s';`。

---

## 實作檢核練習

請先在 [`docs/sql/ch03_practice.sql`](#/database/postgresql/sql/ch03-practice) 中親自執行與驗證下列 6 題，再展開核對解答：

### 練習 1（`JSONB` 篩選與轉型）：找出可重試且延遲超過 2,500ms 的金流失敗事件
從 `event_logs` 中找出 `event_type = 'payment_failed'`、且 `payload` 中 `retryable` 為 `true`、`latency_ms > 2500` 的事件，輸出 `event_id`、`gateway`、`error_code` 與 `latency_ms`（依 `latency_ms` 遞減排列）。

**參考解答**

```sql
SELECT
    event_id,
    payload ->> 'gateway' AS gateway,
    payload ->> 'error_code' AS error_code,
    (payload ->> 'latency_ms')::INTEGER AS latency_ms
FROM public.event_logs
WHERE event_type = 'payment_failed'
  AND payload @> '{"retryable": true}'::JSONB
  AND (payload ->> 'latency_ms')::INTEGER > 2500
ORDER BY latency_ms DESC;
```

**預期輸出（共 12 筆，此處顯示前 4 筆）**：`event_id = 176`（`line_pay` / `3DS_FAILED` / `4896`）、`352`（`newebpay` / `TIMEOUT` / `4792`）、`112`（`newebpay` / `TIMEOUT` / `4552`）、`464`（`line_pay` / `3DS_FAILED` / `4344`）。

### 練習 2（`JSONB` 巢狀與數值比較）：篩選重量超過 500g 的商品
請先確認 `attributes` 同時存在 `brand` 與 `weight_g` 鍵（提示：用 `?&`），再篩出 `weight_g > 500` 的商品。

**參考解答**

```sql
SELECT
    sku,
    product_name,
    attributes ->> 'brand' AS brand,
    (attributes ->> 'weight_g')::INTEGER AS weight_g
FROM public.products
WHERE attributes ?& ARRAY['brand', 'weight_g']
  AND (attributes ->> 'weight_g')::INTEGER > 500
ORDER BY weight_g DESC;
```

**預期輸出（共 3 筆）**：`SKU-KB-002`（紅軸靜音機械鍵盤 104 鍵 / `1050`）、`SKU-KB-001`（青軸機械鍵盤 87 鍵 / `890`）、`SKU-WK-002`（矮軸便攜無線鍵盤 / `520`）。

### 練習 3（陣列 `TEXT[]` 與 `JSONB` 偏好）：統計符合特定條件的會員與商品數
請查出：① `customers.preferences` 中 `newsletter = true` 且 `invoice_type = 'cloud'` 的會員數；② `products.tags` 與 `ARRAY['咖啡', '露營']` 有交集的商品數。

**參考解答**

```sql
SELECT
    (SELECT COUNT(*)
     FROM public.customers
     WHERE preferences @> '{"newsletter": true, "invoice_type": "cloud"}'::JSONB) AS nl_cloud_customers,
    (SELECT COUNT(*)
     FROM public.products
     WHERE tags && ARRAY['咖啡', '露營']) AS coffee_or_camping_products;
```

**預期輸出**：`nl_cloud_customers = 10`、`coffee_or_camping_products = 9`。

### 練習 4（交易與條件檢查防透支）：嘗試從會員 1 轉出超過餘額的金額（1,000 元）
請在 `BEGIN; ... ROLLBACK;` 交易內，用 `SAVEPOINT` 或 `DO $$ ... EXCEPTION WHEN check_violation` 驗證 `wallets` 的 `ck_wallets_balance_non_negative` 約束會擋下超額扣款，並確保交易結束後會員 1 餘額仍為 `673.00`。

**參考解答**

```sql
BEGIN;

DO $$
BEGIN
    UPDATE public.wallets
    SET balance = balance - 1000.00
    WHERE customer_id = 1;
EXCEPTION
    WHEN check_violation THEN
        RAISE NOTICE '已依 CHECK 約束成功擋下透支轉帳！';
END;
$$;

SELECT customer_id, balance FROM public.wallets WHERE customer_id = 1;

ROLLBACK;
```

**預期輸出**：訊息區顯示 `NOTICE: 已依 CHECK 約束成功擋下透支轉帳！`，查詢結果顯示會員 1 餘額維持 **`673.00`**。

### 練習 5（交易式 DDL）：驗證 `ALTER TABLE ... ADD COLUMN` 失敗復原
在 `BEGIN; ... ROLLBACK;` 中於 `public.departments` 暫時新增一個欄位 `tmp_note TEXT`，確認它確實存在，接著 `ROLLBACK` 並查詢 `information_schema.columns` 驗證欄位已不存在。

**參考解答**

```sql
BEGIN;
ALTER TABLE public.departments ADD COLUMN tmp_note TEXT;
SELECT COUNT(*) AS exists_inside_tx
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'departments' AND column_name = 'tmp_note';
ROLLBACK;

SELECT COUNT(*) AS exists_after_rollback
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'departments' AND column_name = 'tmp_note';
```

**預期輸出**：`exists_inside_tx = 1`、`exists_after_rollback = 0`。

### 練習 6（`TRIGGER` 綜合練習）：攔截 `wallets` 餘額異動寫入 `audit_events`
請在 `BEGIN; ... ROLLBACK;` 內，為 `public.wallets` 建立一個 `AFTER UPDATE` 觸發程序，當 `OLD.balance IS DISTINCT FROM NEW.balance` 時才記錄一筆異動到 `public.audit_events`（避免單純修改備註或時間也塞爆稽核表）。

**參考解答**

```sql
BEGIN;

CREATE OR REPLACE FUNCTION public.fn_audit_wallet_balance()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF OLD.balance IS DISTINCT FROM NEW.balance THEN
        INSERT INTO public.audit_events (table_name, action, record_pk, old_data, new_data)
        VALUES (TG_TABLE_NAME, TG_OP, NEW.wallet_id::TEXT, to_jsonb(OLD), to_jsonb(NEW));
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_wallets_balance_audit
AFTER UPDATE ON public.wallets
FOR EACH ROW
EXECUTE FUNCTION public.fn_audit_wallet_balance();

-- 這次只更新時間，不應產生稽核紀錄
UPDATE public.wallets SET updated_at = CURRENT_TIMESTAMP WHERE customer_id = 1;
-- 這次更新餘額，應產生 1 筆稽核紀錄
UPDATE public.wallets SET balance = balance + 50.00 WHERE customer_id = 1;

SELECT table_name, action, record_pk,
       (old_data ->> 'balance')::NUMERIC AS old_balance,
       (new_data ->> 'balance')::NUMERIC AS new_balance
FROM public.audit_events;

ROLLBACK;
```

**預期輸出**：交易內回傳 **1 筆**（`wallets` / `UPDATE` / `record_pk = '1'` / `old_balance = 673.00` / `new_balance = 723.00`）；`ROLLBACK` 後 `audit_events` 恢復為 0 筆。

---

## 延伸免費資源

- [Crunchy Data Postgres Playground](https://www.crunchydata.com/developers/playground)：提供陣列與 `JSONB` 的免安裝互動教學環境。
- [PostgreSQL 正體中文使用手冊（PostgreSQL.TW）](https://docs.postgresql.tw/)：查閱 `JSON` 函數與運算子、陣列、交易隔離與 PL/pgSQL 完整語法參考。
- [PostgreSQL Tutorial（Neon 版）— Advanced](https://neon.com/postgresql/advanced)：進階交易、`JSONB`、觸發程序與 PL/pgSQL 專題演練。

---

上一章：[第 2 章：實戰查詢與報表分析](#/database/postgresql/chapters/02-query-and-analytics) | [回總覽](#/database/postgresql/overview) | 下一章：[第 4 章：索引策略與查詢效能調校](#/database/postgresql/chapters/04-indexing-and-tuning)
