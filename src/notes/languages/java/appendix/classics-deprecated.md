# 經典範例與已移除 API

> 經典範例出自《Java 經典範例 IN A NUTSHELL》，以現代語法改寫。

## 經典範例現代化

### 1. FizzBuzz（Java 21+ `switch` Pattern Guard）

```java
static String fizzBuzz(int n) {
    return switch (Integer.valueOf(n)) {
        case Integer i when i % 15 == 0 -> "FizzBuzz";
        case Integer i when i % 3 == 0  -> "Fizz";
        case Integer i when i % 5 == 0  -> "Buzz";
        case Integer i                  -> i.toString();
    };
}
```

### 2. 大數階乘（`BigInteger` + `IntStream`，無懼 `long` 在 21! 就溢位）

```java
static BigInteger factorial(int n) {
    return IntStream.rangeClosed(1, n)
            .mapToObj(BigInteger::valueOf)
            .reduce(BigInteger.ONE, BigInteger::multiply);
}
// factorial(20) = 2432902008176640000
```

### 3. 埃拉托斯特尼質數篩法（Sieve of Eratosthenes，O(n log log n)）

```java
static List<Integer> sievePrimes(int max) {
    boolean[] isComposite = new boolean[max + 1];
    for (int i = 2; i * i <= max; i++) {
        if (!isComposite[i]) {
            for (int j = i * i; j <= max; j += i) {
                isComposite[j] = true;
            }
        }
    }
    return IntStream.rangeClosed(2, max)
            .filter(i -> !isComposite[i])
            .boxed()
            .toList();
}
// sievePrimes(30) = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29]
```

### 4. 經典舊技術快速歷史定位（遇到老系統維護時能瞬間看懂）

- **Swing / AWT / Java 2D**：早期桌面 GUI（現代跨平台桌面若用 JVM 生態多改看 JavaFX 或 Compose Multiplatform，但多數商業應用已 Web 化）。
- **JavaBeans**：遵循「無參建構子 + `getXxx`/`setXxx` + `Serializable`」規範的元件慣例（現代資料物件多改用不可變 `record`）。
- **Servlet / JSP**：Java Web 底層基石（今日 Spring MVC 底層仍跑在 Jakarta Servlet 容器如嵌入式 Tomcat/Jetty 之上，但視圖層已由前後端分離 REST API 或 Thymeleaf 取代 JSP）。
- **SAX / DOM XML 解析**：處理企業舊式 SOAP / 設定檔仍偶爾遇見；現代資料交換首選 JSON（Jackson）與 Protobuf。

## 已棄用與移除的 API

| 舊特性 / API | 現況（版本與 JEP） | 現代正確替代方案 |
| --- | --- | --- |
| **Applet API** | **Java 26（JEP 504）正式完全移除** | 現代瀏覽器標準 Web 技術（HTML5 / WebAssembly） |
| **SecurityManager** | **Java 24（JEP 486）永久停用**（無法啟用） | 作業系統權限、容器隔離、最小權限 IAM、JPMS 強封裝 |
| **`Object.finalize()`** | 已標記準備移除（不可預測且易造成記憶體洩漏） | `AutoCloseable` + `try-with-resources`（極特殊堆外資源用 `java.lang.ref.Cleaner`） |
| **非分代 ZGC** | **Java 24（JEP 490）移除** | `-XX:+UseZGC` 即預設為分代 ZGC |
| **深層反射改 `final` 欄位** | **Java 26（JEP 500）開始發出執行期警告** | 避免篡改不可變欄位；改用建構子注入或正規反序列化器 |
| **`Thread.stop()` / `suspend()` / `resume()`** | 已移除或直接拋 `UnsupportedOperationException` | `Thread.interrupt()` 協作中斷 + `volatile` 旗標 |
| **`Date` / `Calendar` / `SimpleDateFormat`** | 設計缺陷且非執行緒安全 | `java.time.*`（`Instant`、`LocalDate`、`ZonedDateTime`、`DateTimeFormatter`） |
| **`Vector` / `Hashtable` / `Stack`** | 過時粗粒度同步集合 | `ArrayList`、`HashMap`/`ConcurrentHashMap`、`ArrayDeque` |
| **原生 `ObjectInputStream`（對不可信資料）** | 重大 RCE 反序列化資安風險 | JSON（Jackson）/ Protobuf；不得已時強制配置 `ObjectInputFilter` |
