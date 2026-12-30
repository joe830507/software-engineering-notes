# Rust 系統化免費自學教材大綱

這份大綱整合了官方與社群維護的優質免費資源，設計給**已有至少一種程式語言基礎、想用系統化方式從零攻克 Rust** 的學習者。每個章節皆以淺白語言說明核心學習目標、對應的免費教材與動手練習，建議搭配本機環境與終端機逐步完成。

> **目錄結構約定**：本檔案位於 `docs/Rust.md`，各章節詳細教學材料也統一放在 `docs/` 資料夾底下。

---

## 章節總覽與對應檔案規劃

| 章節 | 主題 | 對應產出檔案 | 核心門檻與重點 |
| :--- | :--- | :--- | :--- |
| 第 01 章 | 環境建置與基本語法體感 | [ch01-basics.md](#/languages/rust/ch01-basics) | 安裝工具鏈、變數不可變預設、型別與流程控制 |
| 第 02 章 | 所有權、借用與切片 | [ch02-ownership.md](#/languages/rust/ch02-ownership) | 記憶體管理核心思維、Move 語意、借用檢查器 |
| 第 03 章 | 結構、列舉與模式匹配 | [ch03-structs-enums.md](#/languages/rust/ch03-structs-enums) | 資料建模、`Option` 取代 null、`match` 窮舉檢查 |
| 第 04 章 | 錯誤處理、模組與專案架構 | [ch04-errors-modules.md](#/languages/rust/ch04-errors-modules) | `Result` 與 `?` 運算子、Crate / Module 組織 |
| 第 05 章 | 泛型、Trait 與生命週期 | [ch05-generics-traits-lifetimes.md](#/languages/rust/ch05-generics-traits-lifetimes) | 零成本抽象、組合優於繼承、標註參考存活範圍 |
| 第 06 章 | 常用集合、閉包與迭代器 | [ch06-collections-iterators.md](#/languages/rust/ch06-collections-iterators) | `Vec`/`HashMap`、函式式資料處理管線 |
| 第 07 章 | 智慧指標與無懼並行 | [ch07-smart-pointers-concurrency.md](#/languages/rust/ch07-smart-pointers-concurrency) | `Box`/`Rc`/`Arc`/`Mutex`、執行緒安全保證 |
| 第 08 章 | 非同步程式設計、測試與專案實戰 | [ch08-async-testing-projects.md](#/languages/rust/ch08-async-testing-projects) | `async/await`、單元與整合測試、地道設計模式 |

---

## 第 01 章：環境建置與基本語法體感（`docs/ch01-basics.md`）

### 這一段該學什麼（淺白說明）
這章先不急著背規則，目標是把環境裝好、跑起第一個程式，並且習慣 Rust 最表層的「反直覺小設計」：
- **工具鏈分工**：搞懂 `rustup`（管 Rust 版本）、`rustc`（編譯器）跟 `cargo`（套件管理＋建置＋測試一條龍工具）各自做什麼。
- **預設不可變（Immutable by default）**：在 Rust 裡宣告 `let x = 5;` 之後就不能改值，真的要改得明確寫 `mut`。這樣看程式碼時一眼就知道哪裡會變。
- **陳述句與表達式（Expressions）**：Rust 裡很多東西（例如 `if` 區塊、大括號區塊）都能直接算出一個值回傳，函式最後一行不加分號就是回傳值。
- **基本控制流**：熟練 `loop`、`while`、`for`（尤其是搭配範圍 `0..5`）的寫法。

### 對應免費資源
- [Tour of Rust（繁體中文）](https://tourofrust.com/00_zh-tw.html)（第 1～2 章快速建立體感）
- [Comprehensive Rust 繁中版](https://google.github.io/comprehensive-rust/zh-TW/)（Day 1 上半段）
- [Rust Playground](https://play.rust-lang.org/)

### 動手練習與檢核點
- 在本機跑通 `cargo new hello-rust && cargo run`。
- 完成 **Rustlings** 的 `intro`、`variables`、`functions`、`if` 題組。

---

## 第 02 章：所有權、借用與切片（`docs/ch02-ownership.md`）

### 這一段該學什麼（淺白說明）
這是 Rust 最核心、也最容易讓新手撞牆的章節，但它其實就圍繞三個超直覺的「記憶體清潔規則」：
- **為什麼需要所有權**：Rust 沒有垃圾回收器（GC），也不像 C/C++ 要你手動 `free`。它改用編譯期檢查：每一塊記憶體同一時間只能有一個「主人（Owner）」，主人離開大括號作用域時，記憶體自動歸還。
- **移動（Move）與複製（Copy）**：像 `String` 這種放在 Heap 的資料，賦值給別人後原本的變數就失效了（避免兩個人重複釋放）；簡單數字如 `i32` 則直接複製。
- **借用（Borrowing）規則**：不想把東西送人，就用 `&` 借給別人看（不可變參考，可以同時借給很多人），或用 `&mut` 借給別人改（可變參考，同一時間只能借給一個人，防止資料搶寫）。
- **切片（Slice）**：不用複製整份字串或陣列，直接拿一段連續記憶體的「唯讀視窗」（例如 `&str`、`&[i32]`）。

### 對應免費資源
- [布朗大學互動版 The Book](https://rust-book.cs.brown.edu/) 第 4 章（強烈建議看它的記憶體箭頭圖解）
- [rust-lang.tw 繁中版](https://rust-lang.tw/book-tw/) 第 4 章
- YouTube：[Let's Get Rusty](https://www.youtube.com/@letsgetrusty/playlists) — `Memory Management` 播放清單

### 動手練習與檢核點
- 完成 **Rustlings** 的 `move_semantics` 題組，並學會「不靠無腦 `.clone()`」修好所有權錯誤。
- 能夠用自己的話解釋：`String` 和 `&str` 差在哪？為什麼不能同時持有不可變參考跟可變參考？

---

## 第 03 章：結構、列舉與模式匹配（`docs/ch03-structs-enums.md`）

### 這一段該學什麼（淺白說明）
搞懂記憶體規則後，這章要學怎麼用 Rust 的型別系統把現實世界的資料描述清楚：
- **Struct 與方法**：用 `struct` 打包欄位，再用 `impl` 區塊替它加上行為（函式）。
- **強大的 Enum**：Rust 的列舉不只是數字常數，每個變體都可以自己帶不同型別的資料，非常適合用來描述「狀態機」。
- **沒有 `null`，只有 `Option<T>`**：Rust 刻意拿掉空指標，任何「可能有值、也可能沒有」的東西都包在 `Option` 裡，逼你在編譯期處理 `None` 的情況。
- **`match` 與 `if let`**：用 `match` 拆解 `Enum` 時，編譯器會強制你把所有可能都寫完（窮舉檢查），未來多加一種狀態也不會漏改。

### 對應免費資源
- [The Rust Programming Language（The Book）](https://doc.rust-lang.org/book/) 第 5～6 章
- [Rust by Example](https://doc.rust-lang.org/rust-by-example/) — `Custom Types` 與 `Flow of Control`

### 動手練習與檢核點
- 完成 **Rustlings** 的 `structs`、`enums`、`options` 題組。
- 練習用 `Enum` 定義一個簡易狀態機（例如訂單狀態：待付款、已出貨含追蹤碼、已取消含原因），並用 `match` 處理所有狀態。

---

## 第 04 章：錯誤處理、模組與專案架構（`docs/ch04-errors-modules.md`）

### 這一段該學什麼（淺白說明）
這章讓你寫的程式從「練習題」跨入「像樣的專案」：
- **錯誤處理沒有 try-catch**：把錯誤分成「不能恢復直接當掉（`panic!`）」跟「預期可能發生要回報處理（`Result<T, E>`）」。
- **`?` 運算子**：遇到 `Result` 成功就取出值、失敗就立刻往上層 `return Err(...)`，讓錯誤傳遞寫起來像一般直覺流程一樣乾淨。
- **模組系統**：搞懂 `Package`（整個 `Cargo.toml` 專案）、`Crate`（編譯單元，函式庫或執行檔）和 `mod` / `use` / `pub`（控制哪些東西對外公開）。

### 對應免費資源
- [The Rust Programming Language（The Book）](https://doc.rust-lang.org/book/) 第 7 章、第 9 章
- [Rust 語言聖經（Rust Course）](https://github.com/sunface/rust-course) — 錯誤處理與套件管理章節

### 動手練習與檢核點
- 完成 **Rustlings** 的 `modules`、`error_handling` 題組。
- 把前面寫過的小程式拆成 `src/lib.rs`（核心邏輯）與 `src/main.rs`（入口點），並自己設計一個包含多種錯誤原因的 `enum`。

---

## 第 05 章：泛型、Trait 與生命週期（`docs/ch05-generics-traits-lifetimes.md`）

### 這一段該學什麼（淺白說明）
這章是 Rust 抽象能力的靈魂，學完就能看懂絕大多數開源套件的函式簽名：
- **泛型（Generics）**：寫一份邏輯同時支援多種型別，而且 Rust 編譯時會自動特化展開，**沒有執行期效能損耗**。
- **Trait 系統**：你可以先把它想成 Java/Go 的介面（Interface），但更靈活——能替別人寫好的型別加上自己的 Trait，也用來實現「組合優於繼承」。
- **常見標準 Trait**：看懂 `Debug`、`Clone`、`Copy`、`Display`、`PartialEq`、`From`/`Into` 各自在幹嘛，以及 `#[derive(...)]` 怎麼幫你省工。
- **生命週期（Lifetimes，`'a`）**：它**不會**延長任何資料的存活時間，只是拿來跟編譯器承諾：「這個回傳的參考，活得不會比傳進來的參數還要久」，避免出現懸空指標。

### 對應免費資源
- [布朗大學互動版 The Book](https://rust-book.cs.brown.edu/) 第 10 章
- [Easy Rust](https://dhghomon.github.io/easy_rust/Chapter_1.html)（泛型與生命週期白話解說）
- [100 Exercises To Learn Rust](https://rust-exercises.com/) — Traits 與 Generics 相關單元

### 動手練習與檢核點
- 完成 **Rustlings** 的 `generics`、`traits`、`lifetimes` 題組。
- 能夠手寫一個回傳 `&str` 的函式（例如 `longest<'a>(x: &'a str, y: &'a str) -> &'a str`），並解釋為什麼某些情況下編譯器能自動省略生命週期標註。

---

## 第 06 章：常用集合、閉包與迭代器（`docs/ch06-collections-iterators.md`）

### 這一段該學什麼（淺白說明）
學完這章，你寫 Rust 的手感和簡潔度會大幅提升：
- **常用集合**：`Vec<T>`（動態陣列）、`HashMap<K, V>`（雜湊表，重點學好超方便的 `.entry()` API），以及深入理解 UTF-8 字串處理。
- **閉包（Closures）**：可以捕捉外部環境變數的匿名函式，看懂 `Fn`、`FnMut`、`FnOnce` 分別對應「借來讀、借來改、拿走所有權」。
- **迭代器（Iterators）**：用 `.iter()`、`.map()`、`.filter()`、`.fold()`、`.collect()` 串起資料處理管線。在 Rust 裡，迭代器鏈既好讀又通常跟手寫 `for` 迴圈一樣快（甚至更快）。

### 對應免費資源
- [The Rust Programming Language（The Book）](https://doc.rust-lang.org/book/) 第 8 章、第 13 章
- [Exercism — Rust Track](https://exercism.org/tracks/rust)（非常適合用來練習迭代器寫法並對比社群高評分解）

### 動手練習與檢核點
- 完成 **Rustlings** 的 `vecs`、`hashmaps`、`strings`、`iterators`、`clippy` 題組。
- 試著把一段有兩層巢狀迴圈的資料過濾程式，改寫成一條清楚的迭代器鏈。

---

## 第 07 章：智慧指標與無懼並行（`docs/ch07-smart-pointers-concurrency.md`）

### 這一段該學什麼（淺白說明）
前面都是單一所有權、單執行緒的規則；這章學怎麼在安全的前提下「放寬限制」與「安全地跑多執行緒」：
- **智慧指標**：
  - `Box<T>`：把資料放上 Heap（例如遞迴資料結構）。
  - `Rc<T>` / `Arc<T>`：讓一塊資料有多個主人（計數歸零才釋放），後者是跨執行緒安全的原子版本。
  - `RefCell<T>` / `Mutex<T>`：內部可變性，讓檢查延後到執行期或加上鎖保護。
- **無懼並行（Fearless Concurrency）**：Rust 的型別系統直接靠 `Send`（可安全移交給別的執行緒）與 `Sync`（可安全跨執行緒共享參考）兩個 Trait，在編譯期就幫你擋掉絕大多數 Data Race。
- **執行緒通訊**：學會用 `std::thread::spawn`、Channel（`mpsc`）傳遞訊息，以及用 `Arc<Mutex<T>>` 共享狀態。

### 對應免費資源
- [The Rust Programming Language（The Book）](https://doc.rust-lang.org/book/) 第 15 章、第 16 章
- [Comprehensive Rust 繁中版](https://google.github.io/comprehensive-rust/zh-TW/) — Concurrency 單元

### 動手練習與檢核點
- 完成 **Rustlings** 的 `smart_pointers`、`threads` 題組。
- 實作一個小範例：開 4 個執行緒一起對同一個計數器做加法（使用 `Arc<Mutex<i32>>`），最後印出正確總和。

---

## 第 08 章：非同步程式設計、測試與專案實戰（`docs/ch08-async-testing-projects.md`）

### 這一段該學什麼（淺白說明）
最後一章把所有觀念串起來，並帶你接上真實世界的 Rust 開發流程與生態系：
- **測試與品質工具**：用內建 `#[test]`、`#[cfg(test)]` 寫單元測試與整合測試；養成跑 `cargo fmt`（排版）和 `cargo clippy`（找出不地道的寫法）的習慣。
- **Async/Await 基礎**：搞懂 Rust 的 `Future` 是「惰性（Lazy）的」，必須放進非同步執行期（例如 `tokio`）才會真正跑起來，以及什麼時候該用 `thread`、什麼時候該用 `async`。
- **地道設計模式**：擺脫傳統 OOP 寫法，認識 Newtype、Builder、善用型別表達合法狀態等常見慣用法。
- **生態系選型**：寫命令列工具、Web API 或資料庫操作時，知道去哪找社群公認穩定的套件。

### 對應免費資源
- [Rust Design Patterns](https://rust-unofficial.github.io/patterns/)
- [Rust Cookbook](https://rust-lang-nursery.github.io/rust-cookbook/)
- [blessed.rs](https://blessed.rs/)
- YouTube：Jon Gjengset — 《Crust of Rust》（進階觀念深掘）

### 動手練習與檢核點
- 透過 [100 Exercises To Learn Rust](https://rust-exercises.com/) 完成進階收尾練習。
- 從零建立一個實戰小專案（二選一）：
  1. **CLI 小工具**：仿寫簡易版 `grep` 或待辦清單工具，支援讀取檔案與命令列參數。
  2. **微型 HTTP API**：選用主流非同步框架（可參考 `blessed.rs`），實作含 JSON 讀寫與完整錯誤處理的端點。