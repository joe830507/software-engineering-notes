# 全域物件

## global、window 與 globalThis

在瀏覽器中，最頂層的全域物件是 `window`（你寫的 `alert()`、`setTimeout()`、`document` 其實都掛在 `window` 上）。

到了 Node.js，因為沒有「視窗」的概念，所以**沒有 `window` 也沒有 `document`**！取而代之的全域物件叫做 **`global`**。

| 名稱 | 瀏覽器 | Node.js | 說明 |
| :--- | :---: | :---: | :--- |
| `window` | ✅ | ❌（`ReferenceError`） | 瀏覽器視窗全域物件 |
| `document` | ✅ | ❌（`ReferenceError`） | 網頁 DOM 操作入口 |
| `global` | ❌ | ✅ | Node.js 專屬全域物件名稱 |
| `globalThis` | ✅ | ✅ | **ES2020 標準通用全域物件**（在 Node.js 中 `globalThis === global` 為 `true`） |
| `console`、`setTimeout`、`URL`、`fetch` | ✅ | ✅ | 跨平台常見全域 API |
| `process`、`Buffer` | ❌ | ✅ | Node.js 專屬行程與二進位資料全域物件 |
| `__dirname`、`__filename` | ❌ | ✅（僅 CommonJS） | **模組層級**的目前目錄與檔案路徑（詳見 「__dirname 與 __filename」分頁） |

> **最佳實務**：若你的程式碼需要同時在瀏覽器與 Node.js 環境執行，請優先使用標準的 **`globalThis`** 而非 `window` 或 `global`。同時也應盡量避免隨意往 `global` 上掛載自訂變數，以免不同模組間互相覆蓋、難以除錯。

### 初學者必踩的陷阱：頂層 `var` 不會掛到 `global`！

在瀏覽器的一般 `<script>` 標籤中，寫 `var secret = 'hello'` 會自動變成 `window.secret`。
但在 Node.js 的 **`.js` 檔案** 中，**情況完全不同**！

建立 `scope_demo.js` 實測：

```javascript
var secret = 'hello';
let count = 42;

console.log('secret:', secret);
console.log('global.secret:', global.secret);
console.log('globalThis.secret:', globalThis.secret);
console.log('global.count:', global.count);
console.log('global.process === process:', global.process === process);
```

執行結果：

```text
$ node scope_demo.js
secret: hello
global.secret: undefined
globalThis.secret: undefined
global.count: undefined
global.process === process: true
```

原因很關鍵：**Node.js 預設把每一個檔案都視為一個獨立的「模組（Module）」**，你在檔案最外層宣告的 `var`、`let`、`const` 都只屬於「這個檔案自己」，不會污染到全域的 `global`（這正是避免大型專案變數衝突的設計！）。

> **小補充（REPL 與 `node -e` 的差異）**：在互動式 REPL 或 `node -e "var secret = 'hello'; console.log(global.secret)"` 中，程式碼直接運行在全域上下文，因此 `var secret` **會**出現在 `global.secret` 上；而在 `.js` 檔案裡則**不會**。

## 常見的全域物件

在 Node.js 中不需 `require` 或 `import` 就能直接使用的常見全域項目包含：
- `global` / `globalThis`
- `process`（目前執行中的 Node.js 行程）
- `console`（標準輸出與除錯訊息）
- `setTimeout` / `clearTimeout` / `setInterval` / `clearInterval` / `setImmediate` / `clearImmediate` / `queueMicrotask`
- `Buffer`（二進位資料處理，見 [Buffer](#/languages/node/core/buffer)）
- `URL`、`URLSearchParams`、`TextEncoder`、`TextDecoder`、`fetch` 等標準 Web API

## `process`

`process` 是 Node.js 最重要的全域物件之一，代表**目前正在執行的這支 Node.js 行程**。

### 常用系統與行程資訊

| 屬性 / 方法 | 用途說明 | 範例輸出（Windows x64 實測參考） |
| :--- | :--- | :--- |
| `process.version` | 目前 Node.js 版本號 | `'v24.15.0'` |
| `process.platform` | 作業系統平台（`win32`、`darwin`、`linux`） | `'win32'` |
| `process.arch` | CPU 架構（`x64`、`arm64` 等） | `'x64'` |
| `process.pid` | 此行程的作業系統 PID 編號 | 例如 `12345` |
| `process.cwd()` | 目前的**工作目錄**（執行指令的位置） | `'D:\\Programming\\NodeJS\\docs'` |
| `process.uptime()` | 此程式已經啟動幾秒（浮點數） | 例如 `0.045` |

### 環境變數：`process.env`

`process.env` 是一個包含所有**作業系統環境變數**的物件。在後端開發中，最常用來存放：
- 應用程式執行環境（例如 `NODE_ENV=production` 或 `development`）
- 伺服器監聽的連接埠（例如 `PORT=3000`）
- **機密資訊**（資料庫密碼、API Key、JWT Secret），避免寫死在程式碼並上傳到 Git！

```javascript
const port = process.env.PORT || 3000;
const env = process.env.NODE_ENV || 'development';

console.log(`目前環境：${env}，準備使用 Port：${port}`);
```

**不同終端機設定暫時環境變數並執行的方式：**

| 終端機環境 | 指令寫法 |
| :--- | :--- |
| **macOS / Linux（Bash / Zsh）** | `NODE_ENV=production PORT=8080 node app.js` |
| **Windows PowerShell** | `$env:NODE_ENV="production"; $env:PORT="8080"; node app.js` |
| **Windows CMD** | `set "NODE_ENV=production" && set "PORT=8080" && node app.js`（雙引號可防止把 `&&` 前的空白寫入變數值） |

> **注意：Windows 的這兩種寫法會持續到關閉視窗為止**。Bash 的寫法只對那一次指令有效；PowerShell 和 CMD 設定後，同一個視窗之後執行的程式都會沿用。用完可以手動清除：
> - PowerShell：`Remove-Item Env:NODE_ENV, Env:PORT`
> - CMD：`set "NODE_ENV="` 與 `set "PORT="`

> **常見陷阱**：`process.env` 裡的所有值**永遠都是字串**（或 `undefined`）！
> 例如你設定了 `DEBUG=false`，在 JavaScript 裡 `process.env.DEBUG` 是字串 `'false'`——而非空字串在 `if (process.env.DEBUG)` 條件中會被視為 **`true`**！正確寫法應明確比對：`const isDebug = process.env.DEBUG === 'true';`。

### 命令列參數：`process.argv`

當你在終端機執行 `node app.js hello 123` 時，所有參數會以**字串陣列**的形式存放在 `process.argv` 中：

| 索引 | 內容 | 說明 |
| :---: | :--- | :--- |
| `process.argv[0]` | `C:\Program Files\nodejs\node.exe` | Node.js 執行檔本身的完整路徑 |
| `process.argv[1]` | `...\app.js` | 目前正在執行的腳本完整路徑 |
| `process.argv[2]` | `'hello'` | 使用者傳入的第 1 個參數 |
| `process.argv[3]` | `'123'` | 使用者傳入的第 2 個參數 |

因此，開發時最慣用的寫法是用 `.slice(2)` 把前兩個系統路徑切掉，只留使用者參數：

```javascript
// 檔案：args_demo.js
console.log('完整 process.argv：', process.argv);
console.log('使用者參數：', process.argv.slice(2));
```

執行結果：

```text
$ node args_demo.js hello 123
完整 process.argv： [
  'C:\\Program Files\\nodejs\\node.exe',
  'D:\\Programming\\NodeJS\\args_demo.js',
  'hello',
  '123'
]
使用者參數： [ 'hello', '123' ]
```

> **常見陷阱**：`process.argv` 的元素**全部都是字串**（若學過 Python，概念上類似 `sys.argv`）！要拿 `process.argv[3]` 做加法時，務必先用 `Number(...)` 轉型，否則 `'123' + 1` 會變成 `'1231'`。

### 結束程式與回傳狀態碼：`process.exitCode` vs `process.exit()`

在自動化腳本或 CI/CD 流程中，作業系統會靠「結束狀態碼（Exit Code）」判斷程式是否成功：
- **`0`**：代表成功結束。
- **非 `0`（通常是 `1`）**：代表發生錯誤或未達預期。

```javascript
if (process.argv.length < 3) {
  console.error('錯誤：請至少提供一個參數！');
  process.exitCode = 1; // 推薦：讓 Event Loop 自然收尾後再以 1 結束
}
```

> **實務建議**：優先設定 **`process.exitCode = 1`** 而不是直接呼叫 `process.exit(1)`。直接呼叫 `process.exit()` 會強制立刻中斷程式，可能導致還沒寫完的 `console.log` 或檔案寫入緩衝區被直接截斷！

## `__dirname` 與 `__filename`

在 CommonJS（Node.js 傳統預設模組格式）中，每個 `.js` 檔都可以直接使用兩個非常實用的變數：

- **`__filename`**：目前這支檔案的**完整絕對路徑**（含檔名）。
- **`__dirname`**：目前這支檔案**所在資料夾的完整絕對路徑**。

```javascript
console.log('__dirname:', __dirname);
console.log('__filename:', __filename);
console.log('global.__dirname:', global.__dirname);
```

假設上述檔案位於 `C:\demo\scope_demo.js`，在 `D:\work` 執行 `node C:\demo\scope_demo.js`，結果會是：

```text
__dirname: C:\demo
__filename: C:\demo\scope_demo.js
global.__dirname: undefined
```

### `__dirname` vs `process.cwd()`

初學者寫讀檔程式時，最常把這兩個混為一談：

| 比較項目 | `__dirname` | `process.cwd()` |
| :--- | :--- | :--- |
| **代表什麼？** | **這支 `.js` 檔案本身**所在的資料夾 | **你在終端機輸入 `node` 指令時**當下的工作目錄 |
| **從不同資料夾執行同一支腳本時** | **永遠固定不變** | **會跟著改變！** |
| **適合用在何處？** | 讀取相對於這支程式碼的設定檔、範本檔 | 開發 CLI 工具，需要操作使用者當前目錄下的檔案 |

### 它們其實不是「真正的全域變數」！

請注意上方實測輸出的最後一行：

```text
global.__dirname: undefined
```

`__dirname`、`__filename`（以及 [CommonJS](#/languages/node/modules/commonjs) 的 `require`、`module`、`exports`）並**沒有**掛在 `global` 上。Node.js 在執行 CommonJS 檔案時，會在檔案外層自動包一層函式，把這五個值當成「**每個檔案專屬的區域參數**」傳進來：

```javascript
(function (exports, require, module, __filename, __dirname) {
  // 你寫的程式碼其實是被包在這裡面執行的！
});
```

### 在 ES Modules（`.mjs` 或 `"type": "module"`）中怎麼辦？

因為上述包裝函式只在 **CommonJS** 存在，如果進入現代的 **ES Modules（ESM）** 檔案，直接讀取 `__dirname` 會噴錯：

```javascript
// 檔案：esm_demo.mjs
console.log('import.meta.dirname:', import.meta.dirname);
console.log('import.meta.filename:', import.meta.filename);
console.log(__dirname); // 在 ESM 中會拋出 ReferenceError!
```

Node.js v24.15.0 實測輸出：

```text
import.meta.dirname: C:\demo
import.meta.filename: C:\demo\esm_demo.mjs
ReferenceError: __dirname is not defined in ES module scope
```

- **現代推薦寫法（Node.js v20.11+ / v21.2+ 導入，v22.16+ 與 v24+ 已完全穩定）**：直接改用 **`import.meta.dirname`** 與 **`import.meta.filename`**。
- （若需相容更早版本的 Node.js，則需搭配 `node:url` 的 `fileURLToPath(import.meta.url)` 與 `node:path` 的 `path.dirname()`，見 [ES Modules](#/languages/node/modules/esm)。）
