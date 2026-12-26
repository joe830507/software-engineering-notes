# 測試與部署練習

先自己動手寫完、執行過，再切到「參考解答」核對。

## 用 `node:test` 撰寫單元測試

### 題目

以下是一個計算商品折扣金額的函式 `calculateDiscount(price, rate)`：

```javascript
function calculateDiscount(price, rate) {
  if (!Number.isFinite(price) || !Number.isFinite(rate)) {
    throw new TypeError('價格與折扣必須都是有限數字');
  }
  if (price < 0 || rate < 0 || rate > 1) {
    throw new RangeError('價格不可為負數，折扣率必須介於 0 到 1 之間');
  }
  return Math.round(price * (1 - rate));
}
```

請建立 `discount.test.js`，使用 **`node:test`** 與 **`node:assert/strict`** 至少測試：
1. 正常折扣與四捨五入（如 `(1000, 0.2)` 與 `(99, 0.15)`）。
2. 邊界值（`rate = 0`、`rate = 1`、`price = 0`）。
3. 傳入非數字型別或 `NaN` / `Infinity` 時拋出 `TypeError`。
4. 傳入負數價格或超出 `0 ~ 1` 的折扣率時拋出 `RangeError`。

### 參考解答

```javascript
// discount.test.js
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

function calculateDiscount(price, rate) {
  // 使用 Number.isFinite 可同時擋掉非數字、Infinity 與 NaN（注意 typeof NaN === 'number' 為 true！）
  if (!Number.isFinite(price) || !Number.isFinite(rate)) {
    throw new TypeError('價格與折扣必須都是有限數字');
  }
  if (price < 0 || rate < 0 || rate > 1) {
    throw new RangeError('價格不可為負數，折扣率必須介於 0 到 1 之間');
  }
  return Math.round(price * (1 - rate));
}

describe('calculateDiscount', () => {
  it('正常計算折扣並四捨五入', () => {
    assert.equal(calculateDiscount(1000, 0.2), 800);
    assert.equal(calculateDiscount(99, 0.15), 84);
  });

  it('邊界值：0 折（rate = 0）與免費（rate = 1）', () => {
    assert.equal(calculateDiscount(500, 0), 500);
    assert.equal(calculateDiscount(500, 1), 0);
    assert.equal(calculateDiscount(0, 0.5), 0);
  });

  it('傳入非數字型別或 NaN 應拋出 TypeError', () => {
    assert.throws(() => calculateDiscount('100', 0.1), TypeError);
    assert.throws(() => calculateDiscount(NaN, 0.1), TypeError);
    assert.throws(() => calculateDiscount(100, Infinity), TypeError);
  });

  it('傳入超出範圍的價格或折扣率應拋出 RangeError', () => {
    assert.throws(() => calculateDiscount(-1, 0.1), RangeError);
    assert.throws(() => calculateDiscount(100, 1.2), RangeError);
    assert.throws(() => calculateDiscount(100, -0.1), RangeError);
  });
});
```

執行 `node --test discount.test.js`，4 項測試應全數通過（✔）。

## 零依賴 API 整合測試

### 題目

請撰寫一個待辦清單（Todos）API 模組與測試檔（使用原生 `node:http`、`node:test`、`node:assert/strict` 與 `fetch`，不依賴第三方套件）：
- `GET /todos`：回傳 `200` 與目前待辦陣列。
- `POST /todos`：接收 JSON `{ "title": "..." }`；若缺漏或不是非空字串則回傳 `400`，合法則新增項目並回傳 `201` 與新增結果。
- 測試需驗證：初始空陣列 → 缺少 `title` 回傳 `400` → 成功新增 `201` 並能在後續 `GET /todos` 查詢到。

### 參考解答

```javascript
// ex2_todos.test.js
const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

function createTodoApp() {
  const todos = [];
  let nextId = 1;

  return http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');

    if (req.method === 'GET' && url.pathname === '/todos') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(todos));
      return;
    }

    if (req.method === 'POST' && url.pathname === '/todos') {
      // 使用 Buffer.concat 拼接，避免多位元組 UTF-8 中文字跨 chunk 被截斷成亂碼
      const chunks = [];
      for await (const chunk of req) {
        chunks.push(chunk);
      }
      const raw = Buffer.concat(chunks).toString('utf8');
      let data;
      try {
        data = JSON.parse(raw);
      } catch {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: '無效的 JSON 格式' }));
        return;
      }
      if (!data || typeof data.title !== 'string' || !data.title.trim()) {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'title 為必填字串' }));
        return;
      }
      const item = { id: nextId++, title: data.title.trim() };
      todos.push(item);
      res.writeHead(201, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(item));
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'Not Found' }));
  });
}

describe('Todos API 整合測試', () => {
  let server;
  let baseUrl;

  // 每個測試案例各自建立與關閉獨立實例，避免共享可變 todos 陣列而產生順序依賴
  beforeEach(async () => {
    server = createTodoApp();
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  afterEach(async () => {
    await new Promise((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it('初始 GET /todos 應回傳空陣列', async () => {
    const res = await fetch(`${baseUrl}/todos`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), []);
  });

  it('POST /todos 缺少 title 應回傳 400', async () => {
    const res = await fetch(`${baseUrl}/todos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(res.status, 400);
  });

  it('POST /todos 新增後應回傳 201 並出現在 GET /todos 列表', async () => {
    const createRes = await fetch(`${baseUrl}/todos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: '學會自動化測試' }),
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    assert.equal(created.id, 1);
    assert.equal(created.title, '學會自動化測試');

    const listRes = await fetch(`${baseUrl}/todos`);
    assert.deepEqual(await listRes.json(), [created]);
  });
});
```

（若改用 Express 專案，把 `createTodoApp()` 換成匯出的 Express `app`，再改用 `request(app)` 搭配 Supertest 呼叫，架構思維完全相同！）

## 實作結構化日誌遮罩（Redaction）概念

### 題目

不使用任何套件，試著寫一個 `logJson(level, msg, meta)` 函式：
1. 輸出單行 JSON，包含 `level`、ISO 時間戳記 `time` 與 `msg`。
2. 遞迴檢查 `meta`（含巢狀物件如 `headers.Authorization`），只要鍵名（不分大小寫）屬於 `password`、`token`、`authorization`、`creditcard`，就把值替換為 `'[Redacted]'`。

### 參考解答

```javascript
// redact_logger.js
const SENSITIVE_KEYS = new Set(['password', 'token', 'authorization', 'creditcard']);

function redact(obj) {
  if (obj === null || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.map(redact);

  const safe = {};
  for (const [key, value] of Object.entries(obj)) {
    if (SENSITIVE_KEYS.has(key.toLowerCase())) {
      safe[key] = '[Redacted]';
    } else if (value !== null && typeof value === 'object') {
      safe[key] = redact(value);
    } else {
      safe[key] = value;
    }
  }
  return safe;
}

function logJson(level, msg, meta = {}) {
  const entry = {
    level,
    time: new Date().toISOString(),
    msg,
    ...redact(meta),
  };
  console.log(JSON.stringify(entry));
}

logJson('info', '使用者登入成功', {
  userId: 42,
  password: 'secret-password',
  headers: { Authorization: 'Bearer abc.def.ghi' },
});
```

Node.js v24.15.0 實測輸出：

```json
{"level":"info","time":"2026-12-25T14:48:49.686Z","msg":"使用者登入成功","userId":42,"password":"[Redacted]","headers":{"Authorization":"[Redacted]"}}
```

> 實務提醒：上述手寫函式是為了理解遮罩原理（未處理循環參照物件）；真實正式專案請直接交給 **Pino 的 `redact`** 或成熟的日誌套件處理！

## Code Review——找出問題重重的 `Dockerfile`

### 題目

以下是一份新手寫出的 `Dockerfile`（且專案沒有 `.dockerignore`），請找出**至少 5 個**正式環境的風險或效能反模式，並寫出改進版本：

```dockerfile
FROM node:latest
WORKDIR /app
COPY . .
RUN npm install
EXPOSE 3000
CMD npm start
```

### 參考解答

這短短 6 行藏了 **6 個常見地雷**：
1. **`FROM node:latest`**：沒有鎖定 LTS 主版本，哪天官方推新版本可能直接把專案弄壞；體積也比 `node:24-slim` 大非常多。
2. **先 `COPY . .` 再 `RUN npm install`**：破壞 Docker 圖層快取！每次只改一行程式都要重新下載所有套件。
3. **使用 `npm install` 而非 `npm ci --omit=dev`**：沒有嚴格鎖定 `package-lock.json`，且把測試與開發套件全部裝進正式環境映像檔。
4. **沒有 `.dockerignore`**：會把本機 `node_modules`、`.git`、甚至機密 `.env` 全部打包進 Image！
5. **缺少 `ENV NODE_ENV=production` 且以預設 `root` 使用者執行**：安全性差，一旦出現弱點攻擊者直接擁有容器最高權限。
6. **`CMD npm start`（Shell 表單）**：多包了一層 shell 與 `npm`，可能吞掉或延遲 `SIGTERM` 訊號，導致 Graceful Shutdown 失效。

改進版本：

```dockerfile
FROM node:24-slim
WORKDIR /app
RUN chown node:node /app
ENV NODE_ENV=production
USER node
COPY --chown=node:node package*.json ./
RUN npm ci --omit=dev
COPY --chown=node:node . .
EXPOSE 3000
CMD ["node", "server.js"]
```

同時別忘了補上 `.dockerignore`（排除 `node_modules`、`.git`、`.env`、`coverage`、`*.log` 等）。
