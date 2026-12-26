# 連線池

> 範例以 ES Modules 與 `async` / `await` 撰寫；Drizzle 與 Prisma 段落使用 TypeScript。以 Node.js v24 LTS、`mongoose` v9、`prisma` v7 為基準，與網路舊教學不同之處會另外標註。

## 為什麼需要連線池

很多初學者剛學會連資料庫時，會把「連線 → 查詢 → 關閉連線」直接寫進 HTTP 路由裡面：

```javascript
// ❌ 災難示範：每個請求進來都重新建立 TCP 連線再關掉！
app.get('/users/:id', async (req, res) => {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect(); // 耗時：TCP 交握 + TLS 加密 + 帳密驗證 + 配置記憶體！
  const { rows } = await client.query('SELECT * FROM users WHERE id = $1', [req.params.id]);
  await client.end();     // 剛建好的連線馬上拆掉
  res.json(rows[0]);
});
```

建立一條資料庫連線並不像呼叫普通函式那麼便宜，每次 `connect()` 在底層都必須經歷：
1. 作業系統層級的 **TCP 三向交握**（網路往返）。
2. 若啟用 SSL/TLS，還得做 **TLS 加密交握**。
3. 資料庫伺服器的**身分驗證與權限載入**。
4. 資料庫端為這條連線**配置專屬行程／執行緒與記憶體緩衝區**（例如 PostgreSQL 每條連線約消耗數 MB 記憶體，MySQL 也需執行緒資源）。

可能實際執行 `SELECT` 查詢只要 **1 ms**，但開關一次連線卻花了 **30～100 ms**！更糟的是，如果突然有 500 位使用者同時造訪：
- 每個請求都同時搶著建新連線，資料庫伺服器會被瞬間塞爆。
- 很快就會撞到資料庫的最大連線上限，噴出經典的 **`FATAL: sorry, too many clients already`** 或 **`Too many connections`** 錯誤，導致整個網站癱瘓！

## 生活化比喻

- **沒有連線池**：每來 1 位房客，飯店就現場去車廠買一台新車、載客到車站（3 分鐘），然後把車直接報廢拆掉。下一位房客來了，再買一台新車。
- **使用連線池（Connection Pooling）**：飯店平常維持一個固定規模的**接駁車隊（例如 10 台車）**：
  1. 有房客需要出門 → 從車隊借出 1 台**閒置的車**。
  2. 送完房客 → 車子**開回停車場歸還**（不熄火報廢，保持連線活著）。
  3. 如果 10 台車剛好全部出勤 → 第 11 位房客先在**候車區排隊（Queue）**，等有人回來立刻補上。

## 運作流程

```mermaid
sequenceDiagram
    participant R1 as HTTP 請求 A
    participant R2 as HTTP 請求 B
    participant Pool as Node.js 連線池 (Pool, max=10)
    participant DB as 資料庫伺服器 (10 條長連線)

    R1->>Pool: 執行查詢 A
    Pool-->>Pool: 取出閒置連線 #1
    Pool->>DB: 透過連線 #1 發送 SQL A
    R2->>Pool: 執行查詢 B
    Pool-->>Pool: 取出閒置連線 #2
    Pool->>DB: 透過連線 #2 發送 SQL B
    DB-->>Pool: 回傳 SQL A 結果
    Pool-->>Pool: 歸還連線 #1（保持開啟、供下次重用）
    Pool-->>R1: 回傳資料 A
    DB-->>Pool: 回傳 SQL B 結果
    Pool-->>Pool: 歸還連線 #2
    Pool-->>R2: 回傳資料 B
```

如此一來，**即使同時湧入 1,000 個 HTTP 請求，後端也只會透過少量、已建立好且可重複使用的長連線（例如 10～20 條）依序消化查詢**，延遲大幅下降、資料庫記憶體也保持穩定。

## 三大工具的設定

| 參數概念 | `pg`（`new Pool()`） | `mysql2/promise`（`createPool()`） | `mongoose`（`mongoose.connect()`） |
| :--- | :--- | :--- | :--- |
| **最大連線數** | `max`（預設 **`10`**） | `connectionLimit`（預設 **`10`**） | `maxPoolSize`（Driver v7 預設 **`100`**） |
| **最小保活連線數** | （按需建立） | `maxIdle`（控制閒置數） | `minPoolSize`（預設 `0`） |
| **閒置逾時關閉** | `idleTimeoutMillis`（預設 **`10000`** ms） | `idleTimeout`（預設 `60000` ms） | `maxIdleTimeMS` |
| **建立／等待逾時** | `connectionTimeoutMillis`（預設 **`0`**，無上限！） | `connectTimeout` | `serverSelectionTimeoutMS` |
| **無可用連線時行為** | 自動排隊等待釋放 | 依 `waitForConnections: true` 排隊（上限 `queueLimit`） | 自動排隊等待釋放 |

### 正式環境建議配置範例（`pg`）

```javascript
// db.js（全專案只建立一次，利用 ESM/CJS 的模組快取重複使用！）
import { Pool } from 'pg';

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 20,                       // 最大同時連線數（需配合資料庫上限計算）
  idleTimeoutMillis: 30_000,     // 閒置超過 30 秒自動回收
  connectionTimeoutMillis: 5_000, // 等超過 5 秒還沒連上就明確報錯，別讓請求無限卡死
});

pool.on('error', (err) => {
  console.error('閒置資料庫連線發生錯誤：', err);
});

// 優雅關閉（Graceful Shutdown）：確保部署重啟時不粗暴切斷進行中的查詢
let isShuttingDown = false;
async function shutdown() {
  if (isShuttingDown) return; // 防止連按兩次 Ctrl+C 重複呼叫 pool.end() 拋錯
  isShuttingDown = true;
  console.log('正在關閉資料庫連線池...');
  await pool.end();
  process.exit(0);
}
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
```

## 4 大陷阱與最佳實務

1. **在路由或函式內部重複 `new Pool()`**
   每次呼叫 `new Pool()` 就等於蓋一座全新的停車場！正確做法是建立單一的 `db.js` 匯出 `pool`，讓全專案 `import { pool } from './db.js'` 共用同一個實例。
2. **借出連線後忘記歸還（連線洩漏 Connection Leak）**
   使用 `pool.query()` 時，`pg` 會**自動**幫你借出與歸還；但只要手動呼叫了 `const client = await pool.connect()`，就**必須在 `finally` 區塊寫 `client.release()`**。哪怕漏寫一個例外分支，跑個 10 次失敗後整個連線池就會乾涸、所有 API 永遠卡住！
3. **誤以為 `max` 設得越大就越快**
   連線數過高反而會讓資料庫把大量 CPU 時間花在切換行程與爭搶鎖上。估算原則：
   ```text
   單一實例 max ≈ (資料庫 max_connections - 預留給維運/管理連線數) ÷ 後端 Node.js 實例數量
   ```
   例如 PostgreSQL 預設上限 `100`、預留 `10` 條、部署 `4` 台 Node.js 實例，每台 `max` 設在 `20` 左右最健康。（若部署在 Serverless 函式環境，每個瞬間可能啟動上百個實例，實務上必須搭配外部連線池代理，例如 **PgBouncer** 或雲端代管 Pooler。）
4. **忘記監聽 `error` 與忘記優雅關閉**
   閒置連線可能因資料庫重啟或網路閃斷而失效，沒註冊 `pool.on('error', ...)` 容易造成未處理的錯誤崩潰；關機時沒呼叫 `await pool.end()`（或 `await mongoose.disconnect()`），則可能讓未完成的查詢中途斷線。
