# Redis 實戰

> 快取穿透、擊穿、雪崩見[分散式架構與服務保護](#/languages/java/distributed/architecture)。文中的範例以 Redis 8.2 實測。

## 資料結構、持久化與高可用

- **六大常用資料結構與典型場景**：
  - `String`：快取序列化物件、分散式計數器（`INCR`）、分散式鎖（`SET key val NX PX ttl`）。
  - `Hash`：儲存結構化物件欄位（購物車、使用者屬性），可單獨更新某欄位。
  - `List`：簡易時間軸、雙端佇列。
  - `Set`：標籤系統、共同關注交集（`SINTER`）、抽獎去重。
  - `Sorted Set（ZSet）`：即時排行榜（Score 排序）、延遲佇列（時間戳當 Score）。
  - `Stream / Bitmap / HyperLogLog`：輕量訊息流、每日簽到統計、億級 UV 去重估計。
- **持久化策略**：
  - **RDB（快照）**：二進位檔體積小、災難恢復極快，但可能遺失最後一次快照後的數分鐘資料。
  - **AOF（追加日誌）**：記錄每筆寫指令（搭配 `appendfsync everysec` 最多丟 1 秒資料），體積較大；**生產環境推薦開啟「RDB + AOF 混合持久化」**。
- **高可用演進**：單機 → 主從複製（讀寫分離）→ **哨兵模式（Sentinel，自動故障轉移）** → **Redis Cluster（分片水平擴展，16384 個 Hash Slot）**。
- **Java 客戶端選型**：舊教材常用同步阻塞的 **Jedis**（需配 `JedisPool`）；現代 Spring Boot 預設使用基於 Netty 非同步且執行緒安全的 **Lettuce**；若需要開箱即用的分散式鎖（看門狗自動續期）、分散式限流器與布隆過濾器，首選 **Redisson**。

## 交易、Lua 腳本與分散式鎖

### `MULTI` / `EXEC` 與資料庫交易不同

```text
WATCH stock:1            # 樂觀鎖：EXEC 之前若 stock:1 被改過，整組放棄
GET stock:1
MULTI
DECR stock:1
RPUSH orders 1001
EXEC                     # 回傳 nil 代表有人搶先，要重新來過
```

| 狀況 | 結果 |
| --- | --- |
| 指令拼錯（入列時就報錯） | 整組不執行 |
| 執行時才出錯（對字串做 `LPUSH`） | 該指令失敗，**其他指令照常生效，不會回滾** |
| `WATCH` 的 key 被改動 | 整組不執行 |

需要「讀取 → 判斷 → 寫入」的原子操作時，**Lua 腳本**比 `WATCH` 重試更簡單有效率。

### 正確的分散式鎖

```java
@Component
public class RedisLock {
    // 比對與刪除必須是同一個原子操作，否則可能刪掉別人剛拿到的鎖
    private static final RedisScript<Long> UNLOCK = new DefaultRedisScript<>("""
            if redis.call('get', KEYS[1]) == ARGV[1] then
                return redis.call('del', KEYS[1])
            end
            return 0
            """, Long.class);
    private final StringRedisTemplate redis;

    public RedisLock(StringRedisTemplate redis) { this.redis = redis; }

    public <T> Optional<T> tryWithLock(String key, Duration ttl, Supplier<T> action) {
        String token = UUID.randomUUID().toString();               // 每次加鎖用不同的值，代表「這把鎖是我的」
        Boolean locked = redis.opsForValue().setIfAbsent(key, token, ttl); // SET key token NX PX ttl
        if (!Boolean.TRUE.equals(locked)) return Optional.empty();
        try {
            return Optional.ofNullable(action.get());              // 工作時間必須明顯短於 ttl
        } finally {
            redis.execute(UNLOCK, List.of(key), token);
        }
    }
}
```

以上程式碼已用 Redis 8.2 實測：50 條執行緒搶同一把鎖，同時持有者最多 1 個；鎖過期後被別人取得時，原持有者不會誤刪。三個必要條件：**原子地設定值與過期時間、每次使用唯一 token、用 Lua 比對後才刪除**。

即使如此，仍可能因為 GC 停頓或網路延遲，讓鎖過期後舊持有者繼續執行。所以：

- 分散式鎖只用來**減少重複工作**，資料正確性仍要靠資料庫的唯一鍵、條件更新或版本號把關。
- 工作時間不固定時，使用 Redisson 的 `RLock`，它有自動續期機制。

### 複製與維運要點

- 從節點設定指令是 `REPLICAOF <host> <port>`（舊稱 `SLAVEOF`），預設唯讀。複製是**非同步**的，主節點當機可能遺失最後幾筆寫入。
- 線上環境禁用 `KEYS *`，它會阻塞整個執行個體；改用 `SCAN`。
- 刪除大型 key 用 `UNLINK`（背景釋放），不用 `DEL`。
- 一定要設定 `maxmemory` 與淘汰策略。純快取用途選 `allkeys-lru` 或 `allkeys-lfu`；預設的 `noeviction` 在記憶體用完後會讓所有寫入失敗。
- 大量指令改用 **pipeline** 合併送出，減少網路往返；它不保證原子性。
