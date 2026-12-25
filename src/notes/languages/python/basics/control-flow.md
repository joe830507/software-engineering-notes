# 條件判斷與迴圈

## `if` / `elif` / `else` 陳述句

`if` 陳述句用來根據條件決定要執行哪一段程式區塊。`elif`（「else if」的縮寫）可以有零個或多個，`else` 則是選填的最後分支。

```python
x = int(input("請輸入一個整數："))

if x < 0:
    x = 0
    print("負數已重設為 0")
elif x == 0:
    print("零")
elif x == 1:
    print("單數 1")
else:
    print("大於 1")
```

> **重點說明**：
> - 條件會**由上而下依序檢查**，只要有一個分支成立並執行完，後續的 `elif` / `else` 就不會再被執行。
> - `if ... elif ...` 序列是許多語言中 `switch` / `case` 的替代寫法；若需複雜結構比對，請見「`match` 結構化模式比對」分頁。
> - Python 也支援簡短的**條件運算式（三元運算子）**，適合簡單二選一指派：
>   ```python
>   label = "偶數" if x % 2 == 0 else "奇數"
>   ```

## `for` 迴圈與 `range()` 函式

Python 的 `for` 迴圈與 C 或 JavaScript 的傳統計數型 `for` 不同，它會**直接依序走訪序列（如字串、串列）中的每一個元素**：

```python
words = ['cat', 'window', 'defenestrate']
for w in words:
    print(w, len(w))
```

輸出：

```text
cat 3
window 6
defenestrate 12
```

### 常見陷阱：不要在走訪時直接修改原集合

若在 `for` 迴圈中對**正在走訪的同一個串列**進行新增或刪除，很容易造成漏掉元素或甚至無窮迴圈。建議改走訪**副本**，或建立一個**新的集合**：

```python
# 策略一：走訪副本 words[:]，安全刪除原串列中的元素
words = ['cat', 'window', 'defenestrate']
for w in words[:]:
    if len(w) > 6:
        words.remove(w)
print(words)  # ['cat', 'window']

# 策略二：建立新串列收集保留項目（最推薦，邏輯最清晰）
words = ['cat', 'window', 'defenestrate']
short_words = []
for w in words:
    if len(w) <= 6:
        short_words.append(w)
print(short_words)  # ['cat', 'window']
```

### `range()` 函式：產生等差數列

需要重複執行固定次數或走訪數列時，使用內建的 `range()`：

| 呼叫形式 | 參數意義 | 產生的數列 |
| :--- | :--- | :--- |
| `range(stop)` | 從 `0` 到 `stop - 1` | `list(range(5))` → `[0, 1, 2, 3, 4]` |
| `range(start, stop)` | 從 `start` 到 `stop - 1`（**含頭不含尾**） | `list(range(5, 10))` → `[5, 6, 7, 8, 9]` |
| `range(start, stop, step)` | 指定遞增／遞減步長 | `list(range(0, 10, 3))` → `[0, 3, 6, 9]` |
| 負數步長 | 反向數列 | `list(range(-10, -100, -30))` → `[-10, -40, -70]` |

> **小知識**：`range(10)` 並**不是**真的立刻建立一個包含 10 個數字的串列，它回傳的是一個節省記憶體的**可疊代物件（iterable）**，只在被迴圈、`list()` 或 `sum()` 等函式實際取用時才依序產生數值：
> ```python
> print(range(10))      # range(0, 10)
> print(sum(range(4)))  # 0 + 1 + 2 + 3 = 6
> ```

若同時需要索引與元素，初學可先寫 `for i in range(len(a)):`（更道地的寫法是 [`enumerate()`](#/languages/python/data/looping)）：

```python
a = ['Mary', 'had', 'a', 'little', 'lamb']
for i in range(len(a)):
    print(i, a[i])
```

## 迴圈控制：`break`、`continue` 與迴圈的 `else` 子句

- **`break`**：立刻**跳出**目前最內層的 `for` 或 `while` 迴圈。
- **`continue`**：跳過本輪剩下的敘述，直接**進入下一輪**迴圈。
- **迴圈的 `else` 子句**：接在 `for` 或 `while` 後面，**只有在迴圈「正常跑完、沒有被 `break` 中斷」時才會執行**。

### `break` 與迴圈 `else` 經典範例：判斷質數

```python
for n in range(2, 10):
    for x in range(2, n):
        if n % x == 0:
            print(n, '等於', x, '*', n // x)
            break
    else:
        # 內層迴圈沒有被 break 中斷，代表沒找到任何因數
        print(n, '是質數')
```

執行結果（注意 `else` 對齊的是**內層 `for`**，不是 `if`！）：

```text
2 是質數
3 是質數
4 等於 2 * 2
5 是質數
6 等於 2 * 3
7 是質數
8 等於 2 * 4
9 等於 3 * 3
```

> **記憶口訣**：把迴圈的 `else` 讀作「**如果沒遇到 `break`（no break），就執行這段**」。在「搜尋目標、找不到時做後續處理」的情境非常實用；此規則同樣適用於 `while` 迴圈。

### `continue` 範例

```python
for num in range(2, 10):
    if num % 2 == 0:
        print("找到偶數", num)
        continue
    print("找到奇數", num)
```

## `pass` 佔位陳述句

`pass` 什麼事都不做。當語法上必須有敘述、但你暫時不需要執行任何動作時，就用 `pass` 佔位：

```python
def init_log():
    pass  # 待實作的函式骨架（沒有 pass 會引發 IndentationError）

class MyEmptyClass:
    pass  # 最小化的空類別
```

> **補充**：實務上也常見有人使用省略符號 `...`（Ellipsis）作為未實作函式的佔位符，但 `pass` 是最經典且語意明確的空陳述句。

## `match` 結構化模式比對（Python 3.10+）

`match` 陳述句會拿一個對象值與多個 `case` **模式**（pattern）依序比對，並只執行**第一個匹配成功**的區塊。它不只像傳統 `switch` 可以比對常數值，更能直接「拆解結構並取出裡面的變數」。

### 基本字面值、OR 模式 `|` 與萬用字元 `_`

```python
status = 404

match status:
    case 400:
        print("Bad request")
    case 401 | 403 | 404:  # 使用 | 合併多個模式
        print("Not allowed / Not found")
    case 418:
        print("I'm a teapot")
    case _:                # 萬用字元：匹配其餘所有情況
        print("其他狀態碼")
```

### 解包序列結構並綁定變數

```python
point = (0, 5)

match point:
    case (0, 0):
        print("原點")
    case (0, y):
        print("在 Y 軸上，y =", y)
    case (x, 0):
        print("在 X 軸上，x =", x)
    case (x, y):
        print("一般座標：", x, y)
    case _:
        print("這不是二維座標")
```

執行結果：`在 Y 軸上，y = 5`

### 加上守衛條件（Guard）

你可以在模式後方加上 `if` 條件。**只有模式匹配成功且守衛條件為真**時，該 `case` 才會執行：

```python
point = (3, 3)

match point:
    case (x, y) if x == y:
        print("在對角線上，x = y =", x)
    case (x, y):
        print("一般座標：", x, y)
```

> **使用 `match` 必記的 3 個細節**：
> 1. **`case _:` 要放在最後**：`_` 是萬用字元（保證成功匹配），放在它後面的 `case` 永遠不會被執行。
> 2. **裸變數名稱是「捕獲／綁定」而非「比對變數值」**：寫成 `case target:` 會把對象值**指派**給 `target`，並不是比較 `subject == target`！（要比較常數請用帶點號的屬性名稱，例如 `Enum` 成員。）
> 3. **版本要求**：`match` 語法自 **Python 3.10** 起才支援。此外，`match` 也能比對字典、物件類別與 `*rest` 序列，學完資料結構與物件導向後可再回頭查閱官方完整範例。
