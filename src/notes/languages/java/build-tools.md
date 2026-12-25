# 建置工具：Maven 與 Gradle

> 主要整理自《Java 開發者的 DevOps 工具》。CI 流程與發布見[Git 協作、CI/CD 與供應鏈安全](#/languages/java/delivery/cicd)。

## Maven 與 Gradle 比較

真實團隊專案必須使用建置工具實現「**可重現建置（Reproducible Build）**」與依賴管理：

| 比較面向 | Apache Maven | Gradle |
| --- | --- | --- |
| 設定檔格式 | `pom.xml`（宣告式 XML） | `build.gradle.kts`（Kotlin DSL）或 Groovy |
| 設計哲學 | 約定優於配置，生命週期固定（`validate → compile → test → package → verify → install → deploy`） | 高度彈性的任務 DAG、內建增量編譯與建置快取 |
| 依賴衝突調解 | **最短路徑優先**，路徑相同時**先宣告者優先** | 預設採**最高版本優先**（支援嚴格鎖定） |
| 統一版本管理 | `<dependencyManagement>` 匯入 BOM（如 Spring Boot BOM） | `platform("...")` 匯入 BOM / Version Catalog (`libs.versions.toml`) |
| 除錯依賴樹指令 | `mvn dependency:tree` | `./gradlew dependencies` |

## 依賴作用域、版本調解與生命週期

### 六種依賴作用域（scope）

| scope | 編譯 | 執行 | 測試 | 會傳遞給使用者 | 典型用途 |
| --- | :---: | :---: | :---: | :---: | --- |
| `compile`（預設） | ✅ | ✅ | ✅ | ✅ | 一般函式庫 |
| `provided` | ✅ | ❌ | ✅ | ❌ | 由容器提供，如部署到外部 Tomcat 時的 Servlet API |
| `runtime` | ❌ | ✅ | ✅ | ✅ | JDBC 驅動：程式只依賴 `java.sql` 介面 |
| `test` | ❌ | ❌ | ✅ | ❌ | JUnit、Mockito |
| `system` | ✅ | ❌ | ✅ | ❌ | 指向本機路徑的 JAR，**避免使用**，換台電腦就建不起來 |
| `import` | — | — | — | — | 只能寫在 `<dependencyManagement>`，用來匯入 BOM |

### 為什麼調換兩個依賴的順序，版本就變了？

《Java 開發者的 DevOps 工具》舉的例子：專案同時依賴 `guice 4.2.2`（需要 `guava 25.1-android`）與 `truth 1.0`（需要 `guava 27.0.1-android`），兩者到 `guava` 的距離相同。

- `guice` 寫在前面 → 解析出 **25.1**；`truth` 寫在前面 → 解析出 **27.0.1**。
- 原因是 Maven **從不比較版本新舊**，只看依賴圖中「誰最近」，距離相同就看「誰先出現」。選到舊版時，執行期可能出現 `NoSuchMethodError`。
- 正解是在 `<dependencyManagement>` 明確指定版本，不受順序影響：

```xml
<dependencyManagement>
  <dependencies>
    <!-- 單一函式庫：直接釘住版本 -->
    <dependency>
      <groupId>com.google.guava</groupId>
      <artifactId>guava</artifactId>
      <version>33.5.0-jre</version>
    </dependency>
    <!-- 一整組函式庫：匯入 BOM，之後各依賴都不必寫版本 -->
    <dependency>
      <groupId>org.junit</groupId>
      <artifactId>junit-bom</artifactId>
      <version>6.0.3</version>
      <type>pom</type>
      <scope>import</scope>
    </dependency>
  </dependencies>
</dependencyManagement>
```

### 生命週期實務提醒

- 執行某個階段會**依序跑完它之前的所有階段**：`mvn verify` 包含編譯、單元測試、打包、整合測試。
- **日常與 CI 用 `mvn verify` 就夠了**。`install` 只多做一件事：把工件複製到本機 `~/.m2`，讓「另一個專案」引用。習慣性 `install` 會讓本機殘留的舊快照蓋掉真正的問題。
- 外掛程式版本也要寫死，否則同一份原始碼在不同 Maven 版本下可能建出不同結果，失去可重現性。
