# HTTP 練習

先自己動手寫完、執行過，再切到「參考解答」核對。

## HTTP 方法與狀態碼情境判斷

### 題目

請為以下五個 API 情境選出最合適的 **HTTP 方法** 與 **回應狀態碼**：

1. 使用者登入後（已驗證身分），嘗試呼叫只有管理員才能使用的「刪除所有文章」API，伺服器拒絕存取。
2. 客戶端傳入一段合法 JSON `{ "title": "新記事" }`，伺服器成功建立一筆新記事。
3. 客戶端請求 `/api/users/15`，但沒有帶任何登入 Token（該 API 需要登入）。
4. 客戶端想只把使用者 15 號的 `nickname` 改掉，不動其他欄位。
5. 客戶端成功刪除了 `/api/notes/8`，且不需要伺服器回傳任何內容。

### 參考解答

1. **`DELETE`** + **`403 Forbidden`**（已知道是誰，但權限不足）。
2. **`POST`** + **`201 Created`**（建立新資源成功）。
3. **`GET`** + **`401 Unauthorized`**（未通過身分驗證）。
4. **`PATCH`** + **`200 OK`**（局部更新；`PUT` 語意是完整替換整筆資源）。
5. **`DELETE`** + **`204 No Content`**（成功且無 Body）。

## 用純 `node:http` 新增 `/echo` 與 `/sum` 端點

### 題目

建立一支原生 `node:http` 伺服器，不安裝任何套件，實作以下兩個端點：
1. `GET /echo?name=Alice&role=dev`：回傳 JSON，包含 `pathname`、`query`（物件形式，提示：`Object.fromEntries(url.searchParams)`）與請求的 `userAgent`。
2. `POST /sum`：接收 JSON `{ "a": 10, "b": 25 }`，檢查 `a` 與 `b` 都是數字且為有限值（`Number.isFinite`）；合法時回傳 `200` 與 `{ "sum": 35 }`，不合法時回傳 `400`。

### 參考解答

```javascript
import http from 'node:http';

const MAX_BODY_BYTES = 1024 * 1024; // 1 MB

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

async function readJsonBody(req) {
  const chunks = [];
  let totalBytes = 0;

  // 超過上限後繼續讀取但不保存，讀完才拋出 413，避免客戶端出現 ECONNRESET
  for await (const chunk of req) {
    totalBytes += chunk.length;
    if (totalBytes > MAX_BODY_BYTES) {
      chunks.length = 0; // 釋放已暫存的內容，後續資料直接丟棄
      continue;
    }
    chunks.push(chunk);
  }
  if (totalBytes > MAX_BODY_BYTES) {
    const err = new Error('請求內容過大（超過 1 MB 上限）');
    err.statusCode = 413;
    throw err;
  }

  const raw = Buffer.concat(chunks).toString('utf8');
  try {
    return JSON.parse(raw);
  } catch {
    const err = new Error('無效的 JSON 格式');
    err.statusCode = 400;
    throw err;
  }
}

const server = http.createServer(async (req, res) => {
  try {
    let url;
    try {
      url = new URL(req.url || '/', 'http://localhost');
    } catch {
      sendJson(res, 400, { error: '無效的請求 URL' });
      return;
    }

    if (req.method === 'GET' && url.pathname === '/echo') {
      sendJson(res, 200, {
        pathname: url.pathname,
        query: Object.fromEntries(url.searchParams),
        userAgent: req.headers['user-agent'] ?? '',
      });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/sum') {
      const body = await readJsonBody(req);
      if (!Number.isFinite(body?.a) || !Number.isFinite(body?.b)) {
        sendJson(res, 400, { error: 'a 與 b 必須是有效的數字' });
        return;
      }
      sendJson(res, 200, { sum: body.a + body.b });
      return;
    }

    sendJson(res, 404, { error: '找不到路由' });
  } catch (err) {
    if (res.headersSent) {
      res.destroy(err);
      return;
    }
    const statusCode = err.statusCode || 500;
    const message = statusCode < 500 ? err.message : '伺服器內部錯誤';
    sendJson(res, statusCode, { error: message });
  }
});

server.listen(3000, '127.0.0.1', () => {
  console.log('練習伺服器運行於 http://127.0.0.1:3000');
});
```

## 抓出 Express 5 程式碼中的 4 個 Bug

### 題目

下面這段程式碼藏了 4 個初學者最常犯的錯誤，請全部找出來並說明修正方式：

```javascript
import express from 'express';
const app = express();

app.use((req, res, next) => {
  console.log('收到請求：', req.url);
  // Bug 1 在這裡
});

app.get('/users/:id', (req, res) => {
  res.json({ id: req.params.id });
});

// Bug 2 在這裡
app.get('/users/me', (req, res) => {
  res.json({ name: '我自己' });
});

app.post('/users', (req, res) => {
  // Bug 3：req.body 會是什麼？
  res.status(201).json({ name: req.body.name });
});

// Bug 4 在這裡
app.use((err, req, res) => {
  res.status(500).json({ error: err.message });
});

app.listen(3000);
```

### 參考解答

1. **Bug 1（忘記呼叫 `next()`）**：日誌 Middleware 沒呼叫 `next()` 也沒結束回應，導致**所有請求都會無限卡死逾時**。應補上 `next();`。
2. **Bug 2（路由順序錯誤）**：`/users/:id` 寫在 `/users/me` 前面，因此請求 `/users/me` 會被當成 `id = 'me'`。應把 **`/users/me` 移到 `/users/:id` 前面**。
3. **Bug 3（忘記掛載 `express.json()`）**：在 Express 5 中，`req.body` 預設是 **`undefined`**，讀取 `req.body.name` 會直接拋出 `TypeError: Cannot read properties of undefined (reading 'name')`。應在路由前加上 `app.use(express.json())`。
4. **Bug 4（錯誤處理中介軟體只有 3 個參數）**：Express 靠函式參數個數（`fn.length === 4`）判斷錯誤處理中介軟體，少了第 4 個參數 `next` 會被當成**一般中介軟體**，錯誤不會進來！應改寫為 `app.use((err, req, res, next) => { ... })`。

## 追蹤洋蔥模型的輸出順序

### 題目

請預測下列兩段程式碼分別會印出什麼順序：

**(A) Hono / Koa 風格（`await next()` 會真正等待下游非同步路由）：**
```javascript
// Middleware 1
console.log('1 進');
await next();
console.log('1 出');

// Middleware 2
console.log('2 進');
await next();
console.log('2 出');

// Route Handler
console.log('路由開始');
await sleep(50);
console.log('路由結束');
```

**(B) Express 風格（`next()` 不會等待下游的 `await sleep(50)`）：**
```javascript
// Middleware 1：console.log('1 進'); next(); console.log('1 出');
// Middleware 2：console.log('2 進'); next(); console.log('2 出');
// Route Handler (async)：console.log('路由開始'); await sleep(50); console.log('路由結束');
```

### 參考解答

**(A) 真正的非同步洋蔥模型（Hono / Koa）：**
```text
1 進
2 進
路由開始
（等待 50ms）
路由結束
2 出
1 出
```

**(B) Express（`next()` 不會等待 `async` 路由）：**
```text
1 進
2 進
路由開始
2 出
1 出
（等待 50ms）
路由結束
```

這就是為什麼在 Express 中做耗時統計與紀錄最終 `res.statusCode` 時，**必須改用監聽 `res.on('finish', ...)`**，而不是把紀錄程式直接寫在 `next()` 之後！
