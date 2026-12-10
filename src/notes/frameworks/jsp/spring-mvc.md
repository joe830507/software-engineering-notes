# Spring MVC 整合 JSP

很多系統是「Spring MVC + JSP」：Controller 換成 Spring，畫面仍然是 JSP。這一頁說明如何在 Spring Boot 中使用 JSP、Spring 提供的表單標籤，以及遷移到 Thymeleaf 的對照。

## 手寫 Model 2 與 Spring MVC 對照

| 手寫 Servlet（前幾頁的案例） | Spring MVC |
| --- | --- |
| `@WebServlet("/products/*")` + `switch (pathInfo)` | `@Controller` + `@GetMapping` / `@PostMapping` |
| `req.getParameter("p")` + 手動轉型與預設值 | `@RequestParam(defaultValue = "1") int p` |
| `req.setAttribute("page", ...)` | `model.addAttribute("page", ...)` |
| `forward("/WEB-INF/jsp/product/list.jsp")` | `return "product/list"`，由 `ViewResolver` 補上前後綴 |
| `resp.sendRedirect(ctx + "/products")` | `return "redirect:/products"`，自動加 context path |
| session 中的 `Flash` 自己刪除 | `RedirectAttributes.addFlashAttribute()` |
| `ProductForm.from(req)` + `validate()` | `@Valid @ModelAttribute` + `BindingResult` |
| `AppInitializer` 手動組裝 Service | IoC 容器與建構子注入 |
| `CsrfFilter`、`AuthFilter` | Spring Security |

## 在 Spring Boot 中使用 JSP 的限制

Spring Boot 官方文件明確列出 JSP 的限制，選型前先確認：

| 限制 | 說明 |
| --- | --- |
| **必須打包成 war** | 可執行 jar 中的 JSP 不會被找到。可執行 war（`java -jar app.war`）或部署到外部 Tomcat 都可以 |
| 只能用 Tomcat 或 Jetty | Undertow 不支援 JSP（Spring Boot 4 也已移除 Undertow） |
| 自訂 `error.jsp` 不會取代 `/error` | 自訂錯誤頁請用 `src/main/resources/public/error/404.html` 這類靜態頁，或自己寫 `ErrorController` |

這些限制是 Spring 官方推薦 Thymeleaf 的原因。**既有的 JSP 系統升級到 Spring Boot 時可以繼續用 JSP；新系統不建議。**

## 專案設定

### pom.xml

```xml
<packaging>war</packaging>

<dependencies>
    <!-- Spring Boot 4 起改名為 spring-boot-starter-webmvc；舊的 spring-boot-starter-web 仍可用，但已棄用、未來會移除。Spring Boot 3 用 spring-boot-starter-web -->
    <dependency>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-starter-web</artifactId>
    </dependency>
    <dependency>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-starter-validation</artifactId>
    </dependency>

    <!-- 部署到外部 Tomcat 時由 Tomcat 提供；可執行 war 會把它放在 WEB-INF/lib-provided -->
    <dependency>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-starter-tomcat</artifactId>
        <scope>provided</scope>
    </dependency>
    <!-- JSP 引擎 Jasper -->
    <dependency>
        <groupId>org.apache.tomcat.embed</groupId>
        <artifactId>tomcat-embed-jasper</artifactId>
        <scope>provided</scope>
    </dependency>
    <!-- JSTL，版本由 Spring Boot 管理 -->
    <dependency>
        <groupId>jakarta.servlet.jsp.jstl</groupId>
        <artifactId>jakarta.servlet.jsp.jstl-api</artifactId>
    </dependency>
    <dependency>
        <groupId>org.glassfish.web</groupId>
        <artifactId>jakarta.servlet.jsp.jstl</artifactId>
    </dependency>
</dependencies>
```

### 主程式

```java
@SpringBootApplication
public class ShopApplication extends SpringBootServletInitializer {

    // 部署到外部 Tomcat 時，由這裡啟動 Spring
    @Override
    protected SpringApplicationBuilder configure(SpringApplicationBuilder builder) {
        return builder.sources(ShopApplication.class);
    }

    // 用 java -jar 或 IDE 執行時，由這裡啟動
    public static void main(String[] args) {
        SpringApplication.run(ShopApplication.class, args);
    }
}
```

### application.properties

```properties
spring.mvc.view.prefix=/WEB-INF/jsp/
spring.mvc.view.suffix=.jsp
```

JSP 放在 `src/main/webapp/WEB-INF/jsp/`，**不是** `src/main/resources/templates/`。Tag File 同樣放在 `src/main/webapp/WEB-INF/tags/`。

> 在 IntelliJ IDEA 直接執行 `main()` 卻找不到 JSP（404）時，把執行設定的 Working directory 改成 `$MODULE_WORKING_DIR$`，或改用 `mvn spring-boot:run`。

## Controller

用 Spring MVC 改寫「案例：商品管理 CRUD」：

```java
@Controller
@RequestMapping("/products")
public class ProductController {
    private final ProductService service;

    public ProductController(ProductService service) {
        this.service = service;
    }

    @GetMapping
    public String list(@RequestParam(required = false) String q,
                       @RequestParam(defaultValue = "1") int p,
                       Model model) {
        model.addAttribute("page", service.search(q, p));
        model.addAttribute("q", q);
        return "product/list";                         // → /WEB-INF/jsp/product/list.jsp
    }

    @GetMapping("/new")
    public String create(Model model) {
        model.addAttribute("form", new ProductForm());
        return "product/form";
    }

    @GetMapping("/edit")
    public String edit(@RequestParam long id, Model model) {
        Product product = service.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        model.addAttribute("form", ProductForm.from(product));
        return "product/form";
    }

    @PostMapping("/save")
    public String save(@Valid @ModelAttribute("form") ProductForm form,
                       BindingResult result,
                       RedirectAttributes redirect) {
        if (result.hasErrors()) {
            return "product/form";                     // 驗證失敗：直接回到表單，錯誤與輸入都還在
        }
        service.save(form.toProduct());
        redirect.addFlashAttribute("flash", new Flash("success", "已儲存：" + form.getName()));
        return "redirect:/products";                   // PRG
    }

    @PostMapping("/delete")
    public String delete(@RequestParam long id, RedirectAttributes redirect) {
        if (id <= 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
        if (!service.delete(id)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        }
        redirect.addFlashAttribute("flash", new Flash("success", "已刪除"));
        return "redirect:/products";
    }
}
```

`addFlashAttribute` 的值在 redirect 後的下一個請求中會出現在 **model（request 作用域）**，不是 session。所以版型中的 flash 要改成：

```jsp
<c:if test="${not empty flash}">
  <div class="alert ${flash.type}"><c:out value="${flash.message}"/></div>
</c:if>
```

也不需要 `<c:remove>`，Spring 用過就會自動清除。版型中的登出表單同樣要改：手寫版的 `_csrf` 與 `sessionScope.csrfToken` 換成 Spring Security 的 `<sec:csrfInput/>`（見下方）。

### 表單物件改用 Bean Validation

```java
public class ProductForm {
    private Long id;

    @NotBlank(message = "請輸入商品名稱")
    @Size(max = 100, message = "商品名稱不可超過 100 字")
    private String name;

    @NotNull(message = "請輸入價格")
    @DecimalMin(value = "0", message = "價格不可為負數")
    @Digits(integer = 8, fraction = 2, message = "最多兩位小數")
    private BigDecimal price;

    @NotNull(message = "請輸入庫存")
    @Min(value = 0, message = "庫存不可為負數")
    private Integer stock;

    @Size(max = 2000)
    private String description;

    public boolean isNew() { return id == null; }

    // getter、setter、from(Product)、toProduct() 省略
}
```

手寫版本為了保留 `abc` 這種錯誤輸入，把欄位都宣告成 `String`。Spring 不需要：型別轉換失敗時，`BindingResult` 會記錄 `typeMismatch` 錯誤**和使用者原本的輸入**，表單標籤會把原始輸入顯示回去。

轉換失敗的訊息預設是英文的例外說明，在 `src/main/resources/messages.properties` 中改成中文：

```properties
typeMismatch.java.math.BigDecimal=請輸入正確的數字
typeMismatch.java.lang.Integer=請輸入整數
```

## Spring 表單標籤

```jsp
<%@ taglib prefix="form" uri="http://www.springframework.org/tags/form" %>
<%@ taglib prefix="spring" uri="http://www.springframework.org/tags" %>
```

改寫表單頁，欄位與上面的 `ProductForm` 一致：

```jsp
<t:layout title="${form['new'] ? '新增商品' : '編輯商品'}" active="products">
  <form:form modelAttribute="form" servletRelativeAction="/products/save" method="post">
    <form:hidden path="id"/>

    <div class="field">
      <form:label path="name" cssErrorClass="error">商品名稱 *</form:label>
      <form:input path="name" cssErrorClass="invalid"/>
      <form:errors path="name" cssClass="error-message" element="p"/>
    </div>

    <div class="field">
      <form:label path="price">價格 *</form:label>
      <form:input path="price" cssErrorClass="invalid"/>
      <form:errors path="price" cssClass="error-message" element="p"/>
    </div>

    <div class="field">
      <form:label path="stock">庫存 *</form:label>
      <form:input path="stock" cssErrorClass="invalid"/>
      <form:errors path="stock" cssClass="error-message" element="p"/>
    </div>

    <div class="field">
      <form:label path="description">說明</form:label>
      <form:textarea path="description" rows="5"/>
      <form:errors path="description" cssClass="error-message" element="p"/>
    </div>

    <button type="submit">儲存</button>
  </form:form>
</t:layout>
```

| 標籤 | 作用 |
| --- | --- |
| `<form:form modelAttribute="form">` | 綁定 model 中的 `form` 物件。`servletRelativeAction` 會自動加上 context path |
| `<form:input path="name">` | 產生 `name="name"`，`value` 自動帶入目前的值（或驗證失敗時的原始輸入），**自動 HTML 跳脫** |
| `<form:errors path="name">` | 該欄位的錯誤訊息；`path="*"` 顯示全部 |
| `cssErrorClass` | 欄位有錯時改用的 class |
| `<form:select>` + `<form:options>` | 下拉選單，自動選取目前的值 |
| `<form:checkbox>` / `<form:checkboxes>` / `<form:radiobuttons>` | 自動勾選，並處理「未勾選時不會送出參數」的問題 |

**CSRF 自動處理**：專案有 Spring Security 時，`<form:form>` 會自動加入 CSRF 的隱藏欄位。用一般 `<form>` 的話要自己加：

```jsp
<input type="hidden" name="${_csrf.parameterName}" value="${_csrf.token}">
```

### spring:message 與 spring:url

```jsp
<spring:message code="product.title"/>
<spring:message code="product.stock.low" arguments="${p.stock}"/>
<spring:url value="/products/edit" var="editUrl"><spring:param name="id" value="${p.id}"/></spring:url>
```

`spring:message` 使用 Spring 的 `MessageSource`（`messages.properties`），和 Controller、驗證訊息共用同一份設定，比 JSTL 的 `fmt:message` 更適合 Spring 專案。

### Spring Security 標籤

需要依賴 `org.springframework.security:spring-security-taglibs`：

```jsp
<%@ taglib prefix="sec" uri="http://www.springframework.org/security/tags" %>

<sec:authorize access="isAuthenticated()">
  你好，<sec:authentication property="principal.username"/>
</sec:authorize>
<sec:authorize access="hasRole('ADMIN')">
  <a href="${ctx}/admin/users">使用者管理</a>
</sec:authorize>
<form method="post" action="${ctx}/logout">
  <sec:csrfInput/>
  <button>登出</button>
</form>
```

同樣地，這只決定畫面要不要顯示，真正的權限要在 `SecurityFilterChain` 或 `@PreAuthorize` 中設定。

## 手動驗收

以下檢查以已補齊 Service／DAO Bean、表單轉換方法與資料庫初始化的 Spring 專案為前提；本頁的 `pom.xml` 是依賴片段，需放進有 Spring Boot parent 或 BOM 與建置外掛的專案。

| 操作 | 預期結果 |
| --- | --- |
| 填入名稱、價格與庫存後新增商品 | 儲存成功並 redirect，列表顯示 flash 訊息 |
| 價格或庫存填 `abc` | 顯示中文型別轉換錯誤，原始輸入仍留在欄位 |
| 庫存留白或填負數 | 顯示庫存驗證錯誤，不寫入資料庫 |
| 價格超過八位整數或兩位小數 | 顯示 `@Digits` 驗證錯誤，不寫入資料庫 |
| 說明超過 2000 字 | 顯示說明欄位錯誤 |
| 啟用 Spring Security 後送出表單 | `<form:form>` 產生 CSRF 欄位；移除 token 後請求被拒絕 |

## 遷移到 Thymeleaf

從 JSP 遷移時，Controller 幾乎不用改（回傳的 view 名稱相同），只要改寫模板。

| JSP | Thymeleaf |
| --- | --- |
| `<c:out value="${p.name}"/>` | `<td th:text="${p.name}">` |
| `${p.name}`（不跳脫） | `th:utext`（明確表示不跳脫） |
| `<c:if test="${...}">` | `th:if="${...}"` |
| `<c:choose>` / `<c:when>` | `th:switch` / `th:case` |
| `<c:forEach var="p" items="${list}" varStatus="s">` | `th:each="p, s : ${list}"` |
| `<c:url value="/products">` | `@{/products(q=${q}, p=${i})}` |
| `<fmt:formatNumber>` | `${#numbers.formatDecimal(p.price, 1, 'COMMA', 0, 'POINT')}` |
| `<fmt:formatDate>`（不支援 `java.time`） | `${#temporals.format(p.updatedAt, 'yyyy/MM/dd')}` |
| `<spring:message code="x"/>` | `#{x}` |
| `<form:form modelAttribute="form">` | `<form th:object="${form}">` + `th:field="*{name}"` |
| `<form:errors path="name"/>` | `th:errors="*{name}"` |
| Tag File 版型 | Layout Dialect 或 `th:replace` 片段 |
| 必須打包成 war | jar 即可 |

最大的差別是 **Thymeleaf 預設跳脫所有輸出**，JSP 的 `${}` 則預設不跳脫。遷移時順便消除了 XSS 的主要來源。

遷移策略：JSP 與 Thymeleaf 可以並存，逐頁遷移。但 `ThymeleafViewResolver` 排在前面，而且不會因為找不到模板就交給下一個 resolver，所以要用 `spring.thymeleaf.view-names` 限定它處理的 view 名稱（例如把新模板放在 `templates/th/`，設定 `spring.thymeleaf.view-names=th/*`，Controller 回傳 `th/product/list`），其餘仍由 JSP 處理。
