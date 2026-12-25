# 直譯器與執行方式

Python 是一門直譯式（interpreted）程式語言：你可以不用先經過編譯步驟，直接一行一行執行程式碼，非常適合快速實驗與原型開發。

## 呼叫直譯器與離開方式

在終端機（命令提示字元 / PowerShell / Terminal）中，不同作業系統的常用啟動指令如下：

| 作業系統 | 啟動指令 | 檢查版本 | 離開 REPL 快捷鍵 |
| :--- | :--- | :--- | :--- |
| Windows | `py` 或 `python` | `py --version` / `python --version` | `Ctrl + Z` 後按 `Enter` |
| macOS / Linux | `python3` | `python3 --version` | `Ctrl + D` |

> **小提示**：在任何系統中，也可以直接輸入 `quit()` 或 `exit()` 離開互動式模式（Python 3.13+ 的互動式直譯器亦支援直接輸入 `quit` 或 `exit` 不加括號）。

## 執行腳本與常用命令列選項

除了直接啟動互動式模式，直譯器也支援多種呼叫方式（以下以 `python` 為例，macOS / Linux 請改用 `python3`）：

| 指令寫法 | 用途說明 | 範例 |
| :--- | :--- | :--- |
| `python` | 進入互動式模式（REPL） | `python` |
| `python script.py` | 執行指定的 Python 腳本檔案 | `python hello.py` |
| `python -c command` | 直接執行傳入的字串程式碼 | `python -c "print(2 ** 10)"` |
| `python -m module` | 將標準函式庫或套件模組當作腳本執行 | `python -m http.server` |
| `python -i script.py` | 執行完腳本後**停留在互動式模式**，方便檢查變數狀態 | `python -i calc.py` |

> **注意**：使用 `-c` 或 `-m` 時，若指令中包含空白或特殊符號，請用引號包住，避免被終端機（Shell）誤解析。

## 參數傳遞（`sys.argv`）

在命令列執行腳本時，腳本名稱與後方附加的參數會以**字串串列**的形式存放在標準函式庫的 `sys.argv` 中。

建立一個 `args_demo.py`：

```python
import sys

print("完整參數串列：", sys.argv)
print("腳本名稱：", sys.argv[0])
print("額外參數數量：", len(sys.argv) - 1)
```

執行結果：

```text
$ python args_demo.py hello 123
完整參數串列： ['args_demo.py', 'hello', '123']
腳本名稱： args_demo.py
額外參數數量： 2
```

不同呼叫方式下，`sys.argv[0]` 的內容會有所不同：

| 呼叫方式 | `sys.argv[0]` 的值 |
| :--- | :--- |
| `python script.py foo` | `'script.py'` |
| `python -c "import sys; print(sys.argv)" foo` | `'-c'` |
| `python -m mymod foo` | 該模組檔案的完整路徑 |
| 互動式模式（REPL）直接讀取 | `''`（空字串） |

> **常見陷阱**：`sys.argv` 裡的所有元素都是**字串（`str`）**，即使輸入 `123`，也要用 `int("123")` 或 `float("123")` 轉換後才能進行數值運算。

## 互動式模式（REPL）的操作技巧

REPL 代表 **Read–Eval–Print Loop**（讀取 → 求值 → 印出 → 循環）。

1. **主提示字元與次提示字元**
   - `>>>`（主提示字元）：等待你輸入新的指令或運算式。
   - `...`（次提示字元）：代表目前仍在多行敘述（例如 `if`、`while`、`def`）中，需要縮排繼續輸入，最後按一次空白行結束該區塊。

   ```python
   >>> the_world_is_flat = True
   >>> if the_world_is_flat:
   ...     print("小心別掉下去！")
   ...
   小心別掉下去！
   ```

2. **使用 `_` 取得上一個運算結果**
   - 在互動式模式中，最後一次**未指派給變數**的運算結果，會自動存入 `_` 變數（非常適合連續計算）。

   ```python
   >>> tax = 12.5 / 100
   >>> price = 100.50
   >>> price * tax
   12.5625
   >>> price + _
   113.0625
   >>> round(_, 2)
   113.06
   ```

   > **注意**：`_` 應視為「唯讀」的暫存結果。如果你自己寫了 `_ = 10`，會建立一個同名的區域變數並覆蓋原本的內建行為。此外，`_` 的自動記錄功能**只在互動式模式有效**，一般 `.py` 腳本不會自動更新它。

3. **歷史指令與內建說明**
   - 使用鍵盤 `↑` / `↓` 方向鍵可叫出之前輸入過的指令。
   - 使用 `help(print)` 或 `help("str")` 可直接在終端機查閱官方說明（按 `q` 離開說明畫面）。
   - Python 3.13 起，互動式直譯器內建**彩色語法強調、更友善的多行編輯與歷史瀏覽**（亦可使用 `F2` 檢視歷史紀錄）。

4. **註解（Comments）**
   - Python 註解以 `#` 開頭，一直延伸到該行結尾。
   - 註解可以獨立一行，也可以放在程式碼後方；但**字串引號內的 `#` 只是一般字元，不是註解**。

   ```python
   # 這是第一行註解
   spam = 1  # 這是行尾註解
   text = "# 這不是註解，因為它在引號裡面。"
   ```

## 原始碼編碼設定（UTF-8）

在 **Python 3** 中，原始碼檔案預設一律以 **UTF-8** 編碼讀取。這代表你可以在註解、字串中放心使用繁體中文、日文、Emoji 等 Unicode 字元。

```python
# 預設即為 UTF-8，可直接撰寫中文註解與字串
greeting = "哈囉，世界！"
print(greeting)
```

若因特殊舊系統需求必須改用其他編碼（例如 `cp1252` 或 `big5`），才需要在檔案開頭加入特殊編碼宣告註解：

```python
# -*- coding: cp1252 -*-
```

- 編碼宣告必須放在**檔案第 1 行**。
- 例外：若第 1 行是 Unix 系統的 Shebang（例如 `#!/usr/bin/env python3`），則編碼宣告必須放在**第 2 行**：

```python
#!/usr/bin/env python3
# -*- coding: utf-8 -*-
```

> **實務建議**：現代 Python 專案請統一將編輯器儲存格式設為 **UTF-8（無 BOM）**，並保持預設值即可，不需刻意加上編碼宣告，避免跨平台亂碼問題。
