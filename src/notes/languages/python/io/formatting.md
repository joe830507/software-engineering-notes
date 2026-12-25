# 輸出格式化

我們已經用過 `print()` 輸出基本內容；但實務上往往需要對齊欄位、控制小數位數、補零或輸出易於除錯的格式。在介紹各種格式化語法前，先了解 Python 把物件轉成字串的兩種基本方式。

## `str()` 與 `repr()` 的差異

- **`str()`**：產生適合**人類閱讀**的字串表示法。
- **`repr()`**：產生適合**直譯器／開發者除錯**的精確表示法（通常包含引號與跳脫字元，理想情況下可直接作為合法的 Python 程式碼）。

```python
s = 'Hello, world.'
print(str(s))       # Hello, world.
print(repr(s))      # 'Hello, world.'

hello = 'hello, world\n'
print(str(hello))   # 實際換行
print(repr(hello))  # 'hello, world\n'（明確看到 \n 跳脫字元）
```

> **補充**：對數字或串列等物件，`str()` 與 `repr()` 的輸出常常相同；但對字串而言，`repr()` 會保留外層引號與跳脫字元，能清楚分辨 `123`（整數）與 `'123'`（字串），以及看不見的空白或換行字元。

## 格式化字串字面值（f-strings，`f"{var}"`）— 現代 Python 首選

**f-string**（Formatted String Literal）是 Python 3.6 引入的語法，只要在引號（包含三引號）前加上 `f` 或 `F`，就能在 `{}` 內直接嵌入變數或運算式。它的語法最簡潔、可讀性最高、效能也最佳，是**現代 Python 的首選方式**。

### 基本變數與運算式嵌入

```python
import math

year = 2026
event = 'PyCon'
print(f'{year} 年的 {event} 活動')       # 2026 年的 PyCon 活動
print(f'圓周率近似於 {math.pi:.3f}。')   # 圓周率近似於 3.142。
```

### 控制欄位寬度與對齊

在運算式後加上冒號 `:` 與格式規格（Format Specification），即可排版整齊的表格：

```python
table = {'Sjoerd': 4127, 'Jack': 4098, 'Dcab': 7678}
for name, phone in table.items():
    print(f'{name:10} ==> {phone:10d}')
```

輸出結果（字串預設靠左對齊，數字預設靠右對齊）：

```text
Sjoerd     ==>       4127
Jack       ==>       4098
Dcab       ==>       7678
```

### 常用格式規格速查表

| 格式寫法 | 用途說明 | 範例 | 輸出 |
| :--- | :--- | :--- | :--- |
| `:.2f` | 固定小數點位數（四捨六入五成雙） | `f'{3.14159:.2f}'` | `'3.14'` |
| `:,` | 加上千分位逗號 | `f'{1234567:,}'` | `'1,234,567'` |
| `:.1%` | 轉為百分比並指定小數點位數 | `f'{0.856:.1%}'` | `'85.6%'` |
| `:04d` | 整數左側補零至寬度 4 | `f'{7:04d}'` | `'0007'` |
| `:<6` | 靠左對齊、總寬度 6 | `f'{"hi":<6}'` | `'hi    '` |
| `:>6` | 靠右對齊、總寬度 6 | `f'{"hi":>6}'` | `'    hi'` |
| `:^6` | 置中對齊、總寬度 6 | `f'{"hi":^6}'` | `'  hi  '` |
| `:10d` | 十進位整數、最小寬度 10 | `f'{42:10d}'` | `'        42'` |

### 轉換修飾子（`!a`、`!s`、`!r`）

在格式化前先對值呼叫轉換函式：
- `!s`：套用 `str()`（字串預設行為）
- `!r`：套用 `repr()`（除錯時非常實用）
- `!a`：套用 `ascii()`（將非 ASCII 字元轉為 `\uXXXX` 跳脫碼）

```python
animals = 'eels'
print(f'My hovercraft is full of {animals}.')     # My hovercraft is full of eels.
print(f'My hovercraft is full of {animals!r}.')   # My hovercraft is full of 'eels'.
```

### 除錯神器：`=` 修飾子（Python 3.8+）

在運算式後面加上 `=`，f-string 會自動展開成「**運算式文字=值**」（預設使用 `repr()`），不必重複打兩次變數名稱：

```python
bugs = 'roaches'
count = 13
area = 'living room'
print(f'{bugs=} {count=} {area=}')
# bugs='roaches' count=13 area='living room'
```

> **版本提醒**：Python 3.12 起，f-string 的 `{}` 內部放寬限制，允許使用與外層相同的引號、多行運算式與反斜線（例如 `f"{'\n'.join(items)}"`）。若專案需相容 Python 3.11 以前的版本，則避免在 `{}` 內使用反斜線與重複引號。

## 字串 `format()` 方法

在 f-string 出現前，`str.format()` 是主流的格式化工具；現今則常用於「**先把模板字串存成變數（或從設定檔讀入），稍後才填入資料**」的情境。

### 基本位置與關鍵字用法

```python
# 空大括號會依序填入參數
print('We are the {} who say "{}!"'.format('knights', 'Ni'))
# We are the knights who say "Ni!"

# 透過索引指定順序
print('{0} and {1}'.format('spam', 'eggs'))  # spam and eggs
print('{1} and {0}'.format('spam', 'eggs'))  # eggs and spam

# 透過關鍵字名稱填入
print('這份 {food} 非常 {adjective}。'.format(food='拉麵', adjective='美味'))
# 這份 拉麵 非常 美味。
```

### 搭配字典資料

```python
table = {'Sjoerd': 4127, 'Jack': 4098, 'Dcab': 8637678}

# 寫法一：用 ** 將字典解包成關鍵字引數（最直覺）
print('Jack: {Jack:d}; Sjoerd: {Sjoerd:d}; Dcab: {Dcab:d}'.format(**table))

# 寫法二：用索引語法直接存取字典鍵
print('Jack: {0[Jack]:d}; Sjoerd: {0[Sjoerd]:d}; Dcab: {0[Dcab]:d}'.format(table))
```

兩者輸出皆為：

```text
Jack: 4098; Sjoerd: 4127; Dcab: 8637678
```

### 延後套用模板的實用場景

```python
template = '親愛的 {name}，您的訂單 {order_id} 已出貨。'
print(template.format(name='小明', order_id='A001'))
print(template.format(name='小華', order_id='A002'))
```

## 手動格式化與舊式 `%` 格式化

除了 f-string 與 `.format()`，字串物件也內建幾個實用的單純對齊與補零方法：

| 方法 | 作用 | 範例 | 結果 |
| :--- | :--- | :--- | :--- |
| `s.rjust(width)` | 靠右對齊（預設補空白） | `'42'.rjust(5)` | `'   42'` |
| `s.ljust(width)` | 靠左對齊（預設補空白） | `'42'.ljust(5)` | `'42   '` |
| `s.center(width)` | 置中對齊（預設補空白） | `'hi'.center(6)` | `'  hi  '` |
| `s.zfill(width)` | 數字字串左側補零（**保留正負號**） | `'-3.14'.zfill(7)` | `'-003.14'` |

> **小特性**：上述方法如果字串原本就比 `width` 長，**不會截斷字串**，而是原樣回傳（例如 `'3.14159265359'.zfill(5)` 仍回傳 `'3.14159265359'`）。

手動格式化對齊表格範例：

```python
for x in range(1, 5):
    print(repr(x).rjust(2), repr(x * x).rjust(3), end=' ')
    print(repr(x * x * x).rjust(4))
```

輸出結果：

```text
 1   1    1
 2   4    8
 3   9   27
 4  16   64
```

> **補充：舊式 `%` 格式化（`printf` 風格）**
> 閱讀舊程式碼時仍常會看到 `'圓周率是 %5.3f。' % math.pi` 這類寫法。它的可讀性較差、也較容易因型別或元組參數出錯；新撰寫的 Python 程式請優先使用 **f-strings**（或模板情境下的 `.format()`）。
