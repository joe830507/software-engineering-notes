# 非同步練習

先自己動手寫完、執行過，再切到「參考解答」核對。

## 判斷同步 vs 非同步執行順序

### 題目

不實際執行，請寫出下列程式碼的輸出順序，並說明原因：

```javascript
console.log('開始');
setTimeout(() => console.log('計時器 1'), 100);
setTimeout(() => console.log('計時器 2'), 0);
console.log('結束');
```

### 參考解答

```text
開始
結束
計時器 2
計時器 1
```

說明：`開始` 與 `結束` 是同步程式碼，會在 Call Stack 中最先依序執行。兩個 `setTimeout` 都交給 libuv 計時並排入 Timers 階段，由於 `0ms`（實際門檻約 1ms）比 `100ms` 早到期，因此 `計時器 2` 會先於 `計時器 1` 印出。

## 將 Error-first Callback 包裝成 Promise

### 題目

假設有一個傳統 Error-first Callback 函式 `legacyAdd(a, b, callback)`：

```javascript
function legacyAdd(a, b, callback) {
  setTimeout(() => {
    if (typeof a !== 'number' || typeof b !== 'number') {
      callback(new Error('參數必須都是數字'));
      return;
    }
    callback(null, a + b);
  }, 50);
}
```

請手動撰寫 `addAsync(a, b)` 回傳一個 Promise，並分別測試正常輸入 `(3, 7)` 與錯誤輸入 `(3, 'x')`。

### 參考解答

```javascript
function legacyAdd(a, b, callback) {
  setTimeout(() => {
    if (typeof a !== 'number' || typeof b !== 'number') {
      callback(new Error('參數必須都是數字'));
      return;
    }
    callback(null, a + b);
  }, 50);
}

function addAsync(a, b) {
  return new Promise((resolve, reject) => {
    legacyAdd(a, b, (err, result) => {
      if (err) return reject(err);
      resolve(result);
    });
  });
}

async function main() {
  try {
    console.log('3 + 7 =', await addAsync(3, 7));
    console.log('3 + x =', await addAsync(3, 'x'));
  } catch (err) {
    console.error('捕捉錯誤：', err.message);
  }
}

main();
```

預期輸出：

```text
3 + 7 = 10
捕捉錯誤： 參數必須都是數字
```

（延伸：實務上也可以直接寫 `const { promisify } = require('node:util'); const addAsync = promisify(legacyAdd);`！）

## 平行加速（`async`/`await` + `Promise.all`）

### 題目

以下有三個模擬 API 的非同步函式（各需 300ms）：
- `getConfig()` 回傳 `{ theme: 'dark' }`
- `getUser()` 回傳 `{ name: 'Bob' }`
- `getRoles()` 回傳 `['admin']`

請寫出一個 `loadDashboard()` 函式：
1. **同時**啟動三個請求（總耗時約 300ms，而非 900ms）。
2. 用 `try...catch` 捕捉可能發生的錯誤。
3. 回傳並印出合併後的物件 `{ config, user, roles }`。

### 參考解答

```javascript
const mockFetch = (data, ms = 300) =>
  new Promise((resolve) => setTimeout(() => resolve(data), ms));

const getConfig = () => mockFetch({ theme: 'dark' });
const getUser = () => mockFetch({ name: 'Bob' });
const getRoles = () => mockFetch(['admin']);

async function loadDashboard() {
  try {
    const start = Date.now();
    const [config, user, roles] = await Promise.all([
      getConfig(),
      getUser(),
      getRoles(),
    ]);
    const elapsed = Date.now() - start;
    console.log(`載入完成（耗時約 ${elapsed}ms）`);
    return { config, user, roles };
  } catch (err) {
    console.error('載入儀表板失敗：', err.message);
    return null;
  }
}

loadDashboard().then((result) => console.log(result));
```

預期輸出：

```text
載入完成（耗時約 305ms）
{
  config: { theme: 'dark' },
  user: { name: 'Bob' },
  roles: [ 'admin' ]
}
```

## Event Loop 執行順序挑戰

### 題目

請預測以下 CommonJS 程式的輸出順序（假設 `hello.txt` 存在）：

```javascript
const fs = require('node:fs');

console.log('A');

fs.readFile('hello.txt', 'utf8', () => {
  console.log('B');
  setTimeout(() => console.log('C'), 0);
  setImmediate(() => console.log('D'));
  Promise.resolve().then(() => console.log('E'));
  process.nextTick(() => console.log('F'));
});

Promise.resolve().then(() => console.log('G'));
process.nextTick(() => console.log('H'));

console.log('I');
```

### 參考解答

實測輸出順序：

```text
A
I
H
G
B
F
E
D
C
```

推演說明：
1. 同步程式碼：`A` → 啟動非同步 `fs.readFile` → 註冊 `G`（Microtask）、`H`（`nextTick`） → `I`。
2. 同步結束，先清空 VIP 佇列（CJS 頂層）：`H`（`nextTick`） → `G`（`Promise`）。
3. 進入 Poll 階段執行讀檔回呼：同步印出 `B` → 註冊 `C`（Timers）、`D`（Check）、`E`（Microtask）、`F`（`nextTick`）。
4. 讀檔回呼結束後清空 VIP 佇列：`F`（`nextTick`） → `E`（`Promise`）。
5. 離開 Poll 進入下一階段 Check：`D`（`setImmediate`）。
6. 下一輪回到 Timers：`C`（`setTimeout`）。
