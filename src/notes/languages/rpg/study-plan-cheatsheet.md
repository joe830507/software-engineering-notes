# 學習計畫、資源與速查

## 四週學習計畫、練習環境與資源

以每天下班 1～1.5 小時、周末各 3 小時估算，四週可達到「能讀懂多數程式並寫出規格書」。重點是**每週都產出一份文件**，不只看教材。

| 週次 | 目標 | 練習內容 | 當週產出 |
| --- | --- | --- | --- |
| 第 1 週 | 熟悉平台 | 申請 PUB400 帳號、用 ACS 登入 5250；安裝 VS Code + Code for IBM i；用 SQL 建兩張表；練 `WRKOBJ`、`DSPFFD`、`DSPPGMREF` | 一頁「IBM i 物件與指令筆記」 |
| 第 2 週 | 自由格式 RPG | 寫三支小程式：讀檔加總、以鍵查詢並更新、SQLRPGLE 游標處理；練習用除錯器逐行執行 | 為自己的程式寫一份規格書（套「撰寫程式文件」的模板） |
| 第 3 週 | 固定格式與舊程式 | 把第 2 週的程式改寫成固定格式；讀一支開源或教材中的 RPG III 程式；寫一支用指示器與 subfile 的螢幕程式 | 舊程式的指示器對照表與流程圖 |
| 第 4 週 | ILE 與實戰文件 | 做一個服務程式（日期工具，含民國年轉換）；寫一支 CL 串起批次；入職後挑一支公司程式用七步閱讀法拆解 | 一份完整的公司程式規格書，請資深同事審閱 |

### 練習環境

- **PUB400**：免費的公用 IBM i 系統，1999 年起營運至今，是社群公認入門首選，可用 5250 登入、寫 RPG、跑 SQL（[IT Jungle](https://www.itjungle.com/2024/03/04/pub400-your-free-ibm-i-playground/)）。注意：公用環境不可放公司程式或任何客戶資料。
- **IBM i ACS**：5250 模擬器 + 「Run SQL Scripts」，IBM 官網免費下載。
- **VS Code + Code for IBM i**：編輯、編譯、除錯，支援連到 PUB400。

### 參考資源

- [ILE RPG Reference（IBM i 7.5）](https://www.ibm.com/docs/en/ssw_ibm_i_75/rzasd/rzasdmain.htm)：官方語法參考手冊，查規格表、運算碼與 BIF 時使用，並依實際系統選擇對應版本。
- [What's New since 7.6](https://www.ibm.com/docs/en/ssw_ibm_i_76/rzasl/rpgrelv7r6post.htm)：IBM i 7.6 後續新增功能說明；功能所需的編譯端與執行端 PTF，另查 RPG Cafe。此頁不是完整語法手冊。
- [IBM i 7.5 RPG 新功能](https://www.ibm.com/docs/en/ssw_ibm_i_75/rzasd/rpgrelv7r5.htm)、[自由格式 RPG 介紹](https://developer.ibm.com/articles/i-ibmi-rpg-support/)。
- RPG Cafe（IBM 官方的 RPG 社群頁）：發布新 BIF 與 PTF 資訊。
- [IBM i 7.6 Redbook](https://redbooks.ibm.com/abstracts/sg248588.html)：了解平台整體功能（安全、MFA、開發工具）。
- 書籍：《Programming in ILE RPG》（Bryan Meyers 等）、《Free-Format RPG IV》（Jim Martin）——入門最常被推薦的兩本。
- Nick Litten、Scott Klement 的部落格：大量實作範例。

> 入職後最有效的資源是公司內部：請主管或帶你的同事提供既有的程式規格書範本、命名規則、開發與測試環境的 Library List。文件格式以公司規範為準，「撰寫程式文件」的模板是補充。

## 速查表

### 舊式運算碼 → 現代寫法

| 舊式（固定格式） | 意思 | 自由格式寫法 |
| --- | --- | --- |
| `Z-ADD A B` | B = A | `b = a;` |
| `ADD A B` （無 Factor 1） | B = B + A | `b += a;` |
| `SUB`、`MULT`、`DIV` | 減、乘、除 | `-`、`*`、`/` |
| `MVR` | 取餘數（接在 DIV 後） | `%rem(a:b)` |
| `MOVE`／`MOVEL` | 右／左對齊搬移 | `%subst`、`%char`、`%dec` 等明確轉換 |
| `CAT` | 字串串接 | `+` 配合 `%trim` |
| `SCAN`、`CHECK`、`XLATE` | 搜尋、檢查、字元轉換 | `%scan`、`%check`、`%xlate` |
| `LOOKUP` | 陣列搜尋 | `%lookup` |
| `IFEQ`、`IFNE`、`IFGT`… | 比較條件 | `if a = b;`、`<>`、`>` |
| `DOWEQ`、`DOUEQ` | 迴圈 | `dow`、`dou` |
| `CASEQ … ENDCS` | 依條件呼叫子常式 | `select; when …; exsr …;` |
| `GOTO` + `TAG` | 跳躍 | 用迴圈或 `leave` 重構 |
| `KLIST`／`KFLD` | 複合鍵定義 | `%kds` 或 `(k1 : k2)` |
| `*ENTRY PLIST` | 接收參數 | `dcl-pi` |
| `CALL`／`PARM` | 呼叫程式 | `dcl-pr … extpgm` + `callp` |
| `TIME` | 取系統日期時間 | `%date()`、`%timestamp()` |
| `SETON`／`SETOFF` | 設定指示器 | `*in50 = *on;` |

### 常見錯誤訊息與狀態碼

| 代碼 | 意思 | 常見原因 |
| --- | --- | --- |
| `RNQ0103`／狀態 103 | 數值運算結果放不下 | packed 位數不足，金額累加溢位 |
| `RNQ0907`／狀態 907 | 十進位資料錯誤 | 數字欄位內容不是合法數字（常見於資料轉檔後） |
| `RNQ0121`／狀態 121 | 陣列索引超界 | 索引為 0 或大於 `DIM` |
| `RNQ1218`／狀態 1218 | 記錄被鎖定且等待逾時 | 其他 Job 正在更新同一筆 |
| `RNQ1021`／狀態 1021 | 寫入重複鍵值 | `UNIQUE` 檔案已有相同鍵 |
| `CPF4131` | 程式與檔案格式不符（level check） | 檔案欄位改了但程式未重編 |
| `SQLCODE 100` | 查無資料／已讀完 | 正常的結束條件 |
| `SQLCODE -803` | 重複鍵 | 同 `RNQ1021` |
| `SQLCODE -913` | 物件或列被鎖定 | 同 `RNQ1218` |

### 編譯與除錯指令

| 指令 | 用途 |
| --- | --- |
| `CRTBNDRPG PGM(LIB/PGM) SRCFILE(LIB/QRPGLESRC) DBGVIEW(*SOURCE)` | 編譯 RPGLE 成 \*PGM |
| `CRTSQLRPGI OBJ(LIB/PGM) SRCFILE(LIB/QRPGLESRC) DBGVIEW(*SOURCE)` | 編譯 SQLRPGLE |
| `CRTRPGPGM` | 編譯舊式 RPG III |
| `STRDBG PGM(LIB/PGM) UPDPROD(*YES)` | 啟動除錯（測試環境使用） |
| `DSPJOBLOG` | 查看 Job Log，找錯誤訊息 |
| `WRKSPLF` | 查看報表與編譯清單 |
