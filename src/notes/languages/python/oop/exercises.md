# 物件導向練習

先自己動手寫完、執行過，再切到「參考解答」核對。

建議親手在編輯器或 REPL 中輸入並執行，觀察輸出結果。

## 閉包與 `nonlocal` 計數器

### 題目

請寫一個函式 `make_counter(start=0)`，回傳一個內部函式 `step()`：每次呼叫 `step()` 時，就把計數值加 1 並回傳新數值；而且兩個獨立建立的計數器不能互相干擾。

### 參考解答

```python
def make_counter(start=0):
    count = start

    def step():
        nonlocal count
        count += 1
        return count

    return step

c1 = make_counter()
c2 = make_counter(100)

print(c1())  # 1
print(c1())  # 2
print(c2())  # 101
print(c1())  # 3（c1 與 c2 各自擁有獨立的閉包狀態）
```

## 銀行帳戶類別（區分類別變數與實例變數）

### 題目

請建立 `BankAccount` 類別：
- 類別變數：`bank_name = "Python 銀行"`。
- `__init__(self, owner, balance=0)`：初始化 `owner`、`balance` 與獨立的交易紀錄串列 `history`（避免可變類別變數陷阱）。
- `deposit(self, amount)`：存入大於 0 的金額，更新 `balance` 並將 `"存款 +{amount}"` 加入 `history`。
- `withdraw(self, amount)`：若金額大於 0 且餘額足夠則扣款並記錄 `"提款 -{amount}"`，否則印出 `"餘額不足"`。

### 參考解答

```python
class BankAccount:
    bank_name = "Python 銀行"

    def __init__(self, owner, balance=0):
        self.owner = owner
        self.balance = balance
        self.history = []

    def deposit(self, amount):
        if amount <= 0:
            print("存款金額必須大於 0")
            return
        self.balance += amount
        self.history.append(f"存款 +{amount}")

    def withdraw(self, amount):
        if amount <= 0:
            print("提款金額必須大於 0")
            return
        if amount > self.balance:
            print("餘額不足")
            return
        self.balance -= amount
        self.history.append(f"提款 -{amount}")

    def summary(self):
        return f"[{self.bank_name}] {self.owner} 餘額：{self.balance}，紀錄：{self.history}"

a = BankAccount("Alice", 1000)
b = BankAccount("Bob")
a.deposit(500)
a.withdraw(200)
b.withdraw(100)

print(a.summary())
print(b.summary())
```

預期輸出：

```text
餘額不足
[Python 銀行] Alice 餘額：1300，紀錄：['存款 +500', '提款 -200']
[Python 銀行] Bob 餘額：0，紀錄：[]
```

## 繼承、方法覆寫與 `super()`

### 題目

建立以下兩個類別：
1. `Employee(name, base_salary)`：提供 `annual_pay()` 方法回傳 `self.base_salary * 12`。
2. `Manager(name, base_salary, bonus)`（繼承自 `Employee`）：
   - 使用 `super().__init__(name, base_salary)` 初始化父類別屬性，再設定 `self.bonus`。
   - 覆寫 `annual_pay()`，回傳 `super().annual_pay() + self.bonus`。
3. 驗證 `isinstance()` 與 `issubclass()` 的結果。

### 參考解答

```python
class Employee:
    def __init__(self, name, base_salary):
        self.name = name
        self.base_salary = base_salary

    def annual_pay(self):
        return self.base_salary * 12

class Manager(Employee):
    def __init__(self, name, base_salary, bonus):
        super().__init__(name, base_salary)
        self.bonus = bonus

    def annual_pay(self):
        return super().annual_pay() + self.bonus

emp = Employee("小明", 50000)
mgr = Manager("小華", 80000, 120000)

print(emp.name, emp.annual_pay())       # 小明 600000
print(mgr.name, mgr.annual_pay())       # 小華 1080000
print(isinstance(mgr, Employee))        # True
print(isinstance(emp, Manager))         # False
print(issubclass(Manager, Employee))    # True
```

## 自訂疊代器 vs. 產生器雙版本

### 題目

請分別用兩種方式產出「小於或等於 `limit` 的非負偶數（`0, 2, 4, ...`）」：
1. 疊代器類別 `EvenNumbers(limit)`（實作 `__iter__()` 與 `__next__()`）。
2. 產生器函式 `even_numbers(limit)`（使用 `yield`）。
3. 再用一行**產生器運算式**計算 `0` 到 `100` 之間所有偶數的總和。

### 參考解答

```python
class EvenNumbers:
    def __init__(self, limit):
        self.limit = limit
        self.current = 0

    def __iter__(self):
        return self

    def __next__(self):
        if self.current > self.limit:
            raise StopIteration
        value = self.current
        self.current += 2
        return value

def even_numbers(limit):
    current = 0
    while current <= limit:
        yield current
        current += 2

print(list(EvenNumbers(10)))                           # [0, 2, 4, 6, 8, 10]
print(list(even_numbers(10)))                          # [0, 2, 4, 6, 8, 10]
print(sum(n for n in range(101) if n % 2 == 0))        # 2550
```
