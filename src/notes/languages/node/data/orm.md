# SQL Injection、Query Builder 與 ORM

> 範例以 ES Modules 與 `async` / `await` 撰寫；Drizzle 與 Prisma 段落使用 TypeScript。以 Node.js v24 LTS、`mongoose` v9、`prisma` v7 為基準，與網路舊教學不同之處會另外標註。

## SQL Injection

在認識工具之前，必須先明白**為什麼絕對不能用字串拼接來組 SQL**。

假設你寫了一段「看起來很正常」的登入查詢：

```javascript
// ❌ 致命漏洞：直接用模板字串拼接使用者輸入！
const sql = `SELECT id, name FROM users WHERE email = '${email}' AND password_hash = '${hash}'`;
const { rows } = await pool.query(sql);
```

如果攻擊者在 `email` 欄位填入以下字串：

```text
' OR '1'='1' --
```

實際送到資料庫執行的 SQL 就會被篡改為：

```sql
SELECT id, name FROM users WHERE email = '' OR '1'='1' --' AND password_hash = '...'
```

1. `'1'='1'` **永遠為真**！
2. `--` 在 SQL 中代表**註解**，後面的密碼檢查條件整段被吃掉！
3. 結果：攻擊者連密碼都不用知道，直接以資料表裡第一位使用者（往往是管理員！）的身分登入；甚至可能透過 `; DROP TABLE users; --` 直接刪表！

### 根本解法：參數化查詢（Parameterized Queries）

```javascript
// ✅ 安全寫法：SQL 結構與資料值完全分離
const { rows } = await pool.query(
  'SELECT id, name FROM users WHERE email = $1 AND password_hash = $2',
  [email, hash]
);
```

資料庫會**先解析並編譯 SQL 的結構骨架**（知道 `$1` 位置只能是一筆文字資料），再把 `email` 當成**純字面資料**代入。不管裡面含多少單引號、分號或 `--`，都不可能改變 SQL 的語法結構！

### ⚠️ 關鍵盲點：什麼「不能」用參數化？

SQL 的參數佔位符（`$1`、`?`）**只能用來傳遞「資料值」**，**不能**用於資料表名稱、欄位名稱或排序方向（`ASC` / `DESC`）。若 API 需要讓前端自訂排序欄位，**必須使用白名單（Allowlist）檢查**：

```javascript
// ✅ 安全處理動態排序欄位與方向
// 為何不直接用一般物件 {}？防止 ?sort=toString / constructor 命中原型鏈繞過 ??
const ALLOWED_SORT_COLUMNS = new Map([
  ['createdAt', 'created_at'],
  ['title', 'title'],
]);

const sortColumn = ALLOWED_SORT_COLUMNS.get(req.query.sort) ?? 'created_at';
const sortDir = req.query.order === 'asc' ? 'ASC' : 'DESC';

// 因為兩個變數都是我們寫死在白名單內的固定字串，不會有使用者任意字串混入！
const sql = `SELECT id, title, created_at FROM posts ORDER BY ${sortColumn} ${sortDir} LIMIT $1`;
const { rows } = await pool.query(sql, [limit]);
```

> **補充：MongoDB 也有 NoSQL Injection！**
> 別以為用 MongoDB 就天下太平。如果直接把 `req.body` 丟進 `User.findOne({ email: req.body.email })`，而攻擊者傳入 JSON `{ "email": { "$ne": "" } }`（意思為「email 不等於空字串」），就可能繞過查詢條件！防禦方式：在進入查詢前先用型別檢查（`typeof req.body.email === 'string'`）或驗證套件（如 **Zod**）嚴格確認欄位型別與格式。

## 三個抽象層級

在 Node.js 生態系中，操作資料庫主要有三種抽象層級：

```mermaid
flowchart TB
    L1["1. 原生驅動（Native Driver）<br/>pg / mysql2 / mongodb<br/>手寫 SQL + 參數陣列，掌控度最高、零額外抽象"]
    L2["2. 查詢建構器（Query Builder）<br/>Knex.js<br/>用鏈式 JS 方法組出安全參數化 SQL"]
    L3["3. ORM / ODM（物件關聯／文件對應）<br/>Prisma / Drizzle / Mongoose<br/>用物件與 Schema 操作資料、型別安全與遷移工具"]

    L1 -->|"增加可讀性與動態組查詢便利性"| L2
    L2 -->|"增加 Schema 管理、型別推導與關聯操作"| L3
```

| 層級 | 代表工具 | 特色 |
| :--- | :--- | :--- |
| **1. 原生驅動（Native Driver）** | `pg` / `mysql2` / `mongodb` | 手寫 SQL + 參數陣列，掌控度最高、零額外抽象 |
| **2. 查詢建構器（Query Builder）** | Knex.js | 用鏈式 JS 方法組出安全的參數化 SQL，可讀性與動態組查詢更便利 |
| **3. ORM / ODM（物件關聯／文件對應）** | Prisma / Drizzle / Mongoose | 用物件與 Schema 操作資料，再加上 Schema 管理、型別推導、關聯操作與遷移工具 |

## Knex.js

**Knex.js** 是 Node.js 最經典的 **SQL Query Builder**。它不是 ORM（不會把資料包裝成複雜的 Model 實例），而是讓你用**鏈式 JavaScript 語法**動態組合出參數化 SQL，而且切換 PostgreSQL / MySQL / SQLite 時大多只需更換設定。

安裝（以 PostgreSQL 為例）：

```bash
npm install knex pg
```

```javascript
// knexDb.js
import knex from 'knex';

export const db = knex({
  client: 'pg',
  connection: process.env.DATABASE_URL,
  pool: { min: 2, max: 10 }, // 內建連線池設定
});
```

### CRUD 與自動參數化範例

```javascript
// Read：條件動態組合非常方便（所有 .where() 的值皆自動參數化防 SQL Injection！）
export async function searchPosts({ authorId, onlyPublished, keyword }) {
  const query = db('posts').select('id', 'title', 'published', 'created_at');

  if (authorId) query.where('author_id', authorId);
  if (onlyPublished) query.where('published', true);
  if (keyword) query.whereILike('title', `%${keyword}%`); // 自動轉為 ILIKE $x

  // 除錯小技巧：隨時可用 query.toQuery() 印出組好的 SQL 確認！
  return query.orderBy('created_at', 'desc').limit(20);
}

// Create
export async function createPost(postData) {
  const [created] = await db('posts').insert(postData).returning('*');
  return created;
}

// Update
export async function publishPost(id) {
  const [updated] = await db('posts')
    .where({ id })
    .update({ published: true })
    .returning('*');
  return updated ?? null;
}

// Delete
export async function removePost(id) {
  const deletedCount = await db('posts').where({ id }).del();
  return deletedCount > 0;
}
```

> **跨資料庫相容提醒**：`.returning('*')` 適用於 PostgreSQL／SQLite；MySQL 不支援 `.returning()`，需改取回傳的插入 ID（例如 `const [insertedId] = await db('posts').insert(postData);`）。

> **Knex 安全提醒**：使用 `db.raw()` 或 `.whereRaw()` 時，**一樣必須使用 `?` 參數綁定**：
> - ❌ 危險：`` .whereRaw(`age > ${minAge}`) ``
> - ✅ 安全：`.whereRaw('age > ?', [minAge])`

## Drizzle ORM

**Drizzle ORM** 是近年極受歡迎的現代 ORM，核心理念是「**如果你懂 SQL，你就懂 Drizzle**」。它不像傳統 ORM 藏太多魔法，產生的 SQL 非常貼近手寫，同時提供極佳的 TypeScript 型別推導與輕量執行效能。

安裝（以 PostgreSQL 為例，搭配 `drizzle-kit` 處理遷移）：

```bash
npm install drizzle-orm pg
npm install -D drizzle-kit @types/pg tsx
```

> **如何執行 Drizzle 與 Prisma 的 TypeScript 範例？** 範例的相對路徑匯入（如 `'./schema'`、`'./db'`）省略了副檔名，直接用 `node` 執行會出現 `ERR_MODULE_NOT_FOUND` 或 `ERR_UNSUPPORTED_DIR_IMPORT`（原因見 [ESM 的關鍵規則](#/languages/node/modules/esm)）。請改用 **`tsx`** 執行，例如 `npx tsx src/example.ts`。

```ts
// src/db/schema.ts
import { pgTable, integer, text, boolean, timestamp } from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  // 與前面的 SQL 範例一致，使用標準 Identity 主鍵（舊式寫法為 serial('id')）
  id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
});

export const posts = pgTable('posts', {
  id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
  authorId: integer('author_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  content: text('content').notNull(), // 與前面 SQL 範例的 posts 資料表一致
  published: boolean('published').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});
```

```ts
// src/db/index.ts
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import * as schema from './schema';

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
export const db = drizzle({ client: pool, schema });
```

```ts
// CRUD 範例：eq / and 等運算子都會自動編譯成參數化查詢（$1, $2）
import { eq, and } from 'drizzle-orm';
import { db } from './db';
import { posts } from './db/schema';

// Read（回傳結果自動具備精確的 TypeScript 型別！）
const myPublishedPosts = await db
  .select()
  .from(posts)
  .where(and(eq(posts.authorId, 1), eq(posts.published, true)));

// Create
const [created] = await db
  .insert(posts)
  .values({ authorId: 1, title: 'Drizzle 初體驗', content: '用 TypeScript 寫 SQL。' })
  .returning();

// Update
await db
  .update(posts)
  .set({ published: true })
  .where(eq(posts.id, created.id));

// Delete
await db.delete(posts).where(eq(posts.id, created.id));
```

## Prisma ORM

**Prisma** 以直覺的宣告式 Schema 語言、自動產生的強型別 `PrismaClient`、視覺化資料瀏覽器（Prisma Studio）與完善的遷移工具著稱，非常適合重視開發速度與團隊協作的專案。

> **重要版本差異提醒（Prisma v7 vs 舊版 v5/v6）**：
> 網路上許多舊教學會把 `url = env("DATABASE_URL")` 寫在 `schema.prisma` 裡，並直接呼叫 `new PrismaClient()`。
> 在現代 **Prisma v7** 中，架構已經調整為：
> 1. **`url` 已從 `schema.prisma` 的 `datasource` 區塊移除**，改由專案根目錄的 **`prisma.config.ts`** 統一管理（CLI 遷移指令由此讀取，且須自行 `import 'dotenv/config'` 載入 `.env`）。
> 2. Generator 改用 **`provider = "prisma-client"`** 並指定 **`output`** 輸出目錄。
> 3. 執行期建立 `new PrismaClient({ adapter })` 時，**必須明確傳入 Driver Adapter**（例如 PostgreSQL 使用 `@prisma/adapter-pg` 的 `PrismaPg`）。

安裝（PostgreSQL 範例）：

```bash
npm install @prisma/client@7 @prisma/adapter-pg@7 pg dotenv
npm install -D prisma@7 @types/pg tsx
```

> ⚠️ **三個 Prisma 套件都要固定在 `@7`**：若省略版本號，`npm install -D prisma` 會裝到 **Prisma 8** 的 CLI，而它已經移除 `prisma generate` 指令，執行時會出現 `` `prisma generate` is a Prisma 7 command and is not available in Prisma 8 ``。以下內容以 Prisma 7 為準。

```ts
// prisma.config.ts
import 'dotenv/config';
import { defineConfig, env } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: {
    url: env('DATABASE_URL'),
  },
});
```

```prisma
// prisma/schema.prisma
generator client {
  provider = "prisma-client"
  output   = "../generated/prisma"
}

datasource db {
  provider = "postgresql"
}

model User {
  id    Int    @id @default(autoincrement())
  name  String
  email String @unique
  posts Post[]
}

model Post {
  id        Int      @id @default(autoincrement())
  title     String
  published Boolean  @default(false)
  authorId  Int
  author    User     @relation(fields: [authorId], references: [id], onDelete: Cascade)
  createdAt DateTime @default(now())
}
```

執行 `npx prisma generate`（產生型別化 Client）與 `npx prisma migrate dev --name init`（套用遷移）後，即可撰寫極具可讀性的 CRUD：

```ts
// src/db.ts（只負責建立並匯出共用 PrismaClient，勿混入會改動資料庫的頂層副作用）
import 'dotenv/config'; // 確保執行期載入 .env（或啟動時使用 node --env-file=.env）
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client';

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
export const prisma = new PrismaClient({ adapter });
```

```ts
// src/example.ts（獨立範例腳本：示範 CRUD）
import { prisma } from './db';

// Create：新增使用者並可同時巢狀建立關聯文章
const user = await prisma.user.create({
  data: {
    name: 'Alice',
    email: 'alice@example.com',
    posts: { create: { title: 'Prisma 筆記', published: true } },
  },
  include: { posts: true },
});
const postId = user.posts[0].id; // 使用剛建立回傳的 ID，避免寫死 id: 1

// Read：所有 where 條件自動參數化
const publishedPosts = await prisma.post.findMany({
  where: { published: true },
  select: { id: true, title: true, author: { select: { name: true } } },
  orderBy: { createdAt: 'desc' },
});

// Update / Delete
await prisma.post.update({ where: { id: postId }, data: { published: false } });
await prisma.post.delete({ where: { id: postId } });
```

> **模組設計提醒**：請勿在共用的 `src/db.ts` 頂層混入 `create`、`update`、`delete` 等會改動資料庫的副作用程式碼，以免其他檔案一 `import` 就誤操作資料庫。

### ⚠️ ORM 也不是 100% 免疫風險！兩大常見陷阱

1. **誤用「不安全的原生 SQL 方法」依然會中 SQL Injection！**
   所有 ORM 都留有寫原生 SQL 的逃生門，請務必分清楚安全與危險版本：
   - **Prisma**：用 tagged template 的 `` prisma.$queryRaw`SELECT * FROM users WHERE email = ${email}` ``（**安全，會自動參數化**）；**避免**使用 `prisma.$queryRawUnsafe(...)` 拼接使用者字串！
   - **Drizzle**：用 `` sql`SELECT * FROM users WHERE email = ${email}` ``（安全參數化）；**避免** `sql.raw(...)` 拼接使用者輸入！
   - **Knex**：用 `db.raw('... WHERE email = ?', [email])`（安全參數化）；**避免**樣板字串直接插值！

2. **N+1 查詢問題（效能殺手）**
   假設你有 100 篇文章，若你寫了一個 `for` 迴圈對每篇文章各查一次作者：
   ```javascript
   // ❌ N+1 問題：1 次查文章 + 100 次查作者 = 101 次資料庫往返！
   const posts = await prisma.post.findMany();
   for (const post of posts) {
     post.author = await prisma.user.findUnique({ where: { id: post.authorId } });
   }

   // ✅ 正解：一次透過 include（或 SQL JOIN / IN 查詢）一次抓齊！
   const postsWithAuthor = await prisma.post.findMany({
     include: { author: { select: { id: true, name: true } } },
   });
   ```

## 選型比較

| 工具 | 類型 | 適用資料庫 | 特色與優點 | 適合情境 |
| :--- | :--- | :--- | :--- | :--- |
| **`pg` / `mysql2`** | 原生 Driver | PostgreSQL / MySQL | 零抽象開銷、直接寫完整 SQL、學習底層必備 | 想扎實理解 SQL、極致效能調校、查詢極複雜 |
| **Knex.js** | Query Builder | 多種 SQL | 動態組條件方便、保留 SQL 思維、純 JS 友善 | 喜歡 SQL 掌控感、不想導入 ORM 複雜度 |
| **Drizzle ORM** | SQL-like ORM | 多種 SQL | 輕量高速、貼近 SQL、極佳 TypeScript 型別推導 | 現代 TS 專案、重視效能與 SQL 透明度 |
| **Prisma ORM** | Schema-first ORM | 多種 SQL（註：MongoDB 僅支援至 Prisma v6.19.x 或 v8+，Prisma v7 未支援 MongoDB） | Schema 好讀、開發體驗極佳、遷移與生態成熟 | 重視開發效率、多人團隊、常見 Web API |
| **Mongoose** | ODM | MongoDB | 專為 MongoDB 設計、Schema 驗證與 `.populate()` | 使用 MongoDB 且需要應用層結構約束 |

## 後端資料流全貌

把 [HTTP 伺服器](#/languages/node/http/server) 與資料庫串起來，一個標準的 Node.js 後端 API 資料流會長這樣（這也是[專案分層架構](#/languages/node/scaling/layered-architecture)的基礎）：

```mermaid
flowchart LR
    Client["前端 / App<br/>HTTP Request"] --> MW["Middleware 與輸入驗證<br/>(例如檢查型別 / Zod)"]
    MW --> Ctrl["Route / Controller<br/>解析 params / query / body"]
    Ctrl --> Svc["Service（商業邏輯）<br/>權限判斷、交易協調"]
    Svc --> Repo["DB Client / Repository<br/>ORM / Query Builder / Driver"]
    Repo --> Pool["Connection Pool<br/>重用長連線"]
    Pool --> DB[("PostgreSQL / MySQL<br/>或 MongoDB")]
    DB --> Pool --> Repo --> Svc --> Ctrl --> Client
```

## 資料庫遷移（Schema Migration）

開發期間資料表結構一定會不斷修改（例如幫 `users` 加一個 `phone` 欄位）。**千萬不要直接手動登入正式資料庫點滑鼠改欄位**，否則本機、測試機與正式機很快會對不上，團隊其他人也無法同步！

**Migration（遷移）** 是把每一次「資料庫結構變更」寫成**有順序、可追蹤、可放進 Git 版控的檔案**（例如 `0001_create_users.sql`、`0002_add_phone.sql`）：
- **Prisma**：`npx prisma migrate dev`（開發產生並套用）、`npx prisma migrate deploy`（正式環境套用）
- **Drizzle**：`npx drizzle-kit generate`、`npx drizzle-kit migrate`
- **Knex**：`npx knex migrate:make`、`npx knex migrate:latest`
