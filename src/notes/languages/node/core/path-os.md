# 路徑與作業系統：path、os

> 範例以 CommonJS 撰寫，並以 Node.js v24.15.0 實測。專案若設定了 `"type": "module"`，請把範例存成 `.cjs` 執行，或把 `require()` 改寫成 `import`。

## 核心模組全貌

**核心內建模組**（Built-in Core Modules）是 Node.js 內建的工具箱。

在安裝 Express、Fastify 或任何第三方框架之前，**你其實已經擁有打造後端服務的所有底層積木**。而且這些核心模組彼此並不是獨立存在的，它們的底層設計有著非常漂亮的「層層堆疊」關係：

```mermaid
flowchart TD
    Base["作業系統與路徑工具：node:path / node:os"]
    EE["事件驅動地基：EventEmitter (node:events)"]
    Buf["二進位資料容器：Buffer"]
    Str["串流抽象層：Streams (node:stream)"]
    FS["檔案系統：node:fs / node:fs/promises"]
    Net["網路通訊：node:net / node:http"]

    EE -->|"繼承事件機制"| Str
    EE -->|"繼承事件機制"| Net
    Buf -->|"作為資料傳輸單位"| Str
    Buf -->|"二進位讀寫"| FS
    Str -->|"檔案讀寫串流"| FS
    Str -->|"req / res 請求回應串流"| Net
    Base -->|"組合路徑與讀取系統狀態"| FS
```

換句話說，只要讀通 `EventEmitter`、`Buffer` 與 `Streams`，學習 HTTP 伺服器時（請求 `req` 本質上是可讀串流、回應 `res` 本質上是可寫串流，而且都繼承自 `EventEmitter`），你會覺得一切都豁然開朗！

## 為什麼不能用字串拼路徑

很多初學者會直接這樣組合檔案路徑：

```javascript
// ❌ 危險的字串拼接寫法
const filePath = folder + '/' + fileName;
```

這樣的寫法一旦跨平台部署（例如在 Windows 本機開發，部署到 Linux 雲端伺服器），馬上就會踩到各種地雷：

- **分隔符號不同**：Windows 使用反斜線 **`\`**（`C:\Users\alice\app.js`），macOS 與 Linux 使用正斜線 **`/`**（`/home/alice/app.js`）。
- **多餘的斜線**：如果 `folder` 尾端已經有 `/`，拼起來會變成 `logs//app.log`。
- **相對路徑未正規化**：遇到 `./` 或 `../` 時，字串拼接不會幫你簡化計算。
- **跨平台解析混亂**：手動處理 `replace(/\\/g, '/')` 容易漏掉磁碟代號（如 `D:\`）或邊界情況。

**正確做法**：所有路徑的組合、解析與拆解，一律交給內建的 **`node:path`** 模組！它會自動偵測目前所在的作業系統，採用正確的分隔符號與規則。

## `node:path` 核心方法

### 最重要的兩個方法：`path.join()` vs `path.resolve()`

這兩個方法都用來「把多個路徑片段組合成一條路徑」，但**邏輯完全不同**，是面試與實務都極常混淆的重點：

```javascript
const path = require('node:path');

// path.join()：單純「依序拼接」並正規化（會把多餘斜線與 ../ 處理好）
console.log(path.join('users', 'alice', 'docs', 'report.txt'));
console.log(path.join('/users', 'alice', '../bob', 'note.md'));
console.log(path.join('/a/b', '/c/d'));

// path.resolve()：從左到右模擬終端機「cd 切換目錄」，永遠回傳「絕對路徑」！
console.log(path.resolve('a', 'b', 'c.txt'));
console.log(path.resolve('/a/b', '/c/d'));
console.log(path.resolve('/a/b', 'c', '../d'));
```

**輸出範例（Windows，假設工作目錄為 `D:\my-project`）：**

```text
users\alice\docs\report.txt
\users\bob\note.md
\a\b\c\d
D:\my-project\a\b\c.txt
D:\c\d
D:\a\b\d
```

> **macOS / Linux 輸出對照**（假設工作目錄為 `/workspace`）：
> - `path.join('/a/b', '/c/d')` → **`/a/b/c/d`**（單純接起來）
> - `path.resolve('a', 'b', 'c.txt')` → **`/workspace/a/b/c.txt`**（補上當前工作目錄）
> - `path.resolve('/a/b', '/c/d')` → **`/c/d`**（遇到開頭 `/` 就重設為根目錄！）

| 比較項目 | `path.join(...paths)` | `path.resolve(...paths)` |
| :--- | :--- | :--- |
| **核心行為** | 把所有片段**直接串接**並正規化 | 由右往左解析，直到湊出**絕對路徑**（相當於依序執行 `cd`） |
| **回傳相對或絕對？** | 看第一個片段而定（可能是相對路徑） | **永遠回傳絕對路徑** |
| **遇到中間有開頭 `/` 的片段** | 當成一般子路徑接在後面（`/a/b` + `/c/d` → `/a/b/c/d`） | **覆蓋前面所有片段**，從根目錄重新計算（`/a/b` + `/c/d` → `/c/d`） |
| **若全都是相對路徑** | 維持相對路徑 | 會自動在最前面補上 **`process.cwd()`**（當前工作目錄） |
| **典型用途** | 拼接已知基準目錄（如 `__dirname`）底下的子路徑 | 將使用者輸入或設定檔中的相對路徑轉為絕對路徑 |

### 其他極常使用的 `node:path` 方法

```javascript
const path = require('node:path');

const file = '/home/user/project/index.js';

path.dirname(file);    // '/home/user/project'（所在資料夾）
path.basename(file);   // 'index.js'（完整檔名）
path.basename(file, '.js'); // 'index'（去除指定副檔名後的檔名）
path.extname(file);    // '.js'（副檔名，含點號；無副檔名回傳 ''）
path.isAbsolute(file); // true（是否為絕對路徑）

// parse()：一口氣拆成物件
console.log(path.parse(file));

// format()：反向把物件組回路徑
console.log(path.posix.format({ dir: '/home/user/project', name: 'app', ext: '.mjs' }));

// relative(from, to)：計算從 from 走到 to 的相對路徑
console.log(path.relative('/a/b/c', '/a/d/e.txt'));

// 強制指定特定平台規則（例如在 Windows 上產生網址用的 POSIX 路徑）
console.log(path.posix.join('src', 'utils', 'helper.js'));
console.log(path.win32.join('src', 'utils', 'helper.js'));
```

**實測輸出（Windows）：**

```text
{
  root: '/',
  dir: '/home/user/project',
  base: 'index.js',
  ext: '.js',
  name: 'index'
}
/home/user/project/app.mjs
..\..\d\e.txt
src/utils/helper.js
src\utils\helper.js
```

此外，**`path.sep`** 會回傳目前作業系統的路徑分隔字元（Windows 為 `\`、POSIX 為 `/`），**`path.normalize()`** 可清理多餘的 `..`、`.` 與重複斜線。

## 以檔案自身目錄為基準

假設你的專案裡有 `src/app.js` 和 `src/config.json`。如果你只寫 `'./config.json'`，當你從**外層資料夾**執行 `node src/app.js` 時，Node.js 會去找「終端機當下所在目錄」的 `config.json`，而不是 `src/config.json`，立刻爆出找不到檔案！

正確寫法是綁定「**目前這支程式碼檔案所在的資料夾**」：

### CommonJS（預設 `.js` / `.cjs`）

```javascript
const path = require('node:path');

// __dirname 永遠指向「這支 .js 檔案」所在的絕對資料夾路徑
const configPath = path.join(__dirname, 'config.json');
const publicDir = path.join(__dirname, '..', 'public');
```

### ES Modules（`"type": "module"` / `.mjs`）

ESM 中沒有 `__dirname`，請改用以下兩種方式：

```javascript
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// 寫法 A（推薦，Node.js 20.11+ / 22 / 24 LTS 內建）
const configPathModern = path.join(import.meta.dirname, 'config.json');

// 寫法 B（相容所有較舊的 Node.js LTS 版本）
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const configPathCompat = path.join(__dirname, 'config.json');
```

## `node:path` 常見陷阱

1. **混用 `path.resolve(__dirname, '/uploads/a.png')`**：
   因為第二個參數開頭有 `/`，`path.resolve` 會把前面的 `__dirname` **整個丟掉**！若只是要接子路徑，應使用 `path.join(__dirname, 'uploads', 'a.png')`；若要防止路徑穿越（Path Traversal，例如使用者傳入 `../../etc/passwd`），建議先用 `path.resolve()` 正規化基準目錄，再搭配 `path.relative()` 檢查是否仍落在範圍內：
   ```javascript
   const resolvedBase = path.resolve(baseDir);
   const target = path.resolve(resolvedBase, userInput);
   const rel = path.relative(resolvedBase, target);
   const isInside = !rel.startsWith('..') && !path.isAbsolute(rel);
   ```
   （若目錄可能含 `..notes.txt` 這類合法檔名，可收緊為 `rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel)`；實務上若目錄含符號連結，還需搭配 `fs.realpath()` 解析真實路徑，防止符號連結逃逸。）
2. **誤用 `path.join()` 組裝 HTTP URL**：
   URL 永遠使用 `/` 且包含 `https://`。在 Windows 上用 `path.join('https://example.com', 'api')` 會把網址弄壞成 `.\https:\example.com\api`（Node.js v24.15.0 實測）！組裝網址請使用標準的 **`new URL()`**。
3. **在 Windows 上手動傳 POSIX 路徑給 `path.format()`**：
   若物件裡寫 `{ dir: '/home/user/project', name: 'app', ext: '.mjs' }`，在 Windows 上 `path.format()` 會補上反斜線變成 `/home/user/project\app.mjs`；要固定產生 `/` 風格請改用 `path.posix.format()`。

## `node:os`

當你需要撰寫系統監控、決定要開幾個 Worker（[`cluster` / `worker_threads`](#/languages/node/scaling/multicore)）、建立暫存檔或產生跨平台換行符號時，**`node:os`** 就是你的系統探測器。

| 方法／屬性 | 回傳內容 | 實務用途 |
| :--- | :--- | :--- |
| `os.platform()` | `'win32'`、`'darwin'`、`'linux'` 等 | 判斷執行平台（與 `process.platform` 相同） |
| `os.arch()` | `'x64'`、`'arm64'` 等 | 判斷 CPU 架構（決定下載哪個二進位檔） |
| `os.type()` / `os.release()` | 作業系統名稱（如 `'Windows_NT'`、`'Linux'`）與版本號 | 系統資訊與錯誤回報 |
| `os.hostname()` | 電腦／容器主機名稱 | 在多台伺服器日誌中標註來源機器 |
| `os.uptime()` | 系統開機至今經過的秒數 | 健康檢查與系統狀態儀表板 |
| `os.cpus()` | 每個邏輯 CPU 核心的資訊陣列（型號、時脈、使用時間） | 檢視 CPU 規格與負載 |
| `os.availableParallelism()` | **可用並行核心數**（Node.js 18.14+ / 19.4+） | **推薦**用來決定 `cluster` 或工作執行緒數量（比 `os.cpus().length` 更能反映容器配額限制） |
| `os.totalmem()` / `os.freemem()` | 總記憶體／可用記憶體（單位：**Bytes**） | 監控記憶體水位、避免 OOM 當機 |
| `os.homedir()` | 目前使用者的家目錄路徑 | 存取使用者層級的設定檔（如 `~/.mycli`） |
| `os.tmpdir()` | 作業系統預設暫存目錄路徑 | 搭配 `fs.mkdtemp()` 存放暫存檔，避免寫死 `/tmp` |
| `os.networkInterfaces()` | 各張網路卡的 IPv4 / IPv6 位址資訊 | 找出區網 IP 方便開發測試 |
| `os.EOL` | 平台換行符號（Windows 為 `'\r\n'`，POSIX 為 `'\n'`） | 產生符合平台習慣的純文字報告檔 |

## 實戰：系統健康快照

```javascript
const os = require('node:os');

const toGB = (bytes) => (bytes / 1024 ** 3).toFixed(2);

function printSystemSnapshot() {
  const totalGB = toGB(os.totalmem());
  const freeGB = toGB(os.freemem());
  const usedPercent = (((os.totalmem() - os.freemem()) / os.totalmem()) * 100).toFixed(1);

  console.log('=== 系統健康快照 ===');
  console.log(`平台 / 架構：${os.type()} (${os.platform()} / ${os.arch()})`);
  console.log(`CPU 邏輯核心數：${os.cpus().length}（可用並行數：${os.availableParallelism()}）`);
  console.log(`記憶體：總計 ${totalGB} GB / 可用 ${freeGB} GB（使用率 ${usedPercent}%）`);
  console.log(`預設暫存目錄：${os.tmpdir()}`);
  console.log(`平台換行符：${JSON.stringify(os.EOL)}`);
}

printSystemSnapshot();
```

**實測輸出節錄（Windows，Node.js v24.15.0）：**

```text
=== 系統健康快照 ===
平台 / 架構：Windows_NT (win32 / x64)
CPU 邏輯核心數：24（可用並行數：24）
記憶體：總計 31.71 GB / 可用 16.46 GB（使用率 48.1%）
預設暫存目錄：C:\Users\user\AppData\Local\Temp
平台換行符："\r\n"
```
