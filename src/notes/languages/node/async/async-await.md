# async / await

雖然 Promise 已經拉平了回呼地獄，但如果邏輯包含 `if` 條件判斷、迴圈或需要在多個步驟間共用區域變數，一連串 `.then()` 仍會顯得有些零碎。ES2017 引入的 **`async` / `await`** 讓我們能用「**看起來像同步**」的直覺方式撰寫非同步程式。

> 範例以 CommonJS 撰寫，並以 Node.js v24.15.0 實測。專案若設定了 `"type": "module"`，請把範例存成 `.cjs` 執行，或把 `require()` 改寫成 `import`。

## 認識 `async` 與 `await`

`async` / `await` **不是全新的非同步機制**，它本質上是建立在 **Promise 之上的語法糖（Syntactic Sugar）**：

- **`async` 關鍵字**：放在函式前面，表示這是個非同步函式。**`async` 函式永遠回傳一個 Promise**：
  - 內部 `return 'ok'` → 等價於回傳 `Promise.resolve('ok')`。
  - 內部 `throw new Error('bad')` → 等價於回傳 `Promise.reject(new Error('bad'))`。
- **`await` 關鍵字**：放在一個 Promise（或任何值）前面，會**暫停「當前這個 `async` 函式」的執行**，等到 Promise 敲定：
  - 若為 `Fulfilled`，`await` 運算式會算出結果值。
  - 若為 `Rejected`，`await` 會直接**拋出錯誤**（就像同步的 `throw`）。

> **關鍵觀念**：`await` **並不會阻塞整個 Node.js 執行緒！**
> 它只會把「這一個 `async` 函式後續的程式碼」包裝起來排到 Microtask queue 等待；在此期間，Event Loop 仍會自由地處理其他 HTTP 請求與 I/O 事件。

## 錯誤處理

再次改寫[回呼地獄](#/languages/node/async/callbacks)與[鏈式呼叫](#/languages/node/async/promise)的讀寫流程，看看有多清晰：

```javascript
const fs = require('node:fs/promises');

async function generateShippingReport() {
  try {
    const userId = (await fs.readFile('user.txt', 'utf8')).trim();
    const orderId = (await fs.readFile(`orders-${userId}.txt`, 'utf8')).trim();
    const status = await fs.readFile(`shipping-${orderId}.txt`, 'utf8');

    await fs.writeFile('report.txt', `物流狀態：${status}`);
    console.log('全部完成！');
  } catch (err) {
    // 這次 try...catch 終於能接住非同步錯誤了！
    console.error('處理過程中發生錯誤：', err.message);
  } finally {
    console.log('流程結束');
  }
}

generateShippingReport();
```

為什麼現在 `try...catch` 可以接住了？因為 `await` 會把 Promise 的 `Rejected` 狀態轉譯成當前 `async` 函式流程內的例外拋出，不再像早期 Callback 那樣跳到另一個獨立的呼叫堆疊。

## 序列與平行執行

初學者使用 `async`/`await` 時**最常犯的效能錯誤**，就是把彼此**不相關**的任務一個一個 `await`：

```javascript
const delay = (ms, label) =>
  new Promise((resolve) => setTimeout(() => resolve(label), ms));

// ❌ 寫法一：序列等待（兩個獨立任務，總耗時約 1000 + 1000 = 2000ms）
async function fetchSequential() {
  const user = await delay(1000, '使用者資料');
  const settings = await delay(1000, '系統設定'); // 等 user 完成才「開始」抓 settings！
  return { user, settings };
}

// ✅ 寫法二：平行執行（同時發出，總耗時只需約 max(1000, 1000) = 1000ms）
async function fetchParallel() {
  const [user, settings] = await Promise.all([
    delay(1000, '使用者資料'),
    delay(1000, '系統設定'),
  ]);
  return { user, settings };
}
```

**判斷口訣**：
- 後一步**需要**前一步的回傳結果 → 序列寫（逐行 `await`）。
- 兩件事彼此**獨立** → 平行寫（`Promise.all([...])` 或先啟動兩個 Promise 再分別 `await`）。

## Top-level `await`

- **ES Modules（`package.json` 設為 `"type": "module"` 或副檔名為 `.mjs`）**：支援 **Top-level `await`**，可以直接在檔案最外層寫 `const data = await fs.readFile(...)`。
- **CommonJS（`package.json` 設為 `"type": "commonjs"` 或副檔名為 `.cjs`）**：**不支援** Top-level `await`，必須包在 `async function main() { ... } main();` 中執行，否則會出現 `SyntaxError: await is only valid in async functions and the top level bodies of modules`。
- **沒有設定 `"type"` 的 `.js` 檔**：現代 Node.js 會啟用**模組語法自動偵測**（詳見[啟用 ESM](#/languages/node/modules/esm)），只要檔案最外層出現 `await`，就會自動改以 ESM 執行，因此可以正常運作（若 `package.json` 存在但沒寫 `"type"`，Node.js v24.15.0 會先印出 `MODULE_TYPELESS_PACKAGE_JSON` 警告，這只是提醒，不是程式出錯）；但若同一個檔案又用了 `require()`，就會因無法判斷模組格式而拋出 `ReferenceError: Cannot determine intended module format because both 'require' and top-level await are present`。正式專案仍建議明確設定 `"type"`，不要依賴自動偵測。

## 常見 3 大陷阱

1. **忘記寫 `await`，變數拿到的是 `Promise` 物件而非結果值**
   ```javascript
   async function getUserName() {
     return 'Alice';
   }

   async function run() {
     const name = getUserName(); // ❌ 少了 await！
     console.log(name);          // Promise { 'Alice' }（若是尚未完成的 I/O，則會顯示 Promise { <pending> }）
   }

   run();
   ```
   （寫成 `const name = await getUserName();` 才會得到 `'Alice'`。）

2. **在 `array.forEach(async ...)` 裡使用 `await`**
   `forEach` 不會等待回呼函式回傳的 Promise！看看以下實測：

   ```javascript
   const sleep = (ms, label) => new Promise((r) => setTimeout(() => r(label), ms));

   async function demo() {
     const items = [30, 10, 20];
     items.forEach(async (ms) => {
       const val = await sleep(ms, ms + 'ms');
       console.log('forEach done:', val);
     });
     console.log('all done? (actually runs first!)');
   }

   demo();
   ```

   實測輸出：

   ```text
   all done? (actually runs first!)
   forEach done: 10ms
   forEach done: 20ms
   forEach done: 30ms
   ```

   **正確做法**：
   - 需要**依序**執行 → 使用 **`for...of` 迴圈**搭配 `await`。
   - 需要**平行**執行並等全部完成 → 使用 **`await Promise.all(items.map(async (item) => ...))`**。

3. **無差別吞掉錯誤（靜默失敗）**
   在底層工具函式裡寫了 `catch (err) { console.error(err); }` 卻沒有 `throw err`，會讓上層誤以為「呼叫成功了」，反而拿到 `undefined`。除非確定能復原錯誤，否則應保留讓錯誤往上拋，統一交給頂層錯誤處理機制。
