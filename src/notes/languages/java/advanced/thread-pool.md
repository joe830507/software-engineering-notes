# 執行緒池

## 參數

```java
public ThreadPoolExecutor(
        int corePoolSize,                    // 核心執行緒數
        int maximumPoolSize,                 // 最大執行緒數
        long keepAliveTime,                  // 非核心執行緒閒置多久後回收
        TimeUnit unit,
        BlockingQueue<Runnable> workQueue,   // 任務佇列
        ThreadFactory threadFactory,         // 建立執行緒的方式（命名很重要）
        RejectedExecutionHandler handler)    // 拒絕策略
```

## 提交任務的流程

1. 執行緒數 < `corePoolSize`：**建立新執行緒**執行（即使有閒置的核心執行緒）。
2. 已達核心數：放進 **`workQueue`**。
3. 佇列滿了且執行緒數 < `maximumPoolSize`：**建立非核心執行緒**執行。
4. 佇列滿了且已達最大執行緒數：執行**拒絕策略**。

常被誤解：不是「核心執行緒滿了就增加到最大執行緒數」，而是**先排隊，佇列滿了才擴充**。所以用無界佇列時 `maximumPoolSize` 完全沒有作用。

沿用《億級流量 Java 高並發與網路編程實戰》的參數（核心 1、最大 2、佇列 3），連續提交 6 個都不會結束的任務：

```java
static ThreadPoolExecutor newOrderPool() {
    var seq = new AtomicInteger();
    return new ThreadPoolExecutor(
            1, 2,                                             // 核心 1、最大 2
            10, TimeUnit.SECONDS,
            new ArrayBlockingQueue<>(3),                      // 有界佇列，最多排 3 個
            r -> new Thread(r, "order-" + seq.incrementAndGet()),
            new ThreadPoolExecutor.AbortPolicy());            // 滿了就拋 RejectedExecutionException
}
```

實測結果：

| 提交 | 執行緒數 | 佇列長度 | 發生什麼事 |
| --- | :---: | :---: | --- |
| t1 | 1 | 0 | 建立核心執行緒 |
| t2～t4 | 1 | 1 → 3 | 核心忙碌，**先排隊**，不增加執行緒 |
| t5 | 2 | 3 | 佇列滿了，才建立臨時執行緒 |
| t6 | 2 | 3 | 全滿，拋出 `RejectedExecutionException` |

## 拒絕策略

| 策略 | 行為 |
| --- | --- |
| `AbortPolicy`（預設） | 拋 `RejectedExecutionException` |
| `CallerRunsPolicy` | 由提交任務的執行緒自己執行，形成自然的回壓（減慢提交速度） |
| `DiscardPolicy` | 默默丟棄 |
| `DiscardOldestPolicy` | 丟棄佇列中最舊的任務，再重新提交 |

後兩種會無聲遺失資料，除非任務真的可以丟，否則不要用。

## 為什麼不建議用 `Executors` 建立

- `newFixedThreadPool`、`newSingleThreadExecutor`：佇列是**無界**的 `LinkedBlockingQueue`，任務堆積會 OOM。
- `newCachedThreadPool`：最大執行緒數是 `Integer.MAX_VALUE`，任務多時建立大量執行緒，耗盡記憶體或 OS 資源。
- `newScheduledThreadPool`：同樣是無界佇列。

建議自己 new `ThreadPoolExecutor`，使用有界佇列並指定有意義的執行緒名稱：

```java
ThreadPoolExecutor pool = new ThreadPoolExecutor(
        8, 16,
        60, TimeUnit.SECONDS,
        new ArrayBlockingQueue<>(1000),                                       // 有界佇列
        new ThreadFactoryBuilder().setNameFormat("policy-batch-%d").build(),  // Guava；也可自己實作
        new ThreadPoolExecutor.CallerRunsPolicy());
```

## 大小怎麼設定

- **CPU 密集**：大約 CPU 核心數 + 1，多了只是增加上下文切換。
- **I/O 密集**：可以多很多。經驗公式：`執行緒數 = 核心數 × (1 + 等待時間 / 計算時間)`。例如每個任務 90% 時間在等 DB，8 核心大約 80 條。
- **真正的上限常常在下游**：開 100 條執行緒，但 DB 連線池只有 20 條，多出來的 80 條只是在等連線。

實務做法：從公式估一個起點，用壓力測試量測吞吐量和回應時間，同時監控佇列長度、活躍執行緒數、拒絕次數，再調整。參數最好可以從設定檔調整。

## `execute()` 與 `submit()`：例外跑到哪裡

- `execute(Runnable)`：沒有回傳值。任務拋出例外時，例外傳到執行緒的 `UncaughtExceptionHandler`，預設**印到 stderr，而且該工作執行緒會結束**，執行緒池會再補一條新的。
- `submit()`：回傳 `Future`。任務的例外會被**包在 Future 裡**，如果沒有人呼叫 `future.get()`，**例外就無聲無息地消失了**。這是「批次明明失敗了卻沒有任何日誌」的常見原因。

解法：在任務內部自己 try-catch 並記錄日誌；或確實呼叫 `get()`；或覆寫 `ThreadPoolExecutor.afterExecute`。

### Callable 與 Future 範例

```java
try (var service = Executors.newFixedThreadPool(4)) {     // Java 19+：ExecutorService 可用 try-with-resources
    Future<Integer> f = service.submit(() -> IntStream.rangeClosed(1, 100).sum());
    int sum = f.get(1, TimeUnit.SECONDS);                 // 5050；一定要給逾時

    List<Callable<String>> mirrors = List.of(() -> slow("東京", 300), () -> slow("台北", 20));
    String fastest = service.invokeAny(mirrors);          // "台北"：任一成功即回傳，並取消其餘
    List<Future<String>> all = service.invokeAll(mirrors); // 全部結束才回傳，順序與輸入相同

    Future<Object> bad = service.submit(() -> { throw new IllegalStateException("庫存不足"); });
    try { bad.get(); }
    catch (ExecutionException e) { System.out.println(e.getCause()); } // 真正的例外在 getCause()
}
```

## 優雅關閉

```java
static void shutdownGracefully(ExecutorService pool) {
    pool.shutdown();                                          // 不收新任務，已排隊的繼續做完
    try {
        if (!pool.awaitTermination(5, TimeUnit.SECONDS)) {
            List<Runnable> dropped = pool.shutdownNow();      // 中斷執行中的任務，取回沒做的
            System.err.println("放棄 " + dropped.size() + " 個任務");
        }
    } catch (InterruptedException e) {
        pool.shutdownNow();
        Thread.currentThread().interrupt();
    }
}
```

`shutdownNow()` 只是對執行緒發出**中斷請求**，並不會強制停止。任務若不檢查中斷狀態、也沒有呼叫會回應中斷的方法，就停不下來。

## 排程任務

```java
var runs = new AtomicInteger();
ScheduledExecutorService scheduler = Executors.newSingleThreadScheduledExecutor();
ScheduledFuture<?> job = scheduler.scheduleWithFixedDelay(() -> {
    if (runs.incrementAndGet() == 3) throw new IllegalStateException("第 3 次失敗");
}, 0, 20, TimeUnit.MILLISECONDS);
```

- `scheduleWithFixedDelay`：上一次**結束後**再等固定時間。
- `scheduleAtFixedRate`：依固定週期開始；上一次超時則結束後立刻補跑，但不會同時執行兩次。

> ⚠️ 《Java SE 14 技術手冊》提到「上次排定的工作拋出例外，不會影響下次排程」，這與實際行為相反。上例實測在第 3 次拋出例外後，**後續排程全部取消**，而且沒有任何日誌。JDK 文件也載明：任一次執行拋出例外，後續執行就會被抑制。所以排程任務的最外層一定要 `try/catch` 並記錄。

## ForkJoinPool

為「分治」任務設計：大任務遞迴切成小任務（fork），最後合併結果（join）。每個工作執行緒有**自己的雙端佇列**，自己從頭部取任務；閒下來的執行緒會從其他執行緒佇列的**尾部偷任務**（work stealing），減少競爭、讓負載平均。

平行 Stream、`CompletableFuture` 預設的非同步執行、虛擬執行緒的 carrier thread 都用到它。

```java
static final class SumTask extends RecursiveTask<Long> {
    private static final int THRESHOLD = 10_000;              // 小到一定程度就直接算，避免拆分成本大於收益
    private final int[] data; private final int from, to;
    SumTask(int[] data, int from, int to) { this.data = data; this.from = from; this.to = to; }

    @Override
    protected Long compute() {
        if (to - from <= THRESHOLD) {
            long sum = 0;
            for (int i = from; i < to; i++) sum += data[i];
            return sum;
        }
        int mid = (from + to) >>> 1;
        var left = new SumTask(data, from, mid);
        var right = new SumTask(data, mid, to);
        left.fork();                                          // 左半丟進佇列，讓閒置執行緒竊取
        return right.compute() + left.join();                 // 右半自己算，最後才 join
    }
}
```

使用方式：`new ForkJoinPool().invoke(new SumTask(data, 0, data.length))`。只適合**純 CPU 計算**，會阻塞的 I/O 請用虛擬執行緒。多數情況寫 `Arrays.stream(data).parallel().sum()` 就足夠。

## 該選哪一個

| 需求 | 首選 |
| --- | --- |
| 大量阻塞 I/O（HTTP、資料庫） | `Executors.newVirtualThreadPerTaskExecutor()` + `Semaphore` 限流 |
| CPU 密集、數量固定的背景工作 | 自訂 `ThreadPoolExecutor`（有界佇列） |
| 多個非同步結果要組合、有逾時備援 | `CompletableFuture` + 自訂執行器 |
| 可遞迴拆分的大型計算 | `ForkJoinPool` / 平行串流 |
| 跨執行緒傳遞工作並控制速度 | `ArrayBlockingQueue` |
