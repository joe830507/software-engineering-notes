# 日誌紀錄

> 範例以 CommonJS 撰寫，並以 Node.js v24.15.0 實測。專案若設定了 `"type": "module"`，請把範例存成 `.cjs` 執行，或把 `require()` 改寫成 `import`。

## `console.log` 的不足

當程式上線到雲端後，你不能隨時打開 VS Code 設中斷點。**日誌**（Logs）就是伺服器留下的黑盒子紀錄，幫助你在問題發生後追查真相。但直接用 `console.log('user login error', err)` 有幾個致命缺點：

1. **沒有嚴重等級（Log Level）**：除錯細節、正常資訊與致命錯誤全部混在一起，上線後想暫時關掉細瑣除錯訊息也辦不到。
2. **純文字難以查詢分析**：`使用者 42 在 14:20 查詢訂單失敗` 這種人類口語句子，機器很難快速統計「過去 1 小時內 `error` 等級超過 100 次的 API 是哪一支？」。
3. **缺少標準上下文**：沒有統一的 ISO 時間戳記、行程 PID、主機名稱、請求 ID（Request ID）。
4. **潛在效能與安全風險**：在部分輸出管線下 `console.log` 可能呈現同步阻塞特性，且直接把整個物件（例如 `req.headers` 或 `user`）丟進去，很容易把**密碼或 JWT Token 明文寫進日誌檔**！

## 結構化日誌與等級

專業後端實務的標準做法是：**輸出單行 JSON 格式的結構化日誌**，並賦予明確的**日誌等級**。

比較一下兩者的差別：

- **非結構化（`console.log`）**：
  ```text
  Error: user 42 checkout failed for order ORD-991 because timeout
  ```
- **結構化（JSON）**：
  ```json
  {"level":50,"time":1798210129686,"reqId":"req-8f2a","userId":42,"orderId":"ORD-991","reason":"timeout","msg":"結帳失敗"}
  ```

當所有日誌都是一行一個 JSON 時，不論你使用的是 CloudWatch、Grafana Loki、Datadog 還是 ELK，都能直接下查詢條件（例如 `level >= 50 AND orderId = "ORD-991"`）秒速定位問題！

### 常見日誌等級對照（以 Pino 預設值為例）

| 等級名稱 | Pino 數值 | 嚴重程度與用途說明 | 正式環境常見開關 |
| :--- | :---: | :--- | :---: |
| **`fatal`** | `60` | 致命錯誤，程式即將崩潰無法繼續運作 | ✅ 記錄 |
| **`error`** | `50` | 錯誤事件，某次請求或任務失敗，需要關注或告警 | ✅ 記錄 |
| **`warn`** | `40` | 警告，目前還能繼續跑但出現異常徵兆（如重試成功、快達限流上限） | ✅ 記錄 |
| **`info`** | `30` | 重要業務與系統狀態（伺服器啟動、訂單成立、關鍵操作完成） | ✅ 記錄（常見預設門檻） |
| **`debug`** | `20` | 開發除錯資訊（函式輸入細節、SQL 耗時等） | ❌ 平時關閉，排查時開啟 |
| **`trace`** | `10` | 最細微的追蹤紀錄 | ❌ 平時關閉 |

> **運作機制（門檻過濾）**：當你將環境變數設為 `LOG_LEVEL=info` 時，系統只會輸出 `info`**（30）以上**（即 `info`、`warn`、`error`、`fatal`）的日誌，`debug` 與 `trace` 會自動被忽略。
>
> **小差異提醒**：**Winston** 預設採用 npm 等級順序（數字**越小**越嚴重：`error: 0`, `warn: 1`, `info: 2`, `http: 3`, `verbose: 4`, `debug: 5`, `silly: 6`），與 Pino 數字方向相反，設定時別搞混！

## Pino

**[Pino](https://getpino.io/)** 是目前 Node.js 社群最受歡迎的現代日誌套件之一，最大特色是**序列化效能極高、開銷極低、預設就輸出 JSON**。

安裝套件（注意 **`pino-pretty` 只放 `devDependencies`**，供本機開發美化閱讀用）：

```text
npm install pino
npm install -D pino-pretty
```

### 建立共用日誌模組 `logger.js`

```javascript
// logger.js
const pino = require('pino');

const isDev = process.env.NODE_ENV !== 'production';

const logger = pino({
  // 透過環境變數動態控制等級，不用改程式碼重新打包
  level: process.env.LOG_LEVEL || (isDev ? 'debug' : 'info'),

  // 自動遮罩敏感欄位（支援巢狀路徑與陣列萬用字元，注意鍵名區分大小寫！）
  redact: {
    paths: [
      'password',
      'token',
      'req.headers.authorization',
      'req.headers.cookie',
      'user.creditCard',
      'users[*].password',
    ],
    censor: '[Redacted]',
  },

  // 僅在本機開發環境啟用彩色排版；正式環境維持純 JSON 輸出至 stdout！
  transport: isDev
    ? {
        target: 'pino-pretty',
        options: {
          colorize: true,
          translateTime: 'SYS:standard',
        },
      }
    : undefined,
});

module.exports = logger;
```

> **Pino `redact` 資安提醒**：`redact` 規則是在啟動時編譯的，**絕對不要**把使用者傳入的字串塞進 `paths` 陣列；同時路徑是**區分大小寫**的（設定 `password` 不會遮罩 `Password`）。

> **⚠️ 未設 `NODE_ENV=production` 的崩潰風險**：若正式環境使用 `npm ci --omit=dev` 安裝依賴（不會安裝 `devDependencies` 中的 `pino-pretty`），卻漏設 `NODE_ENV=production`，程式會誤判 `isDev` 為 `true` 並在啟動時因找不到 `pino-pretty` 而直接崩潰！因此實務上亦非常推薦**不要把 `pino-pretty` 寫進 `logger.js`**，開發時直接用 CLI 管線執行：`node server.js | npx pino-pretty`，讓應用程式本身完全不依賴開發套件。

### 在業務邏輯與 HTTP 請求中使用

```javascript
const logger = require('./logger');

logger.info({ port: 3000 }, '伺服器已啟動');
logger.warn({ retryCount: 2 }, '呼叫第三方 API 逾時，準備重試');
logger.error({ err: new Error('連線中斷') }, '資料庫查詢失敗');

// 進階技巧：使用 child logger 幫同一筆請求綁定 requestId，追查超方便！
const reqLogger = logger.child({ requestId: 'req-9f31', userId: 42 });
reqLogger.info({ action: 'login', password: 'super-secret-password' }, '使用者嘗試登入');
// 實際輸出的 JSON 中 password 會自動變成 "[Redacted]"！
```

（若想自動幫每一支 Express API 請求印出 method、url、狀態碼與耗時，可搭配官方中介軟體 **`pino-http`** 使用。而在本機開發時，也可以不寫 `transport` 進程式碼，改直接透過管線執行：`node server.js | npx pino-pretty`。）

## Winston

**[Winston](https://github.com/winstonjs/winston)** 是歷史悠久且功能完整的日誌套件，最大特色是高度模組化的 **`transports`**（傳輸目標）設計——你可以輕鬆把一般日誌送到終端機，把 `error` 以上另外寫進檔案或雲端服務。

安裝套件：

```text
npm install winston
```

```javascript
// winston-logger.js
const { createLogger, format, transports } = require('winston');
const { combine, timestamp, errors, json } = format;

const logger = createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: combine(
    timestamp(),                 // 預設產生 ISO 8601 時間戳記
    errors({ stack: true }),     // 正確保留 Error 的堆疊追蹤訊息
    json()                       // 轉為結構化 JSON 字串
  ),
  transports: [
    new transports.Console(),
    // 僅限傳統主機（VPS）範例：將錯誤單獨寫檔，建議搭配 log rotation 避免塞爆硬碟
    new transports.File({ filename: 'logs/error.log', level: 'error' }),
    new transports.File({ filename: 'logs/combined.log' }),
  ],
});

logger.info('應用程式啟動成功', { port: 3000 });
logger.error('資料庫連線失敗', { errorCode: 500 });
// 搭配 format.errors({ stack: true }) 時，直接把 Error 當作第二個參數傳入以保留 stack：
logger.error('資料庫連線失敗', new Error('連線逾時'));

module.exports = logger;
```

> **參數順序差異提醒**：Winston 的慣例是「訊息在前、錯誤物件在後」（`logger.error('訊息', err)`）；而 **Pino** 恰好相反，是「物件在前、訊息在後」（`logger.error({ err }, '訊息')`）。切換或同時維護兩套專案時別寫反！

## Pino 與 Winston 比較

| 比較項目 | **Pino** | **Winston** |
| :--- | :--- | :--- |
| **效能開銷** | **極低**（專為高吞吐 Node.js 設計） | 適中（功能豐富但處理層較多） |
| **預設格式** | 預設即是精簡 **JSON** | 需自行設定 `format.combine(timestamp(), json())` |
| **敏感欄位遮罩** | 內建高效能 **`redact`** 選項 | 需透過自訂 `format` 處理 |
| **多目標輸出** | 透過 Worker Thread `transport` 或建議外部管線蒐集 | 內建非常成熟的 `Console`、`File`、`Http` 等 `transports` |
| **生態與習慣** | 現代 Fastify / Express 高效能專案首選 | 許多既有企業專案與教學廣泛採用 |

## 正式環境最佳實務

1. **絕對禁止記錄敏感資料**：密碼、API Key、JWT Token、Session Cookie、`Authorization` Header、信用卡號、身分證字號——寧可多遮罩，也不要外洩進日誌系統！
2. **容器與雲端環境請輸出到 `stdout` / `stderr`**：在使用 Docker 或雲端平台（如 Cloud Run、ECS、Render）時，**不要**把日誌寫進容器內的本地 `.log` 檔（容器一旦重啟重建，日誌就消失，且可能塞爆磁碟）。直接輸出 JSON 到標準輸出，交由雲端日誌平台統一收集保存。
3. **傳統主機若寫檔，務必做輪替（Log Rotation）**：搭配 `winston-daily-rotate-file` 或作業系統的 `logrotate`，限制單檔大小與保留天數。
4. **加上請求追蹤 ID（Request / Correlation ID）**：微服務或高流量系統中，同一秒可能有上百筆請求交錯執行，幫每筆請求配一個唯一 ID，才能串起完整事件脈絡。
