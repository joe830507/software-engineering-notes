# Kubernetes 部署

> 主要整理自《Java 開發者的 DevOps 工具》，設定以 kind（Kubernetes 1.36）實測。

## Deployment 與探針

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: order-service
spec:
  replicas: 3
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxUnavailable: 0   # 零中斷滾動升級：先起新 Pod 就緒再停舊 Pod
      maxSurge: 1
  selector:
    matchLabels:
      app: order-service
  template:
    metadata:
      labels:
        app: order-service
    spec:
      terminationGracePeriodSeconds: 45
      containers:
        - name: app
          image: registry.example.com/team/order-service:1.4.2
          ports:
            - containerPort: 8080
          resources:
            requests:
              cpu: "500m"
              memory: "512Mi"
            limits:
              cpu: "1000m"
              memory: "1Gi"
          # 1. 啟動探針：保護冷啟動較慢的 JVM，未通過前不觸發 liveness
          startupProbe:
            httpGet:
              path: /actuator/health/liveness
              port: 8080
            failureThreshold: 30
            periodSeconds: 2
          # 2. 就緒探針：未通過時自動從 Service 流量摘除（啟動中、優雅停機中）
          readinessProbe:
            httpGet:
              path: /actuator/health/readiness
              port: 8080
            periodSeconds: 5
          # 3. 存活探針：應用已無法自行恢復（HTTP 完全無回應等）時由 kubelet 重啟容器
          livenessProbe:
            httpGet:
              path: /actuator/health/liveness
              port: 8080
            periodSeconds: 10
          lifecycle:
            preStop:
              exec:
                command: ["sh", "-c", "sleep 5"] # 等待 K8s 路由規則更新完畢再送 SIGTERM 優雅停機
```

> ⚠️ **探針不會自動檢查資料庫**：Spring Boot 的 `readiness` 群組預設只看應用自身狀態。要納入資料庫得明確設定 `management.endpoint.health.group.readiness.include=readinessState,db`，而且要想清楚後果：共用的資料庫一抖動，**所有** Pod 會同時被摘除流量。`liveness` 則絕對不要納入外部依賴，否則資料庫故障會引發全體容器輪流重啟。另外，`liveness` 只在 HTTP 端點無回應時失敗，少數業務執行緒死結並不會被它發現，那要靠 `jcmd <pid> Thread.print` 與監控告警。

上面的清單已在 kind（Kubernetes 1.36）實測：滾動更新期間持續發出 10,013 個請求，**失敗 0 個**。

## 部署策略比較

| 策略 | 運作方式 | 優點 | 風險與成本 |
| --- | --- | --- | --- |
| **Rolling Update（滾動更新）** | 逐批替換舊 Pod（K8s 預設） | 無須額外翻倍資源、零停機 | 升級期間新舊版本並存（API 與 DB Schema 須向後相容！） |
| **Blue-Green（藍綠部署）** | 同時維護兩套完整環境，驗證完一次切換全部流量 | 秒級回滾、無版本並存問題 | 瞬時需雙倍算力資源 |
| **Canary（金絲雀發布）** | 先導 1%～5% 真實流量到新版本，觀察指標正常再逐步放量 | 爆炸半徑最小、以真實流量驗證 | 需要智慧路由（Ingress / Service Mesh）與即時監控 |
| **Recreate（重建）** | 先全停舊版再起新版 | 簡單、無並存衝突 | **會造成服務中斷**，僅限內部批次或開發環境 |

## 配額、擴縮與持久資料

### `requests` 與 `limits`

- **`requests`**：排程依據，保證拿得到的量。
- **`limits`**：上限。CPU 超過會被**節流**（變慢），記憶體超過會被**直接終止**（`OOMKilled`，exit code 137）。
- 只寫 `limits` 沒寫 `requests` 時，Kubernetes 會把 `requests` 設成與 `limits` 相同。

給 Java 服務的建議：

1. **記憶體的 `requests` 與 `limits` 設為相同**，避免節點吃緊時被優先驅逐。Heap 用 `-XX:MaxRAMPercentage` 依容器上限計算，要留空間給 Metaspace、執行緒堆疊與直接記憶體。
2. **CPU `requests` 不要太小**。JVM 啟動時的 JIT 編譯很吃 CPU，書中範例的 100m～200m 會讓 Spring Boot 啟動非常緩慢，甚至被啟動探針判定失敗。
3. 是否設定 CPU `limits` 要看團隊政策：設了可避免干擾鄰居，但尖峰時的節流會拉高 P99 延遲，而且 JVM 會依它決定 GC 與執行緒數（見[垃圾回收](#/languages/java/advanced/jvm-gc)）。

### 為團隊設定配額

```yaml
apiVersion: v1
kind: ResourceQuota              # 整個 namespace 的總量上限
metadata:
  name: team-quota
  namespace: shop
spec:
  hard:
    requests.cpu: "8"
    requests.memory: 16Gi
    limits.memory: 24Gi
    pods: "40"
---
apiVersion: v1
kind: LimitRange                 # 沒寫 resources 的容器套用這組預設值
metadata:
  name: container-defaults
  namespace: shop
spec:
  limits:
    - type: Container
      defaultRequest: { cpu: 250m, memory: 512Mi }
      default: { memory: 1Gi }
```

設了 `requests.cpu` 等配額後，**沒有宣告 `requests` 的 Pod 會被拒絕建立**，所以要同時提供 `LimitRange` 預設值。

### 自動擴縮

```yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: order-service
  namespace: shop
spec:
  scaleTargetRef: { apiVersion: apps/v1, kind: Deployment, name: order-service }
  minReplicas: 3
  maxReplicas: 10
  metrics:
    - type: Resource
      resource:
        name: cpu
        target: { type: Utilization, averageUtilization: 70 }   # 以 requests.cpu 為 100% 計算
  behavior:
    scaleDown:
      stabilizationWindowSeconds: 300                           # 縮容前觀察 5 分鐘，避免忽大忽小
---
apiVersion: policy/v1
kind: PodDisruptionBudget                                       # 節點維護時至少保留 2 個 Pod
metadata:
  name: order-service
  namespace: shop
spec:
  minAvailable: 2
  selector:
    matchLabels: { app: order-service }
```

計算公式：`期望副本數 = ceil(目前副本數 × 目前指標 ÷ 目標指標)`。例如 3 個 Pod、CPU 使用率 138%、目標 70%，就擴為 6 個（實測加壓約 30 秒後開始擴容）。使用 CPU 指標需要叢集安裝 Metrics Server。

啟用 HPA 後要**移除 Deployment 清單中的 `replicas`**，否則每次部署都會把副本數重設回去（實測 6 個立刻被打回 3 個）。擴容前也要確認下游撐得住：10 個 Pod × 每個 20 條連線 = 200 條資料庫連線。

### 持久資料

```yaml
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: report-files
  namespace: shop
spec:
  accessModes: [ReadWriteOnce]   # 同一時間只能掛載到一個節點
  storageClassName: standard
  resources:
    requests:
      storage: 10Gi
```

- 容器檔案系統隨 Pod 消失，需要保留的檔案要掛載 `PersistentVolumeClaim`，或更好的做法：放到物件儲存（S3 等），讓服務維持無狀態。
- PVC 建立後停在 `Pending` 不一定是錯誤：許多 StorageClass（包括 kind 的 `standard`）要等到第一個 Pod 掛載時才會配置磁碟。
- 需要固定名稱與各自磁碟的服務用 `StatefulSet`。
- **資料庫能不能放在 Kubernetes？** 可以，但要用成熟的 Operator 處理備份、故障轉移與升級。沒有專人維運時，選擇雲端代管資料庫。

以上設定已部署到 kind（Kubernetes 1.36.1）實測：未宣告 `requests` 的 Pod 被配額拒絕、`LimitRange` 自動補上預設值、超過記憶體上限得到 `OOMKilled`（137）、PDB 只允許驅逐 1 個 Pod、刪除 Pod 後 PVC 的資料仍在。

### 資料庫綱要變更：先擴充、後收縮

滾動更新期間新舊版本**同時在線**，所以綱要必須同時相容兩版。以「欄位 `name` 改名為 `full_name`」為例：

1. **擴充**：新增可為 `NULL` 的 `full_name`；新版程式同時寫兩欄、讀舊欄。
2. **搬移**：分批回填歷史資料。
3. **切換**：再發一版，改讀新欄位。
4. **收縮**：確認不需要回滾後，才刪除 `name`。

用 **Flyway** 或 **Liquibase** 管理遷移腳本，並納入版本控制。已執行過的腳本不可修改，要變更就新增一支。
