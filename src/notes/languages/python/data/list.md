# 串列進階

在[數字、字串與串列](#/languages/python/basics/types)我們學過串列的基本建立、索引、切片與 `.append()`。這一節將完整整理串列的進階操作與常見資料結構應用。

## 串列常用方法全覽

| 方法 | 用途說明 | 回傳值 |
| :--- | :--- | :--- |
| **`list.append(x)`** | 在串列**尾端**加入單一元素 `x`（等價於 `a[len(a):] = [x]`） | `None` |
| **`list.extend(iterable)`** | 將可疊代物件中的**所有元素**逐一附加到尾端（等價於 `a[len(a):] = iterable`） | `None` |
| **`list.insert(i, x)`** | 在索引 `i` 的位置**之前**插入元素 `x`（`insert(0, x)` 插在最前面） | `None` |
| **`list.remove(x)`** | 移除第一個值等於 `x` 的元素；若找不到則引發 `ValueError` | `None` |
| **`list.pop([i])`** | 移除並**回傳**索引 `i` 的元素；未指定 `i` 時預設移除最後一個 | 被移除的元素 |
| **`list.sort(*, key=None, reverse=False)`** | **原地**排序串列（可用 `key` 自訂依據、`reverse=True` 反向排序） | `None` |
| `list.clear()` | 移除串列中所有元素（等價於 `del a[:]`） | `None` |
| `list.index(x[, start[, end]])` | 回傳第一個值等於 `x` 的索引（可限定切片範圍）；找不到引發 `ValueError` | `int` |
| `list.count(x)` | 回傳 `x` 在串列中出現的次數 | `int` |
| `list.reverse()` | **原地**反轉串列元素的順序 | `None` |
| `list.copy()` | 回傳串列的一份淺拷貝（等價於 `a[:]`） | 新的 `list` |

### 綜合操作範例

```python
fruits = ['orange', 'apple', 'pear', 'banana', 'kiwi', 'apple', 'banana']

print(fruits.count('apple'))          # 2
print(fruits.count('tangerine'))      # 0
print(fruits.index('banana'))         # 3
print(fruits.index('banana', 4))      # 6（從索引 4 開始往後找）

fruits.reverse()
print(fruits)
# ['banana', 'apple', 'kiwi', 'banana', 'pear', 'apple', 'orange']

fruits.append('grape')
fruits.sort()
print(fruits)
# ['apple', 'apple', 'banana', 'banana', 'grape', 'kiwi', 'orange', 'pear']

last = fruits.pop()
print(last)                           # 'pear'
print(fruits)
# ['apple', 'apple', 'banana', 'banana', 'grape', 'kiwi', 'orange']
```

### ⚠️ 必記的 3 個串列方法細節

1. **原地修改方法會回傳 `None`**：
   `append()`、`extend()`、`insert()`、`remove()`、`clear()`、`sort()`、`reverse()` 都是**直接修改原串列**，回傳值是 `None`。不要寫成 `fruits = fruits.sort()`，否則 `fruits` 會變成 `None`！

   ```python
   nums = [3, 1, 2]
   bad = nums.sort()
   print(bad)   # None（原串列 nums 已被改成 [1, 2, 3]）
   ```

   （若想保留原串列並取得排好序的新串列，請改用內建函式 `sorted(nums)`，詳見[迴圈技巧](#/languages/python/data/looping)。）

2. **`append()` 與 `extend()` 的差異**：

   ```python
   a = [1, 2]
   a.append([3, 4])   # 把整個串列當成「1 個元素」塞進去
   print(a)           # [1, 2, [3, 4]]

   b = [1, 2]
   b.extend([3, 4])   # 把裡面的元素「逐一攤平」加到尾端
   print(b)           # [1, 2, 3, 4]
   ```

   > 注意：字串也是可疊代物件，因此 `b.extend("xy")` 會加入 `'x'` 與 `'y'` 兩個單字元，而不是 `"xy"` 整個字串。

3. **移除元素前可先確認是否存在**：
   `remove(x)` 找不到 `x` 時會直接引發 `ValueError`，不確定時可先寫 `if x in lst: lst.remove(x)`。

## 串列作為堆疊（Stack）與佇列（Queue）

### 堆疊（Stack）：後進先出（LIFO）

堆疊像一疊盤子：最後放上去的盤子會最先被拿走（**Last-In, First-Out**）。串列非常適合用來實作堆疊，因為尾端的新增與移除都是高效率的操作（攤提時間複雜度 O(1)）：

- 推入（Push）：`stack.append(x)`
- 彈出（Pop）：`stack.pop()`

```python
stack = [3, 4, 5]
stack.append(6)
stack.append(7)
print(stack)         # [3, 4, 5, 6, 7]

print(stack.pop())   # 7（最後放入的最先取出）
print(stack.pop())   # 6
print(stack)         # [3, 4, 5]
```

### 佇列（Queue）：先進先出（FIFO）

佇列像排隊買票：最先排進隊伍的人會最先離開（**First-In, First-Out**）。

> **效能陷阱**：雖然理論上能用串列實作佇列（`append()` + `pop(0)`），但串列在開頭插入或移除元素時，後方的**所有元素都必須往左或右移動一格**（時間複雜度 O(n)），資料量大時會明顯變慢。

實務上請改用標準函式庫的 **`collections.deque`**（雙端佇列，double-ended queue），它在**頭尾兩端**新增與移除元素都只需 O(1) 時間：

```python
from collections import deque

queue = deque(["Eric", "John", "Michael"])
queue.append("Terry")            # Terry 排到隊尾
queue.append("Graham")           # Graham 排到隊尾

print(queue.popleft())           # 'Eric'（最先排隊的先離開）
print(queue.popleft())           # 'John'
print(queue)                     # deque(['Michael', 'Terry', 'Graham'])
```

| 資料結構 | 原則 | 建議型別 | 新增（入列） | 移除（出列） |
| :--- | :--- | :--- | :--- | :--- |
| 堆疊（Stack） | 後進先出（LIFO） | `list` | `stack.append(x)` | `stack.pop()` |
| 佇列（Queue） | 先進先出（FIFO） | `collections.deque` | `queue.append(x)` | `queue.popleft()` |

## 串列生成式（List Comprehensions）

串列生成式提供一種簡潔且可讀性高的語法，用來「根據既有序列建立新串列」，常能把 4～5 行的 `for` 迴圈濃縮成一行。

### 基本寫法比較

建立一個包含 `0` 到 `9` 平方數的串列：

```python
# 寫法一：傳統 for 迴圈
squares = []
for x in range(10):
    squares.append(x ** 2)

# 寫法二：map() + lambda
squares = list(map(lambda x: x ** 2, range(10)))

# 寫法三：串列生成式（最簡潔且符合 Python 風格）
squares = [x ** 2 for x in range(10)]
print(squares)  # [0, 1, 4, 9, 16, 25, 36, 49, 64, 81]
```

> 註：在 Python 3 中，串列生成式擁有獨立的區域作用域，**不會**像早期版本那樣在外部留下迴圈變數 `x`。

### 常見語法結構一覽

| 結構形式 | 用途 | 範例 |
| :--- | :--- | :--- |
| `[expr for x in seq]` | 逐一轉換元素 | `[x * 2 for x in vec]` |
| `[expr for x in seq if cond]` | **篩選**符合條件的元素 | `[x for x in vec if x >= 0]` |
| `[a if cond else b for x in seq]` | 依條件決定**不同的輸出值**（條件運算式在 `for` 前面） | `['偶' if x % 2 == 0 else '奇' for x in range(4)]` |
| `[expr for x in s1 for y in s2 if cond]` | 多重迴圈組合或攤平 | `[(x, y) for x in [1, 2, 3] for y in [3, 1, 4] if x != y]` |

### 關鍵細節：多重 `for` 的順序

多重串列生成式的閱讀與執行順序，與展開後的傳統 `for` 迴圈**完全由上而下相同**：

```python
# 串列生成式
combs = [(x, y) for x in [1, 2, 3] for y in [3, 1, 4] if x != y]

# 完全等價於：
combs = []
for x in [1, 2, 3]:
    for y in [3, 1, 4]:
        if x != y:
            combs.append((x, y))

print(combs)
# [(1, 3), (1, 4), (2, 3), (2, 1), (2, 4), (3, 1), (3, 4)]
```

### 更多實用範例

```python
vec = [-4, -2, 0, 2, 4]

# 套用函式或方法
print([abs(x) for x in vec])               # [4, 2, 0, 2, 4]

freshfruit = ['  banana', '  loganberry ', 'passion fruit  ']
print([weapon.strip() for weapon in freshfruit])
# ['banana', 'loganberry', 'passion fruit']

# 建立「元組」時必須加上小括號！
print([(x, x ** 2) for x in range(6)])
# [(0, 0), (1, 1), (2, 4), (3, 9), (4, 16), (5, 25)]
# [x, x ** 2 for x in range(6)]  --> SyntaxError!

# 攤平二維串列
nested = [[1, 2, 3], [4, 5, 6], [7, 8, 9]]
flat = [num for elem in nested for num in elem]
print(flat)                                # [1, 2, 3, 4, 5, 6, 7, 8, 9]

# 放入較複雜的運算式
from math import pi
print([str(round(pi, i)) for i in range(1, 6)])
# ['3.1', '3.14', '3.142', '3.1416', '3.14159']
```

## 巢狀串列生成式（Nested List Comprehensions）

串列生成式最前面的「運算式」，本身也可以是另一個串列生成式。最經典的應用是**二維矩陣轉置（行列互換）**：

```python
matrix = [
    [1, 2, 3, 4],
    [5, 6, 7, 8],
    [9, 10, 11, 12],
]

transposed = [[row[i] for row in matrix] for i in range(4)]
print(transposed)
# [[1, 5, 9], [2, 6, 10], [3, 7, 11], [4, 8, 12]]
```

把外層與內層拆解開來，其實等價於：

```python
transposed = []
for i in range(4):
    transposed_row = []
    for row in matrix:
        transposed_row.append(row[i])
    transposed.append(transposed_row)
```

> **更道地的內建寫法（預告）**：搭配 [`zip()`](#/languages/python/data/looping) 與[`*` 參數解包](#/languages/python/basics/functions)，矩陣轉置甚至只需一行（不過每個橫列會是元組 `tuple`）：
> ```python
> print(list(zip(*matrix)))
> # [(1, 5, 9), (2, 6, 10), (3, 7, 11), (4, 8, 12)]
> ```

> **可讀性提醒**：串列生成式很好用，但如果超過兩層、或條件變得非常複雜，寧可改回清楚的多行 `for` 迴圈，不要為了追求「寫成一行」而犧牲可讀性。
