# 分散式架構與服務保護

> 主要整理自《億級流量 Java 高並發與網路編程實戰》，早期的 Spring Cloud Netflix 元件已對照到現行方案。通用的系統設計方法見[系統設計](#/engineering/system-design/overview)。

## 架構演進與設計原則

### 典型架構演進路徑

1. **單體部署**：應用與資料庫同機（開發快，但單點故障且無法獨立擴展）。
2. **動靜分離 + 應用集群**：CDN/Nginx 承擔靜態資源，多台應用伺服器由負載平衡分流（LVS 四層 + Nginx 七層）。
3. **資料層分離與快取化**：引入 Redis 快取熱點資料 + MySQL 主從讀寫分離。
4. **服務化與分散式**：按業務領域拆分為微服務（REST / gRPC）+ 訊息佇列（Kafka / RabbitMQ）削峰填谷 + 分庫分表。

### 系統分析六大原則

1. **高並發原則**：無狀態水平擴展、快取前置、非同步解耦、連線池與限流保護。
2. **容錯原則**：超時控制（絕不無限等待）、有上限的重試（搭配退避與抖動）、**熔斷**（Circuit Breaker）與**降級（Fallback）**，避免單一慢服務引發雪崩。
3. **CAP 與 BASE 取捨**：分散式網路分區（P）必然會發生，實務需在強一致性（CP，如金融扣款/ZooKeeper）與高可用最終一致性（AP/BASE，如商品瀏覽/動態牆）之間明確取捨。
4. **冪等性原則（Idempotency）**：網路重試必然發生，同一筆支付/下單請求重複送達多次必須只生效一次！
   - 常見實作：**資料庫唯一索引（訂單號/交易流水號）**、**前置冪等 Token（Redis 原子校驗刪除）**、**有限狀態機條件更新**（`UPDATE orders SET status='PAID' WHERE id=? AND status='UNPAID'`）。
5. **無狀態服務與 Session 共享三大方案**：
   - *Session Replication（節點間複製）*：節點多時網路同步風暴，**不推薦**。
   - *Session Sticky（IP Hash 黏滯）*：單點掛掉即遺失登入態且負載不均。
   - **獨立 Session 儲存（Redis）或無狀態 JWT（推薦）**：應用節點隨時可增減重啟。
6. **可維護與可監控原則**：沒有監控指標與告警的系統等同盲飛。

## 限流演算法

- **固定視窗（Fixed Window）**：實作最簡單，但在視窗邊界會遭遇 2 倍突發流量。
- **滑動視窗（Sliding Window）**：細分時間桶消除邊界突刺。
- **漏桶（Leaky Bucket）**：強制以恆定速率流出，平滑流量但無法吸收合理短時突發。
- **令牌桶（Token Bucket，最常用）**：以固定速率注入令牌，允許短暫突發（消耗桶內累積令牌）同時限制長期平均速率（如 Guava `RateLimiter`、Resilience4j、Redis + Lua）。

## 快取三大災難

| 災難類型 | 成因 | 完整防禦方案 |
| --- | --- | --- |
| **快取穿透（Penetration）** | 大量請求查詢「資料庫根本不存在的 Key」（如惡意查 `id=-1`），繞過快取直擊 MySQL | 1. 閘道/程式入口做嚴格參數校驗；2. **快取空物件**（設較短 TTL，例如 1～3 分鐘）；3. 前置 **布隆過濾器（Bloom Filter）** 攔截不存在的 ID |
| **快取擊穿（Breakdown）** | 某個**超高熱點 Key**（如秒殺商品）瞬間過期，成千上萬併發請求同時湧向 DB 重建 | 1. **互斥鎖（分散式鎖）回源**：只讓一個執行緒查 DB 寫回快取，其餘短暫等待或重試；2. **熱點資料邏輯過期**：不設物理 TTL，由背景執行緒非同步刷新 |
| **快取雪崩（Avalanche）** | **大量 Key 在同一秒集體過期**，或整個 Redis 叢集宕機 | 1. 過期時間加上**隨機抖動**（如 `baseTTL + random(1..300s)`）；2. 多級快取（Caffeine 本地快取 + Redis）；3. Redis 哨兵/Cluster 高可用 + 熔斷限流降級 |

## Snowflake 分散式 ID

相比隨機 UUID（128-bit 字串、無序會導致 MySQL B+Tree 頁分裂效能下降），Snowflake 產生**趨勢遞增的 64-bit `long` 整數**：`1 bit 正號 (0) | 41 bit 毫秒時間戳（可用約 69 年）| 5 bit 機房 ID | 5 bit 機器 ID | 12 bit 同毫秒內序列號（每毫秒單機 4096 筆）`：

```java
static class SnowflakeIdGenerator {
    private static final long EPOCH = 1735689600000L; // 2025-01-01T00:00:00Z
    private static final long WORKER_BITS = 5L, DATACENTER_BITS = 5L, SEQUENCE_BITS = 12L;
    private static final long MAX_WORKER_ID = ~(-1L << WORKER_BITS);
    private static final long MAX_DATACENTER_ID = ~(-1L << DATACENTER_BITS);
    private static final long SEQUENCE_MASK = ~(-1L << SEQUENCE_BITS);
    private static final long WORKER_SHIFT = SEQUENCE_BITS;
    private static final long DATACENTER_SHIFT = SEQUENCE_BITS + WORKER_BITS;
    private static final long TIMESTAMP_SHIFT = SEQUENCE_BITS + WORKER_BITS + DATACENTER_BITS;

    private final long workerId, datacenterId;
    private long sequence = 0L, lastTimestamp = -1L;

    SnowflakeIdGenerator(long datacenterId, long workerId) {
        if (datacenterId < 0 || datacenterId > MAX_DATACENTER_ID) throw new IllegalArgumentException();
        if (workerId < 0 || workerId > MAX_WORKER_ID) throw new IllegalArgumentException();
        this.datacenterId = datacenterId;
        this.workerId = workerId;
    }

    synchronized long nextId() {
        long ts = System.currentTimeMillis();
        if (ts < lastTimestamp) throw new IllegalStateException("Clock moved backwards");
        if (ts == lastTimestamp) {
            sequence = (sequence + 1) & SEQUENCE_MASK;
            if (sequence == 0) {
                while ((ts = System.currentTimeMillis()) <= lastTimestamp) Thread.onSpinWait();
            }
        } else {
            sequence = 0L;
        }
        lastTimestamp = ts;
        return ((ts - EPOCH) << TIMESTAMP_SHIFT)
             | (datacenterId << DATACENTER_SHIFT)
             | (workerId << WORKER_SHIFT)
             | sequence;
    }
}
```

> 生產部署 Snowflake 時須留意 **NTP 時鐘回撥（Clock Skew）** 問題（小幅回撥可等待追上或切換備用 workerId），亦可使用現代替代方案 **UUIDv7**（標準化時間有序 UUID）或 **ULID**。

## 微服務元件對照

| 功能領域 | 早期教材常見（已進入維護/淘汰） | 現代生產主流標準（2025～2026） |
| --- | --- | --- |
| 服務註冊與發現 | Spring Cloud Netflix Eureka | **Kubernetes Service / DNS**、Nacos、Consul |
| 客戶端負載平衡 | Netflix Ribbon | **Spring Cloud LoadBalancer**（或 K8s / Service Mesh） |
| 熔斷、限流與重試 | Netflix Hystrix | **Resilience4j**（輕量函式式設計） |
| API 閘道 | Netflix Zuul 1 | **Spring Cloud Gateway**（支援 WebFlux / Servlet + Virtual Threads） |
| 分散式鏈路追蹤 | Spring Cloud Sleuth | **Micrometer Tracing + OpenTelemetry（OTel）** |
| 宣告式 HTTP 呼叫 | OpenFeign | Spring 6+ 內建 **`@HttpExchange` HTTP Interface** 或 OpenFeign |
| 雲端原生微服務框架 | 僅 Spring Boot | **Spring Boot**（生態最全）、**Quarkus**（K8s/Native 極速啟動）、**Micronaut**（編譯期 DI）、**Helidon** |
