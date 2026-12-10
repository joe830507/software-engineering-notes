# 自訂標籤與版型共用

JSTL 不夠用時，JSP 有三種擴充方式：

| 方式 | 用什麼寫 | 適合 |
| --- | --- | --- |
| **Tag File** | JSP 語法（`.tag` 檔） | 版型、分頁、表單欄位等 HTML 元件，**最常用** |
| EL 函式 | Java 靜態方法 + TLD | 格式化、轉換等純計算，例如 `java.time` 格式化 |
| `SimpleTagSupport` | Java 類別 + TLD | 需要複雜 Java 邏輯的標籤，現在很少需要 |

## Tag File

把 `.tag` 檔放在 `/WEB-INF/tags/` 下，不用任何設定就能當標籤使用，檔名就是標籤名：

```jsp
<%@ taglib prefix="t" tagdir="/WEB-INF/tags" %>
<t:layout title="商品列表"> ... </t:layout>     <%-- 對應 /WEB-INF/tags/layout.tag --%>
```

Tag File 中可用的指令：

| 指令 | 用途 |
| --- | --- |
| `<%@ tag body-content="scriptless" %>` | 標籤可以有內容（`empty` 表示不能有內容） |
| `<%@ attribute name="title" required="true" %>` | 宣告屬性，預設型別是 `String` |
| `<%@ attribute name="total" type="java.lang.Integer" %>` | 指定型別 |
| `<%@ attribute name="head" fragment="true" %>` | 片段屬性：呼叫者傳入一段 JSP |
| `<jsp:doBody/>` | 輸出呼叫者寫在標籤之間的內容 |
| `<jsp:invoke fragment="head"/>` | 輸出片段屬性 |

> `web.xml` 的 `include-prelude` 只套用到 `*.jsp`，**Tag File 必須自己宣告 taglib**。

### 案例一：共用版型

這是 Tag File 最重要的用途。舊系統常見每頁都 `include` 一個 header 和 footer，結果 `<html>`、`<body>` 的開始和結束標籤分散在不同檔案，很難維護。用 Tag File 可以把整個版型寫在同一個檔案中。

`/WEB-INF/tags/layout.tag`：

```jsp
<%@ tag body-content="scriptless" pageEncoding="UTF-8" %>
<%@ attribute name="title" required="true" %>
<%@ attribute name="active" %>
<%@ attribute name="head" fragment="true" %>
<%@ attribute name="scripts" fragment="true" %>
<%@ taglib prefix="c" uri="jakarta.tags.core" %>
<%@ taglib prefix="fn" uri="jakarta.tags.functions" %>
<c:set var="ctx" value="${pageContext.request.contextPath}"/>
<!DOCTYPE html>
<html lang="zh-Hant">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${fn:escapeXml(title)} | 商店後台</title>
  <link rel="stylesheet" href="${ctx}/static/css/app.css">
  <jsp:invoke fragment="head"/>
</head>
<body>
  <header class="topbar">
    <a href="${ctx}/" class="logo">商店後台</a>
    <nav>
      <a href="${ctx}/products" class="${active == 'products' ? 'active' : ''}">商品</a>
      <a href="${ctx}/orders" class="${active == 'orders' ? 'active' : ''}">訂單</a>
      <c:if test="${sessionScope.loginUser.admin}">
        <a href="${ctx}/admin/users" class="${active == 'users' ? 'active' : ''}">使用者</a>
      </c:if>
    </nav>
    <c:if test="${not empty sessionScope.loginUser}">
      <form method="post" action="${ctx}/logout" class="logout">
        <span><c:out value="${sessionScope.loginUser.displayName}"/></span>
        <input type="hidden" name="_csrf" value="${sessionScope.csrfToken}">
        <button type="submit">登出</button>
      </form>
    </c:if>
  </header>

  <%-- flash 訊息：顯示一次就刪除 --%>
  <c:if test="${not empty sessionScope.flash}">
    <div class="alert ${sessionScope.flash.type}"><c:out value="${sessionScope.flash.message}"/></div>
    <c:remove var="flash" scope="session"/>
  </c:if>

  <main>
    <jsp:doBody/>
  </main>

  <footer>© 2026 Example Shop</footer>
  <script src="${ctx}/static/js/app.js"></script>
  <jsp:invoke fragment="scripts"/>
</body>
</html>
```

使用方式。只有內容時直接寫在標籤之間：

```jsp
<t:layout title="訂單" active="orders">
  <h1>訂單</h1>
  ...
</t:layout>
```

需要傳入片段時，內容必須改用 `<jsp:body>` 包起來：

```jsp
<t:layout title="商品列表" active="products">
  <jsp:attribute name="head">
    <link rel="stylesheet" href="${pageContext.request.contextPath}/static/css/table.css">
  </jsp:attribute>
  <jsp:attribute name="scripts">
    <script src="${pageContext.request.contextPath}/static/js/product-list.js"></script>
  </jsp:attribute>
  <jsp:body>
    <h1>商品列表</h1>
    ...
  </jsp:body>
</t:layout>
```

### 案例二：分頁元件

`/WEB-INF/tags/pagination.tag`：

```jsp
<%@ tag body-content="empty" pageEncoding="UTF-8" %>
<%@ attribute name="current" required="true" type="java.lang.Integer" %>
<%@ attribute name="total" required="true" type="java.lang.Integer" %>
<%@ attribute name="path" required="true" %>
<%@ attribute name="q" %>
<%@ taglib prefix="c" uri="jakarta.tags.core" %>
<%@ taglib prefix="fn" uri="jakarta.tags.functions" %>
<c:if test="${total > 1}">
  <nav class="pagination">
    <c:forEach var="i" begin="1" end="${total}">
      <c:url var="pageUrl" value="${path}">
        <c:if test="${not empty q}"><c:param name="q" value="${q}"/></c:if>
        <c:param name="p" value="${i}"/>
      </c:url>
      <c:choose>
        <c:when test="${i == current}"><span class="current">${i}</span></c:when>
        <c:otherwise><a href="${fn:escapeXml(pageUrl)}">${i}</a></c:otherwise>
      </c:choose>
    </c:forEach>
  </nav>
</c:if>
```

```jsp
<t:pagination current="${page.number}" total="${page.totalPages}" path="/products" q="${param.q}"/>
```

頁數很多時，可以只顯示目前頁的前後幾頁：把 `begin` 改成 `${current - 2 < 1 ? 1 : current - 2}`，`end` 改成 `${current + 2 > total ? total : current + 2}`。

### 案例三：表單欄位

每個欄位都有標籤、輸入框、錯誤訊息，而且驗證失敗要保留使用者輸入的值。包成元件可以省掉大量重複：

`/WEB-INF/tags/field.tag`：

```jsp
<%@ tag body-content="empty" pageEncoding="UTF-8" %>
<%@ attribute name="name" required="true" %>
<%@ attribute name="label" required="true" %>
<%@ attribute name="value" %>
<%@ attribute name="error" %>
<%@ attribute name="type" %>
<%@ attribute name="required" type="java.lang.Boolean" %>
<%@ taglib prefix="c" uri="jakarta.tags.core" %>
<%@ taglib prefix="fn" uri="jakarta.tags.functions" %>
<div class="field ${not empty error ? 'has-error' : ''}">
  <label for="${name}">${fn:escapeXml(label)}<c:if test="${required}"> *</c:if></label>
  <input id="${name}" name="${name}" type="${empty type ? 'text' : type}"
         value="${fn:escapeXml(value)}" ${required ? 'required' : ''}>
  <c:if test="${not empty error}">
    <p class="error-message"><c:out value="${error}"/></p>
  </c:if>
</div>
```

```jsp
<t:field name="name"  label="商品名稱" value="${form.name}"  error="${errors.name}" required="true"/>
<t:field name="stock" label="庫存"     value="${form.stock}" error="${errors.stock}" type="number"/>
```

## EL 函式

適合「輸入幾個值、回傳一個字串」的純計算。以補上 `java.time` 格式化為例：

```java
package com.example.shop.web;

import java.time.format.DateTimeFormatter;
import java.time.temporal.TemporalAccessor;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

public final class ElFunctions {
    private static final Map<String, DateTimeFormatter> CACHE = new ConcurrentHashMap<>();

    private ElFunctions() {}

    public static String formatDateTime(TemporalAccessor value, String pattern) {
        if (value == null) {
            return "";
        }
        return CACHE.computeIfAbsent(pattern, DateTimeFormatter::ofPattern).format(value);
    }

    /** 0912345678 → 0912***678 */
    public static String maskPhone(String phone) {
        if (phone == null || phone.length() < 7) {
            return phone;
        }
        return phone.substring(0, 4) + "***" + phone.substring(phone.length() - 3);
    }
}
```

`/WEB-INF/tld/shop.tld`（TLD 放在 `WEB-INF` 或其子目錄，或 jar 的 `META-INF` 中，容器會自動掃描；但 `WEB-INF/classes` 與 `WEB-INF/lib` 目錄本身不會被掃描）：

```xml
<?xml version="1.0" encoding="UTF-8"?>
<taglib xmlns="https://jakarta.ee/xml/ns/jakartaee"
        xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
        xsi:schemaLocation="https://jakarta.ee/xml/ns/jakartaee https://jakarta.ee/xml/ns/jakartaee/web-jsptaglibrary_3_0.xsd"
        version="3.0">
    <tlib-version>1.0</tlib-version>
    <short-name>f</short-name>
    <uri>https://example.com/shop/functions</uri>

    <function>
        <name>formatDateTime</name>
        <function-class>com.example.shop.web.ElFunctions</function-class>
        <function-signature>java.lang.String formatDateTime(java.time.temporal.TemporalAccessor, java.lang.String)</function-signature>
    </function>
    <function>
        <name>maskPhone</name>
        <function-class>com.example.shop.web.ElFunctions</function-class>
        <function-signature>java.lang.String maskPhone(java.lang.String)</function-signature>
    </function>
</taglib>
```

```jsp
<%@ taglib prefix="f" uri="https://example.com/shop/functions" %>
訂單時間：${f:formatDateTime(order.createdAt, 'yyyy/MM/dd HH:mm')}
聯絡電話：${f:maskPhone(order.phone)}
```

`uri` 只是一個識別字串，不會真的連網。容器啟動時掃描 TLD，用 `<uri>` 建立對照表。

## SimpleTagSupport（讀懂即可）

需要用 Java 控制輸出時才使用。舊系統可能還會看到更早的 `TagSupport` / `BodyTagSupport`，它們的生命週期複雜（`doStartTag`、`doEndTag` 回傳值決定流程，標籤實例還會被重複使用），新程式一律用 `SimpleTagSupport`：

```java
package com.example.shop.web;

import com.example.shop.model.LoginUser;
import jakarta.servlet.jsp.JspException;
import jakarta.servlet.jsp.PageContext;
import jakarta.servlet.jsp.tagext.SimpleTagSupport;
import java.io.IOException;

public class PermissionTag extends SimpleTagSupport {
    private String role;

    public void setRole(String role) { this.role = role; }

    @Override
    public void doTag() throws JspException, IOException {
        Object user = getJspContext().getAttribute("loginUser", PageContext.SESSION_SCOPE);
        if (user instanceof LoginUser me && role != null && role.equals(me.getRole())
                && getJspBody() != null) {
            getJspBody().invoke(null);   // 輸出標籤內容
        }
    }
}
```

在 TLD 中加上（TLD 的元素有固定順序，`<tag>` 必須放在所有 `<function>` 之前，否則可能無法通過驗證）：

```xml
<tag>
    <name>hasRole</name>
    <tag-class>com.example.shop.web.PermissionTag</tag-class>
    <body-content>scriptless</body-content>
    <attribute>
        <name>role</name>
        <required>true</required>
        <rtexprvalue>true</rtexprvalue>
    </attribute>
</tag>
```

```jsp
<f:hasRole role="ADMIN"><a href="...">刪除</a></f:hasRole>
```

**提醒：在畫面上隱藏按鈕不等於權限控制。** 伺服器端的 Servlet 或 Filter 一定要再檢查一次，否則使用者直接發送請求就能繞過。
