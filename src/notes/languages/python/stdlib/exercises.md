# 標準函式庫練習

先自己動手寫完、執行過，再切到「參考解答」核對。

## 簡易日誌統計（`re` + `collections.Counter`）

### 題目

給定一段多行日誌文字，請用 `re.findall()` 抓出所有日誌等級（`INFO`、`WARNING`、`ERROR`），並用 `Counter` 統計每個等級各出現幾次。

```python
logs = """
2026-12-25 10:00:01 [INFO] 系統啟動
2026-12-25 10:01:12 [WARNING] 記憶體使用率偏高
2026-12-25 10:02:00 [ERROR] 連線逾時
2026-12-25 10:02:30 [INFO] 重新連線成功
2026-12-25 10:03:00 [ERROR] 權限不足
"""
```

### 參考解答

```python
import re
from collections import Counter

logs = """
2026-12-25 10:00:01 [INFO] 系統啟動
2026-12-25 10:01:12 [WARNING] 記憶體使用率偏高
2026-12-25 10:02:00 [ERROR] 連線逾時
2026-12-25 10:02:30 [INFO] 重新連線成功
2026-12-25 10:03:00 [ERROR] 權限不足
"""

levels = re.findall(r"\[(INFO|WARNING|ERROR)\]", logs)
summary = Counter(levels)
print(summary)
```

預期輸出：

```text
Counter({'INFO': 2, 'ERROR': 2, 'WARNING': 1})
```

## 精準含稅金額計算（`decimal` + `doctest`）

### 題目

撰寫函式 `calc_taxed_total(prices, tax_rate="0.05")`：
1. `prices` 為字串組成的價格串列（例如 `["10.10", "20.20", "0.35"]`）。
2. 全程使用 `Decimal` 運算，最後以 `ROUND_HALF_UP` 四捨五入到小數點後兩位。
3. 在 Docstring 加入 `doctest` 驗證 `calc_taxed_total(["10.10", "20.20", "0.35"])` 回傳 `Decimal('32.18')`。

### 參考解答

```python
from decimal import Decimal, ROUND_HALF_UP

def calc_taxed_total(prices, tax_rate="0.05"):
    """計算含稅總金額（傳統四捨五入至小數點後兩位）。

    >>> calc_taxed_total(["10.10", "20.20", "0.35"])
    Decimal('32.18')
    """
    subtotal = sum((Decimal(p) for p in prices), Decimal("0"))
    total = subtotal * (Decimal("1") + Decimal(tax_rate))
    return total.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

if __name__ == "__main__":
    import doctest
    doctest.testmod(verbose=True)
```

驗算：`10.10 + 20.20 + 0.35 = 30.65` → `30.65 × 1.05 = 32.1825` → 四捨五入為 `Decimal('32.18')`。

## `lru_cache` + `timeit` 效能比較

### 題目

使用 `timeit.Timer` 比較「未加快取的遞迴 `fib_slow(25)`」與「加上 `@lru_cache` 的 `fib_fast(25)`」各自執行 `10` 次的耗時差異（注意：測試 `fib_fast` 時，若要公平比較重新計算的成本，可以在 `setup` 中呼叫 `fib_fast.cache_clear()`，或直接觀察暖快取與冷啟動差異）。

### 參考解答

```python
from functools import lru_cache
from timeit import Timer

def fib_slow(n):
    if n < 2:
        return n
    return fib_slow(n - 1) + fib_slow(n - 2)

@lru_cache(maxsize=None)
def fib_fast(n):
    if n < 2:
        return n
    return fib_fast(n - 1) + fib_fast(n - 2)

t_slow = Timer(lambda: fib_slow(25)).timeit(number=10)
t_fast = Timer(lambda: (fib_fast.cache_clear(), fib_fast(25))).timeit(number=10)

print(f"未加快取（10 次）：{t_slow:.6f} 秒")
print(f"lru_cache（每次清空重算，10 次）：{t_fast:.6f} 秒")
```

你會看到即使每次都清空快取重算，加入 `lru_cache` 仍比純遞迴快上數百至上千倍！

## `pathlib` + `zipfile` 批次打包

### 題目

使用 `pathlib.Path` 建立一個暫存資料夾 `lab_logs/`，寫入兩個 UTF-8 文字檔（`app.log` 與 `err.log`），再用 `zipfile.ZipFile` 將所有 `*.log` 打包成 `lab_logs.zip`，最後印出壓縮檔內的檔案清單。

### 參考解答

```python
from pathlib import Path
import zipfile

log_dir = Path("lab_logs")
log_dir.mkdir(exist_ok=True)
(log_dir / "app.log").write_text("服務啟動\n", encoding="utf-8")
(log_dir / "err.log").write_text("無錯誤\n", encoding="utf-8")

zip_path = Path("lab_logs.zip")
with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
    for f in sorted(log_dir.glob("*.log")):
        zf.write(f, arcname=f.name)

with zipfile.ZipFile(zip_path, "r") as zf:
    print("壓縮檔內容：", zf.namelist())
```

預期輸出（`glob()` 的順序依檔案系統而定，所以先用 `sorted()` 排序）：

```text
壓縮檔內容： ['app.log', 'err.log']
```
