# 疊代器與產生器

我們每天都在寫 `for x in data:`，但你有想過 Python 究竟是怎麼依序走訪字串、串列、字典、集合，甚至檔案的每一行的嗎？答案就是**疊代器協定（Iterator Protocol）**。

## 疊代器（Iterators）：`__iter__()` 與 `__next__()`

### 先分清楚：可疊代物件（Iterable） vs. 疊代器（Iterator）

| 概念 | 必須實作的方法 | 常見例子 | 特性 |
| :--- | :--- | :--- | :--- |
| **可疊代物件（Iterable）** | `__iter__()`（回傳一個疊代器） | `list`、`tuple`、`str`、`dict`、`set`、`range` | 可以丟進 `for` 迴圈；多數可重複走訪 |
| **疊代器（Iterator）** | `__iter__()`（回傳 `self`）**且** `__next__()`（回傳下一個值，沒值時引發 `StopIteration`） | `iter([1, 2])`、產生器物件、自訂疊代器 | 記錄目前走訪位置，**只能往前走、耗盡後就沒了** |

> 每個疊代器都是可疊代物件，但**可疊代物件不一定是疊代器**！例如 `nums = [1, 2, 3]` 不能直接呼叫 `next(nums)`（會引發 `TypeError: 'list' object is not an iterator`）。

### `for` 迴圈背後的運作機制

當你寫下：

```python
for char in "abc":
    print(char)
```

Python 實際上在背後做的事情等價於：

```python
it = iter("abc")       # 呼叫 "abc".__iter__() 取得疊代器
while True:
    try:
        char = next(it)  # 呼叫 it.__next__() 取得下一個元素
    except StopIteration:
        break            # 收到 StopIteration 就正常結束迴圈
    print(char)
```

（若你先用 `next()` 手動示範，最後一次沒有元素時就會看到 `StopIteration` 例外。）

### 實作自己的疊代器類別

只要實作 `__iter__()` 與 `__next__()`，就能讓自訂類別支援 `for` 迴圈。以下是官方教學經典的反向走訪類別 `Reverse`：

```python
class Reverse:
    """用於反向走訪序列的疊代器類別。"""

    def __init__(self, data):
        self.data = data
        self.index = len(data)

    def __iter__(self):
        return self

    def __next__(self):
        if self.index == 0:
            raise StopIteration
        self.index -= 1
        return self.data[self.index]

rev = Reverse("spam")
for char in rev:
    print(char)
# 依序輸出：m、a、p、s

# 注意：這個疊代器已經耗盡了！再走訪一次不會有任何輸出
print(list(rev))  # []
```

> **設計小提醒**：因為 `Reverse.__iter__()` 直接回傳 `self`，它同時是容器也是單次疊代器，走訪完 `self.index` 停在 `0` 就空了。如果你希望自訂容器能被 `for` **重複走訪很多次**，可以把 `__iter__()` 改寫成「每次都回傳一個全新的疊代器物件（或產生器）」。

## 產生器（Generators）：`yield` 關鍵字

自己寫一個疊代器類別要定義 `__init__`、`__iter__`、`__next__`，還要手動管理 `self.index` 與 `raise StopIteration`，程式碼相當囉嗦。

**產生器**（Generator）是最優雅的解法：**寫起來像一般函式，但用 `yield` 取代 `return` 吐出資料！**

```python
def reverse(data):
    """反向產生序列元素的產生器函式。"""
    for index in range(len(data) - 1, -1, -1):
        yield data[index]

for char in reverse("golf"):
    print(char)
# 依序輸出：f、l、o、g
```

同樣的功能，從 `Reverse` 類別的十幾行直接濃縮成短短 3 行核心程式碼！

### 產生器為什麼這麼強大？

1. **呼叫時不會立刻跑完**：呼叫 `gen = reverse("golf")` 只會回傳一個 **generator 物件**（它本身就是疊代器），函式本體要等到第一次 `next(gen)` 或進入 `for` 迴圈才會開始執行。
2. **自動暫停與保存狀態**：每次執行到 `yield value` 時，函式會把 `value` 交給呼叫端並**原地暫停**，自動記住所有區域變數與執行行數；下次呼叫 `next()` 就從下一行繼續。
3. **自動引發 `StopIteration`**：當函式自然結束（或碰到沒有值的 `return`），Python 會自動幫你引發 `StopIteration`。
4. **惰性求值（Lazy Evaluation）**：一次只計算並產出「當下需要的那一筆」資料，**不用先把全部結果塞進記憶體**，非常適合處理大檔案或甚至「**無限序列**」：

```python
def fibonacci():
    """無限費氏數列產生器。"""
    a, b = 0, 1
    while True:
        yield a
        a, b = b, a + b

fib = fibonacci()
first_ten = [next(fib) for _ in range(10)]
print(first_ten)
# [0, 1, 1, 2, 3, 5, 8, 13, 21, 34]
```

> **注意**：對無限產生器千萬不要呼叫 `list(fibonacci())`，否則程式會不斷配置記憶體直到耗盡！

### `return` vs. `yield` 比較表

| 比較項目 | 一般函式（`return`） | 產生器函式（`yield`） |
| :--- | :--- | :--- |
| 呼叫後的回傳值 | 直接執行並回傳最終結果 | 回傳一個 **generator 物件**（尚未開始執行本體） |
| 執行次數 | 呼叫一次從頭跑到尾，結束後清空區域變數 | 每次 `next()` 執行到下一個 `yield` 暫停，**保留區域狀態** |
| 記憶體佔用 | 若回傳大串列，須一次佔用完整記憶體 | 一次只保留一筆，極省記憶體 |
| 結束方式 | 執行 `return` 或到函式結尾 | 函式結束時自動引發 `StopIteration` |

## 產生器運算式（Generator Expressions）

如果邏輯很簡單，你甚至不必用 `def` 寫產生器函式，只要把**串列生成式（List Comprehension）的中括號 `[...]` 改成小括號 `(...)`**，就是**產生器運算式（Generator Expression）**：

```python
# 串列生成式：立刻算出全部 100 萬個平方數並存進記憶體
squares_list = [x * x for x in range(1_000_000)]

# 產生器運算式：只建立一個「需要時才現算」的產生器物件
squares_gen = (x * x for x in range(1_000_000))
```

搭配 `sys.getsizeof()` 就能感受差距（以下為 64 位元 Python 3.14 實測，數值會隨版本略有差異）：

```python
import sys

print(sys.getsizeof(squares_list))  # 8448728 bytes（約 8 MB！）
print(sys.getsizeof(squares_gen))   # 208 bytes（幾乎不佔記憶體！）
```

### 直接傳入函式時，可省略外層括號

當產生器運算式是函式呼叫的**唯一引數**時，不需要寫兩層括號：

```python
# 計算 0~9 的平方總和（官方教學範例）
print(sum(i * i for i in range(10)))   # 285

# 搭配 zip() 計算內積
xvec = [10, 20, 30]
yvec = [7, 5, 3]
print(sum(x * y for x, y in zip(xvec, yvec)))  # 260

# 搭配 any() / all() 享受短路提早結束的好處
nums = [1, 3, 5, 8, 9]
print(any(n % 2 == 0 for n in nums))   # True（檢查到 8 就停了，不會繼續算 9）
```

### 串列生成式 vs. 產生器運算式比較表

| 比較項目 | 串列生成式 `[...]` | 產生器運算式 `(...)` |
| :--- | :--- | :--- |
| 求值時機 | 立即（Eager），建立時算完所有元素 | 惰性（Lazy），走訪時逐筆計算 |
| 記憶體佔用 | 與資料量成正比（O(n)） | 固定常數（O(1)） |
| 能否重複走訪 | ✅ 可以 | ❌ **只能走訪一次**（耗盡後為空） |
| 支援 `len()` / 索引 / 切片 | ✅ 支援 | ❌ 不支援（會引發 `TypeError`） |
| 推薦使用情境 | 資料量不大、需要重複使用或隨機存取 | 資料量大、只需單次掃描或搭配 `sum()` / `max()` / `any()` |

```python
# ⚠️ 單次耗盡提醒
g = (x for x in range(3))
print(list(g))   # [0, 1, 2]
print(list(g))   # []（已經走訪過一次，空了！）
```
