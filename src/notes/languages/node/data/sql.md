# 關聯式資料庫：pg 與 mysql2

> 範例以 ES Modules 與 `async` / `await` 撰寫；Drizzle 與 Prisma 段落使用 TypeScript。以 Node.js v24 LTS、`mongoose` v9、`prisma` v7 為基準，與網路舊教學不同之處會另外標註。
>
> SQL 語法本身的完整整理，見 [SQL 基礎](#/database/sql/basics)與同組其他頁面。

## 什麼是資料持久化

建立 HTTP 伺服器時，初學者通常會先用一個 JavaScript 陣列來暫存資料：

```javascript
// ❌ 只存在記憶體（RAM）裡的資料：重啟伺服器就全部蒸發！
const users = [];
```

這樣的寫法在學習路由與 API 設計時很方便，但一上線就會立刻碰到致命問題——**記憶體是暫時性的（Volatile）**。只要伺服器重啟、程式當機或重新部署，`users` 陣列裡的所有會員與訂單都會瞬間消失。

所謂**資料持久化（Data Persistence）**，就是把資料安全地寫入**非揮發性儲存媒體（硬碟、SSD 等）**，讓應用程式重新啟動、甚至機器斷電之後，資料依然完整存在且能隨時被正確讀取。

### 為什麼不用 `fs.writeFile` 存成 JSON 檔就好？

你可能會想到：「用 `fs` 直接寫進 `users.json` 不行嗎？」

對本機小工具或個人練習來說可以，但對**多使用者同時存取的後端伺服器**，純 JSON 檔很快會遇到四大瓶頸：

| 問題面向 | 直接讀寫 JSON 檔案 | 使用專業資料庫（Database） |
| :--- | :--- | :--- |
| **併發覆蓋（Race Condition）** | 兩個請求同時讀取、修改再寫回，後寫入的會直接蓋掉先寫入的資料 | 內建鎖定與併發控制（MVCC 等），安全處理大量同時讀寫 |
| **資料毀損風險** | 寫入一半當機或斷電，整份 JSON 檔可能變成壞掉的半成品 | 具備預寫日誌（WAL）與**交易（Transaction）**，保證操作「全成功或全回滾」 |
| **查詢與更新效能** | 就算只想找 1 筆資料，也得把整份檔案讀進記憶體解析、改完再整份重寫 | 支援**索引**（Index）與查詢最佳化器，百萬筆資料也能毫秒級定位 |
| **結構與安全性** | 沒有型別約束、權限控管、備份複製與跨伺服器共享能力 | 支援資料約束、帳號權限、自動備份與主從複製（Replication） |

因此，實務後端系統都會交給專業的**資料庫管理系統**（DBMS）來負責持久化，常見分為兩大陣營：**關聯式資料庫**（SQL）與**非關聯式資料庫（NoSQL）**。

> **小補充（本機免安裝體驗）**：若你想先零環境負擔體驗 SQL 語法，**SQLite** 是一種將整個資料庫存成單一檔案的輕量級嵌入式資料庫；現代 Node.js（v22.5+ 起提供、v24 已內建且可直接使用）甚至附有實驗性的內建模組 `node:sqlite`。不過這組筆記聚焦於正式後端最主流的伺服器型資料庫：**PostgreSQL**、**MySQL** 與 **MongoDB**。

## 什麼是關聯式資料庫

**關聯式資料庫（Relational Database，簡稱 RDBMS）** 把資料整理成一張張像 Excel 試算表一樣的**資料表（Table）**，並透過**關聯**（Relationship）把不同表之間的資料串接起來；操作它們的標準語言稱為 **SQL（Structured Query Language，結構化查詢語言）**。

業界最常見的開源關聯式資料庫包含：
- **PostgreSQL**：功能最豐富、標準相容度極高、支援強大的 JSONB、進階索引與地理空間查詢，是近年新專案的首選。
- **MySQL**（以及分支 MariaDB）：生態成熟、上手容易、大量傳統網站與雲端代管服務預設支援。

### 核心結構名詞

| 名詞 | Excel 類比 | 說明 |
| :--- | :--- | :--- |
| **Database（資料庫）** | 一本活頁簿檔案 | 儲存同一套應用相關的所有資料表 |
| **Table（資料表）** | 一張工作表分頁 | 代表一種實體（Entity），例如 `users`、`posts`、`orders` |
| **Row / Record（列／紀錄）** | 橫向的一列 | 代表一筆具體資料（例如使用者 Alice） |
| **Column / Field（欄／欄位）** | 直向的一欄 | 定義資料的屬性與型別（例如 `email`、`created_at`） |
| **Schema（綱要）** | 事前規定好的欄位格式 | 嚴格定義有哪些表、欄位名稱、型別與約束條件 |

> **為什麼大家信任關聯式資料庫？—— ACID 特性**
> 關聯式資料庫在交易（Transaction）中保證 **ACID**：
> - **A（Atomicity，原子性）**：一組操作要嘛全部成功，要嘛全部取消（像轉帳不能扣款成功卻沒入帳）。
> - **C（Consistency，一致性）**：交易前後都必須符合所有資料表約束（例如餘額不可為負、外鍵必須存在）。
> - **I（Isolation，隔離性）**：同時執行的多個交易彼此不會互相干擾看到中間半成品。
> - **D（Durability，持久性）**：交易一旦 `COMMIT` 成功，即使立刻斷電也不會遺失。

## 資料表設計

設計一張好資料表，關鍵在於**正確選擇型別**與**交給資料庫守住資料底線（Constraints）**。

### 常見約束條件（Constraints）

| 約束條件 | 作用 | 常見範例 |
| :--- | :--- | :--- |
| **`PRIMARY KEY`（主鍵，PK）** | 唯一識別表中的每一筆資料；不可重複且不可為 `NULL` | `id` 欄位 |
| **`FOREIGN KEY`（外鍵，FK）** | 指向另一張表的主鍵，確保關聯資料真的存在（參照完整性） | `posts.user_id` → `users.id` |
| **`NOT NULL`** | 禁止存入空值，強制必須填寫 | `email`、`title` |
| **`UNIQUE`** | 欄位值不可與其他列重複（例如帳號不能重複註冊） | `email`、`username` |
| **`DEFAULT`** | 新增資料時若沒指定，自動填入預設值 | `role DEFAULT 'user'`、`created_at DEFAULT NOW()` |
| **`CHECK`** | 自訂數值或邏輯條件限制 | `price >= 0`、`quantity > 0` |

### PostgreSQL 與 MySQL 常用型別對照

| 資料用途 | PostgreSQL 常用型別 | MySQL 常用型別 | 注意事項 |
| :--- | :--- | :--- | :--- |
| 自動遞增整數主鍵 | `INTEGER GENERATED ALWAYS AS IDENTITY`（或簡寫 `SERIAL`） | `INT AUTO_INCREMENT` | 大型系統可用 `BIGINT` 避免整數上限 |
| UUID 主鍵 | `UUID`（可用 `gen_random_uuid()`） | `CHAR(36)` 或 `BINARY(16)` | 適合分散式系統或不想暴露流水號 |
| 短字串 | `VARCHAR(n)` 或 `TEXT` | `VARCHAR(n)` | 限制長度可用 `VARCHAR(255)` |
| 長文章內容 | `TEXT` | `TEXT` / `LONGTEXT` | 部落格內文、商品描述 |
| **金額／貨幣** | **`NUMERIC(10, 2)`**（`DECIMAL`） | **`DECIMAL(10, 2)`** | **千萬別用 `FLOAT`/`DOUBLE` 存錢！**（會有 `0.1 + 0.2 = 0.30000000000000004` 誤差） |
| 布林值 | `BOOLEAN` | `BOOLEAN`（底層為 `TINYINT(1)`） | `true` / `false` |
| 時間戳記 | **`TIMESTAMPTZ`**（含時區） | `DATETIME` / `TIMESTAMP` | 後端強烈建議統一以 **UTC** 儲存時間 |
| 半結構化 JSON | **`JSONB`**（二進位可索引） | `JSON` | 彈性設定檔、動態擴充欄位很好用 |

## 三種關聯

關聯式資料庫之所以強大，是因為能避免資料重複儲存（正規化），透過**主鍵**（PK）＋**外鍵**（FK）表達實體之間的關係：

```mermaid
erDiagram
    USERS ||--o| USER_PROFILES : "一對一 (1:1)"
    USERS ||--o{ POSTS : "一對多 (1:N)"
    POSTS ||--o{ POST_TAGS : "多對多中介"
    TAGS  ||--o{ POST_TAGS : "多對多中介"

    USERS {
        int id PK
        varchar email UK
        varchar name
        timestamptz created_at
    }
    USER_PROFILES {
        int id PK
        int user_id FK, UK
        text bio
        varchar avatar_url
    }
    POSTS {
        int id PK
        int author_id FK
        varchar title
        text content
        boolean published
    }
    POST_TAGS {
        int post_id PK, FK
        int tag_id PK, FK
    }
    TAGS {
        int id PK
        varchar name UK
    }
```

| 關聯類型 | 實務範例 | 外鍵（FK）該放哪裡？ |
| :--- | :--- | :--- |
| **一對一（1:1）** | 一位使用者 ↔ 一份個人簡介（`users` ↔ `user_profiles`） | 放在副表 `user_profiles.user_id`，並加上 **`UNIQUE`** 限制 |
| **一對多（1:N）** | 一位使用者 → 可寫多篇文章（`users` ↔ `posts`） | **永遠放在「多」的那一方**：`posts.author_id` 指向 `users.id` |
| **多對多（M:N）** | 一篇文章有多個標籤，一個標籤也可貼在多篇文章上 | **必須建立第三張中介表（Join Table）**，例如 `post_tags(post_id, tag_id)`，並以 `(post_id, tag_id)` 組成複合主鍵 |

> **小思考**：為什麼一對多要把外鍵放在 `posts` 而不是在 `users` 裡開一個欄位寫 `post_ids = "1,2,3"`？
> 因為把多個 ID 塞進同一個字串欄位，會讓你無法使用外鍵約束、無法高效查詢「某個標籤底下的文章」，也極難單獨新增或刪除其中一筆關聯！

## 建表與 CRUD

後端最日常的四種操作合稱 **CRUD**：
- **C**reate（新增）：`INSERT`
- **R**ead（讀取）：`SELECT`
- **U**pdate（更新）：`UPDATE`
- **D**elete（刪除）：`DELETE`

以下使用 **PostgreSQL** 語法示範建立部落格資料表並執行 CRUD：

### 建立資料表（`CREATE TABLE`）

```sql
CREATE TABLE users (
  id         INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name       VARCHAR(100) NOT NULL,
  email      VARCHAR(255) NOT NULL UNIQUE,
  created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE posts (
  id         INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  author_id  INTEGER      NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title      VARCHAR(200) NOT NULL,
  content    TEXT         NOT NULL,
  published  BOOLEAN      NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
```

> **`ON DELETE CASCADE` 小提醒**：加上此選項後，當某位 `users` 被刪除時，他名下的 `posts` 會自動一併刪除，避免留下孤兒資料（Orphan Records）。但若是「訂單／發票」等需要稽核保留的資料，實務上常改用 `ON DELETE RESTRICT`（禁止刪除仍有訂單的帳號）或**軟刪除**（Soft Delete）（加一個 `deleted_at` 欄位標記刪除時間，而非真的 `DELETE`）。

### 新增（`INSERT`）

```sql
INSERT INTO users (name, email)
VALUES ('Alice', 'alice@example.com')
RETURNING id, name, email, created_at; -- PostgreSQL 特色：直接回傳新增的那一列
```

### 查詢（`SELECT`）

```sql
-- 條件篩選、排序與分頁
SELECT id, title, published, created_at
FROM posts
WHERE author_id = 1 AND published = TRUE
ORDER BY created_at DESC
LIMIT 10 OFFSET 0; -- 第 1 頁，每頁 10 筆
```

### 更新（`UPDATE`）

```sql
UPDATE posts
SET title = '更新後的標題', published = TRUE
WHERE id = 5
RETURNING id, title, published;
```

### 刪除（`DELETE`）

```sql
DELETE FROM posts
WHERE id = 5;
```

> **⚠️ 新手最痛的災難：忘記寫 `WHERE`！**
> 執行 `UPDATE users SET role = 'admin';` 或 `DELETE FROM posts;` 而沒有加上 `WHERE` 條件時，資料庫會毫不猶豫地**修改或清空整張資料表**！在終端機手動操作正式環境前，建議先用相同條件的 `SELECT` 確認命中了哪幾筆資料。

### 關聯查詢（`JOIN`）

當你想同時拿到文章標題與作者名稱時，使用 `JOIN`：

```sql
-- INNER JOIN：只回傳「兩張表都有對應資料」的列（文章一定有作者）
SELECT p.id, p.title, u.name AS author_name
FROM posts p
INNER JOIN users u ON p.author_id = u.id
ORDER BY p.created_at DESC;

-- LEFT JOIN：保留「左表（users）」的所有列，即使某位使用者還沒寫過任何文章
SELECT u.id, u.name, COUNT(p.id) AS post_count
FROM users u
LEFT JOIN posts p ON p.author_id = u.id
GROUP BY u.id, u.name;
```

| `JOIN` 類型 | 回傳內容 | 常見場景 |
| :--- | :--- | :--- |
| **`INNER JOIN`** | 只回傳左右兩表**配對成功**的紀錄 | 查詢「每篇文章與其作者」 |
| **`LEFT JOIN`** | 保留**左表全部**紀錄；右表配不到則補 `NULL` | 查詢「所有使用者及其發文數（含 0 篇的人）」 |

## 在 Node.js 中串接

### PostgreSQL：`node-postgres`（`pg`）

安裝套件：

```bash
npm install pg
```

建立共用連線池模組 `db.js`（為何使用 `Pool` 而非每次 `new Client()`，原理見[連線池](#/languages/node/data/pooling)）：

```javascript
// db.js
import { Pool } from 'pg';

// 連線字串務必放在環境變數（例如 .env），絕對不要寫死在原始碼並上傳到 Git！
export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  // 格式範例：postgresql://使用者:密碼@127.0.0.1:5432/my_blog
});

// 監聽閒置連線意外中斷的錯誤，避免整個 Node.js 行程未預期崩潰
pool.on('error', (err) => {
  console.error('資料庫連線池發生未預期錯誤：', err);
});
```

執行 CRUD（注意使用 **`$1`、`$2`** 佔位符與第二參數陣列，這是防禦 SQL Injection 的標準寫法）：

```javascript
// userRepository.js
import { pool } from './db.js';

// Create：新增使用者並回傳新建紀錄
export async function createUser(name, email) {
  const { rows } = await pool.query(
    `INSERT INTO users (name, email)
     VALUES ($1, $2)
     RETURNING id, name, email, created_at`,
    [name, email]
  );
  return rows[0];
}

// Read：依 ID 查詢單一使用者
export async function getUserById(id) {
  const { rows } = await pool.query(
    'SELECT id, name, email, created_at FROM users WHERE id = $1',
    [id]
  );
  return rows[0] ?? null; // 找不到時回傳 null
}

// Update：更新使用者名稱
export async function updateUserName(id, newName) {
  const { rows } = await pool.query(
    `UPDATE users
     SET name = $1
     WHERE id = $2
     RETURNING id, name, email`,
    [newName, id]
  );
  return rows[0] ?? null;
}

// Delete：刪除使用者
export async function deleteUser(id) {
  const { rowCount } = await pool.query(
    'DELETE FROM users WHERE id = $1',
    [id]
  );
  return rowCount > 0; // true 代表確實刪除了資料
}
```

### 交易（Transaction）實戰：銀行轉帳

當多個 SQL 操作必須「同生共死」（例如 A 扣款 500 且 B 入帳 500）時，**不能**分開呼叫 `pool.query()`，因為每次 `pool.query()` 可能會拿到不同的資料庫連線！正確做法是透過 `pool.connect()` 借出**同一條連線 `client`**，並用 `try / catch / finally` 確保 `ROLLBACK` 與 `client.release()`：

```javascript
import { pool } from './db.js';

export async function transferFunds(fromAccountId, toAccountId, amount) {
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('轉帳金額必須為大於 0 的有限數字');
  }

  const client = await pool.connect(); // 1. 借出專屬連線
  let destroyClient = false;
  try {
    await client.query('BEGIN'); // 2. 開啟交易

    const debit = await client.query(
      `UPDATE accounts
       SET balance = balance - $1
       WHERE id = $2 AND balance >= $1
       RETURNING id, balance`,
      [amount, fromAccountId]
    );
    if (debit.rowCount === 0) {
      throw new Error('帳戶不存在或餘額不足');
    }

    const credit = await client.query(
      `UPDATE accounts
       SET balance = balance + $1
       WHERE id = $2
       RETURNING id, balance`,
      [amount, toAccountId]
    );
    if (credit.rowCount === 0) {
      throw new Error('收款帳戶不存在');
    }

    await client.query('COMMIT'); // 3. 全部成功才正式提交
    return { from: debit.rows[0], to: credit.rows[0] };
  } catch (err) {
    // 4. 任何一步失敗就全部復原（.catch() 避免連線斷裂時蓋掉原始錯誤，並標記銷毀損毀連線）
    await client.query('ROLLBACK').catch(() => {
      destroyClient = true;
    });
    throw err;
  } finally {
    // 5. ⚠️ 關鍵：不論成敗都必須歸還連線！若 ROLLBACK 失敗，傳入 true 讓 Pool 銷毀該連線
    client.release(destroyClient);
  }
}
```

### MySQL 對照：`mysql2/promise`

安裝套件：

```bash
npm install mysql2
```

> **提示**：請引入 `mysql2/promise`（支援 `async`/`await`），而不是舊版只支援 Callback 的 `mysql` 套件。

```javascript
// mysqlDb.js
import mysql from 'mysql2/promise';

export const pool = mysql.createPool({
  host: process.env.DB_HOST ?? '127.0.0.1',
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
});

// 新增：mysql2 使用「?」佔位符，並建議以 pool.execute() 使用 Prepared Statement
export async function createUser(name, email) {
  const [result] = await pool.execute(
    'INSERT INTO users (name, email) VALUES (?, ?)',
    [name, email]
  );
  // MySQL 沒有 PostgreSQL 的 RETURNING，通常從 result.insertId 取得新建主鍵
  return { id: result.insertId, name, email };
}

// 查詢：回傳陣列的第一個元素才是資料列 rows
export async function getUserById(id) {
  const [rows] = await pool.execute(
    'SELECT id, name, email FROM users WHERE id = ?',
    [id]
  );
  return rows[0] ?? null;
}
```

### `pg`（PostgreSQL）vs `mysql2/promise`（MySQL）快速對照

| 比較項目 | `pg`（PostgreSQL） | `mysql2/promise`（MySQL） |
| :--- | :--- | :--- |
| 參數佔位符 | `$1, $2, $3...` | `?, ?, ?...` |
| 常用執行方法 | `pool.query(sql, params)` | `pool.execute(sql, params)`（Prepared Statement） |
| 回傳格式 | `{ rows, rowCount }` | `[rowsOrResult, fields]`（需陣列解構） |
| 取得剛新增的 ID | `INSERT ... RETURNING id` | `result.insertId` |
| 取得更新／刪除筆數 | `result.rowCount` | `result.affectedRows` |

> **小提示（`mysql2` 細節）**：在 MySQL 的 Prepared Statement（`pool.execute()`）中，部分舊版或特定情境下對 `LIMIT ? OFFSET ?` 參數型別較敏感；若遇到相關語法錯誤，可改用 `pool.query()`（`mysql2` 仍會進行安全的逸出處理）並確保傳入的是整數。
