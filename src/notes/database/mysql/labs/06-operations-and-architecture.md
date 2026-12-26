[回總覽](#/database/mysql/overview) | [實作練習庫總覽](#/database/mysql/labs/overview) | 對應章節：[第 6 章：維運管理與架構進階](#/database/mysql/chapters/06-operations-and-architecture)

# `06-operations-and-architecture.sql` — 第 6 章：維運管理、備份與架構進階

> [下載原始 `06-operations-and-architecture.sql` 檔案](mysql/labs/06-operations-and-architecture.sql)

```sql
-- ============================================================================
-- 第 6 章實作練習腳本：維運管理、備份與架構進階
-- 檔案：docs/labs/06-operations-and-architecture.sql
-- 對應章節：docs/chapters/06-operations-and-architecture.md
-- 適用版本：MySQL 8.4 LTS / MySQL 9.7 LTS
-- 測試資料庫：mysql_lab_ch06
--
-- 【誠實提醒】
-- 未註解區段已於 MySQL 8.4.13 與 9.7.4 實測（2026-12-26）；執行前請先啟動 MySQL 8.4 LTS 或 9.7 LTS。
--
-- 【單機安全執行設計】
-- 1. 所有「未註解」的 SQL 皆可在單一 MySQL 8.4 / 9.7 執行個體上順序執行且不需高風險變更。
-- 2. 會建立/刪除帳號權限、依賴特定權限（如 REPLICATION CLIENT / performance_schema）、
--    需多節點複寫環境、需外部 CLI（mysqldump / mysqlbinlog / Docker），
--    或可能造成鎖等待的 DDL 與雙工作階段演練，已全部置於下方註解區塊內。
-- 3. 範例一律採用 MySQL 8.4 / 9.7 LTS 新版語法；舊式已移除語法僅於註解對照說明。
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. 初始化資料庫（utf8mb4 / utf8mb4_0900_ai_ci）與重跑安全清理
-- ----------------------------------------------------------------------------
CREATE DATABASE IF NOT EXISTS mysql_lab_ch06
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_0900_ai_ci;

USE mysql_lab_ch06;

-- 重跑安全：先刪檢視表，再依外鍵相依順序由子表刪到父表
DROP VIEW IF EXISTS v_orders_public_summary;
DROP TABLE IF EXISTS order_items;
DROP TABLE IF EXISTS app_orders;
DROP TABLE IF EXISTS audit_events;

-- ----------------------------------------------------------------------------
-- 2. 建立範例資料表（InnoDB + 主鍵遞增 + DECIMAL 金額）
-- ----------------------------------------------------------------------------
CREATE TABLE app_orders (
  order_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_no VARCHAR(32) NOT NULL,
  customer_name VARCHAR(80) NOT NULL,
  customer_email VARCHAR(120) NOT NULL,
  order_status ENUM('pending', 'paid', 'shipped', 'cancelled') NOT NULL DEFAULT 'pending',
  total_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  internal_note VARCHAR(255) NULL DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (order_id),
  UNIQUE KEY uk_order_no (order_no),
  KEY idx_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE order_items (
  item_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_id BIGINT UNSIGNED NOT NULL,
  sku_code VARCHAR(40) NOT NULL,
  product_name VARCHAR(120) NOT NULL,
  quantity INT UNSIGNED NOT NULL,
  unit_price DECIMAL(10, 2) NOT NULL,
  PRIMARY KEY (item_id),
  KEY idx_order_id (order_id),
  CONSTRAINT fk_order_items_order
    FOREIGN KEY (order_id) REFERENCES app_orders (order_id)
    ON DELETE RESTRICT
    ON UPDATE CASCADE,
  CONSTRAINT chk_quantity_positive CHECK (quantity > 0),
  CONSTRAINT chk_unit_price_non_negative CHECK (unit_price >= 0.00)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE audit_events (
  event_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  actor_account VARCHAR(128) NOT NULL,
  event_action VARCHAR(64) NOT NULL,
  target_resource VARCHAR(128) NOT NULL,
  event_detail VARCHAR(255) NULL DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (event_id),
  KEY idx_actor_created (actor_account, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ----------------------------------------------------------------------------
-- 3. 寫入輕量測試資料（繁體中文 + 英文，方便備份還原與編碼驗證）
-- ----------------------------------------------------------------------------
INSERT INTO app_orders
  (order_no, customer_name, customer_email, order_status, total_amount, internal_note, created_at)
VALUES
  ('ORD-20261201-001', '陳怡君', 'yichun.chen@example.com', 'paid',      2480.00, 'VIP 優先出貨', '2026-12-01 09:15:00'),
  ('ORD-20261201-002', '林志豪', 'chihhao.lin@example.com', 'shipped',   1290.00, NULL,           '2026-12-01 10:42:00'),
  ('ORD-20261202-003', '王品妍', 'pinyen.wang@example.com', 'pending',   4500.00, '待匯款對帳',   '2026-12-02 14:20:00'),
  ('ORD-20261203-004', '張哲維', 'chewei.chang@example.com','paid',       890.00, NULL,           '2026-12-03 16:05:00'),
  ('ORD-20261204-005', '黃筱晴', 'hsiaoching@example.com',  'cancelled', 1650.00, '使用者申請取消','2026-12-04 11:30:00'),
  ('ORD-20261205-006', 'Alex Lin','alex.lin@example.com',   'shipped',   3200.00, '附電子發票',   '2026-12-05 18:10:00'),
  ('ORD-20261206-007', '許家瑋', 'chiawei.hsu@example.com', 'paid',      5990.00, '聖誕禮盒包裝', '2026-12-06 08:50:00'),
  ('ORD-20261207-008', 'Grace Wu','grace.wu@example.com',   'paid',      1500.00, NULL,           '2026-12-07 20:12:00');

INSERT INTO order_items (order_id, sku_code, product_name, quantity, unit_price)
VALUES
  (1, 'SKU-KB-01',  '機械式鍵盤 Mechanical Keyboard', 1, 2480.00),
  (2, 'SKU-MS-02',  '無線靜音滑鼠 Wireless Mouse',    1, 1290.00),
  (3, 'SKU-MN-03',  '螢幕掛燈 Monitor Light Bar',     2, 1800.00),
  (3, 'SKU-PD-04',  '皮革桌墊 Desk Mat',              1,  900.00),
  (4, 'SKU-CB-05',  'USB-C 快充線 Braided Cable',     2,  445.00),
  (5, 'SKU-HB-06',  '鋁合金擴充塢 USB-C Hub',         1, 1650.00),
  (6, 'SKU-HP-07',  '降噪耳機 Headset',               1, 3200.00),
  (7, 'SKU-ST-08',  '筆電升降支架 Laptop Stand',      1, 1490.00),
  (7, 'SKU-CH-09',  'GaN 充電器 100W Charger',        2, 2250.00),
  (8, 'SKU-BG-10',  '防潑水電腦包 Backpack',          1, 1500.00);

INSERT INTO audit_events (actor_account, event_action, target_resource, event_detail, created_at)
VALUES
  ('app_service@10.0.%',   'INSERT', 'mysql_lab_ch06.app_orders', '建立訂單 ORD-20261201-001', '2026-12-01 09:15:01'),
  ('app_service@10.0.%',   'UPDATE', 'mysql_lab_ch06.app_orders', '狀態變更 pending -> paid',  '2026-12-01 09:18:10'),
  ('report_viewer@%',      'SELECT', 'mysql_lab_ch06.v_orders_public_summary', '匯出日營收統計', '2026-12-02 08:00:00'),
  ('migration_bot@10.0.%', 'ALTER',  'mysql_lab_ch06.app_orders', '規劃新增促銷代碼欄位',      '2026-12-04 03:00:00'),
  ('backup_user@127.0.0.1','DUMP',   'mysql_lab_ch06',            '每日凌晨全量邏輯備份',      '2026-12-05 02:00:00');

-- ----------------------------------------------------------------------------
-- 4. 建立唯讀報表專用檢視表（最小權限示範：隱藏 customer_email 與 internal_note）
-- ----------------------------------------------------------------------------
CREATE VIEW v_orders_public_summary AS
SELECT
  o.order_no,
  o.order_status,
  o.total_amount,
  o.created_at,
  COUNT(i.item_id) AS item_line_count,
  COALESCE(SUM(i.quantity), 0) AS total_unit_count
FROM app_orders AS o
LEFT JOIN order_items AS i
  ON o.order_id = i.order_id
GROUP BY
  o.order_id,
  o.order_no,
  o.order_status,
  o.total_amount,
  o.created_at;

-- ----------------------------------------------------------------------------
-- 5. 單機安全查詢驗證（可作為備份還原前後的筆數與金額核對基準）
-- ----------------------------------------------------------------------------
SELECT 'app_orders' AS table_name, COUNT(*) AS row_count FROM app_orders
UNION ALL
SELECT 'order_items', COUNT(*) FROM order_items
UNION ALL
SELECT 'audit_events', COUNT(*) FROM audit_events;

SELECT
  order_no,
  order_status,
  total_amount,
  item_line_count,
  total_unit_count
FROM v_orders_public_summary
ORDER BY created_at;

-- 檢視目前版本、字元集與定序
SELECT
  VERSION() AS mysql_version,
  @@character_set_server AS charset_server,
  @@collation_server AS collation_server,
  CURRENT_USER() AS current_login_account,
  USER() AS client_reported_user;

-- 檢視 Binlog、GTID、鎖等待逾時與雙 1 持久化參數
-- 提醒：binlog_format 自 8.0.34 起已棄用，但在 8.4 / 9.7 仍可讀取（預設且建議為 ROW）
SELECT
  @@log_bin AS log_bin_enabled,
  @@binlog_format AS binlog_format_deprecated_var,
  @@gtid_mode AS gtid_mode,
  @@enforce_gtid_consistency AS enforce_gtid_consistency,
  @@lock_wait_timeout AS lock_wait_timeout_sec,
  @@innodb_flush_log_at_trx_commit AS flush_log_at_trx_commit,
  @@sync_binlog AS sync_binlog;

-- 檢視資料表與檢視表結構定義
SHOW CREATE TABLE app_orders;
SHOW CREATE VIEW v_orders_public_summary;

-- ============================================================================
-- 以下皆為「註解式互動演練區塊」，單檔匯入時不會自動執行，請依教學分段複製操作
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 演練 A：帳號權限、角色管理與最小權限原則（6.1）
-- 注意：需使用 root 或具備對應管理權限的帳號執行；
--       mysql_native_password 於 8.4 預設停用、9.7 已完全移除，請一律使用 caching_sha2_password。
-- ----------------------------------------------------------------------------
/*
-- 盤點現有帳號的驗證外掛程式（升級 9.7 LTS 前必做檢查）
SELECT user, host, plugin, account_locked
FROM mysql.user
ORDER BY user, host;

-- 建立角色與最小權限授權
CREATE ROLE IF NOT EXISTS 'role_lab06_rw', 'role_lab06_ro';
GRANT SELECT, INSERT, UPDATE, DELETE ON mysql_lab_ch06.* TO 'role_lab06_rw';
GRANT SELECT ON mysql_lab_ch06.v_orders_public_summary TO 'role_lab06_ro';

-- 建立專用帳號（請自行替換強密碼）
CREATE USER IF NOT EXISTS 'lab06_app'@'%'
  IDENTIFIED WITH caching_sha2_password BY 'ChangeMe_App_Pass!1';
CREATE USER IF NOT EXISTS 'lab06_report'@'%'
  IDENTIFIED WITH caching_sha2_password BY 'ChangeMe_Ro_Pass!2';

-- 指派角色並設為預設啟用（漏了 SET DEFAULT ROLE 將導致登入後無權限）
GRANT 'role_lab06_rw' TO 'lab06_app'@'%';
SET DEFAULT ROLE ALL TO 'lab06_app'@'%';

GRANT 'role_lab06_ro' TO 'lab06_report'@'%';
SET DEFAULT ROLE ALL TO 'lab06_report'@'%';

-- 檢視權限（包含展開角色後的實際有效權限）
SHOW GRANTS FOR 'lab06_app'@'%';
SHOW GRANTS FOR 'lab06_app'@'%' USING 'role_lab06_rw';
SHOW GRANTS FOR 'lab06_report'@'%' USING 'role_lab06_ro';

-- 測試收回權限
REVOKE DELETE ON mysql_lab_ch06.* FROM 'role_lab06_rw';
SHOW GRANTS FOR 'role_lab06_rw';

-- 演練結束後清理測試帳號與角色
DROP USER IF EXISTS 'lab06_app'@'%';
DROP USER IF EXISTS 'lab06_report'@'%';
DROP ROLE IF EXISTS 'role_lab06_rw', 'role_lab06_ro';
*/

-- ----------------------------------------------------------------------------
-- 演練 B：mysqldump 邏輯備份、還原演練與 mysqlbinlog PITR CLI 指令（6.2）
-- 注意：以下為「作業系統終端機 / Docker」指令，不可貼進 SQL 視窗執行！
-- ----------------------------------------------------------------------------
/*
-- [Linux / macOS Bash] 假設容器名稱為 mysql84，匯出含一致性快照與 Binlog 位置註解的備份
docker exec mysql84 mysqldump -u root -p'YOUR_ROOT_PASS' \
  --single-transaction \
  --routines --triggers --events \
  --source-data=2 \
  --set-gtid-purged=OFF \
  --default-character-set=utf8mb4 \
  --databases mysql_lab_ch06 \
  > backup_mysql_lab_ch06.sql

-- [MySQL 8.4+ 跨舊版匯入相容] 取代已棄用的 --master-data=2，並搭配 --output-as-version
docker exec mysql84 mysqldump -u root -p'YOUR_ROOT_PASS' \
  --single-transaction --routines --triggers \
  --output-as-version=BEFORE_8_0_23 \
  --default-character-set=utf8mb4 \
  --databases mysql_lab_ch06 \
  > backup_compat_legacy.sql

-- [Windows PowerShell] 避免使用 < 重導向；建議先 docker cp 複製進容器再執行還原
docker exec -i mysql84 sh -c "mysqldump -u root -p'YOUR_ROOT_PASS' --single-transaction --routines --triggers --source-data=2 --set-gtid-purged=OFF --default-character-set=utf8mb4 --databases mysql_lab_ch06 > /tmp/backup_ch06.sql"
docker cp mysql84:/tmp/backup_ch06.sql ./backup_ch06.sql

-- 還原演練至另一個隔離測試容器 mysql84-restore（切勿直接覆蓋正式環境！）
docker cp ./backup_ch06.sql mysql84-restore:/tmp/backup_ch06.sql
docker exec mysql84-restore sh -c "mysql -u root -p'YOUR_ROOT_PASS' --default-character-set=utf8mb4 < /tmp/backup_ch06.sql"

-- 檢查 PITR 所需的 Binlog 事件內容（ROW 格式解碼）
-- 注意：官方 Docker 映像檔不含 mysqlbinlog，請在本機安裝同版本的 MySQL 用戶端工具，再遠端讀取：
mysqlbinlog --no-defaults \
  --read-from-remote-server --host=127.0.0.1 --port=3306 --user=root --password \
  --base64-output=DECODE-ROWS -v \
  --start-datetime="2026-12-26 14:10:00" \
  --stop-datetime="2026-12-26 14:20:00" \
  binlog.000001

-- 若只想先看事件清單，不需額外工具，在 mysql 用戶端即可執行：
--   SHOW BINARY LOGS;
--   SHOW BINLOG EVENTS IN 'binlog.000001' LIMIT 20;
*/

-- ----------------------------------------------------------------------------
-- 演練 C：主從複寫（Replication）新版指令對照與檢查（6.3）
-- 注意：MySQL 8.4 / 9.7 已完全移除 CHANGE MASTER TO、SHOW SLAVE STATUS、
--       SHOW MASTER STATUS、START/STOP/RESET SLAVE、RESET MASTER、SHOW SLAVE HOSTS、
--       PURGE MASTER LOGS 等舊指令，以下一律示範新版語法。
-- ----------------------------------------------------------------------------
/*
-- [前置作業：在作業系統終端機建立一主一從環境，不可貼進 SQL 視窗]
-- GTID 自動定位需要兩端都開啟 gtid_mode，且 server_id 不可重複。
-- 8.4 預設 gtid_mode = OFF，未開啟就設定 SOURCE_AUTO_POSITION = 1 會發生 ERROR 1777。
docker network create mysql-lab-net
docker run -d --name mysql-primary --network mysql-lab-net -e MYSQL_ROOT_PASSWORD=YOUR_ROOT_PASS mysql:8.4 --server-id=1 --gtid-mode=ON --enforce-gtid-consistency=ON
docker run -d --name mysql-replica --network mysql-lab-net -e MYSQL_ROOT_PASSWORD=YOUR_ROOT_PASS mysql:8.4 --server-id=2 --gtid-mode=ON --enforce-gtid-consistency=ON
-- 分別進入兩個節點：
docker exec -it mysql-primary mysql -u root -p
docker exec -it mysql-replica mysql -u root -p

-- [單機若具 REPLICATION CLIENT 權限可直接試跑] 檢視主節點 Binlog 與 GTID
SHOW BINARY LOG STATUS\G

-- [雙容器一主一從環境 - 主節點 Primary]
SHOW REPLICAS;
-- 建立複寫專用帳號（最小權限僅給 REPLICATION SLAVE）
-- 主機範圍 '%' 僅供此隔離練習網路使用；正式環境請縮小為複本所在網段，例如 '10.0.%'
CREATE USER IF NOT EXISTS 'repl_user'@'%'
  IDENTIFIED WITH caching_sha2_password BY 'Strong_Repl_Pass!1';
GRANT REPLICATION SLAVE ON *.* TO 'repl_user'@'%';

-- [雙容器一主一從環境 - 複本節點 Replica]
CHANGE REPLICATION SOURCE TO
  SOURCE_HOST = 'mysql-primary',
  SOURCE_PORT = 3306,
  SOURCE_USER = 'repl_user',
  SOURCE_PASSWORD = 'Strong_Repl_Pass!1',
  SOURCE_AUTO_POSITION = 1,
  GET_SOURCE_PUBLIC_KEY = 1;

START REPLICA;
SHOW REPLICA STATUS\G

-- 檢查重點欄位：
--   Replica_IO_Running  = Yes
--   Replica_SQL_Running = Yes
--   Seconds_Behind_Source
--   Executed_Gtid_Set
--   Last_Error

-- 停用與重置複本（僅限實驗環境）
-- STOP REPLICA;
-- RESET REPLICA;
-- 練習結束後可移除兩個練習容器（資料會一併刪除）：docker rm -f -v mysql-primary mysql-replica

-- 安全清理過期 Binlog（確認所有複本皆已套用完畢後才可執行）
-- PURGE BINARY LOGS BEFORE '2026-12-19 00:00:00';

-- 極度危險警告：RESET BINARY LOGS AND GTIDS 會清空全部 Binlog 與 GTID，切勿用於線上主節點！
*/

-- ----------------------------------------------------------------------------
-- 演練 D：Online DDL、ALGORITHM=INSTANT 防呆與雙工作階段 MDL 鎖等待重現（6.4）
-- 提醒：MySQL 9.7.4 對 ALGORITHM=INSTANT 的大型預設值仍維持嚴格檢查。
-- ----------------------------------------------------------------------------
/*
-- [單工作階段示範] 先縮短鎖等待逾時時間，並明確指定演算法避免靜默退化為鎖表 COPY
SET SESSION lock_wait_timeout = 5;

ALTER TABLE mysql_lab_ch06.app_orders
  ADD COLUMN promo_code VARCHAR(32) NULL DEFAULT NULL,
  ALGORITHM=INSTANT;

ALTER TABLE mysql_lab_ch06.app_orders
  ADD INDEX idx_status_created (order_status, created_at),
  ALGORITHM=INPLACE, LOCK=NONE;

-- [防呆示範] 故意改欄位型態卻強制指定 INSTANT -> 預期立即回報 ERROR 1845，不會靜默鎖表！
-- ALTER TABLE mysql_lab_ch06.app_orders
--   MODIFY COLUMN customer_name VARCHAR(200) NOT NULL,
--   ALGORITHM=INSTANT;

-- [雙工作階段 MDL 鎖等待演練]
-- Session A（模擬未結束的長交易）：
--   USE mysql_lab_ch06;
--   START TRANSACTION;
--   SELECT * FROM app_orders LIMIT 1;
--   -- 刻意不執行 COMMIT / ROLLBACK！
--
-- Session B（嘗試執行 DDL）：
--   USE mysql_lab_ch06;
--   SET SESSION lock_wait_timeout = 5;
--   ALTER TABLE app_orders ADD COLUMN demo_flag TINYINT NOT NULL DEFAULT 0, ALGORITHM=INSTANT;
--   -- 若不設 lock_wait_timeout，這裡會卡在 Waiting for table metadata lock，並擋住後面所有新查詢！
--   -- 有設 lock_wait_timeout = 5，5 秒後會回報 ERROR 1205 Lock wait timeout exceeded 並撤退。
--
-- Session C（排查鎖等待來源，需具備 performance_schema 查詢權限）：
--   SELECT
--     OBJECT_SCHEMA, OBJECT_NAME, LOCK_TYPE, LOCK_STATUS, OWNER_THREAD_ID
--   FROM performance_schema.metadata_locks
--   WHERE OBJECT_SCHEMA = 'mysql_lab_ch06';
--   -- 確認完畢後，請回到 Session A 執行 ROLLBACK; 或 COMMIT; 釋放鎖。

-- 若需還原演練 D 新增的欄位與索引：
-- ALTER TABLE mysql_lab_ch06.app_orders DROP INDEX idx_status_created, ALGORITHM=INPLACE, LOCK=NONE;
-- ALTER TABLE mysql_lab_ch06.app_orders DROP COLUMN promo_code, ALGORITHM=INSTANT;
*/

-- ----------------------------------------------------------------------------
-- 演練 E：自我練習題與參考解答
-- ----------------------------------------------------------------------------
/*
-- 題目 1：設計一個「只能查詢 v_orders_public_summary，且不得讀取 customer_email 與 internal_note」
--         的帳號與角色（使用 caching_sha2_password）。
--
-- 題目 2：寫出一條檢查當前所有複本連線狀態的 SQL（限 MySQL 8.4 / 9.7 LTS），
--         並說明你最先要盯緊哪三個欄位。
--
-- 題目 3：你準備在 app_orders 新增一個允許 NULL 的欄位 shipping_carrier VARCHAR(40)，
--         如何確保它不會靜默退化為鎖表且不會無限期等待 MDL？
--
-- 參考解答：
-- 1.
--   CREATE ROLE IF NOT EXISTS 'role_public_reader';
--   GRANT SELECT ON mysql_lab_ch06.v_orders_public_summary TO 'role_public_reader';
--   CREATE USER IF NOT EXISTS 'bi_ro'@'10.0.%'
--     IDENTIFIED WITH caching_sha2_password BY 'Strong_BI_Pass!1';
--   GRANT 'role_public_reader' TO 'bi_ro'@'10.0.%';
--   SET DEFAULT ROLE ALL TO 'bi_ro'@'10.0.%';
--
-- 2.
--   SHOW REPLICA STATUS\G
--   最先看三個欄位：Replica_IO_Running（Yes）、Replica_SQL_Running（Yes）、
--   Seconds_Behind_Source（是否持續飆高）。
--   若有異常，再看 Last_IO_Error / Last_SQL_Error 與 Executed_Gtid_Set 找原因。
--
-- 3.
--   SET SESSION lock_wait_timeout = 5;
--   ALTER TABLE mysql_lab_ch06.app_orders
--     ADD COLUMN shipping_carrier VARCHAR(40) NULL DEFAULT NULL,
--     ALGORITHM=INSTANT;
*/

-- ----------------------------------------------------------------------------
-- 6. 清理資料庫（預設註解，避免誤刪；確認練習結束後再自行取消註解執行）
-- ----------------------------------------------------------------------------
-- DROP DATABASE IF EXISTS mysql_lab_ch06;
```
