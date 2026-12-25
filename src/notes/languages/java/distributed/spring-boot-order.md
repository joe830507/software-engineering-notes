# Spring Boot 下單服務實作

> Spring 的完整筆記見[語言框架 → Spring](#/frameworks/spring/overview-ioc)，本頁只放手冊中的核心整理與可執行專案。

## 核心運作機制

1. **自動裝配（Auto-Configuration）**：`@SpringBootApplication` 組合了 `@SpringBootConfiguration`、`@ComponentScan` 與 `@EnableAutoConfiguration`。啟動時讀取各 Starter JAR 內的 `META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports`（Spring Boot 3+ 取代舊版 `spring.factories`），再依據 `@ConditionalOnClass`、`@ConditionalOnMissingBean`、`@ConditionalOnProperty` 條件化裝配 Bean。
2. **外部化設定與優先序（高 → 低）**：命令列參數（`--server.port=9090`） > 作業系統環境變數 > 外部 `application-{profile}.yml` > JAR 內部 `application.yml`。敏感密碼永遠不寫進 Git 內的 YAML，改用環境變數或 Secret Manager 注入。
3. **`@Transactional` 常見 5 大失效陷阱**：
   - 方法是 `private` 或 `final`，代理無法覆寫。**Spring 6.0 起，類別代理（CGLIB，Spring Boot 預設）已支援 `protected` 與 package-private 方法**；若走 JDK 介面代理，則仍須是介面中的 `public` 方法（舊書「非 `public` 一律失效」的說法已過時）；
   - **同類別內部自呼叫（`this.innerMethod()`）繞過了 Spring AOP 代理**；
   - 預設只對 `RuntimeException` / `Error` 回滾（拋出 Checked Exception 須明確加 `rollbackFor = Exception.class`）；
   - 在方法內自己把例外 `try/catch` 吞掉沒再拋出；
   - 資料庫引擎不支援事務（如舊式 MyISAM，必須使用 InnoDB）。

## 下單服務

以下是同一個可執行專案，以 **Spring Boot 4.1.1 + JDK 25** 實測通過，H2 與真正的 **MySQL 8.4** 都跑過同一組測試，程式碼不需修改。

### 1. 依賴

```xml
<parent>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-parent</artifactId>
  <version>4.1.1</version>
  <relativePath/>
</parent>
<groupId>com.example</groupId>
<artifactId>shop</artifactId>
<version>1.0.0</version>
<properties><java.version>25</java.version></properties>

<dependencies>
  <dependency><groupId>org.springframework.boot</groupId><artifactId>spring-boot-starter-webmvc</artifactId></dependency>
  <dependency><groupId>org.springframework.boot</groupId><artifactId>spring-boot-starter-validation</artifactId></dependency>
  <dependency><groupId>org.springframework.boot</groupId><artifactId>spring-boot-starter-jdbc</artifactId></dependency>
  <dependency><groupId>org.springframework.boot</groupId><artifactId>spring-boot-starter-cache</artifactId></dependency>
  <dependency><groupId>org.springframework.boot</groupId><artifactId>spring-boot-starter-actuator</artifactId></dependency>
  <dependency><groupId>com.h2database</groupId><artifactId>h2</artifactId><scope>runtime</scope></dependency>
  <dependency><groupId>org.springframework.boot</groupId><artifactId>spring-boot-starter-webmvc-test</artifactId><scope>test</scope></dependency>
</dependencies>
```

> **仍在使用 Spring Boot 3.x？** 主程式碼相同，差異在依賴與測試：`spring-boot-starter-webmvc` 在 3.x 叫 `spring-boot-starter-web`；測試依賴用 `spring-boot-starter-test`；`@AutoConfigureMockMvc` 的套件是 `org.springframework.boot.test.autoconfigure.web.servlet`。另外 4.x 預設使用 Jackson 3（套件由 `com.fasterxml.jackson` 改為 `tools.jackson`，標註套件不變），`@MockBean` 也已移除，改用 `@MockitoBean`。

### 2. 啟動類別與設定

```java
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;
import org.springframework.cache.annotation.EnableCaching;
import org.springframework.scheduling.annotation.EnableAsync;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@ConfigurationPropertiesScan
@EnableCaching
@EnableAsync
@EnableScheduling
public class ShopApplication {
    public static void main(String[] args) {
        SpringApplication.run(ShopApplication.class, args);
    }
}
```

```yaml
spring:
  application:
    name: shop
  datasource:
    url: ${DB_URL:jdbc:h2:mem:shop}        # 環境變數優先，冒號後是預設值
    username: ${DB_USER:sa}
    password: ${DB_PASSWORD:}
  threads:
    virtual:
      enabled: true                        # Java 21+：請求與 @Async 改用虛擬執行緒
server:
  shutdown: graceful                       # 收到 SIGTERM 後先處理完進行中的請求
shop:
  order:
    max-quantity: 5                        # 鬆散綁定：對應 maxQuantity
    pay-timeout: 15m                       # 自動轉成 Duration
management:
  endpoints:
    web:
      exposure:
        include: health,info,metrics
  endpoint:
    health:
      probes:
        enabled: true
```

```java
@Validated                                                   // 設定值不合法時，應用在啟動階段就失敗
@ConfigurationProperties(prefix = "shop.order")
public record OrderProperties(@Min(1) @Max(100) int maxQuantity, @NotNull Duration payTimeout) {}
```

| 比較 | `@ConfigurationProperties` | `@Value("${...}")` |
| --- | --- | --- |
| 綁定方式 | 整組一次綁定 | 逐一指定 |
| 鬆散綁定（`max-quantity` → `maxQuantity`） | ✅ | 有限支援 |
| 啟動時驗證（`@Validated`） | ✅ | ❌ |
| 巢狀物件、`List`、`Duration` | ✅ | 不便 |
| SpEL 運算式 | ❌ | ✅ |
| 建議 | **三個以上的相關設定一律用這個** | 單一零星的值 |

同一位置同時存在 `application.properties` 與 `application.yml` 時，前者優先。請只選一種格式，避免改了設定卻沒生效。

### 3. 資料表與查詢服務（含快取）

```sql
CREATE TABLE product (
    id    BIGINT PRIMARY KEY,
    name  VARCHAR(50)    NOT NULL,
    price DECIMAL(10, 2) NOT NULL,
    stock INT            NOT NULL
);
CREATE TABLE orders (
    id         BIGINT AUTO_INCREMENT PRIMARY KEY,
    request_id VARCHAR(64)    NOT NULL UNIQUE,   -- 冪等鍵
    product_id BIGINT         NOT NULL,
    quantity   INT            NOT NULL,
    amount     DECIMAL(12, 2) NOT NULL
);
```

```java
@Service
public class ProductService {
    private final JdbcClient jdbc;

    public ProductService(JdbcClient jdbc) { this.jdbc = jdbc; }   // 單一建構子不必寫 @Autowired

    @Cacheable(cacheNames = "products", key = "#id", sync = true)  // 有快取就不執行方法；sync 讓同一節點只有一條執行緒回源
    public Product get(long id) {
        return jdbc.sql("SELECT id, name, price, stock FROM product WHERE id = :id")
                .param("id", id)
                .query(Product.class)                              // 依欄位名稱對應到 record
                .optional()
                .orElseThrow(() -> new ProductNotFoundException(id));
    }

    @CacheEvict(cacheNames = "products", key = "#id")              // 方法成功後清除快取
    public void rename(long id, String name) {
        jdbc.sql("UPDATE product SET name = :name WHERE id = :id")
                .param("name", name).param("id", id).update();
    }
}
```

`Product` 是 `record Product(long id, String name, BigDecimal price, int stock)`。`JdbcClient`（Spring 6.1+）是 `JdbcTemplate` 的現代介面，支援具名參數。

| 標註 | 行為 | 時機 |
| --- | --- | --- |
| `@Cacheable` | 有快取就**不執行方法** | 查詢 |
| `@CachePut` | 一定執行，並以回傳值更新快取 | 更新後會回傳完整物件 |
| `@CacheEvict` | 清除快取；`allEntries = true` 清除整區 | 更新、刪除（**比 `@CachePut` 不易出錯**） |

> ⚠️ 沒有加入快取套件時，預設實作是 `ConcurrentHashMap`：**沒有過期時間、沒有容量上限**，只適合示範。正式環境請加入 Caffeine（單機）或 Redis（多實例共享）並設定 TTL：
>
> ```yaml
> spring:
>   cache:
>     type: redis
>     redis:
>       time-to-live: 10m
>       key-prefix: "shop:"
> ```

> ⚠️ **Redis 快取寫入預設是非同步的**（Spring Data Redis 4.1.1 實測）。方法返回時，資料可能還沒進到 Redis，緊接著的第二次呼叫會再查一次資料庫：連續呼叫兩次、重複 30 組，有 2 組沒有命中快取。一般情況無妨，但自動化測試會因此偶爾失敗。需要「寫完一定讀得到」時改為同步寫入，實測 30 組全部命中：
>
> ```java
> @Bean
> RedisCacheManagerBuilderCustomizer immediateWrites(RedisConnectionFactory factory) {
>     return builder -> builder.cacheWriter(
>             RedisCacheWriter.create(factory, config -> config.immediateWrites()));
> }
> ```

### 4. 下單服務：交易、防超賣與冪等

```java
@Service
public class OrderService {
    private final JdbcClient jdbc;
    private final OrderProperties props;
    private final ApplicationEventPublisher events;

    public OrderService(JdbcClient jdbc, OrderProperties props, ApplicationEventPublisher events) {
        this.jdbc = jdbc; this.props = props; this.events = events;
    }

    @Transactional                                                 // 方法內任一步拋 RuntimeException → 全部回滾
    @CacheEvict(cacheNames = "products", key = "#productId")
    public long place(String requestId, long productId, int quantity) {
        if (quantity > props.maxQuantity()) {
            throw new IllegalArgumentException("單筆最多 " + props.maxQuantity() + " 件");
        }
        int updated = jdbc.sql("UPDATE product SET stock = stock - :q WHERE id = :id AND stock >= :q")
                .param("q", quantity).param("id", productId).update();
        if (updated == 0) throw new OutOfStockException(productId); // 條件更新防超賣

        var price = jdbc.sql("SELECT price FROM product WHERE id = :id")
                .param("id", productId).query(BigDecimal.class).single();
        var keys = new GeneratedKeyHolder();
        jdbc.sql("INSERT INTO orders(request_id, product_id, quantity, amount) VALUES (:r, :p, :q, :a)")
                .param("r", requestId).param("p", productId).param("q", quantity)
                .param("a", price.multiply(BigDecimal.valueOf(quantity)))
                .update(keys, "id");                               // request_id 重複 → DuplicateKeyException，扣庫存一併回滾
        long orderId = keys.getKey().longValue();
        events.publishEvent(new OrderPlaced(orderId, productId));
        return orderId;
    }
}
```

### 5. 交易提交後的非同步處理與排程

```java
@Component
public class OrderListener {
    private static final Logger log = LoggerFactory.getLogger(OrderListener.class);

    @Async                                                          // 在另一條執行緒執行，不拖慢下單請求
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT) // 交易真的提交後才寄信，回滾就不會誤寄
    public void sendMail(OrderPlaced event) {
        log.info("寄出訂單 {} 確認信", event.orderId());
    }

    @Scheduled(cron = "0 0 3 * * *", zone = "Asia/Taipei")          // 秒 分 時 日 月 週：每天 03:00
    public void cleanExpiredOrders() {
        log.info("清理逾時未付款訂單");                               // 多個實例會各跑一次，需要分散式鎖或專屬排程服務
    }
}
```

`OrderPlaced` 是 `record OrderPlaced(long orderId, long productId)`。實測：重複下單而回滾時，監聽器不會被觸發。但若應用在提交後、寄信前當機，這封信就會遺失；不能遺失的通知要用訊息佇列搭配 **Outbox 模式**（把待發訊息與訂單寫在同一個交易，再由背景程序送出）。

Spring 的 cron 是**六個欄位**（比 Linux 多了最前面的「秒」），也可以寫 `@daily`。

### 6. REST 介面與統一錯誤格式

```java
@RestController
@RequestMapping("/api")
public class ShopController {
    private final ProductService products;
    private final OrderService orders;

    public ShopController(ProductService products, OrderService orders) {
        this.products = products; this.orders = orders;
    }

    record PlaceOrder(@NotBlank String requestId, @Positive long productId, @Min(1) int quantity) {}

    @GetMapping("/products/{id}")
    public Product product(@PathVariable long id) { return products.get(id); }

    @PostMapping("/orders")
    public ResponseEntity<Map<String, Long>> place(@Valid @RequestBody PlaceOrder cmd) {
        long id = orders.place(cmd.requestId(), cmd.productId(), cmd.quantity());
        return ResponseEntity.created(URI.create("/api/orders/" + id)).body(Map.of("orderId", id)); // 201 + Location
    }
}
```

```java
@RestControllerAdvice                                              // 集中把例外轉成 RFC 9457 ProblemDetail
public class ApiErrors extends ResponseEntityExceptionHandler {    // 父類別已處理 @Valid 失敗等框架例外 → 400
    @ExceptionHandler(ProductNotFoundException.class)
    ProblemDetail notFound(ProductNotFoundException e) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, e.getMessage());
    }
    @ExceptionHandler(OutOfStockException.class)
    ProblemDetail outOfStock(OutOfStockException e) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, e.getMessage());
    }
    @ExceptionHandler(DuplicateKeyException.class)
    ProblemDetail duplicate(DuplicateKeyException e) {             // 不要把 SQL 錯誤訊息直接吐給客戶端
        return ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, "這筆請求已經處理過");
    }
    @ExceptionHandler(IllegalArgumentException.class)
    ProblemDetail badRequest(IllegalArgumentException e) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, e.getMessage());
    }
}
```

實際的 404 回應內容：

```json
{"detail":"找不到商品 99","instance":"/api/products/99","status":404,"title":"Not Found"}
```

### 7. 整合測試

```java
@SpringBootTest
@AutoConfigureMockMvc                                              // 不開真正的埠，直接打進 DispatcherServlet
class ShopApiTest {
    @Autowired MockMvc mvc;
    @Autowired JdbcClient jdbc;

    ResultActions place(String requestId, int quantity) throws Exception {
        return mvc.perform(post("/api/orders").contentType(MediaType.APPLICATION_JSON).content("""
                {"requestId": "%s", "productId": 1, "quantity": %d}""".formatted(requestId, quantity)));
    }
    int stock() {
        return jdbc.sql("SELECT stock FROM product WHERE id = 1").query(Integer.class).single();
    }

    @Test
    void shouldRollbackStockWhenRequestIsDuplicated() throws Exception {
        int before = stock();
        place("req-1", 2).andExpect(status().isCreated()).andExpect(header().exists("Location"));
        place("req-1", 2).andExpect(status().isConflict())
                         .andExpect(jsonPath("$.detail").value("這筆請求已經處理過"));
        assertThat(stock()).isEqualTo(before - 2);                 // 第二次扣的庫存已回滾
    }

    @Test
    void shouldRejectInvalidQuantity() throws Exception {
        place("req-2", 0).andExpect(status().isBadRequest());      // @Min(1)
        place("req-3", 6).andExpect(status().isBadRequest());      // 超過 shop.order.max-quantity
    }
}
```

這裡用 H2 是為了能在任何電腦執行。正式專案請用 Testcontainers 啟動與線上**相同版本的 MySQL**，因為 H2 的 SQL 方言與鎖定行為都不同。

### 8. 代理機制的陷阱（以下皆已實測）

`@Transactional`、`@Cacheable`、`@Async` 都靠代理物件攔截，因此有共同的限制：

| 情況 | 實測結果 |
| --- | --- |
| 從外部呼叫 `public`、`protected`、package-private 方法 | 交易**有效**（類別代理） |
| 同類別內 `this.pub()` 自呼叫 | 交易**無效** |
| 拋出 checked exception（`IOException`），未設 `rollbackFor` | **已提交**，不會回滾 |
| 同上，加上 `rollbackFor = Exception.class` | 正確回滾 |
| 從外部直接讀取代理物件的**欄位**（`service.someField`） | 得到 `null`，要透過方法存取 |

自呼叫的解法依序是：把該方法移到另一個 Bean（最清楚）、改用 `TransactionTemplate` 明確包住程式區塊。

**交易傳播行為**最常用的三種：`REQUIRED`（預設，有就加入、沒有就新建）、`REQUIRES_NEW`（暫停外層並另開交易，適合「無論成敗都要寫入」的稽核紀錄；會多占用一條連線，連線池太小可能互相等待）、`NESTED`（以儲存點實作的部分回滾）。

> **交易內不要呼叫外部 HTTP API**。對方慢 5 秒，資料庫連線與行鎖就跟著被占用 5 秒，連線池很快就會耗盡。
