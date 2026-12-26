# Node.js 總覽與學習地圖

> 內容整理自《Node.js 核心特性與完整學習教材》，參考 [Node.js 官方學習指南](https://nodejs.org/en/learn)、[roadmap.sh](https://roadmap.sh/nodejs)、[The Odin Project](https://www.theodinproject.com/paths/full-stack-javascript/courses/nodejs) 與 [nodebestpractices](https://github.com/goldbergyoni/nodebestpractices) 的知識架構。範例以 Node.js v24.15.0 實測，適用 22 / 24 / 26 LTS；各功能的最低版本需求標註於內文。

## 學習路線

Node.js 執行的就是標準 JavaScript，語法本身請先看 [JavaScript 型別](#/languages/javascript/types)等頁面；這裡聚焦在執行環境與後端開發。

| 階段 | 頁面 |
| --- | --- |
| 一、執行環境與架構 | [執行環境的概念](#/languages/node/runtime/concept)、[V8 引擎與 libuv](#/languages/node/runtime/architecture)、[單執行緒與非阻塞 I/O](#/languages/node/runtime/single-thread)、[安裝、版本管理與 REPL](#/languages/node/runtime/install-repl)、[全域物件](#/languages/node/runtime/globals) |
| 二、模組與 npm | [CommonJS 模組](#/languages/node/modules/commonjs)、[ES Modules](#/languages/node/modules/esm)、[CJS 與 ESM 互通、模組解析](#/languages/node/modules/resolution)、[npm 與套件管理](#/languages/node/modules/npm)、[npm scripts 與 npx](#/languages/node/modules/scripts-npx) |
| 三、非同步與事件迴圈 | [同步與非同步](#/languages/node/async/blocking)、[Callback 與錯誤優先慣例](#/languages/node/async/callbacks)、[Promise](#/languages/node/async/promise)、[async / await](#/languages/node/async/async-await)、[Node.js 事件迴圈](#/languages/node/async/event-loop) |
| 四、核心內建模組 | [路徑與作業系統：path、os](#/languages/node/core/path-os)、[事件驅動：EventEmitter](#/languages/node/core/events)、[檔案系統：fs](#/languages/node/core/fs)、[Buffer 與二進位資料](#/languages/node/core/buffer)、[Streams 串流](#/languages/node/core/streams) |
| 五、HTTP 與 Web 框架 | [HTTP 協定基礎](#/languages/node/http/protocol)、[用 node:http 建立伺服器](#/languages/node/http/server)、[Web 框架：Express、Fastify 與 Hono](#/languages/node/http/frameworks)、[Express 路由與中介軟體](#/languages/node/http/express) |
| 六、資料庫串接 | [關聯式資料庫：pg 與 mysql2](#/languages/node/data/sql)、[MongoDB 與 Mongoose](#/languages/node/data/mongodb)、[連線池](#/languages/node/data/pooling)、[SQL Injection、Query Builder 與 ORM](#/languages/node/data/orm) |
| 七、驗證與資安 | [密碼雜湊與加鹽](#/languages/node/security/passwords)、[Session 與 JWT](#/languages/node/security/session-jwt)、[權限控制](#/languages/node/security/authorization)、[Web 安全防護與敏感資訊](#/languages/node/security/web-security) |
| 八、效能擴展與架構 | [多核心擴展：child_process、worker_threads 與 cluster](#/languages/node/scaling/multicore)、[專案分層架構](#/languages/node/scaling/layered-architecture)、[錯誤處理策略](#/languages/node/scaling/error-handling) |
| 九、測試與部署 | [除錯技巧](#/languages/node/production/debugging)、[自動化測試](#/languages/node/production/testing)、[日誌紀錄](#/languages/node/production/logging)、[上線部署與行程管理](#/languages/node/production/deployment) |

- **先打底**：前三個階段是理解後面所有主題的基礎，其中[事件迴圈](#/languages/node/async/event-loop)最重要，也最容易混淆。
- **再做後端**：核心模組、HTTP、資料庫、驗證依序往上疊，練習時可以把同一支記事本 API 一路擴充。
- **最後上線**：效能擴展、分層架構、測試與部署可以依專案需要挑著讀。

每組主題最後都有附解答的練習；全部讀完後，用[自我檢核清單](#/languages/node/appendix/checklist)確認有沒有遺漏，遇到錯誤訊息時查[常見錯誤速查](#/languages/node/appendix/errors)。

### 範例的模組格式

| 主題 | 範例採用的格式 | 換到另一種專案時 |
| --- | --- | --- |
| 執行環境、非同步、核心模組、擴展與架構、測試與部署 | CommonJS（`require`） | 專案設定了 `"type": "module"` 時，把檔案存成 `.cjs` |
| HTTP、資料庫、驗證與資安 | ES Modules（`import`） | CommonJS 專案把檔案存成 `.mjs` |

兩種格式的差異見 [ES Modules](#/languages/node/modules/esm)與[互通方式](#/languages/node/modules/resolution)。

## 各階段目標

### 執行環境與架構

完成後，你應該能夠：

1. 說明 **JavaScript 執行環境（Runtime）** 的概念，以及 Node.js 與瀏覽器在能力與限制上的差異。
2. 繪製並解釋 Node.js 的核心架構，釐清 **V8 引擎** 與 **libuv**（Event Loop、Thread Pool）各自扮演的角色。
3. 理解「**單執行緒 + 非同步非阻塞 I/O**（Non-blocking I/O）」如何處理高併發，並判斷哪些任務屬於 **I/O 密集型**、哪些屬於 **CPU 密集型**。
4. 了解 Node.js **LTS 長期支援版** 的選版原則，能使用 **nvm**（或 `nvm-windows`）管理版本，並熟練操作 **REPL** 互動式命令列。
5. 正確區分與運用 **全域物件**：`global`、`globalThis`、`process`（`process.env`、`process.argv`、`process.exitCode`），以及 `__dirname` 與 `__filename`（包含與瀏覽器 `window` 及 ES Modules 的差異）。

### 模組與 npm

完成後，你應該能夠：

1. 使用 **CommonJS（CJS）** 的 `require()`、`module.exports` 與 `exports` 拆分與引用程式，並避開 `exports` 重新賦值的常見陷阱。
2. 使用現代標準 **ES Modules（ESM）** 的 `import` / `export` 語法，在 `package.json` 設定 `"type": "module"`，並了解 CJS 與 ESM 的差異與互通方式。
3. 看懂 Node.js 的**模組解析機制**，正確區分核心內建模組（`node:` 前綴）、本地檔案模組（`./`、`../`）與第三方套件（`node_modules`）。
4. 熟練操作 **npm** 初始化專案、解讀 `package.json` 與 `package-lock.json`、區分 `dependencies` 與 `devDependencies`，並看懂語意化版本控制（SemVer）的 `^` 與 `~` 符號。
5. 使用 `npm scripts` 管理啟動、開發、測試與打包指令，並理解 `npx` 與 `npm exec` 的用途。

### 非同步與事件迴圈

完成後，你應該能夠：

1. 清楚區分**同步**（Synchronous）／**非同步**（Asynchronous）與**阻塞**（Blocking）／**非阻塞**（Non-blocking）的實際差異，並知道為何 Node.js 應避免卡住主執行緒。
2. 看懂並正確撰寫 **Error-first Callback**（`(err, data) => {}`），理解「回呼地獄（Callback Hell）」產生的問題與常見錯誤陷阱。
3. 掌握 **Promise** 的三種狀態（`Pending`、`Fulfilled`、`Rejected`），熟用 `.then()`、`.catch()`、`.finally()` 與 `Promise.all()` / `Promise.race()`（含 `allSettled` / `any`）。
4. 使用現代 **`async` / `await`** 語法搭配 `try...catch` 撰寫可讀性高的非同步程式，並能避免「假平行（序列等待）」與 `forEach(async ...)` 等常見陷阱。
5. 理解 **Event Loop** 的六個階段（特別是 **Timers、Poll、Check**），並能準確預測 **Microtasks**（`process.nextTick`、`Promise.then`）與 **Macrotasks**（`setTimeout`、`setImmediate`）的執行優先順序。

### 核心內建模組

完成後，你應該能夠：

1. 使用 **`node:path`** 安全地組合、解析與拆解跨平台檔案路徑（特別是分清 `path.join()` 與 `path.resolve()` 的差異），並使用 **`node:os`** 取得作業系統、CPU 與記憶體資訊。
2. 理解 **事件驅動架構（Event-driven Architecture）** 與觀察者／發布-訂閱模式，熟練運用 **`EventEmitter`** 的 `.on()`、`.emit()`、`.once()`、`.off()`，並知道如何正確處理特殊的 `'error'` 事件。
3. 使用 **`node:fs`** 與 **`node:fs/promises`** 完成檔案與資料夾的讀寫、新增、複製、刪除與重新命名，並能正確判斷 **Sync（同步）**、**Callback（回呼）** 與 **Promise** 三套 API 的適用時機。
4. 理解伺服器為何需要處理二進位資料，掌握 **`Buffer`** 的建立（`from`、`alloc`、`allocUnsafe`）、編碼轉換（UTF-8、Hex、Base64）與位元組長度計算。
5. 理解大檔案處理的記憶體風險，認識 **`Readable`、`Writable`、`Duplex`、`Transform`** 四種串流，並能使用 **`.pipe()`** 與更安全的 **`pipeline()`**（含背壓與壓縮）高效傳輸資料。

### HTTP 與 Web 框架

完成後，你應該能夠：

1. 說明 **HTTP 協定**的請求（Request）與回應（Response）報文結構，以及「無狀態（Stateless）」的核心特性。
2. 正確區分並選用常見 **HTTP 方法**（`GET`、`POST`、`PUT`、`PATCH`、`DELETE`）、**狀態碼**（`200`、`201`、`204`、`400`、`401`、`403`、`404`、`500` 等）與 **Headers**。
3. 不依賴任何第三方框架，直接使用 Node.js 內建的 **`node:http`** 模組建立伺服器：監聽 Port、用 `new URL()` 解析路徑與 Query String、以資料流（Stream）安全接收 Request Body，並回傳 HTML 或 JSON。
4. 理解實務上為何使用 **Web 框架**，認識 **Express.js（v5）** 與現代輕量框架 **Fastify / Hono** 的定位差異。
5. 熟練 Express.js 的**路由設計**與參數接收（`req.params`、`req.query`、`req.body`），並掌握 **中介軟體（Middleware）洋蔥模型**、`next()` 函式、日誌紀錄與**全域錯誤處理中介軟體**的運作原理。

### 資料庫串接

完成後，你應該能夠：

1. 說明什麼是**資料持久化（Data Persistence）**，並理解為何正式後端應用不能只依賴記憶體變數或純文字 JSON 檔案。
2. 掌握**關聯式資料庫**（SQL — PostgreSQL / MySQL）的核心概念：資料表設計、主鍵與外鍵、一對一／一對多／多對多關聯，並熟練撰寫 CRUD 與 `JOIN` 查詢，以及透過 `pg` / `mysql2` 執行參數化查詢與交易（Transaction）。
3. 理解**非關聯式資料庫**（NoSQL — MongoDB）的 Database、Collection 與 Document 結構，判斷**嵌入式**（Embedding）與**參考式**（Referencing）的建模時機，並能使用 **Mongoose** 定義 Schema 與執行 CRUD。
4. 徹底解釋**連線池**（Connection Pooling）的運作原理，知道為何不該每次 HTTP 請求都重新開關資料庫連線，並避開連線洩漏（Connection Leak）與資源耗盡等常見陷阱。
5. 辨識 **SQL Injection**（與 NoSQL Injection）的攻擊原理與防禦原則，並認識 **Knex.js**、**Drizzle ORM**、**Prisma ORM** 的定位差異與安全使用方式。

### 驗證與資安

完成後，你應該能夠：

1. 解釋為何絕對不能以明文或快速雜湊儲存密碼，並能使用 **`bcrypt`** 或 **`argon2`**（以及 Node.js 內建的 `node:crypto` `scrypt`）進行**雜湊**（Hashing）與**加鹽（Salting）**。
2. 說明 **Session + Cookie**（有狀態）與 **JWT**（無狀態）兩種身分驗證機制的完整流程、優缺點與適用情境，並理解 JWT 結構與 **Refresh Token** 輪替概念。
3. 明確區分**身分驗證**（Authentication，`401`）與**權限控制（Authorization，`403`）**，並在 Express 中撰寫角色檢查與資源擁有權檢查 Middleware。
4. 理解 **CORS**、**Rate Limiting**、**CSRF** 與 **XSS** 的攻擊原理與對應防禦措施。
5. 正確使用 **`.env` 環境變數**與啟動檢查機制管理敏感金鑰，避免機密外洩到程式碼與 Git 儲存庫。

### 效能擴展與架構

完成後，你應該能夠：

1. 說明 **行程（Process）**、**執行緒（Thread）** 與 **libuv Thread Pool** 的差異，並判斷何時單靠非同步 I/O 已經不夠用。
2. 正確選用並安全操作 **`child_process`**（`spawn`、`exec`、`execFile`、`fork`）呼叫系統指令或其他程式，並能防範**命令注入**（Command Injection）風險。
3. 使用 **`worker_threads`**（`Worker`、`isMainThread`、`parentPort`、`workerData`）將 CPU 密集型運算卸載至獨立執行緒，避免卡死主執行緒的 Event Loop，並理解資料轉移與執行緒池概念。
4. 使用 **`cluster`** 模組善用多核心 CPU 建立多個 Node.js 行程共享同一個 Port，同時理解**行程記憶體隔離**（無狀態設計）與跨平台排程策略。
5. 依照職責拆分設計清晰的**專案分層架構**（Routes → Controllers → Services → Models），避免「所有邏輯寫在同一支檔案」與常見反模式。
6. 建立完整的**錯誤處理策略**：區分「**可預期的操作錯誤**（Operational Errors）」與「**程式 Bug**（Programmer Errors）」，設計 `AppError` 與集中式錯誤處理機制，並正確使用 `uncaughtException`、`unhandledRejection` 與優雅關閉（Graceful Shutdown）。

### 測試與部署

完成後，你應該能夠：

1. 超越 `console.log` 土法煉鋼除錯法，熟練使用 **VS Code 內建 Debugger** 設定中斷點（Breakpoint）與單步追蹤，並理解 **`--inspect` / `--inspect-brk`** 旗標的運作與資安注意事項。
2. 理解自動化測試金字塔，能使用 Node.js 內建的 **`node:test` 與 `node:assert/strict`**（無須安裝任何第三方套件）撰寫單元測試與 Mock，認識 **Jest / Vitest** 的選型差異，並搭配 **Supertest**（與原生 `fetch`）完成 API 整合測試。
3. 說明為何正式環境不應依賴 `console.log`，並學會使用 **Pino 或 Winston** 輸出分級（`info`、`warn`、`error` 等）、**結構化 JSON 日誌**，以及正確遮罩敏感資料（Redaction）。
4. 掌握應用程式上線前的關鍵準備（環境變數、健康檢查、**Graceful Shutdown 優雅關閉**），學會使用 **PM2** 管理背景行程與叢集模式，或使用 **Docker** 容器化打包，並理解部署至雲端平台的主流架構與流程。
