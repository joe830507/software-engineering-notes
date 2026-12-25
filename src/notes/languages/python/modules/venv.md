# 虛擬環境

## 為什麼需要虛擬環境

當你開始開發多個 Python 專案時，很快就會遇到「**套件版本衝突**」的問題。例如：

- **專案 A**（維護中的舊網站）依賴 `requests==2.28.0`
- **專案 B**（剛啟動的新工具）需要 `requests==2.32.3` 才能使用新功能

如果所有第三方套件都安裝在作業系統的全域 Python 環境中，同一個套件在同一時間**只能存在一個版本**：你幫專案 B 升級了 `requests`，專案 A 就可能立刻壞掉！

**虛擬環境**（Virtual Environment）的解法非常單純：它是一個獨立的資料夾，裡面包含：
1. 指向特定 Python 直譯器版本的執行檔（或符號連結）。
2. 一套**只屬於這個專案**的第三方套件目錄（`site-packages`）。

```text
全域 Python（保持乾淨，不亂裝專案套件）
│
├── project-a/
│   ├── app.py
│   └── .venv/         ← 只安裝專案 A 需要的套件（如 requests 2.28.0）
│
└── project-b/
    ├── main.py
    └── .venv/         ← 只安裝專案 B 需要的套件（如 requests 2.32.3）
```

> **與[模組](#/languages/python/modules/modules)的連結**：啟用虛擬環境後，Python 的模組搜尋路徑 `sys.path` 會自動指向該 `.venv` 裡面的 `site-packages`，因此 `import` 匯入的就是這個專案專屬版本的套件，彼此完全隔離、互不干擾。

## 建立虛擬環境

Python 3 內建標準函式庫模組 `venv`，不需要額外安裝任何工具即可建立虛擬環境（官方教學範例以 `tutorial-env` 命名，現代開發慣例則多命名為 **`.venv`**，好處是目錄整潔且 VS Code 等編輯器會自動偵測）。

先切換到你的專案根目錄，再依作業系統執行：

| 作業系統 | 建立指令 | 備註 |
| :--- | :--- | :--- |
| Windows | `py -m venv .venv` 或 `python -m venv .venv` | 可用 `py -3.12 -m venv .venv` 指定特定版本 |
| macOS / Linux | `python3 -m venv .venv` | 若 Debian/Ubuntu 提示缺少 `ensurepip`，請先執行 `sudo apt install python3-venv` |

建立完成後，`.venv` 資料夾的結構如下（不同系統目錄名稱略有差異）：

```text
Windows                                 macOS / Linux
.venv\                                  .venv/
├── Include\                            ├── include/
├── Lib\                                ├── lib/
│   └── site-packages\  ← 第三方套件     │   └── python3.x/site-packages/
├── Scripts\            ← 執行檔與啟用   ├── bin/
│   ├── python.exe                      │   ├── python
│   ├── pip.exe                         │   ├── pip
│   ├── Activate.ps1                    │   ├── activate
│   └── activate.bat                    │   └── ...
└── pyvenv.cfg          ← 環境設定檔     └── pyvenv.cfg
```

> **重要原則**：**不要把自己寫的 `.py` 程式碼放進 `.venv` 資料夾裡！** `.venv` 應該隨時可以被整個刪除並重新建立，而你的原始碼應該放在專案根目錄或其他資料夾中。

## 啟用、驗證與停用虛擬環境

建立好 `.venv` 後，必須先**啟用（activate）**，終端機目前的執行階段才會切換到這個獨立環境。

### 各平台啟用指令對照

| 作業系統 / 終端機 | 啟用指令 |
| :--- | :--- |
| **Windows PowerShell** | `.\.venv\Scripts\Activate.ps1` |
| **Windows CMD（命令提示字元）** | `.venv\Scripts\activate.bat` |
| **Windows Git Bash** | `source .venv/Scripts/activate` |
| **macOS / Linux（bash / zsh）** | `source .venv/bin/activate` |

啟用成功後，命令提示字元前方會出現 `(.venv)` 字樣，例如：

```text
(.venv) PS D:\my-project>
```

> **Windows PowerShell 常見阻擋（`ExecutionPolicy`）**：
> 若執行 `Activate.ps1` 時出現「因為這個系統上已停用指令碼執行，所以無法載入...」，可只針對**目前使用者**放寬本機腳本執行權限：
> ```powershell
> Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser
> ```
> 若不方便修改原則，也可以改用 CMD 執行 `.venv\Scripts\activate.bat`，或不啟用環境、直接呼叫 `.\.venv\Scripts\python.exe`。

### 驗證目前是否真的在虛擬環境內

```bash
# 檢查目前 python 的實際路徑（應該指向專案的 .venv 目錄）
python -c "import sys; print(sys.executable)"

# 確認目前是否為虛擬環境（回傳 True 代表是）
python -c "import sys; print(sys.prefix != sys.base_prefix)"
```

也可以用終端機指令檢查呼叫到的執行檔來源：
- Windows PowerShell：`Get-Command python`
- Windows CMD：`where python`
- macOS / Linux：`which python`

### 停用（離開）虛擬環境

不管在哪個作業系統或終端機，只要輸入同一個指令即可離開虛擬環境、回到系統環境：

```bash
deactivate
```

> **小技巧**：啟用只是幫你把 `.venv\Scripts`（或 `.venv/bin`）加到目前終端機的 `PATH` 最前面。在自動化腳本或排程中，也可以**不啟用環境**，直接指定虛擬環境的直譯器路徑執行：
> - Windows：`.\.venv\Scripts\python.exe app.py`
> - macOS / Linux：`.venv/bin/python app.py`

## 刪除、重建與版本控制（`.gitignore`）

- **刪除虛擬環境**：先執行 `deactivate`，再直接刪除整個 `.venv` 資料夾即可，不會留下任何系統垃圾。
- **搬移或重新命名專案資料夾**：虛擬環境內部的腳本常紀錄了建立時的絕對路徑，搬移資料夾後可能會失效；遇到時直接**刪除 `.venv` 並重建**是最乾淨的解法。
- **千萬不要把 `.venv/` 提交進 Git**！它體積龐大，且包含作業系統與本機路徑相依的檔案。正確做法是只提交程式碼與 `requirements.txt`，讓其他人下載後自己重建環境。

建議的專案 `.gitignore` 基礎內容：

```gitignore
# 虛擬環境
.venv/
venv/

# Python 編譯快取
__pycache__/
*.py[cod]
```
