# 第 18 章　加密安全

> 原則：使用標準函式庫的高階 API，**不要自己設計加密流程**。

## 18.1 選擇對的工具

| 需求 | 使用 | 不要用 |
| --- | --- | --- |
| 檔案完整性 | `crypto/sha256`、`crypto/sha3` 🆕 1.24 | MD5、SHA-1 |
| 訊息驗證（Webhook 簽章） | `crypto/hmac` | 自己拼接「密鑰＋內容」做雜湊 |
| 儲存密碼 | `x/crypto/argon2` 或 `x/crypto/bcrypt` | 任何單純的雜湊（包含 SHA-256） |
| 對稱加密 | AES-GCM | DES、ECB 模式、沒有驗證的 CBC |
| 數位簽章 | `crypto/ed25519` | 1024 位元 RSA |
| 產生權杖 | `crypto/rand.Text()` 🆕 1.24 | `math/rand` |
| 產生 UUID | `uuid` 🆕 1.27（以前要用 `github.com/google/uuid`） | 自己拼湊亂數 |

📕 更正與更新：

- 原書說 Ed25519 使用 SHA-256。依 RFC 8032，Ed25519 使用的是 **SHA-512**。
- 原書用外部套件取得 SHA-3，現在標準函式庫已有 `crypto/sha3`。

## 18.2 常用範例

```go
package main

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/ed25519"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
)

func sign(secret, body []byte) []byte {
	m := hmac.New(sha256.New, secret)
	m.Write(body)
	return m.Sum(nil)
}

func verify(secret, body []byte, sigHex string) bool {
	got, err := hex.DecodeString(sigHex)
	if err != nil {
		return false
	}
	return hmac.Equal(got, sign(secret, body)) // 固定時間比較，避免時序攻擊
}

func newGCM(key []byte) (cipher.AEAD, error) {
	block, err := aes.NewCipher(key) // 16、24 或 32 位元組
	if err != nil {
		return nil, err
	}
	return cipher.NewGCMWithRandomNonce(block) // 🆕 1.24：自動產生並附上 nonce
}

func main() {
	body := []byte(`{"order":"A001"}`)
	sig := hex.EncodeToString(sign([]byte("webhook-secret"), body))
	fmt.Println(verify([]byte("webhook-secret"), body, sig), verify([]byte("wrong"), body, sig))

	key := make([]byte, 32)
	rand.Read(key) // 🆕 1.24 起保證不會傳回錯誤
	aead, err := newGCM(key)
	if err != nil {
		panic(err)
	}
	aad := []byte("user:42") // 不加密，但會一併驗證
	sealed := aead.Seal(nil, nil, []byte("機密資料"), aad)
	plain, err := aead.Open(nil, nil, sealed, aad)
	fmt.Println(string(plain), err)

	sealed[len(sealed)-1] ^= 1 // 竄改一個位元
	_, err = aead.Open(nil, nil, sealed, aad)
	fmt.Println("竄改後：", err)

	pub, priv, _ := ed25519.GenerateKey(rand.Reader)
	fmt.Println("簽章有效：", ed25519.Verify(pub, body, ed25519.Sign(priv, body)))
	fmt.Println("權杖長度：", len(rand.Text()))
}
```

輸出：

```text
true false
機密資料 <nil>
竄改後： cipher: message authentication failed
簽章有效： true
權杖長度： 26
```

⚠️ 使用一般的 `cipher.NewGCM` 時，nonce 要自己用 `crypto/rand` 產生，同一把金鑰絕對**不可重複使用 nonce**。

## 18.3 密碼儲存

`go.mod`：

```text
module example.com/pw

go 1.27.0
```

`main.go`：

```go
package main

import (
	"errors"
	"fmt"

	"golang.org/x/crypto/bcrypt"
)

func main() {
	hash, err := bcrypt.GenerateFromPassword([]byte("correct horse"), 12)
	if err != nil {
		panic(err) // 密碼超過 72 位元組會傳回錯誤
	}
	fmt.Println(bcrypt.CompareHashAndPassword(hash, []byte("correct horse")) == nil)
	err = bcrypt.CompareHashAndPassword(hash, []byte("wrong"))
	fmt.Println(errors.Is(err, bcrypt.ErrMismatchedHashAndPassword))
}
```

執行 `go mod tidy && go run .` 的輸出：

```text
true
true
```

## 18.4 TLS

- 啟用 HTTPS：`srv.ListenAndServeTLS("cert.pem", "key.pem")`。Go 的預設值已經合理，一般不必調整加密套件。
- 正式憑證可用 `golang.org/x/crypto/acme/autocert` 自動申請，但實務上多半由負載平衡器或反向代理處理。
- 服務之間的雙向驗證（mTLS）：在 `tls.Config` 設定 `ClientAuth: tls.RequireAndVerifyClientCert` 和 `ClientCAs`。
- ⚠️ 不要為了「先讓它能動」設定 `InsecureSkipVerify: true`，這等於關閉身分驗證。測試用的自簽憑證應加入 `RootCAs`。

## 自我檢測

1. 為什麼不能直接用 SHA-256 存密碼？
2. 為什麼比較簽章要用 `hmac.Equal` 而不是 `==`？
