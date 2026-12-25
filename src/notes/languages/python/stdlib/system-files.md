# 系統、路徑與壓縮

## `os`、`shutil`、`sys` 與 `glob`

| 模組 | 核心用途 |
| :--- | :--- |
| `pathlib` | **現代首選**：以物件導向方式跨平台操作檔案與目錄路徑 |
| `os` | 作業系統介面（環境變數、目前目錄、執行底層系統操作） |
| `shutil` | 高階檔案與資料夾管理（複製、搬移、遞迴刪除整棵目錄樹） |
| `sys` | 與直譯器互動（命令列參數 `argv`、`stderr`、`exit()`、版本資訊） |
| `glob` | 使用萬用字元（如 `*.py`、`**/*.txt`）搜尋符合條件的檔案路徑 |

```python
import glob
import os
import shutil
import sys

# os：取得目前工作目錄與環境變數
print(os.getcwd())
print(os.environ.get("PATH"))

# shutil：高階複製與搬移（注意：rmtree 會直接永久刪除整個資料夾，不會進垃圾桶！）
# shutil.copyfile("data.db", "archive.db")
# shutil.copy2("src.txt", "dst.txt")   # 同時保留檔案中繼資料（如修改時間）
# shutil.move("build/app", "dist/app")

# glob：以萬用字元搜尋檔案
print(glob.glob("*.py"))
print(glob.glob("**/*.md", recursive=True))

# sys：將錯誤訊息輸出到標準錯誤流 stderr，並以非零狀態碼結束
# print("找不到設定檔", file=sys.stderr)
# sys.exit(1)
print(sys.version)
```

> **經典警告**：操作 `os` 時**絕對不要寫 `from os import *`**！因為 `os.open()` 會覆蓋（遮蔽）Python 內建用來開檔的 `open()` 函式。

## `pathlib`（推薦的現代路徑處理）

相較於傳統把路徑當成字串拼接（`os.path.join`），`pathlib.Path` 支援直覺的 `/` 運算子，且自動處理 Windows（`\`）與 macOS/Linux（`/`）的路徑分隔差異：

```python
from pathlib import Path

base = Path("projects") / "demo"
file_path = base / "report.txt"

print(file_path.name)     # report.txt
print(file_path.stem)     # report
print(file_path.suffix)   # .txt
print(file_path.parent)   # projects/demo（Windows 顯示 projects\demo）

# 建立目錄、寫入與讀取文字（一律明確指定 encoding="utf-8"）
base.mkdir(parents=True, exist_ok=True)
file_path.write_text("你好，pathlib！", encoding="utf-8")
print(file_path.read_text(encoding="utf-8"))

# 搜尋檔案（rglob 會遞迴搜尋子目錄）
print(list(Path(".").glob("*.py")))
print(list(Path(".").rglob("*.md")))
```

| 需求 | 傳統寫法（`os` / `glob`） | 現代寫法（`pathlib.Path`） |
| :--- | :--- | :--- |
| 拼接路徑 | `os.path.join("a", "b.txt")` | `Path("a") / "b.txt"` |
| 取得檔名／副檔名 | `os.path.basename(p)` / `splitext(p)` | `p.name` / `p.suffix` |
| 判斷檔案是否存在 | `os.path.exists(p)` | `p.exists()` |
| 建立多層目錄 | `os.makedirs(p, exist_ok=True)` | `p.mkdir(parents=True, exist_ok=True)` |
| 尋找檔案 | `glob.glob("*.py")` | `Path(".").glob("*.py")` |

## `zlib`、`gzip` 與 `zipfile`

| 模組 | 適用對象 | 常見情境 |
| :--- | :--- | :--- |
| `zlib` | 記憶體中的 `bytes` 資料 | 網路封包壓縮、資料欄位壓縮、CRC32 檢查碼 |
| `gzip` | 單一檔案（`.gz`） | 壓縮與串流讀取大型文字／日誌檔 |
| `zipfile` | 多個檔案與資料夾結構（`.zip`） | 專案打包備份、匯出下載壓縮包 |

```python
import gzip
import zipfile
import zlib

# 1. zlib：壓縮記憶體中的位元組資料
raw = b"witch which has which witches wrist watch" * 10
compressed = zlib.compress(raw)
print("原始長度：", len(raw), "壓縮後：", len(compressed))  # 410 與遠小於 410 的數字（確切值依 zlib 實作與版本而異）
print(zlib.decompress(compressed) == raw)                  # True
print(zlib.crc32(raw))                                     # 檢查碼

# 2. gzip：直接讀寫 .gz 壓縮文字檔（'wt' / 'rt' 代表文字模式）
with gzip.open("notes.txt.gz", "wt", encoding="utf-8") as f:
    f.write("這是壓縮後的日誌內容\n")

with gzip.open("notes.txt.gz", "rt", encoding="utf-8") as f:
    print(f.read().strip())

# 3. zipfile：建立與讀取 .zip 歸檔檔
with zipfile.ZipFile("backup.zip", "w", compression=zipfile.ZIP_DEFLATED) as zf:
    zf.write("notes.txt.gz")

with zipfile.ZipFile("backup.zip", "r") as zf:
    print("封裝內容：", zf.namelist())
    # zf.extractall("output_dir")  # ⚠️ 若來源不可信，解壓縮前須留意路徑穿越與壓縮炸彈風險
```
