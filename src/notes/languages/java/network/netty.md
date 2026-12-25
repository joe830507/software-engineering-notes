# 網路 I/O 與 Netty

> 主要整理自《億級流量 Java 高並發與網路編程實戰》，改用 Virtual Threads 與 Netty 4.2 API。

## I/O 模型演進

| 模型 | 運作機制 | 優缺點與現代定位 |
| --- | --- | --- |
| **BIO（阻塞 I/O）** | 傳統 `ServerSocket` 一連線一平台執行緒 | 寫法最簡單，但平台執行緒數有限（C10K 瓶頸） |
| **Virtual Threads + BIO** | `ServerSocket` + `Executors.newVirtualThreadPerTaskExecutor()` | **Java 21+ 新黃金組合**：保留同步直覺寫法，同時撐起數十萬併發連線 |
| **NIO（非阻塞多路複用）** | `Selector`（底層 Linux `epoll` / macOS `kqueue`）單執行緒監控海量 `Channel` | 極高吞吐與低記憶體開銷，但原生 API 複雜且易寫出空輪詢 Bug（實務改用 **Netty**） |
| **AIO（非同步 I/O）** | OS 完成讀寫後透過回呼通知（`AsynchronousSocketChannel`） | Linux 底層實作優勢不如 `epoll`，在 Java 網路伺服器實務較少採用 |

### 現代 Virtual Threads TCP Echo Server + Client（30 行取代舊書複雜執行緒池）

```java
try (ServerSocket server = new ServerSocket(0, 50, InetAddress.getLoopbackAddress())) {
    int port = server.getLocalPort();
    Thread serverThread = Thread.ofVirtual().start(() -> {
        try (Socket client = server.accept();
             var in = new BufferedReader(new InputStreamReader(client.getInputStream(), StandardCharsets.UTF_8));
             var out = new PrintWriter(new OutputStreamWriter(client.getOutputStream(), StandardCharsets.UTF_8), true)) {
            String line = in.readLine();
            out.println("ECHO:" + line);
        } catch (IOException ignored) {}
    });

    try (Socket sock = new Socket(InetAddress.getLoopbackAddress(), port);
         var out = new PrintWriter(new OutputStreamWriter(sock.getOutputStream(), StandardCharsets.UTF_8), true);
         var in = new BufferedReader(new InputStreamReader(sock.getInputStream(), StandardCharsets.UTF_8))) {
        out.println("ping-virtual-thread");
        System.out.println(in.readLine()); // ECHO:ping-virtual-thread
    }
    serverThread.join(2000);
}
```

- **UDP（無連線資料元）**：透過 `DatagramSocket` 與 `DatagramPacket` 傳送，無三次握手開銷、不保證送達與順序，適合 DNS、即時音視訊串流、遊戲狀態廣播與 QUIC/HTTP/3 底層。

## Netty 核心架構

當你需要實作**自訂二進位協定、即時通訊閘道、WebSocket 叢集、RPC 框架、代理伺服器或超大規模長連線**時，**Netty** 仍是 Java 生態的王者。

### 主從 Reactor 多執行緒模型（Netty 標準配置）

> Netty 4.2 起 `NioEventLoopGroup` 已標示為棄用，新程式改用 `new MultiThreadIoEventLoopGroup(NioIoHandler.newFactory())`；Netty 4.1 與舊書仍是前者。可執行範例見本頁「Netty 可執行範例」。

1. **Boss `EventLoopGroup`**（通常 1 條執行緒）：只負責監聽 `OP_ACCEPT` 接收新 TCP 連線，並將建立好的 `SocketChannel` 註冊給 Worker Group。
2. **Worker `EventLoopGroup`**（通常 `CPU * 2` 條執行緒）：每個 `EventLoop` 綁定單一執行緒與一個 `Selector`，負責數千條連線的 `OP_READ` / `OP_WRITE` 與事件派發。**同一條連線的生命週期固定由同一個 `EventLoop` 處理，天然避免連線內併發競爭！**
3. **重度阻塞業務切離**：切勿在 Worker EventLoop 內執行慢速 JDBC/HTTP 阻塞呼叫，必須交給獨立業務執行緒池（或虛擬執行緒）處理。

### Netty 四大關鍵技術點

- **`ChannelPipeline` 責任鏈**：資料進入由頭到尾經過 `ChannelInboundHandler`（解碼 → 業務處理）；資料送出由尾到頭經過 `ChannelOutboundHandler`（編碼 → 寫出）。
- **`ByteBuf`（完勝 JDK `ByteBuffer`）**：
  - 分離 `readerIndex` 與 `writerIndex`，再也不必手忙腳亂呼叫 `flip()`。
  - 支援池化堆外直接記憶體（`PooledByteBufAllocator`）大幅減少 GC 壓力，以及 **`CompositeByteBuf` 零拷貝組合**。
  - **注意記憶體洩漏**：`ByteBuf` 採手動引用計數（`ReferenceCountUtil.release(msg)`），繼承 `SimpleChannelInboundHandler` 可自動釋放。
- **TCP 黏包與拆包（Stream-based 特性）四大解法**：
  1. 固定長度：`FixedLengthFrameDecoder`
  2. 分隔符號：`DelimiterBasedFrameDecoder` / `LineBasedFrameDecoder`
  3. **長度欄位前綴（生產自訂協定最推薦）**：`LengthFieldBasedFrameDecoder`（標頭寫明封包長度 + 訊息體）
  4. 標準上層協定：HTTP / WebSocket / Protobuf Varint32
- **心跳檢測防假死**：加入 `IdleStateHandler(readerIdle, writerIdle, allIdle)` 偵測閒置連線，定時發送 Ping/Pong 或主動踢除死連線。

## Netty 可執行範例

《億級流量》把 Netty 程式歸納為固定三段：**啟動類別 → 初始化器（組裝 pipeline）→ 自訂處理器**。以下以 Netty 4.2 API 實作，協定是「4 bytes 長度 + UTF-8 內容」：

```java
/** 協定：4 bytes 長度 + UTF-8 內容，解決黏包與拆包。 */
static final class EchoServer implements AutoCloseable {
    private final EventLoopGroup boss = new MultiThreadIoEventLoopGroup(1, NioIoHandler.newFactory());
    private final EventLoopGroup workers = new MultiThreadIoEventLoopGroup(NioIoHandler.newFactory());
    private final Channel channel;

    EchoServer(int port, int idleMillis) throws InterruptedException {
        channel = new ServerBootstrap()
                .group(boss, workers)                            // boss 收連線，workers 處理讀寫
                .channel(NioServerSocketChannel.class)
                .childHandler(new ChannelInitializer<SocketChannel>() {
                    @Override protected void initChannel(SocketChannel ch) {
                        ch.pipeline()
                          .addLast(new IdleStateHandler(idleMillis, 0, 0, TimeUnit.MILLISECONDS)) // 讀閒置偵測
                          .addLast(new LengthFieldBasedFrameDecoder(64 * 1024, 0, 4, 0, 4))       // 入站：切出完整訊息
                          .addLast(new LengthFieldPrepender(4))                                   // 出站：補上長度
                          .addLast(new StringDecoder(StandardCharsets.UTF_8))
                          .addLast(new StringEncoder(StandardCharsets.UTF_8))
                          .addLast(new EchoHandler());                                            // 業務邏輯放最後
                    }
                })
                .bind(port).sync().channel();
    }

    int port() { return ((java.net.InetSocketAddress) channel.localAddress()).getPort(); }

    @Override public void close() {
        channel.close();
        boss.shutdownGracefully();
        workers.shutdownGracefully();
    }
}

static final class EchoHandler extends SimpleChannelInboundHandler<String> {
    @Override protected void channelRead0(ChannelHandlerContext ctx, String msg) {
        ctx.writeAndFlush("ECHO:" + msg);                        // 這裡在 EventLoop 執行緒上，不可做阻塞呼叫
    }
    @Override public void userEventTriggered(ChannelHandlerContext ctx, Object evt) throws Exception {
        if (evt instanceof IdleStateEvent) ctx.close();          // 太久沒收到資料（含心跳）→ 視為假死，關閉連線
        else super.userEventTriggered(ctx, evt);
    }
    @Override public void exceptionCaught(ChannelHandlerContext ctx, Throwable cause) {
        cause.printStackTrace();
        ctx.close();
    }
}
```

本機以 Netty 4.2.17 實測，一次涵蓋三種狀況：

- 兩則訊息黏在同一次 `write` 送出 → 正確拆成兩則處理。
- 一則訊息故意分兩段、相隔 100 ms 送出 → 正確合併後才觸發 `channelRead0`。
- 連線閒置超過設定的 700 ms → 伺服器主動關閉連線。

依賴只需要 `netty-handler`（會一併帶入 transport、codec、buffer）。常見錯誤：

| 錯誤 | 後果 | 正解 |
| --- | --- | --- |
| 在 `channelRead0` 內查資料庫 | 卡住整條 `EventLoop`，上面數千條連線一起停擺 | 交給虛擬執行緒執行，完成後再 `ctx.writeAndFlush(...)` |
| 有狀態的處理器標 `@Sharable` 共用 | 多條連線的狀態互相污染 | 每條連線在 `initChannel` 內 `new` 一個 |
| `LengthFieldBasedFrameDecoder` 上限設太大 | 惡意長度值耗盡記憶體 | 依協定設定合理的最大長度 |
| 客戶端沒有送心跳 | 正常但安靜的連線被踢掉 | 客戶端以 `writerIdleTime` 觸發送出 Ping，間隔約為伺服器逾時的 1/3 |

HTTP 服務則把解碼器換成 `HttpServerCodec` + `HttpObjectAggregator`；WebSocket 再加上 `WebSocketServerProtocolHandler`，它會處理握手與 Ping/Pong。一般業務 API 請直接用 Spring Boot，不需要手寫這一層。
