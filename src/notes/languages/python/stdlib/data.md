# 正規表達式、日期與數學

## `re`（正規表達式）

`re` 提供強大的字串模式比對、擷取與取代工具。撰寫樣式（pattern）時**一律建議使用原始字串 `r"..."`**，避免反斜線被 Python 字串先吃掉。

```python
import re

text = "聯絡信箱：alice@example.com 或 bob.lin@test.org"

# 找出所有符合格式的字串
emails = re.findall(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", text)
print(emails)   # ['alice@example.com', 'bob.lin@test.org']

# 搜尋並透過括號「群組」擷取欄位
match = re.search(r"(\d{4})-(\d{2})-(\d{2})", "日期：2026-12-25")
if match:
    print(match.group(0), match.groups())  # 2026-12-25 ('2026', '12', '25')

# 批次取代
print(re.sub(r"\d+", "#", "訂單 1024，金額 580"))  # 訂單 #，金額 #
```

> **選用原則**：如果只是單純判斷「是否包含子字串」或固定字串取代，內建的 `in`、`.startswith()`、`.replace()` 既清楚又比 `re` 更快；需要複雜樣式比對時再請出 `re`。

## `datetime`（日期與時間）

```python
from datetime import date, datetime, timedelta, timezone

today = date.today()
print(today.isoformat())           # 例如 2026-12-25
print(today.strftime("%Y/%m/%d"))  # 例如 2026/12/25

# 日期相減會得到 timedelta 物件
diff = date(2026, 12, 25) - date(2000, 5, 20)
print(diff.days)                   # 9715

# 日期時間加減與字串解析
now = datetime.now()
next_week = now + timedelta(days=7)
parsed = datetime.strptime("2026-12-25 22:00", "%Y-%m-%d %H:%M")
print(parsed.year, parsed.hour)    # 2026 22

# 實務建議：跨時區服務請使用帶時區資訊的 UTC 時間
utc_now = datetime.now(timezone.utc)
print(utc_now.isoformat())
```

> 記憶口訣：`strftime` = **f**ormat（物件 → 字串）；`strptime` = **p**arse（字串 → 物件）。

## `math`、`random` 與 `statistics`

```python
import math
import random
import statistics

# math：常見數學函數與常數
print(math.sqrt(16))             # 4.0
print(math.cos(math.pi / 4))     # 0.7071067811865476
print(math.log(1024, 2))         # 10.0
print(math.floor(3.7), math.ceil(3.2))  # 3 4
print(math.isclose(0.1 + 0.2, 0.3))     # True（安全比較浮點數）

# random：偽隨機抽樣（⚠️ 不可用於密碼、金鑰或 Token！安全用途請改用 secrets 模組）
print(random.choice(["apple", "pear", "banana"]))
print(random.sample(range(100), 5))  # 不重複抽出 5 個
print(random.randint(1, 6))          # 模擬骰子 1~6（含兩端）

# statistics：基礎敘述統計
data = [2, 4, 4, 4, 5, 5, 7, 9]
print(statistics.mean(data))       # 5（平均值）
print(statistics.median(data))     # 4.5（中位數）
print(statistics.mode(data))       # 4（眾數）
print(statistics.pvariance(data))  # 4（母體變異數；樣本變異數用 variance()）
print(statistics.pstdev(data))     # 2.0（母體標準差；樣本標準差用 stdev()）
```
