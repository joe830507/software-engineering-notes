# MySQL 實作練習庫總覽（Labs）

> **適用版本**：MySQL 8.4 LTS 與 MySQL 9.7 LTS（Docker 映像檔標籤：`mysql:8.4`、`mysql:9.7`）
> **實測狀態**：7 份腳本已於 2026-12-26 以官方映像檔 `mysql:8.4`（8.4.13）與 `mysql:9.7`（9.7.4）各整檔執行兩次，未註解區段全部成功。各腳本註解區內的互動演練，已驗證範圍請見 [QA_REPORT.md](#/database/mysql/qa-report)。

這裡彙整第 0～6 章全部的可執行 `.sql` 練習腳本。每一份腳本都採用 `utf8mb4` / `utf8mb4_0900_ai_ci`、內建輕量範例資料、支援重複執行，且將多工作階段競爭、帳號建立與危險示範整理在註解區塊內，讓你能安心按章節一路練到底。

---

## 1. 練習腳本對照表（`00`～`06`）

| 腳本檔案 | 測試資料庫 | 對應章節 | 單機安全程度 | 是否有註解式互動演練 |
| :--- | :--- | :--- | :--- | :--- |
| [00-setup-verify.sql](#/database/mysql/labs/00-setup-verify) | `mysql_lab_ch00` | [第 0 章：環境準備與起手式](#/database/mysql/chapters/00-environment-setup) | 高（可直接順序執行） | 是（環境檢查與練習題註解） |
| [01-sql-basics-and-dml.sql](#/database/mysql/labs/01-sql-basics-and-dml) | `mysql_lab_ch01` | [第 1 章：SQL 查詢入門與資料操作](#/database/mysql/chapters/01-sql-basics-and-dml) | 高（可直接順序執行） | 是（含危險 `UPDATE`/`DELETE` 與 `ONLY_FULL_GROUP_BY` 錯誤示範註解） |
| [02-schema-design-and-types.sql](#/database/mysql/labs/02-schema-design-and-types) | `mysql_lab_ch02` | [第 2 章：資料表設計與型態選擇](#/database/mysql/chapters/02-schema-design-and-types) | 高（可直接順序執行） | 是（約束條件違反與型態對照驗證註解） |
| [03-advanced-sql-and-objects.sql](#/database/mysql/labs/03-advanced-sql-and-objects) | `mysql_lab_ch03` | [第 3 章：MySQL 進階語法與資料庫物件](#/database/mysql/chapters/03-advanced-sql-and-objects) | 高（含 `DELIMITER $$`，建議用 `mysql` CLI / `SOURCE` 或支援腳本執行的 GUI） | 是（練習題與解答註解；函式已含 `DETERMINISTIC` / `READS SQL DATA`） |
| [04-indexing-and-performance.sql](#/database/mysql/labs/04-indexing-and-performance) | `mysql_lab_ch04` | [第 4 章：索引原理與查詢效能調校](#/database/mysql/chapters/04-indexing-and-performance) | 高（可直接順序執行，低遞迴深度 `CROSS JOIN` 產生資料，不超過預設上限） | 是（索引比較、大量資料擴充與 Slow Query Log 設定註解） |
| [05-innodb-transactions-and-locks.sql](#/database/mysql/labs/05-innodb-transactions-and-locks) | `mysql_lab_ch05` | [第 5 章：InnoDB 底層引擎、交易與鎖機制](#/database/mysql/chapters/05-innodb-transactions-and-locks) | 高（未註解部分僅單機安全交易示範） | 是（雙工作階段 Session A / B 隔離級別、Gap Lock、死鎖與排查劇本） |
| [06-operations-and-architecture.sql](#/database/mysql/labs/06-operations-and-architecture) | `mysql_lab_ch06` | [第 6 章：維運管理、備份與架構進階](#/database/mysql/chapters/06-operations-and-architecture) | 高（未註解部分僅建表、檢視表與唯讀檢查） | 是（帳號與角色、`mysqldump`/PITR CLI、8.4/9.7 複寫指令、`ALGORITHM=INSTANT` 與 MDL 鎖等待） |

---

## 2. 使用 Docker 啟動 MySQL 8.4 LTS 與 9.7 LTS

先確認本機已安裝並啟動 Docker（例如 Docker Desktop）。本練習庫使用官方映像檔標籤 `mysql:8.4` 與 `mysql:9.7`；以下同時提供 **Linux / macOS（Bash）** 與 **Windows PowerShell** 指令，連接埠錯開為 `3306`（8.4）與 `3307`（9.7），以免互相衝突。

> 提醒：範例中的密碼 `LocalDevPass!84` 與 `LocalDevPass!97` 僅供本機練習容器使用，**切勿用於正式環境**。

### 啟動 MySQL 8.4 LTS（預設連接埠 `3306`）

> 若已在[第 0 章](#/database/mysql/chapters/00-environment-setup)建立過 `mysql84` 容器，**請直接沿用，不要重複建立**（可用 `docker start mysql84` 啟動）。`MYSQL_ROOT_PASSWORD` 只在資料卷首次初始化時生效；沿用既有的 `mysql84_data` 時，密碼仍是當初設定的那一組。

**Linux / macOS（Bash）**：

```bash
docker run -d \
  --name mysql84 \
  -e MYSQL_ROOT_PASSWORD='LocalDevPass!84' \
  -p 3306:3306 \
  -v mysql84_data:/var/lib/mysql \
  mysql:8.4 \
  --character-set-server=utf8mb4 \
  --collation-server=utf8mb4_0900_ai_ci
```

**Windows PowerShell**（使用反引號 `` ` `` 換行）：

```powershell
docker run -d `
  --name mysql84 `
  -e MYSQL_ROOT_PASSWORD='LocalDevPass!84' `
  -p 3306:3306 `
  -v mysql84_data:/var/lib/mysql `
  mysql:8.4 `
  --character-set-server=utf8mb4 `
  --collation-server=utf8mb4_0900_ai_ci
```

### 啟動 MySQL 9.7 LTS（改對應本機連接埠 `3307`）

**Linux / macOS（Bash）**：

```bash
docker run -d \
  --name mysql97 \
  -e MYSQL_ROOT_PASSWORD='LocalDevPass!97' \
  -p 3307:3306 \
  -v mysql97_data:/var/lib/mysql \
  mysql:9.7 \
  --character-set-server=utf8mb4 \
  --collation-server=utf8mb4_0900_ai_ci
```

**Windows PowerShell**：

```powershell
docker run -d `
  --name mysql97 `
  -e MYSQL_ROOT_PASSWORD='LocalDevPass!97' `
  -p 3307:3306 `
  -v mysql97_data:/var/lib/mysql `
  mysql:9.7 `
  --character-set-server=utf8mb4 `
  --collation-server=utf8mb4_0900_ai_ci
```

### 確認容器已初始化完成

```bash
# 查看執行狀態
docker ps

# 觀察啟動日誌：首次初始化會出現兩次 ready for connections，
# 第一次是只供內部初始化的暫時伺服器（port: 0），看到第二次（port: 3306）才算就緒
docker logs -f mysql84

# 進入容器內互動式 mysql 命令列
docker exec -it mysql84 mysql -u root -p --default-character-set=utf8mb4
```

*(若使用 DBeaver 等 JDBC 工具連線時看到 `Public Key Retrieval is not allowed`，是因為 MySQL 8.4 / 9.7 預設採用 `caching_sha2_password` 且本機尚未設定 TLS 連線；請優先啟用 TLS，或在驅動程式屬性將 `allowPublicKeyRetrieval` 設為 `true`（僅限信任的本機/內網環境）。這是 JDBC 驅動程式的屬性，MySQL Workbench 沒有此設定，詳情見 [mysql-pitfalls.md](#/database/mysql/cheatsheets/mysql-pitfalls)。)*

---

## 3. 匯入並執行 `00`～`06` 腳本的方式

請先切換工作目錄到專案的 `docs/labs` 資料夾（以下指令皆假設你位於 `docs/labs`，目標容器為 `mysql84`；若要匯入 `mysql97`，只需替換容器名稱與密碼）。

> **Windows PowerShell 必讀踩坑提醒**：
> **PowerShell 5.1 不支援 `<` 輸入重導向運算子！**
> 若直接執行 `docker exec -i mysql84 mysql ... < .\00-setup-verify.sql`，會發生語法解析錯誤（`<` 運算子保留供未來使用）。同時，PowerShell 管線預設編碼有時會把 UTF-8 中文字轉成亂碼。
> 因此，**Windows 使用者最推薦採用下方「方式一：`docker cp` + 容器內執行」**，跨平台穩定且完全不會亂碼！

### 方式一（最推薦・跨平台通用，含 `DELIMITER $$` 最穩）

無論是 Windows PowerShell、CMD、Linux 或 macOS 都能使用同一套流程：

```bash
# 1. 將腳本複製進容器的 /tmp 目錄（以第 0 章為例）
docker cp ./00-setup-verify.sql mysql84:/tmp/00-setup-verify.sql

# 2. 在容器內透過 sh -c 搭配 utf8mb4 執行匯入
docker exec mysql84 sh -c 'mysql -u root -pLocalDevPass!84 --default-character-set=utf8mb4 < /tmp/00-setup-verify.sql'
```

> **引號提醒**：Bash、Zsh 與 PowerShell 請照上面使用**單引號**；若改用雙引號，互動式 Bash／Zsh 可能把 `!84` 當成歷史指令展開。Windows CMD 不認得單引號，請把 `sh -c` 後面那一段的外層改成雙引號。

也可以進入容器內的 `mysql>` 提示字元後改用 `SOURCE` 執行（特別適合觀察分段輸出與執行第 3 章含 `DELIMITER $$` 的腳本）：

```sql
SOURCE /tmp/03-advanced-sql-and-objects.sql;
```

> **9.7 用戶端提醒**：在 `mysql>` 提示字元下可直接使用 `SOURCE` 與 `\G`；若改用 `mysql -e "..."` 或管線執行，9.7 預設會拒絕這些用戶端指令，請加上 `--commands`。

### 方式二：本機直接重導向或管線匯入

* **Linux / macOS（Bash）**：

```bash
docker exec -i mysql84 mysql -u root -p'LocalDevPass!84' --default-character-set=utf8mb4 < ./01-sql-basics-and-dml.sql
```

* **Windows 命令提示字元（CMD，支援 `<`）**：

```bat
docker exec -i mysql84 mysql -u root -pLocalDevPass!84 --default-character-set=utf8mb4 < 01-sql-basics-and-dml.sql
```

* **Windows PowerShell（替代方案：管線傳入並強制指定 UTF-8）**：

```powershell
$OutputEncoding = [System.Text.UTF8Encoding]::new($false)
Get-Content -Raw -Encoding UTF8 .\01-sql-basics-and-dml.sql | docker exec -i mysql84 mysql -u root -p'LocalDevPass!84' --default-character-set=utf8mb4
```

*(小提醒：若管線匯入遇到中文仍顯示異常，請直接改用「方式一：`docker cp`」。)*

### 方式三：GUI 工具（MySQL Workbench / DBeaver）

* **一般腳本（`00`、`01`、`02`、`04`、`05`、`06`）**：直接用「開啟 SQL 檔案」→ 全文執行（Execute Script）即可。
* **第 3 章（`03-advanced-sql-and-objects.sql`）**：內含 `DELIMITER $$` 自訂分隔符語法。
  * **MySQL Workbench**：支援 `DELIMITER`，直接執行整個檔案即可。
  * **DBeaver**：請使用「執行 SQL 腳本（Execute SQL Script，`Alt+X`）」，勿單獨反白執行部分含 `;` 的區段，並確認 SQL 編輯器設定中已啟用 script delimiter，否則可能出現預存程序或觸發程序語法錯誤。

### 單機匯入 vs 註解式互動演練

* 所有腳本**未註解**的部分都支援單機重複執行，匯入時只會操作自己專屬的 `mysql_lab_ch0X` 資料庫，彼此互不干擾。
* **第 4～6 章**的部分進階實驗（例如第 4 章的大量資料擴充、第 5 章的雙工作階段 Session A / Session B 鎖競爭與死鎖重現、第 6 章的帳號權限與複寫/MDL 演練）皆放在 `/* ... */` 註解區塊內，建議搭配章節教材**手動開兩個終端機視窗或查詢分頁**逐段操作。

---

## 4. 搭配經典與官方範例資料庫進階練習

完成本練習庫 `00`～`06` 的輕量腳本後，強烈建議匯入以下更貼近真實商業資料規模的範例資料庫反覆練手（下載方式與安裝說明請以各自官方頁面為準）：

| 範例資料庫 | 官方／來源頁面 | 內容特色 | 推薦搭配章節 |
| :--- | :--- | :--- | :--- |
| **`classicmodels`** | [MySQLTutorial.org](https://www.mysqltutorial.org/) | 經典模型車商業訂單系統（客戶、業務、產品、訂單、付款），結構清晰易懂 | 第 0～3 章（`JOIN`、分組統計、子查詢、視窗函式） |
| **`Sakila`** | [Sakila Sample Database](https://dev.mysql.com/doc/sakila/en/) | MySQL 官方影視租賃系統，含檢視表、預存程序、觸發程序與完整外鍵關聯 | 第 0～3 章（多表關聯、物件閱讀與正規化觀察） |
| **`Employees`** | [Employees Sample Database](https://dev.mysql.com/doc/employee/en/) | MySQL 官方員工與薪資歷史資料庫，資料量較大，非常適合觀察索引差異 | 第 4 章（`EXPLAIN`、複合索引、覆蓋索引與深分頁） |

**通用匯入小提醒**：

1. 下載解壓縮後（若 `Employees` 含多個 `.dump` 檔，需保留在同一資料夾內），使用 `docker cp` 將整個資料夾複製到容器的 `/tmp/` 內。
2. 進入該目錄後再透過 `mysql -u root -p --default-character-set=utf8mb4 < 匯入入口檔.sql`（或 `SOURCE` 指令）執行，確保相對引用的資料檔找得到路徑。
3. 更多匯入與版本相容細節可查閱 [MySQL 官方 Reference Manual](https://dev.mysql.com/doc/)。

---

## 5. 環境清理與常見問題排查

### 刪除單一練習資料庫

每份腳本結尾都附有一行預設註解掉的 `DROP DATABASE` 指令。若練習完畢想釋放空間，可在確認名稱無誤後手動執行：

```sql
DROP DATABASE IF EXISTS mysql_lab_ch06;
```

### 停止或移除 Docker 容器

```bash
# 僅停止容器（資料保存在具名 Volume 內，下次可用 docker start mysql84 恢復）
docker stop mysql84

# 移除容器但保留資料 Volume
docker rm mysql84

# 警告：以下指令會永久刪除容器內的全部資料庫資料，請三思後執行！
docker volume rm mysql84_data
```

### 常見問題速查表

| 症狀／錯誤訊息 | 常見原因 | 解決方式 |
| :--- | :--- | :--- |
| PowerShell 提示 `<` 運算子保留供未來使用 | PowerShell 5.1 不支援 `<` 輸入重導向 | 改用「方式一：`docker cp` + 容器內 `sh -c`」或 `Get-Content -Raw -Encoding UTF8 \| docker exec -i ...` |
| `Access denied for user 'root'@'...'` | 密碼錯誤、沿用舊資料卷（密碼仍是首次初始化時的值），或容器剛啟動尚未完成初始化 | 檢查 `docker logs mysql84` 是否完成初始化，確認密碼與連接埠沒有連到本機另一台 MySQL |
| `Connection refused` | 容器未啟動、連接埠對應衝突，或正在初始化 | 執行 `docker ps` 確認狀態與 `-p 3306:3306` / `-p 3307:3306` 是否已被其他服務佔用 |
| `Public Key Retrieval is not allowed` | 用戶端連線 `caching_sha2_password` 且未啟用 TLS | 優先啟用 TLS；DBeaver 等 JDBC 工具也可在驅動程式屬性將 `allowPublicKeyRetrieval` 設為 `true`（僅限信任環境） |
| 中文字變成 `???` 或亂碼 | 匯入時終端機預設字碼頁非 UTF-8，未指定連線字元集 | 匯入時務必加上 `--default-character-set=utf8mb4`，Windows 環境優先改用 `docker cp` 方式 |
| 第 3 章出現 `DELIMITER` 或 `;` 截斷錯誤 | GUI 用單行模式執行了整段預存程序或觸發程序 | 改用 `mysql` CLI `SOURCE`、Workbench 全文執行，或 DBeaver 的 Execute SQL Script |
| 舊範例出現 `mysql_native_password` 錯誤 | MySQL 8.4 預設停用、9.7 已完全移除該驗證外掛程式 | 改用預設的 `caching_sha2_password`，並參閱 [mysql-pitfalls.md](#/database/mysql/cheatsheets/mysql-pitfalls) |

---

## 6. 相關文件連結

* 返回總覽：[教學總覽](#/database/mysql/overview)
* 跨章速查手冊：
  * [MySQL 8.4 / 9.7 語法速查表](#/database/mysql/cheatsheets/sql-syntax)
  * [索引設計原則與 `EXPLAIN` 判讀速查表](#/database/mysql/cheatsheets/explain-and-indexing)
  * [MySQL 版本演進與常見避坑對照表](#/database/mysql/cheatsheets/mysql-pitfalls)
* 官方手冊：[MySQL 官方 Reference Manual](https://dev.mysql.com/doc/)
