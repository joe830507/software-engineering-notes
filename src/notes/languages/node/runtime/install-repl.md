# 安裝、版本管理與 REPL

## 版本編號與 LTS

Node.js 的版本號採用 `Major.Minor.Patch` 格式（例如 `v24.15.0`），在過去長期實施的偶數/奇數雙軌制（持續至 Node.js 26；Node.js 官方規劃自 Node.js 27 起朝年度單一主要版本週期演進）中：

- **偶數主要版本（如 22、24、26）**：會進入 **LTS（Long-Term Support，長期支援）** 階段，經過充分驗證且提供長達約 30 個月的支援，分為：
  - **Active LTS**：活躍長期支援（持續修補 Bug、安全性與相容更新）。
  - **Maintenance LTS**：維護期（只修復重大錯誤與安全性漏洞）。
- **奇數主要版本（如 23、25）**：定位為 **Current**（搶先體驗新功能），**不建議**用於正式環境或初學開發。

截至 2026 年底，主要 LTS 版本的狀態參考如下：

| 主要版本 | 代號（Codename） | 目前階段（2026 年底） | 結束支援（EOL） |
| :--- | :--- | :--- | :--- |
| **Node.js 22** | Jod | Maintenance LTS | 2027 年 4 月 30 日 |
| **Node.js 24** | Krypton | Maintenance LTS | 2028 年 4 月 30 日 |
| **Node.js 26** | Lithium | **Active LTS** | 2029 年 4 月 30 日 |

> **給初學者的選版建議**：請一律選擇 **LTS 版本**（新專案建議從目前的 Active LTS 如 26，或穩定的 24 開始），避開已經接近 EOL 或奇數的實驗版本。

## 安裝與驗證

最直接的入門方式是從 [Node.js 官網](https://nodejs.org) 下載 **LTS** 安裝檔並安裝（安裝 Node.js 時會一併附帶套件管理工具 **`npm`**）。

安裝完成後，**重新開啟**一個終端機，執行以下指令驗證：

```text
$ node -v
v24.15.0

$ npm -v
12.0.1
```

只要兩個指令都成功印出版本號（此處以本機實測 `v24.15.0` 與 `12.0.1` 為例），代表環境已就緒。

## 用 nvm 管理版本

當你同時維護兩個專案——例如公司舊專案指定 Node.js 22，新專案使用 Node.js 24 或 26——直接用官網安裝檔反覆解除安裝、重裝會非常痛苦。這就是 **`nvm`（Node Version Manager）** 存在的理由。

> **重要提醒**：`nvm`（macOS / Linux）與 `nvm-windows`（Windows）是**兩個不同的獨立專案**，安裝方式與部分指令名稱略有差異，請依你的作業系統參考！

### macOS / Linux：`nvm-sh/nvm`

透過官方 GitHub 專案（[nvm-sh/nvm](https://github.com/nvm-sh/nvm)）的安裝腳本安裝後，常用指令如下：

| 指令 | 說明 |
| :--- | :--- |
| `nvm install --lts` | 安裝最新的 LTS 版本 |
| `nvm install 24` | 安裝 Node.js 24 最新小版本 |
| `nvm ls` | 列出本機所有已安裝的 Node.js 版本 |
| `nvm use 24` | 切換**目前終端機**使用的版本為 24 |
| `nvm alias default 24` | 設定開啟新終端機時的**預設版本**為 24 |
| `nvm current` | 檢視目前正在使用的版本 |

### Windows：`coreybutler/nvm-windows`

前往 [nvm-windows](https://github.com/coreybutler/nvm-windows) 的 Releases 頁面下載 `nvm-setup.exe` 安裝。

> **安裝前小提醒（Windows）**：安裝 `nvm-windows` 前，建議先移除原本從官網手動安裝的獨立版 Node.js，以免系統 `PATH` 發生衝突。使用 `nvm use` 切換版本時，若未開啟開發者模式，可能需要以「**系統管理員身分**」執行終端機。

| 指令 | 說明 |
| :--- | :--- |
| `nvm list available` | 查詢線上可安裝的 Node.js 版本（含 LTS） |
| `nvm install lts` | 安裝最新 LTS 版本 |
| `nvm install 24` | 安裝 Node.js 24 最新小版本 |
| `nvm ls`（或 `nvm list`） | 列出本機所有已安裝的版本（`*` 為目前使用中） |
| `nvm use 24` | 切換系統目前使用的 Node.js 版本為 24 |

### 專案版本約定檔：`.nvmrc`

在專案根目錄建立一個 `.nvmrc` 文字檔，內容只寫版本號（例如 `24` 或 `lts/*`），團隊成員只要在專案資料夾執行：

```text
$ nvm use
```

就能自動切換到該專案指定的版本（macOS/Linux 的 `nvm` 原生支援；部分工具亦支援）。

> **現代替代工具小補充**：實務上也有越來越多人改用速度更快、原生跨平台的版本管理工具（如 `fnm`、`Volta`），核心概念與 `nvm` 完全相同，學會 `nvm` 後切換毫無門檻。

## REPL

**REPL** 代表 **Read–Eval–Print Loop**（讀取 → 求值 → 印出 → 循環）。它就像瀏覽器開發者工具裡的 Console，非常適合用來快速測試一段 JavaScript 語法、實驗 Node.js 內建 API。

### 啟動與離開

```text
$ node
Welcome to Node.js v24.15.0.
Type ".help" for more information.
> 1 + 2
3
> const msg = 'Hello REPL'
undefined
> msg.toUpperCase()
'HELLO REPL'
```

- **離開 REPL**：輸入 `.exit`、按 `Ctrl + D`，或是連續按兩次 `Ctrl + C`。
- **中斷目前多行輸入**：按一次 `Ctrl + C` 或輸入 `.break`。

### 常用 REPL 點指令（Dot Commands）

| 指令 | 用途說明 |
| :--- | :--- |
| `.help` | 顯示所有內建點指令清單 |
| `.exit` | 離開 REPL |
| `.break` | 中斷目前未完成的多行輸入 |
| `.clear` | 在獨立沙盒模式（`repl.start()`）下重置 REPL 上下文；在終端機預設 `node` REPL 中僅為 `.break` 別名（不會清除已宣告變數） |
| `.editor` | 進入**多行編輯模式**，方便貼上或撰寫大段程式碼（`Ctrl + D` 執行、`Ctrl + C` 取消） |
| `.save filename.js` | 將目前 REPL 的執行歷史存成檔案 |
| `.load filename.js` | 載入並執行外部 `.js` 檔到目前 REPL 工作階段 |

### 4 個提高效率的 REPL 小技巧

1. **特殊變數 `_` 與 `_error`**：
   - `_` 會自動儲存**上一個運算式的回傳結果**；`_error` 會儲存上一次發生的錯誤物件。
   ```javascript
   > 10 * 5
   50
   > _ + 7
   57
   ```
   > **注意**：若你自己執行了 `_ = 123`，會停用 `_` 自動更新行為（在預設 REPL 中若想恢復自動更新，請 `.exit` 重新啟動 REPL）。
2. **`Tab` 鍵自動補全**：輸入 `proc` 後按 `Tab`，會自動補成 `process`；輸入 `process.` 後按兩下 `Tab` 可列出所有可用屬性與方法。
3. **方向鍵 `↑` / `↓` 呼叫歷史指令**：方便重複修改測試，不用重打。
4. **多行語法自動偵測**：輸入 `function add(a, b) {` 按 Enter 後，提示字元會變成 `|`（Node.js v24.15.0 實測；較舊的版本顯示 `...`），表示正在等待你繼續輸入區塊內容。

## 常用命令列選項

除了直接 `node` 進入 REPL 或 `node app.js` 執行檔案之外，以下選項在日常開發也非常實用：

| 指令寫法 | 用途說明 | 範例 |
| :--- | :--- | :--- |
| `node -e "code"` | 直接執行傳入的 JavaScript 字串（`--eval`） | `node -e "console.log(2 ** 10)"` |
| `node -p "expr"` | 執行並**自動印出**運算式結果（`--print`） | `node -p "process.version"` |
| `node --check app.js` | 只做**語法檢查**，不實際執行程式（或 `-c`） | `node --check app.js` |
| `node --watch app.js` | 監聽檔案變動，存檔後自動重新啟動程式 | `node --watch server.js` |
