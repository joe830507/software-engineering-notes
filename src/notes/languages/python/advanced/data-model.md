# 資料模型與魔術方法

## 「語言參考」與「教學／函式庫參考」的差異

| 官方分區 | 回答的問題 | 何時去查 |
| :--- | :--- | :--- |
| [Python 教學（Tutorial）](https://docs.python.org/zh-tw/3/tutorial/index.html) | 新手怎麼入門這個功能？ | 第一次接觸某語法觀念時 |
| [標準函式庫參考（Library Reference）](https://docs.python.org/zh-tw/3/library/index.html) | 內建函式與模組怎麼呼叫？ | 查 `pathlib`、`json`、`typing` 等 API 參數與回傳值時 |
| [Python 語言參考（Language Reference）](https://docs.python.org/zh-tw/3/reference/index.html) | **底層語法規則與執行語意是什麼？** | 追查屬性查找順序、魔術方法契約、詞法／語法 BNF、作用域與例外傳遞細節時 |

## 萬物皆物件與魔術方法（Dunder Methods）

在 Python 中，數字、字串、函式、類別、模組全都是**物件（Objects）**，每個物件都有三個基本特性：

| 特性 | 取得方式 | 說明 |
| :--- | :--- | :--- |
| **識別碼（Identity）** | `id(obj)` | 物件生命週期內唯一且不變的整數（`is` 比較的就是 `id`） |
| **型別（Type）** | `type(obj)` | 決定物件支援哪些操作與可儲存的值 |
| **值（Value）** | 物件內容 | 有些物件的值可改變（可變，如 `list`），有些不可改變（不可變，如 `tuple`、`str`） |

Python 的語法（如 `len(x)`、`str(x)`、`x + y`、`with x:`、`for i in x:`）背後都透過雙底線包圍的特殊方法——俗稱**魔術方法（Magic / Dunder Methods）**（"dunder" 為 *double underscore* 的簡稱）——與物件互動。實作這些方法，就能讓自訂類別像內建型別一樣自然融入語言本身。

> **設計原則**：魔術方法是**給 Python 直譯器呼叫的協定**，不是讓你平常手動 `obj.__len__()` 的。請一律透過對應的內建函式或語法（`len(obj)`、`str(obj)`、`repr(obj)`、`obj1 == obj2`、`with obj:`）來觸發。

## 字串表示：`__repr__` 與 `__str__`

| 方法 | 觸發方式 | 目標對象 | 官方契約與建議 |
| :--- | :--- | :--- | :--- |
| `__repr__(self)` | `repr(obj)`、REPL 直接輸出、`f"{obj!r}"`、容器內列印元素 | **開發者／除錯** | 盡量資訊完整且無歧義；理想情況下是一段能重建出相同物件的合法 Python 運算式 |
| `__str__(self)` | `str(obj)`、`print(obj)`、`f"{obj}"` | **終端使用者** | 清晰好讀即可；若類別**沒有定義 `__str__`**，Python 會自動退回呼叫 `__repr__` |

```python
class Point:
    def __init__(self, x, y):
        self.x = x
        self.y = y

    def __repr__(self):
        return f"Point(x={self.x!r}, y={self.y!r})"

    def __str__(self):
        return f"({self.x}, {self.y})"

p = Point(3, 4)
print(str(p))        # (3, 4)
print(repr(p))       # Point(x=3, y=4)
print(f"{p} | {p!r}")  # (3, 4) | Point(x=3, y=4)
print([p])           # [Point(x=3, y=4)] — 容器內部元素會呼叫 __repr__
```

> **實務建議**：寫新類別時**至少先實作 `__repr__`**。少了 `__str__` 只是退回使用 `__repr__`，但少了 `__repr__` 時除錯只會看到 `<__main__.Point object at 0x...>`。

## 容器與長度：`__len__`（含真值判斷）與疊代協定

只要實作 `__len__`（回傳**非負整數**），物件就能支援 `len(obj)`；更重要的是，當類別沒有定義 `__bool__` 時，Python 在 `if obj:` 等布林判斷場合會**自動改看 `len(obj) != 0`**。

```python
class Playlist:
    def __init__(self, title, tracks=None):
        self.title = title
        self._tracks = list(tracks) if tracks else []

    def __repr__(self):
        return f"Playlist({self.title!r}, tracks={self._tracks!r})"

    def __len__(self):
        return len(self._tracks)

    def __getitem__(self, index):
        return self._tracks[index]

    def __contains__(self, item):
        return item in self._tracks

empty = Playlist("待聽清單")
print(len(empty), bool(empty))  # 0 False

chill = Playlist("夜晚精選", ["Track A", "Track B", "Track C"])
print(len(chill), bool(chill))  # 3 True
print(chill[0], chill[-1])      # Track A Track C
print("Track B" in chill)       # True
for track in chill:             # 有 __getitem__ 也能疊代（更完整建議實作 __iter__）
    print("正在播放：", track)
```

> **細節提醒**：`__len__` 必須回傳 `>= 0` 的整數（回傳負數或非整數會拋出 `ValueError` / `TypeError`）；而在實作序列容器時，若想要切片回傳 `Playlist` 而非 `list`，則需在 `__getitem__` 判斷 `isinstance(index, slice)`。

## 相等性與雜湊契約：`__eq__` 與 `__hash__`

預設情況下，自訂類別的 `==` 比較的是物件識別碼（`is`），並可用於 `set` 或當成 `dict` 的鍵。一旦你覆寫了 `__eq__`，Python 會自動將 **`__hash__` 設為 `None`**（變為不可雜湊），以維持關鍵不變量：

> **核心契約**：若 `a == b` 為 `True`，則 `hash(a) == hash(b)` **必須**也為 `True`。且雜湊值在物件作為字典鍵／集合元素期間**不可改變**。

```python
class Tag:
    def __init__(self, name):
        self._name = name  # 建議保持唯讀（例如透過 @property 僅提供讀取）

    @property
    def name(self):
        return self._name

    def __repr__(self):
        return f"Tag({self._name!r})"

    def __eq__(self, other):
        if not isinstance(other, Tag):
            return NotImplemented  # 讓 Python 嘗試反向比較 other.__eq__(self)
        return self._name == other._name

    def __hash__(self):
        return hash((type(self), self._name))

a, b = Tag("python"), Tag("python")
print(a == b, a is b)        # True False
print(len({a, b}))           # 1 — 正確實作 __hash__ 後可放入 set / 當 dict 的鍵
```

> **注意**：`__eq__` 遇到不相容型別時**應該回傳 `NotImplemented`（不是 `raise NotImplementedError`，也不是直接回傳 `False`）**，這樣 Python 才會再給右側運算元一次比較的機會，最後兩邊都不認得時才回傳 `False`。

## 情境管理器協定（Context Manager）：`__enter__` 與 `__exit__`

[檔案讀寫](#/languages/python/io/files-json)用過的 `with open(...) as f:` 背後就是**情境管理器協定**。任何實作 `__enter__` 與 `__exit__` 的物件都能配合 `with` 陳述句，保證「進入時取得資源、離開時一定清理資源」（即使途中發生例外也不例外）。

```text
with expr as var:
    ├─ 1. 執行 expr.__enter__()，將回傳值指派給 var
    ├─ 2. 執行 with 區塊主體
    └─ 3. 離開區塊時呼叫 expr.__exit__(exc_type, exc_val, exc_tb)
           ├─ 無例外：三個參數皆為 None
           └─ 有例外：傳入例外類別、實例與 traceback
                ├─ 回傳真值（True）→ 抑制（吞掉）該例外，程式繼續往下跑
                └─ 回傳假值（False / None）→ 讓該例外繼續往外拋出
```

```python
import time

class Timer:
    def __init__(self, label):
        self.label = label
        self.elapsed = 0.0

    def __enter__(self):
        self._start = time.perf_counter()
        return self  # as t 會接到這個 Timer 實例

    def __exit__(self, exc_type, exc_val, exc_tb):
        self.elapsed = time.perf_counter() - self._start
        status = "中斷" if exc_type else "完成"
        print(f"[{self.label}] {status}，耗時 {self.elapsed:.6f} 秒")
        return False  # 不抑制例外，讓錯誤正常往外傳遞

with Timer("加總計算") as t:
    total = sum(range(100_000))
print("計算結果：", total, "耗時屬性：", round(t.elapsed, 6))
```

> **快速寫法**：如果只是寫一段簡單的「進入 → `yield` → 清理」流程，也可以用標準函式庫 `@contextlib.contextmanager` 搭配 `try ... finally`：
>
> ```python
> from contextlib import contextmanager
>
> @contextmanager
> def tag_block(name):
>     print(f"<{name}>")
>     try:
>         yield
>     finally:
>         print(f"</{name}>")
> ```

## 其他常見魔術方法速查表

| 類別 | 魔術方法 | 觸發方式與用途 |
| :--- | :--- | :--- |
| 建立與初始化 | `__new__(cls, ...)` / `__init__(self, ...)` | `__new__` 真正**建立**並回傳實例（不可變子類常用）；`__init__` **初始化**該實例 |
| 富比較排序 | `__lt__`、`__le__`、`__gt__`、`__ge__` | `<`、`<=`、`>`、`>=`；可搭配 `@functools.total_ordering` 只寫 `__eq__` 與 `__lt__` 自動補齊其餘 |
| 數值運算 | `__add__`、`__radd__`、`__sub__`、`__mul__` | `+`（左側／反向）、`-`、`*`（不相容型別一樣回傳 `NotImplemented`） |
| 可呼叫物件 | `__call__(self, *args, **kwargs)` | 讓實例能像函式一樣被 `obj(...)` 呼叫（有狀態回呼、類別裝飾器常用） |
| 疊代協定 | `__iter__(self)` / `__next__(self)` | `for` 迴圈與 `next()`（走完拋出 `StopIteration`） |
| 屬性存取攔截 | `__getattr__(self, name)` / `__getattribute__(self, name)` | `__getattr__` **只在找不到屬性時**才觸發；`__getattribute__` **每次存取都會觸發**（易造成無限遞迴，務必用 `super().__getattribute__(name)`） |
| 數值／索引轉換 | `__bool__`、`__int__`、`__index__` | 布林判斷、轉整數、作為切片索引或 `hex()`/`bin()` 的精確整數 |
