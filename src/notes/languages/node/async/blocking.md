# 同步與非同步

Node.js 最著名的特色是**單執行緒（Single-threaded）＋非阻塞 I/O（Non-blocking I/O）**。要真正理解這句話，必須先釐清「同步／非同步」與「阻塞／非阻塞」兩組常被一起提到、但角度略有不同的概念。

> 範例以 CommonJS 撰寫，並以 Node.js v24.15.0 實測。專案若設定了 `"type": "module"`，請把範例存成 `.cjs` 執行，或把 `require()` 改寫成 `import`。

## 生活比喻：買手搖飲

想像一間只有**一位店員**的手搖飲店（這位店員就是 Node.js 的主執行緒）：

- **同步／阻塞做法（Blocking）：**
  A 客人點完餐後，店員盯著製茶機等 3 分鐘，直到茶煮好、飲料交給 A，才肯替排在後面的 B 客人點餐。後面 100 位客人都只能乾等，整家店幾乎癱瘓。
- **非同步／非阻塞做法（Non-blocking）：**
  A 客人點完餐後，店員把製茶單交給**後場機器（作業系統核心 / libuv）**，並給 A 一個**震動取餐器（Callback / Promise）**，接著**立刻**替 B、C、D 客人點餐。哪一杯先做好，震動器就響，店員再把飲料交給對應的客人。

同一時間依然只有一位店員在接單，但整體吞吐量（同時服務的客人數）卻大幅提升——這正是 Node.js 適合高併發 **I/O 密集型**（檔案讀寫、資料庫查詢、HTTP API 請求）伺服器的根本原因。

## 同步／非同步與阻塞／非阻塞

| 概念 | 關注的焦點 | 白話說明 | Node.js 中的代表 |
| :--- | :--- | :--- | :--- |
| **同步（Synchronous）** | **程式碼執行順序** | 程式碼由上而下依序執行，上一行沒做完，不會執行下一行 | 一般運算、`fs.readFileSync()` |
| **非同步（Asynchronous）** | **程式碼執行順序** | 啟動一項耗時工作後**先往下執行**，工作完成時再透過通知機制處理結果 | `fs.readFile()`、`setTimeout()`、`fetch()` |
| **阻塞（Blocking）** | **執行緒等待狀態** | 後續 JavaScript 必須停下來等待非 JS 的外部操作（如 I/O）完成才能繼續 | Node.js 標準庫中結尾為 `Sync` 的 I/O 方法 |
| **非阻塞（Non-blocking）** | **執行緒等待狀態** | 把 I/O 任務交給底層後立即返回，Event Loop 可繼續執行其他 JavaScript | `fs.readFile()`、`fs.promises.readFile()` |

> **小提醒**：在 Node.js 官方文件語境中，「阻塞」通常特指**等待 I/O 完成**的同步方法（如 `fs.readFileSync`）；不過，**長時間佔用 CPU 的純 JavaScript 運算**（例如十億次迴圈）同樣會讓 Event Loop 卡住、無法回應任何請求，實務上也必須避免（詳見 「何時能用同步」分頁）。

## `readFileSync()` 與 `readFile()`

以下範例假設同一目錄下有一份文字檔 `hello.txt`（內容為 `你好，Node.js！`）。

> 這組筆記的範例多數同時相容 CommonJS 與 ES Modules；以下使用 Node.js 內建模組前綴 `node:`（推薦寫法），並以 **CommonJS（`.js` 預設模式）** 撰寫。若你沿用先前設定了 `"type": "module"` 的專案資料夾，請將這些 CommonJS 範例存成 `.cjs` 副檔名執行，以免出現 `require is not defined`；或將 `require(...)` 改寫為 `import ... from '...'`（細節見[ES Modules](#/languages/node/modules/esm)與 [Top-level await](#/languages/node/async/async-await)）。

### 同步阻塞版本（`readFileSync`）

```javascript
const fs = require('node:fs');

console.log('1. 開始讀取檔案');
const data = fs.readFileSync('hello.txt', 'utf8'); // 卡在這裡等待硬碟讀取完成
console.log('2. 讀取結果：', data);
console.log('3. 繼續執行其他工作');
```

執行結果：

```text
1. 開始讀取檔案
2. 讀取結果： 你好，Node.js！
3. 繼續執行其他工作
```

如果這段程式放在 HTTP 伺服器裡，在讀取完成之前，**所有其他使用者的請求都會被卡死**；`hello.txt` 越大（例如數百 MB），卡住的時間就越久。

> **補充：檔案太大時會直接出錯**。Node.js v24 的單一字串上限約為 512 MB，用 `'utf8'` 一次讀入更大的檔案（同步或非同步皆然）會拋出 `ERR_STRING_TOO_LONG`。大檔案請改用 [Streams（串流）](#/languages/node/core/streams)分塊處理。

### 非同步非阻塞版本（`readFile`）

```javascript
const fs = require('node:fs');

console.log('1. 開始讀取檔案');
fs.readFile('hello.txt', 'utf8', (err, data) => {
  if (err) {
    console.error('讀取失敗：', err.message);
    return;
  }
  console.log('2. 讀取結果：', data);
});
console.log('3. 繼續執行其他工作');
```

執行結果：

```text
1. 開始讀取檔案
3. 繼續執行其他工作
2. 讀取結果： 你好，Node.js！
```

觀察輸出順序：**`3` 比 `2` 先印出來！** 原因如下：
1. 主執行緒呼叫 `fs.readFile()` 後，把讀檔任務委託給 `libuv` 執行緒池。
2. 主執行緒**沒有傻等**，立刻往下印出 `3. 繼續執行其他工作`。
3. 稍後硬碟讀取完成，`libuv` 將我們傳入的回呼函式排入 Event Loop，最後主執行緒才印出 `2. 讀取結果： 你好，Node.js！`。

## 何時能用同步

- **可以使用 `Sync` 方法的情境**：
  - 伺服器**啟動前**的一次性設定檔載入（此時尚未開始接收使用者請求）。
  - 本機單人執行的 CLI 工具腳本（不涉及高併發）。
- **絕對要避免的情況**：
  - 在 HTTP 請求處理函式（Request Handler）裡呼叫任何 `*Sync()` 方法。
  - 在主執行緒執行大量 CPU 運算（如影像轉檔、龐大 JSON 同步解析、未交由背景處理的複雜加密、效能低落的正規表達式 ReDoS）。這類工作應交由 [`worker_threads`](#/languages/node/scaling/multicore) 處理。
