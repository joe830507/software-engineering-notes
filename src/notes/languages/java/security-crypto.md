# 密碼學與密碼儲存

> 原生序列化的資安風險與白名單過濾見[反射、註解與序列化](#/languages/java/advanced/reflection-serialization)。

## 現代密碼學

整理自《Java 經典範例 IN A NUTSHELL》的密碼學章節，並升級為現代安全演算法（**捨棄 MD5 / SHA-1 / DES / ECB 模式**）：
- **雜湊摘要**：`SHA-256` / `SHA-3`（搭配 Java 17 `HexFormat` 轉十六進位）。
- **金鑰衍生（Java 25 正式，JEP 510）**：標準 `KDF` API（`HKDF-SHA256`）。
- **對稱認證加密（AEAD）**：`AES/GCM/NoPadding`（256-bit 金鑰 + 隨機 12-byte IV + 128-bit 認證標籤，同時保證機密性與完整性）。
- **現代數位簽章**：`Ed25519`（比傳統 RSA 短、快且安全）。

```java
// 1. Java 25 HKDF 金鑰衍生（JEP 510）
KDF hkdf = KDF.getInstance("HKDF-SHA256");
var kdfParams = HKDFParameterSpec.ofExtract()
        .addIKM("master-secret".getBytes(StandardCharsets.UTF_8))
        .addSalt("app-salt".getBytes(StandardCharsets.UTF_8))
        .thenExpand("aes-key".getBytes(StandardCharsets.UTF_8), 32);
SecretKey aesKey = hkdf.deriveKey("AES", kdfParams);

// 2. AES-256-GCM 認證加解密
byte[] iv = new byte[12];
new SecureRandom().nextBytes(iv);
Cipher enc = Cipher.getInstance("AES/GCM/NoPadding");
enc.init(Cipher.ENCRYPT_MODE, aesKey, new GCMParameterSpec(128, iv));
byte[] cipherText = enc.doFinal("SecretPayload".getBytes(StandardCharsets.UTF_8));

// 3. Ed25519 數位簽章與驗章
KeyPair kp = KeyPairGenerator.getInstance("Ed25519").generateKeyPair();
Signature sig = Signature.getInstance("Ed25519");
sig.initSign(kp.getPrivate());
sig.update("signed-msg".getBytes(StandardCharsets.UTF_8));
byte[] sigBytes = sig.sign();
```

## 密碼儲存：加鹽的慢速雜湊

《高生產力軟體開發實務》的 Twootr 專案示範了密碼儲存的原則：**不存明文、不自己發明演算法、每人一份隨機鹽、使用刻意緩慢的雜湊函式**（書中使用 Bouncy Castle 的 scrypt）。以下是只用 JDK 內建功能的版本：

```java
static final class PasswordHasher {
    private static final String ALGORITHM = "PBKDF2WithHmacSHA256";
    private static final int ITERATIONS = 600_000, SALT_BYTES = 16, KEY_BITS = 256;
    private static final SecureRandom RANDOM = new SecureRandom();

    static String hash(char[] password) {
        byte[] salt = new byte[SALT_BYTES];
        RANDOM.nextBytes(salt);                                // 每個使用者一份隨機鹽，讓彩虹表失效
        byte[] key = derive(password, salt, ITERATIONS);
        var b64 = Base64.getEncoder();                         // 參數跟著雜湊一起存，日後才能調高強度
        return "pbkdf2-sha256$" + ITERATIONS + "$" + b64.encodeToString(salt) + "$" + b64.encodeToString(key);
    }

    static boolean verify(char[] password, String stored) {
        String[] p = stored.split("\\$");
        var b64 = Base64.getDecoder();
        byte[] actual = derive(password, b64.decode(p[2]), Integer.parseInt(p[1]));
        return MessageDigest.isEqual(b64.decode(p[3]), actual); // 固定時間比較，避免時序攻擊
    }

    private static byte[] derive(char[] password, byte[] salt, int iterations) {
        var spec = new PBEKeySpec(password, salt, iterations, KEY_BITS);
        try {
            return SecretKeyFactory.getInstance(ALGORITHM).generateSecret(spec).getEncoded();
        } catch (NoSuchAlgorithmException | InvalidKeySpecException e) {
            throw new IllegalStateException(e);
        } finally {
            spec.clearPassword();
        }
    }
}
```

| 做法 | 評價 |
| --- | --- |
| 明文、可逆加密 | ❌ 資料庫或金鑰外洩就全部曝光 |
| `MD5` / `SHA-256` 直接雜湊 | ❌ 太快，GPU 每秒可嘗試數十億組 |
| PBKDF2（上例） | ✅ JDK 內建，有合規需求時常用；OWASP 建議 SHA-256 至少 60 萬次 |
| bcrypt | ✅ 相容性最好；注意只採用密碼的前 72 bytes |
| scrypt / **Argon2id** | ✅ 還會消耗大量記憶體，最能抵抗 GPU 破解；新系統首選 Argon2id |

- 迭代次數要在自己的伺服器上量測，抓單次約 0.1～0.5 秒（本機實測上例約 0.28 秒）。登入 API 也因此一定要限流，否則會變成 CPU 耗盡攻擊的入口。
- Spring 專案直接使用 Spring Security 的 `PasswordEncoderFactories.createDelegatingPasswordEncoder()`。它會在雜湊前面加上 `{bcrypt}` 之類的演算法標記，日後可以在使用者登入時逐步升級。
- 登入失敗時，「帳號不存在」與「密碼錯誤」要回傳**相同**的訊息，避免被用來探測帳號。
