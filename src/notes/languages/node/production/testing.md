# 自動化測試

> 範例以 CommonJS 撰寫，並以 Node.js v24.15.0 實測。專案若設定了 `"type": "module"`，請把範例存成 `.cjs` 執行，或把 `require()` 改寫成 `import`。

## 測試金字塔

手動用 Postman 或瀏覽器點一點 API 確認「有動」，在剛寫完時很輕鬆；但當專案累積到 50 支 API、而且每隔幾天就要重構或升級套件時，靠人肉測試不僅耗時，還一定會漏掉邊界情況。**自動化測試**就是寫另一段程式碼，自動幫你驗證主程式是否符合預期。

實務上最常參考的分類模型是**測試金字塔（Testing Pyramid）**：

```mermaid
flowchart TB
    E2E["端對端測試（E2E Tests）<br/>數量少・速度慢・模擬真實使用者完整操作（如 Playwright）"]
    INT["整合測試（Integration Tests）<br/>數量適中・驗證多個模組 / API 路由 / 資料庫協作（如 Supertest）"]
    UNIT["單元測試（Unit Tests）<br/>數量最多・速度極快・單獨測試一個函式或邏輯（如 node:test / Vitest）"]
    E2E --- INT --- UNIT
```

| 層級（由上到下） | 數量與速度 | 驗證範圍 | 代表工具 |
| :--- | :--- | :--- | :--- |
| **端對端測試（E2E Tests）** | 數量少、速度慢 | 模擬真實使用者的完整操作 | Playwright |
| **整合測試（Integration Tests）** | 數量適中 | 多個模組 / API 路由 / 資料庫協作 | Supertest |
| **單元測試（Unit Tests）** | 數量最多、速度極快 | 單獨測試一個函式或邏輯 | `node:test` / Vitest |

以下聚焦在後端最核心的兩層：**單元測試（Unit Test）** 與 **API 整合測試（Integration Test）**。

## 單元測試：`node:test`

好消息是：在現代 Node.js（Node.js 20 起核心穩定，這裡實測的 Node.js 24 已將 `node:test` 標記為 **Stability 2 – Stable**）中，你**完全不用安裝任何第三方套件**，就能直接用內建的 **`node:test`** 與 **`node:assert/strict`** 撰寫專業的單元測試！

> **為什麼推薦 `node:assert/strict` 而不是 `node:assert`？**
> 傳統 `node:assert` 的 `assert.equal(1, '1')` 會因為 JavaScript 的寬鬆轉型（`==`）而意外通過！改用 **`node:assert/strict`** 後，所有斷言一律採嚴格相等（`Object.is` / `===`），能抓出更多型別錯誤。

### 範例 1：受測程式 `calculator.js`

```javascript
// calculator.js
function add(a, b) {
  return a + b;
}

function divide(a, b) {
  if (b === 0) {
    throw new Error('除數不能為 0');
  }
  return a / b;
}

module.exports = { add, divide };
```

### 範例 2：測試檔 `calculator.test.js`（AAA 結構）

撰寫測試時很推薦遵守 **AAA 模式**：
- **Arrange（準備）**：準備輸入資料與環境。
- **Act（執行）**：呼叫要測試的函式。
- **Assert（斷言）**：驗證輸出結果或是否拋出預期錯誤。

```javascript
// calculator.test.js
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { add, divide } = require('./calculator');

describe('calculator 計算機模組', () => {
  it('add 應該正確相加兩個數字', () => {
    // Arrange & Act
    const result = add(2, 3);
    // Assert
    assert.equal(result, 5);
  });

  it('divide 應該正確相除', () => {
    assert.equal(divide(10, 2), 5);
  });

  it('divide 遇到除數為 0 時應該拋出錯誤', () => {
    assert.throws(
      () => divide(10, 0),
      { name: 'Error', message: '除數不能為 0' }
    );
  });
});
```

### 執行測試與常用參數（Node.js v24.15.0 實測）

直接在終端機執行 `node --test`，它會自動探索並執行所有符合命名慣例的檔案（例如 `*.test.js`、`*-test.js`、`test/*.js`）：

```text
$ node --test calculator.test.js
▶ calculator 計算機模組
  ✔ add 應該正確相加兩個數字 (0.9793ms)
  ✔ divide 應該正確相除 (0.152ms)
  ✔ divide 遇到除數為 0 時應該拋出錯誤 (1.7563ms)
✔ calculator 計算機模組 (4.2214ms)
ℹ tests 3
ℹ suites 1
ℹ pass 3
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
```

| 常用指令 | 用途說明 |
| :--- | :--- |
| `node --test` | 自動執行專案中所有測試檔，成功時結束碼為 `0`，任一失敗為 `1` |
| `node --test --watch` | 監聽模式：修改程式碼或測試存檔後自動重跑 |
| `node --test --experimental-test-coverage` | 產生**測試覆蓋率報告**（行、分支、函式覆蓋率；注意在 Node.js 24 中此旗標仍帶 `--experimental-` 前綴） |
| `node --test --test-name-pattern="divide"` | 只執行名稱符合條件的測試案例 |
| `node --test --test-reporter=spec` | 指定輸出報表格式（另有 `tap`、`dot`、`junit` 等） |

搭配 [`npm scripts`](#/languages/node/modules/scripts-npx)，只需在 `package.json` 寫入：

```json
{
  "scripts": {
    "test": "node --test",
    "test:watch": "node --test --watch",
    "test:coverage": "node --test --experimental-test-coverage"
  }
}
```

### 常用斷言與生命週期鉤子

- **`node:assert/strict` 常用方法**：
  - `assert.equal(actual, expected)`：嚴格比較基本型別。
  - `assert.deepEqual(actual, expected)`：深度比較物件或陣列的每一個欄位（`assert.equal({ a: 1 }, { a: 1 })` 會失敗，必須用 `deepEqual`！）。
  - `assert.throws(fn, expectedError)`：驗證**同步函式**有拋出預期錯誤。
  - `assert.rejects(asyncFn, expectedError)`：驗證**非同步 Promise / `async` 函式**有拒絕（Reject）並拋出預期錯誤。
- **生命週期鉤子（Lifecycle Hooks）**：`before`、`after`（整個套件前後各執行一次，適合開關測試伺服器或資料庫連線），以及 `beforeEach`、`afterEach`（每一個 `it` 前後執行一次，適合重置假資料，避免測試互相污染）。

### 隔離外部依賴：內建 `mock.fn()` 模擬函式

如果某個函式會「寄送 Email」或「刷信用卡」，撰寫單元測試時絕不應該真的寄信或扣款！這時可以用 `node:test` 內建的 **`mock`** 工具取代外部依賴，並驗證它有沒有被正確呼叫：

```javascript
// mock_demo.test.js
const { describe, it, mock } = require('node:test');
const assert = require('node:assert/strict');

function notifyUser(email, sendFn) {
  if (!email.includes('@')) {
    return false;
  }
  sendFn(email, '歡迎註冊！');
  return true;
}

describe('mock.fn 示範', () => {
  it('信箱格式正確時應呼叫一次 sendFn', () => {
    const fakeSend = mock.fn(); // 建立間諜/模擬函式
    const ok = notifyUser('alice@example.com', fakeSend);

    assert.equal(ok, true);
    assert.equal(fakeSend.mock.callCount(), 1);
    assert.deepEqual(fakeSend.mock.calls[0].arguments, [
      'alice@example.com',
      '歡迎註冊！',
    ]);
  });

  it('信箱格式錯誤時不應呼叫 sendFn', () => {
    const fakeSend = mock.fn();
    const ok = notifyUser('invalid-email', fakeSend);

    assert.equal(ok, false);
    assert.equal(fakeSend.mock.callCount(), 0);
  });
});
```

實測輸出（Node.js v24.15.0）：

```text
▶ mock.fn 示範
  ✔ 信箱格式正確時應呼叫一次 sendFn (1.9136ms)
  ✔ 信箱格式錯誤時不應呼叫 sendFn (0.1949ms)
✔ mock.fn 示範 (3.2255ms)
```

> **延伸提示**：`node:test` 也支援 `mock.timers`（用來快轉測試 `setTimeout`、`setInterval`、`Date`，不用真的乾等 10 秒）與 `mock.method`（模擬既有物件上的方法）。

## `node:test`、Jest 與 Vitest

實務團隊中除了內建 `node:test`，最常看到另外兩大測試框架：**Jest** 與 **Vitest**。三者語法非常相似（都有 `describe`、`it`/`test`、`beforeEach`），學會一個幾乎就通了全部：

| 比較項目 | `node:test`（內建） | **Vitest** | **Jest** |
| :--- | :--- | :--- | :--- |
| **安裝與依賴** | **零安裝**（Node.js 內建） | 需安裝（`npm i -D vitest`） | 需安裝（`npm i -D jest`） |
| **斷言風格** | `node:assert/strict` | `expect(x).toBe(y)`（內建且相容 Jest） | `expect(x).toBe(y)` |
| **ESM / TypeScript 支援** | 原生支援 ESM；搭配 Node 型別移除或轉譯 | **原生極佳**（Vite 驅動，幾乎零設定） | ESM 需額外實驗旗標或 Babel/ts-jest 設定 |
| **生態系與歷史** | 較新，但正快速普及中 | 現代新專案熱門首選，速度快、Watch 體驗佳 | 歷史最悠久、網路教學與外掛最多 |
| **適合情境** | 輕量工具、後端微服務、不想背一堆套件 | 現代 JS/TS 全端或後端新專案 | 維護既有 Jest 專案、大型 React/Node 舊架構 |

## API 整合測試

單元測試只能驗證個別函式；我們還需要透過 **整合測試（Integration Test）** 真的發送 HTTP 請求到路由、經過 Middleware、驗證回傳的**狀態碼（Status Code）、Headers 與 JSON Body** 是否正確。

### 關鍵第一步：分離 `app.js` 與 `server.js`！

這是後端測試最重要的一個架構習慣——**不要把 `app.listen(3000)` 和路由定義寫死在同一個檔案裡！**

- **`app.js`**：建立並設定好應用程式（中介軟體、路由、錯誤處理），最後**只匯出 `app`（不呼叫 `listen`）**。
- **`server.js`**：引入 `app.js`，專門負責綁定 Port 並啟動伺服器（以及處理 Graceful Shutdown）。

為什麼要這樣拆？因為測試時多個測試檔若同時呼叫 `app.listen(3000)`，會立刻撞到 **`EADDRINUSE: address already in use`** 連接埠衝突，還會讓測試跑完後卡住不會結束！

### 方式 A：Express + Supertest（業界最常見組合）

先安裝套件：

```text
npm install express
npm install -D supertest
```

```javascript
// app.js（只負責定義路由與中介軟體，不啟動監聽）
const express = require('express');
const app = express();

app.use(express.json());

app.get('/health', (req, res) => {
  res.status(200).json({ status: 'ok' });
});

app.post('/api/echo', (req, res) => {
  if (!req.body?.message) {
    return res.status(400).json({ error: 'message 為必填欄位' });
  }
  res.status(201).json({ echoed: req.body.message });
});

module.exports = app;
```

```javascript
// server.js（正式啟動入口）
const app = require('./app');
const PORT = Number(process.env.PORT) || 3000;

app.listen(PORT, (err) => {
  // Express 5 會把監聽錯誤（如 EADDRINUSE）傳進這個 callback，必須自行處理
  if (err) throw err;
  console.log(`Server listening on http://localhost:${PORT}`);
});
```

```javascript
// app.supertest.test.js（可搭配 node:test、Jest 或 Vitest 使用！）
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const app = require('./app');

describe('Express API 整合測試（Supertest）', () => {
  it('GET /health 應回傳 200 與 JSON', async () => {
    const res = await request(app)
      .get('/health')
      .expect('Content-Type', /json/)
      .expect(200);

    assert.deepEqual(res.body, { status: 'ok' });
  });

  it('POST /api/echo 缺少 message 應回傳 400', async () => {
    const res = await request(app)
      .post('/api/echo')
      .send({})
      .expect(400);

    assert.equal(res.body.error, 'message 為必填欄位');
  });

  it('POST /api/echo 傳入 message 應回傳 201', async () => {
    const res = await request(app)
      .post('/api/echo')
      .send({ message: '你好，測試！' })
      .expect(201);

    assert.deepEqual(res.body, { echoed: '你好，測試！' });
  });
});
```

**Supertest 好用在哪裡？** 當你把還沒呼叫 `listen()` 的 `app` 傳給 `request(app)` 時，Supertest 會**自動替它開啟一個隨機暫時連接埠，發送請求並驗證完成後自動關閉**，完全不會殘留連接埠或佔用 `3000`！

### 方式 B：零依賴體驗——原生 `node:http` + `fetch` 整合測試

如果想不裝任何套件就親自跑一次 API 整合測試，也可以利用 `server.listen(0, '127.0.0.1')`（傳入 `0` 代表請作業系統隨機分配一個空閒 Port）搭配 Node.js 內建的 `fetch`：

```javascript
// app.js
const http = require('node:http');

function createApp() {
  return http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');

    if (req.method === 'GET' && url.pathname === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ status: 'ok' }));
      return;
    }

    if (req.method === 'GET' && url.pathname === '/api/greet') {
      const name = url.searchParams.get('name') || '訪客';
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ message: `哈囉，${name}！` }));
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: '找不到路由' }));
  });
}

module.exports = { createApp };
```

```javascript
// app.test.js
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('./app');

describe('HTTP API 整合測試', () => {
  let server;
  let baseUrl;

  before(async () => {
    server = createApp();
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    await new Promise((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it('GET /health 應該回傳 200 與 status: ok', async () => {
    const res = await fetch(`${baseUrl}/health`);
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.deepEqual(body, { status: 'ok' });
  });

  it('GET /api/greet?name=小明 應該回傳客製化問候語', async () => {
    const res = await fetch(`${baseUrl}/api/greet?name=${encodeURIComponent('小明')}`);
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.deepEqual(body, { message: '哈囉，小明！' });
  });

  it('GET /unknown 應該回傳 404', async () => {
    const res = await fetch(`${baseUrl}/unknown`);
    assert.equal(res.status, 404);
  });
});
```

實測執行 `node --test --experimental-test-coverage calculator.test.js app.test.js`（Node.js v24.15.0）：

```text
▶ HTTP API 整合測試
  ✔ GET /health 應該回傳 200 與 status: ok (61.1131ms)
  ✔ GET /api/greet?name=小明 應該回傳客製化問候語 (6.6738ms)
  ✔ GET /unknown 應該回傳 404 (2.5198ms)
✔ HTTP API 整合測試 (101.4607ms)
▶ calculator 計算機模組
  ✔ add 應該正確相加兩個數字 (0.9793ms)
  ✔ divide 應該正確相除 (0.152ms)
  ✔ divide 遇到除數為 0 時應該拋出錯誤 (1.7563ms)
✔ calculator 計算機模組 (4.2214ms)
ℹ tests 6
ℹ suites 2
ℹ pass 6
ℹ fail 0
ℹ duration_ms 477.2868
ℹ start of coverage report
ℹ -------------------------------------------------------------------
ℹ file               | line % | branch % | funcs % | uncovered lines
ℹ -------------------------------------------------------------------
ℹ app.js             | 100.00 |    87.50 |  100.00 |
ℹ calculator.js      | 100.00 |   100.00 |  100.00 |
ℹ -------------------------------------------------------------------
```

> **整合測試 3 大黃金原則**：
> 1. **絕不連向正式資料庫**：使用獨立的測試資料庫（Test DB）、Docker 臨時容器或記憶體資料庫，並在每次測試前後清理狀態。
> 2. **隔離付費／外部 API**：寄信、簡訊、金流服務一律替換為 Mock / Stub 或官方沙盒（Sandbox）。
> 3. **測試本身要能獨立重複執行**：不要讓「測試 B」依賴「測試 A」先建立資料才跑得過。
