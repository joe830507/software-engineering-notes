# 基本語法、隱含物件與作用域

JSP 的語法元素只有四類：**指令、腳本、動作、EL**。現代寫法只用指令、動作和 EL（加上 JSTL），腳本只需讀得懂舊程式。

| 類別 | 語法 | 用途 | 現代專案 |
| --- | --- | --- | --- |
| 指令（directive） | `<%@ ... %>` | 轉譯時的設定：編碼、匯入、引入檔案、宣告標籤庫 | 使用 |
| 腳本（scripting） | `<% %>`、`<%= %>`、`<%! %>` | 直接寫 Java | 避免 |
| 動作（action） | `<jsp:... />` | 請求時的行為：引入、轉發 | 使用 |
| EL | `${...}` | 讀取資料、運算 | 主力 |
| 註解 | `<%-- --%>` | 不會輸出到 HTML | 使用 |

## 指令

### page

設定這個頁面的屬性，可以寫多次：

```jsp
<%@ page contentType="text/html; charset=UTF-8" pageEncoding="UTF-8" %>
<%@ page import="java.util.List, com.example.shop.model.Product" %>
<%@ page session="false" %>
<%@ page errorPage="/WEB-INF/jsp/error/500.jsp" %>
```

| 屬性 | 預設值 | 說明 |
| --- | --- | --- |
| `contentType` | `text/html; charset=ISO-8859-1` | 回應的 MIME 類型與編碼。**沒設定時中文會變亂碼** |
| `pageEncoding` | 同 `contentType` 的 charset | JSP 原始檔本身的編碼 |
| `import` | `java.lang.*`、`jakarta.servlet.*` 等 | 給腳本用的 import；只用 EL 時幾乎用不到 |
| `session` | `true` | 是否可使用 `session` 隱含物件。為 `true` 時，頁面會在沒有 session 時**自動建立一個** |
| `errorPage` | 無 | 發生例外時轉到哪個頁面 |
| `isErrorPage` | `false` | 設為 `true` 才能使用 `exception` 隱含物件 |
| `isELIgnored` | `false` | 為 `true` 時 `${}` 會原樣輸出（JSP 1.2 時代的舊頁面才會遇到） |
| `trimDirectiveWhitespaces` | `false` | 移除指令留下的空白行 |
| `errorOnELNotFound` | `false` | Pages 3.1 新增。EL 找不到變數時拋出例外，而不是輸出空字串 |
| `buffer` / `autoFlush` | `8kb` / `true` | 輸出緩衝。緩衝區送出後就無法再 forward 或改 header |

`session="false"` 值得注意：公開頁面（首頁、商品頁）不需要 session，預設的 `true` 會讓每個爬蟲請求都建立一個 session，白白消耗記憶體。

`errorOnELNotFound="true"` 則能抓出打錯字的變數名稱。預設行為是 `${prodcut.name}` 安靜地輸出空字串，畫面空白卻沒有任何錯誤，很難發現。注意：request 屬性的值是 `null` 時等於沒有設定這個屬性，所以 Servlet 放了 `setAttribute("q", null)` 的 `${q}` 也會拋出例外。開啟前要確認所有頁面都不依賴「找不到就是空字串」的行為，比較適合新寫的頁面。

### include（靜態引入）

```jsp
<%@ include file="/WEB-INF/jspf/header.jspf" %>
```

**轉譯時**把檔案內容原封不動貼進來，合併成同一個 Servlet。被引入的檔案慣例用 `.jspf`（JSP fragment）副檔名，表示它不是完整頁面。

### taglib

宣告要使用的標籤庫：

```jsp
<%@ taglib prefix="c" uri="jakarta.tags.core" %>              <%-- JSTL --%>
<%@ taglib prefix="t" tagdir="/WEB-INF/tags" %>               <%-- 自己寫的 Tag File --%>
<%@ taglib prefix="form" uri="http://www.springframework.org/tags/form" %>  <%-- Spring --%>
```

## 腳本元素（讀懂舊程式用）

> 「總覽」中的 `web.xml` 設定了 `scripting-invalid`，下面的範例在那個設定下會編譯失敗。這裡只為了讀懂舊程式。

```jsp
<%-- 1. Scriptlet：任意 Java 程式碼，放進 _jspService() 中 --%>
<%
    List<Product> products = (List<Product>) request.getAttribute("products");
    if (products == null || products.isEmpty()) {
%>
    <p>沒有商品</p>
<%
    } else {
        for (Product p : products) {
%>
    <li><%= p.getName() %> - <%= p.getPrice() %></li>
<%
        }
    }
%>

<%-- 2. Expression：輸出一個值，等於 out.print(...)，結尾不能加分號 --%>
<p>現在時間：<%= java.time.LocalDateTime.now() %></p>

<%-- 3. Declaration：宣告成員變數或方法，放在類別層級 --%>
<%!
    private int counter = 0;   // 危險：所有請求共用
    private String mask(String s) { return s.substring(0, 1) + "**"; }
%>
```

同樣的列表，用 JSTL 改寫：

```jsp
<c:choose>
  <c:when test="${empty products}">
    <p>沒有商品</p>
  </c:when>
  <c:otherwise>
    <c:forEach var="p" items="${products}">
      <li><c:out value="${p.name}"/> - ${p.price}</li>
    </c:forEach>
  </c:otherwise>
</c:choose>
```

**為什麼要避免腳本**

| 問題 | 說明 |
| --- | --- |
| 執行緒安全 | `<%! %>` 宣告的變數是 Servlet 的成員變數，所有請求共用。上面的 `counter++` 會有競爭條件 |
| XSS | `<%= %>` 不會跳脫 HTML，使用者輸入 `<script>` 會被直接執行 |
| 可讀性 | Java 的大括號被 HTML 切成碎片，很難看出結構 |
| 職責混亂 | 腳本讓人忍不住在頁面中查資料庫，畫面和業務邏輯纏在一起 |
| 難以測試 | 頁面中的邏輯無法寫單元測試 |

接手舊系統時，看到 `<% %>` 先找出它做了什麼：只是讀資料顯示就改成 EL / JSTL；有查資料庫或業務邏輯的，搬到 Servlet 或 Service。

## 動作

### jsp:include（動態引入）

```jsp
<jsp:include page="/WEB-INF/jsp/common/sidebar.jsp">
  <jsp:param name="active" value="products"/>
</jsp:include>
```

被引入的頁面用 `${param.active}` 讀取參數。

### 靜態引入與動態引入

| 面向 | `<%@ include file %>` | `<jsp:include page>` |
| --- | --- | --- |
| 發生時間 | 轉譯時 | 每次請求時 |
| 結果 | 合併成一個 Servlet | 兩個獨立的 Servlet，執行時呼叫 |
| 變數共用 | 共用（腳本變數也看得到） | 不共用，只能透過 request 屬性或參數 |
| 被引入檔案修改後 | 舊版 Tomcat 不一定偵測得到，可能要重新編譯主頁面 | 立即生效 |
| 可否傳參數 | 不行 | 可以用 `<jsp:param>` |
| 適合 | taglib 宣告、共用的小片段 | 側欄、可重用的區塊 |

做整體版型（header、footer、選單）最好的方式兩者都不是，而是 Tag File，見「自訂標籤與版型共用」。

### jsp:forward

```jsp
<jsp:forward page="/WEB-INF/jsp/login.jsp"/>
```

在頁面中轉發到另一個頁面。實務上轉發應該由 Servlet 決定，JSP 中出現 `jsp:forward` 通常代表邏輯放錯地方。

### jsp:useBean 系列

```jsp
<jsp:useBean id="cart" class="com.example.shop.model.Cart" scope="session"/>
<jsp:setProperty name="cart" property="*"/>
<jsp:getProperty name="cart" property="total"/>
```

`useBean` 在指定作用域找名為 `cart` 的物件，找不到就建立一個。`property="*"` 會把同名的請求參數全部設定到物件上。

這是 Model 1 時代（JSP 直接處理請求）的寫法，舊程式很常見。現代寫法由 Servlet 準備好物件放進 request，JSP 用 `${cart.total}` 讀取。

## 隱含物件

JSP 中不必宣告就能使用的 9 個物件，也就是轉譯後 `_jspService()` 中的區域變數：

| 物件 | 型別 | 作用 |
| --- | --- | --- |
| `request` | `HttpServletRequest` | 請求參數、屬性、header |
| `response` | `HttpServletResponse` | 回應 |
| `out` | `JspWriter` | 輸出到回應的緩衝 Writer |
| `session` | `HttpSession` | 目前使用者的 session（`session="false"` 時不存在） |
| `application` | `ServletContext` | 整個應用共用 |
| `config` | `ServletConfig` | 這個 JSP 的初始化參數 |
| `pageContext` | `PageContext` | 存取其他所有物件與作用域的入口 |
| `page` | `Object`（就是 `this`） | 幾乎不用 |
| `exception` | `Throwable` | 只在 `isErrorPage="true"` 的頁面中存在 |

這些是腳本中使用的。在 EL 中名稱不同，見「EL 與 JSTL」。

## 四種作用域

作用域決定一個屬性（attribute）能活多久、誰看得到：

| 作用域 | 對應物件 | 存活範圍 | 典型用途 |
| --- | --- | --- | --- |
| page | `PageContext` | 目前這個 JSP 頁面 | 頁面內暫存，例如 `<c:set>` |
| request | `HttpServletRequest` | 一次請求，forward 後仍在 | Servlet 傳給 JSP 的資料（**最常用**） |
| session | `HttpSession` | 同一個使用者的多次請求 | 登入資訊、購物車、flash 訊息 |
| application | `ServletContext` | 整個應用程式 | 全域設定、下拉選單的固定選項 |

```java
// Servlet 中設定
req.setAttribute("products", products);                       // request
req.getSession().setAttribute("loginUser", user);             // session
getServletContext().setAttribute("categories", categories);   // application
```

```jsp
<%-- JSP 中讀取：不指定作用域時，依 page → request → session → application 的順序找 --%>
${products}
${loginUser.name}
${categories}

<%-- 明確指定作用域，避免同名屬性互相遮蔽 --%>
${sessionScope.loginUser.name}
```

**選擇作用域的原則：越小越好。**

- 只是這次要顯示的資料，一律放 request。
- 放進 session 的東西會一直占用記憶體直到 session 過期，叢集部署時還要序列化和同步。不要把查詢結果放進 session 來「快取」。
- application 作用域被所有執行緒共用，放進去的物件必須是不可變的或執行緒安全的。

### forward 與 redirect 對作用域的影響

```
forward：瀏覽器 → Servlet ─(伺服器內部轉交)→ JSP → 瀏覽器
          同一個請求，request 屬性還在；網址不變

redirect：瀏覽器 → Servlet → 302 Location: /products
          瀏覽器 → 重新發出 GET /products
          新的請求，舊的 request 屬性全部消失；網址改變
```

```java
req.getRequestDispatcher("/WEB-INF/jsp/product/list.jsp").forward(req, resp);
resp.sendRedirect(req.getContextPath() + "/products");   // 要自己加 context path
```

redirect 後還想顯示「新增成功」之類的訊息，必須暫存在 session，下一個頁面讀完就刪除，這叫 flash 訊息，見「Servlet 與 MVC Model 2」。

## 註解

```jsp
<%-- JSP 註解：轉譯時就被丟棄，不會出現在 HTML 中 --%>
<!-- HTML 註解：會送到瀏覽器，使用者按「檢視原始碼」看得到 -->
<!-- 而且裡面的 EL 仍會執行：${user.password} 會被輸出 -->
```

**不要在 HTML 註解中寫內部資訊或 EL。** 註解掉的程式碼用 `<%-- --%>`。
