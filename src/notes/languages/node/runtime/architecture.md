# V8 引擎與 libuv

理解 Node.js 為什麼「又快、又能同時撐住大量連線」，必須先看懂它底層的架構分工。

## 整體架構圖

```mermaid
flowchart TB
    JS["你的 JavaScript 程式碼"]
    API["Node.js 標準函式庫 API<br/>(fs / http / path / crypto / os)"]
    BIND["Node.js Bindings (C++)<br/>負責橋接 JS 與底層 C/C++"]
    V8["V8 引擎 (C++)<br/>解析、編譯、執行 JS 與垃圾回收"]
    UV["libuv (C)<br/>Event Loop + 非同步 I/O + Thread Pool"]
    OTHERS["其他輔助函式庫<br/>(llhttp / OpenSSL / zlib / c-ares)"]
    OS["作業系統核心 (OS Kernel)<br/>Linux epoll / macOS kqueue / Windows IOCP"]

    JS --> API
    JS --> V8
    API --> BIND
    BIND --> V8
    BIND --> UV
    BIND --> OTHERS
    UV --> OS
```

## V8：編譯成機器碼

**V8** 是 Google 以 C++ 開發的 JavaScript 與 WebAssembly 引擎。它的核心任務非常純粹：**讀懂 JavaScript、管理記憶體（含垃圾回收 GC），並以最快速度執行程式。**

過去大家常把 JavaScript 歸類為「直譯式語言」，但現代的 V8 其實採用了 **即時編譯（JIT, Just-In-Time Compilation）** 技術，結合了直譯器與編譯器的優點：

```mermaid
flowchart LR
    SRC["JavaScript 原始碼"]
    PARSE["Parser<br/>詞法與語法分析"]
    AST["AST<br/>抽象語法樹"]
    IGN["Ignition 直譯器<br/>快速產生並執行 Bytecode"]
    PROF["執行熱點蒐集<br/>(Hot Code 偵測)"]
    TURBO["最佳化編譯器<br/>編譯為高效能機器碼"]
    DEOPT["型別變化時<br/>退回 Bytecode (Deopt)"]

    SRC --> PARSE --> AST --> IGN --> PROF
    PROF -->|"反覆執行的熱點函式"| TURBO
    TURBO -->|"假設失效時"| DEOPT --> IGN
```

1. **快速啟動**：程式碼交給 V8 後，先解析成抽象語法樹（AST），再由 **Ignition** 直譯器轉成位元組碼（Bytecode）立刻執行，不用像 C/C++ 那樣先花時間整包編譯。
2. **越跑越快**：V8 會在執行過程中觀察哪些函式被反覆呼叫（所謂的「熱點程式碼 / Hot Code」），接著將它們交給最佳化編譯器（如 **TurboFan**；現代 V8 中也有 **Sparkplug**、**Maglev** 等多層級編譯器分工）直接編譯成 CPU 原生機器碼。
3. **退回機制（Deoptimization）**：因為 JavaScript 是動態型別，如果原本總是接收「數字」的函式突然被傳入「字串」，V8 會安全地退回位元組碼重新執行。

> **關鍵觀念**：V8 非常擅長「算 JS 程式碼」，但它**不管**檔案怎麼讀、網路封包怎麼收、計時器怎麼跨平台觸發。那些工作交給 **libuv**！

## libuv：非同步 I/O

**libuv** 是一個以 C 語言撰寫的跨平台函式庫，原本就是為了 Node.js 而誕生（2011 年導入以統一各作業系統的非同步模型，現在也被其他專案採用）。

不同作業系統提供的非同步網路 I/O 機制並不一樣：
- **Linux**：`epoll`
- **macOS / BSD**：`kqueue`
- **Windows**：`IOCP`（I/O Completion Ports）

如果沒有 libuv，Node.js 的開發者就得針對每一種作業系統寫一套不同的底層程式。**libuv 把這些作業系統差異全部封裝起來**，提供一致的介面，並同時提供兩大核心能力：

1. **事件迴圈（Event Loop）**：負責排程與分派所有非同步任務完成後的回呼函式（Callback），是 Node.js 非阻塞運作的心臟（細節見[Node.js 事件迴圈](#/languages/node/async/event-loop)）。
2. **執行緒池（Thread Pool）**：當某些操作**無法直接透過作業系統的非同步網路介面完成**時，libuv 會把任務丟給背景執行緒池去處理，避免卡住主執行緒。
   - **預設大小**：**4 條執行緒**。
   - **調整方式**：可透過環境變數 `UV_THREADPOOL_SIZE` 調整（最大值為 **1024**），但**請在 Node.js 啟動前設定**。在程式裡才寫 `process.env.UV_THREADPOOL_SIZE = '8'` 不一定有效：實測在 Linux（Node.js v24.24.0）上，只要早於第一次使用執行緒池就有效；在 Windows（Node.js v24.15.0）上則無效，仍是 4 條。

## 各層元件的分工

| 元件 | 語言 | 核心職責 |
| :--- | :--- | :--- |
| **V8** | C++ | 解析與編譯執行 JavaScript、記憶體配置與垃圾回收（GC） |
| **libuv** | C | 跨平台非同步 I/O 抽象、管理 **Event Loop** 與 **Thread Pool** |
| **Node.js Bindings** | C++ | 橋樑層：讓 JavaScript 呼叫的 `fs.readFile` 能轉交給 libuv / OS 執行 |
| **輔助函式庫** | C / C++ | `llhttp`（HTTP 解析）、`OpenSSL`（加密與 TLS/HTTPS）、`zlib`（壓縮）、`c-ares`（非同步 DNS 查詢）等 |
| **作業系統核心（OS Kernel）** | C 等 | 真正控制網卡、磁碟與硬體資源 |

## 非同步任務交給誰處理

初學者常誤以為「所有非同步任務都丟進 libuv 的 4 條 Thread Pool」。其實**不是**！

- **優先交給作業系統核心原生非同步介面**（幾乎不佔用 Thread Pool）：
  - TCP / UDP 網路連線、HTTP 伺服器收發資料（透過 Linux `epoll`、macOS `kqueue`、Windows `IOCP`）。
- **無法使用上述 OS 非同步介面，改交給 libuv Thread Pool**（預設 4 條執行緒）：
  - 檔案系統操作（`fs` 大多數非同步 API）
  - 部分 DNS 查詢（`dns.lookup`，因為它呼叫阻塞式的 OS API `getaddrinfo`）
  - 加密與雜湊運算（例如 `crypto.pbkdf2`、`crypto.scrypt`、`crypto.randomBytes` 的非同步版本）
  - 壓縮與解壓縮（`zlib` 非同步 API）

> **延伸思考**：這也是為什麼一台只有 4 條預設 libuv 執行緒的 Node.js 伺服器，依然能輕鬆同時維持上萬條網路連線（TCP/HTTP 走 OS 核心事件通知，不會被 4 條執行緒卡死）；但若同時湧入大量重度的 `crypto.scrypt` 或大檔案讀寫，Thread Pool 就可能成為瓶頸。
