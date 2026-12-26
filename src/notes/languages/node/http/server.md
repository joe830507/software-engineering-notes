# 用 node:http 建立伺服器

在安裝 Express 或任何框架之前，先用 Node.js **完全內建**的 `node:http` 模組親手蓋一台伺服器。只有真正寫過一次，你才會看懂所有 Node.js Web 框架在底層幫你做了什麼。

> 範例以 ES Modules 撰寫：請在 `package.json` 設定 `"type": "module"`，或使用 `.mjs` 副檔名。原生模組範例以 Node.js v24.15.0 實測。

## 三大核心物件

```mermaid
flowchart LR
    C["客戶端 HTTP 請求"] --> SRV["http.Server (EventEmitter)"]
    SRV -->|"觸發 'request' 事件"| CB["callback(req, res)"]
    REQ["req: http.IncomingMessage<br/>(Readable Stream)"] -.-> CB
    RES["res: http.ServerResponse<br/>(Writable Stream)"] -.-> CB
    CB -->|"寫入狀態碼、Headers 與 Body"| OUT["客戶端 HTTP 回應"]
```

- **`http.createServer(requestListener)`**：建立一個 `http.Server` 實例，並自動幫它監聽 `'request'` 事件（`http.Server` 繼承自 [`EventEmitter`](#/languages/node/core/events)）。
- **`req`（`http.IncomingMessage`）**：代表進來的 HTTP 請求，本質上是一個 **Readable Stream（可讀取串流）**。常用屬性：`req.method`、`req.url`、`req.headers`、`req.httpVersion`。
- **`res`（`http.ServerResponse`）**：代表要送出的 HTTP 回應，本質上是一個 **Writable Stream（可寫入串流）**。常用屬性與方法：`res.statusCode`、`res.setHeader()`、`res.writeHead()`、`res.write()`、`res.end()`、`res.headersSent`。

## 最小可用伺服器

建立專案資料夾 `ch5-http-demo/`，先初始化 `package.json` 並加上 `"type": "module"`：

```json
{
  "name": "ch5-http-demo",
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "dev": "node --watch server.js"
  }
}
```

建立 `server.js`：

```javascript
import http from 'node:http';

const PORT = Number(process.env.PORT) || 3000;
const HOST = '127.0.0.1';

const server = http.createServer((req, res) => {
  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.end(`哈囉！你用 ${req.method} 請求了 ${req.url}\n`);
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`連接埠 ${PORT} 已被其他程式佔用，請更換 PORT`);
  } else {
    console.error('伺服器啟動失敗：', err);
  }
  process.exitCode = 1;
});

server.listen(PORT, HOST, () => {
  console.log(`伺服器已啟動：http://${HOST}:${PORT}`);
});
```

執行 `npm run dev` 後（透過`node --watch`，改完存檔會自動重啟伺服器），打開瀏覽器造訪 `http://127.0.0.1:3000/hello`，就會看到：

```text
哈囉！你用 GET 請求了 /hello
```

### `HOST` 綁定 `'127.0.0.1'` vs `'0.0.0.0'` 的差別

| `listen` 的 host | 誰可以連進來？ | 常見情境 |
| :--- | :--- | :--- |
| **`'127.0.0.1'`**（localhost） | 只有**你這台電腦自己** | 本機開發測試，安全性較高 |
| **`'0.0.0.0'`**（或容器環境省略） | 所有網路介面（含區網其他裝置、Docker 宿主機） | 部署在雲端主機或 Docker 容器內 |

> **小提醒**：Node.js 的 `res.end()` 一定**必須呼叫**！否則客戶端瀏覽器會一直轉圈圈等待回應，直到逾時斷線。

## 回傳純文字、HTML 與 JSON

設定回應 Headers 有兩種常見寫法，效果幾乎相同：

```javascript
// 寫法 A：分開設定（較彈性，可在呼叫 res.end() 前動態增減 Header）
res.statusCode = 200;
res.setHeader('Content-Type', 'application/json; charset=utf-8');
res.setHeader('X-Powered-By', 'Node.js');
res.end(JSON.stringify({ message: '成功' }));

// 寫法 B：一次寫入狀態碼與所有 Headers（適合已經決定好回應時使用）
res.writeHead(200, {
  'Content-Type': 'text/html; charset=utf-8',
});
res.end('<h1>你好，Node.js！</h1>');
```

### 兩個極容易踩的坑

1. **中文變亂碼 → 忘了加 `charset=utf-8`**：回傳純文字（`text/plain`）或 HTML（`text/html`）時，務必帶上 `; charset=utf-8`，否則部分瀏覽器可能用錯誤編碼解析中文。JSON 雖然依 RFC 8259 預設就是 UTF-8，但習慣上加上 `; charset=utf-8` 也最清晰相容。
2. **`ERR_HTTP_HEADERS_SENT` → 回應已經送出卻又再設定 Header 或呼叫第二次 `res.end()`**：
   ```javascript
   // ❌ 常見錯誤：呼叫 sendJson 後忘記 return，程式繼續往下跑又執行了一次 res.end()！
   if (req.url === '/hello') {
     res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
     res.end('Hello');
     // 忘了寫 return！
   }
   res.writeHead(404); // 💥 Error [ERR_HTTP_HEADERS_SENT]: Cannot write headers after they are sent to the client
   res.end('Not Found');
   ```
   **解法**：每次送出回應的分支結尾，一律明確加上 **`return;`**！

## 解析 URL 與 Query String

在原生 `node:http` 中，`req.url` 只是一個原始字串，例如 `'/api/notes?done=false&tag=http&tag=backend'`——它**沒有**幫你把「路徑」跟「查詢參數」分開！

請使用現代標準的 **WHATWG `URL` API**（已掛在全域，無須 `import`），**不要再使用已棄用（Legacy）的 `url.parse()`**：

```javascript
const url = new URL(req.url || '/', 'http://localhost');

console.log(url.pathname);                 // '/api/notes'
console.log(url.search);                   // '?done=false&tag=http&tag=backend'
console.log(url.searchParams.get('done')); // 'false'（找不到回傳 null）
console.log(url.searchParams.getAll('tag')); // ['http', 'backend']（處理重複 key！）
```

> **為什麼這裡的 base 用固定字串 `'http://localhost'`，而不是 `req.headers.host`？**
> 1. `new URL()` 第一個參數如果是相對路徑（像 `'/api/notes'`），就**必須**提供第二個參數（`base`）才能構成合法 URL。
> 2. 客戶端傳來的 `Host` Header 是**外部不可信輸入**（可能被偽造或格式異常導致拋錯）；若你只需要拆解 `pathname` 與 `searchParams`，給一個固定的 `'http://localhost'` 最簡單也最安全。另外仍建議把 `new URL()` 包在 `try...catch` 裡，防止惡意畸形 `req.url` 導致例外。

> **小提醒**：`url.searchParams.get('page')` 回傳的值**永遠是字串或 `null`**！要拿來做分頁計算時記得用 `Number(...)` 轉型並驗證合理範圍。

## 接收 Request Body

這是初學者用原生 `node:http` 最驚訝的地方：**`req` 身上根本沒有 `req.body` 屬性！**

原因很符合 Node.js 的非阻塞精神：
- Request Body 可能只有 20 bytes 的 JSON，也可能是 **500 MB 的影片檔**。
- Node.js 不會等整個檔案傳完才呼叫你的回呼函式，而是把 `req` 設計成 **Readable Stream**，網路每收到一塊資料（`chunk`，型別是 **`Buffer`**）就通知你一次。

### 寫法比較與 UTF-8 中文截斷陷阱

許多舊教學會寫 `let body = ''; req.on('data', (chunk) => body += chunk);`，這在傳送純英文時沒事，但遇到**中文字或 Emoji** 時有個隱蔽的 Bug：

一個中文字在 UTF-8 中佔 **3 個 bytes**，如果剛好在網路封包邊界被切成「前 2 bytes」和「後 1 byte」兩個 `Buffer`，直接用 `+=` 強制各自轉字串就會變成 **亂碼替代字元**（U+FFFD）！

來親眼驗證（於 Node.js `v24.15.0` 實測）：

```javascript
const buf = Buffer.from('你', 'utf8'); // <Buffer e4 bd a0>（3 bytes）
const c1 = buf.subarray(0, 2);
const c2 = buf.subarray(2);

console.log('Bytes:', buf);
console.log('Naive += :', '' + c1 + c2);
console.log('Buffer.concat:', Buffer.concat([c1, c2]).toString('utf8'));
```

實際輸出：

```text
Bytes: <Buffer e4 bd a0>
Naive += : （兩組亂碼替代字元 U+FFFD）
Buffer.concat: 你
```

**正確做法**：把收到的 `Buffer` 片段存進陣列，等資料流結束後再用 **`Buffer.concat(chunks).toString('utf8')`** 一次解碼！而且實務上**一定要加上大小上限**（例如 1 MB），避免惡意客戶端傳送超大 Body 把伺服器記憶體塞爆（OOM）。

### 兩種安全讀取 JSON Body 的寫法

**寫法 A：傳統事件監聽（`req.on('data' / 'end' / 'error')`）**

```javascript
function readJsonBodyWithEvents(req, maxBytes = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;
    let aborted = false;

    req.on('data', (chunk) => {
      if (aborted) return;
      totalBytes += chunk.length;
      if (totalBytes > maxBytes) {
        aborted = true;
        chunks.length = 0; // 釋放已暫存的內容；後續資料照樣讀取但直接丟棄
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (aborted) {
        // 讀完才回報錯誤，客戶端才能穩定收到 413（⚠️ 會讀完超大型 Body，有頻寬／CPU 消耗風險）
        const err = new Error('請求內容過大（超過 1 MB 上限）');
        err.statusCode = 413;
        reject(err);
        return;
      }
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw.trim()) {
        resolve(null);
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        const err = new Error('無效的 JSON 格式');
        err.statusCode = 400;
        reject(err);
      }
    });

    req.on('error', reject);
  });
}
```

> **安全提醒（寫法 A 與 B 都適用）**：超過上限後，程式仍會把客戶端送來的超大型 Body **全部讀完再丟棄**（不會占用記憶體），面對惡意大流量攻擊時仍有頻寬與 CPU 消耗風險；實務上建議使用框架內建的 Body Parser（或搭配反向代理層的 Body 大小限制）安全處理。

**寫法 B：現代推薦（`for await...of` 搭配 `async / await`）**

因為 Node.js 的 Readable Stream 實作了非同步迭代器（Async Iterable），用 `for await` 寫起來精簡、直覺非常多：

```javascript
const MAX_BODY_BYTES = 1024 * 1024; // 1 MB

async function readJsonBody(req) {
  const chunks = [];
  let totalBytes = 0;

  // 超過上限時不要在迴圈中提早 throw：Body 還沒讀完就回應並關閉連線，
  // 客戶端常會收不到 413，而是出現 ECONNRESET（socket hang up）
  for await (const chunk of req) {
    totalBytes += chunk.length;
    if (totalBytes > MAX_BODY_BYTES) {
      chunks.length = 0; // 釋放已暫存的內容，後續資料直接丟棄
      continue;
    }
    chunks.push(chunk);
  }
  if (totalBytes > MAX_BODY_BYTES) {
    const err = new Error('請求內容過大（超過 1 MB 上限）');
    err.statusCode = 413;
    throw err;
  }

  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw.trim()) {
    return null;
  }

  try {
    return JSON.parse(raw);
  } catch {
    const err = new Error('無效的 JSON 格式');
    err.statusCode = 400;
    throw err;
  }
}
```

> **補充**：有些教學會在 Body 還沒讀完時就回 `413`，並加上 `'Connection': 'close'`。以 Node.js v24.15.0 在 Windows 本機實測，請求達 3 MB 以上時，用 `fetch()` 或 `http.request()` 的客戶端都會收到 `ECONNRESET`，看不到 `413`。因此這裡採用「讀完丟棄，再回應」的寫法。

> **提示**：如果是處理「檔案上傳」等真正龐大的資料，實務上**不會**把整個檔案 `Buffer.concat` 進記憶體，而是改用 [Stream Pipeline](#/languages/node/core/streams)  直接導向硬碟或雲端物件儲存（如 S3）！

## 實戰：原生記事本 API

現在把 2.2～2.5 的所有零件組起來，建立一支不依賴任何第三方套件、能實際運作的 `notes-raw-server.js`：

```javascript
// notes-raw-server.js（ESM + 純 node:http）
import http from 'node:http';

const PORT = Number(process.env.PORT) || 3000;
const HOST = '127.0.0.1';
const MAX_BODY_BYTES = 1024 * 1024; // 1 MB

// 暫存於記憶體的假資料（重啟伺服器就會重置，之後可換成真正的資料庫）
const notes = [
  { id: 1, title: '學會 HTTP 協定', done: true },
  { id: 2, title: '用 node:http 寫 API', done: false },
];
let nextId = 3;

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    ...extraHeaders,
  });
  res.end(JSON.stringify(payload));
}

function sendHtml(res, statusCode, html) {
  res.writeHead(statusCode, {
    'Content-Type': 'text/html; charset=utf-8',
  });
  res.end(html);
}

async function readJsonBody(req) {
  const chunks = [];
  let totalBytes = 0;

  // 超過上限後繼續讀取但不保存，讀完才拋出 413，避免客戶端出現 ECONNRESET
  for await (const chunk of req) {
    totalBytes += chunk.length;
    if (totalBytes > MAX_BODY_BYTES) {
      chunks.length = 0; // 釋放已暫存的內容，後續資料直接丟棄
      continue;
    }
    chunks.push(chunk);
  }
  if (totalBytes > MAX_BODY_BYTES) {
    const err = new Error('請求內容過大（超過 1 MB 上限）');
    err.statusCode = 413;
    throw err;
  }

  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw.trim()) {
    return null;
  }

  try {
    return JSON.parse(raw);
  } catch {
    const err = new Error('無效的 JSON 格式');
    err.statusCode = 400;
    throw err;
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const method = req.method ?? 'GET';
    let url;
    try {
      url = new URL(req.url || '/', 'http://localhost');
    } catch {
      sendJson(res, 400, { error: '無效的請求 URL' });
      return;
    }
    const pathname = url.pathname;

    // 1. 首頁：回傳 HTML
    if (method === 'GET' && pathname === '/') {
      sendHtml(
        res,
        200,
        '<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8"><title>Notes API</title></head><body><h1>歡迎使用原生 HTTP Notes API</h1></body></html>'
      );
      return;
    }

    // 2. 取得列表：支援 ?done=true / false 篩選
    if (method === 'GET' && pathname === '/api/notes') {
      const doneParam = url.searchParams.get('done');
      let result = notes;
      if (doneParam === 'true' || doneParam === 'false') {
        const isDone = doneParam === 'true';
        result = notes.filter((n) => n.done === isDone);
      }
      sendJson(res, 200, { data: result });
      return;
    }

    // 3. 新增記事
    if (method === 'POST' && pathname === '/api/notes') {
      const body = await readJsonBody(req);
      if (!body || typeof body.title !== 'string' || !body.title.trim()) {
        sendJson(res, 400, { error: '請提供非空的 title 欄位' });
        return;
      }
      const newNote = { id: nextId++, title: body.title.trim(), done: false };
      notes.push(newNote);
      sendJson(res, 201, { data: newNote });
      return;
    }

    // 4. 單筆資源路由：手動用正則解析 /api/notes/:id
    const idMatch = pathname.match(/^\/api\/notes\/(\d+)$/);
    if (idMatch) {
      const id = Number(idMatch[1]);
      const index = notes.findIndex((n) => n.id === id);

      if (index === -1) {
        sendJson(res, 404, { error: `找不到 id 為 ${id} 的記事` });
        return;
      }

      if (method === 'GET') {
        sendJson(res, 200, { data: notes[index] });
        return;
      }

      if (method === 'PATCH') {
        const body = await readJsonBody(req);
        if (!body || typeof body !== 'object' || Array.isArray(body)) {
          sendJson(res, 400, { error: '請提供有效的更新內容' });
          return;
        }
        if (typeof body.title === 'string') {
          const trimmed = body.title.trim();
          if (!trimmed) {
            sendJson(res, 400, { error: 'title 不可為空字串' });
            return;
          }
          notes[index].title = trimmed;
        }
        if (typeof body.done === 'boolean') {
          notes[index].done = body.done;
        }
        sendJson(res, 200, { data: notes[index] });
        return;
      }

      if (method === 'DELETE') {
        notes.splice(index, 1);
        res.writeHead(204);
        res.end();
        return;
      }

      // 依 RFC 9110，405 Method Not Allowed 必須附上 Allow 標頭告知支援的方法
      sendJson(
        res,
        405,
        { error: `不支援的 HTTP 方法：${method}` },
        { Allow: 'GET, PATCH, DELETE' }
      );
      return;
    }

    // 5. 未匹配的路由回傳 404
    sendJson(res, 404, { error: '找不到對應的路由' });
  } catch (err) {
    if (res.headersSent) {
      res.destroy(err);
      return;
    }
    const statusCode = err.statusCode || 500;
    const message = statusCode < 500 ? err.message : '伺服器內部錯誤';
    sendJson(res, statusCode, { error: message });
  }
});

server.on('error', (err) => {
  console.error('伺服器錯誤：', err);
  process.exitCode = 1;
});

server.listen(PORT, HOST, () => {
  console.log(`Notes API 已啟動：http://${HOST}:${PORT}`);
});
```

### 實測驗證輸出（Node.js `v24.15.0` + `fetch()` 探測）

```text
[GET /] 200 text/html; charset=utf-8 -> <!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8"><title>Notes API</title></head><body><h1>歡迎使用原生 HTTP Notes API</h1></body></html>
[GET /api/notes] 200 application/json; charset=utf-8 -> {"data":[{"id":1,"title":"學會 HTTP 協定","done":true},{"id":2,"title":"用 node:http 寫 API","done":false}]}
[GET /api/notes?done=false] 200 application/json; charset=utf-8 -> {"data":[{"id":2,"title":"用 node:http 寫 API","done":false}]}
[POST /api/notes] 201 application/json; charset=utf-8 -> {"data":{"id":3,"title":"認識 Express 與中介軟體","done":false}}
[GET /api/notes/3] 200 application/json; charset=utf-8 -> {"data":{"id":3,"title":"認識 Express 與中介軟體","done":false}}
[PATCH /api/notes/3] 200 application/json; charset=utf-8 -> {"data":{"id":3,"title":"認識 Express 與中介軟體","done":true}}
[POST bad JSON] 400 application/json; charset=utf-8 -> {"error":"無效的 JSON 格式"}
[DELETE /api/notes/3] 204 null -> 
[GET /api/notes/999] 404 application/json; charset=utf-8 -> {"error":"找不到 id 為 999 的記事"}
[PUT /api/notes/1] 405 application/json; charset=utf-8 -> {"error":"不支援的 HTTP 方法：PUT"}
[GET /unknown] 404 application/json; charset=utf-8 -> {"error":"找不到對應的路由"}
```

*(註：上表 `204 null` 是因 `204 No Content` 沒有 Body，因此伺服器沒有送出 `Content-Type` Header；`405 Method Not Allowed` 則會另附 `Allow: GET, PATCH, DELETE` Header。)*

## 優雅關閉

當你在終端機按下 `Ctrl + C`（`SIGINT`），或雲端平台準備更新容器發送 `SIGTERM` 時，直接強殺行程會把正在處理到一半的請求硬生生切斷。實務上應監聽訊號並呼叫 `server.close()`——它會**停止接收新連線，等手上進行中的請求處理完畢後才結束**：

```javascript
let isShuttingDown = false;

// 關閉期間的回應都加上 Connection: close，請客戶端不要再沿用這條 keep-alive 連線
server.prependListener('request', (req, res) => {
  if (isShuttingDown) res.setHeader('Connection', 'close');
});

function shutdown(signal) {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`\n收到 ${signal}，準備優雅關閉伺服器...`);
  server.close(() => {
    console.log('所有連線已結束，伺服器安全關閉。');
    process.exitCode = 0;
  });

  // server.close() 只會關閉「當下」閒置的連線；處理中的請求完成後，連線會再度閒置，因此定期清理
  setInterval(() => server.closeIdleConnections(), 500).unref();

  // 保險絲：8 秒內仍關不掉就強制結束，避免行程永遠不退出（需小於 docker stop 等外部等待時間，例如 10 秒）
  setTimeout(() => {
    console.error('優雅關閉逾時（8 秒），強制結束行程。');
    process.exit(1);
  }, 8_000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
```
