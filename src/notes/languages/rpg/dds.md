# DDS：檔案、螢幕與報表

DDS（Data Description Specifications）是 IBM i 用來定義檔案結構的固定格式語言。F 規格表寫 `E`（外部描述）時，RPG 的欄位就是從 DDS 自動帶進來的，所以程式裡看不到 `CMBAL` 的宣告是正常的——要去 DDS 找。

### 實體檔（PF）與邏輯檔（LF）

```
     A                                      UNIQUE
     A          R CUSTR                     TEXT('客戶主檔')
     A            CMCUST        10A         COLHDG('客戶編號')
     A            CMNAME        50O         COLHDG('客戶名稱')
     A            CMBAL         11P 2       COLHDG('餘額')
     A            CMOPDT         8S 0       COLHDG('開戶日')
     A          K CMCUST
```

- `R CUSTR`：記錄格式（record format）名稱。RPG 的 `WRITE`/`UPDATE` 接的是格式名而非檔名；若格式名與檔名相同，F 規格表會用 `RENAME` 改名。
- `10A`、`11P 2`、`8S 0`：長度 + 型態 + 小數位。`O` 是可混 DBCS（中文）的字元欄位。
- `K CMCUST`：鍵值欄位；`UNIQUE` = 鍵值不可重複。
- 日期常以 `8S 0`（YYYYMMDD）或 `7S 0`（民國年 YYYMMDD）存放，不是真正的 date 型態——台灣銀行系統很常見，寫文件時要註明格式。

LF 用 `PFILE(CUSTMAST)` 指向實體檔，可以換鍵值、只取部分欄位、用 `S`/`O` 條件篩選記錄，或用 `JFILE` 合併多個檔。RPG 讀 LF 就等於「用另一個索引讀同一張表」。

### 螢幕檔（DSPF）

F 規格表裝置為 `WORKSTN`。程式用 `EXFMT fmt`（顯示並等待輸入）互動，按鍵結果放在指示器（如 F3 → `*IN03`）。清單式畫面稱為 **Subfile**，由兩個格式組成：`SFL`（每一行）與 `SFLCTL`（控制表頭），程式逐筆 `WRITE` 到 subfile 後一次顯示。

### 報表檔（PRTF）

F 規格表裝置為 `PRINTER`。程式用 `WRITE` 對應各個記錄格式（表頭、明細、小計）輸出到 spool file，換頁以溢位指示器（`*INOF`）控制。舊程式則可能完全用 O 規格表排版。

> 寫文件小技巧：`DSPFFD 檔名` 可列出所有欄位、型態與欄位說明；輸出到檔案（`OUTPUT(*OUTFILE)`）後可直接轉成文件中的欄位對照表。也可以用 SQL 查 `QSYS2.SYSCOLUMNS`。
