# npm 與套件管理

安裝 Node.js 時，系統通常已經一併裝好了官方預設套件管理工具 **npm**（可以在終端機用 `npm -v` 確認版本）。全世界超過兩百萬個開源 JavaScript 套件都託管在 npm Registry，讓我們不必重複造輪子。

> **補充**：除了 `npm` 之外，實務團隊也很常使用 `pnpm`（省磁碟、速度快、依賴更嚴格）或 `yarn`。它們都共用同一套 `package.json` 規格，先徹底學通 `npm`，之後切換工具非常輕鬆。

## 初始化與常用指令

建立一個全新的空資料夾，並執行初始化：

```bash
mkdir my-node-app
cd my-node-app

# 互動式問答建立 package.json
npm init

# 或加上 -y（--yes）全部採用預設值，一秒建立 package.json
npm init -y
```

> **注意：新版 npm 會自動寫入 `"type": "commonjs"`**（npm 12.0.1 實測）。這等於明確指定使用 CJS，模組語法自動偵測（見 [啟用 ESM](#/languages/node/modules/esm)）不會生效，直接寫 `import` 會出現 `SyntaxError: Cannot use import statement outside a module`。若要使用 ESM，請把它改成 `"type": "module"`。

### 常用 npm 指令對照表

| 指令 | 簡寫 | 用途 |
| :--- | :--- | :--- |
| `npm init -y` | — | 快速建立預設 `package.json` |
| `npm install` | `npm i` | 依據 `package.json` / `package-lock.json` 安裝所有依賴 |
| `npm install express` | `npm i express` | 安裝正式環境套件（寫入 `dependencies`） |
| `npm install -D eslint` | `npm i -D eslint` | 安裝開發環境套件（寫入 `devDependencies`） |
| `npm uninstall express` | `npm un express` | 移除套件並同步從 `package.json` 刪除 |
| `npm outdated` | — | 檢查有哪些套件有新版本（目前 / 範圍內可升 / 最新） |
| `npm update` | `npm up` | 在 `package.json` 版本範圍內更新套件 |
| `npm list --depth=0` | `npm ls --depth=0` | 列出專案直接安裝的第一層套件 |
| `npm ci` | — | 嚴格依照 `package-lock.json` 全新安裝（適合 CI/CD 與部署） |
| `npm audit` | — | 掃描已安裝套件是否有已知資安漏洞 |

## `package.json`

`package.json` 是每個 Node.js 專案的**身分證與說明書**，記錄專案資訊、模組類型、執行腳本與所有相依套件。下面是一份典型且結構清晰的 `package.json`：

```json
{
  "name": "my-node-app",
  "version": "1.0.0",
  "description": "我的第一個 Node.js ESM 學習專案",
  "type": "module",
  "main": "./src/index.js",
  "scripts": {
    "start": "node src/index.js",
    "dev": "node --watch src/index.js",
    "test": "node --test"
  },
  "dependencies": {
    "chalk": "^5.3.0"
  },
  "devDependencies": {
    "eslint": "^10.0.0"
  },
  "engines": {
    "node": ">=22.13.0"
  },
  "license": "MIT"
}
```

| 欄位名稱 | 作用說明 |
| :--- | :--- |
| `name` | 專案／套件名稱（若要發佈到 npm，必須全站唯一且小寫不含空白） |
| `version` | 目前專案版本號，遵循語意化版本格式 `MAJOR.MINOR.PATCH` |
| `description` | 簡短專案說明 |
| `type` | 決定 `.js` 檔的預設模組系統：`"module"`（ESM）或 `"commonjs"`（CJS） |
| `main` / `exports` | 若別人把這個專案當套件引入時，對應的入口檔案（現代套件優先用 `exports`） |
| `scripts` | 自訂終端機指令別名，透過 `npm run <名稱>` 執行 |
| `dependencies` | 程式在**正式環境執行**不可或缺的套件 |
| `devDependencies` | 僅在**開發、測試、打包階段**需要的工具套件 |
| `engines` | 宣告專案支援的 Node.js / npm 版本範圍 |
| `license` | 授權條款（如 `MIT`、`ISC`） |

> **注意 JSON 語法限制**：`package.json` 是嚴格的 JSON 格式，**不允許註解（`//`）**，也**不允許最後一個屬性後面多出逗號（trailing comma）**，否則 npm 指令會直接報錯。

## `package-lock.json` 與 `node_modules`

當你執行第一次 `npm install <套件>` 後，專案目錄會多出兩樣東西：

1. **`node_modules/` 資料夾**：真正存放所有第三方套件（以及「套件依賴的套件」，稱為間接依賴／Transitive Dependencies）原始碼的地方。體積動輒數百 MB、包含數萬個小檔案。
2. **`package-lock.json` 檔案**：npm 自動產生與維護的**鎖定檔**。

### 為什麼有了 `package.json`，還需要 `package-lock.json`？

因為 `package.json` 裡面寫的多半是**版本範圍**（例如 `"chalk": "^5.3.0"`）。如果 A 同事今天裝到 `5.3.0`，B 同事三個月後 `npm install` 裝到 `5.6.2`（連同底層間接依賴也可能不同），就容易出現傳說中的「**在我電腦上會跑，在你電腦上會壞**」！

`package-lock.json` 會把整棵依賴樹中**每一個套件（含間接依賴）的精確版本號、下載來源網址與完整性雜湊（`integrity`）** 全部鎖死，確保全世界任何人在任何時間安裝，拿到的內容完全一模一樣。

| 項目 | 是否提交到 Git？ | 原因 |
| :--- | :--- | :--- |
| `package.json` | **✅ 必須提交** | 專案設定與依賴清單來源 |
| `package-lock.json` | **✅ 應用程式專案強烈建議提交** | 確保團隊與伺服器安裝一模一樣的依賴樹 |
| `node_modules/` | **❌ 絕對不要提交** | 體積龐大、可隨時由 `npm install` / `npm ci` 重建；務必寫進 `.gitignore` |

### 實用區別：`npm install` vs `npm ci`

- **`npm install`**：日常開發使用。會參考 `package.json`，在需要時更新或產生 `package-lock.json`；若版本範圍與 lock 檔不一致，會重新解析並改寫 lock 檔。
- **`npm ci`（Clean Install）**：CI/CD 測試與正式部署首選。會先**清空 `node_modules/`**，並**嚴格依照 `package-lock.json` 安裝**；如果 `package.json` 與 `package-lock.json` 對不起來，會直接報錯停止，**絕不會偷改 lock 檔**，速度也通常更快。

> **小提醒**：千萬不要手動編輯 `package-lock.json`，讓 `npm install`、`npm uninstall`、`npm update` 自動維護它即可。

> **資安新制提醒（npm 12 供應鏈安全）**：
> **npm 12（2026 年 7 月發布）** 為強化供應鏈安全，**預設停用第三方依賴的 lifecycle scripts**（如 `preinstall`、`install`、`postinstall`）自動執行。若套件確實需要執行安裝腳本（例如原生模組建置），可先用 `npm approve-scripts --allow-scripts-pending` 檢視待審清單，再透過 `npm approve-scripts <套件名稱>` 明確核准，寫入 `package.json` 的 `allowScripts` 白名單並一併提交至版本控制。

## `dependencies` 與 `devDependencies`

判斷某個套件該放哪一邊，只要問自己一句話：

> **「把這支程式部署到正式伺服器跑起來給真實使用者用時，它還需要載入這個套件嗎？」**

| 分類 | 寫入指令 | 需要時機 | 常見範例 |
| :--- | :--- | :--- | :--- |
| **`dependencies`**（正式依賴） | `npm install <pkg>`（或 `--save`） | **執行期（Runtime）必須用到** | `express`、`fastify`、`pg`、`@prisma/client`、`zod`、`dotenv`、`pino` |
| **`devDependencies`**（開發依賴） | `npm install -D <pkg>`（或 `--save-dev`） | **只在寫程式、檢查、測試或打包時用到** | `eslint`、`prettier`、`vitest`、`jest`、`typescript`、`supertest`、`nodemon`、`prisma`（CLI） |

### 相關安裝模式補充

- **部署正式環境時只裝 `dependencies`**（略過開發工具以縮小容器與部署體積）：
  ```bash
  npm ci --omit=dev
  # 舊版教學常見 --production，新版 npm 建議改用 --omit=dev
  ```
- **全域安裝（`-g` / `--global`）**：`npm install -g <pkg>` 會把套件裝進系統共用目錄（例如 CLI 工具），**不會寫入當前專案的 `package.json`**。一般專案套件**不要**用 `-g`，以免換台電腦或不同專案版本衝突時無法重現。

## 語意化版本（SemVer）

npm 套件幾乎都遵循 **語意化版本（SemVer）** 規範，版本號格式為三個數字：

```text
  4   .   21   .   2
  ▲        ▲       ▲
MAJOR    MINOR   PATCH
主版本    次版本   修訂版本
```

| 欄位 | 中文 | 什麼時候遞增？ | 相容性 |
| :--- | :--- | :--- | :--- |
| **MAJOR（主版本）** | 大改版 | 做了**不相容的破壞性變更**（Breaking Changes，例如移除舊 API、改變參數格式） | ❌ 可能破壞舊程式 |
| **MINOR（次版本）** | 次改版 | **新增功能**，但保留與舊版本的相容性 | ✅ 向下相容 |
| **PATCH（修訂版本）** | 修補版 | 僅修復 Bug 或安全性漏洞，沒有改變 API 行為 | ✅ 向下相容 |

> **預發布版本（Prerelease）**：有時會看到 `2.0.0-alpha.1` 或 `1.5.0-beta.2` 或 `3.0.0-rc.1`，代表尚未正式發布的測試版（`rc` = Release Candidate）。
> **0.x.y 開發初期階段**：主版本號為 `0` 的套件代表 API 尚未穩定，**任何次版本（minor）更新都可能包含破壞性變更**，因此 npm 對 `0.x.y` 的 `^` 規則特別保守！

### 版本範圍符號：`^`（Caret）與 `~`（Tilde）

當你執行 `npm i express` 時，`package.json` 預設會加上 **`^`**（插入符號 / Caret）：

| 寫法 | 符號名稱 | 允許安裝的範圍 | 範圍說明 |
| :--- | :--- | :--- | :--- |
| `4.21.2` | 精確版本 | 僅 `4.21.2` | 完全鎖死，不自動升任何一碼 |
| **`^4.21.2`** | Caret（預設） | `>=4.21.2 <5.0.0` | 鎖住**最左邊第一個非零數字**，允許 MINOR 與 PATCH 更新 |
| **`~4.21.2`** | Tilde | `>=4.21.2 <4.22.0` | 鎖住 MAJOR 與 MINOR，**只允許 PATCH 更新** |
| `~4.21` | Tilde（缺 patch） | `>=4.21.0 <4.22.0` | 鎖住前兩碼 |
| **`^0.4.2`** | Caret（0.x 特殊規則） | `>=0.4.2 <0.5.0` | 最左邊非零位是 `4`，所以**不升到 `0.5.0`**（防止初期破壞性變更） |
| **`^0.0.4`** | Caret（0.0.x 特殊規則） | `>=0.0.4 <0.0.5` | 最左邊非零位是 `4`，鎖死在 `0.0.4` |
| `>=1.2.0 <2.0.0` | 比較運算子 | 符合區間者 | 可自行組合範圍 |
| `*` / `latest` | 任意／最新版 | 最新版本 | **正式專案避免使用**，升級隨時可能炸掉 |

> **一句話記住**：
> - **`^`（Caret）** = 「同一大版內，新功能和修 Bug 都能拿」（npm 預設，因為信任 `MAJOR` 不變代表相容）。
> - **`~`（Tilde）** = 「更保守，只接受修 Bug 的小更新」。
