# MongoDB 與 Mongoose

> 範例以 ES Modules 與 `async` / `await` 撰寫；Drizzle 與 Prisma 段落使用 TypeScript。以 Node.js v24 LTS、`mongoose` v9、`prisma` v7 為基準，與網路舊教學不同之處會另外標註。

## 什麼是 NoSQL

**NoSQL（Not Only SQL）** 泛指所有不採用傳統「關聯式資料表 + SQL」模型的資料庫。隨著網際網路規模爆發，出現了多種針對特定資料型態最佳化的 NoSQL 資料庫：

| NoSQL 類型 | 代表產品 | 典型用途 |
| :--- | :--- | :--- |
| **文件型（Document）** | **MongoDB** | 內容管理（CMS）、商品型錄、巢狀 JSON 文件（**重點介紹**） |
| 鍵值型（Key-Value） | Redis | 快取（Cache）、Session 儲存、排行榜、限流計數 |
| 寬列型（Wide-Column） | Cassandra / DynamoDB | 超大規模分散式寫入、物聯網與日誌資料 |
| 圖形型（Graph） | Neo4j | 社群關係網、推薦系統、詐欺偵測 |

## MongoDB 核心概念

如果你熟悉 JavaScript 物件與 JSON，看懂 MongoDB 會非常直覺——它直接儲存類似 JSON 的二進位格式 **BSON**（Binary JSON）（比純 JSON 支援更多型別，如 `Date`、`ObjectId`、`Decimal128`）：

```json
{
  "_id": "ObjectId('676d1a2f8e4b2c1a9d001234')",
  "title": "認識 MongoDB",
  "author": "Alice",
  "tags": ["nodejs", "mongodb", "nosql"],
  "stats": {
    "views": 1280,
    "likes": 42
  },
  "published": true,
  "createdAt": "2026-12-25T14:30:00.000Z"
}
```

### SQL 與 MongoDB 術語對照

| 關聯式資料庫（SQL） | MongoDB（NoSQL） | 說明 |
| :--- | :--- | :--- |
| Database（資料庫） | **Database（資料庫）** | 最外層邏輯容器 |
| Table（資料表） | **Collection（集合）** | 裝著一組相關文件（例如 `users`、`posts`） |
| Row（資料列） | **Document（文件）** | 單筆類似 JSON 的 BSON 物件 |
| Column（欄位） | **Field（欄位）** | 文件中的屬性（同一集合內不同文件可以有不同欄位） |
| Primary Key（主鍵） | **`_id`（預設為 `ObjectId`）** | 每份文件必填的唯一識別碼，自動產生且自動建立索引 |
| `JOIN` | **Embedding** 或 **`$lookup`** | 可直接內嵌子物件，或需要時透過 `$lookup` 合併其他集合 |

## 嵌入式與參考式

MongoDB 設計資料時最關鍵的抉擇，就是**要把相關資料「直接塞進同一份文件」，還是「分開存再記對方的 `_id`」**：

```mermaid
flowchart LR
    subgraph EMB["嵌入式 Embedding（反正規化）"]
        direction TB
        O1["Order 文件<br/>_id: o1<br/>items: [ { name: '書', price: 350, qty: 2 } ]<br/>shippingAddress: { city: '台北', street: '...' }"]
    end

    subgraph REF["參考式 Referencing（正規化）"]
        direction TB
        U1["User 文件<br/>_id: u1, name: 'Alice'"]
        P1["Post 文件<br/>_id: p1, author: u1, title: '...'"]
        P2["Post 文件<br/>_id: p2, author: u1, title: '...'"]
        P1 --> U1
        P2 --> U1
    end
```

| 判斷面向 | 嵌入式（Embedding） | 參考式（Referencing） |
| :--- | :--- | :--- |
| **查詢行為** | 資料**總是會一起讀取**（一次查詢就全部拿到，超快！） | 資料常常**分開查詢**，或只需要其中一部分 |
| **資料數量成長** | **數量有限且不會無限增長**（例如收件地址、訂單明細快照） | **可能無限增長**（例如一篇文章的十萬則留言、追蹤者名單） |
| **共用與更新** | 幾乎不與其他文件共用，或刻意保存當下快照（例如下單時的商品單價） | 會被多處共用，且更新時希望所有地方**同步生效**（例如作者暱稱） |
| **文件大小限制** | 單一 MongoDB 文件有 **16 MB** 硬上限，塞太多會爆掉 | 不受單一文件大小膨脹影響 |

## 用 Mongoose 定義 Schema 與 Model

雖然 MongoDB 本身是 **Schema-less（無強制結構）**，代表你在同一個 `users` 集合裡可以一筆存 `age: 25`、另一筆存 `age: "二十五"`。但對中大型後端專案來說，**沒有結構約束往往是 Bug 的溫床**！

因此，Node.js 開發者通常會使用 **Mongoose** 這個 **ODM（Object Data Modeling，物件文件對應工具）**，在**應用程式層**重新加上 Schema 定義、型別轉換與資料驗證。

### 安裝 Mongoose

```bash
npm install mongoose
```

> **現代 Mongoose（v9）與 Node.js 連線提醒**：
> 1. **不需要**（也不再支援）早期教學常見的 `{ useNewUrlParser: true, useUnifiedTopology: true }` 選項，現代版本預設已啟用。
> 2. 本機開發連線字串建議寫 `127.0.0.1` 而非 `localhost`，可避免 Node.js 18+ 在部分系統上因優先解析 IPv6（`::1`）而導致連線逾時。
> 3. Mongoose 9 要求 Node.js `>= 20.19.0`，其 Schema 中介軟體（例如 `pre('save', ...)`）建議使用 `async` 函式撰寫，不再依賴傳統 `next()` callback。

### 連線 MongoDB 與定義 Schema / Model

```javascript
// models/User.js
import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, '姓名為必填欄位'],
      trim: true, // 自動去除前後空白
      minlength: 2,
      maxlength: 50,
    },
    email: {
      type: String,
      required: true,
      unique: true, // ⚠️ 這會請 MongoDB 建立唯一索引（不是單純應用層驗證）
      lowercase: true,
      trim: true,
    },
    role: {
      type: String,
      enum: ['user', 'editor', 'admin'], // 限定允許的值
      default: 'user',
    },
    age: {
      type: Number,
      min: [0, '年齡不可為負數'],
      max: 150,
    },
  },
  {
    timestamps: true, // 自動幫每份文件加上 createdAt 與 updatedAt 欄位！
  }
);

// 將 Schema 編譯成 Model
// 第一參數 'User' 會自動對應到 MongoDB 中小寫複數的 'users' 集合
export const User = mongoose.model('User', userSchema);
```

定義一篇有**參考式作者**（`ref`）與**嵌入式標籤陣列**的 `Post` Model：

```javascript
// models/Post.js
import mongoose from 'mongoose';

const postSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    content: { type: String, required: true },
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User', // 指向 'User' Model，方便之後使用 .populate()
      required: true,
    },
    tags: [{ type: String, trim: true }], // 簡單的嵌入式字串陣列
    published: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const Post = mongoose.model('Post', postSchema);
```

### 連線並執行 CRUD 操作

```javascript
// mongoDemo.js
import mongoose from 'mongoose';
import { User } from './models/User.js';
import { Post } from './models/Post.js';

async function main() {
  // 1. 建立連線（內建連線池，整個應用程式只需 connect 一次）
  await mongoose.connect(
    process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/my_blog'
  );
  console.log('已連線至 MongoDB');

  try {
    // Create：新增文件（自動執行 Schema 驗證）
    const alice = await User.create({
      name: 'Alice',
      email: 'ALICE@example.com', // 會自動轉小寫存成 'alice@example.com'
      age: 26,
    });

    const post = await Post.create({
      title: 'Mongoose 入門筆記',
      content: '使用 Schema 幫文件資料把關。',
      author: alice._id,
      tags: ['nodejs', 'mongodb'],
    });

    // Read：查詢並使用 .populate() 帶出關聯的作者資料
    // .select() 可指定只回傳需要的欄位（避免外洩密碼等敏感資訊）
    const foundPost = await Post.findById(post._id)
      .populate('author', 'name email')
      .lean(); // 唯讀時加 .lean()，回傳純 JS 物件，效能更好！
    console.log('查詢結果：', foundPost);

    // Update：更新文件
    // ⚠️ 預設回傳「更新前」的舊文件，且 update 不會自動跑驗證！
    // Mongoose 9 建議使用 returnDocument: 'after'（舊版 v8 以前常見 { new: true }，v9 已棄用）
    const updatedPost = await Post.findByIdAndUpdate(
      post._id,
      { published: true },
      { returnDocument: 'after', runValidators: true }
    );
    console.log('更新後：', updatedPost.published); // true

    // Delete：刪除文件
    await Post.findByIdAndDelete(post._id);
  } finally {
    // 獨立腳本結束前記得關閉連線；Web 伺服器則在關機訊號時關閉
    await mongoose.disconnect();
  }
}

main().catch((err) => {
  console.error('MongoDB 操作錯誤：', err);
  process.exitCode = 1;
});
```

> **`.populate()` 的效能小提醒**：它**不是**關聯式資料庫的原生 `JOIN`，底層其實是先查出文章，再額外發送一次查詢（`$in`）把作者撈出來拼在一起。對簡單關聯很方便，但在深層巢狀或超大量資料查詢時，需留意額外查詢成本。

## SQL 與 NoSQL 怎麼選

沒有哪一種資料庫「絕對比較好」，重點是看資料特性與業務需求：

| 比較項目 | 關聯式（PostgreSQL / MySQL） | 文件型 NoSQL（MongoDB） |
| :--- | :--- | :--- |
| **資料結構** | 高度結構化、表格與明確關聯 | 靈活的文件結構、適合巢狀與多變欄位 |
| **Schema 嚴格度** | 由資料庫層強制保證 | 預設無強制（常搭配 Mongoose 在應用層管理） |
| **複雜關聯查詢** | **極強**（多表 `JOIN`、群組彙總、子查詢） | 較弱（需透過反正規化內嵌或 `$lookup`） |
| **交易完整性** | 原生強大 ACID（跨多表成熟穩定） | 支援多文件交易（但跨文件成本與設計考量較高） |
| **典型適用場景** | 金流帳務、電商訂單、會員與權限、ERP、多數一般後端系統 | 內容型資料、動態表單／商品屬性、日誌事件、快速變動的原型 |
| **給初學者的建議** | **不知道選哪個時，優先選 PostgreSQL**（幾乎能勝任 90% 的專案，且也支援 `JSONB` 彈性欄位！） | 當資料天然是樹狀／多變文件，或團隊明確需要 MongoDB 生態時選用 |
