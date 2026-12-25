# 反射、註解與序列化

## 反射

反射可以在執行時期取得類別的資訊（欄位、方法、建構子、註解），並動態建立物件、呼叫方法、存取欄位，包含 private 成員。

用途：框架的基礎。Spring 的依賴注入、MyBatis 的結果對應、Jackson 的 JSON 轉換、JUnit 找出測試方法、動態代理。

缺點：

- 效能比直接呼叫差（JIT 較難最佳化，Java 18 起內部改用 MethodHandle 實作，差距縮小）。
- 繞過封裝，破壞類別的設計。
- 編譯時期無法檢查，錯誤延到執行時期。
- Java 9 模組化後，存取 JDK 內部的 private 成員會被擋（Java 17 起強制），需要 `--add-opens`。

> ⚠️ **Java 26（JEP 500：Prepare to Make Final Mean Final）**：JVM 開始針對「透過深層反射（`setAccessible(true)`）強行修改 `final` 欄位」發出執行期警告，未來版本將預設禁止。開發新程式與工具函式庫時切勿依賴反射篡改 `final`。

## 註解（Annotation）

### 基本概念

註解本身只是中繼資料，**要有程式去讀它才有作用**。

- `@Retention`：
  - `SOURCE`：只在原始碼，例如 `@Override`。
  - `CLASS`：進入 class 檔但執行時讀不到，預設值。
  - `RUNTIME`：執行時可用反射讀取。需要在執行時透過反射讀取的註解，要使用這種保留方式；編譯時處理的註解則不一定需要。
- `@Target`：可以標在哪裡（類別、方法、欄位、參數）。
- 讀取方式：執行時期用反射（Spring、JUnit），或編譯時期用註解處理器（Lombok、MapStruct 在編譯時產生程式碼）。

### 自訂註解 + 反射 + JDK 動態代理

這是 Spring AOP、事務管理（`@Transactional`）、安全稽核與 RPC 客戶端的核心運作原理：

```java
@Retention(RetentionPolicy.RUNTIME) // 必須設為 RUNTIME 才能在執行期用反射讀取
@Target(ElementType.METHOD)
@interface Audit {
    String action();
    int level() default 1;
}

interface PaymentService {
    @Audit(action = "CHARGE", level = 2)
    String charge(int amount);
}

static class PaymentServiceImpl implements PaymentService {
    @Override
    public String charge(int amount) { return "CHARGED:" + amount; }
}

@SuppressWarnings("unchecked")
static <T> T withAuditProxy(Class<T> iface, T target, List<String> auditLog) {
    return (T) Proxy.newProxyInstance(
        iface.getClassLoader(),
        new Class<?>[]{iface},
        (proxy, method, args) -> {
            Audit ann = method.getAnnotation(Audit.class);
            if (ann != null) {
                auditLog.add("AUDIT[" + ann.action() + ",L" + ann.level() + "]");
            }
            try {
                return method.invoke(target, args);
            } catch (InvocationTargetException e) {
                throw e.getCause(); // 還原目標方法真正拋出的例外
            }
        }
    );
}
```

> ⚠️ 少了 `catch (InvocationTargetException e)` 時，目標方法拋出的 checked exception 會被包成 `UndeclaredThrowableException`，呼叫端原本的 `catch (IOException e)` 完全接不到。這是手寫動態代理最常見的錯誤。

## 序列化

### 基本規則與安全

- 類別要實作 `Serializable`。
- **一定要宣告 `serialVersionUID`**：沒宣告時由編譯器依類別結構計算，類別稍微改動（加一個欄位）就會變，反序列化舊資料時拋 `InvalidClassException`。
- `transient` 欄位不會被序列化，反序列化後是預設值。
- static 欄位不會被序列化。

**Java 原生序列化有嚴重的安全問題**：反序列化不受信任的資料可能導致遠端程式執行（gadget chain），歷史上 Apache Commons Collections、WebLogic 都出過相關漏洞。對外的資料交換應該用 JSON 等格式；必須使用時要設定反序列化過濾器（Java 9 的 `ObjectInputFilter`）。

### `transient` + `writeObject` / `readObject`

改寫自《Java 經典範例》的 `IntList`：序列化前裁掉多餘空間，還原後重建推導欄位。

```java
static class IntList implements Serializable {
    @Serial private static final long serialVersionUID = 1L;  // 不寫則由編譯器依結構計算，改一個方法就可能不相容
    private int[] data = new int[8];
    private transient int size;                               // 可由 data 推回，不必寫出

    void add(int x) {
        if (size == data.length) data = Arrays.copyOf(data, size * 2);
        data[size++] = x;
    }
    int size() { return size; }
    int get(int i) { return data[Objects.checkIndex(i, size)]; }

    @Serial
    private void writeObject(ObjectOutputStream out) throws IOException {
        data = Arrays.copyOf(data, size);                     // 去掉尾端沒用到的空間再寫出
        out.defaultWriteObject();
    }

    @Serial
    private void readObject(ObjectInputStream in) throws IOException, ClassNotFoundException {
        in.defaultReadObject();
        size = data.length;                                   // 還原 transient 欄位
        if (size == 0) data = new int[8];                     // 維持 add() 需要的不變條件
    }
}
```

- `@Serial`（Java 14+）讓編譯器檢查這些「魔法方法」的簽章。拼錯名稱時，少了它，JVM 只會默默忽略。
- `serialVersionUID` 相同時，新增欄位仍可讀取舊資料，新欄位為預設值；改變欄位型別則不相容。

### `Externalizable`：完全自己決定格式

```java
public static class Point implements Externalizable {
    private static final byte FORMAT = 1;                     // 自訂格式版本
    private int x, y;
    public Point() {}                                         // Externalizable 必須有 public 無參建構子
    public Point(int x, int y) { this.x = x; this.y = y; }

    @Override public void writeExternal(ObjectOutput out) throws IOException {
        out.writeByte(FORMAT); out.writeInt(x); out.writeInt(y);
    }
    @Override public void readExternal(ObjectInput in) throws IOException {
        byte v = in.readByte();
        if (v != FORMAT) throw new InvalidObjectException("不支援的格式版本 " + v);
        x = in.readInt(); y = in.readInt();
    }
    @Override public String toString() { return "(" + x + "," + y + ")"; }
}
```

檔案與跨版本資料一定要先寫**格式版本號**，日後才有辦法相容舊資料。

### `record` 的序列化比較安全

```java
record Range(int lo, int hi) implements Serializable {
    Range { if (lo > hi) throw new IllegalArgumentException(lo + " > " + hi); }
    // record 反序列化一定會走標準建構子，驗證不會被繞過；一般類別則不會呼叫建構子
}
```

實測把序列化位元組中的 `lo` 竄改為大於 `hi`，反序列化會拋出 `InvalidObjectException`，驗證確實有被執行。

### 白名單過濾：讀取任何原生序列化資料前的底線

```java
static byte[] toBytes(Object o) throws IOException {
    var buffer = new ByteArrayOutputStream();
    try (var out = new ObjectOutputStream(buffer)) { out.writeObject(o); }
    return buffer.toByteArray();
}

static Object fromBytes(byte[] bytes, String allowPattern) throws IOException, ClassNotFoundException {
    try (var in = new ObjectInputStream(new ByteArrayInputStream(bytes))) {
        in.setObjectInputFilter(ObjectInputFilter.Config.createFilter(allowPattern));
        return in.readObject();
    }
}
```

```java
var copy = (IntList) fromBytes(toBytes(list), "SerialDemo$*;maxdepth=5;!*");  // 只放行自己的類別，其餘一律拒絕
// fromBytes(toBytes(new HashMap<>()), "SerialDemo$*;!*")
//   → java.io.InvalidClassException: filter status: REJECTED
```

也可以用啟動參數 `-Djdk.serialFilter='com.example.dto.*;maxdepth=5;!*'` 為整個 JVM 設定。樣式最後的 `!*` 是關鍵，少了它就只是「額外允許」而不是白名單。
