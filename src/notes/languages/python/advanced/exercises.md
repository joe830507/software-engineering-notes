# 進階主題練習

先自己動手寫完、執行過，再切到「參考解答」核對。

## 實作支援多種魔術方法的 `Money` 類別

### 題目

建立不可變的 `Money(amount, currency="TWD")` 類別：
1. 實作 `__repr__`（例如 `Money(amount=100, currency='TWD')`）與 `__str__`（例如 `100 TWD`）。
2. 實作 `__eq__` 與 `__hash__`（不相容型別回傳 `NotImplemented`），使其能放入 `set` 去重。
3. 實作 `__add__`：同幣別相加回傳新的 `Money`，不同幣別拋出 `ValueError`。
4. 實作 `__bool__`：`amount != 0` 為 `True`，否則 `False`。

### 參考解答

```python
class Money:
    def __init__(self, amount, currency="TWD"):
        self._amount = amount
        self._currency = currency

    @property
    def amount(self):
        return self._amount

    @property
    def currency(self):
        return self._currency

    def __repr__(self):
        return f"Money(amount={self._amount!r}, currency={self._currency!r})"

    def __str__(self):
        return f"{self._amount} {self._currency}"

    def __eq__(self, other):
        if not isinstance(other, Money):
            return NotImplemented
        return self._amount == other._amount and self._currency == other._currency

    def __hash__(self):
        return hash((type(self), self._amount, self._currency))

    def __add__(self, other):
        if not isinstance(other, Money):
            return NotImplemented
        if self._currency != other._currency:
            raise ValueError(f"幣別不一致：{self._currency} vs {other._currency}")
        return Money(self._amount + other._amount, self._currency)

    def __bool__(self):
        return self._amount != 0

m1, m2, m3 = Money(100), Money(100), Money(50)
print(str(m1), repr(m1))          # 100 TWD Money(amount=100, currency='TWD')
print(m1 == m2, len({m1, m2, m3}))  # True 2
print(m1 + m3)                    # 150 TWD
print(bool(Money(0)), bool(m1))   # False True
```

## 使用 `__set_name__` 實作 `NonEmptyString` 描述器

### 題目

建立描述器 `NonEmptyString`：
1. 自動使用 `__set_name__` 記錄欄位名稱，將去頭尾空白後的字串存於各個實例的 `_{name}` 中。
2. 賦值若不是 `str` 拋出 `TypeError`；去空白後若為空字串拋出 `ValueError`。
3. 驗證兩個 `Account` 實例的欄位彼此完全獨立。

### 參考解答

```python
class NonEmptyString:
    def __set_name__(self, owner, name):
        self.public_name = name
        self.storage_name = f"_{name}"

    def __get__(self, instance, owner=None):
        if instance is None:
            return self
        return getattr(instance, self.storage_name)

    def __set__(self, instance, value):
        if not isinstance(value, str):
            raise TypeError(f"{self.public_name} 必須是字串")
        cleaned = value.strip()
        if not cleaned:
            raise ValueError(f"{self.public_name} 不可為空字串")
        setattr(instance, self.storage_name, cleaned)

class Account:
    username = NonEmptyString()
    display_name = NonEmptyString()

    def __init__(self, username, display_name):
        self.username = username
        self.display_name = display_name

a1 = Account("  alice  ", "愛麗絲")
a2 = Account("bob", "鮑勃")
print(a1.username, a2.username)  # alice bob

try:
    a1.display_name = "   "
except ValueError as err:
    print("驗證攔截：", err)  # 驗證攔截： display_name 不可為空字串
```

## 帶參數的重試裝飾器 `@retry`

### 題目

撰寫可帶參數的裝飾器 `retry(max_attempts=3, exceptions=(Exception,))`，並以 `@retry(max_attempts=3, exceptions=(ValueError,))` 套用到函式上測試：
1. 必須使用 `functools.wraps` 保留原函式的 `__name__` 與 `__doc__`。
2. 最多嘗試 `max_attempts` 次；若拋出符合 `exceptions` 的例外則重試，超過上限時將**最後一次例外**重新拋出。
3. 未列入 `exceptions` 的其他例外應立刻往外拋出，不可誤捕。

### 參考解答

```python
import functools

def retry(max_attempts=3, exceptions=(Exception,)):
    if max_attempts < 1:
        raise ValueError("max_attempts 必須大於或等於 1")

    def decorator(func):
        @functools.wraps(func)
        def wrapper(*args, **kwargs):
            for attempt in range(1, max_attempts + 1):
                try:
                    return func(*args, **kwargs)
                except exceptions as err:
                    if attempt == max_attempts:
                        raise
                    print(f"[retry] {func.__name__} 第 {attempt} 次失敗（{err}），準備重試...")
        return wrapper
    return decorator

attempts = 0

@retry(max_attempts=3, exceptions=(ValueError,))
def unstable_fetch():
    """模擬前兩次失敗、第三次成功的網路讀取。"""
    global attempts
    attempts += 1
    if attempts < 3:
        raise ValueError(f"暫時錯誤 #{attempts}")
    return "SUCCESS"

print(unstable_fetch())          # SUCCESS
print(unstable_fetch.__name__)   # unstable_fetch
print(unstable_fetch.__doc__)    # 模擬前兩次失敗、第三次成功的網路讀取。
```

## 現代型別提示重構（`TypedDict` + `Protocol` + PEP 695 泛型）

### 題目

建立一個結構化訂單清單與折扣策略介面：
1. 用 `TypedDict` 定義 `OrderItem`（含 `name: str`、`price: int`）。
2. 用 `Protocol` 定義 `DiscountPolicy`（含 `apply(self, amount: int) -> int` 方法）。
3. 用 PEP 695 泛型函式 `pick_first[T](items: Sequence[T]) -> T | None` 安全回傳第一筆項目（空序列回傳 `None`）。

### 參考解答

```python
from collections.abc import Sequence
from typing import Protocol, TypedDict

class OrderItem(TypedDict):
    name: str
    price: int

class DiscountPolicy(Protocol):
    def apply(self, amount: int) -> int: ...

class PercentOff:
    def __init__(self, rate: float) -> None:
        self.rate = rate

    def apply(self, amount: int) -> int:
        return round(amount * (1 - self.rate))

def checkout(items: Sequence[OrderItem], policy: DiscountPolicy) -> int:
    subtotal = sum(item["price"] for item in items)
    return policy.apply(subtotal)

def pick_first[T](items: Sequence[T]) -> T | None:
    return items[0] if items else None

cart: list[OrderItem] = [
    {"name": "機械鍵盤", "price": 2500},
    {"name": "滑鼠墊", "price": 500},
]
print("結帳金額：", checkout(cart, PercentOff(0.1)))  # 結帳金額： 2700
print("第一項商品：", pick_first(cart))              # 第一項商品： {'name': '機械鍵盤', 'price': 2500}
print("空清單：", pick_first([]))                    # 空清單： None
```
