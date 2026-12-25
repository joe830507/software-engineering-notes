# 集合框架


## 整體架構

```
Collection
├── List      有序、可重複：ArrayList、LinkedList
├── Set       不可重複：HashSet、LinkedHashSet、TreeSet
└── Queue     佇列：ArrayDeque、PriorityQueue、LinkedList

Map（不屬於 Collection）
├── HashMap、LinkedHashMap
├── TreeMap
└── Hashtable（舊）
```

| 類別 | 底層資料結構 | 查詢 | 插入/刪除 | 排序/順序 | 執行緒安全 | 關鍵內部機制 |
| --- | --- | --- | --- | --- | --- | --- |
| `ArrayList` | 動態陣列 | 索引 O(1) | 尾端均攤 O(1)、中間 O(n) | 插入順序 | 否 | 預設擴容 1.5 倍；已知大小建議指定初始容量 |
| `ArrayDeque` | 環形陣列 | 首尾 O(1) | 首尾 O(1) | 雙端佇列 | 否 | 全面取代 `Stack` 與多數 `LinkedList` |
| `HashMap` | 陣列 + 鏈結串列 + 紅黑樹 | 平均 O(1) | 平均 O(1) | 無序 | 否 | 負載因子 0.75；桶長度 ≥ 8 且表容量 ≥ 64 時轉紅黑樹防碰撞退化 |
| `LinkedHashMap` | HashMap + 雙向鏈結串列 | 平均 O(1) | 平均 O(1) | 插入或存取順序 | 否 | `accessOrder=true` 可實作 LRU 快取（見[集合進階](#/languages/java/advanced/collections-advanced)） |
| `TreeMap` | 紅黑樹 | O(log n) | O(log n) | 鍵自然排序 / `Comparator` | 否 | 支援範圍查詢（`subMap`/`ceilingKey`） |
| `HashSet` / `TreeSet` | 內部委派給 `HashMap` / `TreeMap` | 同對應 Map | 同對應 Map | 不重複 | 否 | 元素必須正確實作 `equals`/`hashCode` 或 `Comparable` |

## ArrayList 與 LinkedList

| | ArrayList | LinkedList |
| --- | --- | --- |
| 底層 | 動態陣列 | 雙向鏈結串列 |
| 隨機存取 `get(i)` | O(1) | O(n) |
| 尾端新增 | 攤銷 O(1) | O(1) |
| 中間插入 / 刪除 | O(n)（搬移元素） | 找位置 O(n)，修改指標 O(1) |
| 記憶體 | 連續、緊湊 | 每個節點多兩個指標 |

實務上幾乎都用 `ArrayList`。需要佇列或堆疊時用 `ArrayDeque`。

常見 OpenJDK 實作中，`ArrayList` 的無參建構子一開始使用空陣列，第一次 `add` 才配置容量 10；容量不夠時通常擴成約 **1.5 倍**，也會考慮本次需要的最小容量。這些是實作細節，不是 API 保證。預知大小時用 `new ArrayList<>(n)` 避免多次擴容。

## HashMap 概要（Java 8）

底層是**陣列 + 鏈結串列 + 紅黑樹**。

- 用 key 的 hash 算出陣列位置：`index = (n - 1) & hash`，所以容量一定是 2 的次方。
- hash 碰撞時接在該位置的鏈結串列後面。
- 一個位置節點數達 8 且陣列長度至少 64 時，鏈結串列轉紅黑樹，最差查詢從 O(n) 變 O(log n)。
- 元素數量超過「容量 × 負載因子」就擴容成兩倍。

| 參數 | 預設值 |
| --- | --- |
| 初始容量 | 16（第一次 put 才配置陣列） |
| 負載因子 | 0.75 |
| 樹化門檻 | 8 |
| 退化門檻 | 6 |
| 樹化的最小陣列長度 | 64（不到 64 時優先擴容） |

- 允許一個 null key 和多個 null value。
- **不是執行緒安全的**。Java 7 擴容用頭插法，多執行緒下可能形成環；Java 8 改成尾插法，但多執行緒同時 put 仍會遺失資料。

| | HashMap | Hashtable | ConcurrentHashMap |
| --- | --- | --- | --- |
| 執行緒安全 | 否 | 是（整張表一把鎖） | 是（細粒度鎖） |
| null key / value | 允許 | 不允許 | 不允許 |
| 狀態 | 常用 | 過時 | 並行情境首選 |

`ConcurrentHashMap` 的原理見「進階 → 集合進階」。

## Set

- **HashSet**：底層是 `HashMap`，元素當 key。無序。
- **LinkedHashSet**：底層是 `LinkedHashMap`，保留插入順序。
- **TreeSet**：底層是 `TreeMap`（紅黑樹），依自然順序或 `Comparator` 排序，操作 O(log n)。**判斷重複看 `compareTo` 是否為 0，不是看 `equals`**。

## Comparable 與 Comparator

- `Comparable`：類別自己實作 `compareTo`，定義「自然順序」，只能有一種。
- `Comparator`：外部的比較器，可以定義多種排序方式。

```java
policies.sort(Comparator.comparing(Policy::getIssueDate)
        .thenComparing(Policy::getPremium, Comparator.reverseOrder())
        .thenComparing(Policy::getPolicyNo, Comparator.nullsLast(Comparator.naturalOrder())));
```

自然順序的 `compareTo` 可以直接委派給 `Comparator`：

```java
record Version(int major, int minor) implements Comparable<Version> {
    private static final Comparator<Version> ORDER =
            comparingInt(Version::major).thenComparingInt(Version::minor);
    @Override public int compareTo(Version other) { return ORDER.compare(this, other); }
}
```

以下改寫自《現代 Java：輕鬆解決 Java 8 與 9 的難題》的高爾夫排行榜案例，`Golfer` 是 `record Golfer(String first, String last, int score)`：

```java
var golfers = List.of(
        new Golfer("Jack", "Nicklaus", 68), new Golfer("Tiger", "Woods", 70),
        new Golfer("Tom", "Watson", 70),    new Golfer("Ty", "Webb", 68),
        new Golfer("Bubba", "Watson", 70));

var ranking = golfers.stream()
        .sorted(comparingInt(Golfer::score)            // 先比桿數
                .thenComparing(Golfer::last)           // 再比姓
                .thenComparing(Golfer::first))         // 最後比名
        .map(Golfer::first)
        .toList();                                     // [Jack, Ty, Bubba, Tom, Tiger]

var words = Arrays.asList("B", null, "A", "C");
words.sort(nullsFirst(reverseOrder()));                // [null, C, B, A]
```

不要用 `return a - b;` 寫比較，數值很大或有負數時會溢位，要用 `Integer.compare(a, b)`。例如 `Integer.MIN_VALUE - 1` 會變成正數，誤判 `MIN_VALUE` 比 1 大。

`compareTo` 應與 `equals` 一致。`BigDecimal` 是著名的例外：`2.0` 與 `2.00` 的 `compareTo` 為 0，但 `equals` 為 `false`，所以放進 `TreeSet` 只剩一個，放進 `HashSet` 卻有兩個。

## `Iterable`：支援 for-each

增強型 `for` 是語法糖，編譯後就是呼叫 `iterator()`、`hasNext()`、`next()`。只要實作 `Iterable` 就能使用：

```java
record IntRange(int from, int to) implements Iterable<Integer> {
    @Override
    public Iterator<Integer> iterator() {
        return new Iterator<>() {
            private int next = from;                       // 狀態放在 Iterator，不放在 Iterable
            @Override public boolean hasNext() { return next < to; }
            @Override public Integer next() {
                if (!hasNext()) throw new NoSuchElementException();
                return next++;
            }
        };
    }
}
```

```java
int total = 0;
for (int n : new IntRange(1, 5)) total += n;           // 10；for-each 會呼叫 iterator()
```

走訪狀態一定要放在 `Iterator` 物件裡。如果放在 `Iterable` 本身，兩個巢狀迴圈同時走訪同一個物件就會互相干擾。

## fail-fast 與走訪時刪除

`ArrayList`、`HashMap` 有 `modCount` 記錄結構修改次數，迭代器每次 `next()` 檢查是否被改過，被改過就拋 `ConcurrentModificationException`。單執行緒也會發生。這是盡力而為的偵錯機制，不能當作並行保護。

```java
List<Integer> list = new ArrayList<>(List.of(1, 2, 3, 4));

// 錯：ConcurrentModificationException
for (Integer x : list) {
    if (x % 2 == 0) list.remove(x);
}

// 對 1：用迭代器的 remove
Iterator<Integer> it = list.iterator();
while (it.hasNext()) {
    if (it.next() % 2 == 0) it.remove();
}

// 對 2：removeIf
list.removeIf(x -> x % 2 == 0);
```

## `Arrays.asList` 與 `List.of`

```java
// Arrays.asList：固定大小，背後就是原本的陣列
String[] arr = {"a", "b"};
List<String> l1 = Arrays.asList(arr);
l1.set(0, "x");      // 可以，而且 arr[0] 也變成 "x"
l1.add("c");         // UnsupportedOperationException

int[] nums = {1, 2, 3};
Arrays.asList(nums).size();   // 1：得到的是 List<int[]>

// List.of（Java 9）：完全不可修改，且不接受 null
List<String> l2 = List.of("a", "b");
l2.set(0, "x");      // UnsupportedOperationException
List.of("a", null);  // NullPointerException

// 需要可修改的 List
List<String> l3 = new ArrayList<>(Arrays.asList(arr));
```

`Collections.unmodifiableList(list)` 是**視圖**，原本的 list 被修改時視圖也會跟著變；`List.copyOf(list)`（Java 10）則提供不可修改的清單快照，原清單後續新增、刪除或替換元素不會影響它。

注意：這不是深複製，元素本身仍可能是兩份清單共用的可變物件。若來源已是合適的不可修改清單，`copyOf` 也可能直接沿用來源。

```java
var item = new StringBuilder("a");
var original = new ArrayList<>(List.of(item));
var snapshot = List.copyOf(original);
original.clear();       // snapshot 仍有一個元素
item.append("b");      // snapshot.get(0).toString() 變成 "ab"
```

## `Map` 的現代操作

取代繁瑣的 `if (!map.containsKey(k))`：

- `map.computeIfAbsent(key, k -> new ArrayList<>()).add(val);`（分組歸類神器）
- `map.merge(word, 1, Integer::sum);`（計數統計神器）
- `map.getOrDefault(key, defaultVal)`、`map.putIfAbsent(k, v)`、`map.replaceAll((k, v) -> ...)`

## Sequenced Collections（Java 21）

**Java 21 新增 `SequencedCollection`、`SequencedSet`、`SequencedMap`**：為所有有明確順序的集合統一提供 `getFirst()`、`getLast()`、`addFirst()`、`addLast()`、`removeFirst()`、`removeLast()` 與零拷貝反序視圖 `reversed()`。

## 舊版類別替代對照

| 舊版 API（避免使用） | 現代標準替代品 | 原因 |
| --- | --- | --- |
| `Vector` / `Stack` | `ArrayList` / `ArrayDeque` | 舊版粗粒度方法同步效能差且設計老舊 |
| `Hashtable` | `HashMap` / `ConcurrentHashMap` | `Hashtable` 全表鎖死、吞吐量極低 |
| `StringBuffer` | `StringBuilder` | 區域字串串接幾乎無需執行緒同步 |
| `Date` / `Calendar` / `SimpleDateFormat` | `java.time.*`（`Instant`/`LocalDate`/`DateTimeFormatter`） | 舊版可變、月份從 0 起算、`SimpleDateFormat` 非執行緒安全 |
| `Timer` / `TimerTask` | `ScheduledExecutorService` | `Timer` 單執行緒，一個任務拋未捕獲例外會殺死整個計時器 |
| `java.io.File` | `java.nio.file.Path` & `Files` | NIO.2 支援符號連結、屬性、例外語意清楚、支援 Stream |
| `HttpURLConnection` | `java.net.http.HttpClient`（Java 11+） | 支援 HTTP/2、非同步 `CompletableFuture`、Java 26 支援 HTTP/3 |
