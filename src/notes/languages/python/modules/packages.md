# 套件

當專案模組越來越多時，就需要用**套件**（package）把相關的模組收進階層式資料夾裡，用「**點號 `.`**」來組織命名空間（例如 `sound.effects.echo`），避免不同模組名稱互相衝突。

## 目錄結構與 `__init__.py`

以下是 Python 官方教學經典的 `sound` 音效處理套件結構：

```text
sound/                          # 頂層套件
├── __init__.py                 # 初始化 sound 套件（可以是空檔）
├── formats/                    # 子套件：音訊格式轉換
│   ├── __init__.py
│   ├── wavread.py
│   ├── wavwrite.py
│   ├── aiffread.py
│   └── aiffwrite.py
├── effects/                    # 子套件：音效處理
│   ├── __init__.py
│   ├── echo.py
│   ├── surround.py
│   └── reverse.py
└── filters/                    # 子套件：濾波器
    ├── __init__.py
    ├── equalizer.py
    └── vocoder.py
```

### `__init__.py` 的作用

- 告訴 Python「這個資料夾是一個**一般套件（regular package）**」，防止名為 `string` 之類的普通資料夾不小心遮蔽模組搜尋路徑上真正的同名模組。
- 檔案可以是**完全空白**的，也可以放入：
  - 套件被匯入時要執行的初始化程式碼
  - 對外暴露的捷徑匯入（讓使用者少打幾層路徑）
  - `__all__` 變數（控制 `from pkg import *` 行為，見「`__all__` 控制匯入內容」分頁）

> **補充（Python 3.3+ 命名空間套件）**：技術上沒有 `__init__.py` 的資料夾仍可被視為隱含的「命名空間套件（namespace package）」，用來跨多個目錄拆散同一個套件。但對於絕大多數應用程式與函式庫，**仍建議明確建立 `__init__.py`**。

### 從套件匯入模組的 3 種寫法

```python
# 寫法 1：匯入子模組，呼叫時須寫完整階層名稱
import sound.effects.echo
sound.effects.echo.echofilter(input, output, delay=0.7, atten=4)

# 寫法 2：匯入子模組本身，呼叫時可省略套件前綴（官方推薦）
from sound.effects import echo
echo.echofilter(input, output, delay=0.7, atten=4)

# 寫法 3：直接匯入函式或變數
from sound.effects.echo import echofilter
echofilter(input, output, delay=0.7, atten=4)
```

> **重要語法限制**：
> - 使用 `import a.b.c` 時，**除了最後一個 `c` 可以是模組或套件外，前面的 `a`、`b` 都必須是套件**，而且 `c` **不可以是函式、類別或變數**。
> - 使用 `from package import item` 時，`item` 則可以是子套件、子模組，也可以是套件 `__init__.py` 內定義的函式、類別或變數。

## 絕對匯入（Absolute Import）與相對匯入（Relative Import）

當套件裡的子模組需要互相匯入（例如 `sound/effects/surround.py` 需要用到 `echo`、`formats` 與 `equalizer`），有兩種寫法：

### 絕對匯入（Absolute Import）— 推薦優先使用

從頂層套件名稱開始寫起，完整明確：

```python
# 位於 sound/effects/surround.py
from sound.effects import echo
from sound.filters import equalizer
```

### 相對匯入（Relative Import）

使用開頭的「點號 `.`」表示相對於**目前模組所在套件**的位置：
- `.` 代表目前套件（`sound.effects`）
- `..` 代表上一層套件（`sound`）
- `..filters` 代表同層的兄弟套件（`sound.filters`）

```python
# 位於 sound/effects/surround.py
from . import echo
from .. import formats
from ..filters import equalizer
```

### 絕對匯入 vs. 相對匯入比較

| 比較項目 | 絕對匯入 | 相對匯入 |
| :--- | :--- | :--- |
| 可讀性 | 極高（一眼看出完整路徑） | 中（需搭配當前檔案位置判讀） |
| 套件本身重新命名／搬移 | 需更新內部前綴 | 不受影響（套件內部相對關係不變） |
| 檔案移到別的套件 | 仍指向原本位置 | 路徑會失效 |
| PEP 8 建議 | **首選推薦** | 僅在非常複雜、層級很深的套件內部避免過長路徑時適度使用 |

### ⚠️ 經典地雷：含相對匯入的檔案不能直接 `python` 執行！

如果你在終端機直接執行：

```text
$ python sound/effects/surround.py
Traceback (most recent call last):
  ...
ImportError: attempted relative import with no known parent package
```

**原因**：直接執行檔案時，Python 會把它的 `__name__` 設為 `"__main__"`，導致直譯器不知道它屬於 `sound.effects` 套件，也就無法解析 `.` 與 `..`！

**正確執行方式**：切換到 `sound/` 的**上一層目錄**，改用 **`-m`** 以模組方式執行：

```text
$ python -m sound.effects.surround
```

> 使用 `python -m` 時，Python 會保留正確的套件階層資訊（並把目前目錄放進 `sys.path`），無論絕對匯入或相對匯入都能正常運作。

## `__all__` 控制匯入內容

當使用者寫了 `from sound.effects import *` 時，如果讓 Python 主動去掃描硬碟找出所有子模組，不僅速度慢，在某些作業系統（例如大小寫不敏感的檔案系統）還會導致檔名與模組名比對不一致。

因此，Python 採用**白名單機制 `__all__`**：

### 在套件的 `__init__.py` 中

```python
# sound/effects/__init__.py
__all__ = ["echo", "surround", "reverse"]
```

- **若有定義 `__all__`**（字串串列）：`from sound.effects import *` 會依序匯入清單裡列出的子模組（或 `__init__.py` 內同名物件）。
- **若沒有定義 `__all__`**：`from sound.effects import *` **不會**自動把資料夾裡的所有 `.py` 子模組都匯進來！它只會確保 `sound/effects/__init__.py` 被執行，並只匯入 `__init__.py` 裡已定義的名稱（以及此前已經被匯入過的子模組）。

### 在單一模組 `.py` 檔案中

`__all__` 也能寫在一般模組裡，用來指定「對外公開的 API 清單」：

```python
# math_helper.py
__all__ = ["add"]

def add(a, b):
    return a + b

def _internal_check(x):
    return x >= 0

def helper_only():
    return "未被列入 __all__"
```

此時執行 `from math_helper import *`，只會匯入 `add`，**不會**匯入 `_internal_check` 和 `helper_only`。

> **常見誤解釐清**：
> 1. `__all__` 的元素必須是**字串**（例如 `["echo"]`，不能寫 `[echo]`）。
> 2. `__all__` **只會影響 `from ... import *`**，它**不會**阻止別人明確寫 `from math_helper import helper_only` 或 `from math_helper import _internal_check`。
> 3. 若套件 `__init__.py` 內定義了與某子模組同名的函式，且該名稱也在 `__all__` 中，匯入時會以 `__init__.py` 內的區域定義為優先。
> 4. 雖然懂得如何正確定義 `__all__` 很重要，但**撰寫匯入端程式碼時，仍然建議明確列出需要的名稱**（`from sound.effects import echo, surround`），不要濫用 `import *`。
