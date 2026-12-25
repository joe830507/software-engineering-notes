# RPC 與 gRPC

> 主要整理自《億級流量 Java 高並發與網路編程實戰》。

## RPC 原理與框架比較

### RPC 的本質（如何讓呼叫遠端服務像呼叫本地方法一樣？）

1. **介面代理**：客戶端透過 **JDK 動態代理** 攔截介面方法呼叫，封裝成 `{介面名, 方法名, 參數型別, 參數值}` 請求物件。
2. **高效序列化**：將請求物件轉為精簡二進位（首選 **Protocol Buffers**，遠比 Java 原生序列化與 JSON 更小、更快、強型別）。
3. **網路傳輸**：透過 Netty 長連線（或 HTTP/2 多路複用）送往服務提供者。
4. **服務發現與負載平衡**：透過註冊中心（Kubernetes DNS / Nacos / Consul / ZooKeeper）取得健康節點列表。

| 框架 | 通訊協定 | 序列化 | 跨語言能力 | 現代定位 |
| --- | --- | --- | --- | --- |
| **gRPC** | HTTP/2（多路複用、雙向串流） | Protobuf | 極強（Go/Java/Python/Rust/Node 全支援） | 雲端原生與跨語言微服務 RPC 首選 |
| **Apache Dubbo 3** | Triple（相容 gRPC）/ Dubbo 協定 | Hessian2 / Protobuf | 強（Dubbo 3 擁抱雲原生與 gRPC 互通） | 大型 Java 微服務治理生態常見 |
| **Apache Thrift** | 自訂二進位 / Compact | Thrift IDL | 強 | 大數據生態（Hive/HBase）仍常見 |
| **Java RMI** | JRMP（Java 專屬） | Java 原生序列化 | 僅限 Java | 歷史技術，新專案不再推薦 |

## gRPC 可執行範例

gRPC 支援四種通訊方式，差別在請求與回應是單一訊息還是串流：

| 方式 | `.proto` 寫法 | 適用 |
| --- | --- | --- |
| Unary | `rpc F (A) returns (B)` | 一般查詢與指令 |
| Server streaming | `rpc F (A) returns (stream B)` | 訂閱更新、分批回傳大量資料 |
| Client streaming | `rpc F (stream A) returns (B)` | 上傳檔案、批次匯入 |
| Bidirectional | `rpc F (stream A) returns (stream B)` | 聊天、即時協作 |

### 第一步：定義契約

```protobuf
syntax = "proto3";
package shop.v1;
option java_multiple_files = true;
option java_package = "com.example.stock";

service StockService {
  rpc GetStock (StockRequest) returns (StockReply);            // Unary：一問一答
  rpc WatchStock (StockRequest) returns (stream StockReply);   // Server streaming：一問多答
}
message StockRequest { string sku = 1; }                       // 編號一旦發布就不可更改或重用
message StockReply   { string sku = 1; int32 quantity = 2; }
```

請求與回應一定要是 `message`，不能直接寫 `int32`。多包一層的好處是日後可以加欄位而不破壞相容性；刪除欄位時要用 `reserved` 保留編號。

### 第二步：實作服務

`StockServiceGrpc`、`StockRequest`、`StockReply` 都由 `protoc` 與 `protoc-gen-grpc-java` 產生（Maven 使用 `protobuf-maven-plugin`，Gradle 使用 `com.google.protobuf` 外掛）。產生的程式碼**不要手改、也不要提交到 Git**。

```java
static final class StockServiceImpl extends StockServiceGrpc.StockServiceImplBase {
    private final Map<String, Integer> stock = Map.of("BOOK-1", 7);

    @Override
    public void getStock(StockRequest req, StreamObserver<StockReply> out) {
        Integer qty = stock.get(req.getSku());
        if (qty == null) {                                       // 用標準狀態碼回報錯誤，不要直接拋例外
            out.onError(Status.NOT_FOUND.withDescription("沒有商品 " + req.getSku()).asRuntimeException());
            return;
        }
        out.onNext(StockReply.newBuilder().setSku(req.getSku()).setQuantity(qty).build());
        out.onCompleted();                                       // 忘了呼叫，客戶端會一直等到逾時
    }

    @Override
    public void watchStock(StockRequest req, StreamObserver<StockReply> out) {
        for (int q = 3; q >= 1; q--) {
            out.onNext(StockReply.newBuilder().setSku(req.getSku()).setQuantity(q).build());
        }
        out.onCompleted();
    }
}
```

### 第三步：啟動與呼叫

```java
Server server = ServerBuilder.forPort(0).addService(new StockServiceImpl()).build().start();
ManagedChannel channel = ManagedChannelBuilder.forAddress("localhost", server.getPort())
        .usePlaintext()                                      // 僅限本機測試，正式環境要用 TLS
        .build();                                            // Channel 建立成本高，整個應用共用一個
try {
    var stub = StockServiceGrpc.newBlockingStub(channel);
    var request = StockRequest.newBuilder().setSku("BOOK-1").build();

    // 每次呼叫都設期限，伺服器端也會收到並可提早中止
    int quantity = stub.withDeadlineAfter(2, TimeUnit.SECONDS).getStock(request).getQuantity(); // 7

    var updates = new ArrayList<Integer>();
    stub.withDeadlineAfter(2, TimeUnit.SECONDS)
        .watchStock(request).forEachRemaining(r -> updates.add(r.getQuantity()));                // [3, 2, 1]

    try {
        stub.getStock(StockRequest.newBuilder().setSku("NOPE").build());
    } catch (StatusRuntimeException e) {
        System.out.println(e.getStatus().getCode());         // NOT_FOUND
    }
} finally {
    channel.shutdown().awaitTermination(3, TimeUnit.SECONDS);
    server.shutdown().awaitTermination(3, TimeUnit.SECONDS);
}
```

> gRPC 使用長連線，Kubernetes 的一般 Service 只在**建立連線時**分流，之後所有請求都會落在同一個 Pod。解法是改用 headless Service 並在客戶端設定 `defaultLoadBalancingPolicy("round_robin")`，或導入 Service Mesh。
