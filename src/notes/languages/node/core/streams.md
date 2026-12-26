# Streams 串流

學會了 `EventEmitter`、`fs` 與 `Buffer` 後，我們終於要迎來 Node.js 最具威力的核心概念之一：**Streams（串流）**。

> 範例以 CommonJS 撰寫，並以 Node.js v24.15.0 實測。專案若設定了 `"type": "module"`，請把範例存成 `.cjs` 執行，或把 `require()` 改寫成 `import`。

## 為什麼不能一次讀進記憶體

想像要把一個泳池的水移到另一個泳池：
- **`fs.readFile()`（水桶一次搬完）**：你要造一個**跟整座泳池一樣大的超級巨桶**，把水一次全部裝起來才開始倒。遇到 1 GB 的影片檔，只要同時有 **100 位使用者**下載，伺服器就需要 **100 GB 以上的記憶體**，瞬間 **OOM（Out of Memory）當機**！而且第一位使用者必須等整整 1 GB 都讀進記憶體後，才能收到第 1 個位元組，延遲極高。
- **Streams（接水管細水長流）**：你在兩個泳池間接一條水管，每次只流動一小杯水（**Chunk／資料塊**）。讀取檔案時，Node.js 的 `fs.createReadStream()` 預設一次只讀取 **64 KiB（65,536 bytes）** 的緩衝區（`highWaterMark`）。就算檔案是 10 GB，記憶體佔用依然保持極低且穩定，而且使用者能**立刻**開始接收第一批資料（就像串流看 Netflix 不必等整部電影下載完才播放）。

```mermaid
flowchart LR
    subgraph Bad["❌ readFile()：整份載入記憶體"]
        D1["1 GB 檔案"] --> M1["記憶體一次吃下 1 GB"] --> C1["才開始傳送給客戶端"]
    end

    subgraph Good["✅ Stream：分塊連續傳輸"]
        D2["1 GB 檔案"] -->|"64 KB chunk"| M2["極小固定緩衝區"] -->|"邊讀邊傳"| C2["客戶端立即收到資料"]
    end
```

## 四種串流

Node.js 的 **`node:stream`** 模組定義了四種核心串流類型，它們**全都繼承自 `EventEmitter`**：

| 串流類型 | 中文意義 | 資料流方向 | 內建代表範例 | 常見用途 |
| :--- | :--- | :--- | :--- | :--- |
| **`Readable`** | 可讀串流 | 資料從來源**流出來** → 程式讀取 | `fs.createReadStream()`、HTTP 請求 `req`、`process.stdin` | 讀取大檔案、接收上傳內容、讀取命令列輸入 |
| **`Writable`** | 可寫串流 | 程式寫入 → 資料**流進去**目的地 | `fs.createWriteStream()`、HTTP 回應 `res`、`process.stdout` | 寫入大檔案／Log、傳回 HTTP 回應、輸出終端機 |
| **`Duplex`** | 雙工串流 | **同時可讀又可寫**，但兩方向**彼此獨立** | `net.Socket`（TCP 連線）、WebSocket | 聊天室連線、雙向網路通訊（像雙向對講／電話） |
| **`Transform`** | 轉換串流 | 一種特殊的 `Duplex`：**輸出是由輸入計算轉換而來** | `zlib.createGzip()`、`crypto.createCipheriv()` | 邊讀邊壓縮／解壓、加密／解密、文字濾鏡、CSV 解析 |

## Readable

讀取可讀串流有兩種最常用的方式：**事件監聽**與現代的 **`for await...of` 非同步迭代**。

### 寫法 A：監聽 `'data'`、`'end'`、`'error'` 事件

```javascript
const fs = require('node:fs');

const readStream = fs.createReadStream('large.log', {
  encoding: 'utf8',       // 設為 utf8 後，Node.js 會安全處理跨 chunk 的多國語言字元！
  highWaterMark: 64 * 1024, // 每次緩衝讀取大小（fs.createReadStream 預設就是 65536 bytes）
});

readStream.on('data', (chunk) => {
  console.log(`收到一塊資料，長度：${chunk.length}`);
});

readStream.on('end', () => {
  console.log('整份檔案已讀取完畢！');
});

readStream.on('error', (err) => {
  // 別忘了監聽 error，否則檔案不存在時程式會直接崩潰！
  console.error('讀取發生錯誤：', err.message);
});
```

> **補充概念：Flowing（流動）vs Paused（暫停）模式**
> 可讀串流剛建立時處於 **Paused 模式**；一旦你掛上 `'data'` 監聽器、呼叫 `.pipe()` 或 `.resume()`，就會自動切換到 **Flowing 模式**，資料會源源不絕推送出來。你也可以隨時用 `.pause()` / `.resume()` 暫停或恢復。

### 寫法 B：現代 `for await...of` 寫法（推薦！）

所有 Node.js `Readable` 串流都支援非同步迭代，可以搭配 `async`/`await` 與 `try...catch` 寫得非常簡潔：

```javascript
const fs = require('node:fs');

async function countChunks(filePath) {
  const stream = fs.createReadStream(filePath, { encoding: 'utf8' });
  let totalChunks = 0;

  try {
    for await (const chunk of stream) {
      totalChunks += 1;
      // 注意：1 個 chunk 是一個緩衝區塊，不等於 1 行文字（逐行切割見「Transform」分頁與串流日誌過濾器練習）
      // 可直接在這裡使用 await 做非同步處理，不會一次把所有 chunk 堆爆記憶體！
    }
    console.log('讀取完成，共處理區塊數：', totalChunks);
  } catch (err) {
    console.error('串流讀取失敗：', err.message);
  }
}
```

## Writable 與背壓

```javascript
const fs = require('node:fs');

const writeStream = fs.createWriteStream('output.log', { encoding: 'utf8' });

writeStream.on('finish', () => {
  console.log('所有資料已寫入底層系統完成！');
});

writeStream.on('error', (err) => {
  console.error('寫入發生錯誤：', err.message);
});

writeStream.write('第一行紀錄\n');
writeStream.write('第二行紀錄\n');
writeStream.end('最後一行紀錄\n'); // 呼叫 .end() 代表「寫完了」，才會觸發 'finish' 事件！
```

### 什麼是背壓（Backpressure）？

想像**讀取速度是 500 MB/s（SSD）**，但**寫入速度只有 10 MB/s（慢速網路或遠端硬碟）**。如果讀取端不管三七二十一一直猛倒資料，寫入端的內部緩衝區很快就會塞爆、導致記憶體飆高甚至當機——這個「下游消化不及，必須叫上游慢一點」的機制就叫做 **背壓（Backpressure）**。

`writeStream.write(chunk)` 其實有一個布林回傳值：
- 回傳 **`true`**：緩衝區還有空間，可以繼續寫。
- 回傳 **`false`**：緩衝區已經滿了（超過 `highWaterMark`）！**此時你應該先停下來，等待 `'drain'` 事件觸發後再繼續寫入**：

```javascript
const { once } = require('node:events');

if (!writeStream.write(chunk)) {
  // 緩衝區滿了，搭配 events.once() 等待 'drain' 事件表示消化完畢
  // 若期間觸發 'error' 會自動轉為 reject，避免 Promise 永久掛起！
  await once(writeStream, 'drain');
}
```

> **好消息**：如果你使用下面要介紹的 **`.pipe()`** 或 **`pipeline()`**，Node.js 會**自動幫你處理背壓**（下游滿了自動 `pause()` 上游，消化完觸發 `'drain'` 再自動 `resume()` 上游）！

## Transform

`Transform` 可以「攔截流動經過的資料塊，加工處理後再往下一關送出」。以下是一個最簡單的「轉大寫」轉換串流：

```javascript
const { Transform } = require('node:stream');

const toUpperCase = new Transform({
  transform(chunk, _encoding, callback) {
    // 第一個參數是錯誤（無錯誤傳 null），第二個參數是要推送到下一關的轉換結果
    callback(null, chunk.toString('utf8').toUpperCase());
  },
});

const chunks = [];
toUpperCase.on('data', (chunk) => chunks.push(chunk));
toUpperCase.on('end', () => {
  console.log(Buffer.concat(chunks).toString('utf8'));
});

toUpperCase.write('hello ');
toUpperCase.write('node stream');
toUpperCase.end();
```

**實測輸出：**

```text
HELLO NODE STREAM
```

> **進階觀念（逐行處理大檔案時要注意！）**：
> 如果你的 `Transform` 需要「按行切割」文字，千萬別假設每個 `chunk` 都剛好停在換行符號或完整的中文字邊界！務必像[串流日誌過濾器練習](#/languages/node/core/exercises)的解法一樣，搭配 **`StringDecoder`**（安全處理被切半的 UTF-8 多位元組字元）、保留上一塊未結束的殘餘字串 **`remainder`**，並在 **`_flush(callback)`** 中把檔案最後一行推出去。

## `.pipe()` 與 `pipeline()`

你可以把多個串流像樂高積木一樣「管線化（Pipe）」串起來。

### 寫法 A：傳統 `.pipe()` 寫法

```javascript
const fs = require('node:fs');
const zlib = require('node:zlib');

// 讀取 → Gzip 壓縮 → 寫入 .gz 檔
fs.createReadStream('app.log')
  .pipe(zlib.createGzip())
  .pipe(fs.createWriteStream('app.log.gz'));
```

### ⚠️ 為什麼實務上**強烈建議不要只用 `.pipe()`**？

`.pipe()` 看起來只有 3 行很優雅，但它有一個著名的重大缺陷：**錯誤不會自動往後傳遞，也不會自動關閉／銷毀其他串流！**
如果中間的 `zlib.createGzip()` 發生錯誤，或讀取檔案不存在：
- 只在最後一個 `.on('error', ...)` 監聽是**接不到**前面串流的錯誤的（行程可能直接崩潰）！
- 就算你在每一段都手動掛上 `.on('error')`，還要自己手動呼叫每一段 `.destroy()`，否則容易造成**記憶體與檔案描述子（File Descriptor）洩漏**。

### 寫法 B：現代最佳實務 **`pipeline()`**（`node:stream/promises`）

```javascript
const fs = require('node:fs');
const zlib = require('node:zlib');
const { pipeline } = require('node:stream/promises');

async function compressFile(srcPath, destPath) {
  try {
    await pipeline(
      fs.createReadStream(srcPath),
      zlib.createGzip(),
      fs.createWriteStream(destPath)
    );
    console.log('壓縮完成！');
  } catch (err) {
    // ✅ 管線中「任一段」出錯，這裡都接得到，而且 Node.js 會自動 destroy 全部串流！
    console.error('管線處理失敗：', err.message);
  }
}
```

> **注意：`pipeline()` 不會幫你刪除輸出檔**。失敗時它只負責關閉串流，目的地可能留下 0 位元組或不完整的檔案（例如來源檔不存在時，`destPath` 仍會被建立成空檔）。若不想留下殘檔，請在 `catch` 裡加上 `await fs.promises.rm(destPath, { force: true });`。

（若處於 Callback 環境，也可以從 `node:stream` 引入 Callback 版的 `pipeline(s1, s2, s3, (err) => { ... })`。）

| 比較項目 | `.pipe()` | `pipeline()`（推薦） |
| :--- | :--- | :--- |
| **自動處理背壓（Backpressure）** | ✅ 有 | ✅ 有 |
| **自動傳遞並集中捕捉錯誤** | ❌ **無**（必須每一段各自綁定 `'error'`） | ✅ **有**（集中於單一 `catch` 或回呼） |
| **出錯或中斷時自動銷毀／釋放所有串流** | ❌ **無**（容易洩漏資源） | ✅ **有**（自動呼叫 `.destroy()` 清理） |
| **支援 `async` / `await`** | ❌ 無 | ✅ 有（`node:stream/promises`） |
| **支援 `AbortSignal` 取消傳輸** | ❌ 無 | ✅ 有（`pipeline(..., { signal })`） |

## 串流與 HTTP 伺服器

學習 [`node:http`](#/languages/node/http/server) 時，會直接看到事件、Buffer 與串流的概念合體：

```javascript
// 概念預覽（HTTP 協定、Headers 與狀態碼另有專頁介紹）
const http = require('node:http');
const fsp = require('node:fs/promises');
const { pipeline } = require('node:stream/promises');

const server = http.createServer(async (req, res) => {
  // req 是 Readable 串流，res 是 Writable 串流，server 本身繼承 EventEmitter！
  // ⚠️ 不要在檔案確定開啟前就呼叫 res.writeHead(200)，否則若檔案不存在（ENOENT）
  //    res.headersSent 已為 true，客戶端仍會收到錯誤的 200 OK。
  // ⚠️ 也不要直接把未開啟的 createReadStream() 丟進 pipeline() 後才想回傳 404——
  //    因為一旦讀取串流發生 ENOENT，pipeline() 會在進入 catch 之前先銷毀 res！
  // ✅ 先用 fsp.open() 取得 FileHandle（同時避開 TOCTOU 競態條件），成功後再寫入 200 並進入 pipeline。
  let handle;
  let streamStarted = false;
  try {
    handle = await fsp.open('large-video.mp4', 'r');
    res.writeHead(200, { 'Content-Type': 'application/octet-stream' });
    streamStarted = true;
    await pipeline(handle.createReadStream(), res); // 預設 autoClose: true，結束或出錯時會自動關閉 handle
  } catch (err) {
    if (!streamStarted) await handle?.close().catch(() => {});
    console.error('傳輸中斷：', err.message);
    if (!res.headersSent && !res.destroyed) {
      const isNotFound = err.code === 'ENOENT';
      res.statusCode = isNotFound ? 404 : 500;
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.end(isNotFound ? '找不到檔案' : '伺服器讀取檔案失敗');
    } else if (!res.destroyed) {
      // 標頭已送出且傳輸中途失敗時，不可呼叫 res.end()（否則客戶端會誤以為檔案已完整結束）
      res.destroy();
    }
  }
});
```

不用把影片整部塞進記憶體，就算同時有上百人下載，伺服器依然穩定輕巧！

## 常見陷阱

1. **混淆 `'end'` 與 `'finish'` 事件**：
   - **`Readable`** 資料讀完了會觸發 **`'end'`**。
   - **`Writable`** 資料全部寫完了會觸發 **`'finish'`**。
   - **`'close'`** 則代表底層作業系統資源（如檔案描述子、Socket）已真正關閉。
2. **忘記監聽串流的 `'error'` 事件**：如前所述，任何 `EventEmitter` 觸發未監聽的 `'error'` 都會讓整個程式崩潰；最保險的做法就是改用 **`pipeline()`** 或 **`for await...of` + `try...catch`**。
3. **只靠 `.pipe()` 處理生產環境的檔案下載或轉檔**：使用者半路按「取消下載」或磁碟空間滿時，未銷毀的 `ReadStream` 會造成檔案鎖死或記憶體洩漏。
4. **未處理跨 Chunk 的 UTF-8 字元被切半**：讀純文字時記得在 `createReadStream` 傳入 `{ encoding: 'utf8' }`，或在自訂 `Transform` 中使用 `StringDecoder`。
