# 驗證與資安練習

先自己動手寫完、執行過，再切到「參考解答」核對。

## 零依賴實戰示範：親手驗證 `scrypt` 雜湊與 JWT 簽章結構

不需要安裝任何第三方套件，只要建立 `ch7_demo.mjs`，用 **`node ch7_demo.mjs`** 即可在 Node.js 24 中親眼驗證密碼加鹽雜湊、`timingSafeEqual` 與 JWT 竄改偵測：

```javascript
// ch7_demo.mjs（純教學示範；正式專案 JWT 請用 jsonwebtoken 或 jose，密碼優先用 argon2）
import {
  scrypt,
  randomBytes,
  timingSafeEqual,
  createHmac,
} from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);
const SALT_LEN = 16;
const KEY_LEN = 64;

// ⚠️ 教學簡化採用 Node.js 預設 scrypt 參數（N = 16384, r = 8, p = 1）；
//    正式環境應改用符合 OWASP 建議的參數（與 argon2 段落的原則一致）：
//    { N: 131072, r: 8, p: 1, maxmem: 256 * 1024 * 1024 }
async function hashPassword(password) {
  const salt = randomBytes(SALT_LEN);
  const derivedKey = await scryptAsync(password, salt, KEY_LEN);
  return `${salt.toString('hex')}:${derivedKey.toString('hex')}`;
}

async function verifyPassword(password, storedHash) {
  const [saltHex, keyHex] = storedHash.split(':');
  if (!saltHex || !keyHex) return false;

  const salt = Buffer.from(saltHex, 'hex');
  const keyBuffer = Buffer.from(keyHex, 'hex');
  // 嚴格檢查原始 hex 長度與解碼後 byte 長度，避免局部壞 hex（例如 'abzz'）被靜默截斷
  if (
    saltHex.length !== SALT_LEN * 2 ||
    salt.length !== SALT_LEN ||
    keyHex.length !== KEY_LEN * 2 ||
    keyBuffer.length !== KEY_LEN
  ) {
    return false;
  }

  const derivedKey = await scryptAsync(password, salt, KEY_LEN);
  return timingSafeEqual(keyBuffer, derivedKey);
}

// 1. 驗證相同密碼每次都會產生不同雜湊
console.log('=== Demo 1: scrypt 加鹽雜湊 ===');
const h1 = await hashPassword('MyP@ssw0rd!');
const h2 = await hashPassword('MyP@ssw0rd!');
console.log('兩次雜湊相同？', h1 === h2);
console.log('驗證正確密碼：', await verifyPassword('MyP@ssw0rd!', h1));
console.log('驗證錯誤密碼：', await verifyPassword('WrongPass!', h1));
console.log('驗證損毀格式：', await verifyPassword('x', 'abc:zz'));

// 2. 拆解 JWT 結構與竄改偵測
console.log('\n=== Demo 2: JWT 簽章與竄改偵測 ===');
const b64u = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
const secret = 'demo-only-secret-change-in-production-min-32-chars';
const now = Math.floor(Date.now() / 1000);

const headerB64 = b64u({ alg: 'HS256', typ: 'JWT' });
const payload = { sub: 'user_42', role: 'user', iat: now, exp: now + 900 };
const payloadB64 = b64u(payload);
const sig = createHmac('sha256', secret)
  .update(`${headerB64}.${payloadB64}`)
  .digest('base64url');

const token = `${headerB64}.${payloadB64}.${sig}`;
const [h, p, s] = token.split('.');

const verifySig = (hdr, pld, sigB64) => {
  const expected = createHmac('sha256', secret).update(`${hdr}.${pld}`).digest();
  const actual = Buffer.from(sigB64, 'base64url');
  return expected.length === actual.length && timingSafeEqual(expected, actual);
};

console.log('解碼 Payload：', JSON.parse(Buffer.from(p, 'base64url').toString('utf8')));
console.log('原始 Token 驗章：', verifySig(h, p, s));

// 攻擊者竄改 role 為 admin，但沒有 secret 只能保留原簽章
const tamperedP = b64u({ ...payload, role: 'admin' });
console.log('竄改 Payload 後驗章：', verifySig(h, tamperedP, s));
```

實測重點輸出（Node.js `v24.15.0`）：

```text
兩次雜湊相同？ false
驗證正確密碼： true
驗證錯誤密碼： false
驗證損毀格式： false

解碼 Payload： { sub: 'user_42', role: 'user', iat: ..., exp: ... }
原始 Token 驗章： true
竄改 Payload 後驗章： false
```

## 實作 `node:crypto` 隨機金鑰與加鹽雜湊長度驗證

### 題目

請撰寫一支零依賴腳本 `key_gen.mjs`：
1. 產生一把 32 bytes（256 bits）的隨機金鑰（hex 格式），印出金鑰與其字串長度。
2. 產生一筆 16 bytes 的隨機 Salt，並印出 `scrypt` 雜湊後的 `saltHex` 長度與 `keyHex` 長度。

### 參考解答

```javascript
import { randomBytes, scrypt } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);

const secretKey = randomBytes(32).toString('hex');
console.log('32-byte 金鑰 hex 長度：', secretKey.length); // 64

const salt = randomBytes(16);
const derivedKey = await scryptAsync('test-password', salt, 64);
console.log('saltHex 長度：', salt.toString('hex').length);       // 32
console.log('keyHex 長度：', derivedKey.toString('hex').length);  // 128
```

（記住：每 1 byte 轉成十六進位 `hex` 會變成 2 個字元！）

## Code Review 抓漏洞（找出 JWT 程式中的 4 個問題）

### 題目

同事提交了一段登入與驗證程式，請找出其中**至少 4 個嚴重資安漏洞**並說明怎麼修：

```javascript
const SECRET = process.env.JWT_SECRET || '123456';

function login(user) {
  return jwt.sign(
    { id: user.id, email: user.email, password: user.password, role: user.role },
    SECRET
  );
}

function auth(req, res, next) {
  const token = req.headers.authorization;
  req.user = jwt.verify(token, SECRET);
  next();
}
```

### 參考解答

這段程式藏了超過 4 個嚴重問題：
1. **寫死弱金鑰 fallback（`|| '123456'`）**：若環境變數漏設，攻擊者可用 `'123456'` 偽造任何管理員 JWT。**修法**：啟動時 Fail-Fast 檢查，缺少或過短直接報錯終止。
2. **Payload 放進了 `password`**：JWT 的 Payload 只是 Base64URL 編碼，**沒有加密**，任何人都能直接解開看到密碼。**修法**：只放非機密的必要欄位（如 `sub`、`role`）。
3. **沒有設定過期時間 `expiresIn`**：Token 永遠不會過期，一旦外洩永久有效。**修法**：設定短效 `expiresIn`（如 `'15m'`），搭配 Refresh Token 機制。
4. **`jwt.verify()` 沒限定 `algorithms` 白名單、也沒有 `try...catch`**：未限制演算法易受 Algorithm Confusion 攻擊；缺少 `try...catch` 會讓無效 Token 直接觸發 `500` 錯誤而非 `401`。
5. **（加分）沒處理 `Bearer ` 前綴**：標準 `Authorization` Header 格式為 `Bearer <token>`，需先檢查前綴並擷取後方的 Token；缺少時應立即回傳 `401`。

## 區分 `401`、`403` 與撰寫授權 Middleware

### 題目

假設我們有三個路由：
- `GET /api/posts`：公開，任何人皆可瀏覽。
- `POST /api/posts`：需登入，角色為 `user` 或 `admin` 皆可新增。
- `DELETE /api/posts/:id`：需登入，只有「文章作者本人」或 `admin` 可以刪除。

請問下列情境分別應該回傳哪個 HTTP 狀態碼？
1. 未帶 Token 呼叫 `POST /api/posts`
2. 帶了已過期的 Token 呼叫 `POST /api/posts`
3. 以 `user`（ID `user_10`）身分呼叫 `DELETE /api/posts/5`（該文章作者是 `user_99`）
4. 以 `user`（ID `user_10`）身分呼叫 `GET /api/admin/metrics`（僅限 `admin`）
5. 以 `admin` 身分呼叫 `DELETE /api/posts/99999`（文章不存在）

### 參考解答

1. **`401 Unauthorized`**：尚未提供憑證（身分驗證失敗）。
2. **`401 Unauthorized`**：憑證已過期、無效（身分驗證失敗）。
3. **`403 Forbidden`**：已登入，但不是作者本人也不是管理員（資源擁有權授權失敗，防 IDOR）。
4. **`403 Forbidden`**：已登入，但角色不符合管理員要求（RBAC 授權失敗）。
5. **`404 Not Found`**：已通過驗證與角色身分，但該資源不存在。

## 資安防禦配對題

### 題目

請為以下 5 種真實攻擊情境，選出**最核心**的防禦手段：

- **情境 A**：惡意網站誘騙已登入的使用者點擊連結，在背後偷偷對你的網站送出 `POST /api/email/change` 請求。
- **情境 B**：駭客在部落格留言板輸入 `<script>alert('hacked')</script>`，每個讀者點開文章都會執行該腳本。
- **情境 C**：機器人對 `/api/auth/login` 每秒發送 50 次不同密碼嘗試登入某帳號。
- **情境 D**：你寫完專案準備推上 GitHub，發現 `config.js` 裡面直接寫著正式環境資料庫密碼。
- **情境 E**：使用者 A 把網址列上的 `/api/invoices/1001` 改成 `/api/invoices/1002`，竟然看到了使用者 B 的發票。

### 參考解答

- **情境 A（CSRF）**：Cookie 加上 `SameSite=Lax`/`Strict`、檢查 `Origin` / `Sec-Fetch-Site`、必要時搭配 Anti-CSRF Token。
- **情境 B（Stored XSS）**：輸出跳脫（Output Encoding）、輸入驗證與 HTML 淨化（`DOMPurify` / `sanitize-html`）、`helmet` 設定 CSP、Cookie 加 `HttpOnly`。
- **情境 C（暴力破解）**：對登入端點加上嚴格的 **Rate Limiting**（如 `express-rate-limit`），搭配帳號維度限流與強密碼政策。
- **情境 D（敏感金鑰外洩）**：移除寫死密碼，改用 `.env`（加入 `.gitignore`）或雲端 Secrets Manager 注入；若已推上 Git，**必須立刻更換（Rotate）該資料庫密碼**！
- **情境 E（IDOR / BOLA）**：在後端查詢與操作資料時，強制執行**資源擁有權檢查**（`invoice.ownerId === req.user.id` 或 `req.user.role === 'admin'`），不符回傳 `403`。
