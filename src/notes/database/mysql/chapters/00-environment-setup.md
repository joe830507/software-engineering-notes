# 第 0 章：環境準備與起手式

> **預估學習時間**：1～2 天
> **適用版本**：MySQL 8.4 LTS / 9.7 LTS（Docker 映像檔標籤：`mysql:8.4`、`mysql:9.7`）
> **實測狀態**：2026-12-26 以官方映像檔 `mysql:8.4`（8.4.13）與 `mysql:9.7`（9.7.4）驗證環境檢查 SQL 與容器匯入指令；標註「實測輸出」者為 8.4.13 的實際結果，標註「示意輸出（尚未經本機 MySQL 實測）」者僅供理解格式。GUI 工具操作步驟未實測。

---

## 1. 本章定位與學習目標

本章是整份自學教材的起點，位於「語法 → 設計 → 效能 → 底層與維運」四階段路線的**行前整備**階段。先把練習場地穩穩架起來，後續第 1～6 章的所有範例與實作腳本都能直接上手操作，不用卡在環境安裝的挫折感裡。

完成本章後，你將能夠：

- 用生活化的「多張互相關聯的 Excel 表格」比喻，說出資料庫（Database）、資料表（Table）、欄位（Column）與資料列（Row）的差異。
- 使用 Docker 快速啟動 **MySQL 8.4 LTS** 或 **9.7 LTS** 容器，並正確設定持久化資料卷（Volume）與連接埠（Port）對應。
- 使用圖形介面工具 **MySQL Workbench** 或 **DBeaver** 成功連線至本機容器，並知道如何處理 `caching_sha2_password` 常見的連線提示。
- 理解 MySQL 8.4 / 9.7 在字元集（`utf8mb4`）、定序（`utf8mb4_0900_ai_ci`）與驗證外掛程式（Authentication Plugin）上的預設值，避免被停留在 5.7 時期的舊文章誤導。
- 匯入並驗證練習資料庫（本教材自帶腳本、`classicmodels`、`Sakila`）。

---

## 2. 先備知識與本章對應資源

### 先備知識

- 會使用基本終端機指令（Windows PowerShell、macOS Terminal 或 Linux Shell）。
- 知道怎麼用 Excel 或 Google 試算表看懂有欄標題與多列資料的表格。
- 不需要任何 SQL 經驗，也不用事先學過後端程式語言。

### 外部參考資源

- [彭彭的教學影片（MySQL 資料庫全攻略）](https://www.youtube.com/watch?v=u7hp4UBN_CE) — 快速建立關聯式資料庫與 Workbench 連線的直覺。
- [MySQLTutorial.org](https://www.mysqltutorial.org/) — 下載 `classicmodels` 範例資料庫與延伸閱讀。
- [Sakila Sample Database](https://dev.mysql.com/doc/sakila/en/) — 官方影視租賃範例資料庫說明與下載指引。

### 本教材對應檔案

- 本章驗證腳本：[00-setup-verify.sql](#/database/mysql/labs/00-setup-verify)
- 所有實作腳本總覽：[labs/README.md](#/database/mysql/labs/overview)
- 跨章避雷速查表：[mysql-pitfalls.md](#/database/mysql/cheatsheets/mysql-pitfalls)

---

## 3. 核心概念逐段教學

### 0.1 認識關聯式資料庫

#### 淺白比喻：為什麼不直接把資料全部塞進同一張 Excel？

想像你經營一間小型咖啡豆網拍店，一開始用一張 Excel 工作表紀錄訂單：每賣出一包咖啡豆，就在表格裡多填一列「訂單編號、顧客姓名、顧客電話、顧客地址、商品名稱、單價、數量」。

前期只有 20 筆訂單時很方便，但很快會冒出三個麻煩：

1. **重複輸入與容易打錯**：同一個顧客買了 10 次，他的地址就重複存了 10 次；某天他搬家，你得把 10 列全部改一遍，漏改一列就會前後不一致。
2. **難以多人同時編輯**：網站結帳、客服查單與倉管出貨同時打開同一個 Excel 檔案，很容易互相覆蓋或卡住。
3. **資料量一大就卡頓**：當資料膨脹到幾十萬列，開檔案與篩選都會變得極慢。

**關聯式資料庫（Relational Database）**的解法很直覺：把「很多張各自單純的 Excel 表格」分開管理（例如一張顧客表、一張商品表、一張訂單表），再透過共同的編號彼此建立關聯。

#### 精準原理：核心名詞與結構關係

| 英文原名 | 繁體中文術語 | Excel 類比 | 說明 |
| :--- | :--- | :--- | :--- |
| RDBMS | 關聯式資料庫管理系統 | Excel 軟體本身 | 負責儲存、查詢、保護資料的伺服器軟體（例如 MySQL、PostgreSQL）。 |
| Database / Schema | 資料庫 | 一個 Excel 活頁簿檔案 | 在 MySQL 中兩者幾乎同義，是存放一組相關資料表的命名空間。 |
| Table | 資料表 | 一張工作表分頁 | 存放同一類實體的集合，例如 `customers`（顧客）、`orders`（訂單）。 |
| Column | 欄位 | 表格的垂直欄（A、B、C 欄） | 定義資料的屬性與型態，例如 `full_name`、`unit_price`。 |
| Row | 資料列 | 表格的水平列（第 2、3 列） | 代表一筆實際資料，例如「林佳穎這位顧客」。 |
| Primary Key (PK) | 主鍵 | 身分證字號欄 | 每一列唯一且不可重複的識別值，通常設為不可為 `NULL`。 |
| Foreign Key (FK) | 外鍵 | 連往另一張表的編號欄 | 指向另一張表的主鍵，確保不會出現「找不到對應顧客的孤兒訂單」。 |
| SQL | 結構化查詢語言 | 對資料庫發問的標準語言 | 用來建立表格、新增與查詢資料的宣告式語言。 |

下面這張實體關係圖（ER Diagram）示範「顧客、訂單、訂單明細、商品」四張表如何透過主鍵與外鍵串接：

```mermaid
erDiagram
    CUSTOMERS ||--o{ ORDERS : "下單"
    ORDERS ||--|{ ORDER_ITEMS : "包含"
    PRODUCTS ||--o{ ORDER_ITEMS : "出現於"

    CUSTOMERS {
        int customer_id PK "顧客主鍵"
        varchar full_name "姓名"
        varchar email "電子郵件"
    }
    ORDERS {
        int order_id PK "訂單主鍵"
        int customer_id FK "指向顧客"
        datetime order_date "下單時間"
    }
    ORDER_ITEMS {
        int order_id PK, FK "複合主鍵，指向訂單"
        int product_id PK, FK "複合主鍵，指向商品"
        int quantity "數量"
    }
    PRODUCTS {
        int product_id PK "商品主鍵"
        varchar product_name "商品名稱"
        decimal unit_price "單價"
    }
```

#### 常見誤區

- **把 MySQL 伺服器與圖形工具混為一談**：MySQL 伺服器（`mysqld`）是背景執行、真正保管資料的服務；MySQL Workbench 或 DBeaver 只是連進去下指令的「遙控器（Client）」。關掉 Workbench 不會把資料刪掉，也不會停止資料庫服務。
- **以為 MySQL 裡「資料庫」等於「一整台伺服器」**：同一台 MySQL 伺服器裡可以同時放很多個獨立資料庫，例如本教材為每一章各自建立了 `mysql_lab_ch00` ～ `mysql_lab_ch06`，彼此互不干擾。

---

### 0.2 安裝與連線

#### 淺白比喻：廚房、貨櫃屋與點餐櫃檯

- **MySQL 伺服器**：像餐廳的廚房與倉庫，負責處理所有資料存取。
- **Docker 容器（Container）**：像一個打包好、乾淨隔離的「即插即用貨櫃屋」。不用在自己的電腦上裝一堆容易衝突的系統服務，想升級或重來只要換一個容器映像檔（Image）。
- **持久化資料卷（Volume）**：容器本身像免洗餐盒，刪掉容器裡面的變更就會消失；把資料目錄掛載到 Volume，就像把倉庫建在貨櫃屋外面，即使換掉貨櫃屋，食材（資料）依然完好無缺。
- **MySQL Workbench / DBeaver**：像餐廳前方的點餐櫃檯，提供圖形介面讓你瀏覽資料表與執行 SQL。

#### 精準原理：啟動 MySQL 8.4 LTS 或 9.7 LTS 容器

先確認本機已安裝並啟動 Docker Desktop（macOS / Windows）或 Docker Engine（Linux）。使用終端機確認：

```bash
docker version
```

> **本機版本選擇**：
> - **`mysql:8.4`（8.4 LTS）**：目前企業與教學最常見的長期支援版本，生態系與第三方工具相容度最穩。
> - **`mysql:9.7`（9.7 LTS）**：更新的長期支援版本，移除了更多歷史包袱（例如 `mysql_native_password` 已完全移除）。
> - 本教材所有 SQL 腳本皆針對 **8.4 LTS 與 9.7 LTS 共通支援**的語法撰寫，擇一安裝即可。

##### 方法一：使用 `docker run` 單行啟動

以下以 **MySQL 8.4 LTS** 為例（若想改用 9.7 LTS，只需把映像檔標籤改成 `mysql:9.7`，並建議換一個獨立的 volume 名稱，例如 `mysql97_data`）：

**macOS / Linux（Bash / Zsh）：**

```bash
docker run -d \
  --name mysql84 \
  -e MYSQL_ROOT_PASSWORD='LocalDevPass!84' \
  -p 3306:3306 \
  -v mysql84_data:/var/lib/mysql \
  --restart unless-stopped \
  mysql:8.4
```

**Windows（PowerShell，請勿使用 `\` 換行，PowerShell 的換行符號是反引號 `` ` ``，或直接寫在同一行）：**

```powershell
docker run -d --name mysql84 -e MYSQL_ROOT_PASSWORD='LocalDevPass!84' -p 3306:3306 -v mysql84_data:/var/lib/mysql --restart unless-stopped mysql:8.4
```

參數說明：

| 參數 | 作用 |
| :--- | :--- |
| `-d` | 在背景執行容器（Detached mode）。 |
| `--name mysql84` | 為容器命名，方便日後停止、啟動或查日誌。 |
| `-e MYSQL_ROOT_PASSWORD=...` | 初始化 `root` 密碼；**此處僅為本機練習示範，正式環境務必改用強密碼並避免寫死在腳本或提交到 Git**。 |
| `-p 3306:3306` | 將本機連接埠（左側 `3306`）對應到容器內連接埠（右側 `3306`）。若本機已有其他 MySQL 佔用 `3306`，左側可改成 `3307`（即 `-p 3307:3306`）。 |
| `-v mysql84_data:/var/lib/mysql` | 將容器內 MySQL 資料目錄持久化到具名資料卷 `mysql84_data`。刪除容器後只要重新掛載同一個 volume，資料仍在。 |
| `--restart unless-stopped` | Docker 重新啟動時自動帶起容器（除非你手動停止它）。 |

##### 方法二：使用 Docker Compose 管理（推薦長期練習）

> 方法一與方法二**擇一即可**：兩者使用相同的容器名稱與連接埠，若已用方法一建立容器，請先 `docker rm -f mysql84` 再改用方法二。Compose 會在資料卷名稱前加上專案名稱，因此不會沿用方法一的資料。

建立一個 `compose.yaml` 檔案，日後只要下 `docker compose up -d` 就能啟動：

```yaml
services:
  mysql:
    image: mysql:8.4   # 欲使用 9.7 LTS 請改為 mysql:9.7，並更換下方 volume 名稱
    container_name: mysql84
    restart: unless-stopped
    environment:
      MYSQL_ROOT_PASSWORD: 'LocalDevPass!84'
      TZ: Asia/Taipei
    ports:
      - "3306:3306"
    volumes:
      - mysql84_data:/var/lib/mysql

volumes:
  mysql84_data:
```

> **版本提醒**：切勿把原本 8.4 的 `mysql84_data` 資料卷直接掛給 9.7 容器，或反過來降級掛載。跨大版本測試時，請為每個版本使用獨立的 volume，並透過邏輯備份（第 6 章）轉移資料。

##### 常用容器操作指令

```bash
# 查看容器狀態（確認 STATUS 為 Up）
docker ps

# 查看啟動日誌：初次初始化會出現兩次 ready for connections，
# 第一次是初始化用的暫時伺服器（port: 0），看到第二次（port: 3306）才算完成
docker logs -f mysql84

# 直接從容器內開啟 MySQL 文字介面用戶端（輸入密碼後進入 mysql> 提示字元）
docker exec -it mysql84 mysql -u root -p

# 暫停與重新啟動（資料會保留在 volume 中）
docker stop mysql84
docker start mysql84
```

#### MySQL 8.4 / 9.7 的兩個重要預設值（必讀！）

1. **預設字元集與定序：`utf8mb4` 與 `utf8mb4_0900_ai_ci`**
   - 早期文章常教你手動把 `latin1` 或 `utf8` 改成 `utf8mb4`；在 MySQL 8.4 與 9.7 中，預設就已經是 **`utf8mb4`**（支援完整 Unicode、罕見中文字與 Emoji）與 **`utf8mb4_0900_ai_ci`**（不區分大小寫 `ci`、不區分重音 `ai` 的排序比對規則）。
   - 提醒：舊版名為 `utf8` 的字元集其實是 `utf8mb3`（最多只支援 3 個位元組，存不下 Emoji），新專案一律明確寫 `utf8mb4`。
2. **預設驗證外掛程式：`caching_sha2_password`**
   - MySQL 8.0 起已改用更安全的 `caching_sha2_password` 作為預設驗證外掛程式，8.4 與 9.7 皆延續此預設。
   - **`mysql_native_password` 的現況**：在 **MySQL 8.4 已預設停用**（僅為極舊系統保留手動啟用開關，新專案不應再開啟）；在 **MySQL 9.7 已完全移除**。
   - 舊教學常見的系統變數 `default_authentication_plugin` 與 Query Cache（查詢快取）皆已移除；若照抄舊版 `my.cnf` 設定放進容器，會導致 MySQL 直接啟動失敗。

#### 使用 MySQL Workbench 或 DBeaver 連線

完成安裝後，新增一筆連線設定：

| 欄位 | 填寫值 | 說明 |
| :--- | :--- | :--- |
| Hostname / Host | `127.0.0.1` | 建議填 `127.0.0.1` 明確走 TCP/IP 連往容器；若填 `localhost`，部分用戶端可能嘗試走本機 Unix Socket 而找不到容器。 |
| Port | `3306` | 若 Docker 指令改成 `-p 3307:3306`，這裡請填 `3307`。 |
| Username | `root` | 本機練習暫用 `root`；第 6 章會教你建立最小權限應用程式帳號。 |
| Password | 啟動時設定的密碼 | 如範例 `LocalDevPass!84`。 |

##### 連線常見錯誤：`Public Key Retrieval is not allowed`

在 DBeaver（或使用 JDBC 驅動程式的工具）中，透過非 SSL 連線登入使用 **`caching_sha2_password`** 的帳號時，可能會看到以下提示：

> **錯誤訊息（示意輸出（尚未經本機 MySQL 實測））**：
> ```text
> Public Key Retrieval is not allowed
> ```

**為什麼會發生？**
`caching_sha2_password` 在第一次連線且尚未建立伺服器記憶體快取時，需要安全地傳輸密碼。若連線未啟用 SSL/TLS 加密通道，驅動程式會嘗試向伺服器要求 RSA 公鑰來加密密碼；基於安全考量，驅動程式預設拒絕自動取得公鑰，以避免中間人攻擊（MITM）。

**怎麼解決？**

- **正式環境首選**：啟用 TLS/SSL 加密連線，並驗證伺服器憑證。
- **純本機 Docker 練習環境**：在 DBeaver 編輯連線 →「Driver properties（驅動程式屬性）」→ 將 `allowPublicKeyRetrieval` 改為 `true`（這是 JDBC 驅動程式的屬性，MySQL Workbench 沒有此設定，請使用新版並維持預設的 SSL 連線）。**切勿在未加密的公網環境開啟 `allowPublicKeyRetrieval=true`。**
- **千萬不要**為了省事去翻舊文章改成 `mysql_native_password`：一來在 8.4 預設停用、在 9.7 根本已經移除，二來會大幅降低驗證安全性。

#### 連線後立即驗證環境

連進 MySQL 後，執行以下 SQL 檢查伺服器版本與預設設定：

```sql
SELECT
    VERSION()                AS mysql_version,
    @@character_set_server   AS charset_server,
    @@collation_server       AS collation_server,
    @@default_storage_engine AS storage_engine;
```

**實測輸出（MySQL 8.4.13）**：

| mysql_version | charset_server | collation_server | storage_engine |
| :--- | :--- | :--- | :--- |
| 8.4.13 | utf8mb4 | utf8mb4_0900_ai_ci | InnoDB |

> 若啟動的是 `mysql:9.7` 映像檔，`mysql_version` 會顯示為 `9.7.x`，其餘預設字元集、定序與儲存引擎仍相同。

#### 常見誤區與 8.4 / 9.7 版本提醒

- **Docker 尚未啟動**：終端機出現 `Cannot connect to the Docker daemon`，代表 Docker Desktop / Docker 服務還沒開起來，請先啟動它。
- **連接埠衝突**：出現 `port is already allocated` 代表本機已經有其他 MySQL 或容器佔用了 `3306`，把啟動參數改為 `-p 3307:3306` 即可。
- **誤刪資料卷**：執行 `docker rm -f mysql84` 只會移除容器，不會移除 `mysql84_data`；但如果執行 `docker volume rm mysql84_data` 或 `docker compose down -v`，所有練習資料都會被永久清空。
- **複製舊版設定檔**：在 8.4 / 9.7 中，切勿加入 `default_authentication_plugin` 或 `query_cache_size` 等已移除參數。詳見 [mysql-pitfalls.md](#/database/mysql/cheatsheets/mysql-pitfalls)。

---

### 0.3 匯入練習資料庫

#### 淺白比喻：空廚房裡要先備好食材

資料庫架好了，就像廚房裝潢完畢；接下來把設計好、有一定筆數的練習資料匯入，之後才能真的練習統計、多表關聯與調校。

本教材支援三種練習資料來源，你可以**先用方案 A**（最快速、零下載），等第 1 章熟練後再視需要匯入方案 B 與方案 C：

#### 方案 A：本教材自帶的獨立實作腳本（建議優先使用）

每章都有一支自給自足的 `.sql` 腳本，會自動建立專屬資料庫（例如本章的 `mysql_lab_ch00`、第 1 章的 `mysql_lab_ch01`），可重複執行且不會互相污染。直接執行 [00-setup-verify.sql](#/database/mysql/labs/00-setup-verify) 即可完成環境健檢。

#### 方案 B：匯入 `classicmodels`（經典商業訂單資料）

`classicmodels` 包含顧客、員工、辦公室、訂單、訂單明細與產品等經典商業表格，非常適合搭配第 1～3 章練習。

文字匯入步驟：

1. 開啟 [MySQLTutorial.org](https://www.mysqltutorial.org/)，在站內找到 `classicmodels`（MySQL Sample Database）下載頁面並取得壓縮檔。
2. 解壓縮後，會得到一份 `.sql` 腳本（常見檔名為 `mysqlsampledatabase.sql`）。
3. 匯入前可用純文字編輯器快速瀏覽前幾行，確認腳本開頭有 `CREATE DATABASE` 與 `USE classicmodels;`；若發現舊版腳本寫了 `utf8` 或 `latin1`，僅影響學習環境，匯入前也可依需要確認字元集設定。
4. 選擇任一方式匯入：
   - **Workbench**：建立連線並開啟後，透過選單開啟該 `.sql` 檔案，確認未誤連到其他重要資料庫，點選執行全部腳本（閃電圖示），完成後重新整理左側 Schemas 面板即可看到 `classicmodels`。
   - **DBeaver**：打開 SQL 編輯器或對連線按右鍵執行腳本匯入，完成後重新整理導覽樹。
   - **終端機透過 Docker 容器匯入（macOS / Linux / Windows PowerShell 通用）**：先把檔案複製進容器，再用 `SOURCE` 執行，密碼會在畫面上提示輸入：

     ```bash
     docker cp "/你的路徑/mysqlsampledatabase.sql" mysql84:/tmp/mysqlsampledatabase.sql
     docker exec -it mysql84 mysql -u root -p --default-character-set=utf8mb4 --commands -e "SOURCE /tmp/mysqlsampledatabase.sql"
     ```

     > `--commands` 用來允許 `SOURCE` 這類用戶端指令：9.7 的 `mysql` 用戶端預設關閉它，搭配 `-e` 或管線執行 `SOURCE`、`\G` 時會報錯。直接在 `mysql>` 提示字元下輸入則不受影響。

     > **不要**把檔案用 `<` 或管線傳給 `docker exec -i ... mysql -u root -p`：此時沒有終端機可輸入密碼，`mysql` 會把 SQL 檔的內容當成密碼讀走，結果是 `Access denied`。

#### 方案 C：匯入官方 Sakila（影視租賃系統）

Sakila 是 MySQL 官方維護的範例資料庫，結構涵蓋影片、演員、門市、庫存、租賃與付款紀錄，也包含檢視表、預存程序與觸發程序，非常適合第 3 章以後深入觀摩。

文字匯入步驟：

1. 前往 [Sakila Sample Database](https://dev.mysql.com/doc/sakila/en/) 官方文件頁，依照安裝章節取得 Sakila 壓縮檔（請留意挑選對應 8.x / 9.x 相容的版本）。
2. 解壓縮後會看到數個檔案，核心是兩支 SQL 腳本：
   - **`sakila-schema.sql`**：負責建立資料庫、資料表結構與檢視表／程序等物件。
   - **`sakila-data.sql`**：負責寫入所有範例資料。
3. **務必嚴格遵守匯入順序**：先執行 `sakila-schema.sql`，確認沒有發生錯誤後，再執行 `sakila-data.sql`。
4. 若你直接在 `mysql` 命令列介面內操作（例如本機掛載了腳本路徑），也可以用 `SOURCE` 指令（注意 Windows 路徑請把反斜線 `\` 改成正斜線 `/`）：

   ```sql
   SOURCE /path/to/sakila-schema.sql;
   SOURCE /path/to/sakila-data.sql;
   ```

#### 驗證匯入結果

匯入完成後，執行以下指令確認資料庫與資料表是否順利出現：

```sql
SHOW DATABASES;

-- 若已匯入 classicmodels
USE classicmodels;
SHOW TABLES;

-- 若已匯入 Sakila
USE sakila;
SHOW TABLES;
```

**示意輸出（尚未經本機 MySQL 實測）**：

```text
+--------------------+
| Database           |
+--------------------+
| classicmodels      |
| information_schema |
| mysql              |
| mysql_lab_ch00     |
| performance_schema |
| sakila             |
| sys                |
+--------------------+
```

> **認識內建的 4 個系統資料庫**：`information_schema`（資料庫與表格的中繼資料）、`mysql`（帳號權限與系統表）、`performance_schema`（效能監控資訊）與 `sys`（包裝好的效能診斷檢視表）是 MySQL 內建的，**千萬不要修改或刪除它們**。

#### 常見誤區

- **`ERROR 1046 (3D000): No database selected`**：執行 `SHOW TABLES;` 或建表指令前忘記先用 `USE 資料庫名稱;` 切換目前資料庫。
- **Sakila 匯入順序顛倒**：先跑 `sakila-data.sql` 會因為資料表還不存在而整排發生錯誤；重新先跑 `sakila-schema.sql` 再跑 `sakila-data.sql` 即可。
- **Windows PowerShell 使用 `<` 發生語法錯誤**：請改用 `Get-Content ... | docker exec -i ...`，或直接用圖形化工具（Workbench / DBeaver）開啟 `.sql` 檔執行。

---

## 4. 本章實作練習與自我檢核題

### 動手實作

請開啟並執行本章驗證腳本：[00-setup-verify.sql](#/database/mysql/labs/00-setup-verify)（執行方式總覽見 [labs/README.md](#/database/mysql/labs/overview)）。腳本會：

1. 列出你的 MySQL 版本、字元集、定序、`sql_mode` 與預設儲存引擎。
2. 建立獨立練習庫 `mysql_lab_ch00`（使用 `utf8mb4` 與 `utf8mb4_0900_ai_ci`）。
3. 寫入含繁體中文、英文與 Emoji 的測試資料，驗證不會發生亂碼或截斷錯誤。
4. 執行簡單的兩表 `INNER JOIN` 並附上 3 道練習題與參考解答註解。

### 自我檢核題

**題目 1**：在關聯式資料庫中，如果把「顧客」與「訂單」拆成兩張表，通常用什麼機制確保每筆訂單都能對應到真正存在的顧客？

**參考解答**

透過主鍵（Primary Key）與外鍵（Foreign Key）。在 `customers` 表設定 `customer_id` 為主鍵，並在 `orders` 表放置對應的 `customer_id` 欄位作為外鍵參照 `customers(customer_id)`。如此一來，資料庫就能避免寫入指向不存在顧客的「孤兒訂單」。

**題目 2**：使用 `docker run` 啟動 MySQL 8.4 時，如果沒有加上 `-v mysql84_data:/var/lib/mysql`，日後執行 `docker rm -f mysql84` 再重新建立容器會發生什麼事？

**參考解答**

容器內 `/var/lib/mysql` 裡的所有資料表與練習資料都會隨著舊容器被刪除而遺失，新容器會重新進行空白初始化。加上具名資料卷（Volume）才能讓資料獨立於容器生命週期之外保留下來。

**題目 3**：某同事在網路上看到一篇 MySQL 5.7 教學，把 `default_authentication_plugin=mysql_native_password` 加到 MySQL 8.4 或 9.7 的設定檔裡，結果容器無法啟動。請問原因是什麼？應該改怎麼處理？

**參考解答**

原因有二：第一，`default_authentication_plugin` 系統變數在 MySQL 8.4 / 9.7 已移除；第二，預設驗證外掛程式早已改為 `caching_sha2_password`，且 `mysql_native_password` 在 8.4 預設停用、在 9.7 更已完全移除。正確做法是移除這行過時設定，維持使用 `caching_sha2_password`，並確保應用程式與圖形化工具使用相容的現代版本驅動程式與加密連線。

**題目 4**：用 DBeaver 透過本機 TCP/IP 連線 Docker 裡的 MySQL 8.4 時，跳出 `Public Key Retrieval is not allowed`。在不降低驗證外掛程式安全性的前提下，應該怎麼理解與處理這個提示？

**參考解答**

這是 `caching_sha2_password` 在非 SSL 連線且伺服器尚未快取憑證狀態時，驅動程式為了防止中間人攻擊而預設拒絕自動取得公鑰所致。正式環境應啟用 SSL/TLS；純本機 Docker 練習環境則可在 DBeaver 驅動程式屬性中將 `allowPublicKeyRetrieval` 設為 `true`。切勿在未加密的公網環境隨意開啟此選項，也不要退回使用 `mysql_native_password`。

**題目 5**：以下四個系統資料庫中，哪些是 MySQL 內建、不應該用來存放自己的練習表或隨意刪除的？`information_schema`、`mysql`、`performance_schema`、`sys`、`classicmodels`。

**參考解答**

`information_schema`、`mysql`、`performance_schema`、`sys` 四個都是 MySQL 內建系統資料庫，負責中繼資料、帳號權限與效能監控，絕不可隨意修改或刪除。只有 `classicmodels` 是外部匯入的練習範例資料庫，可安心查詢練習（或視需要刪除重建）。

---

## 5. 前後章導覽

| 上一章 | 返回總覽 | 下一章 |
| :--- | :--- | :--- |
| 無（本章為第 0 章） | [教材總覽](#/database/mysql/overview) | [第 1 章：SQL 查詢入門與資料操作](#/database/mysql/chapters/01-sql-basics-and-dml) |
