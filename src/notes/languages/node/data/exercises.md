# 資料庫練習

先自己動手寫完、執行過，再切到「參考解答」核對。

## 電商資料表關聯設計與 SQL 查詢

### 題目

假設你要設計一個簡易電商資料庫，包含四張表：`customers`（顧客）、`orders`（訂單）、`products`（商品）、`order_items`（訂單明細）。

1. 請說明 `customers` 與 `orders` 是哪一種關聯？外鍵應放在哪一張表？
2. `orders` 與 `products` 是哪一種關聯？為什麼需要 `order_items` 這張中介表？明細表除了兩個外鍵，通常還會多存一個什麼關鍵欄位（避免未來商品漲價影響歷史帳務）？
3. 請寫出一段 SQL，查詢**每一位顧客**的 `name` 與他下過的**訂單總數**（包含還沒有下過任何訂單的新會員）。

### 參考解答

1. **`customers` 與 `orders` 是一對多（1:N）**：一位顧客可以有多筆訂單，一筆訂單只屬於一位顧客。外鍵 `customer_id` 應放在「多」的那一方——**`orders` 資料表**。
2. **`orders` 與 `products` 是多對多（M:N）**：一筆訂單可以買多樣商品，一樣商品也可以出現在多筆訂單中。因此需要 **`order_items` 中介表**；除了 `order_id` 與 `product_id` 外，通常會存 **`quantity`（購買數量）** 與 **`unit_price`（下單當下的商品單價快照，型別用 `NUMERIC`/`DECIMAL`）**，這樣之後調整 `products.price` 才不會竄改歷史訂單金額。
3. 使用 **`LEFT JOIN`** 保留所有顧客（包含 0 筆訂單者）：
   ```sql
   SELECT c.id, c.name, COUNT(o.id) AS order_count
   FROM customers c
   LEFT JOIN orders o ON o.customer_id = c.id
   GROUP BY c.id, c.name
   ORDER BY order_count DESC;
   ```
   （注意：不能用 `INNER JOIN`，否則沒有訂單的顧客會消失；也不能寫 `COUNT(*)`，否則沒有訂單的顧客會因左表那 1 列被誤算成 `1` 筆！）

## 抓出並修復雙重 SQL Injection 漏洞

### 題目

以下 Express 路由有**兩個**嚴重的 SQL Injection 漏洞，請指出原因並重寫成安全版本（使用 `pg` 的 `pool.query`）：

```javascript
app.get('/api/products', async (req, res) => {
  const { category, sortBy } = req.query;
  const sql = `
    SELECT id, name, price
    FROM products
    WHERE category = '${category}'
    ORDER BY ${sortBy} DESC
  `;
  const { rows } = await pool.query(sql);
  res.json(rows);
});
```

### 參考解答

兩個漏洞：
1. `WHERE category = '${category}'`：資料值直接字串拼接，攻擊者可輸入 `' OR '1'='1` 撈出全部資料或進行注入。
2. `ORDER BY ${sortBy} DESC`：欄位名稱直接拼接（**且欄位名稱不能使用 `$1` 參數化**），攻擊者可注入惡意運算式或子查詢。

安全修復版本（**資料值用 `$1` 參數化**＋**欄位名稱用白名單 Allowlist**）：

```javascript
// 為何不直接用一般物件 {}？防止 ?sortBy=toString / constructor 命中原型鏈繞過 ??
const ALLOWED_SORT = new Map([
  ['price', 'price'],
  ['name', 'name'],
  ['createdAt', 'created_at'],
]);

app.get('/api/products', async (req, res) => {
  const category = typeof req.query.category === 'string' ? req.query.category : '';
  const sortColumn = ALLOWED_SORT.get(req.query.sortBy) ?? 'created_at';

  const sql = `
    SELECT id, name, price
    FROM products
    WHERE category = $1
    ORDER BY ${sortColumn} DESC
  `;
  const { rows } = await pool.query(sql, [category]);
  res.json(rows);
});
```

## 修復連線池與交易的 3 個嚴重 Bug

### 題目

找出下面這段扣庫存 API 的 3 個問題，並寫出正確版本：

```javascript
import { Pool } from 'pg';

app.post('/api/orders', async (req, res) => {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const client = await pool.connect();

  await client.query('BEGIN');
  await client.query(
    'UPDATE products SET stock = stock - $1 WHERE id = $2',
    [req.body.qty, req.body.productId]
  );
  await client.query(
    'INSERT INTO orders (product_id, qty) VALUES ($1, $2)',
    [req.body.productId, req.body.qty]
  );
  await client.query('COMMIT');

  res.status(201).json({ ok: true });
});
```

### 參考解答

3 個嚴重問題：
1. **每次請求都 `new Pool()`**：等於每個 HTTP 請求都在建立全新的連線池，完全失去重用長連線的意義，很快會耗盡資料庫連線。應把 `pool` 抽到模組外層共用（如 `db.js`）。
2. **沒有 `try...catch` 與 `ROLLBACK`**：如果 `INSERT INTO orders` 失敗，交易會卡在半途未復原（且未處理例外）。
3. **忘記在 `finally` 呼叫 `client.release()`**：連線永遠不會還回連線池，導致嚴重的**連線洩漏**（Connection Leak）！

修復版本：

```javascript
import { pool } from './db.js'; // 全專案共用單一 Pool

app.post('/api/orders', async (req, res, next) => {
  const qty = req.body?.qty;
  if (!Number.isInteger(qty) || qty <= 0) {
    return res.status(400).json({ error: '購買數量必須為正整數' });
  }

  const client = await pool.connect();
  let inTransaction = false;
  let destroyClient = false;
  try {
    await client.query('BEGIN');
    inTransaction = true;

    const updated = await client.query(
      'UPDATE products SET stock = stock - $1 WHERE id = $2 AND stock >= $1 RETURNING id',
      [qty, req.body.productId]
    );
    if (updated.rowCount === 0) {
      await client.query('ROLLBACK').catch(() => {
        destroyClient = true;
      });
      inTransaction = false;
      return res.status(409).json({ error: '商品不存在或庫存不足' });
    }

    const { rows } = await client.query(
      'INSERT INTO orders (product_id, qty) VALUES ($1, $2) RETURNING id',
      [req.body.productId, qty]
    );

    await client.query('COMMIT');
    inTransaction = false;
    res.status(201).json({ orderId: rows[0].id });
  } catch (err) {
    if (inTransaction) {
      // .catch() 避免連線斷裂時蓋掉原始錯誤，並標記銷毀損毀連線
      await client.query('ROLLBACK').catch(() => {
        destroyClient = true;
      });
    }
    next(err); // 交給全域錯誤處理 Middleware
  } finally {
    client.release(destroyClient); // ⚠️ 確保一定歸還連線；若 ROLLBACK 失敗則銷毀該連線
  }
});
```

## MongoDB 建模決策與 Mongoose Schema

### 題目

設計一個部落格文章（`Article`）的 MongoDB 文件結構：
- 每篇文章有標題（必填）、內文（必填）、狀態（只能是 `draft` 或 `published`，預設 `draft`）、少量標籤（例如 `['js', 'backend']`）。
- 留言（`Comment`）未來可能累積到上萬則。

請問：
1. 「標籤」與「上萬則留言」分別建議採用**嵌入式**還是**參考式**？為什麼？
2. 請撰寫 `Article` 的 Mongoose Schema（含自動時間戳記）。

### 參考解答

1. 建模建議：
   - **標籤（`tags`）→ 嵌入式字串陣列**：每篇文章通常只有 3～10 個標籤，不會無限膨脹，且幾乎每次顯示文章都需要一起顯示。
   - **留言（`Comment`）→ 參考式（獨立 `comments` 集合，存 `articleId`）**：一篇文章可能有數萬則留言，全部嵌入會讓文章文件暴增甚至逼近 16 MB 上限，且分頁讀取、單獨刪除或編輯某則留言會變得困難。

2. Mongoose Schema 參考寫法：
   ```javascript
   import mongoose from 'mongoose';

   const articleSchema = new mongoose.Schema(
     {
       title: { type: String, required: true, trim: true, maxlength: 200 },
       content: { type: String, required: true },
       status: {
         type: String,
         enum: ['draft', 'published'],
         default: 'draft',
       },
       tags: [{ type: String, trim: true }],
     },
     { timestamps: true }
   );

   export const Article = mongoose.model('Article', articleSchema);
   ```
