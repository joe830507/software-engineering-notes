# 效能測量與測試

## `timeit`（微基準效能測量）

想客觀比較「兩種寫法誰比較快」時，不要靠直覺或粗略的 `time.time()`，使用 `timeit` 會自動重複執行多次並減少干擾：

```python
from timeit import Timer

t1 = Timer("t=a; a=b; b=t", "a=1; b=2").timeit()
t2 = Timer("a, b = b, a", "a=1; b=2").timeit()

print("暫存變數交換：", t1)
print("多重指派交換：", t2)
```

也可以直接在終端機快速測試一行運算式：

```text
$ python -m timeit -s "nums = list(range(100))" "sum(nums)"
```

> 在程式中呼叫 `Timer(...).timeit()` 時，預設執行 `1,000,000` 次並回傳**總秒數**；從終端機執行 `python -m timeit` 時，則會自動決定執行次數，並顯示多輪測量中最快一輪的**單次迴圈耗時**。若是耗時較長的大型函式或整支腳本，請改用 `time.perf_counter()` 或效能剖析模組 `cProfile`。

## `doctest`（寫在文件字串裡的測試）

`doctest` 會掃描文件字串（Docstring）裡的 `>>>` 互動範例，並驗證實際輸出是否與預期完全一致——同時確保「文件永遠不會過期」：

```python
# stats_helper.py
def average(values):
    """計算數字串列的算術平均值。

    >>> average([20, 30, 70])
    40.0
    """
    return sum(values) / len(values)

if __name__ == "__main__":
    import doctest
    doctest.testmod()
```

執行 `python stats_helper.py` 若全部通過不會印出任何訊息；加上 `-v` 可看到詳細測試報告：

```text
$ python -m doctest -v stats_helper.py
```

## `unittest`（標準單元測試框架）

當測試需要涵蓋大量邊界條件與例外檢查時，使用內建的 `unittest`：

```python
# test_stats_helper.py
import unittest
from stats_helper import average

class TestAverage(unittest.TestCase):
    def test_basic(self):
        self.assertEqual(average([20, 30, 70]), 40.0)
        self.assertAlmostEqual(average([1, 2, 2]), 1.6666667, places=6)

    def test_empty_raises(self):
        with self.assertRaises(ZeroDivisionError):
            average([])

    def test_bad_type_raises(self):
        with self.assertRaises(TypeError):
            average(20, 30, 70)

if __name__ == "__main__":
    unittest.main()
```

在終端機執行整個專案的測試：

```text
$ python -m unittest discover
```

> 補充：許多大型實務專案會搭配第三方套件 `pytest` 獲得更簡潔的語法，但內建的 `unittest` 零安裝成本，且是理解所有 Python 測試概念的基礎。
