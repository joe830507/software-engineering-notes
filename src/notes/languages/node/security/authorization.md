# 權限控制

> 範例以 ES Modules 撰寫，並以 Node.js v24.15.0 實測；CommonJS 專案請把範例存成 `.mjs` 執行。
>
> **資安底線**：密碼學演算法與 Token 驗證很容易寫出隱蔽漏洞。教學示範可以手動拆解原理，正式上線請務必使用經過長期審計的成熟套件，不要自己發明加密演算法。

## 驗證與授權的差別

這兩個英文單字長得很像，在資安與面試中極常一起被考到：

| 英文與縮寫 | 中文 | 回答的核心問題 | 失敗時的 HTTP 狀態碼 |
| :--- | :--- | :--- | :--- |
| **Authentication（AuthN）** | **身分驗證** | **「你是誰？」**（你真的有登入、憑證是真的且沒過期嗎？） | **`401 Unauthorized`**（語意其實是 Unauthenticated：未驗證） |
| **Authorization（AuthZ）** | **權限控制（授權）** | **「你能做什麼？」**（即使你是合法登入者，你有資格碰這個資源嗎？） | **`403 Forbidden`**（伺服器知道你是誰，但明確拒絕操作） |

> **順序鐵則**：**先驗證，再授權！** 你得先知道對方是誰（AuthN 通過並掛上 `req.user`），才有辦法檢查他的角色或擁有權（AuthZ）。

## 授權模型與 IDOR

1. **RBAC（Role-Based Access Control，基於角色的權限控制）**：
   將使用者分派到角色，例如 `user`、`editor`、`admin`，路由直接規定「只允許 `admin` 存取」。
2. **細粒度權限點（Permission-based / ABAC）**：
   大型系統常將權限拆得更細，例如 `posts:read`、`posts:delete`、`users:ban`，或是結合條件（如「只允許上班時間內修改同部門的資料」）。
3. **資源擁有權檢查（Ownership Check）—— 防範 IDOR / BOLA 漏洞！**
   這是最常見卻最容易被初學者漏掉的真實 API 漏洞！
   - 假設使用者 A（`user_42`）已登入，他的角色是 `user`。
   - 他呼叫 `DELETE /api/orders/999`，但第 `999` 號訂單其實是使用者 B（`user_88`）的！
   - 如果後端**只檢查「有沒有登入」與「是不是 `user`」**，忘記檢查 `order.ownerId === req.user.id`，使用者 A 就能隨意查看或刪除別人的訂單！這就是 **IDOR（Insecure Direct Object Reference / OWASP API1 BOLA）**。

## Express 授權 Middleware

```javascript
import express from 'express';
import { verifyAccessToken } from './auth.js';

const app = express();
app.use(express.json());

// 模擬資料庫訂單資料
const orders = new Map([
  ['101', { id: '101', ownerId: 'user_42', item: '機械鍵盤' }],
  ['102', { id: '102', ownerId: 'user_88', item: '螢幕掛燈' }],
]);

// 1. 身分驗證 Middleware（AuthN）：確認「你是誰」
export function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: '請先登入（缺少有效的 Authorization Bearer Token）' });
  }

  const token = authHeader.slice(7); // 去掉 "Bearer "
  try {
    const payload = verifyAccessToken(token);
    // 把必要身分資訊掛在 req.user，供後續授權與業務邏輯使用
    req.user = {
      id: payload.sub,
      role: payload.role,
    };
    return next();
  } catch (err) {
    const message =
      err.name === 'TokenExpiredError' ? '登入憑證已過期，請重新整理或登入' : '無效的登入憑證';
    return res.status(401).json({ error: message });
  }
}

// 2. 角色授權 Middleware 工廠函式（AuthZ）：確認「你能做什麼」
export function authorize(...allowedRoles) {
  return (req, res, next) => {
    // 防禦性檢查：若忘了先掛 authenticate，直接拒絕（預設拒絕 Deny-by-Default）
    if (!req.user) {
      return res.status(401).json({ error: '尚未驗證身分' });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: '權限不足，無法執行此操作' });
    }

    return next();
  };
}

// 公開路由：任何人都能看
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

// 登入者皆可看自己的個人資料（需先 authenticate）
app.get('/api/profile', authenticate, (req, res) => {
  res.json({ user: req.user });
});

// 只有 admin 能看全部使用者（authenticate -> authorize）
app.get('/api/admin/users', authenticate, authorize('admin'), (req, res) => {
  res.json({ message: '管理員專用資料' });
});

// 資源擁有權檢查（防 IDOR）：只能刪「自己的訂單」，或由 admin 代為刪除
app.delete('/api/orders/:id', authenticate, (req, res) => {
  const order = orders.get(req.params.id);
  if (!order) {
    return res.status(404).json({ error: '找不到該筆訂單' });
  }

  const isOwner = order.ownerId === req.user.id;
  const isAdmin = req.user.role === 'admin';
  if (!isOwner && !isAdmin) {
    return res.status(403).json({ error: '你無權刪除其他使用者的訂單' });
  }

  orders.delete(req.params.id);
  return res.json({ message: '訂單已刪除', orderId: order.id });
});
```

> **2 個絕對不能犯的授權錯誤**：
> 1. **把「前端隱藏按鈕」當成權限控制**：攻擊者不會乖乖點網頁按鈕，他會直接用 `curl` 或腳本呼叫你的 API。**所有權限檢查都必須在後端強制執行！**
> 2. **大量賦值漏洞（Mass Assignment）**：註冊或更新個人資料時，如果直接把 `req.body` 整包丟進資料庫（例如 `User.create(req.body)`），攻擊者只要多傳一個 `"role": "admin"` 就能直接把自己升級成管理員！務必**明確挑選允許修改的欄位（白名單）**：
>    ```javascript
>    // ❌ 危險
>    await db.users.create({ data: req.body });
>
>    // ✅ 安全：明確指定允許欄位，role 寫死由後端決定
>    const { name, email, passwordHash } = verifiedData;
>    await db.users.create({ data: { name, email, passwordHash, role: 'user' } });
>    ```
