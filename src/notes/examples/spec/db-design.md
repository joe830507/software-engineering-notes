# 資料庫設計文件：範本庫

> 資料庫設計文件定義**資料怎麼存**：有哪些表、彼此關聯、每個欄位的型別與限制、要建哪些索引、為什麼這樣設計。DBA 審核的就是這份，所以除了「是什麼」，也要寫清楚查詢模式與資料量，讓索引設計有依據。

| 項目 | 內容 |
|---|---|
| 系統 | SQL 產生器 v1.1 範本庫 |
| 資料庫 | Oracle 19c，字元集 AL32UTF8，國家字元集 AL16UTF16 |
| Schema | `SQLGEN`（擁有者）；應用程式以 `SQLGEN_APP` 連線 |
| 文件版本 | v1.0（2026-12-16，草案） |
| 依據 | [API 規格書](#/examples/spec/api-spec)、[ADR-004](#/examples/spec/adr) |
| 撰寫 | 後端工程師；審核：DBA |

## 設計總覽

### ERD

```text
┌──────────────────┐ 1    * ┌──────────────────────┐ 1    * ┌───────────────────┐
│ SG_USER          ├───────<│ SG_TEMPLATE          ├───────<│ SG_TEMPLATE_TAG   │
├──────────────────┤  owns  ├──────────────────────┤        ├───────────────────┤
│ PK USER_ID       │        │ PK TEMPLATE_ID       │        │ PK,FK TEMPLATE_ID │
│    USER_NAME     │        │ FK OWNER_ID          │        │ PK    TAG_NAME    │
│    EMAIL         │        │    TEMPLATE_NAME     │        └───────────────────┘
│    CREATED_AT    │        │    DESCRIPTION       │
│    LAST_LOGIN_AT │        │    VISIBILITY        │
└─────────┬────────┘        │    DEFINITION (JSON) │
          │ 1               │    FAVORITE_COUNT    │
          │                 │    VERSION_NO        │
          │                 │    CREATED_AT        │
          │                 │    UPDATED_AT        │
          │                 │    DELETED_AT        │
          │                 └───────────┬──────────┘
          │                             │ 1
          │ *                           │ *
┌─────────┴─────────────────────────────┴────────┐
│ SG_TEMPLATE_FAVORITE                           │
├────────────────────────────────────────────────┤
│ PK,FK TEMPLATE_ID   PK,FK USER_ID   CREATED_AT │
└────────────────────────────────────────────────┘
```

| 關聯 | 基數 | 說明 |
|---|---|---|
| SG_USER → SG_TEMPLATE | 1 : N | 一位使用者擁有多個範本 |
| SG_TEMPLATE → SG_TEMPLATE_TAG | 1 : N | 一個範本最多 5 個標籤 |
| SG_USER ↔ SG_TEMPLATE | M : N | 透過 SG_TEMPLATE_FAVORITE 表示收藏 |

### 命名規則

| 物件 | 規則 | 範例 |
|---|---|---|
| 資料表 | `SG_` + 單數名詞，全大寫、底線分隔 | `SG_TEMPLATE` |
| 主鍵 | `PK_表名` | `PK_SG_TEMPLATE` |
| 外鍵 | `FK_表名_欄名` | `FK_SG_TEMPLATE_OWNER_ID` |
| CHECK | `CK_表名_欄名` | `CK_SG_TEMPLATE_VISIBILITY` |
| 一般索引 | `IX_表名_用途` | `IX_SG_TEMPLATE_OWNER` |
| 唯一索引 | `UX_表名_用途` | `UX_SG_TEMPLATE_OWNER_NAME` |
| 時間欄位 | `_AT` 結尾，型別 `TIMESTAMP(6)`，存 UTC | `CREATED_AT` |

> 約束命名與 SQL 產生器的自動命名規則一致，表格 DDL 可直接用產生器產出後再補索引。

### 資料量估計

| 資料表 | 一年後筆數 | 平均列大小 | 成長來源 |
|---|---|---|---|
| SG_USER | 200 | 200 B | 首次登入 |
| SG_TEMPLATE | 5,000 | 8 KB（多為 JSON） | 儲存範本 |
| SG_TEMPLATE_TAG | 15,000 | 50 B | 每範本平均 3 個 |
| SG_TEMPLATE_FAVORITE | 20,000 | 50 B | 收藏 |

總量約 50 MB，不需分割（partition）。

## 資料表定義

### SG_USER

使用者，第一次登入時由 SSO 資料建立，之後每次登入更新姓名與登入時間。

| 欄位 | 型別 | 空值 | 預設 | 說明 |
|---|---|---|---|---|
| USER_ID | VARCHAR2(20) | N | | 主鍵；SSO 的員工代號 |
| USER_NAME | NVARCHAR2(50) | N | | 姓名 |
| EMAIL | VARCHAR2(200) | Y | | 電子郵件 |
| CREATED_AT | TIMESTAMP(6) | N | SYSTIMESTAMP | 建立時間 |
| LAST_LOGIN_AT | TIMESTAMP(6) | Y | | 最後登入時間 |

### SG_TEMPLATE

範本主檔。搜尋、排序、唯一性需要的屬性正規化成欄位；資料表定義整份存在 `DEFINITION`（ADR-004）。

| 欄位 | 型別 | 空值 | 預設 | 說明 |
|---|---|---|---|---|
| TEMPLATE_ID | NUMBER(12) | N | IDENTITY（ALWAYS） | 主鍵 |
| OWNER_ID | VARCHAR2(20) | N | | 擁有者，FK → SG_USER |
| TEMPLATE_NAME | NVARCHAR2(100) | N | | 範本名稱；同擁有者不分大小寫唯一（不含已刪除） |
| DESCRIPTION | NVARCHAR2(500) | Y | | 說明 |
| VISIBILITY | VARCHAR2(10) | N | `'PRIVATE'` | `PUBLIC`、`PRIVATE` |
| DEFINITION | CLOB | N | | 資料表定義 JSON，`IS JSON` 約束 |
| FAVORITE_COUNT | NUMBER(10) | N | 0 | 收藏數（反正規化，供排序） |
| VERSION_NO | NUMBER(10) | N | 1 | 樂觀鎖版本號，每次修改加 1 |
| CREATED_AT | TIMESTAMP(6) | N | SYSTIMESTAMP | 建立時間 |
| UPDATED_AT | TIMESTAMP(6) | N | SYSTIMESTAMP | 最後修改時間 |
| DELETED_AT | TIMESTAMP(6) | Y | | 軟刪除時間；NULL 代表未刪除 |

### SG_TEMPLATE_TAG

| 欄位 | 型別 | 空值 | 預設 | 說明 |
|---|---|---|---|---|
| TEMPLATE_ID | NUMBER(12) | N | | 主鍵之一，FK → SG_TEMPLATE，刪除時連帶刪除 |
| TAG_NAME | NVARCHAR2(20) | N | | 主鍵之一；小寫 |

### SG_TEMPLATE_FAVORITE

| 欄位 | 型別 | 空值 | 預設 | 說明 |
|---|---|---|---|---|
| TEMPLATE_ID | NUMBER(12) | N | | 主鍵之一，FK → SG_TEMPLATE，刪除時連帶刪除 |
| USER_ID | VARCHAR2(20) | N | | 主鍵之一，FK → SG_USER |
| CREATED_AT | TIMESTAMP(6) | N | SYSTIMESTAMP | 收藏時間 |

## 索引設計

### 查詢模式

索引依「實際會跑的查詢」設計，而不是每個欄位都建：

| 編號 | 查詢 | 來源 | 頻率 |
|---|---|---|---|
| Q1 | 公開範本，依更新時間排序分頁 | `GET /templates` | 高 |
| Q2 | 自己的範本（含私人），依更新時間排序 | `GET /templates?owner=me` | 高 |
| Q3 | 依標籤篩選 | `GET /templates?tag=` | 中 |
| Q4 | 關鍵字搜尋名稱與說明 | `GET /templates?q=` | 中 |
| Q5 | 單筆範本 | `GET /templates/{id}` | 高 |
| Q6 | 新增或改名時檢查同名 | `POST`、`PUT` | 低 |
| Q7 | 我的收藏 | 個人頁 | 低 |

### 索引清單

| 索引 | 欄位 | 支援 | 說明 |
|---|---|---|---|
| PK_SG_TEMPLATE | TEMPLATE_ID | Q5 | 主鍵 |
| IX_SG_TEMPLATE_PUBLIC | VISIBILITY, UPDATED_AT | Q1 | 等值條件在前、排序欄位在後，可避免排序 |
| IX_SG_TEMPLATE_OWNER | OWNER_ID, UPDATED_AT | Q2 | 同時是外鍵 OWNER_ID 的索引 |
| UX_SG_TEMPLATE_OWNER_NAME | 函式索引，見下方 | Q6 | 只對未刪除的列強制唯一 |
| PK_SG_TEMPLATE_TAG | TEMPLATE_ID, TAG_NAME | 外鍵 | 前導欄位是外鍵，刪除範本時不會鎖整張表 |
| IX_SG_TEMPLATE_TAG_NAME | TAG_NAME, TEMPLATE_ID | Q3 | 先用標籤找出範本編號，不必回表 |
| PK_SG_TEMPLATE_FAVORITE | TEMPLATE_ID, USER_ID | 外鍵 | 同上 |
| IX_SG_TEMPLATE_FAVORITE_USER | USER_ID, CREATED_AT | Q7 | 同時是外鍵 USER_ID 的索引 |

### 設計說明

- **軟刪除下的唯一性**：一般唯一索引會讓「刪掉後再建同名範本」失敗。改用函式索引，已刪除的列兩個運算式都是 `NULL`，Oracle 不會把全為 `NULL` 的鍵放進 B-Tree 索引，因此只對未刪除的列檢查唯一：

```sql
CREATE UNIQUE INDEX UX_SG_TEMPLATE_OWNER_NAME ON SG_TEMPLATE (
    CASE WHEN DELETED_AT IS NULL THEN OWNER_ID END,
    CASE WHEN DELETED_AT IS NULL THEN UPPER(TEMPLATE_NAME) END
);
```

- **外鍵一定要有索引**：子表外鍵沒有索引時，刪除或更新父表主鍵會對子表加表格鎖。本設計的外鍵都是某個索引的前導欄位。
- **Q4 關鍵字搜尋不建索引**：`LIKE '%關鍵字%'` 無法使用 B-Tree 索引。5,000 筆在 Q1 的索引範圍內篩選即可。超過 5 萬筆時改用 Oracle Text（`CONTEXT` 索引）。
- **FAVORITE_COUNT 反正規化**：依收藏數排序時，不必每次 `COUNT(*)` 聚合。收藏與取消收藏時，在同一交易內更新計數，由應用程式負責，不使用觸發程序。

## DDL

### 資料表

以 SQL 產生器（目標版本 19c）產出，再補上 `IS JSON` 等 CHECK 條件：

```sql
CREATE TABLE SG_USER (
    USER_ID       VARCHAR2(20)  NOT NULL,
    USER_NAME     NVARCHAR2(50) NOT NULL,
    EMAIL         VARCHAR2(200),
    CREATED_AT    TIMESTAMP(6)  DEFAULT SYSTIMESTAMP NOT NULL,
    LAST_LOGIN_AT TIMESTAMP(6),
    CONSTRAINT PK_SG_USER PRIMARY KEY (USER_ID)
);

CREATE TABLE SG_TEMPLATE (
    TEMPLATE_ID    NUMBER(12)     GENERATED ALWAYS AS IDENTITY NOT NULL,
    OWNER_ID       VARCHAR2(20)   NOT NULL,
    TEMPLATE_NAME  NVARCHAR2(100) NOT NULL,
    DESCRIPTION    NVARCHAR2(500),
    VISIBILITY     VARCHAR2(10)   DEFAULT 'PRIVATE' NOT NULL,
    DEFINITION     CLOB           NOT NULL,
    FAVORITE_COUNT NUMBER(10)     DEFAULT 0 NOT NULL,
    VERSION_NO     NUMBER(10)     DEFAULT 1 NOT NULL,
    CREATED_AT     TIMESTAMP(6)   DEFAULT SYSTIMESTAMP NOT NULL,
    UPDATED_AT     TIMESTAMP(6)   DEFAULT SYSTIMESTAMP NOT NULL,
    DELETED_AT     TIMESTAMP(6),
    CONSTRAINT PK_SG_TEMPLATE PRIMARY KEY (TEMPLATE_ID),
    CONSTRAINT CK_SG_TEMPLATE_VISIBILITY CHECK (VISIBILITY IN ('PUBLIC', 'PRIVATE')),
    CONSTRAINT CK_SG_TEMPLATE_DEFINITION CHECK (DEFINITION IS JSON),
    CONSTRAINT CK_SG_TEMPLATE_FAVORITE_COUNT CHECK (FAVORITE_COUNT >= 0),
    CONSTRAINT FK_SG_TEMPLATE_OWNER_ID FOREIGN KEY (OWNER_ID) REFERENCES SG_USER (USER_ID)
);

CREATE TABLE SG_TEMPLATE_TAG (
    TEMPLATE_ID NUMBER(12)    NOT NULL,
    TAG_NAME    NVARCHAR2(20) NOT NULL,
    CONSTRAINT PK_SG_TEMPLATE_TAG PRIMARY KEY (TEMPLATE_ID, TAG_NAME),
    CONSTRAINT FK_SG_TEMPLATE_TAG_TEMPLATE_ID FOREIGN KEY (TEMPLATE_ID)
        REFERENCES SG_TEMPLATE (TEMPLATE_ID) ON DELETE CASCADE
);

CREATE TABLE SG_TEMPLATE_FAVORITE (
    TEMPLATE_ID NUMBER(12)   NOT NULL,
    USER_ID     VARCHAR2(20) NOT NULL,
    CREATED_AT  TIMESTAMP(6) DEFAULT SYSTIMESTAMP NOT NULL,
    CONSTRAINT PK_SG_TEMPLATE_FAVORITE PRIMARY KEY (TEMPLATE_ID, USER_ID),
    CONSTRAINT FK_SG_TEMPLATE_FAVORITE_TEMPLATE_ID FOREIGN KEY (TEMPLATE_ID)
        REFERENCES SG_TEMPLATE (TEMPLATE_ID) ON DELETE CASCADE,
    CONSTRAINT FK_SG_TEMPLATE_FAVORITE_USER_ID FOREIGN KEY (USER_ID)
        REFERENCES SG_USER (USER_ID)
);
```

### 索引與註解

```sql
CREATE INDEX IX_SG_TEMPLATE_PUBLIC ON SG_TEMPLATE (VISIBILITY, UPDATED_AT);
CREATE INDEX IX_SG_TEMPLATE_OWNER ON SG_TEMPLATE (OWNER_ID, UPDATED_AT);
CREATE UNIQUE INDEX UX_SG_TEMPLATE_OWNER_NAME ON SG_TEMPLATE (
    CASE WHEN DELETED_AT IS NULL THEN OWNER_ID END,
    CASE WHEN DELETED_AT IS NULL THEN UPPER(TEMPLATE_NAME) END
);
CREATE INDEX IX_SG_TEMPLATE_TAG_NAME ON SG_TEMPLATE_TAG (TAG_NAME, TEMPLATE_ID);
CREATE INDEX IX_SG_TEMPLATE_FAVORITE_USER ON SG_TEMPLATE_FAVORITE (USER_ID, CREATED_AT);

COMMENT ON TABLE SG_TEMPLATE IS '範本主檔';
COMMENT ON COLUMN SG_TEMPLATE.DEFINITION IS '資料表定義 JSON（前端 TableDef + schemaVersion）';
COMMENT ON COLUMN SG_TEMPLATE.FAVORITE_COUNT IS '收藏數，收藏異動時於同一交易更新';
COMMENT ON COLUMN SG_TEMPLATE.VERSION_NO IS '樂觀鎖版本號';
COMMENT ON COLUMN SG_TEMPLATE.DELETED_AT IS '軟刪除時間，30 天後由排程實體刪除';
-- 其餘欄位註解同「資料表定義」各表的說明欄，此處省略
```

### 常用查詢

```sql
-- Q1：公開範本第一頁（OFFSET … FETCH 為 12c 以上語法）
SELECT TEMPLATE_ID, TEMPLATE_NAME, DESCRIPTION, OWNER_ID, FAVORITE_COUNT, VERSION_NO, UPDATED_AT
FROM SG_TEMPLATE
WHERE VISIBILITY = 'PUBLIC'
  AND DELETED_AT IS NULL
ORDER BY UPDATED_AT DESC
OFFSET :offset ROWS FETCH NEXT :size ROWS ONLY;

-- 樂觀鎖修改：影響 0 筆代表版本衝突，API 回 412
UPDATE SG_TEMPLATE
SET TEMPLATE_NAME = :name,
    DESCRIPTION   = :description,
    VISIBILITY    = :visibility,
    DEFINITION    = :definition,
    VERSION_NO    = VERSION_NO + 1,
    UPDATED_AT    = SYSTIMESTAMP
WHERE TEMPLATE_ID = :id
  AND VERSION_NO  = :expectedVersion
  AND DELETED_AT IS NULL;
```

## 維運

### 權限

| 帳號 | 權限 | 說明 |
|---|---|---|
| SQLGEN | 物件擁有者 | 只用於遷移，不給應用程式使用 |
| SQLGEN_APP | 四張表的 `SELECT`、`INSERT`、`UPDATE`、`DELETE` | 應用程式連線帳號；不能執行 DDL |
| SQLGEN_RO | 四張表的 `SELECT` | 報表與除錯用 |

### 遷移與保存

| 項目 | 規則 |
|---|---|
| 版本管理 | Flyway，腳本放在 `template-service/src/main/resources/db/migration`，例如 `V1__init.sql` |
| 變更流程 | 每次結構變更新增一個腳本，不修改已執行的腳本；DBA 審核後合併 |
| 軟刪除清理 | 每日 02:00 排程刪除 `DELETED_AT < SYSTIMESTAMP - INTERVAL '30' DAY` 的範本，標籤與收藏由 `ON DELETE CASCADE` 一併刪除 |
| 備份 | 沿用公司 RMAN 每日增量、每週完整備份 |
| 個資 | `USER_NAME`、`EMAIL` 屬個人資料；離職人員帳號由 SSO 同步停用，範本保留 |

## 異動紀錄

| 版本 | 日期 | 說明 |
|---|---|---|
| v1.0 草案 | 2026-12-16 | 初版，待 DBA 審核 |
