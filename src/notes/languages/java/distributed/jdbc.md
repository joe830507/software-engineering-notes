# JDBC：連線池、交易與批次

> Spring 的交易管理見 [JDBC 與交易管理](#/frameworks/spring/jdbc-transaction)。文中的「書」指《Java SE 14 技術手冊》。

## 實戰底線

- **永遠使用 `PreparedStatement` 參數化查詢**（防 SQL Injection 並利於執行計畫快取），杜絕字串拼接 SQL。
- 透過 **`DataSource` 連線池（如 HikariCP）** 管理連線；批次寫入大量資料用 `addBatch()` + `executeBatch()` 並搭配分批提交交易（`conn.setAutoCommit(false)` → `commit()` / `rollback()`）。
- 熟悉四大交易隔離等級：`READ UNCOMMITTED` → `READ COMMITTED`（PostgreSQL/Oracle 預設）→ **`REPEATABLE READ`（MySQL InnoDB 預設，靠 MVCC + Next-Key Lock 防止多數幻讀）** → `SERIALIZABLE`。

## 可執行範例

範例使用 H2 記憶體資料庫與 HikariCP，已實測。換成 MySQL 只要更改 JDBC URL 與驅動。

### 1. 建立連線池

```java
static HikariDataSource newDataSource() {
    var config = new HikariConfig();
    config.setJdbcUrl("jdbc:h2:mem:shop;DB_CLOSE_DELAY=-1"); // MySQL：jdbc:mysql://host:3306/shop?rewriteBatchedStatements=true
    config.setUsername("sa");
    config.setPassword("");                                  // 正式環境從環境變數或 Secret 取得
    config.setMaximumPoolSize(10);                           // 連線數不是越大越好，依壓測調整
    config.setConnectionTimeout(3_000);                      // 借不到連線最多等 3 秒就失敗
    return new HikariDataSource(config);
}
```

書中介紹的 `Class.forName("...Driver")` 已不需要：JDBC 4 起，驅動 JAR 內的 `META-INF/services/java.sql.Driver` 會讓 `ServiceLoader` 自動載入。

### 2. DAO：參數化查詢與條件更新

`Account` 是 `record Account(long id, String owner, BigDecimal balance)`：

```java
static final class AccountDao {
    long insert(Connection conn, String owner, BigDecimal balance) throws SQLException {
        var sql = "INSERT INTO account(owner, balance) VALUES (?, ?)";
        try (var ps = conn.prepareStatement(sql, Statement.RETURN_GENERATED_KEYS)) {
            ps.setString(1, owner);                          // 索引從 1 開始
            ps.setBigDecimal(2, balance);
            ps.executeUpdate();
            try (var keys = ps.getGeneratedKeys()) {
                keys.next();
                return keys.getLong(1);
            }
        }
    }

    Optional<Account> findById(Connection conn, long id) throws SQLException {
        try (var ps = conn.prepareStatement("SELECT id, owner, balance FROM account WHERE id = ?")) {
            ps.setLong(1, id);
            try (var rs = ps.executeQuery()) {
                return rs.next()
                        ? Optional.of(new Account(rs.getLong("id"), rs.getString("owner"), rs.getBigDecimal("balance")))
                        : Optional.empty();
            }
        }
    }

    boolean withdraw(Connection conn, long id, BigDecimal amount) throws SQLException {
        // 條件更新：把「餘額足夠」寫進 WHERE，由資料庫保證原子性，不必先查再改
        var sql = "UPDATE account SET balance = balance - ? WHERE id = ? AND balance >= ?";
        try (var ps = conn.prepareStatement(sql)) {
            ps.setBigDecimal(1, amount); ps.setLong(2, id); ps.setBigDecimal(3, amount);
            return ps.executeUpdate() == 1;
        }
    }

    void deposit(Connection conn, long id, BigDecimal amount) throws SQLException {
        try (var ps = conn.prepareStatement("UPDATE account SET balance = balance + ? WHERE id = ?")) {
            ps.setBigDecimal(1, amount); ps.setLong(2, id);
            if (ps.executeUpdate() != 1) throw new SQLException("帳戶不存在：" + id);
        }
    }
}
```

DAO 方法接收 `Connection` 而不是自己取得，這樣多個操作才能共用同一個交易。

**為什麼一定要參數化**：對只有 2 筆資料的表，以 `x' OR '1'='1` 當使用者名稱實測。字串拼接的 SQL 查到 **2 筆**（條件永遠成立），`PreparedStatement` 查到 **0 筆**。注意 `?` 只能代表**值**，不能代表表名、欄名或 `ASC/DESC`。動態排序欄位要用白名單比對。

### 3. 交易樣板

```java
@FunctionalInterface
interface SqlWork<R> { R run(Connection conn) throws SQLException; }

/** Execute Around：取得連線、開交易、提交或回滾、歸還連線，全部集中在這裡。 */
static <R> R inTransaction(DataSource ds, SqlWork<R> work) throws SQLException {
    try (var conn = ds.getConnection()) {                    // close() 只是把連線還給連線池
        conn.setAutoCommit(false);
        try {
            R result = work.run(conn);
            conn.commit();
            return result;
        } catch (SQLException | RuntimeException | Error e) {
            try { conn.rollback(); } catch (SQLException suppressed) { e.addSuppressed(suppressed); }
            throw e;
        } finally {
            conn.setAutoCommit(true);
        }
    }
}

static void transfer(DataSource ds, long from, long to, BigDecimal amount) throws SQLException {
    var dao = new AccountDao();
    inTransaction(ds, conn -> {
        if (!dao.withdraw(conn, from, amount)) throw new IllegalStateException("餘額不足");
        dao.deposit(conn, to, amount);                       // 這一步失敗，上一步的扣款會一起回滾
        return null;
    });
}
```

實測轉帳到不存在的帳戶：扣款已執行、存款失敗，回滾後餘額不變。Spring 的 `@Transactional` 做的就是這段樣板的工作。

### 4. 批次寫入

```java
static int importEvents(DataSource ds, List<String> events, int batchSize) throws SQLException {
    return inTransaction(ds, conn -> {
        int written = 0;
        try (var ps = conn.prepareStatement("INSERT INTO event_log(message) VALUES (?)")) {
            int pending = 0;
            for (var e : events) {
                ps.setString(1, e);
                ps.addBatch();
                if (++pending == batchSize) { written += ps.executeBatch().length; pending = 0; }
            }
            if (pending > 0) written += ps.executeBatch().length; // 別漏掉最後不滿一批的資料
        }
        return written;
    });
}
```

- MySQL 必須在 URL 加上 `rewriteBatchedStatements=true`，驅動才會把多筆合併成一個 `INSERT ... VALUES (...), (...)`，否則仍是逐筆往返。實測寫入 20,000 筆（MySQL 8.4，每批 1,000 筆）：未開啟 **2,394 ms**，開啟後 **78 ms**，相差約 30 倍。
- 要在關閉自動提交的狀態下執行，不然每筆都會觸發一次磁碟同步。
- 上例整批在同一個交易內。資料量達數十萬筆時，應改為每批各自提交，避免交易過大、鎖定過久。

### 5. 儲存點與隔離等級

```java
try (var st = conn.createStatement()) {
    st.executeUpdate("INSERT INTO event_log(message) VALUES ('主流程')");
    var sp = conn.setSavepoint();                 // 只想放棄後半段時使用
    st.executeUpdate("INSERT INTO event_log(message) VALUES ('可有可無')");
    conn.rollback(sp);                            // 回到儲存點，主流程那筆仍會提交
}
```

| 隔離等級 | 更新遺失 | 髒讀 | 不可重複讀 | 幻讀 |
| --- | :---: | :---: | :---: | :---: |
| `READ UNCOMMITTED` | 避免 | 可能 | 可能 | 可能 |
| `READ COMMITTED` | 避免 | 避免 | 可能 | 可能 |
| `REPEATABLE READ` | 避免 | 避免 | 避免 | 可能（InnoDB 大多可避免） |
| `SERIALIZABLE` | 避免 | 避免 | 避免 | 避免 |

此表沿用《Java SE 14 技術手冊》，其中「更新遺失」專指**未提交的寫入被覆蓋**。應用程式常見的「先 `SELECT` 餘額、在 Java 計算、再 `UPDATE`」在 `READ COMMITTED` 與 MySQL 的 `REPEATABLE READ` **仍會互相覆蓋**（實測餘額 100，兩個交易各扣 30 與 50，兩種等級最後都剩 50 而不是 20），要靠上面 `withdraw` 的條件更新、`SELECT ... FOR UPDATE` 或版本號樂觀鎖處理。
