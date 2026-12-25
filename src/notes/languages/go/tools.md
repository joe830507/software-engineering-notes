# 第 17 章　Go 工具

| 指令 | 用途 |
| --- | --- |
| `go run .` | 編譯並執行 |
| `go build -o app ./cmd/api` | 產生執行檔 |
| `go fmt ./...` | 格式化（底層是 `gofmt`），不需要討論風格 |
| `go vet ./...` | 靜態檢查常見錯誤 |
| `go fix ./...` | 🆕 1.26 重寫：自動把程式碼更新為新版寫法，`-diff` 可先預覽 |
| `go test -race ./...` | 測試並偵測資料競爭 |
| `go doc strings.Cut` | 查文件 |
| `go mod tidy` | 整理相依套件 |
| `go env` | 查看環境設定 |
| `go generate ./...` | 執行程式碼中的 `//go:generate` 指令 |
| `go tool pprof` / `go tool trace` | 效能分析 |

常搭配的其他工具：`golangci-lint`（整合多種檢查）、`staticcheck`、`govulncheck`（Go 官方的弱點掃描）、`benchstat`（比較效能測試結果，見 22.2 節）。

## 17.1 跨平台編譯與縮小執行檔

```bash
GOOS=linux GOARCH=arm64 go build -o app-arm64 .
CGO_ENABLED=0 go build -trimpath -ldflags="-s -w -X main.version=1.2.3" -o app .
go tool dist list          # 所有支援的平台
```

- `CGO_ENABLED=0` 產生純靜態執行檔，可放進 `scratch` 或 `distroless` 映像檔。
- `-ldflags="-X main.version=..."` 在編譯時寫入版本號（`version` 必須是套件層級的字串變數）。
- `-s -w` 移除符號表與除錯資訊，會影響 Delve 等除錯器與 Linux `perf` 等外部剖析工具；但 Go 內建的 `pprof` 依賴 `pclntab`，實測仍能顯示函式名稱。
- 上面是 Bash 寫法；PowerShell 要先設定 `$env:GOOS="linux"; $env:GOARCH="arm64"` 再執行 `go build`。

## 17.2 編譯條件

```go
//go:build linux && (amd64 || arm64)

package main

import "fmt"

func main() { fmt.Println("只在 64 位元 Linux 編譯") }
```

輸出：

```text
只在 64 位元 Linux 編譯
```

- 📕 原書使用的 `// +build` 是舊語法。Go 1.17 起改用 `//go:build`，可直接寫 `&&`、`||`、`!`。
- `//go:build` 要放在 `package` 之前，中間**空一行**。
- 檔名後綴也有效：`file_windows.go`、`file_linux_arm64.go`。
- 自訂標籤：`//go:build integration`，用 `go test -tags integration ./...` 啟用，常用來隔開整合測試。

## 17.3 容器化

```dockerfile
FROM golang:1.27 AS build
WORKDIR /src
COPY go.mod go.sum* ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /app .

FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=build /app /app
ENTRYPOINT ["/app"]
```

先複製 `go.mod` 再下載相依套件，程式碼變動時就能沿用快取。

☕ 沒有 JVM，啟動很快、映像檔小，適合 Serverless 與 Kubernetes 快速擴展。

## 自我檢測

1. `go vet` 和編譯器的檢查有什麼不同？
2. 為什麼要在 CI 中跑 `go mod tidy -diff`？
