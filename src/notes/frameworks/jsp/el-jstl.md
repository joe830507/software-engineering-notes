# EL 與 JSTL

現代 JSP 頁面只由三樣東西組成：**HTML、EL（讀資料）、JSTL（流程控制與格式化）**。

## EL（Expression Language）

### 存取資料

```jsp
${product.name}             <%-- 呼叫 getName() --%>
${product.active}           <%-- boolean 屬性呼叫 isActive() --%>
${product.category.name}    <%-- 串接：getCategory().getName() --%>
${product['name']}          <%-- 與 . 相同，屬性名稱是變數或含特殊字元時使用 --%>
${products[0].name}         <%-- List / 陣列 --%>
${stockMap['A-001']}        <%-- Map：key 含 - 時只能用 [] --%>
${stockMap[sku]}            <%-- key 來自變數 sku --%>
```

EL 透過 **JavaBean 慣例**讀取屬性：`${p.name}` 找的是 `public String getName()`，不是欄位本身。常見錯誤：

| 現象 | 原因 |
| --- | --- |
| `PropertyNotFoundException: Property [name] not found on type [...]` | 沒有 public getter，或類別本身不是 public |
| Java record 的 `${p.name}` 失敗 | record 的存取器是 `name()` 不是 `getName()`。EL 6.0（Tomcat 11）起才支援 record；Tomcat 10.1 請寫 `${p.name()}` |
| `${form.new}` 解析失敗 | Tomcat 會檢查屬性名稱是否為合法的 Java 識別字，`new`、`class` 等關鍵字不能用 `.` 存取。改寫成 `${form['new']}` |
| `${map[1]}` 永遠是空的 | EL 的整數常值是 `Long`，`Map<Integer, ...>` 用 `Long` 查不到。改用 `String` key，或讓 Servlet 準備好資料 |

### null 安全

EL 對 null 很寬容：

```jsp
${user.address.city}    <%-- user 或 address 為 null 時輸出空字串，不會 NullPointerException --%>
${order.total + 100}    <%-- total 為 null 時當作 0 --%>
```

好處是頁面不會因為 null 崩潰；壞處是**打錯字也不會報錯**。`${prodcut.name}` 一樣安靜地輸出空字串。Pages 3.1 起可以用 `<%@ page errorOnELNotFound="true" %>` 讓找不到的變數直接拋出例外。但值為 `null` 的屬性也算找不到，舊頁面中大量依賴空字串的寫法會因此出錯，見「基本語法」。

### 運算子

| 類別 | 運算子 | 範例 |
| --- | --- | --- |
| 算術 | `+ - * / div % mod` | `${price * qty}` |
| 比較 | `== eq`、`!= ne`、`< lt`、`> gt`、`<= le`、`>= ge` | `${stock lt 10}` |
| 邏輯 | `&& and`、`\|\| or`、`! not` | `${loggedIn and user.admin}` |
| 空值 | `empty` | `${empty products}` |
| 三元 | `? :` | `${stock > 0 ? '有貨' : '缺貨'}` |
| 字串串接（EL 3.0+） | `+=` | `${'第 ' += currentPage += ' 頁'}` |

幾個陷阱：

- **`+` 只做數字加法。** `${'a' + 'b'}` 會嘗試把字串轉成數字而拋出例外；串接字串用 `+=`，或直接在 HTML 中並排寫 `${a}${b}`。
- **`/` 的結果是浮點數。** `${5 / 2}` 是 `2.5`，不是 Java 的 `2`。要整數請用 `<fmt:formatNumber>` 或在 Servlet 先算好。
- **`empty` 很好用**：`null`、空字串、空集合、空 Map、空陣列都是 `true`。判斷「有沒有資料」一律用 `empty` 而不是 `== null`。
- **字母運算子**（`lt`、`gt`、`and`）在 XML 格式的 JSP（`.jspx`）中是必要的，因為 `<` 會破壞 XML。一般 JSP 兩種都可以用。

### 方法呼叫（EL 2.2+）

```jsp
${products.size()}
${user.hasRole('ADMIN')}
${order.createdAt.format(dateTimeFormatter)}
```

能呼叫方法很方便，但不要因此把業務邏輯寫進頁面。原則：**頁面只呼叫「沒有副作用、只為了顯示」的方法**。

EL 3.0 還支援 Lambda 與集合操作（`${products.stream().filter(p -> p.price > 100).toList()}`），但這是 EL 自己的 stream 實作，不是 Java 的；可讀性也差。過濾、排序請在 Servlet 或 Service 做完。

### EL 隱含物件

和腳本的隱含物件不同：

| 物件 | 內容 | 範例 |
| --- | --- | --- |
| `pageScope`、`requestScope`、`sessionScope`、`applicationScope` | 各作用域的屬性 Map | `${sessionScope.loginUser}` |
| `param` | 請求參數（單一值） | `${param.q}` |
| `paramValues` | 請求參數（多值陣列） | `${paramValues.tag[0]}` |
| `header`、`headerValues` | 請求 header | `${header['User-Agent']}` |
| `cookie` | Cookie Map，值是 `Cookie` 物件 | `${cookie.theme.value}` |
| `initParam` | `web.xml` 的 `context-param` | `${initParam.siteName}` |
| `pageContext` | `PageContext`，可再取得 request 等物件 | `${pageContext.request.contextPath}` |

最常用的是 `${pageContext.request.contextPath}`，用來產生不受部署路徑影響的網址：

```jsp
<link rel="stylesheet" href="${pageContext.request.contextPath}/static/css/app.css">
```

## JSTL

JSTL（Jakarta Standard Tag Library）是標準標籤庫，分成五組：

| 前綴 | URI（JSTL 3.0） | 舊 URI（仍可用） | 內容 |
| --- | --- | --- | --- |
| `c` | `jakarta.tags.core` | `http://java.sun.com/jsp/jstl/core` | 流程控制、變數、網址 |
| `fmt` | `jakarta.tags.fmt` | `http://java.sun.com/jsp/jstl/fmt` | 數字、日期格式化、多國語言 |
| `fn` | `jakarta.tags.functions` | `http://java.sun.com/jsp/jstl/functions` | 字串函式 |
| `sql` | `jakarta.tags.sql` | `http://java.sun.com/jsp/jstl/sql` | 在頁面中查資料庫，**不要用** |
| `x` | `jakarta.tags.xml` | `http://java.sun.com/jsp/jstl/xml` | XML 處理，很少用 |

舊系統中看到 `http://java.sun.com/jsp/jstl/core` 不必急著改，JSTL 3.0 仍然支援。

### c:out 與輸出跳脫

```jsp
<c:out value="${product.name}"/>
<c:out value="${product.description}" default="（尚無說明）"/>
```

`<c:out>` 預設會跳脫 HTML 特殊字元（`< > & ' "`），**直接寫 `${}` 則不會**。這是 JSP 最重要的安全知識：

```jsp
<%-- 假設使用者把名稱填成 <script>alert(1)</script> --%>
<p>${product.name}</p>                       <%-- 危險：腳本會被執行 --%>
<p><c:out value="${product.name}"/></p>      <%-- 安全：輸出 &lt;script&gt;... --%>
<p>${fn:escapeXml(product.name)}</p>         <%-- 安全：同上，適合寫在屬性中 --%>
<input name="name" value="${fn:escapeXml(product.name)}">
```

**規則：只要內容可能來自使用者輸入，就用 `<c:out>` 或 `fn:escapeXml()`。** 數字、日期、系統產生的列舉值可以直接用 `${}`。

HTML 跳脫只在 HTML 內容與加了引號的屬性中有效。把資料放進 `<script>` 中需要另外處理，最安全的做法是放進 `data-` 屬性，再由 JavaScript 讀取：

```jsp
<div id="chart" data-product-id="${product.id}" data-name="${fn:escapeXml(product.name)}"></div>
<script>
  const el = document.getElementById('chart');
  const name = el.dataset.name;   // 不會被當成程式碼執行
</script>
```

### c:set 與 c:remove

```jsp
<c:set var="isAdmin" value="${loginUser.role == 'ADMIN'}"/>              <%-- 預設 page 作用域 --%>
<c:set var="lastSearch" value="${param.q}" scope="session"/>
<c:set target="${cart}" property="coupon" value="${param.coupon}"/>       <%-- 呼叫 cart.setCoupon() --%>
<c:remove var="flash" scope="session"/>
```

### c:if 與 c:choose

```jsp
<c:if test="${loginUser.role == 'ADMIN'}">
  <a href="${pageContext.request.contextPath}/admin">後台</a>
</c:if>

<c:choose>
  <c:when test="${product.stock == 0}"><span class="badge red">缺貨</span></c:when>
  <c:when test="${product.stock lt 10}"><span class="badge orange">剩 ${product.stock} 件</span></c:when>
  <c:otherwise><span class="badge green">有貨</span></c:otherwise>
</c:choose>
```

JSTL 沒有 `else`。只有兩種情況也要用 `c:choose`，不要寫兩個相反的 `c:if`。

### c:forEach

```jsp
<table>
  <c:forEach var="p" items="${products}" varStatus="s">
    <tr class="${s.index % 2 == 0 ? 'even' : 'odd'}">
      <td>${s.count}</td>
      <td><c:out value="${p.name}"/></td>
      <td>${p.price}</td>
    </tr>
  </c:forEach>
</table>

<%-- 數字迴圈：分頁按鈕 --%>
<c:forEach var="i" begin="1" end="${totalPages}">
  <a href="?page=${i}" class="${i == currentPage ? 'active' : ''}">${i}</a>
</c:forEach>

<%-- 走訪 Map：每個元素是 Map.Entry --%>
<c:forEach var="entry" items="${stockMap}">
  ${entry.key}：${entry.value}
</c:forEach>
```

`varStatus` 提供的屬性：

| 屬性 | 意義 |
| --- | --- |
| `index` | 從 0 開始的索引 |
| `count` | 從 1 開始的計數 |
| `first` / `last` | 是否為第一個 / 最後一個 |
| `current` | 目前元素 |

`items` 支援 `Collection`、陣列、`Map`、`Iterator`、`Enumeration`，以及逗號分隔的字串。

### c:url

```jsp
<c:url var="searchUrl" value="/products">
  <c:param name="q" value="${param.q}"/>
  <c:param name="page" value="${currentPage + 1}"/>
</c:url>
<a href="${fn:escapeXml(searchUrl)}">下一頁</a>
```

`<c:url>` 做三件事：

1. 開頭是 `/` 時自動加上 context path（`/shop/products`）。
2. `<c:param>` 的值會做 URL 編碼，中文和 `&` 都不會出錯。
3. 瀏覽器停用 Cookie 時，加上 `;jsessionid=...`（「總覽」的 `web.xml` 設定 `tracking-mode` 為 `COOKIE`，就不會發生）。

### fmt：數字與日期

```jsp
<fmt:setLocale value="zh_TW"/>

<fmt:formatNumber value="${p.price}" type="currency" currencySymbol="NT$" maxFractionDigits="0"/>  <%-- NT$1,200 --%>
<fmt:formatNumber value="${p.price}" pattern="#,##0.00"/>                                          <%-- 1,200.00 --%>
<fmt:formatNumber value="${rate}" type="percent" maxFractionDigits="1"/>                           <%-- 12.5% --%>

<fmt:formatDate value="${legacyDate}" pattern="yyyy/MM/dd HH:mm"/>
```

**`<fmt:formatDate>` 只接受 `java.util.Date`，不支援 `LocalDate`、`LocalDateTime`。** 這是新專案最常遇到的問題，三種解法：

```java
// 解法一：在 ServletContextListener 中放一個共用的 formatter（DateTimeFormatter 是執行緒安全的）
sce.getServletContext().setAttribute("dtf", DateTimeFormatter.ofPattern("yyyy/MM/dd HH:mm"));
```

```jsp
${order.createdAt.format(dtf)}
```

```java
// 解法二：在 model 或 view model 提供顯示用的 getter
public String getCreatedAtText() {
    return createdAt.format(DateTimeFormatter.ofPattern("yyyy/MM/dd HH:mm"));
}
```

解法三是自訂 EL 函式 `${f:formatDateTime(order.createdAt, 'yyyy/MM/dd')}`，寫法見「自訂標籤與版型共用」。

### fmt：多國語言

`src/main/resources/messages_zh_TW.properties`：

```properties
product.title=商品列表
product.stock.low=庫存只剩 {0} 件
```

```jsp
<fmt:setBundle basename="messages"/>
<h1><fmt:message key="product.title"/></h1>
<fmt:message key="product.stock.low">
  <fmt:param value="${p.stock}"/>
</fmt:message>
```

Java 9 起 `.properties` 預設以 UTF-8 讀取，可以直接寫中文，不必再用 `native2ascii` 轉成 `\uXXXX`。

### fn：字串函式

| 函式 | 範例 | 結果 |
| --- | --- | --- |
| `fn:length` | `${fn:length(products)}` | 集合或字串長度 |
| `fn:escapeXml` | `${fn:escapeXml(name)}` | 跳脫 HTML |
| `fn:contains` / `fn:containsIgnoreCase` | `${fn:contains(tags, 'sale')}` | `true` / `false` |
| `fn:startsWith` / `fn:endsWith` | `${fn:endsWith(file, '.pdf')}` | |
| `fn:substring` | `${fn:substring(desc, 0, 50)}` | 截斷，超出長度不會拋出例外 |
| `fn:toUpperCase` / `fn:toLowerCase` / `fn:trim` | | |
| `fn:replace` | `${fn:replace(text, newline, '<br>')}` | 取代 |
| `fn:split` / `fn:join` | `${fn:join(names, ', ')}` | `join` 只接受 `String[]`，不接受 `List` |

用 `fn:replace` 把換行換成 `<br>` 時，必須**先跳脫再取代**，否則 `<br>` 以外的 HTML 也會被執行：

```java
// EL 字串常值無法表示換行字元，先在 ServletContextListener 放一個共用屬性
sce.getServletContext().setAttribute("newline", "\n");
```

```jsp
${fn:replace(fn:escapeXml(product.description), newline, '<br>')}
```

更簡單的做法是用 CSS `white-space: pre-line`，直接輸出 `<c:out>` 即可保留換行。

### 不要用的標籤

| 標籤 | 為什麼 |
| --- | --- |
| `<sql:query>`、`<sql:update>` | 在頁面中寫 SQL，沒有交易控制，完全違反分層 |
| `<c:import url="https://...">` | 在渲染頁面時發出 HTTP 請求，外部服務慢時整頁卡住；若網址來自使用者還有 SSRF 風險 |
| `<c:redirect>` | 頁面已開始輸出後就無法 redirect，應由 Servlet 決定 |
| `<c:catch>` | 吞掉例外，讓錯誤更難發現 |
