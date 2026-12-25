# 第 13 章　SQL 與資料庫

## 13.1 準備環境

原書在本機安裝 MySQL，用 Docker 更快：

```bash
docker run -d --name mysql-go -p 3306:3306 \
  -e MYSQL_ROOT_PASSWORD=root -e MYSQL_DATABASE=shop \
  -e MYSQL_USER=app -e MYSQL_PASSWORD=apppw mysql:8.4

go get github.com/go-sql-driver/mysql
```

## 13.2 完整範例：查詢、新增、交易

`go.mod`：

```text
module example.com/sqldemo

go 1.27.0
```

`main.go`：

```go
package main

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"log"
	"os"
	"time"

	_ "github.com/go-sql-driver/mysql" // 只需要它的 init 來註冊驅動程式
)

var ErrInsufficient = errors.New("餘額不足")

func main() {
	if err := run(); err != nil {
		log.Fatal(err)
	}
}

func run() error {
	// 例：app:apppw@tcp(localhost:3306)/shop?parseTime=true
	db, err := sql.Open("mysql", os.Getenv("DB_DSN")) // 只建立連線池，還沒連線
	if err != nil {
		return err
	}
	defer db.Close()
	db.SetMaxOpenConns(10)
	db.SetMaxIdleConns(10)
	db.SetConnMaxLifetime(5 * time.Minute)

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := db.PingContext(ctx); err != nil { // 啟動時確認一次即可
		return fmt.Errorf("連線資料庫: %w", err)
	}

	for _, q := range []string{
		`DROP TABLE IF EXISTS accounts`,
		`CREATE TABLE accounts (
			id      BIGINT AUTO_INCREMENT PRIMARY KEY,
			name    VARCHAR(50) NOT NULL,
			note    VARCHAR(50) NULL,
			balance BIGINT NOT NULL
		) CHARACTER SET utf8mb4`,
	} {
		if _, err := db.ExecContext(ctx, q); err != nil {
			return err
		}
	}

	for _, name := range []string{"小明", "Bob'; DROP TABLE accounts; --"} {
		res, err := db.ExecContext(ctx,
			`INSERT INTO accounts (name, balance) VALUES (?, ?)`, name, 1000) // 參數化查詢
		if err != nil {
			return err
		}
		id, _ := res.LastInsertId()
		fmt.Println("新增 id", id)
	}

	fmt.Println("轉帳 300：", transfer(ctx, db, 1, 2, 300))
	fmt.Println("轉帳 9999：", transfer(ctx, db, 1, 2, 9999))

	if err := list(ctx, db); err != nil {
		return err
	}

	var name string
	err = db.QueryRowContext(ctx, `SELECT name FROM accounts WHERE id = ?`, 99).Scan(&name)
	fmt.Println("查無資料：", errors.Is(err, sql.ErrNoRows))
	return nil
}

func list(ctx context.Context, db *sql.DB) error {
	rows, err := db.QueryContext(ctx, `SELECT id, name, note, balance FROM accounts ORDER BY id`)
	if err != nil {
		return err
	}
	defer rows.Close() // 沒有關閉會占住連線
	for rows.Next() {
		var (
			id, balance int64
			name        string
			note        sql.Null[string] // 可為 NULL 的欄位，🆕 1.22
		)
		if err := rows.Scan(&id, &name, &note, &balance); err != nil {
			return err
		}
		fmt.Println(id, name, note.Valid, balance)
	}
	return rows.Err() // 走訪中途斷線的錯誤在這裡
}

func transfer(ctx context.Context, db *sql.DB, from, to, cents int64) error {
	if cents <= 0 {
		return errors.New("轉帳金額必須大於 0")
	}
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback() // Commit 成功後再呼叫不會有作用

	// 把餘額檢查寫進 WHERE，由資料庫保證不會扣成負數
	res, err := tx.ExecContext(ctx,
		`UPDATE accounts SET balance = balance - ? WHERE id = ? AND balance >= ?`, cents, from, cents)
	if err != nil {
		return err
	}
	if n, err := res.RowsAffected(); err != nil {
		return err
	} else if n == 0 {
		return ErrInsufficient
	}
	res, err = tx.ExecContext(ctx,
		`UPDATE accounts SET balance = balance + ? WHERE id = ?`, cents, to)
	if err != nil {
		return err
	}
	if n, err := res.RowsAffected(); err != nil {
		return err
	} else if n == 0 {
		return errors.New("收款帳戶不存在")
	}
	return tx.Commit()
}
```

輸出（MySQL 8.4）：

```text
新增 id 1
新增 id 2
轉帳 300： <nil>
轉帳 9999： 餘額不足
1 小明 false 700
2 Bob'; DROP TABLE accounts; -- false 1300
查無資料： true
```

## 13.3 重點

- `*sql.DB` 是**連線池**，可並行使用。整個程式共用一個，不要每次查詢都 `Open`／`Close`。📕 原書建議操作不頻繁時在函式結束時關閉連線，一般服務不該這樣做。
- 📕 原書建議每次操作前先 `Ping`，這是多餘的：連線失效時 `database/sql` 會自動換一條重試，而且 Ping 成功也不保證下一個查詢會成功。
- **永遠用參數化查詢**，不要用 `fmt.Sprintf` 組 SQL。上例中惡意的名字只是被當成一般文字存入。
- `?` 是 MySQL 的寫法，PostgreSQL 用 `$1`、`$2`。只有「值」可以參數化，表格和欄位名稱不行，動態排序欄位要用白名單比對。
- `Prepare` 只有在同一句 SQL 要重複執行很多次時才值得用，單次執行直接用 `ExecContext`／`QueryContext`。
- 連線字串：`parseTime=true` 才能把 `DATETIME` 掃進 `time.Time`。字元集用 `utf8mb4`（驅動程式的預設值），📕 原書的 `charset=utf8` 在 MySQL 是最多三位元組的版本，存不了表情符號。
- 交易裡的操作要用 `tx`，誤用 `db` 就會在交易之外執行。

☕ `database/sql` 的層級相當於 JDBC 加上內建的 HikariCP。往上有 `sqlx`（方便掃描到結構）、`sqlc`（由 SQL 產生型別安全的程式碼）、GORM（ORM）。沒有 `@Transactional`，交易範圍要自己寫清楚。PostgreSQL 建議用 `github.com/jackc/pgx`。

## 自我檢測

1. 忘記 `rows.Close()` 會發生什麼事？
2. 為什麼 `transfer` 把餘額檢查放在 `UPDATE` 的 `WHERE`，而不是先 `SELECT` 再判斷？
