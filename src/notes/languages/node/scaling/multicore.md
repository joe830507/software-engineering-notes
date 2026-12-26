# 多核心擴展：child_process、worker_threads 與 cluster

> 範例以 CommonJS 撰寫，並以 Node.js v24.15.0 實測。專案若設定了 `"type": "module"`，請把範例存成 `.cjs` 執行，或把 `require()` 改寫成 `import`。

## 非同步救不了的問題

Node.js 靠著「單執行緒 + 非阻塞 I/O」就能同時處理上萬條網路連線。但請記住這個前提：**它只對 I/O 密集型任務（讀檔、查資料庫、打外部 API）有效**。

遇到下面兩種情況時，單一執行緒的 Node.js 就會立刻碰壁：

1. **CPU 密集型任務（CPU-bound）**：影像縮圖轉檔、影片壓縮、大量資料排序統計、同步解析巨型 JSON、複雜加密或質數運算。這些工作**不等待硬碟或網路**，而是死死佔住主執行緒的 V8 引擎算個不停，導致 Event Loop 轉不動、連最簡單的 `GET /health` 都無回應。
2. **多核心資源浪費**：現代伺服器通常有 4、8、16 甚至更多 CPU 核心。一個普通的 `node server.js` 行程只會有 **1 條 JS 主執行緒**，最多只能跑滿 1 顆核心的 JS 運算效能。

> **生活化比喻：一間只有一位主廚的餐廳**
> - **I/O 密集型工作**像「把湯丟在瓦斯爐上燉」——主廚不用盯著鍋子，可以轉身繼續接單。
> - **CPU 密集型工作**像「手工剁 500 顆蒜頭」——主廚雙手被佔死，後面整排點單全部停擺。
> - **Node.js 給你的三種擴展工具**：
>   - **`child_process`（外包給別家專業廚房）**：直接呼叫外部程式或系統指令（例如呼叫 FFmpeg 轉影片、呼叫 Python 跑資料分析），做完把結果傳回來。
>   - **`worker_threads`（同廚房裡請副手）**：在同一個行程內開立獨立的執行緒專心剁蒜頭（跑重度 JS 運算），彼此可快速交換甚至共享記憶體，主廚繼續接單。
>   - **`cluster`（開多間同品牌分店，共用同一塊招牌與叫號機）**：依照 CPU 核心數開出多個獨立的 Node.js 行程，共同監聽同一個 Port（例如 `:3000`），把客流量平均分散到各核心。

## 行程、執行緒與 Thread Pool

在動手寫程式前，先分清楚這三個常被混淆的名詞：

```mermaid
flowchart TB
    OS["作業系統與多核心 CPU"]

    subgraph P1["行程 A（例如 Cluster Primary 或獨立 Node 行程）"]
        direction TB
        M1["主執行緒：V8 + Event Loop"]
        LP1["libuv Thread Pool（預設 4 條）"]
        WT1["Worker Thread 1（獨立 V8 + Event Loop）"]
        WT2["Worker Thread 2（獨立 V8 + Event Loop）"]
        MEM1["行程 A 專屬記憶體空間（Worker Threads 可透過 SharedArrayBuffer 共享）"]
        M1 ~~~ LP1 ~~~ WT1 ~~~ WT2 ~~~ MEM1
    end

    subgraph P2["行程 B（例如 Cluster Worker 或 child_process）"]
        direction TB
        M2["主執行緒：V8 + Event Loop"]
        LP2["libuv Thread Pool（預設 4 條）"]
        MEM2["行程 B 專屬記憶體空間（與行程 A 完全隔離）"]
        M2 ~~~ LP2 ~~~ MEM2
    end

    OS --> P1
    OS --> P2
```

| 比較項目 | 行程（Process） | 執行緒（Worker Thread） | libuv Thread Pool |
| :--- | :--- | :--- | :--- |
| **建立成本** | 較高（數十毫秒、數十 MB 記憶體起跳） | 較低（比行程輕量，但仍有獨立 V8 實例） | 行程啟動時內建（預設 **4 條**） |
| **記憶體空間** | **完全隔離**，不可直接讀寫彼此變數 | 同行程內；預設隔離，但支援 `SharedArrayBuffer` 共享 | 由 Node.js 底層 C/C++ 管理 |
| **通訊方式** | IPC 管道（`send`/`message`）、Socket、Redis | `postMessage`（結構化複製 / 零複製轉移）或共享記憶體 | 開發者不直接對它發訊息，由 API 自動調度 |
| **崩潰影響** | 單一子行程崩潰**不會**直接拖垮其他行程 | 未捕捉錯誤會終止該 Worker（主執行緒可監聽 `error`/`exit`） | 屬於內部實作細節 |
| **常見用途** | 呼叫外部程式、用 `cluster` 多核心分流 HTTP | 將 **JS 層 CPU 密集型運算**移出主執行緒 | 非同步 `fs`、`dns.lookup`、`zlib`、部分 `crypto` |

> **常見誤解**：不要把 `worker_threads` 跟 libuv 的 Thread Pool 搞混！`worker_threads` 是讓你「自己執行 JavaScript 程式碼」的獨立執行緒（每條都有自己的 V8 引擎與 Event Loop）；libuv Thread Pool 則是 Node.js 底層用來執行 `fs.readFile` 等阻塞式 C/C++ 呼叫的背景池。

## `child_process`

當你的 Node.js 應用需要「藉助外部工具的力量」——例如呼叫 `ffmpeg` 壓縮影片、呼叫 `git` 查詢版本紀錄、呼叫 Python 腳本執行機器學習推論、或是執行另一個獨立的 Node.js 程式——就可以使用內建的 `node:child_process` 模組。

### 四大核心 API 比較

`node:child_process` 提供四個最常用的非同步方法（另外還有對應的 `*Sync` 同步版本，同樣不建議用於 HTTP 請求處理函式內）：

| 方法 | 是否經過 Shell | 輸出取得方式 | 內建 IPC 通道 | 適用情境 |
| :--- | :--- | :--- | :--- | :--- |
| **`spawn()`** | 預設**否**（更安全） | **串流（Stream）** | 選用（可設 `stdio`） | 輸出資料量很大（如影音轉檔、持續日誌串流）或長時間執行的外部程式 |
| **`exec()`** | **是**（`/bin/sh` 或 `cmd.exe`） | 整包緩衝（Buffer，有上限 `maxBuffer`） | 否 | 確定輸入**完全信任**且需要 Shell 語法（如管線 `\|`、重導向 `>`）的短指令 |
| **`execFile()`** | 預設**否**（更安全） | 整包緩衝（Buffer，有上限 `maxBuffer`） | 否 | 執行已知的可執行檔並傳入參數陣列（輸出量不大時的**首選**） |
| **`fork()`** | 否 | 透過 IPC 傳送 JS 物件訊息 | **是**（內建 `send()` / `message`） | 啟動**另一個 Node.js 腳本**並與父行程進行雙向結構化訊息溝通 |

> **實務小提醒**：`exec()`、`execFile()`、`fork()` 底層其實都是基於 `spawn()` 封裝而成的；預設 `maxBuffer` 在 `exec()` / `execFile()` 中為 **1 MB**（超過會拋出 `ERR_CHILD_PROCESS_STDIO_MAXBUFFER`）。若預期輸出可能很大，請直接改用 `spawn()` 串流讀取！

### 範例 A：`execFile()` 安全執行外部執行檔

```javascript
// child_execfile.js
const { execFile } = require('node:child_process');

// process.execPath 就是目前這支 node 執行檔的完整路徑（跨平台皆可用）
execFile(process.execPath, ['-v'], (error, stdout, stderr) => {
  if (error) {
    console.error('execFile 失敗：', error.message);
    return;
  }
  if (stderr) {
    console.error('stderr：', stderr);
  }
  console.log('Node.js 版本（來自 execFile）：', stdout.trim());
});
```

實測輸出（Node.js v24.15.0）：

```text
Node.js 版本（來自 execFile）： v24.15.0
```

> **Windows 跨平台踩坑提醒**：在 Windows 上，像 `npm` 或自訂 `.cmd` / `.bat` 批次檔不是原生 `.exe` 執行檔；自 Node.js 修補安全性問題（CVE-2024-27980）後，不經過 Shell 直接呼叫會失敗，且兩種寫法的錯誤碼不同：`spawn('npm', ...)` / `execFile('npm', ...)` 因為找不到名為 `npm` 的執行檔而得到 `ENOENT`；改寫成 `spawn('npm.cmd', ...)` / `execFile('npm.cmd', ...)` 則會拋出 `EINVAL`。處理原則是：若目標真的是 `.exe`（例如 `git`、`node`、`python`）直接不開 Shell；若確定要呼叫 `.cmd` 批次檔，必須確保**所有參數都經過嚴格白名單驗證**後才謹慎處理，絕不可把使用者輸入直接交給 Shell。

### 範例 B：`spawn()` 串流讀取大量輸出

`spawn()` 不會等指令跑完才一次吐出全部結果，而是透過 `stdout` 與 `stderr` 串流（見 [Streams](#/languages/node/core/streams)）即時逐塊回傳：

```javascript
// child_spawn.js
const { spawn } = require('node:child_process');

const child = spawn(process.execPath, [
  '-e',
  "console.log('第一筆資料'); console.log('第二筆資料'); console.error('警告訊息');",
]);

child.stdout.on('data', (chunk) => {
  console.log(`[stdout] ${chunk.toString().trim()}`);
});

child.stderr.on('data', (chunk) => {
  console.error(`[stderr] ${chunk.toString().trim()}`);
});

// ⚠️ 務必監聽 'error' 事件：例如執行檔不存在 (ENOENT) 時會觸發這裡
child.on('error', (err) => {
  console.error('無法啟動子行程：', err.message);
});

child.on('close', (code) => {
  console.log(`子行程結束，exit code = ${code}`);
});
```

實測輸出（Node.js v24.15.0）：

```text
[stdout] 第一筆資料
[stdout] 第二筆資料
[stderr] 警告訊息
子行程結束，exit code = 0
```

### 範例 C：`fork()` 啟動 Node.js 子行程並用 IPC 溝通

`fork()` 專門用來啟動**另一支 Node.js 檔案**，且會自動建立好雙向 **IPC（Inter-Process Communication）** 通道，讓你直接呼叫 `.send()` 傳送可序列化的 JavaScript 物件：

```javascript
// fork_child.js（子行程）
process.on('message', (msg) => {
  if (msg.task === 'sum') {
    const total = msg.numbers.reduce((acc, n) => acc + n, 0);
    process.send({ task: 'sum', total, workerPid: process.pid });
  }
});
```

```javascript
// fork_parent.js（父行程）
const { fork } = require('node:child_process');
const path = require('node:path');

const child = fork(path.join(__dirname, 'fork_child.js'));

child.on('message', (msg) => {
  console.log('父行程收到結果：', msg);
  child.kill(); // 任務完成後關閉子行程（否則 IPC 通道會讓兩邊持續活著）
});

child.on('exit', (code, signal) => {
  console.log(`子行程已關閉（code=${code}, signal=${signal}）`);
});

child.send({ task: 'sum', numbers: [10, 20, 30, 40] });
```

實測輸出（Node.js v24.15.0，`workerPid` 每次執行會不同）：

```text
父行程收到結果： { task: 'sum', total: 100, workerPid: 39712 }
子行程已關閉（code=null, signal=SIGTERM）
```

> **提示**：你也可以搭配 `node:util` 的 `promisify` 來讓 `execFile` 支援 `async` / `await`：`const execFileAsync = promisify(execFile); const { stdout } = await execFileAsync(process.execPath, ['-v']);`。

### 安全紅線：絕對防範命令注入（Command Injection）

新手最危險的寫法之一，就是把來自 HTTP 請求的使用者輸入**直接拼進 `exec()` 的命令字串**：

```javascript
// ❌ 極度危險！命令注入漏洞（Command Injection）
const { exec } = require('node:child_process');
// 假設使用者傳入 repoName = "demo; rm -rf /"
exec(`ls ./repos/${repoName}`, (err, stdout) => {
  // Shell 會先執行 ls，接著執行後面的惡意指令！
});

// ✅ 正確做法：使用 execFile / spawn + 參數陣列（不經過 Shell）+ 白名單驗證 + "--" 防參數注入
const { execFile } = require('node:child_process');
const path = require('node:path');
// 首字元限定英數（不可為 '-'），避免 Argument Injection（如傳入 "-la"）
if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(repoName)) {
  throw new Error('不合法的名稱');
}
// 加上 '--' 分隔選項與路徑參數，並用 path.join 組合目標路徑
execFile('ls', ['--', path.join('./repos', repoName)], (err, stdout) => {
  // 每個陣列元素只會被當成「單純的參數」，不會被 Shell 解析成新指令
});
```

> **黃金法則**：**能用 Node.js 內建模組做到的事（例如用 `fs.readdir` 列目錄、用 `crypto` 算雜湊），就不要呼叫外部指令**；非不得已必須呼叫外部程式時，**永遠優先使用 `execFile()` 或 `spawn()` 搭配參數陣列（且保持 `shell: false`）**，並對外部輸入做嚴格驗證。

## `worker_threads`

如果重度工作是**純 JavaScript 運算**（例如大量數學統計、資料加解密、解析巨大文字/報表、影像像素運算），開一整個外部作業系統行程（`child_process.fork`）太重了——這時應該使用 `node:worker_threads`。

### 核心 API 一覽

| 匯出成員 | 使用位置 | 用途 |
| :--- | :--- | :--- |
| **`Worker`** | 主執行緒 | 建立並啟動新的 Worker 執行緒 |
| **`isMainThread`** | 通用 | 布林值，判斷目前程式碼跑在主執行緒還是 Worker 裡 |
| **`parentPort`** | Worker 內 | 與建立它的父執行緒雙向通訊的通道（`.postMessage()` / `.on('message')`） |
| **`workerData`** | Worker 內 | 啟動 `new Worker(file, { workerData })` 時傳入的初始資料（會被複製） |

### 實戰驗證：主執行緒心跳不被 CPU 運算卡死

下面這支程式會計算 `2` 到 `2,000,000` 之間共有多少個質數。如果在主執行緒直接呼叫 `countPrimes(2_000_000)`，整個 Event Loop 會凍結約半秒，期間所有計時器與 HTTP 請求全部停擺；改交給 Worker Thread 後，主執行緒的心跳計時器依然準時運作！

```javascript
// worker_primes.js（單檔自呼叫模式）
const {
  Worker,
  isMainThread,
  parentPort,
  workerData,
} = require('node:worker_threads');

function countPrimes(limit) {
  let count = 0;
  for (let n = 2; n <= limit; n++) {
    let isPrime = true;
    for (let i = 2; i * i <= n; i++) {
      if (n % i === 0) {
        isPrime = false;
        break;
      }
    }
    if (isPrime) count++;
  }
  return count;
}

if (isMainThread) {
  const limit = 2_000_000;
  const start = Date.now();

  // 用心跳計時器觀察主執行緒的 Event Loop 是否暢通
  const timer = setInterval(() => {
    console.log(`[主執行緒 ${Date.now() - start}ms] 心跳正常，Event Loop 未被阻塞！`);
  }, 50);

  const worker = new Worker(__filename, {
    workerData: { limit },
  });

  worker.on('message', (result) => {
    console.log(
      `[主執行緒 ${Date.now() - start}ms] Worker 完成：2~${limit} 共有 ${result.count} 個質數（Worker 耗時 ${result.elapsed}ms）`
    );
  });

  worker.on('error', (err) => {
    console.error('[主執行緒] Worker 發生錯誤：', err);
    clearInterval(timer);
  });

  worker.on('exit', (code) => {
    clearInterval(timer);
    if (code !== 0) {
      console.error(`[主執行緒] Worker 異常結束，exit code = ${code}`);
    } else {
      console.log('[主執行緒] Worker 正常結束');
    }
  });
} else {
  const start = Date.now();
  const count = countPrimes(workerData.limit);
  parentPort.postMessage({ count, elapsed: Date.now() - start });
}
```

實測輸出（Node.js v24.15.0，Windows 環境計時器精度約 15.6ms，因此間隔約 62ms）：

```text
[主執行緒 52ms] 心跳正常，Event Loop 未被阻塞！
[主執行緒 114ms] 心跳正常，Event Loop 未被阻塞！
[主執行緒 177ms] 心跳正常，Event Loop 未被阻塞！
[主執行緒 239ms] 心跳正常，Event Loop 未被阻塞！
[主執行緒 302ms] 心跳正常，Event Loop 未被阻塞！
[主執行緒 364ms] 心跳正常，Event Loop 未被阻塞！
[主執行緒 427ms] 心跳正常，Event Loop 未被阻塞！
[主執行緒 490ms] 心跳正常，Event Loop 未被阻塞！
[主執行緒 551ms] 心跳正常，Event Loop 未被阻塞！
[主執行緒 579ms] Worker 完成：2~2000000 共有 148933 個質數（Worker 耗時 527ms）
[主執行緒] Worker 正常結束
```

可以看到：在 Worker 忙著跑 527ms 質數運算的整段時間裡，主執行緒的心跳從頭到尾都沒有漏拍！

> **ESM 寫法提示**：在 ES Modules 中沒有 `__filename`，若使用單檔自呼叫模式請改寫為 `new Worker(new URL(import.meta.url), { workerData: { limit } })`（Node.js v20.11+ 也可用 `new Worker(import.meta.filename, { workerData: { limit } })`）。實務上更推薦把 Worker 邏輯拆成獨立檔案（例如 `workers/imageResize.worker.js`），結構更清楚。

### 用 Promise 包裝 Worker（搭配 `async` / `await`）

事件監聽寫法在 Controller / Service 裡不好串接，實務上通常會包成一個回傳 Promise 的小工具：

```javascript
// runWorker.js
const { Worker } = require('node:worker_threads');

function runWorker(workerFile, workerData) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(workerFile, { workerData });
    let settled = false;

    worker.once('message', (result) => {
      if (settled) return;
      settled = true;
      resolve(result);
    });
    worker.once('error', (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    });
    worker.once('exit', (code) => {
      if (settled) return;
      settled = true;
      if (code !== 0) {
        reject(new Error(`Worker 異常結束（exit code = ${code}）`));
      } else {
        reject(new Error('Worker 未回傳結果即結束'));
      }
    });
  });
}

module.exports = { runWorker };
```

### 資料傳遞機制：複製 vs 零複製轉移 vs 共享記憶體

主執行緒與 Worker 之間傳遞資料有三種層級：

1. **預設複製（Structured Clone Algorithm）**：呼叫 `postMessage(obj)` 時，Node.js 會深度複製一份資料給對方（支援 `Date`、`Map`、`Set`、`TypedArray` 等，但不能傳函式或 Socket）。一般小物件很方便，但若傳送 200 MB 的圖片緩衝區，複製成本會很高。
2. **零複製轉移（Transferable Objects）**：對於 `ArrayBuffer` 等可轉移物件，把所有權直接「移交」給對方，**不複製記憶體位元組**！缺點是轉移後原持有端就無法再存取該緩衝區（`byteLength` 會歸零）。
3. **真正共享記憶體（`SharedArrayBuffer` + `Atomics`）**：多條執行緒同時讀寫同一塊記憶體，但必須搭配 `Atomics` 處理競爭條件（Race Condition），複雜度高，適合極端效能需求（如音訊/影像處理引擎）。

來看看零複製轉移的實測效果：

```javascript
// worker_transfer.js
const { Worker, isMainThread, parentPort } = require('node:worker_threads');

if (isMainThread) {
  const buffer = new ArrayBuffer(16);
  const view = new Int32Array(buffer);
  view[0] = 42;

  console.log('轉移前 byteLength:', buffer.byteLength);

  const worker = new Worker(__filename);
  worker.once('message', (returnedBuffer) => {
    const resultView = new Int32Array(returnedBuffer);
    console.log('收回後 byteLength:', returnedBuffer.byteLength, '值:', resultView[0]);
  });

  // 第二個參數 transferList：所有權直接轉移給 Worker（零複製）
  worker.postMessage(buffer, [buffer]);
  console.log('轉移後主執行緒 byteLength:', buffer.byteLength);
} else {
  parentPort.once('message', (buf) => {
    const view = new Int32Array(buf);
    view[0] *= 2;
    parentPort.postMessage(buf, [buf]); // 算完再轉移還給主執行緒
    parentPort.close(); // 關閉訊息埠，讓 Worker 乾淨退出（否則行程會永久等待而卡死）
  });
}
```

實測輸出（Node.js v24.15.0）：

```text
轉移前 byteLength: 16
轉移後主執行緒 byteLength: 0
收回後 byteLength: 16 值: 84
```

### 實務關鍵：不要每個 HTTP 請求都 `new Worker()`！

建立一條 Worker 執行緒仍需啟動一個新的 V8 實例（耗時數十毫秒與數十 MB 記憶體）。如果在高流量 API 中每次請求都 `new Worker()`，反而會比直接算更慢甚至把記憶體吃光！

- **正確做法：使用 Worker Pool**（執行緒池）——啟動時先預開固定數量的 Worker（通常等於或略小於 CPU 核心數 `os.availableParallelism()`），所有 CPU 任務排隊交給閒置的 Worker 重複利用。實務上常直接使用成熟套件如 **`piscina`**，不用從零造輪子。
- **反過來說，不要用 `worker_threads` 加速 I/O 任務**：讀檔、查 DB、呼叫外部 HTTP API 用原本的 `async` / `await` 就已經非阻塞了，丟進 Worker 反而多了一層通訊開銷。

## `cluster`

假設你的 API 伺服器本身是 I/O 密集型，但流量非常大（每秒上萬次請求），光靠 1 顆 CPU 核心做 JSON 解析、路由比對與回應序列化就已經吃滿 100% 了。此時，機器上另外 7 顆或 15 顆核心卻完全閒置！

內建的 **`node:cluster`** 模組可以讓你：**用同一份伺服器程式碼，啟動多個 Node.js Worker 行程，全部共享同一個網路 Port（例如 `3000`）**。

### 運作架構圖

```mermaid
flowchart TB
    CLIENT["大量用戶端請求"]
    PRIMARY["Primary 主行程（負責啟動、監控、重啟與分配連線）"]
    PORT["共享監聽連接埠 :3000"]
    W1["Worker 行程 #1（獨立 V8 + Event Loop）"]
    W2["Worker 行程 #2（獨立 V8 + Event Loop）"]
    W3["Worker 行程 #3（獨立 V8 + Event Loop）"]
    W4["Worker 行程 #4（獨立 V8 + Event Loop）"]

    CLIENT --> PORT
    PORT --> PRIMARY
    PRIMARY --> W1
    PRIMARY --> W2
    PRIMARY --> W3
    PRIMARY --> W4
```

- **Primary 主行程**（舊版 API 叫 `cluster.isMaster`，Node.js v16+ 已改推薦 **`cluster.isPrimary`**）：通常**不親自處理 HTTP 請求**，專責管理 Worker 生命週期（啟動、偵測崩潰並自動重啟）。
- **Worker 子行程**：每個 Worker 都是**獨立的 Node.js 行程**，各自擁有 V8、Event Loop 與獨立記憶體；它們呼叫 `server.listen(3000)` 時**不會**發生 `EADDRINUSE` 衝突，因為底層會由 Primary 協調共享同一個 Socket。

### 負載分配策略（Scheduling Policy）

- **Linux / macOS（預設 `cluster.SCHED_RR`）**：由 Primary 主行程接住連線後，採用 **Round-Robin（輪詢）** 方式平均分派給各個 Worker，負載非常均勻。
- **Windows（預設 `cluster.SCHED_NONE`）**：交由作業系統核心自行派發連線，實測時可能看到特定 Worker 接到比較多連續請求。

（可在啟動 Worker 前透過 `cluster.schedulingPolicy = cluster.SCHED_RR` 明確指定，或設定環境變數 `NODE_CLUSTER_SCHED_POLICY=rr`。）

### 實戰範例：多核心 HTTP 伺服器

```javascript
// cluster_server.js
const cluster = require('node:cluster');
const http = require('node:http');
const os = require('node:os');

const PORT = 3000;

if (cluster.isPrimary) {
  // Node.js v18.14+ / v19.4+ 推薦用 os.availableParallelism()
  // （在 Docker/Kubernetes 有 CPU 配額限制時比 os.cpus().length 更準確）
  const cpuCount = os.availableParallelism();
  console.log(`Primary PID=${process.pid}，偵測到可用並行核心數=${cpuCount}，啟動 Worker...`);

  for (let i = 0; i < cpuCount; i++) {
    cluster.fork();
  }

  cluster.on('listening', (worker, address) => {
    console.log(`Worker #${worker.id} (PID=${worker.process.pid}) 監聽埠 ${address.port}`);
  });

  // 自動拉起異常退出的 Worker，提升服務可用性
  cluster.on('exit', (worker, code, signal) => {
    console.log(`Worker #${worker.id} (PID=${worker.process.pid}) 結束（code=${code}, signal=${signal}）`);
    if (!worker.exitedAfterDisconnect) {
      console.log('非主動關閉，正在重新啟動新的 Worker...');
      cluster.fork();
    }
  });
} else {
  const server = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(
      JSON.stringify({
        message: 'OK',
        workerPid: process.pid,
      })
    );
  });

  server.listen(PORT, '127.0.0.1');
}
```

以下為簡化為啟動 2 個 Worker（埠 `34567`）並送出一次請求後關閉的實測輸出（Node.js v24.15.0）：

```text
Primary PID=12320，偵測到可用並行核心數=24，啟動 2 個 Worker
Worker #1 (PID=38396) 監聽埠 34567
Worker #2 (PID=41748) 監聽埠 34567
回應： {"message":"OK","workerPid":41748}
Worker #1 (PID=38396) 結束（code=null, signal=SIGTERM）
Worker #2 (PID=41748) 結束（code=null, signal=SIGTERM）
```

> **防呆提醒（避免崩潰迴圈 Crash Loop）**：正式環境如果某個 Worker 因設定錯誤啟動 0.1 秒就掛掉，無條件 `cluster.fork()` 會讓 CPU 100% 瘋狂重啟。實務上會加上重啟次數/冷卻時間限制，或直接交給專業行程管理器處理。

### ⚠️ 關鍵陷阱：無狀態（Stateless）設計原則

使用 `cluster` 後，**每個 Worker 的記憶體完全隔離**！如果你在程式碼裡寫了：

```javascript
// ❌ 錯誤：多核心或水平擴展環境下狀態會各自獨立、互不相通！
let visitCount = 0;          // 每次打到不同 Worker，數字會跳來跳去
const sessions = new Map();  // 在 Worker #1 登入，下一個請求打到 Worker #2 就變未登入！
```

**解法**：保持後端行程**無狀態**（Stateless）——Session、快取、限流計數器、WebSocket 廣播頻道等共享狀態，一律外移到 **Redis** 或資料庫中。

> **上線的實務建議**：在真實上線部署時，開發者很少自己從頭寫 `cluster` 模組的零停機平滑重啟（Zero-downtime Reload）、日誌輪轉與崩潰迴圈保護；通常會直接交給 **PM2**（`pm2 start app.js -i max`）管理，或在 **Docker / Kubernetes** 中直接運行多個單核心容器副本，由負載平衡器（Load Balancer / Nginx）分流。不過理解 `cluster` 原理，是看懂 PM2 與容器擴展機制的關鍵基礎！

## 選型對照表

| 需求場景 | 建議工具 | 原因 |
| :--- | :--- | :--- |
| 呼叫系統指令或外部非 JS 程式（如 `ffmpeg`、Python 腳本、`git`） | **`child_process`**（首選 `execFile` / `spawn`） | 專為跨語言與外部執行檔設計 |
| 在同個伺服器內處理耗時 JS CPU 運算（影像像素、複雜統計、加解密） | **`worker_threads`**（搭配 Worker Pool） | 比行程輕量，可做零複製 `ArrayBuffer` 轉移或共享記憶體，避免卡死 Event Loop |
| I/O 為主的 HTTP 伺服器想吃滿多核心 CPU、提高吞吐量與容錯 | **`cluster`**（或 PM2 / 多容器 K8s） | 共享同一個 Port，單一 Worker 崩潰可自動重啟而不影響其他 Worker |
| 一般資料庫查詢、檔案讀寫、呼叫第三方 REST API | **原生 `async` / `await` 非同步 API** | 已經是非阻塞 I/O，**不需要**開 Worker 或子行程 |
