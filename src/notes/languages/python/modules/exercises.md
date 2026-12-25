# 模組與環境練習

先自己動手寫完、執行過，再切到「參考解答」核對。

建議在電腦中建立一個全新的練習資料夾（例如 `phase4_lab/`），親手建立檔案並在終端機執行驗證。

建議實際在終端機開一個空的練習資料夾（例如 `venv-demo`）動手操作一遍。

## 雙用途溫度轉換模組（`if __name__ == "__main__":`）

### 題目

建立 `temp_conv.py`，包含：
- `c_to_f(c)`：攝氏轉華氏（`c * 9 / 5 + 32`）
- `f_to_c(f)`：華氏轉攝氏（`(f - 32) * 5 / 9`）
- 加上 `if __name__ == "__main__":`，讓終端機執行 `python temp_conv.py 100` 時印出 `100.0°C = 212.0°F`；而在 REPL 執行 `import temp_conv` 時不會自動印出任何東西。

### 參考解答

```python
# temp_conv.py
"""攝氏與華氏溫度轉換模組。"""

def c_to_f(c: float) -> float:
    """將攝氏溫度轉換為華氏溫度。"""
    return c * 9 / 5 + 32

def f_to_c(f: float) -> float:
    """將華氏溫度轉換為攝氏溫度。"""
    return (f - 32) * 5 / 9

if __name__ == "__main__":
    import sys

    celsius = float(sys.argv[1])
    fahrenheit = c_to_f(celsius)
    print(celsius, "°C = ", fahrenheit, "°F", sep="")
```

測試方式：

```text
$ python temp_conv.py 100
100.0°C = 212.0°F

$ python -c "import temp_conv; print(temp_conv.f_to_c(212))"
100.0
```

## 使用 `dir()` 與 `sys.path` 探索環境

### 題目

在 `phase4_lab/` 啟動 Python REPL，依序觀察：
1. `import temp_conv` 後，執行 `dir(temp_conv)` 確認看到 `c_to_f`、`f_to_c` 與 `__name__`。
2. `from temp_conv import c_to_f as c2f`，再執行無參數 `dir()` 觀察目前命名空間多了哪些名稱。
3. 印出 `sys.path[0]`，確認 Python 為什麼找得到 `temp_conv.py`。

### 參考解答

```python
>>> import sys
>>> import temp_conv
>>> dir(temp_conv)
['__builtins__', '__cached__', '__doc__', '__file__', '__loader__', '__name__', '__package__', '__spec__', 'c_to_f', 'f_to_c']
>>> from temp_conv import c_to_f as c2f
>>> 'c2f' in dir()
True
>>> sys.path[0]
''  # 互動式模式中，'' 代表目前工作目錄
```

## 建立小型套件與 `__all__`

### 題目

在 `phase4_lab/` 建立以下結構：

```text
phase4_lab/
└── mytools/
    ├── __init__.py
    ├── math_ops.py   # 定義 add(a, b)
    └── text_ops.py   # 定義 shout(s) -> 回傳轉大寫並加 '!'
```

在 `mytools/__init__.py` 中設定 `__all__ = ["math_ops"]`（刻意不包含 `text_ops`），然後測試 `from mytools import *` 後，`math_ops` 與 `text_ops` 哪個可用？

### 參考解答

```python
# mytools/__init__.py
__all__ = ["math_ops"]
```

```python
# mytools/math_ops.py
def add(a, b):
    return a + b
```

```python
# mytools/text_ops.py
def shout(s):
    return s.upper() + "!"
```

在 `phase4_lab/` 執行測試：

```python
>>> from mytools import *
>>> math_ops.add(2, 3)
5
>>> text_ops.shout("hi")
NameError: name 'text_ops' is not defined
>>> from mytools import text_ops  # 明確匯入不受 __all__ 限制，仍可成功！
>>> text_ops.shout("hi")
'HI!'
```

## 相對匯入與 `python -m`

### 題目

在「建立小型套件與 `__all__`」的 `mytools/` 中新增 `report.py`，使用**相對匯入**匯入 `math_ops` 與 `text_ops`：
1. 呼叫 `math_ops.add(10, 20)` 並印出結果。
2. 呼叫 `text_ops.shout("done")` 並印出結果。
3. 比較 `python mytools/report.py` 與 `python -m mytools.report` 的執行結果。

### 參考解答

```python
# mytools/report.py
from . import math_ops, text_ops

print("加總：", math_ops.add(10, 20))
print("狀態：", text_ops.shout("done"))
```

在 `phase4_lab/` 執行比較：

```text
$ python mytools/report.py
ImportError: attempted relative import with no known parent package

$ python -m mytools.report
加總： 30
狀態： DONE!
```

## 建立、啟用、驗證與停用 `.venv`

### 題目

1. 建立名為 `venv-demo` 的資料夾並切換進去。
2. 建立名為 `.venv` 的虛擬環境並啟用。
3. 用 Python 印出 `sys.executable` 與 `sys.prefix != sys.base_prefix` 確認已進入虛擬環境。
4. 執行 `deactivate` 離開，再執行一次相同檢查，觀察輸出差異。

### 參考解答

Windows PowerShell 範例：

```powershell
mkdir venv-demo
cd venv-demo
py -m venv .venv
.\.venv\Scripts\Activate.ps1

python -c "import sys; print(sys.executable); print(sys.prefix != sys.base_prefix)"
# 預期：路徑指向 ...\venv-demo\.venv\Scripts\python.exe，第二行為 True

deactivate

# 停用後改用 py：若系統的 python 是 Microsoft Store 別名，會顯示「Python was not found」
py -c "import sys; print(sys.executable); print(sys.prefix != sys.base_prefix)"
# 預期：路徑回到系統全域 Python，第二行為 False
```

（macOS / Linux 請改用 `python3 -m venv .venv` 與 `source .venv/bin/activate`。）

## 安裝套件並檢視相依關係

### 題目

在啟用的 `.venv` 中：
1. 安裝 `requests`（注意：需要網路連線）。
2. 使用 `pip list` 觀察除了 `requests` 之外，還自動安裝了哪些相依套件。
3. 使用 `pip show requests` 找出它的 `Location`（是否位於 `.venv` 的 `site-packages`？）與 `Requires` 欄位。
4. 使用 `python -c "import requests; print(requests.__version__)"` 確認可正常匯入。

### 參考解答

```bash
python -m pip install requests
python -m pip list
python -m pip show requests
python -c "import requests; print(requests.__version__)"
```

觀察重點：`Location` 會指向你專案的 `.venv\Lib\site-packages`（Windows）或 `.venv/lib/python3.x/site-packages`（macOS/Linux）；`Requires` 會列出 `charset-normalizer`、`idna`、`urllib3`、`certifi` 等套件。

## 匯出與重建可重現環境

### 題目

延續「安裝套件並檢視相依關係」：
1. 匯出目前套件清單到 `requirements.txt`。
2. 停用 `.venv`，接著建立第二個全新的虛擬環境 `.venv2` 並啟用。
3. 在 `.venv2` 中執行 `python -m pip list`，確認一開始是空的（只有 `pip`）。
4. 使用 `requirements.txt` 一次安裝所有套件，再用 `pip check` 確認沒有依賴衝突。
5. 練習結束後，刪除 `.venv2` 保持整潔。

### 參考解答

```powershell
# 仍在 .venv 內
python -m pip freeze > requirements.txt
deactivate

# 建立並切換到全新 .venv2
py -m venv .venv2
.\.venv2\Scripts\Activate.ps1
python -m pip list
python -m pip install -r requirements.txt
python -m pip check

# 確認完成後停用並刪除測試環境
deactivate
Remove-Item -Recurse -Force .venv2   # macOS/Linux: rm -rf .venv2
```

## 建立專案 `.gitignore`

### 題目

為 `venv-demo` 寫一份 `.gitignore`，確保 `.venv/` 與 `__pycache__/` 不會被 Git 追蹤，但 `requirements.txt` **會**被正常保留與提交。

### 參考解答

```gitignore
.venv/
venv/
__pycache__/
*.py[cod]
```

（`requirements.txt` 不在忽略名單中，因此會與原始碼一起進入版控。）
