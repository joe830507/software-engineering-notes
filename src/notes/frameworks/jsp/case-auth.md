# 案例：登入、權限與 CSRF

不使用 Spring Security，用 Servlet 的 Filter 與 session 實作後台常見的安全機制：

- 表單登入、登出，密碼雜湊儲存。
- 未登入時導向登入頁，登入後回到原本要去的頁面。
- 一般使用者與管理員的權限區分。
- 所有 POST 請求的 CSRF 防護。
- 防止 session fixation 與 open redirect。

這些都是舊系統最常見的安全漏洞來源。接手舊系統時，可以用這一頁當檢查清單。

## 初始化與測試帳號

本頁提供安全流程的核心實作，尚未列出完整 `User`、`UserDao`、`JdbcUserDao` 與所有 import。`JdbcUserDao.findByUsername` 應以 `PreparedStatement` 查詢 `app_user`，回傳包含密碼雜湊、角色與啟用狀態的 `Optional<User>`，再交給 `UserService` 驗證。

1. 先完成[商品案例的組裝與初始化](#/frameworks/jsp/case-crud)，手動執行下方 `app_user` 建表 SQL。
2. 在本機初始化工具中呼叫本頁的 `PasswordHasher.hash(password.toCharArray())`，用參數化 INSERT 將結果存入 `password_hash`；原始密碼不要寫進資料表或提交到版本庫。
3. 建立兩個開發用帳號，例如 `demo_admin`（`role=ADMIN`）與 `demo_user`（`role=USER`），兩者的 `enabled` 都設為 `true`。密碼由開發者自行設定，本例沒有預設帳密。
4. 確認 `AppInitializer` 設定了 `userService`，並按 CSRF → Auth 的順序註冊 Filter，再部署並開啟 `/shop/login`。

## 請求流程

```
GET /products（未登入）
  → CsrfFilter：GET 不檢查，確保 session 中有 token
  → AuthFilter：沒有 loginUser → 302 /login?next=%2Fproducts

GET /login → login.jsp（表單含 _csrf）

POST /login
  → CsrfFilter：檢查 _csrf
  → AuthFilter：/login 是公開路徑，放行
  → LoginServlet：驗證帳密 → changeSessionId() → 存 loginUser → 302 /products

POST /logout → session.invalidate() → 302 /login
```

Filter 順序是 **CSRF → Auth**：登入表單本身也要防 CSRF（否則攻擊者能讓受害者登入攻擊者的帳號），所以 CSRF 檢查必須涵蓋公開路徑。

## 資料表與 Model

```sql
CREATE TABLE IF NOT EXISTS app_user (
    id            BIGINT AUTO_INCREMENT PRIMARY KEY,
    username      VARCHAR(50)  NOT NULL UNIQUE,
    display_name  VARCHAR(100) NOT NULL,
    password_hash VARCHAR(200) NOT NULL,
    role          VARCHAR(20)  NOT NULL,      -- USER / ADMIN
    enabled       BOOLEAN      NOT NULL DEFAULT TRUE
);
```

放進 session 的是精簡的 `LoginUser`，**不是包含密碼雜湊的完整 User**：

```java
package com.example.shop.model;

import java.io.Serializable;

public class LoginUser implements Serializable {
    private final long id;
    private final String username;
    private final String displayName;
    private final String role;

    public LoginUser(long id, String username, String displayName, String role) {
        this.id = id;
        this.username = username;
        this.displayName = displayName;
        this.role = role;
    }

    public long getId() { return id; }
    public String getUsername() { return username; }
    public String getDisplayName() { return displayName; }
    public String getRole() { return role; }
    public boolean isAdmin() { return "ADMIN".equals(role); }
}
```

`layout.tag` 中的 `${sessionScope.loginUser.admin}`、`${sessionScope.loginUser.displayName}` 讀的就是這個物件。

## 密碼雜湊

密碼絕對不能明碼或用 MD5、SHA-256 直接儲存。下面用 JDK 內建的 PBKDF2，不需要額外依賴；若可以加依賴，用 BCrypt 或 Argon2 的函式庫更簡單。

```java
package com.example.shop.security;

import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;

public final class PasswordHasher {
    private static final int ITERATIONS = 600_000;   // OWASP 對 PBKDF2-HMAC-SHA256 的建議值
    private static final int KEY_BITS = 256;
    private static final SecureRandom RANDOM = new SecureRandom();

    private PasswordHasher() {}

    /** 格式：pbkdf2$迭代次數$salt$hash */
    public static String hash(char[] password) {
        byte[] salt = new byte[16];
        RANDOM.nextBytes(salt);
        byte[] hash = derive(password, salt, ITERATIONS);
        Base64.Encoder b64 = Base64.getEncoder();
        return "pbkdf2$" + ITERATIONS + "$" + b64.encodeToString(salt) + "$" + b64.encodeToString(hash);
    }

    public static boolean verify(char[] password, String stored) {
        String[] parts = stored.split("\\$");
        if (parts.length != 4 || !"pbkdf2".equals(parts[0])) {
            return false;
        }
        int iterations = Integer.parseInt(parts[1]);
        byte[] salt = Base64.getDecoder().decode(parts[2]);
        byte[] expected = Base64.getDecoder().decode(parts[3]);
        byte[] actual = derive(password, salt, iterations);
        return MessageDigest.isEqual(expected, actual);   // 固定時間比較，避免時序攻擊
    }

    private static byte[] derive(char[] password, byte[] salt, int iterations) {
        try {
            PBEKeySpec spec = new PBEKeySpec(password, salt, iterations, KEY_BITS);
            return SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }
}
```

把迭代次數存在雜湊字串中，日後調高次數時舊密碼仍能驗證，使用者下次登入時再重新雜湊即可。

## Service

```java
package com.example.shop.service;

public class UserService {
    // 帳號不存在時也做一次雜湊，讓回應時間一致，避免攻擊者藉此判斷帳號是否存在
    private static final String DUMMY_HASH = PasswordHasher.hash("dummy".toCharArray());
    private final UserDao dao;

    public UserService(UserDao dao) { this.dao = dao; }

    public Optional<LoginUser> authenticate(String username, String password) {
        Optional<User> user = dao.findByUsername(username).filter(User::isEnabled);
        String hash = user.map(User::getPasswordHash).orElse(DUMMY_HASH);
        boolean ok = PasswordHasher.verify(password.toCharArray(), hash);
        return ok ? user.map(u -> new LoginUser(u.getId(), u.getUsername(), u.getDisplayName(), u.getRole()))
                  : Optional.empty();
    }
}
```

`User` 是對應 `app_user` 的完整 model，寫法和「案例：商品管理 CRUD」的 `Product` 相同。

## CSRF Filter

CSRF（跨站請求偽造）：使用者登入後台時又開了惡意網站，該網站用隱藏表單對 `/shop/products/delete` 發 POST，瀏覽器會自動帶上 Cookie，刪除就成功了。防法是在每個表單放一個攻擊者拿不到的隨機 token，伺服器比對：

```java
package com.example.shop.web.filter;

import jakarta.servlet.*;
import jakarta.servlet.http.*;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.Set;

public class CsrfFilter implements Filter {
    public static final String SESSION_KEY = "csrfToken";
    private static final Set<String> SAFE_METHODS = Set.of("GET", "HEAD", "OPTIONS");
    private static final SecureRandom RANDOM = new SecureRandom();

    @Override
    public void doFilter(ServletRequest request, ServletResponse response, FilterChain chain)
            throws IOException, ServletException {
        HttpServletRequest req = (HttpServletRequest) request;
        HttpServletResponse resp = (HttpServletResponse) response;

        if (SAFE_METHODS.contains(req.getMethod())) {
            ensureToken(req.getSession());
            chain.doFilter(request, response);
            return;
        }

        HttpSession session = req.getSession(false);
        String expected = session == null ? null : (String) session.getAttribute(SESSION_KEY);
        String actual = req.getParameter("_csrf");
        if (actual == null) {
            actual = req.getHeader("X-CSRF-Token");    // 給 fetch / AJAX 使用
        }
        if (expected == null || actual == null || !MessageDigest.isEqual(
                expected.getBytes(StandardCharsets.UTF_8), actual.getBytes(StandardCharsets.UTF_8))) {
            resp.sendError(HttpServletResponse.SC_FORBIDDEN, "CSRF token 無效，請重新整理頁面後再試");
            return;
        }
        chain.doFilter(request, response);
    }

    public static void rotateToken(HttpSession session) {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        session.setAttribute(SESSION_KEY, Base64.getUrlEncoder().withoutPadding().encodeToString(bytes));
    }

    private static void ensureToken(HttpSession session) {
        if (session.getAttribute(SESSION_KEY) == null) {
            rotateToken(session);
        }
    }
}
```

所有 POST 表單加上：

```jsp
<input type="hidden" name="_csrf" value="${sessionScope.csrfToken}">
```

用 `fetch` 發請求時，把 token 放在版型的 `<meta>` 中讓 JavaScript 讀取：

```jsp
<meta name="csrf-token" content="${sessionScope.csrfToken}">
```

```javascript
fetch(url, {
  method: 'POST',
  headers: { 'X-CSRF-Token': document.querySelector('meta[name="csrf-token"]').content },
  body: formData,
});
```

> `multipart/form-data` 的請求只有在**目標 Servlet 有 `@MultipartConfig`** 時，`getParameter` 才讀得到表單欄位（Tomcat 在 Filter 執行前就已決定目標 Servlet，所以 Filter 中也讀得到）。目標 Servlet 沒有這個註解時，Filter 拿不到 `_csrf` 而回傳 403。Spring 專案的情況不同：multipart 由 `DispatcherServlet` 解析，晚於 Spring Security 的 Filter，所以官方文件建議把 token 放在網址參數或 header，或把 `MultipartFilter` 放在 Security 之前。

**另一層防護**：session Cookie 加上 `SameSite`。Servlet 6.0 起可以在 `web.xml` 的 `cookie-config` 中加入任意屬性：

```xml
<cookie-config>
    <http-only>true</http-only>
    <secure>true</secure>
    <attribute>
        <attribute-name>SameSite</attribute-name>
        <attribute-value>Lax</attribute-value>
    </attribute>
</cookie-config>
```

舊版容器則用 Tomcat 專屬的 `META-INF/context.xml` 設定（會套用到所有 Cookie）：

```xml
<Context>
    <CookieProcessor sameSiteCookies="lax"/>
    <!-- 資料來源設定…… -->
</Context>
```

`Lax` 讓跨站的 POST 不帶 Cookie，可以擋下大部分 CSRF，但仍建議搭配 token。

## 登入檢查 Filter

```java
package com.example.shop.web.filter;

public class AuthFilter implements Filter {
    private static final Set<String> PUBLIC_PATHS = Set.of("/login", "/favicon.ico");
    private static final String STATIC_PREFIX = "/static/";

    @Override
    public void doFilter(ServletRequest request, ServletResponse response, FilterChain chain)
            throws IOException, ServletException {
        HttpServletRequest req = (HttpServletRequest) request;
        HttpServletResponse resp = (HttpServletResponse) response;
        // 用容器正規化、解碼後的路徑比對，不要用 getRequestURI()
        String path = req.getServletPath() + (req.getPathInfo() == null ? "" : req.getPathInfo());

        if (PUBLIC_PATHS.contains(path) || path.startsWith(STATIC_PREFIX)) {
            chain.doFilter(request, response);
            return;
        }

        HttpSession session = req.getSession(false);
        LoginUser user = session == null ? null : (LoginUser) session.getAttribute("loginUser");

        if (user == null) {
            if ("GET".equals(req.getMethod())) {
                String target = path + (req.getQueryString() == null ? "" : "?" + req.getQueryString());
                resp.sendRedirect(req.getContextPath() + "/login?next="
                        + URLEncoder.encode(target, StandardCharsets.UTF_8));
            } else {
                resp.sendError(HttpServletResponse.SC_UNAUTHORIZED);
            }
            return;
        }

        if ((path.equals("/admin") || path.startsWith("/admin/")) && !user.isAdmin()) {
            resp.sendError(HttpServletResponse.SC_FORBIDDEN);
            return;
        }

        resp.setHeader("Cache-Control", "no-store");   // 登出後按上一頁不會看到快取的後台畫面
        chain.doFilter(request, response);
    }
}
```

**為什麼不用 `getRequestURI()`**：它回傳的是原始網址，沒有解碼也沒有正規化。請求 `/shop/static/../products` 時，`getRequestURI()` 以 `/static/` 開頭而被當成公開路徑放行，但 Tomcat 正規化後實際執行的是 `/products`，登入檢查就被繞過了。`getServletPath()` 與 `getPathInfo()` 是正規化後用來對應 Servlet 的路徑，兩者一致才安全。公開路徑也用完全比對，避免 `startsWith("/login")` 意外放行 `/login-admin` 之類的路徑。

`web.xml`：

```xml
<filter>
    <filter-name>csrf</filter-name>
    <filter-class>com.example.shop.web.filter.CsrfFilter</filter-class>
</filter>
<filter>
    <filter-name>auth</filter-name>
    <filter-class>com.example.shop.web.filter.AuthFilter</filter-class>
</filter>
<filter-mapping><filter-name>csrf</filter-name><url-pattern>/*</url-pattern></filter-mapping>
<filter-mapping><filter-name>auth</filter-name><url-pattern>/*</url-pattern></filter-mapping>
```

## 登入與登出

```java
package com.example.shop.web;

@WebServlet("/login")
public class LoginServlet extends HttpServlet {
    private UserService userService;

    @Override
    public void init() {
        userService = (UserService) getServletContext().getAttribute("userService");
    }

    @Override
    protected void doGet(HttpServletRequest req, HttpServletResponse resp)
            throws ServletException, IOException {
        HttpSession session = req.getSession(false);
        if (session != null && session.getAttribute("loginUser") != null) {
            resp.sendRedirect(req.getContextPath() + "/products");
            return;
        }
        req.getRequestDispatcher("/WEB-INF/jsp/login.jsp").forward(req, resp);
    }

    @Override
    protected void doPost(HttpServletRequest req, HttpServletResponse resp)
            throws ServletException, IOException {
        String username = Objects.requireNonNullElse(req.getParameter("username"), "").strip();
        String password = Objects.requireNonNullElse(req.getParameter("password"), "");

        Optional<LoginUser> user = userService.authenticate(username, password);
        if (user.isEmpty()) {
            req.setAttribute("error", "帳號或密碼錯誤");     // 不要說明是哪一個錯
            req.setAttribute("username", username);         // 保留帳號，不保留密碼
            resp.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            req.getRequestDispatcher("/WEB-INF/jsp/login.jsp").forward(req, resp);
            return;
        }

        req.changeSessionId();                     // 防 session fixation：登入後換一個新的 session id
        HttpSession session = req.getSession();
        session.setAttribute("loginUser", user.get());
        CsrfFilter.rotateToken(session);           // 權限改變時一併更換 CSRF token
        resp.sendRedirect(req.getContextPath() + safeNext(req.getParameter("next")));
    }

    /** 只允許站內相對路徑，避免 open redirect（例如 next=//evil.com） */
    private static String safeNext(String next) {
        if (next == null || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) {
            return "/products";
        }
        return next;
    }
}
```

```java
@WebServlet("/logout")
public class LogoutServlet extends HttpServlet {
    @Override
    protected void doPost(HttpServletRequest req, HttpServletResponse resp) throws IOException {
        HttpSession session = req.getSession(false);
        if (session != null) {
            session.invalidate();
        }
        resp.sendRedirect(req.getContextPath() + "/login");
    }
}
```

登出只接受 POST（`layout.tag` 中是表單按鈕），否則任何網站放一張 `<img src="/shop/logout">` 就能讓使用者被登出。

`/WEB-INF/jsp/login.jsp`：

```jsp
<t:layout title="登入">
  <c:set var="ctx" value="${pageContext.request.contextPath}"/>
  <div class="login-box">
    <h1>商店後台</h1>
    <c:if test="${not empty error}">
      <div class="alert error"><c:out value="${error}"/></div>
    </c:if>
    <form method="post" action="${ctx}/login">
      <input type="hidden" name="_csrf" value="${sessionScope.csrfToken}">
      <input type="hidden" name="next" value="${fn:escapeXml(param.next)}">
      <t:field name="username" label="帳號" value="${username}" required="true"/>
      <t:field name="password" label="密碼" type="password" required="true"/>
      <button type="submit" class="primary">登入</button>
    </form>
  </div>
</t:layout>
```

## 在 Servlet 中檢查權限

Filter 處理「整個路徑」的權限。「只有建立者或管理員能修改這筆訂單」這類資料層級的權限，必須在 Servlet 或 Service 中檢查：

```java
LoginUser me = (LoginUser) req.getSession().getAttribute("loginUser");
Order order = orderService.findById(id).orElse(null);
if (order == null) {
    resp.sendError(HttpServletResponse.SC_NOT_FOUND);
    return;
}
if (!me.isAdmin() && order.getOwnerId() != me.getId()) {
    resp.sendError(HttpServletResponse.SC_NOT_FOUND);   // 回 404 而非 403，不洩漏資料存在與否
    return;
}
```

只把畫面上的「編輯」按鈕藏起來是不夠的（IDOR 漏洞：改網址的 id 就能存取別人的資料）。

## 手動驗收

| 操作 | 預期結果 |
| --- | --- |
| 未登入開啟 `/shop/products` | 導向登入頁；登入成功後回到商品頁 |
| 使用錯誤密碼或不存在的帳號登入 | 相同的錯誤訊息，保留帳號但不保留密碼 |
| 登入前後比較 JSESSIONID 與 CSRF token | 登入成功後兩者更新 |
| 以 USER 存取 `/shop/admin` 與 `/shop/admin/users` | 兩者均回傳 403；ADMIN 通過 Filter 後仍需有對應 Servlet，否則可能回傳 404 |
| 使用有效 CSRF token 登入，但將 `next` 改成 `//example.com` | 登入後回到 `/shop/products`，不導向外站 |
| 移除登入、儲存或登出表單的 CSRF token | 回傳 403，操作不執行 |
| 正常 POST 登出後再開啟商品頁 | session 已失效，重新要求登入 |

## 安全機制對照

| 項目 | 本案例的做法 |
| --- | --- |
| 密碼儲存 | PBKDF2 加 salt，固定時間比較 |
| 帳號列舉 | 錯誤訊息不區分帳號或密碼，帳號不存在時也做雜湊 |
| Session fixation | 登入後 `changeSessionId()` |
| Session Cookie | `HttpOnly`、`Secure`、`SameSite=Lax`、只用 Cookie 追蹤 |
| CSRF | 所有非 GET 請求檢查 token |
| Open redirect | `next` 只接受站內相對路徑 |
| XSS | 使用者資料一律 `<c:out>` / `fn:escapeXml` |
| 越權存取 | 路徑層級用 Filter，資料層級在 Servlet / Service 檢查 |
| 快取 | 登入後的頁面 `Cache-Control: no-store` |
| 暴力破解 | 本案例未實作：可依帳號與 IP 計算失敗次數，超過門檻暫時鎖定或要求驗證碼 |

新專案若使用 Spring，這些幾乎都由 Spring Security 預設處理，見「Spring Security 架構」。
