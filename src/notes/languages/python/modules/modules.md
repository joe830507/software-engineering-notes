# 模組

當程式越來越長，把所有程式碼都塞在同一個檔案裡會難以維護。在 Python 中，**任何一個 `.py` 檔案就是一個模組（module）**，檔案名稱去掉 `.py` 就是模組名稱（模組內部的全域變數 `__name__` 會存有這個名稱）。

## 範例模組 `fibo.py`

假設我們建立一個 `fibo.py`，裡面放兩個費氏數列函式：

```python
# fibo.py — 費氏數列模組

def fib(n):
    """印出小於 n 的費氏數列。"""
    a, b = 0, 1
    while a < n:
        print(a, end=' ')
        a, b = b, a + b
    print()

def fib2(n):
    """回傳小於 n 的費氏數列串列。"""
    result = []
    a, b = 0, 1
    while a < n:
        result.append(a)
        a, b = b, a + b
    return result
```

## `import`、`from ... import ...` 與 `as` 別名語法

在另一個腳本或互動式模式（REPL）中，有 4 種常見匯入方式：

```python
# 1. 匯入整個模組：只會把模組名稱 fibo 加進目前命名空間
import fibo
fibo.fib(1000)         # 0 1 1 2 3 5 8 13 21 34 55 89 144 233 377 610 987
print(fibo.__name__)   # fibo

# 若某個函式會頻繁使用，也能指派給區域變數
fib = fibo.fib
fib(500)

# 2. 只匯入模組中的特定名稱（此時 fibo 本身不會被定義）
from fibo import fib, fib2
fib(500)

# 3. 匯入所有「不以底線 _ 開頭」的名稱（正式專案不建議使用！）
from fibo import *
fib(500)

# 4. 使用 as 設定別名（縮短名稱或避免撞名）
import fibo as fb
fb.fib(500)

from fibo import fib as fibonacci
fibonacci(500)
```

#### 四種匯入寫法比較表

| 寫法 | 加進目前命名空間的名稱 | 呼叫方式 | 建議情境 |
| :--- | :--- | :--- | :--- |
| `import fibo` | `fibo` | `fibo.fib(100)` | 預設推薦；來源清晰、不易撞名 |
| `from fibo import fib, fib2` | `fib`、`fib2` | `fib(100)` | 常用特定幾個函式時，簡潔明確 |
| `import fibo as fb` / `from ... import ... as ...` | `fb` / 新別名 | `fb.fib(100)` | 模組名稱過長、社群慣例（如 `import numpy as np`）或避免名稱衝突 |
| `from fibo import *` | 所有非 `_` 開頭的名稱 | `fib(100)` | **僅限 REPL 臨時實驗**；正式程式碼容易污染命名空間、降低可讀性 |

> **兩個必記的匯入細節**：
> 1. **每個模組在同一次直譯器執行階段，只會被載入與執行頂層程式碼一次**。若你在 REPL 開著的期間修改了 `fibo.py`，再打一次 `import fibo` 不會重新載入；需要改用：
>    ```python
>    import importlib
>    importlib.reload(fibo)
>    ```
> 2. **切勿將自己的檔案命名成標準函式庫模組名稱**（例如 `random.py`、`json.py`、`string.py`）。因為腳本所在目錄通常排在 `sys.path` 最前面，你的檔案會遮蔽（shadow）真正的標準函式庫模組，導致莫名其妙的 `AttributeError` 或 `ImportError`。（`sys` 這類直接編譯進直譯器的內建模組會優先載入，不會被遮蔽，但同樣應避免撞名。）

## 將模組當作腳本執行：`if __name__ == "__main__":`

有時候我們希望同一個 `.py` 檔案：
- **被別的程式 `import` 時**：只提供函式與類別，**不要**立刻印出一堆測試結果或執行主流程。
- **直接從終端機執行時**（`python fibo.py 50`）：自動執行主程式邏輯。

關鍵就在 Python 自動設定的特殊變數 `__name__`：

```python
# fibo.py 檔尾加上這段

if __name__ == "__main__":
    import sys
    fib(int(sys.argv[1]))
```

| 執行方式 | `fibo.py` 內的 `__name__` 值 | `if __name__ == "__main__":` 區塊會執行嗎？ |
| :--- | :--- | :--- |
| `python fibo.py 50`（直接執行） | `"__main__"` | ✅ 會（印出小於 50 的費氏數列） |
| `import fibo`（被其他模組匯入） | `"fibo"` | ❌ 不會（只載入 `fib` 與 `fib2` 定義） |

> **實務好習慣**：撰寫任何可執行腳本時，都可以把進入點包在 `if __name__ == "__main__":` 裡面，未來如果要重用裡面的函式或撰寫單元測試，就不會誤觸主程式執行。

## 模組搜尋路徑（`sys.path`）與編譯快取

當你執行 `import spam` 時，Python 會依照下列順序尋找模組：

1. **內建模組（Built-in modules）**：直接編譯進直譯器的模組（可透過 `sys.builtin_module_names` 查看）。
2. **`sys.path` 清單中的目錄**（依序搜尋）：
   - **執行中的腳本所在目錄**（若在 REPL 互動模式未指定腳本，則為目前工作目錄 `''`）。
   - 環境變數 **`PYTHONPATH`** 指定的目錄清單（語法與作業系統的 `PATH` 相同）。
   - 安裝預設的標準函式庫與第三方套件目錄（如 `site-packages`）。

你可以在 Python 中直接印出目前的搜尋路徑：

```python
import sys

for path in sys.path:
    print(path)
```

> **提示**：你也可以在程式中臨時用 `sys.path.append('/your/module/dir')` 新增搜尋目錄，但對於正式專案，較推薦透過**專案套件結構、虛擬環境**（見[虛擬環境](#/languages/python/modules/venv)）或設定 `PYTHONPATH` 來管理。

#### 認識 `__pycache__` 與 `.pyc` 檔案

當模組被 `import` 後，你可能會在同目錄看到一個自動產生的 `__pycache__/` 資料夾，裡面放著類似 `fibo.cpython-312.pyc` 的檔案：

- 這是 Python 為了**加快下次載入模組的速度**而快取的編譯位元組碼（bytecode）。
- 它加快的是「匯入載入速度」，**不會**讓程式本身跑得更快。
- 直接從終端機執行的主腳本通常不會產生 `.pyc`，只有「被匯入的模組」才會。
- 使用 Git 版本控制時，通常會把 `__pycache__/` 加進 `.gitignore`，不需提交。

## `dir()` 檢視工具

內建函式 `dir()` 可以列出某個模組（或目前作用域）中定義了哪些名稱，回傳一個**已排序的字串串列**，非常適合在 REPL 中快速探索不熟悉的模組：

```python
import fibo
import sys

print(dir(fibo))
# ['__builtins__', '__cached__', '__doc__', '__file__', '__loader__',
#  '__name__', '__package__', '__spec__', 'fib', 'fib2']

# 不傳任何參數：列出「目前命名空間」已定義的所有名稱
a = [1, 2, 3]
print(dir())
# ['__builtins__', '__doc__', ..., 'a', 'fibo', 'sys']
```

> **小知識**：無參數的 `dir()` **不會**列出內建函式與內建變數（如 `print`、`len`、`int`）。如果想檢視它們，可以查看標準模組 `builtins`：
> ```python
> import builtins
> print(dir(builtins))
> ```
