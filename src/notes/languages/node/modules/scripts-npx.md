# npm scripts 與 npx

## `npm scripts`

如果每次啟動、測試、檢查排版都要背一長串指令旗標（例如 `node --watch --env-file=.env src/server.js`），不但容易打錯，新同事也不知道專案怎麼啟動。把這些指令統一寫進 `package.json` 的 `scripts` 欄位，就是團隊共通的「操作面板」：

```json
{
  "scripts": {
    "start": "node src/index.js",
    "dev": "node --watch src/index.js",
    "test": "node --test",
    "lint": "eslint src/",
    "build": "echo \"這裡放打包指令（例如 tsc 或 vite build）\"",
    "prebuild": "echo \"打包前自動執行：例如清理 dist 資料夾\"",
    "postbuild": "echo \"打包後自動執行：例如複製靜態檔\""
  }
}
```

> **小知識**：`node --watch` 是 Node.js 內建的檔案監看重啟功能（存檔後自動重新執行程式），在現代 Node.js 開發中常可取代早期的 `nodemon`。

### 執行 `npm scripts` 的重點規則

1. **一般自訂腳本**：必須加 `run`，例如：
   ```bash
   npm run dev
   npm run lint
   npm run build
   ```
2. **內建捷徑腳本**：`start`、`test`、`stop`、`restart` **可以省略 `run`**：
   ```bash
   npm start      # 等同於 npm run start
   npm test       # 等同於 npm run test（甚至可簡寫 npm t）
   ```
3. **自動找得到本地工具**：執行 `npm scripts` 時，npm 會自動把專案內的 **`./node_modules/.bin`** 暫時加進 `PATH`。所以你在 `scripts` 裡可以直接寫 `"lint": "eslint src/"`，就算沒有全域安裝 `eslint` 也能正確執行！
4. **生命週期掛鉤（`pre` / `post`）**：如果你定義了 `prebuild` 或 `postbuild`，執行 `npm run build` 時，npm 會依序自動跑 `prebuild` → `build` → `postbuild`。
5. **傳遞額外參數（`--`）**：想把旗標傳給腳本裡面的指令而非 `npm` 本身，請在中間加一個 `--`：
   ```bash
   npm test -- --test-name-pattern="add"
   ```
6. **跨平台相容提醒**：`npm scripts` 會交給作業系統的 Shell 執行（Windows 預設是 `cmd.exe`，即使你是在 PowerShell 裡輸入 `npm run` 也一樣；macOS / Linux 是 sh / bash）。避免直接寫死 `rm -rf dist` 或 `NODE_ENV=production node app.js` 這類單一平台語法；改用 Node.js 內建跨平台寫法（例如 `node -e "require('node:fs').rmSync('dist', { recursive: true, force: true })"`；雖然 `node -e` 會預載 `fs`，但顯式寫出 `require('node:fs')` 較不容易讓新手誤貼到 `.js` 檔後報錯）或跨平台套件（如 `cross-env`、`rimraf`）。

## `npx` 與 `npm exec`

**`npx`**（隨 npm 一併內建的指令執行器，本質上是 `npm exec` 的簡短別名）解決了兩個痛點：

### 用途 1：直接執行專案「本地安裝」的 CLI 工具

假設你用 `npm i -D eslint` 把 `eslint` 裝在目前專案的 `devDependencies`（位於 `./node_modules/.bin/eslint`）。直接打 `eslint` 系統會說找不到指令，但用 `npx` 就能直接呼叫本地版。

ESLint 9 以上需要先在專案根目錄建立設定檔，否則會出現 `ESLint couldn't find an eslint.config.(js|mjs|cjs) file.`。最小範例如下：

```javascript
// eslint.config.mjs
export default [
  { rules: { 'no-unused-vars': 'warn' } }, // 宣告了卻沒用到的變數會顯示警告
];
```

接著執行：

```bash
# 不必寫 ./node_modules/.bin/eslint src/
npx eslint src/

# 等價的明確寫法
npm exec eslint -- src/
```

這樣團隊每個人執行到的都是**專案 `package.json` 指定的同一個版本**，而不是各自電腦裡版本不一的全域套件。

### 用途 2：一次性執行遠端套件，不必全域安裝

像建立新專案的專案樣板工具（例如 `create-vite`）或偶爾跑一次的檢查工具，你不會希望它永遠佔用你的全域環境，也不想為了用一次而裝進 `package.json`。`npx` 會自動去 npm Registry 臨時下載到快取並執行：

```bash
# 執行前 npm 會先詢問是否確認下載（Ok to proceed? (y)）
npx create-vite@latest my-web-app
```

> **安全提醒**：`npx <陌生套件>` 會直接下載並執行遠端程式碼，執行前務必確認套件名稱**沒有拼錯**（避免 Typo-squatting 惡意仿冒套件）！

### 該用哪一種方式執行 CLI 工具？

| 方式 | 適用情境 |
| :--- | :--- |
| **`npm scripts`** | 團隊每天都會跑的固定指令（啟動、測試、lint、build），寫進 `package.json` 當作標準入口 |
| **`npx <本地工具>`** | 臨時手動對單一檔案跑一下本地已裝的 `devDependencies` 工具（如 `npx eslint src/math.js`） |
| **`npx <遠端工具>`** | 一次性專案樣板初始化或偶爾使用的工具，不想污染專案也不想全域安裝 |
| **`npm i -g <工具>`** | 極少數真正跨所有專案通用的全域工具（例如 `pm2`、`pnpm`） |
