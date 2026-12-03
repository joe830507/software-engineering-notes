# 子程序、原型與 ILE 模組化

ILE（Integrated Language Environment）讓 RPG 有了「帶參數、有區域變數、可回傳值」的子程序，以及類似 jar 的服務程式。新公司若有「共用利率計算」「共用日期工具」之類的程式，幾乎都是這種結構。

### 三種「呼叫別人」的方式

| 寫法 | 呼叫對象 | 綁定時機 | Java 類比 |
| --- | --- | --- | --- |
| `CALL 'PGMA'` ＋ `PARM`（舊式） | 另一支 `*PGM` | 執行時動態尋找 | `Runtime.exec` 或反射呼叫，參數以參照傳遞 |
| `callp PGMA(p1:p2);`（原型加 `extpgm`） | 另一支 `*PGM` | 執行時，但編譯期檢查參數 | 有型別的遠端呼叫 |
| `x = calcRate(a:b);` | 同程式或服務程式中的子程序 | 編譯／連結時（bound call） | 一般的方法呼叫，效能最好 |

### 子程序與原型

```
// 原型（Prototype）＝介面宣告，通常放在 /COPY 成員供多支程式共用
dcl-pr calcInterest packed(11:2);
  principal packed(11:2) const;
  annualRate packed(5:4) const;
  days int(10) value;
end-pr;

// 實作（Procedure）
dcl-proc calcInterest export;            // export = 對外公開（類似 public）
  dcl-pi *n packed(11:2);               // 程序介面，*n = 同程序名
    principal packed(11:2) const;
    annualRate packed(5:4) const;
    days int(10) value;
  end-pi;
  dcl-s result packed(11:2);           // 區域變數

  result = principal * annualRate * days / 365;
  return result;
end-proc;
```

**參數傳遞是寫文件時最容易漏接的地方**：

- 不加關鍵字：**以參照傳遞**，被呼叫者改了值，呼叫者會看到（Java 的物件參照類似，但連基本型態也是）。舊式 `CALL`/`PARM` 全部是這種，所以輸入參數也可能被當成輸出。
- `const`：參照傳遞但不可修改，可以直接傳運算式。
- `value`：傳值，和 Java 基本型態一樣。
- `options(*nopass)`：可不傳的參數，實作內用 `%parms()` 檢查實際傳了幾個。
- `options(*omit)`：呼叫端可傳 `*OMIT` 佔位，實作內用 `%addr(參數) = *null` 檢查。

### 建置流程：從原始碼到可執行物件

1. `CRTRPGMOD`：原始碼 → `*MODULE`（＝ `.class`）。
2. `CRTSRVPGM`：多個模組 → `*SRVPGM`（＝ 共用 `.jar`），對外公開哪些程序由 Binder Source（成員型別 `BND` 的原始碼成員，`EXPORT(*SRCFILE)`）決定。
3. `CRTPGM`：模組 + 引用的服務程式 → `*PGM`（＝ 可執行 jar）。
4. `CRTBNDRPG`：捷徑，一步從原始碼做出 `*PGM`（單檔程式最常用）。
5. Binding Directory（`*BNDDIR`）：列出可用的服務程式，類似 Maven 的 dependency 清單。

**Activation Group**（`actgrp`）決定程式的資源生命週期：`*NEW` 每次呼叫新開一個、`*CALLER` 跟著呼叫者、具名群組則共用。它影響開檔狀態、commit 範圍與全域變數是否保留，程式行為怪異時常是這裡設定的問題。

**/COPY 與 /INCLUDE**：編譯時把另一個原始碼成員貼進來，常用於放原型與共用資料結構（類似 C 的 `#include`）。讀程式時要一併打開被引入的成員。
