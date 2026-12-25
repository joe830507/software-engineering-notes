# 常見錯誤速查

依主題整理的常見錯誤、原因與解法。

## 直譯器與基本型別

初學最常遇到的 5 種錯誤訊息：

| 錯誤類型 | 常見原因 | 範例 | 解決方式 |
| :--- | :--- | :--- | :--- |
| `SyntaxError` | 語法不合法（漏引號、漏冒號、原始字串以奇數 `\` 結尾） | `r'C:\path\'` | 檢查引號、括號、冒號是否成對，調整結尾 `\` |
| `IndentationError` | 區塊縮排不一致或漏掉縮排 | `while a < 10:` 後未縮排 | 統一使用 4 個空白鍵，避免混用 Tab |
| `NameError` | 變數還沒指派就讀取，或拼字打錯 | `print(n)` | 確認變數名稱拼字與指派順序 |
| `TypeError` | 型別操作不合法（例如修改不可變的字串、字串與數字直接相加） | `word[0] = 'J'` 或 `'a' + 1` | 字串需建立新字串；相加前先用 `str()` / `int()` 轉換 |
| `IndexError` | 單一索引超出字串或串列的範圍 | `'Python'[42]` | 確認長度 `len()`，或檢查索引值（負索引範圍 `-len` 到 `len - 1`） |

## 流程控制與函式

| 錯誤／陷阱 | 常見原因 | 解決方式 |
| :--- | :--- | :--- |
| `SyntaxError: positional argument follows keyword argument` | 呼叫函式時把位置引數放在關鍵字引數後面 | 所有位置引數必須寫在關鍵字引數前面 |
| `SyntaxError: parameter without a default follows parameter with a default` | 定義函式時把無預設值參數放在有預設值參數後面 | 調整順序，必填參數放前面 |
| `TypeError: got multiple values for argument` | 同一個參數同時被位置與關鍵字傳值，或與 `**kwargs` 鍵名衝突 | 移除重複傳值，或將該參數改為僅限位置 `/` |
| 可變預設值累積狀態（無報錯但邏輯錯誤） | 寫成 `def f(a, L=[]):` | 改用 `L=None`，函式內再 `if L is None: L = []` |
| `for` 迴圈修改原串列漏資料（無報錯） | 邊走訪邊 `remove()` / `append()` 同一個串列 | 改走訪副本 `items[:]`，或建立新串列 |
| `match` 意外捕獲變數（無報錯） | 誤以為 `case x:` 會跟外層變數 `x` 比對相等 | 裸名稱永遠是綁定新值，比對條件請改用 `if` 守衛或屬性名稱 |

## 資料結構

| 錯誤／陷阱 | 常見原因 | 解決方式 |
| :--- | :--- | :--- |
| 排序或新增後變數變成 `None` | 寫成 `nums = nums.sort()` 或 `lst = lst.append(x)` | 原地修改方法直接呼叫即可；想取得新串列請用 `sorted(nums)` |
| 誤以為 `{}` 是空集合 | `{}` 其實會建立空字典 `dict` | 建立空集合一律使用 `set()` |
| 單元素元組變成一般值 | 寫成 `t = ('hello')` 少了逗號 | 加上結尾逗號：`t = ('hello',)` |
| `SyntaxError`（串列生成式含多個值） | 寫成 `[x, x**2 for x in range(5)]` | 元組必須用小括號包住：`[(x, x**2) for x in range(5)]` |
| `KeyError` | 讀取字典中不存在的鍵 `d['missing']` | 改用 `d.get('missing', 預設值)` 或先判斷 `'missing' in d` |
| `TypeError: unhashable type: 'list'` | 把 `list`（或含 `list` 的元組）當成字典的鍵或放進集合 | 改用不可變型別（如純數值/字串組成的 `tuple`） |
| `ValueError: list.remove(x): x not in list` | 呼叫 `remove()` 移除不存在的元素 | 刪除前先確認 `if x in lst:` |
| `ValueError: not enough/too many values to unpack` | 序列解包時左側變數個數與右側元素數不符 | 確認長度一致，或使用 `*rest` 收集剩餘元素 |

## 模組與套件

| 錯誤／問題 | 常見原因 | 解決方式 |
| :--- | :--- | :--- |
| `ModuleNotFoundError: No module named 'xxx'` | 模組拼字錯誤、終端機工作目錄不對，或該目錄不在 `sys.path` 中 | 確認檔名大小寫與拼字；切回套件上層目錄執行，並檢查 `sys.path` |
| `ImportError: attempted relative import with no known parent package` | 直接用 `python pkg/mod.py` 執行含相對匯入的檔案 | 切回 `pkg` 的上層目錄，改用 `python -m pkg.mod` 執行 |
| `AttributeError: ... has no attribute ...`（遮蔽內建模組） | 自己建立的 `.py` 檔名撞到標準函式庫（如 `random.py`、`json.py`） | 將自己的檔案重新命名（例如 `my_random.py`），並清除 `__pycache__` |
| `ImportError: cannot import name ... from partially initialized module` | **循環匯入（Circular Import）**：`a.py` 匯入 `b.py`，同時 `b.py` 又在頂層匯入 `a.py` | 將共用邏輯抽到第三個模組 `common.py`，或將其中一方的 `import` 移到函式內部 |
| `from pkg import *` 後找不到子模組 | `pkg/__init__.py` 沒有定義 `__all__` | 在 `__init__.py` 定義 `__all__` 字串串列，或改用明確的 `from pkg import submod` |
| `ModuleNotFoundError` 發生在 `import pkg.mod.func` | `import a.b.c` 語法最後一項不可以是函式或類別 | 改用 `from pkg.mod import func` |

## 輸入輸出與例外

| 錯誤／陷阱 | 常見原因 | 解決方式 |
| :--- | :--- | :--- |
| `UnicodeDecodeError` | 未指定編碼，且系統預設編碼與檔案實際編碼不符（Python 3.14 以前 Windows 常見） | 文字模式一律顯式指定 `encoding='utf-8'`（舊檔則指定原編碼） |
| `ValueError: binary mode doesn't take an encoding argument` | 使用 `'rb'` / `'wb'` 模式卻又傳入 `encoding=` | 二進位模式**不可**指定 `encoding` 參數 |
| `ValueError: I/O operation on closed file` | 在離開 `with` 區塊後仍嘗試讀寫 `f` | 將所有需要存取 `f` 的程式碼縮排放在 `with` 區塊內 |
| `TypeError: Object of type set is not JSON serializable` | 直接將 `set`、`bytes` 或自訂物件丟給 `json.dump()` | 先轉換為 `list`、`dict`、`str` 等 JSON 原生支援型別 |
| JSON 中文變成 `\u4e2d\u6587` | `json.dump()` / `dumps()` 預設 `ensure_ascii=True` | 加上參數 `ensure_ascii=False`（並搭配 `encoding='utf-8'`） |
| `except` 子類別永遠跑不到 | 把父類別（如 `Exception` / `OSError`）寫在子類別前面 | 越具體的子類別放在越前面，通用的父類別放後面 |
| `finally` 裡的 `return` 蓋掉例外 | 在 `finally` 區塊執行了 `return` / `break` / `continue` | 只在 `finally` 做資源清理，避免控制流程跳轉 |
| `SyntaxError`（混用 `except` 與 `except*`） | 同一個 `try` 中同時出現 `except` 和 `except*` | 同一 `try` 區塊須統一全用 `except` 或全用 `except*` |

## 物件導向

| 錯誤／陷阱 | 常見原因 | 解決方式 |
| :--- | :--- | :--- |
| `UnboundLocalError: cannot access local variable ...` | 函式內修改了外層同名變數，卻未宣告 `global` / `nonlocal` | 改用參數與回傳值，或明確加上 `nonlocal` / `global` |
| `TypeError: f() takes 1 positional argument but 2 were given` | 定義類別方法時漏寫第一個參數 `self` | 在實例方法簽名補上 `def f(self, ...):` |
| `NameError`（方法內呼叫同類別的另一個方法或屬性） | 忘記加上 `self.` 前綴 | 改寫成 `self.attr` / `self.other_method()` |
| 所有實例的串列／字典內容互相污染 | 把可變物件（如 `tricks = []`）寫成類別變數 | 移進 `__init__()` 裡寫成 `self.tricks = []` |
| `TypeError: __init__() should return None` | 在 `__init__()` 內誤寫 `return self` | 移除 `return`，讓 `__init__()` 預設回傳 `None` |
| `AttributeError`（子類別找不到父類別屬性） | 子類別覆寫了 `__init__()` 卻忘記呼叫父類別初始化 | 在子類別 `__init__()` 中補上 `super().__init__(...)` |
| `AttributeError: 'Foo' object has no attribute '__x'` | 雙底線屬性觸發名稱修飾，外部無法直接以 `__x` 讀取 | 一般內部屬性改用單底線 `_x`；若真的需要查錯可用 `_Foo__x` |
| `TypeError: 'list' object is not an iterator` | 直接對串列（可疊代物件）呼叫 `next()` | 先用 `it = iter(lst)` 轉成疊代器再 `next(it)` |
| 產生器或單次疊代器第二次走訪變成空的 `[]` | 疊代器／產生器已耗盡 | 需要重複走訪時重新呼叫產生器函式，或視資料大小改轉成 `list` |
| `TypeError: object of type 'generator' has no len()` | 把產生器運算式當串列一樣取長度或索引 | 若需長度或索引，改用串列生成式 `[...]` |

## 標準函式庫

| 錯誤／陷阱 | 常見原因 | 解決方式 |
| :--- | :--- | :--- |
| `TypeError` 呼叫 `open()` 失敗 | 寫了 `from os import *`，使 `os.open()` 遮蔽內建 `open()` | 改用 `import os`，以 `os.getcwd()` 等完整名稱呼叫 |
| `Decimal(0.1)` 還是不精準 | 直接把二進位 `float` 傳給 `Decimal()` | 一律傳入**字串** `Decimal("0.1")` |
| 呼叫 `logger.info(...)` 沒有任何輸出 | `logging` 預設層級是 `WARNING`，或 `basicConfig()` 被後續重複呼叫無效 | 在程式入口最初設定 `logging.basicConfig(level=logging.INFO)` |
| 用 `random` 產生密碼或驗證碼 | `random` 是可預測的偽隨機數 | 安全相關用途改用標準庫 `secrets` |
| `threading` 跑純數值運算沒有變快 | CPython GIL 限制多執行緒無法並行跑 CPU 密集程式碼 | `threading` 留給 I/O 等待；CPU 運算改用 `multiprocessing` |
| 多執行緒累加計數器結果少算 | 未鎖定共享變數造成競態條件 | 用 `threading.Lock()` 包住讀寫共享狀態的區塊 |
| `itertools.groupby` 分組結果分散 | 未先以相同的 key 排序輸入資料 | 呼叫 `groupby` 前先 `sorted(data, key=...)` |

## 虛擬環境與 pip

| 錯誤現象 | 常見原因 | 解決方式 |
| :--- | :--- | :--- |
| PowerShell 顯示「已停用指令碼執行」 | Windows 預設限制執行 `.ps1` 腳本 | 執行 `Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser`，或改用 CMD 啟用 |
| 明明裝了套件，卻報 `ModuleNotFoundError` | 套件裝在全域 Python 或別的 `.venv`；或 IDE 選錯直譯器 | 一律用 `python -m pip install` 安裝；用 `sys.executable` 檢查路徑並確認編輯器選到 `.venv` |
| 執行 `pip install requests>=2.31` 後，版本條件失效或出現名為 `=2.31`、`2.31` 的多餘檔案 | CMD / Bash 把 `>` / `<` 當成檔案重導向 | 用雙引號包住版本條件：`python -m pip install "requests>=2.31"` |
| Debian / Ubuntu 執行 `python3 -m venv` 失敗 | 系統未預裝 `venv` 模組 | 執行 `sudo apt install python3-venv` 後再重建 |
| 搬移或改名專案資料夾後，虛擬環境指令異常 | 內部腳本仍指向舊的絕對路徑 | 刪除 `.venv` 資料夾，重建後執行 `python -m pip install -r requirements.txt` |
| Git repo 暴增數十～數百 MB | 不小心把 `.venv/` 加進版本控制 | 加入 `.gitignore`，並移除已追蹤的 `.venv/`（`git rm -r --cached .venv`） |
| PowerShell 5.1 匯出的 `requirements.txt` 在其他工具顯示亂碼 | PowerShell 5.1 的 `>` 預設為 UTF-16 LE | 改在 CMD / Git Bash 執行，或使用 PowerShell 7+／編輯器另存為 UTF-8 |

## 進階語言參考

| 錯誤／陷阱 | 常見原因 | 解決方式 |
| :--- | :--- | :--- |
| `TypeError: unhashable type` | 覆寫了 `__eq__` 後，Python 自動把 `__hash__` 設為 `None` | 若物件為不可變且需當字典鍵／放入集合，同時實作一致的 `__hash__` |
| `__eq__` 遇到其他型別直接 `False` 或報錯 | 沒有回傳 `NotImplemented` | 型別不符時回傳 `NotImplemented`，讓反向比較機制能正常運作 |
| 所有實例的描述器欄位都變成最後寫入的值 | 在描述器的 `__set__` 把值存在 `self.value`（整個類別共用） | 存在 `instance`（如 `setattr(instance, self.storage_name, value)`）或 `WeakKeyDictionary` |
| `RecursionError`（在 `__getattribute__` 裡） | 在 `__getattribute__` 內寫了 `self.attr` 再次觸發自己 | 改用 `super().__getattribute__(name)`，或只需要補抓缺漏屬性時改寫 `__getattr__` |
| 被裝飾函式的 `__name__` 變成 `"wrapper"` | 忘記加 `@functools.wraps(func)` | 在 `wrapper` 函式上方一律加上 `@functools.wraps(func)` |
| 型別提示寫了 `x: int` 卻照樣能傳入 `"abc"` | 誤以為 Python 執行期會強制檢查型別提示 | 型別提示由靜態工具（`mypy` / `pyright`）檢查；執行期需驗證資料時自行檢查或用 Pydantic |
| `cast(int, "abc")` 以為會轉成整數 | `typing.cast` 在執行期完全不做型別轉換 | 要轉型請直接呼叫 `int("abc")` |
| `pip install` 成功卻仍 `ModuleNotFoundError` | 直接打 `pip` 裝到了另一顆直譯器環境 | 一律改用 `python -m pip install ...`（Windows 亦可用 `py -m pip ...`） |
| 排序後相同分數的順序亂掉或條件相反 | 沒善用穩定排序「先排次要條件、再排主要條件」的順序 | 先依「次要鍵」排一次，再依「主要鍵」排第二次 |
