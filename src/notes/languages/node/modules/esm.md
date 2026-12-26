# ES Modules

ES Modules（ESM）是 JavaScript 官方語言標準（ECMAScript），**前端瀏覽器與後端 Node.js 使用同一套語法**，也是現代新專案與開源套件的主流選擇。

## 啟用 ESM

Node.js 根據以下規則判斷一個檔案是 CJS 還是 ESM：

| 設定方式 | 檔案副檔名 | Node.js 判斷結果 | 說明 |
| :--- | :--- | :--- | :--- |
| **`package.json` 設 `"type": "module"`** | `.js` | **ESM** | **最推薦**：整個專案預設使用 ESM |
| `package.json` 設 `"type": "commonjs"` 或未設定 | `.js` | CJS | 傳統預設行為（未設定時若含 ESM 語法，新版 Node.js 會嘗試自動偵測，見下方提醒） |
| 任何設定 | `.mjs` | **ESM** | 強制視為 ESM（適合在 CJS 專案中寫單一 ESM 檔） |
| 任何設定 | `.cjs` | **CJS** | 強制視為 CJS（適合在 ESM 專案中保留少量 CJS 設定檔） |

在專案根目錄的 `package.json` 加入 `"type": "module"`，即可讓該資料夾底下所有 `.js` 檔成為 ES Modules：

```json
{
  "name": "my-esm-app",
  "version": "1.0.0",
  "type": "module"
}
```

> **現代 Node.js 補充（Module Syntax Detection）**：
> 從 Node.js 22.7+（並已向下移植（backport）至 20.19+）以及 Node.js 24 / 26 開始，對於未指定 `"type"` 的 `.js` 檔，Node.js 預設會啟用**模組語法自動偵測**：若偵測到頂層 `import` / `export`、`import.meta` 或 top-level `await` 等 ESM 專用語法，會自動將該檔改以 ESM 執行。
> 不過自動偵測會帶來些微的解析成本，因此 **Node.js 官方仍建議在正式專案中明確設定 `"type": "module"` 或使用 `.mjs` 副檔名**，避免曖昧與團隊混淆。

## 具名匯出

一個模組可以有多個**具名匯出**，匯入時名稱必須完全對應（但可以用 `as` 重新命名）。

```javascript
// math.js（ESM）

// 方式 1：宣告時直接 export
export function add(a, b) {
  return a + b;
}

export const PI = 3.14159;

// 方式 2：先宣告，最後統一 export
function multiply(a, b) {
  return a * b;
}

export { multiply };
```

在 `app.js` 匯入（**注意：ESM 本地匯入必須寫副檔名 `.js`！**）：

```javascript
// app.js（ESM）

// 1. 匯入指定名稱（使用大括號 {}）
import { add, multiply, PI } from './math.js';
console.log(add(2, 3), multiply(3, 4), PI); // 5 12 3.14159

// 2. 使用 as 取別名（避免與目前檔案的變數撞名）
import { add as sum } from './math.js';
console.log(sum(10, 20)); // 30

// 3. 命名空間匯入（把所有匯出裝進一個物件）
import * as math from './math.js';
console.log(math.add(1, 2), math.PI); // 3 3.14159
```

## 預設匯出

**每個模組最多只能有一個 `export default`**。匯入時不需要大括號，而且呼叫端可以**自由命名**。

```javascript
// logger.js（ESM）
export default function log(message) {
  console.log(`[LOG] ${message}`);
}

// 也可以同時搭配具名匯出
export const VERSION = '1.0.0';
```

```javascript
// app.js（ESM）

// 匯入 default 時可自訂名稱，不需大括號
import myLogger from './logger.js';
myLogger('Hello ESM'); // [LOG] Hello ESM

// 同時匯入 default 與具名匯出（default 必須放前面）
import log, { VERSION } from './logger.js';
log(`目前版本 ${VERSION}`); // [LOG] 目前版本 1.0.0
```

### Named Export vs Default Export 比較

| 比較項目 | Named Export（具名匯出） | Default Export（預設匯出） |
| :--- | :--- | :--- |
| 每個檔案數量 | **任意多個** | **最多 1 個** |
| 匯入語法 | `import { foo } from './mod.js'`（需大括號） | `import foo from './mod.js'`（無大括號） |
| 名稱一致性 | 預設須同名（可用 `as` 改名） | 匯入端可任意命名 |
| 適合情境 | 工具函式庫、常數集合（利於自動補全與重構） | 檔案只提供單一核心類別／函式 |

## 重新匯出

當資料夾內有多個小模組時，常會建立一個 `index.js` 把所有公開 API 統一轉發出去（社群常稱為 **Barrel file**）：

```javascript
// utils/index.js
export { add, multiply } from './math.js';
export { default as log } from './logger.js';
export * from './format.js'; // 轉發 format.js 的所有具名匯出（不含 default）
```

> **提醒**：在 ESM 中，外部匯入此目錄時**仍須明確寫到檔案**：`import { add } from './utils/index.js'`，不能只寫 `'./utils'`。

## 關鍵規則與現代寫法

剛從 CJS 轉到 ESM 時，以下五件事最容易讓人卡關：

### 本地匯入必須加上副檔名

```javascript
import { add } from './math';    // ❌ ERR_MODULE_NOT_FOUND
import { add } from './math.js'; // ✅ 正確
```

### 沒有 `__dirname`、`__filename`、`require`

在 ESM 裡，CJS 的模組封裝變數都不存在，改用標準的 `import.meta`：

```javascript
// 跨所有現代版本通用的寫法（Node.js 16+）
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Node.js 20.11+ 導入，22 / 24 / 26 均已內建（最推薦）
console.log(import.meta.filename); // 目前檔案的絕對路徑
console.log(import.meta.dirname);  // 目前檔案所在資料夾的絕對路徑
```

### 匯入 JSON 必須使用 Import Attributes（`with { type: 'json' }`）

在 ESM 中不能直接 `import data from './config.json'`，必須明確加上屬性宣告以確保安全驗證（否則會報 `ERR_IMPORT_ATTRIBUTE_MISSING`）：

```javascript
// 靜態匯入（JSON 只提供 default export）
import pkg from './package.json' with { type: 'json' };
console.log(pkg.name, pkg.version);

// 動態匯入寫法
const { default: config } = await import('./config.json', {
  with: { type: 'json' },
});
```

### 支援頂層 `await` 與動態 `import()`

- **動態 `import()`**：像函式一樣呼叫，回傳一個 **Promise**，可放在 `if` 條件內按需載入，**且 CJS 和 ESM 都可以使用**。
- **Top-level `await`**：在 ESM 檔案最外層就能直接寫 `await`，不需包在 `async function` 中（CJS 不支援）。

```javascript
// configLoader.js（ESM）
const env = process.env.NODE_ENV ?? 'development';

// 條件式動態匯入，避免載入不需要的模組
const { default: settings } = await import(`./config.${env}.js`);
console.log('已載入設定：', settings);
```

### 即時繫結（Live Bindings）vs 值拷貝

CJS 的 `require()` 解構出來的基本型別（如數字、字串）是**當時的值拷貝**；ESM 的 `import` 則是指向匯出模組變數的**唯讀即時參考**：

```javascript
// counter-cjs.js
let count = 0;
function inc() { count++; }
module.exports = { count, inc };

// main-cjs.js
const { count, inc } = require('./counter-cjs');
inc();
console.log(count); // 0（複製出來時的值，不會跟著變！）
```

```javascript
// counter-esm.js
export let count = 0;
export function inc() { count++; }

// main-esm.js
import { count, inc } from './counter-esm.js';
inc();
console.log(count); // 1（Live Binding，即時反映匯出端的新值！）
// count = 99;      // ❌ TypeError: Assignment to constant variable（匯入端不可直接改寫）
```
