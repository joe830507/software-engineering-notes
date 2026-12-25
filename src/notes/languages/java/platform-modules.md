# 平台、編譯與模組化

> 主要整理自《Java SE 14 技術手冊》，補充到 Java 25。JDK、JRE、JVM 的簡表見[基礎語法](#/languages/java/basics)。

## Java 平台與發行版

《Java SE 14 技術手冊》一開篇就強調一個核心觀念：**Java 不只是程式語言，而是一整套由 JCP（Java Community Process）與 JSR / JEP 推動的開放標準規範**。

- **JVM（Java Virtual Machine）**：執行位元碼（`.class`）的抽象電腦。它屏蔽底層作業系統與 CPU 差異（「Write Once, Run Anywhere」），同時提供類別載入、位元碼驗證、解釋執行 + 即時編譯（JIT C1/C2）、記憶體管理與垃圾回收（GC）。
- **JDK（Java Development Kit）**：開發者使用的完整工具集，包含 `javac`（編譯器）、`java`（啟動器）、`jar`、`javap`（反組譯器）、`jdeps`（依賴分析）、`jlink`（客製化映像）、`jcmd` / `jfr`（診斷與效能剖析）。
- **JRE 的歷史演變**：在 Java 8 以前，使用者電腦常另外安裝獨立的 JRE；Java 9 引入模組化，**自 Java 11 起 Oracle JDK 不再另外提供獨立 JRE**，改為透過 `jlink` 為應用量身裁剪最小執行環境，或在容器內使用精簡 JDK/JRE 基底映像。
- **平台命名演進**：
  - **Java SE（Standard Edition）**：桌面、命令列、伺服器與微服務的共同核心。
  - **Jakarta EE（前身為 J2EE / Java EE）**：企業級規格（Servlet、JPA、CDI、JAX-RS 等），套件前綴已由 `javax.*` 遷移至 `jakarta.*`。

### 常見 OpenJDK 發行版選型

| 發行版 | 維護方 | 特色與適用情境 |
| --- | --- | --- |
| **Eclipse Temurin** | Adoptium（Eclipse 基金會） | 社群標準首選、通過 TCK 認證、Docker 官方常用基底映像 |
| **Amazon Corretto** | AWS | 免費長期支援、針對雲端與 AWS 生產環境最佳化 |
| **Azul Zulu** | Azul Systems | 平台支援最廣（含多種架構與舊版商業支援） |
| **Oracle JDK** | Oracle | 商業授權條款隨版本變動（NFTC 免費條款有期限），企業使用前須確認授權 |
| **GraalVM** | Oracle / 社群 | 支援 Native Image（AOT 編譯成原生執行檔），適合極速啟動的 Serverless/微服務 |

## 編譯與類別檔版本

理解命令列工具如何運作，能讓你徹底看懂 IDE 與建置工具背後到底在做什麼：

```bash
# 1. 指定原始碼根目錄 (-sourcepath)、相依類別路徑 (-cp)、編譯輸出目錄 (-d)
javac -sourcepath src -cp "lib/*" -d out --release 21 src/com/example/Main.java

# 2. 執行編譯後的位元碼（注意傳的是「完全限定類別名稱」，不是檔案路徑）
java -cp "out:lib/*" com.example.Main        # Linux / macOS 用冒號 :
java -cp "out;lib/*" com.example.Main        # Windows 用分號 ;

# 3. 反組譯 .class 檔，直接看編譯器幫你做了哪些語法糖！
javap -c -p out/com/example/Main.class
```

> **`--release N` 比 `-source N -target N` 更安全！** 因為 `--release 21` 不只控制位元碼版本，還會一併檢查你是否誤用了 Java 21 還不存在的新標準庫 API。

### Class File Major Version 對照

遇到 `UnsupportedClassVersionError` 時，用這張表查出是哪一版編譯的。

| Major Version | 對應 JDK 版本 | Major Version | 對應 JDK 版本 |
| --- | --- | --- | --- |
| 52 | Java 8 | 65 | **Java 21 (LTS)** |
| 55 | Java 11 (LTS) | 68 | Java 24 |
| 61 | **Java 17 (LTS)** | 69 | **Java 25 (LTS)** |
| 63 | Java 19 | 71 | Java 27 |

## 精簡原始檔（Java 25）

傳統專案中的標準進入點（需符合「`public` 類別名稱與 `.java` 檔名大小寫完全一致」）：

```java
package com.example.demo;

public class HelloWorld {
    public static void main(String[] args) {
        System.out.println("Hello, Java!");
    }
}
```

**Java 25 LTS 的大幅簡化（JEP 512 精簡原始檔與實例 `main` + JEP 511 模組匯入）**：
讓初學者、演算法練習與單檔腳本不必先背誦 `public static void main(String[] args)` 樣板，同時內建 `java.lang.IO` 工具簡化輸出入：

```java
import module java.base; // JEP 511：一次匯入 java.base 匯出的所有套件；精簡原始檔其實已自動匯入，此行可省略

void main() {            // JEP 512：無須宣告外層 class、無須 public static 與 String[] args
    IO.println("=== Java 25 Compact Source File OK ===");
    IO.println("Running on Java " + System.getProperty("java.version"));
    var nums = List.of(1, 2, 3, 4, 5);
    IO.println("First=" + nums.getFirst() + ", Last=" + nums.getLast() + ", Rev=" + nums.reversed());
}
```

```bash
# Java 11+ 支援單檔直接編譯並執行於記憶體中
java CompactDemo.java
# Windows PowerShell 確保 UTF-8 輸出中文不亂碼：
java "-Dstdout.encoding=UTF-8" CompactDemo.java
```

- **Markdown JavaDoc（Java 23，JEP 467）**：直接用 `///` 寫出清爽的 Markdown 文件註解，支援標題、清單、程式碼區塊與 `[連結][String]`。

## JPMS 模組化與 `jlink`

Java 9 引入的 **JPMS（Java Platform Module System，Project Jigsaw）** 解決了長年的「JAR Hell（類別路徑衝突）」與「`public` 過度暴露導致無法真正封裝」兩大痛點。

### 模組的三種形態

1. **具名模組（Named Module）**：包含 `module-info.class`，置於 `--module-path`（`-p`），享有強封裝與可靠依賴檢查。
2. **自動模組（Automatic Module）**：沒有 `module-info.class` 的舊 JAR 被放進 `--module-path` 時，JVM 自動依 `Automatic-Module-Name`（或檔名）賦予模組名，並預設匯出所有套件、可讀取所有模組（作為遷移橋樑）。
3. **未命名模組（Unnamed Module）**：放在傳統 `--class-path` 上的所有 JAR，維持舊版相容性。

### `module-info.java` 完整指令速查

```java
module com.example.order {
    requires java.logging;                              // 依賴標準日誌模組
    requires transitive com.example.domain;             // 傳遞依賴：使用本模組的人也會自動可讀 domain
    requires static lombok;                             // 僅編譯期需要，執行期可選

    exports com.example.order.api;                      // 公開指定套件（其他套件即使類別是 public 也不可存取！）
    exports com.example.order.internal to com.example.test; // 限定匯出（Qualified Export）

    opens com.example.order.dto to com.fasterxml.jackson.databind; // 僅開放執行期反射存取

    uses com.example.payment.PaymentProvider;           // 宣告使用 SPI 服務介面
    provides com.example.payment.PaymentProvider        // 宣告提供 SPI 實作
        with com.example.order.StripePaymentProvider;
}
```

### 使用 `jdeps` 分析依賴與 `jlink` 製作超精簡執行時期映像

透過 `jlink`，原本超過 300 MB 的完整 JDK 可裁剪為只包含必要模組的 **30～60 MB** 獨立執行環境（非常適合容器部署）：

```bash
# 1. 編譯模組
javac -d mods/com.example.app src/com.example.app/module-info.java src/com.example.app/com/example/app/Main.java

# 2. 分析應用實際用到了哪些 JDK 模組
jdeps --print-module-deps --module-path mods -m com.example.app

# 3. 打包成模組 JAR（可指定進入點 --main-class）
jar --create --file dist/app.jar --main-class com.example.app.Main -C mods/com.example.app .

# 4. 使用 jlink 建立專屬精簡執行時期映像（壓縮並去除偵錯符號與標頭檔）
jlink --module-path "$JAVA_HOME/jmods:dist" \
      --add-modules com.example.app \
      --strip-debug --no-man-pages --no-header-files --compress=zip-6 \
      --output runtime-image

# 5. 檢查內含模組並執行
./runtime-image/bin/java --list-modules
./runtime-image/bin/java -m com.example.app
```

> 若舊框架因反射存取 JDK 內部 API 報 `InaccessibleObjectException`，可在啟動參數暫時放寬封裝（例如 `--add-opens java.base/java.lang=ALL-UNNAMED`），但長期仍應升級框架版本。
