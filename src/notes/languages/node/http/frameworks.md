# Web 框架：Express、Fastify 與 Hono

> 範例以 ES Modules 撰寫：請在 `package.json` 設定 `"type": "module"`，或使用 `.mjs` 副檔名。原生模組範例以 Node.js v24.15.0 實測。Express 範例採用 **Express 5**（需 Node.js 18 以上），與 Express 4 的差異會另外標註。

## 為什麼需要框架

回頭看[原生記事本 API](#/languages/node/http/server)那支**只有 6 個路由**的 `notes-raw-server.js`，就已經寫了超過 140 行程式碼！想像一下如果公司專案有 150 個 API 端點、還需要登入驗證、CORS、日誌紀錄、靜態檔案、上傳檔案與統一錯誤處理，全部用 `if (method === ... && pathname.match(...))` 手刻會變成災難。

Web 框架解決的正是這六件重複又容易寫錯的基礎工程：

| 痛點 | 純 `node:http` 的做法 | Web 框架幫你做掉的事 |
| :--- | :--- | :--- |
| **路由比對** | 自己寫一堆 `if/else` 與正規表達式 | 宣告式語法：`app.get('/api/notes/:id', handler)` |
| **參數解析** | 自己呼叫 `new URL()` 與取正則群組 | 自動整理成 `req.params`、`req.query` |
| **Body 解析** | 自己寫 `Buffer.concat`、限制大小、處理 `JSON.parse` 錯誤 | 一行 `app.use(express.json())` 自動解析進 `req.body` |
| **回應輸出** | 自己設 `Content-Type`、呼叫 `JSON.stringify` | 簡潔的 `res.status(201).json(data)` / `res.sendStatus(204)` |
| **橫切邏輯重用** | 每個分支手動呼叫日誌、權限檢查函式 | **中介軟體（Middleware）管線**，插拔式套用到全域或指定路由 |
| **錯誤處理** | 每個非同步 handler 外層都要寫 `try...catch` | 集中式**全域錯誤處理中介軟體** |

> **關鍵觀念**：**Express / Fastify 等框架並沒有取代 `node:http`！** 它們的底層依然跑在 `node:http` 之上，只是把繁瑣的協定細節包裝成開發者友善的 API。懂原生 `node:http`，遇到詭異的 Header、Stream 或 Timeout 問題時才看得穿底層真相。

## 主流框架比較

在當代 Node.js 生態系中，除了歷久不衰的 **Express.js** 之外，也有越來越多新專案選擇 **Fastify** 或 **Hono**。先用「Hello World」感受三者的風格差異：

### Express.js（生態最龐大、教材最多、入門首選）

```javascript
// npm install express（預設安裝 Express 5，需 Node.js >= 18）
import express from 'express';

const app = express();

app.get('/', (req, res) => {
  res.json({ hello: 'world' });
});

app.listen(3000, (err) => {
  // Express 5 會把監聽錯誤（如 EADDRINUSE）傳進這個 callback，必須自行處理
  if (err) throw err;
  console.log('Express 運行於 http://localhost:3000');
});
```

### Fastify（專注 Node.js、效能極佳、內建 JSON Schema 驗證與日誌）

```javascript
// npm install fastify
import Fastify from 'fastify';

const fastify = Fastify({ logger: true });

fastify.get('/', async (request, reply) => {
  return { hello: 'world' }; // 直接 return 物件就會自動序列化成 JSON
});

try {
  await fastify.listen({ port: 3000 });
} catch (err) {
  fastify.log.error(err);
  process.exitCode = 1;
}
```

### Hono（基於 Web Standards、超輕量、跨 Runtime 執行）

```javascript
// npm install hono @hono/node-server
import { serve } from '@hono/node-server';
import { Hono } from 'hono';

const app = new Hono();

app.get('/', (c) => c.json({ hello: 'world' }));

serve({ fetch: app.fetch, port: 3000 }, (info) => {
  console.log(`Hono 運行於 http://localhost:${info.port}`);
});
```

### 三大框架特性對照表

| 比較面向 | **Express.js（v5）** | **Fastify** | **Hono** |
| :--- | :--- | :--- | :--- |
| **主要執行環境** | Node.js | Node.js | **跨環境**（Node.js、Cloudflare Workers、Deno、Bun） |
| **核心 API 風格** | `(req, res, next)`（擴充 `node:http`） | `(request, reply)` + Plugin 封裝模型 | `(c)` Context（基於 Web 標準 `Request` / `Response`） |
| **效能表現** | 足夠應付多數應用 | **極高**（高效路由 + Schema 加速序列化） | **極高**（輕量 `RegExpRouter` / `SmartRouter`） |
| **驗證與內建工具** | 極簡核心，靠第三方套件搭配 | 內建 JSON Schema 驗證（Ajv）與結構化日誌 | 搭配 Zod 等驗證器，內建大量常用 Middleware |
| **TypeScript 體驗** | 仰賴 `@types/express` | 良好 | **極佳**（原生 TS 設計，支援前後端 RPC 型別共享） |
| **適合誰／場景** | 初學入門、維護既有專案、快速上手 | 正式環境高吞吐量 Node.js API | Edge 部署、全端／跨 Runtime、重度 TypeScript 專案 |

> **學習建議**：先用 **Express.js** 把路由、中介軟體、錯誤處理等**共通後端觀念**徹底練熟；一旦懂了這些概念，日後轉學 Fastify 或 Hono 往往只需要一個下午！

## Express 5 快速上手

安裝 Express：

```bash
npm install express
```

> **Express 5 四大關鍵變化（看舊教學時最容易卡關的地方！）**
> 網路上仍有大量 Express 4 的教學文章，請特別留意以下四點差異：
> 1. **原生支援 `async` 錯誤捕捉**：在 Express 5 中，`async` 路由或中介軟體裡拋出的錯誤（rejected Promise）會**自動交給錯誤處理中介軟體**，不需要再額外安裝 `express-async-errors`，也不必為了轉發 `next(err)` 到處包 `try...catch`！
> 2. **萬用路由（Wildcard）必須具名**：舊寫法 `app.get('*', ...)` 或 `app.all('*', ...)` 在 Express 5 會**啟動直接報錯**！必須改寫為具名格式，例如 `app.get('/files/*splat', ...)` 或根層萬用 `app.all('/{*splat}', ...)`；可選參數也從 `/:file.:ext?` 改為 `/:file{.:ext}`。
> 3. **`req.query` 改為唯讀 Getter，且預設解析器為 `'simple'`**：不能再直接修改 `req.query.page = 1`；且預設使用 Node.js 內建 `querystring`（不自動展開 `?a[b]=1` 成巢狀物件），若需要巢狀解析需明確設定 `app.set('query parser', 'extended')`。
> 4. **`req.body` 預設是 `undefined`**：未掛載 body parser（如 `express.json()`）時，`req.body` 不再是空物件 `{}`，而是 `undefined`。
>
> **補充：`app.listen()` 的錯誤處理也變了**——Express 5 會把監聽錯誤（例如 Port 被占用的 `EADDRINUSE`）當成第一個參數傳給 callback，不再直接拋出。callback 若沒有檢查 `err`，啟動失敗時仍會印出「已啟動」的訊息，因此請寫成 `app.listen(3000, (err) => { if (err) throw err; ... })`。
