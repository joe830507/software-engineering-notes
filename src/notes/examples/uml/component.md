# 元件圖（Component Diagram）：SQL 產生器 v1.1

> 元件圖把系統拆成**可以獨立替換的零件**，並畫出零件之間透過什麼介面相依。它比類別圖高一個層次：不看類別與方法，只看模組、套件、服務。常放在 SDD 的高階設計（HLD），用來討論「哪裡可以拆、改了這裡會影響誰」。

| 項目 | 內容 |
|---|---|
| 分類 | 結構圖 |
| 常見對應文件 | [SDD（HLD）](#/examples/spec/sdd) |
| 本例範圍 | v1.1：前端、範本服務、公司 SSO、Oracle |
| 引用編號 | ADR-001 SQL 在前端產生、ADR-003 後端技術選型 |

## 符號

### 基本元素

| 元素 | 畫法 | 說明 |
|---|---|---|
| 元件（Component） | 方框，標 `«component»` 或右上角畫元件圖示 | 可獨立部署或替換的模組：前端套件、微服務、函式庫 |
| 子系統（Subsystem） | 大方框包住多個元件 | 一組元件的邊界，例如「前端」、「範本服務」 |
| 提供介面（Provided） | 棒棒糖 `──○` | 元件**對外提供**的介面，例如 REST API |
| 需求介面（Required） | 插座 `──(` | 元件**需要別人提供**的介面 |
| 組裝連接（Assembly） | 插座接上棒棒糖 `──(○──` | 需求方與提供方透過這個介面接在一起 |
| 依賴 | 箭頭 `──►` | 元件內部或元件之間的直接相依 |
| 外部系統 | 方框標 `«external»`、`«database»` | 不歸本團隊維護的系統 |

> 本站的文字圖以 `(○` 表示組裝連接：`(` 在需求方那一側，`○` 在提供方那一側。垂直方向寫成 `(○)`，旁邊標介面名稱。

### 元件圖和部署圖的差別

| | 元件圖 | 部署圖 |
|---|---|---|
| 回答 | 系統由哪些**邏輯**模組組成、怎麼相依 | 模組實際跑在哪些**機器**、怎麼連線 |
| 主角 | 元件、介面 | 節點（主機、容器、瀏覽器）、成品（jar、靜態檔） |
| 本例 | 本頁 | [SDD 部署架構](#/examples/spec/sdd)（`template-service` 有 2 個實例、前面有 API Gateway） |

## 範例

### 元件圖

```text
┌─ «subsystem» Browser ────────────────────────────┐
│                                                  │
│  ┌──────────────┐        ┌──────────────┐        │
│  │ AppShell     │───────►│ ToolRegistry │        │
│  └──────────────┘        └──────┬───────┘        │
│                                 │                │
│                                 ▼                │
│  ┌──────────────┐       ┌──────────────────────┐ │
│  │ generate     │◄──────│ OracleTableGenerator │ │
│  └──────────────┘       └──────────┬───────────┘ │
│                                    │             │                      ┌────────────────────┐
│                         ┌──────────▼───────────┐ │          OIDC        │ «external»         │
│                         │ templateApi          │─┼──────────────────(○──┤ Company SSO        │
│                         └──────────┬───────────┘ │              ┌───(○──┤                    │
└────────────────────────────────────┼─────────────┘              │       └────────────────────┘
                                     │                      JWKS  │
                                     │                            │
                                    (○) Templates API (REST)      │
                                     │                            │
┌─ «subsystem» template-service ─────┼─────────────┐              │
│                         ┌──────────┴───────────┐ │              │
│                         │ api                  │─┼──────────────┘
│                         └──────────┬───────────┘ │
│                                    │             │
│                         ┌──────────▼───────────┐ │
│                         │ application          │ │
│                         └──────────┬───────────┘ │
│                                    │             │
│  ┌──────────────┐       ┌──────────▼───────────┐ │
│  │ infra        │──────►│ domain               │ │
│  └──────┬───────┘       └──────────────────────┘ │
└─────────┼────────────────────────────────────────┘
          │
         (○) JDBC
          │
  ┌───────┴────────┐
  │ «database»     │
  │ Oracle 19c     │
  └────────────────┘
```

### 介面一覽

元件圖最重要的產出是**介面清單**：每個 `(○` 都是兩個團隊或兩個模組之間的契約，需要一份規格。

| 介面 | 提供方 | 需求方 | 規格 |
|---|---|---|---|
| Templates API（REST） | template-service／`api` | 前端／`templateApi` | [API 規格書](#/examples/spec/api-spec) |
| OIDC 登入 | Company SSO | 前端／`templateApi` | 公司 SSO 串接文件 |
| JWKS（驗 JWT 公鑰） | Company SSO | template-service／`api` | 公司 SSO 串接文件 |
| JDBC | Oracle 19c | template-service／`infra` | [資料庫設計文件](#/examples/spec/db-design) |

### 前端元件

| 元件 | 對應程式 | 職責 |
|---|---|---|
| `AppShell` | `App.tsx`、`Sidebar.tsx`、`NotePage.tsx` | 側邊欄、路由、決定顯示筆記或工具 |
| `ToolRegistry` | `tools/registry.ts` | 「路徑 → 工具元件」對照表 |
| `OracleTableGenerator` | `OracleTableGenerator.tsx` | 畫面狀態與事件 |
| `generate` | `generate.ts` | 純函式：型別表、產生 SQL、檢核；不依賴 React |
| `templateApi` | `templateApi.ts`（v1.1） | 呼叫範本 API、帶 Token、轉換錯誤 |

> `generate` 只有被依賴，自己不依賴任何元件。它是整個產品的核心，也最容易單獨測試；v2.0 加入 MySQL 時，替換的就是這一塊（見[類別圖](#/examples/uml/class)的 `Dialect`）。

### 後端分層

`template-service` 內部的四個元件就是 Java 的四個套件，依賴方向由外往內：

| 元件 | 套件 | 可以依賴 | 不可依賴 |
|---|---|---|---|
| `api` | `…template.api` | application | infra |
| `application` | `…template.application` | domain | api、infra |
| `domain` | `…template.domain` | （無） | 任何其他層 |
| `infra` | `…template.infra` | domain | api、application |

> 圖上 `infra ──► domain` 的方向是刻意的：`domain` 定義 `TemplateRepository` 介面，`infra` 實作它。資料庫細節被關在 `infra`，換掉 JDBC 不影響其他三層。這種「同一服務內的套件相依」也可以畫成 UML 的**套件圖**（Package Diagram）。

### PlantUML

```text
@startuml
package "Browser" <<subsystem>> {
  [AppShell] --> [ToolRegistry]
  [ToolRegistry] --> [OracleTableGenerator]
  [OracleTableGenerator] --> [generate]
  [OracleTableGenerator] --> [templateApi]
}

package "template-service" <<subsystem>> {
  () "Templates API" as TemplatesApi
  [api] - TemplatesApi
  [api] --> [application]
  [application] --> [domain]
  [infra] --> [domain]
}

component "Company SSO" as SSO <<external>>
() "OIDC" as OIDC
() "JWKS" as JWKS
SSO - OIDC
SSO - JWKS

database "Oracle 19c" as Oracle
() "JDBC" as JDBC
Oracle - JDBC

[templateApi] --( TemplatesApi
[templateApi] --( OIDC
[api] --( JWKS
[infra] --( JDBC
@enduml
```

## 撰寫要點

### 元件怎麼切

| 切法 | 適合 | 本例 |
|---|---|---|
| 依部署單位 | HLD、跨團隊溝通 | 前端、template-service |
| 依分層 | 單一服務內部 | api、application、domain、infra |
| 依業務能力 | 微服務拆分討論 | 範本、使用者、收藏（v1.1 未拆分） |

> 好的元件邊界有兩個特徵：**對外介面少**、**內部改動不影響別人**。如果改一個功能要動五個元件，邊界可能切錯了。

### 常見錯誤

- **每個類別都畫成元件**：元件圖會變成類別圖的翻版。元件至少是一個套件或一個可部署單位。
- **只畫箭頭不畫介面**：`A ──► B` 只說了「有相依」，沒說「依賴什麼」。跨團隊、跨服務的相依，要畫出介面並寫明規格在哪。
- **循環依賴**：A 依賴 B、B 又依賴 A，兩個元件實際上無法分開替換。畫出來看到循環，就是重構的訊號。
- **和部署圖混在一起**：元件圖畫「有哪些零件」，不畫幾台機器、哪個機房。實例數、網路區段請放在部署圖。
