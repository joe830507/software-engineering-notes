# 附錄 B　Java 與 Go 對照

| Java | Go |
| --- | --- |
| `class` + `extends` | `struct` + 內嵌（組合） |
| `implements` | 隱性實作 |
| `try/catch` | `if err != nil`、`errors.Is`／`errors.As` |
| `finally`、try-with-resources | `defer` |
| `Optional<T>` | `(T, bool)`，或用指標表示可為空 |
| `List<T>`、`Map<K,V>` | `[]T`、`map[K]V` |
| Stream API | `for` 迴圈，或 `slices`／`maps` 搭配迭代器 |
| `enum` | `const` + `iota` + 驗證函式 |
| `ExecutorService`、`CompletableFuture` | goroutine + 通道、`errgroup` |
| `synchronized` | `sync.Mutex`（⚠️ **不可重入**） |
| `ThreadLocal`、MDC | 明確傳遞 `context.Context` |
| Spring DI 容器 | 在 `main` 手動組裝建構函式 |
| `@Transactional` | 明確的 `BeginTx`／`Commit`／`Rollback` |
| JUnit + Mockito | `testing` + 手寫替身 |
| Maven、Gradle | `go mod` + `go build` |
| Checkstyle、SpotBugs | `gofmt`、`go vet`、`golangci-lint` |
| JFR | `pprof`、`runtime/trace` |
| JMH | `testing.B` + `benchstat` |
| `-Xmx` | `GOMEMLIMIT`（⚠️ 是軟性上限） |

從 Java 轉來常犯的錯：

1. 一開始就建立大量介面與分層。Go 偏好先寫具體型別，需要時再抽象。
2. 把 `panic` 當例外用。
3. 為每個欄位寫 getter／setter。需要公開就直接用大寫欄位；真的需要 getter 時也不加 `Get` 前綴。
4. 忘記結構是值，結果只改到複本。
5. 啟動 goroutine 卻沒有規劃如何結束。
