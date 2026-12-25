# 物件導向


## 類別與物件


### 存取修飾子

| 修飾子 | 同類別 | 同套件 | 子類別（不同套件） | 其他 |
| --- | --- | --- | --- | --- |
| `private` | ✓ | | | |
| （預設，package-private） | ✓ | ✓ | | |
| `protected` | ✓ | ✓ | ✓ | |
| `public` | ✓ | ✓ | ✓ | ✓ |

### `static`

- **靜態變數**：屬於類別，所有實例共用一份。
- **靜態方法**：不需要實例就能呼叫，不能直接存取實例成員，也不能用 `this`。
- **靜態區塊**：類別初始化時執行一次。
- **靜態內部類別**：不持有外部類別實例的參考。
- **靜態匯入**：`import static java.lang.Math.max;`

靜態方法**不能被覆寫**。子類別寫同名靜態方法叫「隱藏」，呼叫哪一個取決於**宣告型別**，沒有多型。

### 初始化順序

父類別靜態 → 子類別靜態 → 父類別實例區塊與建構子 → 子類別實例區塊與建構子。靜態欄位與靜態區塊、實例欄位與實例區塊，各自依宣告順序執行。靜態的部分只在類別第一次初始化時執行一次。

```java
class Parent {
    static { System.out.println("1. Parent static"); }
    { System.out.println("3. Parent instance block"); }
    Parent() { System.out.println("4. Parent constructor"); }
}
class Child extends Parent {
    static { System.out.println("2. Child static"); }
    { System.out.println("5. Child instance block"); }
    Child() { System.out.println("6. Child constructor"); }
}
new Child();  // 依 1 → 6 的順序印出
```

陷阱：父類別建構子呼叫了被子類別覆寫的方法，這時子類別的欄位還沒初始化，會讀到預設值。

### `this` 與 `super`

- `this`：目前物件；`this(...)` 呼叫同類別的另一個建構子。
- `super`：父類別；`super(...)` 呼叫父類別建構子。
- `this(...)` 和 `super(...)` 都必須是建構子的**第一行**，而且不能同時出現。Java 25 放寬了「第一行」的限制，見下一節。

### 彈性建構子（Java 25）

JEP 513 允許在 `super(...)` 或 `this(...)` 之前寫敘述，只要不讀取、不呼叫尚未初始化的 `this`。典型用途是先驗證參數：

```java
static class PositiveAccount {
    private final BigDecimal balance;
    PositiveAccount(BigDecimal balance) { this.balance = balance; }
}

static class SavingsAccount extends PositiveAccount {
    private final String owner;

    SavingsAccount(String owner, BigDecimal initial) {
        // ✅ Java 25：在 super() 之前直接完成前置驗證（Fail-Fast），避免無謂初始化父類
        if (owner == null || owner.isBlank()) {
            throw new IllegalArgumentException("戶名不可為空");
        }
        if (initial.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("初始餘額不可為負");
        }
        this.owner = owner.trim(); // ✅ 也可以在 super() 之前先指派本類別的欄位
        super(initial);
    }
}
```

「先指派欄位、再呼叫 `super()`」也能化解初始化順序的陷阱：即使父類別建構子呼叫了被覆寫的方法，子類別的 `owner` 也已經有值。

### 可變參數（Varargs）

```java
static int sum(int... numbers) {               // 編譯後就是 int[]，必須是最後一個參數
    int total = 0;
    for (int n : numbers) total += n;
    return total;
}

@SafeVarargs                                   // 保證不會把泛型陣列外洩或寫入錯誤型別
static <T> List<T> listOf(T... items) {
    return new ArrayList<>(Arrays.asList(items));
}
```

- 一個方法最多一個可變參數，而且必須放在最後；沒傳引數時得到的是**空陣列**，不是 `null`。
- 每次呼叫都會配置一個陣列。日誌、熱點路徑常另外提供 1～3 個參數的多載來避免，`List.of(...)` 就是這樣設計的。
- 泛型可變參數會產生「heap pollution」警告。只有在方法**不會寫入該陣列、也不把陣列傳出去**時，才能加 `@SafeVarargs`。

### `hashCode()` 與 `equals()`

規則：`equals` 相等的兩個物件，`hashCode` 一定要相等；`hashCode` 相等不代表 `equals` 相等。只覆寫 `equals` 不覆寫 `hashCode`，物件放進 `HashMap`、`HashSet` 會出錯：內容相同的兩個物件被分到不同 bucket，`contains` 找不到、`Set` 會有重複。

```java
public final class PolicyKey {
    private final String policyNo;
    private final int endorseSeq;

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof PolicyKey other)) return false;   // Java 16 pattern matching
        return endorseSeq == other.endorseSeq && Objects.equals(policyNo, other.policyNo);
    }

    @Override
    public int hashCode() {
        return Objects.hash(policyNo, endorseSeq);
    }
}
```

`equals` 的契約：自反性、對稱性、遞移性、一致性、對 null 回傳 false。

陷阱：放進 `HashSet` 之後又修改了參與 `hashCode` 的欄位，這個物件就再也找不到、也移除不掉。所以當 key 的物件最好是不可變的。

### 淺複製與深複製

- **淺複製**：只複製物件本身，內部參考型別欄位仍指向同一個物件。`Object.clone()` 預設是淺複製。
- **深複製**：連內部參考的物件也一起複製。

實務上推薦**複製建構子或靜態工廠方法**。`Cloneable` 的設計有缺陷：介面沒有 `clone` 方法、`clone` 是 protected、會拋 checked exception。

### 不可變類別

1. 類別宣告為 `final`。
2. 所有欄位 `private final`。
3. 不提供 setter。
4. 建構子傳入可變物件時做**防禦性複製**。
5. getter 回傳可變物件時也回傳複本，或不可修改的視圖。

```java
public final class Policy {
    private final String policyNo;
    private final List<String> insureds;

    public Policy(String policyNo, List<String> insureds) {
        this.policyNo = policyNo;
        this.insureds = List.copyOf(insureds);   // 防禦性複製，結果本身不可修改
    }

    public String policyNo() { return policyNo; }
    public List<String> insureds() { return insureds; }
}
```

好處：天生執行緒安全、可以安全地當 `HashMap` 的 key、可以快取與共用。`String`、`Integer`、`BigDecimal`、`LocalDate` 都是不可變類別。

### `record`（Java 16）

```java
public record Point(int x, int y) {}
```

自動產生：private final 欄位、建構子、同名存取方法（`x()`）、`equals`、`hashCode`、`toString`。`record` 的欄位如果是可變集合，仍要在 compact constructor 裡自己複製。



## 繼承、多型與介面


### 物件導向三大特性

- **封裝**：把資料和操作資料的方法放在一起，用存取修飾子隱藏內部細節，只公開必要的介面。
- **繼承**：子類別重用父類別並擴充。Java 只支援類別的**單一繼承**，但可以實作多個介面。
- **多型**：同一個方法呼叫，依實際物件型別執行不同實作。條件是有繼承或實作、子類別覆寫方法、用父類別型別的參考指向子類別物件。

### 多載（Overload）與覆寫（Override）

| | 多載 Overload | 覆寫 Override |
| --- | --- | --- |
| 位置 | 同一個類別（或子類別） | 子類別覆寫父類別 |
| 方法名稱 | 相同 | 相同 |
| 參數列 | **必須不同** | 必須相同 |
| 回傳型別 | 無限制 | 相同或其子型別 |
| 存取權限 | 無限制 | 不能更嚴格 |
| 例外 | 無限制 | 不能拋出更廣的 checked exception |
| 決定時機 | 編譯時期（靜態綁定） | 執行時期（動態綁定） |

只有回傳型別不同不構成多載。`private`、`static`、`final` 方法不能被覆寫。

### 抽象類別與介面

| | 抽象類別 | 介面 |
| --- | --- | --- |
| 繼承數量 | 只能繼承一個 | 可以實作多個 |
| 建構子 | 有 | 沒有 |
| 成員變數 | 任何變數 | 只有 `public static final` 常數 |
| 方法 | 抽象與具體方法都可以 | 抽象方法；Java 8 起有 `default`、`static`；Java 9 起有 `private` |
| 設計意義 | 「是一種」（is-a），共用狀態與部分實作 | 「能做什麼」（can-do），定義能力或契約 |

選擇原則：要定義契約、需要多重實作時用介面；有共用狀態或骨架流程時用抽象類別。

#### `default` 方法衝突規則

當一個類別同時實作兩個擁有相同簽章 `default` 方法的介面時，編譯器依以下優先序決定：
1. **類別優先**：類別本身或父類別定義的方法，永遠勝過介面的 `default` 方法。
2. **子介面優先**：若介面 B 繼承自介面 A，則更具體的子介面 B 勝出。
3. **無法判定則編譯失敗**：若兩介面無繼承關係，類別**必須**覆寫該方法，並可用 `介面名.super.方法名()` 明確指定委派：

```java
interface GreeterA { default String greet() { return "A"; } }
interface GreeterB { default String greet() { return "B"; } }

static class CombinedGreeter implements GreeterA, GreeterB {
    @Override
    public String greet() {
        return GreeterA.super.greet() + "+" + GreeterB.super.greet(); // "A+B"
    }
}
```

### 內部類別

| 種類 | 說明 | 注意 |
| --- | --- | --- |
| 成員內部類別 | 定義在類別內，非 static | **隱含持有外部類別實例的參考** |
| 靜態巢狀類別 | `static class` | 不持有外部參考，最常用（例如 Builder） |
| 區域內部類別 | 定義在方法內 | 只能使用 effectively final 的區域變數 |
| 匿名內部類別 | 沒有名稱，當場實作 | 同上；Java 8 後多半改用 Lambda |

陷阱：非靜態內部類別持有外部參考，如果內部物件活得比外部物件久（交給執行緒、註冊成監聽器或放進快取），外部物件就無法被回收。用不到外部實例就一律加 `static`。

```java
static class Outer {
    private int counter = 10;

    static class StaticNested {                // 1. 靜態巢狀類別：不持有外部實例
        String hi() { return "static"; }
    }

    class Inner {                              // 2. 內部類別：隱含持有 Outer.this
        int next() { return ++counter; }       //    可直接存取外部的 private 欄位
    }

    Runnable localAndAnonymous(List<String> log) {
        class Local {                          // 3. 區域類別：只在這個方法內可見
            void write(String s) { log.add(s); }
        }
        var local = new Local();
        return new Runnable() {                // 4. 匿名類別：定義並立刻實例化
            @Override public void run() {
                local.write("anonymous:" + counter);
            }
        };
    }
}
```

```java
var nested = new Outer.StaticNested();     // 不需要外部實例
var outer = new Outer();
Outer.Inner inner = outer.new Inner();     // 內部類別必須透過外部實例建立
inner.next();                              // 11
```

### `enum`

- 每個列舉常數都是該 enum 的 `public static final` 單例。
- 可以有欄位、private 建構子、方法，也可以每個常數覆寫自己的方法。
- 內建 `values()`、`valueOf()`、`ordinal()`、`name()`。
- 可以用 `==` 比較，用在 `switch` 很方便。
- 用 `EnumMap`、`EnumSet` 效能很好。

```java
public enum TxnCode {
    SALE("05", 1), REFUND("06", -1);

    private final String code;
    private final int sign;

    TxnCode(String code, int sign) { this.code = code; this.sign = sign; }

    public BigDecimal signed(BigDecimal amt) {
        return sign > 0 ? amt : amt.negate();
    }
}
```

不要把 `ordinal()` 存進資料庫，調整常數順序就會錯亂，要存自己定義的代碼。

**策略列舉**：宣告抽象方法，讓每個常數有自己的實作。搭配 `EnumSet`（底層是位元向量）與 `EnumMap`（底層以陣列索引），比一般集合更快更省記憶體：

```java
enum DiscountPolicy {
    NONE   { @Override BigDecimal apply(BigDecimal price) { return price; } },
    MEMBER { @Override BigDecimal apply(BigDecimal price) { return price.multiply(new BigDecimal("0.9")); } },
    VIP    { @Override BigDecimal apply(BigDecimal price) { return price.multiply(new BigDecimal("0.8")); } };

    abstract BigDecimal apply(BigDecimal price); // 金額一律用 BigDecimal，不用 double
}

var prices = new EnumMap<DiscountPolicy, BigDecimal>(DiscountPolicy.class);
for (var p : EnumSet.allOf(DiscountPolicy.class)) {
    prices.put(p, p.apply(new BigDecimal("1000")));
}
// {NONE=1000, MEMBER=900.0, VIP=800.0}
```

## 資料導向（DOP）

傳統 OOP 強調「封裝行為與多型」，而現代 Java（17 → 21 → 25）引入了一套互補的**資料導向程式設計**（Data-Oriented Programming）工具組合：
- **`record`（Java 16）**：不可變資料載體，自動生成 `final` 欄位、建構子、accessor、`equals`、`hashCode`、`toString`；可用 **Compact Constructor** 集中驗證不變條件。
- **`sealed` 類別/介面（Java 17）**：用 `permits` 精確限定允許的子型別，子型別必須明確標示為 `final`、`sealed` 或 `non-sealed`。
- **Pattern Matching for `switch` + Record Patterns（Java 21）**：支援直接解構（Deconstruction）、`when` 守衛條件（Guard）、安全處理 `case null`，並由編譯器檢查**窮盡性（Exhaustiveness）**。
- **未命名變數與模式 `_`（Java 22，JEP 456）**：忽略不需要的欄位或變數，語意更乾淨。

```java
sealed interface Shape permits Circle, Rectangle, Triangle {}

record Circle(double radius) implements Shape {
    Circle {
        if (radius <= 0) throw new IllegalArgumentException("半徑必須 > 0");
    }
}
record Rectangle(double width, double height) implements Shape {}
record Triangle(double base, double height) implements Shape {}

static double area(Shape shape) {
    return switch (shape) {
        case Circle(double r) -> Math.PI * r * r;
        case Rectangle(double w, double h) when w == h -> w * w; // Guarded pattern
        case Rectangle(double w, double h) -> w * h;
        case Triangle(double b, double h) -> 0.5 * b * h;
        // 不需要 default！若未來新增 permits Pentagon，編譯器會立刻報錯提醒所有 switch
    };
}

// 未命名變數 '_'（Java 22+）
int count = 0;
for (var _ : shapes) {
    count++;
}
```
