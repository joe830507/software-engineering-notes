# Java 容器化

> 主要整理自《Java 開發者的 DevOps 工具》。

## 容器化最佳實務

容器並非輕量虛擬機，而是利用 Linux 核心三大機制實現行程隔離：**Namespaces**（隔離 PID、網路、檔案系統掛載點）、**cgroups**（嚴格限制 CPU 與記憶體上限）與 **UnionFS（分層寫時複製檔案系統）**。

### Java Docker 映像建構 7 大鐵律

1. **必寫 `.dockerignore`**：排除 `.git`、`target/`、`build/`、`.env`、本機金鑰與 IDE 設定，避免外洩秘密並加快建置語境傳輸。
2. **固定受信任精簡基底映像**：指定精確版本標籤（如 `eclipse-temurin:25-jre-alpine` 或 `25-jre-noble`），絕不在生產環境用 `:latest`。
3. **利用多階段建置（Multi-Stage Build）與層快取**：先單獨 `COPY pom.xml` 下載依賴、再 `COPY src` 編譯；最終執行階段只拷貝產物，把編譯器與原始碼全數留在建置階段。
4. **善用 `jlink` 裁剪 Runtime**（若追求極致體積與更小攻擊面）。
5. **絕不以 `root` 身分執行容器行程**：建立專用非特權系統帳號（`USER app`）。
6. **絕不把密碼/Token 寫進 `Dockerfile` 的 `ENV` 或映像層**：刪除檔案的下一層仍可從歷史層還原出秘密！
7. **免寫 Dockerfile 的 Java 專屬工具**：可採用 Google **Jib**（直接從 Maven/Gradle 插件分層建置並推送 OCI 映像，自動把依賴層、資源層與類別層分開，重編業務碼只需推送幾十 KB！）或 **Cloud Native Buildpacks** / **Eclipse JKube**。

### 生產級 Java 25 LTS 多階段 `Dockerfile`（含依賴層快取與容器記憶體感知）

```dockerfile
# ===== 第一階段：編譯與打包 =====
FROM eclipse-temurin:25-jdk AS build
WORKDIR /workspace

# 先複製建置描述檔並預抓依賴，充分利用 Docker 層快取
COPY mvnw pom.xml ./
COPY .mvn .mvn
RUN ./mvnw -q -B dependency:go-offline

COPY src ./src
RUN ./mvnw -q -B -DskipTests package

# ===== 第二階段：精簡安全執行環境 =====
FROM eclipse-temurin:25-jre
RUN groupadd -r app && useradd -r -g app app
WORKDIR /app
COPY --from=build --chown=app:app /workspace/target/*.jar app.jar

USER app
EXPOSE 8080

# JVM 容器感知：Heap 上限設為容器 cgroup 記憶體的 75%（預留空間給 Metaspace/Direct Memory/OS）
# 明確指定 G1：Java 26 以前在 1 CPU 或小記憶體容器會自動退回 Serial GC
ENTRYPOINT ["java", \
  "-XX:MaxRAMPercentage=75.0", \
  "-XX:+UseG1GC", \
  "-XX:+UseCompactObjectHeaders", \
  "-XX:+ExitOnOutOfMemoryError", \
  "-jar", "app.jar"]
```

這份 `Dockerfile` 已實際建置並執行：行程以 `uid=999(app)` 執行，收到停止訊號後會優雅停機。另外在 1 CPU、512 MB 的容器內**不指定** GC 時，實測 JVM 選用的是 Serial GC，印證了明確加上 `-XX:+UseG1GC` 的必要。

> 在 Windows 建立的專案，`mvnw` 常缺少執行權限，到了 Linux CI 會出現 `Permission denied`。執行一次 `git update-index --chmod=+x mvnw` 並提交即可。
