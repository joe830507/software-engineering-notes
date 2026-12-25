# 安裝與直譯器管理

官方的 [Python 安裝與使用（Setup and Usage）](https://docs.python.org/zh-tw/3/using/index.html) 分區，專門整理命令列參數、環境變數，以及各作業系統的安裝與差異。

## 三大作業系統直譯器管理重點

| 作業系統 | 建議安裝／管理方式 | 呼叫指令 | 常見平台注意事項 |
| :--- | :--- | :--- | :--- |
| **Windows** | 官方安裝器 / Python install manager（`py`） | `py`（可 `py -3.14`、`py -0p` 列出已安裝版本） | ① PowerShell 若 `python` 跳轉 Microsoft Store，需檢查「應用程式執行別名」；② 建議解除 `MAX_PATH` 260 字元長路徑限制；③ Python 3.14 以前預設文字編碼可能為系統地區字碼頁（如 `cp950`），建議搭配 UTF-8 模式 |
| **macOS** | 官方 `.pkg`（python.org）或 Homebrew | `python3` | 官方 `.pkg` 安裝後若出現 SSL 憑證錯誤，需執行隨附的 `Install Certificates.command`；Homebrew 升級可能影響既有 venv |
| **Linux** | 發行版套件庫、`pyenv` / `uv` / 官方原始碼編譯 | `python3` | **不要隨意用 `sudo pip install` 改動系統 Python**（現代發行版依 PEP 668 會報 `externally-managed-environment`），專案一律建虛擬環境 |

> **黃金原則**：執行 `pip` 時永遠優先寫 **`python -m pip install ...`**（Windows 也可用 `py -m pip ...`），確保套件安裝到你預期呼叫的那一顆直譯器環境中，避免「裝好了卻 `ModuleNotFoundError`」。

## 關鍵命令列旗標速查表

| 旗標 | 作用說明 | 常見用途 |
| :--- | :--- | :--- |
| `-X utf8` | 強制啟用 UTF-8 模式（`-X utf8=0` 可關閉） | Windows 下統一所有文字 I/O 與標準串流為 UTF-8 |
| `-X dev` | 開啟開發者模式（等同 `PYTHONDEVMODE=1`） | 顯示更多警告、啟用 `faulthandler` 與資源未關閉提示 |
| `-u` | 關閉標準輸出／錯誤（stdout/stderr）緩衝 | Docker 容器或管線中讓 `print()` / 日誌即時出現 |
| `-m module` | 以腳本身分執行模組（會將目前目錄加入 `sys.path[0]`） | `python -m pip`、`python -m venv .venv`、`python -m pytest` |
| `-c code` | 直接執行一段程式碼字串 | 快速測試或 CI 單行檢查 |
| `-B` | 不產生 `.pyc` 位元組碼快取（`__pycache__`） | 唯讀環境或保持目錄整潔 |
| `-E` | 忽略所有 `PYTHON*` 環境變數 | 排查是不是某個環境變數弄壞了執行行為 |
| `-I` | **隔離模式**（同時忽略 `PYTHON*`、使用者 site-packages 與腳本目錄） | 執行高安全性要求的系統工具腳本 |
| `-s` | 不將使用者 `site-packages` 加入 `sys.path` | 避免全域安裝的套件污染測試 |
| `-W action` | 控制警告行為（如 `-W error` 將警告升級為例外） | CI 嚴格檢查棄用警告 |

## 重要環境變數速查表

| 環境變數 | 作用說明 | 注意事項 |
| :--- | :--- | :--- |
| `PATH` | 決定作業系統去哪裡找 `python` / `py` 執行檔 | 多版本並存時先後順序決定預設直譯器 |
| `PYTHONPATH` | 額外附加到模組搜尋路徑 `sys.path` 的目錄 | 臨時除錯好用；正式專案建議改用套件安裝（如 `pip install -e .`） |
| `PYTHONUTF8` | 設為 `1` 強制啟用 UTF-8 模式（`0` 停用） | **PEP 686**：Python 3.15 起已預設開啟 UTF-8 模式；3.14 及以前仍需留意 |
| `PYTHONUNBUFFERED` | 設為非空字串時等同 `-u`（即時輸出不緩衝） | 容器化部署（Dockerfile `ENV PYTHONUNBUFFERED=1`）常見 |
| `PYTHONPYCACHEPREFIX` | 把散落各處的 `__pycache__` 集中存放到單一目錄 | 喜歡專案資料夾乾淨時非常好用 |
| `PYTHONDONTWRITEBYTECODE` | 設為 `1` 等同 `-B`，不產生 `.pyc` | 常見於唯讀容器環境 |
| `PYTHONWARNINGS` | 設定警告過濾規則（如 `default`、`error`） | 可在不改程式碼下抓棄用提醒 |
| `PYTHONDEVMODE` | 設為 `1` 等同 `-X dev` | 本機開發與測試除錯利器 |
| `PYTHONHOME` | 覆寫標準函式庫搜尋根目錄 | **平常不要亂設**，設錯會直接導致 Python 無法啟動 |

## 一行診斷你「現在到底在用哪一顆 Python？」

遇到套件找不到、版本不對或編碼異常時，先跑這段診斷：

```python
import locale
import sys

print("版本：", sys.version)
print("實際執行檔：", sys.executable)
print("目前環境 prefix：", sys.prefix)
print("系統基底 base_prefix：", sys.base_prefix)
print("是否位於虛擬環境：", sys.prefix != sys.base_prefix)
print("UTF-8 模式：", sys.flags.utf8_mode)
print("系統地區編碼：", locale.getencoding())
print("模組搜尋路徑前 3 筆：", sys.path[:3])
```

在終端機快速查找執行檔路徑：

- Windows PowerShell：`where.exe python`、`py -0p`
- macOS / Linux：`which -a python3`
