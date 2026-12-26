# 常見錯誤速查

依主題整理的常見錯誤、原因與解法。

## 執行環境與架構

| 錯誤現象 / 訊息 | 常見原因 | 解決方式 |
| :--- | :--- | :--- |
| `ReferenceError: window is not defined` 或 `document is not defined` | 把只能在瀏覽器跑的程式碼（或套件）直接拿到 Node.js 執行 | 確認目標程式是否適用後端；跨環境存取全域物件改用 `globalThis` |
| `ReferenceError: __dirname is not defined` | 在 ES Modules（`.mjs` 或 `"type": "module"`）中使用了 CommonJS 專屬變數 | Node.js v20.11+ / v24+ 改用 `import.meta.dirname` 與 `import.meta.filename` |
| `nvm` 指令找不到，或 `nvm use` 切換失敗 | 未重開終端機、Windows 未移除舊版 Node.js 或缺少權限 | 重開終端機確認 `PATH`；Windows 確認已移除獨立安裝版並視需要以系統管理員執行 |
| `process.argv[0]` 讀出來不是自己傳的參數 | 忘記 `[0]` 是 node 執行檔路徑、`[1]` 是腳本路徑 | 使用 `process.argv[2]` 或 `process.argv.slice(2)` |
| `process.argv` 加法變成字串串接（如 `'10' + 5 === '105'`） | 命令列參數型別永遠是字串 | 先用 `Number(val)` 或 `parseInt(val, 10)` 轉成數值並檢查 `Number.isNaN()` |
| `if (process.env.DEBUG)` 在設成 `false` 時仍然執行 | 環境變數永遠是字串，`'false'` 屬於非空字串（truthy） | 明確比較字串：`process.env.DEBUG === 'true'` |
| 整台 Node.js 伺服器卡死、所有請求一起變慢 | 主執行緒執行了同步 `Sync` 大檔 I/O 或重度 CPU 迴圈 | 改用非同步 I/O API；重度 CPU 運算改交給 `worker_threads` 或獨立服務 |

## 模組與 npm

| 錯誤訊息／問題 | 常見原因 | 解決方式 |
| :--- | :--- | :--- |
| `SyntaxError: Cannot use import statement outside a module` | 在 CJS 環境下使用了 `import`（且檔案無法被判定為 ESM） | 在 `package.json` 加上 `"type": "module"`，或將副檔名改為 `.mjs` |
| `ReferenceError: require is not defined in ES module scope` | 在 `"type": "module"` 或 `.mjs` 檔案裡呼叫了 `require()` | 改用 `import` 語法；若該檔必須是 CJS，改副檔名為 `.cjs` |
| `ReferenceError: __dirname is not defined in ES module scope` | ESM 中沒有 CJS 的 `__dirname` / `__filename` 封裝變數 | 改用 `import.meta.dirname` / `import.meta.filename`（Node.js 20.11+ 導入，22 / 24 / 26 均已支援），或 `fileURLToPath(import.meta.url)` |
| `ERR_MODULE_NOT_FOUND: Cannot find module ...` | ESM 本地匯入漏寫副檔名（如 `'./math'`），或檔名、路徑拼錯 | 補上完整副檔名（`'./math.js'`）並確認路徑與大小寫 |
| `ERR_UNSUPPORTED_DIR_IMPORT` | ESM 匯入資料夾時漏寫 `/index.js`（如 `'./utils'`） | 寫出完整檔案路徑（`'./utils/index.js'`） |
| `ERR_IMPORT_ATTRIBUTE_MISSING` | ESM 匯入 `.json` 忘記加上 import attribute | 改寫為 `import pkg from './package.json' with { type: 'json' }` |
| `TypeError: xxx is not a function`（CJS） | 誤寫 `exports = ...` 切斷了與 `module.exports` 的連結 | 改寫為 `module.exports = ...` 或 `exports.xxx = ...` |
| `ERR_REQUIRE_ASYNC_MODULE` | 用同步 `require()` 載入含有 Top-level `await` 的 ESM | 改用非同步的動態 `await import(...)`，或將專案轉為 ESM |
| `ERR_PACKAGE_PATH_NOT_EXPORTED` | 嘗試匯入第三方套件內部未在 `exports` 欄位開放的子路徑 | 改用套件官方文件列出的公開匯入路徑 |
| `MODULE_NOT_FOUND`（第三方套件） | 還沒 `npm install`、套件拼錯，或終端機位於錯誤資料夾 | 確認 `package.json` 與目前目錄，重新執行 `npm install` |

## 非同步與事件迴圈

| 錯誤／陷阱 | 常見原因 | 解決方式 |
| :--- | :--- | :--- |
| 伺服器在高流量下整個卡死 | 在 Request Handler 中使用 `fs.readFileSync()` 或重度 CPU 迴圈 | I/O 一律使用非同步 API（`fs/promises`）；重度運算移至 `worker_threads` |
| `try...catch` 接不到非同步錯誤 | 用外層 `try...catch` 包住 Callback 式 API 或沒寫 `await` | Callback 內檢查 `err`；或改用 `async`/`await` + `try...catch` |
| 出錯後程式仍繼續執行並報 `TypeError` | Error-first Callback 裡處理完 `if (err)` 忘記 `return` | 寫成 `if (err) { ...; return; }` 提早返回 |
| Promise `.then()` 收到 `undefined` | 上一個 `.then()` 區塊內忘了寫 `return` | 確保每個需要傳值或接續非同步的 `.then()` 都有 `return` |
| 印出 `Promise { <pending> }` | 呼叫 `async` 函式時忘記加上 `await` | 加上 `await`（或接上 `.then()`）取出結果 |
| `Promise.all` 其中一個失敗導致全部掛掉 | `Promise.all` 採 Fail-fast 策略 | 若需容忍部分失敗並取得所有結果，改用 `Promise.allSettled()` |
| 多個獨立請求跑得特別慢 | 用多個連續 `await` 排隊等待 | 改用 `await Promise.all([p1, p2, ...])` 平行發出 |
| `array.forEach(async ...)` 還沒做完就繼續往下 | `forEach` 會忽略 Callback 回傳的 Promise | 依序用 `for...of` + `await`；平行用 `await Promise.all(arr.map(async ...))` |
| `SyntaxError: await is only valid in async functions` | 在明確為 CommonJS 的檔案（`.cjs` 或 `"type": "commonjs"`）最外層，或在非 `async` 函式裡直接寫 `await` | 包進 `async function main() { ... } main();`，或改用 ESM 模組 |
| 遞迴呼叫 `process.nextTick()` 導致 I/O 永遠不動 | `nextTick` 佇列優先於 Event Loop，無限插隊會餓死 I/O | 改用 `setImmediate()` 讓其他 I/O 階段得以推進 |

## 核心內建模組

| 錯誤／陷阱 | 常見原因 | 解決方式 |
| :--- | :--- | :--- |
| Windows 上路徑出錯或出現 `\\` 混用 `/` | 用字串 `'/'` 手動拼接路徑 | 改用 `path.join()`、`path.resolve()`；組網址改用 `new URL()` |
| 從不同資料夾執行腳本就報 `ENOENT` | 使用相對路徑 `'./config.json'`（基準是 `process.cwd()`） | 改用 `path.join(__dirname, 'config.json')`（ESM 用 `import.meta.dirname`） |
| `path.resolve(__dirname, '/a/b')` 丟掉 `__dirname` | 第二段開頭有 `/`，被 `resolve` 視為根目錄重設 | 拼接子路徑改用 `path.join()`，並移除多餘的開頭 `/` |
| `EventEmitter` 觸發 `'error'` 導致整個程式當機 | 沒有註冊 `.on('error', ...)` 監聽器 | 對任何會發出錯誤的 `EventEmitter` 都先註冊 `'error'` 處理函式 |
| `MaxListenersExceededWarning` 警告 | 在迴圈或每次請求中重複 `.on()` 卻未移除 | 改用 `.once()`，或在結束時用同一個函式參考呼叫 `.off()` |
| `fs.readFile` 回傳 `<Buffer ...>` | 讀取純文字時忘記指定 `'utf8'` 編碼 | 寫成 `fs.readFile(path, 'utf8')`（二進位檔如圖片才省略） |
| `fs.writeFile` 報 `ENOENT` | 目標檔案的父層資料夾尚未建立 | 寫入前先 `await fs.mkdir(path.dirname(file), { recursive: true })` |
| HTTP 回傳中文時文字被截斷 | 用 `'你好'.length`（字元數）當 `Content-Length` | 改用 `Buffer.byteLength(body, 'utf8')` |
| 修改 `Buffer.subarray()` 卻改到原 `Buffer` | `subarray()` 與原 `Buffer` 共用同一塊底層記憶體 | 若需要獨立複本，使用 `Buffer.from(buf.subarray(start, end))` |
| 讀寫大檔案時記憶體暴漲或 OOM 當機 | 用 `fs.readFile()` 一次把整份檔案讀進記憶體 | 改用 `createReadStream()` / `createWriteStream()` 搭配 `pipeline()` |
| 串流使用 `.pipe()` 發生錯誤或資源洩漏 | `.pipe()` 不會轉發錯誤，也不會自動關閉其他串流 | 改用 `node:stream/promises` 的 **`pipeline()`** |
| 自訂串流解析中文出現替代字元（`U+FFFD`）亂碼 | 直接對每個 chunk 呼叫 `chunk.toString('utf8')` 切斷多位元組字元 | 設定 `{ encoding: 'utf8' }`，或在 `Transform` 中使用 `StringDecoder` |

## HTTP 與 Web 框架

| 錯誤訊息／問題 | 常見原因 | 解決方式 |
| :--- | :--- | :--- |
| `Error: listen EADDRINUSE: address already in use :::3000` | Port `3000` 已經有另一個伺服器或殘留 Node.js 行程在佔用 | 關閉舊行程，或換一個 Port（例如 `PORT=3001`）啟動 |
| `ERR_HTTP_HEADERS_SENT` | 送出回應（`res.end()` / `res.json()`）後，程式又試圖修改 Header 或再次送出回應 | 檢查是否少了 `return;` 提早結束函式，或確認 `res.headersSent` |
| 瀏覽器一直轉圈圈（Pending / Timeout） | 原生 `http` 忘記呼叫 `res.end()`，或 Express Middleware 忘記呼叫 `next()` / 回應 | 確保每條執行分支最後都有呼叫回應方法或 `next()` |
| 中文回傳變亂碼 | `Content-Type` 漏寫 `charset=utf-8` | 設定為 `text/html; charset=utf-8` 或 `text/plain; charset=utf-8` |
| 接收中文 Request Body 偶爾變亂碼（U+FFFD 替代字元） | 用 `body += chunk` 直接把每個 `Buffer` 片段轉字串，切斷了多位元組 UTF-8 字元 | 改用陣列收集 `Buffer`，結束時再 `Buffer.concat(chunks).toString('utf8')` |
| `req.headers['Content-Type']` 永遠是 `undefined` | Node.js 會把所有 `req.headers` key 自動轉成小寫 | 改讀 `req.headers['content-type']` |
| Express `req.body` 是 `undefined` | 未掛載 Body 解析中介軟體，或客戶端沒帶 `Content-Type: application/json` | 在路由前加上 `app.use(express.json())`，並確認請求標頭 |
| Express 5 啟動報 `TypeError: Missing parameter name at index ...` | 沿用了 Express 4 的匿名萬用路由 `*`（如 `app.all('*', ...)`） | 改用 Express 5 具名語法 `app.all('/{*splat}', ...)`，或 404 直接用 `app.use((req, res) => ...)` |
| Express 錯誤處理中介軟體沒有被觸發 | 只寫了 3 個參數 `(err, req, res)`，或註冊位置放在路由**前面** | 寫滿 4 個參數 `(err, req, res, next)` 並放在所有路由與 404 之後 |
| Windows PowerShell 打 `curl -X POST` 語法錯誤 | PowerShell 5.1 中 `curl` 是 `Invoke-WebRequest` 的別名 | 查詢用 `curl.exe`；傳送含中文的 JSON 用 `Invoke-RestMethod`、Node.js `fetch()` 或 Postman |

## 資料庫串接

| 錯誤現象／訊息 | 常見原因 | 解決方式 |
| :--- | :--- | :--- |
| 伺服器重啟後所有新增的資料都不見 | 資料只存在 JS 陣列／變數（RAM）中 | 改為持久化寫入 PostgreSQL / MySQL / MongoDB |
| `ECONNREFUSED` 或本機連 MongoDB 逾時 | 資料庫服務未啟動、Port 錯，或 `localhost` 解析成 IPv6（`::1`） | 確認資料庫已啟動；連線字串本機端改用 `127.0.0.1` |
| `too many clients already` / `Too many connections` | 每次請求都開新連線／`new Pool()`，或忘記 `client.release()` 造成洩漏 | 全專案共用單一 `Pool`、單一查詢用 `pool.query()`、`connect()` 必配 `finally { client.release(); }` |
| 請求突然無限卡住沒回應 | 連線池已滿且全被洩漏佔用，或 `connectionTimeoutMillis` 預設為 `0` | 檢查是否有遺漏 `release()`；設定合理的連線逾時時間 |
| `UPDATE` / `DELETE` 把整張表改掉或清空 | 忘記寫 `WHERE` 條件 | 執行前先用 `SELECT` 確認條件；正式環境做好定期備份 |
| 交易失敗但前面步驟的資料還是被改了 | 在 `pool.query()` 分散執行（不同連線），或漏寫 `ROLLBACK` | 用 `pool.connect()` 取單一連線包裹 `BEGIN` / `COMMIT` / `ROLLBACK` |
| 金額計算出現 `0.30000000000000004` | 資料表金額欄位誤用 `FLOAT` / `DOUBLE` | 改用 `NUMERIC(10, 2)` / `DECIMAL(10, 2)`（或以「最小幣值整數」如分儲存） |
| `ORDER BY $1` 排序沒有生效 | SQL 佔位符只能用於「資料值」，不能用於欄位名稱或 `ASC`/`DESC` | 改用白名單（Allowlist）驗證後再對應成固定欄位字串 |
| Mongoose `findByIdAndUpdate` 回傳舊資料／跳過驗證 | 預設回傳更新前文件且不自動跑 Schema 驗證器 | 加上 `{ returnDocument: 'after', runValidators: true }`（Mongoose 9+） |
| Prisma v7 報錯 `url` 不被允許或要求 `adapter` | 照抄舊版 v5/v6 教學把 `url` 放進 `schema.prisma` | `url` 移至 `prisma.config.ts`，並在 `new PrismaClient({ adapter })` 傳入 Driver Adapter |
| 列表頁 API 隨著資料變多越來越慢 | 在 `for` 迴圈內逐筆查關聯資料（**N+1 查詢**） | 改用 SQL `JOIN` / `IN` 查詢，或 ORM 的 `include` / 預先載入 |
| 帳號密碼不小心被推送到公開 Git 倉庫 | 連線字串直接寫死在程式碼中 | 改讀 `process.env.DATABASE_URL`，並把 `.env` 加入 `.gitignore` |

## 驗證與資安

| 問題現象／錯誤寫法 | 背後風險或原因 | 正確解決方式 |
| :--- | :--- | :--- |
| 用 `SHA-256` / `MD5` 雜湊密碼 | 運算過快且無鹽，資料庫外洩後極易被 GPU 與彩虹表破解 | 改用 `argon2id`（首選）、`scrypt` 或 `bcrypt` |
| 用 `bcrypt.hashSync()` 處理登入 | 慢速雜湊會卡死 Node.js 單一主執行緒（Event Loop） | 一律改用非同步 `await bcrypt.hash()` / `argon2.hash()` |
| 在 `bcrypt` 允許超長密碼而不注意長度 | `bcrypt` 會在 72 bytes（僅 24 個中文字）處靜默截斷 | 改用無此限制的 `argon2id` |
| 把敏感資訊放進 JWT Payload | JWT 只是 Base64URL 編碼，**沒有加密** | Payload 僅放 `sub`、`role` 等非機密識別欄位 |
| `jwt.verify(token, secret)` 未指定 `algorithms` | 缺乏演算法白名單可能遭受 Algorithm Confusion 攻擊 | 明確傳入 `{ algorithms: ['HS256'] }`（或實際採用的演算法） |
| 正式環境使用 `express-session` 預設 `MemoryStore` | 記憶體持續增長（Memory Leak），且多行程無法共享 Session | 正式環境改用 Redis（如 `connect-redis`）或資料庫 Store |
| 正式環境 `secure: true` Cookie 突然收不到 | 部署在 Nginx / Cloudflare 等 HTTPS 代理後方，Express 以為是 HTTP | 加上 `app.set('trust proxy', 1)` |
| `express-rate-limit` 一鎖就把所有使用者一起鎖住 | 未設定 `trust proxy`，所有人共用代理伺服器的同一個 IP | 依代理層數正確設定 `app.set('trust proxy', 1)` |
| 設定 `cors({ origin: '*', credentials: true })` | 瀏覽器規格禁止通配符搭配憑證，請求會被直接阻擋 | 改用明確的 Origin 白名單陣列／`Set` |
| 誤以為 CORS 可以擋掉 Postman / 爬蟲攻擊 | CORS 只由瀏覽器強制執行，非瀏覽器工具會直接忽略 | 用身分驗證（AuthN）、授權（AuthZ）與 Rate Limiting 保護 API |
| 不小心把 `.env` 提交到 Git 後只做 `git rm` | 舊的 Commit 歷史紀錄裡仍然完整保留明文金鑰 | **立即輪換（Rotate）所有已外洩的金鑰與密碼**，並確認 `.gitignore` |
| 更新資料直接 `User.update(req.body)` | **Mass Assignment 漏洞**：攻擊者可偷塞 `role: 'admin'` | 使用白名單（或 `zod`）明確挑出允許更新的欄位 |

## 效能擴展與架構

| 錯誤／問題 | 常見原因 | 解決方式 |
| :--- | :--- | :--- |
| `exec()` 遭到 Command Injection 攻擊 | 把未經檢查的使用者輸入直接拼進 Shell 指令字串 | 改用 `execFile()` 或 `spawn()` 搭配參數陣列（`shell: false`），並對輸入做嚴格白名單驗證 |
| `ERR_CHILD_PROCESS_STDIO_MAXBUFFER` | `exec()` / `execFile()` 輸出超過 `maxBuffer`（預設 1 MB） | 改用串流式的 `spawn()` 逐塊讀取 `stdout` |
| `spawn('npm', ...)` 在 Windows 報 `ENOENT`，改成 `'npm.cmd'` 又報 `EINVAL` | Windows 下 `.cmd`/`.bat` 不是原生 `.exe`，未經 Shell 無法直接啟動 | 執行檔請直接呼叫 `.exe`（如 `process.execPath`）；非不得已須經過 Shell 時務必先嚴格驗證所有參數 |
| 在每個請求裡 `new Worker()` 反而更慢、記憶體飆升 | 反覆啟動與銷毀 V8 執行緒成本極高 | 改用 **Worker Pool**（如 `piscina`）重用固定數量的 Worker 執行緒 |
| 使用 `cluster` 後使用者登入狀態隨機遺失 | Session 或快取存在各自 Worker 的記憶體裡，行程彼此隔離 | 採**無狀態設計**，將 Session、快取與計數器移至 **Redis** 或資料庫 |
| 編輯器或文件標示 `cluster.isMaster` 已棄用 | 舊版 API 名稱已由 `isPrimary` 取代 | 改用 `cluster.isPrimary` 並用 `os.availableParallelism()` 取得核心數 |
| `Service` 層難以單元測試 | 把 `req`、`res` 物件直接傳進 Service | Service 只接收與回傳純 JavaScript 資料物件 |
| Express 4 裡 `async` 路由拋錯後請求一直掛住 | Express 4 不會自動捕捉 `async` 函式的 Rejected Promise | 用 `try...catch` 呼叫 `next(err)`、`asyncHandler` 包裝，或升級至 Express 5 |
| API 把整串 `stack` 或 SQL 錯誤洩漏給用戶端 | 沒有集中式錯誤處理器或沒區分 `NODE_ENV` | 統一由 Error Handler 依 `isOperational` 與 `isProd` 過濾，正式環境只回安全訊息 |
| 監聽 `uncaughtException` 後繼續跑卻導致狀態毀損 | 把全域例外事件當成「萬能忽略器」 | 記錄關鍵日誌後執行優雅關閉（`server.close` + `process.exit(1)`），交給 PM2 / Docker / K8s 重啟 |

## 測試與部署

| 錯誤現象 / 問題 | 常見原因 | 解決方式 |
| :--- | :--- | :--- |
| 設了中斷點卻完全沒停下來 | 忘記開 `--inspect` / 沒用 JavaScript Debug Terminal、路徑對不上，或程式已先執行完畢 | 短腳本改用 `--inspect-brk`；VS Code 優先使用 JavaScript Debug Terminal 啟動 |
| 測試跑完卻卡住不結束 | 啟動了真實 HTTP Server、DB 連線或殘留 `setTimeout` 沒關閉 | 分離 `app.js` / `server.js`；在 `after()` 中確實 `server.close()` 與關閉連線 |
| `EADDRINUSE: address already in use` | 測試檔或伺服器重複綁定了同一個固定 Port（如 `3000`） | Supertest 直接傳入未 `listen` 的 `app`；原生測試使用 `server.listen(0)` 動態分配 Port |
| `assert.equal({ a: 1 }, { a: 1 })` 失敗 | `equal` 比較的是物件記憶體位址，而非內容 | 物件與陣列改用 `assert.deepEqual()` |
| 線上環境找不到 Bug 發生原因，或日誌洩漏密碼 | 用 `console.log` 亂印純文字、或直接把 `req.body` / `req.headers` 整包輸出 | 改用 Pino / Winston 輸出結構化 JSON，並設定 `redact` 遮罩敏感鍵名 |
| 在 `"type": "module"` 專案執行 PM2 讀取設定失敗 | `ecosystem.config.js` 被當成 ESM，不認得 `module.exports` | 將設定檔副檔名改為 **`ecosystem.config.cjs`** |
| PM2 修改 `env_production` 後 `reload` 卻沒生效 | PM2 預設會保留既有行程的環境變數快取 | 加上 **`--update-env`** 參數重新載入 |
| PM2 Cluster 模式下使用者「重新整理就登出」 | 把 Session 或狀態存在單一 Node.js 行程的記憶體變數裡 | 改為無狀態設計，Session / 快取統一改存 Redis 或資料庫 |
| Docker 容器每次 `docker stop` 都拖到等待時間結束（官方預設 10 秒）才被強制終止 | 使用 `CMD npm start`、沒監聽 `SIGTERM` 或 `node` 直接當 PID 1 未處理訊號 | 改用 exec 表單 `CMD ["node", "server.js"]`（搭配 `docker run --init` 或 `tini`），並在 `server.js` 處理 `SIGTERM` 執行優雅關閉 |
| 在本機 `docker run` 跑起來，瀏覽器卻連不上 `localhost:3000` | 忘記加 `-p 3000:3000` 對應連接埠，或服務只監聽容器內的 `127.0.0.1` | 確認伺服器監聽 `0.0.0.0`（Node.js `listen(port)` 預設皆可），啟動時加 `-p 3000:3000` |
