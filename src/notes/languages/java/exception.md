# 例外處理


## 例外體系

```
Throwable
├── Error                      嚴重錯誤，程式通常無法處理
│   ├── OutOfMemoryError
│   └── StackOverflowError
└── Exception
    ├── RuntimeException       unchecked：不強制處理
    │   ├── NullPointerException
    │   ├── IllegalArgumentException
    │   ├── IllegalStateException
    │   ├── IndexOutOfBoundsException
    │   ├── ClassCastException
    │   └── ArithmeticException
    └── 其他 Exception           checked：編譯器強制 catch 或 throws
        ├── IOException
        └── SQLException
```

- **Checked**：代表「呼叫端可以合理處理」的情況，例如檔案不存在。
- **Unchecked**：通常代表程式錯誤，例如 null、參數錯誤。
- 決策準則：呼叫端**有能力且應該主動恢復**（逾時可重試、設定檔不存在可套用預設值）才用 checked；程式邏輯錯誤、無效參數、當下無法恢復的故障用 unchecked。
- Spring 把 `SQLException` 轉成 unchecked 的 `DataAccessException`，因為大部分情況呼叫端無法處理，強制 catch 只會產生一堆空的 catch。

## `final`、`finally`、`finalize`

- `final`：修飾類別不能被繼承、方法不能被覆寫、變數只能賦值一次。
- `finally`：`try` 後一定會執行的區塊，用來釋放資源。例外：`System.exit()`、JVM 當掉、執行緒被殺。
- `finalize`：GC 前可能被呼叫，時間不確定、拖慢 GC，Java 9 起 deprecated。釋放資源要用 try-with-resources 或 `Cleaner`。

## 最佳實踐

1. **不要吞掉例外**：`catch (Exception e) {}` 是最常見的壞習慣。
2. **包裝時保留原因**：`throw new BizException("出單失敗", e);`，不要只傳 `e.getMessage()`。
3. **不要用例外控制流程**：建立堆疊的成本高。
4. **catch 具體的例外**，不要一律 catch `Exception`。
5. **記錄日誌和往外拋擇一**：每一層都 log 同一個例外，日誌會重複好幾份。
6. **`InterruptedException` 不能吞**：要呼叫 `Thread.currentThread().interrupt()` 恢復中斷狀態，或往外拋。
7. **資源用 try-with-resources**。

## `finally` 裡的 `return`

```java
int test() {
    int x = 1;
    try {
        return x;      // 回傳值 1 先被暫存起來
    } finally {
        x = 2;         // 不影響已暫存的回傳值
    }
}   // 回傳 1

int test2() {
    try {
        throw new RuntimeException("boom");
    } finally {
        return 2;      // 蓋掉 try 的結果，連例外都被吞掉
    }
}   // 回傳 2，例外消失
```

不要在 `finally` 裡寫 `return`，也不要拋例外。

## try-with-resources

實作 `AutoCloseable` 的資源宣告在 `try (...)` 中，結束時會**依宣告的相反順序**自動呼叫 `close()`。

```java
try (Connection conn = ds.getConnection();
     PreparedStatement ps = conn.prepareStatement(sql)) {
    // ...
}   // 先關 ps，再關 conn
```

如果 `try` 區塊拋出例外 A，`close()` 又拋出例外 B，最後拋出的是 **A**，B 被附加在 A 上，用 `A.getSuppressed()` 取得。舊式寫法在 `finally` 裡 close，B 會蓋掉 A，真正的原因就不見了。

## 反樣式與替代方案

《高生產力軟體開發實務》歸納的四種反樣式：
1. **吞掉例外**：空的 `catch (Exception e) {}` 讓系統靜默損壞。
2. **過度漠視**：到處 `catch (Exception e)` 把不同性質的錯誤混為一談。
3. **過度具體**：為每一個表單欄位都定義一個 Checked Exception，導致方法簽章冗長難以維護。
4. **用例外當正常流程控制**：建立例外需要擷取堆疊追蹤，效能開銷大且語意混亂。

### 通知樣式（Notification）

適合表單或批次輸入驗證：一次收集所有錯誤，而不是遇到第一個就拋例外。

```java
static class Notification {
    private final List<String> errors = new ArrayList<>();
    void addError(String msg) { errors.add(msg); }
    boolean hasErrors() { return !errors.isEmpty(); }
    List<String> getErrors() { return List.copyOf(errors); }
}

static Notification validateOrder(String sku, int qty) {
    var note = new Notification();
    if (sku == null || sku.isBlank()) note.addError("SKU 不可為空");
    if (qty <= 0) note.addError("數量必須大於 0");
    return note;
}
```

### `Result<T>`

讓預期內的領域錯誤成為**型別系統的一部分**，強迫呼叫端用窮盡 `switch` 處理成功與失敗：

```java
sealed interface Result<T> permits Result.Ok, Result.Err {
    record Ok<T>(T value) implements Result<T> {}
    record Err<T>(String error) implements Result<T> {}

    default <R> Result<R> map(Function<T, R> fn) {
        return switch (this) {
            case Ok(T v) -> new Ok<>(fn.apply(v));
            case Err(String e) -> new Err<>(e);
        };
    }
}

static Result<Integer> parsePort(String raw) {
    try {
        int p = Integer.parseInt(raw);
        return (p >= 1 && p <= 65535) ? new Result.Ok<>(p) : new Result.Err<>("Port out of range: " + p);
    } catch (NumberFormatException e) {
        return new Result.Err<>("Invalid number: " + raw);
    }
}
```

## 堆疊與 `assert`

### `StackWalker`（Java 9）

`StackWalker` 採惰性走訪堆疊幀（Stack Frame），只截取你需要的深度，效能遠勝一次建構整串陣列：

```java
String topFrame = StackWalker.getInstance()
        .walk(frames -> frames.findFirst().map(StackWalker.StackFrame::getMethodName).orElse("?"));
```

### `assert`

`assert` 預設**不執行**，要加 `java -ea` 才會生效。所以它只能用來驗證內部假設，不能用來檢查外部輸入，也不能把有副作用的程式寫在裡面：

```java
static int withdraw(int balance, int money) {
    if (money <= 0) throw new IllegalArgumentException("金額必須大於 0"); // 外部輸入：永遠用例外檢查
    if (money > balance) throw new IllegalStateException("餘額不足");
    int rest = balance - money;
    assert rest >= 0 : "餘額不可能為負：" + rest;                      // 內部假設：只在 -ea 時檢查
    return rest;
}
```

適合使用的位置：方法結束前的後置條件、迴圈不變條件、「絕不會走到」的分支。測試環境務必開啟（Maven Surefire 預設就會加 `-ea`）。
