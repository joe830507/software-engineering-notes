# 日期時間與版本特性


## 日期時間：`java.time`


為什麼不用 `Date` 和 `SimpleDateFormat`：

- `Date` 是可變的，月份從 0 開始，設計混亂。
- **`SimpleDateFormat` 不是執行緒安全的**，宣告成 static 共用，多執行緒 parse 會得到錯誤日期或拋例外。
- `java.time`（Java 8）全部不可變、執行緒安全，`DateTimeFormatter` 可以放心宣告成常數。

| 類別 | 用途 |
| --- | --- |
| `LocalDate` | 只有日期，例如生日 |
| `LocalTime` | 只有時間 |
| `LocalDateTime` | 日期 + 時間，沒有時區 |
| `ZonedDateTime` | 帶 IANA 時區（如 `Asia/Taipei`），自動處理日光節約時間 |
| `OffsetDateTime` | 固定偏移（如 `+08:00`），適合 API 與資料庫交換 |
| `Instant` | 時間軸上的一點（UTC），適合記錄事件時間 |
| `Duration` / `Period` | 時間長度（秒、奈秒）／日期長度（年月日） |

```java
LocalDate start = LocalDate.of(2026, 1, 31);
start.plusMonths(1);                                        // 2026-02-28，自動處理月底
ChronoUnit.DAYS.between(start, LocalDate.of(2026, 12, 31)); // 計算天數
```

時區轉換、自訂調整器與日期區間：

```java
// 1. 時區轉換（同一瞬間不同地區表示）
ZonedDateTime taipei = ZonedDateTime.of(2026, 12, 25, 20, 30, 0, 0, ZoneId.of("Asia/Taipei"));
ZonedDateTime utc = taipei.withZoneSameInstant(ZoneOffset.UTC);

// 2. 自訂 TemporalAdjuster：計算「當月最後一個工作日」
TemporalAdjuster lastWorkday = temporal -> {
    LocalDate lastDay = LocalDate.from(temporal).with(TemporalAdjusters.lastDayOfMonth());
    return switch (lastDay.getDayOfWeek()) {
        case SATURDAY -> lastDay.minusDays(1);
        case SUNDAY   -> lastDay.minusDays(2);
        default       -> lastDay;
    };
};
LocalDate payDay = LocalDate.of(2026, 5, 10).with(lastWorkday); // 2026-05-29（因 5/31 為週日）

// 3. Java 9 日期範圍串流 datesUntil
long days = LocalDate.of(2026, 12, 21).datesUntil(LocalDate.of(2026, 12, 28)).count(); // 7
```



## 各 LTS 版本的重要特性


每年 3 月與 9 月各發布一版；Java 17 起每 2 年一個 LTS。企業環境建議以 **Java 21** 或 **Java 25** 為基線。

| 版本 | 發布 | 重要特性 |
| --- | --- | --- |
| **Java 8** | 2014/03 | Lambda、Stream、Optional、`java.time`、介面 `default` / `static` 方法、`CompletableFuture`、Metaspace 取代 PermGen |
| 9 | 2017/09 | 模組系統與 `jlink`、`List.of` / `Map.of`、JShell、`StackWalker`、介面 private 方法、Compact Strings、G1 成為伺服器級環境的預設 GC（資源太小時仍選 Serial，見[垃圾回收](#/languages/java/advanced/jvm-gc)） |
| 10 | 2018/03 | `var` 區域變數型別推斷、`List.copyOf` |
| **Java 11** | 2018/09 | 標準 `HttpClient`（支援 HTTP/2）、`String` 新方法（`isBlank`、`strip`、`lines`、`repeat`）、可直接 `java Hello.java` 執行單一檔案、移除 Java EE 與 CORBA |
| 14 | 2020/03 | `switch` 運算式、有幫助的 NPE 訊息 |
| 15 | 2020/09 | Text Blocks（`"""` 多行字串）、ZGC 正式版 |
| 16 | 2021/03 | `record`、`instanceof` 模式比對 |
| **Java 17** | 2021/09 | `sealed` 類別、強封裝 JDK 內部 API、棄用 SecurityManager |
| **Java 21** | 2023/09 | 虛擬執行緒（JEP 444）、`switch` 模式比對（JEP 441）、record 模式（JEP 440）、Sequenced Collections（JEP 431）、分代 ZGC（JEP 439） |
| 22 | 2024/03 | FFM API（JEP 454）、未命名變數與模式 `_`（JEP 456）、多原始檔直接啟動（JEP 458） |
| 23 | 2024/09 | Markdown 文件註解 `///`（JEP 467）、ZGC 預設為分代模式（JEP 474） |
| 24 | 2025/03 | Stream Gatherers（JEP 485）、`synchronized` 不再 pin 虛擬執行緒（JEP 491）、Class-File API（JEP 484）、永久停用 SecurityManager（JEP 486） |
| **Java 25** | 2025/09 | Scoped Values（JEP 506）、彈性建構子（JEP 513）、精簡原始檔與 instance main（JEP 512）、模組匯入宣告（JEP 511）、KDF API（JEP 510）、Compact Object Headers（JEP 519，需開啟）、分代 Shenandoah（JEP 521） |
| 26 | 2026/03 | HTTP/3（JEP 517）、反射修改 `final` 欄位開始警告（JEP 500）、AOT 物件快取支援任意 GC（JEP 516）、G1 吞吐量改進（JEP 522）、移除 Applet API（JEP 504） |
| 27 | 2026/09 | 所有環境預設使用 G1（JEP 523）、Compact Object Headers 預設啟用（JEP 534）、TLS 1.3 後量子混合金鑰交換（JEP 527）、JFR 敏感資料遮蔽（JEP 536） |

已移除與不建議使用的 API 見[經典範例與已移除 API](#/languages/java/appendix/classics-deprecated)。

目前的 LTS 版本是 8、11、17、21、25（依 [Oracle Java SE Support Roadmap](https://www.oracle.com/java/technologies/java-se-support-roadmap.html)）。

Java 21 的 `record` + `sealed` + `switch` 模式比對：

```java
sealed interface Shape permits Circle, Rect {}
record Circle(double r) implements Shape {}
record Rect(double w, double h) implements Shape {}

double area(Shape s) {
    return switch (s) {
        case Circle c -> Math.PI * c.r() * c.r();
        case Rect(var w, var h) -> w * h;   // record 解構；sealed 讓編譯器知道所有子型別，不需要 default
    };
}
```
