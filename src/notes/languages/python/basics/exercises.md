# 基礎語法練習

先自己動手寫完、執行過，再切到「參考解答」核對。

## 命令列兩數運算腳本

### 題目

撰寫 `calc.py`，讓使用者透過命令列傳入兩個整數，例如 `python calc.py 17 3`，依序印出這兩個數的 `/`、`//`、`%` 與 `**` 運算結果。

### 參考解答

```python
import sys

x = int(sys.argv[1])
y = int(sys.argv[2])

print("除法 / ：", x / y)
print("整除 //：", x // y)
print("餘數 % ：", x % y)
print("次方 **：", x ** y)
```

執行 `python calc.py 17 3` 預期輸出：

```text
除法 / ： 5.666666666666667
整除 //： 5
餘數 % ： 2
次方 **： 4913
```

## 字串切片與原始字串

### 題目

1. 宣告變數 `lang = 'PythonProgramming'`，請用切片分別取出 `'Python'` 與 `'Programming'`，並組合成 `'Programming-Python'` 印出。
2. 使用原始字串正確印出 `C:\Users\new_user\docs`（不可發生換行）。

### 參考解答

```python
lang = 'PythonProgramming'
result = lang[6:] + '-' + lang[:6]
print(result)

path = r'C:\Users\new_user\docs'
print(path)
```

預期輸出：

```text
Programming-Python
C:\Users\new_user\docs
```

## 串列淺拷貝實驗

### 題目

建立 `nums = [10, 20, 30]`，請分別建立：
- `alias = nums`（直接指派）
- `copy_nums = nums[:]`（切片淺拷貝）

將 `alias` 第一個元素改為 `99`，並在 `copy_nums` 尾端新增 `40`。最後印出三個串列，觀察差異並說明原因。

### 參考解答

```python
nums = [10, 20, 30]
alias = nums
copy_nums = nums[:]

alias[0] = 99
copy_nums.append(40)

print("nums     :", nums)       # [99, 20, 30]（與 alias 指向同一物件）
print("alias    :", alias)      # [99, 20, 30]
print("copy_nums:", copy_nums)  # [10, 20, 30, 40]（獨立的外層副本）
```

## 收集費氏數列到串列中

### 題目

改寫費氏數列程式，使用 `while` 迴圈與 `.append()`，將**所有小於 100** 的費氏數存入串列 `fibs`，最後印出整個串列以及它總共有幾項（使用 `len()`）。

### 參考解答

```python
fibs = []
a, b = 0, 1
while a < 100:
    fibs.append(a)
    a, b = b, a + b

print("費氏數列：", fibs)
print("總項數：", len(fibs))
```

預期輸出：

```text
費氏數列： [0, 1, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89]
總項數： 12
```

## 質數判斷函式與迴圈 `else`

### 題目

撰寫函式 `is_prime(n: int) -> bool`，使用 `for` 迴圈搭配 `break` 與迴圈 `else` 判斷 `n` 是否為質數（提示：`n < 2` 直接回傳 `False`），最後印出 `2` 到 `30` 之間所有質數。

### 參考解答

```python
def is_prime(n: int) -> bool:
    """判斷整數 n 是否為質數。"""
    if n < 2:
        return False
    for x in range(2, n):
        if n % x == 0:
            break
    else:
        return True  # 迴圈沒有被 break 中斷，代表找不到任何因數
    return False

primes = []
for num in range(2, 31):
    if is_prime(num):
        primes.append(num)
print("2~30 的質數：", primes)
```

也可以不寫函式，直接用巢狀迴圈搭配 `else` 找出 `2` 到 `30` 的質數：

```python
primes = []
for n in range(2, 31):
    for x in range(2, n):
        if n % x == 0:
            break
    else:
        primes.append(n)
print("2~30 的質數：", primes)
```

預期輸出：

```text
2~30 的質數： [2, 3, 5, 7, 11, 13, 17, 19, 23, 29]
```

## `match` 簡易指令解析器

### 題目

撰寫函式 `run_command(cmd)`（Python 3.10+），接收一個指令串列並回傳對應訊息：
- `["quit"]` → `"結束程式"`
- `["move", 0, 0]` → `"留在原地"`（提示：使用守衛 `if`）
- `["move", x, y]` → `"移動到 (x, y)"`
- `["say", *words]` → 將後方所有文字以空白串接回傳（提示：`" ".join(words)`）
- 其他 → `"未知指令"`

### 參考解答

```python
def run_command(cmd):
    """解析簡易文字指令串列。"""
    match cmd:
        case ["quit"]:
            return "結束程式"
        case ["move", x, y] if x == 0 and y == 0:
            return "留在原地"
        case ["move", x, y]:
            return "移動到 (" + str(x) + ", " + str(y) + ")"
        case ["say", *words]:
            return " ".join(words)
        case _:
            return "未知指令"

print(run_command(["move", 0, 0]))
print(run_command(["move", 3, 5]))
print(run_command(["say", "Hello", "Python"]))
print(run_command(["quit"]))
print(run_command(["jump"]))
```

預期輸出：

```text
留在原地
移動到 (3, 5)
Hello Python
結束程式
未知指令
```

## `*args`、僅限關鍵字參數與參數解包

### 題目

設計一個結帳函式 `calc_total(*prices, discount=0.0, tax_rate=0.05)`：
1. `*prices` 接收任意數量的商品價格。
2. `discount`（折價金額）與 `tax_rate`（稅率）因為在 `*prices` 之後，天然就是**僅限關鍵字參數**。
3. 計算邏輯為 `(加總金額 - discount) * (1 + tax_rate)`，並回傳 `round(..., 2)` 的結果。
4. 另外建立串列 `cart = [50, 50, 100]`，練習用 `*cart` 解包呼叫。

### 參考解答

```python
def calc_total(*prices, discount=0.0, tax_rate=0.05):
    """計算商品總價（先扣除折價金額，再加計稅率）。"""
    subtotal = sum(prices) - discount
    return round(subtotal * (1 + tax_rate), 2)

print(calc_total(100, 200, discount=50))     # 262.5
print(calc_total(100, 200, tax_rate=0.0))    # 300.0

cart = [50, 50, 100]
print(calc_total(*cart))                     # 210.0
```

## `lambda` 排序與風格檢查

### 題目

給定 `words = ['banana', 'pie', 'apple', 'fig', 'cherry']`，請使用 `.sort()` 與 `lambda` 依照**字串長度由短到長**排序並印出（確認結果是否保持同長度單字的原始順序）。

### 參考解答

```python
words = ['banana', 'pie', 'apple', 'fig', 'cherry']
words.sort(key=lambda w: len(w))
print(words)
```

預期輸出：

```text
['pie', 'fig', 'apple', 'banana', 'cherry']
```

（Python 的排序是「穩定排序」，因此長度同為 3 的 `'pie'`、`'fig'` 與同為 6 的 `'banana'`、`'cherry'` 會維持原本的相對順序。）
