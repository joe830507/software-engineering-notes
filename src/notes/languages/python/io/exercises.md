# 輸入輸出與例外練習

先自己動手寫完、執行過，再切到「參考解答」核對。

建議先自行撰寫並執行測試後，再展開參考解答核對。

## 成績統計報表（f-string 對齊與精度）

### 題目

給定以下學生成績資料（每位學生為 `(姓名, 國文, 英文, 數學)`）：

```python
students = [
    ('王小明', 92, 85, 78),
    ('陳小華', 88, 94, 91),
    ('林小美', 75, 80, 82),
]
```

請使用 **f-strings** 印出整齊對齊的成績表，包含標題列、分隔線，以及每位學生的「平均分數」（顯示至小數點後 2 位）。

### 參考解答

```python
students = [
    ('王小明', 92, 85, 78),
    ('陳小華', 88, 94, 91),
    ('林小美', 75, 80, 82),
]

print(f'{"姓名":<6}{"國文":>6}{"英文":>6}{"數學":>6}{"平均":>8}')
print('-' * 42)
for name, ch, en, ma in students:
    avg = (ch + en + ma) / 3
    print(f'{name:<5}{ch:>8}{en:>8}{ma:>8}{avg:>10.2f}')
```

> 小提醒：中文字在終端機通常佔用 2 個半形字元寬度，因此在純文字終端機排版時，`姓名` 與數字欄位常需微調寬度，才會視覺對齊。

預期數據：
- 王小明：平均 `85.00`
- 陳小華：平均 `91.00`
- 林小美：平均 `79.00`

## 讀寫 JSON 設定檔（含防錯處理）

### 題目

撰寫兩個函式：
1. `save_settings(path, settings)`：使用 `with open(..., 'w', encoding='utf-8')` 與 `json.dump()` 寫入設定（需保留中文與縮排 2 格）。
2. `load_settings(path, default)`：讀取 JSON 設定檔；若遇到 `FileNotFoundError`（檔案不存在）或 `json.JSONDecodeError`（檔案內容毀損），印出提醒訊息並回傳 `default`。

### 參考解答

```python
import json

def save_settings(path, settings):
    """將設定字典以 UTF-8 JSON 格式寫入檔案。"""
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(settings, f, ensure_ascii=False, indent=2)

def load_settings(path, default):
    """讀取 JSON 設定檔；若檔案不存在或格式錯誤則回傳預設值。"""
    try:
        with open(path, 'r', encoding='utf-8') as f:
            return json.load(f)
    except FileNotFoundError:
        print(f'找不到 {path}，改用預設設定。')
        return default
    except json.JSONDecodeError as err:
        print(f'設定檔 {path} JSON 格式錯誤（{err}），改用預設設定。')
        return default

default_cfg = {'language': 'zh-TW', 'theme': 'dark', 'font_size': 16}
save_settings('settings.json', default_cfg)
print(load_settings('settings.json', default_cfg))
print(load_settings('missing.json', default_cfg))
```

## 自訂例外、例外鏈結與 `try/except/else/finally`

### 題目

1. 定義自訂例外 `OutOfRangeError`（繼承 `Exception`）。
2. 撰寫 `parse_score(text: str) -> int`：
   - 嘗試將 `text` 轉為整數；若轉換失敗，捕捉 `ValueError` 並以 `raise ValueError(...) from err` 明確鏈結後引發。
   - 在 `else` 區塊中檢查分數是否介於 `0` 到 `100`（含）；超出範圍則引發 `OutOfRangeError`。
   - 合法時回傳該整數。
3. 依序測試 `['95', 'abc', '120']`，並用 `try` / `except` / `else` / `finally` 印出處理結果與結束提示。

### 參考解答

```python
class OutOfRangeError(Exception):
    """分數超出 0 到 100 範圍時引發。"""

def parse_score(text: str) -> int:
    """將字串解析為 0 到 100 的整數分數。"""
    try:
        score = int(text)
    except ValueError as err:
        raise ValueError(f'無法將 {text!r} 轉換為整數') from err
    else:
        if not 0 <= score <= 100:
            raise OutOfRangeError(f'分數必須介於 0 到 100，收到：{score}')
        return score

for raw in ['95', 'abc', '120']:
    try:
        result = parse_score(raw)
    except OutOfRangeError as err:
        print(f'[{raw}] 範圍錯誤：{err}')
    except ValueError as err:
        print(f'[{raw}] 格式錯誤：{err}')
    else:
        print(f'[{raw}] 解析成功：{result}')
    finally:
        print(f'--- 結束處理 {raw!r} ---')
```

預期輸出：

```text
[95] 解析成功：95
--- 結束處理 '95' ---
[abc] 格式錯誤：無法將 'abc' 轉換為整數
--- 結束處理 'abc' ---
[120] 範圍錯誤：分數必須介於 0 到 100，收到：120
--- 結束處理 '120' ---
```

## 批次驗證與 `ExceptionGroup` / `except*`（Python 3.11+）

### 題目

撰寫函式 `validate_ages(items)`，走訪串列並收集所有失敗項目的例外：
- 若元素不是 `int` 或 `str`，引發 `TypeError`
- 嘗試用 `int(item)` 轉換，若小於 `0` 或大於 `150` 則引發 `ValueError`
- 使用 `e.add_note(...)` 記錄原始輸入值
- 若有任一錯誤，打包成 `ExceptionGroup('年齡資料驗證失敗', errors)` 引發

最後用 `samples = [25, 'abc', -5, None, '30', 200]` 測試，並以兩個 `except*` 分別處理 `ValueError` 與 `TypeError`。

### 參考解答

```python
def validate_ages(items):
    """批次驗證年齡資料，若有錯誤則以 ExceptionGroup 一次回報。"""
    errors = []
    valid = []
    for idx, item in enumerate(items):
        try:
            if not isinstance(item, (int, str)):
                raise TypeError(f'第 {idx} 筆型別錯誤：{type(item).__name__}')
            age = int(item)
            if age < 0 or age > 150:
                raise ValueError(f'第 {idx} 筆年齡超出範圍：{age}')
            valid.append(age)
        except (TypeError, ValueError) as err:
            err.add_note(f'原始輸入值：{item!r}')
            errors.append(err)
    if errors:
        raise ExceptionGroup('年齡資料驗證失敗', errors)
    return valid

samples = [25, 'abc', -5, None, '30', 200]
try:
    print('驗證通過：', validate_ages(samples))
except* ValueError as eg:
    print(f'共 {len(eg.exceptions)} 筆 ValueError：')
    for exc in eg.exceptions:
        print(' -', exc, exc.__notes__)
except* TypeError as eg:
    print(f'共 {len(eg.exceptions)} 筆 TypeError：')
    for exc in eg.exceptions:
        print(' -', exc, exc.__notes__)
```

預期輸出（`ValueError` 收集到 3 筆、`TypeError` 收集到 1 筆）：

```text
共 3 筆 ValueError：
 - invalid literal for int() with base 10: 'abc' ["原始輸入值：'abc'"]
 - 第 2 筆年齡超出範圍：-5 ['原始輸入值：-5']
 - 第 5 筆年齡超出範圍：200 ['原始輸入值：200']
共 1 筆 TypeError：
 - 第 3 筆型別錯誤：NoneType ['原始輸入值：None']
```
