# 自我檢核清單

對照各主題，確認每一項都已掌握。

## 執行環境與架構

- [ ] **JavaScript 執行環境（Runtime）的概念**
  - [ ] 能說明「JS 語言」與「Runtime 執行環境」的區別，以及為何瀏覽器 JS 不能直接讀寫本機檔案
  - [ ] 知道 Node.js 與瀏覽器在 DOM、OS 權限、版本掌控與全域物件上的差異
- [ ] **V8 引擎與 libuv**
  - [ ] 能說明 V8（Parse → AST → Bytecode → JIT 機器碼 + GC）的角色
  - [ ] 能說明 libuv 如何透過 Event Loop 與預設 4 條 Thread Pool 提供跨平台非同步 I/O（並區分網路走 OS Kernel、檔案/加密/DNS/壓縮走 Thread Pool）
- [ ] **單執行緒與非同步（Non-blocking I/O）**
  - [ ] 理解「JS 主程式碼跑在單執行緒」不等於整個 Node.js 行程只有 1 條執行緒
  - [ ] 能區分同步阻塞與非同步非阻塞的執行順序差異
  - [ ] 能判斷 I/O 密集型與 CPU 密集型應用，並理解為何重度 CPU 運算會阻塞 Event Loop
- [ ] **環境安裝與版本管理**
  - [ ] 了解偶數 LTS 版與奇數 Current 版的差異，並成功安裝驗證 `node -v`、`npm -v`
  - [ ] 了解 `nvm`（與 `nvm-windows`）的基本切換指令與 `.nvmrc` 的用途
  - [ ] 會啟動、離開 REPL，並能運用 `.help`、`.editor`、`_`、`Tab` 補全等技巧
- [ ] **全域物件（Global Objects）**
  - [ ] 理解 `global`、`globalThis` 與瀏覽器 `window` 的差異，以及檔案頂層 `var` 不會掛到 `global`
  - [ ] 會使用 `process.version`、`process.platform`、`process.env`、`process.argv` 與 `process.exitCode`
  - [ ] 能區分 `__dirname` 與 `process.cwd()`，且知道 `__dirname` 在 ESM 中需改用 `import.meta.dirname`

## 模組與 npm

- [ ] **CommonJS（CJS）**
  - [ ] 能使用 `require()`、`module.exports` 與 `exports` 拆分與引用多個檔案
  - [ ] 理解模組封裝與快取機制，並知道為何不要直接對 `exports` 重新賦值
- [ ] **ES Modules（ESM）**
  - [ ] 會在 `package.json` 設定 `"type": "module"`（並了解 `.mjs` / `.cjs` 的用途）
  - [ ] 熟練具名匯出（`export`）、預設匯出（`export default`）、`as` 別名與命名空間匯入
  - [ ] 記住 ESM 的關鍵規則（本地需寫副檔名、`import.meta.dirname`、JSON 的 `with { type: 'json' }`）
  - [ ] 清楚 CJS 與 ESM 的差異以及兩者如何互通（default import、動態 `import()`、同步 `require(esm)` 限制）
- [ ] **模組解析機制**
  - [ ] 能區分核心內建模組（並養成加 `node:` 前綴的習慣）、本地檔案模組（`./`、`../`）與第三方套件（`node_modules`）
  - [ ] 理解 `node_modules` 向上逐層搜尋規則，以及 `package.json` 中 `exports` 與 `main` 的角色
- [ ] **npm（Node Package Manager）**
  - [ ] 會用 `npm init -y` 初始化專案，並能讀懂 `package.json` 常見欄位
  - [ ] 理解 `package-lock.json` 的鎖定作用、不提交 `node_modules/` 到 Git，以及 `npm install` 與 `npm ci` 的差別
  - [ ] 能正確區分並安裝 `dependencies` 與 `devDependencies`
  - [ ] 看懂 SemVer（`MAJOR.MINOR.PATCH`）以及 `^`、`~`（包含 `0.x.y` 特例）的更新範圍
  - [ ] 會使用 `npm scripts` 定義啟動、開發（`node --watch`）、測試與打包指令，並了解 `npx` 的本地與臨時執行用途

## 非同步與事件迴圈

- [ ] **同步（Synchronous）vs 非同步（Asynchronous）**
  - [ ] 能說明同步／非同步與阻塞（Blocking）／非阻塞（Non-blocking）的差異
  - [ ] 能比較 `fs.readFileSync()` 與 `fs.readFile()` 的執行順序與適用時機
- [ ] **回呼函式（Callbacks）與錯誤優先慣例**
  - [ ] 熟悉 Error-first Callback `(err, data) => {}` 慣例與 `if (err) return` 早退寫法
  - [ ] 理解「回呼地獄（Callback Hell）」的成因與維護痛點
  - [ ] 知道外層 `try...catch` 接不住 Callback 錯誤，並認識 `util.promisify()`
- [ ] **Promise 物件**
  - [ ] 熟記 `Pending`、`Fulfilled`、`Rejected` 三種狀態與「狀態不可逆」原則
  - [ ] 會使用 `.then()`、`.catch()`、`.finally()` 串接流程並統一處理錯誤
  - [ ] 區分 `Promise.all()`、`Promise.race()`（以及 `Promise.allSettled()`、`Promise.any()`）的使用時機
- [ ] **Async / Await**
  - [ ] 能使用 `async`/`await` 與 `try...catch` 撰寫易讀的非同步程式
  - [ ] 分辨序列 `await` 與 `Promise.all` 平行執行的差異
  - [ ] 知道忘記 `await`、`forEach(async ...)` 與 CJS/ESM Top-level `await` 的限制
- [ ] **事件迴圈（Event Loop）深度解析**
  - [ ] 認識 Event Loop 六個階段（特別是 **Timers**、**Poll**、**Check**）
  - [ ] 能區分 **Microtasks**（`process.nextTick`、`Promise.then`）與 **Macrotasks**（`setTimeout`、`setImmediate`）的優先順序
  - [ ] 能解釋為何在 I/O 回呼內 `setImmediate` 必定早於 `setTimeout(..., 0)`
  - [ ] 知道為何要避免遞迴呼叫 `process.nextTick()`（避免餓死 Event Loop）

## 核心內建模組

- [ ] **路徑與作業系統**
  - [ ] 能使用 `node:path` 處理跨平台路徑，並清楚說明 `path.join()` 與 `path.resolve()` 的差異
  - [ ] 知道如何使用 `__dirname`（CJS）與 `import.meta.dirname`（ESM）建立可靠的檔案路徑
  - [ ] 能使用 `node:os` 取得 CPU 核心數（含 `availableParallelism()`）、記憶體、平台與暫存目錄資訊
- [ ] **事件驅動架構（`EventEmitter`）**
  - [ ] 理解觀察者／發布-訂閱模式，並知道哪些核心模組繼承自 `EventEmitter`
  - [ ] 熟練使用 `.on()`、`.emit()`、`.once()` 與 `.off()`，並知道 `emit()` 為同步執行
  - [ ] 知道必須監聽 `'error'` 事件，並避免監聽器記憶體洩漏
- [ ] **檔案系統（File System - `fs`）**
  - [ ] 能完成檔案與資料夾的讀、寫、附加、複製、刪除、重新命名與狀態檢視（`stat`）
  - [ ] 能比較 Sync、Callback 與 `node:fs/promises` 三套 API 的適用時機
  - [ ] 了解為何優先直接操作並捕捉 `ENOENT`，而非先檢查 `existsSync()`
- [ ] **Buffer 與二進位資料**
  - [ ] 理解 `Buffer` 的角色、UTF-8 多位元組概念與 `.length` vs `Buffer.byteLength()` 差異
  - [ ] 會使用 `Buffer.from()`、`Buffer.alloc()`，並了解 `Buffer.allocUnsafe()` 的資安風險
  - [ ] 能進行 UTF-8、Hex、Base64 轉換、合併（`Buffer.concat`）與認識 Magic Bytes 概念
- [ ] **Streams（串流機制）**
  - [ ] 能說明為何大檔案不應一次讀入記憶體（Chunk 與 `highWaterMark`）
  - [ ] 認識 `Readable`、`Writable`、`Duplex`、`Transform` 四種串流及背壓（Backpressure）觀念
  - [ ] 會使用 `pipeline()`（`node:stream/promises`）安全串接串流，並知道它相較 `.pipe()` 的優勢

## HTTP 與 Web 框架

- [ ] **HTTP 協定基礎**
  - [ ] 能說明 HTTP 無狀態特性，以及 Request / Response 報文的四個區塊（起始行、Headers、空行、Body）
  - [ ] 熟練 `GET`、`POST`、`PUT`、`PATCH`、`DELETE` 的語意，並理解 Safe 與 Idempotent（冪等性）
  - [ ] 記住常用狀態碼（`200`、`201`、`204`、`400`、`401`、`403`、`404`、`500`），能清楚區分 `401` 與 `403`
  - [ ] 理解 `Content-Type`、`Accept`、`Authorization`、`Content-Length`、`Host` 等常見 Headers（含 Node.js 轉小寫規則）
- [ ] **使用 `node:http` 建立原生伺服器**
  - [ ] 理解 `http.createServer()`、`IncomingMessage`（Readable Stream）與 `ServerResponse`（Writable Stream）
  - [ ] 會監聽 Port、處理 `EADDRINUSE` 並設定正確 `Content-Type`（含 `charset=utf-8`）回傳 HTML 或 JSON
  - [ ] 會用標準 `new URL(req.url || '/', 'http://localhost')` 解析路徑與 Query String（`pathname`、`searchParams`）
  - [ ] 能安全以 `Buffer.concat` + `for await...of`（或事件監聽）接收 Request Body 並加上大小上限與 JSON 錯誤處理
- [ ] **Express.js 與現代輕量框架**
  - [ ] 能說明實務上為何需要框架，並了解 Express 5、Fastify、Hono 各自的特點與適用場景
  - [ ] 熟練 Express 5 路由設計、`express.Router()` 拆分、靜態與動態路由順序，以及接收 `req.params`、`req.query`、`req.body`
  - [ ] 理解 Middleware 洋蔥模型、`next()` 與 `res.on('finish')` 日誌計時寫法（以及與 Koa / Hono `await next()` 的差異）
  - [ ] 能正確撰寫 404 Handler 與 4 參數 `(err, req, res, next)` 全域錯誤處理中介軟體

## 資料庫串接

- [ ] **關聯式資料庫（SQL — 如 PostgreSQL / MySQL）**
  - [ ] 理解資料表、列、欄、Schema、主鍵（PK）、外鍵（FK）與常見約束條件
  - [ ] 能分辨一對一（1:1）、一對多（1:N）與多對多（M:N，中介表）的外鍵放置方式
  - [ ] 熟悉 `INSERT`、`SELECT`、`UPDATE`、`DELETE` 與 `INNER JOIN` / `LEFT JOIN`，並知道金額應使用 `NUMERIC`/`DECIMAL`
  - [ ] 能透過 `pg` 或 `mysql2/promise` 執行參數化 CRUD 與 `BEGIN` / `COMMIT` / `ROLLBACK` 交易
- [ ] **非關聯式資料庫（NoSQL — 如 MongoDB）**
  - [ ] 理解 Database、Collection、Document 與 SQL 術語的對應關係
  - [ ] 能根據查詢模式與資料增長特性選擇**嵌入式**或**參考式**建模
  - [ ] 會使用 **Mongoose** 定義 Schema（含驗證、`timestamps`、`ref`）並完成 CRUD 與 `.populate()`
- [ ] **連線池（Connection Pooling）**
  - [ ] 能清楚說明為何不該每次請求重新開關資料庫連線
  - [ ] 知道如何共用單一 `Pool`、設定合理的連線上限與逾時、監聽錯誤並在關機時優雅關閉
  - [ ] 牢記手動 `pool.connect()` 必須搭配 `try...finally { client.release(); }` 避免連線洩漏
- [ ] **ORM 與 Query Builder**
  - [ ] 能說明 SQL Injection（與 NoSQL Injection）原理，知道資料值用參數化、動態識別符用白名單
  - [ ] 認識 **Knex.js**、**Drizzle ORM** 與 **Prisma ORM** 的定位差異與安全注意事項（避開未綁定的 Raw SQL 與 N+1 問題）
  - [ ] 理解 Schema Migration 版控的重要性

## 驗證與資安

- [ ] **密碼安全處理**
  - [ ] 知道為何不能明文、編碼、可逆加密或用 `MD5`/`SHA-256` 存密碼
  - [ ] 理解加鹽（Salting）、慢速／記憶體困難雜湊與常數時間比較（`timingSafeEqual`）的原理
  - [ ] 能使用 `bcrypt`（知道 cost factor 與 72 bytes 上限）或 `argon2`（知道 `argon2id` 的 `memoryCost`/`timeCost`/`parallelism`）雜湊與驗證密碼
- [ ] **身分驗證機制（Authentication）**
  - [ ] 能畫出並說明 **Session + Cookie**（伺服器端有狀態）的登入、查詢與登出流程，並熟記 `HttpOnly`、`Secure`、`SameSite` 屬性
  - [ ] 能拆解 **JWT** 的 `Header.Payload.Signature` 三段結構，知道「簽章 ≠ 加密」，會使用 `jsonwebtoken`（搭配 `algorithms` 白名單與 `expiresIn`）簽發與驗證
  - [ ] 理解 **Access Token（短效）+ Refresh Token（長效＋雜湊存 DB＋輪替）** 的雙令牌撤銷機制
  - [ ] 能比較 Session + Cookie 與 JWT 的優缺點與適用場景
- [ ] **權限控制（Authorization）**
  - [ ] 清楚區分驗證（`401`）與授權（`403`），以及 RBAC 角色控制與資源擁有權檢查（防 IDOR）
  - [ ] 能在 Express 中撰寫 `authenticate` 與 `authorize(...roles)` Middleware，並記得防範前端隱藏按鈕與 Mass Assignment 誤區
- [ ] **常見 Web 安全防護與 `.env` 管理**
  - [ ] 理解 Origin 定義、CORS 預檢請求，以及「CORS 擋不住非瀏覽器工具」的原則
  - [ ] 會用 `express-rate-limit` 為一般 API 與登入端點分別設定限流（並記得 `trust proxy`）
  - [ ] 能說明 **CSRF** 與 **XSS** 的攻擊原理與多層防禦手段（`SameSite`、Anti-CSRF Token、輸出跳脫、HTML 淨化、`HttpOnly`、`helmet` CSP）
  - [ ] 會使用 `.env` + `.env.example` + `.gitignore`、Node.js 原生 `--env-file`（或 `dotenv`）與啟動 Fail-Fast 驗證管理敏感金鑰

## 效能擴展與架構

- [ ] **多核心擴展（克服單執行緒限制）**
  - [ ] 能說明行程（Process）、執行緒（Worker Thread）與 libuv Thread Pool 的差異
  - [ ] **`child_process`**：能區分 `spawn`、`exec`、`execFile`、`fork` 的適用時機，並知道如何避免 Command Injection
  - [ ] **`worker_threads`**：會使用 `Worker`、`isMainThread`、`parentPort`、`workerData` 將 CPU 密集運算卸載出 Event Loop，並理解 Transferable Objects 與 Worker Pool 的必要性
  - [ ] **`cluster` 模組**：能用 `cluster.isPrimary` 與 `os.availableParallelism()` 建立多核心共享 Port 服務，理解行程記憶體隔離與無狀態設計（Redis），並了解排程策略差異
- [ ] **專案分層架構**
  - [ ] 能清楚說明 **Routes → Controllers → Services → Models** 各層的職責與 `req`/`res` 的邊界
  - [ ] 認識 Layer-based 與 Feature-based 目錄結構，以及拆分 `app.js` 與 `server.js` 的好處
  - [ ] 能辨識並避開「胖 Controller」、「把 `req`/`res` 傳進 Service」、「跨層呼叫」與「過度設計」
- [ ] **錯誤處理策略**
  - [ ] 能區分「**可預期的操作錯誤**（Operational Errors）」與「**程式 Bug**（Programmer Errors）」
  - [ ] 會設計自訂錯誤類別（`AppError`）並透過 `Error.cause` 保留原始脈絡
  - [ ] 能建立集中式錯誤處理機制，正確依環境隱藏堆疊追蹤與敏感資訊
  - [ ] 理解 `uncaughtException`、`unhandledRejection` 與 `uncaughtExceptionMonitor` 的正確用法，並能實作含逾時保護的 Graceful Shutdown

## 測試與部署

- [ ] **除錯技巧（Debugging）**
  - [ ] 能說明 `console.log` 除錯的侷限，並熟悉 VS Code Breakpoint（含條件中斷點、Logpoint）與單步控制（`F5` / `F10` / `F11` / `Shift+F11`）
  - [ ] 會使用 JavaScript Debug Terminal 或 `.vscode/launch.json` 進行除錯
  - [ ] 認識 `--inspect` / `--inspect-brk` 與 Chrome DevTools（`chrome://inspect`），並謹記**不可對外網開放 `0.0.0.0:9229`**
- [ ] **自動化測試**
  - [ ] 理解測試金字塔與 AAA 測試結構（Arrange / Act / Assert）
  - [ ] 能使用 Node.js 內建 **`node:test`**、`node:assert/strict` 與 `mock.fn()` 撰寫單元測試並檢視覆蓋率（`--experimental-test-coverage`）
  - [ ] 了解 `node:test`、Vitest 與 Jest 的選型差異
  - [ ] 理解為何要分離 `app.js` 與 `server.js`，能搭配 **Supertest**（或原生 `listen(0)` + `fetch`）撰寫 API 整合測試
- [ ] **日誌紀錄（Logging）**
  - [ ] 理解結構化 JSON 日誌與等級過濾（`trace` / `debug` / `info` / `warn` / `error` / `fatal`）
  - [ ] 認識 **Pino**（含 `redact` 敏感欄位遮罩、`child` logger、`pino-pretty` 僅供開發）與 **Winston**（`format.combine` 與 `transports`）
  - [ ] 知道容器環境應將 JSON 日誌輸出至 `stdout`/`stderr`，且絕不可記錄密碼、Token 等機密資料
- [ ] **上線部署與行程管理**
  - [ ] 掌握正式環境基本檢核（`NODE_ENV=production`、`npm ci --omit=dev`、環境變數機密管理、`/health`、HTTPS）與 **Graceful Shutdown（`SIGTERM` / `SIGINT`）**
  - [ ] 了解 **PM2** 常用指令、`ecosystem.config.cjs`、Cluster 負載平衡、零停機 `pm2 reload` 與無狀態設計要求
  - [ ] 能撰寫安全且具快取效益的 **`Dockerfile`**（固定 LTS `slim` 映像檔、先切換非 `root` 使用者 `USER node` 再裝依賴、`docker run --init` / `tini` 處理 PID 1、`CMD ["node", "server.js"]`）與 **`.dockerignore`**
  - [ ] 知道為何在 Docker / K8s 內通常不需再套一層 PM2，並認識 PaaS、容器無伺服器與 VPS 三種雲端部署路線
