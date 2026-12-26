# 模組與 npm 練習

先自己動手寫完、執行過，再切到「參考解答」核對。除了需要體驗第三方套件的部分，以下練習都只用內建 Node.js 就能完成，不必連網安裝。

## 實作示範：建立一個迷你 ESM 專案

建立資料夾 `ch2-demo/`，檔案結構如下：

```text
ch2-demo/
├── package.json
└── src/
    ├── math.js
    └── index.js
```

**1. `package.json`**

```json
{
  "name": "ch2-demo",
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "start": "node src/index.js"
  }
}
```

**2. `src/math.js`**

```javascript
export function add(a, b) {
  return a + b;
}

export function average(numbers) {
  if (numbers.length === 0) return 0;
  const total = numbers.reduce((sum, n) => sum + n, 0);
  return total / numbers.length;
}
```

**3. `src/index.js`**

```javascript
import path from 'node:path';
import pkg from '../package.json' with { type: 'json' };
import { add, average } from './math.js';

const scores = [80, 90, 100];
console.log(`專案：${pkg.name} v${pkg.version}`);
console.log('加總：', add(80, 90));
console.log('平均：', average(scores));
console.log('目前目錄：', path.basename(import.meta.dirname));
```

執行 `npm start`，預期輸出（不同 npm 版本前兩行執行提示格式可能略有差異，例如 npm 12 會顯示 `npm notice run ...`）：

```text
> ch2-demo@1.0.0 start
> node src/index.js

專案：ch2-demo v1.0.0
加總： 170
平均： 90
目前目錄： src
```

## 修復 `exports` 與 `module.exports` 的 Bug

### 題目

下面這段 CJS 模組在被 `app.js` 引用時發生 `TypeError: formatPrice is not a function`，請找出原因並修復它：

```javascript
// price.js
exports = function formatPrice(amount) {
  return `NT$ ${amount}`;
};
```

```javascript
// app.js
const formatPrice = require('./price');
console.log(formatPrice(250));
```

### 參考解答

**原因**：直接執行 `exports = ...` 會讓 `exports` 改指向新函式，切斷它和 `module.exports` 的連結，因此 `require('./price')` 最後拿到的仍是初始的空物件 `{}`。

**修正寫法**（擇一）：

```javascript
// 寫法 A：若要匯出單一函式，直接指派給 module.exports
module.exports = function formatPrice(amount) {
  return `NT$ ${amount}`;
};
```

或是改為匯出物件屬性（同步把 `app.js` 改為 `const { formatPrice } = require('./price');`）：

```javascript
// 寫法 B：掛載到 exports 屬性上
exports.formatPrice = function formatPrice(amount) {
  return `NT$ ${amount}`;
};
```

## 將 CommonJS 檔案重構為 ESM

### 題目

請將下列 CJS 程式碼改寫為可在 `"type": "module"` 專案下正常執行的 ESM 寫法（假設 `config.json` 與它放在同資料夾，內容為 `{ "appName": "Demo" }`）：

```javascript
// info.js（CJS）
const path = require('path');
const config = require('./config.json');
const { shout } = require('./text');

console.log(shout(config.appName));
console.log('所在目錄名稱：', path.basename(__dirname));
```

### 參考解答

改動重點：
1. `require` 改為靜態 `import`。
2. 內建模組加上 `node:` 前綴（`node:path`）。
3. JSON 匯入加上 `with { type: 'json' }`。
4. 本地 JS 檔加上完整副檔名 `./text.js`。
5. `__dirname` 改為 `import.meta.dirname`（若需相容舊版 Node.js 18，則改用 `path.dirname(fileURLToPath(import.meta.url))`）。

```javascript
// info.js（ESM）
import path from 'node:path';
import config from './config.json' with { type: 'json' };
import { shout } from './text.js';

console.log(shout(config.appName));
console.log('所在目錄名稱：', path.basename(import.meta.dirname));
```

## 判斷 SemVer 版本範圍

### 題目

請判斷以下四個版本範圍分別**允許**與**不允許**哪些版本安裝（回答「是／否」）：

1. `^1.4.2` 是否允許 `1.9.0`？是否允許 `2.0.0`？
2. `~1.4.2` 是否允許 `1.4.9`？是否允許 `1.5.0`？
3. `^0.4.2` 是否允許 `0.4.8`？是否允許 `0.5.0`？
4. `^0.0.4` 是否允許 `0.0.5`？

### 參考解答

1. **`^1.4.2`（`>=1.4.2 <2.0.0`）**：`1.9.0` → **是**；`2.0.0` → **否**。
2. **`~1.4.2`（`>=1.4.2 <1.5.0`）**：`1.4.9` → **是**；`1.5.0` → **否**。
3. **`^0.4.2`（`>=0.4.2 <0.5.0`）**：`0.4.8` → **是**；`0.5.0` → **否**（`0.x` 時會鎖住最左邊第一個非零數字 `4`）。
4. **`^0.0.4`（`>=0.0.4 <0.0.5`）**：`0.0.5` → **否**（鎖死在 `0.0.4`）。

## 依賴分類與解析順序判讀

### 題目

假設你在開發一個部落格 API 專案，請判斷下列套件應放在 `dependencies` 還是 `devDependencies`：
- `express`（Web 伺服器框架）
- `eslint`（程式碼風格檢查工具）
- `pg`（PostgreSQL 資料庫連線驅動）
- `vitest`（單元測試框架）
- `zod`（API 執行期請求參數驗證套件）

### 參考解答

- **`dependencies`**（正式環境執行必備）：`express`、`pg`、`zod`
- **`devDependencies`**（僅開發與測試階段使用）：`eslint`、`vitest`

（記住：`zod` 是在伺服器收到使用者請求時實際執行驗證的，所以屬於 `dependencies`！）
