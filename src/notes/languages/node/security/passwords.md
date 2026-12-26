# 密碼雜湊與加鹽

> 範例以 ES Modules 撰寫，並以 Node.js v24.15.0 實測；CommonJS 專案請把範例存成 `.mjs` 執行。
>
> **資安底線**：密碼學演算法與 Token 驗證很容易寫出隱蔽漏洞。教學示範可以手動拆解原理，正式上線請務必使用經過長期審計的成熟套件，不要自己發明加密演算法。

## 後端資安的多層防線

想像你在經營一棟商業大樓：

- **密碼安全（雜湊與加鹽）**：就像保全不會把所有住戶的備份鑰匙攤在櫃檯上，而是只保留無法反推出原鑰匙形狀的「驗真模具」。
- **身分驗證（Authentication）**：門口的警衛確認「**你是誰？**」（查驗身分證或發行門禁卡）。
- **權限控制（Authorization）**：刷卡進電梯後決定「**你能去幾樓？**」（一般訪客只能去大廳與會議室，管理員才能進機房）。
- **Web 安全防護（CORS / Rate Limit / CSRF / XSS）**：防範有人瘋狂亂猜密碼、偷抄你的門禁卡、或冒充你本人去簽署文件。
- **環境變數管理（`.env`）**：大樓保險箱的總密碼絕不會寫在公開張貼的施工設計圖（Git 原始碼）上。

在一個真實的 Node.js API 伺服器中，一個請求會依序通過以下防線：

```mermaid
flowchart LR
    REQ["外部 HTTP 請求"] --> ENV["安全標頭與來源檢查 (helmet / CORS)"]
    ENV --> RL["Rate Limiting (限流防暴力破解)"]
    RL --> AUTHN["身分驗證 Authentication (你是誰 -> 401)"]
    AUTHN --> AUTHZ["權限控制 Authorization (你能做什麼 -> 403)"]
    AUTHZ --> LOGIC["業務邏輯 (密碼雜湊 / 資料驗證)"]
    LOGIC --> DB["資料庫 (機密金鑰由 .env 注入)"]
```

## 不能明文或加密存密碼

如果某天你的資料庫不幸外洩（SQL Injection、備份檔外流、雲端權限設錯），明文儲存密碼會讓所有使用者的帳號瞬間淪陷——更糟的是，許多人會在多個網站重複使用同一組密碼，災情會擴散到其他服務。

在動手寫程式之前，先釐清三個初學者最常搞混的詞：

| 概念 | 能否還原？ | 需要金鑰？ | 常見範例 | 能否用來存密碼？ |
| :--- | :---: | :---: | :--- | :---: |
| **編碼（Encoding）** | 可（人人都能解） | 否 | Base64、URL Encoding | **絕對不行**（只是換個寫法） |
| **加密（Encryption）** | 可（有金鑰就能解） | 是 | AES、RSA | **不適合**（伺服器必須知道金鑰，金鑰外洩就全部解開） |
| **雜湊（Hashing）** | **不可逆（單向）** | 否 | `argon2`、`bcrypt`、`scrypt`、`SHA-256` | **必須使用「慢速、加鹽」的安全雜湊演算法** |

> **一句話記住**：伺服器不需要「知道你的密碼原本長什麼樣子」，只需要「確認你這次輸入的密碼，算出來的結果跟當初存的一不一樣」。

## 為什麼不能用 SHA-256

初學者常以為：「那我用 Node.js 內建的 `crypto.createHash('sha256')` 把密碼雜湊一下總安全了吧？」

**答案是：非常不安全！** 原因有兩個：

1. **算得太快了！**
   `MD5`、`SHA-1`、`SHA-256` 的設計目標是「**極速驗證檔案完整性**」。現代一張消費級顯示卡（GPU）每秒可以算出**數十億次** `SHA-256`！如果資料庫外洩，攻擊者可以在家裡用字典檔與暴力破解迅速撞出所有常見與中短長度密碼。
2. **相同的密碼會算出完全相同的雜湊值！**
   如果沒有「加鹽」，小明和小華都設了 `123456`，資料庫裡兩筆雜湊值會一模一樣。攻擊者只需要事先算好一張「常見密碼 → 雜湊值」對照表（稱為 **彩虹表 Rainbow Table**），就能瞬間反查大批帳號。

## 加鹽與慢速雜湊

為了解決上述兩個問題，現代密碼儲存必須同時做到：

1. **加鹽（Salting）**：每次使用者註冊或改密碼時，產生一段**隨機、唯一、密碼學安全**的字串（Salt，例如 16 bytes），把它和密碼混在一起再雜湊。
   - **效果**：即使小明和小華都用 `123456`，因為兩人的 Salt 不同，最終存進資料庫的雜湊值**完全不同**，彩虹表直接失效！
   - **Salt 需要保密嗎？**：**不需要**！Salt 的目的不是保密，而是保證「每個密碼的運算起點唯一」。實務上 Salt 會直接跟雜湊值一起存在資料庫同一欄裡。
2. **慢速與記憶體困難（Slow & Memory-Hard）**：刻意把每一次雜湊調整到耗時約 **100–300 毫秒**（且最好消耗一定量記憶體）。
   - 對**正常登入的使用者**來說：多等 0.2 秒幾乎無感。
   - 對**暴力破解的攻擊者**來說：每秒從「數十億次」驟降到「幾十次」，破解成本暴增數千萬倍！

```text
註冊時：
  密碼 "MyP@ss!" + 隨機 Salt A ──▶ [慢速雜湊函數] ──▶ 存入資料庫：參數 + Salt A + 雜湊值 A
  密碼 "MyP@ss!" + 隨機 Salt B ──▶ [慢速雜湊函數] ──▶ 存入資料庫：參數 + Salt B + 雜湊值 B
  （相同密碼，因為 Salt 不同，資料庫存的字串完全不一樣！）

登入驗證時：
  使用者輸入密碼 + 從資料庫讀出的 Salt A ──▶ [同參數慢速雜湊] ──▶ 與雜湊值 A 常數時間比對
  結果一致 ──▶ 登入成功！
```

> **進階小補充：什麼是 Pepper（胡椒）？**
> Salt 存在資料庫裡、每個使用者不同；**Pepper** 則是全系統共用的一把額外秘密金鑰，**只放在環境變數或 Secrets Manager（絕不存資料庫）**，常搭配 HMAC 混入密碼雜湊流程。就算單獨「資料庫」外洩，沒有拿到伺服器的 Pepper，攻擊者也難以離線破解。但若 Pepper 不慎遺失，所有密碼將無法驗證，因此務必妥善備份與管理。

## bcrypt

`bcrypt` 是長年廣受支援的經典密碼雜湊套件，會**自動產生隨機 Salt**，並將版本、成本參數、Salt 與雜湊結果打包成單一字串。

安裝：

```bash
npm install bcrypt
```

> **npm 12 的安裝警告**：npm 12 預設會擋下套件的安裝腳本，安裝 `bcrypt` 或 `argon2` 時會看到 `install scripts blocked` 警告。**這不代表安裝失敗**：這兩個套件都附有常見平台的預先編譯檔，通常可以直接使用。若執行時出現找不到原生模組的錯誤，再依序執行 `npm install-scripts approve bcrypt` 與 `npm rebuild bcrypt`（`argon2` 同理）。

範例程式碼（ESM）：

```javascript
import bcrypt from 'bcrypt';

// Cost Factor（Work Factor / Salt Rounds）
// OWASP 建議最低 10；現代伺服器常設 12（每 +1 運算時間約加倍）
const SALT_ROUNDS = 12;

export async function hashPassword(plainPassword) {
  // ⚠️ 一定要用非同步的 hash()，絕對不要在請求處理中用 hashSync()！
  return bcrypt.hash(plainPassword, SALT_ROUNDS);
}

export async function verifyPassword(plainPassword, storedHash) {
  // compare() 會自動從 storedHash 解析出原本的 cost 與 salt 進行安全比對
  return bcrypt.compare(plainPassword, storedHash);
}
```

### 看懂 `bcrypt` 產生的 60 字元字串結構

```text
$2b$12$R9h/cIPz0gi.URNNX3kh2OPST9/PgBkqquzi.Ss7KIUgO2t0jWMUW
─┬─ ─┬ ──────────┬─────────── ──────────────┬───────────────
 │   │           │                          └─ 31 字元：雜湊結果
 │   │           └─ 22 字元：隨機產生的 Salt
 │   └─ Cost Factor = 12（代表 2^12 = 4,096 輪運算）
 └─ 演算法識別碼（$2b$ 為現代標準版本）
```

> **使用 `bcrypt` 必知的 2 個重要限制**：
> 1. **72 bytes 長度上限（極易踩雷！）**：`bcrypt` 只會讀取密碼的前 **72 bytes**，超過的部分會被**靜默截斷**！對於純英數字是 72 個字元，但 UTF-8 中文每個字占 3 bytes，**只要 24 個中文字就達上限**。如果你允許超長密碼（Passphrase），應改用 `argon2` 或在送入 `bcrypt` 前先妥善處理長度限制。
> 2. **切勿使用 `hashSync` / `compareSync`**：慢速雜湊會耗時數百毫秒，同步版本會直接**卡死 Node.js 的 Event Loop**，導致整台伺服器在登入高峰時全部停擺（回顧[事件迴圈](#/languages/node/async/event-loop)）。非同步版本會交給背景執行緒執行，不阻塞主執行緒。

## argon2

**Argon2** 是密碼雜湊競賽（PHC）冠軍，其中 **`argon2id`** 結合了對抗 GPU/ASIC 硬體破解（記憶體困難）與側通道攻擊（Side-channel）的優點，是 **OWASP 目前最推薦新專案採用的首選演算法**。

安裝：

```bash
npm install argon2
```

範例程式碼（ESM）：

```javascript
import argon2 from 'argon2';

export async function hashPassword(plainPassword) {
  return argon2.hash(plainPassword, {
    type: argon2.argon2id, // 首選變體
    memoryCost: 65536,     // 消耗記憶體（單位 KiB）：65536 = 64 MiB（OWASP 最低建議 19 MiB）
    timeCost: 3,           // 運算迭代次數（OWASP 最低建議 2 次）
    parallelism: 1,        // 平行通道數（依伺服器 CPU 與併發量壓測調整）
  });
}

export async function verifyPassword(plainPassword, storedHash) {
  // argon2.verify 會自動從 PHC 字串讀出 m / t / p 與 salt
  return argon2.verify(storedHash, plainPassword);
}
```

### 看懂 `argon2` 的 PHC 輸出格式

```text
$argon2id$v=19$m=65536,t=3,p=1$<Base64 Salt>$<Base64 Hash>
```

這個標準字串一樣把「演算法、版本、所有參數、隨機 Salt、雜湊值」全部打包在一起，未來就算你要調高 `memoryCost` 或 `timeCost`，舊使用者的密碼依然能正確驗證！

> **Node.js 24 內建補充（零第三方依賴選項）**：
> - **`node:crypto` 的 `scrypt`**：Node.js 內建且成熟穩定的記憶體困難 KDF，不需安裝任何原生 C++ 套件就能安全雜湊密碼（見[驗證與資安練習](#/languages/node/security/exercises)中可直接執行的零依賴範例）。
>   - **參數提醒**：Node.js `scrypt` 預設 `cost (N) = 16384, blockSize (r) = 8, parallelization (p) = 1`。若要提高到 OWASP 建議的最低值（`N = 131072`, `r = 8`, `p = 1`），因為需要 128 MiB 記憶體，超過 Node.js 預設的 `maxmem` 上限（32 MiB），必須額外傳入 `maxmem: 256 * 1024 * 1024`。
> - **`node:crypto` 的 `argon2`**：Node.js 自 v24.7.0 起也內建低階 `crypto.argon2()` / `argon2Sync()` API，但它只提供原始雜湊計算，需要自己產生 Salt 並組裝 PHC 字串。實務開發仍建議優先使用 `argon2` npm 套件。

## 演算法比較

| 演算法 | 推薦度 | 抗 GPU / ASIC（記憶體困難） | OWASP 最低建議參數 | 特色與注意事項 |
| :--- | :---: | :---: | :--- | :--- |
| **`argon2id`** | **首選** | 極強（可調記憶體） | `memory >= 19 MiB`、`iterations >= 2`、`parallelism = 1` | 現代新專案標準，無 72-byte 截斷問題 |
| **`scrypt`** | 良好替代 | 強（可調記憶體） | `N = 2^17 (131072)`、`r = 8`、`p = 1` | Node.js `node:crypto` 原生內建，免裝第三方套件 |
| **`bcrypt`** | 舊系統可續用 | 弱（僅約 4 KB 固定記憶體） | `cost >= 10`（實務常見 `12`） | 生態極成熟，但有 **72 bytes 截斷上限** |
| **`MD5` / `SHA-256`** | **禁止用於密碼** | 無 | 不適用 | 運算太快，極易被 GPU 暴力破解 |

> **如何設定自己伺服器的參數？**
> OWASP 給的是**最低底線**。建議在你的正式伺服器規格上實測：讓單次雜湊耗時落在 **100–300 毫秒** 左右，並在安全性、登入延遲與同時登入流量（記憶體上限）之間取得平衡。

## 3 個資安細節

1. **防範時序攻擊（Timing Attack）**：
   如果用一般的 `===` 比較兩個字串，只要第一個字元不一樣就會立刻回傳 `false`，比較越久代表前面猜對越多字元。攻擊者理論上能透過測量回應時間差逐字猜出秘密。
   - 使用 `bcrypt.compare()` 與 `argon2.verify()` 時，內部已經安全處理。
   - 若自己用 `scrypt` 或比對 HMAC 簽章，**必須**使用 Node.js 內建的 **`crypto.timingSafeEqual(bufA, bufB)`**（且要先檢查兩者長度相同，否則會拋出 `RangeError`）。
2. **避免洩漏帳號是否存在（Account Enumeration）**：
   登入失敗時，**不要**回傳「此 Email 尚未註冊」或「密碼錯誤」兩種不同訊息，一律統一回傳 **HTTP `401`** 與「帳號或密碼錯誤」。
3. **漸進式升級雜湊參數**：
   假設舊系統原本用 `bcrypt`（cost 10），現在想升級成 `argon2id`（或拉高 cost）：**不需要強迫所有使用者重設密碼！** 只要在使用者下次成功登入時，驗證通過舊雜湊，立刻用新演算法重算明文密碼並寫回資料庫即可無痛遷移。
