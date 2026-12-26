# 除錯技巧

> 範例以 CommonJS 撰寫，並以 Node.js v24.15.0 實測。專案若設定了 `"type": "module"`，請把範例存成 `.cjs` 執行，或把 `require()` 改寫成 `import`。

## `console.log` 的限制

幾乎每個初學者遇到 Bug 的第一個反射動作，就是在程式碼裡瘋狂塞 `console.log('到這裡了', data)`。對於兩三行的小問題它確實很快，但一旦遇到複雜邏輯就會立刻撞牆：

| 痛點 | `console.log` 的限制 | 專業 Debugger 的優勢 |
| :--- | :--- | :--- |
| **來回修改程式碼** | 每次想多看一個變數，就得改程式碼、存檔、重跑，除錯完還要記得全數刪掉 | **不改程式碼**，直接點一下行號設定中斷點就能暫停查看 |
| **視野受限** | 只能看到你事前猜到要印的值，漏印就得重來一次 | 暫停時可**即時檢視當下作用域內所有變數**，甚至手動修改值測試 |
| **看不見來龍去脈** | 很難知道「這個函式究竟是被誰呼叫進來的」 | 直接展開 **Call Stack（呼叫堆疊）**，完整回溯呼叫路徑 |
| **非同步與迴圈災難** | 跑 10,000 次迴圈會洗版，非同步交錯輸出難以判斷順序 | 支援**條件中斷點**（Conditional Breakpoint）與逐行單步執行 |

## `--inspect` 旗標

Node.js 原生內建與 V8 引擎整合的 **Inspector 協定**（與 Chrome DevTools 使用同一套除錯協定）。只要啟動時加上 `--inspect` 旗標，Node.js 就會開啟一個 WebSocket 除錯連接埠，讓外部工具（如 Chrome DevTools 或 VS Code）連進來暫停、檢查與單步執行你的程式碼。

| 啟動指令 | 行為說明 | 適用情境 |
| :--- | :--- | :--- |
| `node --inspect app.js` | 在 `127.0.0.1:9229` 開啟除錯服務，程式**立即照常執行** | 長時間運行的 HTTP 伺服器，隨時可連入檢查 |
| `node --inspect-brk app.js` | 開啟除錯服務，但**暫停在程式碼第一行**，等你連上 Debugger 才繼續 | 短時間就會跑完的腳本，或**啟動階段**就發生的 Bug |
| `node --inspect-wait app.js` | 等待 Debugger 連線成功後才開始執行程式碼 | 需要從頭攔截但不想自動停在第一行（搭配已設好的中斷點） |
| `node --inspect=127.0.0.1:9230 app.js` | 自訂監聽位址與 Port（避開 `9229` 衝突） | 同時除錯多個 Node.js 服務 |

```mermaid
flowchart LR
    Node["Node.js 行程 (--inspect)"] <-->|"WebSocket (127.0.0.1:9229)"| Client["除錯用戶端<br/>(VS Code Debugger / Chrome DevTools)"]
    Client --> Actions["設定中斷點 / 單步執行 / 檢視變數與 Call Stack"]
```

### 用 Chrome DevTools 連線除錯

1. 在終端機執行：
   ```text
   $ node --inspect-brk app.js
   Debugger listening on ws://127.0.0.1:9229/xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
   For help, see: https://nodejs.org/en/docs/inspector
   ```
2. 打開 Chrome 瀏覽器，在網址列輸入 **`chrome://inspect`**。
3. 在「Remote Target」區塊看到你的 `app.js` 後，點擊下方的 **`inspect`**（或點擊「Open dedicated DevTools for Node」）。
4. 接著你就會看到熟悉的 DevTools **Sources** 面板，能直接設定中斷點、看變數、甚至切換到 Memory / Profiler 面板分析記憶體洩漏與 CPU 瓶頸！

> [!CAUTION]
> **極重要的資安警告：絕對不要把 Inspector 暴露在公開網路上！**
> 連上 Node.js Inspector 等同於擁有該行程的**完整遠端程式碼執行權限**（可任意讀寫檔案、查詢環境變數中的資料庫密碼）。請務必保持預設綁定在 **`127.0.0.1`（本機）**，**切勿**在雲端伺服器上執行 `--inspect=0.0.0.0:9229` 並對外開放防火牆。若真的需要排查遠端機器，應改透過 SSH 安全通道轉發（例如 `ssh -L 9229:127.0.0.1:9229 user@your-server`），且不要在正式環境常駐開啟 Inspector。

## VS Code Debugger

VS Code 原生深度整合了 Node.js Debugger，大多數情況下甚至**不用寫任何設定檔**就能開始除錯！

### 方法 A：JavaScript Debug Terminal（最快、零設定）

1. 在程式碼想要暫停的那一行，點擊**行號左側空白處**，出現一顆**紅點**，這就是**中斷點**（Breakpoint）（也可按 `F9` 切換）。
2. 打開 VS Code 下方終端機，點擊右上角的 **`+` 旁邊下拉箭頭**，選擇 **`JavaScript Debug Terminal`**。
3. 直接像平常一樣輸入指令執行程式：
   ```text
   node app.js
   # 或是啟動開發伺服器 / 跑測試：
   npm run dev
   node --test
   ```
4. VS Code 會自動注入除錯連線並停在你設的紅點上！

### 方法 B：建立 `.vscode/launch.json`（適合團隊共用固定設定）

如果想一鍵按 `F5` 就啟動專案（並自動帶入環境變數、跳過 Node 內部原始碼），可以點左側「執行與偵錯（Run and Debug）」圖示 →「建立 launch.json 檔案」，建立 `.vscode/launch.json`：

```json
{
  "version": "0.2.0",
  "configurations": [
    {
      "name": "啟動 API 伺服器",
      "type": "node",
      "request": "launch",
      "program": "${workspaceFolder}/server.js",
      "env": {
        "NODE_ENV": "development",
        "PORT": "3000"
      },
      "skipFiles": ["<node_internals>/**"],
      "console": "integratedTerminal"
    },
    {
      "name": "附加到 --inspect 行程",
      "type": "node",
      "request": "attach",
      "port": 9229,
      "restart": true,
      "skipFiles": ["<node_internals>/**"]
    }
  ]
}
```

- **`skipFiles: ["<node_internals>/**"]`**：非常實用！單步追蹤時會自動跳過 Node.js 核心內部程式碼，專心看你自己的程式。
- **`request: "attach"`**：適合程式已經透過 `node --inspect server.js` 啟動，或正在別的終端機執行時，直接「掛載」上去除錯。

### 單步追蹤與面板操作速查

當程式停在中斷點時，畫面頂端會出現一排控制按鈕，左側則會顯示 **Variables（變數）**、**Watch（監看運算式）**、**Call Stack（呼叫堆疊）** 三大面板：

| 按鈕 / 操作 | 快捷鍵（Windows / Linux） | 用途說明 |
| :--- | :---: | :--- |
| **Continue（繼續）** | `F5` | 繼續執行，直到碰到下一個中斷點或程式結束 |
| **Step Over（單步跳過）** | `F10` | 執行完目前這一行，直接停在下一行（**不進入**函式內部） |
| **Step Into（單步進入）** | `F11` | 如果這一行有呼叫函式，**鑽進去**該函式裡面逐行追蹤 |
| **Step Out（單步跳出）** | `Shift + F11` | 快速跑完目前所在的函式，回到呼叫它的上一層 |
| **Restart（重新啟動）** | `Ctrl + Shift + F5` | 重新啟動這次除錯工作階段 |
| **Stop（停止）** | `Shift + F5` | 結束除錯並停止程式 |

### 進階神技：3 種中斷點類型（在紅點上按右鍵編輯）

1. **條件中斷點（Conditional Breakpoint）**：設定運算式（如 `user.role === 'admin' && items.length === 0`），只有在條件成立時才暫停——排查迴圈第 8,523 筆資料的神器！
2. **命中計數（Hit Count）**：例如設定 `100`，代表第 100 次經過這行時才暫停。
3. **記錄點（Logpoint）**：顯示為**菱形符號**。**不會暫停程式**，也不會修改原始碼，但每經過這行就會在 Debug Console 印出訊息（支援大括號插值，如 `處理訂單：{orderId}，金額：{total}`）。完美取代「到處插 `console.log` 又忘記刪掉」的壞習慣！

> **補充：`debugger;` 關鍵字與內建 CLI 除錯器**
> 你也可以直接在程式碼中寫下 `debugger;` 語句——在沒有掛載 Debugger 時它完全不起作用；一旦用 `--inspect` 或 VS Code 啟動，程式就會自動停在那一行（記得提交 Git 前移除！）。若伺服器環境完全沒有圖形介面，Node.js 也提供純文字版命令列除錯器：`node inspect app.js`（常用指令：`n` 下一行、`c` 繼續、`s` 進入、`o` 跳出、`repl` 互動檢查變數、`.exit` 離開）。
