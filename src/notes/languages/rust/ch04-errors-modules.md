上一章：[第 03 章：結構、列舉與模式匹配](#/languages/rust/ch03-structs-enums)｜目錄：[Rust.md](#/languages/rust/overview)｜下一章：[第 05 章：泛型、Trait 與生命週期](#/languages/rust/ch05-generics-traits-lifetimes)

# 第 04 章：錯誤處理、模組與專案架構

寫到這一章，你已經能用 Struct、Enum、`Option` 與 `match` 把單一檔案的邏輯寫得很清楚。接下來要跨過「寫練習題」與「寫得出像樣專案」的分水嶺：

1. **怎麼面對失敗**：當檔案找不到、輸入格式錯誤、網路斷線時，Rust **沒有 `try-catch`**，而是強迫你把錯誤當成「一般的回傳值（`Result<T, E>`）」來處理。
2. **怎麼組織程式碼**：當程式超過幾百行，你需要搞懂 Rust 的 **Package / Crate / Module** 體系。尤其是最容易讓新手踩雷的一點——**建立檔案不會自動成為模組**，而且所有東西預設都是私有的。

> **本章環境約定**：所有可執行範例皆採用 Rust `edition = "2021"` 與**純標準庫**（零外部套件依賴）。

## 學習目標

學完本章後，你應該能夠：

- 區分「不可恢復錯誤（`panic!`）」與「可恢復錯誤（`Result<T, E>`）」，知道何時能用 `expect()`、何時絕對不該用 `unwrap()`，並會用 `RUST_BACKTRACE=1` 查錯。
- 熟練使用 `match` 與常用組合子（`unwrap_or_else`、`map`、`map_err`、`ok_or`、`ok`）處理 `Result` 與 `Option`。
- 理解 `?` 運算子背後的等效展開（`match` + `From::from`），並能在 `Result`、`Option` 以及 `main() -> Result<(), Box<dyn Error>>` 中正確使用。
- 自己設計包含多種錯誤原因的自訂錯誤 `enum`，完整實作 `Debug`、`Display`、`std::error::Error` 與 `From<...>` 轉換。
- 看懂 Workspace、Package、Crate、Module 的層級關係，能把單檔程式正確拆成 `src/lib.rs`、`src/main.rs` 與多個子模組檔案，並善用 `pub`、`pub(crate)`、`pub(super)` 與 `pub use` 設計乾淨的公開 API。

## `try-catch` / 隱式匯入 vs Rust `Result` / 模組樹對照表

| 面向 | Java / Python / JS / TS 常見做法 | Go 常見做法 | Rust 的設計 |
| :--- | :--- | :--- | :--- |
| 錯誤傳遞模型 | 丟出例外（`throw` / `raise`），由上層 `try-catch` 攔截；忘了接就直衝頂層崩潰 | 多回傳值 `(val, err)`，呼叫端檢查 `if err != nil` | **值型錯誤**：`Result<T, E>` 是普通 enum；失敗是型別簽名的一部分 |
| 隱式錯誤傳播 | 任何函式都可能悄悄丟出未檢查例外（JS / Python / Java `RuntimeException`） | 手動寫 `if err != nil { return err }` | 明確寫 `?` 運算子往上丟，**一眼就看出每個可能的失敗點** |
| 致命 bug 處理 | 一樣丟例外（常跟業務錯誤混在一起） | `panic` / `recover` | 明確分離：`panic!` 用於不可恢復的 bug，`Result` 用於預期可能發生的錯誤 |
| 檔案與模組關係 | **隱式自動載入**：Python 建 `.py` 就能 `import`、JS 用 `import "./foo"`、Java 依資料夾掃描 | 依資料夾決定 package | **顯式掛載**：檔案必須被 crate root（`lib.rs` / `main.rs`）或父模組用 `mod` 宣告，才會被編譯 |
| 預設可見性 | Python/JS 檔案內需靠約定或 `export`；Java 預設 package-private | 首字母大寫公開、小寫私有 | **預設全部私有（Private by default）**，對外一律明寫 `pub` |
| 結構與列舉可見性 | Class 欄位需分別標 `public`/`private` | struct 欄位依大小寫決定 | `pub struct` **欄位預設私有**；`pub enum` **變體預設全部公開** |

---

## 一、沒有 `try-catch`：不可恢復錯誤 vs 可恢復錯誤

在很多語言裡，「檔案找不到」跟「陣列索引越界」都是同一種例外（Exception），靠 `try-catch` 一起攔。但 Rust 把錯誤明確分成兩大類：

1. **不可恢復的錯誤（Unrecoverable Errors）**：代表程式本身有 bug，繼續跑下去可能造成資料毀損或安全問題（例如存取超出範圍的陣列索引、邏輯上絕對不可能發生的狀態）。這類錯誤用 **`panic!`** 直接終止目前執行緒。
2. **可恢復的錯誤（Recoverable Errors）**：代表「外部世界本來就可能不配合」，例如檔案不存在、使用者打錯數字、設定檔少了欄位、網路逾時。這類錯誤回傳 **`Result<T, E>`**，逼呼叫端決定要重試、給預設值，還是繼續往上傳。

### `panic!`、`unwrap()`、`expect()` 該什麼時候用？

| 寫法 | 發生錯誤時的行為 | 適合的使用時機 | 不該使用的時機 |
| :--- | :--- | :--- | :--- |
| `panic!("原因")` | 立即停止目前執行緒並印出訊息 | 示範範例、遇到程式不變量遭破壞（代表內部 bug） | 一般商業邏輯、外部輸入錯誤 |
| `.unwrap()` | 若是 `Err(e)` / `None` 就直接 `panic!`（訊息很簡短） | 快速寫原型、單元測試 | 正式環境、對外函式庫（library） |
| `.expect("清楚理由")` | 同樣會 `panic!`，但會印出你寫的理由 | **你已經能從邏輯上證明一定成功**（例如 `"127.0.0.1".parse::<IpAddr>().expect("硬編碼的 IP 位址必為合法")`）、原型與測試 | 任何取決於使用者輸入、檔案或網路的操作 |

> **小提醒（Library vs Binary）**：如果你在寫給別人呼叫的函式庫（`src/lib.rs`），請優先回傳 `Result` 讓呼叫者決定怎麼處理，**不要擅自幫呼叫者 `panic!`**。

### 用 `RUST_BACKTRACE=1` 看當機堆疊

當程式真的觸發 `panic!` 時，預設只會印出當機那一行。加上環境變數 `RUST_BACKTRACE=1` 就能看到完整呼叫堆疊（Call Stack）：

```rust
fn main() {
    let numbers = vec![10, 20, 30];
    println!("第 100 個元素：{}", numbers[99]); // 執行期越界 -> panic!
}
```

```powershell
# Windows PowerShell（會影響整個目前工作階段直到關閉視窗，或之後用 Remove-Item Env:RUST_BACKTRACE 清除）
$env:RUST_BACKTRACE = "1"; cargo run
```

```bash
# macOS / Linux
RUST_BACKTRACE=1 cargo run
```

想看包含標準庫內部框架與更多細節的堆疊，可以改成 `RUST_BACKTRACE=full`。另外，Rust 在 `panic!` 時預設會展開堆疊（unwind）以清理資源；若某些嵌入式或極簡執行檔想縮小體積，也可以在 `Cargo.toml` 的 `[profile.release]` 加上 `panic = "abort"` 直接終止行程（一般開發維持預設即可）。

---

## 二、`Result<T, E>` 與常用組合子（Combinators）

`Result<T, E>` 跟第 03 章學過的 `Option<T>` 一樣，也是標準庫定義（且自動匯入 Prelude）的 `enum`：

```rust
enum Result<T, E> {
    Ok(T),  // 成功，裝著結果型別 T
    Err(E), // 失敗，裝著錯誤型別 E
}
```

### 用 `match` 細分錯誤原因

當你想針對不同錯誤採取不同補救措施時，最直覺的方式就是 `match`：

```rust
use std::fs::File;
use std::io::ErrorKind;

fn open_or_create_log(path: &str) -> File {
    match File::open(path) {
        Ok(file) => file,
        Err(err) => match err.kind() {
            // 檔案不存在就試著建立一個
            ErrorKind::NotFound => File::create(path)
                .unwrap_or_else(|create_err| panic!("建立檔案失敗：{}", create_err)),
            // 其他錯誤（例如權限不足）就明確回報
            other_err => panic!("開啟檔案失敗：{:?}", other_err),
        },
    }
}
```

### 常用組合子一覽

老是寫巢狀 `match` 會變得很囉唆。學會這幾個常用方法，程式碼會俐落很多：

| 方法 | 適用對象 | 行為白話說明 |
| :--- | :--- | :--- |
| `.unwrap_or(default)` | `Result` / `Option` | 成功取值；失敗就回傳**事先算好的預設值**（注意：`default` 無論成敗都會先被執行） |
| `.unwrap_or_else(\|err\| ...)`（`Option` 為 `\|\| ...`） | `Result` / `Option` | 成功取值；失敗時才執行閉包計算後備值（**惰性計算**，適合有成本的預設動作） |
| `.map(\|val\| ...)` | `Result` / `Option` | 只轉換**成功**的值（`Ok`/`Some`）；失敗原封不動往下傳 |
| `.map_err(\|err\| ...)` | `Result` | 只轉換**錯誤**的值（`Err`）；成功原封不動往下傳，轉錯誤型別超好用 |
| `.and_then(\|val\| ...)` | `Result` / `Option` | 成功時接一個**本身也會回傳 `Result`/`Option`** 的操作，避免套出兩層 `Result<Result<T, E>, E>` |
| `.ok_or(err)` / `.ok_or_else(\|\| ...)` | `Option` | 把 `Option<T>` 轉成 `Result<T, E>`（`Some(v) -> Ok(v)`、`None -> Err(err)`） |
| `.ok()` | `Result` | 把 `Result<T, E>` 轉成 `Option<T>`（`Ok(v) -> Some(v)`、`Err(_) -> None`，**會丟掉錯誤資訊**，請謹慎使用） |

> **小比較（`unwrap_or` vs `unwrap_or_else`）**：如果你寫 `x.unwrap_or(expensive_fn())`，就算 `x` 是 `Ok(1)`，`expensive_fn()` 還是會被呼叫；改寫成 `x.unwrap_or_else(|_| expensive_fn())`，只有在 `Err` 時才會呼叫。

---

## 三、`?` 運算子：讓錯誤傳遞像直覺流程一樣乾淨

如果函式只是要把底層錯誤往呼叫端丟，寫一堆 `match` 其實只是樣板碼。Rust 提供 `?` 運算子，它**本質上就是幫你展開下面這段 `match`**：

```rust
// 寫法 A：用 ? 運算子
let content = std::fs::read_to_string(path)?;

// 寫法 B：背後等效展開（含自動錯誤型別轉換 From::from）
let content = match std::fs::read_to_string(path) {
    Ok(text) => text,
    Err(err) => return Err(From::from(err)),
};
```

看到關鍵的 **`From::from(err)`** 了嗎？這就是 `?` 最強大的地方：

- 只要你的回傳錯誤型別 `TargetErr` 實作了 `From<SourceErr>`，`?` 就會**自動幫你轉型**再 `return Err(...)`。
- 如果函式回傳的是 `Option<T>`，`?` 也可以用在 `Option<U>` 上，等效於：`Some(v) => v, None => return None`。
- 如果想快速寫小工具或範例，**`main()` 也可以回傳 `Result`**：

```rust
use std::error::Error;
use std::fs;

fn main() -> Result<(), Box<dyn Error>> {
    let text = fs::read_to_string("hello.txt")?;
    println!("內容長度：{}", text.len());
    Ok(())
}
```

這裡的 `Box<dyn Error>` 先記成直覺就好：**「任何實作了標準 `Error` trait 的錯誤型別都能裝進去」**（`trait` 會在第 05 章深入講解，`Box` 會在第 07 章深入講解）。當 `main` 回傳 `Err` 時，執行環境會印出錯誤並以非零 exit code 結束程式。

### `Result` 與 `Option` 不能直接混用 `?`

一個函式的回傳型別決定了它裡面 `?` 能處理哪一種盒子——**不能在回傳 `Result` 的函式裡直接對 `Option` 用 `?`，也不能反過來**。轉換方式很固定：

```rust
// 情境 1：函式回傳 Result，但手上拿到 Option -> 用 .ok_or(...) 或 .ok_or_else(...)
fn first_word(text: &str) -> Result<&str, &'static str> {
    let word = text
        .split_whitespace()
        .next()
        .ok_or("字串是空的，找不到第一個單字")?;
    Ok(word)
}

// 情境 2：函式回傳 Option，但手上拿到 Result -> 用 .ok()（前提是你不需要保留錯誤原因）
fn parse_even(raw: &str) -> Option<i32> {
    let num = raw.trim().parse::<i32>().ok()?;
    if num % 2 == 0 {
        Some(num)
    } else {
        None
    }
}
```

---

## 四、自訂錯誤 `enum` 與標準 `Error` Trait

在微型腳本裡，`Result<T, String>` 或 `Result<T, Box<dyn Error>>` 很夠用；但一旦進入真實專案（尤其是函式庫），字串錯誤很難讓呼叫端做精確判斷。這時候就應該定義自己的**錯誤 `enum`**。

一個地道的純標準庫自訂錯誤型別，通常會實作四樣東西：

1. **`#[derive(Debug)]`**：方便除錯輸出（也是 `std::error::Error` 的前置要求）。
2. **`impl fmt::Display`**：給人類看的友善錯誤訊息（也是 `std::error::Error` 的前置要求）。
3. **`impl std::error::Error`**：讓你的錯誤融入 Rust 生態系，並在 `source(&self)` 回傳底層錯誤原因（簽名為 `Option<&(dyn Error + 'static)>`），這樣才能被 `Box<dyn Error>` 或紀錄框架串起來。
4. **`impl From<底層錯誤>`**：讓 `?` 能自動把 `io::Error`、`ParseIntError` 等底層錯誤轉成你的自訂錯誤。

> **生態系延伸預告（非本章必要依賴）**：
> 手寫 `Display`、`Error`、`From` 在學會原理後會覺得有點重複，實務上 Rust 生態系最常用兩個套件幫你省工：
> - **`thiserror`**：寫 **library crate** 的首選，用巨集幫你自動產生 `Display`、`Error`、`From`。
> - **`anyhow`**：寫 **binary crate（應用程式）** 的首選，提供 `anyhow::Result<T>` 和 `.context("...")`，不必為每個小工具手動設計錯誤 `enum`。
>
> 下面是它們的外觀預告（**僅供概念認識，需額外加入 `Cargo.toml` 依賴，本章後面的完整範例全部使用純標準庫**）：
>
> ```rust
> // [延伸預告 - library] 使用 thiserror 套件
> use thiserror::Error;
>
> #[derive(Debug, Error)]
> pub enum ConfigError {
>     #[error("讀取設定檔失敗：{0}")]
>     Io(#[from] std::io::Error),
>     #[error("數值解析失敗：{0}")]
>     ParseInt(#[from] std::num::ParseIntError),
>     #[error("缺少必要設定鍵：{0}")]
>     MissingKey(&'static str),
> }
> ```
>
> ```rust
> // [延伸預告 - application] 使用 anyhow 套件
> use anyhow::{Context, Result};
> use std::fs;
>
> fn read_port(path: &str) -> Result<u16> {
>     let text = fs::read_to_string(path)
>         .with_context(|| format!("無法讀取設定檔：{}", path))?;
>     let port = text
>         .trim()
>         .parse::<u16>()
>         .context("port 欄位必須是 0～65535 的整數")?;
>     Ok(port)
> }
> ```

---

## 五、模組與專案架構：從單檔邁向像樣的專案

搞懂 Rust 專案結構，只要先抓牢下面這四個層級的關係：

```mermaid
flowchart TD
    WS["Workspace（選用）: 管理多個相關 Package，共用 Cargo.lock 與 target/"]
    PKG["Package（一個含 Cargo.toml 的專案）"]
    LIB["Library Crate: src/lib.rs（最多 1 個）"]
    MAIN["Binary Crate: src/main.rs（執行檔入口）"]
    BIN["其他 Binary Crate: src/bin/*.rs（可多個）"]
    MOD_ERR["Module: error (src/error.rs)"]
    MOD_PARSER["Module: parser (src/parser.rs)"]
    MOD_SUB["子模組範例: src/parser/helpers.rs"]

    WS --> PKG
    PKG --> LIB
    PKG --> MAIN
    PKG --> BIN
    LIB -->|"mod error;"| MOD_ERR
    LIB -->|"pub mod parser;"| MOD_PARSER
    MOD_PARSER -->|"mod helpers;"| MOD_SUB
    MAIN -->|"use mini_config::... 呼叫公開 API"| LIB
    BIN -.->|"同樣透過 use mini_config::... 呼叫"| LIB
```

### 層級名詞白話對照

- **Workspace（工作區）**：當一個大專案需要拆成多個互相關聯的 Package（例如 `core`、`cli`、`server`）時，在最外層放一個 `Cargo.toml` 寫上 `[workspace]` 與 `members = ["core", "cli", "server"]`，大家就能共用同一份 `Cargo.lock` 與 `target/` 編譯快取。新手期用單一 Package 就夠了。
- **Package（套件）**：包含一個 `Cargo.toml` 的專案單位。規則很簡單：**最多 1 個 library crate**、**任意多個 binary crate**，兩者加起來至少要有 1 個。
- **Crate（編譯單元）**：Rust 編譯器每次編譯的最小單位，分為兩種：
  - **Library crate（函式庫）**：根目錄檔案是 `src/lib.rs`，編譯出來給其他 crate 呼叫，沒有 `main()`。
  - **Binary crate（執行檔）**：根目錄檔案是 `src/main.rs`（或是 `src/bin/tool_a.rs`、`src/bin/tool_b.rs`，可用 `cargo run --bin tool_a` 分別執行）。
- **Module（模組）**：位於單一 crate 內部的命名空間與可見性邊界，從 crate root 開始長成一棵「模組樹」。

### 兩個最重要的思維差異（新手必讀！）

1. **建立 `.rs` 檔案，不會自動變成模組！**
   這點跟 Python、JS/TS、Java 完全不同。你在 `src/` 裡放了一個 `src/parser.rs`，編譯器完全不會管它，**直到你在 `src/lib.rs` 或 `src/main.rs` 明確寫下 `mod parser;`**，編譯器才會把 `src/parser.rs` 納入模組樹並編譯。
2. **同一個 Package 同時有 `src/lib.rs` 和 `src/main.rs` 時，它們是兩個獨立的 crate！**
   千萬**不要**在 `src/lib.rs` 寫了 `mod parser;`，又在 `src/main.rs` 再寫一次 `mod parser;`！這樣會讓同一份檔案被編譯兩次，產生兩個互不相容的模組與型別。正確做法是：
   - 核心邏輯與子模組全部掛在 **`src/lib.rs`** 底下。
   - **`src/main.rs`** 把自己當成外部使用者，透過 **`use 套件名稱::...;`** 呼叫 `src/lib.rs` 公開出來的 API（順帶一提，這樣第 08 章寫整合測試時也能直接測試你的 library crate）。

> **套件名稱的 `-` 與 `_` 規則**：如果在 `Cargo.toml` 寫 `name = "mini-config"`（含連字號），由於 Rust 識別字不能有 `-`，Cargo 會自動把 crate 名稱轉成底線版本 `mini_config`，因此程式碼裡必須寫 `use mini_config::...;`（寫 `mini-config` 會被當成減法）。為了避免新手混淆，本章範例直接採用 `name = "mini_config"`。

### 現代檔案組織方式（推薦 `src/foo.rs` + `src/foo/bar.rs`）

從 Rust 2018 Edition 開始，當一個模組底下還有子模組時，**推薦使用具名檔案搭配同名資料夾**，而非舊式的 `mod.rs`：

```text
src/
├── lib.rs          # crate root：宣告 mod error; pub mod parser;
├── main.rs         # binary crate：呼叫 mini_config::...
├── error.rs        # 模組 error
├── parser.rs       # 模組 parser（若要拆子模組，在裡面寫 mod helpers;）
└── parser/
    └── helpers.rs  # 子模組 parser::helpers
```

這樣做的好處是編輯器開十幾個分頁時，看到的都是 `parser.rs`、`helpers.rs`，不會滿螢幕都是分不清楚誰是誰的 `mod.rs`。另外要特別注意：**同一個模組不可以同時存在 `src/foo.rs` 和 `src/foo/mod.rs`**，否則編譯器會直接回報錯誤（`E0761`）。

### 可見性規則：預設全部私有

在 Rust 裡，模組、函式、struct、欄位、常數、方法**預設都是私有的（private）**。而且有個很貼心的「家庭隱私」直覺：**子模組看得到父模組的私有項目，但父模組看不到子模組的私有項目**。

常用可見性修飾子：

- `pub`：完全公開（前提是上層路徑也看得到，或透過 `pub use` 重新匯出）。
- `pub(crate)`：只在**目前這個 crate 內部**公開，外部呼叫者看不到（非常適合內部共用 helper）。
- `pub(super)`：只對**上一層父模組**公開。
- `pub(in crate::foo)`：只在指定祖先模組路徑內公開。

**務必記住 `pub struct` 與 `pub enum` 的關鍵差別**：

```rust
pub struct User {
    pub name: String, // 公開欄位：外部可直接讀寫
    age: u8,          // 私有欄位：即使 struct 是 pub，欄位預設仍是私有！
}

pub enum OrderStatus {
    Pending,          // pub enum 的變體預設全部公開！
    Paid(u32),        // 不能也不需要在變體前寫 `pub`
}
```

設計資料結構時，`pub struct` 把欄位留為私有其實很有用——你能強制外部必須透過 `pub fn new(...)` 建構函式或驗證方法修改資料，確保狀態永遠合法。

### 路徑、`use` 慣例與 `pub use` 重新匯出

- **三種路徑起點**：
  - `crate::...`：從目前 crate 的根（`src/lib.rs` 或 `src/main.rs`）開始算絕對路徑（最推薦、重構移動檔案時較穩）。
  - `self::...`：從目前模組開始。
  - `super::...`：從父模組開始（類似檔案系統的 `..`，在測試模組 `#[cfg(test)] mod tests` 裡常用 `use super::*;`）。
- **社群 `use` 慣例**：
  - **函式**：引入到**父模組**（例如 `use mini_config::parser;`，呼叫時寫 `parser::parse_config(...)`），一眼就能看出這不是目前檔案自己定義的函式。
  - **型別（`struct` / `enum` / `trait`）**：直接引入到**型別本身**（例如 `use mini_config::ConfigError;`）。唯一例外是同名衝突時（例如 `std::fmt::Result` 與 `std::io::Result`），這時保留父模組前綴 `fmt::Result`、`io::Result`，或用 `as` 取別名（`use std::io::Result as IoResult;`）。
  - 避免在一般程式碼使用萬用字元 `use foo::*;`，免得搞不清楚哪個名稱從哪裡來。
- **`pub use` 重新匯出（Re-export）**：
  `use` 預設只在當前檔案建立私有別名；加上 **`pub use`** 就能把深層模組裡的型別或函式「拉到 crate 根層級公開」，既方便你內部拆檔整理，又讓外部呼叫者擁有超乾淨的 API：

```rust
// src/lib.rs
mod error;          // 內部檔案架構保持私有，不暴露 `mini_config::error` 細節
pub mod parser;

pub use crate::error::ConfigError; // 外部可直接寫 `use mini_config::ConfigError;`
pub use crate::parser::Config;     // 外部可直接寫 `use mini_config::Config;`
```

---

## 六、完整可執行程式碼範例

本章提供兩份純標準庫範例：先用**單檔 `rustc` 版**暖身組合子與 `?`，再實戰**多檔專案拆分版 `mini_config`**。

### 範例 1：單檔 `rustc` 簡版（組合子、`Option`/`Result` 轉換與 `main -> Result`）

將以下內容存為 `error_basics.rs` 即可單檔編譯執行：

```rust
use std::error::Error;
use std::num::ParseIntError;

/// 將 "alice:95" 格式的字串拆解並把分數加 5 分（示範組合子與 `?` 串接）
fn parse_bonus_score(line: &str) -> Result<(String, i32), String> {
    // split_once 回傳 Option<(&str, &str)>；用 ok_or_else 轉成 Result 才能使用 `?`
    let (name, raw_score) = line
        .split_once(':')
        .ok_or_else(|| format!("缺少冒號分隔符：'{}'", line))?;

    // parse::<i32>() 回傳 Result<i32, ParseIntError>
    // 沒有自訂錯誤 enum 時，可以先用 map_err 轉成 String
    let score = raw_score
        .trim()
        .parse::<i32>()
        .map_err(|err: ParseIntError| {
            format!("分數 '{}' 不是整數：{}", raw_score.trim(), err)
        })?;

    Ok((name.trim().to_string(), score + 5))
}

/// 在回傳 Option 的函式裡使用 `?`，並示範 `.ok()` 丟棄 Result 的錯誤細節
fn extract_positive_score(line: &str) -> Option<i32> {
    let (_, raw_score) = line.split_once(':')?;
    let score = raw_score.trim().parse::<i32>().ok()?;
    if score > 0 {
        Some(score)
    } else {
        None
    }
}

fn main() -> Result<(), Box<dyn Error>> {
    let inputs = ["alice:90", "bob:abc", "charlie", "dana:-3"];

    for line in inputs {
        // 示範 match 完整處理 Ok / Err
        match parse_bonus_score(line) {
            Ok((name, score)) => println!("[成功] {} 加分後：{}", name, score),
            Err(msg) => println!("[失敗] {}", msg),
        }

        // 示範 map 與 unwrap_or_else 組合子
        let summary = extract_positive_score(line)
            .map(|s| format!("有效正分 {}", s))
            .unwrap_or_else(|| String::from("無有效正分"));
        println!("       extract_positive_score -> {}", summary);
    }

    // String 雖然沒有實作 Error，但標準庫提供了 From<String> for Box<dyn Error>，
    // 因此可以在回傳 Result<(), Box<dyn Error>> 的 main 中直接使用 `?`
    let (top_name, top_score) = parse_bonus_score("eve:95")?;
    println!("[main ?] {} 的最終分數：{}", top_name, top_score);

    Ok(())
}
```

編譯與執行指令：

```powershell
# Windows PowerShell
rustc --edition 2021 error_basics.rs; .\error_basics.exe
```

```bash
# macOS / Linux
rustc --edition 2021 error_basics.rs && ./error_basics
```

預期輸出：

```text
[成功] alice 加分後：95
       extract_positive_score -> 有效正分 90
[失敗] 分數 'abc' 不是整數：invalid digit found in string
       extract_positive_score -> 無有效正分
[失敗] 缺少冒號分隔符：'charlie'
       extract_positive_score -> 無有效正分
[成功] dana 加分後：2
       extract_positive_score -> 無有效正分
[main ?] eve 的最終分數：100
```

---

### 範例 2：多檔專案拆分實戰 `mini_config`（對應本章檢核點）

建立專案資料夾並整理成如下結構：

```powershell
# Windows PowerShell
cargo new mini_config; Set-Location mini_config
```

```bash
# macOS / Linux
cargo new mini_config && cd mini_config
```

最終目錄結構：

```text
mini_config/
├── Cargo.toml
└── src/
    ├── lib.rs      # library crate root：宣告模組、re-export、提供 load_config
    ├── error.rs    # 自訂 ConfigError enum 與 Display / Error / From 實作
    ├── parser.rs   # Config struct（私有欄位 + getter）與設定檔解析邏輯
    └── main.rs     # binary crate root：透過 use mini_config::... 呼叫公開 API
```

#### 1. `Cargo.toml`

```toml
[package]
name = "mini_config"
version = "0.1.0"
edition = "2021"
```

#### 2. `src/error.rs`

```rust
use std::error::Error;
use std::fmt;
use std::io;
use std::num::ParseIntError;

/// 設定檔載入與解析過程中可能發生的所有錯誤原因
#[derive(Debug)]
pub enum ConfigError {
    /// 檔案讀取等 I/O 失敗
    Io(io::Error),
    /// 數值欄位解析失敗（例如 port 不是合法的 u16）
    ParseInt(ParseIntError),
    /// 找不到必要的設定鍵（示範 Option 透過 ok_or 轉成 Result）
    MissingKey(&'static str),
    /// 設定檔某一行格式不正確（找不到 `=`）
    InvalidLine { line: usize, content: String },
}

impl fmt::Display for ConfigError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Io(err) => write!(f, "讀取設定檔失敗：{}", err),
            Self::ParseInt(err) => write!(f, "數值解析失敗：{}", err),
            Self::MissingKey(key) => write!(f, "缺少必要設定鍵：{}", key),
            Self::InvalidLine { line, content } => {
                write!(f, "第 {} 行格式錯誤（找不到 '='）：{}", line, content)
            }
        }
    }
}

impl Error for ConfigError {
    fn source(&self) -> Option<&(dyn Error + 'static)> {
        match self {
            // &io::Error 與 &ParseIntError 會自動向上轉型為 &(dyn Error + 'static)
            Self::Io(err) => Some(err),
            Self::ParseInt(err) => Some(err),
            Self::MissingKey(_) | Self::InvalidLine { .. } => None,
        }
    }
}

// 實作 From 後，`?` 就能自動將 io::Error 轉為 ConfigError::Io
impl From<io::Error> for ConfigError {
    fn from(err: io::Error) -> Self {
        Self::Io(err)
    }
}

// 實作 From 後，`?` 就能自動將 ParseIntError 轉為 ConfigError::ParseInt
impl From<ParseIntError> for ConfigError {
    fn from(err: ParseIntError) -> Self {
        Self::ParseInt(err)
    }
}
```

> **小技巧**：上面為了讓只用 `{}` 印錯誤時也能看到完整原因，`Display` 把底層錯誤文字也印了出來；在實務專案搭配 `source()` 鏈式列印時，常會讓外層 `Display` 只寫簡短摘要（例如 `"讀取設定檔失敗"`），避免同一句底層訊息被印兩次。

#### 3. `src/parser.rs`

```rust
use crate::error::ConfigError;

/// 應用程式設定
/// 注意：即使 struct 本身是 pub，欄位預設仍是私有，因此透過公開方法提供唯讀存取
#[derive(Debug, PartialEq, Eq)]
pub struct Config {
    host: String,
    port: u16,
    debug: bool,
}

impl Config {
    pub fn host(&self) -> &str {
        &self.host
    }

    pub fn port(&self) -> u16 {
        self.port
    }

    pub fn debug(&self) -> bool {
        self.debug
    }
}

/// 私有輔助函式：對外不可見，只有 parser 模組內部能呼叫
fn parse_line(line_no: usize, raw_line: &str) -> Result<(&str, &str), ConfigError> {
    let (key, value) = raw_line
        .split_once('=')
        .ok_or_else(|| ConfigError::InvalidLine {
            line: line_no,
            content: raw_line.to_string(),
        })?;

    Ok((key.trim(), value.trim()))
}

/// 將設定檔文字內容解析成 Config 結構
pub fn parse_config(content: &str) -> Result<Config, ConfigError> {
    let mut host: Option<String> = None;
    let mut port: Option<u16> = None;
    let mut debug = false;

    for (idx, raw_line) in content.lines().enumerate() {
        let trimmed = raw_line.trim();
        // 跳過空白行與 `#` 開頭的註解行
        if trimmed.is_empty() || trimmed.starts_with('#') {
            continue;
        }

        let (key, value) = parse_line(idx + 1, trimmed)?;
        match key {
            "host" => {
                if !value.is_empty() {
                    host = Some(value.to_string());
                }
            }
            "port" => {
                // value.parse::<u16>() 回傳 Result<u16, ParseIntError>
                // `?` 會透過 From<ParseIntError> 自動轉成 ConfigError::ParseInt
                let parsed_port = value.parse::<u16>()?;
                port = Some(parsed_port);
            }
            "debug" => {
                debug = value == "true";
            }
            // 其餘未知設定鍵暫時忽略
            _ => {}
        }
    }

    // Option<T> 不能直接用 `?` 搭配 Result 回傳，需先以 .ok_or(...) 轉型
    let host = host.ok_or(ConfigError::MissingKey("host"))?;
    let port = port.ok_or(ConfigError::MissingKey("port"))?;

    Ok(Config { host, port, debug })
}
```

#### 4. `src/lib.rs`

```rust
// 顯式宣告模組：告訴編譯器去載入 src/error.rs 與 src/parser.rs
// error 模組維持私有，外部不需要知道內部檔案叫 error.rs
mod error;
pub mod parser;

// 重新匯出（re-export）：在 crate 根層級提供乾淨的公開型別
pub use crate::error::ConfigError;
pub use crate::parser::Config;

use std::fs;

/// 從檔案路徑讀取並解析設定檔
pub fn load_config(path: &str) -> Result<Config, ConfigError> {
    // fs::read_to_string 回傳 Result<String, io::Error>
    // `?` 會透過 From<io::Error> 自動轉成 ConfigError::Io
    let content = fs::read_to_string(path)?;
    parser::parse_config(&content)
}
```

#### 5. `src/main.rs`

```rust
use std::error::Error;

// 關鍵：main.rs 是獨立的 binary crate，必須透過套件名稱呼叫 lib.rs 的公開 API，
// 絕對不要在這裡再寫一次 `mod error;` 或 `mod parser;`！
use mini_config::ConfigError;

/// 印出人類可讀的錯誤訊息、底層原因與修正建議
fn print_error(label: &str, err: &ConfigError) {
    println!("[{}] {}", label, err);

    // 呼叫 std::error::Error::source() 追蹤底層錯誤原因
    if let Some(cause) = err.source() {
        println!("  └─ 底層原因：{}", cause);
    }

    // 因為是強型別的自訂 enum，呼叫端可以用 match 做出精確的處理邏輯
    match err {
        ConfigError::MissingKey(key) => {
            println!("  └─ 處理建議：請在設定檔補上 `{}` 欄位", key);
        }
        ConfigError::ParseInt(_) => {
            println!("  └─ 處理建議：port 必須是 0～65535 的整數");
        }
        ConfigError::InvalidLine { line, .. } => {
            println!("  └─ 處理建議：請檢查第 {} 行的 `key = value` 語法", line);
        }
        ConfigError::Io(_) => {
            println!("  └─ 處理建議：請確認檔案路徑是否存在且有讀取權限");
        }
    }
}

fn main() -> Result<(), Box<dyn Error>> {
    let valid = "\
# 伺服器設定
host = 127.0.0.1
port = 8080
debug = true
";

    // 正常情況：ConfigError 實作了 Error trait，可以直接用 `?` 轉成 Box<dyn Error>
    let cfg = mini_config::parser::parse_config(valid)?;
    println!(
        "解析成功 -> host: {}, port: {}, debug: {}",
        cfg.host(),
        cfg.port(),
        cfg.debug()
    );

    // 刻意示範三種解析錯誤
    let cases = [
        ("缺少 '='", "host: 127.0.0.1"),
        ("port 溢位", "host = 127.0.0.1\nport = 99999"),
        ("缺少必要鍵", "host = 127.0.0.1\ndebug = true"),
    ];

    for (label, raw) in cases {
        if let Err(err) = mini_config::parser::parse_config(raw) {
            print_error(label, &err);
        }
    }

    // 示範讀取不存在的檔案 -> 觸發 From<io::Error>
    if let Err(err) = mini_config::load_config("not_found.conf") {
        print_error("找不到檔案", &err);
    }

    Ok(())
}
```

執行指令（Windows PowerShell 與 macOS / Linux 相同）：

```bash
cargo run
```

預期輸出（倒數第 2、3 行的系統 I/O 訊息會依作業系統語系略有差異，例如 Windows 中文環境會顯示 `系統找不到指定的檔案。 (os error 2)`）：

```text
解析成功 -> host: 127.0.0.1, port: 8080, debug: true
[缺少 '='] 第 1 行格式錯誤（找不到 '='）：host: 127.0.0.1
  └─ 處理建議：請檢查第 1 行的 `key = value` 語法
[port 溢位] 數值解析失敗：number too large to fit in target type
  └─ 底層原因：number too large to fit in target type
  └─ 處理建議：port 必須是 0～65535 的整數
[缺少必要鍵] 缺少必要設定鍵：port
  └─ 處理建議：請在設定檔補上 `port` 欄位
[找不到檔案] 讀取設定檔失敗：No such file or directory (os error 2)
  └─ 底層原因：No such file or directory (os error 2)
  └─ 處理建議：請確認檔案路徑是否存在且有讀取權限
```

---

## 七、常見編譯錯誤與解法

本章最常碰到的編譯錯誤幾乎都圍繞「**可見性預設私有**」、「**檔案沒用 `mod` 掛上**」與「**`?` 轉型規則**」。

### 1. `E0603`：項目或模組是私有的，無法從外部存取

```text
error[E0603]: function `parse_line` is private
 --> src/main.rs:5:34
  |
5 |     let _ = mini_config::parser::parse_line(1, "a=b");
  |                                  ^^^^^^^^^^ private function
```

- **白話翻譯**：Rust 預設什麼都鎖起來不給外人看；你試圖存取的函式或模組沒有標上 `pub`。
- **錯誤寫法 vs 正確寫法**：

```rust
// ❌ src/parser.rs：少了 pub
fn parse_line(line_no: usize, raw_line: &str) -> Result<(&str, &str), ConfigError> { /* ... */ }

// ✅ src/main.rs 與 src/lib.rs 是不同 crate，要對 main.rs 開放必須加上 pub（pub(crate) 只限 lib.rs 內部使用）
pub fn parse_line(line_no: usize, raw_line: &str) -> Result<(&str, &str), ConfigError> { /* ... */ }
```

### 2. `E0616`：`pub struct` 的欄位預設私有

```text
error[E0616]: field `port` of struct `Config` is private
 --> src/main.rs:6:24
  |
6 |     println!("{}", cfg.port);
  |                        ^^^^ private field
```

- **白話翻譯**：就算你在 `struct` 前面寫了 `pub`，裡面的每個欄位預設還是鎖起來的！
- **錯誤寫法 vs 正確寫法**：

```rust
// ❌ 外部寫 cfg.port 會報 E0616
pub struct Config {
    port: u16,
}

// ✅ 解法 A：改用公開方法讀取（保留封裝，推薦）
println!("{}", cfg.port());

// ✅ 解法 B：如果這個欄位本來就允許外部隨意讀寫，替欄位加上 pub
pub struct Config {
    pub port: u16,
}
```

### 3. `E0277`：使用 `?` 但無法自動轉換錯誤型別（或 `main` 回傳 `()`）

```text
error[E0277]: `?` couldn't convert the error to `ConfigError`
 --> src/parser.rs:61:55
   |
61 |                 let parsed_port = value.parse::<u16>()?;
   |                                   --------------------^ the trait `From<ParseIntError>` is not implemented for `ConfigError`
```

- **白話翻譯**：`?` 想幫你把 `ParseIntError` 轉成 `ConfigError`，但它找不到轉換規則（`From` 實作）。
- **另一種超常見的 `E0277`**：直接在預設的 `fn main()`（回傳 `()`）裡寫 `fs::read_to_string("a.txt")?;`，編譯器會提示 `?` 只能在回傳 `Result` / `Option`（或實作 `FromResidual` 的型別）的函式中使用。
- **錯誤寫法 vs 正確寫法**：

```rust
// ❌ 情況 A：沒實作 From<ParseIntError> 也沒用 map_err
let parsed_port = value.parse::<u16>()?;

// ✅ 替 ConfigError 實作 From<ParseIntError>，或單點用 map_err 轉換
let parsed_port = value
    .parse::<u16>()
    .map_err(ConfigError::ParseInt)?; // tuple enum 變體本身就是建構函式！

// ❌ 情況 B：main 沒有宣告回傳 Result
fn main() {
    let _ = std::fs::read_to_string("a.txt")?;
}

// ✅ 把 main 改為回傳 Result<(), Box<dyn std::error::Error>>
fn main() -> Result<(), Box<dyn std::error::Error>> {
    let _ = std::fs::read_to_string("a.txt")?;
    Ok(())
}
```

### 4. `E0432`：找不到匯入的模組或名稱（`unresolved import`）

```text
error[E0432]: unresolved import `mini_config::parser`
 --> src/main.rs:3:5
  |
3 | use mini_config::parser;
  |     ^^^^^^^^^^^^^^^^^^^ could not find `parser` in `mini_config`
```

- **白話翻譯**：你在 `use` 裡喊了一個名稱，但編譯器在模組樹裡根本沒看到它——最常見原因是**建了 `src/parser.rs` 卻忘了在 `src/lib.rs` 寫 `pub mod parser;`**，或是把 `Cargo.toml` 裡的連字號套件名照抄到 `use` 裡。
- **錯誤寫法 vs 正確寫法**：

```rust
// ❌ 只建立了 src/parser.rs，但 src/lib.rs 沒宣告模組

// ✅ 在 src/lib.rs 明確掛載並公開
pub mod parser;
```

### 5. `E0432`：子模組裡的路徑少了 `crate::`

```text
error[E0432]: unresolved import `error`
 --> src/parser.rs:1:5
  |
1 | use error::ConfigError;
  |     ^^^^^
```

- **白話翻譯**：在子模組 `src/parser.rs` 裡直接寫 `error::ConfigError`，Rust 會以為 `error` 是同層外部套件或當前模組的子模組，找不到它。
- **錯誤寫法 vs 正確寫法**：

```rust
// ❌ src/parser.rs：少了 crate:: 或 super:: 前綴
use error::ConfigError;

// ✅ 從 crate root 起算（推薦），或使用 super::
use crate::error::ConfigError;
```

### 6. `E0308` / `E0277`：把 `Result` 和 `Option` 混用

```text
error[E0308]: mismatched types
 --> src/parser.rs:10:5
   |
8  | fn find_host(line: &str) -> Result<(&str, &str), ConfigError> {
   |                             --------------------------------- expected `Result<(&str, &str), ConfigError>` because of return type
9  |     let pair = line.split_once('=');
10 |     pair
   |     ^^^^ expected `Result<(&str, &str), ConfigError>`, found `Option<(&str, &str)>`
```

- **白話翻譯**：回傳 `Result` 的函式不能直接回傳 `Option`（或 `None`），會報 `E0308` 型別不符；若直接在 `Result` 函式裡對 `Option` 寫 `?`，新版編譯器會報 `E0277`（`?` 無法在回傳 `Result` 的函式中用於 `Option`）。兩種盒子代表不同語意，必須明確轉換。
- **錯誤寫法 vs 正確寫法**：

```rust
// ❌ 在回傳 Result 的函式裡直接對 Option 用 `?` 或直接回傳 Option
fn find_host(line: &str) -> Result<(&str, &str), ConfigError> {
    let pair = line.split_once('=')?;
    Ok(pair)
}

// ✅ 用 .ok_or(...) / .ok_or_else(...) 把 Option 明確轉成 Result
fn find_host(line: &str) -> Result<(&str, &str), ConfigError> {
    let pair = line
        .split_once('=')
        .ok_or_else(|| ConfigError::InvalidLine {
            line: 1,
            content: line.to_string(),
        })?;
    Ok(pair)
}
```

### 7. `E0761`：同時存在 `foo.rs` 與 `foo/mod.rs`

```text
error[E0761]: file for module `parser` found at both "src/parser.rs" and "src/parser/mod.rs"
```

- **白話翻譯**：你把舊式寫法（`src/parser/mod.rs`）和現代寫法（`src/parser.rs`）混在一起了，編譯器不知道該載入哪一份。
- **解法**：同一層模組二選一，**推薦刪掉 `src/parser/mod.rs`**，統一保留 `src/parser.rs` + `src/parser/helpers.rs`。

---

## 八、Rustlings 與 Exercism 對應練習提示

### Rustlings 必做題組

- **`modules`**（例如 `modules1`～`modules3`，實際題號可能隨 Rustlings 版本微調）：
  - 破題方向：第一時間檢查缺了哪個 **`pub`**；遇到路徑很長的標準庫項目（例如時間 API `SystemTime`），試著用 `use` 一次引入；遇到外部想呼叫深層子模組的項目，想想看是否該在父模組加上 **`pub use`** 重新匯出。
- **`error_handling`**（例如 `errors1`～`errors6`）：
  - 破題方向：練習把原本回傳 `Option`（沒有失敗原因）的函式改成 `Result<T, String>`；善用 `?` 取代冗長 `match`；嘗試讓 `main()` 回傳 `Result<(), Box<dyn Error>>`（或 `ParseIntError`）；最後一關通常會考「自訂錯誤 `enum` 搭配 `map_err` 或 `From`」把多種錯誤原因合併起來，做法跟本章的 `mini_config` 幾乎一模一樣！

### Exercism 延伸練習

完成 Rustlings 後，推薦前往 [Exercism — Rust Track](https://exercism.org/tracks/rust) 挑選這幾類主題練習：

- 帶有輸入驗證與自訂錯誤 `enum` 的解析題（練習何時該回傳 `Err(MyError::...)` 而不是 `panic!`）。
- 規模稍大的小工具題（主動練習拆成私有輔助函式與乾淨的 `pub` API，並對比社群高評分解怎麼使用 `map_err`、`ok_or` 與 `?`）。

---

## 九、章末自我檢核題

先自己思考（或動手寫），再展開答案核對。

**第 1 題（觀念）**：什麼情況適合用 `panic!` / `expect()`，什麼情況應該回傳 `Result<T, E>`？為什麼函式庫（`src/lib.rs`）通常不該隨意呼叫 `unwrap()`？

**參考解答與解析**

- **該用 `panic!` / `expect()`**：代表程式出現不可恢復的 bug、違反內部不變量，或是已經能從邏輯上保證一定成功的情況（例如硬編碼且確認合法的正規表達式或 IP 位址，搭配 `expect("說明原因")`），以及測試與原型階段。
- **該用 `Result<T, E>`**：任何「外部輸入或環境本來就可能失敗」的情況，例如讀檔、解析使用者文字、網路請求、缺乏設定鍵。
- **函式庫不該隨便 `unwrap()`**：函式庫不知道上層應用程式想怎麼處理失敗（重試、降級預設值、記錄錯誤還是結束程式），直接 `unwrap()` 會奪走呼叫端的控制權，甚至害整個伺服器行程崩潰。

**第 2 題（觀念）**：`?` 運算子背後實際做了哪兩件事？為什麼在預設的 `fn main()` 裡寫 `std::fs::read_to_string("a.txt")?;` 會編譯失敗？怎麼修？

**參考解答與解析**

- `?` 在 `Result` 上等效展開為：
  1. 若為 `Ok(val)`，取出 `val` 繼續往下執行。
  2. 若為 `Err(err)`，**先呼叫 `From::from(err)` 做錯誤型別自動轉換**，再立刻 `return Err(...)` 提早結束函式。
- 預設 `fn main()` 的回傳型別是 `()`（unit type），不符合 `?` 需要的 `Result` / `Option`（`E0277`），因此編譯失敗。
- 修法：把簽名改為 `fn main() -> Result<(), Box<dyn std::error::Error>>`，並在函式結尾補上 `Ok(())`；或者改在 `main` 裡用 `match` / `if let Err(e)` 明確處理錯誤。

**第 3 題（觀念）**：假設你在 `src/user.rs` 定義了 `pub struct User { name: String, age: u8 }` 和 `pub enum Role { Admin, Member }`。外部 crate 能不能直接讀取 `user.name`？能不能直接寫 `Role::Admin`？為什麼？

**參考解答與解析**

- **不能**直接讀取 `user.name`（會觸發 `E0616`）：`pub struct` 只公開型別本身，它的**欄位預設仍是私有**，除非個別欄位加上 `pub` 或提供公開的 getter 方法。
- **可以**直接寫 `Role::Admin`：`pub enum` 的**所有變體預設全部公開**，不需要也不能在變體前面寫 `pub`。
- 背後設計：struct 的欄位常常有連動不變量（例如 `age` 不能是負數或要跟其他欄位同步），預設私有有助於封裝保護；而 enum 的價值就在於外部能 `match` 它的所有變體，如果變體私有，外界反而沒辦法正常使用它。

**第 4 題（觀念）**：你在 `src/` 下新增了 `src/helper.rs` 並寫好 `pub fn greet() {}`，為什麼編譯器完全不檢查它？又為什麼同一個 package 同時有 `src/lib.rs` 與 `src/main.rs` 時，不該在 `src/main.rs` 再寫一次 `mod helper;`？

**參考解答與解析**

- Rust 的**檔案不會自動成為模組**，編譯器只會從 crate root（`src/lib.rs` 或 `src/main.rs`）出發，順著 `mod` 宣告展開模組樹；沒有寫 `mod helper;`，`src/helper.rs` 就根本不會被編譯。
- 在同一個 package 裡，`src/lib.rs` 與 `src/main.rs` 是**兩個獨立的 crate**。如果在兩邊都寫 `mod helper;`，同一份檔案會被當成兩個不同的模組分別編譯兩次（產生不相容的型別與重複工作）。正確做法是把 `pub mod helper;` 放在 `src/lib.rs`，再由 `src/main.rs` 使用 `use 套件名稱::helper;` 呼叫。

**第 5 題（觀念）**：若 `Cargo.toml` 設定 `name = "my-cli-tool"`，在 `src/main.rs` 裡要怎麼引入 `src/lib.rs` 公開出來的 `run` 函式？

**參考解答與解析**

Rust 識別字不允許連字號 `-`，Cargo 會自動將 crate 名稱轉成底線版本 `my_cli_tool`，因此在 `src/main.rs` 中應呼叫 **`my_cli_tool::run()`**（寫 `my-cli-tool::run()` 會是語法錯誤）。如果要遵循函式 `use` 慣例，直接寫 `my_cli_tool::run()` 最清楚。

**第 6 題（實作挑戰）**：請實作一個函式 `fn parse_port(input: &str) -> Result<u16, String>`，安全取出 `"host:8080"` 冒號後面的連接埠並轉成 `u16`。遇到缺少冒號或非合法 `u16` 數字時回傳 `Err(String)`，過程中不得使用 `unwrap()` 或 `expect()`。

**參考解答與解析**

```rust
fn parse_port(input: &str) -> Result<u16, String> {
    // split_once 回傳 Option，用 ok_or_else 轉成 Result 才能串接 `?`
    let (_, raw_port) = input
        .split_once(':')
        .ok_or_else(|| String::from("格式錯誤：缺少 ':'"))?;

    // parse::<u16>() 回傳 Result<u16, ParseIntError>，用 map_err 轉成 String
    raw_port
        .trim()
        .parse::<u16>()
        .map_err(|err| format!("port 解析失敗：{}", err))
}
```

如果字串包含多個冒號（例如 IPv6 位址），實務上可改用 `rsplit_once(':')` 從右邊切開。

**第 7 題（實作挑戰：API 設計）**：假設你的 library crate 名叫 `my_http`，內部有以下兩個模組檔案：
- `src/network/client.rs`（內含 `pub struct Client`）
- `src/network/errors.rs`（內含 `pub enum NetError`）

你希望外部使用者只要寫 `use my_http::{Client, NetError};` 就能直接使用，不必寫冗長的 `my_http::network::client::Client`。請寫出 `src/lib.rs` 與 `src/network.rs` 的關鍵宣告。

**參考解答與解析**

`src/network.rs`（使用現代模組結構，不用 `mod.rs`）：

```rust
pub mod client;
pub mod errors;
```

`src/lib.rs`：

```rust
// network 模組保持私有，不強迫外部理解內部資料夾結構
mod network;

// 使用 pub use 重新匯出到 crate 根層級
pub use crate::network::client::Client;
pub use crate::network::errors::NetError;
```

另一種等價寫法是在 `src/network.rs` 內先 `pub use self::client::Client; pub use self::errors::NetError;`（並讓 `client` / `errors` 維持私有），再由 `src/lib.rs` 寫 `pub use crate::network::{Client, NetError};`。兩種都能讓外部使用者取得乾淨的 `use my_http::{Client, NetError};`。

---

## 十、免費資源與延伸閱讀

- [The Rust Programming Language（The Book）](https://doc.rust-lang.org/book/) — **第 7 章**（Managing Growing Projects with Packages, Crates, and Modules）與 **第 9 章**（Error Handling）：本章所有規則與慣例最權威的參考來源，特別推薦細讀第 7.4 節 `use` 慣例與第 9.3 節「何時該 `panic!`、何時該回傳 `Result`」。
- [Rust 語言聖經（Rust Course）](https://github.com/sunface/rust-course) — **錯誤處理**與**套件管理（Package / Crate / Module）**章節：（簡體中文）概念講解非常細緻，包含豐富的圖示與 `thiserror` / `anyhow` 實戰延伸，適合讀完本章後想看更多案例時翻閱。

上一章：[第 03 章：結構、列舉與模式匹配](#/languages/rust/ch03-structs-enums)｜目錄：[Rust.md](#/languages/rust/overview)｜下一章：[第 05 章：泛型、Trait 與生命週期](#/languages/rust/ch05-generics-traits-lifetimes)
