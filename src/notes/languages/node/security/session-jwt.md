# Session 與 JWT

HTTP 協定本質上是**無狀態**（Stateless）的——伺服器收到第 2 個請求時，完全不記得這個客人是不是剛剛才登入過。因此我們需要一套機制，讓使用者登入一次之後，在後續請求中持續證明「**我是誰**」。

現代 Web 最常見的兩種模式是 **Session + Cookie** 與 **JWT（JSON Web Token）**。

> 範例以 ES Modules 撰寫，並以 Node.js v24.15.0 實測；CommonJS 專案請把範例存成 `.mjs` 執行。
>
> **資安底線**：密碼學演算法與 Token 驗證很容易寫出隱蔽漏洞。教學示範可以手動拆解原理，正式上線請務必使用經過長期審計的成熟套件，不要自己發明加密演算法。

## Session + Cookie

在這個模式下，**真正的使用者登入狀態保存在伺服器端**（例如 Redis 或資料庫），瀏覽器手上的 Cookie **只放一張毫無意義的隨機號碼牌（Session ID）**。

### 運作流程圖

```mermaid
sequenceDiagram
    participant B as 瀏覽器 (Client)
    participant S as Node.js 伺服器
    participant Store as Session Store (Redis / DB)

    B->>S: 1. POST /api/auth/login (帳密)
    S->>S: 2. 驗證密碼雜湊 (argon2 / bcrypt)
    S->>Store: 3. 建立 Session 資料 (sid -> userId, role)
    S-->>B: 4. 200 OK + Set-Cookie: sid=隨機長字串#59; HttpOnly#59; Secure#59; SameSite=Lax
    Note over B: 瀏覽器自動保存 Cookie
    B->>S: 5. GET /api/profile (瀏覽器自動帶上 Cookie: sid=...)
    S->>Store: 6. 用 sid 查詢 Session 資料
    Store-->>S: 7. 回傳 userId, role
    S-->>B: 8. 200 OK (回傳個人資料)
    B->>S: 9. POST /api/auth/logout
    S->>Store: 10. 刪除該筆 Session
    S-->>B: 11. 清除 Cookie，登出立刻生效
```

> **關鍵觀念**：**絕對不要**直接把 `userId=42` 或 `role=admin` 放進普通未簽章的 Cookie 當成身分證明！使用者打開開發者工具一改就變成管理員了。Cookie 裡只該存伺服器隨機產生、無法預測的 Session ID（例如至少 128 bits 的隨機值）。

### Express 實戰：`express-session`

安裝：

```bash
npm install express express-session
```

```javascript
import express from 'express';
import session from 'express-session';

const app = express();
const isProd = process.env.NODE_ENV === 'production';

// 啟動時就檢查：若漏設 SESSION_SECRET，伺服器仍會啟動，但每個請求都會回 500
const SESSION_SECRET = process.env.SESSION_SECRET;
if (!SESSION_SECRET || SESSION_SECRET.length < 64) {
  throw new Error('缺少有效的 SESSION_SECRET 環境變數（hex 隨機金鑰至少需 64 字元 / 32 bytes）');
}

app.use(express.json());

// ⚠️ 若正式環境部署在 Nginx / Cloudflare / ALB 等反向代理後面，必須設定 trust proxy，
//    否則 Express 看不到原始 HTTPS，secure: true 的 Cookie 將不會被送出！
if (isProd) {
  app.set('trust proxy', 1);
}

app.use(
  session({
    name: 'sid',                      // 自訂 Cookie 名稱，避免預設 connect.sid 洩漏技術棧
    secret: SESSION_SECRET,           // 用於簽章 sid Cookie（必從環境變數讀取）
    resave: false,                    // Session 沒修改時不重複寫回 Store
    saveUninitialized: false,         // 未登入訪客不建立空 Session，節省空間
    // ⚠️ 正式環境務必替換成 Redis（connect-redis）或資料庫 Store！
    //    預設 MemoryStore 會記憶體外洩，也無法在多台伺服器間共享
    cookie: {
      httpOnly: true,                 // 禁止前端 JS 讀取 Cookie，防 XSS 偷竊
      secure: isProd,                 // 正式環境僅透過 HTTPS 傳輸
      sameSite: 'lax',                // 防範大多數跨站 CSRF 攻擊
      maxAge: 1000 * 60 * 60 * 24,    // 存活 1 天（毫秒）
    },
  })
);

// 登入範例（省略資料庫查詢與密碼雜湊驗證細節）
app.post('/api/auth/login', async (req, res, next) => {
  const user = { id: 'user_42', role: 'user' }; // 假設已驗證帳密正確

  // 安全關鍵：登入成功後「重新產生」Session ID，防範 Session Fixation 攻擊！
  req.session.regenerate((err) => {
    if (err) return next(err);

    req.session.userId = user.id;
    req.session.role = user.role;

    req.session.save((saveErr) => {
      if (saveErr) return next(saveErr);
      res.json({ message: '登入成功', user });
    });
  });
});

// 登出範例
app.post('/api/auth/logout', (req, res, next) => {
  req.session.destroy((err) => {
    if (err) return next(err);
    res.clearCookie('sid', {
      httpOnly: true,
      secure: isProd,
      sameSite: 'lax',
      path: '/',
    });
    res.json({ message: '已登出' });
  });
});
```

### Cookie 的關鍵安全屬性對照表

| 屬性 | 作用說明 | 建議設定 |
| :--- | :--- | :--- |
| **`HttpOnly`** | 阻止前端 JavaScript（`document.cookie`）讀取這個 Cookie | **必開 `true`**（大幅降低 XSS 偷竊風險） |
| **`Secure`** | 只允許在 `HTTPS` 加密連線時送出，避免明文網路遭竊聽 | **正式環境必開 `true`**（本機 `http://localhost` 開發時可暫設 `false`） |
| **`SameSite`** | 控制跨網站請求是否自動附帶 Cookie：`Strict`（完全不帶）、`Lax`（僅頂級安全 `GET` 導覽會帶）、`None`（跨站也會帶，且**必須**搭配 `Secure`） | 預設 **`Lax`**（平衡安全與外部連結體驗） |
| **`Max-Age` / `Expires`** | 指定過期時間；未設定則為關閉瀏覽器即失效的 Session Cookie | 依需求設定合理期限 |
| **`Path`** | 限制哪些路徑會帶上這個 Cookie | 一般為 `/`；Refresh Token Cookie 可縮小至 `/api/auth`（換發路由也必須在這個路徑底下，否則瀏覽器不會送出 Cookie） |

> **註**：`res.clearCookie()` 時，建議傳入與建立時相同的 `path`、`httpOnly`、`secure`、`sameSite` 屬性，以確保所有瀏覽器都能正確移除 Cookie。

### 正式環境：把 Session 改存到 Redis

安裝：

```bash
npm install redis connect-redis
```

先建立共用的 Redis 連線：

```javascript
// redis-client.js
import { createClient } from 'redis';

export const redisClient = createClient({
  url: process.env.REDIS_URL || 'redis://127.0.0.1:6379',
  disableOfflineQueue: true, // Redis 斷線時立刻回報錯誤，不讓請求排隊等待
});

// ⚠️ 一定要監聽 error 事件，否則 Redis 一斷線，整個 Node.js 行程就會直接結束
redisClient.on('error', (err) => console.error('Redis 連線錯誤：', err.message));

await redisClient.connect();
```

再到前面的 `session()` 設定加上 `store`，其他選項與登入、登出程式碼都不用改：

```javascript
import { RedisStore } from 'connect-redis';
import { redisClient } from './redis-client.js';

app.use(
  session({
    store: new RedisStore({ client: redisClient, prefix: 'sess:' }),
    // name、secret、resave、saveUninitialized、cookie 維持前面的設定
  })
);
```

改用 Redis 後，多個行程或多台伺服器會共用登入狀態，重啟 Node.js 也不會登出使用者；在任一台登出，其他台也會立刻失效。

> **Redis 斷線時會怎樣？** 帶有 Session Cookie 的請求會回 `500`，Redis 恢復後會自動重新連線。若沒有設定 `disableOfflineQueue: true`，這些請求預設會先卡住約 5 秒才失敗（`redis` 6.4.0 實測）。

## JWT

**JWT（讀作 "jot"，規範為 RFC 7519）** 是一種輕量、自包含（Self-contained）的憑證格式。登入成功後，伺服器直接把使用者的基本識別資訊打包並加上**數位簽章**交給客戶端；之後伺服器收到請求，**只要用金鑰驗證簽章是否正確且未過期即可，不需要每次都去查 Redis / Session 表！**

> **初學者最致命的誤解：JWT 預設「只有簽章，沒有加密」！**
>
> JWT 的 Header 和 Payload 只是經過 **Base64URL 編碼**（不是加密！），**任何拿到 Token 的人都能瞬間解碼看光裡面所有內容**。
> **簽章保證的是「內容沒有被竄改」，不是「內容被藏起來」**。
> 所以 **絕對禁止** 把密碼、身分證字號、信用卡號或機密欄位放進 JWT Payload！

### JWT 的三段式結構

一個 JWT 由三個 Base64URL 字串以小數點 `.` 串接而成：

```text
eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c2VyXzQyIiwicm9sZSI6InVzZXIiLCJpYXQiOjE3OTgyMTAxMjEsImV4cCI6MTc5ODIxMTAyMX0.wLdgd3JPTj6KcbkbSmbGdHkikM9nAnrPHD3oWvKK8b0
└────────────── Header ─────────────┘ └─────────────────────────────── Payload ───────────────────────────────┘ └───────────────── Signature ────────────────┘
```

1. **Header（標頭）**：說明簽章演算法與 Token 類型。
   ```json
   { "alg": "HS256", "typ": "JWT" }
   ```
2. **Payload（負載 / Claims 聲明）**：放非機密的識別資訊與標準欄位。
   ```json
   { "sub": "user_42", "role": "user", "iat": 1798210121, "exp": 1798211021 }
   ```
   常見標準 Claims：
   - `sub`（Subject）：使用者唯一識別碼（如 User ID）。
   - `iat`（Issued At）：簽發時間（Unix Timestamp 秒數）。
   - `exp`（Expiration Time）：**過期時間（強烈建議一定要設！）**。
   - `iss`（Issuer）：簽發者（例如你的服務名稱或網域）。
   - `aud`（Audience）：預期接收對象（例如哪個 API 服務）。
3. **Signature（簽章）**：防止內容被竄改的核心防線！
   以 `HS256` 為例：
   ```text
   Signature = HMAC-SHA256( Base64URL(Header) + "." + Base64URL(Payload), SERVER_SECRET )
   ```
   如果攻擊者試圖把 Payload 裡的 `"role": "user"` 偷偷改成 `"role": "admin"`，由於他沒有伺服器的 `SERVER_SECRET`，算不出對應的新簽章，伺服器一驗章就會立刻識破並拒絕！

### 對稱式（`HS256`）vs 非對稱式（`RS256` / `EdDSA`）

| 類型 | 演算法範例 | 金鑰數量 | 適用情境 |
| :--- | :--- | :--- | :--- |
| **對稱式** | `HS256` | **1 把共用密鑰**（簽發與驗證用同一把） | 單一後端服務自己簽發、自己驗證，簡單快速 |
| **非對稱式** | `RS256`、`ES256`、`EdDSA` | **一對金鑰**（私鑰簽發、公鑰驗證） | 微服務架構：只有 Auth 服務持有私鑰，其他服務拿公鑰即可驗章，安全隔離更佳 |

### Express 實戰：使用 `jsonwebtoken` 簽發與驗證

安裝（現代純 ESM / Web Crypto 專案也常選用零依賴、標準相容的 **`jose`** 套件，概念完全相同）：

```bash
npm install jsonwebtoken
```

```javascript
import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET;
// 以 HS256 / RFC 7518 §3.2 建議至少需 32 bytes（256 bits）熵值：
// - 若用 UTF-8 一般隨機字串：至少 32 bytes
// - 若用 crypto.randomBytes(32).toString('hex') 產生的十六進位金鑰：每 2 個字元才代表 1 byte，
//   32 個 hex 字元僅有 16 bytes（128 bits），不足以滿足 256 bits 要求，因此 hex 金鑰至少需 64 字元！
if (!JWT_SECRET || JWT_SECRET.length < 64) {
  throw new Error('缺少有效的 JWT_SECRET 環境變數（hex 隨機金鑰至少需 64 字元 / 32 bytes）');
}

// 簽發 Access Token（建議短效，例如 15 分鐘）
export function signAccessToken(user) {
  return jwt.sign(
    {
      sub: user.id,   // 只放非機密的必要資訊
      role: user.role,
    },
    JWT_SECRET,
    {
      algorithm: 'HS256',
      expiresIn: '15m',
      issuer: 'my-node-api',
      audience: 'my-web-app',
    }
  );
}

// 驗證 Access Token
export function verifyAccessToken(token) {
  return jwt.verify(token, JWT_SECRET, {
    algorithms: ['HS256'],   // ⚠️ 必寫白名單！防止 Algorithm Confusion 攻擊
    issuer: 'my-node-api',
    audience: 'my-web-app',
  });
}
```

客戶端呼叫受保護 API 時，通常會在 HTTP Header 帶上 **Bearer Token**：

```http
GET /api/profile HTTP/1.1
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

> **驗證錯誤細節**：`jwt.verify()` 在失敗時會拋出例外，常見的有 `TokenExpiredError`（已過期，前端可據此啟動 Refresh 流程）與 `JsonWebTokenError`（格式錯誤、簽章不符或演算法不允許）。

> **必防的 2 種經典 JWT 演算法攻擊（為何 `algorithms` 白名單絕對不能省？）**
> 1. **`alg: "none"` 無簽章攻擊**：攻擊者改寫 Header 為 `"alg": "none"` 並移除簽章段落；若伺服器未強制驗證演算法白名單，可能直接跳過驗章並信任偽造的 Payload。
> 2. **非對稱轉對稱混淆（`RS256 → HS256`）**：伺服器原本用**私鑰簽發、公鑰驗章**，攻擊者把 Header 改寫為 `HS256`，再拿人人都看得到的**公鑰**當成 HMAC 對稱密鑰偽造簽章；若伺服器未鎖定演算法，就會誤用公鑰驗章而放行。
>
> 因此呼叫 `jwt.verify()` 時，**必須**明確指定 `algorithms: ['HS256']`（或專案實際採用的單一演算法）白名單！

### JWT 最大難題：如何登出 / 提前撤銷 Token？與 Refresh Token 概念

因為 JWT 是無狀態的，只要簽發出去、在 `exp` 到期之前，伺服器**預設沒辦法把它「作廢」**！萬一使用者按下登出、修改密碼、帳號被停權，或 Token 不幸外洩，如果這個 JWT 有效期限設成 30 天，那整整 30 天它都能繼續使用！

業界標準解法是 **雙令牌機制（Short-lived Access Token + Refresh Token）**：

- **Access Token**：效期**非常短**（例如 **10–15 分鐘**），用於平常呼叫 API。就算真的外洩，影響時間窗口也非常有限。
- **Refresh Token**：效期較長（例如 **7–30 天**），**唯一用途是拿來換發新的 Access Token**。它通常是一組高強度隨機字串（或 JWT），**雜湊後存進資料庫 / Redis**，並透過 **`HttpOnly` + `Secure` + `SameSite`** Cookie 送給瀏覽器。

> **為什麼 Refresh Token 存入資料庫時可以用快速的 SHA-256 雜湊？**
> 因為高強度隨機 Refresh Token（如 `crypto.randomBytes(32)`）擁有 256 bits 的隨機熵，不可能被字典檔暴力破解；這和人類容易設定短弱密碼完全不同。**記住原則：人類密碼用 `argon2`/`bcrypt`/`scrypt`，高隨機 Token 才用 `SHA-256`！**

```mermaid
sequenceDiagram
    participant C as 前端 App
    participant A as Auth API
    participant DB as 資料庫 / Redis

    C->>A: 1. POST /api/auth/login (帳密)
    A->>DB: 2. 存入 Refresh Token 雜湊 (RT1)
    A-->>C: 3. 回傳 Access Token (15m) + Set-Cookie: RT1 (HttpOnly)
    C->>A: 4. 攜帶 Authorization: Bearer AT1 呼叫 API
    Note over C,A: 15 分鐘後，AT1 過期回傳 401
    C->>A: 5. POST /api/auth/refresh (自動帶上 Cookie: RT1)
    A->>DB: 6. 用單一 UPDATE 查驗 RT1 雜湊，同時換成 RT2 雜湊 (Refresh Token Rotation 輪替)
    A-->>C: 7. 回傳新 AT2 (15m) + Set-Cookie: RT2 (HttpOnly)
    Note over A,DB: 登出或改密碼時，直接刪除資料庫中的 Refresh Token
```

**進階安全加分：Refresh Token Rotation（輪替）與重放偵測**
每次使用 `RT1` 換發新 Token 時，立刻作廢 `RT1` 並發給新的 `RT2`。如果未來突然有人又拿已經作廢的 `RT1` 來換發，代表 `RT1` 可能已被駭客竊取！系統就能立刻把該使用者（或該登入裝置 Token Family）的所有 Refresh Token 全部撤銷，要求重新登入。

### Express 實戰：Refresh Token 輪替（PostgreSQL）

每個登入裝置只存一筆資料，換發時直接把舊雜湊換成新雜湊：

```sql
CREATE TABLE auth_sessions (
  id          TEXT PRIMARY KEY,        -- 每次登入產生一個，代表一個登入裝置
  user_id     TEXT NOT NULL,
  token_hash  TEXT NOT NULL,           -- 只存雜湊，不存 Refresh Token 原文
  expires_at  TIMESTAMPTZ NOT NULL
);
```

```bash
npm install express cookie-parser pg jsonwebtoken
```

```javascript
// refresh-token.js
import crypto from 'node:crypto';
import express from 'express';
import cookieParser from 'cookie-parser';
import { pool } from './db.js';               // 共用的 PostgreSQL 連線池
import { signAccessToken } from './auth.js';  // 前面簽發 Access Token 的函式

const REFRESH_TTL = 1000 * 60 * 60 * 24 * 7; // 7 天（毫秒）
const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/api/auth', // 只有 /api/auth 底下的路由會收到這個 Cookie
};

const newToken = () => crypto.randomBytes(32).toString('base64url');
const sha256 = (text) => crypto.createHash('sha256').update(text).digest('hex');

// Cookie 內容是「登入編號.隨機字串」
function parseCookie(req) {
  const [id = '', token = ''] = String(req.cookies.refreshToken ?? '').split('.');
  return { id, token };
}

function sendTokens(res, user, id, token) {
  res.cookie('refreshToken', `${id}.${token}`, { ...cookieOptions, maxAge: REFRESH_TTL });
  res.json({ accessToken: signAccessToken(user) });
}

export const app = express();
app.use(express.json());
app.use(cookieParser());

app.post('/api/auth/login', async (req, res) => {
  const user = { id: 'user_42', role: 'user' }; // 假設已驗證帳密正確
  const id = crypto.randomUUID();
  const token = newToken();

  await pool.query(
    'INSERT INTO auth_sessions (id, user_id, token_hash, expires_at) VALUES ($1, $2, $3, $4)',
    [id, user.id, sha256(token), new Date(Date.now() + REFRESH_TTL)]
  );
  sendTokens(res, user, id, token);
});

app.post('/api/auth/refresh', async (req, res) => {
  const { id, token } = parseCookie(req);
  const nextToken = newToken();

  // 安全關鍵：「檢查舊 Token」和「換成新 Token」必須在同一個 UPDATE 完成
  const { rows } = await pool.query(
    `UPDATE auth_sessions
        SET token_hash = $3, expires_at = $4
      WHERE id = $1 AND token_hash = $2 AND expires_at > now()
      RETURNING user_id`,
    [id, sha256(token), sha256(nextToken), new Date(Date.now() + REFRESH_TTL)]
  );

  if (rows.length === 0) {
    // 已過期，或舊 Token 被重複使用（可能遭竊）：刪除這次登入，新舊 Token 一起失效
    await pool.query('DELETE FROM auth_sessions WHERE id = $1', [id]);
    res.clearCookie('refreshToken', cookieOptions);
    return res.status(401).json({ error: '登入已失效，請重新登入' });
  }

  // 實務上請在這裡重新查詢使用者，取得最新角色並確認帳號未停用
  const user = { id: rows[0].user_id, role: 'user' };
  sendTokens(res, user, id, nextToken);
});

app.post('/api/auth/logout', async (req, res) => {
  const { id } = parseCookie(req);
  await pool.query('DELETE FROM auth_sessions WHERE id = $1', [id]);
  res.clearCookie('refreshToken', cookieOptions);
  res.json({ message: '已登出' });
});

// 修改密碼後呼叫：登出該使用者的所有裝置
export function revokeAllSessions(userId) {
  return pool.query('DELETE FROM auth_sessions WHERE user_id = $1', [userId]);
}
```

> **⚠️ 不要拆成「先 `SELECT` 檢查，再 `UPDATE` 撤銷」**：兩個請求若同時送達，可能都通過檢查。實測把同一個 Refresh Token 同時送出 5 次，拆開的寫法在 100 輪中有 99 輪是 5 次全部成功，重放偵測等於失效；改用單一 `UPDATE` 則每輪都只有 1 次成功。

> **前端同一時間只能有一個換發請求**：若兩個 API 同時收到 `401` 而各自換發，第二個請求會被當成重放，使用者就會被登出。同一頁面可讓所有請求共用同一個換發中的 `Promise`；多個分頁則可用瀏覽器的 Web Locks API（`navigator.locks`）輪流換發。

> **撤銷後，已發出的 Access Token 仍能使用到過期為止**，這也是效期要設得很短的原因。

## Session 與 JWT 比較

| 比較面向 | Session + Cookie | JWT（Access + Refresh） |
| :--- | :--- | :--- |
| **狀態存放位置** | 伺服器端（Redis / 資料庫） | Access Token 在客戶端（無狀態）；Refresh Token 存伺服器端 |
| **伺服器查詢成本** | 每次請求須查一次 Store | 驗證 Access Token 只需 CPU 驗章，不查 Store |
| **登出與即時撤銷** | **極容易**（刪掉 Store 那一筆立刻失效） | 單用 JWT 很難；搭配短效期 + Refresh Token 或黑名單才能控制 |
| **多伺服器 / 微服務擴展** | 需共用集中式 Store（如 Redis） | 非對稱式簽章下，各服務拿公鑰即可獨立驗證 |
| **跨網域 / 原生 App 支援** | Cookie 主要針對瀏覽器同站設計 | `Authorization: Bearer` 非常適合 Mobile App、CLI 與第三方 API |
| **CSRF 風險** | **有**（因瀏覽器自動帶 Cookie，須防禦） | 放在 `Authorization` Header 時**較無**；若 JWT 放進 Cookie 則**同樣有** |
| **建議選型** | 傳統網頁、同網域全端網站、需要即時踢人/控管同時登入數 | SPA + 獨立 API、Mobile App、微服務、第三方開放 API |

> **JWT 該放哪裡？（Token 儲存位置速查）**
>
> | 儲存位置 | XSS 偷取風險 | CSRF 風險 | 評價 |
> | :--- | :---: | :---: | :--- |
> | `localStorage` / `sessionStorage` | **高**（一行 JS 就全偷光） | 低 | **不建議**存長期或高權限 Token |
> | 普通（無 `HttpOnly`）Cookie | **高** | 有 | **不建議** |
> | **`HttpOnly` + `Secure` + `SameSite` Cookie** | **低**（JS 讀不到） | 可透過 SameSite + CSRF 防護解決 | **推薦**（適合 Session ID 與 Refresh Token） |
> | 前端記憶體變數（Memory） | 中（刷新頁面消失） | 低 | 適合搭配 `HttpOnly` Refresh Token 暫存短效 Access Token |
