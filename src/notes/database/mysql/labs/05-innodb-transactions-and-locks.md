[回總覽](#/database/mysql/overview) | [實作練習庫總覽](#/database/mysql/labs/overview) | 對應章節：[第 5 章：InnoDB、交易與鎖](#/database/mysql/chapters/05-innodb-transactions-and-locks)

# `05-innodb-transactions-and-locks.sql` — 第 5 章：InnoDB 底層引擎、交易與鎖機制

> [下載原始 `05-innodb-transactions-and-locks.sql` 檔案](mysql/labs/05-innodb-transactions-and-locks.sql)

```sql
-- =====================================================================
-- 實作腳本：第 5 章 InnoDB 底層引擎、交易與鎖機制
-- 對應章節：docs/chapters/05-innodb-transactions-and-locks.md
-- 適用版本：MySQL 8.4 LTS / MySQL 9.7 LTS
-- 測試資料庫：mysql_lab_ch05
-- 執行提醒：未註解區段已於 MySQL 8.4.13 與 9.7.4 實測（2026-12-26）；執行前請先啟動 MySQL 8.4 / 9.7。
-- 安全特性：單機順序執行絕不會卡住或觸發死鎖中止，且可重複執行（可重跑）。
--           所有需要「雙工作階段（Session A / Session B）」的髒讀、MVCC、
--           Gap Lock、死鎖重現劇本與 SHOW ENGINE INNODB STATUS /
--           performance_schema.data_locks 排查步驟，皆已整理於下方註解區塊內。
-- =====================================================================

-- 1. 建立並切換至本章專屬測試資料庫（統一採用 utf8mb4 / utf8mb4_0900_ai_ci）
CREATE DATABASE IF NOT EXISTS mysql_lab_ch05
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_0900_ai_ci;

USE mysql_lab_ch05;

-- 2. 清理舊表（注意外鍵順序：先刪除子表 transfer_logs）
DROP TABLE IF EXISTS transfer_logs;
DROP TABLE IF EXISTS lock_demo;
DROP TABLE IF EXISTS inventory;
DROP TABLE IF EXISTS accounts;

-- 3. 建立資料表
-- 3.1 銀行帳戶表（搭配 CHECK 約束，MySQL 8.0.16+ 正式強制檢查）
CREATE TABLE accounts (
    id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    account_no VARCHAR(20)     NOT NULL,
    owner_name VARCHAR(60)     NOT NULL,
    balance    DECIMAL(12, 2)  NOT NULL,
    updated_at DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uk_accounts_no (account_no),
    CONSTRAINT chk_accounts_balance_nonneg CHECK (balance >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 3.2 商品庫存表
CREATE TABLE inventory (
    id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    sku          VARCHAR(32)     NOT NULL,
    product_name VARCHAR(100)    NOT NULL,
    stock        INT UNSIGNED    NOT NULL,
    unit_price   DECIMAL(10, 2)  NOT NULL,
    updated_at   DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uk_inventory_sku (sku)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 3.3 轉帳紀錄表
CREATE TABLE transfer_logs (
    id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    from_account_id BIGINT UNSIGNED NOT NULL,
    to_account_id   BIGINT UNSIGNED NOT NULL,
    amount          DECIMAL(12, 2)  NOT NULL,
    memo            VARCHAR(120)    NULL,
    created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    CONSTRAINT fk_transfer_from FOREIGN KEY (from_account_id) REFERENCES accounts (id),
    CONSTRAINT fk_transfer_to   FOREIGN KEY (to_account_id)   REFERENCES accounts (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 3.4 鎖機制專用練習表（主鍵特意留出間隙：1, 5, 10, 20, 30，方便觀察 Gap Lock）
CREATE TABLE lock_demo (
    id    INT         NOT NULL,
    code  INT         NOT NULL,
    label VARCHAR(40) NOT NULL,
    PRIMARY KEY (id),
    KEY idx_lock_demo_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 4. 寫入初始測試資料
INSERT INTO accounts (account_no, owner_name, balance) VALUES
    ('ACC-001', '陳小明', 10000.00),
    ('ACC-002', '林美華',  5000.00),
    ('ACC-003', '王大偉',  8000.00);

INSERT INTO inventory (sku, product_name, stock, unit_price) VALUES
    ('SKU-KEYBOARD', '機械式鍵盤', 20, 2490.00),
    ('SKU-MOUSE',    '無線滑鼠',   35,  890.00),
    ('SKU-MONITOR',  '27 吋螢幕',  10, 7990.00);

INSERT INTO lock_demo (id, code, label) VALUES
    (1,  10, 'row-1'),
    (5,  20, 'row-5'),
    (10, 20, 'row-10'),
    (20, 30, 'row-20'),
    (30, 50, 'row-30');

-- =====================================================================
-- 5. 檢視關鍵 InnoDB 與交易系統變數（唯讀、單機安全）
--    注意：請勿再使用已移除的 tx_isolation，也勿再設定已棄用的 innodb_log_file_size
-- =====================================================================
SHOW VARIABLES WHERE Variable_name IN (
    'transaction_isolation',
    'autocommit',
    'innodb_buffer_pool_size',
    'innodb_old_blocks_pct',
    'innodb_old_blocks_time',
    'innodb_change_buffering',
    'innodb_redo_log_capacity',
    'innodb_flush_method',
    'innodb_flush_log_at_trx_commit',
    'sync_binlog',
    'innodb_lock_wait_timeout',
    'innodb_deadlock_detect'
);

-- =====================================================================
-- 6. 單機安全交易演練（START TRANSACTION / COMMIT / ROLLBACK / SAVEPOINT）
-- =====================================================================

-- 6.1 正常轉帳交易並提交（ACC-001 轉 1,000 給 ACC-002）
SELECT '轉帳前' AS stage, account_no, owner_name, balance FROM accounts ORDER BY id;

START TRANSACTION;

UPDATE accounts
SET balance = balance - 1000.00
WHERE account_no = 'ACC-001' AND balance >= 1000.00;

UPDATE accounts
SET balance = balance + 1000.00
WHERE account_no = 'ACC-002';

INSERT INTO transfer_logs (from_account_id, to_account_id, amount, memo)
VALUES (1, 2, 1000.00, '單機安全 COMMIT 範例');

COMMIT;

SELECT 'COMMIT 後' AS stage, account_no, owner_name, balance FROM accounts ORDER BY id;

-- 6.2 整筆回復（ROLLBACK）範例：模擬中途發現問題而取消
START TRANSACTION;

UPDATE accounts
SET balance = balance - 3000.00
WHERE account_no = 'ACC-003' AND balance >= 3000.00;

-- 取消剛剛的異動，ACC-003 餘額應維持 8000.00
ROLLBACK;

SELECT 'ROLLBACK 後' AS stage, account_no, owner_name, balance FROM accounts ORDER BY id;

-- 6.3 儲存點（SAVEPOINT）部分回復範例
SELECT 'SAVEPOINT 前' AS stage, sku, product_name, stock FROM inventory ORDER BY id;

START TRANSACTION;

UPDATE inventory SET stock = stock - 1 WHERE sku = 'SKU-KEYBOARD';
SAVEPOINT sp_after_keyboard;

UPDATE inventory SET stock = stock - 5 WHERE sku = 'SKU-MOUSE';
-- 只回復滑鼠扣庫存，保留鍵盤扣庫存
ROLLBACK TO SAVEPOINT sp_after_keyboard;

RELEASE SAVEPOINT sp_after_keyboard;
COMMIT;

SELECT 'SAVEPOINT 後' AS stage, sku, product_name, stock FROM inventory ORDER BY id;

-- 查看轉帳紀錄
SELECT * FROM transfer_logs ORDER BY id;

/*
-- =====================================================================
-- 7. 雙工作階段（Session A / Session B）互動演練劇本
--    請另開兩個終端機／DBeaver 分頁同時連線至 mysql_lab_ch05，
--    依「步驟編號」輪流執行，切勿一次全選送出。
-- =====================================================================

-- ---------------------------------------------------------------------
-- 劇本 A：驗證 MVCC 快照讀（REPEATABLE READ vs READ COMMITTED）
-- ---------------------------------------------------------------------
-- [前提] 兩個工作階段先切到資料庫：
USE mysql_lab_ch05;
SET SESSION transaction_isolation = 'REPEATABLE-READ';

-- 步驟 1 (Session A)：開啟交易並做第 1 次快照讀（建立 Read View），記錄 ACC-001 餘額（9000.00）
START TRANSACTION;
SELECT account_no, balance FROM accounts WHERE account_no = 'ACC-001';

-- 步驟 2 (Session B)：修改 ACC-001 並立即提交
START TRANSACTION;
UPDATE accounts SET balance = balance - 500.00 WHERE account_no = 'ACC-001';
COMMIT;

-- 步驟 3 (Session A)：再次執行快照讀
--   預期結果（RR）：仍看到 9000.00（沿用第 1 次的 Read View）
SELECT account_no, balance FROM accounts WHERE account_no = 'ACC-001';
--   對照當前讀（讀取最新已提交版本並加鎖）：應看到 8500.00
SELECT account_no, balance FROM accounts WHERE account_no = 'ACC-001' FOR SHARE;
COMMIT;

-- [延伸] 若將步驟前的隔離級別改成 'READ-COMMITTED' 再跑一次步驟 1～3：
--   步驟 3 的一般快照讀就會立刻看到 8500.00（每次 SELECT 都重建 Read View）。

-- ---------------------------------------------------------------------
-- 劇本 B：觀察髒讀（Dirty Read，僅供原理驗證，實務禁止使用 READ UNCOMMITTED）
-- ---------------------------------------------------------------------
-- 步驟 1 (Session A)：
SET SESSION transaction_isolation = 'READ-UNCOMMITTED';
START TRANSACTION;
SELECT account_no, balance FROM accounts WHERE account_no = 'ACC-002';

-- 步驟 2 (Session B)：更新但不提交！
START TRANSACTION;
UPDATE accounts SET balance = balance + 9999.00 WHERE account_no = 'ACC-002';

-- 步驟 3 (Session A)：再次查詢，會讀到 Session B 尚未提交的 9999.00 增量（髒讀）
SELECT account_no, balance FROM accounts WHERE account_no = 'ACC-002';

-- 步驟 4 (Session B)：回復！Session A 剛才讀到的是根本不存在的資料
ROLLBACK;
-- 步驟 5 (Session A)：結束並切回預設隔離級別
COMMIT;
SET SESSION transaction_isolation = 'REPEATABLE-READ';

-- ---------------------------------------------------------------------
-- 劇本 C：驗證 Record Lock 與 Gap Lock（REPEATABLE READ）
--   目前 lock_demo 主鍵為：1, 5, 10, 20, 30
-- ---------------------------------------------------------------------
-- [測試 C-1：唯一索引命中 → 退化為 Record Lock]
-- 步驟 1 (Session A)：
START TRANSACTION;
SELECT * FROM lock_demo WHERE id = 10 FOR UPDATE;

-- 步驟 2 (Session B)：插入 id = 8（位於 5 與 10 之間）→ 預期不會被擋住
INSERT INTO lock_demo (id, code, label) VALUES (8, 25, 'gap-test-8');
DELETE FROM lock_demo WHERE id = 8;

-- 步驟 3 (Session A)：釋放鎖
COMMIT;

-- [測試 C-2：唯一索引未命中 → 退化為 Gap Lock，鎖住區間 (5, 10)]
-- 步驟 1 (Session A)：
START TRANSACTION;
SELECT * FROM lock_demo WHERE id = 7 FOR UPDATE;

-- 步驟 2 (Session B)：嘗試插入 id = 8 → 預期會進入鎖等待（卡住直到 Session A COMMIT 或逾時）
INSERT INTO lock_demo (id, code, label) VALUES (8, 25, 'gap-blocked-8');

-- 步驟 3 (Session A)：先在第三個管理連線執行下方排查 SQL 觀察 Gap Lock，再回 Session A 執行 COMMIT
COMMIT;

-- 步驟 4 (Session B)：Session A 提交後，步驟 2 的插入會成功；請刪除這筆資料，還原起始狀態供後續劇本使用
DELETE FROM lock_demo WHERE id = 8;

-- ---------------------------------------------------------------------
-- 劇本 D：經典交叉死鎖重現與排查
-- ---------------------------------------------------------------------
-- 步驟 1 (Session A)：持有 id = 1 的 X 鎖
START TRANSACTION;
UPDATE lock_demo SET label = 'A-step-1' WHERE id = 1;

-- 步驟 2 (Session B)：持有 id = 5 的 X 鎖
START TRANSACTION;
UPDATE lock_demo SET label = 'B-step-1' WHERE id = 5;

-- 步驟 3 (Session A)：等待 id = 5（此時 Session A 暫時卡住等待 B）
UPDATE lock_demo SET label = 'A-step-2' WHERE id = 5;

-- 步驟 4 (Session B)：再試圖更新 id = 1 → 形成循環等待！
--   預期結果：InnoDB 立即偵測死鎖，自動回復其中一方並回傳 Error 1213 (40001)
UPDATE lock_demo SET label = 'B-step-2' WHERE id = 1;

-- 步驟 5：分別將仍存活的交易 COMMIT，清理狀態
COMMIT;

-- ---------------------------------------------------------------------
-- 排查工具 SQL（於第三個管理員連線執行，需 SELECT / PROCESS 權限）
-- 提醒：取代已在 MySQL 8.0 移除的 INFORMATION_SCHEMA.INNODB_LOCKS / INNODB_LOCK_WAITS
-- ---------------------------------------------------------------------
-- 1. 檢視目前活躍交易
SELECT
    trx_id,
    trx_state,
    trx_started,
    trx_mysql_thread_id,
    trx_rows_locked,
    trx_rows_modified,
    trx_query
FROM information_schema.INNODB_TRX;

-- 2. 檢視目前所有 InnoDB 鎖狀態（留意 LOCK_MODE：X,REC_NOT_GAP / X,GAP / X）
SELECT
    ENGINE_TRANSACTION_ID,
    OBJECT_SCHEMA,
    OBJECT_NAME,
    INDEX_NAME,
    LOCK_TYPE,
    LOCK_MODE,
    LOCK_STATUS,
    LOCK_DATA
FROM performance_schema.data_locks
WHERE OBJECT_SCHEMA = 'mysql_lab_ch05';

-- 3. 檢視鎖等待關係（誰擋住誰）
SELECT
    w.REQUESTING_ENGINE_TRANSACTION_ID AS waiting_trx_id,
    w.BLOCKING_ENGINE_TRANSACTION_ID   AS blocking_trx_id,
    dl_wait.LOCK_MODE                  AS waiting_lock_mode,
    dl_wait.LOCK_DATA                  AS waiting_lock_data,
    dl_block.LOCK_MODE                 AS blocking_lock_mode,
    dl_block.LOCK_DATA                 AS blocking_lock_data
FROM performance_schema.data_lock_waits AS w
JOIN performance_schema.data_locks AS dl_wait
  ON w.REQUESTING_ENGINE_LOCK_ID = dl_wait.ENGINE_LOCK_ID
JOIN performance_schema.data_locks AS dl_block
  ON w.BLOCKING_ENGINE_LOCK_ID = dl_block.ENGINE_LOCK_ID;

-- 4. 檢視最近一次死鎖完整報告（尋找 LATEST DETECTED DEADLOCK 區段）
SHOW ENGINE INNODB STATUS;

-- [選用] 動態調整 Redo Log 容量範例（8.0.30+ / 8.4 / 9.7 支援免重啟調整）
-- SET GLOBAL innodb_redo_log_capacity = 268435456; -- 256 MB
*/

-- =====================================================================
-- 8. 課後練習題
-- =====================================================================
-- 練習 1：為什麼劇本 C-2 查詢 id = 7（不存在）後，別人插入 id = 8 會被擋住，
--         但劇本 C-1 查詢 id = 10（存在）後，別人插入 id = 8 卻不會被擋住？
-- 練習 2：請修改劇本 D 的更新順序，讓 Session A 與 Session B 都能順利完成且不會發生死鎖。
-- 練習 3：解釋若在測試帳號中先執行 UPDATE accounts SET balance = balance - 100 WHERE id = 1;
--         尚未 COMMIT 前執行 CREATE TABLE temp_note (id INT);，接著執行 ROLLBACK;，
--         ACC-001 餘額是否會恢復？原因為何？

/*
-- ---------------------------------------------------------------------
-- 參考解答
-- ---------------------------------------------------------------------
-- 練習 1：
--   在 REPEATABLE READ 下，唯一索引等值查詢若「命中」，Next-Key Lock 退化為 Record Lock（只鎖 id = 10）；
--   若「未命中」，為了避免幻讀，Next-Key Lock 退化為 Gap Lock，鎖住區間 (5, 10)，因此會擋住插入 id = 8。
--
-- 練習 2：
--   統一加鎖順序即可消除循環等待：Session A 與 Session B 都先 UPDATE id = 1，再 UPDATE id = 5。
--   先取得 id = 1 的那一方會順利走完，另一方短暫等待後也能完成，不會死鎖。
--
-- 練習 3：
--   不會恢復。CREATE TABLE 屬於 DDL，會觸發隱式提交（Implicit Commit），
--   前面的 UPDATE 已被強制提交，後續 ROLLBACK 無效。
*/

-- =====================================================================
-- 9. 清理練習環境（預設註解，避免誤刪；確認不再需要時才取消註解執行）
-- =====================================================================
-- DROP DATABASE IF EXISTS mysql_lab_ch05;
```
