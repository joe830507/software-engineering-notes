# 型別提示

## 定位：靜態檢查 ≠ 執行期強制

Python 依然是**動態型別語言**。加上型別提示後，**Python 直譯器在執行期不會自動阻擋型別錯誤**；型別提示的主要價值在於：

1. **靜態型別檢查器**（如 `mypy`、`pyright`）在程式上線前就抓出型別不匹配、`None` 未防呆等錯誤。
2. **IDE 自動補全與重構**（VS Code Pylance 等）更精準。
3. **活文件（Live Documentation）**：大型專案中一眼看懂參數與回傳結構。

```python
def greet(name: str) -> str:
    return f"Hello, {name}"

print(greet("Alice"))  # Hello, Alice
print(greet(123))      # 執行期照樣印出 Hello, 123！（但 mypy / pyright 會報錯）
```

## 現代 Python 型別語法演進對照表

閱讀舊文章或維護舊專案時常看到 `from typing import List, Dict, Optional, Union`，**現代 Python（3.12+）建議優先使用更簡潔的內建語法**：

| 用途 | 舊式寫法 | 現代寫法 | 最低版本 |
| :--- | :--- | :--- | :--- |
| 內建集合泛型 | `typing.List[int]`、`typing.Dict[str, int]`、`typing.Set[str]`、`typing.Tuple[int, str]` | `list[int]`、`dict[str, int]`、`set[str]`、`tuple[int, str]` | 3.9+ |
| 抽象集合介面 | `typing.Sequence[T]`、`typing.Mapping[K, V]`、`typing.Callable[...]` | 從 `collections.abc` 匯入 `Sequence`、`Mapping`、`Callable`、`Iterable` | 3.9+ |
| 聯集型別 | `typing.Union[int, str]` | `int \| str` | 3.10+ |
| 可為 `None` | `typing.Optional[str]` | `str \| None` | 3.10+ |
| 型別別名 | `Vector: TypeAlias = list[float]`（`TypeAlias` 為 3.10+） | `type Vector = list[float]` | 3.12+（PEP 695） |
| 泛型函式／類別 | `T = TypeVar("T")` + `Generic[T]` | `def f[T](x: T) -> T:` / `class Box[T]:` | 3.12+（PEP 695） |

## 常用 `typing` 與 `collections.abc` 實戰工具

```python
from collections.abc import Callable, Iterable, Mapping, Sequence
from typing import Any, Final, Literal, Protocol, Self, TypedDict

# 1. 常數與字面值限制
MAX_RETRIES: Final = 3
type LogLevel = Literal["DEBUG", "INFO", "WARNING", "ERROR"]

# 2. 參數盡量用抽象介面（放寬輸入），回傳值用具體型別（明確輸出）
def average(nums: Sequence[float]) -> float:
    return sum(nums) / len(nums)

# 3. 定長 tuple vs 變長 tuple
coord: tuple[float, float] = (25.03, 121.56)
scores: tuple[int, ...] = (90, 85, 100)

# 4. 可呼叫物件 Callable[[參數型別...], 回傳型別]
def apply_twice(fn: Callable[[int], int], value: int) -> int:
    return fn(fn(value))

# 5. TypedDict：描述固定鍵名的 JSON / dict 結構
class UserDict(TypedDict):
    id: int
    name: str
    email: str | None

# 6. Protocol：靜態鴨子型別（不需繼承，只要具備對應方法與簽章即符合！）
class SupportsLength(Protocol):
    def __len__(self) -> int: ...

def is_empty(obj: SupportsLength) -> bool:
    return len(obj) == 0

# 7. Self（Python 3.11+）：方便鏈式呼叫或工廠方法標註回傳自身類別
class Builder:
    def step(self) -> Self:
        return self

# 8. Any vs object 的重要差異
def take_any(x: Any) -> None: ...      # 關閉該變數的型別檢查（危險 Escape Hatch，少用）
def take_object(x: object) -> None: ... # 型別安全，使用前必須先用 isinstance 窄化型別
```

| 進階工具（皆在 `typing`） | 適用情境 |
| :--- | :--- |
| `Literal[...]` | 限定參數只能是特定幾個常數值（如模式字串 `"r"` / `"w"`） |
| `TypedDict` | API 回傳的 JSON dict（可搭配 `total=False`、`Required`、`NotRequired`） |
| `Protocol` | 不想綁死繼承關係，但希望驗證物件擁有特定方法（結構化子型別） |
| `@overload` | 依不同輸入參數型別對應不同回傳型別（僅供靜態分析，最後仍須一個實作本體） |
| `TypeIs`（3.13+）/ `TypeGuard` | 撰寫自訂型別守衛函式，協助檢查器縮小聯合型別範圍 |
| `Annotated[int, "正整數"]` | 在型別上附加額外中繼資料（常見於 FastAPI、Pydantic 等框架） |
| `cast(TargetType, val)` | 告訴靜態檢查器「我確定這裡是這個型別」（執行期**不做任何轉型**） |

## 泛型（Generics）與 PEP 695 現代語法（Python 3.12+）

泛型能讓函式或類別在「不知道具體型別」時，仍精準保留輸入與輸出之間的型別關聯：

```python
from collections.abc import Sequence

# 型別別名（Python 3.12+）
type Vector = list[float]

# 泛型函式（Python 3.12+）
def first[T](items: Sequence[T]) -> T:
    return items[0]

# 泛型類別（Python 3.12+）
class Box[T]:
    def __init__(self, value: T) -> None:
        self._value = value

    def get(self) -> T:
        return self._value

# 上界（bound）：S 必須是 Sequence 或其子型別
def longer[S: Sequence[object]](a: S, b: S) -> S:
    return a if len(a) >= len(b) else b

# 約束（constraints）：T 只能是 str 或 bytes 其中之一
def serialize[T: (str, bytes)](data: T) -> T:
    return data
```

> **維護舊專案提醒**：若專案還必須相容 Python 3.11 以前的版本，則仍須使用舊寫法 `T = TypeVar("T")`、`class Box(Generic[T]):`。

## Python 3.14 重要更新：註解延遲求值（PEP 649 / PEP 749）

在 Python 3.14 以前，函式與類別的型別註解會在**定義當下立即求值**，導致在類別裡寫「自我參照」（向前參考，Forward Reference）時會報 `NameError`，過去不得不加引號 `"Node | None"` 或寫 `from __future__ import annotations`。

**從 Python 3.14 開始**，型別註解預設採用**延遲求值（Deferred Evaluation）**（編譯成 `__annotate__` 函式，直到實際檢視註解時才求值）：

```python
# Python 3.14+ 可直接寫向前參考，不需加引號、也不需 from __future__ import annotations！
class Node:
    def __init__(self, value: int, next_node: Node | None = None) -> None:
        self.value = value
        self.next_node = next_node

import annotationlib

print(annotationlib.get_annotations(Node.__init__, format=annotationlib.Format.VALUE))
# {'value': <class 'int'>, 'next_node': __main__.Node | None, 'return': None}
print(annotationlib.get_annotations(Node.__init__, format=annotationlib.Format.STRING))
# {'value': 'int', 'next_node': 'Node | None', 'return': 'None'}
```

| `annotationlib.Format` | 行為說明 |
| :--- | :--- |
| `Format.VALUE` | 求值並回傳真實型別物件（找不到名稱時拋出 `NameError`） |
| `Format.FORWARDREF` | 能求值的回傳真實物件，尚未定義的以 `ForwardRef` 佔位 |
| `Format.STRING` | 不求值，直接回傳註解原始字串表示 |
