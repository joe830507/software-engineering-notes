# 錯誤處理策略

在後端世界，**「程式一定會出錯」**——使用者會傳錯格式、外部 API 會逾時、硬碟會滿、資料庫會短暫斷線，工程師也難免會寫出 Bug。專業的錯誤處理不是到處塞空的 `try...catch` 把錯誤藏起來，而是做到四件事：

> **正確分類 → 完整記錄（給工程師看）→ 安全回應（給使用者看）→ 遇到致命狀態時優雅重啟。**

> 範例以 CommonJS 撰寫，並以 Node.js v24.15.0 實測。專案若設定了 `"type": "module"`，請把範例存成 `.cjs` 執行，或把 `require()` 改寫成 `import`。

## 操作錯誤與程式 Bug

這是 [nodebestpractices](https://github.com/goldbergyoni/nodebestpractices) 最核心的觀念之一——並不是所有 Error 都一樣！

| 比較項目 | 可預期的操作錯誤（Operational Errors） | 程式 Bug（Programmer Errors） |
| :--- | :--- | :--- |
| **本質** | 系統正常運作期間，**預期可能會發生**的執行期狀況 | **程式碼本身寫錯了**，本來不該發生 |
| **常見例子** | 輸入格式錯誤（400）、找不到資料（404）、Token 過期（401）、庫存不足（409）、外部 API 逾時、網路瞬斷 | `TypeError: Cannot read properties of undefined`、語法/邏輯錯誤、把字串當函式呼叫、忘記 `await` 導致錯誤未處理、記憶體洩漏 |
| **可否預知並回復？** | **可以**！回應清楚的錯誤碼或進行有限重試 | **不可信任目前狀態**！程式記憶體可能已經損毀或處於不一致狀態 |
| **是否需要終止行程？** | **不需要**（回報給請求方即可繼續服務） | 發生**未捕捉例外**時應該**記錄後優雅重啟行程** |
| **對外回應內容** | 對應的 HTTP 狀態碼 + 明確且安全的錯誤代碼與訊息 | 正式環境一律回傳 **500** 與籠統訊息（**嚴禁洩漏 Stack Trace、SQL 語句或系統路徑**） |

> **資安警訊**：如果把 `error.stack` 或原始 SQL 錯誤訊息（例如 `ERROR: relation "users" does not exist` 或檔案絕對路徑 `C:\app\secrets\...`）直接回傳給前端，等於免費幫攻擊者畫出你的系統內部架構地圖！

## 集中式錯誤處理

不要在每一支 Controller 裡重複寫 `res.status(500).json(...)`！正確的模式是：**下層只負責「拋出帶有語意的錯誤」，統一由最外層的集中式錯誤處理器決定怎麼記 log、怎麼回 JSON**。

```mermaid
flowchart TB
    E1["Controller（如 JSON 解析失敗）"] --> THROW["統一拋出 AppError（或預期外 Bug）"]
    E2["Service（如庫存不足 / 找不到商品）"] --> THROW
    E3["Model（如 DB 連線逾時 / 唯一鍵衝突）"] --> THROW
    THROW --> CENTER["集中式 Error Handler"]
    CENTER --> LOG["記錄日誌（Operational -> warn；Unexpected -> error + stack）"]
    CENTER --> CHECK{"是否為 isOperational？"}
    CHECK -->|"是（可預期）"| RES_OP["回傳 err.statusCode + code + 友善訊息"]
    CHECK -->|"否（程式 Bug）"| RES_BUG["正式環境回傳 500 + 通用訊息（隱藏 stack）"]
```

### Express 中的寫法

在 Express 中，錯誤處理 Middleware 固定接收 **4 個參數** `(err, req, res, next)`，必須註冊在**所有路由之後**：

```javascript
// Express 集中式錯誤處理 Middleware 範例
app.use((err, req, res, next) => {
  const isProd = process.env.NODE_ENV === 'production';
  const isOperational = err.isOperational === true;

  if (isOperational) {
    console.warn(`[OPERATIONAL] ${err.statusCode} ${err.code}: ${err.message}`);
  } else {
    console.error('[UNEXPECTED]', err);
  }

  if (res.headersSent) {
    return next(err);
  }

  res.status(isOperational ? err.statusCode : 500).json({
    error: {
      code: isOperational ? err.code : 'INTERNAL_ERROR',
      message: isOperational || !isProd ? err.message : '伺服器發生預期外錯誤，請稍後再試',
      ...(isProd ? {} : { stack: err.stack }),
    },
  });
});
```

> **Express 4 vs Express 5 重要差異**：
> - **Express 4**：`async` 路由裡 `throw` 或 Promise reject **不會**自動進到錯誤 Middleware，你必須手動 `try { ... } catch (err) { next(err); }`，或包裝一個 `asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next)`。
> - **Express 5**（與現代框架如 Hono / Fastify）：已**原生支援**自動捕捉 `async` 處理函式拋出的 Rejected Promise，並轉交給集中式錯誤處理器！

### 預期外程式 Bug 在正式環境的實測輸出

把一個未標記 `isOperational` 的 `TypeError` 丟進[四層訂單 API](#/languages/node/scaling/layered-architecture)的 `handleError`（`NODE_ENV=production`）實測結果（Node.js v24.15.0）：

```text
[UNEXPECTED] GET /boom -> TypeError: Cannot read properties of undefined
    at ...（完整堆疊僅記錄於伺服器端日誌）
STATUS 500
BODY {"error":{"code":"INTERNAL_ERROR","message":"伺服器發生預期外錯誤，請稍後再試"}}
```

伺服器端保有完整追查線索，而用戶端只看到安全的標準 JSON 回應！

## `uncaughtException` 與 `unhandledRejection`

即使每一條路由都包了集中式錯誤處理，仍可能有「**漏網之魚**」跑到整個行程的最頂層：

1. **`uncaughtException`**：某段同步程式碼或傳統 Callback 拋出錯誤，但呼叫堆疊裡完全沒有任何 `try...catch` 接住它。
2. **`unhandledRejection`**：某個 Promise 進入 `Rejected` 狀態，卻沒有接上 `.catch()`（也沒有在 `async` 函式裡被 `try...catch` 包住 `await`）。

> **Node.js v15+ 預設行為驗證**：在現代 Node.js 中，只要發生未處理的 `unhandledRejection`，行程預設會直接**印出錯誤並以退出碼 `1` 崩潰結束**。
> ```text
> $ node -e "Promise.reject(new Error('未處理的拒絕'))"
> ... Error: 未處理的拒絕
> Node.js v24.15.0
> ExitCode=1
> ```

### ⚠️ 黃金守則：監聽 `uncaughtException` 不是為了「假裝沒事繼續跑」！

很多初學者會這樣寫：

```javascript
// ❌ 危險的反模式！
process.on('uncaughtException', (err) => {
  console.log('抓到了，沒事繼續跑～', err);
});
```

**絕對不要這樣做！** Node.js 官方文件明確警告：當 `uncaughtException` 被觸發時，應用程式可能正處於**未定義的損壞狀態**（資料庫連線池卡住、檔案描述子洩漏、全域變數寫了一半）。硬撐著繼續服務下一位使用者，往往只會釀成更嚴重的資料錯亂或記憶體爆滿！

### 正確做法：同步記錄 → 優雅關閉（Graceful Shutdown）→ 安全退出重啟

標準的生產環境寫法應該結合 `SIGINT` / `SIGTERM`（例如 Docker / Kubernetes 準備停機重啟時送出的訊號）以及安全退出逾時機制：

```javascript
// src/server.js（含全域錯誤防線與優雅關閉）
const { createApp } = require('./app');

const PORT = Number(process.env.PORT) || 3000;
const server = createApp();

let isShuttingDown = false;

// 關閉期間的回應都加上 Connection: close，請客戶端不要再沿用這條 keep-alive 連線
// （用 prependListener 確保比 createApp 的請求處理函式更早執行）
server.prependListener('request', (req, res) => {
  if (isShuttingDown) res.setHeader('Connection', 'close');
});

function gracefulShutdown(reason, exitCode = 0) {
  if (isShuttingDown) return;
  isShuttingDown = true;

  console.error(`收到關閉訊號（${reason}），開始優雅關閉...`);

  // 若啟動階段尚未開始監聽就發生例外，直接完成其餘清理並退出，避免觸發 ERR_SERVER_NOT_RUNNING
  if (!server.listening) {
    // 實務上在這裡一併關閉已建立的資料庫連線池、Redis 連線等資源
    console.log('伺服器尚未開始監聽，直接結束行程。');
    process.exit(exitCode);
  }

  // 1. 停止接收新連線，讓處理中的既有請求正常跑完
  server.close((closeErr) => {
    if (closeErr) {
      console.error('關閉 HTTP Server 時發生錯誤：', closeErr);
      process.exit(1);
    }
    // 實務上在這裡一併關閉資料庫連線池、Redis 連線等資源
    console.log('已安全關閉所有連線，準備離開。');
    process.exit(exitCode);
  });

  // 2. server.close() 只會關閉「當下」閒置的連線；處理中的請求完成後，連線會再度閒置，
  //    因此定期清掉閒置連線，不必等 keep-alive 逾時
  setInterval(() => server.closeIdleConnections(), 500).unref();

  // 3. 保險絲：如果 8 秒內還有連線關不掉，強制退出，避免行程永遠僵死
  //    （需小於 docker stop 等外部等待時間，例如 10 秒，才來得及自行收尾）
  const forceTimer = setTimeout(() => {
    console.error('優雅關閉逾時（8 秒），強制結束行程。');
    process.exit(1);
  }, 8_000);
  forceTimer.unref(); // 若前面 server.close 提早完成，不讓此計時器阻擋行程結束
}

// 正常部署重啟 / Ctrl+C
process.on('SIGTERM', () => gracefulShutdown('SIGTERM', 0));
process.on('SIGINT', () => gracefulShutdown('SIGINT', 0));

// 未處理的 Promise 拒絕：記錄並觸發退出重啟
process.on('unhandledRejection', (reason) => {
  console.error('[FATAL] unhandledRejection:', reason);
  gracefulShutdown('unhandledRejection', 1);
});

// 未捕捉的同步例外：同步記錄關鍵錯誤後退出，交給 PM2 / Docker / K8s 拉起全新行程
process.on('uncaughtException', (err, origin) => {
  console.error(`[FATAL] uncaughtException (${origin}):`, err);
  gracefulShutdown('uncaughtException', 1);
});

server.listen(PORT, () => {
  console.log(`伺服器運行中：http://localhost:${PORT}`);
});
```

> **補充技巧 1：純觀測用的 `uncaughtExceptionMonitor`**
> 如果你只是想把崩潰錯誤上報到監控系統（如 Sentry 或日誌檔），卻不想自己接管退出流程，可以使用 `process.on('uncaughtExceptionMonitor', (err, origin) => { ... })`——它只負責觀察記錄，**不會**阻止 Node.js 執行原本的崩潰印出與退出行為。
>
> **補充技巧 2：在 `uncaughtException` 裡盡量做同步紀錄**
> 因為行程狀態已經不穩定，若在此處發起耗時的非同步寫入很容易失敗或中斷；核心錯誤應優先同步寫入 `stderr` / 同步日誌輸出，並立即準備交給外部監督工具（PM2、systemd、Docker `restart: unless-stopped` 或 Kubernetes）重新啟動一個乾淨的新行程。

## 三個小習慣

1. **保留原始錯誤脈絡（ES2022 `Error.cause`）**
   包裝底層錯誤成 `AppError` 時，把原始錯誤透過 `{ cause: err }` 傳進去，這樣伺服器日誌既能顯示高層友善說明，又不會弄丟真正的根因！
   ```javascript
   try {
     JSON.parse('{invalid}');
   } catch (originalErr) {
     const wrapped = new AppError('設定檔格式錯誤', 400, 'INVALID_CONFIG', {
       cause: originalErr,
     });
     console.log(wrapped.code);          // INVALID_CONFIG
     console.log(wrapped.cause.message); // Expected property name or '}' in JSON at position 1 (line 1 column 2)
   }
   ```
2. **禁止「默默吞掉錯誤」**
   千萬別寫空的 `catch (err) {}`！就算你決定這個非關鍵步驟失敗時可以降級繼續跑，至少也要記錄一筆 `warn` 日誌，否則未來線上出怪問題會完全無跡可尋。
3. **用 `err.code` 判斷錯誤類型，不要比對 `err.message` 字串**
   `err.message` 可能會隨語言、套件版本改變（例如文字微調），但 `err.code`（如 Node.js 的 `'ENOENT'`、`'EADDRINUSE'`、PostgreSQL 的 `'23505'` 唯一鍵衝突，或自訂 `'OUT_OF_STOCK'`）是穩定可靠的程式合約。
