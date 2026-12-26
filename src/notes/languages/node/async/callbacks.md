# Callback 與錯誤優先慣例

在 Promise 與 `async`/`await` 問世之前，Node.js 最基礎的非同步模式就是**回呼函式（Callback）**。

> 範例以 CommonJS 撰寫，並以 Node.js v24.15.0 實測。專案若設定了 `"type": "module"`，請把範例存成 `.cjs` 執行，或把 `require()` 改寫成 `import`。

## 什麼是 Callback

回呼函式就是「**把一個函式當作參數，傳給另一個函式，並在適當時機被呼叫回來**」。

JavaScript 的函式是一級物件（First-class citizen），因此可以當成參數傳遞：

```javascript
function greet(name, callback) {
  console.log(`準備向 ${name} 打招呼...`);
  callback(`嗨，${name}！`);
}

greet('Alice', (message) => {
  console.log(message);
});
```

> **重要觀念**：**「使用 Callback」不等於「一定是非同步」！**
> 上面的 `greet()` 以及陣列的 `[1, 2, 3].map(x => x * 2)` 都用了 Callback，但它們都是**同步**執行完畢的。只有當 Callback 被交給計時器（`setTimeout`）、I/O API（`fs.readFile`）或事件監聽等非同步機制時，它才會在未來被呼叫。

## Error-first Callback

Node.js 的傳統非同步 API（如 `fs.readFile`、`dns.lookup`）幾乎都嚴格遵守 **Error-first Callback（錯誤優先回呼）** 慣例：

```javascript
(err, data) => {
  // 1. 第一個參數永遠留給「錯誤物件」：成功時為 null（或 undefined），失敗時為 Error 實例
  // 2. 第二個（及後續）參數才是「成功時的結果資料」
}
```

### 為什麼 Node.js 要設計成錯誤放第一個參數？

因為在非同步執行中，錯誤是**未來才會發生**的，無法用外層的 `try...catch` 接住（見 「常見陷阱」分頁）。強制把 `err` 放在第一個參數，可以提醒開發者：**「在碰 `data` 之前，請先檢查有沒有出錯！」**

標準的寫法會搭配**提早返回（Early Return）**：

```javascript
const fs = require('node:fs');

fs.readFile('config.json', 'utf8', (err, data) => {
  if (err) {
    console.error('無法讀取設定檔：', err.message);
    return; // ⚠️ 關鍵：出錯後立刻結束，避免往下執行存取 undefined 的 data
  }

  console.log('設定檔內容長度：', data.length);
});
```

## 回呼地獄

單一非同步操作用 Callback 還很清爽，但如果任務具有**前後相依順序**——例如「讀使用者資料 → 用使用者 ID 查訂單 → 用訂單 ID 查物流 → 寫入紀錄檔」——程式碼就會不斷往右縮排，形成所謂的**回呼地獄（Callback Hell）**，又稱**末日金字塔（Pyramid of Doom）**：

```javascript
const fs = require('node:fs');

// ❌ 反面教材：巢狀過深的 Callback Hell
fs.readFile('user.txt', 'utf8', (err, userId) => {
  if (err) return console.error('讀取使用者失敗：', err);

  fs.readFile(`orders-${userId.trim()}.txt`, 'utf8', (err, orderId) => {
    if (err) return console.error('讀取訂單失敗：', err);

    fs.readFile(`shipping-${orderId.trim()}.txt`, 'utf8', (err, status) => {
      if (err) return console.error('讀取物流失敗：', err);

      fs.writeFile('report.txt', `物流狀態：${status}`, (err) => {
        if (err) return console.error('寫入報表失敗：', err);
        console.log('全部完成！');
      });
    });
  });
});
```

這種寫法有 3 個明顯痛點：
1. **橫向膨脹難閱讀**：邏輯越多層，縮排越深，很難一眼看出流程主軸。
2. **錯誤處理高度重複**：每一層都要重複寫一次 `if (err) return ...`，不能統一交由單一出口處理。
3. **難以組合與維護**：想在中間安插條件分支、或讓其中兩步同時執行（平行化），程式會瞬間變得極其混亂。

## 常見陷阱

1. **外層的 `try...catch` 接不住非同步 Callback 的錯誤**

   ```javascript
   const fs = require('node:fs');

   try {
     fs.readFile('不存在的檔案.txt', 'utf8', (err, data) => {
       if (err) throw err; // ❌ 這個 throw 發生在未來另一個呼叫堆疊中！
     });
   } catch (e) {
     // 永遠不會進到這裡！因為 try 區塊早在讀檔開始後就已執行完畢
     console.log('這裡接不到錯誤：', e.message);
   }
   ```

   **解法**：在 Callback 內部直接處理 `err`，或改用後面要學的 Promise / `async`/`await`。

2. **處理完 `err` 忘記 `return`**
   如果只寫 `if (err) { console.error(err); }` 沒加 `return`，程式會繼續往下執行，此時 `data` 可能是 `undefined`，導致第二個無關的錯誤（如 `TypeError: Cannot read properties of undefined`）。

3. **不一致的回呼時機（別讓函式「有時同步、有時非同步」）**
   這在社群中常稱為「釋放 Zalgo」：若一個接受 Callback 的函式在快取命中時同步呼叫 `cb(null, cached)`，未命中時卻透過 `fs.readFile` 非同步呼叫 `cb`，呼叫端就無法預期執行順序，極易產生微妙的 Bug。若需要延遲成非同步，可統一改用 Promise 或 `process.nextTick` / `queueMicrotask`。

## `util.promisify()`

維護舊專案時，如果遇到只提供 Error-first Callback 的函式，Node.js 內建的 `node:util` 模組提供 `promisify()`，能把它自動包成回傳 Promise 的版本：

```javascript
const fs = require('node:fs');
const { promisify } = require('node:util');

const readFileAsync = promisify(fs.readFile);

readFileAsync('hello.txt', 'utf8')
  .then((data) => console.log(data))
  .catch((err) => console.error(err.message));
```

> **提示**：現代 Node.js 針對 `fs` 等核心模組已經直接內建 Promise 版本（例如 `require('node:fs/promises')`），新專案直接使用即可，不必自己 `promisify`。
