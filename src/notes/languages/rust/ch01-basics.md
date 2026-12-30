目錄：[Rust.md](#/languages/rust/overview)｜下一章：[第 02 章：所有權、借用與切片](#/languages/rust/ch02-ownership)

# 第 01 章：環境建置與基本語法體感

## 章節簡介與學習目標

歡迎來到 Rust。你已經熟悉至少一種語言（Python、JavaScript / TypeScript、Java、Go、C# 或 C++），所以這章不會從「什麼是變數」或「什麼是 `if`」講起，而是直接切入 **Rust 怎麼用工具鏈、預設值與表達式，讓你在編譯期就避開大量日常錯誤**。

學完本章後，你應該能做到：

- 搞清楚 `rustup`、`rustc`、`cargo`（以及預告 `rustfmt`、`clippy`）各自的分工，在本機建立並跑通第一個 Cargo 專案。
- 理解 Rust「**預設不可變**」的設計，並正確區分 `let`、`let mut`、`const` 與 Shadowing（遮蔽）。
- 掌握靜態強型別、型別推論、純量／複合型別、整數溢位（overflow）行為與顯式 `as` 轉型。
- 用「表達式（Expression）」思維寫出乾淨的 `{}` 區塊、`if` 與函式回傳值，避開分號陷阱。
- 熟練 `if / else if / else`、`loop`（含 `break` 回傳值與 label）、`while`、`for`（`0..5` vs `0..=5`、`.iter()`）。
- 看懂本章最常見的 6 個 `rustc` 編譯錯誤，並能順利通關 Rustlings 基礎題組。

### 傳統 GC / OOP 語言 vs Rust 思維對照表

| 面向 | 傳統語言（JS / Python / Java / Go / C#） | Rust |
| :--- | :--- | :--- |
| **環境與工具** | 套件工具、建置工具、測試框架往往各自獨立（如 npm + webpack + jest、pip + pytest） | `cargo` 一條龍包辦建置、執行、測試、套件管理與文件產生 |
| **變數預設狀態** | 多數預設可變（`let`、區域變數）；想鎖住才加 `const` / `final` | **預設不可變**；真的要修改才顯式加上 `mut` |
| **`const` / `final` 的強度** | JS `const`、Java `final` 通常只鎖參考重新指向，物件內部屬性仍可改 | 不可變變數連內部資料預設都鎖死（未來第 07 章才會看到例外） |
| **型別轉型** | JS / Python 動態或弱型別；Java / C# / C++ 允許部分隱性數值升級 | 靜態強型別，**完全沒有隱性數值轉型**，`i32 + f64` 直接編譯失敗 |
| **整數溢位（Overflow）** | Java / Go / C# 多半靜默回繞；Python 動態大整數 | 編譯期可確定時直接編譯失敗；執行期動態溢位在 Debug 模式預設 **panic**（避免靜默算錯），Release 模式回繞；也可明確指定 `checked_*` / `wrapping_*` / `saturating_*` |
| **陳述句與表達式** | `if` 主要是流程控制陳述句，需要額外三元運算子 `a ? b : c` | `{}` 區塊、`if`、`loop` 都是表達式，函式尾行不加分號即回傳值 |
| **布林條件判斷** | JS / Python 有 truthy / falsy；C 允許整數當條件 | 條件**必須嚴格是 `bool`**，且不需用括號包起來 |
| **錯誤暴露時機** | 許多問題要到執行期才爆 Exception 或 silent bug | 編譯器非常囉嗦，但把大量錯誤提前攔在「還沒跑起來之前」 |

---

## 一、核心概念白話解說

### 1. 工具鏈分工：`rustup`、`rustc`、`cargo`

初次接觸 Rust，先別把幾個指令搞混。你可以把它們想成一個分工清楚的工作室：

```mermaid
flowchart LR
    U["rustup（版本與元件管理員）"] --> C["rustc（編譯器）"]
    U --> G["cargo（專案總管）"]
    U --> F["rustfmt（自動排版）"]
    U --> L["clippy（程式碼健檢）"]
    T["Cargo.toml + src/main.rs"] --> G
    G -->|"呼叫編譯"| C
    C -->|"輸出執行檔"| B["target/debug/hello-rust"]
```

- **`rustup`**：管 Rust **版本與元件**（類似 `nvm`、`pyenv` 或 `sdkman`）。負責安裝/切換 `stable`、`beta`、`nightly` 工具鏈與更新元件。
- **`rustc`**：真正的 **Rust 編譯器**。把 `.rs` 原始碼編譯成機器碼執行檔。平常只有寫單檔小實驗會直接呼叫它。
- **`cargo`**：你每天 99% 時間都在用的**總管工具**。包辦建立專案、下載依賴套件（稱為 **Crate**）、編譯、執行、跑測試、打包發布。
- **品質工具預告（第 08 章詳述）**：
  - `rustfmt`（透過 `cargo fmt` 呼叫）：統一排版，省下團隊吵大括號放哪裡的力氣。
  - `clippy`（透過 `cargo clippy` 呼叫）：比編譯器更嚴格的靜態檢查，幫你找出不道地或容易出錯的寫法。

#### 安裝提醒

- 透過官方安裝器 **[rustup.rs](https://rustup.rs/)** 安裝（預設會一併裝好 `rustc`、`cargo`、`rustfmt`、`clippy`）。
- **Windows 特別注意**：Rust 預設使用 `msvc` 工具鏈，安裝過程中若提示缺少 C++ 建置工具，需安裝 **Microsoft C++ Build Tools**（勾選「使用 C++ 的桌面開發」）。
- 裝完後重開終端機，執行以下指令確認：

```bash
rustc --version
cargo --version
```

#### `Cargo.toml` 與專案結構

執行 `cargo new hello-rust` 後，會產生以下目錄：

```text
hello-rust/
├── Cargo.toml      # 專案設定檔（類似 package.json / pyproject.toml / pom.xml）
├── src/
│   └── main.rs     # 執行檔（binary crate）的入口原始碼
└── .gitignore      # 預設忽略 target/ 等編譯產物
```

打開 `Cargo.toml`，內容大概如下：

```toml
[package]
name = "hello-rust"
version = "0.1.0"
edition = "2024"    # 重要：決定語言規則世代（由你安裝的 Cargo 版本決定預設值）

[dependencies]      # 外部套件（Crate）放這裡；本章完全不會用到
```

首次執行 `cargo run` 後，專案根目錄會額外出現：

- **`Cargo.lock`**：鎖定確切依賴版本（類似 `package-lock.json`）。開發應用程式建議提交進 Git。
- **`target/`**：編譯產物資料夾（`target/debug/` 放除錯版，`target/release/` 放最佳化發行版）。

> [!TIP]
> `edition` 不是編譯器版本號，而是語言的「語法世代」。同一個新版 `rustc` 仍能編譯 `2018` 或 `2021` 的舊專案，確保升級編譯器不會無緣無故把舊程式碼弄壞。
>
> Rust 1.85 起，`cargo new` 預設產生 `edition = "2024"`。本章範例以 `2021` 撰寫，在 `2024` 下同樣可以編譯，照預設值即可。

---

### 2. 預設不可變：`let`、`let mut`、`const` 與 Shadowing

在其他語言裡，變數預設都能改值，看到一個變數你得往後翻 50 行才知道它中途有沒有被改掉。Rust 反過來：**預設全部不可變**。

```text
let x = 5;            ──►  不可變綁定（不能再 x = 6）
let mut y = 5;        ──►  可變綁定（可 y = 6，但型別鎖死為 i32）
const MAX: u32 = 100; ──►  編譯期常數（必寫型別、可放全域、不可加 mut）
let x = "hi";         ──►  Shadowing（建立全新變數遮蔽舊的 x，可換型別）
```

| 語法 | 能否改值 | 能否換型別 | 是否必寫型別 | 可放全域作用域 | 典型用途 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `let x = 5;` | 否 | 否（需重新 `let` 遮蔽） | 否（可推論） | 否 | 90% 的日常變數 |
| `let mut x = 5;` | **是** | 否 | 否（可推論） | 否 | 計數器、累積結果、緩衝區 |
| `const MAX: u32 = 100;` | 否 | 否 | **是** | **是** | 編譯期就固定的常數（如稅率、上限） |
| Shadowing（再次 `let x = ...`） | 產生新變數 | **是** | 否 | 否 | 資料清理轉換（如字串去空白再轉長度） |

#### 對比 JavaScript `const` 與 Java `final`

- **JS 的 `const user = { name: "A" };`** 或 **Java 的 `final List<String> list = ...;`** 只保證「變數不能重新指向另一個物件」，但你依然可以寫 `user.name = "B"` 或 `list.add("x")`。
- **Rust 的 `let`** 則是預設把「重新賦值」跟「透過這個綁定去修改內部內容」**一起擋掉**。想改值或改內容，就必須在宣告時明講 `mut`（寫給編譯器看，也寫給未來的自己和隊友看）。

#### Shadowing vs `mut` 的直覺差異

- `mut` 是在**同一個變數格子**裡換內容，所以**不能換型別**。
- Shadowing 是**拿一張寫著同一個名字的新標籤，貼到新的值上**。原本的值還活在記憶體規則裡但你暫時叫不到它；而且一旦離開內層 `{}` 作用域，外層原本的變數會原封不動出現。
- 實用好處：不用發明 `raw_input`、`trimmed_input`、`input_len` 這種雜亂名稱，一路寫 `let input = ...;` 就能安全轉換型別，而且轉換完之後變數依然維持「不可變」。

> [!NOTE]
> Rust 命名慣例：變數與函式用 `snake_case`，`const` 用 `SCREAMING_SNAKE_CASE`。違反慣例不會編譯失敗，但 `rustc` 會貼心地跳出警告提醒你。若故意宣告暫時不用的變數，可在前面加底線（例如 `_unused`）來關閉未使用的警告。

---

### 3. 型別系統體感：靜態強型別、純量與複合型別

Rust 是**靜態強型別**語言：每個值在編譯期都有唯一確定的型別。不過它有不錯的**型別推論**能力（類似 TypeScript、Go 或 Kotlin），平常不需要處處手寫型別；只有編譯器推不出來（例如 `const`、函式參數，或可能有多種數值型別）時才需要標註。

#### 純量型別（Scalar Types）

1. **整數（Integers）**
   - 有號：`i8`、`i16`、`i32`（**預設**）、`i64`、`i128`、`isize`（與系統指標同寬，64 位元機為 64 bits）
   - 無號：`u8`、`u16`、`u32`、`u64`、`u128`、`usize`（**陣列索引與長度統一使用 `usize`**）
   - 可讀性寫法：`1_000_000`（底線分隔）、`42u8`（型別後綴）、`0xff`（十六進位）、`0o77`（八進位）、`0b1010`（二進位）、`b'A'`（位元組 `u8`）
   - **整數溢位（Overflow）行為**：
     - **編譯期可靜態確定**：若寫死如 `let n: u8 = 255; let m = n + 1;`，編譯器（debug 與 release 皆然）會直接被內建的 `#[deny(arithmetic_overflow)]` 攔截，回報編譯錯誤 `error: this arithmetic operation will overflow`，根本不會進入執行期。
     - **執行期動態值溢位（例如由函式參數傳入）**：
       - **Debug 模式（`cargo run` 預設）**：Rust 會在執行期檢查，發生溢位直接 **panic** 中止程式，避免悄悄算出錯誤金額或負數。
       - **Release 模式（`cargo run --release`）**：為了效能不做溢位檢查，改採二補數回繞（例如 `u8` 的 `255 + 1` 變成 `0`）。
     - 需要明確控制溢位行為時，請改用標準庫方法：`wrapping_add`（明確回繞）、`checked_add`（回傳 `Option`，溢位變 `None`）、`saturating_add`（夾在上下限）、`overflowing_add`（回傳 `(結果, 是否溢位)`）。

2. **浮點數（Floating-Point）**
   - `f32` 與 `f64`（**預設 `f64`**），遵循 IEEE 754 標準。在現代 CPU 上 `f64` 速度與 `f32` 幾乎一樣快，但精準度高出許多。

3. **布林（Boolean）**
   - `bool`：只有 `true` 與 `false`，佔 1 byte。**不能用 `1` / `0` 代替**。

4. **字元（Character）**
   - `char`：用**單引號**表示，例如 `'a'`、`'中'`、`'🦀'`。
   - 與 C 的 1 byte ASCII `char` 不同，也與 JS / Java 的 UTF-16 code unit 不同——Rust 的 `char` 是 **4 bytes 的 Unicode 純量值**，一顆 emoji 就能安穩裝進一個 `char`。
   - 雙引號 `"hello"` 則代表字串切片 `&str`（不是 `char` 陣列，第 02 章會詳細拆解 UTF-8）。

#### 複合型別（Compound Types）

1. **Tuple（元組）**
   - 固定長度，**可以混放不同型別**。
   - 寫法：`let user: (&str, u32, bool) = ("小美", 28, true);`
   - 取值方式：解構 `let (name, age, active) = user;` 或點號索引 `user.0`、`user.1`。
   - 特殊成員：空元組 `()` 稱為 **Unit type**，表示「沒有有意義的值」（下一節馬上會遇到）。

2. **Array（陣列）**
   - 固定長度，**所有元素必須同型別**，整塊直接放在 **Stack** 上（動態可伸長的陣列是 `Vec<T>`，第 06 章才會學到）。
   - 寫法：`let arr: [i32; 5] = [1, 2, 3, 4, 5];` 或重複初始化 `let zeros = [0; 5];`（五個 `0`）。
   - **邊界安全**：編譯期能確定越界（如常數 `arr[10]`）會直接拒絕編譯；執行期用動態索引越界則會安全 **panic**，絕不會像 C/C++ 一樣悄悄讀到相鄰記憶體的垃圾資料。

#### 沒有隱性型別轉型（Explicit Cast with `as`）

Rust 拒絕「幫你猜型別轉換」：

- `i32 + f64` → 編譯失敗！
- `i32 + u32` → 編譯失敗！
- `i32 + i64` → 編譯失敗！

初學階段最常先用 `as` 做顯式轉型（例如 `x as f64`）。但要小心 **`as` 不會在資料遺失時警告你**：

- 大整數轉小整數（如 `300i32 as u8`）會截斷高位元（變成 `44`）。
- 負數轉無號數會變成極大正數。
- 浮點數轉整數會直接**朝零截斷（truncation toward zero）**，例如 `3.9f64 as i32` 變成 `3`、`-3.9f64 as i32` 變成 `-3`。

> [!NOTE]
> `as` 適合你知道範圍安全時的快速轉型。到了第 05 章學到 Trait 後，你會認識更安全的無損轉型（`From` / `Into`）與可失敗轉型（`TryFrom` / `TryInto`）。

---

### 4. 陳述句（Statements）與表達式（Expressions）

這是寫 Rust 手感最關鍵的觀念之一：**分號不是裝飾，它會改變一段程式碼有沒有「算出值」。**

- **陳述句（Statement）**：執行一個動作，**不回傳值**，通常以 `;` 結尾。
  - 例如 `let x = 5;` 是陳述句，因此 `let y = (let x = 5);` 會直接引發語法錯誤；另外賦值表達式（如 `b = 1`）的結果型別是 `()`，所以 C / JS 的連鎖賦值 `a = b = 1;` 在 Rust 裡也會觸發 `E0308` 型別不符（`expected integer, found ()`）。
- **表達式（Expression）**：會求值並**產生一個結果**，結尾**不加 `;`**。
  - 例如 `5 + 6`、函式呼叫、`{ ... }` 區塊、`if { ... } else { ... }`、`loop { break 42; }`。

```text
{
    let a = 10;   ──► Statement（有分號，不產值）
    a * 2         ──► Expression（無分號，整個區塊算出 20）
}
        │
        ▼
   若多加一個分號：a * 2;  ──► 變成 Statement，整個區塊算出 ()（unit type）！
```

這個設計直接影響函式回傳值：

- 函式簽名寫 `fn add(a: i32, b: i32) -> i32`，代表要回傳 `i32`。
- 函式**最後一行不加分號**，就是回傳值（若想中途提早結束，仍可使用 `return val;`）。
- 函式若沒寫 `-> ...`，代表它隱含回傳 **`()`（unit type）**——可以想成其他語言的 `void`，差別在於 `()` 是一個真正存在的零大小值（佔 0 bytes）。
- **最常見新手坑**：在函式尾行習慣性補上 `;`，整段函式就從回傳 `i32` 變成回傳 `()`，立刻觸發 `E0308` 型別不符！

---

### 5. 基本控制流與他語言比較

#### `if / else if / else`

- 條件**不需括號**（寫了 `if (x > 0)` 反而會收到 `unused_parens` 警告）。
- 條件必須是 **`bool`**，不會把 `0`、`""`、`null` 當 false。
- 可以直接當表達式用（**Rust 沒有 `? :` 三元運算子**）：`let status = if score >= 60 { "pass" } else { "fail" };`。
- 當表達式使用時：
  - 所有分支回傳的型別**必須完全相同**。
  - 若省略 `else`，該 `if` 分支的結果必須是 `()`，否則觸發 `E0317`。

#### 三種迴圈：`loop`、`while`、`for`

| 迴圈 | 適合情境 | Rust 特色 |
| :--- | :--- | :--- |
| `loop` | 無條件重試、事件迴圈、直到某條件成立才回傳結果 | **比 `while true` 更道地**；支援 `break 值;` 直接回傳結果，也支援 `'label:` 標籤跳出外層迴圈 |
| `while` | 條件驅動迴圈 | 條件不加括號、必須是 `bool`；不能用 `break` 帶回傳值 |
| `for` | 走訪範圍或集合 | **沒有 C 風格 `for (i = 0; i < n; i++)`**；搭配範圍與迭代器，天然避免索引越界 |

關於 `for` 與範圍（Range）你一定要記住的兩種寫法：

- `0..5`：半開區間（左閉右開），產生 `0, 1, 2, 3, 4`（不含 `5`）。
- `0..=5`：閉區間，產生 `0, 1, 2, 3, 4, 5`（含 `5`）。
- `(1..=3).rev()`：倒序走訪，產生 `3, 2, 1`。
- `for item in arr.iter()`：借用陣列裡的每個元素來讀，不會消耗/搬移原本的陣列（完整原因在第 02 章「所有權」與第 06 章「迭代器」解說）。

> [!IMPORTANT]
> **`break 值;` 只能用在 `loop`！** `while` 與 `for` 的條件可能一開始就不成立而執行 0 次，編譯器無法保證迴圈一定會走到 `break`，因此不允許它們透過 `break` 回傳值。

#### 控制流寫法快速對照表

| 需求 | C / JS | Python | Rust |
| :--- | :--- | :--- | :--- |
| 三元選值 | `ok ? 1 : 0` | `1 if ok else 0` | `if ok { 1 } else { 0 }` |
| 計數 0 到 4 | `for (let i = 0; i < 5; i++)` | `for i in range(5):` | `for i in 0..5 { ... }` |
| 計數 0 到 5 | `for (let i = 0; i <= 5; i++)` | `for i in range(6):` | `for i in 0..=5 { ... }` |
| 無窮迴圈帶回傳 | `while (true) { ... break; }` | `while True: ... break` | `let x = loop { break val; };` |
| 跳出多層迴圈 | `break outer;`（JS）/ `goto`（C） | 通常包函式 `return` 或旗標 | `'outer: loop { break 'outer; }` |

---

## 二、可直接執行的完整程式碼範例

所有範例皆以 **`edition = "2021"`**、無任何外部套件（純標準庫）撰寫，可直接放進 `src/main.rs` 執行。

### 跨平台執行指令小抄

| 操作 | macOS / Linux（及 PowerShell 7+） | Windows PowerShell 5.1（預設終端機） |
| :--- | :--- | :--- |
| 建立並執行 Cargo 專案 | `cargo new hello-rust && cd hello-rust && cargo run` | `cargo new hello-rust; cd hello-rust; cargo run`（注意 `;` 遇錯不會自動中斷，建議分三行執行） |
| 編譯並執行單檔 `.rs` | `rustc src/main.rs && ./main` | `rustc src\main.rs; .\main.exe` |

> [!TIP]
> 正式寫專案時請一律優先使用 `cargo run`：它會自動處理不同作業系統的執行檔副檔名（`.exe`），也能無痛管理多檔案與套件依賴。若只想確認有沒有編譯錯誤、不產生執行檔，用 `cargo check` 最快。

---

### 範例 1：第一個 Cargo 專案（`hello-rust`）

**專案檔案：`hello-rust/Cargo.toml`**

```toml
[package]
name = "hello-rust"
version = "0.1.0"
edition = "2021"

[dependencies]
```

**專案檔案：`hello-rust/src/main.rs`**

```rust
// Rust 2021 edition：程式唯一入口點 main 函式
fn main() {
    // println! 結尾有驚嘆號，代表它是「巨集（macro）」而不是一般函式
    println!("Hello, Rust! 歡迎來到第一個程式");
}
```

**執行方式（在 `hello-rust/` 目錄下）：**

- Cargo：`cargo run`
- 單檔 `rustc`：macOS/Linux 用 `rustc src/main.rs && ./main`；Windows PowerShell 用 `rustc src\main.rs; .\main.exe`

**預期輸出：**

```text
Hello, Rust! 歡迎來到第一個程式
```

---

### 範例 2：不可變預設、`mut`、`const` 與 Shadowing

> **執行方式**：覆寫 `src/main.rs`（`edition = "2021"`），執行 `cargo run`（或 `rustc src/main.rs`）。

```rust
// 全域常數：必須明確標註型別，命名習慣為全大寫蛇形（SCREAMING_SNAKE_CASE）
const TAX_RATE: f64 = 0.05;
const MAX_ITEMS: u32 = 100;

fn main() {
    // 1. 預設不可變（immutable）
    let item_price: i32 = 200;
    println!("單價：{item_price} 元（不可變）");

    // 2. 明確宣告可變（mutable）：只能改值，不能改型別
    let mut quantity: u32 = 2;
    println!("初始數量：{quantity}");
    quantity = 3;
    println!("更新後數量：{quantity}（上限：{MAX_ITEMS}）");

    // 計算含稅總價：Rust 沒有隱性型別轉型，需明確使用 as 轉成 f64
    let subtotal = (item_price as f64) * (quantity as f64);
    let total = subtotal * (1.0 + TAX_RATE);
    println!("未稅小計：{subtotal:.0}，含稅總計：{total:.1}");

    // 3. Shadowing（遮蔽）：用 let 重新宣告同名變數，甚至可以更換型別
    let raw_code = "  RUST-01  ";
    let raw_code = raw_code.trim(); // 型別仍為 &str，內容變成 "RUST-01"
    let raw_code = raw_code.len(); // 型別換成 usize，內容變成 7
    println!("清理後代碼長度：{raw_code}");

    // 4. 區塊作用域內的遮蔽不會影響外層變數
    let score = 80;
    {
        let score = score + 15;
        println!("內層區塊 score：{score}");
    }
    println!("外層區塊 score：{score}");
}
```

**預期輸出：**

```text
單價：200 元（不可變）
初始數量：2
更新後數量：3（上限：100）
未稅小計：600，含稅總計：630.0
清理後代碼長度：7
內層區塊 score：95
外層區塊 score：80
```

> 註：像 `println!("{item_price}")` 這樣把變數名直接放進 `{}` 的寫法，自 Rust 1.58 起支援（2021 edition 預設可用）。

---

### 範例 3：純量型別、整數溢位防護、轉型與複合型別

> **執行方式**：覆寫 `src/main.rs`（`edition = "2021"`），執行 `cargo run`（或 `rustc src/main.rs`）。

```rust
fn main() {
    // --- 純量型別（Scalar Types）---
    let distance_km: i32 = 1_250; // 可用底線增加大數字可讀性
    let byte_max: u8 = 255; // 8 位元無號整數最大值
    let pi: f64 = 3.14159; // 浮點數預設 f64
    let is_ready: bool = true; // 布林值佔 1 byte
    let crab: char = '🦀'; // Unicode 純量值，固定佔 4 bytes（單引號）
    let ch_zh: char = '繁';

    println!("距離：{distance_km} km, pi = {pi}, 準備好 = {is_ready}");
    println!(
        "Unicode 字元：{crab} 與 {ch_zh}（char 大小為 {} bytes）",
        std::mem::size_of::<char>()
    );

    // --- 整數溢位（Overflow）的安全處理方式 ---
    // 編譯期可靜態確定溢位（如直接寫 byte_max + 1）會觸發 #[deny(arithmetic_overflow)] 編譯錯誤；
    // 若是執行期動態值溢位（例如由函式參數傳入），debug 模式會 panic，release 模式會回繞成 0
    let wrapped = byte_max.wrapping_add(1); // 明確允許回繞 -> 0
    let saturated = byte_max.saturating_add(10); // 明確夾在最大值 -> 255
    let checked = byte_max.checked_add(1); // 回傳 Option<u8> -> None（第 03 章詳解）
    println!("wrapping = {wrapped}, saturating = {saturated}, checked = {checked:?}");

    // --- 顯式型別轉型（as）---
    let count: u8 = 7;
    let ratio: f64 = 2.5;
    let product = (count as f64) * ratio; // 必須顯式轉成相同型別
    let truncated = product as i32; // 浮點轉整數會朝零截斷（例如 -3.9f64 as i32 -> -3）
    println!("product = {product}, truncated = {truncated}");

    // --- 複合型別（Compound Types）---
    // 1. Tuple（元組）：固定長度、可混放不同型別
    let user: (&str, u32, bool) = ("小美", 28, true);
    let (name, age, active) = user; // 解構賦值（Destructuring）
    println!("解構：{name}, {age} 歲, 啟用 = {active}");
    println!("點號存取：姓名 = {}, 年齡 = {}", user.0, user.1);

    // 2. Array（陣列）：固定長度、同型別、配置於 Stack
    let scores: [i32; 5] = [88, 92, 75, 95, 80];
    let zeros = [0; 4]; // 快速建立 [0, 0, 0, 0]
    println!("第一科：{}, 總科目數：{}", scores[0], scores.len());
    println!("zeros = {zeros:?}");
    // 注意：若存取 scores[10] 會被編譯期攔下，執行期動態索引越界則會 panic
}
```

**預期輸出：**

```text
距離：1250 km, pi = 3.14159, 準備好 = true
Unicode 字元：🦀 與 繁（char 大小為 4 bytes）
wrapping = 0, saturating = 255, checked = None
product = 17.5, truncated = 17
解構：小美, 28 歲, 啟用 = true
點號存取：姓名 = 小美, 年齡 = 28
第一科：88, 總科目數：5
zeros = [0, 0, 0, 0]
```

> 註：`{:?}` 是除錯格式輸出（`Debug` trait，第 05 章詳述），用來直接印出陣列或 `Option` 這類沒有預設顯示格式的值。

---

### 範例 4：表達式、函式回傳值與控制流綜合演練

> **執行方式**：覆寫 `src/main.rs`（`edition = "2021"`），執行 `cargo run`（或 `rustc src/main.rs`）。

```rust
// 函式參數必須標註型別，回傳值以 -> 指定
// 尾行不加分號，直接成為回傳值（Expression）
fn calculate_discount(price: i32, is_member: bool) -> i32 {
    if is_member && price >= 1000 {
        price - 150
    } else if is_member {
        price - 50
    } else {
        price
    } // 注意：這裡是表達式，沒有分號
}

// 沒有 -> 回傳型別時，隱含回傳 unit type ()
fn print_divider() {
    println!("--------------------");
}

fn main() {
    // 1. 大括號區塊本身就是表達式
    let adjusted = {
        let base = 10;
        base * 3 + 5 // 不加分號，整個區塊算出 35
    };
    println!("區塊計算結果：{adjusted}");

    // 2. if / else 當表達式使用（取代三元運算子）
    let final_price = calculate_discount(1200, true);
    let label = if final_price < 1100 { "優惠價" } else { "原價" };
    println!("結帳金額：{final_price}（{label}）");

    print_divider();

    // 3. loop 可以搭配 break 回傳值
    let mut attempts = 0;
    let reached = loop {
        attempts += 1;
        if attempts == 3 {
            break attempts * 10; // 回傳 30 給 reached
        }
    };
    println!("loop 在第 {attempts} 次結束，回傳值：{reached}");

    // 4. loop label：精準跳出外層迴圈
    let mut count = 0;
    'outer: loop {
        let mut inner = 0;
        loop {
            inner += 1;
            if inner == 2 && count == 1 {
                println!("在 count={count}, inner={inner} 跳出外層迴圈");
                break 'outer;
            }
            if inner == 3 {
                break; // 只跳出內層 loop
            }
        }
        count += 1;
    }

    print_divider();

    // 5. while 迴圈（條件不加括號，且必須是 bool）
    let mut countdown = 3;
    while countdown > 0 {
        print!("{countdown} ");
        countdown -= 1;
    }
    println!("發射！");

    // 6. for 搭配範圍：0..5（不含 5）與 1..=3（含 3）
    print!("半開區間 0..5：");
    for i in 0..5 {
        print!("{i} ");
    }
    println!();

    print!("閉區間倒數 (1..=3).rev()：");
    for n in (1..=3).rev() {
        print!("{n} ");
    }
    println!();

    // 7. for 搭配 .iter() 走訪陣列（借用元素而不搬移所有權，第 02 章詳述）
    let temps = [22, 26, 29];
    let mut sum = 0;
    for t in temps.iter() {
        sum += *t; // t 是 &i32 參考，*t 取出 i32 值
    }
    println!("三天總溫度：{sum} 度");
}
```

**預期輸出：**

```text
區塊計算結果：35
結帳金額：1050（優惠價）
--------------------
loop 在第 3 次結束，回傳值：30
在 count=1, inner=2 跳出外層迴圈
--------------------
3 2 1 發射！
半開區間 0..5：0 1 2 3 4 
閉區間倒數 (1..=3).rev()：3 2 1 
三天總溫度：77 度
```

---

## 三、常見編譯錯誤與解法

Rust 編譯器雖然嚴格，但錯誤訊息是業界公認最友善的——學會讀懂錯誤碼與 `help:` 提示，可以省下一半查 Google 的時間。（以下錯誤訊息為近似真實 `rustc` 輸出格式。）

### 錯誤 1：`E0384` — 對不可變變數重複賦值

**錯誤寫法：**

```rust
fn main() {
    let price = 100;
    println!("原價：{price}");
    price = 120;
    println!("新價：{price}");
}
```

**近似 `rustc` 錯誤訊息：**

```text
error[E0384]: cannot assign twice to immutable variable `price`
 --> src/main.rs:4:5
  |
2 |     let price = 100;
  |         ----- first assignment to `price`
3 |     println!("原價：{price}");
4 |     price = 120;
  |     ^^^^^^^^^^^ cannot assign twice to immutable variable
  |
help: consider making this binding mutable
  |
2 |     let mut price = 100;
  |         +++
```

- **白話翻譯**：你試著對一個不可變的變數 `price` 塞第二次值。
- **正確寫法**：確實需要就地修改就加 `mut`（`let mut price = 100;`）；若是轉換成新概念則用 Shadowing（`let price = 120;`）。
- **背後設計哲學**：讓「會改變的狀態」在閱讀程式碼時顯眼，降低跨多行追蹤狀態被意外篡改的負擔。

---

### 錯誤 2：`E0308` — 函式尾行誤加分號，回傳變成 `()`

**錯誤寫法：**

```rust
fn add(a: i32, b: i32) -> i32 {
    a + b;
}

fn main() {
    println!("{}", add(2, 3));
}
```

**近似 `rustc` 錯誤訊息：**

```text
error[E0308]: mismatched types
 --> src/main.rs:1:27
  |
1 | fn add(a: i32, b: i32) -> i32 {
  |    ---                    ^^^ expected `i32`, found `()`
  |    |
  |    implicitly returns `()` as its body has no tail or `return` expression
2 |     a + b;
  |          - help: remove this semicolon to return this value
```

- **白話翻譯**：函式簽名承諾會回傳 `i32`，但因為 `a + b;` 加了分號變成陳述句，整個函式最後隱含回傳空元組 `()`。
- **正確寫法**：拿掉尾行分號改成 `a + b`（不要反射性補 `return a + b;` 除非要提早離開函式）。
- **背後設計哲學**：區分「有值的表達式」與「純副作用陳述句」，讓區塊、函式與控制流都能套用一致的求值規則。

---

### 錯誤 3：`E0308` — `if` 條件不是 `bool`（或分支型別不一致）

**錯誤寫法：**

```rust
fn main() {
    let count = 3;
    if count {
        println!("有資料");
    }
}
```

**近似 `rustc` 錯誤訊息：**

```text
error[E0308]: mismatched types
 --> src/main.rs:3:8
  |
3 |     if count {
  |        ^^^^^ expected `bool`, found integer
```

- **白話翻譯**：`if` 條件只接受 `bool`，你給了整數。
- **正確寫法**：明確寫出比較式 `if count > 0 { println!("有資料"); }`（順帶提醒：`let x = if ok { 1 } else { "two" };` 也會因兩邊分支型別不一致而觸發 `E0308`）。
- **背後設計哲學**：拒絕 JS / Python 式隱性 truthy / falsy 轉型，杜絕「想檢查是不是 `0` 卻誤判負數或空字串」的 bug。

---

### 錯誤 4：`E0425` — 找不到變數或函式（作用域 / 拼字錯誤）

**錯誤寫法：**

```rust
fn main() {
    {
        let message = "Hi";
        println!("區塊內：{message}");
    }
    println!("區塊外：{message}");
}
```

**近似 `rustc` 錯誤訊息：**

```text
error[E0425]: cannot find value `message` in this scope
 --> src/main.rs:6:20
  |
6 |     println!("區塊外：{message}");
  |                        ^^^^^^^ not found in this scope
```

- **白話翻譯**：目前這個位置看不到名為 `message` 的變數（常見原因：超出 `{}` 作用域、名字拼錯、或忘了寫 `let`）。
- **正確寫法**：把 `let message = "Hi";` 移到外層作用域（或是把第二行 `println!` 放回區塊內）。
- **背後設計哲學**：嚴格的詞法作用域（Lexical Scope）是第 02 章「所有權在離開 `{}` 時自動釋放記憶體」的基石，因此變數絕不能偷偷逃出大括號。

---

### 錯誤 5：`E0277` — 不同數值型別直接相加（缺少 `as` 顯式轉型）

**錯誤寫法：**

```rust
fn main() {
    let a: i32 = 5;
    let b: f64 = 2.5;
    let c = a + b;
    println!("{c}");
}
```

**近似 `rustc` 錯誤訊息：**

```text
error[E0277]: cannot add `f64` to `i32`
 --> src/main.rs:4:15
  |
4 |     let c = a + b;
  |               ^ no implementation for `i32 + f64`
  |
  = help: the trait `Add<f64>` is not implemented for `i32`
```

- **白話翻譯**：Rust 沒有定義「`i32` 直接加上 `f64`」這個運算規則（`Add` trait 是運算子背後的能力介面，第 05 章會學到）。
- **正確寫法**：顯式轉成相同型別：`let c = (a as f64) + b;`。
- **背後設計哲學**：杜絕隱性精度遺失與符號位元轉換錯誤（特別是在金額、通訊協定與系統底層運算）。

---

### 錯誤 6：`E0317` — `if` 當表達式用卻少了 `else` 分支

**錯誤寫法：**

```rust
fn main() {
    let is_vip = true;
    let discount = if is_vip { 50 };
    println!("{discount}");
}
```

**近似 `rustc` 錯誤訊息：**

```text
error[E0317]: `if` may be missing an `else` clause
 --> src/main.rs:3:20
  |
3 |     let discount = if is_vip { 50 };
  |                    ^^^^^^^^^^^^^^^^ expected `()`, found integer
  |
  = note: `if` expressions without `else` evaluate to `()`
  = help: consider adding an `else` block that evaluates to the expected type
```

- **白話翻譯**：沒有 `else` 的 `if` 表達式會被視為回傳 `()`；既然你 `if` 區塊裡回傳整數 `50`，少了 `else` 型別就兜不起來。
- **正確寫法**：補上回傳同型別值的 `else` 分支：`let discount = if is_vip { 50 } else { 0 };`。
- **背後設計哲學**：強迫你在編譯期就把「條件不成立時的值是什麼」交代清楚，避免產生未初始化變數或隱含 `undefined`。

> [!NOTE]
> 另一個很常踩的小坑：宣告了 `let mut s = "hi";` 之後想寫 `s = s.len();`，也會觸發 `E0308`——因為 `mut` 不能改變型別。需要轉換型別時，請改用 Shadowing（`let s = s.len();`）。

---

## 四、Rustlings 與 Exercism 對應練習提示

### Rustlings 必做題組

安裝好工具鏈後，照著以下順序刷題（**注意：不用死背，每卡一題先讀編譯器訊息再動手**）：

1. **`intro`**（`intro1`、`intro2`）
   - 破題方向：熟悉 `println!` 巨集的格式佔位符 `{}` 與基本執行流程。如果執行卡住，檢查是不是漏了結尾的 `!` 或少傳參數。
2. **`variables`**（`variables1`～`variables6`）
   - 破題方向：依序考驗 `let` 宣告、使用前必須初始化、`mut`、Shadowing（改型別）與 `const` 必須**明確標註型別**。看到 `cannot assign twice` 想 `mut`，看到型別轉換想 `let` 遮蔽。
3. **`functions`**（`functions1`～`functions5`）
   - 破題方向：函式定義、參數必須寫型別、回傳型別寫 `-> Type`，以及最經典的**尾行分號陷阱**（`functions5` 就是 `E0308` 實戰）。
4. **`if`**（`if1`～`if3`）
   - 破題方向：條件不要加括號、直接用 `if / else if / else` 回傳值，並確認**所有分支型別完全一致**（例如不能一個分支回傳整數、另一個回傳字串或浮點數）。
5. **延伸挑戰：`primitive_types`**（`primitive_types1`～`primitive_types6`）
   - 破題方向：提前把 `bool`、`char`（單引號 vs 雙引號）、固定長度陣列與 Tuple 解構 / `.0` 索引練熟，為第 02 章鋪路（其中切片題若暫時覺得抽象，可以先跳過等讀完第 02 章再回來）。

### Exercism 延伸練習

做完 Rustlings 後，推薦到 **[Exercism — Rust Track](https://exercism.org/tracks/rust)** 挑入門難度（Easy）的題目來加深手感：

- **對應練習主題**：基本函式與數值計算、布林邏輯與條件判斷（無括號 + 表達式風格）、簡單迴圈與範圍走訪、基礎字元與字串格式化。
- **使用建議**：每次通過測試後，務必點開社群解答（Community Solutions），比較別人怎麼去掉多餘的 `return` 與暫存 `mut` 變數，寫出更精簡的表達式風格。

---

## 五、章末自我檢核題

試著先不看解答，在腦中推演或自己寫一段程式驗證後再展開核對。

### 觀念與預測題

1. **對比題**：Rust 的 `let x`、JavaScript 的 `const x` 和 Java 的 `final` 有什麼本質差異？另外，`let mut` 跟 Shadowing 各自能做到什麼、不能做到什麼？
2. **找錯題**：下面這段程式碼藏了 3 個編譯錯誤，請找出它們各自的位置、**錯誤碼**與修法（並確保修正後沒有 `unused_assignments` 警告）：
   ```rust
   fn double(n: i32) -> i32 {
       n * 2;
   }

   fn main() {
       let x = 5;
       println!("原本：{x}");
       x = 10;
       let bonus = if x > 5 { 100 };
       println!("加倍後：{}", double(bonus));
   }
   ```
3. **預測輸出題**：請問下列程式會印出什麼？
   ```rust
   fn main() {
       let a = 3;
       let a = {
           let a = a * 2;
           let b = 4;
           a + b
       };
       let c = {
           let _d = a + 1;
       };
       println!("a = {a}, c = {c:?}");
   }
   ```
4. **型別與溢位題**：
   - (a) 為什麼 `let x: i32 = 5; let y: f64 = 1.5; let z = x + y;` 無法通過編譯？若改用 `as` 轉型，`3.9f64 as i32` 與 `-3.9f64 as i32` 分別會得到什麼？
   - (b) 對 `let n: u8 = 255;` 直接寫 `let m = n + 1;`，在編譯時會發生什麼事？如果改為函式參數在執行期傳入 `255u8` 再做 `n + 1`，在 `cargo run` 與 `cargo run --release` 下又分別會發生什麼事？
5. **控制流題**：`0..5` 與 `0..=5` 分別會產生哪些數字？為什麼想寫無窮迴圈並回傳結果時，Rust 推薦用 `loop` 而不是 `while true`？

### 小型實作挑戰

6. **實作挑戰 1（表達式函式 + 陣列走訪）**：請寫一個函式 `score_to_grade(score: u32) -> char`，將分數轉成等第（90 以上 `'A'`、80 以上 `'B'`、70 以上 `'C'`、60 以上 `'D'`、其餘 `'F'`），並要求**整支函式只用一個 `if / else if / else` 表達式，不使用 `return` 關鍵字**。接著在 `main` 裡建立 `[u32; 5]` 陣列 `[95, 82, 74, 60, 48]`，用 `for` + `.iter()` 走訪並印出每筆分數與等第。
7. **實作挑戰 2（`loop` 回傳值 + loop label）**：給定二維固定陣列 `matrix: [[i32; 3]; 3] = [[1, 4, 7], [8, 12, 3], [15, 2, 9]];`，請使用 **`'outer: loop`** 搭配 **`break 'outer (...)`** 找出第一個大於 `10` 的數字，並把結果 `(row, col, val)` 回傳給一個變數 `result: (usize, usize, i32)`（找不到時回傳 `(matrix.len(), 0, -1)`）。

**參考解答與解析**

#### 第 1 題解答
- JS `const` / Java `final` 主要鎖住「**綁定/參考本身不能重新指向另一個物件**」，物件內部屬性或集合元素依然可以修改；Rust 的 `let` 則預設鎖住「重新賦值與透過此綁定修改內部資料」，想改動必須顯式加上 `mut`。
- **`let mut`**：在同一個變數上重複賦值，**只能改值，不能換型別**。
- **Shadowing（再次 `let`）**：宣告一個全新同名變數遮蔽舊的，**可以更換型別**，轉換完成後仍維持不可變，而且不影響外層作用域。

#### 第 2 題解答
1. `n * 2;` → **`E0308`**（尾行誤加分號，回傳變成 `()` 而非 `i32`）。修法：拿掉分號變成 `n * 2`。
2. `x = 10;` → **`E0384`**（對不可變變數重複賦值）。修法：改成 `let mut x = 5;`（因為中間有 `println!("原本：{x}");` 讀取初值，不會觸發 `unused_assignments` 警告）。
3. `let bonus = if x > 5 { 100 };` → **`E0317`**（`if` 缺少 `else` 分支，但賦值給 `bonus` 時需要明確值，缺乏 `else` 預設視為 `()`）。修法：補上 `else { 0 }`。

修正後完整程式（輸出 `原本：5` 與 `加倍後：200`）：

```rust
fn double(n: i32) -> i32 {
    n * 2
}

fn main() {
    let mut x = 5;
    println!("原本：{x}");
    x = 10;
    let bonus = if x > 5 { 100 } else { 0 };
    println!("加倍後：{}", double(bonus));
}
```

#### 第 3 題解答
輸出結果為：

```text
a = 10, c = ()
```

解析：內層區塊的 `let a = a * 2;` 先讀取外層 `a`（`3`）算出 `6` 並遮蔽，接著 `a + b` 沒有分號，整個區塊算出 `10` 再遮蔽外層的 `a`。而 `c` 的區塊最後一行是 `let` 陳述句（有分號），沒有表達式尾行，因此回傳 `()`（unit type）。

#### 第 4 題解答
- (a) Rust 禁止隱性數值轉型，沒有實作 `i32 + f64`（觸發 **`E0277`**），必須顯式寫 `(x as f64) + y`。浮點數轉整數會**朝零截斷（truncation toward zero）**，所以 `3.9f64 as i32` 得到 `3`、`-3.9f64 as i32` 得到 `-3`（不是四捨五入，也不是向下取整成 `-4`）。
- (b) 編譯器能靜態確定溢位時（如 `let n: u8 = 255; let m = n + 1;`），**不論 debug 或 release 模式都會被 `#[deny(arithmetic_overflow)]` 攔截**（`error: this arithmetic operation will overflow`），無法編譯。只有**執行期動態值**（例如由函式參數傳入 `255u8`）發生溢位時，`cargo run`（debug 模式）才會直接 **panic** 中止；`cargo run --release`（release 模式）則靜默採二補數回繞，結果變成 `0`。

#### 第 5 題解答
- `0..5`（半開區間）產生：`0, 1, 2, 3, 4`（不含 `5`）。
- `0..=5`（閉區間）產生：`0, 1, 2, 3, 4, 5`（含 `5`）。
- 為什麼優先用 `loop`：第一，語意更清楚且避免無謂的條件檢查；第二，`loop` **支援 `break val;` 直接回傳值**（`while` 與 `for` 不行，因為編譯器無法保證它們一定會執行到 `break`）；第三，編譯器能確定 `loop` 不會意外結束，推論型別更精準。

#### 第 6 題解答

```rust
fn score_to_grade(score: u32) -> char {
    if score >= 90 {
        'A'
    } else if score >= 80 {
        'B'
    } else if score >= 70 {
        'C'
    } else if score >= 60 {
        'D'
    } else {
        'F'
    }
}

fn main() {
    let scores: [u32; 5] = [95, 82, 74, 60, 48];
    for score in scores.iter() {
        let grade = score_to_grade(*score);
        println!("分數 {score} -> 等第 {grade}");
    }
}
```

預期輸出：

```text
分數 95 -> 等第 A
分數 82 -> 等第 B
分數 74 -> 等第 C
分數 60 -> 等第 D
分數 48 -> 等第 F
```

#### 第 7 題解答

```rust
fn main() {
    let matrix: [[i32; 3]; 3] = [
        [1, 4, 7],
        [8, 12, 3],
        [15, 2, 9],
    ];

    let mut r: usize = 0;
    let result: (usize, usize, i32) = 'outer: loop {
        if r >= matrix.len() {
            // 找不到時回傳約定值（第 03 章會學到更道地的 Option）
            break (matrix.len(), 0, -1);
        }

        let mut c: usize = 0;
        loop {
            if c >= matrix[r].len() {
                break; // 只跳出內層 loop，繼續下一列
            }
            let val = matrix[r][c];
            if val > 10 {
                break 'outer (r, c, val);
            }
            c += 1;
        }

        r += 1;
    };

    println!(
        "第一個大於 10 的值位於 ({}, {})，數值為 {}",
        result.0, result.1, result.2
    );
}
```

預期輸出：

```text
第一個大於 10 的值位於 (1, 1)，數值為 12
```

解析：注意內外兩層都使用 `loop` 而不是 `for`，因為**只有 `loop` 可以用 `break` 攜帶回傳值**，而且外層兩個出口（`break (matrix.len(), 0, -1);` 與 `break 'outer (r, c, val);`）回傳的型別都必須完全一致為 `(usize, usize, i32)`。

---

## 六、免費資源與延伸閱讀

以下資源皆免費維護，建議依這個順序搭配本章消化：

- **[Tour of Rust（繁體中文）](https://tourofrust.com/00_zh-tw.html)**：先看第 1～2 章快速建立變數、型別與控制流體感，節奏輕快、適合第一次接觸。
- **[Comprehensive Rust 繁中版](https://google.github.io/comprehensive-rust/zh-TW/)**：Google 維護的密集訓練教材，建議搭配閱讀 **Day 1 上半段**，能用工程師視角迅速複習本章核心差異。
- **[Rust Playground](https://play.rust-lang.org/)**：免安裝環境的線上編譯器，非常適合臨時測試小段程式碼、切換 `Debug` / `Release` 模式觀察執行期動態整數溢位差異，或分享錯誤範例。
- **補充查詢**：工具鏈官方安裝入口 [rustup.rs](https://rustup.rs/)，以及練習平台 [Exercism — Rust Track](https://exercism.org/tracks/rust)。

---

目錄：[Rust.md](#/languages/rust/overview)｜下一章：[第 02 章：所有權、借用與切片](#/languages/rust/ch02-ownership)
