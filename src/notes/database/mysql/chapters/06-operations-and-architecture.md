# 第 6 章：維運管理、備份與架構進階

> **版本基準**：MySQL 8.4 LTS 與 MySQL 9.7 LTS
> **實測狀態**：2026-12-26 以官方映像檔 `mysql:8.4`（8.4.13）與 `mysql:9.7`（9.7.4）驗證帳號角色、`mysqldump` 備份還原、GTID 一主一從複寫、Online DDL 與 MDL 逾時；標註「實測輸出」者為 8.4.13 的實際結果，標註「示意輸出（尚未經本機 MySQL 實測）」者僅供理解格式。`mysqlbinlog` 時間點復原（PITR）尚未實測。

---

## 1. 本章定位與學習目標

* **建議學習時間**：長期深耕（建議先完成基礎與核心章節，再隨專案上線需求逐步反覆練習與深挖）
* **本章在學習路線中的位置**：

```text
語法（第 0～1 章） → 設計（第 2～3 章） → 效能（第 4 章） → 底層原理（第 5 章） → 維運與架構（第 6 章）
```

前面五章幫助你把 SQL 寫出來、把資料表設計正確、讓查詢跑得快，也理解 InnoDB 如何保護資料一致性。到了第 6 章，視角從「單機開發者」切換到「正式環境守護者」：如果資料庫真的上線，你必須知道怎麼管住帳號權限、怎麼備份並真的還原得回來、怎麼透過主從複寫（Replication）分散讀取壓力，以及怎麼在不拖垮線上服務的前提下修改資料表結構。

### 學習目標

完成本章後，你將能夠：

1. 遵守最小權限原則（Principle of Least Privilege），使用 `CREATE USER`、`ROLE`、`GRANT`、`REVOKE` 與 `SHOW GRANTS` 安全管理帳號，並掌握 MySQL 8.4 / 9.7 的驗證外掛程式（Authentication Plugin）演進。
2. 熟練使用 `mysqldump` 進行邏輯備份（Logical Backup），理解定期還原演練與時間點復原（Point-in-Time Recovery, PITR）的流程與價值。
3. 說明主從複寫（Replication）中 Binary Log（Binlog，`ROW` 格式）、全域交易識別碼（Global Transaction Identifier, GTID）與中繼日誌（Relay Log）的運作流程，熟悉 MySQL 8.4 / 9.7 新版複寫指令，並能提出複寫延遲（Replication Lag）的應對思路。
4. 分辨 Online DDL 的三種演算法（`INSTANT` / `INPLACE` / `COPY`）與鎖定層級（`NONE` / `SHARED` / `EXCLUSIVE`），並知道如何預防中繼資料鎖（Metadata Lock, MDL）造成的連線阻塞事故。
5. 透過全書檢核清單與整體學習地圖，盤點自己已掌握與待補強的 MySQL 知識點。

---

## 2. 先備知識與本章對應資源

### 先備知識

* 已熟悉 Docker 啟動 MySQL 容器與基本 `mysql` CLI 操作（可回顧 [第 0 章：環境準備與起手式](#/database/mysql/chapters/00-environment-setup)）。
* 理解 `VIEW` 權限控管概念（可回顧 [第 3 章：MySQL 進階語法與資料庫物件](#/database/mysql/chapters/03-advanced-sql-and-objects)）。
* 理解 InnoDB 交易、鎖機制、Redo Log / Undo Log / Binlog 的分工（建議先讀完 [第 5 章：InnoDB 底層引擎、交易與鎖機制](#/database/mysql/chapters/05-innodb-transactions-and-locks)）。

### 本章對應資源

* **官方與外部資源**：
  * [MySQL 官方 Reference Manual（8.4 / 9.7）](https://dev.mysql.com/doc/)（權限安全、備份還原、Replication、Online DDL 與 9.7 OpenTelemetry 最權威的第一手文件）
  * [roadmap.sh/sql](https://roadmap.sh/sql)（學習地圖總檢核）
* **本章實作腳本與練習庫總覽**：
  * [06-operations-and-architecture.sql](#/database/mysql/labs/06-operations-and-architecture)（測試資料庫：`mysql_lab_ch06`，含單機安全示範與註解式帳號/備份/複寫/Online DDL 演練）
  * [實作練習庫總覽](#/database/mysql/labs/overview)（Docker 啟動方式、PowerShell/Bash 匯入差異與全部 `00`～`06` 腳本說明）
* **相關速查表**：
  * [MySQL 版本演進與常見避坑對照表](#/database/mysql/cheatsheets/mysql-pitfalls)（快速查詢已移除/棄用語法與踩雷清單）
  * [MySQL 8.4 / 9.7 語法速查表](#/database/mysql/cheatsheets/sql-syntax)

---

## 3. 核心概念逐段教學

### 6.1 帳號權限與安全性

#### 淺白比喻：為什麼需要它？

想像一間公司的總部大樓。`root` 帳號就像「能打開所有樓層、金庫、甚至直接拆除防火牆的萬能總鑰匙」。如果每個外包人員、櫃台螢幕與印表機都拿著萬能總鑰匙，只要任何一個角落被駭入或有人按錯按鈕，整棟大樓的資料就會瞬間失守。

**最小權限原則（Principle of Least Privilege）**的意思很簡單：每個人、每支應用程式，只給它「完成工作剛好需要」的最小權限。

* 前台查詢報表服務：只需要指定資料庫或特定檢視表的 `SELECT`。
* 一般後端應用程式：只需要指定資料庫的 `SELECT`、`INSERT`、`UPDATE`、`DELETE`，不需要 `DROP TABLE` 或 `GRANT OPTION`。
* 資料庫結構遷移工具（Migration Tool）：另開專用帳號，僅在部署階段授權 `ALTER`、`CREATE`、`INDEX`。
* 備份排程帳號：僅授與備份所需的唯讀與鎖定/檢視權限，不給任意修改資料的權限。

#### 精準原理：帳號識別、角色管理與驗證外掛程式

1. **MySQL 的帳號由「使用者名稱 + 來源主機」共同決定**：
   * `'app_rw'@'localhost'`（僅限本機連線）與 `'app_rw'@'10.0.%'`（僅限特定內網網段）在 MySQL 裡是兩個**完全不同**的帳號。
   * 正式環境盡量避免使用 `'%'`（允許任何主機連線），應搭配防火牆、私有網路與 TLS 加密連線。
2. **建立與授權必須分兩步**：
   * 自 MySQL 8.0 起，`GRANT` 不再支援隱式建立帳號；必須先執行 `CREATE USER`，再執行 `GRANT`。
3. **角色管理（Role，MySQL 8.0+）**：
   * 當公司有數十位工程師或多個微服務時，逐一維護權限很容易遺漏。你可以先建立**角色（Role）**、把權限授與角色，再把角色指派給帳號。
   * **關鍵細節**：角色預設不會在登入時自動啟用，必須設定 `SET DEFAULT ROLE ALL TO 'user'@'host'`（或調整系統變數 `activate_all_roles_on_login`），否則使用者登入後會發現自己沒有任何權限。
4. **驗證外掛程式（Authentication Plugin）演進（8.4 / 9.7 必考重點）**：

| 項目 | MySQL 8.0 | MySQL 8.4 LTS | MySQL 9.7 LTS |
| :--- | :--- | :--- | :--- |
| 預設驗證外掛程式 | `caching_sha2_password` | `caching_sha2_password` | `caching_sha2_password` |
| `default_authentication_plugin` 變數 | 已棄用 | **已移除**（改用 `authentication_policy`） | **已移除** |
| `mysql_native_password` | 仍啟用（後段版本棄用） | **預設停用**（僅能暫時啟動 `--mysql-native-password=ON` 過渡） | **已完全移除**（無法重新啟用） |

> 提醒：`caching_sha2_password` 安全性遠高於舊式 `mysql_native_password`。若舊版程式驅動程式或 GUI 工具連不進來，應優先升級驅動程式或啟用 TLS；本機開發環境若看到 `Public Key Retrieval is not allowed`，可參考 [第 0 章](#/database/mysql/chapters/00-environment-setup) 與 [MySQL 版本演進與常見避坑對照表](#/database/mysql/cheatsheets/mysql-pitfalls)。

#### 可執行 SQL 範例

> 安全提醒：以下範例會建立與修改帳號，請在自己本機的測試容器中使用具備管理權限的帳號逐段執行，不要直接貼進正式環境。

```sql
-- 1. 建立角色：區分「應用程式讀寫」與「唯讀報表」
CREATE ROLE IF NOT EXISTS 'role_app_rw', 'role_app_ro';

-- 2. 授與角色最小必要權限（僅限 mysql_lab_ch06 資料庫）
GRANT SELECT, INSERT, UPDATE, DELETE ON mysql_lab_ch06.* TO 'role_app_rw';
GRANT SELECT ON mysql_lab_ch06.v_orders_public_summary TO 'role_app_ro';

-- 3. 建立應用程式與報表專用帳號（使用預設 caching_sha2_password，請改用高強度密碼）
CREATE USER IF NOT EXISTS 'app_service'@'10.0.%'
  IDENTIFIED WITH caching_sha2_password BY 'Replace_With_Strong_Pass!1';

CREATE USER IF NOT EXISTS 'report_viewer'@'%'
  IDENTIFIED WITH caching_sha2_password BY 'Replace_With_Strong_Pass!2';

-- 4. 將角色指派給帳號，並設為登入時的預設啟用角色
GRANT 'role_app_rw' TO 'app_service'@'10.0.%';
SET DEFAULT ROLE ALL TO 'app_service'@'10.0.%';

GRANT 'role_app_ro' TO 'report_viewer'@'%';
SET DEFAULT ROLE ALL TO 'report_viewer'@'%';

-- 5. 檢查權限（含角色展開後的實際權限）
SHOW GRANTS FOR 'app_service'@'10.0.%';
SHOW GRANTS FOR 'app_service'@'10.0.%' USING 'role_app_rw';

-- 6. 回收權限示範（例如暫時取消刪除權限）
REVOKE DELETE ON mysql_lab_ch06.* FROM 'role_app_rw';
```

**實測輸出（MySQL 8.4.13）**：

```text
+---------------------------------------------------------------------------------------------------+
| Grants for app_service@10.0.%                                                                     |
+---------------------------------------------------------------------------------------------------+
| GRANT USAGE ON *.* TO `app_service`@`10.0.%`                                                      |
| GRANT `role_app_rw`@`%` TO `app_service`@`10.0.%`                                                 |
+---------------------------------------------------------------------------------------------------+

+---------------------------------------------------------------------------------------------------+
| Grants for app_service@10.0.%                                                                     |
+---------------------------------------------------------------------------------------------------+
| GRANT USAGE ON *.* TO `app_service`@`10.0.%`                                                      |
| GRANT SELECT, INSERT, UPDATE, DELETE ON `mysql_lab_ch06`.* TO `app_service`@`10.0.%`              |
| GRANT `role_app_rw`@`%` TO `app_service`@`10.0.%`                                                 |
+---------------------------------------------------------------------------------------------------+
```

*(註：上列輸出中的 `GRANT USAGE ON *.*` 代表「沒有全域特殊權限，僅允許連線登入」。加上 `USING` 後，角色帶來的權限會直接列在**使用者**名下。)*

#### 常見誤區與 MySQL 8.4 / 9.7 版本提醒

* **誤區 1：直接把 `root` 帳密寫進後端設定檔** → 一旦應用程式發生 SQL Injection 或設定檔外洩，攻擊者就能讀取或清空整台伺服器。
* **誤區 2：為了省事給 `GRANT ALL PRIVILEGES ON *.* TO 'app'@'%'`** → 違反最小權限原則，也無法阻止誤下 `DROP DATABASE`。
* **誤區 3：看到舊文章寫 `GRANT ... IDENTIFIED BY '...'` 直接照抄** → MySQL 8.0+ / 8.4 / 9.7 會發生語法錯誤，必須拆成 `CREATE USER` 與 `GRANT`。
* **誤區 4：忘了 `SET DEFAULT ROLE ALL`** → 指派角色後，帳號登入查詢依然被拒（`Access denied`）。
* **8.4 / 9.7 版本提醒**：切勿在新專案的設定檔中加入 `default_authentication_plugin=mysql_native_password`（8.4 啟動會直接失敗）；升級至 9.7 LTS 前務必確認所有帳號已遷移至 `caching_sha2_password`（可透過 `SELECT user, host, plugin FROM mysql.user;` 盤點）。

---

### 6.2 備份與還原

#### 淺白比喻：為什麼需要它？

許多團隊都有「備份排程每天跑、燈號每天綠」，卻從來沒有把備份檔還原過一次。直到某天誤刪正式資料表，打開備份檔才發現裡頭是空的、編碼亂掉、漏了預存程序，或還原得花上三天——這在維運界常被戲稱為「薛丁格的備份」。**沒有經過還原演練驗證的備份，不能算真的有備份。**

#### 精準原理：邏輯備份、實體備份與時間點復原（PITR）

| 備份類型 | 代表工具 | 原理與產出 | 優點 | 限制 |
| :--- | :--- | :--- | :--- | :--- |
| **邏輯備份（Logical Backup）** | `mysqldump` | 匯出可讀的 `CREATE` 與 `INSERT` SQL 語句 | 跨平台、可跨版本匯入、容易挑選單庫或單表還原 | 資料量龐大時備份與還原速度較慢 |
| **實體備份（Physical Backup）** | 熱備工具、磁碟快照（Snapshot） | 直接拷貝 InnoDB 資料檔與日誌檔 | 大型資料庫備份與還原速度快 | 通常要求相同架構與相容版本，設定複雜度較高 |

*(本章起手聚焦內建且最常用的 `mysqldump`，理解透徹後再視資料規模研究實體備份與雲端託管快照。)*

**`mysqldump` 核心參數一覽**：

| 參數 | 作用 | 注意事項 |
| :--- | :--- | :--- |
| `--single-transaction` | 針對 InnoDB 建立一致性快照，備份期間不鎖住資料表讀寫 | 僅對交易型引擎（InnoDB）有效；備份期間仍應避免對同一批表執行 DDL（如 `ALTER TABLE`） |
| `--routines`（`-R`） | 一併匯出預存程序（Stored Procedure）與自訂函式（Function） | 預設**不會**匯出，忘記加會導致還原後缺少邏輯物件 |
| `--triggers` | 一併匯出觸發程序（Trigger） | 預設為開啟，明確寫出可提升腳本可讀性 |
| `--events`（`-E`） | 一併匯出排程事件（Event） | 若資料庫有用 Event Scheduler 必加 |
| `--source-data=2` | 在備份檔開頭以註解記錄當下的 Binlog 檔名與位置 | **取代已棄用的 `--master-data=2`**；銜接 PITR 與建立複本節點必備（需有 `RELOAD` / `FLUSH_TABLES` 或相關權限與開啟 Binlog） |
| `--set-gtid-purged=OFF` | 不在備份檔輸出 `SET @@GLOBAL.GTID_PURGED` | 還原到獨立測試容器時常用，避免發生 GTID 衝突；但若要重建開啟 GTID 的複本節點，通常應維持 `AUTO` 或依架構規劃設定 |
| `--output-as-version` | **MySQL 8.4+ 新增**：控制備份檔中複寫/事件相關語法的術語版本 | 可選值：`SERVER`（預設）、`BEFORE_8_2_0`、`BEFORE_8_0_23`；將 8.4 備份匯入舊版 8.0 伺服器時特別好用 |
| `--default-character-set=utf8mb4` | 指定匯出時使用的字元集 | 防止 Emoji 或罕見中文字在備份過程中變亂碼 |

**時間點復原（Point-in-Time Recovery, PITR）流程**：

假設每天凌晨 02:00 做一次全量邏輯備份，但在下午 14:15 有人忘記加 `WHERE` 條件誤刪了訂單表。只靠凌晨的備份會遺失整整 12 小時的合法交易；若搭配 Binlog，就能把資料「重播」回 14:14:59：

```mermaid
flowchart LR
  A["T0 全量備份 (02:00 mysqldump)"] --> B["還原至全新測試/復原執行個體"]
  B --> C["查詢備份檔記錄的 Binlog 位置或 GTID"]
  C --> D["以 mysqlbinlog 套用 T0 至誤刪前 (14:14:59)"]
  D --> E["略過誤刪交易後 視需要套用後續合法異動"]
  E --> F["核對筆數與關鍵金額後 切換或補回資料"]
```

*(提示：圖中所示僅為標準復原思路。發生事故時切記先保護現場與保留所有 Binlog，並在獨立執行個體完成復原與核對，避免直接覆蓋原主節點造成二次傷害。)*

#### 可執行 CLI 範例

```bash
# 1. 標準全庫邏輯備份（Linux / macOS Bash）
mysqldump \
  --host=127.0.0.1 --port=3306 \
  --user=backup_user --password \
  --single-transaction \
  --routines --triggers --events \
  --source-data=2 \
  --default-character-set=utf8mb4 \
  --databases mysql_lab_ch06 \
  > backup_mysql_lab_ch06_20261226.sql

# 2. 若需將 MySQL 8.4 備份匯入 8.0.20 等舊版環境（避免新複寫關鍵字不相容）
mysqldump -u backup_user -p \
  --single-transaction --routines --triggers \
  --output-as-version=BEFORE_8_0_23 \
  --databases mysql_lab_ch06 \
  > backup_legacy_compat.sql

# 3. 還原至獨立驗證環境（匯入前確認目標環境與帳號權限）
mysql --host=127.0.0.1 --port=3307 -u root -p \
  --default-character-set=utf8mb4 \
  < backup_mysql_lab_ch06_20261226.sql

# 4. PITR：先解碼檢視 Binlog（ROW 格式），找出誤刪交易的精確時間或 Position / GTID
mysqlbinlog --no-defaults \
  --base64-output=DECODE-ROWS -v \
  --start-datetime="2026-12-26 14:10:00" \
  --stop-datetime="2026-12-26 14:20:00" \
  binlog.000012 > inspect_events.txt

# 5. PITR：重播從備份位置到誤刪前的區段（範例位置與檔名請依實際紀錄替換）
mysqlbinlog --no-defaults \
  --start-position=1580 \
  --stop-datetime="2026-12-26 14:14:59" \
  binlog.000012 | mysql -u root -p --default-character-set=utf8mb4

# 若已啟用 GTID，也可透過 --exclude-gtids 跳過特定誤刪交易
mysqlbinlog --no-defaults \
  --exclude-gtids="3E11FA47-71CA-11E1-9E33-C80AA9429562:42" \
  binlog.000012 | mysql -u root -p --default-character-set=utf8mb4
```

> **Docker 使用者注意**：官方 `mysql:8.4`／`mysql:9.7` 映像檔有 `mysqldump`，但**沒有 `mysqlbinlog`**。步驟 4～5 請在本機安裝同版本的 MySQL 用戶端工具，並加上 `--read-from-remote-server --host=127.0.0.1 --port=3306 --user=root --password` 直接讀取容器內的 Binlog。只想先看事件清單時，可在 `mysql` 內執行 `SHOW BINARY LOGS;` 與 `SHOW BINLOG EVENTS IN 'binlog.000001' LIMIT 20;`。

> Windows PowerShell 注意：PowerShell 5.1 不支援 `<` 輸入重導向，搭配 Docker 容器操作時請參閱 [實作練習庫總覽](#/database/mysql/labs/overview) 中的 `docker cp` 或管線寫法，以免發生語法錯誤或中文亂碼。

**示意輸出（尚未經本機 MySQL 實測）** — 以 `--source-data=2` 匯出的備份檔開頭註解：

```sql
--
-- Position to start replication or point-in-time recovery from
--

-- CHANGE REPLICATION SOURCE TO SOURCE_LOG_FILE='binlog.000012', SOURCE_LOG_POS=1580;
```

**定期還原演練檢核表**：

* 將備份檔複製到**另一個隔離容器或伺服器**，絕不在正式主節點直接覆蓋測試。
* 比對資料表數量、檢視表數量、預存程序/自訂函式/觸發程序數量與關鍵資料表 `COUNT(*)`。
* 抽查中文與 Emoji 欄位是否維持 `utf8mb4` 無亂碼。
* 記錄整個還原過程耗時，據此確認團隊是否能接受該復原時間目標（Recovery Time Objective, RTO）與復原點目標（Recovery Point Objective, RPO）。

#### 常見誤區與 MySQL 8.4 / 9.7 版本提醒

* **誤區 1：備份檔跟資料庫放在同一顆硬碟或同一個 Docker Volume** → 磁碟故障或誤刪 Volume 時，資料與備份會一起消失（應遵守異地備份思維）。
* **誤區 2：忘了 `--single-transaction`** → 備份時可能改用鎖表方式阻塞寫入，或在不同資料表間讀到不一致的時間點。
* **誤區 3：仍照舊文章寫 `--master-data=2`** → 應改用 `--source-data=2`。若需要把 MySQL 8.4 備份匯入舊版 8.0，再明確加上 `--output-as-version`。
* **誤區 4：以為備份指令沒有跳出錯誤就是成功** → 請同時檢查退出碼（Exit Code）、檔案大小是否合理，並排程定期還原演練。

---

### 6.3 主從複寫（Replication）與讀寫分離

#### 淺白比喻：為什麼需要它？

想像一間熱門手搖飲品牌：「總店」（**主節點，Primary**）負責記錄所有訂單異動、配方更新與會員儲值；但所有客人如果都跑去總店查「我的集點剩多少」、「門市還有什麼飲料」，總店馬上被排爆。於是總部開了幾間「分店」（**複本節點，Replica**）：總店每記下一筆異動就寫入流水帳本（Binlog），分店持續把新帳目抄寫到自己的帳本（Relay Log）並照順序更新，接著分擔查詢流量。

這個架構同時帶來兩個核心價值：**讀寫分離（分散讀取壓力）**與**高可用性（主節點故障時有複本可接手或作為備份來源）**。

#### 精準原理：Binlog（ROW 格式）+ GTID 運作流程

```mermaid
sequenceDiagram
  autonumber
  participant App as 應用程式 (寫入)
  participant P as 主節點 Primary (InnoDB)
  participant BL as Primary Binlog (ROW + GTID)
  participant Dump as Binlog Dump Thread
  participant IO as Replica I/O Thread (Receiver)
  participant RL as Replica Relay Log
  participant SQL as Replica SQL Thread (Applier)
  participant R as 複本節點 Replica (InnoDB)

  App->>P: 提交寫入交易 (COMMIT)
  P->>BL: 寫入交易事件與 GTID
  Dump->>BL: 讀取新產生的 Binlog 事件
  Dump->>IO: 透過網路串流傳送事件
  IO->>RL: 依序寫入中繼日誌 Relay Log
  SQL->>RL: 讀取尚未套用的事件
  SQL->>R: 重播異動至 Replica 資料表
```

1. **Binlog 格式比較**：
   * **`ROW`（現代預設與唯一建議方向）**：直接記錄「哪一列資料從什麼值變成什麼值」。即使 SQL 內含 `UUID()`、`NOW()` 或 `RAND()`，也能保證主從資料一致。*(註：MySQL 8.0.34 起已棄用 `binlog_format` 與 `STATEMENT`/`MIXED` 格式，未來大版本預計僅保留 `ROW`；8.4 / 9.7 仍可讀取該變數，但務必維持 `ROW`。)*
   * **`STATEMENT`**：只記錄 SQL 語句本身。日誌雖小，但在非確定性函式或特定 `LIMIT` 更新下容易造成主從資料不一致（已棄用，勿在新架構使用）。
   * **`MIXED`**：平常用 `STATEMENT`，遇到不確定語句時切換為 `ROW`（同樣已棄用）。
2. **GTID（Global Transaction Identifier）**：
   * 每筆已提交交易都會被賦予全域唯一編號，格式為 `source_uuid:transaction_id`（例如 `3E11FA47-71CA-11E1-9E33-C80AA9429562:1-15`）。
   * 相比傳統「檔名 + 位元組偏移量（File + Position）」，啟用 GTID 後重新掛載複本或故障轉移時，系統能自動判斷「哪些交易已執行過、還差哪幾筆」，大幅降低人工算錯位置的風險。
   * **使用前提**：主從兩端都要設定 `gtid_mode=ON` 與 `enforce_gtid_consistency=ON`，且各節點的 `server_id` 不可重複。8.4 預設兩者皆為 `OFF`，此時設定 `SOURCE_AUTO_POSITION = 1` 會發生 `ERROR 1777`；9.7 預設已改為 `ON`。
3. **非同步 vs 半同步複寫**：
   * **非同步（Asynchronous，預設）**：主節點提交後立刻回覆應用程式，不等待複本確認；效能影響最小，但若主節點突然永久損毀，極短時間內尚未傳出的交易可能遺失。
   * **半同步（Semi-synchronous）**：主節點等待至少一個複本確認已收到並寫入 Relay Log 後，才回覆應用程式成功，可在資料可靠性與寫入延遲之間取得折衷。

#### MySQL 8.4 已完全移除的舊式複寫指令對照表

> 重要：左欄舊式指令已於 **MySQL 8.4 LTS 完全移除**（MySQL 9.7 LTS 亦同），**僅供辨識網路舊文章與升級腳本除錯對照**，不可在 8.4 / 9.7 直接執行！

| 舊式指令（8.4+ 已移除，勿用） | 新版指令（8.4 / 9.7 LTS 必用） | 用途說明 |
| :--- | :--- | :--- |
| `CHANGE MASTER TO ...` | `CHANGE REPLICATION SOURCE TO ...` | 設定複本要連線的主節點資訊與認證方式 |
| `SHOW SLAVE STATUS` | `SHOW REPLICA STATUS` | 檢視複本複寫執行緒狀態、延遲與錯誤訊息 |
| `SHOW MASTER STATUS` | `SHOW BINARY LOG STATUS` | 檢視目前作用中的 Binlog 檔名、位置與 `Executed_Gtid_Set` |
| `START SLAVE` / `STOP SLAVE` | `START REPLICA` / `STOP REPLICA` | 啟動或停止複本複寫執行緒 |
| `RESET SLAVE` | `RESET REPLICA` | 重置複本的中繼日誌與複寫位置紀錄 |
| `RESET MASTER` | `RESET BINARY LOGS AND GTIDS` | 清空所有 Binlog 並重置 GTID 執行紀錄（**極度危險**，僅限初始化環境） |
| `SHOW SLAVE HOSTS` | `SHOW REPLICAS` | 在主節點檢視目前已註冊連線的複本清單 |
| `PURGE MASTER LOGS` | `PURGE BINARY LOGS` | 依檔名或時間安全清理過期的 Binlog 檔案 |

*(同步提醒：相關系統變數名稱也已從 `master_*` / `slave_*` 改為 `source_*` / `replica_*`，例如 `replica_parallel_workers`。)*

#### 可執行 SQL 範例（新版指令與關鍵欄位）

```sql
-- [主節點 Primary] 查看目前 Binlog 狀態與 GTID（需要 REPLICATION CLIENT 權限）
SHOW BINARY LOG STATUS\G

-- [主節點 Primary] 查看已註冊的複本節點清單
SHOW REPLICAS;

-- [複本節點 Replica] 檢視複寫健康度與延遲（最常看的監控指令）
SHOW REPLICA STATUS\G

-- [複本節點 Replica] 停用 / 啟動複寫執行緒
-- STOP REPLICA;
-- START REPLICA;

-- [主節點 Primary] 安全清理指定日期之前的舊 Binlog（確認所有複本都已讀取完畢後再執行！）
-- PURGE BINARY LOGS BEFORE '2026-12-19 00:00:00';
```

**示意輸出（尚未經本機 MySQL 實測）** — `SHOW BINARY LOG STATUS\G`：

```text
*************************** 1. row ***************************
             File: binlog.000012
         Position: 1580
     Binlog_Do_DB:
 Binlog_Ignore_DB:
Executed_Gtid_Set: 3E11FA47-71CA-11E1-9E33-C80AA9429562:1-28
```

**示意輸出（尚未經本機 MySQL 實測）** — `SHOW REPLICA STATUS\G` 關鍵欄位節錄：

```text
*************************** 1. row ***************************
         Replica_IO_State: Waiting for source to send event
              Source_Host: 10.0.1.10
              Source_Port: 3306
          Source_Log_File: binlog.000012
      Read_Source_Log_Pos: 1580
       Replica_IO_Running: Yes
      Replica_SQL_Running: Yes
               Last_Error:
    Seconds_Behind_Source: 0
        Executed_Gtid_Set: 3E11FA47-71CA-11E1-9E33-C80AA9429562:1-28
```

**判讀重點**：`Replica_IO_Running` 與 `Replica_SQL_Running` 兩者都必須是 `Yes`；若有任何一個為 `No`，請立即檢視 `Last_Error`（以及 `Last_IO_Error` / `Last_SQL_Error`）。

#### 讀寫分離的經典大坑：複寫延遲（Replication Lag）

讀寫分離不是把所有 `SELECT` 無腦丟給複本就沒事了！常見災情：「使用者剛修改完個人頭像或下完訂單，畫面立刻重新整理向複本查詢，結果顯示**還是舊資料**或**查不到剛才的訂單**。」

* **常見成因**：
  * 主節點寫入爆量，或一口氣提交超大交易（例如一次 `DELETE` 數十萬列）。
  * 資料表沒有主鍵（Primary Key），導致 `ROW` 格式在複本套用每列異動時必須全表掃描。
  * 複本硬碟 I/O 較慢、記憶體較小，或未善用多執行緒套用（`replica_parallel_workers`）。
  * 主節點執行耗時的非 `INSTANT` DDL，複本需重新播放同一段耗時操作。
* **實務應對思路**：
  1. **關鍵讀取走主節點**：扣款後查餘額、下單前驗庫存、修改權限後即時驗證等不可容忍舊資料的路徑，直接路由至主節點。
  2. **讀己之寫（Read-Your-Own-Writes）**：使用者剛完成寫入後（例如透過短期快取標記或時間窗），將該名使用者接下來幾秒內的相關讀取暫時導向主節點。
  3. **控制交易大小與務必建立主鍵**：將大批量異動拆成小批次提交，且每張 InnoDB 資料表都要有主鍵。
  4. **主動監控而非等客訴**：追蹤複本的 `Seconds_Behind_Source` 與主從 GTID 差距，一旦延遲超標就發出告警，甚至暫時將流量導離落後過多的複本。

#### 加值新知：MySQL 9.7 LTS 社群版的複寫可觀測性與 OpenTelemetry

過去許多進階監控與遙測功能多半僅見於企業版，而 **MySQL 9.7 LTS 社群版**明顯強化了原生可觀測性能力：

* **原生 OpenTelemetry（OTel）支援**：內建符合 OTel 標準的遙測元件，可透過 OTLP 協定匯出伺服器指標與結構化日誌，方便直接串接既有監控平台，減少額外維護多個第三方 Exporter 的負擔。
* **複寫套用指標元件（Replication Applier Metrics Component）**：提供複本套用執行緒更細粒度的指標，協助維運人員更快判斷複寫延遲究竟卡在網路接收還是多執行緒套用瓶頸。
* **Group Replication 可觀測性下放**：包含流量控制統計（Flow-control statistics）以及自動剔除、重入與主節點選舉狀態事件的可觀測性強化。

*(給初學者的建議：現階段先把單機與一主一從的 Binlog / GTID 概念練紮實；真正管理上線叢集時，再搭配官方手冊逐步導入 OpenTelemetry 指標收集。)*

#### 常見誤區與 MySQL 8.4 / 9.7 版本提醒

* **誤區 1：把複本節點當成「備份」** → 複本會忠實同步主節點的 `DROP TABLE` 與誤刪資料！備份與複寫解決的是不同問題，兩者不能互相取代。
* **誤區 2：忘了設定複本為唯讀（`read_only` / `super_read_only`）** → 不小心把寫入打到複本，會立刻造成主從資料分歧與複寫中斷。
* **誤區 3：看到 `Seconds_Behind_Source = 0` 就完全放心** → 若 `Replica_IO_Running` 斷線或剛發生故障轉移，仍必須同步確認兩條執行緒皆為 `Yes` 且核對 GTID 集合。

---

### 6.4 Online DDL 觀念

#### 淺白比喻：為什麼需要它？

替一張只有 500 筆資料的測試表新增欄位，瞬間就跑完了。但若正式線上的訂單表有數千萬筆資料、每秒都在湧入交易，直接下 `ALTER TABLE` 就像**在高速公路尖峰時段突然封路重鋪柏油**：輕則全線塞車數十分鐘，重則連線池塞爆、整個網站掛掉。

**Online DDL** 的目標，就是讓部分結構變更能在盡量少鎖表、盡量允許同時讀寫的前提下完成。

#### 精準原理：三種 `ALGORITHM` 與三種 `LOCK` 比較

**演算法（`ALGORITHM`）比較**：

| 演算法 | 是否重建資料表 | 資源與風險 | 常見支援操作範例 |
| :--- | :--- | :--- | :--- |
| **`INSTANT`** | **否**（僅修改資料字典中繼資料，Metadata-only） | 耗時極短、幾乎無額外磁碟空間成本；但仍有**列版本（Row Version）上限**（累積過多變更後可能須重建） | 新增欄位、刪除欄位、改欄位名、新增 `ENUM`/`SET` 尾端項目、設定/移除欄位預設值 |
| **`INPLACE`** | 視操作而定（部分需在原表基礎重建，部分僅建索引結構） | 不透過 Server 層拷貝整表，但建立二級索引或重建時仍可能消耗大量磁碟空間、I/O 與記憶體 | 新增/刪除二級索引、部分欄位調整、重建最佳化資料表 |
| **`COPY`** | **是**（建立暫存新表並逐列拷貝資料） | 最慢、最耗磁碟空間，且**不允許併發寫入** | 變更欄位資料型態（多數情況）、變更主鍵結構、跨儲存引擎轉換等 |

**鎖定層級（`LOCK`）比較**：

| 鎖定層級 | 允許併發讀取（`SELECT`） | 允許併發寫入（`INSERT`/`UPDATE`/`DELETE`） | 說明 |
| :--- | :--- | :--- | :--- |
| **`NONE`** | 是 | 是 | 最高併發度；若操作不支援，指定 `LOCK=NONE` 會立刻失敗退出 |
| **`SHARED`** | 是 | **否** | 允許查詢，但阻塞寫入（常用於較保守的 DDL） |
| **`EXCLUSIVE`** | **否** | **否** | 完全阻塞讀寫，正式線上應極力避免 |

> **關鍵最佳實務**：如果省略 `ALGORITHM=` 與 `LOCK=`，MySQL 會自動挑選演算法，當某個操作無法走 `INSTANT` 時，它可能**靜默退化（Silent Fallback）為耗時的 `INPLACE` 甚至鎖表的 `COPY`**！因此正式環境執行低風險變更時，建議**明確寫出 `ALGORITHM=INSTANT`**（或 `ALGORITHM=INPLACE, LOCK=NONE`）——寧可立刻失敗退回檢視，也不要意外鎖死整張線上表。

> **MySQL 9.7.4 版本提醒**：在 MySQL 9.7.4 針對 InnoDB 列大小驗證的調整中，為了避免影響既有應用程式，多數 `CREATE TABLE` / `ALTER TABLE` 恢復了較舊且相容的檢查行為；但 **`ALTER TABLE ... ALGORITHM=INSTANT` 仍對大型預設值（large default values）維持嚴格檢查**（確保避免 B-tree 操作的死鎖風險）。因此若要替含大預設值的寬表新增欄位，務必先在與正式環境相同版本的測試庫驗證，不要預設一定能走 `INSTANT`。

#### Metadata Lock（MDL）鎖等待塞爆連線的經典事故

很多人以為：「既然 `ALGORITHM=INSTANT` 只改中繼資料，那就絕對不會塞住正式環境吧？」**錯！** 幾乎所有 `ALTER TABLE` 在開始與結束的瞬間，都仍必須取得**中繼資料排他鎖（Exclusive MDL）**，這正是造成無數線上事故的元兇：

```mermaid
sequenceDiagram
  autonumber
  participant T1 as 交易 A (長查詢未結束)
  participant MDL as MDL 鎖佇列 (app_orders)
  participant DDL as ALTER TABLE (請求 MDL 寫鎖)
  participant T2 as 正常查詢 B / C / D (新流量)

  T1->>MDL: 持有 MDL 讀鎖 (Shared)
  DDL->>MDL: 排隊等待 MDL 寫鎖 (被交易 A 卡住!)
  T2->>MDL: 請求 MDL 讀鎖 (排在 DDL 後面全部塞車!)
  Note over MDL,T2: 結果：雖然交易 A 只是讀取，所有後續讀寫仍全數阻塞直到連線池塞爆
```

**預防 MDL 事故的 4 道防線**：

1. **消滅長交易與閒置未提交交易**：定期監控連線狀態，避免報表查詢或忘記 `COMMIT`/`ROLLBACK` 的程式長期持有 MDL 讀鎖。
2. **執行 DDL 前設定工作階段級 `lock_wait_timeout`**：例如 `SET SESSION lock_wait_timeout = 5;`。萬一剛好撞上長交易，DDL 會在 5 秒後主動放棄並回報逾時錯誤，馬上釋放佇列，不會無限期堵死後面所有正常流量！
3. **執行前先偵察現場**：先查看 `SHOW PROCESSLIST` 或 `performance_schema.metadata_locks`，確認目標表沒有卡住的長交易。
4. **大表或高風險變更搭配外部 Online Schema Change（OSC）工具概念**：當必須執行 `COPY` 類變更（如修改欄位型態）且資料表龐大時，團隊常採用 OSC 工具思路——先建立結構已更新的「影子表（Shadow Table）」，分批拷貝舊表資料並透過觸發程序或 Binlog 追上期間的增量異動，最後在低峰瞬間原子交換表名（`RENAME TABLE`），將影響降到最低。

#### 可執行 SQL 範例

```sql
-- 1. 安全防呆：只在目前工作階段縮短 MDL 鎖等待逾時時間
SET SESSION lock_wait_timeout = 5;

-- 2. 明確要求 INSTANT（若該操作不支援會立刻回報錯誤，不會靜默退化成鎖表拷貝）
ALTER TABLE mysql_lab_ch06.app_orders
  ADD COLUMN promo_code VARCHAR(32) NULL DEFAULT NULL,
  ALGORITHM=INSTANT;

-- 3. 若需要建二級索引，明確指定 INPLACE 與 LOCK=NONE
ALTER TABLE mysql_lab_ch06.app_orders
  ADD INDEX idx_status_created (order_status, created_at),
  ALGORITHM=INPLACE, LOCK=NONE;

-- 4. 發生疑似 MDL 阻塞時，檢查目前作用中的連線（information_schema.PROCESSLIST 已棄用，改查 performance_schema）
SELECT id, user, host, db, command, time, state, info
FROM performance_schema.processlist
WHERE command <> 'Sleep'
ORDER BY time DESC;
```

**實測輸出（MySQL 8.4.13）** — 當某操作不支援 `INSTANT` 卻強制指定時：

```text
ERROR 1845 (0A000): ALGORITHM=INSTANT is not supported for this operation. Try ALGORITHM=COPY/INPLACE.
```

*(這其實是**好消息**——系統及時擋下了一個原本可能默默鎖表的危險變更！)*

#### 常見誤區與 MySQL 8.4 / 9.7 版本提醒

* **誤區 1：在尖峰時段直接執行未指定 `ALGORITHM` 的 `ALTER TABLE`** → 一旦靜默退化為 `COPY`，後果不堪設想。
* **誤區 2：覺得 `INSTANT` 可以無限次使用** → 每次 `ADD`/`DROP COLUMN` 都會消耗 InnoDB 列版本（Row Version）上限；建議累積多次結構演進後，定期檢視並安排離峰重建。
* **誤區 3：只在單人測試環境驗證 DDL 耗時** → 測試環境沒有併發長交易，測不出 MDL 排隊與複寫延遲效應。

---

### 6.5 整體檢核

走到這裡，你已經把 MySQL 從環境建置一路學到 InnoDB 底層與上線維運。請用以下檢核清單盤點自己的掌握程度，並打開 [roadmap.sh/sql](https://roadmap.sh/sql) 對照更廣闊的 SQL 知識地圖（例如分散式架構、雲端資料庫服務與其他關聯式資料庫差異）。

#### 第 0～6 章核心知識點檢核清單

**第 0 章：環境準備與起手式**
- [ ] 能說明資料庫、資料表、欄位、資料列與主鍵的關係
- [ ] 能用 Docker 啟動 `mysql:8.4` 或 `mysql:9.7` 並透過具名 Volume 保留資料
- [ ] 能成功用 GUI 工具（Workbench / DBeaver）或 CLI 連線，且了解 `caching_sha2_password` 連線提示
- [ ] 知道如何匯入練習腳本與官方範例資料庫

**第 1 章：SQL 查詢入門與資料操作**
- [ ] 熟悉 `SELECT`、`WHERE`、`ORDER BY`、`LIMIT` 與查詢邏輯執行順序
- [ ] 能區分 `WHERE`、`GROUP BY` 與 `HAVING`，且理解 `ONLY_FULL_GROUP_BY` 嚴格模式
- [ ] 能用 `INNER JOIN`、`LEFT JOIN`、`CROSS JOIN` 處理多表查詢
- [ ] 養成下 `UPDATE`/`DELETE` 前先用相同 `WHERE` 條件跑 `SELECT` 的習慣，且熟悉 Row Alias 寫法
- [ ] 能正確處理 `NULL` 三值邏輯、Subquery、CTE（`WITH`）與 `CASE WHEN`

**第 2 章：資料表設計與型態選擇**
- [ ] 知道金額必須用 `DECIMAL`（禁用 `FLOAT`），並理解 `CHAR`/`VARCHAR` 與 `DATE`/`DATETIME`/`TIMESTAMP` 差異
- [ ] 建立資料庫與資料表時一律指定 `utf8mb4` 與 `utf8mb4_0900_ai_ci`
- [ ] 能正確使用 `PRIMARY KEY`、`NOT NULL`、`UNIQUE`、`DEFAULT`、`CHECK` 與 `FOREIGN KEY`
- [ ] 能用白話說明 1NF、2NF、3NF 與什麼情況適合刻意反正規化

**第 3 章：MySQL 進階語法與資料庫物件**
- [ ] 能使用 `ROW_NUMBER`、`RANK`、`DENSE_RANK`、`LAG`/`LEAD` 與滑動視窗累計函式
- [ ] 理解檢視表（View）的用途、權限控管與可更新限制
- [ ] 了解預存程序、自訂函式（含 `DETERMINISTIC` / `READS SQL DATA`）與觸發程序，並知道現代後端節制使用的原因
- [ ] 熟悉 `LENGTH` vs `CHAR_LENGTH`、日期運算與 `NOT IN (含 NULL)` 陷阱

**第 4 章：索引原理與查詢效能調校**
- [ ] 能解釋 B+ Tree 結構為何適合範圍查詢與排序
- [ ] 掌握複合索引最左前綴原則、覆蓋索引與常見索引失效寫法
- [ ] 看得懂 `EXPLAIN` 的 `type`、`key`、`key_len`、`rows`、`filtered`、`Extra`（以及 `EXPLAIN ANALYZE` 會實際執行的風險）
- [ ] 知道如何用游標分頁（Keyset）解決深分頁問題，並會啟用/判讀 Slow Query Log

**第 5 章：InnoDB 底層引擎、交易與鎖機制**
- [ ] 理解 ACID、`BEGIN`/`COMMIT`/`ROLLBACK` 與 DDL 會隱式提交的行為
- [ ] 能說明四種隔離級別、預設 `REPEATABLE READ` 與 MVCC（Read View + Undo Log）
- [ ] 能區分意向鎖、Record Lock、Gap Lock、Next-Key Lock，並會從 `SHOW ENGINE INNODB STATUS` 與 `performance_schema.data_locks` 排查死鎖
- [ ] 能說清楚 Buffer Pool、Redo Log（`innodb_redo_log_capacity`）、Undo Log 與 Binlog 的分工
- [ ] 理解叢集索引 vs 二級索引，以及為何主鍵宜簡短且遞增

**第 6 章：維運管理、備份與架構進階**
- [ ] 能落實最小權限原則，使用角色（Role）與 `caching_sha2_password` 管理帳號，避開已停用/移除的 `mysql_native_password`
- [ ] 能用 `mysqldump --single-transaction --routines --triggers --source-data=2` 備份，並理解 PITR 與定期還原演練
- [ ] 能畫出 Primary → Binlog → Dump Thread → Relay Log → Replica SQL Thread 流程，且熟記 8.4/9.7 新版複寫指令
- [ ] 能提出應對複寫延遲（Replication Lag）的設計策略
- [ ] 能使用 `ALGORITHM=INSTANT` / `LOCK=NONE` 與 `lock_wait_timeout` 防呆，預防 MDL 鎖等待事故

#### 下一步深耕方向

打開 [roadmap.sh/sql](https://roadmap.sh/sql) 後，你可以依據自己的職涯目標挑選下一站：
* **後端開發方向**：深入研究 ORM 生成 SQL 的調校、連線池設計、遷移工具（Migration）與讀寫分離中介層。
* **SRE / DBA 方向**：實作多節點複寫叢集、自動化備份與異地演練、Group Replication 高可用性、實體備份工具與 MySQL 9.7 OpenTelemetry 監控儀表板。
* **資料工程方向**：延伸學習 OLAP 分析型資料庫、資料倉儲建模、以及與 MySQL 不同的執行引擎特性。

---

## 4. 本章實作練習與自我檢核題

### 對應實作練習

請開啟並依照 [06-operations-and-architecture.sql](#/database/mysql/labs/06-operations-and-architecture) 進行操作（容器啟動與匯入方式見 [實作練習庫總覽](#/database/mysql/labs/overview)）：

1. **單機可直接執行的部分**：建立 `mysql_lab_ch06`、`app_orders`、`order_items`、`audit_events` 與唯讀檢視表 `v_orders_public_summary`，並檢視伺服器字元集、Binlog、GTID 與鎖等待逾時變數。
2. **註解式互動演練部分**：依照檔案內註解指引，依序練習：
   * 演練 A：建立角色與最小權限帳號並檢視 `SHOW GRANTS`
   * 演練 B：`mysqldump` 邏輯備份、獨立容器還原比對與 `mysqlbinlog` 檢視
   * 演練 C：MySQL 8.4 / 9.7 新版複寫狀態指令辨識
   * 演練 D：`SET SESSION lock_wait_timeout = 5`、`ALGORITHM=INSTANT` 防呆與雙工作階段 MDL 鎖等待重現

### 自我檢核題

1. 某團隊從 MySQL 8.0 準備直接升級至 9.7 LTS，但應用程式設定檔仍依賴舊帳號的 `mysql_native_password`，且啟動參數寫著 `default_authentication_plugin=mysql_native_password`。這會遇到什麼問題？應如何修正？
   **參考解答**

* **問題 1**：`default_authentication_plugin` 系統變數在 MySQL 8.4 LTS 即已移除，繼續寫在設定檔會導致啟動失敗。
   * **問題 2**：`mysql_native_password` 在 MySQL 8.4 LTS 預設停用（僅能暫時用 `--mysql-native-password=ON` 過渡），到了 **MySQL 9.7 LTS 則已完全移除**，無法透過啟動參數重新開啟。
   * **修正做法**：在升級前透過 `SELECT user, host, plugin FROM mysql.user;` 盤點所有帳號，將帳號與用戶端驅動程式遷移至預設的 `caching_sha2_password`（必要時搭配 TLS 連線），並移除舊變數設定。

2. 你需要將 MySQL 8.4 LTS 上含預存程序與觸發程序的 `shop_db` 資料庫做一致性邏輯備份，並希望保留當下 Binlog 位置以便銜接時間點復原（PITR），同時要匯入另一台舊版 MySQL 8.0.20 伺服器驗證相容性。你會加上哪些關鍵 `mysqldump` 參數？為什麼不能只靠備份排程綠燈就放心？
   **參考解答**

* 關鍵參數：`--single-transaction`（InnoDB 一致性快照不鎖表）、`--routines`（預存程序與自訂函式）、`--triggers`（觸發程序）、`--source-data=2`（取代已棄用的 `--master-data=2`，以註解寫入 Binlog 位置）、`--default-character-set=utf8mb4`（防亂碼）、`--output-as-version=BEFORE_8_0_23`（讓 8.4 輸出的複寫/事件術語相容於 8.0.20）。
   * 若匯入的是獨立測試容器且不希望發生 GTID 衝突，另可加上 `--set-gtid-purged=OFF`。
   * **定期還原演練的重要性**：備份腳本「執行沒錯誤」不代表內容完整可用（可能遺漏物件、權限不足導致空檔、編碼損毀或還原耗時遠超 RTO）。必須定期在隔離環境實際還原、比對表數與筆數並記錄耗時，才算真正具備復原能力。

3. 請將以下網路舊文章中的複寫指令，改寫為 MySQL 8.4 / 9.7 LTS 可執行的正確語法：`SHOW MASTER STATUS;`、`SHOW SLAVE STATUS\G`、`START SLAVE;`、`RESET MASTER;`、`SHOW SLAVE HOSTS;`。另外，若導入讀寫分離後，使用者反映「剛下單成功，重整畫面卻找不到訂單」，這通常是什麼問題？你會怎麼設計應對方案？
   **參考解答**

* **指令改寫**：
     * `SHOW MASTER STATUS;` → `SHOW BINARY LOG STATUS;`
     * `SHOW SLAVE STATUS\G` → `SHOW REPLICA STATUS\G`
     * `START SLAVE;` → `START REPLICA;`
     * `RESET MASTER;` → `RESET BINARY LOGS AND GTIDS;`（注意：極度危險，僅限初始化環境）
     * `SHOW SLAVE HOSTS;` → `SHOW REPLICAS;`
   * **原因**：這是典型的**複寫延遲（Replication Lag）**。訂單寫入主節點並提交後，尚未透過 Binlog → Relay Log → SQL Thread 套用至複本節點，使用者重新整理的讀取請求剛好被分派到複本節點。
   * **應對思路**：對關鍵流程（如訂單詳情剛建立後、餘額/庫存驗證）直接導向主節點讀取；或實作「讀己之寫（Read-Your-Own-Writes）」，在使用者寫入後的短時間窗內將其讀取導回主節點，並持續監控 `Seconds_Behind_Source` 與 GTID 差距、避免大交易與無主鍵資料表。

4. 線上有一張流量很高的資料表，DBA 執行了一條 `ALTER TABLE ... ADD COLUMN note VARCHAR(100), ALGORITHM=INSTANT;`。理論上它只改中繼資料、耗時極短，卻意外導致整個網站的正常 `SELECT` 連線池在幾秒內塞爆。請問背後發生了什麼事？下次執行 DDL 前應該加上哪一項保護設定？
   **參考解答**

* **事故原因**：這是 **Metadata Lock（MDL）鎖等待連環阻塞**。執行前可能已有一個尚未結束的長查詢或忘記提交的閒置交易（交易 A）持有該表的 MDL 讀鎖；`ALTER TABLE` 在起始階段需要取得 MDL 寫鎖而進入等待佇列；由於寫鎖排隊會阻擋其後抵達的所有新請求，導致之後所有正常的 `SELECT` / `UPDATE` 都塞在 `ALTER TABLE` 後方，最終塞爆連線池。
   * **保護設定**：在執行 DDL 前，先透過 `SHOW PROCESSLIST` 確認無長交易，並於目前工作階段設定較短的鎖等待逾時時間：`SET SESSION lock_wait_timeout = 5;`。若不幸遇上長交易，DDL 會逾時退場，不會拖垮整個線上服務。

5. 為什麼專家建議執行 `ALTER TABLE` 時要明確加上 `ALGORITHM=INSTANT`（或 `ALGORITHM=INPLACE, LOCK=NONE`）而非省略不寫？在 MySQL 9.7.4 環境下替含大型預設值的欄位做 `INSTANT` 變更時有什麼需要注意的？
   **參考解答**

* 省略 `ALGORITHM` 與 `LOCK` 時，若該變更不支援 `INSTANT`，MySQL 會**靜默退化**為較慢的 `INPLACE` 或鎖住寫入的 `COPY`，可能在大表上引發長時間鎖表。明確指定 `ALGORITHM=INSTANT` 能當作防呆機制，若不支援會立刻回報錯誤（例如 `ERROR 1845`）而非默默鎖表。
   * 在 MySQL 9.7.4 中，雖然多數 `CREATE TABLE` / `ALTER TABLE` 恢復了較舊的列大小驗證方式以維持相容性，但 **`ALTER TABLE ... ALGORITHM=INSTANT` 仍對大型預設值維持嚴格檢查**（確保避免 B-tree 操作死鎖）；因此包含大型預設值的結構變更務必先於同版本測試庫驗證，且若需執行高風險的 `COPY` 類變更，應考慮離峰時段或外部 Online Schema Change（OSC）工具概念。

---

## 5. 前後章導覽

| 上一章 | 返回總覽 | 下一章 |
| :--- | :--- | :--- |
| [第 5 章：InnoDB 底層引擎、交易與鎖機制](#/database/mysql/chapters/05-innodb-transactions-and-locks) | [教學總覽](#/database/mysql/overview) | 無（恭喜完成全部章節！） |
