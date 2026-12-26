# CJS 與 ESM 互通、模組解析

當你在程式裡寫下 `require(specifier)` 或 `import ... from specifier` 時，這個字串 `specifier`（模組指定符）決定了 Node.js 要去哪裡找程式碼。Node.js 會將它分為三大類：

```mermaid
flowchart TD
    A["收到模組指定符 specifier"] --> B{"是否為內建模組<br/>(例如 node:fs 或 fs)？"}
    B -- 是 --> C["直接載入 Node.js 核心內建模組<br/>(最優先、不查硬碟 node_modules)"]
    B -- 否 --> D{"是否以 ./  ../  / 開頭？"}
    D -- 是 --> E["本地檔案模組<br/>依目前檔案位置解析相對／絕對路徑"]
    D -- 否 --> F["第三方套件 (Bare Specifier)<br/>從目前目錄逐層往上搜尋 node_modules"]
    F --> G{"找到套件資料夾？"}
    G -- 是 --> H["讀取套件 package.json<br/>優先看 exports，否則看 main / index.js"]
    G -- 否 --> I["拋出 MODULE_NOT_FOUND /<br/>ERR_MODULE_NOT_FOUND"]
```

打包工具與 TypeScript 的模組設定另見 JavaScript 的[模組與 TypeScript](#/languages/javascript/advanced/modules-typescript)。

## CJS 與 ESM 比較表

| 比較面向 | CommonJS（CJS） | ES Modules（ESM） |
| :--- | :--- | :--- |
| 語法 | `require()` / `module.exports`、`exports` | `import` / `export`、`export default` |
| 標準來源 | Node.js 傳統規範 | ECMAScript 官方標準（瀏覽器通用） |
| 預設載入時機 | **執行期動態同步載入** | **靜態分析 + 非同步載入**（利於 Tree Shaking） |
| 可否寫在 `if` 裡 | `require()` 可以 | 靜態 `import` **不行**（須寫在頂層）；動態 `import()` 可以 |
| Top-level `await` | 不支援 | **支援** |
| 本地副檔名 | 可省略 `.js` / `.json`，支援目錄 `index.js` | **必須寫完整副檔名**，不自動找 `index.js` |
| 路徑資訊 | `__filename`、`__dirname` | `import.meta.filename`、`import.meta.dirname`（或 `import.meta.url`） |
| JSON 載入 | `require('./a.json')` | `import a from './a.json' with { type: 'json' }` |
| 匯出值更新行為 | 基本型別解構後為值拷貝 | 即時唯讀繫結（Live Binding） |
| 副檔名 / 設定 | 預設或 `.cjs` | `"type": "module"` 或 `.mjs` |

## CJS 與 ESM 互通

實務上你的專案可能是 ESM，但用到的老套件卻是 CJS；反之亦然。了解以下規則就不會慌：

1. **在 ESM 中使用 CJS（最常見，全版本支援）**：
   - 永遠可以用 **default import** 匯入整個 `module.exports`：
     ```javascript
     import cjsPkg from './legacy.cjs';
     cjsPkg.doSomething();
     ```
   - 對於多數常見 CJS 寫法（例如 `exports.foo = ...`），Node.js 會透過靜態分析盡可能提供具名匯入；但若該套件動態生成屬性，仍以 default import 最穩妥。
2. **在 CJS 中使用 ESM**：
   - **通用且安全的方法**：使用動態 `await import('./modern.mjs')`（回傳 Promise）。
   - **Node.js 22.12+（並已向下移植（backport）至 20.19+）與 24 / 26 預設啟用**：若目標 ESM 及其整個依賴鏈**沒有使用 Top-level `await`**，現在可以直接用同步的 `require('./modern.mjs')` 載入！但只要裡頭出現 Top-level `await`，就會拋出 `ERR_REQUIRE_ASYNC_MODULE`，此時必須改用動態 `await import()`。
     - **回傳型別提醒**：`require(esm)` 回傳的是 **Module Namespace Object**（與 `import * as mod` 相同），因此具名匯出可直接解構，但遇到 `export default` 必須透過 **`.default`** 存取——除非該 ESM 模組明確加上 `export { fn as 'module.exports' }` 來指定 CommonJS 匯入值（注意：使用後其他具名匯出不會再透過 `require()` 直接暴露）。

     ```javascript
     // math.mjs：export function add(a, b) { return a + b; }
     // logger.mjs：export default function log(msg) { console.log(msg); }

     const { add } = require('./math.mjs');     // 具名匯出可直接解構
     console.log(add(2, 3));                    // 5

     const mod = require('./logger.mjs');       // Module Namespace Object
     mod.default('hi');                         // export default 須透過 .default 呼叫
     ```

## 三種模組來源

| 模組類型 | 寫法範例 | 辨識特徵 | 說明 |
| :--- | :--- | :--- | :--- |
| **核心內建模組** | `'node:fs'`、`'node:path'`、`'node:http'` | 以 `node:` 開頭或符合內建模組名稱 | Node.js 官方內建 API，無需 `npm install` |
| **本地檔案模組** | `'./math.js'`、`'../utils/date.js'` | 以 `./`、`../` 或 `/` 開頭 | 你自己在專案裡撰寫的檔案 |
| **第三方套件** | `'express'`、`'zod'`、`'lodash/chunk'` | **裸指定符（Bare Specifier）**，無前綴路徑 | 透過 `npm install` 裝進 `node_modules` 的套件 |

### 為什麼強烈建議內建模組加上 `node:` 前綴？

Node.js 官方現在都推薦寫 `import fs from 'node:fs'` 而非 `'fs'`，原因有三個：

1. **一眼辨識來源**：開發者讀程式碼時，馬上就知道這是 Node.js 內建模組，而不是 `node_modules` 裡的套件。
2. **避免套件衝突與風險**：防止未來或第三方不小心與內建模組撞名（或被偽裝）。
3. **部分新內建模組強制要求**：例如 Node.js 內建測試框架 **`node:test`**，省略 `node:` 前綴反而會找不到！

### 本地檔案模組解析差異（CJS vs ESM）

- **CommonJS** 寫 `require('./foo')` 時，會依序嘗試：
  1. `./foo`（若剛好是檔案）
  2. `./foo.js` → `./foo.json` → `./foo.node`（原生 C++ 擴充模組）
  3. 若 `./foo` 是資料夾：讀 `./foo/package.json` 的 `main` 欄位；沒有的話依序找 `./foo/index.js`、`./foo/index.json`、`./foo/index.node`。
- **ES Modules** 則非常嚴格：**不會**自動補副檔名，也**不會**自動找資料夾底下的 `index.js`，必須明確寫出完整檔案路徑（如 `./foo.js` 或 `./foo/index.js`）。

### 第三方套件的 `node_modules` 向上搜尋規則

假設你的檔案位於 `/projects/my-app/src/routes/user.js`，裡面寫了 `import { z } from 'zod'`，Node.js 會依照以下順序逐層往上找，直到系統根目錄：

```text
1. /projects/my-app/src/routes/node_modules/zod
2. /projects/my-app/src/node_modules/zod
3. /projects/my-app/node_modules/zod        ◄── 通常在這裡找到！
4. /projects/node_modules/zod
5. /node_modules/zod
```

找到 `zod` 資料夾後，Node.js 會去讀該套件的 `package.json`：
- 若有定義 **`exports` 欄位**（現代標準）：**只允許匯入 `exports` 明確開放的路徑**，並且可依據呼叫端是 `import` 還是 `require` 回傳不同版本的檔案（Conditional Exports）：
  ```json
  {
    "name": "example-pkg",
    "exports": {
      ".": {
        "import": "./dist/index.mjs",
        "require": "./dist/index.cjs"
      },
      "./utils": "./dist/utils.js"
    }
  }
  ```
  > 嘗試匯入未在 `exports` 列出的內部檔案（例如 `example-pkg/src/secret.js`），會被阻擋並拋出 `ERR_PACKAGE_PATH_NOT_EXPORTED`，藉此保護套件內部結構。
- 若沒有 `exports` 欄位：才退回讀取傳統的 **`main` 欄位**（若連 `main` 都沒設，在 CJS 中預設找 `index.js`）。

> **進階小工具：`package.json` 的 `imports` 內部別名**
> 若覺得專案裡 `../../../utils/date.js` 很難寫，可以在自己專案的 `package.json` 定義 `#` 開頭的私有路徑別名：
> ```json
> {
>   "imports": {
>     "#utils/*": "./src/utils/*"
>   }
> }
> ```
> 之後專案內任何檔案都能直接寫 `import { formatDate } from '#utils/date.js'`（無需裝任何打包工具！）。

## 查驗實際解析結果

除錯「為什麼載入到舊版本或錯誤檔案」時，可以直接印出解析結果：

```javascript
// CJS
console.log(require.resolve('./math'));
console.log(require.resolve('node:path')); // 'node:path'

// ESM
console.log(import.meta.resolve('./math.js'));
// 輸出類似：file:///D:/my-app/math.js
```
