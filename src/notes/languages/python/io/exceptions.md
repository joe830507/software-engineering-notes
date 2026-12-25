# 錯誤與例外

## 區分語法錯誤（Syntax Errors）與執行期例外（Exceptions）

Python 中的錯誤主要分為兩大類：

### 語法錯誤（Syntax Errors / Parsing Errors）

程式**還沒開始執行**，Python 在剖析程式碼結構時就發現不合法，會直接中斷並用箭頭指出問題位置：

```python
>>> while True print('Hello world')
  File "<stdin>", line 1
    while True print('Hello world')
               ^^^^^
SyntaxError: invalid syntax
```

上例是因為 `while True` 後方漏掉了冒號 `:`。語法錯誤**無法**透過 `try / except` 在同一份腳本內捕捉，必須修正程式碼本身。

### 例外（Exceptions）

就算程式碼語法完全正確，在**執行期間**仍可能遇到無法預期的問題，這類錯誤稱為**例外**。若未妥善處理，程式會中止並印出追蹤訊息（Traceback）：

```python
>>> 10 * (1 / 0)
Traceback (most recent call last):
  File "<stdin>", line 1, in <module>
ZeroDivisionError: division by zero
>>> 4 + spam * 3
Traceback (most recent call last):
  File "<stdin>", line 1, in <module>
NameError: name 'spam' is not defined
>>> '2' + 2
Traceback (most recent call last):
  File "<stdin>", line 1, in <module>
TypeError: can only concatenate str (not "int") to str
```

> **看懂 Traceback 的技巧**：**由下往上看！**
> 1. 最後一行顯示「**例外型別**」與「**具體錯誤訊息**」（例如 `TypeError: can only concatenate str (not "int") to str`）。
> 2. 倒數第 2～3 行顯示錯誤發生的檔案、行號與程式碼。
> 3. 越往上層代表是誰呼叫了發生錯誤的函式。

## 例外處理：`try` / `except` / `else` / `finally`

我們可以使用 `try` 陳述句優雅地攔截並處理特定例外，避免程式直接崩潰。

### 基本 `try ... except`

```python
while True:
    try:
        x = int(input('請輸入一個整數：'))
        break
    except ValueError:
        print('這不是有效的數字，請再試一次！')
```

執行流程：
1. 先執行 `try` 區塊。
2. 若**沒有發生例外**，略過所有 `except` 區塊，繼續往下執行。
3. 若發生例外，跳過 `try` 區塊剩下的程式，依序尋找型別相符的 `except` 區塊並執行；若都沒匹配到，例外會往外層呼叫端傳播（若一路無人處理則程式中止並印出 Traceback）。

### 多重 `except` 與一次捕捉多種例外

一個 `try` 可以搭配多個 `except` 分別處理不同錯誤，也可以用元組一次捕捉多種例外：

```python
try:
    process_data()
except (RuntimeError, TypeError, NameError):
    print('發生執行期、型別或名稱錯誤')
except OSError as err:
    print('系統／檔案錯誤：', err)
```

> **Python 3.14+ 新語法（PEP 758）**：在 Python 3.14 及以上版本中，若**沒有使用 `as`** 綁定變數，捕捉多個例外時可以省略外層括號，例如 `except RuntimeError, TypeError, NameError:`；但只要有加上 `as err`，括號依然是必填的（`except (ValueError, TypeError) as err:`）。若需相容較舊版本，統一加上括號即可。

### `except` 的三大重要原則

1. **子類別必須放在父類別前面**：`except` 會依照繼承關係由上而下比對（例如 `FileNotFoundError` 是 `OSError` 的子類別）。若把父類別 `OSError` 放前面，後面的 `except FileNotFoundError:` 永遠不會被執行。
2. **避免使用裸 `except:` 或無差別吞掉例外**：裸 `except:` 會連 `KeyboardInterrupt`（使用者按 `Ctrl + C`）和 `SystemExit` 等系統訊號都一起攔截，讓程式難以中斷、也掩蓋真正的 Bug。若真的需要在最外層記錄未預期錯誤，至少改用 `except Exception as err:`，並記錄詳細訊息後視情況重新引發。
3. **透過 `as err` 檢視例外資訊**：例外物件的引數會存在 `err.args` 元組中，直接印出 `err` 則會顯示可讀的錯誤訊息：
   ```python
   try:
       raise Exception('spam', 'eggs')
   except Exception as inst:
       print(type(inst))  # <class 'Exception'>
       print(inst.args)   # ('spam', 'eggs')
       print(inst)        # ('spam', 'eggs')
   ```

### `else` 子句：只在「沒出錯」時執行

`else` 必須放在所有 `except` 之後，**只有在 `try` 區塊完全沒有引發例外時才會執行**。它的好處是能讓 `try` 區塊保持簡短精準，避免不小心把後續其他程式碼的錯誤也誤捕獲：

```python
import sys

for arg in sys.argv[1:]:
    try:
        f = open(arg, 'r', encoding='utf-8')
    except OSError:
        print('無法開啟檔案：', arg)
    else:
        print(arg, '共有', len(f.readlines()), '行')
        f.close()
```

（實務上當然更推薦直接把 `open()` 寫成 `with open(...) as f:`。）

### `finally` 子句：無論如何一定執行的清理工作

`finally` 子句用來定義「**無論 `try` 區塊是否發生例外、甚至有沒有被 `except` 接住，都一定會執行**」的收尾動作：

```python
def divide(x, y):
    try:
        result = x / y
    except ZeroDivisionError:
        print('除以零！')
    else:
        print('result 是', result)
    finally:
        print('執行 finally 清理區塊')

divide(2, 1)
# result 是 2.0
# 執行 finally 清理區塊

divide(2, 0)
# 除以零！
# 執行 finally 清理區塊

# divide('2', '1')
# 會先印出「執行 finally 清理區塊」，接著才往外引發 TypeError！
```

### 完整執行流程對照

| `try` 區塊結果 | `except` | `else` | `finally` | 後續行為 |
| :--- | :---: | :---: | :---: | :--- |
| 正常完成（無例外） | 略過 | **執行** | **執行** | 繼續往下執行 |
| 引發例外，且被 `except` 匹配 | **執行** | 略過 | **執行** | 繼續往下執行（除非 `except` 又引發例外） |
| 引發例外，但未被任何 `except` 匹配 | 略過 | 略過 | **執行** | 執行完 `finally` 後將例外往外重新引發 |
| 執行到 `return` / `break` / `continue` | - | - | **執行** | 執行完 `finally` 後才真正離開／跳轉 |

> **常見陷阱**：不要在 `finally` 裡面寫 `return`、`break` 或 `continue`！這會把原本 `try` 中的回傳值或**還沒處理的例外直接覆蓋／吞掉**（Python 3.14 起會依 PEP 765 發出 `SyntaxWarning`）。

### 為例外補充除錯註解：`add_note()`（Python 3.11+）

當例外發生在深層函式中，外層往往掌握更多上下文（例如正在處理哪一筆資料）。Python 3.11 起，可用 `add_note()` 為例外動態附加文字註解，印出 Traceback 時會依序顯示在錯誤訊息下方：

```python
try:
    raise TypeError('型別不正確')
except TypeError as e:
    e.add_note('處理使用者設定檔 config.json 時發生錯誤')
    raise
```

## 主動引發例外：`raise` 與例外鏈結（Exception Chaining）

### 使用 `raise` 主動報錯或重新引發

```python
# 主動引發一個例外（可以傳入錯誤訊息字串）
def set_age(age):
    if age < 0:
        raise ValueError(f'年齡不能是負數：{age}')
    return age

# 在 except 區塊內單獨寫 raise，會原樣重新引發剛剛捕捉到的例外
try:
    set_age(-1)
except ValueError:
    print('記錄錯誤後，交由外層繼續處理...')
    raise
```

> **提醒**：`raise` 的對象必須是**例外實例**（如 `ValueError('訊息')`）或**例外類別**（如 `ValueError`，會自動無參數實例化）。

### 例外鏈結（Exception Chaining）

在處理某個例外的過程中，如果**又引發了另一個例外**，Python 會自動保留兩者之間的關聯，方便追蹤根本原因：

1. **隱含鏈結（`__context__`）**：在 `except` 內**意外**發生新例外時自動觸發，Traceback 會出現 `During handling of the above exception, another exception occurred:`。
2. **明確鏈結（`raise ... from err`）**：刻意把底層例外「轉譯」成更貼近業務語意的新例外，並保留原始錯誤原因（`__cause__`），Traceback 會出現 `The above exception was the direct cause of the following exception:`：

```python
def load_port(config):
    try:
        return int(config['port'])
    except (KeyError, ValueError) as err:
        raise RuntimeError('伺服器連接埠設定無效') from err
```

3. **停用鏈結（`raise ... from None`）**：有時底層錯誤只是內部實作細節、不希望干擾使用者閱讀，可明確加上 `from None` 隱藏原本的例外鏈結：

```python
def open_database():
    raise RuntimeError('資料庫連線失敗')

try:
    open_database()
except RuntimeError:
    raise RuntimeError('服務暫時無法使用，請稍後再試') from None
```

## 自訂例外類別（User-defined Exceptions）

當專案規模變大，只靠內建的 `ValueError` 或 `RuntimeError` 往往難以精準區分業務錯誤。這時可以定義自己的例外類別。

> **小提醒**：類別與繼承的完整觀念見[類別基礎](#/languages/python/oop/classes)；這裡只需要先掌握自訂例外的標準寫法模板即可。

撰寫自訂例外的 3 個官方原則：
1. **繼承 `Exception`**（直接或間接皆可），**絕對不要**直接繼承 `BaseException`。
2. 命名慣例：依照 Python 內建例外風格，通常以 **`Error`** 結尾。
3. 多個相關例外可先建立一個共通基底類別（例如 `AppError`），讓呼叫端能選擇捕捉單一錯誤或整組專案錯誤。

```python
class WalletError(Exception):
    """錢包相關操作錯誤的基底例外。"""

class InsufficientBalanceError(WalletError):
    """餘額不足時引發的例外。"""

    def __init__(self, balance, amount):
        self.balance = balance
        self.amount = amount
        super().__init__(f'餘額不足：目前 {balance} 元，欲扣款 {amount} 元')

def withdraw(balance, amount):
    if amount > balance:
        raise InsufficientBalanceError(balance, amount)
    return balance - amount

try:
    withdraw(100, 250)
except InsufficientBalanceError as err:
    print(err)
    print(f'差額：{err.amount - err.balance} 元')
```

輸出結果：

```text
餘額不足：目前 100 元，欲扣款 250 元
差額：150 元
```

## 例外群組（Exception Groups，`except*`）（Python 3.11+）

在批次驗證、平行運算或非同步（`asyncio`）任務中，**同一次操作可能同時產生多個獨立的錯誤**。傳統的 `raise` 一次只能丟出一個例外，因此 Python 3.11 引入了 `ExceptionGroup` 與 `except*` 語法，用來包裝並選擇性處理「一群例外」。

### 建立與引發 `ExceptionGroup`

```python
def f():
    excs = [
        OSError('檔案讀取失敗'),
        SystemError('子系統錯誤'),
    ]
    raise ExceptionGroup('批次任務發生多個問題', excs)
```

### 使用 `except*` 選擇性捕捉

與一般 `except` 最大不同之處在於：**同一個 `try` 區塊中，多個符合條件的 `except*` 子句都可以被依序執行**，而且捕捉到的變數 `eg` 本身仍然是一個 `ExceptionGroup`（可透過 `eg.exceptions` 取得符合的子例外元組）：

```python
try:
    f()
except* OSError as eg:
    print('處理 OSError 群組：', eg.exceptions)
except* SystemError as eg:
    print('處理 SystemError 群組：', eg.exceptions)
```

輸出結果：

```text
處理 OSError 群組： (OSError('檔案讀取失敗'),)
處理 SystemError 群組： (SystemError('子系統錯誤'),)
```

### 一般 `except` 與 `except*` 的差異對照

| 比較項目 | 一般 `except` | `except*`（Python 3.11+） |
| :--- | :--- | :--- |
| 單次最多命中幾個分支 | 最多 **1 個**（第一個符合的） | **多個**（依群組內成員各別匹配） |
| 綁定變數 `as e` 的型別 | 單一例外物件 | `ExceptionGroup`（內含 `e.exceptions` 元組） |
| 群組中有未匹配的例外 | 不會拆解群組 | 未匹配的子例外會包裝成剩餘群組**繼續往外傳播** |
| 混用限制 | 同一個 `try` 區塊**不可**混用 `except` 與 `except*` | 同左 |

> **補充**：若群組中可能包含 `BaseException` 子類（如 `KeyboardInterrupt`），應使用 `BaseExceptionGroup`；一般應用例外（繼承自 `Exception`）使用 `ExceptionGroup` 即可。另外，`except*` 內部不允許寫 `return`、`break` 或 `continue`。
