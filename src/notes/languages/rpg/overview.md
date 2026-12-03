# 總覽、平台與版本演進

## 前言：這本手冊要解決什麼

目標只有兩個：**讀得懂**公司現有的 RPG 程式，並**寫得出**別人能據以維護或改寫的程式文件。不追求成為 RPG 專家，而是用 Java 工程師已有的概念，最短路徑建立閱讀能力。

RPG（Report Program Generator）是 IBM 在 1959 年推出的語言，今天主要跑在 IBM i（舊稱 AS/400、iSeries）上。台灣的銀行、保險、證券、製造業核心系統仍大量使用，原因是 IBM i 把資料庫（Db2 for i）、交易處理與作業系統整合在一起，穩定、批次效能好，且舊程式幾乎不用改就能在新版系統上執行。

**怎麼使用本手冊**

- 本頁：先建立平台與版本的地圖，知道自己在看什麼年代的程式。
- 固定格式規格表 → DDS：語法本體，固定格式（舊程式最常見）與自由格式（新程式）都會講。
- Java ↔ RPG 對照：可當翻譯字典。
- 讀懂舊程式、撰寫程式文件：直接對應工作需求——讀程式的步驟、寫文件的模板。
- 學習計畫、資源與速查：四週學習計畫與速查表。

> 版本基準：IBM i 7.5 / 7.6（7.6 於 2025 年推出；TR 的公告、提供與實際安裝狀態須分別確認）。新公司實際版本請入職後用 `DSPSFWRSC`，或執行 `SELECT OS_VERSION, OS_RELEASE FROM SYSIBMADM.ENV_SYS_INFO`；再用 `WRKPTFGRP` 查已安裝的 TR／PTF 群組狀態。`QSYS2.SYSTEM_STATUS_INFO` 用於系統運作狀態，不是此處的版本查詢來源（[IBM 版本資訊檢視表](https://www.ibm.com/support/knowledgecenter/ssw_ibm_i_73/rzajq/rzajqviewenvinfo.htm)）。

## IBM i 平台基礎

IBM i 上「一切皆物件」：程式、檔案、指令、使用者都是有型別（type）的物件，放在 Library 裡。讀 RPG 之前先搞懂這層，否則會看不懂程式在呼叫什麼。

| 概念 | IBM i 名稱 | Java／一般系統的類比 |
| --- | --- | --- |
| 物件庫 | Library（`*LIB`），如 `PRODLIB` | 資料庫 schema 或 package |
| 物件尋找路徑 | Library List（`*LIBL`） | classpath；同名物件依順序找第一個 |
| 可執行程式 | `*PGM` | 可執行 jar／main class |
| 服務程式 | `*SRVPGM` | 共用 library（.jar 被多個程式引用） |
| 模組 | `*MODULE` | 編譯後的 .class，尚未連結 |
| 實體檔 | Physical File（PF，`*FILE` 屬性 PF） | 資料表 table |
| 邏輯檔 | Logical File（LF） | View 或 Index（帶排序鍵／篩選） |
| 原始碼檔 | Source Physical File，如 `QRPGLESRC` | src 資料夾；每支程式是一個 Member |
| 成員 | Member | 檔案中的一個分區；原始碼一支程式一個 member |
| 控制語言 | CL（`*PGM`，原始碼型別 CLLE） | shell script，負責串程式、設環境、送 Job |
| 工作 | Job（互動式 / 批次） | process／排程 job |
| 子系統 | Subsystem（如 `QBATCH`） | 執行容器、job queue |
| 訊息 | Message、Job Log | log 與 exception |

**原始碼型別（Member Type）一眼辨識語言**

- `RPG`：RPG III（RPG/400），舊式
- `RPGLE`：ILE RPG（RPG IV）
- `SQLRPGLE`：內含嵌入式 SQL 的 RPG IV
- `CLP` / `CLLE`：控制語言
- `PF` / `LF` / `DSPF` / `PRTF`：DDS 定義的資料檔、螢幕、報表

**常用指令（CL command）**——IBM i 指令是「動詞3字母+名詞」縮寫，猜得出來：

- `WRKOBJ`、`DSPOBJD`：找物件、看物件描述（含原始碼來源位置）
- `DSPFD`、`DSPFFD`：看檔案描述、欄位定義（寫文件時最常用）
- `DSPDBR`：看一個 PF 被哪些 LF 依賴
- `DSPPGMREF`：列出程式引用的檔案與程式（建交互參照的利器）
- `WRKMBRPDM`：列出原始碼成員
- `STRDBG`：啟動除錯
- `RUNSQLSTM`、`STRSQL`：執行 SQL

**開發工具**

- 5250 綠螢幕 + SEU／PDM：老派但許多銀行仍在用。
- RDi（Rational Developer for i）：Eclipse 系 IDE，付費。
- VS Code + Code for IBM i 擴充套件：免費、活躍，現在新手首選。
- IBM i ACS（Access Client Solutions）：5250 模擬器、SQL 執行介面。

## RPG 版本演進：先判斷手上程式是哪個年代

同一家銀行裡常同時存在三代 RPG。打開原始碼的前 30 秒先判斷世代，就知道該用哪套讀法。

| 世代 | 年代 | 原始碼型別 | 一眼辨識特徵 |
| --- | --- | --- | --- |
| 全自由格式 RPG IV | 7.2 TR3／7.1 TR11（PTF）、7.3 內建（約 2015～） | RPGLE / SQLRPGLE | 第 1 行是 `**FREE`；整行從第 1 欄開始寫到行尾 |
| 自由格式宣告 RPG IV | 7.1 TR7 之後（約 2013～） | RPGLE / SQLRPGLE | 無 `**FREE`，但用 `ctl-opt`、`dcl-s`、`dcl-f`、`dcl-proc` 宣告；程式碼仍限寫在第 8–80 欄 |
| 混合格式 RPG IV | 2001～2013 | RPGLE | 有 H/F/D 固定格式規格表，計算部分夾在 `/FREE` … `/END-FREE` 之間 |
| 固定格式 RPG IV（ILE RPG） | 1994～ | RPGLE | 第 6 欄有 H/F/D/C/P；運算碼可長至 10 字元（如 `EVAL`、`CALLP`）；有 `D` 規格表 |
| RPG III（RPG/400） | 1979（System/38）；RPG/400 為 1988～ | RPG | 無 D 規格表；欄位名最長 6 字元；運算碼最多 5 字元（如 `MOVE`、`Z-ADD`）；大量 `*IN` 指示器 |
| RPG II | 1969（System/3）～1970 年代 | 少見 | 依賴 RPG Cycle，幾乎沒有明確的迴圈 |

**實務判讀規則**

- 看到 `**FREE` 或 `dcl-` → 照現代語言讀即可，見「自由格式語法」。
- 看到第 6 欄字母 + 欄位擠在固定位置 → 先讀「固定格式規格表」的欄位對照。
- 看到 `01`～`99` 數字指示器滿天飛、沒有 `IF` → 很可能是 RPG III 或依賴 RPG Cycle 的程式，讀「檔案 I/O、指示器與 RPG Cycle」。
- 7.1 TR7 起，除了 I 和 O 規格表，其餘規格表都支援自由格式（但仍限第 8–80 欄）；2015 年起（7.2 TR3、7.1 TR11 以 PTF 提供，7.3 內建）加入 `**FREE` 指示詞，可從第 1 欄寫到行尾（[IBM Developer](https://developer.ibm.com/articles/i-ibmi-rpg-support/)、[IBM Docs](https://www.ibm.com/support/knowledgecenter/ssw_ibm_i_72/rzasd/rpgrelv7r2post.htm)）。

**近年仍持續加功能**——值得知道，寫新程式時可用：

- `DATA-INTO`（2018 年以 PTF 加入 7.2／7.3）：把 JSON 等結構化文件解析進 RPG 變數。
- `DATA-GEN`（2019 年以 PTF 加入 7.3／7.4）：從 RPG 變數產生 JSON／CSV 等文件。
- `SND-MSG`、`ON-EXCP`（2022 年以 PTF 加入 7.3／7.4／7.5）：送訊息到 Job Log、依訊息代碼攔截例外（[IBM Docs](https://www.ibm.com/docs/en/ssw_ibm_i_75/rzasd/rpgrelv7r5.htm)）。
- `%SPLIT`、`%UPPER`、`%LOWER` 等字串函式透過 PTF 加入 7.3 以後版本。
