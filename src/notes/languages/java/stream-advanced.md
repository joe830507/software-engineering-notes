# Stream 進階與函式式食譜

> 基本觀念（惰性、短路、`Optional`）見[泛型、Lambda 與 Stream](#/languages/java/generics-lambda)。主要整理自《現代 Java：輕鬆解決 Java 8 與 9 的難題》。

## 管線模型與 `reduce`

Stream 的黃金心智模型：**建立來源（Source）→ 0～N 個惰性中間操作（Intermediate）→ 1 個觸發執行的終端操作（Terminal）**；每個 Stream **只能消費一次**。

- **`map` vs `flatMap`**：`map` 把每個元素轉成一個新元素；`flatMap` 把每個元素展開成一個子 Stream 再攤平成單一 Stream（例如將 `List<Order>` 展開成所有訂單明細的 `Stream<OrderItem>`）。
- **短路操作（Short-circuiting）**：`findFirst`、`findAny`、`anyMatch`、`allMatch`、`noneMatch`、`limit`、`takeWhile` 找到答案就立即停止，甚至可用於無限串流（`Stream.iterate` / `Stream.generate`）。
- **`reduce` 的三種多載**：
  1. `reduce(BinaryOperator)` → 回傳 `Optional<T>`（空串流安全）。
  2. `reduce(identity, BinaryOperator)` → 提供單位元素（加法用 `0`、乘法用 `1`），直接回傳 `T`。
  3. `reduce(identity, accumulator, combiner)` → 用於累加型別與元素型別不同時，且 `combiner` 負責在**平行串流**中合併不同區段的部分結果。
- **基本型別串流**：處理大量數字務必用 `IntStream` / `LongStream` / `DoubleStream`（提供 `sum()`、`average()`、`summaryStatistics()`），避免無謂裝箱；需要轉回物件串流時呼叫 `.boxed()`。

## Collectors

### 常用收集器與自訂 Collector

```java
record Order(String category, int amount) {}
var orders = List.of(new Order("book", 300), new Order("book", 500), new Order("pen", 50));

// 1. 單層分群 + 下游收集器（多層分群見下一個小節）
Map<String, Integer> sumByCat = orders.stream()
        .collect(Collectors.groupingBy(Order::category, Collectors.summingInt(Order::amount)));
// {book=800, pen=50}

// 2. toMap 遇到重複 Key 務必提供 mergeFunction，否則會拋 IllegalStateException！
Map<String, Integer> merged = orders.stream()
        .collect(Collectors.toMap(Order::category, Order::amount, Integer::sum));

// 3. Collectors.teeing（Java 12+）：一次遍歷同時跑兩個收集器並合併結果
record MinMax(int min, int max) {}
MinMax mm = Stream.of(3, 9, 1, 7).collect(Collectors.teeing(
        Collectors.minBy(Integer::compareTo),
        Collectors.maxBy(Integer::compareTo),
        (minOpt, maxOpt) -> new MinMax(minOpt.orElseThrow(), maxOpt.orElseThrow())
)); // MinMax[min=1, max=9]

// 4. 手動建立自訂 Collector.of(supplier, accumulator, combiner, finisher)
Collector<String, StringJoiner, String> bracketJoiner = Collector.of(
        () -> new StringJoiner(" | ", "[", "]"),
        StringJoiner::add,
        StringJoiner::merge,
        StringJoiner::toString
);
String joined = Stream.of("Java", "Spring", "Docker").collect(bracketJoiner);
// "[Java | Spring | Docker]"
```

### 分區、多層分群與下游收集器

以下的 `Order` 是 `record Order(String city, String category, int amount, List<String> tags)`。

```java
var orders = List.of(
        new Order("台北", "book", 300, List.of("新書", "特價")),
        new Order("台北", "pen",   50, List.of("特價")),
        new Order("高雄", "book", 500, List.of("新書")));

// 1. partitioningBy：依條件分兩組，true / false 兩個 key 一定都存在
Map<Boolean, Long> bigOrSmall = orders.stream()
        .collect(Collectors.partitioningBy(o -> o.amount() >= 300, Collectors.counting()));
// {false=1, true=2}

// 2. 多層分群：下游收集器再放一個 groupingBy；TreeMap::new 讓 key 有序
Map<String, Map<String, Integer>> byCityAndCategory = orders.stream()
        .collect(Collectors.groupingBy(Order::city, TreeMap::new,
                 Collectors.groupingBy(Order::category, TreeMap::new,
                 Collectors.summingInt(Order::amount))));
// {台北={book=300, pen=50}, 高雄={book=500}}

// 3. mapping / filtering / flatMapping：先轉換、過濾、攤平，再交給下游
Map<String, Set<String>> tagsByCity = orders.stream()
        .collect(Collectors.groupingBy(Order::city,
                 Collectors.flatMapping(o -> o.tags().stream(), Collectors.toCollection(TreeSet::new))));

// 4. filtering 與先 filter() 的差別：高雄沒有符合的資料，仍會保留 key
Map<String, Long> cheapByCity = orders.stream()
        .collect(Collectors.groupingBy(Order::city, TreeMap::new,
                 Collectors.filtering(o -> o.amount() < 100, Collectors.counting())));
// {台北=1, 高雄=0}
```

- 條件只有「是 / 否」時用 `partitioningBy`，它保證 `true` 與 `false` 兩個 key 都存在；`groupingBy` 則只會出現實際有資料的 key。
- 下游收集器可以任意巢狀：`counting`、`summingInt`、`averagingInt`、`mapping`、`maxBy`、`collectingAndThen`。
- 超過兩層就很難讀。改用 `record CityCategory(String city, String category)` 當複合鍵通常更清楚。

### 依值排序 `Map` 並保留順序

```java
Map<String, Integer> stock = Map.of("筆", 30, "書", 5, "尺", 12);
var top2 = stock.entrySet().stream()
        .sorted(Map.Entry.<String, Integer>comparingByValue().reversed())
        .limit(2)
        .collect(Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue,
                 (a, b) -> a, LinkedHashMap::new));    // 要保留排序就得指定 LinkedHashMap
// {筆=30, 尺=12}
```

## Stream Gatherers（Java 24）

過去 `Collectors` 只能自訂「終端操作」，若想做「有狀態的中間操作」（例如每 2 筆打包一批、滑動視窗計算移動平均、並發映射）非常棘手。**Java 24 正式引入 `Stream.gather(Gatherer)`** 徹底補齊這塊拼圖：

```java
// 固定大小分批
var fixed = Stream.of(1, 2, 3, 4, 5).gather(Gatherers.windowFixed(2)).toList();
// [[1, 2], [3, 4], [5]]

// 滑動視窗（適合移動平均、連續異常偵測）
var sliding = Stream.of(1, 2, 3, 4, 5).gather(Gatherers.windowSliding(3)).toList();
// [[1, 2, 3], [2, 3, 4], [3, 4, 5]]
```

內建 5 種實用 Gatherers：`windowFixed(n)`、`windowSliding(n)`、`fold(...)`、`scan(...)`（輸出每一步的中間累積結果）、`mapConcurrent(maxConcurrency, mapper)`（結合虛擬執行緒控制最大並發數）。

## Checked Exception 與 Execute Around

### Checked Exception 通用包裝器

```java
@FunctionalInterface
interface ThrowingFunction<T, R, E extends Exception> {
    R apply(T t) throws E;
}

static <T, R> Function<T, R> unchecked(ThrowingFunction<T, R, Exception> fn) {
    return t -> {
        try { return fn.apply(t); }
        catch (Exception e) { throw new RuntimeException(e); }
    };
}

// new URI(String) 會拋 checked 的 URISyntaxException，直接寫 .map(s -> new URI(s)) 無法編譯
var hosts = Stream.of("https://openjdk.org/jeps", "https://spring.io/projects")
        .map(unchecked(s -> new URI(s)))
        .map(URI::getHost)
        .toList(); // [openjdk.org, spring.io]
```

> 動手包裝前先查有沒有「不拋 checked exception」的新版多載，例如 `URI.create(s)`，或 Java 10 起的 `URLEncoder.encode(s, StandardCharsets.UTF_8)`（舊的 `encode(s, "UTF-8")` 才會拋 `UnsupportedEncodingException`）。

### 前後圍繞執行（Execute Around）

把「重複的初始化／加鎖／計時／資源清理」抽成共用方法，只把中間變動的業務邏輯以函式介面參數化：

```java
// 沿用上面定義的 ThrowingFunction：業務邏輯可以直接拋出 checked exception
static <R> R withTiming(String label, ThrowingFunction<String, R, Exception> action) throws Exception {
    long start = System.nanoTime();
    try {
        return action.apply(label);
    } finally {
        long elapsedUs = (System.nanoTime() - start) / 1_000;
        System.out.printf("[%s] took %d us%n", label, elapsedUs);
    }
}
```

## 平行串流

- **加速條件**：資料量大（通常數萬筆以上）或單筆純 CPU 計算極耗時 × 資料結構易於二分切割（`ArrayList`、陣列、`IntStream.range` 極佳；`LinkedList`、`Stream.iterate` 極差）× 操作無狀態無共享可變變數。
- **致命地雷**：`parallelStream` 預設共用全域 `ForkJoinPool.commonPool()`。**絕不可在平行串流內執行阻塞 I/O（HTTP / DB / 檔案）**，否則會拖垮同一 JVM 內所有共用池的任務（I/O 並發請改用 **Virtual Threads** 或專屬 `ExecutorService`）。
- **鐵律**：改用平行串流前，務必先用 **JMH（Java Microbenchmark Harness）** 實測前後效能差異。

## 用 `peek` 除錯

```java
int result = IntStream.rangeClosed(100, 105)
        .peek(n -> System.out.printf("原始 %d%n", n))
        .map(n -> n * 2)
        .filter(n -> n % 3 == 0)
        .peek(n -> System.out.printf("  通過 %d%n", n))   // 逐一元素走完整條管線，不是逐階段處理
        .sum();                                         // 204 + 210 = 414

long count = List.of(1, 2, 3).stream()
        .peek(n -> System.out.println("這行不會印"))      // count() 可直接由來源算出，管線被略過
        .count();
```

從輸出可以看出 Stream 是**一個元素走完整條管線，再處理下一個**：`原始 102` 之後立刻出現 `通過 204`。這就是短路操作能提早結束的原因。

> ⚠️ `peek` 只能用於除錯，**不可放業務邏輯**。如上例，`count()` 能直接從來源得知數量時，整條管線會被略過，`peek` 一次也不會執行（Java 9 起的行為，已在 JDK 25 實測）。
