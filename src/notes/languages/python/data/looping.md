# 迴圈技巧與比較規則

## `enumerate()`：同時取得索引與值

善用 Python 內建的疊代工具，可以讓 `for` 迴圈更短、更安全、也更不容易出錯。

與其寫 `for i in range(len(seq)):` 再去讀 `seq[i]`，直接使用 `enumerate()` 會清楚得多：

```python
games = ['tic', 'tac', 'toe']
for i, v in enumerate(games):
    print(i, v)
```

輸出：

```text
0 tic
1 tac
2 toe
```

需要從 `1` 開始編號（例如印出排行榜）時，只需加上 `start=1`：

```python
for rank, name in enumerate(['Alice', 'Bob', 'Carol'], start=1):
    print("第", rank, "名：", name)
```

## `zip()`：同時走訪多個序列

使用 `zip()` 可以將多個序列中**相同位置的元素配對**成元組，一起走訪：

```python
questions = ['name', 'quest', 'favorite color']
answers = ['lancelot', 'the holy grail', 'blue']

for q, a in zip(questions, answers):
    print("What is your", q, "? It is", a, ".")
```

輸出：

```text
What is your name ? It is lancelot .
What is your quest ? It is the holy grail .
What is your favorite color ? It is blue .
```

> **重要細節**：
> - 當序列長度不同時，`zip()` 預設會在**最短的序列耗盡時停止**（多出的元素會被靜默忽略）。
> - **Python 3.10+** 可加上 `strict=True`（例如 `zip(a, b, strict=True)`），若長度不一致會主動引發 `ValueError`，能提早揪出資料對不齊的 bug。
> - 若想「補齊」較短的序列，可使用標準函式庫的 `itertools.zip_longest()`（見 [`itertools`](#/languages/python/stdlib/advanced)）。
> - 實用技巧：快速將兩個串列合成字典 → `dict(zip(questions, answers))`。

## `reversed()` 與 `sorted()`：反向與排序走訪

### `reversed()`：反向走訪

```python
for i in reversed(range(1, 10, 2)):
    print(i)
```

輸出：`9`、`7`、`5`、`3`、`1`（依序換行）。`reversed()` 回傳反向疊代器，不會修改原序列。

### `sorted()`：產生排序後的「新串列」

`sorted()` 可以作用在**任何可疊代物件**（串列、元組、集合、字典鍵等），並回傳一個**全新的已排序串列**，完全不會動到原本的資料：

```python
basket = ['apple', 'orange', 'apple', 'pear', 'orange', 'banana']

# 單純排序走訪（保留重複）
for f in sorted(basket):
    print(f)

print("---")

# 搭配 set()：去重複後再依序走訪（超經典組合！）
for f in sorted(set(basket)):
    print(f)
```

第二段輸出：

```text
apple
banana
orange
pear
```

| 比較項目 | `lst.sort()` | `sorted(iterable)` |
| :--- | :--- | :--- |
| 適用型別 | 僅限 `list` | 任何可疊代物件（`list`、`tuple`、`set`、`dict` 等） |
| 是否修改原物件 | ✅ 是（原地排序） | ❌ 否（保留原物件） |
| 回傳值 | `None` | 排好序的**新 `list`** |

## 走訪字典的正確方式

```python
knights = {'gallahad': 'the pure', 'robin': 'the brave'}

# 同時取得鍵與值：使用 .items()
for k, v in knights.items():
    print(k, v)
```

- 只走訪鍵：`for k in knights:`（或 `knights.keys()`）
- 只走訪值：`for v in knights.values():`
- 同時走訪鍵與值：`for k, v in knights.items():`

## 走訪時避免原地修改（建立新串列）

呼應[條件判斷與迴圈](#/languages/python/basics/control-flow)的提醒：當你想在走訪時過濾資料，**建立一個新串列**永遠比邊走訪邊刪除更簡單且安全：

```python
import math

raw_data = [56.2, float('NaN'), 51.7, 55.3, 52.5, float('NaN'), 47.8]
filtered_data = []
for value in raw_data:
    if not math.isnan(value):
        filtered_data.append(value)

print(filtered_data)  # [56.2, 51.7, 55.3, 52.5, 47.8]

# 也可以寫成簡潔的串列生成式：
filtered_data = [v for v in raw_data if not math.isnan(v)]
```

## 進階條件式特性

1. **成員測試與身分測試**
   - `in` / `not in`：檢查值是否存在於容器（序列、集合、字典鍵）中。
   - `is` / `is not`：檢查兩個運算元是否為**記憶體中的同一個物件**（最常用於 `x is None` 與 `x is not None`；比較數值或字串內容相等請用 `==`）。
2. **串接比較（Chained Comparisons）**
   - Python 支援將比較運算子直接串接：例如 `a < b == c` 會檢查 `a` 是否小於 `b`，**且** `b` 是否等於 `c`（而且 `b` 只會被求值一次）。
3. **布林運算子的短路求值（Short-Circuiting）與回傳值**
   - `not` 優先度最高，`and` 次之，`or` 最低（例如 `A and not B or C` 等價於 `(A and (not B)) or C`）。
   - `and` 與 `or` 是由左至右求值，一旦結果已確定就立刻停止（短路），並且**回傳最後一個被求值的運算元本身**（不一定是 `True` 或 `False`！）：

   ```python
   string1, string2, string3 = '', 'Trondheim', 'Hammer Dance'
   non_null = string1 or string2 or string3
   print(non_null)  # 'Trondheim'（第一個真值字串）
   ```

4. **海象運算子（`:=`，Python 3.8+）**
   - 在 Python 中，一般的指派 `=` 不能寫在運算式或 `if` / `while` 條件裡（可防止把 `==` 誤打成 `=` 的 bug）。若確實需要在條件式中同時指派與取值，可以使用海象運算子 `:=`（例如 `if (n := len(items)) > 10:`）。

## 序列與其他型別的比較規則

相同型別的序列物件（`list`、`tuple`、`str`）支援**字典序**（Lexicographical Ordering）比較：

1. 先比較第 0 個元素；若不同，就由它們決定結果。
2. 若相同，再依序比較第 1 個、第 2 個……直到找出第一個不同的元素。
3. 若一個序列是另一個序列的前綴，**較短的序列較小**。
4. 若所有對應元素都相等且長度相同，兩個序列相等。

```python
print((1, 2, 3) < (1, 2, 4))                    # True
print([1, 2, 3] < [1, 2, 4])                    # True
print('ABC' < 'C' < 'Pascal' < 'Python')        # True（依字元 Unicode 編碼順序）
print((1, 2, 3, 4) < (1, 2, 4))                 # True（第 3 個元素 3 < 4 就決定了）
print((1, 2) < (1, 2, -1))                      # True（前者是後者的前綴）
print((1, 2, 3) == (1.0, 2.0, 3.0))             # True（數值相等即相等）
print((1, 2, ('aa', 'ab')) < (1, 2, ('abc', 'a'), 4))  # True（巢狀遞迴比較）
```

> **注意**：使用 `<` 或 `>` 比較**無法排序的混合型別**（例如 `1 < '2'` 或 `(1, 2) < [1, 2]`）會引發 `TypeError`。
