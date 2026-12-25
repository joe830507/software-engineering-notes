# 訊息佇列：RabbitMQ

> Kafka 見[快取、Redis 與 Kafka](#/frameworks/spring/cache-kafka)。

## RabbitMQ 實作

> 本節以 Spring Boot 4.1.1 + RabbitMQ 4 實測：重複投遞只處理一次；處理失敗的訊息共嘗試 3 次後進入死信佇列。
>
> **Spring Boot 4 必須另外加入 `spring-boot-starter-jackson`**。`spring-boot-starter-amqp` 不會帶入 Jackson 3，少了它**編譯會通過，啟動時才失敗**：`NoClassDefFoundError: tools/jackson/core/JacksonException`。

| 交換器類型 | 路由規則 | 用途 |
| --- | --- | --- |
| `direct` | routing key 完全相符 | 點對點任務 |
| `fanout` | 忽略 key，送到所有綁定的佇列 | 廣播 |
| `topic` | 萬用字元：`*` 代表一個單字，`#` 代表零或多個 | 依事件類型訂閱（最常用） |

### 宣告交換器、佇列與死信佇列

```java
@Configuration
public class MessagingConfig {
    static final String EXCHANGE = "order.events", QUEUE = "mail.order-paid", KEY = "order.paid";

    @Bean TopicExchange orderExchange() { return new TopicExchange(EXCHANGE); }          // 預設 durable

    @Bean Queue mailQueue() {
        return QueueBuilder.durable(QUEUE)
                .deadLetterExchange("order.dlx")                   // 處理失敗且不重新入列的訊息轉到死信交換器
                .deadLetterRoutingKey(QUEUE)
                .build();
    }
    @Bean Binding mailBinding() {
        return BindingBuilder.bind(mailQueue()).to(orderExchange()).with("order.*");
    }
    @Bean DirectExchange deadLetterExchange() { return new DirectExchange("order.dlx"); }
    @Bean Queue deadLetterQueue() { return QueueBuilder.durable(QUEUE + ".dlq").build(); }
    @Bean Binding deadLetterBinding() {
        return BindingBuilder.bind(deadLetterQueue()).to(deadLetterExchange()).with(QUEUE);
    }
    @Bean MessageConverter jsonConverter() { return new JacksonJsonMessageConverter(); } // 不用 Java 原生序列化
}
```

> Spring Boot 3.x 的 JSON 轉換器類別名稱是 `Jackson2JsonMessageConverter`。

### 發送與接收

```java
@Component
public class OrderMessaging {
    private static final Logger log = LoggerFactory.getLogger(OrderMessaging.class);
    private final RabbitTemplate rabbit;
    private final ProcessedEvents processed;                       // 以唯一鍵記錄處理過的 eventId

    public OrderMessaging(RabbitTemplate rabbit, ProcessedEvents processed) {
        this.rabbit = rabbit; this.processed = processed;
    }

    public void publish(OrderPaid event) {
        rabbit.convertAndSend(MessagingConfig.EXCHANGE, MessagingConfig.KEY, event);
    }

    @RabbitListener(queues = MessagingConfig.QUEUE)                // 正常返回自動 ack；拋例外則依設定重試或進死信佇列
    public void onOrderPaid(OrderPaid event) {
        if (!processed.markIfNew(event.eventId())) return;         // 至少一次投遞 → 消費端一定要冪等
        log.info("寄送訂單 {} 付款通知", event.orderId());
    }
}
```

`OrderPaid` 是 `record OrderPaid(String eventId, long orderId)`；`ProcessedEvents` 可用資料庫唯一鍵或 Redis `SETNX` 實作。去重紀錄應與業務寫入放在**同一個交易**，否則「標記完成後、處理前」當機，訊息就遺失了。

```yaml
spring:
  rabbitmq:
    host: ${MQ_HOST:localhost}
    publisher-confirm-type: correlated      # 確認訊息真的抵達 broker
    listener:
      simple:
        prefetch: 20                        # 每個消費者一次最多取 20 則，避免塞爆單一實例
        default-requeue-rejected: false     # 失敗不要立刻重新入列，否則毒訊息會無限循環
        retry:
          enabled: true
          max-attempts: 3
```

> `max-attempts`（含第一次的總次數）是 Spring Boot 3.x 的屬性；4.x 請改用 `max-retries`（不含第一次），所以上例在 4.x 應寫 `max-retries: 2`。

**訊息不遺失需要三段都做到**：發送端 confirm、佇列與訊息持久化、消費端處理成功才 ack。

> ⚠️ **confirm 成功不代表有佇列收到**。實測發送到沒有任何佇列綁定的 routing key，`CorrelationData` 仍回報 `ack=true`，訊息被直接丟棄。要偵測這種情況，須設定 `spring.rabbitmq.publisher-returns: true` 與 `spring.rabbitmq.template.mandatory: true`，並註冊 `ReturnsCallback`。

**RabbitMQ 或 Kafka**：需要彈性路由、逐則確認、延遲與死信選 RabbitMQ；需要極高吞吐、保留歷史並可重播、串流處理選 Kafka。
