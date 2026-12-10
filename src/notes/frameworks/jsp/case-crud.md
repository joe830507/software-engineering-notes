# 案例：商品管理 CRUD

後台商品管理的核心實作範例：**搜尋、分頁、新增、編輯、刪除、驗證失敗保留輸入、PRG 與 flash 訊息**。只用 Servlet + JSP + JDBC，不依賴任何框架。這是分章說明的程式片段，尚需補齊下列項目才能組成可執行專案。

前置條件：

- 專案結構、`pom.xml`、`web.xml`、`taglibs.jspf` 見[總覽](#/frameworks/jsp/overview)。
- `layout.tag`、`pagination.tag`、`field.tag` 見[自訂標籤與版型共用](#/frameworks/jsp/custom-tags)。
- `Flash`、`AppInitializer`、`context.xml` 見[Servlet 與 MVC Model 2](#/frameworks/jsp/servlet-mvc)。
- 表單中的 `_csrf` 欄位由[案例：登入、權限與 CSRF](#/frameworks/jsp/case-auth)的 Filter 檢查。

## 組裝與初始化清單

1. 依[總覽](#/frameworks/jsp/overview)建立 Java 17、Tomcat 10.1 的 Maven WAR 專案，補齊各片段的 package 與 import。
2. 補上 `ProductDao` 的五個方法宣告、包裝 `SQLException` 的 `DataAccessException`，以及 `NotFoundException`。商品在開啟表單後被刪除時，儲存操作應捕捉 `NotFoundException` 並回傳 404，不能只讓它落到通用 500 錯誤頁。
3. 依[Servlet 與 MVC Model 2](#/frameworks/jsp/servlet-mvc)建立 `AppInitializer`、`Flash` 與 `META-INF/context.xml`；把 H2 驅動放進 Tomcat 的 `lib`。初始化器也引用登入案例的 `UserService` 與 `JdbcUserDao`，需一併補齊。
4. **手動執行建表 SQL**：`src/main/resources/schema.sql` 在純 Servlet 專案中只是資源檔，不會自動執行。用 H2 Console 或 JDBC 工具連到 `context.xml` 指定的資料庫，執行本頁的商品建表 SQL，以及[登入案例](#/frameworks/jsp/case-auth)的使用者建表 SQL。`~/shop-db` 依啟動程式的作業系統使用者解析；初始化工具與 Tomcat 必須使用同一個資料庫檔案，執行離線初始化時先停止 Tomcat。
5. 補上共用 Tag File、JSP、錯誤頁與 Filter 設定，依登入案例建立測試帳號。若本機使用 HTTP，依總覽調整開發用的 Secure Cookie 設定。
6. 執行 `mvn clean package`，將 `shop.war` 部署到 Tomcat，再開啟 `/shop/login`。本筆記沒有附 CSS／JavaScript 的完整實作；畫面樣式需自行補齊。

## 路由與流程

| 請求 | 處理 | 結果 |
| --- | --- | --- |
| `GET /products?q=筆&p=2` | 搜尋 + 分頁 | forward `product/list.jsp` |
| `GET /products/new` | 空白表單 | forward `product/form.jsp` |
| `GET /products/edit?id=42` | 載入資料到表單 | forward `product/form.jsp`；找不到時 404 |
| `POST /products/save` | 驗證 → 新增或更新 | 成功：redirect `/products`；失敗：forward 回表單 |
| `POST /products/delete` | 刪除 | redirect `/products` |

## 資料表

`src/main/resources/schema.sql`：

```sql
CREATE TABLE IF NOT EXISTS product (
    id          BIGINT AUTO_INCREMENT PRIMARY KEY,
    name        VARCHAR(100)   NOT NULL,
    price       DECIMAL(10, 2) NOT NULL,
    stock       INT            NOT NULL DEFAULT 0,
    description VARCHAR(2000),
    updated_at  TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP
);
```

## Model

```java
package com.example.shop.model;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public class Product {
    private Long id;
    private String name;
    private BigDecimal price;
    private int stock;
    private String description;
    private LocalDateTime updatedAt;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public BigDecimal getPrice() { return price; }
    public void setPrice(BigDecimal price) { this.price = price; }
    public int getStock() { return stock; }
    public void setStock(int stock) { this.stock = stock; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }

    public boolean isLowStock() { return stock > 0 && stock < 10; }
}
```

分頁結果：

```java
package com.example.shop.model;

import java.util.List;

public class Page<T> {
    private final List<T> content;
    private final int number;      // 從 1 開始
    private final int size;
    private final long totalElements;

    public Page(List<T> content, int number, int size, long totalElements) {
        this.content = content;
        this.number = number;
        this.size = size;
        this.totalElements = totalElements;
    }

    public List<T> getContent() { return content; }
    public int getNumber() { return number; }
    public int getSize() { return size; }
    public long getTotalElements() { return totalElements; }
    public int getTotalPages() { return (int) ((totalElements + size - 1) / size); }
}
```

## 表單物件與驗證

表單欄位全部用 `String` 接收。如果直接轉成 `BigDecimal`，使用者輸入 `abc` 時就無法把原本的輸入顯示回表單。

```java
package com.example.shop.web.form;

import com.example.shop.model.Product;
import jakarta.servlet.http.HttpServletRequest;
import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.Map;

public class ProductForm {
    private String id;
    private String name;
    private String price;
    private String stock;
    private String description;

    public static ProductForm from(HttpServletRequest req) {
        ProductForm f = new ProductForm();
        f.id = trim(req.getParameter("id"));
        f.name = trim(req.getParameter("name"));
        f.price = trim(req.getParameter("price"));
        f.stock = trim(req.getParameter("stock"));
        f.description = trim(req.getParameter("description"));
        return f;
    }

    public static ProductForm from(Product p) {
        ProductForm f = new ProductForm();
        f.id = String.valueOf(p.getId());
        f.name = p.getName();
        f.price = p.getPrice().toPlainString();
        f.stock = String.valueOf(p.getStock());
        f.description = p.getDescription();
        return f;
    }

    /** 回傳「欄位名稱 → 錯誤訊息」，沒有錯誤時是空的 Map */
    public Map<String, String> validate() {
        Map<String, String> errors = new LinkedHashMap<>();
        if (!isNew()) {
            try {
                if (!id.matches("[0-9]+") || Long.parseLong(id) <= 0) {
                    errors.put("id", "資料編號錯誤，請重新開啟編輯頁");
                }
            } catch (NumberFormatException e) {
                errors.put("id", "資料編號超出範圍，請重新開啟編輯頁");
            }
        }
        if (name == null || name.isEmpty()) {
            errors.put("name", "請輸入商品名稱");
        } else if (name.length() > 100) {
            errors.put("name", "商品名稱不可超過 100 字");
        }
        try {
            BigDecimal p = new BigDecimal(price);
            if (p.signum() < 0 || p.scale() > 2
                    || p.compareTo(new BigDecimal("99999999.99")) > 0) {
                errors.put("price", "價格必須介於 0 與 99999999.99，最多兩位小數");
            }
        } catch (NumberFormatException | NullPointerException e) {
            errors.put("price", "請輸入正確的價格");
        }
        try {
            if (Integer.parseInt(stock) < 0) {
                errors.put("stock", "庫存不可為負數");
            }
        } catch (NumberFormatException e) {
            errors.put("stock", "請輸入整數");
        }
        if (description != null && description.length() > 2000) {
            errors.put("description", "說明不可超過 2000 字");
        }
        return errors;
    }

    /** 只能在 validate() 沒有錯誤後呼叫 */
    public Product toProduct() {
        Product p = new Product();
        p.setId(isNew() ? null : Long.valueOf(id));
        p.setName(name);
        p.setPrice(new BigDecimal(price));
        p.setStock(Integer.parseInt(stock));
        p.setDescription(description);
        return p;
    }

    public boolean isNew() { return id == null || id.isEmpty(); }

    public String getId() { return id; }
    public String getName() { return name; }
    public String getPrice() { return price; }
    public String getStock() { return stock; }
    public String getDescription() { return description; }

    private static String trim(String s) { return s == null ? null : s.strip(); }
}
```

## DAO

```java
package com.example.shop.dao;

import com.example.shop.model.Page;
import com.example.shop.model.Product;
import javax.sql.DataSource;
import java.sql.*;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

public class JdbcProductDao implements ProductDao {
    private final DataSource ds;

    public JdbcProductDao(DataSource ds) { this.ds = ds; }

    @Override
    public Page<Product> search(String keyword, int page, int size) {
        String where = " WHERE name LIKE ? ESCAPE '!'";
        String like = "%" + escapeLike(keyword == null ? "" : keyword) + "%";
        try (Connection con = ds.getConnection()) {
            long total;
            try (PreparedStatement ps = con.prepareStatement("SELECT COUNT(*) FROM product" + where)) {
                ps.setString(1, like);
                try (ResultSet rs = ps.executeQuery()) {
                    rs.next();
                    total = rs.getLong(1);
                }
            }
            List<Product> list = new ArrayList<>();
            String sql = "SELECT * FROM product" + where + " ORDER BY id DESC LIMIT ? OFFSET ?";
            try (PreparedStatement ps = con.prepareStatement(sql)) {
                ps.setString(1, like);
                ps.setInt(2, size);
                ps.setInt(3, (page - 1) * size);
                try (ResultSet rs = ps.executeQuery()) {
                    while (rs.next()) {
                        list.add(map(rs));
                    }
                }
            }
            return new Page<>(list, page, size, total);
        } catch (SQLException e) {
            throw new DataAccessException(e);
        }
    }

    @Override
    public Optional<Product> findById(long id) {
        try (Connection con = ds.getConnection();
             PreparedStatement ps = con.prepareStatement("SELECT * FROM product WHERE id = ?")) {
            ps.setLong(1, id);
            try (ResultSet rs = ps.executeQuery()) {
                return rs.next() ? Optional.of(map(rs)) : Optional.empty();
            }
        } catch (SQLException e) {
            throw new DataAccessException(e);
        }
    }

    @Override
    public void insert(Product p) {
        String sql = "INSERT INTO product (name, price, stock, description) VALUES (?, ?, ?, ?)";
        try (Connection con = ds.getConnection();
             PreparedStatement ps = con.prepareStatement(sql, Statement.RETURN_GENERATED_KEYS)) {
            bind(ps, p);
            ps.executeUpdate();
            try (ResultSet keys = ps.getGeneratedKeys()) {
                keys.next();
                p.setId(keys.getLong(1));
            }
        } catch (SQLException e) {
            throw new DataAccessException(e);
        }
    }

    @Override
    public boolean update(Product p) {
        String sql = "UPDATE product SET name = ?, price = ?, stock = ?, description = ?, "
                   + "updated_at = CURRENT_TIMESTAMP WHERE id = ?";
        try (Connection con = ds.getConnection();
             PreparedStatement ps = con.prepareStatement(sql)) {
            bind(ps, p);
            ps.setLong(5, p.getId());
            return ps.executeUpdate() == 1;
        } catch (SQLException e) {
            throw new DataAccessException(e);
        }
    }

    @Override
    public boolean delete(long id) {
        try (Connection con = ds.getConnection();
             PreparedStatement ps = con.prepareStatement("DELETE FROM product WHERE id = ?")) {
            ps.setLong(1, id);
            return ps.executeUpdate() == 1;
        } catch (SQLException e) {
            throw new DataAccessException(e);
        }
    }

    private static void bind(PreparedStatement ps, Product p) throws SQLException {
        ps.setString(1, p.getName());
        ps.setBigDecimal(2, p.getPrice());
        ps.setInt(3, p.getStock());
        ps.setString(4, p.getDescription());
    }

    private static Product map(ResultSet rs) throws SQLException {
        Product p = new Product();
        p.setId(rs.getLong("id"));
        p.setName(rs.getString("name"));
        p.setPrice(rs.getBigDecimal("price"));
        p.setStock(rs.getInt("stock"));
        p.setDescription(rs.getString("description"));
        p.setUpdatedAt(rs.getTimestamp("updated_at").toLocalDateTime());
        return p;
    }

    /** 讓使用者輸入的 % 和 _ 被當成一般字元。跳脫字元用 !，因為 MySQL 字串中的 \ 本身就是跳脫字元 */
    private static String escapeLike(String s) {
        return s.replace("!", "!!").replace("%", "!%").replace("_", "!_");
    }
}
```

`ProductDao` 介面列出上面五個方法；`DataAccessException` 是包裝 `SQLException` 的 `RuntimeException`。

重點：

- **一律使用 `PreparedStatement`**，絕對不要把參數用字串串接進 SQL。
- `LIMIT ? OFFSET ?` 適用 H2、MySQL、PostgreSQL；Oracle 12c 以上與 SQL Server 用 `OFFSET ? ROWS FETCH NEXT ? ROWS ONLY`。
- 每個方法自己取得、歸還連線（try-with-resources）。需要多個操作在同一個交易中時，由 Service 取得連線並 `setAutoCommit(false)` 再傳給 DAO。

## Service

```java
package com.example.shop.service;

public class ProductService {
    public static final int PAGE_SIZE = 10;
    private final ProductDao dao;

    public ProductService(ProductDao dao) { this.dao = dao; }

    public Page<Product> search(String keyword, int page) {
        return dao.search(keyword, Math.max(page, 1), PAGE_SIZE);
    }

    public Optional<Product> findById(long id) { return dao.findById(id); }

    public void save(Product p) {
        if (p.getId() == null) {
            dao.insert(p);
        } else if (!dao.update(p)) {
            throw new NotFoundException("商品不存在：" + p.getId());
        }
    }

    public boolean delete(long id) { return dao.delete(id); }
}
```

## Controller

```java
package com.example.shop.web;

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
            case "/new"  -> showForm(req, resp, new ProductForm(), Map.of());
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

    private void list(HttpServletRequest req, HttpServletResponse resp)
            throws ServletException, IOException {
        String q = req.getParameter("q");
        int page = parseIntOr(req.getParameter("p"), 1);
        req.setAttribute("page", service.search(q, page));
        req.setAttribute("q", q);
        req.getRequestDispatcher("/WEB-INF/jsp/product/list.jsp").forward(req, resp);
    }

    private void edit(HttpServletRequest req, HttpServletResponse resp)
            throws ServletException, IOException {
        Optional<Product> product = parseLong(req.getParameter("id")).flatMap(service::findById);
        if (product.isEmpty()) {
            resp.sendError(HttpServletResponse.SC_NOT_FOUND);
            return;
        }
        showForm(req, resp, ProductForm.from(product.get()), Map.of());
    }

    private void showForm(HttpServletRequest req, HttpServletResponse resp,
                          ProductForm form, Map<String, String> errors)
            throws ServletException, IOException {
        req.setAttribute("form", form);
        req.setAttribute("errors", errors);
        req.getRequestDispatcher("/WEB-INF/jsp/product/form.jsp").forward(req, resp);
    }

    private void save(HttpServletRequest req, HttpServletResponse resp)
            throws ServletException, IOException {
        ProductForm form = ProductForm.from(req);
        Map<String, String> errors = form.validate();
        if (!errors.isEmpty()) {
            resp.setStatus(422);                          // 驗證失敗：forward 回表單，保留輸入
            showForm(req, resp, form, errors);
            return;
        }
        Product product = form.toProduct();
        try {
            service.save(product);
        } catch (NotFoundException e) {
            resp.sendError(HttpServletResponse.SC_NOT_FOUND);
            return;
        }
        Flash.success(req, (form.isNew() ? "已新增：" : "已更新：") + product.getName());
        resp.sendRedirect(req.getContextPath() + "/products");   // 成功：PRG
    }

    private void delete(HttpServletRequest req, HttpServletResponse resp) throws IOException {
        Optional<Long> id = parseLong(req.getParameter("id")).filter(value -> value > 0);
        if (id.isEmpty()) {
            resp.sendError(HttpServletResponse.SC_BAD_REQUEST);
            return;
        }
        if (!service.delete(id.get())) {
            resp.sendError(HttpServletResponse.SC_NOT_FOUND);
            return;
        }
        Flash.success(req, "已刪除");
        resp.sendRedirect(req.getContextPath() + "/products");
    }

    private static int parseIntOr(String s, int fallback) {
        try {
            return s == null ? fallback : Integer.parseInt(s);
        } catch (NumberFormatException e) {
            return fallback;
        }
    }

    private static Optional<Long> parseLong(String s) {
        try {
            return Optional.of(Long.parseLong(s));
        } catch (NumberFormatException e) {
            return Optional.empty();
        }
    }
}
```

（import 省略：`jakarta.servlet.*`、`jakarta.servlet.http.*`、`jakarta.servlet.annotation.WebServlet`、`java.io.IOException`、`java.util.*` 與專案內的類別。）

## 列表頁

`/WEB-INF/jsp/product/list.jsp`：

```jsp
<t:layout title="商品列表" active="products">
  <c:set var="ctx" value="${pageContext.request.contextPath}"/>

  <div class="toolbar">
    <form method="get" action="${ctx}/products" class="search">
      <input type="search" name="q" value="${fn:escapeXml(q)}" placeholder="搜尋商品名稱">
      <button type="submit">搜尋</button>
    </form>
    <a class="button primary" href="${ctx}/products/new">新增商品</a>
  </div>

  <c:choose>
    <c:when test="${empty page.content}">
      <p class="empty">
        <c:choose>
          <c:when test="${not empty q}">找不到符合「<c:out value="${q}"/>」的商品</c:when>
          <c:otherwise>目前沒有商品</c:otherwise>
        </c:choose>
      </p>
    </c:when>
    <c:otherwise>
      <p class="summary">共 ${page.totalElements} 筆，第 ${page.number} / ${page.totalPages} 頁</p>
      <table class="data">
        <thead>
          <tr><th>#</th><th>名稱</th><th class="num">價格</th><th class="num">庫存</th><th>更新時間</th><th></th></tr>
        </thead>
        <tbody>
          <c:forEach var="p" items="${page.content}">
            <tr>
              <td>${p.id}</td>
              <td><c:out value="${p.name}"/></td>
              <td class="num"><fmt:formatNumber value="${p.price}" pattern="#,##0.##"/></td>
              <td class="num">
                <c:choose>
                  <c:when test="${p.stock == 0}"><span class="badge red">缺貨</span></c:when>
                  <c:when test="${p.lowStock}"><span class="badge orange">${p.stock}</span></c:when>
                  <c:otherwise>${p.stock}</c:otherwise>
                </c:choose>
              </td>
              <td>${p.updatedAt.format(dtf)}</td>
              <td class="actions">
                <a href="${ctx}/products/edit?id=${p.id}">編輯</a>
                <form method="post" action="${ctx}/products/delete"
                      onsubmit="return confirm('確定要刪除「' + this.dataset.name + '」嗎？')"
                      data-name="${fn:escapeXml(p.name)}">
                  <input type="hidden" name="id" value="${p.id}">
                  <input type="hidden" name="_csrf" value="${sessionScope.csrfToken}">
                  <button type="submit" class="link danger">刪除</button>
                </form>
              </td>
            </tr>
          </c:forEach>
        </tbody>
      </table>
      <t:pagination current="${page.number}" total="${page.totalPages}" path="/products" q="${q}"/>
    </c:otherwise>
  </c:choose>
</t:layout>
```

說明：

- **刪除用 POST 表單，不用 `<a href="/products/delete?id=1">`。** GET 會被瀏覽器預先載入、爬蟲跟隨、出現在歷史紀錄中，任何會修改資料的動作都必須用 POST。
- 商品名稱放進 `confirm()` 時沒有直接寫 `'${p.name}'`，而是透過 `data-name` 讀取，避免名稱中的引號破壞 JavaScript（XSS）。
- `${p.updatedAt.format(dtf)}` 使用 `AppInitializer` 放進 application 作用域的 `DateTimeFormatter`。

## 表單頁

新增與編輯共用同一個頁面，用 `form['new']` 區分：

`/WEB-INF/jsp/product/form.jsp`：

```jsp
<c:set var="title" value="${form['new'] ? '新增商品' : '編輯商品'}"/>
<t:layout title="${title}" active="products">
  <c:set var="ctx" value="${pageContext.request.contextPath}"/>
  <h1>${title}</h1>

  <c:if test="${not empty errors}">
    <div class="alert error">請修正標示的欄位（共 ${fn:length(errors)} 項）</div>
  </c:if>
  <c:if test="${not empty errors.id}">
    <p class="error-message"><c:out value="${errors.id}"/></p>
  </c:if>

  <form method="post" action="${ctx}/products/save" novalidate>
    <input type="hidden" name="id" value="${fn:escapeXml(form.id)}">
    <input type="hidden" name="_csrf" value="${sessionScope.csrfToken}">

    <t:field name="name"  label="商品名稱" value="${form.name}"  error="${errors.name}"  required="true"/>
    <t:field name="price" label="價格"     value="${form.price}" error="${errors.price}" required="true"/>
    <t:field name="stock" label="庫存"     value="${form.stock}" error="${errors.stock}" type="number"/>

    <div class="field ${not empty errors.description ? 'has-error' : ''}">
      <label for="description">說明</label>
      <textarea id="description" name="description" rows="5"><c:out value="${form.description}"/></textarea>
      <c:if test="${not empty errors.description}">
        <p class="error-message"><c:out value="${errors.description}"/></p>
      </c:if>
    </div>

    <div class="buttons">
      <button type="submit" class="primary">儲存</button>
      <a href="${ctx}/products">取消</a>
    </div>
  </form>
</t:layout>
```

說明：

- `${form['new']}` 讀取 `isNew()`。屬性名 `new` 是 Java 關鍵字，使用方括號可避免 Tomcat EL 的識別字檢查。
- `${errors.name}` 從 `Map<String, String>` 取值，沒有錯誤時是空字串，`t:field` 就不會顯示錯誤。
- `<textarea>` 的內容寫在標籤之間，`<textarea>` 與 `<c:out>` 之間**不要有縮排或空白**，否則空白會變成內容的一部分，每次儲存都多一段空白。（緊接在開始標籤後的單一換行會被 HTML 忽略。）
- `novalidate` 關閉瀏覽器內建驗證，方便測試伺服器端驗證。瀏覽器驗證只是使用者體驗，伺服器端驗證才是真正的防線。

## 驗證失敗的流程

```
使用者在價格輸入 abc，按下儲存
  → POST /products/save
  → ProductForm.from(req)：price = "abc"（保留原始字串）
  → validate()：errors = {price=請輸入正確的價格}
  → 422 + forward form.jsp
  → 頁面顯示：價格欄位紅框、錯誤訊息，價格欄仍是 abc，其他欄位也保留

使用者改成 1200，按下儲存
  → 驗證通過 → service.save() → flash「已新增：……」
  → 302 /products → GET /products → layout.tag 顯示並刪除 flash
```

## 手動驗收

完成組裝與資料庫初始化後，依序檢查：

| 操作 | 預期結果 |
| --- | --- |
| 登入後新增商品，再搜尋、編輯及刪除 | 資料正確更新；成功後 redirect，重新整理不重送 POST |
| 價格填 `abc`、`-1`、`0.001` 或 `100000000` | 回傳 422，顯示價格錯誤並保留輸入 |
| 價格填 `0` 或 `99999999.99`，其餘欄位有效 | 通過價格驗證 |
| 庫存填空白、負數或超過整數範圍 | 回傳 422 並顯示庫存錯誤 |
| 修改隱藏 ID 為 `0`、`abc` 或 `9223372036854775808` | 回傳 422，顯示 ID 錯誤；不應拋出數字轉換例外 |
| 商品名稱輸入 `<script>alert(1)</script>` | 列表與表單顯示文字，不執行腳本 |
| 移除 POST 的 CSRF token | 回傳 403，不修改資料 |

## 可以再加強的地方

| 項目 | 做法 |
| --- | --- |
| 同時編輯衝突 | 資料表加 `version` 欄位，表單帶隱藏的 version，`UPDATE ... WHERE id = ? AND version = ?`，影響 0 筆就提示「資料已被其他人修改」 |
| 刪除有關聯資料的商品 | 捕捉外鍵違反（`SQLIntegrityConstraintViolationException`，或 SQLState 以 `23` 開頭的 `SQLException`，依驅動而定），改用 flash 錯誤訊息，或改成軟刪除 |
| 排序 | 參數 `sort=price,desc` 必須用白名單轉成欄位名稱，**不能直接串進 `ORDER BY`** |
| 驗證規則重複 | 改用 Jakarta Validation（Hibernate Validator）在類別上加 `@NotBlank`、`@DecimalMin` |
| 搜尋效能 | `LIKE '%關鍵字%'` 無法使用索引，資料量大時考慮全文檢索 |
