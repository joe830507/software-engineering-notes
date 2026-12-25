# 元組、集合與字典

除了串列（`list`），Python 還內建了**元組**（`tuple`）、**集合**（`set`）與**字典**（`dict`）三大核心資料結構，以及用來刪除項目的 `del` 陳述句。

## `del` 陳述句

`del` 可以依照**索引**或**切片**移除串列中的項目（不會回傳被刪的值），也可以清空整個串列，甚至刪除整個變數名稱：

```python
a = [-1, 1, 66.25, 333, 333, 1234.5]

del a[0]         # 移除索引 0 的元素
print(a)         # [1, 66.25, 333, 333, 1234.5]

del a[2:4]       # 移除切片範圍的元素
print(a)         # [1, 66.25, 1234.5]

del a[:]         # 清空整個串列（a 變成 []）
print(a)         # []

del a            # 刪除變數名稱 a；之後再存取 a 會引發 NameError
```

> **補充**：`del` 也常用於刪除字典中的指定鍵（`del d['key']`）。
>
> **小比較**：
> - `del a[i]`：依索引刪除，**不回傳**值。
> - `a.pop(i)`：依索引刪除，**會回傳**被刪的值。
> - `a.remove(x)`：依**值**刪除第一個符合的元素，不回傳值。

## 元組（Tuples，`tuple`）與序列解包（Sequence Unpacking）

元組是另一種標準序列型別，與串列最大的差別在於元組是**不可變**（immutable）的，通常用來存放一組**異質資料**（例如一筆座標 `(x, y)`、一筆紀錄 `('Alice', 28, 'Engineer')`）或需要「不可被修改」的固定資料。

### 建立元組：真正起作用的是「逗號 `,`」

```python
# 元組打包（Tuple Packing）：小括號通常可省略
t = 12345, 54321, 'hello!'
print(t[0])    # 12345
print(t)       # (12345, 54321, 'hello!')

# 巢狀元組（建議加上小括號增加可讀性）
u = t, (1, 2, 3, 4, 5)
print(u)       # ((12345, 54321, 'hello!'), (1, 2, 3, 4, 5))

# 空元組：使用一對空小括號
empty = ()
print(len(empty))  # 0
```

### ⚠️ 單一元素元組陷阱（新手最常踩！）

要建立**只有 1 個元素**的元組，**結尾一定要加逗號 `,`**！

```python
not_a_tuple = ('hello')     # 沒有逗號：這只是加上括號的字串！
singleton = ('hello',)      # 或直接寫 singleton = 'hello',

print(type(not_a_tuple))    # <class 'str'>
print(type(singleton))      # <class 'tuple'>
print(len(singleton))       # 1
```

### 不可變性與「內含可變物件」

元組本身不支援原地替換元素：

```python
# t[0] = 88888  # TypeError: 'tuple' object does not support item assignment
```

但要注意：**不可變指的是「元組各個位置所指向的物件參照不能換」**；如果元組裡面裝的是串列等**可變物件**，該串列的內部內容仍然可以被修改：

```python
v = ([1, 2, 3], [3, 2, 1])
v[0].append(4)
print(v)  # ([1, 2, 3, 4], [3, 2, 1])
```

### 序列解包（Sequence Unpacking）

你可以把序列（元組、串列、字串等）的元素一次拆給左側對應數量的變數：

```python
t = (12345, 54321, 'hello!')
x, y, z = t
print(x, y, z)  # 12345 54321 hello!
```

- 左側變數數量必須與右側元素數量一致，否則會引發 `ValueError`。
- 實務上也可搭配 `*` 收集其餘元素（會打包成 `list`）：

```python
first, *middle, last = [10, 20, 30, 40, 50]
print(first)   # 10
print(middle)  # [20, 30, 40]
print(last)    # 50
```

> [交換變數](#/languages/python/basics/first-program)的寫法 `a, b = b, a`，背後其實就是結合了「元組打包」與「序列解包」！

## 集合（Sets，`set`）

集合是**無序（unordered）且不包含重複元素**的資料結構，常用來**去除重複值**、進行高速**成員測試**（`in`）以及執行數學集合運算。

### 建立集合與去重複

```python
basket = {'apple', 'orange', 'apple', 'pear', 'orange', 'banana'}
print(basket)                # {'orange', 'banana', 'pear', 'apple'}（重複已自動移除，順序不固定）

print('orange' in basket)    # True（快速成員測試）
print('crabgrass' in basket) # False
```

### ⚠️ 建立空集合一定要用 `set()`！

```python
empty_set = set()   # ✅ 正確：空集合
empty_dict = {}     # ❌ 這是空「字典」（dict），不是空集合！

print(type(empty_set))   # <class 'set'>
print(type(empty_dict))  # <class 'dict'>
```

### 集合數學運算（交集、聯集、差集、對稱差集）

```python
a = set('abracadabra')  # {'a', 'r', 'b', 'c', 'd'}
b = set('alacazam')     # {'a', 'l', 'c', 'z', 'm'}

print(a - b)  # 差集：在 a 但不在 b -> {'r', 'd', 'b'}
print(a | b)  # 聯集：在 a 或 b     -> {'a', 'c', 'r', 'd', 'b', 'm', 'z', 'l'}
print(a & b)  # 交集：同時在 a 和 b -> {'a', 'c'}
print(a ^ b)  # 對稱差集：只在其中一邊 -> {'r', 'd', 'b', 'm', 'z', 'l'}
```

| 運算 | 運算子 | 等價方法 | 說明 |
| :--- | :---: | :--- | :--- |
| 差集 | `a - b` | `a.difference(b)` | 屬於 `a` 但不屬於 `b` 的元素 |
| 聯集 | `a \| b` | `a.union(b)` | 屬於 `a` 或 `b` 的所有不重複元素 |
| 交集 | `a & b` | `a.intersection(b)` | 同時屬於 `a` 與 `b` 的元素 |
| 對稱差集 | `a ^ b` | `a.symmetric_difference(b)` | 僅屬於其中一個集合的元素 |

> **小知識**：運算子（如 `a | b`）要求兩邊都必須是集合；方法版本（如 `a.union(lst)`）則接受任何可疊代物件。集合亦支援**集合生成式**：
> ```python
> s = {x for x in 'abracadabra' if x not in 'abc'}
> print(s)  # {'r', 'd'}
> ```

> **限制提醒**：
> - 集合不支援索引與切片（`a[0]` 會引發 `TypeError`）。
> - 集合的元素必須是**可雜湊（hashable，通常是不可變型別）**，因此不能把 `list` 或 `dict` 放進 `set` 中。

## 字典（Dictionaries，`dict`）

字典以**鍵值對**（Key-Value）儲存資料：就像電話簿一樣，透過唯一的「鍵（key）」可以快速查出對應的「值（value）」。自 Python 3.7 起，字典保證**保留鍵的插入順序**。

### 鍵（Key）的規則

字典的鍵必須是**不可變**（可雜湊，hashable）的型別：
- ✅ 字串（`str`）、數字（`int` / `float`）、以及**內部只含不可變元素**的元組（如 `(1, 2)`）。
- ❌ 串列（`list`）、字典（`dict`）、集合（`set`），或是裡面包了串列的元組（如 `([1, 2], 3)`）。

### 基本鍵值對操作

```python
tel = {'jack': 4098, 'sape': 4139}
tel['guido'] = 4127           # 新增鍵值對
print(tel)                    # {'jack': 4098, 'sape': 4139, 'guido': 4127}
print(tel['jack'])            # 4098

del tel['sape']               # 刪除鍵值對
tel['irv'] = 4127
print(tel)                    # {'jack': 4098, 'guido': 4127, 'irv': 4127}

print(list(tel))              # ['jack', 'guido', 'irv']（依插入順序取得所有鍵）
print(sorted(tel))            # ['guido', 'irv', 'jack']（依鍵排序）
print('guido' in tel)         # True（注意：in 檢查的是「鍵」，不是值！）
print('jack' not in tel)      # False
```

### 安全讀取：使用 `.get()` 避免 `KeyError`

直接用 `tel['nobody']` 讀取不存在的鍵會引發 `KeyError`；改用 `.get(key, default)` 可以在找不到時回傳預設值（未指定預設值則回傳 `None`）：

```python
print(tel.get('jack'))         # 4098
print(tel.get('nobody'))       # None
print(tel.get('nobody', 0))    # 0
```

### 其他建立字典的方式與字典生成式

```python
# 用 dict() 搭配鍵值元組序列建立
d1 = dict([('sape', 4139), ('guido', 4127), ('jack', 4098)])

# 當鍵都是合法的識別字字串時，也可用關鍵字引數建立
d2 = dict(sape=4139, guido=4127, jack=4098)

# 字典生成式（Dictionary Comprehensions）
squares_dict = {x: x ** 2 for x in (2, 4, 6)}
print(squares_dict)  # {2: 4, 4: 16, 6: 36}
```

### 字典常用方法速查

| 方法 | 說明 |
| :--- | :--- |
| `d.get(k, default=None)` | 安全取得鍵 `k` 對應的值；不存在時回傳 `default` |
| `d.keys()` | 回傳所有鍵的檢視物件（view） |
| `d.values()` | 回傳所有值的檢視物件（view） |
| `d.items()` | 回傳所有 `(鍵, 值)` 元組的檢視物件（常用於 `for` 迴圈） |
| `d.pop(k[, default])` | 移除鍵 `k` 並回傳其值 |
| `d.update(other)` | 用另一字典或鍵值對批次更新（重複鍵會被覆蓋） |
| `d.setdefault(k, default=None)` | 若鍵 `k` 不存在，先設為 `default` 再回傳該值 |

## 四大內建集合型別比較總表

| 比較項目 | `list`（串列） | `tuple`（元組） | `set`（集合） | `dict`（字典） |
| :--- | :---: | :---: | :---: | :---: |
| 字面值語法 | `[1, 2, 3]` | `(1, 2, 3)` 或 `1, 2` | `{1, 2, 3}` | `{'a': 1, 'b': 2}` |
| 空集合寫法 | `[]` | `()` | **`set()`** | `{}` |
| 是否有序 | ✅ 是 | ✅ 是 | ❌ 否 | ✅ 是（保留插入順序，3.7+） |
| 是否可變 | ✅ 是 | ❌ 否 | ✅ 是 | ✅ 是 |
| 允許重複 | ✅ 是 | ✅ 是 | ❌ 否 | 鍵不可重複，值可以 |
| 支援索引存取 | ✅ 是 | ✅ 是 | ❌ 否 | 透過鍵存取 `d[k]` |
| 可當字典鍵／集合元素 | ❌ 否 | 僅當內部皆不可變 | ❌ 否 | ❌ 否 |
| 典型用途 | 同質、需增刪的資料清單 | 固定紀錄、座標、多值回傳 | 去重複、集合交聯差運算 | 快速鍵值查詢、計數與設定 |
