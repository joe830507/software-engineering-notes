上一章：[第 07 章：智慧指標與無懼並行](#/languages/rust/ch07-smart-pointers-concurrency)｜目錄：[Rust.md](#/languages/rust/overview)

# 第 08 章：非同步程式設計、測試與專案實戰

恭喜來到這套教材的最後一章！前面七章已經把 Rust 的核心規則全部走過一遍，這一章要把所有拼圖接起來，帶你跨入**真實世界的 Rust 開發工作流**：怎麼寫出讓人安心的測試與品質檢查、怎麼用 `async/await` 處理高併發 I/O、怎麼用強型別寫出地道的設計模式，以及完成你的第一個可執行實戰小專案。

> **本機執行提醒**：本章所有程式碼皆以 `edition = "2021"` 撰寫。範例 1、範例 3 與實戰專案 (A) 只依賴標準庫，可直接離線執行；範例 2（Tokio）與實戰專案 (B)（Axum HTTP API）需要連網從 crates.io 下載套件。

---

## 本章學習目標

讀完並實作本章後，你將能夠：

1. 熟練撰寫**單元測試、整合測試與文件測試（Doc-test）**，並養成跑 `cargo fmt` 與 `cargo clippy` 的習慣。
2. 說清楚 Rust 的 **惰性（Lazy）`Future`** 與 JavaScript `Promise`、Go `goroutine`、Python `asyncio` 的核心差異，並知道何時該選 `thread` / `rayon`、何時該選 `async` / `tokio`。
3. 避免在非同步任務裡做阻塞呼叫，正確使用 `tokio::join!`、`tokio::spawn` 與 `tokio::task::spawn_blocking`。
4. 運用 **Newtype、Builder、Typestate** 與 `AsRef` / `Borrow` / RAII，把「執行期才會爆炸的狀態錯誤」提前攔截在編譯期。
5. 依照專案需求從 `blessed.rs` 挑選主流穩定套件，並完成 **CLI 簡易版 `grep`（`minigrep`）** 或 **微型 HTTP API（`axum`）** 其中一個專案。

---

## JS / Go / Python / OOP vs Rust 對照表

如果你過去寫過 JavaScript/TypeScript、Python、Go 或 Java/C#，先用這張表建立直覺：

| 主題 | JS / TS（Node.js） | Python | Go | Java / OOP（GoF） | Rust |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **非同步基本單位** | `Promise`（**建立當下就開始執行**） | coroutine（惰性，需 `await` 或 `create_task`） | `goroutine`（排程器自動接手） | Thread / Virtual Thread / `CompletableFuture` | **`Future`（惰性，不 `.await` 或交給 runtime 就不會跑）** |
| **非同步執行期** | 內建 Event Loop | 內建 `asyncio` | 內建 Go Runtime | JVM / 執行緒池 | **無內建執行期**，需選用 `tokio` 等生態系套件 |
| **底層實作成本** | Heap 物件與微任務佇列 | 物件與 frame | 動態成長的 goroutine stack | OS 執行緒或虛擬執行緒 | 編譯期轉成**零成本狀態機 `enum`** |
| **測試工具鏈** | 需另裝 Jest / Vitest | 內建 `unittest` 或另裝 `pytest` | 內建 `go test` | 需另裝 JUnit 等框架 | **內建 `cargo test`**（涵蓋單元、整合與文件測試） |
| **排版與靜態檢查** | Prettier + ESLint | Black / Ruff | `gofmt` + `go vet` | Spotless / Checkstyle | **內建 `rustfmt`（`cargo fmt`）+ `clippy`（`cargo clippy`）** |
| **設計模式重點** | 物件組合與回呼 | Duck Typing / Decorator | 介面組合 | 繼承階層、工廠與策略介面 | **型別系統編碼規則**（Newtype、Builder、Typestate、RAII） |
| **合法狀態保證** | 靠執行期 `if` 或 TS 型別（執行期會被擦除） | 靠執行期檢查 | 靠執行期檢查 | 靠例外（Exception）與文件 | **編譯期直接擋下**（Parse, don't validate） |

---

## 核心概念白話解說

### 1. 測試與品質工具：`cargo test`、`fmt`、`clippy`

Rust 把工程品質工具直接包進 `cargo`，開新專案就能用，不用花一小時裝設定檔：

#### 三種測試分工

| 測試類型 | 放置位置 | 能存取什麼 | 適用情境 |
| :--- | :--- | :--- | :--- |
| **單元測試（Unit Tests）** | `src/` 檔案內部的 `#[cfg(test)] mod tests` | 同模組內的**私有函式**與公開 API | 驗證單一函式邏輯、邊界條件與內部細節 |
| **整合測試（Integration Tests）** | 專案根目錄 `tests/*.rs`（每個檔是獨立 crate） | **只能呼叫 `src/lib.rs` 的 `pub` API** | 以「外部使用者」視角驗證整體流程 |
| **文件測試（Doc-tests）** | `///` 三斜線文件註解內的程式碼區塊 | 公開 API（像外部範例一樣編譯） | 確保文件範例永遠能編譯、不會過時 |

> **小提醒**：整合測試只能測 `src/lib.rs` 公開出來的東西。如果你把所有邏輯都塞在 `src/main.rs`，`tests/` 是沒辦法 `use` 進去的——這也是為什麼 Rust 專案習慣把 `src/main.rs` 寫得很薄，把核心邏輯放進 `src/lib.rs`。

#### 常用屬性與 `cargo test` 指令

- `#[cfg(test)]`：只有在執行 `cargo test` 時才會編譯這個模組，不會拖慢正式建置（`cargo build --release`），也不會塞進最終執行檔。
- `#[test]`：標記這是一支測試函式。
- `#[should_panic(expected = "關鍵字")]`：斷言這支測試**應該發生 panic**，且錯誤訊息包含指定關鍵字。
- 回傳 `Result<(), E>`：測試函式也可以直接用 `?` 傳遞錯誤（只要 `E: Debug`）。注意：**回傳 `Result` 的測試不能同時掛 `#[should_panic]`**。
- `#[ignore]`：平常先跳過（例如太慢或需要連網的測試），需要時再手動執行。

| 指令 | 用途 |
| :--- | :--- |
| `cargo test` | 執行全部單元測試、整合測試與文件測試（預設並行執行並隱藏成功時的 `println!`） |
| `cargo test clamp` | 只執行名稱包含 `clamp` 的測試 |
| `cargo test -- --nocapture` | 顯示測試中的 `println!` 輸出（注意 `--` 後面是傳給測試執行檔的參數） |
| `cargo test -- --ignored` | 只執行標記為 `#[ignore]` 的測試 |
| `cargo test -- --include-ignored` | 執行全部測試，包含 `#[ignore]` |
| `cargo test -- --test-threads=1` | 強制單執行緒依序執行（避免共用環境變數或檔案互相干擾） |
| `cargo test --test integration_test` | 只跑 `tests/integration_test.rs` |
| `cargo test --lib` / `cargo test --doc` | 只跑函式庫單元測試／只跑文件測試 |

#### 程式碼排版與地道寫法檢查

- **`cargo fmt`**：自動依照社群統一風格排版（類似 Go 的 `gofmt`），省去團隊爭論縮排和大括號位置。在 CI 流程中常用 `cargo fmt --check`，只檢查不改檔。
- **`cargo clippy`**：Rust 官方靜態分析工具，能抓出潛在 bug 與「雖然能編譯但不夠地道」的寫法（例如不必要的 `.clone()`、可以簡化的迭代器鏈）。養成習慣跑：
  ```text
  cargo clippy --all-targets -- -D warnings
  ```
  其中 `--all-targets` 會連測試與範例一併檢查，`-D warnings` 則會把所有警告視為錯誤（Deny），幫助你在寫程式當下就把品質收斂乾淨。

---

### 2. Async/Await 基礎：惰性 Future、狀態機與選型

#### 關鍵觀念 A：Rust 的 `Future` 是惰性的（Lazy）

在 JavaScript 裡，呼叫一個 `async` 函式的瞬間，裡面的程式碼就已經開始跑了（Eager）：

```js
// JavaScript：還沒 await，fetch 就已經發出去了
const p = fetch("https://example.com");
```

**但在 Rust 完全相反！** 呼叫 `async fn fetch_data() -> String` 只是**建立一份「待執行的工作藍圖」**（型別是 `impl Future<Output = String>`），裡面一行程式都還沒執行。直到你對它 `.await`，或是透過 `tokio::spawn(...)` 交給執行期（Executor）排程，它才會真正開始跑。

#### 關鍵觀念 B：沒有內建執行期，編譯期轉成狀態機

Rust 標準庫只定義了最小核心：`Future` Trait 與 `async`/`await` 語法，**不綁死任何執行期**（這樣 Rust 才能同時跑在伺服器、瀏覽器 WASM 與沒有作業系統的嵌入式晶片上）。

`Future` Trait 的核心概念非常簡單（簡化版）：

```rust
pub trait Future {
    type Output;
    fn poll(self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Self::Output>;
}
```

每次編譯 `async fn` 時，編譯器會把它自動改寫成一個**狀態機**（佈局類似 `enum` 的匿名型別，每個 `.await` 點都是一個可能暫停的狀態），不需要為每個任務配置數 KB～MB 的獨立 stack，這就是 Rust 說的 **Zero-cost async**。

```mermaid
flowchart LR
    Call["呼叫 async fn()"] --> Lazy["產生惰性 Future 狀態機 (尚未執行)"]
    Lazy --> Poll["Executor 呼叫 poll(cx)"]
    Poll --> Check{"I/O 或計時完成了嗎?"}
    Check -- "尚未完成" --> Pending["回傳 Poll::Pending (讓出執行緒)"]
    Pending --> Wake["OS / 計時器就緒, 呼叫 Waker 喚醒"]
    Wake --> Poll
    Check -- "已完成" --> Ready["回傳 Poll::Ready(值)"]
```

實務上最主流的執行期是 **`tokio`**（適合絕大多數後端 Web API、網路服務與高併發 CLI）；其他常見選擇還包含輕量級的 `smol` 與專為嵌入式設計的 `embassy`。

#### 關鍵觀念 C：什麼時候用 `thread`？什麼時候用 `async`？

這是新手最常糾結的問題。一句話總結：**`async` 適合「等很多東西」（I/O 密集），`thread` 適合「算很多東西」（CPU 密集）**。

```mermaid
flowchart TD
    Start["我的任務需要同時處理很多工作"] --> Q1{"瓶頸主要在哪裡?"}
    Q1 -- "等待網路 / 資料庫 / 檔案 I/O" --> Async["使用 async / await + tokio"]
    Q1 -- "純 CPU 密集運算 (影像 / 壓縮 / 數學)" --> Q2{"需要把大陣列切片平行計算嗎?"}
    Q2 -- "是" --> Rayon["使用 rayon 資料並行"]
    Q2 -- "否 (少量獨立任務)" --> Thread["使用 std::thread::spawn / scope"]
    Async --> Q3{"其中夾雜少數阻塞呼叫或重運算?"}
    Q3 -- "是" --> Block["丟進 tokio::task::spawn_blocking"]
    Q3 -- "否" --> PureAsync["直接使用非同步 API 與 .await"]
```

#### 關鍵觀念 D：絕不要在 `async` 任務裡做阻塞呼叫

Tokio 等多工執行期採用**協作式排程（Cooperative Scheduling）**：通常只開幾個跟 CPU 核心數差不多的 worker thread，同時輪流推進成千上萬個任務。每個任務必須在 `.await` 處乖乖交出控制權。

如果你在 `async fn` 裡呼叫了阻塞函式（例如 `std::thread::sleep`、同步大檔讀寫、或跑 5 秒鐘的密集運算迴圈），那個 worker thread 就會被**整條卡死**，同一個執行緒上其他等待中的請求也全部停擺！

- **要睡覺**：改用 `tokio::time::sleep`，不要用 `std::thread::sleep`。
- **要讀寫大檔或呼叫無非同步版本的函式庫**：用 `tokio::task::spawn_blocking(|| ...)` 丟到專用的阻塞執行緒池。
- **要併發等多個任務**：
  - `tokio::join!(a, b)`：在**同一個任務**裡同時推進 `a` 與 `b`，不需要 `Send + 'static` 限制，適合單一請求內同時查兩個 API。
  - `tokio::spawn(async move { ... })`：把任務丟進**獨立背景排程**，可能會在不同 worker thread 之間搬移執行，因此要求 Future 必須滿足 `Send + 'static`。

---

### 3. 地道設計模式：用型別取代防呆註解

Rust 沒有傳統 OOP 的類別繼承，但它的型別系統與所有權模型非常適合實踐一句名言：**「Make illegal states unrepresentable（讓非法狀態在型別上根本無法表示）」**，也就是 **Parse, don't validate（解析一次，而不是到處驗證）**。

1. **Newtype 模式（新類型包裝）**
   用只包一個欄位的 Tuple Struct（例如 `struct UserId(u64);` 和 `struct OrderId(u64);`）區分原本都是 `u64` 的識別碼。編譯完後跟裸 `u64` 一模一樣大、**零執行期成本**，卻能防止你把會員 ID 跟訂單 ID 傳反（也能用來替外部型別實作外部 Trait，繞過孤兒規則）。
2. **Builder 模式（建構者模式）**
   Rust 沒有函式預設參數與具名參數。當設定項很多且有必填／選填差異時，使用 `ConfigBuilder::new().host("...").port(8080).build()?`，把「鏈式設定」與「最終驗證回傳 `Result`」分開，呼叫端讀起來非常清楚。
3. **Typestate 模式（型別狀態模式）**
   利用 `PhantomData<State>` 這種零大小型別（ZST）把狀態寫進泛型參數裡（例如 `Article<Draft>`、`Article<InReview>`、`Article<Published>`）。再搭配方法簽名接收 `self`（move 消耗舊狀態），就能在**編譯期保證**：草稿不能直接呼叫 `publish()`、已發布的文章也不能再呼叫 `edit_title()`。
4. **善用 `AsRef`、`Borrow` 與 RAII**
   - **`AsRef<T>`**：讓函式參數更有彈性，例如 `fn load(path: impl AsRef<Path>)` 可以同時接受 `&str`、`String`、`&Path` 與 `PathBuf`。
   - **`Borrow<Q>`**：比 `AsRef` 更嚴格，保證原本型別與借用型別的 `Eq`、`Ord`、`Hash` 結果完全一致。最經典的應用就是 `HashMap<String, V>::get("key")`，直接傳 `&str` 查詢而不用為了查表多配置一個 `String`。
   - **RAII（資源取得即初始化）**：善用 `Drop` Trait，讓鎖（`MutexGuard`）、檔案、網路連線在離開作用域時自動釋放；搭配 `#[must_use]` 也能提醒呼叫端不要忘記處理關鍵回傳值。

---

### 4. 生態系選型導覽（對齊 `blessed.rs`）

Rust 標準庫刻意保持精簡，真實專案通常會搭配社群公認穩定的 Crate。不知怎麼選時，優先查詢 [blessed.rs](https://blessed.rs/)，以下整理最常見的場景組合：

| 使用場景 | 社群首選套件 | 一句話定位 |
| :--- | :--- | :--- |
| **CLI 參數解析** | `clap`（搭配 `derive` feature） | 用 `struct` 定義參數，自動產生 `--help` 與驗證 |
| **應用程式錯誤處理** | `anyhow` | 快速整合多種錯誤型別並附上 `.context("...")` |
| **函式庫錯誤處理** | `thiserror` | 用 derive 巨集優雅定義精確的錯誤 `enum` |
| **序列化 / 反序列化** | `serde`、`serde_json` | Rust 生態系事實標準，支援 JSON / TOML / YAML |
| **非同步執行期** | `tokio` | 最成熟的主流 async runtime，生態整合度最高 |
| **Web API 框架** | `axum` | Tokio 團隊維護，型別安全、與 `tower` 生態無縫整合 |
| **HTTP 客戶端** | `reqwest` | 好用的非同步（也支援 blocking）HTTP Client |
| **資料庫存取** | `sqlx` | 支援非同步與連線池，並可在編譯期驗證 SQL 查詢 |
| **日誌與結構化追蹤** | `tracing` + `tracing-subscriber` | 專為非同步與分散式服務設計的結構化事件追蹤 |
| **CPU 資料並行** | `rayon` | 把 `.iter()` 改成 `.par_iter()`，輕鬆吃滿多核心 |

> **小技巧**：可以用 `cargo add <套件名>`（例如 `cargo add serde --features derive`）自動抓最新相容版本並寫進 `Cargo.toml`，不用手動背版號。

---

## 可直接執行的完整程式碼範例

### 範例 1：純標準庫測試範例（單元 + 整合 + Doc-test）

我們建立一個函式庫專案 `calc-demo`：

```text
# Windows PowerShell 與 macOS/Linux 皆相同
cargo new --lib calc-demo
cd calc-demo
```

專案目錄結構如下：

```text
calc-demo/
├── Cargo.toml
├── src/
│   └── lib.rs
└── tests/
    └── integration_test.rs
```

#### `Cargo.toml`

```toml
[package]
name = "calc-demo"
version = "0.1.0"
edition = "2021"
```

#### `src/lib.rs`

```rust
/// 將數值限制在 0 到 100 之間。
///
/// # Examples
///
/// ```
/// use calc_demo::clamp_percent;
///
/// assert_eq!(clamp_percent(-10), 0);
/// assert_eq!(clamp_percent(42), 42);
/// assert_eq!(clamp_percent(150), 100);
/// ```
pub fn clamp_percent(value: i32) -> i32 {
    value.clamp(0, 100)
}

/// 限制百分比範圍後再乘以兩倍（示範公開函式呼叫私有 helper）。
pub fn double_clamped_percent(value: i32) -> i32 {
    internal_double(clamp_percent(value))
}

/// 安全整數除法，除數為 0 時回傳錯誤訊息。
pub fn divide(a: i32, b: i32) -> Result<i32, String> {
    if b == 0 {
        return Err("除數不可為 0".to_string());
    }
    Ok(a / b)
}

/// 要求輸入必須為正整數，否則直接 panic。
pub fn must_be_positive(n: i32) -> i32 {
    assert!(n > 0, "數字必須大於 0，但收到 {n}");
    n
}

// 私有函式：單元測試可以直接呼叫，整合測試（tests/）看不到
fn internal_double(n: i32) -> i32 {
    n * 2
}

#[cfg(test)]
mod tests {
    // 重要：把父模組（src/lib.rs）的項目引入測試模組
    use super::*;

    #[test]
    fn clamps_values_within_range() {
        assert_eq!(clamp_percent(-5), 0);
        assert_eq!(clamp_percent(55), 55);
        assert_eq!(clamp_percent(200), 100);
    }

    #[test]
    fn tests_private_helper() {
        assert_eq!(internal_double(21), 42);
    }

    #[test]
    #[should_panic(expected = "必須大於 0")]
    fn panics_on_non_positive() {
        must_be_positive(0);
    }

    #[test]
    fn divides_safely() -> Result<(), String> {
        let quotient = divide(10, 2)?;
        assert_eq!(quotient, 5);
        assert!(divide(10, 0).is_err());
        Ok(())
    }

    #[test]
    #[ignore]
    fn slow_expensive_check() {
        // 模擬耗時測試，平常跳過，使用 `cargo test -- --ignored` 執行
        assert_eq!(double_clamped_percent(80), 160);
    }
}
```

#### `tests/integration_test.rs`

> 注意：套件名稱 `calc-demo` 含有連字號，在 Rust 程式碼裡引用時會自動轉成底線 `calc_demo`。

```rust
use calc_demo::{clamp_percent, divide, double_clamped_percent};

#[test]
fn public_api_works_together() {
    let raw = divide(240, 2).expect("除法應該成功");
    assert_eq!(raw, 120);
    assert_eq!(clamp_percent(raw), 100);
    assert_eq!(double_clamped_percent(25), 50);
}
```

#### 執行指令與預期輸出

```text
cargo test
```

預期輸出（重點節錄，執行順序可能不同）：

```text
running 5 tests
test tests::clamps_values_within_range ... ok
test tests::divides_safely ... ok
test tests::panics_on_non_positive - should panic ... ok
test tests::slow_expensive_check ... ignored
test tests::tests_private_helper ... ok

test result: ok. 4 passed; 0 failed; 1 ignored; 0 measured; 0 filtered out

     Running tests/integration_test.rs

running 1 test
test public_api_works_together ... ok

test result: ok. 1 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out

   Doc-tests calc_demo

running 1 test
test src/lib.rs - clamp_percent (line 5) ... ok

test result: ok. 1 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out
```

順手跑品質檢查：

```text
cargo test -- --ignored
cargo fmt --check
cargo clippy --all-targets -- -D warnings
```

---

### 範例 2：Tokio Async/Await 完整範例

> **網路需求提醒**：這個範例需要連網從 crates.io 下載 `tokio`。實務上可至 [blessed.rs](https://blessed.rs/) 確認最新建議版本，或直接執行 `cargo add tokio --features full`。

建立專案：

```text
cargo new async-demo
cd async-demo
```

#### `Cargo.toml`

```toml
[package]
name = "async-demo"
version = "0.1.0"
edition = "2021"

[dependencies]
# 學習階段先開 full；正式專案可按需求只開 ["rt-multi-thread", "macros", "time"]
tokio = { version = "1", features = ["full"] }
```

#### `src/main.rs`

```rust
use std::time::{Duration, Instant};
use tokio::time::sleep;

async fn fetch_data(name: &'static str, delay_ms: u64) -> String {
    println!("[開始] 抓取 {name}...");
    // 正確示範：非同步睡眠，等待期間會把執行緒讓給其他任務
    sleep(Duration::from_millis(delay_ms)).await;
    println!("[完成] 抓取 {name}！");
    format!("{name} 的資料")
}

#[tokio::main]
async fn main() {
    println!("=== 1. Future 是惰性的（Lazy）===");
    let lazy_fut = fetch_data("用戶資料", 150);
    println!("已經呼叫 fetch_data()，但還沒 .await，所以上面還沒印出 [開始]！");
    let user = lazy_fut.await;
    println!("拿到結果：{user}\n");

    println!("=== 2. 使用 tokio::join! 併發等待 ===");
    let start = Instant::now();
    let (orders, profile) = tokio::join!(
        fetch_data("訂單清單", 300),
        fetch_data("個人檔案", 200),
    );
    println!("結果：{orders} / {profile}");
    println!("總耗時：約 {:?}（不是 500ms，而是接近較慢的 300ms）\n", start.elapsed());

    println!("=== 3. 使用 tokio::spawn 開背景任務 ===");
    let task_a = tokio::spawn(async { fetch_data("報表 A", 250).await });
    let task_b = tokio::spawn(async { fetch_data("報表 B", 150).await });

    // tokio::spawn 回傳 JoinHandle<T>，.await 後會得到 Result<T, JoinError>
    let res_a = task_a.await.expect("任務 A 發生 panic 或被取消");
    let res_b = task_b.await.expect("任務 B 發生 panic 或被取消");
    println!("背景任務結果：{res_a} / {res_b}\n");

    println!("=== 4. 把阻塞工作交給 spawn_blocking ===");
    let heavy = tokio::task::spawn_blocking(|| {
        // 在專用阻塞執行緒池裡呼叫 std::thread::sleep，不會卡住 worker thread
        std::thread::sleep(Duration::from_millis(200));
        42_u64 * 2
    })
    .await
    .expect("阻塞任務失敗");
    println!("計算結果：{heavy}");
}
```

#### 反例警告：千萬不要這樣寫！

```rust
// 反例：切勿在 async 函式內直接呼叫阻塞函式！
async fn bad_sleep() {
    // 這會卡死整個 tokio worker thread，同執行緒上其他任務全部跟著凍結！
    std::thread::sleep(std::time::Duration::from_secs(2));
}
```

> **實驗小挑戰**：把 `#[tokio::main]` 暫時改成 `#[tokio::main(flavor = "current_thread")]`（單執行緒模式），就會更明顯看出 `tokio::time::sleep` 仍可同時跑完兩個任務，而 `std::thread::sleep` 會把總時間拖長成相加的總和！

#### 預期輸出（執行 `cargo run`）

```text
=== 1. Future 是惰性的（Lazy）===
已經呼叫 fetch_data()，但還沒 .await，所以上面還沒印出 [開始]！
[開始] 抓取 用戶資料...
[完成] 抓取 用戶資料！
拿到結果：用戶資料 的資料

=== 2. 使用 tokio::join! 併發等待 ===
[開始] 抓取 訂單清單...
[開始] 抓取 個人檔案...
[完成] 抓取 個人檔案！
[完成] 抓取 訂單清單！
結果：訂單清單 的資料 / 個人檔案 的資料
總耗時：約 302ms（不是 500ms，而是接近較慢的 300ms）

=== 3. 使用 tokio::spawn 開背景任務 ===
[開始] 抓取 報表 A...
[開始] 抓取 報表 B...
[完成] 抓取 報表 B！
[完成] 抓取 報表 A！
背景任務結果：報表 A 的資料 / 報表 B 的資料

=== 4. 把阻塞工作交給 spawn_blocking ===
計算結果：84
```

---

### 範例 3：地道設計模式完整可執行範例（純標準庫）

這個範例把 **Newtype、Builder、Typestate、`AsRef` 與 `Borrow`** 串在同一個 `patterns-demo` 專案裡，不需下載任何套件就能執行：

```text
cargo new patterns-demo
cd patterns-demo
```

#### `src/main.rs`

```rust
use std::collections::HashMap;
use std::fmt;
use std::marker::PhantomData;
use std::mem::size_of;

// ==========================================
// 1. Newtype 模式：避免把 UserId 與 OrderId 傳反
// ==========================================
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
struct UserId(u64);

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
struct OrderId(u64);

impl fmt::Display for UserId {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "U-{}", self.0)
    }
}

fn find_order_owner(user_id: UserId, order_id: OrderId) -> String {
    format!("查詢會員 {user_id} 的訂單 #{}", order_id.0)
}

// ==========================================
// 2. Builder 模式：鏈式設定 + build() 集中驗證
// ==========================================
struct ServerConfig {
    host: String,
    port: u16,
    max_connections: usize,
}

impl ServerConfig {
    fn summary(&self) -> String {
        format!("{}:{}（最大連線數 {}）", self.host, self.port, self.max_connections)
    }
}

struct ServerConfigBuilder {
    host: Option<String>,
    port: u16,
    max_connections: usize,
}

impl ServerConfigBuilder {
    fn new() -> Self {
        Self {
            host: None,
            port: 8080,
            max_connections: 100,
        }
    }

    fn host(mut self, host: impl Into<String>) -> Self {
        self.host = Some(host.into());
        self
    }

    fn port(mut self, port: u16) -> Self {
        self.port = port;
        self
    }

    fn max_connections(mut self, max: usize) -> Self {
        self.max_connections = max;
        self
    }

    fn build(self) -> Result<ServerConfig, String> {
        let host = self.host.ok_or_else(|| "host 為必填欄位".to_string())?;
        if host.trim().is_empty() {
            return Err("host 不可為空白".to_string());
        }
        if self.port == 0 {
            return Err("port 必須大於 0".to_string());
        }
        if self.max_connections == 0 {
            return Err("max_connections 必須大於 0".to_string());
        }

        Ok(ServerConfig {
            host,
            port: self.port,
            max_connections: self.max_connections,
        })
    }
}

// ==========================================
// 3. Typestate 模式：用型別在編譯期鎖死合法狀態轉換
// ==========================================
struct Draft;
struct InReview;
struct Published;

struct Article<State> {
    title: String,
    content: String,
    _state: PhantomData<State>, // 零大小型別標記，不佔執行期記憶體
}

impl Article<Draft> {
    fn new(title: impl Into<String>, content: impl Into<String>) -> Self {
        Self {
            title: title.into(),
            content: content.into(),
            _state: PhantomData,
        }
    }

    fn edit_title(&mut self, new_title: impl Into<String>) {
        self.title = new_title.into();
    }

    // 接收 self（move）：消耗草稿狀態，確保轉換後無法再編輯草稿
    fn submit_for_review(self) -> Article<InReview> {
        Article {
            title: self.title,
            content: self.content,
            _state: PhantomData,
        }
    }
}

impl Article<InReview> {
    fn request_changes(self) -> Article<Draft> {
        Article {
            title: self.title,
            content: self.content,
            _state: PhantomData,
        }
    }

    fn publish(self) -> Article<Published> {
        Article {
            title: self.title,
            content: self.content,
            _state: PhantomData,
        }
    }
}

impl Article<Published> {
    fn summary(&self) -> String {
        format!("《{}》（字數：{}）", self.title, self.content.chars().count())
    }
}

// ==========================================
// 4. AsRef<str> 與 Borrow<str> 彈性介面
// ==========================================
fn print_greeting(name: impl AsRef<str>) {
    println!("你好，{}！", name.as_ref());
}

fn main() {
    // 1. Newtype
    let user = UserId(7);
    let order = OrderId(9001);
    println!("[Newtype] {}", find_order_owner(user, order));
    // 如果不小心寫成 find_order_owner(order, user)，會直接編譯失敗！

    // 2. Builder
    let config = ServerConfigBuilder::new()
        .host("127.0.0.1")
        .port(3000)
        .max_connections(256)
        .build()
        .expect("設定應合法");
    println!("[Builder] {}", config.summary());

    let bad = ServerConfigBuilder::new().host("127.0.0.1").port(0).build();
    println!("[Builder 錯誤攔截] {}", bad.err().unwrap());

    // 3. Typestate
    let draft = Article::new("Rust 筆記", "用型別把非法狀態擋在編譯期");
    let review = draft.submit_for_review();
    let mut draft_again = review.request_changes();
    draft_again.edit_title("Rust 進階筆記");
    let published = draft_again.submit_for_review().publish();
    println!("[Typestate] 已發布：{}", published.summary());
    println!(
        "[Typestate] 零成本驗證：size(Draft)={} bytes, size(Published)={} bytes",
        size_of::<Article<Draft>>(),
        size_of::<Article<Published>>()
    );
    // 注意：以下寫法都無法編譯！
    // - draft.publish();           // Draft 沒有 publish 方法
    // - published.edit_title("x"); // Published 沒有 edit_title 方法

    // 4. AsRef & Borrow
    let owned_name = String::from("阿明");
    print_greeting("小美");
    print_greeting(&owned_name);
    print_greeting(owned_name);

    let mut scores: HashMap<String, i32> = HashMap::new();
    scores.insert("rust".to_string(), 100);
    // HashMap::get 利用 Borrow<str>，直接用 &str 查詢而不用配置 String
    if let Some(score) = scores.get("rust") {
        println!("[Borrow] rust 分數：{score}");
    }
}
```

#### 預期輸出（執行 `cargo run`）

```text
[Newtype] 查詢會員 U-7 的訂單 #9001
[Builder] 127.0.0.1:3000（最大連線數 256）
[Builder 錯誤攔截] port 必須大於 0
[Typestate] 已發布：《Rust 進階筆記》（字數：13）
[Typestate] 零成本驗證：size(Draft)=48 bytes, size(Published)=48 bytes
你好，小美！
你好，阿明！
你好，阿明！
[Borrow] rust 分數：100
```

> 註：在 32 位元平臺上 `Article` 的大小會是 `24 bytes`；重點是 `Draft` 與 `Published` 大小**完全相同**，沒有額外的執行期欄位成本。

---

### 範例 4：實戰小專案二選一藍圖與可跑骨架

你可以依照自己的興趣選一個來做（當然，兩個都做收穫最大！）：

#### 選項 (A)：純標準庫 CLI 簡易版 `grep`（`minigrep`）

完全不需要連網下載套件，把參數解析、讀檔、錯誤傳遞、生命週期、迭代器與單元測試一次串起來！

```text
cargo new minigrep
cd minigrep
```

目錄結構：

```text
minigrep/
├── Cargo.toml
├── poem.txt
└── src/
    ├── lib.rs
    └── main.rs
```

##### `Cargo.toml`

```toml
[package]
name = "minigrep"
version = "0.1.0"
edition = "2021"
```

##### `poem.txt`

```text
I'm nobody! Who are you?
Are you nobody, too?
Then there's a pair of us - don't tell!
They'd banish us, you know.

How dreary to be somebody!
How public, like a frog
To tell your name the livelong day
To an admiring bog!
```

##### `src/lib.rs`

```rust
use std::env;
use std::error::Error;
use std::fs;

pub struct Config {
    pub query: String,
    pub file_path: String,
    pub ignore_case: bool,
}

impl Config {
    /// 直接接收迭代器，避免額外 `.clone()` 命令列字串
    pub fn build(mut args: impl Iterator<Item = String>) -> Result<Config, &'static str> {
        // 第一個元素是執行檔路徑，先略過
        args.next();

        let query = args.next().ok_or("缺少搜尋關鍵字（query）")?;
        let file_path = args.next().ok_or("缺少目標檔案路徑（file_path）")?;

        // 只要 IGNORE_CASE 有設定（不論值為何），就開啟忽略大小寫
        let ignore_case = env::var("IGNORE_CASE").is_ok();

        Ok(Config {
            query,
            file_path,
            ignore_case,
        })
    }
}

pub fn run(config: Config) -> Result<(), Box<dyn Error>> {
    let contents = fs::read_to_string(config.file_path)?;

    let results = if config.ignore_case {
        search_case_insensitive(&config.query, &contents)
    } else {
        search(&config.query, &contents)
    };

    for line in results {
        println!("{line}");
    }

    Ok(())
}

/// 回傳的每一行切片都直接借用自 contents，不複製字串
pub fn search<'a>(query: &str, contents: &'a str) -> Vec<&'a str> {
    contents
        .lines()
        .filter(|line| line.contains(query))
        .collect()
}

pub fn search_case_insensitive<'a>(query: &str, contents: &'a str) -> Vec<&'a str> {
    let query = query.to_lowercase();
    contents
        .lines()
        .filter(|line| line.to_lowercase().contains(&query))
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn case_sensitive() {
        let query = "duct";
        let contents = "\
Rust:
safe, fast, productive.
Pick three.
Duct tape.";

        assert_eq!(vec!["safe, fast, productive."], search(query, contents));
    }

    #[test]
    fn case_insensitive() {
        let query = "rUsT";
        let contents = "\
Rust:
safe, fast, productive.
Pick three.
Trust me.";

        assert_eq!(
            vec!["Rust:", "Trust me."],
            search_case_insensitive(query, contents)
        );
    }
}
```

##### `src/main.rs`

```rust
use std::env;
use std::process;

use minigrep::Config;

fn main() {
    let config = Config::build(env::args()).unwrap_or_else(|err| {
        eprintln!("參數解析錯誤：{err}");
        eprintln!("用法：cargo run -- <搜尋關鍵字> <檔案路徑>");
        process::exit(1);
    });

    if let Err(e) = minigrep::run(config) {
        eprintln!("執行錯誤：{e}");
        process::exit(1);
    }
}
```

##### 執行與預期輸出

```text
# 1. 跑單元測試
cargo test

# 2. 區分大小寫搜尋
cargo run -- nobody poem.txt
```

預期輸出：

```text
I'm nobody! Who are you?
Are you nobody, too?
```

忽略大小寫搜尋（留意 PowerShell 與 macOS/Linux 設定環境變數語法不同）：

```text
# macOS / Linux
IGNORE_CASE=1 cargo run -- to poem.txt

# Windows PowerShell
$env:IGNORE_CASE=1; cargo run -- to poem.txt
```

預期輸出：

```text
Are you nobody, too?
How dreary to be somebody!
To tell your name the livelong day
To an admiring bog!
```

> **細節提醒**：這裡 `env::var("IGNORE_CASE").is_ok()` 只檢查「環境變數是否存在」，所以就算設成 `IGNORE_CASE=0` 仍會視為開啟；想解除設定在 PowerShell 請跑 `Remove-Item Env:IGNORE_CASE`。

---

#### 選項 (B)：微型 HTTP API 藍圖（`axum` + `tokio` + `serde`）

> **網路需求提醒**：這個專案需連網從 crates.io 下載 `axum`、`tokio`、`serde`、`serde_json`。
>
> **重要版本差異（`axum 0.7` vs `0.8`）**：本範例明確鎖定 **`axum = "0.7"`**，路由路徑參數使用 **`:id`** 寫法（例如 `"/todos/:id"`）。如果你之後使用 `cargo add axum` 裝到了 **`0.8`** 以上版本，路由參數語法已改為 **`{id}`**（例如 `"/todos/{id}"`），兩種寫法不能混用：在 `0.8` 寫 `:id` 會在啟動建立路由時 **panic**；在 `0.7` 寫 `{id}` 不會報錯，但會被當成字面路徑，請求 `/todos/1` 只會得到 404。（兩版啟動伺服器都使用 `tokio::net::TcpListener::bind(...)` + `axum::serve(listener, app).await`。）

```text
cargo new todo-api
cd todo-api
```

##### `Cargo.toml`

```toml
[package]
name = "todo-api"
version = "0.1.0"
edition = "2021"

[dependencies]
axum = "0.7"
tokio = { version = "1", features = ["full"] }
serde = { version = "1", features = ["derive"] }
serde_json = "1"
```

##### `src/main.rs`

```rust
use std::sync::{Arc, Mutex};

use axum::{
    extract::{Path, State},
    http::StatusCode,
    response::{IntoResponse, Response},
    routing::get,
    Json, Router,
};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize)]
struct Todo {
    id: u64,
    title: String,
    done: bool,
}

#[derive(Debug, Deserialize)]
struct CreateTodo {
    title: String,
}

struct TodoStore {
    next_id: u64,
    items: Vec<Todo>,
}

impl TodoStore {
    fn new() -> Self {
        Self {
            next_id: 1,
            items: Vec::new(),
        }
    }
}

#[derive(Clone)]
struct AppState {
    store: Arc<Mutex<TodoStore>>,
}

/// 統一錯誤型別：實作 IntoResponse 後就能直接用在 handler 的 Result Err 端
enum AppError {
    BadRequest(String),
    NotFound(String),
    Internal,
}

impl IntoResponse for AppError {
    fn into_response(self) -> Response {
        let (status, message) = match self {
            AppError::BadRequest(msg) => (StatusCode::BAD_REQUEST, msg),
            AppError::NotFound(msg) => (StatusCode::NOT_FOUND, msg),
            AppError::Internal => (
                StatusCode::INTERNAL_SERVER_ERROR,
                "伺服器內部錯誤".to_string(),
            ),
        };

        (status, Json(serde_json::json!({ "error": message }))).into_response()
    }
}

#[tokio::main]
async fn main() {
    let state = AppState {
        store: Arc::new(Mutex::new(TodoStore::new())),
    };

    // axum 0.7 使用 :id；若升級至 axum 0.8，請改為 "/todos/{id}"
    let app = Router::new()
        .route("/health", get(health))
        .route("/todos", get(list_todos).post(create_todo))
        .route("/todos/:id", get(get_todo))
        .with_state(state);

    let listener = tokio::net::TcpListener::bind("127.0.0.1:3000")
        .await
        .expect("無法綁定連接埠 3000");

    println!("Todo API 已啟動：http://127.0.0.1:3000");
    axum::serve(listener, app)
        .await
        .expect("伺服器執行失敗");
}

async fn health() -> Json<serde_json::Value> {
    Json(serde_json::json!({ "status": "ok" }))
}

async fn list_todos(State(state): State<AppState>) -> Result<Json<Vec<Todo>>, AppError> {
    // 這裡都是純記憶體操作、完全沒有跨 .await 持鎖，用 std::sync::Mutex 反而最輕快
    let store = state.store.lock().map_err(|_| AppError::Internal)?;
    Ok(Json(store.items.clone()))
}

async fn create_todo(
    State(state): State<AppState>,
    Json(payload): Json<CreateTodo>,
) -> Result<(StatusCode, Json<Todo>), AppError> {
    let title = payload.title.trim().to_string();
    if title.is_empty() {
        return Err(AppError::BadRequest("title 不可為空白".to_string()));
    }

    let mut store = state.store.lock().map_err(|_| AppError::Internal)?;
    let todo = Todo {
        id: store.next_id,
        title,
        done: false,
    };
    store.next_id += 1;
    store.items.push(todo.clone());

    Ok((StatusCode::CREATED, Json(todo)))
}

async fn get_todo(
    State(state): State<AppState>,
    Path(id): Path<u64>,
) -> Result<Json<Todo>, AppError> {
    let store = state.store.lock().map_err(|_| AppError::Internal)?;
    let todo = store
        .items
        .iter()
        .find(|item| item.id == id)
        .cloned()
        .ok_or_else(|| AppError::NotFound(format!("找不到 ID 為 {id} 的待辦事項")))?;

    Ok(Json(todo))
}
```

##### 啟動與測試請求

先在第一個終端機跑 `cargo run`，再開另一個終端機測試（Windows 10/11 內建 `curl.exe`，可直接用它或 `Invoke-RestMethod`）：

```text
# 健康檢查
curl http://127.0.0.1:3000/health
# 預期：{"status":"ok"}

# 新增一筆（macOS / Linux / Git Bash）
curl -X POST http://127.0.0.1:3000/todos \
  -H "Content-Type: application/json" \
  -d '{"title":"Learn Rust async"}'
# 預期 HTTP 201：{"id":1,"title":"Learn Rust async","done":false}

# 查詢單筆與錯誤處理
curl http://127.0.0.1:3000/todos/1
curl http://127.0.0.1:3000/todos/99
# 預期 HTTP 404：{"error":"找不到 ID 為 99 的待辦事項"}
```

Windows PowerShell 若改用 `Invoke-RestMethod`：

```powershell
Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:3000/todos" `
  -ContentType "application/json" `
  -Body '{"title":"Learn Rust async"}'
```

> **extractor 順序小提醒**：在 `axum` handler 中，會讀取 HTTP Body 的 extractor（例如 `Json<CreateTodo>`）**必須放在參數列表最後一個**，`State` 與 `Path` 放前面。

---

## 常見編譯錯誤與解法

本章蒐集了 6 個初學 `async/await` 與 `cargo test` 最常撞到的警告與錯誤：

### 1. `unused_must_use` 警告：呼叫 `async fn` 忘記 `.await`

```text
warning: unused implementer of `Future` that must be used
  --> src/main.rs:8:5
   |
8  |     say_hello();
   |     ^^^^^^^^^^^
   |
   = note: futures do nothing unless you `.await` or poll them
```

- **白話翻譯**：程式編譯過了，但 `say_hello()` 只做出了一個惰性 Future 就被直接丟掉，**一行都不會執行**！
- **錯誤寫法 vs 正確寫法**：
  ```rust
  // 錯誤：忘了 .await，函式根本沒跑
  say_hello();

  // 正確：明確 await 或交給 tokio::spawn
  say_hello().await;
  ```

### 2. `E0308`：把 `async fn` 的回傳值直接當成一般型別用

```text
error[E0308]: mismatched types
 --> src/main.rs:6:18
  |
6 |     let n: i32 = compute();
  |            ---   ^^^^^^^^^ expected `i32`, found opaque type `impl Future<Output = i32>`
  |            |
  |            expected due to this
```

> 註：實際訊息依 `rustc` 版本可能略有差異（部分版本會顯示 `found future`）。

- **白話翻譯**：雖然函式簽名寫 `async fn compute() -> i32`，但它實際回傳的是 `impl Future<Output = i32>`，要 `.await` 才會拿到裡面的 `i32`。
- **錯誤寫法 vs 正確寫法**：
  ```rust
  async fn compute() -> i32 { 42 }

  // 錯誤：compute() 不是 i32
  // let n: i32 = compute();

  // 正確：加上 .await
  let n: i32 = compute().await;
  ```

### 3. `E0728`：在同步函式裡使用 `.await`

```text
error[E0728]: `await` is only allowed inside `async` functions and blocks
 --> src/main.rs:2:5
  |
2 |     compute().await;
  |     ^^^^^^^^^^^^^^^ only allowed inside `async` functions and blocks
```

- **白話翻譯**：`.await` 只能在 `async fn` 或 `async { ... }` 區塊裡使用；一般的 `fn main()` 不知道該怎麼驅動 Future。
- **錯誤寫法 vs 正確寫法**：
  ```rust
  // 錯誤：一般同步 main() 不能 .await
  fn main() {
      compute().await;
  }

  // 正確：交給 tokio::main 巨集啟動執行期
  #[tokio::main]
  async fn main() {
      compute().await;
  }
  ```

### 4. `E0277`：跨 `.await` 持有非 `Send` 型別（`Rc` 或 `std::sync::MutexGuard`）

```text
error[E0277]: future cannot be sent between threads safely
  --> src/main.rs:10:5
   |
10 |     tokio::spawn(async move {
   |     ^^^^^^^^^^^^ future created by async block is not `Send`
   |
   = help: within `{async block@...}`, the trait `Send` is not implemented for `std::sync::MutexGuard<'_, i32>`
```

> 註：編譯器訊息依 `rustc` 版本略有差異；部分版本標題不會顯示 `[E0277]` 編號，而是直接印出 `error: future cannot be sent between threads safely`。

- **白話翻譯**：`tokio::spawn` 可能在 `.await` 暫停後把任務搬到另一條執行緒繼續跑，因此**不能跨 `.await` 握著 `Rc<T>` 或 `std::sync::MutexGuard<T>`**（兩者都不是 `Send`）。
- **錯誤寫法 vs 正確寫法**：
  ```rust
  // 錯誤：跨 .await 握著 MutexGuard 不放
  tokio::spawn(async move {
      let mut guard = mutex.lock().unwrap();
      tokio::time::sleep(Duration::from_millis(50)).await; // 鎖還握在手上！
      *guard += 1;
  });

  // 正確解法 A（優先）：縮小鎖的作用域，確保在 .await 之前釋放
  // 注意：這會改變臨界區與 .await 的順序（先加再睡）；若需先睡再加，應於 .await 後才 lock()
  tokio::spawn(async move {
      {
          let mut guard = mutex.lock().unwrap();
          *guard += 1;
      } // guard 在這裡就自動解鎖並 drop 了
      tokio::time::sleep(Duration::from_millis(50)).await;
  });

  // 正確解法 B（真的需要跨 .await 持鎖時）：改用 tokio::sync::Mutex
  // 注意：呼叫方式須從 .lock().unwrap() 改為 .lock().await
  // （tokio::sync::Mutex::lock() 是 async 方法，直接回傳 MutexGuard，沒有 Result 與中毒機制）
  // 另外，若原本使用 Rc<T>，請改換成 Arc<T>
  ```

### 5. `E0425`：單元測試模組忘記 `use super::*;`

```text
error[E0425]: cannot find function `internal_double` in this scope
  --> src/lib.rs:54:20
   |
54 |         assert_eq!(internal_double(21), 42);
   |                    ^^^^^^^^^^^^^^^ not found in this scope
```

- **白話翻譯**：`mod tests { ... }` 是一個獨立的子模組，不會自動看到外層檔案裡的函式或結構體。
- **錯誤寫法 vs 正確寫法**：
  ```rust
  #[cfg(test)]
  mod tests {
      // 忘了這行就會 E0425！
      use super::*;

      #[test]
      fn works() {
          assert_eq!(internal_double(21), 42);
      }
  }
  ```

### 6. `E0373`：`tokio::spawn(async { ... })` 忘了加 `move`

```text
error[E0373]: async block may outlive the current function, but it borrows `name`, which is owned by the current function
  --> src/main.rs:5:18
   |
5  |     tokio::spawn(async {
   |                  ^^^^^ may outlive borrowed value `name`
   |
help: to force the async block to take ownership of `name`, use the `move` keyword
```

- **白話翻譯**：背景任務可能會活得比目前的函式久，所以 `tokio::spawn` 要求 `'static`；沒有寫 `move`，`async` 區塊只借用了 `&name`，編譯器擔心原函式結束後出現懸空參考。
- **錯誤寫法 vs 正確寫法**：
  ```rust
  let name = String::from("Rust");

  // 錯誤：預設只借用 name
  tokio::spawn(async {
      println!("Hello, {name}");
  });

  // 正確：加上 move 把所有權搬進任務（多個任務共享則先 Arc::clone）
  tokio::spawn(async move {
      println!("Hello, {name}");
  });
  ```

---

## 練習與收尾指南

### 1. 進階收尾練習

- **[100 Exercises To Learn Rust](https://rust-exercises.com/)**：完成前面的基礎題後，特別推薦把後段的 **Threads、Futures / Async（Tokio）與專案練習單元**做完，會把所有權與非同步的銜接練得非常扎實。
- **Rustlings 總複習**：回頭檢查自己是否已完成 `tests`、`clippy`、`conversions`、`smart_pointers`、`threads`、`error_handling` 這些綜合題組；如果有哪題當初靠 `.clone()` 硬撐過關，試著現在重構掉。
- **[Exercism — Rust Track](https://exercism.org/tracks/rust)**：挑戰難度提升的題目（如命令列／文字解析、資料結構實作、並行計算或小型狀態機模擬），提交後特別去翻「社群高評分答案」，學習別人怎麼善用 `AsRef`、迭代器與 Typestate 簡化邏輯。

### 2. 實戰專案進階加分挑戰

選好一個骨架跑通後，可以照這條路線把專案升級成履歷級作品：

- **`minigrep` 加分挑戰**：
  1. 用 `clap`（`derive` feature）取代手動解析 `env::args()`，加上 `-i` / `--ignore-case` 與 `-n` / `--line-number` 旗標。
  2. 用 `anyhow` 加上 `.with_context(|| format!("無法讀取檔案：{path}"))` 友善錯誤訊息。
  3. 補齊 `tests/cli_integration.rs` 整合測試，並用 `cargo clippy --all-targets -- -D warnings` 維持零警告。
- **`todo-api` 加分挑戰**：
  1. 補完 `PATCH /todos/:id`（切換完成狀態）與 `DELETE /todos/:id`。
  2. 加上 `tracing` 與 `tracing-subscriber` 記錄請求與錯誤事件。
  3. 把記憶體 `Vec<Todo>` 換成 `sqlx`（例如 SQLite），體驗編譯期 SQL 檢查。
  4. 嘗試將 `axum` 升級到 `0.8`，練習把 `:id` 路由遷移到 `{id}`！

---

## 章末自我檢核題

試著不看上方內容回答以下 7 題，再展開參考解答核對觀念：

1. **為什麼在 Rust 裡呼叫一個 `async fn` 之後，如果不 `.await` 它，裡面連第一行 `println!` 都不會印出來？這跟 JavaScript 的 `Promise` 有什麼不同？**
   **參考解答與解析**

JavaScript 的 `Promise` 是**即時（Eager）**的，建立當下就會立刻開始執行；Rust 的 `Future` 則是**惰性（Lazy）**的，呼叫 `async fn` 只會回傳一個尚未開始推動的狀態機物件。必須透過 `.await` 或交給執行期（例如 `tokio::spawn`）呼叫 `poll`，內部邏輯才會執行。

2. **整合測試（`tests/*.rs`）可以直接測試 `src/lib.rs` 裡沒有加 `pub` 的私有函式嗎？為什麼？**
   **參考解答與解析**

**不行。** 在 Cargo 的設計裡，`tests/` 底下的每一個 `.rs` 檔案都會被編譯成一個**獨立的外部 Crate**，它只能像一般使用者一樣存取 `src/lib.rs` 透過 `pub` 公開出來的 API。私有函式只能在 `src/` 檔案內部的 `#[cfg(test)] mod tests` 搭配 `use super::*;` 進行單元測試。

3. **為什麼不能在 `tokio` 的 `async fn` 裡面直接呼叫 `std::thread::sleep(Duration::from_secs(5))`？遇到真的沒有非同步版本的阻塞函式該怎麼辦？**
   **參考解答與解析**

`tokio` 採用協作式排程，只用少數幾個 worker thread 輪流推動大量任務。呼叫 `std::thread::sleep` 會把整個作業系統執行緒卡死，導致排在同一條執行緒上的其他任務全部停擺。要睡覺應改用 `tokio::time::sleep(...).await`；若是無法避免的阻塞函式（如同步重計算或舊函式庫），應放進 `tokio::task::spawn_blocking(|| ...)` 交給專用的阻塞執行緒池處理。

4. **以下程式碼丟進 `tokio::spawn` 會報 `E0277`（`Future` 不是 `Send`），你會怎麼修？**
   ```rust
   async fn bump(counter: Arc<std::sync::Mutex<i32>>) {
       let mut guard = counter.lock().unwrap();
       tokio::time::sleep(Duration::from_millis(10)).await;
       *guard += 1;
   }
   ```
   **參考解答與解析**

因為 `std::sync::MutexGuard` 不是 `Send`，跨過 `.await` 會讓整支 `Future` 變成非 `Send`，無法放進多執行緒 `tokio::spawn`。修法有兩種：
   1. **優先縮小鎖的作用域**：把 `let mut guard = ...; *guard += 1;` 包在大括號 `{ ... }` 裡（或先呼叫 `drop(guard)`），確保在 `.await` 之前就已釋放鎖。注意這會改變臨界區與 `.await` 的執行順序（先加再睡）；若業務需求是「先睡再加」，則應在 `.await` 之後才呼叫 `lock()`。
   2. 若業務邏輯真的必須跨 `.await` 持鎖，則改用 `tokio::sync::Mutex`，並將呼叫寫法從 `.lock().unwrap()` 改為 `.lock().await`（它是 `async` 方法，直接回傳 `MutexGuard`，沒有 `Result` 與鎖中毒機制）。

5. **你的服務需要同時對一張 4K 圖片做 8 個區域的濾鏡運算，另一邊需要同時處理 10,000 個等待資料庫回應的 HTTP 連線。這兩個需求分別該選什麼工具？**
   **參考解答與解析**

- **4K 圖片濾鏡運算**屬於 **CPU 密集**工作，適合使用 **`rayon`**（資料並行）或 OS 執行緒，吃滿多核心效能。
   - **10,000 個 HTTP 連線**屬於高併發 **I/O 密集**工作，適合使用 **`async/await` + `tokio`**（例如搭配 `axum`），用極少執行緒與極低記憶體成本同時等待大量 I/O。

6. **用一句話說明 Typestate 模式是怎麼防止「草稿還沒審核就直接發布」這類錯誤的？它會增加執行期記憶體開銷嗎？**
   **參考解答與解析**

它利用泛型狀態型別（如 `Article<Draft>`、`Article<InReview>`、`Article<Published>`）搭配 `PhantomData` 標記，並讓狀態轉換方法以 `self`（move）消耗舊狀態，使非法操作連「這個方法存在嗎？」那一關都過不了，直接編譯失敗。因為 `PhantomData` 是零大小型別（ZST），**不會增加任何執行期記憶體或效能開銷**。

7. **實作小挑戰：請說明 `cargo test -- --nocapture` 中間那兩個減號 `--` 是什麼意思？而如果你在 `todo-api` 把 `axum` 從 `0.7` 升到 `0.8`，哪一行路由語法要改？**
   **參考解答與解析**

- 在 `cargo test -- --nocapture` 裡，`--` 用來分隔參數：前面是給 `cargo test` 自己看的（例如篩選測試或 `--lib`），後面才是傳給編譯出來的**測試執行檔**的參數（`--nocapture` 讓成功測試的 `println!` 也能印出來）。
   - 從 `axum 0.7` 升級到 `0.8` 時，路徑參數語法要從 `"/todos/:id"` 改成 `"/todos/{id}"`。

---

## 免費資源與延伸閱讀

- **[Rust Design Patterns](https://rust-unofficial.github.io/patterns/)**：整理了最實用的 Rust 慣用法（Newtype、Builder、RAII、Borrow 等）與反模式，寫完第一個專案後翻閱非常有共鳴。
- **[Rust Cookbook](https://rust-lang-nursery.github.io/rust-cookbook/)**：依照日常任務分類的可複製範例集（檔案讀寫、正則、雜湊、命令列與網路處理）。
- **[blessed.rs](https://blessed.rs/)**：Rust 生態系選型指南，不確定某個領域該用哪個穩定 Crate 時先查這裡就對了。
- **[100 Exercises To Learn Rust](https://rust-exercises.com/)**：涵蓋從語法、Trait 到執行緒與非同步的完整實作題庫，最適合作為全系列收尾練習。
- **YouTube：Jon Gjengset — 《Crust of Rust》**：進階觀念深掘系列影片，針對 Async/Await 運作原理、智慧指標、迭代器、Trait 與測試等主題手刻實作並逐行拆解，是從「會寫 Rust」邁向「徹底懂 Rust」的殿堂級免費教材。

恭喜你完成《Rust 系統化免費自學教材》的全部八章！接下來最好的學習方式就是**關掉教材，動手把 `minigrep` 或 `todo-api` 寫出來、跑通測試、修掉所有 `clippy` 警告**。祝你在 Rust 的世界裡編譯一次過、寫得安心又開心！

---

上一章：[第 07 章：智慧指標與無懼並行](#/languages/rust/ch07-smart-pointers-concurrency)｜目錄：[Rust.md](#/languages/rust/overview)
