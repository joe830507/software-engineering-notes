# 官方 HOWTO 導讀

[Python HOWTO 指南](https://docs.python.org/zh-tw/3/howto/index.html)是官方針對「單一實戰主題」撰寫的深度教學。以下整理 5 篇核心 HOWTO 的重點，並附上其他推薦專題：

## 正規表達式 HOWTO

> 官方文件：[Regex HOWTO](https://docs.python.org/zh-tw/3/howto/regex.html)

- **重點觀念**：重複使用時用 `re.compile()` 提升可讀性；區分**貪婪**（`.*`）與**非貪婪**（`.*?`）；複雜樣式善用**命名群組 `(?P<name>...)`** 與 **`re.VERBOSE`**（允許換行與 `# 註解`）。

```python
import re

pattern = re.compile(
    r"""
    (?P<date>\d{4}-\d{2}-\d{2})   # 日期
    \s+
    \[(?P<level>[A-Z]+)\]         # 等級
    \s+
    (?P<msg>.+)                   # 訊息
    """,
    re.VERBOSE,
)

m = pattern.match("2026-12-25 [ERROR] 連線逾時")
if m:
    print(m.groupdict())  # {'date': '2026-12-25', 'level': 'ERROR', 'msg': '連線逾時'}

# 貪婪 vs 非貪婪
html = "<b>A</b><b>B</b>"
print(re.findall(r"<b>.*</b>", html))   # ['<b>A</b><b>B</b>']（貪婪：吃到最後一個）
print(re.findall(r"<b>.*?</b>", html))  # ['<b>A</b>', '<b>B</b>']（非貪婪：最短匹配）
```

## Unicode HOWTO

> 官方文件：[Unicode HOWTO](https://docs.python.org/zh-tw/3/howto/unicode.html)

- **核心原則——「Unicode 三明治」**：輸入時盡早將 `bytes` **解碼**（`decode`）成 `str` → 程式內部一律只處理 `str` → 輸出到檔案／網路時才將 `str` **編碼**（`encode`）成 `bytes`。
- 跨平台比對檔名或文字時（尤其是 macOS NFD 與 Windows/Linux NFC 差異），使用 `unicodedata.normalize("NFC", s)` 正規化。

```python
import unicodedata

text = "café 臺灣"
raw = text.encode("utf-8")
print(type(raw), len(text), len(raw))  # <class 'bytes'> 7 12（中文字 UTF-8 佔 3 bytes，é 佔 2 bytes）
print(raw.decode("utf-8"))

# 視覺上相同、底層碼位序列卻不同的字串（NFD vs NFC）
s_nfc = "caf\u00e9"
s_nfd = "cafe\u0301"
print("直接比較：", s_nfc == s_nfd)  # False
print("正規化後：", unicodedata.normalize("NFC", s_nfc) == unicodedata.normalize("NFC", s_nfd))  # True
```

## 日誌 HOWTO

> 官方文件：[Logging HOWTO](https://docs.python.org/zh-tw/3/howto/logging.html)

- **四大元件架構**：
  - `Logger`：程式中呼叫 `.info()` / `.error()` 的入口（慣例以 `logging.getLogger(__name__)` 命名，形成樹狀階層）。
  - `Handler`：決定日誌送到哪裡（主控台 `StreamHandler`、檔案 `FileHandler`、輪替檔 `RotatingFileHandler`）。
  - `Formatter`：決定輸出格式（時間、層級、模組名、訊息）。
  - `Filter`：提供比層級更細緻的過濾條件。
- **效能技巧**：使用延遲格式化 `logger.info("使用者 %s 登入", user)`（只有該層級真的會輸出時才做字串插值），而非直接寫 f-string。
- **套件撰寫原則**：撰寫給別人匯入的函式庫時，**不要呼叫 `basicConfig()`**，只要取得 `getLogger(__name__)` 並視需要掛上 `NullHandler`，把輸出目的地交給主程式決定。

## Socket 程式設計 HOWTO

> 官方文件：[Socket Programming HOWTO](https://docs.python.org/zh-tw/3/howto/sockets.html)

- **最重要觀念**：TCP Socket 是**位元組串流（Byte Stream）**，**不是**一則一則獨立的訊息！一次 `send()` 不保證送完，一次 `recv(1024)` 也不保證收齊；自行設計協定時必須加上「固定長度標頭」或「明確分隔符號（如 `\n`）」並在迴圈中收齊資料。
- 實務上除非需要實作底層通訊協定，否則應優先使用高階模組（如 `asyncio`、`http.client`、`urllib` 或第三方 `httpx`）。

```python
import socket
import threading

def run_echo_demo():
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as server:
        server.bind(("127.0.0.1", 0))  # 0 代表交由系統分配可用埠號
        port = server.getsockname()[1]
        server.listen(1)

        def handle_client():
            conn, _ = server.accept()
            with conn:
                data = conn.recv(1024)  # 示範短字串；實務協定應加上長度標頭或分隔符並以迴圈收齊
                conn.sendall(data)      # sendall 會負責把整段 bytes 送完

        t = threading.Thread(target=handle_client)
        t.start()

        with socket.create_connection(("127.0.0.1", port)) as client:
            client.sendall("你好 TCP".encode("utf-8"))
            reply = client.recv(1024).decode("utf-8")
            print("收到回覆：", reply)  # 收到回覆： 你好 TCP
        t.join()

run_echo_demo()
```

## 排序 HOWTO

> 官方文件：[Sorting HOWTO](https://docs.python.org/zh-tw/3/howto/sorting.html)

- Python 的 `sorted()` 與 `list.sort()` 採用 **Timsort**，保證是**穩定排序（Stable Sort）**——鍵值相同的元素，會保留原本的相對順序。
- **多欄位混合升降冪技巧**：利用「穩定排序」，**先排次要條件、再排主要條件**！

```python
from operator import itemgetter

students = [
    {"name": "Amy", "score": 85, "age": 22},
    {"name": "Bob", "score": 92, "age": 20},
    {"name": "Ben", "score": 85, "age": 19},
    {"name": "Cat", "score": 92, "age": 21},
]

# 需求：成績「由高到低」，同分時年齡「由小到大」
result = sorted(students, key=itemgetter("age"))                   # 1. 先排次要條件：年齡升冪
result.sort(key=itemgetter("score"), reverse=True)                 # 2. 再排主要條件：成績降冪
for s in result:
    print(s)
```

輸出結果：

```text
{'name': 'Bob', 'score': 92, 'age': 20}
{'name': 'Cat', 'score': 92, 'age': 21}
{'name': 'Ben', 'score': 85, 'age': 19}
{'name': 'Amy', 'score': 85, 'age': 22}
```

## 其他值得收藏的官方 HOWTO

| HOWTO 專題 | 官方連結 | 什麼時候讀 |
| :--- | :--- | :--- |
| 描述器指南 | [Descriptor Guide](https://docs.python.org/zh-tw/3/howto/descriptor.html) | 想徹底吃透 `__get__`、`__set__`、`property`、`classmethod` 的純 Python 模擬實作 |
| Argparse 教學 | [Argparse Tutorial](https://docs.python.org/zh-tw/3/howto/argparse.html) | 撰寫具備完整旗標、說明與子指令的 CLI 工具 |
| 函式程式設計 | [Functional Programming HOWTO](https://docs.python.org/zh-tw/3/howto/functional.html) | 深化疊代器、產生器、`itertools`、`functools` 思維 |
