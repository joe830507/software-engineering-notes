# 上線部署與行程管理

程式碼通過了測試、也有了結構化日誌，接下來就是把它安全、穩定地放上真實的伺服器！

> 範例以 CommonJS 撰寫，並以 Node.js v24.15.0 實測。專案若設定了 `"type": "module"`，請把範例存成 `.cjs` 執行，或把 `require()` 改寫成 `import`。

## 開發與正式環境檢核

| 檢核項目 | 本機開發 | 正式環境（Production） |
| :--- | :--- | :--- |
| **`NODE_ENV`** | `development`（或未設定） | 必須設為 **`production`**（關閉詳細除錯堆疊、啟用框架效能最佳化） |
| **套件安裝** | `npm install`（含開發工具） | **`npm ci --omit=dev`**（依 `package-lock.json` 精確安裝，排除 `devDependencies`） |
| **機密與設定** | `.env` 檔（**絕不**進 Git） | 由雲端平台或容器執行期注入環境變數 / Secret Manager |
| **對外連線** | `http://localhost:3000` | 前方置放反向代理或雲端負載平衡器，強制啟用 **HTTPS（TLS）** |
| **健康檢查** | 通常不需要 | 提供輕量的 **`GET /health`** 端點，讓監控系統／負載平衡器判斷存活 |
| **錯誤回應** | 可顯示完整 Stack Trace | **只回傳通用錯誤訊息給前端**，完整堆疊只寫進伺服器內部日誌 |
| **行程關閉** | 直接按 `Ctrl + C` 中斷 | 實作 **Graceful Shutdown（優雅關閉）**，避免切斷進行中的請求 |

## 優雅關閉

每次你重新部署新版本、Docker 縮容容器、或是 PM2 執行零停機重載時，作業系統會先發送 **`SIGTERM`**（或 **`SIGINT`**）訊號給 Node.js，意思其實是：「**請收拾好手邊的工作，準備關門囉！**」

如果你沒有監聽這些訊號，行程就會被立刻粗暴殺掉——正在付款或寫入資料庫一半的使用者，會直接收到 `502 Bad Gateway` 或資料不一致！

以下是標準的 `server.js` 優雅關閉寫法：

```javascript
// server.js
// 這裡搭配「API 整合測試」方式 A 直接匯出的 Express app
// 若使用方式 B（匯出 { createApp }），請改成：const app = require('./app').createApp();
const app = require('./app');
const PORT = Number(process.env.PORT) || 3000;

const server = app.listen(PORT, (err) => {
  // Express 5 會把監聽錯誤傳進來；啟動失敗就讓行程結束，不可繼續通知 PM2 已就緒
  if (err) throw err;
  console.log(`Server running on port ${PORT}`);

  // 若使用 PM2 且啟用 wait_ready: true，通知 PM2 已準備好接流量
  if (typeof process.send === 'function') {
    process.send('ready');
  }
});

let isShuttingDown = false;

// 關閉期間的回應都加上 Connection: close，請客戶端不要再沿用這條 keep-alive 連線
server.prependListener('request', (req, res) => {
  if (isShuttingDown) res.setHeader('Connection', 'close');
});

function shutdown(signal) {
  if (isShuttingDown) return;
  isShuttingDown = true;

  console.log(`收到 ${signal}，開始執行優雅關閉...`);

  // 1. 停止接收「新」連線，等待進行中的請求處理完成
  server.close(async (err) => {
    if (err) {
      console.error('關閉 HTTP 伺服器失敗：', err);
      process.exitCode = 1;
    }

    try {
      // 2. 在這裡關閉資料庫連線池、Redis 連線等資源
      // await db.end();
      console.log('資源已安全釋放，正常結束行程。');
    } catch (closeErr) {
      console.error('釋放外部資源失敗：', closeErr);
      process.exitCode = 1;
    } finally {
      process.exit();
    }
  });

  // 3. server.close() 只會關閉「當下」閒置的連線；處理中的請求完成後，連線會再度閒置，因此定期清理
  setInterval(() => server.closeIdleConnections(), 500).unref();

  // 4. 安全網：如果 8 秒內仍有關不掉的連線，強制結束避免卡死
  //    （需小於外部 PM2 的 kill_timeout: 10000，讓應用程式有機會先完成清理與紀錄）
  const forceTimer = setTimeout(() => {
    console.error('優雅關閉逾時，強制終止行程！');
    process.exit(1);
  }, 8000);

  // .unref() 確保若前面順利提早關完，這個計時器不會反過來拖住 Node.js 不結束
  forceTimer.unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM')); // Docker / K8s / 雲端平台常見
process.on('SIGINT', () => shutdown('SIGINT'));   // Ctrl+C 與 PM2 reload 常見
```

## PM2

如果你把程式部署到一台 Linux 虛擬主機（VPS），直接執行 `node server.js` 會有 3 個致命問題：
1. **終端機或 SSH 一斷線，程式就跟著被系統關閉。**
2. **一旦發生未捕捉的錯誤崩潰，程式不會自己重啟**，網站直接當機到你發現為止。
3. **單一 Node.js 行程只會用到 1 顆 CPU 核心**，浪費了主機剩下的多核效能（見[多核心擴展](#/languages/node/scaling/multicore)）。

**[PM2](https://pm2.keymetrics.io/)** 是 Node.js 生態最經典的正式環境行程管理器，幫你一次解決：**背景常駐、崩潰自動重啟、內建 Cluster 負載平衡、零停機重載（Zero-downtime Reload）、開機自動啟動與日誌集中檢視**。

> **與 [`cluster` 模組](#/languages/node/scaling/multicore) 的關係**：Node.js 內建的 `cluster` 模組可以做到多核心共享 Port；**PM2 的 Cluster 模式**就是在底層幫你封裝好了 `cluster` 與完整的維運指令，不必自己手寫 Master/Worker 監控邏輯！

### 安裝與核心指令

```text
npm install -g pm2
```

| 指令 | 用途說明 |
| :--- | :--- |
| `pm2 start ecosystem.config.cjs --env production` | 透過設定檔以正式環境參數啟動背景服務 |
| `pm2 list`（或 `pm2 ls`） | 查看所有服務狀態、PID、CPU、記憶體與重啟次數 |
| `pm2 logs`（或 `pm2 logs my-api`） | 即時檢視應用程式日誌輸出 |
| `pm2 monit` | 打開終端機即時效能監控面板 |
| **`pm2 reload my-api`** | **零停機滾動重載**（Cluster 模式下逐一替換行程，不中斷服務！） |
| `pm2 restart my-api` | 強制重啟（會先停掉再啟動，可能出現短暫斷線） |
| `pm2 stop my-api` / `pm2 delete my-api` | 停止服務 / 從 PM2 清單移除服務 |
| `pm2 startup` 接著 `pm2 save` | 設定**主機重開機時自動恢復**目前正在跑的服務清單 |

> **「零停機」不代表每個請求都保證成功**：重載期間服務會持續運作，但舊行程關閉閒置的 keep-alive 連線時，若客戶端剛好在同一瞬間送出新請求，仍可能收到 `ECONNRESET`。在 Linux 容器以 PM2 7.1.4 對持續送出請求的客戶端實測 8 次重載，約 1,900 個請求中有 3 個發生。建議讓客戶端或反向代理對可安全重複的請求（如 `GET`）自動重試；付款、下單這類請求則要先有防止重複執行的設計，才能重試。

### 使用 `ecosystem.config.cjs` 管理設定

實務上建議把啟動參數寫進專案根目錄的設定檔。**特別注意使用 `.cjs` 副檔名**，這樣即使專案的 `package.json` 設定了 `"type": "module"`，PM2 依然能正確讀取：

```javascript
// ecosystem.config.cjs
module.exports = {
  apps: [
    {
      name: 'my-api',
      script: './server.js',

      // 啟用 Cluster 模式，充分利用多核心 CPU 並內建負載平衡
      exec_mode: 'cluster',
      instances: 'max', // 依主機 CPU 核心數自動啟動；也可填具體數字如 2 或 4

      // 零停機重載設定（搭配上面 server.js 的 process.send('ready') 與 SIGINT 處理）
      // 確保「應用內部逾時（8000 ms）< 外部 PM2 kill_timeout（10000 ms）」
      wait_ready: true,
      listen_timeout: 10000,
      kill_timeout: 10000,

      // 記憶體保護：單一行程超過 512MB 自動重啟，避免記憶體洩漏拖垮整台主機
      max_memory_restart: '512M',

      env: {
        NODE_ENV: 'development',
        PORT: 3000,
      },
      env_production: {
        NODE_ENV: 'production',
        PORT: 3000,
      },
    },
  ],
};
```

> **更新環境變數的小陷阱**：PM2 會快取首次啟動時的環境變數。如果之後修改了 `ecosystem.config.cjs` 中的 `env_production`，記得加上 **`--update-env`**：
> `pm2 reload ecosystem.config.cjs --env production --update-env`
>
> **Windows 環境提醒**：Windows 不支援完整 POSIX 訊號，在 Windows 使用 PM2 進行優雅關閉時，需在 `ecosystem.config.cjs` 加上 `shutdown_with_message: true`，並在 `server.js` 額外監聽 `process.on('message', (msg) => { if (msg === 'shutdown') shutdown('shutdown'); })`。
>
> ⚠️ **但這個設定在 Windows 上只對 `pm2 stop` 與 `pm2 restart` 有效**：以 PM2 7.1.4 在 Windows 實測，`pm2 reload` 不會送出 `shutdown` 訊息，而是直接終止舊行程，**處理到一半的請求會被切斷**（客戶端收到 `ECONNRESET`）。因此在 Windows 上不要把 `pm2 reload` 當成真正的零停機重載。

> [!IMPORTANT]
> **Cluster 模式（多實例）的前提：應用程式必須「無狀態（Stateless）」！**
> 當 PM2 啟動了 4 個 `my-api` 行程時，使用者的第一次請求可能打到「行程 1」，第二次請求卻被分派到「行程 2」。因此你**絕不能**把登入 Session、購物車、速率限制計數器存在單一行程的記憶體變數裡，也不應依賴單機暫存檔——請將共享狀態交給 **Redis、資料庫或雲端物件儲存**（如 S3）！

## Docker

開發時你電腦上裝的是 Windows + Node 24，同事用的是 macOS + Node 22，正式伺服器又是 Linux + Node 24，常常出現經典的「**在我電腦上明明可以跑啊！**」悲劇。

**Docker** 把你的「**應用程式程式碼 ＋ 指定版本的 Node.js ＋ 依賴套件 ＋ 作業系統執行環境**」全部封裝進一個標準化的**映像檔**（Image）裡，讓它不論跑在本機、測試機還是 AWS / GCP 雲端上，行為都 100% 一致！

### Docker 核心名詞速懂

| 名詞 | 生活化比喻 | 說明 |
| :--- | :--- | :--- |
| **`Dockerfile`** | 泡麵製作食譜 | 定義如何一步步組裝執行環境與安裝套件的純文字檔 |
| **`Image`（映像檔）** | 凍結好的唯讀安裝包 | 依據 `Dockerfile` 建置出的靜態模板 |
| **`Container`（容器）** | 實際開機運作中的程式 | 由 Image 啟動出來的獨立隔離執行個體 |
| **`.dockerignore`** | 行李清單排除表 | 告訴 Docker 建置時**不要**複製哪些檔案（如 `node_modules`、`.env`） |
| **Port 對應（`-p`）** | 飯店總機轉接分機 | `-p 3000:3000` 把外部主機 `3000` 轉進容器內部 `3000` |

### 建立 `.dockerignore`（千萬別漏掉！）

```text
node_modules
.git
.gitignore
.env
.env.*
coverage
logs
*.log
.vscode
Dockerfile
README.md
```

**為什麼必須排除 `node_modules` 和 `.env`？**
1. 本機 `node_modules` 可能包含 Windows/macOS 的原生二進位檔，複製進 Linux 容器反而會壞掉，且拖慢建置速度。
2. 把 `.env` 打包進 Image 會讓機密資訊永久留在映像檔歷史紀錄中，造成嚴重的資安外洩！

### 正式環境最佳實務 `Dockerfile`

```dockerfile
# 1. 選用官方 Node.js LTS 輕量 Linux 映像檔（slim 相容性較佳；也可依需求選 alpine）
FROM node:24-slim

# 2. 設定工作目錄，並交給內建非 root 使用者 node 擁有
WORKDIR /app
RUN chown node:node /app

# 3. 宣告正式環境變數
ENV NODE_ENV=production

# 4. 提前切換為非 root 使用者（避免 /app/node_modules 屬於 root，也避免套件 postinstall 以 root 執行）
USER node

# 5. 利用「圖層快取（Layer Caching）」：先只複製 package*.json 並安裝正式依賴！
#    只要相依套件沒變，下次改程式碼重建 Image 就不用重新下載整包 node_modules
COPY --chown=node:node package*.json ./
RUN npm ci --omit=dev

# 6. 再複製其餘應用程式原始碼
COPY --chown=node:node . .

# 7. 文件化容器監聽的連接埠（實際對外開放仍需搭配 docker run -p）
EXPOSE 3000

# 8. 使用 Exec 表單（陣列語法）直接啟動 node，確保 SIGTERM 能直接送達 Node.js 觸發優雅關閉！
CMD ["node", "server.js"]
```

> **三個新手最常踩到的 Docker 細節**：
> - **`node:24-slim` vs `node:24-alpine`**：`alpine` 體積最小，但它採用 `musl libc` 而非多數套件預設編譯的 `glibc`，遇到含 C++ 原生擴充模組的套件偶爾會踩相容性雷；初學與一般後端推薦 **`node:24-slim`**，體積小又穩定。
> - **為什麼寫 `CMD ["node", "server.js"]` 而不是 `CMD npm start`？**
>   用陣列語法直接啟動 `node`，能讓作業系統的 `SIGTERM` 訊號直接送達 Node.js 行程；若經過 `npm` 或 `/bin/sh -c` 包一層，關機訊號可能被中間殼層吃掉或延遲，導致優雅關閉失效！
> - **避免讓 `node` 直接當容器的 PID 1**：在 Linux 容器內，PID 1 行程預設會忽略未自行註冊處理器的 `SIGTERM` / `SIGINT`（沒處理器會一直卡到等待時間結束，官方預設 10 秒，才遭 `SIGKILL` 強制終止），而且 `node` 本身不會回收 `child_process` 產生的**殭屍行程（Zombie Processes）**。解法很簡單：啟動容器時加上 **`docker run --init`**，或在 Dockerfile 安裝 **`tini`**（或 `dumb-init`）作為 `ENTRYPOINT`：
>   ```dockerfile
>   # 以 Debian slim 為例（需先於 root 階段安裝）
>   RUN apt-get update && apt-get install -y --no-install-recommends tini && rm -rf /var/lib/apt/lists/*
>   ENTRYPOINT ["/usr/bin/tini", "--"]
>   CMD ["node", "server.js"]
>   ```

> **進階補充：需要編譯步驟（如 TypeScript）時改用 Multi-stage Build（多階段建置）**
>
> ```dockerfile
> # 第一階段：建置（含 devDependencies 與編譯工具）
> FROM node:24-slim AS builder
> WORKDIR /app
> COPY package*.json ./
> RUN npm ci
> COPY . .
> RUN npm run build
> RUN npm prune --omit=dev
>
> # 第二階段：精簡正式環境（只複製編譯產物 dist 與正式依賴）
> FROM node:24-slim
> WORKDIR /app
> ENV NODE_ENV=production
> COPY --from=builder --chown=node:node /app/node_modules ./node_modules
> COPY --from=builder --chown=node:node /app/dist ./dist
> COPY --from=builder --chown=node:node /app/package.json ./package.json
> USER node
> EXPOSE 3000
> CMD ["node", "dist/server.js"]
> ```

### 在本機建置並執行容器

```text
# 1. 建置映像檔（注意最後有一個小數點 . 代表目前目錄）
docker build -t my-node-api:1.0 .

# 2. 啟動容器（-d 背景執行、--rm 停止時自動清理、-p 主機Port:容器Port、-e 注入環境變數）
docker run -d --rm -p 3000:3000 -e PORT=3000 --name my-api my-node-api:1.0

# 3. 檢視運行中容器與即時日誌（按 Ctrl + C 離開日誌，容器會繼續執行）
docker ps
docker logs -f my-api

# 4. 安全停止：先發送 SIGTERM，最多等 10 秒，仍未結束才強制終止
docker stop -t 10 my-api
```

> **為什麼要明確加上 `-t 10`？** Docker 官方文件寫的預設等待時間是 10 秒，但實際值可能因環境而異：在 Windows 的 Docker Desktop（Docker 29.10.2）實測，不加 `-t` 時約 3 秒就會強制終止（退出碼 `137`），此時 `server.js` 的 8 秒安全網還來不及觸發。原則和 PM2 的 `kill_timeout` 相同：**外部等待時間要大於應用程式內部的逾時時間**。也可以在 `docker run` 時用 `--stop-timeout 10` 預先設定。

## PM2 與 Docker 怎麼選

| 比較項目 | **PM2** | **Docker（搭配雲端容器平台 / K8s）** |
| :--- | :--- | :--- |
| **環境一致性** | 依賴主機上的 Node.js 與 OS 環境 | **極高**（程式碼與執行環境一起打包） |
| **適合部署目標** | 單台或多台 Linux VPS 虛擬主機 | 現代雲端平台（Cloud Run / ECS / K8s / PaaS） |
| **多核心與自動重啟** | 內建 `cluster` 模式與自動重啟 | 交由容器編排平台（K8s / Cloud Run）水平擴展與重啟 |
| **學習門檻** | 較低 | 中等（需懂 Image / Container / 網路概念） |

> **業界共識：跑在 Docker / Kubernetes 裡時，通常「不要」再套一層 PM2！**
> 容器的最佳設計哲學是 **「一個容器只跑一個行程」**：直接用 `CMD ["node", "server.js"]`，把**自動重啟、負載平衡、擴縮副本數、資源監控與日誌蒐集**交給 Docker / Kubernetes / 雲端平台去統一管理，避免雙層管理者衝突、訊號傳遞混亂與日誌難追蹤。

## 部署到雲端平台

從最省力到掌控度最高，你可以依專案階段選擇：

| 部署路線 | 代表平台 | 運作方式 | 優點與適合對象 |
| :--- | :--- | :--- | :--- |
| **1. PaaS 託管平台** | Render、Railway、Fly.io、Zeabur | 連接 GitHub Repo（自動偵測 `package.json` 或 `Dockerfile`），推送程式碼就自動建置部署 | **最簡單！** 內建 HTTPS、環境變數介面、自動部署，**初學者第一個上線專案首選** |
| **2. 容器／無伺服器雲端** | Google Cloud Run、AWS App Runner / ECS Fargate | 把打包好的 Docker Image 推送到映像檔倉庫（Registry），平台自動分配資源與負載平衡 | 免維護底層主機，支援自動彈性擴縮（部分可縮至 0 省費），**中大型產品主流** |
| **3. VPS 虛擬主機** | AWS EC2、DigitalOcean、Linode、GCP Compute Engine | 自己租一台 Linux 主機，安裝 Node.js / **PM2** / **Nginx 反向代理** / **HTTPS（Let's Encrypt）** | 成本可控、彈性最高，但需自行處理系統安全更新、防火牆與備份 |

### 現代團隊的自動化部署流程（CI/CD 概覽）

當專案上軌道後，就不需要手動 SSH 連上伺服器拉程式碼了。搭配 GitHub Actions 等 CI/CD 工具，可以做到「推送到 `main` 分支 → 全自動測試、打包、部署」：

```mermaid
flowchart LR
    DEV["開發者 git push"] --> CI["CI 流程<br/>npm ci + Lint + npm test"]
    CI -->|"測試全部通過"| BUILD["建置 Docker Image<br/>並加上版本標籤"]
    BUILD --> REG["推送至 Image Registry<br/>(GHCR / ECR / Artifact Registry)"]
    REG --> DEPLOY["雲端平台滾動部署<br/>啟動新容器並確認 /health"]
    DEPLOY -->|"健康檢查通過"| LIVE["切換流量並發送 SIGTERM<br/>優雅關閉舊容器"]
```

### 上線前最後 8 項安全確認清單

- [ ] 敏感資訊（資料庫密碼、JWT Secret、API Key）全數透過**環境變數或 Secret Manager** 注入，並確認 `.env` 從未提交到 Git 歷史。
- [ ] 全站已透過反向代理或雲端平台強制啟用 **HTTPS**。
- [ ] `NODE_ENV=production` 已設定，且 API 錯誤回應**不會**把內部 Stack Trace 或資料庫錯誤細節暴露給使用者。
- [ ] 已執行 `npm audit` 檢查已知的高風險套件漏洞，並使用 `npm ci --omit=dev` 鎖定安裝版本。
- [ ] 已設定 CORS 白名單、Rate Limiting（限流）與安全標頭（詳見 [Web 安全防護](#/languages/node/security/web-security)）。
- [ ] 伺服器提供 `GET /health` 健康檢查端點，並已實作 **`SIGTERM` / `SIGINT` 優雅關閉**。
- [ ] 改用結構化 JSON 日誌輸出到 `stdout`，敏感欄位皆已 `redact` 遮罩。
- [ ] 已確認資料庫備份機制與基本的錯誤告警（例如 5xx 異常飆高通知）。
