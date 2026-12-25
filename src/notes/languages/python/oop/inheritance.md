# 繼承與進階特性

**繼承**（Inheritance）讓新的類別（**子類別 / 衍生類別, subclass / derived class**）可以重複使用並擴充既有類別（**父類別 / 基底類別, superclass / base class**）的屬性與方法，減少重複程式碼並表達「**是一種**（is-a）」的關係（例如：狗「是一種」動物、主管「是一種」員工）。

## 單一繼承、方法覆寫（Overriding）與 `super()`

語法是在子類別名稱後的括號中填入父類別：

```python
class Animal:
    def __init__(self, name):
        self.name = name

    def speak(self):
        return f"{self.name} 發出聲音"

    def sleep(self):
        return f"{self.name} 正在睡覺"

class Dog(Animal):
    def __init__(self, name, breed):
        super().__init__(name)  # 呼叫父類別 __init__，重複利用既有初始化邏輯
        self.breed = breed

    def speak(self):            # 方法覆寫（Overriding）
        base = super().speak()  # 也可以選擇沿用並擴充父類別方法的結果
        return f"{base}：汪汪！（{self.breed}）"

class Cat(Animal):
    def speak(self):            # 完全覆寫父類別方法；未覆寫 __init__ 則自動沿用 Animal 的
        return f"{self.name} 喵喵叫"

buddy = Dog("小白", "柴犬")
mimi = Cat("咪咪")

print(buddy.speak())   # 小白 發出聲音：汪汪！（柴犬）
print(buddy.sleep())   # 小白 正在睡覺（繼承自 Animal）
print(mimi.speak())    # 咪咪 喵喵叫
```

#### 繼承時的屬性查找規則

當呼叫 `buddy.sleep()` 時，Python 會沿著「**實例 → `Dog` → `Animal` → `object`**」的順序查找（Python 3 中所有類別預設都隱含繼承自最頂層的 `object`）：

- 若子類別**沒有定義**該方法（如 `sleep`），自動沿用父類別的版本。
- 若子類別**定義了同名方法**（如 `speak`），就會**覆寫**（override）父類別的方法。
- 若在覆寫的方法內仍想呼叫父類別版本，官方推薦使用 **`super().method(...)`**（也常見舊式寫法 `Animal.speak(self)`，但在多重繼承下 `super()` 才安全，見下一節）。

> **提示**：多型（Polymorphism）正是建立在方法覆寫之上——你可以把 `Dog` 與 `Cat` 放進同一個串列 `for pet in [buddy, mimi]: print(pet.speak())`，呼叫同一個方法名稱，卻會自動執行各自對應的行為。

## 多重繼承與方法解析順序（MRO）

Python 支援**多重繼承（Multiple Inheritance）**，也就是一個子類別可以同時繼承多個父類別：

```python
class Derived(Base1, Base2, Base3):
    pass
```

這會帶來一個經典問題：**菱形繼承（Diamond Problem）**——如果 `B` 與 `C` 都繼承自 `A`，而 `D` 同時繼承 `B` 與 `C`，呼叫 `d.greet()` 時會照什麼順序查找？`A.greet()` 會不會被呼叫兩次？

```text
      A
     / \
    B   C
     \ /
      D(B, C)
```

Python 使用 **C3 線性化演算法**計算出唯一且一致的**方法解析順序（MRO, Method Resolution Order）**，保證每個類別在查找鏈中**只會出現一次**，且子類別永遠排在父類別之前：

```python
class A:
    def greet(self):
        print("A")

class B(A):
    def greet(self):
        print("B")
        super().greet()

class C(A):
    def greet(self):
        print("C")
        super().greet()

class D(B, C):
    def greet(self):
        print("D")
        super().greet()

print(D.__mro__)
# (<class '__main__.D'>, <class '__main__.B'>, <class '__main__.C'>, <class '__main__.A'>, <class 'object'>)

D().greet()
```

輸出結果：

```text
D
B
C
A
```

> **關鍵觀察**：
> - `super()` 並不是「單純呼叫直接父類別」，而是「呼叫 **MRO 鏈中的下一個類別**」。所以在 `B.greet()` 裡呼叫 `super().greet()` 時，因為目前實例是 `D`，下一個輪到的是 `C`（而不是 `A`）！也因此 `A.greet()` 只會被執行**一次**。
> - 若沒有使用 `super()`，而是在 `B`、`C` 裡寫死 `A.greet(self)`，就會造成 `A` 被重複呼叫兩次。
> - 多重繼承的父類別順序 `D(B, C)` 與 `D(C, B)` 會影響 MRO；若繼承關係自相矛盾，Python 會直接引發 `TypeError: Cannot create a consistent method resolution order (MRO)`。
> - 實務上，建議將多重繼承主要用於簡短、職責單一的 **Mixin 類別**（例如 `LoggingMixin`、`JsonSerializableMixin`），避免過深、難讀的菱形階層。

## 型別與繼承關係檢查：`isinstance()` 與 `issubclass()`

Python 提供兩個內建函式來檢查實例與類別之間的繼承關係：

| 函式 | 用途 | 範例與結果 |
| :--- | :--- | :--- |
| **`isinstance(obj, classinfo)`** | 檢查**物件**是否為某類別（或其子類別）的實例 | `isinstance(buddy, Dog)` → `True`；`isinstance(buddy, Animal)` → `True`；`isinstance(buddy, Cat)` → `False` |
| **`issubclass(cls, classinfo)`** | 檢查**類別**是否為另一類別的子類別（自己也算） | `issubclass(Dog, Animal)` → `True`；`issubclass(Dog, Dog)` → `True`；`issubclass(float, int)` → `False` |

```python
# 1. 可傳入元組，一次檢查多種型別（Python 3.10+ 也可寫成 int | float）
print(isinstance(3.14, (int, float)))   # True

# 2. 有趣的內建繼承關係：bool 是 int 的子類別！
print(issubclass(bool, int))            # True
print(isinstance(True, int))            # True

# 3. 對比 type()：type() 只看「精確型別」，不考慮繼承
print(type(True) is int)                # False
print(type(buddy) is Animal)            # False（buddy 的精確型別是 Dog）
```

> **使用原則**：一般判斷型別相容性時**優先用 `isinstance()`**，因為它正確尊重繼承關係；只有在極少數必須區分 `bool` 與 `int`、或嚴格限定不可為子類別時，才改用 `type(x) is ...`。

## 私有變數的慣例（`_` 與 `__` 名稱修飾）

和其他語言（如 Java、C++）的 `private` 關鍵字不同，**Python 沒有強制禁止外部存取物件的「私有」屬性**。它依靠的是「命名慣例」與「名稱修飾機制」：

| 命名格式 | 名稱 | Python 實際行為 | 使用時機 |
| :--- | :--- | :--- | :--- |
| `name` | 公開屬性（Public） | 正常存取 | 對外提供的正式介面（API） |
| **`_name`** | 單底線開頭（Protected / Internal 慣例） | 語法上無限制，但社群默契代表「**內部實作細節，外部請勿隨意依賴**」（且 `from mod import *` 不會匯入模組級 `_name`） | 大多數「不想公開但允許子類別或進階使用者存取」的屬性／方法 |
| **`__name`** | 雙底線開頭、至多單底線結尾（**名稱修飾, Name Mangling**） | 類別內寫的 `__name` 會自動被改名為 **`_ClassName__name`** | **避免子類別不小心覆寫父類別內部用到的同名屬性／方法** |
| `__name__` | 雙底線開頭且雙底線結尾（魔術方法, Dunder） | **不會**觸發名稱修飾；保留給 Python 資料模型使用 | `__init__`、`__iter__`、`__next__` 等（請勿自創） |

### 為什麼需要 `__name` 名稱修飾？

來看官方教學經典的 `Mapping` 與 `MappingSubclass` 範例：

```python
class Mapping:
    def __init__(self, iterable):
        self.items_list = []
        self.__update(iterable)      # 會被修飾為 self._Mapping__update

    def update(self, iterable):
        for item in iterable:
            self.items_list.append(item)

    __update = update                # 保留一份原始 update 給內部 __init__ 使用

class MappingSubclass(Mapping):
    def update(self, keys, values):  # 子類別改變了 update() 的參數簽名！
        for item in zip(keys, values):
            self.items_list.append(item)

m = MappingSubclass([1, 2, 3])
print(m.items_list)                  # [1, 2, 3]（成功！沒有被子類別的 update 打壞）

m.update(["a", "b"], [10, 20])
print(m.items_list)                  # [1, 2, 3, ('a', 10), ('b', 20)]
```

如果沒有 `__update` 的名稱修飾，`Mapping.__init__` 呼叫 `self.update(iterable)` 時，就會錯誤呼叫到子類別需要兩個參數的 `update(keys, values)` 而噴出 `TypeError`！

### 驗證名稱修飾並不是「真正的資安鎖」

```python
class SecretBox:
    def __init__(self, value):
        self.__value = value

box = SecretBox(42)
# print(box.__value)              # AttributeError: 'SecretBox' object has no attribute '__value'
print(box._SecretBox__value)      # 42（仍可透過修飾後的名稱存取！）
```

> **重點觀念**：名稱修飾的目的在於**防撞名（防止子類別意外覆寫）**，不是防止惡意存取。平時若只是想標示「這是內部細節」，使用**單底線 `_name`** 才是 Python 最常見且簡潔的慣例。
