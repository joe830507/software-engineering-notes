# Express 路由與中介軟體

> 範例以 ES Modules 撰寫：請在 `package.json` 設定 `"type": "module"`，或使用 `.mjs` 副檔名。原生模組範例以 Node.js v24.15.0 實測。Express 範例採用 **Express 5**（需 Node.js 18 以上），與 Express 4 的差異會另外標註。

## 路由與參數接收

**路由（Routing）** 決定了「某一個 HTTP 方法 + 某一個 URL 路徑」交由哪一個函式來處理。

### RESTful 路由設計慣例

| 動作 | HTTP 方法 + 路徑 | 說明 |
| :--- | :--- | :--- |
| 取得所有記事 | `GET /api/notes` | 資源名稱建議用**名詞複數**（`notes` 而非 `getNotes`） |
| 篩選記事 | `GET /api/notes?done=false&page=2` | 篩選、排序、分頁條件放在 **Query String** |
| 取得單筆記事 | `GET /api/notes/:id` | 用 `:id` 標記特定資源識別碼 |
| 新增記事 | `POST /api/notes` | 資料放在 Request **Body**（JSON） |
| 局部更新記事 | `PATCH /api/notes/:id` | 更新欄位放在 Request **Body** |
| 刪除記事 | `DELETE /api/notes/:id` | 刪除指定 `id` 資源 |

### 三種最常用的參數來源：`req.params`、`req.query`、`req.body`

| 屬性 | 資料從哪來？ | URL / 請求範例 | 讀取結果 | 需額外中介軟體？ |
| :--- | :--- | :--- | :--- | :---: |
| **`req.params`** | URL **路徑參數**（`:名稱`） | `GET /api/notes/42`（路由 `/api/notes/:id`） | `{ id: '42' }` | 否 |
| **`req.query`** | URL **`?` 後面的查詢字串** | `GET /api/notes?done=false&page=2` | `{ done: 'false', page: '2' }` | 否 |
| **`req.body`** | HTTP **請求主體**（JSON / 表單） | `POST /api/notes` 帶 `{"title":"Hi"}` | `{ title: 'Hi' }` | **需要！**（`express.json()` 等） |

```javascript
import express from 'express';

const app = express();

// 必要：解析 Content-Type: application/json 的請求主體
app.use(express.json());
// 若也要接傳統 HTML <form> 表單（application/x-www-form-urlencoded）
app.use(express.urlencoded({ extended: false }));

// req.query 範例：GET /api/notes?done=false&page=2
app.get('/api/notes', (req, res) => {
  const { done, page = '1' } = req.query;
  res.json({ done, page: Number(page) });
});

// ⚠️ 靜態路徑一定要寫在動態參數 :id 前面！
app.get('/api/notes/stats', (req, res) => {
  res.json({ total: 10, completed: 4 });
});

// req.params 範例：GET /api/notes/42
app.get('/api/notes/:id', (req, res) => {
  const id = Number(req.params.id); // ⚠️ req.params 值永遠是字串！
  res.json({ id });
});

// req.body 範例：POST /api/notes
app.post('/api/notes', (req, res) => {
  const { title } = req.body ?? {};
  res.status(201).json({ title });
});
```

> **新手必踩陷阱：路由註冊順序決定誰先接單！**
> 如果你把 `GET /api/notes/:id` 寫在 `GET /api/notes/stats` **前面**，當請求打進 `/api/notes/stats` 時，Express 會以為 `'stats'` 就是 `:id` 的值，於是 `/api/notes/stats` 永遠不會被執行！**規則：越具體的靜態路由放越前面，越通用的動態路由放越後面。**

### 使用 `express.Router()` 模組化拆分路由

當專案超過 10 個端點時，不要全塞進 `app.js`。可以用 `express.Router()` 把「同一種資源的路由」打包成獨立模組：

```javascript
// routes/notes.js
import { Router } from 'express';

const router = Router();

router.get('/', (req, res) => {
  res.json({ data: [] });
});

router.get('/:id', (req, res) => {
  res.json({ id: Number(req.params.id) });
});

export default router;
```

```javascript
// app.js
import express from 'express';
import notesRouter from './routes/notes.js';

const app = express();
app.use(express.json());

// 掛載前綴：router 裡的 '/' 會自動對應 '/api/notes'，'/:id' 對應 '/api/notes/:id'
app.use('/api/notes', notesRouter);
```

## 中介軟體

如果說路由是「最終決定怎麼回答的櫃檯」，**中介軟體（Middleware）** 就是請求抵達櫃檯之前、以及回應送出途中依序經過的「**安檢門與服務站**」——例如紀錄日誌、解析 JSON、檢查登入 Token、驗證角色權限、處理跨網域 CORS 等。

### Middleware 的函式簽名

一個標準的一般中介軟體接收三個參數：`(req, res, next)`：

```javascript
function myMiddleware(req, res, next) {
  // 1. 可以讀取或修改 req / res 物件（例如把登入者資料掛到 req.user）
  // 2. 決定「放行」或「直接結束回應」：
  //    - 呼叫 next()       → 交給下一個 Middleware 或路由
  //    - 呼叫 next(err)    → 跳過所有一般路由，直奔錯誤處理 Middleware
  //    - 呼叫 res.json() / res.end() → 直接結束請求回應週期，不再往下走
}
```

### 洋蔥模型（Onion Model）

把多個 Middleware 想像成一層層包住「核心路由邏輯」的洋蔥。請求從外層逐層往內穿入，處理完核心業務邏輯後，再由內而外逐層返回：

```mermaid
flowchart LR
    REQ["HTTP 請求"] --> MW1_IN["Logger<br/>(進入: 記下開始時間)"]
    MW1_IN --> MW2_IN["Auth<br/>(進入: 驗證 Token)"]
    MW2_IN --> ROUTE["Route Handler<br/>(查詢資料並回應)"]
    ROUTE --> MW2_OUT["Auth<br/>(返回: 收尾邏輯)"]
    MW2_OUT --> MW1_OUT["Logger<br/>(返回: 計算耗時並寫日誌)"]
    MW1_OUT --> RES["HTTP 回應"]
```

**非常重要！Express 的 `next()` 與 Koa / Hono 的 `await next()` 關鍵差異**

這是一個很多教學沒講清楚、但在實務寫日誌與計時時非常容易誤判的細節：

| 框架 | `next()` 是否回傳 Promise 並等待下游 `async` 工作完成？ | 正確寫法 |
| :--- | :---: | :--- |
| **Koa / Hono** | ✅ **是**（真正的非同步洋蔥模型） | `const start = Date.now(); await next(); console.log(Date.now() - start);` |
| **Express.js** | ❌ **否**（呼叫後若下游有 `await`，`next()` 會先返回，**不等**非同步路由結束！） | **監聽 `res.on('finish', ...)` 事件**，等回應真正送出後才計算耗時與讀取 `res.statusCode`！ |

因此，在 **Express.js** 中撰寫專業的請求日誌中介軟體，正確寫法如下：

```javascript
function requestLogger(req, res, next) {
  const start = Date.now();

  res.on('finish', () => {
    const ms = Date.now() - start;
    console.log(`${req.method} ${req.originalUrl} ${res.statusCode} - ${ms}ms`);
  });

  next(); // 記得放行！
}

app.use(requestLogger);
```

*(對比：若在 Express 裡直接把 `console.log(res.statusCode)` 寫在 `next()` 下一行，當路由裡面有用到 `async/await` 查詢資料庫時，你印出來的耗時會接近 `0ms`，狀態碼也還是預設的 `200` 而非真正的 `404` 或 `500`！)*

### 常見 Middleware 應用與忘記呼叫 `next()` 的後果

- **應用程式層級**（對所有請求生效）：`app.use(requestLogger)`、`app.use(express.json())`、`app.use(express.static('public'))`（提供靜態圖片/CSS/HTML 檔案）。
- **路由層級**（只對特定路徑生效，可傳入多個函式）：
  ```javascript
  function requireApiKey(req, res, next) {
    const key = req.headers['x-api-key'];
    const expectedKey = process.env.API_KEY;
    // ⚠️ 一定要先檢查 expectedKey：若漏設 API_KEY，沒帶金鑰的請求會變成 undefined === undefined 而被放行！
    if (!expectedKey || key !== expectedKey) {
      res.status(401).json({ error: 'API Key 無效或缺失' });
      return; // 直接中斷並回應，不呼叫 next()
    }
    next(); // 通過檢查，放行給後面的路由！
  }

  app.get('/api/secret', requireApiKey, (req, res) => {
    res.json({ secret: '機密資料' });
  });
  ```
- **常見第三方 Middleware**：`cors`（處理跨來源請求，見 [Web 安全防護](#/languages/node/security/web-security)）、`helmet`（自動補上常見資安 HTTP Headers）、`morgan` / `pino-http`（HTTP 請求日誌）。

> **致命錯誤：在 Middleware 裡既沒呼叫 `next()`，也沒呼叫 `res.send()` / `res.json()` / `res.end()`！**
> 這會讓該請求永遠卡死在這個 Middleware 裡，客戶端只會無限轉圈直到連線逾時（Pending / Timeout）。

## 全域錯誤處理

無論是路由裡手動 `next(err)`、同步 `throw new Error(...)`，或是 **Express 5** 中 `async` 路由拋出 Rejected Promise，都會跳過中間剩餘的所有一般中介軟體與路由，直接飛到**錯誤處理中介軟體**。

記住它的**三條鐵律**：

1. **必須寫滿 4 個參數：`(err, req, res, next)`**：Express 是用函式的 `.length === 4` 來分辨「這是一般中介軟體還是錯誤處理中介軟體」！就算函式裡沒用到 `next`，**也絕對不能刪掉第 4 個參數**（習慣上可命名為 `_next` 或保留 `next`）。
2. **必須註冊在所有路由與 404 處理器之後**：因為 Express 是由上往下依序匹配的。
3. **保護敏感資訊與 `res.headersSent`**：若回應標頭已經送出，交給 `next(err)` 讓 Express 預設機制收尾關閉連線；在正式環境（`NODE_ENV === 'production'`）切勿把 `err.stack` 堆疊訊息直接回傳給客戶端，以免洩漏伺服器檔案路徑與程式細節。

```javascript
// 1. 404 處理（注意：在 Express 中「找不到路由」不是錯誤，要自己放在所有路由之後！）
app.use((req, res) => {
  res.status(404).json({
    error: `找不到路由：${req.method} ${req.originalUrl}`,
  });
});

// 2. 全域錯誤處理中介軟體（必須有 4 個參數，且放在最後！）
app.use((err, req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }

  // express.json() 收到壞掉的 JSON 時，會丟出帶有 status: 400 的 SyntaxError
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    res.status(400).json({ error: '無效的 JSON 格式' });
    return;
  }

  const statusCode = err.statusCode || err.status || 500;
  if (statusCode >= 500) {
    console.error('伺服器未預期錯誤：', err);
  }

  res.status(statusCode).json({
    error: statusCode < 500 ? err.message : '伺服器內部錯誤',
  });
});
```

## 實戰：Express 記事本 API

和超過 140 行的[純 `node:http` 版本](#/languages/node/http/server)相比，用 Express 5 改寫後（含日誌 Middleware、404 處理與全域錯誤處理），結構清晰得非常多：

```javascript
// notes-express-server.js（ESM + Express 5）
import express from 'express';

const app = express();
const PORT = Number(process.env.PORT) || 3000;

// 暫存於記憶體的假資料
const notes = [
  { id: 1, title: '學會 HTTP 協定', done: true },
  { id: 2, title: '認識 Express 與中介軟體', done: false },
];
let nextId = 3;

// 小工具：建立帶有 HTTP 狀態碼的錯誤物件
function createHttpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

// 小工具：驗證 :id 為合法正整數，避免 /api/notes/abc 出現 NaN
function parseNoteId(rawId) {
  if (!/^\d+$/.test(rawId)) {
    throw createHttpError(400, 'id 必須為正整數');
  }
  const id = Number(rawId);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw createHttpError(400, 'id 必須為正整數');
  }
  return id;
}

// --- 1. 全域中介軟體（順序很重要！） ---
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    console.log(`${req.method} ${req.originalUrl} ${res.statusCode} - ${Date.now() - start}ms`);
  });
  next();
});

app.use(express.json({ limit: '1mb' }));

// --- 2. 路由（使用 Router 模組化） ---
app.get('/', (req, res) => {
  res.send('<h1>歡迎使用 Express 5 Notes API</h1>');
});

const notesRouter = express.Router();

notesRouter.get('/', (req, res) => {
  const { done } = req.query;
  let result = notes;
  if (done === 'true' || done === 'false') {
    result = notes.filter((n) => n.done === (done === 'true'));
  }
  res.json({ data: result });
});

notesRouter.post('/', (req, res) => {
  const title = req.body?.title;
  if (typeof title !== 'string' || !title.trim()) {
    throw createHttpError(400, '請提供非空的 title 欄位');
  }
  const newNote = { id: nextId++, title: title.trim(), done: false };
  notes.push(newNote);
  res.status(201).json({ data: newNote });
});

// Express 5 會自動捕捉 async 路由拋出的錯誤並交給全域錯誤處理中介軟體
notesRouter.get('/:id', async (req, res) => {
  const id = parseNoteId(req.params.id);
  // 實務上此處通常為非同步資料庫查詢
  const note = notes.find((n) => n.id === id);
  if (!note) {
    throw createHttpError(404, `找不到 id 為 ${id} 的記事`);
  }
  res.json({ data: note });
});

notesRouter.patch('/:id', (req, res) => {
  const id = parseNoteId(req.params.id);
  const note = notes.find((n) => n.id === id);
  if (!note) {
    throw createHttpError(404, `找不到 id 為 ${id} 的記事`);
  }

  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw createHttpError(400, '請提供有效的更新內容');
  }
  if (typeof body.title === 'string') {
    if (!body.title.trim()) {
      throw createHttpError(400, 'title 不可為空字串');
    }
    note.title = body.title.trim();
  }
  if (typeof body.done === 'boolean') {
    note.done = body.done;
  }
  res.json({ data: note });
});

notesRouter.delete('/:id', (req, res) => {
  const id = parseNoteId(req.params.id);
  const index = notes.findIndex((n) => n.id === id);
  if (index === -1) {
    throw createHttpError(404, `找不到 id 為 ${id} 的記事`);
  }
  notes.splice(index, 1);
  res.sendStatus(204);
});

app.use('/api/notes', notesRouter);

// --- 3. 404 與全域錯誤處理 ---
app.use((req, res) => {
  res.status(404).json({ error: '找不到對應的路由' });
});

app.use((err, req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    res.status(400).json({ error: '無效的 JSON 格式' });
    return;
  }
  const statusCode = err.statusCode || err.status || 500;
  if (statusCode >= 500) {
    console.error('未預期錯誤：', err);
  }
  res.status(statusCode).json({
    error: statusCode < 500 ? err.message : '伺服器內部錯誤',
  });
});

app.listen(PORT, '127.0.0.1', (err) => {
  // Express 5 會把監聽錯誤（如 EADDRINUSE）傳進這個 callback，必須自行處理
  if (err) throw err;
  console.log(`Express 5 Notes API 已啟動：http://127.0.0.1:${PORT}`);
});
```
