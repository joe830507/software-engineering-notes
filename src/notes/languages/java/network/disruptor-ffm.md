# Disruptor 與原生互操作

> Disruptor 部分整理自《億級流量 Java 高並發與網路編程實戰》。

## Disruptor 核心原理

LMAX Disruptor 是為低延遲交易系統設計的執行緒間訊息框架（實際吞吐量取決於硬體、等待策略與事件大小，請自行壓測），核心設計打破傳統阻塞佇列（`ArrayBlockingQueue` 鎖競爭嚴重）的三個效能瓶頸：
1. **環形陣列 `RingBuffer` + 預先分配事件物件**：啟動時就建好所有 `Event` 槽位並重複覆寫，**幾乎零 GC 壓力**；大小強制為 2 的次方，定位槽位用 `sequence & (bufferSize - 1)` 取代昂貴取模運算。
2. **消除 CPU 快取偽共享（False Sharing）**：不同執行緒讀寫相鄰記憶體位址（同一個 64-byte Cache Line）會導致 CPU 快取頻繁失效；Disruptor 透過在 `Sequence` 前後填充無用 `long` 欄位（或使用 `@Contended`），讓獨立指標獨佔快取行。
3. **序號 + `SequenceBarrier` 協調**：多生產者以 CAS 申請序號，**單生產者（`ProducerType.SINGLE`）連 CAS 都不需要**；再以序號屏障無鎖協調複雜消費者依賴圖（如鑽石形依賴：C1、C2 並行處理完才交給 C3），並可依延遲/CPU 預算選擇 `BusySpinWaitStrategy` / `YieldingWaitStrategy` / `BlockingWaitStrategy`。

## Disruptor 範例：鑽石形依賴

> 依《億級流量 Java 高並發與網路編程實戰》第 9 章整理並改用 4.0 版 API，已以 Disruptor 4.0.0 實測：發布 5,000 筆事件，`business` 處理每一筆時，`journal` 與 `replicate` 都已完成該筆。

需求：每筆訂單事件要同時「寫日誌」與「複製到備援」，**兩者都完成後**才執行業務邏輯。

```java
static final class OrderEvent {                       // 可變、會被重複使用的槽位
    long orderId;
    int quantity;
}

var disruptor = new Disruptor<>(
        OrderEvent::new,                              // 啟動時一次建好所有槽位
        1024,                                         // 必須是 2 的次方
        DaemonThreadFactory.INSTANCE,
        ProducerType.SINGLE,                          // 確定只有一條執行緒發布時才能用 SINGLE
        new BlockingWaitStrategy());

EventHandler<OrderEvent> journal   = (e, seq, endOfBatch) -> writeJournal(e);
EventHandler<OrderEvent> replicate = (e, seq, endOfBatch) -> sendToReplica(e);
EventHandler<OrderEvent> business  = (e, seq, endOfBatch) -> process(e);

disruptor.handleEventsWith(journal, replicate)        // 兩者並行
         .then(business);                             // 都處理完該序號才輪到它
disruptor.start();

// 發布：只覆寫欄位，不建立新物件
disruptor.getRingBuffer().publishEvent(
        (event, seq, id, qty) -> { event.orderId = id; event.quantity = qty; }, 1001L, 3);
```

| 等待策略 | 延遲 | CPU 消耗 | 適用 |
| --- | --- | --- | --- |
| `BlockingWaitStrategy` | 較高 | 低 | 預設，一般後端服務 |
| `SleepingWaitStrategy` | 中 | 低 | 非同步日誌 |
| `YieldingWaitStrategy` | 低 | 高 | 消費者執行緒數少於 CPU 核心數 |
| `BusySpinWaitStrategy` | 最低 | 占滿整顆核心 | 綁定核心的超低延遲系統 |

- 事件物件會被重複使用，**不可把它的參考保存到別處**，需要時複製欄位值。
- 書中的 `WorkerPool` / `WorkHandler`（多個消費者分攤事件）已在 Disruptor 4.0 移除（實測類別已不存在），請改用多個 `EventHandler` 依 `sequence % N` 分工。
- 多數服務用 `ArrayBlockingQueue` 就足夠。確定佇列本身是瓶頸時，才值得引入 Disruptor。最常見的間接使用者是 **Log4j 2 的非同步 Logger**。

## Foreign Function & Memory API

過去 Java 要呼叫 C/C++/Rust 原生函式庫或操作堆外記憶體，只能使用繁瑣且易讓 JVM 崩潰的 **JNI**，或依賴非標準的 `sun.misc.Unsafe`。
**FFM API（Project Panama）** 提供純 Java、記憶體安全、可自動釋放的生命週期模型：
- **`Arena`**：管理堆外記憶體區域的生命週期（搭配 `try (Arena arena = Arena.ofConfined())` 確保離開作用域立刻釋放，杜絕 Use-After-Free 與記憶體洩漏）。
- **`MemorySegment`**：安全、帶邊界檢查的連續記憶體抽象。
- **`Linker` / `SymbolLookup`**：直接以 `MethodHandle` 呼叫系統或第三方 C 共享函式庫，效能媲美甚至超越 JNI。
