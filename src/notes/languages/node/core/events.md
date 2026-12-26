# 事件驅動：EventEmitter

Node.js 的宣傳語除了「非阻塞 I/O」之外，另一句核心關鍵詞就是 **「事件驅動（Event-driven）」**。這背後的心臟，就是 **`node:events`** 模組提供的 **`EventEmitter`** 類別。

> 範例以 CommonJS 撰寫，並以 Node.js v24.15.0 實測。專案若設定了 `"type": "module"`，請把範例存成 `.cjs` 執行，或把 `require()` 改寫成 `import`。

## 生活比喻

你可以把 `EventEmitter` 想像成 **YouTube 頻道通知系統**：

- **發射者（Emitter / Publisher）**：YouTube 頻道主。他不需要知道有哪些觀眾正在看，只要在發新片時大喊一聲：「`emit('newVideo', 影片標題)`！」
- **監聽者（Listener / Subscriber）**：按下小鈴鐺的觀眾。你可以用 `.on('newVideo', 函式)` 訂閱，也可以用 `.once('newVideo', 函式)` 表示「只通知我這一次，之後不用了」。
- **解耦（Decoupling）的好處**：頻道主不用寫死「寄信給 A、傳 LINE 給 B、推播給 C」；未來新增 D 觀眾只要自己訂閱即可，原本的程式碼完全不用修改！

這個設計模式在軟體工程中稱為**觀察者模式（Observer Pattern）**，或概念相近的**發布-訂閱模式（Publisher–Subscriber）**。

## 處處都是 EventEmitter

學會 `EventEmitter` 不是只為了自己寫小工具——Node.js 內建的大量核心物件**全都直接或間接繼承自 `EventEmitter`**：

| 核心物件／模組 | 常見事件 |
| :--- | :--- |
| `fs.ReadStream`（讀取串流） | `'open'`、`'data'`、`'end'`、`'error'`、`'close'` |
| `fs.WriteStream`（寫入串流） | `'open'`、`'drain'`、`'finish'`、`'error'`、`'close'` |
| `http.Server`（HTTP 伺服器） | `'request'`、`'connection'`、`'listening'`、`'close'`、`'error'` |
| `http.IncomingMessage`（HTTP 請求 `req`） | `'data'`、`'end'`、`'aborted'`、`'close'` |
| `net.Socket`（TCP 連線） | `'connect'`、`'data'`、`'timeout'`、`'end'`、`'close'` |
| `process`（全域行程物件） | `'exit'`、`'SIGINT'`、`'uncaughtException'`、`'unhandledRejection'` |

## 核心 API

```javascript
const { EventEmitter } = require('node:events');

const emitter = new EventEmitter();

// 1. .on(eventName, listener)：持續監聽，每次觸發都會執行（別名為 .addListener）
emitter.on('greet', (name, time) => {
  console.log(`on: 嗨，${name}！現在是${time}`);
});

// 2. .once(eventName, listener)：單次監聽，觸發一次後會自動移除自己
emitter.once('firstLogin', (user) => {
  console.log(`once: 歡迎首次登入，${user}`);
});

// 3. .emit(eventName, ...args)：觸發事件，可同時傳遞多個參數
console.log('before emit');
emitter.emit('greet', 'Alice', '早上');
console.log('after emit');

emitter.emit('firstLogin', 'Alice'); // 會觸發
emitter.emit('firstLogin', 'Bob');   // 不會觸發（已經自動移除了）

// 4. 檢視監聽器數量
console.log('listenerCount greet:', emitter.listenerCount('greet'));
console.log('listenerCount firstLogin:', emitter.listenerCount('firstLogin'));
```

**實測輸出（Node.js v24.15.0）：**

```text
before emit
on: 嗨，Alice！現在是早上
after emit
once: 歡迎首次登入，Alice
listenerCount greet: 1
listenerCount firstLogin: 0
```

請特別盯著輸出前三行：
**`on: 嗨，Alice！現在是早上` 出現在 `before emit` 和 `after emit` 的「中間」！**
這證明了一個新手極易搞錯的重點（詳見 「4 大特性與陷阱」分頁）：**`emit()` 本身是同步執行的！**

### 其他常用方法速查

| 方法 | 作用 |
| :--- | :--- |
| `.off(event, fn)` / `.removeListener(event, fn)` | 移除**指定**的監聽函式（必須傳入原本的同一個函式參考！） |
| `.removeAllListeners(event?)` | 移除某個事件（或省略參數移除全部事件）的所有監聽器 |
| `.listenerCount(event)` | 查詢某個事件目前掛了幾個監聽器 |
| `.eventNames()` | 回傳目前所有已註冊監聽器的事件名稱陣列 |
| `.setMaxListeners(n)` | 調整單一事件的監聽器數量警告上限（預設為 `10`；設為 `0` 表示不限制） |

## 繼承 EventEmitter 封裝邏輯

在真實專案中，我們很少只建立裸的 `new EventEmitter()`，而是讓自己的類別繼承 `EventEmitter`：

```javascript
const { EventEmitter } = require('node:events');

class OrderManager extends EventEmitter {
  createOrder(item, price) {
    const order = { id: 'ORD-001', item, price };
    // 只負責建立訂單並廣播事件，不直接耦合寄信、扣庫存、記 Log 等副作用
    this.emit('created', order);
    return order;
  }
}

const orders = new OrderManager();

// 模組 A：負責寄送確認信
orders.on('created', (o) => {
  console.log(`[寄信] 訂單 ${o.id} 已建立：${o.item}`);
});

// 模組 B：負責記錄稽核日誌
orders.on('created', (o) => {
  console.log(`[日誌] 金額 $${o.price}`);
});

orders.createOrder('機械鍵盤', 2500);
```

**實測輸出：**

```text
[寄信] 訂單 ORD-001 已建立：機械鍵盤
[日誌] 金額 $2500
```

未來如果產品經理要求「下單後順便通知 LINE 機器人」，你完全不需要動到 `OrderManager` 類別的程式碼，只要在外部再加一個 `orders.on('created', notifyLine)` 即可。

## 4 大特性與陷阱

1. **`emit()` 是同步執行的，不是非同步！**
   當你呼叫 `emitter.emit('data', x)`，所有監聽 `'data'` 的函式會**立刻在當前呼叫堆疊裡，依照註冊順序逐一執行完畢**，`emit()` 才會返回。如果某個監聽器裡做了耗時的同步運算，後面的程式碼也會被卡住。
   （若真要延後觸發，可以在監聽器內使用 `setImmediate()`。）

2. **特殊的 `'error'` 事件：不監聽就會讓整個程式崩潰！**
   這是 Node.js 裡極具代表性的保護機制：當一個 `EventEmitter` 觸發 **`'error'`** 事件時，如果**沒有任何監聽器監聽 `'error'`**，Node.js 會直接把該錯誤拋出成為未捕捉例外（Uncaught Exception），導致**整個行程當場崩潰**。

   ```javascript
   const { EventEmitter } = require('node:events');
   const ee = new EventEmitter();

   // ✅ 永遠記得先註冊 error 監聽器
   ee.on('error', (err) => {
     console.error('安全捕捉到錯誤：', err.message);
   });

   ee.emit('error', new Error('連線異常')); // 若沒寫上面的 .on('error')，程式會直接 crash！
   ```

3. **忘記移除監聽器導致記憶體洩漏（Memory Leak）**
   如果你在每次 HTTP 請求進來時都對**長生命週期的全域物件**呼叫 `globalEmitter.on('update', handler)`，卻從不移除，監聽器會越積越多、佔用記憶體永遠不釋放。當同一個事件的監聽器超過 **10 個**（預設值），Node.js 會印出 **`MaxListenersExceededWarning`** 警告。
   - **解法**：只需要聽一次就用 **`.once()`**；重複使用完畢記得呼叫 **`.off()`**（注意：監聽時**必須把函式存成變數**，因為兩個內容一樣的匿名箭頭函式在記憶體中不是同一個參考，無法互相移除！）。

   ```javascript
   // ❌ 無法移除：兩個箭頭函式是不同的物件參考
   emitter.on('tick', () => console.log('tick'));
   emitter.off('tick', () => console.log('tick')); // 沒有效果！

   // ✅ 正確寫法：保留同一個函式參考
   const onTick = () => console.log('tick');
   emitter.on('tick', onTick);
   emitter.off('tick', onTick); // 成功移除！
   ```

4. **一定要先 `.on()` 註冊，再 `.emit()` 觸發**
   `EventEmitter` **不會**「重播歷史事件」。如果某個事件在你呼叫 `.on()` 之前就已經 `emit()` 完了，你的監聽器將永遠收不到該次通知。

## `events.once()`

如果你只想「等某個事件發生一次，並用 `await` 接住它的參數」，`node:events` 內建了靜態工具函式 **`once(emitter, eventName)`**，它會回傳一個 Promise：

```javascript
const { EventEmitter, once } = require('node:events');

async function waitForServer() {
  const server = new EventEmitter();
  setTimeout(() => server.emit('ready', 3000), 10);

  // 會自動回傳事件參數組成的陣列，且若期間觸發 'error' 會自動 reject！
  const [port] = await once(server, 'ready');
  console.log('伺服器就緒於 Port：', port);
}

waitForServer();
```

更棒的是，`events.once()` 還自動處理 `'error'` 事件（轉為 `Promise.reject`），並支援傳入 `{ signal: AbortSignal }` 實作逾時取消。
