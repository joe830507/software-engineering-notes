# 執行環境的概念

## 為什麼 JavaScript 以前只能在瀏覽器跑

JavaScript 誕生於 1995 年，最初的任務很單純：在瀏覽器裡幫網頁加上互動效果（驗證表單、跳出提示框、動態修改畫面）。

長久以來，許多初學者會誤以為「JavaScript 就是一種只能寫網頁前端的語言」。但事實上，**語言本身並沒有規定只能在哪裡執行**——真正決定 JavaScript 能做什麼的，是它外層所處的 **執行環境（Runtime Environment）**。

早期，JavaScript 引擎只被內嵌在瀏覽器（Chrome、Firefox、Safari 等）裡面；而且出於**資安考量**，瀏覽器把 JavaScript 關在一個嚴格的「沙盒（Sandbox）」裡：

- 它不能隨意讀寫你電腦硬碟裡的檔案。
- 它不能隨意開啟系統連接埠（Port）架設伺服器。
- 它不能直接查詢作業系統資訊或呼叫系統指令。

> **生活化比喻**：你可以把 **JavaScript 語言** 想像成「司機的駕駛技術」，把 **JS 引擎** 想像成「汽車引擎」，而 **執行環境（Runtime）** 則是「整台車子 + 所在的道路」。同一種引擎裝在「瀏覽器這台車」上，只能在網頁世界裡開；裝在「Node.js 這台車」上，就能直接開上作業系統與伺服器高速公路。

## 引擎 vs 執行環境

2008 年 Google 開源了效能極高的 **V8 JavaScript 引擎**。2009 年，工程師 **Ryan Dahl** 產生了一個關鍵想法：把 V8 引擎從 Chrome 瀏覽器裡「抽出來」，用 C++ 包裝並接上作業系統的檔案、網路與行程管理 API，打造出一套能直接在電腦與伺服器上執行 JavaScript 的環境——這就是 **Node.js**。

因此，嚴格來說：

- **Node.js 不是一門新的程式語言**，它執行的依然是標準的 JavaScript（ECMAScript）。
- **Node.js 也不是一個框架**（例如 Express 或 NestJS 才是框架）。
- **Node.js 是一個開源、跨平台的 JavaScript 執行環境（Runtime）**，讓你能用 JavaScript 開發後端伺服器、命令列工具與自動化腳本。

```text
執行環境（Runtime）＝ JavaScript 引擎 ＋ 該環境提供的 API
```

- **瀏覽器 Runtime** ＝ JS 引擎（如 V8）＋ Web APIs（`window`、`document`/DOM、Cookie、Web Storage…）
- **Node.js Runtime** ＝ V8 引擎 ＋ libuv ＋ Node.js 核心 API（`fs`、`http`、`path`、`os`、`process`…）

## 瀏覽器與 Node.js 的核心差異

| 比較項目 | 瀏覽器（Browser） | Node.js |
| :--- | :--- | :--- |
| **主要用途** | 渲染網頁介面、處理使用者互動 | 後端 API 伺服器、CLI 工具、腳本與建置工具鏈 |
| **JavaScript 引擎** | 依瀏覽器而異（Chrome 為 V8、Firefox 為 SpiderMonkey 等） | 內建 **V8** |
| **全域物件名稱** | `window`（亦支援標準 `globalThis`） | `global`（亦支援標準 `globalThis`） |
| **DOM / BOM 操作** | 有（`document`、`history`、`alert`、`localStorage`） | **無**（沒有網頁畫面概念） |
| **作業系統存取權限** | 受沙盒嚴格限制 | **完整存取**（檔案系統 `fs`、網路 `http`/`net`、`os`、`child_process`） |
| **執行版本掌控度** | **無法控制**使用者用哪套或哪一版瀏覽器 | **完全掌控**伺服器上的 Node.js 版本，可安心使用新語法 |
| **模組系統** | ES Modules（`import`/`export`） | 同時支援 **CommonJS**（`require`）與 **ES Modules**（`import`） |

> **小提示**：現在兩個環境也共享了越來越多跨平台標準 API，例如 `console`、`setTimeout`、`URL`、`crypto`（Web Crypto）、`fetch` 等，這讓前後端工程師更容易共用思維與部分工具程式。

## 寫出你的第一支 Node.js 程式

確認電腦已安裝 Node.js 後（安裝方式見[安裝、版本管理與 REPL](#/languages/node/runtime/install-repl)），建立一個檔案 `hello.js`：

```javascript
console.log('哈囉，Node.js！');
console.log('目前系統平台：', process.platform);
console.log('Node.js 版本：', process.version);
```

打開終端機，切換到該檔案所在的資料夾並執行：

```text
$ node hello.js
哈囉，Node.js！
目前系統平台： win32
Node.js 版本： v24.15.0
```

短短三行程式碼，已經能直接讀取作業系統平台與執行環境版本——而且**完全不需要打開瀏覽器或寫任何 HTML 檔案**。

## Node.js 的實務用途

- **後端 Web / REST / GraphQL API 伺服器**：處理前端與行動 App 的資料請求。
- **即時通訊與高併發服務**：聊天室、即時通知、線上協作工具（搭配 WebSocket）。
- **API 閘道與代理服務（BFF / Gateway）**：彙整多個後端微服務的資料回應給前端。
- **命令列工具（CLI）與自動化腳本**：批量處理檔案、資料轉換、自動化部署工具。
- **前端工程工具鏈**：Vite、Webpack、ESLint、Prettier、TypeScript 編譯器等，大多都運行在 Node.js 上。
