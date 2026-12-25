# Python 總覽與學習地圖

> 內容整理自《Python 學習手冊》，以 [Python 官方繁體中文文件](https://docs.python.org/zh-tw/3/)為基準。範例以 Python 3.14 驗證，各語法的最低版本需求標註於內文。

## 學習路線

| 階段 | 頁面 | 官方教學章節 |
| --- | --- | --- |
| 一、直譯器與基本型別 | [直譯器與執行方式](#/languages/python/basics/interpreter)、[數字、字串與串列](#/languages/python/basics/types)、[變數、print 與第一支程式](#/languages/python/basics/first-program) | 1～3 |
| 二、流程控制與函式 | [條件判斷與迴圈](#/languages/python/basics/control-flow)、[函式](#/languages/python/basics/functions) | 4 |
| 三、資料結構 | [串列進階](#/languages/python/data/list)、[元組、集合與字典](#/languages/python/data/tuple-set-dict)、[迴圈技巧與比較規則](#/languages/python/data/looping) | 5 |
| 四、模組與套件 | [模組](#/languages/python/modules/modules)、[套件](#/languages/python/modules/packages) | 6 |
| 五、輸入輸出與例外 | [輸出格式化](#/languages/python/io/formatting)、[檔案讀寫與 JSON](#/languages/python/io/files-json)、[錯誤與例外](#/languages/python/io/exceptions) | 7～8 |
| 六、物件導向 | [作用域與命名空間](#/languages/python/oop/scope)、[類別基礎](#/languages/python/oop/classes)、[繼承與進階特性](#/languages/python/oop/inheritance)、[疊代器與產生器](#/languages/python/oop/iterators-generators) | 9 |
| 七、標準函式庫 | [系統、路徑與壓縮](#/languages/python/stdlib/system-files)、[正規表達式、日期與數學](#/languages/python/stdlib/data)、[效能測量與測試](#/languages/python/stdlib/testing)、[日誌、Decimal、執行緒與三大工具模組](#/languages/python/stdlib/advanced) | 10～11 |
| 八、虛擬環境與 pip | [虛擬環境](#/languages/python/modules/venv)、[pip 與 requirements.txt](#/languages/python/modules/pip) | 12 |
| 九、進階語言參考 | [資料模型與魔術方法](#/languages/python/advanced/data-model)、[描述器與裝飾器](#/languages/python/advanced/descriptors-decorators)、[型別提示](#/languages/python/advanced/type-hints)、[安裝與直譯器管理](#/languages/python/advanced/installation)、[官方 HOWTO 導讀](#/languages/python/advanced/howto) | 語言參考、HOWTO |

以官方教學（Tutorial）為主軸，標準函式庫參考與語言參考當成辭典查閱，不需要從頭到尾背下所有函式。每組主題最後都有附解答的練習；全部讀完後，用[自我檢核清單](#/languages/python/appendix/checklist)確認有沒有遺漏。

- **標準函式庫**：重點是知道內建有哪些輪子可用，需要時再查[模組選用與查文件](#/languages/python/appendix/lookup)。
- **進階語言參考**：重點是看懂核心協定（資料模型、描述器、裝飾器）、能用型別提示保護大型專案，並知道遇到疑難時該翻哪一份官方文件。

## 各階段目標

### 直譯器與基本型別

完成後，你應該能夠：

1. 在終端機正確啟動、離開 Python 直譯器，並執行 `.py` 腳本與傳遞命令列參數。
2. 熟練使用互動式模式（REPL）進行快速測試與除錯，並了解原始碼編碼（UTF-8）設定。
3. 掌握數字（`int`、`float`）、文字（`str`）與串列（`list`）的基本運算、索引與切片規則。
4. 理解「**不可變（immutable）**」與「**可變（mutable）**」以及變數參照與淺拷貝的初步差異。
5. 運用變數指派、多重指派、`print()` 輸出與 `while` 迴圈寫出第一支邏輯程式（如費氏數列）。

### 流程控制與函式

完成後，你應該能夠：

1. 使用 `if` / `elif` / `else`、`for` 迴圈與 `range()` 撰寫常見的判斷與疊代邏輯。
2. 掌握 `break`、`continue`、迴圈 `else` 子句與 `pass` 的用途與執行流程。
3. 使用 Python 3.10+ 的 `match` / `case` 進行結構化模式比對。
4. 熟練定義函式（`def`、`return`），並理解預設引數、關鍵字引數、`*args`、`**kwargs`、參數解包，以及 `/` 與 `*` 參數限制。
5. 善用 `lambda` 匿名函式、文件字串（Docstrings）與函式註釋（Annotations），並寫出符合 PEP 8 核心原則的程式碼。

### 資料結構

完成後，你應該能夠：

1. 熟練運用串列（`list`）常用方法，並能以串列實作堆疊（Stack）、以 `collections.deque` 實作高效能佇列（Queue）。
2. 使用**串列生成式**（List Comprehensions）與巢狀串列生成式，寫出簡潔清晰的資料轉換與過濾程式。
3. 掌握 `del` 陳述句、元組（`tuple`）與序列解包、集合（`set`）運算，以及字典（`dict`）操作與字典生成式，並清楚分辨四種集合型別的使用時機。
4. 熟用 `enumerate()`、`zip()`、`reversed()`、`sorted()` 與 `.items()` 等進階迴圈技巧。
5. 了解 Python 的串接比較、短路求值與序列字典序比較規則。

### 模組與套件

完成後，你應該能夠：

1. 將可重用的函式與變數整理成獨立模組（`.py` 檔），熟練運用 `import`、`from ... import ...` 與 `as` 別名語法。
2. 正確使用 `if __name__ == "__main__":`，讓同一個 `.py` 檔案同時具備「可被匯入的模組」與「可獨立執行的腳本」兩種身分。
3. 理解 Python 的模組搜尋順序（`sys.path`）、`__pycache__` 位元組碼快取，並會用 `dir()` 檢視模組與命名空間內容。
4. 設計清楚的套件（Packages）目錄結構與 `__init__.py`，正確區分絕對匯入與相對匯入，並了解如何以 `__all__` 控制 `import *` 的行為。

### 輸入輸出與例外

完成後，你應該能夠：

1. 熟練使用 **f-strings**（現代首選）、`str.format()` 與手動對齊方法，輸出清晰易讀的格式化文字。
2. 正確使用 `open()`（含模式與 `encoding="utf-8"`）搭配 **`with` 陳述句** 安全地讀寫文字檔與二進位檔。
3. 使用標準函式庫 **`json` 模組**（`dumps`、`loads`、`dump`、`load`）儲存與還原結構化資料，並了解常見型別限制。
4. 清楚區分語法錯誤與執行期例外，熟練運用 `try` / `except` / `else` / `finally` 撰寫健壯的錯誤處理流程。
5. 善用 `raise`、例外鏈結（`from`）、自訂例外類別，以及 Python 3.11+ 的 **`ExceptionGroup` / `except*`** 處理多重錯誤。

### 物件導向

完成後，你應該能夠：

1. 理解 Python 的**命名空間**（Namespaces）與 **LEGB 作用域規則**，並正確使用 `global` 與 `nonlocal`。
2. 定義自己的**類別**（Classes）與**實例**（Instances），熟悉 `__init__()`、`self`、方法綁定機制，以及類別變數與實例變數的差異。
3. 運用**單一繼承、多重繼承、方法覆寫**（Overriding）與 `super()` 設計可擴充的類別階層，理解 **MRO**，並會用 `isinstance()`、`issubclass()` 檢查型別關係。
4. 掌握 Python 私有變數的慣例，正確區分單底線 `_`、雙底線 `__`（名稱修飾）與魔術方法 `__name__`。
5. 實作自訂**疊代器**（Iterators，`__iter__()` / `__next__()`），並熟練使用**產生器**（Generators，`yield`）與**產生器運算式**（Generator Expressions）撰寫高效、省記憶體的資料處理程式。

### 標準函式庫

完成後，你應該能夠：

1. 優先使用現代的 `pathlib`，並熟悉 `os`、`shutil`、`sys`、`glob` 處理檔案、目錄與系統操作。
2. 運用 `re`、`datetime`、`math`、`random`、`statistics` 處理文字比對、日期計算與數值統計。
3. 使用 `zlib`、`gzip`、`zipfile` 進行資料串流與檔案壓縮歸檔。
4. 使用 `timeit` 測量程式片段效能，並能以 `doctest` 與 `unittest` 撰寫基礎自動化測試。
5. 掌握進階實戰模組：`logging`、`decimal`、`threading`，以及資料處理三劍客 `collections`、`itertools`、`functools`。

### 虛擬環境與 pip

完成後，你應該能夠：

1. 理解為什麼 Python 專案需要虛擬環境，以及它如何與 `sys.path` 和套件搜尋機制協作。
2. 使用內建 `venv` 模組在 Windows / macOS / Linux 上建立、啟用、驗證、停用與安全刪除虛擬環境。
3. 熟練使用 `python -m pip` 安裝、指定版本、升級、檢視與移除來自 PyPI 的第三方套件。
4. 運用 `pip freeze > requirements.txt` 與 `pip install -r requirements.txt` 匯出並完整重現專案環境。
5. 掌握 `.gitignore` 管理、Windows PowerShell 常見坑點（執行原則與重導向編碼），以及 `pip freeze` 與精簡依賴清單的實務差異。

### 進階語言參考

完成後，你應該能夠：

1. 理解 Python 的**資料模型（Data Model）**，熟練實作常見魔術方法（`__str__`、`__repr__`、`__len__`、`__eq__`、`__hash__`、`__enter__`、`__exit__` 等），讓自訂物件融入內建語法。
2. 掌握**描述器**（Descriptors）協定與屬性查找順序，看懂 `@property`、`@classmethod`、`@staticmethod` 與方法綁定背後的共同原理。
3. 從閉包與高階函式的角度理解**裝飾器**（Decorators）底層運作，並能正確撰寫含 `functools.wraps`、可帶參數與可疊加的裝飾器。
4. 使用現代 Python 語法（`list[int]`、`int | None`、PEP 695 泛型、`Protocol`、`TypedDict`）搭配 `typing` 模組撰寫可維護的靜態型別提示，並了解 Python 3.14 的延遲註解求值（PEP 649 / `annotationlib`）。
5. 熟悉 Windows / macOS / Linux 三大平台的直譯器管理、關鍵命令列旗標與環境變數，並善用官方 **HOWTO 指南**查閱專題。
