# Node.js 事件迴圈

學完 Callback、Promise、`async`/`await` 後，我們來揭開 Node.js 底層運作的神秘面紗：**Event Loop（事件迴圈）**。搞懂它，你就能看穿幾乎所有非同步執行順序的謎題。

> 範例以 CommonJS 撰寫，並以 Node.js v24.15.0 實測。專案若設定了 `"type": "module"`，請把範例存成 `.cjs` 執行，或把 `require()` 改寫成 `import`。
>
> 這裡談的是 Node.js 的階段模型；瀏覽器的規則見 JavaScript 的[事件迴圈](#/languages/javascript/advanced/event-loop)。

## 誰在做什麼

```mermaid
flowchart LR
    Code["JavaScript 程式碼 (V8 Call Stack)"] -->|"非同步 I/O / 計時器"| Libuv["libuv (OS 核心 / 執行緒池)"]
    Code -->|"process.nextTick()"| NextTick["nextTick Queue (最高優先權)"]
    Code -->|"Promise.then / queueMicrotask"| Micro["Microtask Queue (微任務佇列)"]
    Libuv -->|"完成後的回呼"| EL["Event Loop 各階段 (Timers → Poll → Check 等)"]
    NextTick -->|"清空後才進入下一階段"| Code
    Micro -->|"緊接 nextTick 清空"| Code
    EL -->|"Call Stack 為空時取出執行"| Code
```

簡單分工：
- **V8 引擎（Call Stack）**：單執行緒執行你的 JavaScript 程式碼。
- **libuv**：C 語言實作的跨平台函式庫。網路 I/O 等工作交由作業系統核心的非同步介面處理，檔案系統（`fs`）、DNS 等部分工作交由底層的執行緒池處理，最後由 libuv 驅動 **Event Loop**。
- **高優先佇列（`nextTick` Queue 與 Microtask Queue）**：嚴格來說**不屬於** Event Loop 的六大階段之一，但每當當前操作或一個回呼執行完畢後，Node.js 會先「插隊」清空這兩個佇列，才繼續往下個任務或階段前進。

## 六大階段

Event Loop 會不斷循環經過以下 6 個固定階段，每個階段都維護著一個 FIFO（先進先出）的回呼佇列。初學者請特別牢記加粗的 **Timers、Poll、Check** 三個核心階段：

```mermaid
flowchart TD
    T["1. Timers：執行到期的 setTimeout / setInterval"] --> P["2. Pending Callbacks：延後到下一輪的系統 I/O 回呼"]
    P --> I["3. Idle, Prepare：libuv 內部使用"]
    I --> Poll["4. Poll（輪詢）：接收新 I/O 事件並執行 I/O 回呼"]
    Poll --> C["5. Check（檢查）：執行 setImmediate() 回呼"]
    C --> Close["6. Close Callbacks：執行關閉事件（如 socket close）"]
    Close --> T
```

| 階段 | 重點說明 | 常見 API / 任務 |
| :--- | :--- | :--- |
| **1. Timers** | 檢查哪些計時器的**最小延遲門檻**已到期，並執行其回呼（注意：若前一個階段被卡住，計時器會比預期**晚**執行，不保證準時！） | `setTimeout()`、`setInterval()` |
| 2. Pending Callbacks | 執行上一輪循環延後過來的特定系統錯誤回呼（例如部分 TCP 錯誤） | 系統底層 I/O 錯誤回呼 |
| 3. Idle, Prepare | 僅供 Node.js / libuv 內部準備使用 | （開發者不直接操作） |
| **4. Poll** | **最核心階段**：計算應阻塞等待多久並接收新的 I/O 事件，執行幾乎所有 I/O 相關回呼（Timers、`setImmediate`、Close 除外）。若佇列空了且有 `setImmediate` 在排隊，會立刻結束 Poll 進入 Check 階段 | `fs.readFile()` 回呼、HTTP 請求回呼 |
| **5. Check** | 專門在 Poll 階段完成後，立即執行註冊的回呼 | **`setImmediate()`** |
| 6. Close Callbacks | 處理連線或資源突然關閉時的清理回呼 | `socket.on('close', ...)` |

## 微任務與巨任務

為了方便記憶執行順序，業界常把任務分成三個層級：

1. **同步程式碼（Call Stack）**：最優先，一口氣跑到底。
2. **微任務層**（VIP 插隊通道）——嚴格依此順序清空：
   - **第一順位的 VIP：`process.nextTick()` Queue**（一般情況下最高優先，詳見 「兩大經典難題」分頁的 ESM 例外）
   - **第二順位的 VIP：Microtask Queue**（`Promise.then` / `.catch` / `.finally`、`await` 之後的程式碼、`queueMicrotask()`）
   - *精準說明*：嚴格來說，`process.nextTick()` 是 Node.js 獨立於 ECMAScript 標準 Microtask Queue 之外的高優先佇列；教學上常與 Microtasks 統稱為微任務層。
3. **巨任務層（Macrotasks / Event Loop 各階段）**：
   - `Timers`：`setTimeout`、`setInterval`
   - `Poll`：I/O 回呼
   - `Check`：`setImmediate`
   - `Close`：`close` 事件

### 關鍵規則（Node.js 11+ 以來的重要行為）

自 Node.js 11 起，為了與瀏覽器標準保持一致：**每執行完「單一個」巨任務回呼（例如其中一個 `setTimeout` 回呼）後，Node.js 就會立刻清空 `nextTick` Queue 與 Microtask Queue，然後才去執行下一個 `setTimeout` 回呼**（而非等整個 Timers 階段所有回呼都跑完）。

驗證程式碼：

```javascript
setTimeout(() => {
  console.log('timeout 1');
  Promise.resolve().then(() => console.log('promise inside timeout 1'));
  process.nextTick(() => console.log('nextTick inside timeout 1'));
}, 0);

setTimeout(() => {
  console.log('timeout 2');
}, 0);
```

實測輸出（Node.js v24.15.0）：

```text
timeout 1
nextTick inside timeout 1
promise inside timeout 1
timeout 2
```

注意：**`timeout 1` 裡面排入的 `nextTick` 與 `Promise` 會搶在 `timeout 2` 之前執行！**

## 兩大經典難題

### 難題 A：`setTimeout(..., 0)` vs `setImmediate(...)`，誰先執行？

答案取決於**呼叫位置**：

1. **在主模組頂層呼叫 → 順序「不確定」！**
   雖然寫的是 `0` ms，但 Node.js 內部會把小於 1 ms 的延遲調整為 `1` ms。當 Event Loop 啟動進入 Timers 階段時，若系統時鐘已過了 1 ms，就先執行 `setTimeout`；若還沒滿 1 ms，就會一路滑過 Timers 進入 Check 階段先執行 `setImmediate`。兩者誰先取決於當下的系統效能。

2. **在 I/O 回呼內部呼叫 → 100% 一定是 `setImmediate` 先執行！**

   ```javascript
   const fs = require('node:fs');

   fs.readFile('hello.txt', 'utf8', () => {
     setTimeout(() => console.log('setTimeout inside I/O'), 0);
     setImmediate(() => console.log('setImmediate inside I/O'));
     process.nextTick(() => console.log('nextTick inside I/O'));
     Promise.resolve().then(() => console.log('Promise inside I/O'));
   });
   ```

   實測輸出（不論 CommonJS 或 ESM 皆固定相同）：

   ```text
   nextTick inside I/O
   Promise inside I/O
   setImmediate inside I/O
   setTimeout inside I/O
   ```

   **為什麼？** 因為 `fs.readFile` 的回呼正處於 **Poll 階段**：
   1. 回呼結束後先清空微任務：`nextTick` → `Promise`。
   2. 接著 Event Loop 往下一個階段前進，Poll 的下一站**就是 Check 階段**，所以 `setImmediate` 一定會立刻執行。
   3. 直到下一輪循環回到 **Timers 階段**，才會輪到 `setTimeout`。

### 難題 B：`process.nextTick()` vs `Promise.then()`，誰先執行？

在**絕大多數情況**下（包括所有非同步回呼函式內，以及 CommonJS 檔案頂層），**`process.nextTick()` 永遠優先於 `Promise.then()`**：

```javascript
// CommonJS (test.cjs 或預設 .js)
console.log('sync 1');
setTimeout(() => console.log('setTimeout'), 0);
setImmediate(() => console.log('setImmediate'));
Promise.resolve().then(() => console.log('Promise.then'));
process.nextTick(() => console.log('process.nextTick'));
console.log('sync 2');
```

實測輸出（Node.js v24.15.0）：

```text
sync 1
sync 2
process.nextTick
Promise.then
setTimeout      ← 註：頂層 setTimeout(..., 0) 與 setImmediate() 的相對順序仍依系統排程而不固定
setImmediate    ← （此為其中一種常見順序，呼應難題 A）
```

> **進階冷知識（ESM 頂層差異）**：若在 **ES Modules（`"type": "module"` 或 `.mjs`）的頂層作用域**直接執行完全相同的程式碼，因為 Node.js 是透過 Promise 微任務機制來評估載入 ESM 模組的，**頂層**的 `Promise.then` 會先加入正在執行的 Microtask queue，實測結果會變成：
>
> ```text
> sync 1
> sync 2
> Promise.then
> process.nextTick
> setTimeout      ← 註：頂層 setTimeout(..., 0) 與 setImmediate() 的相對順序仍依系統排程而不固定
> setImmediate    ← （此為其中一種常見順序，呼應難題 A）
> ```
>
> 不過一旦進入 I/O 或 `setTimeout` 等一般回呼函式內，即使在 ESM 中，依然是 `process.nextTick` 先於 `Promise.then`（如難題 A 實測所示）。

## 避免餓死 Event Loop

因為 Event Loop 會把 **`process.nextTick()` 佇列完全清空**才肯往下個階段前進，如果你在 `process.nextTick()` 裡面**遞迴呼叫自己**：

```javascript
// ❌ 危險示範：會無限插隊，導致 I/O 與 setTimeout 永遠得不到執行機會！
function starve() {
  process.nextTick(starve);
}
```

這會讓 Event Loop 發生**飢餓（Starvation）**，所有請求與檔案操作都會永遠卡住。

> **官方建議**：除非非常確定需要在「當前堆疊結束、Event Loop 繼續前」處理錯誤或清理資源（或維持舊有事件觸發順序），否則多數情況下**優先使用 `setImmediate()`**（排入 Check 階段，讓 I/O 有喘息空間），或是標準跨平台的 `Promise` / `queueMicrotask()`。

## 輸出順序預測題

先試著自己推演下面這段 CommonJS 程式的輸出，再對照下方解析：

```javascript
console.log('1. script start');

setTimeout(() => {
  console.log('2. setTimeout');
}, 0);

async function async1() {
  console.log('3. async1 start');
  await async2();
  console.log('4. async1 end');
}

async function async2() {
  console.log('5. async2');
}

async1();

new Promise((resolve) => {
  console.log('6. promise constructor');
  resolve();
}).then(() => {
  console.log('7. promise then');
});

process.nextTick(() => {
  console.log('8. nextTick');
});

console.log('9. script end');
```

**逐步推演：**
1. 同步印出 `1. script start`。
2. `setTimeout(..., 0)` 排入 **Timers 佇列**（`2`）。
3. 呼叫 `async1()`：在第一個 `await` **之前**的內容全是同步的！印出 `3. async1 start`。
4. 呼叫 `async2()`：同步印出 `5. async2` 並回傳已實現的 Promise；接著 `await` 把 `4. async1 end` 排入 **Microtask 佇列**（`4`）。
5. `new Promise(...)` 的 executor 函式是**同步**執行的！印出 `6. promise constructor`，呼叫 `resolve()` 後，`.then(...)` 排入 **Microtask 佇列**（`7`，排在 `4` 後面）。
6. `process.nextTick(...)` 排入 **`nextTick` 佇列**（`8`）。
7. 同步印出 `9. script end`。
8. 同步堆疊清空，依序清空佇列：`nextTick`（`8`） → Microtask（`4`、`7`） → Timers（`2`）。

**實測輸出（Node.js v24.15.0）：**

```text
1. script start
3. async1 start
5. async2
6. promise constructor
9. script end
8. nextTick
4. async1 end
7. promise then
2. setTimeout
```
