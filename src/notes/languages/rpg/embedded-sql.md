# 嵌入式 SQL（SQLRPGLE）

成員型別為 `SQLRPGLE` 的程式可以直接寫 SQL，編譯時由 SQL 前處理器轉成 RPG 呼叫。對 Java 工程師來說這是最容易上手的部分，概念幾乎等同 JDBC。

```
**FREE
dcl-s cardNo  char(16);
dcl-s billAmt packed(11:2);
dcl-s cnt     int(10);
dcl-s billDate date;
dcl-s savedCode int(10);
dcl-s savedState char(5);
dcl-s closeCode int(10);
dcl-s closeState char(5);

// 單筆查詢：主變數前加冒號
// 查無資料時 sum() 回傳 NULL，沒有 null 指示器會得到 SQLCODE -305，故用 coalesce
exec sql
  select coalesce(sum(TXN_AMT), 0), count(*)
    into :billAmt, :cnt
    from TXNDTL
   where CARD_NO = :cardNo;

if sqlcode < 0;
  savedCode = sqlcode;
  savedState = sqlstate;
  dsply ('SELECT: ' + %char(savedCode) + ' / ' + savedState);
  *inlr = *on;
  return;
elseif sqlcode > 0 or sqlstate <> '00000';
  // 教學範例遇警告即停止；正式程式應依警告內容決定處置
  savedCode = sqlcode;
  savedState = sqlstate;
  dsply ('SELECT warning: ' + %char(savedCode) + ' / ' + savedState);
  *inlr = *on;
  return;
endif;

// 多筆：游標（cursor）
exec sql declare c1 cursor for
  select CARD_NO, BILL_AMT from CARDBILL where BILL_DATE = :billDate;
exec sql open c1;
savedCode = sqlcode;
savedState = sqlstate;
if savedCode < 0;
  dsply ('OPEN: ' + %char(savedCode) + ' / ' + savedState);
  *inlr = *on;
  return;                              // OPEN 失敗，不執行 FETCH/CLOSE
endif;

// OPEN 成功但有警告時，不讀取資料，仍走下方 CLOSE 清理
if savedCode = 0 and savedState = '00000';
  dow *on;
    exec sql fetch next from c1 into :cardNo, :billAmt;
    savedCode = sqlcode;                // 在其他 SQL 執行前保存狀態
    savedState = sqlstate;
    select;
    when savedCode = 100;
      leave;                           // 正常讀完
    when savedCode < 0;
      leave;                           // 錯誤：清理後回報
    when savedCode > 0 or savedState <> '00000';
      leave;                           // 警告：本例停止，不處理該筆
    other;
      // 處理成功取得的一筆資料；若執行其他 SQL，也須立即檢查狀態
    endsl;
  enddo;
endif;

exec sql close c1;
closeCode = sqlcode;                    // CLOSE 狀態另存，不覆蓋原始原因
closeState = sqlstate;
if savedCode < 0;
  dsply ('SQL error: ' + %char(savedCode) + ' / ' + savedState);
elseif savedCode <> 100 and
       (savedCode > 0 or savedState <> '00000');
  dsply ('SQL warning: ' + %char(savedCode) + ' / ' + savedState);
endif;
if closeCode <> 0 or closeState <> '00000';
  dsply ('CLOSE: ' + %char(closeCode) + ' / ' + closeState);
endif;
*inlr = *on;
return;
```

此例假設查詢欄位不可為 NULL，且執行查詢前已設定 `cardNo`、`billDate`（範例省略輸入值的取得）。若欄位可為 NULL，須搭配 null 指示器或依業務規則使用 `COALESCE`。範例對警告採「停止並回報」策略；正式程式須依警告決定繼續、重試或終止，不能把警告一律當成讀完。`DSPLY` 僅供示範，正式程式應保存診斷並回傳失敗狀態。警告也可能反映在 SQLCA 的警告旗標中，完整處理須一併檢查（[IBM WHENEVER 敘述（SQLERROR／SQLWARNING／NOT FOUND）說明](https://www.ibm.com/support/knowledgecenter/ssw_ibm_i_74/db2/rbafzwvrr.htm)）。

| RPG SQL 元素 | 意義 | JDBC 類比 |
| --- | --- | --- |
| `:hostVar` | 主變數，綁定 RPG 變數 | `PreparedStatement` 的 `?` |
| `SQLCODE` | 0 成功、100 查無資料、負數為錯誤；其他正數通常為警告，另須檢查 SQLSTATE／SQLCA 警告旗標 | `SQLException`、`SQLWarning` 與 `rs.next()` 的不同用途 |
| `SQLSTATE` | 5 碼標準狀態，`'02000'` = 無資料 | `getSQLState()` |
| `declare / open / fetch / close` | 游標生命週期 | `ResultSet` |
| `set option commit = *none` | 不使用 commitment control（No Commit），變更無法透過此交易控制回復 | 不等同 `setAutoCommit(true)`；自動提交與停用交易控制不同 |
| `fetch … for 100 rows into :ds` | 多筆一次抓（大批次常用） | `setFetchSize` |

**寫文件時要記錄**：SQL 是否受 commitment control 管控（`COMMIT` 參數或 `set option`）、錯誤時會不會 rollback、程式如何判斷 `SQLCODE = 100`。另外，同一支程式混用原生 I/O 與 SQL 很常見，兩者使用的檔案要分開列。

`COMMIT = *NONE` 的定義以 [IBM SET OPTION 說明](https://www.ibm.com/support/knowledgecenter/ssw_ibm_i_73/db2/rbafzsoption.htm)為準，不能據此推論程式具備每筆 SQL 自動提交的交易保護。

IBM i 的「檔案」就是 Db2 表：DDS 定義的 PF 可以用 SQL 查詢，SQL `CREATE TABLE` 建的表也可以用 `READ` 循序存取；但 SQL 表本身沒有鍵值（即使定義了 PRIMARY KEY 也一樣），要用 `CHAIN`／`SETLL` 依鍵存取，F 規格表必須改宣告一個 SQL INDEX（在系統上等同一個 LF）。注意 DDS 欄位名通常最多 10 字元（如 `CMBAL`），SQL 可以有長名稱別名（如 `CUSTOMER_BALANCE`）。
