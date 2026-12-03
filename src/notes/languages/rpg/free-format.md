# 自由格式語法

自由格式 RPG 以運算碼開頭、分號結尾，不分大小寫。看懂下面這支完整程式，就能讀懂多數新寫的 RPG。

```
**FREE
ctl-opt dftactgrp(*no) actgrp(*caller) option(*srcstmt:*nodebugio);

dcl-f CUSTMAST keyed usage(*input);        // 宣告檔案

dcl-s wkTotal   packed(11:2) inz(0);      // 獨立變數
dcl-s wkCount   int(10);
dcl-s wkName    varchar(50);
dcl-c MAX_LIMIT 500000;                    // 常數

dcl-ds custInfo qualified;                // 資料結構 = DTO
  id      char(10);
  balance packed(11:2);
end-ds;

setll *loval CUSTMAST;                     // 指標移到檔頭
read CUSTMAST;
dow not %eof(CUSTMAST);
  if CMBAL > MAX_LIMIT;
    wkCount += 1;
  endif;
  wkTotal += CMBAL;
  read CUSTMAST;
enddo;

dsply ('筆數:' + %char(wkCount));
*inlr = *on;
return;
```

### 資料型態

| RPG 宣告 | 固定格式代碼 | 意義 | Java 對應 |
| --- | --- | --- | --- |
| `char(10)` | A | 固定長度字元，右補空白 | `String`（但長度固定） |
| `varchar(50)` | A + VARYING | 變動長度字元 | `String` |
| `packed(11:2)` | P | 壓縮十進位，共 11 位、2 位小數 | `BigDecimal` |
| `zoned(7:0)` | S | 區位十進位，每位一個位元組 | `BigDecimal`（常見於舊檔案） |
| `int(10)` | I | 4 位元組整數 | `int` |
| `int(20)` | I | 8 位元組整數 | `long` |
| `ind` | N | 指示器，`*on`／`*off` | `boolean` |
| `date(*iso)` | D | 日期 | `LocalDate` |
| `time`、`timestamp` | T、Z | 時間、時戳 | `LocalTime`、`LocalDateTime` |
| `pointer` | \* | 指標 | 無直接對應 |

銀行系統要特別注意：**金額幾乎都是 packed**，運算結果超出位數會產生溢位錯誤（訊息 RNQ0103），寫文件時要記下每個金額欄位的位數與小數位。

### 流程控制

- 條件：`if … elseif … else … endif;`、`select; when …; other; endsl;`（＝ switch）
- 迴圈：`dow cond … enddo;`（先判斷）、`dou cond … enddo;`（後判斷，至少跑一次）、`for i = 1 to 10 … endfor;`
- 跳出：`leave;`（＝ break）、`iter;`（＝ continue）
- 子常式：`exsr CALC;` 呼叫，`begsr CALC; … endsr;` 定義（無參數、共用全域變數，類似 Java 的 private void 但沒有區域變數）
- 錯誤處理：`monitor; … on-error; … endmon;`（＝ try/catch），或運算碼加 `(E)` 後檢查 `%error()`

### 常用內建函式（BIF）

| BIF | 用途 | Java 類比 |
| --- | --- | --- |
| `%eof(file)`、`%found(file)` | 讀到檔尾、有找到記錄 | `!rs.next()`、`Optional.isPresent()` |
| `%error()`、`%status()` | 前一個 (E) 運算是否出錯、錯誤代碼 | 例外 |
| `%trim`、`%triml`、`%trimr` | 去空白 | `trim()` |
| `%subst(s:start:len)` | 取子字串（從 1 起算） | `substring()`（Java 從 0 起算） |
| `%scan(find:s)` | 尋找位置，找不到回 0 | `indexOf()`（找不到回 -1） |
| `%char`、`%dec`、`%int` | 型態轉換 | `String.valueOf`、`new BigDecimal` |
| `%date`、`%days`、`%diff` | 日期轉換、加減、差距 | `LocalDate`、`ChronoUnit` |
| `%len`、`%size`、`%elem` | 長度、位元組大小、陣列元素數 | `length()`、`length` |
| `%lookup(val:array)` | 陣列中搜尋 | `indexOf` |
| `%editc`、`%editw` | 數字編輯格式（千分位、正負號） | `DecimalFormat` |

注意兩個 Java 人常踩的坑：RPG 的**字串與陣列索引都從 1 開始**；`char` 欄位比較時尾端空白會被補齊，`'ABC' = 'ABC   '` 為真。
