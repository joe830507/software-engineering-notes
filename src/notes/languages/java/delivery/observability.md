# 可觀測性與可用性

> 主要整理自《Java 開發者的 DevOps 工具》。Spring 端的設定另見 [Actuator 與可觀測性](#/frameworks/spring/actuator-observability)。

## 可觀測性三大支柱

- **Metrics（度量指標）**：聚焦黃金訊號（延遲 Latency、流量 Traffic、錯誤率 Errors、飽和度 Saturation）＋ JVM GC/Heap/執行緒指標（Micrometer → Prometheus → Grafana）。
- **Logs（結構化日誌）**：輸出 JSON 至 `stdout`/`stderr`（交由容器日誌收集器如 Fluent Bit / Loki 集中收集），每筆帶上 `traceId` / `spanId`。
- **Traces（分散式追蹤）**：透過 **OpenTelemetry** 追蹤請求跨越多個微服務、DB 與 Redis 的耗時瓶頸。
- **持續更新反模式教訓（Knight Capital 事件）**：人工逐台伺服器手動複製部署極易遺漏節點，2012 年 8 月 1 日，8 台伺服器中有 1 台漏升級，舊程式碼被重新啟用的旗標喚醒，45 分鐘內送出約 400 萬筆訂單；原書記載虧損 4.68 億美元（公司最初公告約 4.4 億美元）。唯有**自動化流水線、不可變基礎設施（Immutable Infrastructure）與小步快跑持續更新**，才能兼顧交付速度與生產穩定性。

## 監控、日誌與追蹤設定

### 指標：Micrometer + Prometheus

加入 `micrometer-registry-prometheus` 依賴（scope 為 `runtime`），再開放端點：

```yaml
management:
  endpoints:
    web:
      exposure:
        include: health,info,prometheus     # 不要用 "*"：heapdump、env 會洩漏機密
  server:
    port: 9090                              # 管理端點使用獨立埠，不對外公開
  metrics:
    tags:
      application: ${spring.application.name}
```

> 管理埠獨立後，Kubernetes 探針的 `port` 也要一起改成 `9090`；實測原本的 8080 對 `/actuator/health` 會回傳 404，探針會讓 Pod 不斷重啟。

| 指標類型 | 特性 | 例子 |
| --- | --- | --- |
| Counter | 只增不減 | 訂單總數、錯誤數（查詢時用 `rate()`） |
| Gauge | 可上可下的當下值 | 佇列長度、連線池使用量 |
| Timer | 次數 + 總時間 | API 延遲 |
| Histogram / DistributionSummary | 數值分布 | 計算 P95、P99 |

常用 PromQL：

```text
# 每秒請求數
sum(rate(http_server_requests_seconds_count[5m]))

# 5xx 錯誤比例（沒有任何 5xx 時分子是空的，要用 or vector(0) 補 0，否則圖表與告警顯示「無資料」）
(sum(rate(http_server_requests_seconds_count{status=~"5.."}[5m])) or vector(0))
  / sum(rate(http_server_requests_seconds_count[5m]))

# 依原因分組的 GC 平均暫停時間
sum(rate(jvm_gc_pause_seconds_sum[5m])) by (cause)
  / sum(rate(jvm_gc_pause_seconds_count[5m])) by (cause)

# 連線池有人在排隊
hikaricp_connections_pending > 0
```

> **標籤基數爆炸**：不要把 `userId`、訂單編號放進指標標籤。每一種組合都是一條時間序列，會直接壓垮 Prometheus。這類細節放在日誌或追蹤。

### 日誌守則

- 業務專案一律面向 **SLF4J** 門面（底層接 Logback / Log4j2），善用佔位符 `log.debug("id={}", id)`；若建構訊息成本高，使用 `Supplier`（如 JUL `logger.fine(() -> heavyCalc())` 或 SLF4J 2.0 Fluent API）。
- 使用參數化寫法 `log.debug("order={}", id)`，不要用 `+` 串接；參數計算昂貴時用 `log.atDebug().addArgument(() -> expensive()).log("detail={}")`。
- 記錄例外要把例外物件放在最後一個參數：`log.error("付款失敗 order={}", id, e)`。只印 `e.getMessage()` 會失去堆疊。
- **同一個例外只記一次**：不要每一層都「記錄後再往外拋」。
- 不記錄密碼、Token、信用卡號與個資。
- 等級由環境變數控制（`LOGGING_LEVEL_COM_EXAMPLE=DEBUG`），不必重新建置。
- Spring Boot 3.4+ 內建結構化日誌，設定 `logging.structured.format.console=ecs` 即輸出 JSON。

### 追蹤

一次請求是一條 **trace**，其中每段工作是一個 **span**；跨服務時由 `traceparent` HTTP 標頭傳遞。書中提到的 OpenCensus 與 OpenTracing 已合併為 **OpenTelemetry**，新專案直接採用後者。

正式環境以取樣控制成本（例如 `management.tracing.sampling.probability=0.1`），並在日誌中帶上 `traceId`，才能從一筆錯誤日誌直接跳到完整的呼叫鏈。

### 告警原則

- 針對**使用者感受得到的症狀**告警（錯誤率、延遲），不要針對每個原因（CPU 80%）。
- 每個告警都要能對應到一個處理動作，否則就該刪除。

## 可用性目標與持續更新

### 可用性百分比代表多少停機時間

| 可用性 | 一年可停機 | 可用性 | 一年可停機 |
| --- | --- | --- | --- |
| 99% | 3.65 天 | 99.95% | 4.38 小時 |
| 99.5% | 1.83 天 | 99.99% | 52.56 分鐘 |
| 99.9% | 8.76 小時 | 99.999% | 5.26 分鐘 |

99.99% 以上一年只剩不到一小時，光是值班人員醒來登入就用掉大半，**不可能靠人工處理達成**，必須自動偵測與切換。

- **SLI** 是實際量測值，**SLO** 是內部目標，**SLA** 是對客戶的合約承諾。
- **串聯會相乘**：依賴 5 個各 99.9% 的服務，整體最多約 99.5%。所以非關鍵依賴一定要有逾時與降級。
- 高可用三原則：消除單點故障、故障時能可靠切換、故障發生時能立即察覺。

### 真實案例：四次事故與一個正面示範

| 案例 | 發生什麼事 | 教訓 |
| --- | --- | --- |
| **Knight Capital**（2012） | 8 台伺服器漏更新 1 台，重複使用的旗標喚醒了廢棄程式碼；慌亂中又把另外 7 台退回舊版，災情擴大 | 部署要自動化並驗證每個節點；**不要重複使用舊旗標**；回滾也要考慮當下狀態 |
| **Cloudflare**（2013） | 一條路由規則同時推到 23 個資料中心，路由器記憶體耗盡 | 漸進式推送；邊緣裝置要能自行退回上一份正常設定 |
| **Cloudflare**（2019） | 一條正規表達式造成災難性回溯，全球 CPU 衝到滿載；它通過了 CI，卻因屬於「緊急防護規則」而跳過金絲雀流程 | **設定變更也要走漸進流程**；測試要包含效能與逾時 |
| **Cloudflare**（2020） | 修改骨幹路由時停用了條件而非整條規則，流量全部湧向亞特蘭大，中斷 27 分鐘 | 設定檔等同程式碼，要有審查、測試與監控 |
| **正面案例：行動應用商店** | 更新小而頻繁、自動安裝，使用者幾乎無感 | 頻繁的小更新，比罕見的大更新安全 |

2019 年的事故與 Java 直接相關：`java.util.regex` 同樣採用回溯引擎。不要用使用者輸入組成正規表達式，並避免 `(a+)+`、`.*.*=.*` 這類重疊的量詞；需要處理不可信的樣式時，改用保證線性時間的 RE2/J。

### 持續更新檢查表

- [ ] 任何人都能用一個指令或一次合併完成部署。
- [ ] 新版先送到少量流量，指標惡化時自動停止。
- [ ] 回滾步驟寫成腳本，而且**最近演練過**。
- [ ] 資料庫變更與程式部署分開，並保持前後相容。
- [ ] 功能旗標有負責人與移除日期。
- [ ] 設定、路由與防火牆規則也經過審查與漸進推送。
