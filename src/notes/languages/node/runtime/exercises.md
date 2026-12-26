# 執行環境練習

先自己動手寫完、執行過，再切到「參考解答」核對。

## 打造系統與環境檢查腳本

### 題目

撰寫 `sysinfo.js`，依序印出：
1. Node.js 版本（`process.version`）
2. 作業系統平台與 CPU 架構（`process.platform`、`process.arch`）
3. 目前行程 PID（`process.pid`）
4. 目前工作目錄（`process.cwd()`）與檔案所在目錄（`__dirname`）
5. `globalThis === global` 的比較結果

### 參考解答

```javascript
console.log('Node.js 版本：', process.version);
console.log('作業系統平台：', process.platform);
console.log('CPU 架構：', process.arch);
console.log('行程 PID：', process.pid);
console.log('工作目錄 (cwd)：', process.cwd());
console.log('檔案目錄 (__dirname)：', __dirname);
console.log('globalThis === global：', globalThis === global);
```

執行 `node sysinfo.js` 後，會看到各欄位資訊，且最後一行為 `true`。

## 命令列問候與環境變數切換

### 題目

撰寫 `greet.js`，需求如下：
1. 從 `process.argv` 讀取第 1 個使用者參數作為名字；若沒有傳入，則印出錯誤提示到 `console.error`，並設定 `process.exitCode = 1` 後結束（不要呼叫 `process.exit()`）。
2. 讀取環境變數 `GREETING`，若未設定則預設為 `'哈囉'`。
3. 印出 `${greeting}，${name}！`。

### 參考解答

```javascript
const name = process.argv[2];

if (!name) {
  console.error('請提供名字！用法：node greet.js <你的名字>');
  process.exitCode = 1;
} else {
  const greeting = process.env.GREETING || '哈囉';
  console.log(`${greeting}，${name}！`);
}
```

測試方式：
- macOS / Linux：`GREETING=早安 node greet.js 小明`
- Windows PowerShell：`$env:GREETING="早安"; node greet.js 小明`
- 沒傳參數：`node greet.js`（輸出錯誤訊息且結束狀態碼為 `1`）

## 親手驗證 `__dirname` vs `process.cwd()`

### 題目

1. 建立一個測試資料夾（例如 `test_dir`），在裡面建立 `whereami.js`，印出 `__dirname` 與 `process.cwd()`。
2. 先在 `test_dir` 內執行 `node whereami.js`。
3. 回到上一層資料夾，改執行 `node test_dir/whereami.js`。
4. 觀察兩次輸出的差異並說明原因。

### 參考解答

```javascript
// test_dir/whereami.js
console.log('__dirname     :', __dirname);
console.log('process.cwd() :', process.cwd());
```

預期現象：
- 在 `test_dir` 內執行時，兩者路徑相同（都指向 `.../test_dir`）。
- 回到上一層執行 `node test_dir/whereami.js` 時，`__dirname` **依然指向 `.../test_dir`**（程式檔案所在位置），但 `process.cwd()` **會指向上一層資料夾**（你下指令的位置）。

## 阻塞 vs 非阻塞思考題

### 題目

假設你有一支程式，裡面同時有：
- `console.log('1')`
- `setTimeout(() => console.log('2'), 0)`（設定 0 毫秒計時器）
- `console.log('3')`

請先預測輸出順序，再進 Node.js REPL 或建立 `.js` 檔驗證結果。並思考：如果在 `setTimeout` 之後立刻跑一個耗時 3 秒的同步 `while` 迴圈，`2` 大約會在幾秒後才印出來？為什麼？

### 參考解答

實際輸出順序為：
```text
1
3
2
```

原因：
- `console.log('1')` 與 `console.log('3')` 是同步程式碼，直接在主執行緒依序執行。
- `setTimeout(..., 0)` 雖然延遲設為 `0`，但它的回呼函式仍然會交給 Event Loop 排程，**必須等主執行緒目前所有同步程式碼都跑完**後才會被執行。
- 因此，如果後面卡了一個耗時 3 秒的同步 `while` 迴圈，主執行緒就被阻塞了 3 秒，`2` 最快也要等到 **3 秒之後**才會被印出來！這正是為什麼絕對不能在 Node.js 主執行緒做耗時同步運算。
