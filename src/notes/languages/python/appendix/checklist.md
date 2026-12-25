# 自我檢核清單

對照各主題，確認每一項都已掌握。

## 直譯器與基本型別

- [ ] **認識 Python 直譯器（Interpreter）**
  - [ ] 能使用 `python` / `py` / `python3` 執行 `.py` 檔案與 `-c`、`-m`、`-i` 選項
  - [ ] 知道如何透過 `sys.argv` 讀取命令列參數，且了解元素型別都是字串
  - [ ] 熟練 REPL 的 `>>>` / `...`、`_` 上一個結果、歷史指令與 `#` 註解
  - [ ] 了解 Python 3 預設以 UTF-8 讀取原始碼，以及 `# -*- coding: ... -*-` 的放置規則
- [ ] **基本型別與運算子（把 Python 當計算機用）**
  - [ ] 分辨 `int` 與 `float`，熟用 `+`、`-`、`*`、`/`、`//`、`%`、`**`（特別注意負數 `//` 與 `-3 ** 2`）
  - [ ] 熟悉單/雙/三引號、跳脫字元、原始字串 `r""` 及其結尾反斜線限制
  - [ ] 能用正負索引與切片 `s[start:stop]` 處理字串，並知道字串是不可變的（`str`）
  - [ ] 能建立、索引、切片、串接與修改 `list`，了解可變與不可變及淺拷貝 `[:]` 的差異
- [ ] **程式設計第一步**
  - [ ] 理解變數指派與多重指派（`a, b = b, a + b` 右側先全部求值）
  - [ ] 會使用 `print()` 的 `sep` 與 `end` 參數控制輸出格式
  - [ ] 能獨立寫出以 `while` 迴圈與正確縮排實作的費氏數列程式

## 流程控制與函式

- [ ] **條件判斷與迴圈**
  - [ ] 能正確撰寫 `if` / `elif` / `else` 與條件運算式
  - [ ] 熟練 `for` 迴圈與 `range(start, stop, step)`，且避免邊走訪邊修改原集合
  - [ ] 理解 `break`、`continue` 與迴圈 `else`（「沒遇到 break 才執行」）
  - [ ] 知道 `pass` 的佔位用途
  - [ ] 能使用 Python 3.10+ 的 `match` / `case`、`|`、`_`、解包模式與 `if` 守衛
- [ ] **定義函式（Functions）**
  - [ ] 能用 `def` 與 `return` 封裝邏輯，並知道無 `return` 預設回傳 `None`
  - [ ] 理解預設引數只求值一次，避免可變預設值 `L=[]` 陷阱，熟用關鍵字引數
  - [ ] 看懂並能適時使用 `/`（僅限位置）與 `*`（僅限關鍵字）參數限制
  - [ ] 理解 `*args` / `**kwargs` 打包，以及呼叫端 `*seq` / `**dict` 解包
  - [ ] 知道何時使用 `lambda`（如 `sort(key=...)`），複雜邏輯改用 `def`
  - [ ] 會撰寫簡明的 Docstrings 與函式註釋，了解註釋執行期不會強制檢查
  - [ ] 掌握 PEP 8 核心排版與命名慣例（4 空白、79 字元、空白規則、`snake_case`）

## 資料結構

- [ ] **串列進階（List）**
  - [ ] 熟用 `append()`、`extend()`、`insert()`、`remove()`、`pop()`、`sort()`（以及 `clear()`、`index()`、`count()`、`reverse()`、`copy()`）
  - [ ] 清楚原地方法回傳 `None`，以及 `append()` 與 `extend()` 的差異
  - [ ] 能用 `list` 實作堆疊（LIFO），並知道佇列（FIFO）應改用 `collections.deque`
  - [ ] 能撰寫基本與含條件篩選的串列生成式，並看懂巢狀串列生成式（如矩陣轉置）
- [ ] **其他內建集合型別**
  - [ ] 會用 `del` 刪除串列索引、切片、清空串列或刪除變數
  - [ ] 了解元組（`tuple`）的逗號規則、單元素元組寫法與序列解包
  - [ ] 會使用集合（`set`）去重複與執行 `-`、`|`、`&`、`^` 運算，並記得空集合是 `set()`
  - [ ] 熟悉字典（`dict`）鍵值對操作、`.get()`、鍵須為不可變型別，以及字典生成式
- [ ] **迴圈進階技巧**
  - [ ] 熟用 `enumerate()` 同時取得索引與值（含 `start` 參數）
  - [ ] 熟用 `zip()` 同時走訪多個序列，並了解預設以最短序列為準
  - [ ] 熟用 `reversed()`、`sorted()`（含 `sorted(set(...))` 組合）與 `.items()`
- [ ] **補充：條件與比較進階**
  - [ ] 理解串接比較、`and` / `or` 短路回傳值，以及序列的字典序比較規則

## 模組與套件

- [ ] **模組（Modules）**
  - [ ] 熟練 `import`、`from ... import ...` 與 `as` 別名語法，並知道為何正式程式應避免 `import *`
  - [ ] 理解 `if __name__ == "__main__":` 的運作原理，能區分直接執行與被匯入的 `__name__`
  - [ ] 知道模組搜尋順序與 `sys.path`、了解 `__pycache__` 的用途，並避免檔名遮蔽內建模組
  - [ ] 會使用 `dir(module)` 與無參數 `dir()` 檢視命名空間內容
- [ ] **套件（Packages）**
  - [ ] 能規劃套件資料夾結構並正確建立 `__init__.py`
  - [ ] 理解絕對匯入與相對匯入（`.` / `..`）的差異，並知道相對匯入模組須以 `python -m` 執行
  - [ ] 理解 `__all__` 如何控制 `from pkg import *`（以及單一模組 `import *`）的匯入清單

## 輸入輸出與例外

- [ ] **輸出格式化**
  - [ ] 了解 `str()` 與 `repr()` 的差異
  - [ ] 熟練 f-strings（`f"{var}"`）、寬度對齊、小數精度、千分位、百分比、`!r` 與除錯 `=` 語法
  - [ ] 會使用 `str.format()`（含模板延後填入、字典解包）與手動對齊方法（`rjust`、`ljust`、`center`、`zfill`）
- [ ] **檔案讀寫（File I/O）**
  - [ ] 熟悉 `open()` 各種模式（`r`、`w`、`x`、`a`、`r+`、`b`、`t`）與 `encoding="utf-8"` 最佳實務
  - [ ] 習慣使用 `with` 陳述句自動關閉檔案，知道逐行疊代 `for line in f:`、`.read()`、`.write()`、`tell()` 與 `seek()`
  - [ ] 熟練 `json.dumps()`、`json.loads()`、`json.dump()`、`json.load()`（含 `ensure_ascii=False` 與 `indent`），了解 JSON 與 Python 型別差異
- [ ] **錯誤與例外（Errors and Exceptions）**
  - [ ] 能區分語法錯誤（`SyntaxError`）與執行期例外，並能由下而上解讀 Traceback
  - [ ] 熟練 `try` / `except` / `else` / `finally` 的完整執行流程，避免裸 `except:` 與 `finally` 內 `return`
  - [ ] 會使用 `raise`、`raise ... from err`、`raise ... from None`，以及 Python 3.11+ 的 `add_note()`
  - [ ] 能依模板建立繼承自 `Exception`、以 `Error` 結尾的自訂例外類別
  - [ ] 理解 Python 3.11+ 的 `ExceptionGroup` 與 `except*` 的適用情境與多分支匹配特性

## 物件導向

- [ ] **作用域與命名空間（Scopes and Namespaces）**
  - [ ] 理解命名空間的對應概念與內建／全域／區域生命週期
  - [ ] 熟悉 **LEGB** 規則，能正確使用 `global` 與 `nonlocal` 並避免 `UnboundLocalError`
- [ ] **類別（Classes）基礎**
  - [ ] 清楚類別物件與實例物件的差別，以及綁定方法物件的運作方式
  - [ ] 熟練撰寫 `__init__()` 與 `self`，記得在方法內用 `self.` 存取屬性及其他方法
  - [ ] 清楚區分類別變數與實例變數，能避開可變類別變數共用陷阱
- [ ] **繼承與進階特性**
  - [ ] 能使用單一繼承、方法覆寫與 `super()` 擴充父類別行為
  - [ ] 理解多重繼承與 **MRO**（`__mro__`）以及 `super()` 在菱形繼承中的協作機制
  - [ ] 會用 `isinstance()` 與 `issubclass()` 檢查型別與繼承關係（含 `bool` 繼承 `int`）
  - [ ] 理解 `_name` 慣例、`__name` 名稱修飾（`_ClassName__name`）與 `__name__` 魔術方法的差別
- [ ] **疊代器與產生器（核心進階觀念）**
  - [ ] 分得清楚可疊代物件（Iterable）與疊代器（Iterator），能實作 `__iter__()` 與 `__next__()`
  - [ ] 能使用 `yield` 撰寫產生器函式，理解惰性求值與自動引發 `StopIteration`
  - [ ] 熟用產生器運算式 `(...)`，清楚它與串列生成式 `[...]` 在記憶體與單次走訪上的取捨

## 標準函式庫

- [ ] **系統與路徑操作**：`os`、`shutil`、`sys`、`glob`、`pathlib`（能用 `Path` 跨平台讀寫與搜尋）
- [ ] **字串與資料處理**：`re`、`datetime`、`math`、`random`、`statistics`
- [ ] **資料壓縮與歸檔**：`zlib`、`gzip`、`zipfile`
- [ ] **效能與測試**：`timeit`、`doctest`、`unittest`
- [ ] **進階實戰模組（Part II）**：
  - [ ] `logging`（理解 5 個等級與 `getLogger(__name__)`）
  - [ ] `decimal`（記得傳字串與 `quantize` + `ROUND_HALF_UP`）
  - [ ] `threading`（理解 I/O-bound、GIL 限制與 `Lock`）
  - [ ] `collections`、`itertools`、`functools`（知道常用工具與惰性求值觀念）

## 虛擬環境與 pip

- [ ] **虛擬環境（Virtual Environments）**
  - [ ] 理解虛擬環境如何透過獨立的 `site-packages` 避免套件版本衝突
  - [ ] 能使用內建 `venv`（`python -m venv .venv`）建立虛擬環境
  - [ ] 熟悉目前作業系統的啟用指令、驗證方式（`sys.executable` / `sys.prefix != sys.base_prefix`）與 `deactivate`
  - [ ] 知道 `.venv/` 不應放原始碼，也不應提交進 Git（須加入 `.gitignore`）
- [ ] **套件管理工具 `pip`**
  - [ ] 養成使用 `python -m pip` 的習慣，能安裝、指定版本（`==`、`>=`、`<`、`~=`）、升級與移除套件
  - [ ] 會用 `pip list`、`pip show`、`pip check` 檢視與診斷環境
  - [ ] 能使用 `pip freeze > requirements.txt` 匯出環境，並在全新虛擬環境用 `pip install -r requirements.txt` 完整重現
  - [ ] 了解「完整鎖定版」與「精簡直接依賴版」`requirements.txt` 的差異與適用時機

## 進階語言參考

- [ ] **[Python 語言參考（Language Reference）](https://docs.python.org/zh-tw/3/reference/index.html)**
  - [ ] 理解資料模型（Data Model）與常見魔術方法（`__str__`、`__repr__`、`__len__`、`__eq__`、`__hash__`、`__enter__`、`__exit__`）
  - [ ] 理解描述器協定（`__get__`、`__set__`、`__delete__`、`__set_name__`）、資料／非資料描述器與屬性查找順序
  - [ ] 理解裝飾器底層原理（閉包、語法糖、執行時機、`functools.wraps`、帶參數與疊加順序）
- [ ] **靜態型別提示（Type Hints）**
  - [ ] 能使用現代語法（`list[int]`、`int | None`、`collections.abc`、`TypedDict`、`Protocol`、PEP 695 泛型）撰寫清晰型別提示
  - [ ] 知道型別提示是給靜態檢查工具使用，並了解 Python 3.14 延遲求值（PEP 649 / `annotationlib`）
- [ ] **[Python 安裝與使用](https://docs.python.org/zh-tw/3/using/index.html)**
  - [ ] 熟悉 Windows / macOS / Linux 直譯器呼叫、關鍵命令列旗標（`-X utf8`、`-m`、`-u`、`-I`）與環境變數（`PATH`、`PYTHONPATH`、`PYTHONUTF8`）
  - [ ] 會用 `sys.executable`、`sys.prefix != sys.base_prefix`、`python -m pip` 排查環境問題
- [ ] **[HOWTO 指南](https://docs.python.org/zh-tw/3/howto/index.html)**
  - [ ] 知道何時查閱正規表達式、Unicode、日誌、Socket 程式設計、排序等官方精選專題教學
