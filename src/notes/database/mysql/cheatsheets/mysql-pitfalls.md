# MySQL 版本演進避坑與常見踩雷速查表

> **適用版本**：MySQL 8.4 LTS / MySQL 9.7 LTS（回溯比較 MySQL 5.7 → 8.0 → 8.4 LTS → 9.7 LTS）  
> **實測狀態**：8.4／9.7 的預設值、移除指令與錯誤碼已於 2026-12-26 以官方映像檔 `mysql:8.4`（8.4.13）與 `mysql:9.7`（9.7.4）抽測；標註「`示意輸出（尚未經本機 MySQL 實測）`」者僅供理解格式。舊寫法僅供辨識舊文章，勿在新專案中使用。

## 快速導覽

| 類別 | 對應連結 |
| --- | --- |
| 學習總覽 | [總覽 README](#/database/mysql/overview) |
| 對應章節 | [第 0 章](#/database/mysql/chapters/00-environment-setup)｜[第 1 章](#/database/mysql/chapters/01-sql-basics-and-dml)｜[第 2 章](#/database/mysql/chapters/02-schema-design-and-types)｜[第 3 章](#/database/mysql/chapters/03-advanced-sql-and-objects)｜[第 4 章](#/database/mysql/chapters/04-indexing-and-performance)｜[第 5 章](#/database/mysql/chapters/05-innodb-transactions-and-locks)｜[第 6 章](#/database/mysql/chapters/06-operations-and-architecture) |
| 對應實作 | [Labs 索引](#/database/mysql/labs/overview) |
| 同層速查手冊 | [SQL 語法速查](#/database/mysql/cheatsheets/sql-syntax)｜[索引與 EXPLAIN 速查](#/database/mysql/cheatsheets/explain-and-indexing) |

---

## 1. MySQL 5.7 → 8.0 → 8.4 LTS → 9.7 LTS 移除與棄用總表

| 項目／語法／參數 | 5.7 | 8.0 | 8.4 LTS | 9.7 LTS | 建議替代方案與行動 |
| --- | --- | --- | --- | --- | --- |
| Query Cache（`query_cache_*`、`SQL_CACHE`） | 可用 | **移除** | 無 | 無 | 改由應用層快取（如 Redis）搭配 InnoDB Buffer Pool 與 SQL 調校 |
| `default_authentication_plugin` 參數 | 可用 | 棄用 | **移除** | 無 | 改用預設 `caching_sha2_password`；8.4 若須相容僅能設 `--mysql-native-password=ON` |
| `mysql_native_password` 驗證外掛 | 預設 | 8.0.34 棄用 | **預設停用** | **完全移除** | 升級 9.7 前務必確認所有帳號已遷移至 `caching_sha2_password` |
| `CHANGE MASTER TO` | 可用 | 棄用 | **移除** | 無 | 改用 `CHANGE REPLICATION SOURCE TO` |
| `SHOW SLAVE STATUS` / `START SLAVE` / `STOP SLAVE` / `RESET SLAVE` | 可用 | 棄用 | **移除** | 無 | 改用 `SHOW REPLICA STATUS` / `START REPLICA` / `STOP REPLICA` / `RESET REPLICA` |
| `SHOW MASTER STATUS` / `SHOW MASTER LOGS` | 可用 | 棄用 | **移除** | 無 | 改用 `SHOW BINARY LOG STATUS` / `SHOW BINARY LOGS` |
| `RESET MASTER` | 可用 | 棄用 | **移除** | 無 | 改用 `RESET BINARY LOGS AND GTIDS` |
| `mysqldump --master-data` | 可用 | 8.0.26 棄用 | 棄用（警示） | 棄用／汰換 | 統一改用 `--source-data` |
| `innodb_log_file_size` / `innodb_log_files_in_group` | 可用 | 8.0.30 棄用 | 棄用（警示） | **移除** | 改用單一動態參數 `innodb_redo_log_capacity` |
| `innodb_flush_method`（Linux/Unix 預設值） | `NULL`（fsync） | `fsync` | **`O_DIRECT`** | `O_DIRECT` | 避免作業系統 Page Cache 與 Buffer Pool 雙重快取（Double Buffering） |
| `innodb_change_buffering` 預設值 | `all` | `all` | **`none`** | `all` | 依版本確認，勿假設 Change Buffer 一定有作用 |
| `innodb_adaptive_hash_index` 預設值 | `ON` | `ON` | **`OFF`** | `OFF` | 先以實際負載測試，再決定是否開啟 |
| `gtid_mode` / `enforce_gtid_consistency` 預設值 | `OFF` | `OFF` | `OFF` | **`ON`** | 8.4 使用 `SOURCE_AUTO_POSITION=1` 前須先手動開啟 |
| `mysql` 用戶端 `--commands` 選項（`SOURCE`、`\G` 等用戶端指令） | 無此選項 | 預設開啟 | 預設開啟 | **預設關閉** | 互動輸入不受影響；以 `-e` 或管線執行時須加 `--commands` |
| `EXPLAIN` 預設格式（`explain_format`） | 傳統表格 | 傳統表格 | 傳統表格 | **`TREE`** | 需要表格時用 `EXPLAIN FORMAT=TRADITIONAL` 或設定 `explain_format` |
| `explain_json_format_version` 預設值 | 無 | 無（8.3 新增） | `1` | **`2`** | 解析 `EXPLAIN FORMAT=JSON` 的工具須留意欄位結構改變 |
| `VALUES(col)`（於 `ON DUPLICATE KEY UPDATE`） | 可用 | 8.0.20 棄用 | 棄用（警示） | 棄用／汰換 | 改用 Row Alias：`VALUES (...) AS new ON DUPLICATE KEY UPDATE col = new.col` |
| 整數顯示寬度 `INT(11)` 與 `ZEROFILL` | 可用 | 8.0.17 棄用 | 棄用（警示） | 棄用／汰換 | 直接寫 `INT`／`BIGINT UNSIGNED`，補零顯示交給應用層 |
| `FLOAT(M,D)` / `DOUBLE(M,D)` 精度語法 | 可用 | 8.0.17 棄用 | 棄用（警示） | 棄用／汰換 | 精確小數與金額改 `DECIMAL(M,D)`；近似值直接用 `FLOAT`/`DOUBLE` |
| `SQL_CALC_FOUND_ROWS` 與 `FOUND_ROWS()` | 可用 | 8.0.17 棄用 | 棄用（警示） | 棄用／汰換 | 改用獨立 `COUNT(*)` 查詢或游標分頁 |
| `GROUP BY col ASC/DESC` 隱式排序 | 可用 | **移除** | 無 | 無 | 明確加上 `ORDER BY col ASC/DESC` |
| `utf8`（`utf8mb3`，最多 3 bytes） | 預設 `latin1` | 棄用（預設 `utf8mb4`） | 棄用（警示） | 棄用／汰換 | 全面改用 `utf8mb4` 與 `utf8mb4_0900_ai_ci` |
| `INFORMATION_SCHEMA.INNODB_LOCKS` / `INNODB_LOCK_WAITS` | 可用 | **移除** | 無 | 無 | 改查 `performance_schema.data_locks` 與 `data_lock_waits` |
| `sql_mode` 預設嚴格模式（含 `ONLY_FULL_GROUP_BY`） | 預設開啟 | 預設開啟 | 預設開啟 | 預設開啟 | 勿隨意關閉；撰寫標準 `GROUP BY` 與合法資料值 |
| `ALGORITHM=INSTANT` 列版本（Row Version）上限 | 無此機制 | 64（8.0.29+） | **64** | **255**（9.1+） | 達上限會回傳 `ERROR 4092`，須透過 `INPLACE`/`COPY` 重建資料表歸零 |
| Hypergraph Optimizer（超圖最佳化器） | 無 | 僅除錯版 | 僅除錯版（正式版回傳 `ERROR 3999`） | **社群版 GA**（預設 `off`） | 啟用後不支援傳統 `EXPLAIN`，改用 `FORMAT=TREE`/`JSON` |

---

## 2. 舊寫法 vs 建議新寫法快速替換

> 以下註解中的舊寫法**僅供辨識舊文章與既有腳本**，請勿在新專案中使用。

### Upsert 寫法（Row Alias）

```sql
-- ❌ 舊寫法（已棄用）：ON DUPLICATE KEY UPDATE 中使用 VALUES(col)
-- INSERT INTO items (sku, qty) VALUES ('A1', 5)
-- ON DUPLICATE KEY UPDATE qty = qty + VALUES(qty);

-- ✅ 新寫法（MySQL 8.0.19+ / 8.4 / 9.7）
INSERT INTO items (sku, qty)
VALUES ('A1', 5) AS new
ON DUPLICATE KEY UPDATE qty = items.qty + new.qty;
```

### 主從複寫（Replication）與備份指令

| 用途 | ❌ 舊寫法（8.4 已移除／棄用） | ✅ 新寫法（8.4 / 9.7） |
| --- | --- | --- |
| 設定複寫來源 | `CHANGE MASTER TO ...;` | `CHANGE REPLICATION SOURCE TO ...;` |
| 啟動／停止複寫 | `START SLAVE;` / `STOP SLAVE;` | `START REPLICA;` / `STOP REPLICA;` |
| 重置複寫 | `RESET SLAVE ALL;` | `RESET REPLICA ALL;` |
| 查複本狀態 | `SHOW SLAVE STATUS\G` | `SHOW REPLICA STATUS\G` |
| 查主節點 Binlog 座標 | `SHOW MASTER STATUS;` | `SHOW BINARY LOG STATUS;` |
| 列出 Binlog 檔案 | `SHOW MASTER LOGS;` | `SHOW BINARY LOGS;` |
| 重置 Binlog 與 GTID | `RESET MASTER;` | `RESET BINARY LOGS AND GTIDS;` |
| `mysqldump` 記錄座標 | `mysqldump --master-data=2 ...` | `mysqldump --source-data=2 ...` |

### 鎖等待排查查詢

```sql
-- ❌ 舊寫法（8.0 起已移除）
-- SELECT * FROM INFORMATION_SCHEMA.INNODB_LOCKS;
-- SELECT * FROM INFORMATION_SCHEMA.INNODB_LOCK_WAITS;

-- ✅ 新寫法（MySQL 8.0 / 8.4 / 9.7）
SELECT ENGINE_TRANSACTION_ID, OBJECT_SCHEMA, OBJECT_NAME,
       LOCK_TYPE, LOCK_MODE, LOCK_STATUS, LOCK_DATA
FROM performance_schema.data_locks;

SELECT * FROM performance_schema.data_lock_waits;
```

### 參數設定替換（`my.cnf`）

```ini
# ❌ 舊設定（8.4 移除／棄用）
# query_cache_type = 1
# default_authentication_plugin = mysql_native_password
# innodb_log_file_size = 512M
# innodb_log_files_in_group = 2

# ✅ 建議設定（8.4 / 9.7）
[mysqld]
character-set-server = utf8mb4
collation-server = utf8mb4_0900_ai_ci
innodb_redo_log_capacity = 1G
# innodb_flush_method 在 Linux 8.4+ 已預設為 O_DIRECT
```

---

## 3. 實務高頻踩雷對照表

| 踩雷主題 | ❌ 錯誤寫法／常見誤操作 | ✅ 正確寫法／處置原則 | 踩雷原因與後果 |
| --- | --- | --- | --- |
| `NULL` 等值比較 | `WHERE memo = NULL`、`WHERE memo != 'ok'` | `WHERE memo IS NULL`、`WHERE NOT (memo <=> 'ok')` | SQL 三值邏輯中與 `NULL` 比較恆為 `UNKNOWN`，不會被選中 |
| `NOT IN` 遇 `NULL` | `WHERE id NOT IN (SELECT user_id FROM bans)` | 改用 `NOT EXISTS` 或 `LEFT JOIN ... WHERE r.id IS NULL`（或排除 `WHERE user_id IS NOT NULL`） | 子查詢只要含 **1 筆** `NULL`，整條 `NOT IN` 條件恆不成立，**靜默回傳 0 筆** |
| 浮點數算錢 | `price FLOAT`、`amount DOUBLE` | `DECIMAL(12, 2)` 或整數最小單位（如分／元） | IEEE 754 無法精確表示 `0.1`、`0.2`，加總與對帳會產生尾數誤差 |
| `DATETIME` vs `TIMESTAMP` | 無腦用 `TIMESTAMP` 存生日或長合約到期日 | 需跨時區自動轉換且在 1970～2038 內才用 `TIMESTAMP`；其餘優先 `DATETIME`（統一存 UTC） | `TIMESTAMP` 有 **2038 年上限**，且會隨連線 `time_zone` 自動換算 |
| 忘記 `WHERE` 異動 | 直接執行 `UPDATE users SET active = 0;` | 先 `SELECT` 確認＋`START TRANSACTION`＋核對影響列數；互動環境開 `sql_safe_updates = 1` | 瞬間改壞或刪光整張表，若無備份與 Binlog 極難挽回 |
| `ONLY_FULL_GROUP_BY` | 遇 `ERROR 1055` 直接把 `sql_mode` 清空 | 把非聚合欄位補進 `GROUP BY`，或改用聚合函式／明確使用 `ANY_VALUE(col)` | 關閉嚴格模式會導致結果隨機取第一筆且違反 SQL 標準 |
| `utf8` 假字元集 | 建表寫 `CHARSET=utf8`（實為 `utf8mb3`） | 統一指定 `CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci` | 4-byte 字元（Emoji、部分生僻字）寫入失敗或截斷 |
| `LENGTH` vs `CHAR_LENGTH` | 用 `LENGTH(name) <= 10` 限制中文字數 | 用 `CHAR_LENGTH(name) <= 10` | `utf8mb4` 下一個中文字佔 3 bytes、`LENGTH('台北') = 6` 而非 `2` |
| 交易內夾帶 DDL | `START TRANSACTION; DELETE ...; ALTER TABLE ...; ROLLBACK;` | DDL 與 DML 必須分開部署，不可期待 `ROLLBACK` 還原 | MySQL DDL 會觸發**隱式提交（Implicit Commit）**，前面 DML 已被永久提交 |
| 長交易與 MDL 雪崩 | 在交易內呼叫外部 API／等使用者輸入，同時線上跑 `ALTER TABLE` | 交易只包純 DB 操作；`ALTER TABLE` 加 `SET SESSION lock_wait_timeout = 5;`；查 `innodb_trx` 與 `metadata_locks` | DDL 等待 Metadata Lock（MDL）會連帶堵死後續所有查詢，造成連線池耗盡 |
| 死鎖（Deadlock） | 兩交易分別先鎖 A 再鎖 B，另一邊先鎖 B 再鎖 A | 統一資料列存取順序、縮短交易、應用層對死鎖（`ERROR 1213`）實作有限次重試 | 雙邊互等，InnoDB 會回復成本較低的一方；可用 `SHOW ENGINE INNODB STATUS\G` 排查 |
| Online DDL `INSTANT` 誤判 | 以為所有 `ALTER TABLE` 都能秒改而不指定 `ALGORITHM` | 明確加上 `ALGORITHM=INSTANT`，且**不要**再加 `LOCK=NONE`（兩者併用會發生 `ERROR 1221`；不行就直接發生錯誤，避免靜默退化為鎖表 `COPY`）；留意列版本上限 64（8.4）/ 255（9.7） | 改變欄位型態、新增主鍵、調整順序或列版本滿額皆無法 `INSTANT` |
| `root` 日常連線 | 應用程式直連 `root@'%'` | 建立專屬帳號（如 `'app_rw'@'10.0.%'`），僅授予必要資料庫的 DML 權限（最小權限原則） | 憑證外洩即全庫失守，且容易誤刪系統表或他庫資料 |
| `Public Key Retrieval is not allowed` | JDBC/CLI 連線新裝 MySQL 8.4/9.7 被擋就亂改回舊認證 | **正解**：啟用 TLS/SSL 加密連線；僅限本機無 TLS 開發環境才暫用用戶端參數 `allowPublicKeyRetrieval=true` | `caching_sha2_password` 在非加密連線下需要 RSA 公鑰交換，用戶端預設拒絕自動抓取以防中間人攻擊 |

> 示意錯誤訊息（`示意輸出（尚未經本機 MySQL 實測）`）：  
> - `ERROR 1055 (42000): Expression #2 of SELECT list is not in GROUP BY clause...`  
> - `ERROR 4092 (HY000): Maximum row versions reached for table ...`  
> - `ERROR 1213 (40001): Deadlock found when trying to get lock; try restarting transaction`  
> - `Public Key Retrieval is not allowed`（常見於用戶端驅動預設安全限制）

---

## 4. 升級至 MySQL 8.4 / 9.7 LTS 前快速檢核清單

- [ ] **驗證外掛檢查**：執行 `SELECT user, host, plugin FROM mysql.user;` 確認無帳號仍使用 `mysql_native_password`（9.7 已完全移除）。
- [ ] **複寫與維運腳本盤點**：全域搜尋 `MASTER`、`SLAVE`、`--master-data`、`RESET MASTER` 並全數替換為新語法。
- [ ] **設定檔 `my.cnf` 清理**：移除 `query_cache_*`、`default_authentication_plugin`、`innodb_log_file_size`（改 `innodb_redo_log_capacity`），並確認 Linux 下 `O_DIRECT` 與檔案系統／硬體相容。
- [ ] **應用程式 SQL 掃描**：檢查 `VALUES(col)`（改 Row Alias）、`GROUP BY ... DESC`、`SQL_CALC_FOUND_ROWS`、`FLOAT(M,D)`、`INT(11) ZEROFILL`、`INFORMATION_SCHEMA.INNODB_LOCKS`。
- [ ] **字元集與定序檢查**：確認無遺留 `utf8mb3`/`latin1` 混合關聯欄位，統一規劃遷移至 `utf8mb4_0900_ai_ci`。
- [ ] **備份與回復演練**：升級前完整備份，並在獨立測試環境演練還原與應用回歸測試。

---

## 5. 延伸閱讀與外部參考

- [MySQL 官方 Reference Manual](https://dev.mysql.com/doc/) — MySQL 8.4 LTS / 9.7 LTS 官方 Release Notes、What Is New 與升級指南
