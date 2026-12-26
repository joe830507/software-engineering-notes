# 單執行緒與非阻塞 I/O

同步、Callback、Promise 與事件迴圈的細節見[非同步與事件迴圈](#/languages/node/async/blocking)。

## 「單執行緒」真正的意思

這是面試與初學最常被問到、也最容易被誤解的一句話。精準的說法是：

> **你的 JavaScript 主程式碼運行在「單一主執行緒（Single Main Thread）」上；但整個 Node.js 行程（Process）底層並不是只有 1 條執行緒。**

除了負責執行你 JS 程式碼與 Event Loop 的主執行緒之外，底層還存在：
- **libuv Thread Pool**（預設 4 條背景執行緒，處理檔案/加密/DNS/壓縮等任務）
- **V8 引擎的背景執行緒**（協助進行垃圾回收 GC 與背景 JIT 編譯優化）

之所以依然強調 Node.js 是「單執行緒模型」，是因為開發者在撰寫一般 JS 業務邏輯時，**同一時間只會有一行 JavaScript 指令在主執行緒上執行**。

## 生活化比喻：餐廳服務生模型

想像一間很忙的餐廳，客人不斷走進來點餐（＝使用者發送 HTTP 請求到伺服器）：

### 模式 A：傳統「多執行緒阻塞（Blocking）」模型
- 每來 1 位客人，餐廳就專門派 1 位服務生站著服務他。
- 客人點餐後，服務生把單子交給廚房，然後**什麼都不做，原地乾等**廚房把菜做好（＝等待資料庫查詢或讀取檔案）。
- 當同時有 1,000 位客人，就需要 1,000 位服務生；每位服務生都要佔用薪水與走道空間（＝記憶體與執行緒切換成本 Context Switch），很快餐廳就會爆滿或卡住。

### 模式 B：Node.js「單執行緒非同步（Non-blocking）」模型
- 整個外場只有 **1 位動作極快的超級服務生（主執行緒 + Event Loop）**。
- 客人 A 點餐後，服務生把單子丟給廚房（＝OS / Thread Pool），**不等出餐**，立刻轉身去招呼客人 B 與客人 C。
- 廚房把客人 A 的菜做好後按鈴通知（＝觸發事件/Callback），服務生再順手把菜端給客人 A。
- 於是 1 位服務生就能流暢地同時招呼大量客人！

```mermaid
sequenceDiagram
    participant C1 as 使用者 A
    participant C2 as 使用者 B
    participant Main as Node.js 主執行緒 (Event Loop)
    participant IO as OS / libuv Thread Pool

    C1->>Main: 1. 發送請求 A (需查資料庫 2 秒)
    Main->>IO: 2. 交辦查詢任務 A (非阻塞，立即返回)
    Note over Main: 主執行緒未被卡住，繼續接單！
    C2->>Main: 3. 發送請求 B (需讀檔案 0.5 秒)
    Main->>IO: 4. 交辦讀檔任務 B (非阻塞，立即返回)
    IO-->>Main: 5. 任務 B 完成，通知主執行緒
    Main-->>C2: 6. 回傳結果給使用者 B
    IO-->>Main: 7. 任務 A 完成，通知主執行緒
    Main-->>C1: 8. 回傳結果給使用者 A
```

| 比較項目 | 傳統「一請求一執行緒」阻塞模型 | Node.js「單執行緒 + 非同步 I/O」模型 |
| :--- | :--- | :--- |
| **等待 I/O 時的狀態** | 該執行緒原地等待（阻塞） | 釋放主執行緒去處理其他請求（非阻塞） |
| **記憶體與切換開銷** | 高（大量執行緒堆疊與 Context Switch） | **低**（只維護單一 JS 主執行緒） |
| **共享狀態與鎖（Lock）** | 需小心處理競態條件（Race Condition）與死結 | 單一 JS 主執行緒大大減少傳統記憶體鎖的複雜度 |
| **遭遇重度 CPU 運算** | 只影響該執行緒，其他請求仍可分配到別的核心 | **嚴重！整個主執行緒會被卡死，所有請求都停擺** |

## 阻塞與非阻塞實測

先不用背 `fs` 的用法（細節見[檔案系統](#/languages/node/core/fs)），先透過這支 `io_demo.js` 親眼看一次執行順序的差異。

假設同資料夾有一個文字檔 `sample.txt`，內容為 `Hello from Node.js!`：

```javascript
const fs = require('node:fs');
const path = require('node:path');

const target = path.join(__dirname, 'sample.txt');

console.log('--- 同步讀取（阻塞） ---');
console.log('1. 準備同步讀取檔案');
const syncData = fs.readFileSync(target, 'utf8');
console.log('2. 同步讀到內容：', syncData.trim());
console.log('3. 同步讀取之後的程式碼');

console.log('\n--- 非同步讀取（非阻塞） ---');
console.log('A. 準備非同步讀取檔案');
fs.readFile(target, 'utf8', (err, asyncData) => {
  if (err) {
    console.error('讀取失敗：', err);
    return;
  }
  console.log('B. 非同步讀到內容：', asyncData.trim());
});
console.log('C. 非同步讀取之後的程式碼');
```

實際執行結果：

```text
$ node io_demo.js
--- 同步讀取（阻塞） ---
1. 準備同步讀取檔案
2. 同步讀到內容： Hello from Node.js!
3. 同步讀取之後的程式碼

--- 非同步讀取（非阻塞） ---
A. 準備非同步讀取檔案
C. 非同步讀取之後的程式碼
B. 非同步讀到內容： Hello from Node.js!
```

仔細看後半段的輸出順序：**`A` → `C` → `B`**！
當 `fs.readFile()` 把讀檔工作交給底層後，主執行緒**不會停下來等**，而是直接往下執行印出 `C`；等到檔案真的讀完，才透過 Event Loop 呼叫回呼函式印出 `B`。

## I/O 密集型 vs CPU 密集型

延續餐廳的比喻：**如果唯一的那位超級服務生，突然站在原地自己徒手切 10,000 顆洋蔥（重度運算），而不是把工作丟給廚房呢？** 那外場所有新客人都沒人招呼，整間餐廳會瞬間癱瘓！

這就是為什麼我們必須區分兩種應用程式類型：

| 特性 | I/O 密集型（I/O-bound） | CPU 密集型（CPU-bound） |
| :--- | :--- | :--- |
| **時間主要花在哪？** | **等待外部回應**（硬碟、資料庫、其他 API、網路傳輸） | **消耗處理器運算**（大量迴圈計算、加解密、影像/影片轉檔、大型 JSON 演算） |
| **常見實務場景** | REST API、CRUD 後台、聊天室、即時推播、爬蟲、代理伺服器 | 影片轉碼、機器學習模型推論、複雜統計模擬、3D 渲染、同步壓縮大檔 |
| **是否適合直接放 Node.js 主執行緒？** | **非常適合！**（發揮非阻塞 I/O 最大優勢） | **不適合！**（會阻塞 Event Loop，拖垮所有並行請求） |

看看這段會「卡死伺服器」的危險寫法：

```javascript
// 反面教材：在主執行緒執行大量同步運算
function heavyWork() {
  const start = Date.now();
  while (Date.now() - start < 5000) {
    // 佔死主執行緒 5 秒鐘，期間 Event Loop 無法處理任何其他請求或計時器！
  }
}
```

如果一個 HTTP 伺服器在某個路由裡呼叫了 `heavyWork()`，這 5 秒內**即使其他使用者只是要求回傳一句 `"OK"`，也必須排隊等滿 5 秒才會收到回應。**

> **那如果 Node.js 專案真的遇到 CPU 密集任務怎麼辦？**
> 實務上並不是完全不能用 Node.js，而是要把它移出主執行緒（實作見[多核心擴展](#/languages/node/scaling/multicore)）：
> - 使用 **`worker_threads`**：把重度運算丟到獨立的 JS 工作執行緒。
> - 使用 **`child_process`** 或交給外部專門服務（例如 Python / Go / Rust 微服務或雲端轉檔服務）。
> - 使用 **`cluster`**（或 PM2 Cluster 模式）：善用多核心 CPU 同時跑多個 Node.js 行程。

## 優點與限制

- **優點**：高併發 I/O 效能優秀、記憶體開銷較低、不必在一般 JS 邏輯中處理傳統多執行緒共享記憶體的鎖（Mutex / Lock）。
- **限制**：預設單一行程只使用一個 CPU 核心執行 JS；若不當使用同步 API 或重度 CPU 運算，會阻塞整台伺服器；且主執行緒若發生未捕捉的例外崩潰，會導致該行程停止（需搭配集中式錯誤處理與行程管理工具）。
