# Java ↔ RPG 對照

下表可當翻譯字典：遇到看不懂的 RPG 寫法，先找它在 Java 是什麼。

| Java／Spring | RPG IV（自由格式） | 舊式寫法（固定格式 RPG IV／RPG III） |
| --- | --- | --- |
| `class` 的欄位 | `dcl-s`（全域變數） | D 規格表 `S`，或 C 規格表第 64–70 欄 |
| DTO／record | `dcl-ds … qualified` | D 規格表 `DS` |
| `static final` 常數 | `dcl-c` | D 規格表 `C` |
| 陣列 `int[12]` | `dcl-s arr int(10) dim(12);` | `DIM(12)`、編譯時陣列 `CTDATA` |
| `x = a + b;` | `x = a + b;` | `ADD`、`Z-ADD`、`MOVE`、`EVAL` |
| `if / else` | `if … else … endif;` | `IFEQ`、`IFGT`、指示器條件 |
| `switch` | `select; when; other; endsl;` | `CASxx` |
| `while` | `dow … enddo;` | `DOWxx`、`GOTO` + `TAG` |
| `try / catch` | `monitor; on-error; endmon;` | 結果指示器、`*PSSR` 子常式 |
| 私有方法 | `dcl-proc`（不加 export） | `BEGSR`/`ENDSR` 子常式 |
| 公開方法 | `dcl-proc … export` | 固定格式 RPG IV：`P` 規格表 `B` 加 `EXPORT`；RPG III：無，只能拆成獨立 `*PGM` |
| 介面／方法簽章 | `dcl-pr`（放在 /COPY 成員） | 固定格式 RPG IV：D 規格表 `PR`；RPG III：`PLIST`／`PARM` |
| `main(String[] args)` | `dcl-pi *n; … end-pi;`（主程序介面） | `*ENTRY PLIST` |
| jar 依賴 | `*SRVPGM` + Binding Directory | 固定格式 RPG IV：同左；RPG III：無 |
| `import` | `/COPY`、`/INCLUDE` | `/COPY` |
| 依鍵查詢取第一筆（鍵不一定唯一；唯一鍵時近似 JPA `findById`） | `CHAIN` | `CHAIN` + 結果指示器 |
| JDBC | `exec sql` | — |
| `@Transactional` | Commitment Control（`COMMIT`、`ROLLBACK`） | 同左，但舊程式常不啟用 |
| Logger | `dsply`、`snd-msg`、寫入 log 檔 | `DSPLY` |
| Spring Batch job | CL 程式 + `SBMJOB` + 排程（`WRKJOBSCDE`） | 同左 |
| `null` | 一般變數沒有 null（預設為空白或 0）；指標用 `*null`；資料庫可為 null 欄位用 `ALWNULL(*USRCTL)` + `%nullind`；SQL 用 null 指示器 | 無 |

**心智模型上最大的差異**：RPG 不採 Java 的 class／instance 物件模型，一般變數通常不帶 null 狀態，而且數字欄位有固定位數。傳統主程序與子常式常共用全域變數；現代 ILE RPG 的子程序可宣告區域變數（見「子程序、原型與 ILE 模組化」），閱讀時應分清變數作用域。舊程式的 `MOVE`/`MOVEL` 還會依長度右對齊或左對齊截斷資料，是經典的隱性 bug 來源。
