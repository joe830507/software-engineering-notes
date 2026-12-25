# 檔案讀寫與 JSON

## `open()` 與讀寫模式

Python 使用內建的 `open(filename, mode='r', encoding=...)` 函式開啟檔案並回傳一個**檔案物件（file object）**。

### 常見模式一覽

| 模式 | 說明 | 檔案不存在時 | 檔案已存在時 |
| :---: | :--- | :--- | :--- |
| `'r'` | **唯讀**（預設模式） | 引發 `FileNotFoundError` | 從開頭讀取 |
| `'w'` | **寫入**（覆寫） | 建立新檔 | **清空原本內容**後再寫入 |
| `'x'` | **獨佔建立寫入** | 建立新檔 | 引發 `FileExistsError`（避免誤覆寫） |
| `'a'` | **附加**（Append） | 建立新檔 | 指標移至結尾，新內容接在後方 |
| `'r+'` | **讀寫並行** | 引發 `FileNotFoundError` | 保留原內容，從開頭讀寫 |
| `'b'` | **二進位模式**（可搭配其他模式，如 `'rb'`、`'wb'`） | 視主模式而定 | 視主模式而定 |
| `'t'` | **文字模式**（預設，可搭配其他模式，如 `'rt'`） | 視主模式而定 | 視主模式而定 |

### 文字模式 vs. 二進位模式

| 比較項目 | 文字模式（預設 / `'t'`） | 二進位模式（`'b'`） |
| :--- | :--- | :--- |
| 適用檔案 | `.txt`、`.csv`、`.json`、`.py` 等文字檔 | 圖片、音訊、PDF、壓縮檔等非文字檔 |
| 讀寫資料型別 | `str`（字串） | `bytes`（位元組物件，如 `b'hello'`） |
| 行尾符號轉換 | 自動轉換（Windows `\r\n` ↔ `\n`） | **原樣讀寫**，不做任何轉換 |
| `encoding` 參數 | 可指定（建議 `encoding="utf-8"`） | **不可指定**（指定會引發 `ValueError`） |

> **關鍵最佳實務：文字模式請顯式寫上 `encoding="utf-8"`**
> - 在 **Python 3.14 及以前**，若省略 `encoding`，Python 會採用作業系統的預設區域編碼（Windows 繁體中文環境常見為 `cp950`），跨平台讀取含中文的 UTF-8 檔案極易發生 `UnicodeDecodeError` 或亂碼。
> - 自 **Python 3.15** 起（PEP 686），Python 已將所有平台的文字預設編碼統一改為 **UTF-8**。
> - 無論使用哪個版本，**明確加上 `encoding="utf-8"`** 仍是最安全、可讀性最高且跨版本相容的寫法（只有在讀取舊系統產生的特定編碼檔時，才改填如 `encoding="cp950"` 或 `encoding="cp1252"`）。

## `with` 陳述句（Context Manager）自動關閉檔案資源

開啟檔案會佔用作業系統的檔案描述符（File Descriptor），寫入資料時也可能先停留在記憶體緩衝區中。若忘記呼叫 `f.close()`，可能造成**資源洩漏**，甚至**寫入的資料還沒真正存入磁碟**。

因此，處理檔案物件時**務必使用 `with` 陳述句**（情境管理器，Context Manager）：

```python
with open('notes.txt', 'r', encoding='utf-8') as f:
    read_data = f.read()

# 離開 with 區塊後，即使中途發生例外，檔案也會自動關閉
print(f.closed)  # True
```

對比不推薦的手動寫法：

```python
# 不推薦：若 f.read() 中途引發例外，f.close() 就不會執行！
f = open('notes.txt', 'r', encoding='utf-8')
data = f.read()
f.close()
```

> **重要提醒**：一旦離開 `with` 區塊，檔案物件就已經關閉；之後再呼叫 `f.read()` 或 `f.write()` 會引發 `ValueError: I/O operation on closed file`。此外，同時操作兩個檔案時，可在同一個 `with` 中並列（或使用多行括號）：
> ```python
> with (
>     open('input.txt', 'r', encoding='utf-8') as src,
>     open('output.txt', 'w', encoding='utf-8') as dst,
> ):
>     dst.write(src.read())
> ```

## 檔案物件的常用讀寫方法

### 讀取檔案

```python
# 方法一：最推薦 — 直接逐行疊代檔案物件（省記憶體、效率高且簡潔）
with open('notes.txt', 'r', encoding='utf-8') as f:
    for line in f:
        print(line, end='')  # line 本身已包含結尾的 \n

# 方法二：一次讀取全部內容（適合小檔案）
with open('notes.txt', 'r', encoding='utf-8') as f:
    content = f.read()

# 方法三：讀取指定字元數（二進位模式為位元組數）
with open('notes.txt', 'r', encoding='utf-8') as f:
    chunk = f.read(10)  # 讀到結尾時回傳空字串 ''（二進位回傳 b''）

# 方法四：讀取單行
with open('notes.txt', 'r', encoding='utf-8') as f:
    first_line = f.readline()

# 方法五：將所有行讀成串列（list(f) 與 f.readlines() 效果相同）
with open('notes.txt', 'r', encoding='utf-8') as f:
    lines = list(f)
```

> **效能提醒**：面對數百 MB 或數 GB 的大型文字檔／日誌檔，**不要**用 `f.read()` 或 `f.readlines()` 一次塞進記憶體，請改用 `for line in f:` 逐行處理。

### 寫入檔案

`f.write(string)` 會將內容寫入檔案，並**回傳寫入的字元數**（二進位模式為位元組數）：

```python
with open('output.txt', 'w', encoding='utf-8') as f:
    count = f.write('這是一段測試文字。\n')
    print('寫入字元數：', count)  # 10

    # 非字串物件必須先轉成字串才能寫入文字檔
    value = ('答案', 42)
    f.write(str(value) + '\n')
```

> **常見陷阱**：`write()` **不會**自動幫你加上換行符號 `\n`，也不接受非字串型別（例如直接寫入整數 `f.write(42)` 會引發 `TypeError`）。

### 移動與查詢檔案指標：`tell()` 與 `seek()`

- `f.tell()`：回傳目前讀寫指標在檔案中的位置（二進位模式代表距離開頭的位元組數；文字模式則為不透明的定位值）。
- `f.seek(offset, whence=0)`：移動指標位置，`whence` 可為：
  - `0`（預設）：從檔案**開頭**起算
  - `1`：從**目前位置**起算
  - `2`：從檔案**結尾**起算

```python
with open('workfile.bin', 'wb+') as f:
    written = f.write(b'0123456789abcdef')
    print(written)    # 16
    f.seek(5)         # 移到第 6 個位元組（索引 5）
    print(f.read(1))  # b'5'
    f.seek(-3, 2)     # 從檔案結尾往回移 3 個位元組
    print(f.read(1))  # b'd'
    print(f.tell())   # 14（目前指標位於第 14 個位元組）
```

> **文字模式限制**：在文字模式下，只允許從開頭起算的偏移（`whence=0`），唯一例外是 `f.seek(0, 2)`（直接跳到檔案結尾）；並且 `offset` 必須是 `0` 或先前由 `f.tell()` 取得的值，否則會引發異常。這是因為 UTF-8 中一個字元可能佔用 1～4 個位元組，任意位移會切斷字元。

## 儲存結構化資料：`json` 模組

純文字檔存取單純字串很方便，但如果想把串列、字典、巢狀設定檔存進檔案並在下次執行時**原樣解析還原**，手動用 `str()` 存檔再自己拆字串非常容易出錯。

Python 標準函式庫內建 **`json`** 模組，支援將 Python 資料結構轉換為跨語言通用的 JSON 格式（**序列化 Serialization**），以及從 JSON 還原回 Python 物件（**反序列化 Deserialization**）。

### 四大核心函式一覽

記憶口訣：**函式名結尾有 `s` 代表處理「字串（string）」，沒有 `s` 代表直接讀寫「檔案物件（file）」。**

| 函式 | 方向 | 對象 |
| :--- | :--- | :--- |
| `json.dumps(obj)` | Python 物件 → JSON | 回傳 JSON **`str`** |
| `json.loads(s)` | JSON **`str`** → Python 物件 | 回傳 Python 物件 |
| `json.dump(obj, f)` | Python 物件 → JSON | 直接寫入**檔案物件 `f`** |
| `json.load(f)` | **檔案物件 `f`** → Python 物件 | 回傳 Python 物件 |

### 字串轉換：`dumps()` 與 `loads()`

```python
import json

data = [1, 'simple', 'list']
json_text = json.dumps(data)
print(json_text)       # [1, "simple", "list"]（注意是雙引號）
print(type(json_text)) # <class 'str'>

restored = json.loads(json_text)
print(restored)        # [1, 'simple', 'list']
```

### 檔案讀寫：`dump()` 與 `load()`（含中文與縮排美化）

```python
import json

profile = {
    'name': '小明',
    'scores': [90, 85],
    'passed': True,
    'note': None,
}

# 寫入 JSON 檔案：JSON 規範要求使用 UTF-8 編碼
with open('profile.json', 'w', encoding='utf-8') as f:
    json.dump(profile, f, ensure_ascii=False, indent=2)

# 從 JSON 檔案讀回 Python 字典
with open('profile.json', 'r', encoding='utf-8') as f:
    loaded = json.load(f)

print(loaded)
# {'name': '小明', 'scores': [90, 85], 'passed': True, 'note': None}
```

寫出的 `profile.json` 內容：

```json
{
  "name": "小明",
  "scores": [
    90,
    85
  ],
  "passed": true,
  "note": null
}
```

> **兩個超實用參數**：
> - `ensure_ascii=False`：保留原本的中文字元，不會被轉成 `\u5c0f\u660e` 這類跳脫碼（務必搭配 `encoding='utf-8'`）。
> - `indent=2`：自動換行並縮排 2 格，讓人類更容易閱讀與版控比對。

### JSON 與 Python 型別對應與限制

| Python 型別 | JSON 型別 | 提醒 |
| :--- | :--- | :--- |
| `dict` | object（`{}`） | JSON 的鍵**只能是字串**；整數鍵如 `{1: 'a'}` 讀回會變成 `{'1': 'a'}` |
| `list`、`tuple` | array（`[]`） | `tuple` 存進去再讀回會**變成 `list`** |
| `str` | string（`""`） | 一律使用雙引號 |
| `int`、`float` | number | - |
| `True` / `False` | `true` / `false` | 注意大小寫差異 |
| `None` | `null` | - |
| `set`、`bytes`、自訂類別 | **不直接支援** | 需先轉換或自訂序列化函式，否則引發 `TypeError` |

> **延伸知識**：`json` 模組簡單、安全、可讀性高且跨語言通用；如果你在閱讀舊教材時看到 `pickle` 模組，請注意 **`pickle` 具有安全風險**（反序列化不受信任的資料可能執行任意程式碼），絕對不要用來載入來源不明的檔案。
