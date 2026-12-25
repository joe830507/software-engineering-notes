# pip 與 requirements.txt

## 安裝套件與版本指定

Python 的第三方套件大多託管在 **[PyPI（Python Package Index）](https://pypi.org/)** 上，而 **`pip`** 是官方內建的套件安裝與管理工具（隨 `venv` 一併安裝到虛擬環境中）。

> **強烈建議的習慣：一律使用 `python -m pip` 取代單獨的 `pip`**
>
> 直接打 `pip install ...` 有時會呼叫到系統其他版本的 Python 對應的 `pip`，導致「明明裝了卻 `ModuleNotFoundError`」。寫成 `python -m pip install ...` 可以 100% 保證套件安裝到**當前正在執行的那個 `python`**（也就是你啟用的 `.venv`）裡面！

```bash
# 安裝最新版本
python -m pip install requests

# 安裝指定版本（==）
python -m pip install requests==2.32.3

# 安裝指定範圍的版本（含 < 或 > 時必須加引號，避免被終端機當成重導向符號！）
python -m pip install "requests>=2.31,<3.0"
```

常用版本指定符號一覽：

| 符號 | 意義 | 範例 | 符合的範圍 |
| :---: | :--- | :--- | :--- |
| `==` | 精確等於指定版本 | `requests==2.32.3` | 僅 `2.32.3` |
| `>=` | 大於或等於 | `requests>=2.31.0` | `2.31.0` 及以上 |
| `<` | 小於 | `requests<3.0` | `3.0` 之前的所有版本 |
| `~=` | 相容版本（Compatible Release） | `requests~=2.31.0` | `>=2.31.0` 且 `<2.32.0`（只收修補版更新） |
| `!=` | 排除特定版本 | `requests!=2.32.0` | 除 `2.32.0` 外的其他版本 |

## 升級套件與 `pip` 本身

```bash
# 升級指定套件至最新相容版本（--upgrade 可簡寫為 -U）
python -m pip install --upgrade requests

# 順便升級虛擬環境中的 pip 本身
python -m pip install --upgrade pip
```

> **Windows 提醒**：在 Windows 上升級 `pip` 本身時，若單獨打 `pip install --upgrade pip` 可能會因為正在執行的 `pip.exe` 被鎖定而失敗；使用 `python -m pip install --upgrade pip` 就不會有這個問題。

## 檢視、檢查與移除套件

```bash
# 列出目前已安裝的所有套件與版本
python -m pip list

# 列出有新版本可更新的套件
python -m pip list --outdated

# 查看單一套件的詳細資訊（版本、安裝位置、依賴哪些套件、被誰依賴）
python -m pip show requests

# 移除指定套件（加上 -y 可略過確認提示）
python -m pip uninstall requests

# 檢查已安裝套件之間是否有版本衝突或缺漏依賴
python -m pip check
```

> **注意**：`pip uninstall requests` **只會移除 `requests` 本身**，不會自動幫你解除安裝當初跟著裝進來的子相依套件（例如 `urllib3`、`certifi`、`idna`、`charset-normalizer`），避免誤刪其他套件也在使用的共用元件。

## 常用 `pip` 指令速查表

| 需求 | 指令 |
| :--- | :--- |
| 安裝最新套件 | `python -m pip install <套件名>` |
| 安裝指定版本 | `python -m pip install "<套件名>==<版本>"` |
| 安裝版本區間 | `python -m pip install "<套件名>>=1.0,<2.0"` |
| 升級套件 | `python -m pip install --upgrade <套件名>` |
| 移除套件 | `python -m pip uninstall <套件名>` |
| 列出已安裝套件 | `python -m pip list` |
| 檢查套件中繼資料 | `python -m pip show <套件名>` |
| 檢查依賴是否衝突 | `python -m pip check` |
| 匯出完整環境清單 | `python -m pip freeze > requirements.txt` |
| 依清單批次安裝 | `python -m pip install -r requirements.txt` |

## 匯出目前環境的套件清單

只要保留一份 `requirements.txt`，不論是換新電腦、部署到伺服器，還是讓隊友協作，都能精準重現一模一樣的套件環境。

在已啟用的 `.venv` 中執行：

```bash
python -m pip freeze > requirements.txt
```

產生的 `requirements.txt` 內容大致如下（會列出目前環境中所有已安裝套件及其精確版本，包含間接依賴套件）：

```text
certifi==2025.1.31
charset-normalizer==3.4.1
idna==3.10
requests==2.32.3
urllib3==2.3.0
```

> **Windows PowerShell 5.1 編碼提醒**：
> PowerShell 5.1 的 `>` 重導向符號預設會把檔案存成 **UTF-16 LE** 編碼（部分跨平台工具或舊腳本讀取 UTF-16 可能會報錯；現代 `pip` 本身可辨識 BOM，而 PowerShell 7+ 預設則是 UTF-8）。
> 若希望確定輸出純 UTF-8 的 `requirements.txt`，可以在 **CMD / Git Bash** 執行 `python -m pip freeze > requirements.txt`，或在編輯器（如 VS Code）右下角將編碼另存為 **UTF-8**。

## 在新環境完整重現

當另一位開發者拿到你的專案（含程式碼與 `requirements.txt`，**不含 `.venv/`**）時，只需四步：

**Windows PowerShell：**

```powershell
# 1. 建立全新的虛擬環境
py -m venv .venv

# 2. 啟用虛擬環境
.\.venv\Scripts\Activate.ps1

# 3. 依清單一次安裝所有套件
python -m pip install -r requirements.txt

# 4. （選用）驗證依賴完整性
python -m pip check
```

**macOS / Linux：**

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m pip check
```

## 實務進階觀念：`pip freeze` vs 精簡版 `requirements.txt`

當專案變大後，套件會分成兩類：
- **直接依賴（Direct Dependencies）**：你的程式碼真正 `import` 的套件，例如 `requests`。
- **間接／傳遞依賴（Transitive Dependencies）**：`requests` 背後自己需要的小套件，例如 `urllib3`、`certifi`、`idna`。

| 清單寫法 | 優點 | 適用情境 |
| :--- | :--- | :--- |
| **`pip freeze` 完整鎖定版** | 記錄所有直接與間接套件的精確版本（`==`），重現結果最一致 | 部署正式環境、確保組員環境完全相同 |
| **手寫精簡版 `requirements.txt`** | 只列出直接依賴（搭配註解與合理版本區間），維護與升級輕鬆 | 函式庫或小型練習專案 |

實務上也常把「正式執行」與「開發測試工具」分開：

```text
# requirements.txt（執行專案必備）
requests>=2.31,<3.0
python-dotenv~=1.0.0

# requirements-dev.txt（僅開發／測試需要）
-r requirements.txt
pytest>=8.0
ruff>=0.8
```

> **現代生態系補充（先有印象即可）**：隨著專案成長，社群也常用 `pyproject.toml` 搭配 **uv**、**Poetry** 或 **pip-tools** 自動分離直接依賴與鎖定檔（lock file）。但掌握內建 `venv` + `pip` 仍是所有工具的共通基礎！
