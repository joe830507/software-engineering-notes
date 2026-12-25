# 作用域與命名空間

在正式認識類別（Class）之前，官方教學會先花一節解釋**命名空間與作用域**，因為 Python 的類別定義、實例屬性與繼承查找，底層都建立在這套規則之上。

## 什麼是命名空間（Namespace）？

**命名空間**（namespace）是「**名稱 → 物件**」的對應關係（在 Python 內部多半就是用字典 `dict` 實作的）。不同命名空間之間彼此獨立，所以不同模組或函式可以擁有相同名稱的變數而互不衝突。

常見的三種命名空間及其生命週期如下：

| 命名空間類型 | 包含內容 | 建立時機 | 銷毀時機 |
| :--- | :--- | :--- | :--- |
| **內建（Built-in）** | `print`、`len`、`int`、`ValueError` 等內建名稱 | Python 直譯器啟動時 | 直譯器結束時（不會刪除） |
| **全域（Global）** | 單一模組（`.py` 檔）頂層定義的變數、函式與類別 | 該模組定義被讀入時 | 通常維持到直譯器結束 |
| **區域（Local）** | 函式內部定義的參數與區域變數 | 每次呼叫該函式時 | 函式回傳（或引發未被捕捉的例外）時 |

> **補充**：同一個函式若進行**遞迴呼叫**，每一層呼叫都會擁有自己獨立的區域命名空間。而「**屬性（attribute）**」其實就是接在點號 `.` 後面的名稱（例如 `obj.name`），它們也存放在物件或模組各自的命名空間中。

## LEGB 名稱搜尋規則

**作用域**（scope）是指「可以直接存取某個命名空間、不必加點號前綴」的程式碼區域。當你在程式中讀取一個名稱（例如 `x`）時，Python 會依照由內而外的 **LEGB 順序**依序尋找：

```text
┌──────────────────────────────────────────────────────────┐
│ B — Built-in（內建作用域）                                │
│     len, print, range, Exception ...                     │
│  ┌────────────────────────────────────────────────────┐  │
│  │ G — Global（全域作用域／目前模組頂層）              │  │
│  │     模組層級變數、def / class 名稱 ...             │  │
│  │  ┌──────────────────────────────────────────────┐  │  │
│  │  │ E — Enclosing（外層函式作用域／巢狀函式）     │  │  │
│  │  │     包在目前函式外面的函式區域變數 ...        │  │  │
│  │  │  ┌────────────────────────────────────────┐  │  │  │
│  │  │  │ L — Local（目前函式區域作用域）         │  │  │  │
│  │  │  │     目前函式的參數與區域變數 ...        │  │  │  │
│  │  │  └────────────────────────────────────────┘  │  │  │
│  │  └──────────────────────────────────────────────┘  │  │
│  └────────────────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────────┘
搜尋順序：L → E → G → B（找到第一個就停；全部找不到則引發 NameError）
```

> **重要細節**：
> - `if`、`for`、`while`、`with`、`try` 等區塊**不會**建立新的區域作用域！只有**函式（`def` / `lambda`）、類別（`class`）、生成式／產生器運算式**與**模組**會建立自己的命名空間。
> - 如果在函式內沒有加上 `global` 或 `nonlocal`，對名稱進行**指派**（`=`）永遠只會在**最內層區域作用域**（L）建立或修改該名稱，不會改動外層變數。

## `global` 與 `nonlocal`

如果想在函式內部**重新綁定**（修改）外層作用域的變數，就需要明確使用 `global` 或 `nonlocal` 宣告。以下是 Python 官方教學的經典示範：

```python
def scope_test():
    def do_local():
        spam = "local spam"

    def do_nonlocal():
        nonlocal spam
        spam = "nonlocal spam"

    def do_global():
        global spam
        spam = "global spam"

    spam = "test spam"
    do_local()
    print("After local assignment:", spam)
    do_nonlocal()
    print("After nonlocal assignment:", spam)
    do_global()
    print("After global assignment:", spam)

scope_test()
print("In global scope:", spam)
```

輸出結果：

```text
After local assignment: test spam
After nonlocal assignment: nonlocal spam
After global assignment: nonlocal spam
In global scope: global spam
```

逐步拆解四行輸出：

1. `do_local()` 的 `spam = ...` 只在自己的區域命名空間建立新變數，沒有影響 `scope_test()` 的 `spam`。
2. `do_nonlocal()` 透過 `nonlocal spam`，修改了**外層函式** `scope_test()` 的 `spam`。
3. `do_global()` 透過 `global spam`，直接綁定到**模組全域**的 `spam`（即使全域原本沒有 `spam` 也會被建立），所以 `scope_test()` 內的 `spam` 仍是 `"nonlocal spam"`。
4. 離開 `scope_test()` 後，模組全域就能讀到 `"global spam"`。

### `global` vs. `nonlocal` 比較表

| 關鍵字 | 目標作用域 | 目標名稱原本不存在時 | 常見用途 |
| :--- | :--- | :--- | :--- |
| **`global`** | 模組頂層全域命名空間（G） | 合法，指派時會直接建立全域變數 | 修改模組層級設定或狀態（實務上建議盡量改用回傳值或類別封裝） |
| **`nonlocal`** | 最近一層的外層函式作用域（E，**不含全域**） | 引發 `SyntaxError` | 閉包（Closure）中保存並更新外層狀態（如計數器） |

### ⚠️ 經典陷阱：`UnboundLocalError`

只要函式內部**任何地方**出現對 `x` 的指派（例如 `x = x + 1` 或 `x += 1`），Python 在編譯函式時就會把 `x` 判定為區域變數；若讀取時還沒完成指派，就會報錯：

```python
count = 0

def broken_inc():
    count += 1  # UnboundLocalError: cannot access local variable 'count' where it is not associated with a value

def fixed_inc():
    global count
    count += 1
```

> **提示**：一般情況下，更推薦用**參數傳入與 `return` 回傳值**（或封裝進類別屬性），避免過度依賴 `global` 造成程式狀態難以追蹤。

## 名稱與物件的小提醒（別名 Aliasing）

在 Python 中，變數名稱並不是「裝資料的盒子」，而是**貼在物件上的標籤（參照）**。多個名稱可以同時指向同一個物件：

```python
a = [1, 2, 3]
b = a         # b 與 a 指向同一個串列物件（別名）
b.append(4)
print(a)      # [1, 2, 3, 4]
```

這個觀念在理解後面的「`self` 是什麼」、「類別變數與實例變數為何會互相影響」以及「方法如何修改物件狀態」時格外關鍵。
