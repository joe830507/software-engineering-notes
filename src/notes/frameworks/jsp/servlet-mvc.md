# Servlet 與 MVC Model 2

JSP 只負責「顯示」。接收請求、驗證、呼叫業務邏輯、決定下一頁，是 Servlet 的工作。這一頁補齊寫 JSP 專案需要的 Servlet 知識。

## Model 1 與 Model 2

```
Model 1：瀏覽器 → JSP（取參數、查資料庫、決定流程、輸出 HTML）

Model 2：瀏覽器 → Servlet（Controller）→ Service / DAO（Model）
                     ↓ request.setAttribute(...)
                     → forward → JSP（View，只讀資料輸出 HTML）
```

| 面向 | Model 1 | Model 2 |
| --- | --- | --- |
| 請求入口 | JSP | Servlet |
| 業務邏輯位置 | JSP 中的腳本或 `jsp:useBean` | Service 類別 |
| 可測試性 | 幾乎無法測試 | Service 可單元測試 |
| 何時見到 | 2000 年代初期的系統、小工具 | 正規專案、Struts、Spring MVC 的原型 |

Spring MVC 的 `DispatcherServlet` + `@Controller` + `ViewResolver`，本質上就是把 Model 2 框架化。理解手寫的 Model 2，就能理解 Spring MVC 在幫你做什麼。

## Servlet 基礎

### 生命週期與執行緒

```
容器啟動 / 第一次請求 → 建立實例 → init()   （一次）
每個請求              → service() → doGet() / doPost() ...（多條執行緒同時執行）
容器關閉              → destroy()           （一次）
```

**一個 Servlet 類別只有一個實例**，被所有請求共用：

```java
@WebServlet("/counter")
public class CounterServlet extends HttpServlet {
    private int count;                       // 錯誤：所有請求共用，有競爭條件
    private ProductService service;          // 可以：在 init() 設定一次後就不再改變的無狀態物件

    @Override
    protected void doGet(HttpServletRequest req, HttpServletResponse resp) throws IOException {
        String q = req.getParameter("q");    // 正確：區域變數，每條執行緒各自一份
        count++;                             // 錯誤
    }
}
```

成員變數只能放「建立後就不會改變」的東西，例如 Service、`DataSource`、設定值。

### URL 對應規則

| 寫法 | 例子 | 符合 | 用途 |
| --- | --- | --- | --- |
| 完全符合 | `/products` | 只有 `/products` | 單一功能 |
| 路徑前綴 | `/products/*` | `/products`、`/products/edit`、`/products/1` | 一個 Servlet 處理一組功能 |
| 副檔名 | `*.do` | `/anything.do` | Struts 1 時代的慣例 |
| 預設 | `/` | 沒有其他規則符合的請求 | 取代容器的預設 Servlet（Spring MVC 用這個） |

優先順序：完全符合 → 最長的路徑前綴 → 副檔名 → 預設。

不要把自己的 Servlet 對應到 `/*`：它會攔截所有請求，包括 forward 到 `.jsp` 的請求，造成無限迴圈或 JSP 無法顯示。

對應 `/products/*` 時，用 `getPathInfo()` 取得後面的部分：

| 請求網址 | `getServletPath()` | `getPathInfo()` |
| --- | --- | --- |
| `/shop/products` | `/products` | `null` |
| `/shop/products/edit` | `/products` | `/edit` |
| `/shop/products/42` | `/products` | `/42` |

### 常用 API

```java
// 讀取請求
String q        = req.getParameter("q");             // 沒有這個參數時是 null
String[] tags   = req.getParameterValues("tag");     // 多選 checkbox
String method   = req.getMethod();
String ua       = req.getHeader("User-Agent");
String ctx      = req.getContextPath();               // "/shop"
HttpSession s1  = req.getSession();                   // 沒有就建立
HttpSession s2  = req.getSession(false);              // 沒有就回傳 null

// 寫回應
resp.setStatus(HttpServletResponse.SC_NOT_FOUND);
resp.sendError(404);                                  // 交給 web.xml 的 error-page
resp.sendRedirect(ctx + "/products");
resp.setHeader("Cache-Control", "no-store");
```

## 寫一個 Controller

一個功能（商品）一個 Servlet，用路徑區分動作，GET 顯示畫面、POST 執行修改：

```java
@WebServlet("/products/*")
public class ProductServlet extends HttpServlet {
    private ProductService service;

    @Override
    public void init() {
        service = (ProductService) getServletContext().getAttribute("productService");
    }

    @Override
    protected void doGet(HttpServletRequest req, HttpServletResponse resp)
            throws ServletException, IOException {
        String action = req.getPathInfo() == null ? "/" : req.getPathInfo();
        switch (action) {
            case "/"     -> list(req, resp);
            case "/new"  -> create(req, resp);
            case "/edit" -> edit(req, resp);
            default      -> resp.sendError(HttpServletResponse.SC_NOT_FOUND);
        }
    }

    @Override
    protected void doPost(HttpServletRequest req, HttpServletResponse resp)
            throws ServletException, IOException {
        String action = req.getPathInfo() == null ? "/" : req.getPathInfo();
        switch (action) {
            case "/save"   -> save(req, resp);
            case "/delete" -> delete(req, resp);
            default        -> resp.sendError(HttpServletResponse.SC_NOT_FOUND);
        }
    }

    private void render(HttpServletRequest req, HttpServletResponse resp, String view)
            throws ServletException, IOException {
        req.getRequestDispatcher("/WEB-INF/jsp/" + view + ".jsp").forward(req, resp);
    }

    // list、create、edit、save、delete 的完整實作見「案例：商品管理 CRUD」
}
```

**forward 或 redirect 之後一定要 `return`。** 它們不會中止方法，後面的程式還是會執行；若後面又 forward 一次，就會得到 `IllegalStateException: Cannot forward after response has been committed`。

## PRG 模式與 flash 訊息

表單送出後如果直接 forward 到結果頁，使用者按 F5 會**重複送出表單**（瀏覽器重送的是 POST）。解法是 Post / Redirect / Get：

```
POST /products/save  → 儲存成功 → 302 Location: /products
GET  /products       → 顯示列表（F5 只會重新載入列表）
```

驗證失敗時則相反：**直接 forward 回表單頁**，這樣 request 中的錯誤訊息與使用者輸入都還在。

redirect 後要顯示「儲存成功」，就要暫存在 session，顯示一次後刪除：

```java
public class Flash implements Serializable {
    private final String type;      // success / error
    private final String message;

    public Flash(String type, String message) {
        this.type = type;
        this.message = message;
    }

    public String getType() { return type; }
    public String getMessage() { return message; }

    public static void success(HttpServletRequest req, String message) {
        req.getSession().setAttribute("flash", new Flash("success", message));
    }

    public static void error(HttpServletRequest req, String message) {
        req.getSession().setAttribute("flash", new Flash("error", message));
    }
}
```

這裡刻意寫成一般類別而不是 record：Tomcat 10.1 的 EL 讀不到 record 的屬性（見「EL 與 JSTL」）。session 中的物件要實作 `Serializable`，叢集同步或 Tomcat 重啟保存 session 時才不會出錯。

顯示與刪除寫在版型中，見「自訂標籤與版型共用」的 layout.tag。

## Filter

Filter 包在 Servlet 外圍，適合處理所有請求共通的事情：

```java
@WebFilter("/*")
public class RequestLogFilter implements Filter {
    private static final Logger log = Logger.getLogger(RequestLogFilter.class.getName());

    @Override
    public void doFilter(ServletRequest request, ServletResponse response, FilterChain chain)
            throws IOException, ServletException {
        HttpServletRequest req = (HttpServletRequest) request;
        HttpServletResponse resp = (HttpServletResponse) response;
        long start = System.nanoTime();
        try {
            chain.doFilter(request, response);     // 交給下一個 Filter 或 Servlet
        } finally {
            long ms = (System.nanoTime() - start) / 1_000_000;
            log.info(() -> "%s %s → %d (%d ms)".formatted(req.getMethod(), req.getRequestURI(), resp.getStatus(), ms));
        }
    }
}
```

| 典型 Filter | 做什麼 |
| --- | --- |
| 編碼 | Servlet 4.0 以前用 `setCharacterEncoding("UTF-8")`；現在用 `web.xml` 的 `request-character-encoding` 即可 |
| 登入檢查 | 沒登入就 redirect 到登入頁 |
| CSRF | 檢查 POST 請求的 token |
| 安全 header | 加上 `Content-Security-Policy`、`X-Content-Type-Options` |
| 記錄與追蹤 | 請求日誌、trace ID |

**順序**：註解宣告的 Filter 順序是未定義的。順序重要時（例如登入檢查必須在 CSRF 之前或之後），請在 `web.xml` 中用 `<filter-mapping>` 宣告，容器會依照宣告順序執行。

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

Filter 預設只處理從外部進來的請求（`REQUEST`），不會處理 forward 到 JSP 的內部轉交，所以不必擔心登入檢查被執行兩次。

## Listener：組裝應用程式

沒有 Spring 時，需要一個地方在啟動時建立 `DataSource`、Service 等共用物件。`ServletContextListener` 就是這個地方：

```java
@WebListener
public class AppInitializer implements ServletContextListener {
    @Override
    public void contextInitialized(ServletContextEvent sce) {
        ServletContext ctx = sce.getServletContext();
        try {
            DataSource ds = (DataSource) new InitialContext().lookup("java:comp/env/jdbc/shop");
            ProductDao productDao = new JdbcProductDao(ds);
            ctx.setAttribute("productService", new ProductService(productDao));
            ctx.setAttribute("userService", new UserService(new JdbcUserDao(ds)));
        } catch (NamingException e) {
            throw new IllegalStateException("找不到資料來源 jdbc/shop", e);
        }
        ctx.setAttribute("dtf", DateTimeFormatter.ofPattern("yyyy/MM/dd HH:mm"));
    }
}
```

這就是手動版的依賴注入。Servlet 在 `init()` 中從 `ServletContext` 取出 Service。

資料來源在 Tomcat 的 `META-INF/context.xml` 中設定（連線池由 Tomcat 管理）：

```xml
<Context>
    <Resource name="jdbc/shop" auth="Container" type="javax.sql.DataSource"
              driverClassName="org.h2.Driver"
              url="jdbc:h2:file:~/shop-db;MODE=MySQL"
              username="sa" password=""
              maxTotal="20" maxIdle="5" maxWaitMillis="10000"/>
</Context>
```

注意 `javax.sql.DataSource` 屬於 JDK，不在 Jakarta EE 的改名範圍內，所以仍然是 `javax`。連線池由 Tomcat 建立，Tomcat 文件要求 JDBC 驅動放在 `$CATALINA_HOME/lib`，不要打包進 war。

其他常用的 Listener：

| Listener | 時機 | 用途 |
| --- | --- | --- |
| `HttpSessionListener` | session 建立 / 銷毀 | 統計線上人數 |
| `HttpSessionAttributeListener` | session 屬性變動 | 稽核登入、登出 |
| `ServletRequestListener` | 請求開始 / 結束 | 設定、清除 `ThreadLocal`（例如 MDC） |

## 錯誤處理

```java
// 已知的業務錯誤：在 Servlet 中處理，顯示友善訊息
try {
    service.delete(id);
} catch (ProductInUseException e) {
    Flash.error(req, "商品已有訂單，無法刪除");
}

// 找不到資源
if (product == null) {
    resp.sendError(HttpServletResponse.SC_NOT_FOUND);
    return;
}

// 未預期的錯誤：不要 catch，讓它往外拋，由 web.xml 的 error-page 處理
```

`/WEB-INF/jsp/error/500.jsp`：

```jsp
<%@ page isErrorPage="true" %>
<t:layout title="系統錯誤">
  <h1>系統暫時無法處理您的請求</h1>
  <p>請稍後再試，或聯絡系統管理員。</p>
  <%-- 不要把 exception.message 或堆疊顯示給使用者，記錄到日誌即可 --%>
</t:layout>
```

容器轉到錯誤頁時，會在 request 中放入 `jakarta.servlet.error.status_code`、`jakarta.servlet.error.exception`、`jakarta.servlet.error.request_uri` 等屬性（Tomcat 9 及更早版本是 `javax.servlet.error.*`）。

## 不經過 JSP 的回應

不是所有回應都要用 JSP。下載檔案、回傳 JSON，直接在 Servlet 中寫入回應：

```java
@WebServlet("/products/export")
public class ProductExportServlet extends HttpServlet {
    @Override
    protected void doGet(HttpServletRequest req, HttpServletResponse resp) throws IOException {
        ProductService service = (ProductService) getServletContext().getAttribute("productService");
        resp.setContentType("text/csv; charset=UTF-8");
        String filename = URLEncoder.encode("商品清單.csv", StandardCharsets.UTF_8).replace("+", "%20");
        resp.setHeader("Content-Disposition", "attachment; filename*=UTF-8''" + filename);

        PrintWriter out = resp.getWriter();
        out.write(0xFEFF);    // 寫入 BOM（U+FEFF）：讓 Excel 正確辨識 UTF-8 中文
        out.println("編號,名稱,價格,庫存");
        for (Product p : service.findAll()) {   // 假設 ProductService 另有 findAll()；資料量大時應分批查詢
            out.printf("%d,%s,%s,%d%n", p.getId(), csv(p.getName()), p.getPrice(), p.getStock());
        }
    }

    private static String csv(String s) {
        // 含逗號、引號、換行時要加引號；開頭是 = + - @ Tab CR 時加上 ' 防止 Excel 公式注入
        String v = s.matches("(?s)^[=+\\-@\\t\\r].*") ? "'" + s : s;
        return "\"" + v.replace("\"", "\"\"") + "\"";
    }
}
```

## 檔案上傳

```java
@WebServlet("/products/image")
@MultipartConfig(maxFileSize = 2 * 1024 * 1024, maxRequestSize = 3 * 1024 * 1024)
public class ProductImageServlet extends HttpServlet {
    private static final Set<String> ALLOWED = Set.of("image/png", "image/jpeg", "image/webp");
    private final Path uploadDir = Path.of(System.getProperty("user.home"), "shop-uploads");

    @Override
    protected void doPost(HttpServletRequest req, HttpServletResponse resp)
            throws IOException, ServletException {
        long productId = Long.parseLong(req.getParameter("productId"));
        Part part = req.getPart("image");
        if (part == null || part.getSize() == 0 || !ALLOWED.contains(part.getContentType())) {
            Flash.error(req, "請上傳 PNG、JPEG 或 WebP 圖片");
            resp.sendRedirect(req.getContextPath() + "/products/edit?id=" + productId);
            return;
        }
        // 不要使用使用者提供的檔名，避免路徑穿越（../../）與覆蓋其他檔案
        String filename = UUID.randomUUID() + switch (part.getContentType()) {
            case "image/png" -> ".png";
            case "image/webp" -> ".webp";
            default -> ".jpg";
        };
        Files.createDirectories(uploadDir);
        try (InputStream in = part.getInputStream()) {
            Files.copy(in, uploadDir.resolve(filename));
        }
        // 儲存 filename 到資料庫……
        Flash.success(req, "圖片已上傳");
        resp.sendRedirect(req.getContextPath() + "/products/edit?id=" + productId);
    }
}
```

```jsp
<form method="post" action="${ctx}/products/image" enctype="multipart/form-data">
  <input type="hidden" name="productId" value="${product.id}">
  <input type="hidden" name="_csrf" value="${sessionScope.csrfToken}">
  <input type="file" name="image" accept="image/png,image/jpeg,image/webp">
  <button>上傳</button>
</form>
```

- 檔案存在 war 以外的目錄。存進 webapp 目錄的話，重新部署時檔案會消失。
- `getContentType()` 是瀏覽器說的，可以偽造。安全要求高時要檢查檔案開頭的魔術數字，或用圖片函式庫重新編碼。
- 超過 `maxFileSize` 時，`getPart()` 會拋出 `IllegalStateException`。
