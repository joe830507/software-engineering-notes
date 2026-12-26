# Promise

為了徹底解決 Callback Hell 與錯誤處理分散的問題，ES6（ES2015）正式引入了 **`Promise`** 物件。你可以把 Promise 想像成一張「**承諾兌現的收據**」：現在還沒拿到結果，但系統保證未來一定會給你「成功的值」或「失敗的原因」。

> 範例以 CommonJS 撰寫，並以 Node.js v24.15.0 實測。專案若設定了 `"type": "module"`，請把範例存成 `.cjs` 執行，或把 `require()` 改寫成 `import`。
>
> 手寫 Promise 與更多語言層面的題目，見 JavaScript 的 [Promise 與 async/await](#/languages/javascript/advanced/promise-async)。

## 三種狀態

每個 Promise 物件在生命週期中，必定處於以下三種狀態之一：

```mermaid
stateDiagram-v2
    [*] --> Pending: 建立 Promise
    Pending --> Fulfilled: 呼叫 resolve(value)
    Pending --> Rejected: 呼叫 reject(reason) 或拋出錯誤
    Fulfilled --> [*]
    Rejected --> [*]
```

| 狀態 | 中文意義 | 說明 |
| :--- | :--- | :--- |
| **`Pending`** | 等待中（進行中） | 初始狀態，非同步工作尚未完成 |
| **`Fulfilled`** | 已實現（成功） | 工作成功完成，帶有一個結果值（`value`） |
| **`Rejected`** | 已拒絕（失敗） | 工作失敗或發生未捕捉例外，帶有一個失敗原因（`reason`，通常是 `Error` 物件） |

> **關鍵特性：狀態不可逆（Immutable）**
> 一旦 Promise 從 `Pending` 轉變為 `Fulfilled` 或 `Rejected`（統稱 **`Settled`／已敲定**），狀態就**永遠定案、不會再改變**。即使之後重複呼叫 `resolve()` 或 `reject()`，也會直接被忽略。

## 建立與使用

使用 `new Promise((resolve, reject) => { ... })` 建立 Promise：

```javascript
function waitAndCheck(ms, shouldPass) {
  // ⚠️ 注意：傳給 new Promise 的 executor 函式會「同步立即執行」
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      if (shouldPass) {
        resolve(`等待 ${ms}ms 後成功取得資料！`);
      } else {
        reject(new Error('伺服器暫時無法回應'));
      }
    }, ms);
  });
}

waitAndCheck(500, true)
  .then((result) => console.log('成功：', result))
  .catch((err) => console.error('失敗：', err.message));
```

> **快速建立已完成／已失敗的 Promise**：在測試或回傳快取結果時，可直接用 `Promise.resolve(value)` 與 `Promise.reject(new Error('...'))`。

## 鏈式呼叫

Promise 最強大的地方在於 `.then()` 永遠會**回傳一個新的 Promise**，因此可以把巢狀的回呼地獄「**拉平**」成一條垂直的流水線！

### 把回呼地獄改寫成 Promise 鏈

```javascript
const fs = require('node:fs/promises');

fs.readFile('user.txt', 'utf8')
  .then((userId) => fs.readFile(`orders-${userId.trim()}.txt`, 'utf8'))
  .then((orderId) => fs.readFile(`shipping-${orderId.trim()}.txt`, 'utf8'))
  .then((status) => fs.writeFile('report.txt', `物流狀態：${status}`))
  .then(() => console.log('全部完成！'))
  .catch((err) => console.error('流程中任一步失敗：', err.message))
  .finally(() => console.log('流程結束（不論成功或失敗都會執行）'));
```

### 三大方法的行為細節

| 方法 | 何時觸發 | 回傳值與傳遞特性 |
| :--- | :--- | :--- |
| **`.then(onFulfilled)`** | 前一個 Promise 變為 `Fulfilled` | 回傳值會成為下一個 `.then()` 的輸入；若回傳另一個 Promise，會自動等待它完成後才往下傳 |
| **`.catch(onRejected)`** | 前面**任一**步驟發生 `Rejected` 或 `throw` 錯誤 | 等價於 `.then(undefined, onRejected)`；錯誤會「穿透」中間所有 `.then()` 直達 `.catch()`。**若 `.catch()` 內正常回傳一個值，鏈條會「恢復正常」繼續往下走！** |
| **`.finally(onFinally)`** | 無論 `Fulfilled` 或 `Rejected` **都會執行** | 不接收任何參數，適合做清理工作（關閉連線、隱藏 loading 狀態）。**會原封不動保留上一步的結果值或錯誤往下傳**（除非裡面自己拋出新錯誤） |

### 實測 `.catch()` 恢復與 `.finally()` 穿透

```javascript
Promise.resolve('start')
  .then(() => { throw new Error('boom'); })
  .then(() => console.log('skipped')) // 被跳過
  .catch((err) => {
    console.log('caught:', err.message);
    return 'recovered'; // 回傳替代值，讓後續 .then 繼續執行
  })
  .then((val) => console.log('after catch:', val));
```

實測輸出：

```text
caught: boom
after catch: recovered
```

```javascript
Promise.resolve(10)
  .then((x) => {
    console.log('step 1:', x);
    return x * 2;
  })
  .finally(() => {
    console.log('finally: 清理資源');
    return 999; // ⚠️ 一般情況下回傳值會被忽略
  })
  .then((x) => {
    console.log('step 2:', x);
  });
```

實測輸出：

```text
step 1: 10
finally: 清理資源
step 2: 20
```

## 平行處理與組合

當多個非同步任務**彼此沒有相依關係**時（例如同時查詢商品資訊與使用者購物車），應該**同時發出**而不是一個等一個。

| 靜態方法 | 成功條件（Fulfilled） | 失敗條件（Rejected） | 常見應用場景 |
| :--- | :--- | :--- | :--- |
| **`Promise.all(list)`** | **全部**都成功（回傳結果陣列，順序與輸入一致，不看完成先後） | **只要任一個失敗**，立即以第一個失敗原因 Rejected（Fail-fast） | 頁面初始化同時撈多組必要資料，缺一不可 |
| **`Promise.race(list)`** | 以**最先完成**（Settled）的那一個結果為準（不論成功或失敗） | 若最先完成的是失敗，就立刻 Rejected | **請求逾時控制**（API 請求 vs 計時器 reject 賽跑） |
| `Promise.allSettled(list)` | 等**全部**都結束，永遠回傳 `{ status, value / reason }` 陣列 | 不會因單一任務失敗而整體 Rejected | 批次寄信、同時呼叫多個獨立微服務並統計成敗 |
| `Promise.any(list)` | **任一個成功**即以第一個成功的結果 Fulfilled | **全部都失敗**時 Rejected（拋出 `AggregateError`） | 多台備援伺服器競速，只要有一台回應成功即可 |

### 綜合實測範例

```javascript
const pFast = new Promise((res) => setTimeout(() => res('A (50ms)'), 50));
const pSlow = new Promise((res) => setTimeout(() => res('B (120ms)'), 120));
const pFail = new Promise((_, rej) => setTimeout(() => rej(new Error('失敗')), 80));

Promise.all([pFast, pSlow]).then((r) => console.log('all:', r));
Promise.race([pFast, pSlow]).then((r) => console.log('race:', r));
Promise.allSettled([pFast, pFail]).then((r) => console.log('allSettled:', r));
Promise.any([pFail, pSlow]).then((r) => console.log('any:', r));
```

實測輸出（依各自完成時間印出）：

```text
race: A (50ms)
allSettled: [
  { status: 'fulfilled', value: 'A (50ms)' },
  {
    status: 'rejected',
    reason: Error: 失敗
        ...
  }
]
all: [ 'A (50ms)', 'B (120ms)' ]
any: B (120ms)
```

如果 `Promise.any()` 傳入的任務全部失敗，會收到 `AggregateError`，可透過 `err.errors` 檢視所有錯誤：

```javascript
Promise.any([
  Promise.reject(new Error('錯誤 1')),
  Promise.reject(new Error('錯誤 2')),
]).catch((err) => {
  console.log(err.name);                          // AggregateError
  console.log(err.errors.map((e) => e.message));  // [ '錯誤 1', '錯誤 2' ]
});
```

### `Promise.race()` 實戰：請求逾時保護

```javascript
function withTimeout(promise, ms) {
  let timerId;
  const timeout = new Promise((_, reject) => {
    timerId = setTimeout(() => reject(new Error(`操作逾時（超過 ${ms}ms）`)), ms);
  });

  // 記得清理計時器，避免 Node.js 行程因為殘留的 setTimeout 遲遲不結束
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timerId));
}
```

## 必記的 3 個細節

1. **在 `.then()` 裡忘記 `return`**：
   如果寫了大括號 `{ fs.readFile(...); }` 卻沒有加 `return`，下一個 `.then()` 會立刻收到 `undefined`，而不會等待該非同步工作完成（斷鏈）。
2. **誤把函式「直接呼叫」傳進 `.then()`**：
   寫成 `.then(console.log('hi'))` 會**立刻**同步執行 `console.log`，正確寫法是傳入函式本身：`.then(() => console.log('hi'))`。
3. **未捕捉的 Rejection（Unhandled Rejection）**：
   忘記寫 `.catch()` 的失敗 Promise，在現代 Node.js（v15+）中預設會直接**終止整個行程**並報錯，因此每條 Promise 鏈（或交由 `async`/`await` + `try...catch`）都應該妥善處理失敗情況。
