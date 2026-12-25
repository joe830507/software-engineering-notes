# I/O、NIO 與檔案

> 網路 I/O 見[網路 I/O 與 Netty](#/languages/java/network/netty)。

## I/O 裝飾器與 ZIP

`java.io` 分為**位元組串流**（`InputStream`/`OutputStream`）與**字元串流（`Reader`/`Writer`）**，透過**裝飾器模式**層層套疊（例如 `BufferedInputStream` 加緩衝、`InputStreamReader` 指定編碼轉字元、`ZipOutputStream` 即時壓縮）：

```java
ByteArrayOutputStream baos = new ByteArrayOutputStream();
try (ZipOutputStream zos = new ZipOutputStream(baos)) {
    zos.putNextEntry(new ZipEntry("hello.txt"));
    zos.write("Java ZIP OK".getBytes(StandardCharsets.UTF_8));
    zos.closeEntry();
}
try (ZipInputStream zis = new ZipInputStream(new ByteArrayInputStream(baos.toByteArray()))) {
    ZipEntry entry = zis.getNextEntry();
    String text = new String(zis.readAllBytes(), StandardCharsets.UTF_8);
}
```

## NIO `ByteBuffer`

掌握 NIO 的第一步是徹底搞懂 `Buffer` 的三大指標與四個核心操作：
- **寫入模式**：`position` 指向下一個可寫位置，`limit == capacity`。
- **`flip()`（寫轉讀）**：`limit = position; position = 0;`。
- **`compact()`（未讀完就切回寫）**：把還沒讀完的位元組搬到陣列開頭，將 `position` 移至剩餘資料尾端、`limit = capacity`，避免覆蓋未讀資料。
- **`clear()`（重置準備重寫）**：`position = 0; limit = capacity;`（不清空陣列內容，只重置指標）。

```java
ByteBuffer buf = ByteBuffer.allocate(16);
buf.put("HELLO".getBytes(StandardCharsets.UTF_8)); // pos=5, lim=16
buf.flip();                                         // pos=0, lim=5（準備讀取）
byte[] first2 = new byte[2];
buf.get(first2);                                    // 讀出 "HE"，pos=2, lim=5
buf.compact();                                      // 把 "LLO" 搬到 0..2，pos=3, lim=16
buf.flip();                                         // pos=0, lim=3
byte[] rest = new byte[buf.remaining()];
buf.get(rest);                                      // 讀出 "LLO"
```

- **零拷貝（Zero-Copy）**：使用 `FileChannel.transferTo(pos, count, targetChannel)` 可由 OS 核心直接透過 DMA / `sendfile` 將檔案資料從 Page Cache 傳送至 Socket 緩衝區，免除使用者空間與核心空間之間的多餘複製。
- **Heap Buffer vs Direct Buffer**：`ByteBuffer.allocateDirect(...)` 分配於 JVM 堆外本地記憶體，少一次 I/O 複製，但分配/回收成本較高，適合長期重用的高吞吐網路緩衝區（如 Netty 池化管理）。

## NIO.2：`Path` 與 `Files`

`Files.lines(path)`、`Files.list(dir)`、`Files.walk(root)`、`Files.find(...)` 回傳的 `Stream` 底層持有作業系統檔案描述元（FD），**務必使用 `try-with-resources` 包起來關閉**！

```java
Path tmp = Files.createTempFile("java-handbook-", ".txt");
try {
    Files.writeString(tmp, "line1\nline2\nline3\n");
    try (var lines = Files.lines(tmp)) {
        long count = lines.filter(l -> !l.isBlank()).count(); // 3
    }
} finally {
    Files.deleteIfExists(tmp);
}
```
