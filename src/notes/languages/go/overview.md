# Golang 學習手冊

> 以《完全自學！Go 語言 (Golang) 實戰聖經》（旗標，2021，以 Go 1.16 為準）的章節架構為骨幹，重新整理、補充並更新到 **Go 1.27**。
> 文字與範例為重新撰寫，不是原書內容的摘錄；想看完整的逐步講解與習題，請回頭讀原書對應章節。
> 效能相關內容（第 22 章與各章的效能陷阱）另外參考《高效能 Go 程式設計》（碁峰，2023），以 Go 1.27 重新實測後撰寫。

## 章節目錄

- [第 1 章　變數與算符](#/languages/go/variables-operators)
- [第 2 章　條件判斷與迴圈](#/languages/go/control-flow)
- [第 3 章　核心型別](#/languages/go/core-types)
- [第 4 章　複合型別](#/languages/go/composite-types)
- [第 5 章　函式](#/languages/go/functions)
- [第 6 章　錯誤處理](#/languages/go/errors)
- [第 7 章　介面](#/languages/go/interfaces)
- [第 8 章　套件與模組](#/languages/go/packages-modules)
- [第 9 章　除錯：格式化、日誌與測試](#/languages/go/debugging-testing)
- [第 10 章　時間處理](#/languages/go/time)
- [第 11 章　JSON](#/languages/go/json)
- [第 12 章　命令列、訊號與檔案](#/languages/go/cli-signals-files)
- [第 13 章　SQL 與資料庫](#/languages/go/sql-database)
- [第 14 章　HTTP 客戶端](#/languages/go/http-client)
- [第 15 章　HTTP 伺服器](#/languages/go/http-server)
- [第 16 章　並行性運算](#/languages/go/concurrency)
- [第 17 章　Go 工具](#/languages/go/tools)
- [第 18 章　加密安全](#/languages/go/crypto)
- [第 19 章　反射與 unsafe](#/languages/go/reflect-unsafe)
- [第 20 章　泛型與迭代器（原書沒有的內容）](#/languages/go/generics-iterators)
- [第 21 章　綜合實作：REST 服務](#/languages/go/rest-service)
- [第 22 章　效能：先測量再優化](#/languages/go/performance)
- [附錄 A　原書勘誤與過時內容](#/languages/go/appendix-errata)
- [附錄 B　Java 與 Go 對照](#/languages/go/appendix-java-mapping)
- [附錄 C　速查表](#/languages/go/appendix-cheatsheet)
- [附錄 D　自我檢測參考答案](#/languages/go/appendix-answers)
- [附錄 E　參考資料](#/languages/go/appendix-references)

## 如何使用這本手冊

- **第 1～19 章與原書章號一致**，方便對照閱讀。第 20～22 章是原書沒有的內容（泛型與迭代器、綜合實作、效能）。
- 每章固定結構：**重點 → 範例 → 常見陷阱 → 自我檢測**。自我檢測的答案在附錄 D。
- 標記說明：
  - 🆕 原書出版後才加入 Go 的功能，後面會註明版本
  - ⚠️ 容易踩到的陷阱
  - 📕 原書的說法有誤或已過時，完整清單在[附錄 A](#/languages/go/appendix-errata)
  - 📗 《高效能 Go 程式設計》中已過時或不適用的建議，整理於[附錄 A.3](#/languages/go/appendix-errata)
  - ☕ 給有 Java 背景的讀者的對照
- 標示「輸出」的區塊，都是用 Docker 映像檔 `golang:1.27`（Go 1.27.5）**實際執行**得到的結果。標示「輸出範例」的，每次執行可能不同。

### 建議學習順序

| 階段 | 章節 | 目標 |
| --- | --- | --- |
| 一、語法（約 1 週） | 1～5 | 能讀懂並寫出單檔程式，重點放在切片、指標、`defer` |
| 二、Go 的思維（約 1 週） | 6、7、20 | 錯誤是值、介面隱性實作、何時該用泛型 |
| 三、工程能力（約 1～2 週） | 8～12、17 | 模組、測試、JSON、檔案、工具鏈 |
| 四、後端實戰（約 2 週） | 13～16、21 | 資料庫、HTTP、並行、`context` |
| 五、效能（約 1 週） | 22 | 基準測試、`pprof`、GC 與容器設定 |
| 六、進階選讀 | 18、19 | 密碼學 API、反射與 `unsafe` |

時間只是粗估。已經熟悉其他語言的話，第 1～3 章可以快速掃過，把時間留給第 4、6、7、16 章，這幾章和其他語言差異最大。

### 準備環境

到 <https://go.dev/dl/> 下載安裝，然後確認版本：

```bash
go version
```

不想安裝的話，用 Docker 也能執行任何範例（在放有 `main.go` 的資料夾下執行）：

```bash
# Linux / macOS / WSL
docker run --rm -v "$PWD":/app -w /app golang:1.27 go run main.go
```

```powershell
# Windows PowerShell
docker run --rm -v "${PWD}:/app" -w /app golang:1.27 go run main.go
```

編輯器建議用 VS Code 加上官方 Go 擴充套件（內含語言伺服器 `gopls`），或 GoLand。簡單的片段可以直接貼到 <https://go.dev/play/>。

### 建立專案的標準步驟

```bash
mkdir hello && cd hello
go mod init example.com/hello   # 建立 go.mod，每個專案都要做
# 撰寫 main.go
go run .                        # 編譯並執行
go build -o app .               # 產生執行檔
```
