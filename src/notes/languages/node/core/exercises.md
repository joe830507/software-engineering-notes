# 核心模組練習

先自己動手寫完、執行過，再切到「參考解答」核對。

## 判斷 `path.join()` 與 `path.resolve()` 的輸出

### 題目

假設在 **Linux** 環境下，目前終端機工作目錄（`process.cwd()`）是 `/app/server`，請**不執行程式**先推演下列四行的輸出：

```javascript
const path = require('node:path');

console.log(path.join('logs', '2026', '../2025', 'app.log'));
console.log(path.join('/app', '/static', 'logo.png'));
console.log(path.resolve('data', 'users.json'));
console.log(path.resolve('/app', '/etc', 'hosts'));
```

### 參考解答

```text
logs/2025/app.log
/app/static/logo.png
/app/server/data/users.json
/etc/hosts
```

解析：
1. `path.join` 單純拼接並正規化 `../`，因為第一段是相對路徑，所以結果仍是相對路徑 `logs/2025/app.log`。
2. `path.join` 不會因中間出現 `/static` 而覆蓋前面，直接串成 `/app/static/logo.png`。
3. `path.resolve` 遇到全都是相對路徑，會在前方補上工作目錄 `/app/server`。
4. `path.resolve` 遇到 `/etc` 開頭的 `/` 時會重設根目錄，覆蓋前面的 `/app`，結果為 `/etc/hosts`。

## 用 `EventEmitter` 實作下載通知器

### 題目

請建立一個繼承 `EventEmitter` 的 `FileDownloader` 類別，實作 `start(filename, shouldFail = false)` 方法：
1. 開始時觸發 `'start'` 事件並傳入 `filename`。
2. 若 `shouldFail` 為 `true`，觸發 `'error'` 事件並傳入一個 `Error` 物件後提前結束。
3. 否則依序觸發 `'progress'`（`50`、`100`）與 `'done'`（`filename`）。
4. 測試端使用 **`.once()`** 監聽 `'start'`，使用 **`.on()`** 監聽 `'progress'`、`'done'` 與 `'error'`，並先後呼叫 `start('photo.png')` 與 `start('broken.zip', true)`。

### 參考解答

```javascript
const { EventEmitter } = require('node:events');

class FileDownloader extends EventEmitter {
  start(filename, shouldFail = false) {
    this.emit('start', filename);
    if (shouldFail) {
      this.emit('error', new Error(`下載 ${filename} 失敗：網路中斷`));
      return;
    }
    this.emit('progress', 50);
    this.emit('progress', 100);
    this.emit('done', filename);
  }
}

const dl = new FileDownloader();
dl.once('start', (name) => console.log(`[通知] 開始下載：${name}`));
dl.on('progress', (pct) => console.log(`[進度] ${pct}%`));
dl.on('done', (name) => console.log(`[完成] ${name}`));
dl.on('error', (err) => console.error(`[錯誤] ${err.message}`));

dl.start('photo.png');
dl.start('broken.zip', true);
```

實測輸出（注意：第二次呼叫的 `'start'` 因為是用 `.once()` 註冊，不會再觸發！）：

```text
[通知] 開始下載：photo.png
[進度] 50%
[進度] 100%
[完成] photo.png
[錯誤] 下載 broken.zip 失敗：網路中斷
```

## 目錄掃描與檔案大小統計工具

### 題目

請使用 `node:fs/promises` 與 `node:path`，撰寫一個 `summarizeDir(targetDir)` 非同步函式：
1. 讀取 `targetDir` 內的所有項目（使用 `{ withFileTypes: true }`）。
2. 只統計**檔案**（忽略子資料夾），依**副檔名**分組（無副檔名歸類為 `'(無副檔名)'`）。
3. 記錄每組的檔案數量（`count`）與總位元組大小（`bytes`，透過 `fs.stat()` 取得）。

### 參考解答

```javascript
const fs = require('node:fs/promises');
const path = require('node:path');

async function summarizeDir(targetDir) {
  const entries = await fs.readdir(targetDir, { withFileTypes: true });
  const stats = {};

  for (const entry of entries) {
    if (!entry.isFile()) continue;

    const fullPath = path.join(targetDir, entry.name);
    const info = await fs.stat(fullPath);
    const ext = path.extname(entry.name) || '(無副檔名)';

    stats[ext] = stats[ext] || { count: 0, bytes: 0 };
    stats[ext].count += 1;
    stats[ext].bytes += info.size;
  }

  return stats;
}

// 測試（例如掃描本腳本所在資料夾）
summarizeDir(__dirname).then(console.log).catch(console.error);
```

實測輸出範例（含中文 `'你好世界'` 的 `.md` 檔佔 12 bytes、純英文 `'Node.js'` 的 `.txt` 檔佔 7 bytes）：

```text
{
  '.log': { count: 2, bytes: 198 },
  '.gz': { count: 1, bytes: 103 },
  '.txt': { count: 1, bytes: 7 },
  '.md': { count: 1, bytes: 12 }
}
```

## 串流日誌過濾器＋Gzip 壓縮（安全處理跨 Chunk 邊界）

### 題目

假設有一份極大的 `server.log`（甚至包含中文字且最後一行沒有換行符號）。請撰寫一個繼承 `Transform` 的 `ErrorLineFilter` 串流類別，並搭配 `node:stream/promises` 的 `pipeline()` 與 `zlib.createGzip()`：
1. 只保留包含指定關鍵字（例如 `'ERROR'`）的整行內容。
2. 正確處理「單行或中文字被切在兩個 chunk 之間」以及「最後一行沒有換行符號」的情況（提示：使用 `node:string_decoder` 的 `StringDecoder` 與 `_flush()`）。
3. 刻意將讀取串流的 `highWaterMark` 設成極小的 `7` bytes 進行壓力測試，再解壓縮驗證內容沒有亂碼或漏行！

### 參考解答

```javascript
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { StringDecoder } = require('node:string_decoder');
const zlib = require('node:zlib');

class ErrorLineFilter extends Transform {
  constructor(keyword) {
    super();
    this.keyword = keyword;
    this.decoder = new StringDecoder('utf8');
    this.remainder = '';
  }

  _transform(chunk, _encoding, callback) {
    const text = this.remainder + this.decoder.write(chunk);
    const lines = text.split(/\r?\n/);
    // 最後一段可能還沒遇到換行符號，暫存給下一個 chunk 接著拼！
    this.remainder = lines.pop() ?? '';

    for (const line of lines) {
      if (line.includes(this.keyword)) {
        this.push(line + '\n');
      }
    }
    callback();
  }

  _flush(callback) {
    // 檔案讀到結尾時，把最後殘留的位元組與最後一行處理完畢
    const tail = this.remainder + this.decoder.end();
    if (tail && tail.includes(this.keyword)) {
      this.push(tail + '\n');
    }
    callback();
  }
}

async function run() {
  const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'node-ch4-ex-'));
  try {
    const input = path.join(tmpDir, 'server.log');
    const outputGz = path.join(tmpDir, 'filtered.log.gz');
    const outputTxt = path.join(tmpDir, 'filtered.log');

    await fsp.writeFile(
      input,
      'INFO 系統啟動\nERROR 資料庫連線失敗\nWARN 記憶體偏高\nERROR 驗證金鑰過期（最後一行無換行）',
      'utf8'
    );

    await pipeline(
      fs.createReadStream(input, { highWaterMark: 7 }), // 刻意切碎中文與行邊界
      new ErrorLineFilter('ERROR'),
      zlib.createGzip(),
      fs.createWriteStream(outputGz)
    );

    await pipeline(
      fs.createReadStream(outputGz),
      zlib.createGunzip(),
      fs.createWriteStream(outputTxt)
    );

    console.log('Filtered output:\n' + (await fsp.readFile(outputTxt, 'utf8')));
  } finally {
    await fsp.rm(tmpDir, { recursive: true, force: true });
  }
}

run().catch(console.error);
```

實測輸出（即使每 7 bytes 切一刀，中文字與無換行尾行仍完全正確！）：

```text
Filtered output:
ERROR 資料庫連線失敗
ERROR 驗證金鑰過期（最後一行無換行）
```
