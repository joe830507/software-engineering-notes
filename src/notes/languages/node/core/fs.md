# 檔案系統：fs

後端應用程式經常需要讀取設定檔、儲存上傳圖片、匯出 CSV 報表或記錄日誌。Node.js 內建的 **`node:fs`** 提供了完整的跨平台檔案與資料夾操作能力。

> 範例以 CommonJS 撰寫，並以 Node.js v24.15.0 實測。專案若設定了 `"type": "module"`，請把範例存成 `.cjs` 執行，或把 `require()` 改寫成 `import`。

## 三套 API 比較

為了相容歷史並擁抱現代語法，`node:fs` 同時提供三種呼叫方式：

| 風格 | 引入方式 | 範例寫法 | 阻塞主執行緒？ | 適用時機 |
| :--- | :--- | :--- | :--- | :--- |
| **Promise API（首選！）** | `require('node:fs/promises')` | `await fs.readFile('a.txt', 'utf8')` | **否** | **絕大多數現代專案首選**：可讀性最高、可搭配 `async`/`await` 與 `try...catch` |
| **Callback API** | `require('node:fs')` | `fs.readFile('a.txt', 'utf8', (err, data) => {})` | **否** | 維護舊專案，或搭配 `createReadStream` 等串流 API 時同時使用 |
| **同步 Sync API** | `require('node:fs')` | `fs.readFileSync('a.txt', 'utf8')` | **是（Blocking）** | 僅限**伺服器啟動前**載入設定檔，或**單機 CLI 腳本**；**嚴禁**用於 HTTP 請求處理中！ |

> 除了以下示範的「一次讀寫整個檔案」方法之外，若檔案很大（例如數百 MB 的影片、資料庫備份或 log），請改用 [Streams（串流）](#/languages/node/core/streams) API，以免撐爆記憶體。

## 檔案操作

### 讀取檔案：`readFile()`

```javascript
const fs = require('node:fs/promises');
const path = require('node:path');

async function readExamples() {
  const filePath = path.join(__dirname, 'app.log');

  // ⚠️ 不傳編碼參數 → 回傳的是二進位 Buffer 物件！
  const rawBuffer = await fs.readFile(filePath);
  console.log('是否為 Buffer：', Buffer.isBuffer(rawBuffer), '位元組數：', rawBuffer.length);

  // ✅ 傳入 'utf8' → 回傳一般字串（處理純文字、JSON、HTML 必加）
  const text = await fs.readFile(filePath, 'utf8');
  console.log('文字內容：\n', text);
}
```

### 寫入與附加檔案：`writeFile()` 與 `appendFile()`

```javascript
const fs = require('node:fs/promises');

async function writeExamples(filePath) {
  // writeFile：檔案不存在會自動建立；已存在則「直接覆蓋全部內容」！
  await fs.writeFile(filePath, 'INFO 啟動成功\n', 'utf8');

  // appendFile：保留原本內容，把新文字「接在檔案最後面」（適合寫 log）
  await fs.appendFile(filePath, 'ERROR 連線逾時\nINFO 重新連線\n', 'utf8');
}
```

> **輸出範例**（先對 `path.join(__dirname, 'app.log')` 執行 `writeExamples()` 後，再呼叫 `readExamples()`）：
>
> ```text
> 是否為 Buffer： true 位元組數： 55
> 文字內容：
>  INFO 啟動成功
> ERROR 連線逾時
> INFO 重新連線
> ```

> **快速寫入 JSON**：`await fs.writeFile('data.json', JSON.stringify(obj, null, 2), 'utf8')`；讀取時再以 `JSON.parse(await fs.readFile('data.json', 'utf8'))` 還原。

### 複製、重新命名／搬移、刪除檔案

```javascript
const fs = require('node:fs/promises');

async function manageFiles() {
  // 複製檔案（預設會覆蓋目的地；若不想覆蓋可加上 fs.constants.COPYFILE_EXCL）
  await fs.copyFile('app.log', 'app.backup.log');

  // 重新命名「或」搬移到另一個資料夾（同一指令！）
  await fs.rename('app.backup.log', 'archive-app.log');

  // 刪除單一檔案
  await fs.unlink('archive-app.log');

  // 現代萬用刪除：檔案與資料夾皆可用
  // force: true 表示「即使目標不存在也不報錯」
  await fs.rm('maybe-missing.log', { force: true });
}
```

## 資料夾操作

```javascript
const fs = require('node:fs/promises');
const path = require('node:path');

async function manageDirectories(baseDir) {
  const logDir = path.join(baseDir, 'logs', '2026');

  // 1. 建立資料夾
  // ⭐ recursive: true 非常重要！會連同不存在的中間層一起建立，且若已存在「不會報錯」
  await fs.mkdir(logDir, { recursive: true });

  // 2. 在新建資料夾中寫入示範檔案（確保下方 readdir 有內容可讀）
  await fs.writeFile(path.join(logDir, 'app.log'), 'INFO 啟動成功\n', 'utf8');

  // 3. 讀取資料夾內容清單
  // ⭐ 加上 { withFileTypes: true } 會回傳 Dirent 物件，直接分辨檔案或資料夾，省去多次 stat()
  const entries = await fs.readdir(logDir, { withFileTypes: true });
  for (const entry of entries) {
    console.log({
      name: entry.name,
      isFile: entry.isFile(),
      isDir: entry.isDirectory(),
    });
  }

  // 4. 遞迴刪除整個資料夾與裡面所有檔案（等同 rm -rf）
  await fs.rm(path.join(baseDir, 'logs'), { recursive: true, force: true });
}
```

> **輸出範例**（呼叫 `manageDirectories(__dirname)`）：
>
> ```text
> { name: 'app.log', isFile: true, isDir: false }
> ```

> **小提醒**：舊的 `fs.rmdir(..., { recursive: true })` 已在較新版本棄用，刪除（尤其是包含子檔的非空資料夾）請一律改用 **`fs.rm(dir, { recursive: true, force: true })`**。

## `stat()` 與檢查檔案存在

```javascript
const fs = require('node:fs/promises');

async function inspect(filePath) {
  const info = await fs.stat(filePath);
  console.log({
    sizeBytes: info.size,     // 檔案大小（位元組 Bytes）
    isFile: info.isFile(),
    isDirectory: info.isDirectory(),
    modifiedAt: info.mtime,   // 最後修改時間（Date 物件）
  });
}
```

### ⚠️ 反模式警告：別再寫「先 `existsSync` / `access` 再 `readFile`」！

許多人習慣先檢查檔案是否存在，才去讀取或寫入：

```javascript
// ❌ 不推薦（TOCTOU 競態條件：檢查與實際開啟之間，檔案可能剛好被其他程式刪掉或建立！）
if (fs.existsSync('data.txt')) {
  const data = await fsp.readFile('data.txt', 'utf8');
}
```

這在資安與系統程式設計上稱為 **TOCTOU（Time-of-check to time-of-use）競態條件**。Node.js 官方文件明確建議：**直接進行你真正想做的操作（例如 `readFile`），然後在 `catch` 裡檢查 `err.code`！**

```javascript
const fs = require('node:fs/promises');

async function readOrNull(filePath) {
  try {
    return await fs.readFile(filePath, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') {
      return null; // 檔案不存在，回傳預設值
    }
    throw err; // 其他未預期錯誤（如權限不足），必須往外拋！
  }
}
```

## 常見錯誤碼

| 錯誤碼 | 英文全名 | 白話意義與常見原因 |
| :--- | :--- | :--- |
| **`ENOENT`** | Error NO ENTry | **找不到檔案或資料夾**（路徑打錯，或 `writeFile` 的父層資料夾尚未建立） |
| **`EACCES`** / **`EPERM`** | Permission Denied / Operation Not Permitted | **權限不足**（或 Windows 上檔案正被其他程式鎖定） |
| **`EEXIST`** | File EXISTs | **目標已存在**（例如 `mkdir` 沒加 `recursive: true`） |
| **`EISDIR`** | IS a DIRectory | **對資料夾做了只有檔案才能做的操作**（例如拿資料夾路徑去 `readFile`） |
| **`ENOTDIR`** | NOT a DIRectory | **路徑中間某一層其實是檔案**，卻被當成資料夾繼續往下找（例如讀取 `app.log/x`；**Windows 上這種情況會回報 `ENOENT`**），或對檔案呼叫 `readdir()` |
| **`EBUSY`** | Resource BUSY | 資源正忙碌中（常見於 Windows 刪除正在開啟的檔案） |

## 常見陷阱

1. **相對路徑的基準是 `process.cwd()`，不是當前 `.js` 檔所在目錄**：請搭配 `path.join(__dirname, ...)`（或 ESM 的 `import.meta.dirname`）。
2. **`writeFile()` 不會自動建立不存在的資料夾**：若目標是 `logs/2026/app.log` 但 `logs/2026` 還不存在，會直接報 `ENOENT`。請先 `await fs.mkdir(path.dirname(target), { recursive: true })`。
3. **忘記傳 `'utf8'`**：拿到 `<Buffer 49 4e 46 4f ...>` 而不是預期中的字串。
4. **忘記對寫入操作加 `await`**：造成檔案還沒寫完程式就往下讀或直接結束，結果讀到空檔或殘缺內容。
