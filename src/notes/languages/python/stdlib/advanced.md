# 日誌、Decimal、執行緒與三大工具模組

## `logging`（日誌記錄，取代正式環境的 `print`）

正式程式不應到處撒 `print()`，因為 `print()` 缺乏嚴重等級、時間戳記，也難以在不改程式碼的前提下開關除錯訊息或統一輸出到檔案。

| 等級名稱 | 數值 | 使用時機 |
| :--- | :---: | :--- |
| `DEBUG` | 10 | 開發除錯用的細節資訊 |
| `INFO` | 20 | 正常執行進度確認（如「服務啟動成功」） |
| `WARNING` | 30 | **預設輸出門檻**：出現非預期狀況但仍可繼續執行 |
| `ERROR` | 40 | 某項功能失敗，但整體程式尚未崩潰 |
| `CRITICAL` | 50 | 嚴重錯誤，程式可能無法繼續運作 |

```python
import logging

# 設定全域日誌格式與最低輸出等級（只在第一次設定時生效）
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)

# 實務好習慣：在各模組頂部使用 __name__ 建立專屬 logger
logger = logging.getLogger(__name__)

user = "alice"
logger.debug("這行不會印出，因為 level 設為 INFO")
logger.info("使用者 %s 已登入", user)   # 建議用 %s 延遲格式化，效能較佳
logger.warning("磁碟空間剩下 10%")
logger.error("無法連線至資料庫")
```

> **除錯利器**：在 `except` 區塊中使用 `logger.exception("處理失敗")`，會自動以 `ERROR` 等級記錄訊息並附上完整的例外堆疊（Traceback）。

## `decimal`（精準十進位浮點數，金融計算必備）

二進位浮點數無法精確表示 `0.1`、`0.2` 等常見十進位小數（例如 `0.1 + 0.2 == 0.30000000000000004`）。涉及金額、稅率、帳務計算時，請務必使用 `decimal.Decimal`：

```python
from decimal import Decimal, ROUND_HALF_UP

# ⚠️ 必記：建立 Decimal 時請傳入「字串」，不要傳入 float！
print(Decimal(0.1))     # 0.1000000000000000055511151231257827021181583404541015625（錯！）
print(Decimal("0.1"))   # 0.1（正確！）

# 精準加法與餘數
print(Decimal("0.1") + Decimal("0.2") == Decimal("0.3"))  # True
print(sum([Decimal("0.1")] * 10) == Decimal("1.0"))       # True
print(Decimal("1.00") % Decimal("0.10"))                  # 0.00（float 會得到 0.09999999999999995）

# 稅額四捨五入差異對照
print(round(0.70 * 1.05, 2))                       # 0.73（float 二進位誤差！）
print(round(Decimal("0.70") * Decimal("1.05"), 2)) # 0.74（正確，預設為銀行家捨入 ROUND_HALF_EVEN）

# 若帳務規定「傳統四捨五入」，明確使用 quantize + ROUND_HALF_UP
amount = Decimal("2.345")
print(amount.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))  # 2.35
```

> 補充：`getcontext().prec = 28` 設定的是**總有效位數**，不是小數點後幾位。想固定保留小數點後兩位，請用 `.quantize(Decimal("0.01"))`。

## `threading`（多執行緒基礎）

`threading` 適合處理 **I/O 密集型**（I/O-bound）工作（例如等待多個網路 API 回應、讀寫多個檔案、排程計時），讓一個執行緒在等待時，其他執行緒能先推進。

> **重要觀念**（GIL）：在標準 CPython 直譯器中，由於 **GIL**（全域直譯器鎖）的存在，同一時間通常只有一個執行緒執行 Python 位元組碼，因此多執行緒**無法**加速純運算（CPU-bound）工作（無 GIL 的自由執行緒建置在 Python 3.13 以實驗性質推出，3.14 起已正式支援，但仍須另外選用；使用標準建置時，CPU 密集運算仍建議改用 `multiprocessing` 或 `concurrent.futures.ProcessPoolExecutor`）。

#### 基本用法與 `Lock` 保護共享狀態

多執行緒同時修改同一個共享變數時，可能發生**競態條件**（Race Condition）導致資料錯亂，必須使用 `threading.Lock()` 保護臨界區：

```python
import threading

counter = 0
lock = threading.Lock()

def add_many(times):
    global counter
    for _ in range(times):
        with lock:          # 確保同一時間只有一個執行緒修改 counter
            counter += 1

threads = [threading.Thread(target=add_many, args=(10_000,)) for _ in range(4)]
for t in threads:
    t.start()               # 啟動執行緒
for t in threads:
    t.join()                # 等待執行緒全部完成

print("最終計數：", counter)  # 40000
```

> 實務進階：需要管理大量背景任務或取得回傳值時，可優先查閱更高階的 `concurrent.futures.ThreadPoolExecutor`。

## `collections`（強化版資料容器）

除了內建的 `list`、`dict`、`tuple`、`set`，`collections` 提供了許多極高頻使用的專用容器：

```python
from collections import Counter, defaultdict, deque, namedtuple

# 1. deque：雙端佇列（頭尾新增／移除皆為 O(1)，比 list.pop(0) 快得多）
queue = deque(["task1", "task2", "task3"])
queue.append("task4")
print(queue.popleft())      # task1

# 2. Counter：快速計數與排行榜
counts = Counter("abracadabra")
print(counts.most_common(2))  # [('a', 5), ('b', 2)]

# 3. defaultdict：鍵不存在時自動建立預設值（分組利器）
groups = defaultdict(list)
for dept, name in [("eng", "Alice"), ("sales", "Bob"), ("eng", "Carol")]:
    groups[dept].append(name)
print(dict(groups))         # {'eng': ['Alice', 'Carol'], 'sales': ['Bob']}

# 4. namedtuple：可透過欄位名稱讀取的輕量元組
Point = namedtuple("Point", ["x", "y"])
p = Point(10, 20)
print(p.x, p.y)             # 10 20
```

## `itertools`（高效率疊代器積木）

`itertools` 提供一系列**惰性求值**（lazy evaluation）的組合工具，不會一次把所有結果塞進記憶體，非常適合大資料串流處理：

```python
import itertools

# chain：串接多個可疊代物件（不複製成新 list）
print(list(itertools.chain([1, 2], [3, 4])))              # [1, 2, 3, 4]

# islice：對疊代器做切片
print(list(itertools.islice(range(100), 0, 10, 2)))       # [0, 2, 4, 6, 8]

# 排列、組合與笛卡兒積
print(list(itertools.combinations(["A", "B", "C"], 2)))   # [('A', 'B'), ('A', 'C'), ('B', 'C')]
print(list(itertools.permutations(["A", "B"], 2)))        # [('A', 'B'), ('B', 'A')]
print(list(itertools.product([1, 2], ["a", "b"])))        # [(1, 'a'), (1, 'b'), (2, 'a'), (2, 'b')]

# count：無窮等差計數器（務必搭配 islice 或 break 停止！）
print(list(itertools.islice(itertools.count(10, 2), 4)))  # [10, 12, 14, 16]
```

> **常見陷阱**：使用 `itertools.groupby(data, key=...)` 時，它只會合併**相鄰**相同 key 的元素；如果資料沒有先照相同的 `key` 排序過，同組資料會被拆成好幾段。

## `functools`（高階函式工具）

```python
from functools import lru_cache, partial, reduce

# 1. lru_cache：自動快取函式回傳值（加速重複子問題，如遞迴費氏數列）
@lru_cache(maxsize=None)
def fib(n):
    if n < 2:
        return n
    return fib(n - 1) + fib(n - 2)

print(fib(35))   # 9227465（沒有快取會明顯變慢非常多！）

# 2. partial：預先固定函式的部分引數，產生更簡潔的新函式
base_two = partial(int, base=2)
print(base_two("10010"))  # 18

# 3. reduce：由左至右累積摺疊序列（單純加總請優先用內建 sum()）
print(reduce(lambda a, b: a + b, [1, 2, 3, 4]))  # 10
```

> 補充：學習[裝飾器](#/languages/python/advanced/descriptors-decorators)時，也會經常用到 `functools.wraps` 來保留被包裝函式的 `__name__` 與 `__doc__`。
