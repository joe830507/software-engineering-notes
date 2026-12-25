# Git 協作、CI/CD 與供應鏈安全

> 主要整理自《Java 開發者的 DevOps 工具》。

## Git 協作工作流

DevOps 不是單一職稱或工具，而是打破開發（Dev）與維運（Ops）對立牆的文化——**「完成的定義（Definition of Done）」不是「我電腦跑得動」，而是「安全地部署上線、可觀測、且能穩定為使用者創造價值」**。

### 五大 Git 分支協作模型對照

| 工作流 | 核心特徵 | 適合團隊與場景 |
| --- | --- | --- |
| **GitHub Flow** | `main` 永遠可部署；短命功能分支 → PR 審查 + CI 全綠 → 合併即發布 | 大多數 Web / 微服務持續交付團隊（最簡潔實用） |
| **Trunk-Based Development（基於主幹開發）** | 極短命分支（<1～2 天）或直接提交主幹 + **Feature Flags** 控制未完成功能隱藏 | 高頻發布（每日多次）、成熟自動化測試的敏捷團隊 |
| **GitLab Flow** | 在 GitHub Flow 基礎上加上環境分支（`staging` / `production`）或發布分支 | 需要多環境漸進簽核上線的企業 |
| **git-flow** | 嚴格區分 `main`、`develop`、`feature/*`、`release/*`、`hotfix/*` | 需同時維護多個歷史大版本的套裝軟體 / SDK（對高頻微服務偏重） |
| **OneFlow** | 簡化版 git-flow（拿掉常駐 `develop`），搭配 rebase + `merge --no-ff` 保留清晰回滾單元 | 希望兼顧版本發佈紀律與乾淨歷史的大型團隊 |

## 供應鏈安全與 DevSecOps

### 套件元資料與倉庫管理

- 「編譯出 JAR 就交出去」遠遠不夠！可靠交付仰賴完整的**元資料（Metadata）**：建置版號、對應 Git Commit SHA、依賴清單、**SBOM（Software Bill of Materials，軟體物料清單，如 CycloneDX / SPDX 格式）**、數位簽章與測試結果。
- 企業內部應架設私有二進位倉庫（**Sonatype Nexus** 或 **JFrog Artifactory**）作為 Maven Central 的代理快取與內部工件發布中心，同時防範外部依賴被下架或投毒。

### 品質門（Quality Gate）與安全性左移（Shift Left）

- **品質門**：在 CI/CD 流水線關鍵節點設立自動化放行規則（單元測試 100% 通過、新增程式碼覆蓋率達標、無嚴重靜態分析告警、無高危 CVSS 依賴漏洞），不通過直接阻斷合併或部署。
- **CVSS（通用漏洞評分系統）**：評估弱點風險不可只看「基本分數（Base Score）」，還須結合**時間度量**（Temporal，有無官方修補或公開 Exploit）與**環境度量**（Environmental，該服務是否暴露在公網）決定修補優先級。

### 四大應用程式安全測試方法比較

| 測試類型 | 全名 | 分析視角與時機 | 核心優勢 | 侷限性 |
| --- | --- | --- | --- | --- |
| **SAST** | 靜態應用程式安全測試 | 白箱掃描原始碼/位元碼（開發/PR 階段） | 最早左移、精準指出問題檔名與行號 | 無法發現執行期組態/環境問題，可能誤報 |
| **DAST** | 動態應用程式安全測試 | 黑箱對運行中的應用模擬攻擊（測試/預發環境） | 貼近真實駭客視角、不限開發語言 | 執行較慢、難直接定位對應原始碼 |
| **IAST** | 互動式應用程式安全測試 | 透過 Agent 結合靜態與執行期資料流（CI 整合測試期） | 準確率高、誤報率低、易整合 CI | 修改位元碼會帶來效能開銷與 Agent 信任風險 |
| **RASP** | 執行期應用程式自我保護 | 嵌入生產環境即時分析並攔截可疑行為 | 能主動防禦零日或未知攻擊向量 | 影響生產效能，錯誤攔截可能衝擊可用性 |

> 補充：**SCA（Software Composition Analysis，軟體組成分析）** 專門掃描 `pom.xml` / `build.gradle` 內的第三方傳遞依賴是否有已知 CVE（例如當年的 Log4Shell），是 Java 專案 CI 最立竿見影的安全防線！

## CI 流水線

### 持續整合的重點是「頻繁」與「立刻修」

《Java 開發者的 DevOps 工具》作者談到早期團隊的做法：建置伺服器接上喇叭，主線一壞就響警報，全員停下來一起修。工具很簡陋，但成功的三個因素至今不變：

1. **整合是例行公事**：每次改動都小，出問題時只需檢查少量程式碼。
2. **失敗容易定位**：因為上一次成功的建置就在不久之前。
3. **壞掉立刻修**：主線紅燈是全隊最高優先，不在壞掉的主線上繼續疊加。

建置腳本要採**敘述式**（宣告要什麼），少用命令式（一步步怎麼做）。CI 執行的指令應該與開發者本機完全相同，也就是同一個 `./mvnw verify`。

### GitHub Actions 範例

```yaml
name: ci
on:
  pull_request:
  push:
    branches: [main]

permissions:
  contents: read                       # 預設最小權限，個別 job 需要時再放寬

concurrency:                           # 同一分支有新提交時，取消還在跑的舊流程
  group: ci-${{ github.ref }}
  cancel-in-progress: true

jobs:
  verify:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps:
      - uses: actions/checkout@v6      # 正式環境建議釘選完整 commit SHA，防止標籤被竄改
      - uses: actions/setup-java@v5
        with:
          distribution: temurin
          java-version: '25'
          cache: maven                 # 快取 ~/.m2
      - name: 編譯、測試、檢查
        run: ./mvnw -B -ntp verify

  image:
    needs: verify                      # 品質門：前一關沒過就不建映像
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    permissions:
      contents: read
      packages: write
    steps:
      - uses: actions/checkout@v6
      - uses: actions/setup-java@v5
        with: { distribution: temurin, java-version: '25', cache: maven }
      - name: 以 Jib 建置並推送（不需要 Docker daemon）
        run: >
          ./mvnw -B -ntp -DskipTests package jib:build
          -Djib.to.image=ghcr.io/${{ github.repository }}:${{ github.sha }}
          -Djib.to.auth.username=${{ github.actor }}
          -Djib.to.auth.password=${{ secrets.GITHUB_TOKEN }}
```

> 驗證範圍：流程檔通過 `actionlint` 檢查；兩個 `run` 步驟的指令已在乾淨的 JDK 25 容器執行通過（映像推送到本機 registry）。**沒有在 GitHub 上實際觸發**，因此快取、權限與推送到 GHCR 未驗證。

使用前先在 `pom.xml` 加入 Jib，並指定非 root 使用者：

```xml
<plugin>
  <groupId>com.google.cloud.tools</groupId>
  <artifactId>jib-maven-plugin</artifactId>
  <version>3.5.1</version>
  <configuration>
    <container>
      <user>1000</user>
    </container>
  </configuration>
</plugin>
```

- **Jib 預設以 root 執行**（實測 `uid=0`），不加 `<user>` 就違反[容器化鐵律](#/languages/java/delivery/docker)的第 5 條。
- 映像名稱必須全部小寫。GitHub 帳號或專案名稱含大寫時，`ghcr.io/${{ github.repository }}` 會推送失敗，要先轉成小寫。

設計要點：

- **同一個映像從測試環境一路用到正式環境**，不要每個環境重新建置。環境差異只靠設定注入。
- 映像標籤用 commit SHA，出事時可以直接對回原始碼；不要使用 `latest`。
- 快的檢查放前面（編譯、單元測試），慢的放後面（整合測試、掃描），讓失敗儘早出現。
- 偶爾失敗的測試（flaky test）要立刻隔離並修復。放著不管，大家會習慣「重跑一次就好」，紅燈就失去意義。

## 工件元資料與發布

### 讓執行中的程式回答「你是哪一版？」

書中把 JDK、作業系統、commit 與建置時間寫進 JAR 的 `MANIFEST.MF`。Spring Boot 專案更簡單，只要產生 `build-info` 與 `git.properties`，就會出現在 `/actuator/info`：

```xml
<plugin>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-maven-plugin</artifactId>
  <executions>
    <execution>
      <goals><goal>build-info</goal></goals>
    </execution>
  </executions>
</plugin>
<plugin>
  <!-- 版本由 spring-boot-starter-parent 管理；舊的 pl.project13.maven 座標已改名 -->
  <groupId>io.github.git-commit-id</groupId>
  <artifactId>git-commit-id-maven-plugin</artifactId>
  <configuration>
    <failOnNoGitDirectory>false</failOnNoGitDirectory>
  </configuration>
</plugin>
```

> ⚠️ `.dockerignore` 排除 `.git` 之後，在 `Dockerfile` 內建置會因為找不到 Git 目錄而**直接失敗**（`.git directory is not found`），所以要加上 `failOnNoGitDirectory=false`。但這樣建出來的映像，`/actuator/info` 的 `git` 會是空的。想保留 commit 資訊，就在 CI 主機上建置再用 Jib 打包，實測可正常顯示。

好的元資料要有**唯一性、語境、清楚的定義與一致的格式**（時間一律用 ISO 8601）。公開前先檢查內容：內部主機名稱、使用者帳號、分支名稱都可能是攻擊者想要的資訊。

> **可重現建置**：把建置時間寫進 JAR，會讓相同原始碼每次產生不同的檔案。需要逐位元比對時，請設定 `project.build.outputTimestamp`，讓時間來自 commit 而不是當下時鐘。實測設定後連續建置兩次，JAR 的 SHA-256 完全相同。

### 發布到倉庫

| 目的地 | 用途 | 方式 |
| --- | --- | --- |
| Maven Local（`~/.m2`） | 本機跨專案試用 | `mvn install` |
| Nexus / Artifactory | 公司內部共享，並代理外部依賴 | `<distributionManagement>` + `mvn deploy` |
| Maven Central | 公開發行 | Central Portal，見下 |

- **SNAPSHOT 可覆蓋，RELEASE 不可變**。正式版發布後絕不重新上傳同版號，有錯就出新版。
- 帳號密碼放在 `~/.m2/settings.xml` 的 `<server>` 或 CI Secret，不能寫進 `pom.xml`。

發布到 Maven Central 的要求：擁有 `groupId` 對應的網域或程式碼託管帳號、提供主 JAR 與 `-sources`、`-javadoc`、每個檔案都有 PGP 簽章、POM 具備授權、開發者與 SCM 資訊。

> ⚠️ 書中設定的 `s01.oss.sonatype.org` 與 `nexus-staging-maven-plugin`（OSSRH）已在 **2025 年 6 月 30 日停止服務**。現在要改用 [Central Portal](https://central.sonatype.com) 與 `org.sonatype.central:central-publishing-maven-plugin`。
