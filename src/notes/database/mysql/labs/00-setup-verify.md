[回總覽](#/database/mysql/overview) | [實作練習庫總覽](#/database/mysql/labs/overview) | 對應章節：[第 0 章：環境準備與起手式](#/database/mysql/chapters/00-environment-setup)

# `00-setup-verify.sql` — 第 0 章環境驗證與起手式 SQL

> [下載原始 `00-setup-verify.sql` 檔案](mysql/labs/00-setup-verify.sql)

```sql
-- =============================================================================
-- 檔案名稱：00-setup-verify.sql
-- 對應章節：第 0 章〈環境準備與起手式〉
-- 適用版本：MySQL 8.4 LTS / MySQL 9.7 LTS
-- 測試庫名：mysql_lab_ch00
-- 執行提醒：未註解區段已於 MySQL 8.4.13 與 9.7.4 實測（2026-12-26）；執行前請先啟動 MySQL 8.4 / 9.7。
-- 重跑設計：可重複整檔執行，無需手動清理舊表。
-- =============================================================================

-- 1. 建立獨立練習資料庫（明確指定 utf8mb4 與預設推薦定序 utf8mb4_0900_ai_ci）
CREATE DATABASE IF NOT EXISTS mysql_lab_ch00
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_0900_ai_ci;

USE mysql_lab_ch00;

-- 2. 檢視伺服器版本與核心預設設定
SELECT
    VERSION()                AS mysql_version,
    DATABASE()               AS current_db,
    CURRENT_USER()           AS current_login,
    @@character_set_server   AS charset_server,
    @@character_set_database AS charset_db,
    @@collation_database     AS collation_db,
    @@default_storage_engine AS default_engine,
    @@time_zone              AS server_time_zone;

-- 檢視目前 sql_mode（確認包含 ONLY_FULL_GROUP_BY 與 STRICT_TRANS_TABLES 等嚴格模式）
SELECT @@sql_mode AS current_sql_mode;

-- 檢視驗證外掛程式狀態（注意：default_authentication_plugin 在 8.4 / 9.7 已移除，切勿查詢該變數）
SELECT
    PLUGIN_NAME,
    PLUGIN_STATUS,
    PLUGIN_TYPE
FROM INFORMATION_SCHEMA.PLUGINS
WHERE PLUGIN_TYPE = 'AUTHENTICATION'
ORDER BY PLUGIN_NAME;

-- 3. 重建輕量驗證資料表（依外鍵反向順序刪除，確保可重複執行）
DROP TABLE IF EXISTS setup_check_notes;
DROP TABLE IF EXISTS setup_check_users;

CREATE TABLE setup_check_users (
    user_id    INT AUTO_INCREMENT PRIMARY KEY,
    username   VARCHAR(50)  NOT NULL UNIQUE,
    display_nm VARCHAR(100) NOT NULL,
    created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci;

CREATE TABLE setup_check_notes (
    note_id    INT AUTO_INCREMENT PRIMARY KEY,
    user_id    INT          NOT NULL,
    title      VARCHAR(100) NOT NULL,
    content    VARCHAR(255) NOT NULL,
    created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_setup_notes_user
        FOREIGN KEY (user_id) REFERENCES setup_check_users (user_id)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci;

-- 4. 寫入含繁體中文、英文與 4 位元組 Emoji 的測試資料（驗證 utf8mb4 正常運作）
INSERT INTO setup_check_users (username, display_nm) VALUES
    ('alice_tw', '林佳穎 Alice ☕'),
    ('bob_lab',  '陳冠宇 Bob 🚀'),
    ('carol_db', '王雅婷 Carol 🎉');

INSERT INTO setup_check_notes (user_id, title, content) VALUES
    (1, 'Docker 啟動完成',     '已使用 mysql:8.4 或 mysql:9.7 建立持久化資料卷。'),
    (1, '字元集檢查',          'Emoji 測試：☕🚀🎉 與繁體中文「資料表、欄位、交易」。'),
    (2, '圖形化工具連線成功',  '使用 caching_sha2_password 並透過 127.0.0.1 連線。'),
    (3, '罕見字測試',          '支援 4 位元組 Unicode 字元（如：𠮷野、𠀋）。');

-- 5. 驗證 utf8mb4 字元數與位元組數（Emoji 與罕見字皆占 4 bytes，但 CHAR_LENGTH 為 1）
SELECT
    note_id,
    title,
    CHAR_LENGTH(content) AS char_count,
    LENGTH(content)      AS byte_count
FROM setup_check_notes
ORDER BY note_id;

-- 6. 驗證主外鍵關聯查詢
SELECT
    u.username,
    u.display_nm,
    n.title,
    n.content
FROM setup_check_users AS u
INNER JOIN setup_check_notes AS n ON n.user_id = u.user_id
ORDER BY u.user_id, n.note_id;

-- 7. 檢視目前資料庫中的所有資料表
SHOW TABLES;

-- =============================================================================
-- 練習題區（請先自行於編輯器撰寫 SQL 作答；參考解答置於註解內）
-- =============================================================================

-- 練習 1：請查詢 setup_check_notes 中每位使用者各自有幾筆筆記。
-- 練習 2：請查詢目前 MySQL 伺服器是否啟用了 ONLY_FULL_GROUP_BY（提示：搭配 FIND_IN_SET）。
-- 練習 3：請檢視目前伺服器已存在的資料庫清單（留意哪些是系統內建資料庫）。

-- --- 參考解答 ---
-- 解答 1：
-- SELECT u.username, COUNT(n.note_id) AS note_count
-- FROM setup_check_users AS u
-- LEFT JOIN setup_check_notes AS n ON n.user_id = u.user_id
-- GROUP BY u.user_id, u.username
-- ORDER BY u.user_id;

-- 解答 2：
-- SELECT FIND_IN_SET('ONLY_FULL_GROUP_BY', @@sql_mode) AS position_in_sql_mode;
-- （回傳值 > 0 表示已啟用）

-- 解答 3：
-- SHOW DATABASES;
-- （information_schema、mysql、performance_schema、sys 為系統資料庫，請勿修改或刪除）

-- =============================================================================
-- 舊版已移除設定對照（僅供辨識舊文章，勿在新專案執行）
-- SHOW VARIABLES LIKE 'default_authentication_plugin';  -- MySQL 8.4 / 9.7 已移除
-- SHOW VARIABLES LIKE 'query_cache%';                   -- MySQL 8.0+ 已移除
-- =============================================================================

-- 清理指令（預設註解；若想移除本章練習庫再取消註解執行）
-- DROP DATABASE IF EXISTS mysql_lab_ch00;
```
