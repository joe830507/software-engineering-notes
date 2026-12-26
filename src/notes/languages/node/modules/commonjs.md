# CommonJS 模組

CommonJS 是 Node.js 歷史最悠久、至今仍大量存在於舊專案與 npm 套件中的模組規範。在沒有特別設定 `"type": "module"` 的情況下，`.js` 檔預設採用 CJS（副檔名 `.cjs` 則無論專案設定為何，永遠視為 CJS）。

## 為什麼需要模組系統

在早期撰寫網頁 JavaScript 時，開發者常常把所有函式寫進同一個檔案，或用多個 `<script>` 標籤依序載入。一旦程式規模變大，就會立刻遇到三個問題：

1. **命名空間污染**：A 檔案宣告的 `format()` 不小心覆蓋了 B 檔案的 `format()`。
2. **難以追蹤相依關係**：哪段程式依賴哪個函式？載入順序一換就整站壞掉。
3. **無法重用與分工**：沒辦法把常用工具（例如日期處理、密碼加密）打包給其他專案或團隊重複使用。

**模組（Module）** 的核心思想很簡單：**「一個檔案就是一個獨立的模組」**。檔案內宣告的變數與函式預設不會外洩，只有**明確匯出**（export）的部分，才能被其他檔案**明確匯入**（import / require）使用。

> **小歷史：為什麼 Node.js 有兩套模組系統？**
> 2009 年 Node.js 誕生時，JavaScript 語言本身（ECMAScript）**還沒有**官方模組語法，因此 Node.js 採用了社群制定的 **CommonJS（CJS）**。直到 2015 年（ES6），JavaScript 才制定了官方標準 **ES Modules（ESM）**。因此現在的 Node.js **同時支援這兩套系統**，學會看懂並分辨兩者，是 Node.js 開發者的必備基本功。

> **版本說明**：模組與 npm 各頁的程式碼以現行 **Node.js 22 / 24 / 26 LTS** 為基準（Node.js 20 已於 2026 年 4 月 30 日結束支援 EOL）；若有較新版本才預設啟用的行為（例如模組語法自動偵測與同步 `require(esm)`），文中會特別標註。

## 模組封裝原理

每個模組裡似乎都能直接使用 `require`、`module`、`exports`、`__filename`、`__dirname`，而且檔案裡宣告的 `const count = 0` 不會變成全域變數。秘密在於 Node.js 在執行 CJS 檔案前，會在底層把它包進一個函式（概念如下）：

```javascript
(function (exports, require, module, __filename, __dirname) {
  // 你寫的模組程式碼其實是在這個函式作用域裡執行！
});
```

因為這層封裝：
- 檔案內的頂層變數是**區域變數**，不會污染 `global` 或其他檔案。
- `exports`、`require`、`module`、`__filename`、`__dirname` 嚴格來說不是全域變數，而是**每個模組各自一份的參數**。

## 匯出與匯入

在 CJS 中，**真正決定這個模組對外匯出什麼的，永遠是 `module.exports`**。

### 寫法 A：匯出一個包含多個成員的物件（最常見）

建立一個數學工具模組 `math.js`：

```javascript
// math.js（CJS）
function add(a, b) {
  return a + b;
}

function multiply(a, b) {
  return a * b;
}

const PI = 3.14159;

// 透過 module.exports 匯出物件（使用物件屬性簡寫）
module.exports = { add, multiply, PI };
```

在主程式 `app.js` 使用 `require()` 引入：

```javascript
// app.js（CJS）
// 1. 接收整個匯出物件
const math = require('./math'); // 本地 .js 檔在 CJS 中可省略副檔名
console.log(math.add(2, 3));      // 5
console.log(math.multiply(3, 4)); // 12
console.log(math.PI);             // 3.14159

// 2. 用解構賦值只取需要的部分（非常常見）
const { add, PI } = require('./math');
console.log(add(10, 20), PI);     // 30 3.14159
```

### 寫法 B：透過 `exports.xxx` 逐一掛載屬性

`exports` 其實是 `module.exports` 的簡短別名（見下節說明），因此可以逐一新增屬性：

```javascript
// greet.js（CJS）
exports.sayHello = (name) => `哈囉，${name}！`;
exports.sayBye = (name) => `再見，${name}！`;
```

```javascript
// app.js（CJS）
const { sayHello, sayBye } = require('./greet');
console.log(sayHello('小明')); // 哈囉，小明！
console.log(sayBye('小明'));   // 再見，小明！
```

### 寫法 C：只匯出單一函式、類別或值

如果一個檔案只負責做一件事（例如自訂一個 Logger 類別或設定函式），直接覆寫 `module.exports`：

```javascript
// logger.js（CJS）
module.exports = function log(message) {
  console.log(`[LOG] ${message}`);
};
```

```javascript
// app.js（CJS）
const log = require('./logger');
log('伺服器啟動完成'); // [LOG] 伺服器啟動完成
```

### 經典陷阱：`exports` 與 `module.exports` 的參考關係

新手最常踩的坑是把 `exports` 當成 `module.exports` 本身而**整個重新賦值**。一開始載入模組時，兩者其實指向記憶體裡的**同一個物件**：

```text
初始狀態：
module.exports ──┐
                 ├──► { }   （最後 require() 回傳的是 module.exports 指向的物件！）
exports        ──┘
```

如果你寫了 `exports = { add }`，`exports` 就會改指向新物件，但 `module.exports` 還指著原本的**空物件 `{}`**：

```javascript
// ❌ 錯誤寫法：切斷了 exports 與 module.exports 的連結
exports = {
  add: (a, b) => a + b,
};
// 其他檔案 require() 這個模組，只會拿到 {}，呼叫 add() 會拋出 TypeError！

// ❌ 錯誤寫法：直接替換 exports 成函式也不會生效
exports = (msg) => console.log(msg);

// ✅ 正確寫法 1：新增屬性到 exports
exports.add = (a, b) => a + b;

// ✅ 正確寫法 2：想匯出整個物件或單一函式，永遠操作 module.exports
module.exports = {
  add: (a, b) => a + b,
};
```

> **黃金法則**：如果這個檔案需要重新指派整個匯出內容，**一律使用 `module.exports = ...`**；而且不要在同一個檔案裡混用 `module.exports = ...` 和 `exports.xxx = ...`，以免 `exports` 的修改被覆蓋或遺失。

## `require()` 的三個特性

1. **同步執行（Synchronous）**：呼叫 `require()` 時，Node.js 會立刻讀取、編譯並執行目標檔案，直到完成才繼續跑下一行程式碼。這在伺服器啟動時很方便，但在請求處理函式內不應該動態 `require()` 未知檔案，以免阻塞 [Event Loop](#/languages/node/async/event-loop)。
2. **模組快取（Module Caching）**：**每個模組在同一次程式執行期間，頂層程式碼只會執行一次**。第二次 `require()` 同一個路徑時，會直接從快取（`require.cache`）拿回同一個 `module.exports` 物件。
   ```javascript
   // counter.js
   console.log('counter 模組被初始化了！');
   let count = 0;
   module.exports = {
     inc: () => ++count,
   };
   ```
   ```javascript
   // main.js
   const c1 = require('./counter'); // 印出：counter 模組被初始化了！
   const c2 = require('./counter'); // 不會再印出！直接拿到快取
   console.log(c1.inc()); // 1
   console.log(c2.inc()); // 2（c1 與 c2 共用同一個模組狀態）
   console.log(c1 === c2); // true
   ```
3. **直接讀取 `.json` 檔案**：在 CJS 中，`require()` 可以直接載入並自動解析 JSON 檔成 JavaScript 物件（但注意：同樣會被快取，且僅適合讀取靜態設定檔，不適合讀取會變動的資料檔）：
   ```javascript
   const config = require('./config.json');
   console.log(config.port);
   ```

## 循環依賴

如果 `a.js` 在頂層 `require('./b')`，同時 `b.js` 也在頂層 `require('./a')`，這稱為**循環依賴**。Node.js 不會因此當機，但為了避免無窮遞迴，當 `b.js` 載入 `a.js` 時，只會拿到 `a.js` **當時尚未執行完的半成品 `module.exports`**，容易出現某些函式莫名變成 `undefined` 的詭異 Bug。

**解決原則**：把共用的函式與資料抽到第三個模組（例如 `common.js`），讓 `a.js` 與 `b.js` 單向依賴它。
