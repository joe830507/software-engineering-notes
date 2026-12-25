# 模組選用與查文件

## 依需求找標準模組

| 你遇到的需求 | 優先查閱的標準模組 |
| :--- | :--- |
| 跨平台組路徑、讀寫文字檔、找 `.py` 檔 | `pathlib` |
| 複製／搬移／刪除資料夾 | `shutil` |
| 讀環境變數、操作 `stderr` / 結束碼 | `os`、`sys` |
| 比對 Email、日期格式、批次文字取代 | `re` |
| 計算日期差距、解析時間字串、UTC 時間 | `datetime` |
| 抽籤、洗牌（非安全用途） | `random`（安全 Token 用 `secrets`） |
| 算平均、中位數、標準差 | `statistics` |
| 產生 `.zip` 壓縮包或讀寫 `.gz` | `zipfile`、`gzip`（串流 bytes 用 `zlib`） |
| 比較兩段小程式的速度 | `timeit` |
| 幫函式寫自動化驗證測試 | `doctest`、`unittest` |
| 取代正式環境的 `print()` 輸出日誌 | `logging` |
| 計算發票、稅額、金融金額 | `decimal` |
| 同時發送多個 I/O 等待任務 | `threading` |
| 統計次數、佇列、自動分組 | `collections` |
| 排列組合、串接大資料流 | `itertools` |
| 快取重複計算、固定部分函式參數 | `functools` |

## 依問題找官方文件

遇到未知語法或行為異常時，可以依問題類型快速定位查閱路徑：

| 你遇到的問題 | 先去哪裡查 |
| :--- | :--- |
| 某個模組／方法有哪些參數、預設值、會丟什麼例外？ | [標準函式庫參考](https://docs.python.org/zh-tw/3/library/index.html)（右上角搜尋框） |
| 為什麼 `a == b` 但不能丟進 `set`？屬性到底先找實例還是類別？ | [資料模型（Data Model）](https://docs.python.org/zh-tw/3/reference/datamodel.html) |
| 新版 Python（例如 3.12 / 3.13 / 3.14）有哪些新語法與棄用警告？ | [What's New in Python](https://docs.python.org/zh-tw/3/whatsnew/index.html) |
| 想知道某個語言設計「當初為什麼這樣決定」？ | 搜尋對應編號的 PEP（Python Enhancement Proposals） |
| 某個主題只知道大概，想看官方推薦最佳實務？ | [HOWTO 指南](https://docs.python.org/zh-tw/3/howto/index.html) |
| 沒開瀏覽器、想在終端機立刻確認 API 說明？ | REPL 中執行 `help(obj)`、`dir(obj)` 或 `inspect.signature(fn)` |

## 參考連結

#### 直譯器與基本型別

- [Python 官方說明文件（繁體中文版）](https://docs.python.org/zh-tw/3/)
- [Python 教學：1. 挑逗你的胃口](https://docs.python.org/zh-tw/3/tutorial/appetite.html)
- [Python 教學：2. 使用 Python 直譯器](https://docs.python.org/zh-tw/3/tutorial/interpreter.html)
- [Python 教學：3. Python 的非正式介紹](https://docs.python.org/zh-tw/3/tutorial/introduction.html)

#### 流程控制與函式

- [Python 教學：4. 更多流程控制工具](https://docs.python.org/zh-tw/3/tutorial/controlflow.html)
- [PEP 8 — Style Guide for Python Code](https://peps.python.org/pep-0008/)

#### 資料結構

- [Python 教學：5. 資料結構](https://docs.python.org/zh-tw/3/tutorial/datastructures.html)
- [標準函式庫參考：`collections.deque`](https://docs.python.org/zh-tw/3/library/collections.html#collections.deque)

#### 模組與套件

- [Python 教學：6. 模組](https://docs.python.org/zh-tw/3/tutorial/modules.html)

#### 輸入輸出與例外

- [Python 教學：7. 輸入和輸出](https://docs.python.org/zh-tw/3/tutorial/inputoutput.html)
- [Python 教學：8. 錯誤和例外](https://docs.python.org/zh-tw/3/tutorial/errors.html)
- [Python 標準函式庫：`json` 模組](https://docs.python.org/zh-tw/3/library/json.html)
- [Python 標準函式庫：內建例外階層](https://docs.python.org/zh-tw/3/library/exceptions.html)

#### 物件導向

- [Python 教學：9. 類別](https://docs.python.org/zh-tw/3/tutorial/classes.html)
- [內建函式參考：`super()`](https://docs.python.org/zh-tw/3/library/functions.html#super)
- [標準函式庫參考：`dataclasses`](https://docs.python.org/zh-tw/3/library/dataclasses.html)

#### 標準函式庫

- [Python 教學：10. 標準函式庫導覽](https://docs.python.org/zh-tw/3/tutorial/stdlib.html)
- [Python 教學：11. 標準函式庫導覽 - Part II](https://docs.python.org/zh-tw/3/tutorial/stdlib2.html)
- [Python 標準函式庫參考](https://docs.python.org/zh-tw/3/library/index.html)

#### 虛擬環境與 pip

- [Python 教學：12. 虛擬環境和套件](https://docs.python.org/zh-tw/3/tutorial/venv.html)
- [標準函式庫參考：`venv` — 建立虛擬環境](https://docs.python.org/zh-tw/3/library/venv.html)
- [PyPI（Python Package Index）](https://pypi.org/)
- [pip 官方文件](https://pip.pypa.io/)
- [Python Packaging User Guide](https://packaging.python.org/)

#### 進階語言參考

- [Python 語言參考（Language Reference）](https://docs.python.org/zh-tw/3/reference/index.html)
- [資料模型（Data Model）](https://docs.python.org/zh-tw/3/reference/datamodel.html)
- [標準函式庫：`typing` 模組](https://docs.python.org/zh-tw/3/library/typing.html)
- [Python 安裝與使用（Setup and Usage）](https://docs.python.org/zh-tw/3/using/index.html)
- [Python HOWTO 指南](https://docs.python.org/zh-tw/3/howto/index.html)
- [Regex HOWTO](https://docs.python.org/zh-tw/3/howto/regex.html) ｜ [Unicode HOWTO](https://docs.python.org/zh-tw/3/howto/unicode.html) ｜ [Logging HOWTO](https://docs.python.org/zh-tw/3/howto/logging.html) ｜ [Socket HOWTO](https://docs.python.org/zh-tw/3/howto/sockets.html) ｜ [Sorting HOWTO](https://docs.python.org/zh-tw/3/howto/sorting.html) ｜ [Descriptor Guide](https://docs.python.org/zh-tw/3/howto/descriptor.html)
