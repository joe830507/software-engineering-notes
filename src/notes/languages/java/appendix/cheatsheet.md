# 常用命令速查

開發與維運常用的命令。

| 場景 | 常用指令 |
| --- | --- |
| 單檔快速執行（Java 11+） | `java Demo.java`（PowerShell 強制 UTF-8：`java "-Dstdout.encoding=UTF-8" Demo.java`） |
| 嚴格指定目標版本編譯 | `javac --release 21 -d out src/com/example/Main.java` |
| 反組譯看編譯器語法糖 | `javap -c -p out/com/example/Main.class` |
| 分析模組依賴 | `jdeps --print-module-deps --ignore-missing-deps app.jar` |
| 裁剪最小執行環境（`jlink`） | `jlink --add-modules java.base,java.logging --strip-debug --no-man-pages --no-header-files --output mini-jre` |
| 檢視執行中 JVM 狀態 | `jcmd <pid> VM.flags` / `jcmd <pid> GC.heap_info` / `jcmd <pid> Thread.print` |
| 線上錄製 60 秒 JFR 效能檔 | `jcmd <pid> JFR.start name=prof duration=60s filename=/tmp/app.jfr` |
| Maven 排查依賴衝突 | `mvn dependency:tree -Dverbose` |
| Gradle 排查依賴衝突 | `./gradlew dependencies --configuration runtimeClasspath` |
| 日常與 CI 的完整建置驗證 | `./mvnw -B -ntp verify` |
| 只執行單一測試類別 / 方法 | `./mvnw test -Dtest=CheckoutTest` / `-Dtest=CheckoutTest#shouldSendMail*` |
| 啟用 `assert` 執行 | `java -ea Demo.java` |
| MySQL 查看實際執行計畫 | `EXPLAIN ANALYZE SELECT ...;` |
| MySQL 慢查詢日誌前 10 名 | `mysqldumpslow -s t -t 10 slow.log` |
| Redis 找出大型 key | `redis-cli --bigkeys` |
| K8s 查看滾動更新 / 回滾 | `kubectl rollout status deploy/<名稱>` / `kubectl rollout undo deploy/<名稱>` |
| K8s 查看 Pod 為何重啟 | `kubectl describe pod <名稱>` / `kubectl logs <名稱> --previous` |
| K8s 查看資源用量 | `kubectl top pod -n <命名空間>` |
| Docker 檢查映像各層大小 | `docker history my-app:latest` |
