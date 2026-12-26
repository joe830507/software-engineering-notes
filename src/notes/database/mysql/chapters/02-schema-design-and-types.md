# 第 2 章：資料表設計與型態選擇

> **適用版本**：MySQL 8.4 LTS / MySQL 9.7 LTS
> **實測狀態**：2026-12-26 以官方映像檔 `mysql:8.4`（8.4.13）與 `mysql:9.7`（9.7.4）逐段執行本章 SQL 並核對表格；標註「實測輸出」者為 8.4.13 的實際結果，標註「示意輸出（尚未經本機 MySQL 實測）」者僅供理解格式。

---

## 1. 本章定位與學習目標

* **預估時間**：1 週
* **在學習路線中的位置**：核心原則「語法 → **設計** → 效能 → 底層維運」的第二階段。如果資料表結構（Schema）一開始就設計歪了，後面就算寫出再漂亮的 SQL、加上再多索引，也很難補救「金額算錯」、「Emoji 寫入失敗」或「改一個地址要改十張表」的結構性災難。
* **學習目標**：
  1. 依據業務需求挑選正確的數值、金額、字串與時間資料型態（Data Type），避免舊文章誤導。
  2. 正確設定字元集（Charset）與定序（Collation），掌握 `utf8mb4` 與 `utf8mb4_0900_ai_ci` 的預設標準。
  3. 熟練運用 `PRIMARY KEY`、`AUTO_INCREMENT`、`NOT NULL`、`UNIQUE`、`DEFAULT`（含表達式預設值）、`CHECK` 與 `FOREIGN KEY`，把資料正確性防線建立在資料庫層。
  4. 用白話拆解 1NF、2NF、3NF 正規化（Normalization）流程，並理解實務上何時需要適度「反正規化（Denormalization）」。

---

## 2. 先備知識與本章對應資源

### 先備知識
* 已能使用 `CREATE`、`SELECT`、`INSERT`、`UPDATE`、`DELETE` 與 `JOIN`（見 [第 1 章](#/database/mysql/chapters/01-sql-basics-and-dml)）。
* 已備妥 MySQL 8.4 LTS 或 9.7 LTS 練習環境（見 [第 0 章](#/database/mysql/chapters/00-environment-setup)）。

### 本章對應資源
* **外部學習資源**：
  * [MySQLTutorial.org](https://www.mysqltutorial.org/)（建議閱讀 Data Types 與 Table 設計相關單元）
  * [MySQL for Developers (PlanetScale)](https://planetscale.com/learn/courses/mysql-for-developers)（建議閱讀 Schema 設計與型態取捨章節）
* **本章實作腳本與速查表**：
  * 本章實作腳本：[02-schema-design-and-types.sql](#/database/mysql/labs/02-schema-design-and-types)（測試資料庫：`mysql_lab_ch02`）
  * 所有實作腳本說明：[labs/README.md](#/database/mysql/labs/overview)
  * 語法快速查閱：[sql-syntax.md](#/database/mysql/cheatsheets/sql-syntax)
  * 常見陷阱與版本地雷：[mysql-pitfalls.md](#/database/mysql/cheatsheets/mysql-pitfalls)

---

## 3. 核心概念逐段教學

### 2.1 選對資料型態（Data Types）

#### 為什麼需要它？（淺白比喻）
想像你在整理倉庫，如果不管是要裝米、裝螺絲還是裝玻璃杯，全都隨便塞進同一個巨大的紙箱，最後不只浪費空間，還容易摔破東西。資料表欄位就像「訂製尺寸的收納盒」：型態選對，資料庫才知道「這格能放多大、佔用多少記憶體與磁碟空間、該怎麼做運算與排序」。

#### 精準原理

##### (1) 整數型態：`INT` / `BIGINT`（與其他整數家族）
| 型態 | 儲存大小 | 有號（Signed）範圍 | 無號（`UNSIGNED`）範圍 | 常見用途 |
| :--- | :---: | :--- | :--- | :--- |
| `TINYINT` | 1 byte | `-128` ～ `127` | `0` ～ `255` | 狀態碼、布林旗標（`BOOLEAN` 為其別名） |
| `SMALLINT` | 2 bytes | `-32,768` ～ `32,767` | `0` ～ `65,535` | 小型分類編號、年分計數 |
| `MEDIUMINT` | 3 bytes | `-8,388,608` ～ `8,388,607` | `0` ～ `16,777,215` | 中型對照表 |
| `INT` | 4 bytes | 約 `-21.4 億` ～ `21.4 億` | `0` ～ 約 `42.9 億` | 一般主鍵、商品數量 |
| `BIGINT` | 8 bytes | 約 `-9.22 × 10¹⁸` ～ `9.22 × 10¹⁸` | `0` ～ 約 `1.84 × 10¹⁹` | 訂單、日誌、高成長主鍵 |

> **版本提醒（MySQL 8.4 / 9.7 LTS）**：網路上許多舊教學會寫 `INT(11)` 或 `INT(10) UNSIGNED ZEROFILL`，這屬於**僅供辨識舊文章，勿在新專案使用**的語法。自 MySQL 8.0.17 起，整數型態的顯示寬度（如 `INT(11)`）與 `ZEROFILL` 屬性皆已棄用／移除支援方向（8.4 起不建議且新專案不應再寫入建表 SQL；若需要補零格式，應在查詢輸出使用 `LPAD()` 或交由前端處理）。請注意：`INT(11)` 從來就不是「最多只能存 11 位數」，它無論寫幾都是固定佔用 4 bytes。

##### (2) 精確小數 vs 浮點數：為什麼金額千萬別用 `FLOAT`
* `FLOAT`（4 bytes）與 `DOUBLE`（8 bytes）採用 IEEE 754 **二進位浮點數（Binary Floating-Point）**儲存，像十進位的 `0.1` 或 `0.2` 在二進位裡是無限循環小數，因此會產生極微小的捨入誤差。拿它們記帳或算折扣，`0.1 + 0.2` 可能不等於 `0.3`，累積十萬筆訂單就會對不上帳。
* `DECIMAL(M, D)` 是**定點數（Fixed-Point）**，以精確的十進位方式儲存，其中 `M` 是總位數（Precision，預設 10，最大 65）、`D` 是小數位數（Scale，預設 0，最大 30）。例如 `DECIMAL(12, 2)` 最大可存 `9999999999.99`（近百億）。
* 另一個常見實務替代方案：若系統只處理單一幣別的整數最小單位（例如新台幣「元」或美元「分」），也可用 `BIGINT` 存最小整數單位，再由應用程式換算顯示，運算最快且無小數精度問題。

> **版本提醒（MySQL 8.4 / 9.7 LTS）**：舊寫法 `FLOAT(M, D)` 與 `DOUBLE(M, D)`（指定小數位數的非標準語法）已於 MySQL 8.0.17 棄用，**僅供辨識舊文章，勿在新專案使用**。要指定精確位數請直接使用 `DECIMAL(M, D)`。

##### (3) 字串型態：`CHAR` vs `VARCHAR`（與行長限制）
| 特性 | `CHAR(N)` | `VARCHAR(N)` |
| :--- | :--- | :--- |
| 長度性質 | 固定長度（不足處右側補空白，查詢時去除尾端空白） | 變動長度（實際字串長度 ＋ 1～2 bytes 長度前綴） |
| `N` 的單位 | **字元數（Characters）**，不是位元組數 | **字元數（Characters）**，不是位元組數 |
| 適合場景 | 長度幾乎固定（如 ISO 國碼 `'TW'`、幣別 `'TWD'`、MD5/SHA 雜湊字串） | 長度變化大（如姓名、標題、地址、電子郵件） |
| `N` 的上限 | `0` ～ `255` 字元 | 理論上限受**單列 65,535 bytes 行長限制**約束 |

**關鍵計算**：在 MySQL 伺服器層中，單一資料列（不含 `TEXT`/`BLOB` 溢位頁實際內容）所有欄位加起來不可超過 **65,535 bytes**。在 `utf8mb4` 下每個字元**最壞佔用 4 bytes**，因此即使一張表只有一個 `VARCHAR` 欄位，上限也約為 `16,383` 字元（扣除 NULL bitmap 與長度前綴後更少）。另外，不要無腦全開 `VARCHAR(255)` 或 `VARCHAR(5000)`：雖然磁碟空間只按實際內容存，但在排序、建立記憶體暫存表（Memory Temporary Table）時可能以較大的預留空間分配；且若該欄位需要建立索引，InnoDB 在 `DYNAMIC` 列格式下單一索引鍵前綴上限為 **3,072 bytes**（`utf8mb4` 下即 **768 個字元**）。

##### (4) 日期與時間型態：`DATE` / `DATETIME` / `TIMESTAMP`
| 型態 | 範圍 | 儲存空間（不含小數秒） | 時區行為 | 適合場景 |
| :--- | :--- | :---: | :--- | :--- |
| `DATE` | `1000-01-01` ～ `9999-12-31` | 3 bytes | 不轉換時區 | 生日、出貨日、節假日 |
| `DATETIME` | `1000-01-01 00:00:00` ～ `9999-12-31 23:59:59` | 5 bytes | **原樣存取，不做時區轉換** | 預約時間、歷史紀錄（需搭配明確約定如統一存 UTC） |
| `TIMESTAMP` | `1970-01-01 00:00:01` UTC ～ **`2038-01-19 03:14:07` UTC** | 4 bytes | **寫入轉為 UTC，讀出轉為目前工作階段 `time_zone`** | 跨時區事件時間點（留意 2038 年上限！） |

* 若需要毫秒或微秒精度，可寫 `DATETIME(3)`（毫秒，額外佔 2 bytes）或 `DATETIME(6)`（微秒，額外佔 3 bytes）。
* **2038 年問題（Year 2038 Problem）提醒**：`TIMESTAMP` 採用 32 位元有號秒數概念，最大值停在 `2038-01-19 03:14:07` UTC。例如房貸到期日（30 年期）、會員永久有效期限等**可能超過 2038 年的欄位，絕對不能用 `TIMESTAMP`**。實務上越來越多人統一改用 `DATETIME(3)` 並由伺服器與應用程式強制約定以 UTC 儲存。

#### 可執行 SQL 範例

```sql
CREATE DATABASE IF NOT EXISTS mysql_lab_ch02
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_0900_ai_ci;
USE mysql_lab_ch02;

-- 示範：合理選型的商品與會員表
CREATE TABLE demo_products (
    product_id   BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    sku          CHAR(8)         NOT NULL COMMENT '固定 8 碼料號',
    product_name VARCHAR(120)    NOT NULL COMMENT '變動長度品名，以字元數計',
    unit_price   DECIMAL(12, 2)  NOT NULL COMMENT '金額一律使用 DECIMAL',
    status       TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT '1=上架, 0=下架',
    release_date DATE            NULL,
    created_at   DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (product_id)
);

-- 對比：FLOAT 二進位誤差 vs DECIMAL 精確計算
CREATE TABLE demo_money_compare (
    id      INT            NOT NULL PRIMARY KEY,
    flt_a   FLOAT          NOT NULL,
    flt_b   FLOAT          NOT NULL,
    flt_sum FLOAT          NOT NULL,
    dec_a   DECIMAL(10, 2) NOT NULL,
    dec_b   DECIMAL(10, 2) NOT NULL,
    dec_sum DECIMAL(10, 2) NOT NULL
);

INSERT INTO demo_money_compare VALUES (1, 0.1, 0.2, 0.3, 0.10, 0.20, 0.30);

SELECT
    (flt_a + flt_b) AS float_result,
    (flt_a + flt_b = flt_sum) AS float_equals_03,
    (dec_a + dec_b) AS decimal_result,
    (dec_a + dec_b = dec_sum) AS decimal_equals_03
FROM demo_money_compare;
```

實測輸出（MySQL 8.4.13）：

| float_result | float_equals_03 | decimal_result | decimal_equals_03 |
| :--- | :---: | :--- | :---: |
| 0.30000000447034836 | 0 | 0.30 | 1 |

#### 常見誤區與版本提醒
* **誤區 1**：以為 `INT(11)` 只能存 11 位數 → 錯，`INT` 固定 4 bytes，顯示寬度在 MySQL 8.0.17 後已棄用。
* **誤區 2**：直接用 `FLOAT` 存商品價格 → 錯，遇到 `0.1 + 0.2` 對帳必然出現誤差。
* **誤區 3**：存「2050 年到期」的授權日卻用 `TIMESTAMP` → 會超過 2038 年上限而發生錯誤。
* **誤區 4**：把 `VARCHAR(10)` 誤解成「只能存 10 bytes（約 3 個中文字）」→ 錯，MySQL 4.1 之後 `VARCHAR(10)` 是 **10 個字元**，無論英文、中文還是 Emoji，最多都可存 10 個（視字元集而定；若要量測位元組數，請見 [第 3 章](#/database/mysql/chapters/03-advanced-sql-and-objects) 的 `LENGTH` vs `CHAR_LENGTH`）。

---

### 2.2 字元集與定序（Charset & Collation）

#### 為什麼需要它？（淺白比喻）
* **字元集（Character Set，Charset）**像是「一本字典收錄了哪些字，以及每個字對應的編碼數字」。
* **定序（Collation）**則是「這本字典的排序與比對規則」——例如 `'A'` 和 `'a'` 算不算同一個字？`'é'` 和 `'e'` 算不算一樣？

#### 精準原理
1. **黃金原則：一律使用 `utf8mb4`！**
   * 早年 MySQL 的 `utf8` 其實是一個只支援每個字元最多 **3 bytes** 的歷史包袱（官方現已將其別名明確稱為 `utf8mb3` 並標記棄用）。
   * 然而，UTF-8 標準允許一個字元佔用 **1 ～ 4 bytes**：常見英數字 1 byte、常用繁簡中文字多為 3 bytes，但 **Emoji（如 `😀`、`🎉`）與部分罕見中文字／人名地名用字（CJK 擴充 B 區，如 `𠮷`）需要 4 bytes**。
   * 如果資料表誤用 `utf8` / `utf8mb3`，寫入 4-byte 字元時在嚴格模式下會直接發生錯誤（`Incorrect string value`），若被關閉嚴格模式則會**無聲截斷**後半段文字！
2. **預設推薦定序：`utf8mb4_0900_ai_ci`**
   * `utf8mb4`：支援完整 4-byte UTF-8。
   * `0900`：採用 Unicode 9.0.0 權重標準（相較舊的 `utf8mb4_general_ci` 或 `utf8mb4_unicode_ci`，多語系排序更精準且效能更好）。
   * `ai`（Accent-Insensitive）：不區分重音符號（例如 `'cafe'` 與 `'café'` 視為相等）。
   * `ci`（Case-Insensitive）：不區分英文大小寫（例如 `'Alice'` 與 `'alice'` 視為相等）。
   * 其他常見選擇：若密碼雜湊、API Token 或區分大小寫的短代號欄位需要精確比對，可在該欄位單獨指定 `COLLATE utf8mb4_0900_bin`（二進位比對，區分大小寫與重音）或 `COLLATE utf8mb4_0900_as_cs`（`as` 區分重音、`cs` 區分大小寫）。

> **版本提醒（MySQL 8.4 / 9.7 LTS）**：建立資料庫與資料表時，MySQL 8.4 / 9.7 預設即為 `utf8mb4` 與 `utf8mb4_0900_ai_ci`，但仍建議在 `CREATE DATABASE` 與 `CREATE TABLE` 中明確寫出，避免跨環境部署或連線工具設定不一致時出錯。`utf8mb3`（及舊名 `utf8`）已在棄用移除路徑上，切勿在新專案使用。

#### 可執行 SQL 範例

```sql
CREATE TABLE demo_messages (
    msg_id     BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    invite_code VARCHAR(16) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
    content    VARCHAR(200) NOT NULL,
    PRIMARY KEY (msg_id),
    UNIQUE KEY uk_invite_code (invite_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 寫入包含 Emoji 與 4-byte 罕見中文字（𠮷）的內容
INSERT INTO demo_messages (invite_code, content)
VALUES
    ('AbC123', '歡迎加入 MySQL 學習 🚀 𠮷野家體驗正常！'),
    ('abc123', '因 invite_code 使用 utf8mb4_0900_bin，大小寫不同可共存');

SELECT msg_id, invite_code, content, CHAR_LENGTH(content) AS char_len, LENGTH(content) AS byte_len
FROM demo_messages;
```

實測輸出（MySQL 8.4.13）：

| msg_id | invite_code | content | char_len | byte_len |
| :---: | :--- | :--- | :---: | :---: |
| 1 | AbC123 | 歡迎加入 MySQL 學習 🚀 𠮷野家體驗正常！ | 24 | 56 |
| 2 | abc123 | 因 invite_code 使用 utf8mb4_0900_bin，大小寫不同可共存 | 42 | 66 |

*(註：`char_len` 是字元數、`byte_len` 是位元組數；中文字各占 3 bytes，Emoji 與「𠮷」各占 4 bytes，因此兩者不相等。)*

#### 常見誤區與版本提醒
* **誤區 1**：資料表設了 `utf8mb4`，結果寫入 Emoji 還是變成 `????` → 請一併檢查**連線字元集**（例如 CLI 或程式驅動程式連線字串是否指定 `utf8mb4`）。
* **誤區 2**：以為 `utf8mb4_0900_ai_ci` 的 `UNIQUE` 索引會阻擋 `'Tom@example.com'` 和 `'tom@example.com'` 重複？不，**會**阻擋（因為 `ci` 不區分大小寫，這對 Email 通常是好事！）；相反地，如果忘記設定而誤用 `bin`，就可能讓大小寫不同的同一個 Email 註冊兩次。
* **誤區 3**：跨表 `JOIN` 時兩張表定序不一致（例如一張 `utf8mb4_general_ci`、一張 `utf8mb4_0900_ai_ci`）→ 可能引發 `Illegal mix of collations` 錯誤，甚至導致索引失效！

---

### 2.3 約束條件（Constraints）與主鍵

#### 為什麼需要它？（淺白比喻）
如果只在應用程式程式碼裡檢查「Email 不能重複、金額不能是負數」，只要有第二個服務、後台腳本或工程師手動改資料時忘了檢查，髒資料就會溜進去。約束條件就像是**資料庫門口的守衛**，無論誰來寫入，違規一律擋下。

#### 精準原理

```mermaid
erDiagram
    customers ||--o{ orders : "places (1:N)"
    orders ||--|{ order_items : "contains (1:N)"
    products ||--o{ order_items : "referenced by (1:N)"
    customers {
        bigint customer_id PK "AUTO_INCREMENT"
        varchar email UK "NOT NULL"
        varchar full_name "NOT NULL"
    }
    orders {
        bigint order_id PK "AUTO_INCREMENT"
        bigint customer_id FK "NOT NULL"
        decimal total_amount "CHECK >= 0"
    }
    order_items {
        bigint order_item_id PK "AUTO_INCREMENT"
        bigint order_id FK "ON DELETE CASCADE"
        bigint product_id FK "ON DELETE RESTRICT"
        int quantity "CHECK > 0"
    }
    products {
        bigint product_id PK "AUTO_INCREMENT"
        decimal unit_price "CHECK >= 0"
    }
```

1. **`PRIMARY KEY`（主鍵）與 `AUTO_INCREMENT`（自動遞增）**
   * 每張 InnoDB 資料表都強烈建議明確定義主鍵，它兼具「**唯一且不可為 `NULL`**」的特性。
   * 在 InnoDB 中，資料是依照主鍵順序存放在 B+ Tree 叢集索引（Clustered Index）裡的（細節見 [第 5 章](#/database/mysql/chapters/05-innodb-transactions-and-locks)）。使用簡短、單調遞增的 `BIGINT UNSIGNED AUTO_INCREMENT` 可以避免頻繁的資料頁分裂；反之，直接拿隨機 UUID 字串當主鍵容易導致寫入效能下降與空間膨脹。
2. **`NOT NULL`**
   * 只要業務上該欄位「不應該沒有值」，就一律加上 `NOT NULL` 並視需要給合理的 `DEFAULT`。`NULL` 代表「未知」，會讓比較邏輯變複雜（例如 `!=` 篩選會漏掉 `NULL`），也會在索引中多佔額外空間標記。
3. **`UNIQUE`（唯一約束）**
   * 確保欄位（或欄位組合）的值不重複，例如 Email、訂單編號。
   * **MySQL 細節**：在 `UNIQUE` 索引中，**允許同時存在多個 `NULL`**，因為 SQL 標準將兩個 `NULL` 視為「互不確定是否相等」。
4. **`DEFAULT`（預設值）與表達式預設值**
   * 若 `INSERT` 未指定該欄位，就填入預設值。
   * 自 **MySQL 8.0.13+**（含 8.4 / 9.7 LTS）起，支援**表達式預設值（Expression Default）**，必須用小括號 `( )` 包住，例如：
     * `created_date DATE NOT NULL DEFAULT (CURRENT_DATE)`
     * `tags JSON NOT NULL DEFAULT (JSON_ARRAY())`
     * `tracking_token CHAR(36) NOT NULL DEFAULT (UUID())`
   * *例外*：`CURRENT_TIMESTAMP`（及搭配小數秒 `CURRENT_TIMESTAMP(3)`）為歷史特例，可不加括號直接使用。
5. **`CHECK` 約束（檢查約束）**
   * **重大版本差異**：在 MySQL 8.0.15 以前，`CHECK` 語法雖然寫得出來，但 MySQL **只解析不強制執行**（完全無效！）。自 **MySQL 8.0.16+**（含 8.4 / 9.7 LTS）起，`CHECK` 約束才**真正強制執行**！
   * 常用來限制數值範圍（如 `unit_price >= 0`、`quantity > 0`）或枚舉範圍（如 `status IN ('pending', 'paid', 'cancelled')`）。
6. **`FOREIGN KEY`（外鍵）與聯動選項**
   * 確保子表引用的編號在父表中真實存在（參照完整性，Referential Integrity）。

| 聯動規則（`ON DELETE` / `ON UPDATE`） | 行為說明 | 實務建議 |
| :--- | :--- | :--- |
| `RESTRICT` / `NO ACTION` | 父表資料列仍被子表引用時，**拒絕**刪除或更新（InnoDB 預設行為，兩者在 MySQL 皆立即檢查） | **最安全**，例如防止誤刪還有歷史訂單的會員或商品 |
| `CASCADE` | 父表刪除或更新時，自動**連鎖**刪除或更新子表資料列 | 謹慎使用；適合純附屬資料（如訂單主檔刪除時連同明細刪除），避免誤刪大事 |
| `SET NULL` | 父表刪除或更新時，將子表外鍵設為 `NULL`（子表欄位必須允許 `NULL`） | 適合選填關聯（例如部門裁撤後，員工的 `dept_id` 暫設 `NULL`） |
| `SET DEFAULT` | 理論上設為預設值 | **InnoDB 不支援**，宣告後無法正常套用 |

   * **外鍵的實務取捨**：外鍵能強力保護資料一致性，非常適合單庫中小型系統、核心帳務或學習階段。但在超大規模、高併發寫入、需頻繁執行 Online DDL 或預計進行分庫分表（Sharding）的系統中，外鍵會帶來額外的檢查開銷、潛在的鎖競爭與搬遷阻力，這類團隊有時會選擇改在應用層與排程稽核確保一致性。重點是**知曉取捨，而非盲目全開或盲目全關**。

#### 可執行 SQL 範例

```sql
CREATE TABLE demo_customers (
    customer_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    email       VARCHAR(160)    NOT NULL,
    full_name   VARCHAR(80)     NOT NULL,
    tags        JSON            NOT NULL DEFAULT (JSON_ARRAY()),
    joined_date DATE            NOT NULL DEFAULT (CURRENT_DATE),
    PRIMARY KEY (customer_id),
    UNIQUE KEY uk_demo_customers_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE demo_orders (
    order_id     BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    customer_id  BIGINT UNSIGNED NOT NULL,
    status       VARCHAR(20)     NOT NULL DEFAULT 'pending',
    total_amount DECIMAL(12, 2)  NOT NULL DEFAULT 0.00,
    created_at   DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (order_id),
    CONSTRAINT fk_demo_orders_customer
        FOREIGN KEY (customer_id) REFERENCES demo_customers (customer_id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_demo_orders_status
        CHECK (status IN ('pending', 'paid', 'shipped', 'cancelled')),
    CONSTRAINT chk_demo_orders_total
        CHECK (total_amount >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
```

若嘗試寫入負數金額（註：請見 Lab 腳本中註解掉的驗證區段）：
```sql
-- 此句在 MySQL 8.4 / 9.7 LTS 會被 CHECK 約束擋下
-- INSERT INTO demo_orders (customer_id, total_amount) VALUES (1, -50.00);
```

錯誤訊息 — 實測輸出（MySQL 8.4.13）：
```text
ERROR 3819 (HY000): Check constraint 'chk_demo_orders_total' is violated.
```

#### 常見誤區與版本提醒
* **誤區 1**：看到網路舊文章寫「MySQL 不會執行 `CHECK` 約束，只能用觸發程序模擬」→ 這是 MySQL 8.0.16 以前的舊聞，8.4 / 9.7 LTS 已完整支援並強制執行。
* **誤區 2**：使用表達式預設值時忘記加小括號，例如寫 `DEFAULT JSON_ARRAY()` → 會發生語法錯誤，正確應為 `DEFAULT (JSON_ARRAY())`。
* **誤區 3**：在正式環境濫用 `ON DELETE CASCADE` → 誤刪一筆父表資料可能瞬間清空數十萬筆子表歷史紀錄；涉及金流與稽核資料通常改用「軟刪除（Soft Delete）」欄位或 `RESTRICT`。

---

### 2.4 資料庫正規化（Normalization）與合理反正規化

#### 為什麼需要它？（淺白比喻）
假設你把公司所有訂單記在一張大 Excel 表，每一列都重複填寫客戶姓名、電話、地址、所有買的商品名稱（用逗號串在一起）。只要這位客戶搬家，你得找到他過去 50 筆訂單逐一修改；漏改一筆，資料庫就會出現「同一個人卻有兩個地址」的矛盾。**正規化就是把重複混雜的大表拆分成各自職責單純的小表**，讓「一份事實只存一個地方」。

#### 精準原理：白話拆解 1NF → 2NF → 3NF

先看一張「反面教材」未正規化訂單表 `orders_raw`：

| order_id | customer_id | customer_name | customer_city | city_region | items_and_prices |
| :---: | :---: | :--- | :--- | :--- | :--- |
| 1001 | 1 | 王小明 | 台北市 | 北部 | 機械鍵盤:2500, 滑鼠:800 |
| 1002 | 1 | 王小明 | 新北市 | 北部 | 螢幕支架:1200 |

這裡同時存在三大異常：**新增異常**（沒下過單的商品無法獨立建檔）、**更新異常**（王小明改住新北市，第 1001 筆卻還寫台北市）、**刪除異常**（刪除唯一含某商品的訂單，連商品名稱與價格都一起消失）。

1. **第一正規化（1NF，First Normal Form）：每個欄位只能存單一原子值**
   * 規則：不可在同一個格子裡塞逗號分隔清單或重複欄位組（如 `item_1`, `item_2`）。
   * 拆解：把 `items_and_prices` 拆成獨立資料列，一張訂單買 2 種商品就放 2 列（主鍵變成複合主鍵 `(order_id, product_id)`）。
2. **第二正規化（2NF，Second Normal Form）：消除「部分相依（Partial Dependency）」**
   * 規則：符合 1NF，且每個非主鍵欄位必須依賴**整個**複合主鍵，而不是只依賴其中一半。
   * 拆解：在 `(order_id, product_id)` 中，`product_name` 只依賴 `product_id`、`customer_id` 只依賴 `order_id`。因此把「商品資訊」獨立拆成 `products` 表，把「訂單主檔」拆成 `orders` 表，剩下的關聯明細放在 `order_items`。
3. **第三正規化（3NF，Third Normal Form）：消除「遞移相依（Transitive Dependency）」**
   * 規則：符合 2NF，且非主鍵欄位不可依賴**另一個非主鍵欄位**（即不可出現 A → B → C）。
   * 拆解：在 `orders` 中，`order_id` → `customer_id` → `customer_name` / `customer_city` → `city_region`。因此把客戶資訊抽到 `customers` 表，甚至把城市與區域抽到 `cities` 對照表。

```mermaid
flowchart LR
    U["未正規化大表 (重複字串與混雜欄位)"] --> N1["1NF: 消除重複組與逗號清單 (每格原子值)"]
    N1 --> N2["2NF: 消除部分相依 (拆出 orders / products / order_items)"]
    N2 --> N3["3NF: 消除遞移相依 (拆出 customers / cities)"]
    N3 --> D["實務取捨: 必要處適度反正規化 (如歷史單價快照與訂單總額快取欄位)"]
```

#### 實務上的合理反正規化（Denormalization）
正規化不是教條！以下兩種情況**非常值得**刻意保留重複欄位：
1. **歷史快照（Snapshot）**：訂單明細表 `order_items` 雖然已經有 `product_id` 連回 `products`，但**務必額外存一個 `unit_price_snapshot`**（下單當時的成交單價）。否則明天商品漲價，昨天的訂單總額會跟著變動！這不是錯誤設計，而是忠實紀錄歷史事實。
2. **讀多寫少的匯總快取欄位**：若列表頁每秒都要顯示「每筆訂單的總金額 `total_amount`」或「會員的累積點數／訂單總數」，與其每次查詢都即時 `JOIN` + `SUM` 數十列明細，不如在 `orders` 表直接維護一份 `total_amount`（並透過交易確保主檔與明細同步更新，見 [第 5 章](#/database/mysql/chapters/05-innodb-transactions-and-locks)）。

> **進階選讀延伸（MySQL 9.7 LTS）**：除了傳統反正規化外，MySQL 9.7 LTS 社群版也支援 **JSON Duality Views（JSON 關聯對偶檢視表）**，讓你底層維持乾淨的 3NF 關聯式資料表，上層卻能直接以單一 JSON 文件形式進行讀取與更新，在文件模型彈性與關聯一致性之間取得平衡。初學階段先扎實練好 1NF～3NF，待需要處理複雜 API 文件映射時再回頭查閱即可。

#### 可執行 SQL 範例

> 若已執行過 [Lab 02](#/database/mysql/labs/02-schema-design-and-types)，下列物件已經存在，**只需閱讀、不必重建**（重複建立會出現「already exists」錯誤）。

```sql
-- 符合 3NF 且含合理歷史快照欄位的迷你電商結構（節錄）
CREATE TABLE cities (
    city_code CHAR(3)     NOT NULL,
    city_name VARCHAR(30) NOT NULL,
    region    VARCHAR(20) NOT NULL,
    PRIMARY KEY (city_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE customers (
    customer_id   BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    customer_name VARCHAR(80)     NOT NULL,
    email         VARCHAR(160)    NOT NULL,
    city_code     CHAR(3)         NOT NULL,
    PRIMARY KEY (customer_id),
    UNIQUE KEY uk_customers_email (email),
    CONSTRAINT fk_customers_city FOREIGN KEY (city_code) REFERENCES cities (city_code)
        ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE order_items (
    order_item_id       BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    order_id            BIGINT UNSIGNED NOT NULL,
    product_id          BIGINT UNSIGNED NOT NULL,
    quantity            INT UNSIGNED    NOT NULL,
    unit_price_snapshot DECIMAL(12, 2)  NOT NULL COMMENT '刻意保留下單當下單價快照',
    PRIMARY KEY (order_item_id),
    CONSTRAINT chk_oi_qty CHECK (quantity > 0),
    CONSTRAINT chk_oi_price CHECK (unit_price_snapshot >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
```

#### 常見誤區與版本提醒
* **誤區 1**：用逗號分隔字串存多個標籤（如 `'mysql,sql,backend'`）→ 違反 1NF，後續查單一標籤只能用 `LIKE '%sql%'`（還會誤中 `mysql`，且索引完全失效！）。應改用多對多關聯表（Junction Table），或確定只在極簡無索引條件時搭配 JSON 欄位評估。
* **誤區 2**：把「反正規化」當成隨便亂建大表的藉口 → 原則一定是**先正規化到 3NF**，只有在明確遇到效能瓶頸或需要歷史快照時，才針對特定欄位有意識地反正規化。

---

## 4. 本章實作練習與檢核題

### 動手實作
請打開並順序執行 [02-schema-design-and-types.sql](#/database/mysql/labs/02-schema-design-and-types)（測試庫：`mysql_lab_ch02`）。腳本包含：
* `FLOAT` vs `DECIMAL` 精度實測對照表
* `utf8mb4` Emoji 與 4-byte 罕見字寫入測試
* 完整 3NF 迷你電商資料表（含 `DEFAULT` 表達式、`CHECK` 約束、`FOREIGN KEY` 三種聯動規則與單價快照）
* 可取消註解觀察的約束違規驗證區塊，以及 5 道設計練習題與註解參考解答

### 自我檢核題

**題 1**：某新手寫了 `phone_num INT(11)` 與 `price FLOAT(10, 2)`，請指出這兩個欄位定義的**四個問題**（包含型態語意與版本棄用問題）。

**參考解答**

1. `INT(11)` 顯示寬度已於 MySQL 8.0.17 棄用，且 `INT` 無法保留手機號碼開頭的 `0`（例如 `0912345678` 會被存成 `912345678`），若包含國碼或破折號更會溢位或無法儲存；手機號碼應改用 `VARCHAR(20)`。
2. `FLOAT` 是二進位浮點數，會產生捨入誤差，不能用於金額儲存，應改用 `DECIMAL(12, 2)`。
3. `FLOAT(10, 2)` 這類替浮點數指定精度與小數位數的非標準語法，自 MySQL 8.0.17 起已棄用。
4. 即使不是手機號碼，`INT` 也固定佔用 4 bytes，`(11)` 從來不會限制最大儲存位數（有號最大值約 21.4 億，10 位數）。

**題 2**：為什麼我們說「`VARCHAR(50)` 在 `utf8mb4` 下可以存 50 個 Emoji，但不能隨便建 `VARCHAR(20000)`」？

**參考解答**

因為 MySQL 的 `VARCHAR(N)` 長度 `N` 是以**字元數**計算，所以 `VARCHAR(50)` 可容納 50 個英文、50 個中文或 50 個 Emoji。但是 MySQL 伺服器層限制單一資料列最大行長為 **65,535 bytes**（不含 `TEXT`/`BLOB` 溢位內容）；在 `utf8mb4` 下每個字元最壞需要 4 bytes，`20000 × 4 = 80,000 bytes` 已超過 65,535 bytes 上限，建表時會直接發生錯誤（單欄 `utf8mb4` 的 `VARCHAR` 最多僅約 16,383 字元）。

**題 3**：一張國際電商系統需要儲存「會員生日」、「預約取貨時間（預計用到 2060 年）」與「伺服器產生的跨時區付款事件時間點」，你會分別選用哪種時間型態？

**參考解答**

* **會員生日**：`DATE`（只需年月日，3 bytes，無時區問題）。
* **預約取貨時間（2060 年）**：`DATETIME`（`TIMESTAMP` 有 2038 年上限，2060 年會超過範圍而無法儲存；且預約時間通常應搭配地點時區明確解讀）。
* **跨時區付款事件時間點**：可用 `TIMESTAMP`（寫入轉 UTC、讀出轉連線時區），但考量 2038 年問題與長期維護一致性，現代系統也常統一改用 `DATETIME(3)` 並強制約定所有服務一律以 UTC 寫入與讀取。

**題 4**：在 `utf8mb4_0900_ai_ci` 定序下，若某資料表的 `email` 欄位設有 `UNIQUE` 約束，依序插入以下五筆，哪些會成功？`'User@Test.com'`、`'user@test.com'`、字串 `'NULL'`，以及兩筆真正的 SQL `NULL`。

**參考解答**

* `'User@Test.com'` 成功；接著插入 `'user@test.com'` 會**失敗**（重複鍵錯誤），因為 `ci` 代表不區分大小寫，兩者視為相等。
* `'NULL'`（四個字母的字串）不是 SQL 的空值，可以成功插入 1 筆（若重複插入第二個 `'NULL'` 字串則會失敗）。
* 真正的 SQL `NULL` 值在 MySQL 的 `UNIQUE` 索引中**允許插入多筆**，因為兩個 `NULL` 之間不視為相等。

**題 5**：請解釋在訂單明細表 `order_items` 裡同時保留 `product_id`（外鍵連到 `products`）和 `unit_price_snapshot`（單價），算不算違反正規化？為什麼需要這樣設計？

**參考解答**

從嚴格的 Functional Dependency（欄位間相依性）角度看，若把 `unit_price_snapshot` 誤當成「商品目前售價」，的確會重複存放；但實際上它代表的語意是**「該筆訂單成交當時的歷史單價」**，它依賴的是複合條件 `(order_id, product_id)` 而非只依賴 `product_id`，因此不只屬於合理反正規化／歷史快照設計，更是業務正確性的必備要求（避免未來調整商品售價時，連帶篡改過去已完成的訂單金額與財務報表）。

---

## 5. 前後章導覽

| 上一章 | 返回總覽 | 下一章 |
| :--- | :---: | ---: |
| [第 1 章：SQL 查詢入門與資料操作](#/database/mysql/chapters/01-sql-basics-and-dml) | [docs/README.md](#/database/mysql/overview) | [第 3 章：MySQL 進階語法與資料庫物件](#/database/mysql/chapters/03-advanced-sql-and-objects) |
