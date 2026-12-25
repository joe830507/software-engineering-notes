# 描述器與裝飾器

## 描述器協定（Descriptor Protocol）

**描述器**是任何實作了以下至少一個特殊方法的物件，通常被指派為**另一個類別的類別屬性**，用來集中控管屬性的讀取、寫入與刪除邏輯：

| 方法簽章 | 觸發時機 | 參數意義 |
| :--- | :--- | :--- |
| `__get__(self, instance, owner=None)` | 讀取屬性（`obj.x` 或 `Cls.x`） | `self` 為描述器本身；透過類別存取時 `instance` 為 `None`；`owner` 為擁有該描述器的類別 |
| `__set__(self, instance, value)` | 設定屬性（`obj.x = val`） | 將 `val` 驗證／寫入 `instance` |
| `__delete__(self, instance)` | 刪除屬性（`del obj.x`） | 處理從 `instance` 刪除屬性 |
| `__set_name__(self, owner, name)` | **定義類別當下**自動呼叫一次（Python 3.6+） | 讓描述器自動知道自己被綁定到哪個屬性名稱 `name`，免去重複傳字串 |

> **補充**：若是在類別定義完成**之後**才動態指派（例如 `Cls.x = MyDescriptor()`），`__set_name__` **不會**被自動呼叫。

## 資料描述器 vs. 非資料描述器與屬性查找順序

描述器依實作方法分為兩類，兩者的**查找優先級**截然不同：

| 類型 | 實作方法 | 優先級（相對於實例 `__dict__`） | 常見例子 |
| :--- | :--- | :--- | :--- |
| **資料描述器（Data Descriptor）** | 定義了 `__set__` 或 `__delete__`（通常同時定義 `__get__`） | **高於** `instance.__dict__` | `@property`、欄位驗證描述器 |
| **非資料描述器（Non-data Descriptor）** | **只**定義了 `__get__` | **低於** `instance.__dict__` | 一般函式（方法）、`@classmethod`、`@staticmethod`、`functools.cached_property` |

當你執行 `obj.attr` 時（假設沒有自訂 `__getattribute__` 攔截），Python 預設的查找順序如下：

```text
obj.attr 的屬性查找順序
  │
  ├─ 1. 在 type(obj) 及其父類別（MRO）中找到「資料描述器」？
  │        └─ 是 → 直接呼叫 descriptor.__get__(obj, type(obj))
  │
  ├─ 2. 'attr' 存在於實例字典 obj.__dict__ 中？
  │        └─ 是 → 直接回傳 obj.__dict__['attr']
  │
  ├─ 3. 在 type(obj) 及其父類別（MRO）中找到「非資料描述器」？
  │        └─ 是 → 呼叫 descriptor.__get__(obj, type(obj))
  │
  ├─ 4. 在 type(obj) 及其父類別（MRO）中找到一般類別屬性？
  │        └─ 是 → 直接回傳該屬性值
  │
  ├─ 5. 類別有定義 __getattr__(self, name)？
  │        └─ 是 → 呼叫 obj.__getattr__('attr')
  │
  └─ 6. 以上皆無 → 拋出 AttributeError
```

## 原來如此！Python 的方法綁定與內建裝飾器都是描述器

Python 裡幾乎所有物件導向語法，底層都建立在描述器之上：

1. **一般方法如何自動收到 `self`？**
   函式（`function`）物件本身就是一個**非資料描述器**！透過實例存取 `obj.greet` 時，其實觸發了 `Cls.__dict__["greet"].__get__(obj, Cls)`，回傳一個把 `obj` 綁定進去的方法物件（bound method）。
2. **`@property`**：內建的資料描述器（即使只寫 getter，`property` 型別仍實作了 `__set__` / `__delete__`，因此未設 setter 時賦值會拋出 `AttributeError`）。
3. **`@classmethod` / `@staticmethod`**：非資料描述器。`classmethod.__get__` 把類別 `owner` 綁成第一個參數 `cls`；`staticmethod.__get__` 則直接原封不動回傳函式本身。

```python
class Demo:
    def greet(self, name):
        return f"Hi, {name} (from {self!r})"

d = Demo()
print(Demo.__dict__["greet"].__get__(d, Demo) is not None)  # True
print(Demo.greet is Demo.__dict__["greet"])                   # True（instance=None 回傳函式本身）
print(d.greet("Python"))                                      # Hi, Python (from <__main__.Demo object ...>)
print(Demo.greet(d, "Python"))                                # 同上，手動傳入 self
```

## 實戰：使用描述器打造可重用欄位驗證器

如果類別裡有好幾個欄位都要「檢查型別與數值範圍」，寫一堆重複的 `@property` 會很冗長；描述器就能一次抽離出來重用：

```python
class BoundedNumber:
    def __init__(self, min_value=None, max_value=None):
        self.min_value = min_value
        self.max_value = max_value

    def __set_name__(self, owner, name):
        self.public_name = name
        self.storage_name = f"_{name}"  # 存在各個「實例」自己的 __dict__，避免彼此覆蓋！

    def __get__(self, instance, owner=None):
        if instance is None:
            return self  # 透過類別存取（如 Product.price）回傳描述器本身
        return getattr(instance, self.storage_name)

    def __set__(self, instance, value):
        if not isinstance(value, (int, float)) or isinstance(value, bool):
            raise TypeError(f"{self.public_name} 必須是數字，收到 {type(value).__name__}")
        if self.min_value is not None and value < self.min_value:
            raise ValueError(f"{self.public_name} 不可小於 {self.min_value}，收到 {value}")
        if self.max_value is not None and value > self.max_value:
            raise ValueError(f"{self.public_name} 不可大於 {self.max_value}，收到 {value}")
        setattr(instance, self.storage_name, value)

class Product:
    price = BoundedNumber(min_value=0)
    discount = BoundedNumber(min_value=0, max_value=1)

    def __init__(self, name, price, discount=0):
        self.name = name
        self.price = price        # 會觸發 BoundedNumber.__set__
        self.discount = discount  # 會觸發 BoundedNumber.__set__

book = Product("Python 進階指南", 680, 0.15)
pen = Product("鋼筆", 250, 0)
print(book.price, pen.price)  # 680 250（兩個實例互不干擾）
```

> **最經典的描述器陷阱**：描述器實例是**整個類別共用一份**的！**絕對不要**在 `__set__` 裡寫 `self.value = value`（那會導致所有 `Product` 實例共用同一個值），應該像上面一樣存在 `instance` 裡（若實例因 `__slots__` 而沒有 `__dict__`，可改用描述器內的 `weakref.WeakKeyDictionary` 存放，但該類別的 `__slots__` 必須包含 `"__weakref__"`，且實例須可雜湊，否則會引發 `TypeError`）。

## 裝飾器（Decorators）底層原理

在 Python 中，函式是一等公民（first-class object），可以當參數傳遞、當回傳值、也能在函式內再定義函式並記住外層變數（**閉包 Closure**）。裝飾器本質上只是**語法糖**：

```python
@my_decorator
def say_hi():
    print("Hi!")

# 上面寫法完全等價於：
def say_hi():
    print("Hi!")
say_hi = my_decorator(say_hi)
```

> **關鍵執行時機**：裝飾器函式本身是在**定義函式（或 `import` 模組）的那一刻**立刻執行，而不是等到呼叫 `say_hi()` 時才執行；真正每次呼叫 `say_hi()` 時執行的，是裝飾器回傳的那個 `wrapper` 函式。

## 保留函式資訊：`functools.wraps`

如果不使用 `@functools.wraps(func)`，被裝飾後的函式 `__name__` 會變成 `"wrapper"`、`__doc__` 會變成 `None`，除錯、文件產生器與 `inspect` 工具都會受害：

```python
import functools
import time

def timing(func):
    @functools.wraps(func)  # 複製 __name__, __doc__, __annotations__, __wrapped__ 等屬性
    def wrapper(*args, **kwargs):
        start = time.perf_counter()
        try:
            return func(*args, **kwargs)
        finally:
            elapsed = time.perf_counter() - start
            print(f"{func.__name__} 執行耗時：{elapsed:.6f} 秒")
    return wrapper

@timing
def compute(n):
    """計算 0 到 n-1 的總和。"""
    return sum(range(n))

print(compute(50_000))
print(compute.__name__)          # compute（而非 wrapper）
print(compute.__doc__)           # 計算 0 到 n-1 的總和。
print(compute.__wrapped__(10))   # 45（可直接存取未被裝飾的原函式）
```

## 進階裝飾器：帶參數、多層疊加與類別形式

### 帶參數的裝飾器（三層函式結構）

`@repeat(times=3)` 會先呼叫 `repeat(times=3)` **回傳一個真正的裝飾器**，再把目標函式傳進去：

```python
import functools

def repeat(times=2):
    def decorator(func):
        @functools.wraps(func)
        def wrapper(*args, **kwargs):
            last = None
            for _ in range(times):
                last = func(*args, **kwargs)
            return last
        return wrapper
    return decorator

@repeat(times=3)
def ping(host):
    print(f"ping {host}...")
    return "OK"

print(ping("localhost"))
```

### 多個裝飾器疊加的順序

```python
@dec_a
@dec_b
def target():
    ...

# 等價於：target = dec_a(dec_b(target))
```

- **裝飾階段（定義時）**：**由下往上**（先套用 `dec_b`，再套用 `dec_a`）。
- **執行階段（呼叫時）**：**由外往內**（先進入 `dec_a` 的 `wrapper`，再進入 `dec_b` 的 `wrapper`，最後執行 `target`）。

### 用類別實作裝飾器（`__call__`）

當裝飾器需要維護較複雜的內部狀態（例如呼叫次數統計、重設方法）時，用類別搭配 `__call__` 與 `functools.update_wrapper` 會非常清楚：

```python
import functools

class CallCounter:
    def __init__(self, func):
        self.func = func
        self.count = 0
        functools.update_wrapper(self, func)

    def __call__(self, *args, **kwargs):
        self.count += 1
        return self.func(*args, **kwargs)

@CallCounter
def add(a, b):
    return a + b

print(add(1, 2), add(3, 4))  # 3 7
print("總呼叫次數：", add.count)  # 總呼叫次數： 2
```

> **進階提醒**：如果把上面這種類別裝飾器套在**類別裡的方法**上，因為 `CallCounter` 沒有實作 `__get__`，`self` 就不會自動綁定！解法是在類別裡補上 `__get__`（或用 `types.MethodType(self, instance)`），這正好把「描述器」與「裝飾器」串連在一起。
