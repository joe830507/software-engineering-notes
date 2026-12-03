# 檔案 I/O、指示器與 RPG Cycle

RPG 最大的特色是「原生記錄層級存取」（native record-level access）：不寫 SQL，直接以鍵值定位、逐筆讀寫。這是舊程式的主體，也是寫文件時最需要描述清楚的部分。

### 原生 I/O 運算碼

| 運算碼 | 作用 | 之後檢查 | Java／SQL 類比 |
| --- | --- | --- | --- |
| `CHAIN key file` | 以完整鍵或部分複合鍵讀取第一筆符合的記錄；鍵不一定唯一 | `%found` | 依搜尋鍵查詢並取第一筆；不一定是唯一主鍵查詢 |
| `SETLL key file` | 指標移到「≥ 鍵值」的第一筆之前，不讀資料 | `%equal`（有完全相符者）、`%found` | 開 cursor 定位 |
| `SETGT key file` | 指標移到「> 鍵值」的位置 | `%found` | 同上 |
| `READ file` | 讀下一筆 | `%eof` | `rs.next()` |
| `READE key file` | 讀下一筆，且鍵值必須相同 | `%eof` | 同一 key 的明細迴圈 |
| `READP`／`READPE` | 往前讀 | `%eof` | 反向捲動 |
| `WRITE fmt` | 新增記錄 | `%error` | `INSERT` |
| `UPDATE fmt` | 更新最近一次讀取（且已鎖定）的記錄 | `%error` | `UPDATE` |
| `DELETE` | 刪除記錄 | `%found` | `DELETE` |
| `UNLOCK file` | 釋放記錄鎖 | — | 釋放 `SELECT … FOR UPDATE` |
| `OPEN`／`CLOSE` | 手動開關檔（配合 `USROPN`） | `%open` | 取得／關閉連線 |

**最常見的「主檔＋明細」讀取樣式**（看到就認得）：

```
setll acctNo TXNDTL;          // 定位到該帳號的第一筆交易
reade acctNo TXNDTL;          // 讀同帳號下一筆
dow not %eof(TXNDTL);
  // 處理每筆交易
  reade acctNo TXNDTL;
enddo;
```

**鎖定要特別寫進文件**：以 `usage(*update)` 開啟的檔案，`READ`/`CHAIN` 預設以更新模式讀取並鎖住記錄。未使用 commitment control 時，更新、刪除、`UNLOCK` 或對同一檔案再讀取等操作會釋放原有記錄鎖。加 `(N)`（例如 `chain(n)`）表示此次以輸入模式讀取，而非取得更新鎖。

若檔案受 **commitment control** 管控，鎖定還取決於交易與鎖定層級；已修改記錄的交易鎖通常保留到 `COMMIT`／`ROLLBACK`，不能假設 `UPDATE`、`UNLOCK` 或 `(N)` 就能解除。文件應記錄檔案是否啟用交易控制、鎖定層級、提交與回復位置，以及等待逾時的處理方式（[IBM 記錄鎖定說明](https://www.ibm.com/support/knowledgecenter/en/ssw_ibm_i_72/rzasc/rcdlock.htm)、[Commitment control 與鎖定層級](https://www.ibm.com/docs/en/ssw_ibm_i_latest/sqlp/rbafydicomm.htm)）。

**複合鍵**：用 `%kds(keyDs)` 或直接列出 `chain (cardNo : billDate) CARDBILL;`；舊程式則用 `KLIST`／`KFLD` 定義鍵值清單。搜尋時也可只提供複合鍵前面的部分欄位；閱讀程式時要確認實際用了幾個鍵欄位，不能將部分鍵查詢當成唯一鍵查詢（[IBM 搜尋鍵規則](https://www.ibm.com/support/knowledgecenter/en/ssw_ibm_i_73/rzasd/fileopkeys.htm)）。

### 指示器（Indicator）

指示器是 RPG 的布林旗標，舊程式的流程常常完全靠它們控制。

- `*IN01`～`*IN99`：一般用途。舊程式常把它接在運算碼的結果位置（見「固定格式規格表」的範例），或用來控制螢幕欄位顯示／反白。
- `*INLR`：Last Record。設為 on 後程式結束時會關檔、釋放記憶體；沒有設就 `RETURN` 則程式保持常駐，下次呼叫時變數保有舊值。
- `*INKA`～`*INKY`、`*IN03` 等：螢幕功能鍵（F1–F24），例如按 F3 離開常映射到指示器 03。
- `*INOF`／`*INOA`：報表換頁溢位。
- `L1`～`L9`：控制層級中斷（見下方 RPG Cycle）。
- `H1`～`H9`：停止指示器，on 時程式異常終止。

**讀懂指示器的技巧**：先用編輯器搜尋每個指示器號碼「在哪裡被設 on、在哪裡被檢查」，在文件中替它取一個有意義的名稱（例：`*IN90＝客戶不存在`）。現代寫法是在螢幕／報表檔 DDS 加 `INDARA`，RPG 端在 `dcl-f` 加 `INDDS(指示器DS)`，再用 `dcl-ds` 為每個指示器取名（例：`exitKey ind pos(3);`）。

### RPG Cycle（程式循環）

若 F 規格表第 18 欄是 `P`（Primary file），程式就使用 RPG 內建的循環邏輯：**系統自動逐筆讀取主檔、自動執行 C 規格表、自動輸出**，程式碼裡看不到迴圈。這是 RPG II/III 報表程式的典型寫法。

每一圈大致是：

1. 輸出上一圈要印的明細與表頭（O 規格表）。
2. 從主檔讀下一筆。
3. 若控制欄位（標了 `L1`～`L9` 的欄位）值改變 → 先執行 `L1`～`L9` 條件的總計運算，再輸出小計（控制中斷）。
4. 若已讀完 → 設 `LR` on，執行 `LR` 條件運算與總計輸出後結束。
5. 否則執行詳細運算（無控制層級的 C 規格表），回到第 1 步。

**Java 類比**：像一個框架替你寫好的 `for (Record r : primaryFile)`，並自動做「依某欄位分組小計」，你只填 callback。讀到 Cycle 程式時，文件裡要明寫「主檔是哪個、依哪些欄位分層、各層做什麼總計」。新程式不要再用 Cycle，一律用完全程序化（`F`）檔案。
