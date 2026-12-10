# 總覽、運作原理與專案建置

## JSP 是什麼

JSP（Jakarta Server Pages，舊稱 JavaServer Pages）是在 HTML 裡嵌入 Java 動態內容的**伺服器端模板技術**。瀏覽器拿到的永遠是純 HTML，JSP 只在伺服器上執行。

它不是獨立的框架，而是建立在 Servlet 規格上：**每個 JSP 最後都會被轉譯並編譯成一個 Servlet**。所以學 JSP 一定要連 Servlet 一起理解，這份筆記也會兩者一起講。

**2026 年的定位**

| 情境 | 建議 |
| --- | --- |
| 維護既有系統（銀行、保險、政府、製造業內部系統） | 仍然大量存在，必須讀得懂、改得動 |
| 新的伺服器端渲染專案 | 優先選 Thymeleaf（Spring Boot 官方支援度最好） |
| 新的前後端分離專案 | 後端只出 REST API，前端用 Vue / React |
| 在 Spring Boot 中使用 | 可行，但有限制（必須打包成 war），見「Spring MVC 整合 JSP」 |

**怎麼使用本系列**

- 本頁：運作原理、版本對照、從零建立可執行的專案。
- 基本語法 → EL 與 JSTL → 自訂標籤：寫頁面需要的全部語法。實務上只需要 EL、JSTL、自訂標籤這三樣，`<% %>` 腳本只需讀得懂。
- Servlet 與 MVC Model 2：JSP 在正規專案中的角色，也就是「只負責顯示」。
- 案例：[商品管理 CRUD](#/frameworks/jsp/case-crud)、[登入與權限](#/frameworks/jsp/case-auth)，提供串接各層的核心實作範例；部分介面、DAO、例外類別與 import 省略，需依案例的初始化清單補齊後才能執行。
- Spring MVC 整合 JSP、常見錯誤與面試題：銜接現代專案與除錯。

> 版本基準：Jakarta EE 10（Pages 3.1、Servlet 6.0、Tomcat 10.1、JSTL 3.0）。Jakarta EE 11（Pages 4.0、Servlet 6.1、Tomcat 11）的差異會個別標註。

## 版本對照

維護舊系統時，先確認是哪個年代的程式，才知道能用哪些語法。

| 平台版本 | JSP / Pages | Servlet | Tomcat | 重點變化 |
| --- | --- | --- | --- | --- |
| J2EE 1.4 | JSP 2.0 | 2.4 | 5.5 | 頁面中可直接使用 EL、Tag File |
| Java EE 5 | JSP 2.1 | 2.5 | 6 | Unified EL |
| Java EE 6 | JSP 2.2 | 3.0 | 7 | `@WebServlet`、`@WebFilter` 註解，可以不寫 `web.xml` |
| Java EE 7 | JSP 2.3 | 3.1 | 8 / 8.5 | EL 3.0：Lambda、方法呼叫、字串串接 `+=` |
| Java EE 8 / Jakarta EE 8 | JSP 2.3 | 4.0 | 9 | HTTP/2、`web.xml` 可設定請求編碼 |
| Jakarta EE 9 / 9.1 | Pages 3.0 | 5.0 | 10.0 | Jakarta EE API 由 `javax.*` 遷移至 `jakarta.*`；Java SE 套件不變 |
| Jakarta EE 10 | Pages 3.1 | 6.0 | 10.1 | `errorOnELNotFound`、JSTL 3.0 短 URI |
| Jakarta EE 11 | Pages 4.0 | 6.1 | 11 | EL 6.0：可用 `${p.name}` 讀取 record 元件 |

**最重要的分水嶺是 Tomcat 9 → 10**：`javax.servlet.*` 改成 `jakarta.servlet.*`。舊的 war 直接丟進 Tomcat 10 會無法執行，必須改 import 與依賴，或使用 Tomcat 官方的 Migration Tool 轉換。Spring Boot 3 以上也一律是 `jakarta.*`。

## 運作原理

### 一個請求的旅程

```
瀏覽器 GET /shop/products
  → Tomcat 接收連線，從執行緒池取一條執行緒
  → Filter 鏈（編碼、登入檢查……）
  → ProductServlet（Controller：查資料、放進 request）
  → RequestDispatcher.forward("/WEB-INF/jsp/product/list.jsp")
  → Jasper（Tomcat 的 JSP 引擎）找到 list_jsp 這個 Servlet
  → list_jsp._jspService() 把 HTML 寫進回應
  → 回應經過 Filter 鏈返回瀏覽器
```

### 轉譯與編譯

JSP 第一次被請求時（或啟動時預先編譯），Jasper 會做兩件事：

1. **轉譯（translation）**：把 `list.jsp` 轉成 Java 原始碼 `list_jsp.java`。
2. **編譯（compilation）**：把 `list_jsp.java` 編譯成 `list_jsp.class` 並載入。

之後的請求直接執行已編譯的類別。開發模式下 Jasper 會檢查 JSP 是否被修改過，有修改就重新轉譯，所以改 JSP 不用重啟伺服器。

例如這段 JSP：

```jsp
<%@ page contentType="text/html; charset=UTF-8" %>
<h1>Hello, ${param.name}</h1>
```

轉譯後的核心大致如下（簡化）：

```java
public final class hello_jsp extends org.apache.jasper.runtime.HttpJspBase {
    public void _jspService(HttpServletRequest request, HttpServletResponse response)
            throws IOException, ServletException {
        response.setContentType("text/html; charset=UTF-8");
        PageContext pageContext = _jspxFactory.getPageContext(this, request, response, null, true, 8192, true);
        JspWriter out = pageContext.getOut();
        HttpSession session = pageContext.getSession();
        ServletContext application = pageContext.getServletContext();

        out.write("<h1>Hello, ");
        out.write((String) PageContextImpl.proprietaryEvaluate("${param.name}", String.class, pageContext, null));
        out.write("</h1>\n");
    }
}
```

這解釋了很多 JSP 的行為：

- 所有 HTML 都變成 `out.write(...)`，所以 JSP 就是「用 HTML 語法寫 Servlet」。
- `request`、`session`、`out` 這些「隱含物件」其實是 `_jspService` 的區域變數。
- JSP 出錯時，錯誤訊息的行號常常指向**轉譯後的 Java 檔**。Tomcat 把這些檔案放在 `$CATALINA_BASE/work/Catalina/localhost/<應用名稱>/org/apache/jsp/`，除錯時可以直接打開看。

### 生命週期

| 階段 | 方法 | 次數 |
| --- | --- | --- |
| 初始化 | `jspInit()` | 載入時一次 |
| 處理請求 | `_jspService()` | 每個請求一次 |
| 銷毀 | `jspDestroy()` | 卸載時一次 |

和 Servlet 一樣，**一個 JSP 在容器中只有一個實例，被多條執行緒同時使用**。這就是為什麼不能在 JSP 中宣告會被修改的成員變數（見「基本語法」的 `<%! %>`）。

## 建立專案

### 目錄結構

標準 Maven war 專案：

```
shop/
├─ pom.xml
└─ src/main/
   ├─ java/com/example/shop/
   │  ├─ web/        ← Servlet、Filter
   │  ├─ service/
   │  ├─ dao/
   │  └─ model/
   ├─ resources/
   └─ webapp/
      ├─ index.jsp               ← 首頁，可直接存取
      ├─ static/css/app.css      ← 靜態資源，可直接存取
      └─ WEB-INF/                ← 瀏覽器無法直接存取
         ├─ web.xml
         ├─ jsp/                 ← 所有頁面放這裡，只能經由 Servlet forward
         │  ├─ product/list.jsp
         │  └─ error/404.jsp
         ├─ jspf/taglibs.jspf    ← 共用片段
         └─ tags/layout.tag      ← 自訂標籤（Tag File）
```

**JSP 放在 `WEB-INF` 底下是最重要的慣例。** 放在外面的 JSP 可以被直接用網址打開，繞過 Servlet，頁面會因為缺少資料而出錯，甚至繞過權限檢查。

### pom.xml

```xml
<project xmlns="http://maven.apache.org/POM/4.0.0"
         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
         xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
    <modelVersion>4.0.0</modelVersion>
    <groupId>com.example</groupId>
    <artifactId>shop</artifactId>
    <version>1.0.0</version>
    <packaging>war</packaging>

    <properties>
        <maven.compiler.release>17</maven.compiler.release>
        <project.build.sourceEncoding>UTF-8</project.build.sourceEncoding>
    </properties>

    <dependencies>
        <!-- 容器（Tomcat）已提供，所以 scope 是 provided -->
        <dependency>
            <groupId>jakarta.servlet</groupId>
            <artifactId>jakarta.servlet-api</artifactId>
            <version>6.0.0</version>
            <scope>provided</scope>
        </dependency>
        <dependency>
            <groupId>jakarta.servlet.jsp</groupId>
            <artifactId>jakarta.servlet.jsp-api</artifactId>
            <version>3.1.1</version>
            <scope>provided</scope>
        </dependency>

        <!-- Tomcat 不內建 JSTL，API 與實作都要自己帶 -->
        <dependency>
            <groupId>jakarta.servlet.jsp.jstl</groupId>
            <artifactId>jakarta.servlet.jsp.jstl-api</artifactId>
            <version>3.0.0</version>
        </dependency>
        <dependency>
            <groupId>org.glassfish.web</groupId>
            <artifactId>jakarta.servlet.jsp.jstl</artifactId>
            <version>3.0.1</version>
        </dependency>

        <!-- 案例使用的資料庫驅動，依實際資料庫替換。
             資料來源由 Tomcat 的 JNDI 連線池建立時，驅動要放在 $CATALINA_HOME/lib，所以這裡是 provided -->
        <dependency>
            <groupId>com.h2database</groupId>
            <artifactId>h2</artifactId>
            <version>2.3.232</version>
            <scope>provided</scope>
        </dependency>
    </dependencies>

    <build>
        <finalName>shop</finalName>
    </build>
</project>
```

常見陷阱：

- **Servlet / JSP API 一定要 `provided`**。打包進 war 會和 Tomcat 自帶的版本衝突。
- **JSTL 不能 `provided`**。Tomcat 只是 Servlet 容器，沒有附 JSTL；少了實作會出現 `The absolute uri ... cannot be resolved`。
- 若部署到完整的 Jakarta EE 伺服器（WildFly、GlassFish、Payara），JSTL 已內建，這時改成 `provided`。

### web.xml

Servlet 3.0 之後可以只用註解，但 JSP 相關的全域設定還是寫在 `web.xml` 最清楚：

```xml
<?xml version="1.0" encoding="UTF-8"?>
<web-app xmlns="https://jakarta.ee/xml/ns/jakartaee"
         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
         xsi:schemaLocation="https://jakarta.ee/xml/ns/jakartaee https://jakarta.ee/xml/ns/jakartaee/web-app_6_0.xsd"
         version="6.0">

    <!-- 所有請求與回應的預設編碼（Servlet 4.0+），取代手寫編碼 Filter -->
    <request-character-encoding>UTF-8</request-character-encoding>
    <response-character-encoding>UTF-8</response-character-encoding>

    <jsp-config>
        <jsp-property-group>
            <url-pattern>*.jsp</url-pattern>
            <page-encoding>UTF-8</page-encoding>
            <!-- 禁止 <% %> 腳本，強迫只用 EL 與 JSTL -->
            <scripting-invalid>true</scripting-invalid>
            <!-- 每個 JSP 開頭自動引入共用的 taglib 宣告 -->
            <include-prelude>/WEB-INF/jspf/taglibs.jspf</include-prelude>
            <!-- 去掉指令產生的空白行 -->
            <trim-directive-whitespaces>true</trim-directive-whitespaces>
        </jsp-property-group>
    </jsp-config>

    <session-config>
        <session-timeout>30</session-timeout>
        <cookie-config>
            <http-only>true</http-only>
            <secure>true</secure>
        </cookie-config>
        <!-- 不要把 session id 放在網址上 -->
        <tracking-mode>COOKIE</tracking-mode>
    </session-config>

    <error-page>
        <error-code>404</error-code>
        <location>/WEB-INF/jsp/error/404.jsp</location>
    </error-page>
    <error-page>
        <exception-type>java.lang.Throwable</exception-type>
        <location>/WEB-INF/jsp/error/500.jsp</location>
    </error-page>
</web-app>
```

`/WEB-INF/jspf/taglibs.jspf`：

```jsp
<%@ page contentType="text/html; charset=UTF-8" %>
<%@ taglib prefix="c"   uri="jakarta.tags.core" %>
<%@ taglib prefix="fmt" uri="jakarta.tags.fmt" %>
<%@ taglib prefix="fn"  uri="jakarta.tags.functions" %>
<%@ taglib prefix="t"   tagdir="/WEB-INF/tags" %>
```

> `secure=true` 代表 Cookie 只在 HTTPS 傳送。本機用 `http://localhost` 開發時，若登入狀態一直遺失，先暫時拿掉這行。

### 第一個頁面：Servlet + JSP

```java
package com.example.shop.web;

import jakarta.servlet.ServletException;
import jakarta.servlet.annotation.WebServlet;
import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.LocalTime;

@WebServlet("/hello")
public class HelloServlet extends HttpServlet {
    @Override
    protected void doGet(HttpServletRequest req, HttpServletResponse resp)
            throws ServletException, IOException {
        String name = req.getParameter("name");
        req.setAttribute("name", name == null || name.isBlank() ? "訪客" : name);
        req.setAttribute("morning", LocalTime.now().getHour() < 12);
        req.getRequestDispatcher("/WEB-INF/jsp/hello.jsp").forward(req, resp);
    }
}
```

`/WEB-INF/jsp/hello.jsp`：

```jsp
<!DOCTYPE html>
<html lang="zh-Hant">
<head><title>Hello</title></head>
<body>
  <h1>${morning ? '早安' : '你好'}，<c:out value="${name}"/></h1>
</body>
</html>
```

因為 `web.xml` 設定了 `include-prelude`，這個檔案不必再寫 `taglib` 宣告。

### 建置與部署

```bash
mvn clean package            # 產生 target/shop.war
cp target/shop.war $CATALINA_HOME/webapps/
$CATALINA_HOME/bin/startup.sh
# 開啟 http://localhost:8080/shop/hello?name=Joe
```

- **Context path 預設等於 war 檔名**，`shop.war` 對應 `/shop`。要部署在根路徑，把檔名改成 `ROOT.war`。
- 開發時多半直接用 IDE（IntelliJ IDEA Ultimate 的 Tomcat 設定、Eclipse 的 Servers 視圖）或 Cargo / Smart Tomcat 外掛啟動，不必手動複製。
- Tomcat 版本必須對應：Pages 3.1 / Servlet 6.0 → Tomcat 10.1；Pages 4.0 / Servlet 6.1 → Tomcat 11。

## 參考資料

- [Jakarta Server Pages 3.1 規格](https://jakarta.ee/specifications/pages/3.1/)
- [Jakarta Server Pages 4.0 規格](https://jakarta.ee/specifications/pages/4.0/)
- [Jakarta Standard Tag Library 3.0 規格](https://jakarta.ee/specifications/tags/3.0/)
- [Jakarta Servlet 6.0 規格](https://jakarta.ee/specifications/servlet/6.0/)
- [Apache Tomcat 版本對照](https://tomcat.apache.org/whichversion.html)
- [Apache Tomcat Jasper 設定](https://tomcat.apache.org/tomcat-10.1-doc/jasper-howto.html)
- [Apache Tomcat Migration Tool for Jakarta EE](https://tomcat.apache.org/download-migration.cgi)
