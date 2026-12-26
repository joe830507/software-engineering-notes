# 擴展與架構練習

先自己動手寫完、執行過，再切到「參考解答」核對。

## 修復 Command Injection 漏洞

### 題目

下面這段函式會依據使用者查詢參數執行 `ping`，但存在嚴重的安全漏洞。請說明漏洞風險，並改寫成安全的版本（假設只允許合法網域名稱或 IPv4 位址，且依作業系統選擇 `-n` 或 `-c` 參數）：

```javascript
// ❌ 有漏洞的版本
const { exec } = require('node:child_process');

function pingHost(host, callback) {
  exec(`ping -c 1 ${host}`, callback);
}
```

### 參考解答

**風險說明**：`exec()` 會啟動作業系統 Shell 解析整串字串。若攻擊者傳入 `8.8.8.8; whoami`（或 Windows 下 `8.8.8.8 & whoami`），Shell 會把分號/`&` 後面的內容當成第二條指令執行（Command Injection）。

**安全改寫**：使用 `execFile()`（不經過 Shell）+ 參數陣列 + 嚴格輸入白名單驗證：

```javascript
const { execFile } = require('node:child_process');

const HOST_PATTERN = /^[a-zA-Z0-9.-]{1,253}$/;

function pingHost(host, callback) {
  if (typeof host !== 'string' || !HOST_PATTERN.test(host) || host.startsWith('-')) {
    callback(new Error('不合法的主機名稱或 IP'));
    return;
  }

  const countFlag = process.platform === 'win32' ? '-n' : '-c';
  execFile('ping', [countFlag, '1', host], { timeout: 5000 }, callback);
}
```

（額外細節：檢查 `!host.startsWith('-')` 可防止參數注入，避免使用者把 `-f` 等旗標當成 `host` 傳入。）

## 使用 `runWorker` 封裝 CPU 密集陣列運算

### 題目

請利用「用 Promise 包裝 Worker」的做法（見 [`worker_threads`](#/languages/node/scaling/multicore)），撰寫一支腳本（可使用 `new Worker(code, { eval: true, workerData })` 或拆成兩支檔案），將一組數字陣列 `[1, 2, 3, 4, 5]` 交給 Worker Thread 計算總和並以 `await` 接回結果 `15`。

### 參考解答

```javascript
const { Worker } = require('node:worker_threads');

const workerCode = `
  const { parentPort, workerData } = require('node:worker_threads');
  const sum = workerData.numbers.reduce((a, b) => a + b, 0);
  parentPort.postMessage(sum);
`;

function sumInWorker(numbers) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(workerCode, {
      eval: true,
      workerData: { numbers },
    });
    worker.once('message', resolve);
    worker.once('error', reject);
    worker.once('exit', (code) => {
      if (code !== 0) {
        reject(new Error(`Worker 異常結束（exit code = ${code}）`));
      }
    });
  });
}

async function main() {
  const result = await sumInWorker([1, 2, 3, 4, 5]);
  console.log('Worker 計算結果：', result);
}

main();
```

實測輸出（Node.js v24.15.0）：

```text
Worker 計算結果： 15
```

（提醒：正式服務若要高頻率呼叫，請改用獨立 Worker 檔案搭配 **Worker Pool**，避免每次都啟動新的 Worker。）

## 分層架構職責歸類

### 題目

請將下列 6 段任務分別歸類到 **Route**、**Controller**、**Service**、**Model** 或 **Middleware** 哪一層：

1. `SELECT * FROM users WHERE email = $1`
2. 判斷優惠券是否已過期、計算折扣後實付金額
3. 驗證 HTTP `Authorization: Bearer <token>` Header 是否有效
4. 將 `POST /api/users` 綁定到對應的處理函式
5. 從 `req.body` 取出欄位並呼叫對應函式，最後回傳 `res.status(201).json(...)`
6. 統一攔截所有未處理的 `AppError` 並決定是否隱藏 `stack`

### 參考解答

1. **Model**（資料庫 SQL 存取）
2. **Service**（核心商業邏輯）
3. **Middleware**（橫切關注點：身分驗證）
4. **Route**（URL 與 HTTP Method 對應）
5. **Controller**（解析 `req`、呼叫 Service、組裝 `res`）
6. **Middleware**（集中式錯誤處理 Middleware）

## 判斷「操作錯誤」vs「程式 Bug」

### 題目

請判斷下列 5 種狀況屬於 **Operational Error（操作錯誤）** 還是 **Programmer Error（程式 Bug）**，並說明 `production` 環境下應該如何處理：

1. 使用者輸入不存在的文章 ID，查詢結果為 `null`
2. 開發者誤寫 `user.profile.email`，但 `user.profile` 為 `undefined` 導致 `TypeError`
3. 請求的 JSON 格式少了右大括號 `}`，導致 `JSON.parse` 失敗
4. 呼叫第三方金流 API 時發生連線逾時（`ETIMEDOUT`）
5. 某個路由裡呼叫了 `async` 函式卻忘記加 `await` 與 `.catch()`，且該 Promise 內部失敗觸發 `unhandledRejection`

### 參考解答

1. **操作錯誤**：拋出 `AppError('找不到文章', 404, 'POST_NOT_FOUND')`，回傳 404，行程繼續運行。
2. **程式 Bug**：回傳 500 通用訊息（隱藏 stack），記錄完整錯誤堆疊並盡快修復程式碼；若逃逸到 `uncaughtException` 則應優雅退出並重啟。
3. **操作錯誤**：拋出 `AppError('JSON 格式錯誤', 400, 'INVALID_JSON', { cause: err })`，回傳 400。
4. **操作錯誤**：記錄錯誤細節，依業務決定進行有限次數重試或拋出 502 / 503 / 504 `AppError` 提示稍後再試。
5. **程式 Bug**：屬於程式碼疏失；在 `unhandledRejection` 中記錄錯誤後應優雅關閉重啟，根本解法是補上 `await` 與集中式錯誤處理。
