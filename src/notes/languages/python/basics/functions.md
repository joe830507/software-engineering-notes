# 函式

函式讓你把重複或具備獨立意義的邏輯封裝起來，給它一個好名字，之後就能重複呼叫。

## `def` 定義函式與 `return` 回傳值

使用 `def` 關鍵字定義函式，後方依序接「函式名稱」、「括號內的參數串列」與冒號 `:`，函式主體必須縮排。

```python
def fib(n):
    """印出小於 n 的費氏數列。"""
    a, b = 0, 1
    while a < n:
        print(a, end=' ')
        a, b = b, a + b
    print()

fib(2000)
# 0 1 1 2 3 5 8 13 21 34 55 89 144 233 377 610 987 1597
```

如果要讓函式把計算結果交回給呼叫端繼續使用，必須使用 `return`：

```python
def fib2(n):
    """回傳一個包含所有小於 n 的費氏數的串列。"""
    result = []
    a, b = 0, 1
    while a < n:
        result.append(a)
        a, b = b, a + b
    return result

f100 = fib2(100)
print(f100)  # [0, 1, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89]
```

> **重要特性**：
> - **沒有 `return`（或只寫光禿禿的 `return`）的函式，預設會回傳 `None`**：例如 `print(fib(0))` 最後會印出 `None`。
> - 執行 `return` 時函式會立刻結束，後方的程式碼不會再執行。
> - **區域作用域初步觀念**：函式內新建或指派的變數屬於該函式的區域命名空間（local scope），不會覆蓋外層同名變數；但若你傳入的是串列等**可變物件**並在函式內原地修改它（如 `.append()`），外部呼叫端會看到變化。

## 預設引數值與關鍵字引數

### 預設引數值（Default Argument Values）

你可以在參數後用 `=` 指定預設值，呼叫時就能省略這些引數：

```python
def ask_ok(prompt, retries=4, reminder='請再試一次！'):
    while True:
        reply = input(prompt)
        if reply in {'y', 'ye', 'yes'}:
            return True
        if reply in {'n', 'no', 'nop', 'nope'}:
            return False
        retries = retries - 1
        if retries < 0:
            raise ValueError('無效的使用者回應')
        print(reminder)
```

> 註：`in` 用來檢查某個值是否存在於序列或集合中；`{'y', 'ye', 'yes'}` 是[集合（set）](#/languages/python/data/tuple-set-dict)；`raise` 則用於[主動引發錯誤](#/languages/python/io/exceptions)。

呼叫方式非常彈性：

```python
ask_ok('確定要離開嗎？')
ask_ok('確定要覆寫檔案嗎？', 2)
ask_ok('確定要覆寫檔案嗎？', 2, '只能輸入 yes 或 no！')
```

### ⚠️ 預設引數的兩大經典陷阱

**陷阱 1：預設值只會在「函式定義當下」被求值一次！**

```python
i = 5

def f(arg=i):
    print(arg)

i = 6
f()  # 輸出 5，而不是 6！
```

**陷阱 2：千萬不要使用「可變物件（如 `[]`）」作為預設值！**

因為預設物件只建立一次，**每次呼叫函式都會共用同一個串列**，導致前一次的修改被保留下來：

```python
def f(a, L=[]):
    L.append(a)
    return L

print(f(1))  # [1]
print(f(2))  # [1, 2]  <-- 預期 [2]，卻累積了上次的 1！
print(f(3))  # [1, 2, 3]
```

**正確寫法**：預設值改設為 `None`，在函式內部判斷後再建立新串列（檢查 `None` 請使用 `is None`）：

```python
def f(a, L=None):
    if L is None:
        L = []
    L.append(a)
    return L

print(f(1))  # [1]
print(f(2))  # [2]
print(f(3))  # [3]
```

### 關鍵字引數（Keyword Arguments）

呼叫函式時可以使用 `參數名稱=值` 的形式傳遞，這能讓呼叫端不需死背參數順序，可讀性大幅提升：

```python
def parrot(voltage, state='a stiff', action='voom', type='Norwegian Blue'):
    print("-- 這隻鸚鵡不會", action, end=' ')
    print("即使你電牠", voltage, "伏特。")
    print("-- 美麗的羽毛，品種：", type)
    print("-- 牠現在是", state, "！")
```

合法與不合法的呼叫比較：

```python
# 合法呼叫
parrot(1000)                                          # 1 個位置引數
parrot(voltage=1000)                                  # 1 個關鍵字引數
parrot(voltage=1000000, action='VOOOOOM')             # 2 個關鍵字引數（可交換順序）
parrot(action='VOOOOOM', voltage=1000000)             # 同上
parrot('a million', 'bereft of life', 'jump')         # 3 個位置引數
parrot('a thousand', state='pushing up the daisies')  # 位置引數在前，關鍵字引數在後

# 不合法呼叫
# parrot()                       # TypeError：缺少必填參數 voltage
# parrot(voltage=5.0, 'dead')    # SyntaxError：關鍵字引數之後不能再放位置引數
# parrot(110, voltage=220)       # TypeError：同一個參數被重複給值
# parrot(actor='John Cleese')    # TypeError：未知的關鍵字引數
```

> **規則總結**：
> - 在函式**定義**時：沒有預設值的參數必須放在有預設值的參數之前。
> - 在函式**呼叫**時：位置引數必須全部放在關鍵字引數之前，且同一個參數不可重複給值。

## 特殊參數限制：僅限位置（`/`）與僅限關鍵字（`*`）

為了讓函式介面更清晰、避免未來改參數名稱破壞呼叫端，Python 允許在函式簽章中使用 `/` 和 `*` 限制參數的傳遞方式：

```text
def f(pos1, pos2, /, pos_or_kwd, *, kwd1, kwd2):
      -----------    ----------     ----------
        |             |                  |
        |        位置或關鍵字              |
        |                                - 僅限關鍵字
         -- 僅限位置
```

- **`/` 前面**的參數：**僅限位置（Positional-only）**，呼叫時不能寫成 `參數名=值`。
- **`/` 與 `*` 之間**（或未使用符號時）：位置或關鍵字皆可。
- **`*` 後面**的參數：**僅限關鍵字（Keyword-only）**，呼叫時**必須**寫成 `參數名=值`。

```python
def standard_arg(arg):
    print(arg)

def pos_only_arg(arg, /):
    print(arg)

def kwd_only_arg(*, arg):
    print(arg)

def combined_example(pos_only, /, standard, *, kwd_only):
    print(pos_only, standard, kwd_only)
```

呼叫測試：

```python
standard_arg(2)            # OK
standard_arg(arg=2)        # OK

pos_only_arg(1)            # OK
# pos_only_arg(arg=1)      # TypeError！

# kwd_only_arg(3)          # TypeError！
kwd_only_arg(arg=3)        # OK

combined_example(1, 2, kwd_only=3)            # OK
combined_example(1, standard=2, kwd_only=3)   # OK
# combined_example(pos_only=1, standard=2, kwd_only=3)  # TypeError！
```

#### 實戰價值：避免與 `**kwds` 的鍵名衝突

```python
# 若不加 /，傳入 foo(1, **{'name': 2}) 會引發 TypeError（參數名撞名）
def foo(name, /, **kwds):
    return 'name' in kwds

print(foo(1, **{'name': 2}))  # True
```

> **何時使用？**
> - 當參數名稱對呼叫者沒有意義、或你未來可能改名時 → 用 **僅限位置 `/`**。
> - 當參數名稱有助於閱讀（特別是布林開關或設定值）→ 用 **僅限關鍵字 `*`**。

## 任意引數串列（`*args` 與 `**kwargs`）與解包（Unpacking）

當函式需要接收**不固定數量**的引數時，可使用 `*` 與 `**` 打包（packing）：

- **`*args`**：把多出來的所有**位置引數**打包成一個 **tuple（元組，不可變序列）**。
- **`**kwargs`**：把多出來的所有**關鍵字引數**打包成一個 **dict（字典，鍵值對）**。

> `args` 與 `kwargs` 只是社群慣例命名，真正起作用的是前面的星號 `*` 與 `**`。詳見[元組、集合與字典](#/languages/python/data/tuple-set-dict)。

```python
def cheeseshop(kind, *arguments, **keywords):
    print("-- 請問有沒有", kind, "？")
    print("-- 抱歉，我們的", kind, "賣完了。")
    for arg in arguments:
        print(arg)
    print("-" * 40)
    for kw in keywords:
        print(kw, ":", keywords[kw])

cheeseshop(
    "Limburger",
    "It's very runny, sir.",
    "It's really very, VERY runny, sir.",
    shopkeeper="Michael Palin",
    client="John Cleese",
    sketch="Cheese Shop Sketch",
)
```

> **排序規則**：`*args` 必須放在一般位置參數之後；如果有 `**kwargs`，它必須是**最後一個**參數（放在 `*args` 之後的任何具名參數會自動變成僅限關鍵字參數）。

### 反向操作：在「呼叫端」解包引數（Unpacking）

如果資料已經放在串列／元組或字典中，可以在呼叫函式時用 `*` 與 `**` 把它們「拆開」傳入：

```python
# 用 * 解包串列或元組作為位置引數
args = [3, 6]
print(list(range(*args)))  # [3, 4, 5]（等同 range(3, 6)）

# 用 ** 解包字典作為關鍵字引數
d = {
    "voltage": "four million",
    "state": "bleedin' demised",
    "action": "VOOM",
}
parrot(**d)
```

### 打包 vs. 解包對照表

| 出現位置 | `*` 作用 | `**` 作用 |
| :--- | :--- | :--- |
| **函式定義** `def f(*args, **kwargs):` | **打包**：將多餘位置引數收進 `tuple` | **打包**：將多餘關鍵字引數收進 `dict` |
| **函式呼叫** `f(*seq, **mapping)` | **解包**：將序列元素展開成位置引數 | **解包**：將字典鍵值展開成關鍵字引數 |

## Lambda 匿名函式（`lambda`）

`lambda` 用來建立短小、單行的匿名函式，語法為：

```python
lambda 參數列表: 單一運算式
```

- 只能包含**單一運算式**（不能有多行陳述句，也不需要寫 `return`，運算式結果會自動回傳）。
- 常見用途是「當作引數傳給其他函式（例如排序 `key`）」或「回傳簡單的小函式」。

```python
# 用途一：回傳函式的小工廠
def make_incrementor(n):
    return lambda x: x + n

f = make_incrementor(42)
print(f(0))  # 42
print(f(1))  # 43

# 用途二：自訂排序依據（依每個元組的第 2 個元素排序）
pairs = [(1, 'one'), (2, 'two'), (3, 'three'), (4, 'four')]
pairs.sort(key=lambda pair: pair[1])
print(pairs)
# [(4, 'four'), (1, 'one'), (3, 'three'), (2, 'two')]
```

> **PEP 8 風格提醒**：不要把 `lambda` 直接指派給變數來代替 `def`（例如避免寫 `square = lambda x: x ** 2`）。若這個函式需要名字、邏輯較複雜或會重複使用，請乖乖使用 `def`。

## 文件字串（Docstrings）與函式註釋（Function Annotations）

### 文件字串（Docstrings）

放在函式（或模組、類別）主體**第一行**的三引號字串稱為文件字串，Python 會自動把它存進函式的 `__doc__` 屬性，並供 `help()` 與編輯器懸停提示顯示。

官方撰寫慣例：
1. **第 1 行**：簡短摘要，直接說明函式做什麼，不要重複函式名稱與簽章（英文以大寫開頭、句點結尾）。
2. 若需補充詳細說明：**第 2 行留白**，從第 3 行開始寫參數、回傳值與細節。

```python
def my_function():
    """Do nothing, but document it.

    No, really, it doesn't do anything.
    """
    pass

print(my_function.__doc__)
```

### 函式註釋（Function Annotations）

函式註釋可以為**參數**與**回傳值**附加中繼資料（最常用於標註型別提示 Type Hints），它們會存放在 `func.__annotations__` 字典中：

```python
def f(ham: str, eggs: str = 'eggs') -> str:
    """組合兩項食材名稱並回傳。"""
    return ham + ' and ' + eggs

print("Annotations:", f.__annotations__)
# Annotations: {'ham': <class 'str'>, 'eggs': <class 'str'>, 'return': <class 'str'>}
print("Result:", f('spam'))
# Result: spam and eggs
```

> **重要觀念**：Python 在**執行期不會強制檢查**函式註釋的型別！例如你傳入整數 `f(1, 2)` 也不會因為標了 `: str` 就直接報型別註釋錯誤（而是會到 `1 + ' and '` 才報錯）。註釋的價值在於**提升可讀性、強化編輯器自動補完，以及配合 `mypy` / `pyright` 等靜態型別檢查工具**（詳見[型別提示](#/languages/python/advanced/type-hints)）。

## 編碼風格基礎（PEP 8 核心原則）

「程式碼被閱讀的次數，遠多於被撰寫的次數。」[PEP 8](https://peps.python.org/pep-0008/) 是 Python 社群共同遵守的官方風格指南。以下是最關鍵的核心原則：

| 項目 | PEP 8 核心規範 | 範例／提醒 |
| :--- | :--- | :--- |
| **縮排** | 使用 **4 個空白鍵**，禁止使用 Tab 或混用 | 每個縮排層級固定 4 格 |
| **行寬** | 每行建議不超過 **79 個字元** | 過長時利用括號換行（部分現代團隊採 88 / 100 字元，統一即可） |
| **空行** | 頂層函式與類別前後留 **2 個空行** | 函式內可用單一空行分隔邏輯段落 |
| **空白規則** | 運算子兩側與逗號後方加 **1 個空白**；括號內側**不加空白** | ✅ `a = f(1, 2) + g(3, 4)`；❌ `a=f( 1,2 )+g( 3,4 )` |
| **註解** | 盡量獨立成行，且隨時與程式碼保持同步 | 用來解釋「為什麼」，而非重複字面程式 |
| **文件字串** | 為公開模組、類別、函式撰寫 Docstrings | 用 `"""..."""` |
| **命名慣例** | 函式／變數：`snake_case`（小寫底線）；類別：`UpperCamelCase`（大寫駝峰）；常數：`UPPER_SNAKE_CASE`（全大寫底線） | `calc_total`、`UserProfile`、`MAX_RETRY` |
| **編碼** | 一律使用 **UTF-8** | 跨國或開源專案建議識別字僅用 ASCII |

> **實用工具**：現代 Python 開發通常不靠肉眼死記所有排版細節，而是交由自動化工具（如 `ruff` 或 `black`）協助格式化與檢查風格。
