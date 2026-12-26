# 專案分層架構

解決完「跑得快」之後，接下來要解決大型團隊開發的「**好讀、好改、好測、好協作**」。

> 範例以 CommonJS 撰寫，並以 Node.js v24.15.0 實測。專案若設定了 `"type": "module"`，請把範例存成 `.cjs` 執行，或把 `require()` 改寫成 `import`。

## 為什麼要分層

初學者寫第一個 Express API 時，常把路由、參數驗證、密碼雜湊、商業規則與 SQL 查詢全部寫在同一個 `app.post('/orders', ...)` 裡。當程式只有 100 行時很爽快，但到了 3,000 行就會變成「**義大利麵式程式碼**（Spaghetti Code）」：

1. **難以修改**：想調一個「滿千免運」規則，得在一堆 `res.status(400)` 與 SQL 字串中大海撈針，改一處壞三處。
2. **無法重複利用**：如果「建立訂單」未來除了 HTTP API，還要被排程任務（Cron）或訊息佇列（SQS）呼叫，邏輯綁死在 `req`/`res` 上根本抽不出來。
3. **難以寫單元測試**：只想測「折扣金額有沒有算對」，卻被迫先啟動整台 HTTP 伺服器並連上資料庫（見[自動化測試](#/languages/node/production/testing)）。
4. **多人協作頻繁衝突**：5 位工程師每天都在改同一支 `app.js`，Git Merge Conflict 永遠解不完。

## 經典四層架構

業界最經典、最容易上手的後端架構就是**分層架構（Layered Architecture）**，核心精神是**關注點分離**（Separation of Concerns）——每一層只管好自己份內的事，而且**請求單向往下流**：

```mermaid
flowchart LR
    REQ["HTTP 請求"]
    MW["Middlewares（驗證、限流、日誌）"]
    ROUTE["Routes 路由層（URL 與方法對應）"]
    CTRL["Controllers 控制層（解析 req、組裝 res）"]
    SVC["Services 服務層（核心商業邏輯）"]
    MODEL["Models / Repositories 資料層（SQL / ORM 存取）"]
    DB["資料庫"]
    ERR["集中式 Error Handler"]

    REQ --> MW --> ROUTE --> CTRL --> SVC --> MODEL --> DB
    CTRL -.->|"拋錯"| ERR
    SVC -.->|"拋錯"| ERR
    MODEL -.->|"拋錯"| ERR
```

一張表看懂每一層的**明確邊界**：

| 層級 | 核心職責（應該做什麼） | 禁區（不該做什麼） | 是否碰 `req` / `res`？ |
| :--- | :--- | :--- | :--- |
| **Routes（路由層）** | 定義 HTTP Method 與路徑（如 `POST /orders`），掛載該路由專屬的 Middleware（驗證、權限、輸入 Schema 檢查），並轉交給對應 Controller | 寫商業判斷、查資料庫、手動拼 JSON 回應 | 僅轉交 |
| **Controllers（控制層）** | 從 `req` 取出 `params`、`query`、`body` 與登入者資訊；呼叫對應 Service；將結果包裝成適當 HTTP 狀態碼與 JSON 回傳給 `res` | 計算價格折扣、檢查庫存規則、直接寫 SQL / ORM | **是**（最後一層碰 `req`/`res`） |
| **Services（服務層）** | **專案的心臟**：實作所有商業邏輯（計算金額、扣庫存、發送通知、組合多個 Model），對無效商業條件拋出 `AppError` | 存取 `req`、`res`、`req.headers` 或決定 HTTP 狀態細節以外的協定操作 | **否** |
| **Models / Repositories（資料層）** | 封裝對資料庫的 CRUD 操作（SQL、Prisma、Drizzle、Mongoose），定義資料表結構與關聯查詢 | 決定商業規則（例如「VIP 是否享八折」）、回傳 HTTP 狀態碼 | **否** |

> **為什麼不把 `req` / `res` 傳進 Service？**
> 因為只要 Service 接收的是「純 JavaScript 資料物件」（如 `{ productId, quantity }`），未來無論你想把它接給 **HTTP API、GraphQL、CLI 工具、還是單元測試**，都完全不需要偽造 `req` / `res` 物件！

## 目錄結構

### 依技術分層（Layer-based）—— 適合中小型專案與入門

```text
my-api/
├── src/
│   ├── config/            # 環境變數驗證與讀取（集中管理 process.env）
│   ├── routes/            # 路由定義（order.routes.js, user.routes.js）
│   ├── controllers/       # 控制層（order.controller.js, user.controller.js）
│   ├── services/          # 商業邏輯層（order.service.js, user.service.js）
│   ├── models/            # 資料存取層（order.model.js, user.model.js）
│   ├── middlewares/       # 驗證、權限、限流、集中式錯誤處理（errorHandler.js）
│   ├── errors/            # 自訂錯誤類別（AppError.js）
│   ├── validators/        # 請求資料格式驗證（如 Zod / Joi Schema）
│   ├── utils/             # 無商業邏輯的通用純函式
│   ├── app.js             # 組裝路由與 Middleware（不呼叫 listen，方便測試！）
│   └── server.js          # 啟動 HTTP Server 與監聽系統訊號
├── tests/                 # 單元測試與 API 整合測試
├── .env.example           # 環境變數範例（絕不把真實 .env 提交到 Git）
└── package.json
```

### 依功能模組分組（Feature-based / Modular）—— 適合大型團隊

當專案有 30 個以上的功能時，「打開 `services/` 資料夾看到 30 個檔案」反而不好找。大型專案常改成**以業務領域（Feature）為資料夾**，每個領域內部依然維持四層分工：

```text
src/
├── modules/
│   ├── orders/
│   │   ├── order.routes.js
│   │   ├── order.controller.js
│   │   ├── order.service.js
│   │   ├── order.model.js
│   │   └── order.service.test.js
│   └── users/
│       ├── user.routes.js
│       ├── user.controller.js
│       ├── user.service.js
│       └── user.model.js
├── shared/                # 跨模組共用的 errors、middlewares、config、utils
├── app.js
└── server.js
```

> **兩個好習慣**：
> 1. **拆分 `app.js` 與 `server.js`**：`app.js` 只負責建立並匯出伺服器實例，`server.js` 才負責 `listen(PORT)` 與監聽 `SIGINT`/`SIGTERM`。這樣用 [Supertest](#/languages/node/production/testing) 跑 API 測試時，可直接匯入 `app` 而不會撞到 Port 佔用或忘記關閉行程。
> 2. **把 `process.env` 集中在 `config/`**：避免到處散落 `process.env.DB_URL`，啟動時就能一次驗證必要環境變數是否漏設（Fail-fast）。

## 實戰：四層訂單 API

下面使用純 Node.js 內建模組示範一個完整的「建立與查詢訂單」分層架構（直接整合 `AppError` 與[集中式錯誤處理器](#/languages/node/scaling/error-handling)）。實際上線時只需把 `models/` 換成資料庫驅動/ORM、把 `routes/` 換成 Express 即可，架構完全相同！

### 自訂錯誤類別：`src/errors/AppError.js`

```javascript
// src/errors/AppError.js
class AppError extends Error {
  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR', options = {}) {
    super(message, options.cause ? { cause: options.cause } : undefined);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

module.exports = { AppError };
```

### 資料層：`src/models/order.model.js`

```javascript
// src/models/order.model.js
// 實務上這裡會呼叫 Prisma / Drizzle / pg / Mongoose；此處用記憶體陣列模擬
const orders = [];
let nextId = 1;

async function create({ productId, quantity, unitPrice, totalPrice }) {
  const order = {
    id: nextId++,
    productId,
    quantity,
    unitPrice,
    totalPrice,
    createdAt: new Date().toISOString(),
  };
  orders.push(order);
  return order;
}

async function findById(id) {
  return orders.find((o) => o.id === id) || null;
}

module.exports = { create, findById };
```

### 服務層（商業邏輯）：`src/services/order.service.js`

```javascript
// src/services/order.service.js
const orderModel = require('../models/order.model');
const { AppError } = require('../errors/AppError');

// 模擬商品價格目錄（實務上會從 productModel 查詢）
// 使用 Map 而非一般物件，避免傳入 "toString" / "constructor" 等鍵名命中 Object.prototype 導致 totalPrice: NaN
const CATALOG = new Map([
  ['book-node', { name: 'Node.js 實戰指南', price: 500, stock: 5 }],
]);

async function createOrder({ productId, quantity }) {
  if (!productId || !Number.isInteger(quantity) || quantity <= 0) {
    throw new AppError('請提供有效的商品編號與正整數數量', 400, 'INVALID_INPUT');
  }

  const product = CATALOG.get(productId);
  if (!product) {
    throw new AppError(`找不到商品：${productId}`, 404, 'PRODUCT_NOT_FOUND');
  }

  if (quantity > product.stock) {
    throw new AppError('庫存不足，無法建立訂單', 409, 'OUT_OF_STOCK');
  }

  // 核心商業邏輯：永遠在後端重新計算金額，不信任前端傳來的價格
  const unitPrice = product.price;
  const totalPrice = unitPrice * quantity;
  product.stock -= quantity;

  return orderModel.create({ productId, quantity, unitPrice, totalPrice });
}

async function getOrderById(id) {
  const numId = Number(id);
  if (!Number.isInteger(numId) || numId <= 0) {
    throw new AppError('訂單編號格式錯誤', 400, 'INVALID_ORDER_ID');
  }

  const order = await orderModel.findById(numId);
  if (!order) {
    throw new AppError(`找不到訂單 #${numId}`, 404, 'ORDER_NOT_FOUND');
  }
  return order;
}

module.exports = { createOrder, getOrderById };
```

### 控制層：`src/controllers/order.controller.js`

```javascript
// src/controllers/order.controller.js
const orderService = require('../services/order.service');
const { AppError } = require('../errors/AppError');

const MAX_BODY_BYTES = 1 * 1024 * 1024; // 1 MB 上限，防止惡意超大請求耗盡記憶體

async function readJsonBody(req) {
  const chunks = [];
  let totalBytes = 0;

  // 超過上限後繼續讀取但不保存，讀完才拋出 413；若沒讀完就回應，客戶端可能收到 ECONNRESET 而看不到 413
  // （實務使用 Express 時通常直接交給 express.json({ limit: '1mb' }) 處理）
  for await (const chunk of req) {
    totalBytes += chunk.length;
    if (totalBytes > MAX_BODY_BYTES) {
      chunks.length = 0; // 釋放已暫存的內容，後續資料直接丟棄
      continue;
    }
    chunks.push(chunk);
  }
  if (totalBytes > MAX_BODY_BYTES) {
    throw new AppError('請求內容超過大小上限（1 MB）', 413, 'PAYLOAD_TOO_LARGE');
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) return {};

  try {
    return JSON.parse(raw);
  } catch (err) {
    throw new AppError('Request Body 不是合法的 JSON 格式', 400, 'INVALID_JSON', {
      cause: err,
    });
  }
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

async function createOrder(req, res) {
  const body = await readJsonBody(req);
  // null、數字、陣列也是合法 JSON，但不是這支 API 要的格式，先擋下以免讀取屬性時拋出 TypeError
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError('Request Body 必須是 JSON 物件', 400, 'INVALID_BODY');
  }
  const order = await orderService.createOrder({
    productId: body.productId,
    quantity: body.quantity,
  });
  sendJson(res, 201, { data: order });
}

async function getOrder(req, res, orderId) {
  const order = await orderService.getOrderById(orderId);
  sendJson(res, 200, { data: order });
}

module.exports = { createOrder, getOrder };
```

### 路由層：`src/routes/order.routes.js`

```javascript
// src/routes/order.routes.js
const orderController = require('../controllers/order.controller');

async function handleOrderRoutes(req, res, pathname) {
  if (req.method === 'POST' && pathname === '/orders') {
    await orderController.createOrder(req, res);
    return true;
  }

  const match = pathname.match(/^\/orders\/([^/]+)$/);
  if (req.method === 'GET' && match) {
    await orderController.getOrder(req, res, match[1]);
    return true;
  }

  return false;
}

module.exports = { handleOrderRoutes };
```

### 集中式錯誤處理：`src/middlewares/errorHandler.js`

```javascript
// src/middlewares/errorHandler.js
function handleError(err, req, res) {
  const isProd = process.env.NODE_ENV === 'production';
  const isOperational = err.isOperational === true;

  // 記錄日誌（正式專案可改用 Pino / Winston 輸出結構化 JSON 日誌）
  if (isOperational) {
    console.warn(`[OPERATIONAL] ${req.method} ${req.url} -> ${err.statusCode} ${err.code}: ${err.message}`);
  } else {
    console.error(`[UNEXPECTED] ${req.method} ${req.url} ->`, err);
  }

  if (res.headersSent) {
    // 標頭已送出就無法改狀態碼；直接中斷連線，避免客戶端誤以為回應已完整結束
    res.destroy(err);
    return;
  }

  const statusCode = isOperational ? err.statusCode : 500;
  const responseBody = {
    error: {
      code: isOperational ? err.code : 'INTERNAL_ERROR',
      message:
        isOperational || !isProd
          ? err.message
          : '伺服器發生預期外錯誤，請稍後再試',
    },
  };

  if (!isProd) {
    responseBody.error.stack = err.stack;
  }

  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(responseBody));
}

module.exports = { handleError };
```

### 組裝與啟動：`src/app.js` 與 `src/server.js`

```javascript
// src/app.js
const http = require('node:http');
const { handleOrderRoutes } = require('./routes/order.routes');
const { handleError } = require('./middlewares/errorHandler');
const { AppError } = require('./errors/AppError');

function createApp() {
  return http.createServer(async (req, res) => {
    try {
      let url;
      try {
        url = new URL(req.url, 'http://localhost');
      } catch (err) {
        throw new AppError('無效的請求 URL', 400, 'INVALID_URL', { cause: err });
      }
      const handled = await handleOrderRoutes(req, res, url.pathname);
      if (!handled) {
        throw new AppError(`找不到路徑：${req.method} ${url.pathname}`, 404, 'ROUTE_NOT_FOUND');
      }
    } catch (err) {
      handleError(err, req, res);
    }
  });
}

module.exports = { createApp };
```

```javascript
// src/server.js
const { createApp } = require('./app');

const PORT = Number(process.env.PORT) || 3000;
const server = createApp();

server.listen(PORT, () => {
  console.log(`伺服器運行中：http://localhost:${PORT}`);
});
```

### 實測結果（Node.js v24.15.0）

依序送出「正常建立 → 查詢 → 庫存不足（`production` 模式）→ 未知路徑 → 錯誤 JSON」五個請求：

```text
1. POST /orders (201): 201 {
  data: {
    id: 1,
    productId: 'book-node',
    quantity: 2,
    unitPrice: 500,
    totalPrice: 1000,
    createdAt: '2026-12-25T14:49:07.889Z'
  }
}
2. GET /orders/1 (200): 200 {
  data: {
    id: 1,
    productId: 'book-node',
    quantity: 2,
    unitPrice: 500,
    totalPrice: 1000,
    createdAt: '2026-12-25T14:49:07.889Z'
  }
}
[OPERATIONAL] POST /orders -> 409 OUT_OF_STOCK: 庫存不足，無法建立訂單
3. POST /orders (409, prod): 409 { error: { code: 'OUT_OF_STOCK', message: '庫存不足，無法建立訂單' } }
[OPERATIONAL] GET /unknown -> 404 ROUTE_NOT_FOUND: 找不到路徑：GET /unknown
4. GET /unknown (404, prod): 404 { error: { code: 'ROUTE_NOT_FOUND', message: '找不到路徑：GET /unknown' } }
[OPERATIONAL] POST /orders -> 400 INVALID_JSON: Request Body 不是合法的 JSON 格式
5. POST /orders bad json (400, prod): 400 {
  error: { code: 'INVALID_JSON', message: 'Request Body 不是合法的 JSON 格式' }
}
```

## 4 個反模式

| 反模式 | 現象 | 為什麼不好／怎麼改善 |
| :--- | :--- | :--- |
| **胖 Controller（Fat Controller）** | `controller` 裡塞滿 `if/else` 業務判斷與 DB 呼叫，`service` 幾乎不存在 | 把所有業務判斷搬進 `service`，讓 Controller 保持精簡（理想上約 10~20 行） |
| **把 `req` / `res` 傳進 Service** | 寫成 `orderService.createOrder(req, res)` | Service 與 HTTP 緊密耦合，無法重複利用或單元測試；改傳純資料物件 |
| **跨層跳級呼叫** | Route 直接呼叫 Model 查資料庫，或 Controller 直接執行 SQL | 一旦需要加權限檢查、快取或驗證，規則會四處散落；維持單向逐層呼叫 |
| **過度設計（Over-engineering）** | 只有 50 行的小型一次性腳本，硬拆出 Controller / Service / Repository / DTO / Factory | 架構服務於規模！簡單腳本單檔即可，當業務複雜度成長再適時分層 |
