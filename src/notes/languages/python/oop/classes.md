# 類別基礎

**物件導向程式設計**（OOP, Object-Oriented Programming）的核心精神，是把**資料**（屬性, attributes）與**操作資料的功能**（方法, methods）打包在一起。

在 Python 中，**類別**（class）就像是建立物件的「設計圖」，透過類別建立出來的每一個個體則稱為**實例**（instance）。事實上，你在前面學過的 `int`、`str`、`list`、`dict` 全部都是類別！

## 類別定義語法與命名慣例

最簡單的類別定義長這樣：

```python
class Dog:
    """代表一隻狗的類別。"""
    species = "犬科"

    def bark(self):
        return "汪！"
```

- 執行 `class Dog:` 時，Python 會建立一個**新的命名空間**作為區域作用域；區塊裡定義的變數（如 `species`）與函式（如 `bark`）都會變成這個類別的屬性。
- **PEP 8 命名慣例**：類別名稱通常使用**大駝峰命名（`CapWords` / PascalCase）**，例如 `BankAccount`、`HttpClient`；方法與屬性名稱則使用 `snake_case`。

## 類別物件與實例物件

當 `class` 區塊定義完成後，會產生一個**類別物件（Class Object）**，它支援兩種主要操作：

1. **屬性參照（Attribute references）**：例如 `Dog.species`、`Dog.bark`。
2. **實例化（Instantiation）**：像呼叫函式一樣寫 `Dog()`，建立一個全新的**實例物件（Instance Object）**。

```python
print(Dog.species)       # 犬科

buddy = Dog()            # 建立實例物件
print(buddy.species)     # 犬科（實例可存取類別屬性）
print(buddy.bark())      # 汪！
```

### 動態新增與刪除實例屬性

Python 的實例物件非常彈性，可以在執行期動態新增資料屬性（不需要預先宣告），也能用 `del` 移除：

```python
buddy.nickname = "小白"
print(buddy.nickname)    # 小白
del buddy.nickname
```

> **實務建議**：雖然 Python 允許在外部隨意動態加屬性，但在正式專案中，建議把實例會用到的所有資料屬性**集中在 `__init__()` 裡初始化**，讓類別結構一目了然。

### 函式物件 vs. 方法物件（Method Object）

留意這個有趣的現象：`Dog.bark` 與 `buddy.bark` 其實**不是同一種物件**：

```python
print(type(Dog.bark))     # <class 'function'>（一般函式物件）
print(type(buddy.bark))   # <class 'method'>（綁定方法物件）

# 兩者完全等價：
print(buddy.bark())       # 汪！
print(Dog.bark(buddy))    # 汪！
```

當你透過實例存取方法（`buddy.bark`）時，Python 會把**實例物件 `buddy` 自動打包進一個「方法物件」**。因此呼叫 `buddy.bark()` 時，Python 會自動把 `buddy` 當作第一個引數傳給 `self`！

你甚至可以把綁定方法存進變數，之後再呼叫：

```python
say_hi = buddy.bark
print(say_hi())           # 汪！（仍記得它綁定的是 buddy）
```

## 初始化方法 `__init__()` 與 `self`

多數類別在建立實例時，都希望立刻賦予各自的初始狀態（例如名字、年齡、餘額）。這時可以定義特殊的初始化方法 **`__init__()`**（前後各有兩條底線）：

```python
class Dog:
    """代表一隻擁有名字與年齡的狗。"""

    def __init__(self, name, age):
        self.name = name
        self.age = age

    def introduce(self):
        return f"我是 {self.name}，今年 {self.age} 歲。"

    def have_birthday(self):
        self.age += 1
        return f"生日快樂！{self.introduce()}"  # 方法內呼叫其他方法也要透過 self

buddy = Dog("小白", 3)
luna = Dog("露娜", 5)

print(buddy.introduce())       # 我是 小白，今年 3 歲。
print(luna.have_birthday())    # 生日快樂！我是 露娜，今年 6 歲。
```

#### 關於 `__init__()` 與 `self` 的 4 個必懂重點

1. **建立實例時自動執行**：呼叫 `Dog("小白", 3)` 時，Python 會先配置新實例，再自動呼叫 `__init__(新實例, "小白", 3)`。
2. **`__init__()` 必須回傳 `None`**（不能寫 `return self` 或回傳其他值，否則會引發 `TypeError`）。
3. **`self` 代表「當前的實例物件本身」**：它其實**不是** Python 的保留關鍵字，技術上取名 `this` 也能跑，但全球 Python 社群與 PEP 8 強烈要求一律寫作 `self`。
4. **方法內呼叫其他方法或存取屬性，必須加上 `self.`**（例如 `self.name`、`self.introduce()`），否則 Python 會去 LEGB 作用域找區域／全域函式而引發 `NameError`。

## 類別變數 vs. 實例變數

- **類別變數（Class Variable）**：寫在 `class` 區塊內、方法之外，由**所有實例共享**。
- **實例變數（Instance Variable）**：透過 `self.xxx = ...` 綁定在特定實例上，**每個實例各自獨立**。

### ⚠️ 經典地雷：把「可變物件」當成類別變數！

這與[可變預設引數](#/languages/python/basics/functions)的 `def f(L=[])` 是同類陷阱：

```python
# ❌ 錯誤寫法：tricks 是可變串列，所有 Dog 實例會共用同一個串列！
class BadDog:
    tricks = []

    def __init__(self, name):
        self.name = name

    def add_trick(self, trick):
        self.tricks.append(trick)

d1 = BadDog("Fido")
d2 = BadDog("Buddy")
d1.add_trick("翻滾")
d2.add_trick("裝死")
print(d1.tricks)  # ['翻滾', '裝死']（慘！兩個實例混在一起了）
```

**✅ 正確寫法**：將每個實例專屬的可變資料（`list`、`dict`、`set`）放進 `__init__()` 裡建立：

```python
class Dog:
    kind = "犬科"            # 不可變字串，適合當類別變數共享

    def __init__(self, name):
        self.name = name     # 實例變數
        self.tricks = []     # 每個實例各有自己獨立的空串列

    def add_trick(self, trick):
        self.tricks.append(trick)

d1 = Dog("Fido")
d2 = Dog("Buddy")
d1.add_trick("翻滾")
d2.add_trick("裝死")
print(d1.tricks)  # ['翻滾']
print(d2.tricks)  # ['裝死']
print(d1.kind, d2.kind)  # 犬科 犬科
```

### 屬性查找順序與遮蔽（Shadowing）

當讀取 `obj.attr` 時，Python 會**先找實例自己的命名空間**（`obj.__dict__`），找不到才往**類別**（`type(obj).__dict__`）與父類別找。

但當你執行**指派** `obj.kind = "狼"` 時，並**不會**修改類別變數 `Dog.kind`，而是在 `obj` 身上新建一個同名的實例變數，遮蔽了類別變數：

```python
d1.kind = "狼"
print(d1.kind)   # 狼（讀到 d1 自己的實例變數）
print(d2.kind)   # 犬科（d2 不受影響）
print(Dog.kind)  # 犬科（類別變數本身沒變）
```

> **另一個小提醒（資料屬性會覆蓋同名方法）**：因為屬性查找不區分資料或方法，如果實例身上不小心被指派了跟方法同名的資料屬性（例如 `d1.add_trick = "oops"`），之後呼叫 `d1.add_trick(...)` 就會發生 `TypeError: 'str' object is not callable`。良好的命名慣例（如方法用動詞、資料用名詞）可以避免這類衝突。

### 類別變數 vs. 實例變數比較表

| 比較項目 | 類別變數 | 實例變數 |
| :--- | :--- | :--- |
| 定義位置 | `class` 區塊內、方法外 | 通常在 `__init__()` 內以 `self.xxx = ...` 定義 |
| 歸屬對象 | 屬於類別，所有實例**共享** | 屬於單一實例，彼此**獨立** |
| 修改影響 | 透過 `ClassName.attr = ...` 修改會影響所有未遮蔽它的實例 | 透過 `self.attr = ...` 修改只影響該實例 |
| 適用資料 | 常數、預設設定、共享計數器（通常用不可變型別） | 物件各自的狀態、以及任何可變物件（`list`、`dict`、`set`） |

## 小補充：現代 Python 的 `@dataclass`

在官方教學第 9.7 節中，特別介紹了一個寫「純資料容器類別」的現代利器：**`dataclasses.dataclass`**（Python 3.7+ 內建）。當一個類別主要是用來打包欄位、不想手寫冗長的 `__init__()`、`__repr__()` 與 `__eq__()` 時，非常適合使用：

```python
from dataclasses import dataclass, field

@dataclass
class Employee:
    name: str
    dept: str
    salary: int
    tags: list[str] = field(default_factory=list)  # 可變預設值要用 default_factory

john = Employee("John", "computer lab", 1000)
print(john)
# Employee(name='John', dept='computer lab', salary=1000, tags=[])
print(john == Employee("John", "computer lab", 1000))
# True
```

> 使用 `field(default_factory=list)` 可以避免可變預設值共用問題，概念與前面提到的 `self.tricks = []` 完全相同。
