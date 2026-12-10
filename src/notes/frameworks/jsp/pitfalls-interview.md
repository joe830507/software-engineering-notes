# 常見錯誤、維護舊系統與面試題

## 錯誤訊息對照

| 錯誤 | 原因 | 解法 |
| --- | --- | --- |
| `The absolute uri: [jakarta.tags.core] cannot be resolved` | 缺少 JSTL 實作 jar，或 JSTL 版本與 URI 不符 | 加入 `org.glassfish.web:jakarta.servlet.jsp.jstl`；JSTL 1.2 只認得舊 URI `http://java.sun.com/jsp/jstl/core` |
| `ClassNotFoundException: javax.servlet.http.HttpServlet` | `javax` 版本的程式跑在 Tomcat 10 以上 | 改成 `jakarta.*`，或用 Tomcat Migration Tool |
| `ClassCastException`，涉及 `jakarta.servlet` 的同名類別 | war 中帶了 Servlet API jar，與 Tomcat 自帶的衝突 | Servlet、JSP API 改成 `provided` |
| `PropertyNotFoundException: Property [xxx] not found on type [...]` | 沒有 public getter、類別不是 public、record 在 EL 5.0 以下 | 補 getter，或改用 `${p.xxx()}` |
| 頁面上 `${p.name}` 原樣顯示 | `isELIgnored` 為 `true`，常見於 `web.xml` 宣告為 Servlet 2.3 以下的舊專案 | 升級 `web.xml` 的版本宣告，或 `<%@ page isELIgnored="false" %>` |
| `IllegalStateException: Cannot forward after response has been committed` | forward / redirect 後沒有 `return`，又執行了一次；或輸出超過緩衝區後才 forward | 每個 forward、redirect、sendError 後立即 `return` |
| `getOutputStream() has already been called for this response` | 在 JSP 中輸出檔案，或 Servlet 用了 `getOutputStream` 又 forward 到 JSP | 檔案下載直接在 Servlet 中處理，不經過 JSP |
| 中文亂碼（畫面） | 缺少 `contentType="text/html; charset=UTF-8"` | `web.xml` 的 `jsp-property-group` 設定 `page-encoding`，並用 `include-prelude` 統一 page 指令 |
| 中文亂碼（表單送出） | 沒設定請求編碼，Tomcat 預設以 ISO-8859-1 解析 POST | `web.xml` 加 `<request-character-encoding>UTF-8</request-character-encoding>` |
| 中文亂碼（GET 參數） | Tomcat 7 以前 Connector 的 `URIEncoding` 預設不是 UTF-8 | `server.xml` 的 Connector 加 `URIEncoding="UTF-8"`（Tomcat 8 起預設即為 UTF-8） |
| `${x}` 一直是空的但沒有錯誤 | 變數名稱打錯、作用域不對、同名屬性被較小的作用域遮蔽 | 開啟 `errorOnELNotFound`；用 `${requestScope.x}` 明確指定作用域 |
| `JasperException: Unable to compile class for JSP` | JSP 中的 Java 語法錯誤；或 `_jspService` 超過 64KB 的方法大小上限 | 看錯誤指出的行號；超大 JSP 拆成多個 Tag File 或 `jsp:include` |
| 修改 JSP 後畫面沒變 | Jasper 的 `development` 設為 `false`（正式環境常見），或被 `<%@ include %>` 的檔案沒被偵測到 | 開發環境保持 `development=true`；清除 `work` 目錄 |

## 效能

| 問題 | 說明 |
| --- | --- |
| 第一次請求很慢 | 第一次存取時才轉譯與編譯。正式環境可用 Tomcat 的 `jspc`（Ant 任務）在建置時預先編譯，或部署後先打一輪暖機請求 |
| 每次請求都檢查檔案是否修改 | Jasper 的 `development=true` 會檢查。正式環境在 Tomcat 的 `conf/web.xml` 中對 `jsp` Servlet 設定 `development=false` |
| 頁面中查資料庫 | `<sql:query>` 或腳本中的 JDBC，每次渲染都查詢，還可能 N+1。資料一律由 Servlet 準備好 |
| 大量空白 | 每個指令、標籤留下一行空白。開啟 `trimDirectiveWhitespaces`，或在 Tomcat 設定 `trimSpaces` |
| session 太大 | 把查詢結果、大物件放進 session。叢集時每次都要序列化複製 |

## 維護舊系統的步驟

接手一個 JSP 系統時：

1. **確認版本**：`web.xml` 的 `version` 屬性、`javax` 還是 `jakarta`、Tomcat 版本、JDK 版本、是否用 Struts 1 / Struts 2 / Spring MVC。
2. **找入口**：`web.xml` 的 `servlet-mapping`、`filter-mapping`、`welcome-file-list`；有框架時看 `struts-config.xml`、`struts.xml`、Spring 的 Controller。
3. **從網址追到程式**：網址 → 對應的 Servlet / Action → 它 forward 到哪個 JSP → JSP 引入了哪些檔案。
4. **標記風險**：搜尋 `<%=`（未跳脫輸出）、`<%!`（共用狀態）、`<sql:`、`Statement`（SQL 注入）、直接用 `${param.xxx}` 輸出的地方。
5. **小步重構**：一次改一頁，先把腳本中的查詢搬到 Servlet，再把顯示邏輯改成 JSTL。每改一頁就對照畫面確認。

常見的舊框架：

| 框架 | 特徵 | 現況 |
| --- | --- | --- |
| Struts 1 | `*.do`、`ActionForm`、`<html:form>`、`<bean:write>` 標籤 | 2013 年停止維護，有已知漏洞，應優先遷移 |
| Struts 2 | `*.action`、`<s:property>`、OGNL 運算式 | 仍在維護，但 OGNL 曾多次出現遠端程式碼執行漏洞，必須持續更新 |
| Spring MVC + JSP | `@Controller`、`<form:form>` | 可逐步遷移到 Thymeleaf 或前後端分離 |

## 面試題

### JSP 和 Servlet 有什麼關係？

JSP 會被容器（Tomcat 的 Jasper）轉譯成 Java 原始碼，再編譯成 Servlet。本質上 JSP 就是「用 HTML 語法寫的 Servlet」：HTML 變成 `out.write()`，EL 變成運算式求值，隱含物件是 `_jspService()` 的區域變數。分工上 Servlet 適合處理邏輯，JSP 適合產生 HTML。

### JSP 的生命週期？

轉譯 → 編譯 → 載入類別 → 建立實例 → `jspInit()` → 每個請求呼叫 `_jspService()` → 卸載時 `jspDestroy()`。轉譯和編譯只在第一次請求（或 JSP 被修改）時發生。

### `<%@ include %>` 和 `<jsp:include>` 的差別？

前者在轉譯時把檔案內容合併，成為同一個 Servlet，可共用變數；後者在請求時呼叫另一個獨立的資源，可以傳參數，被引入的頁面修改後立即生效。

### forward 和 redirect 的差別？

| 面向 | forward | redirect |
| --- | --- | --- |
| 發生在 | 伺服器內部 | 瀏覽器重新發送請求 |
| 請求次數 | 1 | 2 |
| 網址列 | 不變 | 變成新網址 |
| request 屬性 | 保留 | 消失 |
| 可否到外部網站 | 不行 | 可以 |
| 典型用途 | Controller 交給 View | 表單送出後（PRG） |

### 四種作用域？

page、request、session、application，存活範圍依序變大。EL 找變數時依這個順序搜尋。原則是用最小的作用域。

### 九個隱含物件？

`request`、`response`、`out`、`session`、`application`、`config`、`pageContext`、`page`、`exception`（只在 `isErrorPage="true"` 的頁面中）。

### 為什麼不建議在 JSP 中寫 Java 程式碼？

職責混亂（畫面中寫業務邏輯）、無法測試、可讀性差、`<%= %>` 不跳脫造成 XSS、`<%! %>` 宣告的成員變數被所有請求共用而有執行緒安全問題。應改用 MVC Model 2 加上 EL / JSTL。

### Servlet 是執行緒安全的嗎？

不是。容器對每個 Servlet 只建立一個實例，多個請求同時在不同執行緒中呼叫 `service()`。所以不能有可變的成員變數，請求相關的資料要用區域變數或 request 屬性。

### JSP 如何防止 XSS？

使用者資料用 `<c:out>` 或 `fn:escapeXml()` 輸出，不直接用 `${}` 或 `<%= %>`。放進 JavaScript 的資料改用 `data-` 屬性傳遞。再加上 `Content-Security-Policy` header 作為第二層防護。Spring 的表單標籤預設會跳脫。

### JSP 中的 EL 遇到 null 會怎樣？

不會拋出 `NullPointerException`，而是輸出空字串（算術中當作 0）。好處是頁面穩定，壞處是錯誤被隱藏。Pages 3.1 起可用 `errorOnELNotFound` 讓找不到的變數拋出例外。

### session 是怎麼運作的？如何防止 session 被劫持？

伺服器為每個使用者建立 `HttpSession`，把 id 放在名為 `JSESSIONID` 的 Cookie 中，之後的請求用這個 id 找回 session。防護：Cookie 設定 `HttpOnly`（JavaScript 讀不到）、`Secure`（只走 HTTPS）、`SameSite`；不使用網址重寫；登入後呼叫 `changeSessionId()` 防止 session fixation；登出時 `invalidate()`；設定合理的逾時。

### Filter、Servlet、Listener 的差別？

Servlet 處理請求並產生回應；Filter 包在 Servlet 外圍，處理共通的前置與後置工作，可以中斷請求；Listener 監聽容器事件（應用啟動、session 建立、屬性變更），不處理請求本身。

### 為什麼 Spring Boot 不推薦 JSP？

JSP 必須打包成 war、不支援可執行 jar；部分內嵌容器不支援；需要轉譯與編譯；`${}` 預設不跳脫。Thymeleaf 是自然模板（可以直接用瀏覽器開啟），與 Spring 整合度更好，預設跳脫輸出。

### 為什麼 Tomcat 10 跑不了舊的 war？

Jakarta EE 9 將其所屬的 Java EE API 套件由 `javax.*` 改名為 `jakarta.*`。Tomcat 10 實作的是 `jakarta.servlet`，編譯時依賴 `javax.servlet` 的類別無法載入。Java SE 的 `javax.sql`、`javax.crypto` 不在改名範圍內，不能全域替換所有 `javax`。詳見 [Tomcat 官方遷移說明](https://tomcat.apache.org/migration-10.html)。

## 速查

```jsp
<%-- 頁面骨架 --%>
<t:layout title="標題" active="menu">
  <c:set var="ctx" value="${pageContext.request.contextPath}"/>
  ...
</t:layout>

<%-- 輸出 --%>
<c:out value="${user.name}"/>                     使用者資料
${product.price}                                  數字、系統值
${fn:escapeXml(value)}                            屬性中

<%-- 條件與迴圈 --%>
<c:if test="${not empty list}">...</c:if>
<c:choose><c:when test="...">...</c:when><c:otherwise>...</c:otherwise></c:choose>
<c:forEach var="x" items="${list}" varStatus="s">${s.count}</c:forEach>

<%-- 網址 --%>
<a href="${ctx}/products/edit?id=${p.id}">
<c:url var="u" value="/search"><c:param name="q" value="${q}"/></c:url>

<%-- 格式化 --%>
<fmt:formatNumber value="${price}" pattern="#,##0"/>
${dateTime.format(dtf)}                           java.time

<%-- 表單 --%>
<form method="post" action="${ctx}/save">
  <input type="hidden" name="_csrf" value="${sessionScope.csrfToken}">
</form>
```

```java
// Servlet
req.setAttribute("x", value);
req.getRequestDispatcher("/WEB-INF/jsp/x.jsp").forward(req, resp); return;
resp.sendRedirect(req.getContextPath() + "/x"); return;
resp.sendError(404); return;
```
