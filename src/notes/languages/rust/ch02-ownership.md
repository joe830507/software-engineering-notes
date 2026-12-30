上一章：[第 01 章：環境建置與基本語法體感](#/languages/rust/ch01-basics)｜目錄：[Rust.md](#/languages/rust/overview)｜下一章：[第 03 章：結構、列舉與模式匹配](#/languages/rust/ch03-structs-enums)

# 第 02 章：所有權、借用與切片

如果說第 01 章是幫你適應 Rust 的「口音」，那第 02 章就是 Rust 的「世界觀」。這也是幾乎每位從 Python、JavaScript、TypeScript、Java、Go、C# 或 C++ 轉來的人，第一次真正跟編譯器吵架的地方——好消息是，一旦打通這個關卡，你會發現 Rust 並沒有很多規則，它只是把你以前寫其他語言時「靠經驗在腦中記著」的記憶體安全前提，全部寫進編譯器裡強制驗證。

> **核心心態轉換**：跟借用檢查器（Borrow Checker）吵架不是它刁難你，而是它在**程式還沒跑起來之前**，就幫你抓出那些原本只會在凌晨三點線上當機的記憶體 Bug（Double Free、Use-After-Free、懸空指標、迭代器失效）。

---

## 本章學習目標

完成本章後，你應該能夠：

1. 說明為什麼 Rust 不需要垃圾回收器（GC），也不需要手動 `free` / `delete`。
2. 背出並理解所有權（Ownership）三大規則，以及它和 C++ RAII 的相似與差異。
3. 分辨 **Stack** 與 **Heap** 的配置特性，並用指標/長度/容量（`ptr` / `len` / `cap`）解釋 `String` 的 **Move**、**Copy** 與 **Clone**。
4. 看懂函式傳參與回傳值時所有權的進出流向。
5. 熟練運用不可變參考（`&T`）與可變參考（`&mut T`），並理解 **NLL（Non-Lexical Lifetimes）** 如何判斷參考的有效範圍。
6. 正確使用字串切片（`&str`）與陣列／集合切片（`&[T]`），避免切壞 UTF-8 字元邊界，並知道為何函式參數優先寫 `&str` 而非 `&String`。
7. 看懂並修好至少 6 種最常見的借用檢查器編譯錯誤，而且不再無腦靠 `.clone()` 硬過關。

---

## 傳統 GC / OOP / C++ vs Rust 記憶體管理對照表

| 比較面向 | GC 語言（Python / JS / Java / Go / C#） | 手動管理 / C++（現代 C++ RAII） | Rust |
| :--- | :--- | :--- | :--- |
| **Heap 記憶體回收時機** | 由垃圾回收器（GC）在執行期掃描並回收 | 離開作用域呼叫解構子（RAII），或手動 `free`/`delete` | 主人（Owner）離開作用域時，編譯器自動插入 `drop` |
| **GC 停頓（Stop-the-world）** | 有（不同語言程度不同，Go 很短但仍存在） | 無 | 無 |
| **常見記憶體安全風險** | 通常無 Use-After-Free，但仍可能有記憶體洩漏或共享狀態競態 | Double Free、Use-After-Free、懸空指標（Dangling Pointer）、迭代器失效 | Safe Rust 在**編譯期**幾乎完全杜絕上述錯誤 |
| **變數賦值（`b = a`）的預設語意** | 多數物件是複製「參考」，兩邊指向同一份資料（易不小心互改） | C++ 預設深複製（Copy Constructor），可用 `std::move` 顯式移動 | 非 `Copy` 型別預設 **Move**（轉移所有權，原變數立刻失效） |
| **讀寫共享控制** | 靠開發者紀律、不可變物件或執行期鎖 | 靠開發者紀律（`const&` 無法阻止別處透過指標修改） | 編譯期強制「多讀者 `&T` **或** 單寫者 `&mut T`」 |
| **安全性檢查發生的時間** | 執行期（Runtime） | 多數靠測試、Code Review、Sanitizer 工具 | 編譯期（Compile-time），**零額外執行期成本** |

---

## 核心概念白話解說

### 1. 為什麼需要所有權？三個超直覺的規則

程式語言管理 Heap 記憶體通常只有兩條路：

- **派系 A（GC 語言：Python、JS、Java、Go、C#）**：寫起來超輕鬆，但你通常得付出額外的記憶體、執行期追蹤或 GC 執行緒／停頓成本，在系統資源吃緊、低延遲遊戲引擎、作業系統核心或嵌入式設備上，不可預期的 GC 停頓是個硬傷。
- **派系 B（手動管理：C、早期 C++）**：效能拉滿，但只要忘記 `free` 就記憶體洩漏（Memory Leak）；`free` 兩次就是 **Double Free**（可能導致資安漏洞）；`free` 之後繼續存取就是 **Use-After-Free**；回傳區域變數的位址就是**懸空指標（Dangling Pointer）**。

Rust 走出了第三條路：**所有權（Ownership）**。編譯器在編譯期靜態追蹤每塊記憶體由誰負責，只要守住以下**三大規則**，就能在沒有 GC 的情況下自動、準確地歸還記憶體：

1. **Rust 的每一個值，都有一個稱作「擁有者（Owner）」的變數。**
2. **同一時間，一個值只能有一個擁有者。**
3. **當擁有者離開作用域（Scope，通常是大括號 `}`），這個值就會被丟棄（Drop），記憶體自動歸還。**

> **給 C++ 開發者的對照（RAII）**：規則 3 就是你熟悉的 RAII（Resource Acquisition Is Initialization）——只是 Rust 連「把資源搬走之後原變數不能再碰」這件事都交給編譯器盯死。在 C++ 裡 `std::move(a)` 之後你還是不小心存取 `a`（Moved-from state）往往只有警告甚至靜默出事；在 Rust 裡，編譯器會直接拒絕編譯。

---

### 2. Stack vs Heap：所有權為什麼只在意「誰管哪塊地」？

如果你寫慣 JS/Python，平常很少需要思考變數放在 **Stack（堆疊）** 還是 **Heap（堆積）**，但 Rust 的許多設計都跟這個物理位置直接相關：

- **Stack（堆疊）**：像一疊盤子，**後進先出（LIFO）**。放進去的資料必須在**編譯期就知道固定大小**（例如 `i32`、`bool`、`f64`、固定長度陣列 `[i32; 4]`）。配置與釋放只要移動一個指標，速度快到幾乎免費，而且資料緊鄰排列、CPU 快取超友善。
- **Heap（堆積）**：像大型倉庫。遇到**編譯期不知道大小**或**執行期會變長變短**的資料（例如使用者輸入的 `String`、動態陣列 `Vec<T>`），就得向作業系統申請一塊空地，再拿回一個門牌號碼（指標 `ptr`）。把這個門牌存在 Stack 上，真正的資料本體放在 Heap 上。申請與釋放成本較高，且讀取時需要順著指標多跳一次。

```text
Stack（固定大小，極快）                  Heap（動態大小，需管理釋放）
+---------------------------+
| x: i32 = 5                |           （數字本體直接躺在 Stack 上）
+---------------------------+
| s1: String                |
|   ptr --------------------+---------> +---+---+---+---+---+
|   len = 5                 |           | h | e | l | l | o |
|   cap = 5                 |           +---+---+---+---+---+
+---------------------------+            位址 0x1000（連續 5 bytes）
```

記住這個圖！`String` 在 Stack 上永遠只有固定大小的三欄（64 位元機器上各 8 bytes，共 24 bytes）：

- **`ptr`**：指向 Heap 資料起始位址的指標。
- **`len`**：目前字串實際用了幾個 byte。
- **`cap`**：Heap 上總共申請了幾個 byte 的容量（`len <= cap`，超過時會重新申請更大的空間並搬移）。

> **補充：字串字面值 `"hello"` 放哪？** 寫在程式碼裡的 `"hello"` 型別是 `&'static str`，它既不在可變 Heap 上，也不在你的函式 Stack 上，而是直接烤進執行檔的**唯讀資料區**，整支程式執行期間永遠有效，所以不用也無法被釋放。

---

### 3. 移動（Move）與複製（Copy）語意

看懂上面的 Stack / Heap 圖，你馬上就懂 Rust 最有名的行為——**Move**：

```rust
let s1 = String::from("hello");
let s2 = s1;
// 從這裡開始，s1 已經失效！
```

在 Python/JS/Java 裡，`s2 = s1` 只是多了一個參考指向同一份資料；在 Rust 裡，如果也這麼做，那當 `s1` 和 `s2` 離開作用域時，**兩個人都會試圖釋放 Heap 上 `0x1000` 這塊記憶體，造成 Double Free！**

為了避免 Double Free，同時又不偷偷做昂貴的 Heap 整份複製，Rust 選擇了**淺複製＋作廢原變數**，稱為 **Move（移動）**：只把 Stack 上的 `(ptr, len, cap)` 這 24 bytes 抄給 `s2`，然後**在編譯期標記 `s1` 為已失效**。

```text
【Move：let s2 = s1;】 只移動指標，零額外 Heap 配置
Stack                 Heap
+-------------+
| s1 (已失效) |
|  [不可存取] |
+-------------+       +---+---+---+---+---+
| s2          | ----> | h | e | l | l | o |  位址 0x1000
|   ptr/5/5   |       +---+---+---+---+---+
+-------------+

【Clone：let s2 = s1.clone();】 申請全新記憶體並逐 byte 複製（成本較高）
Stack                 Heap
+-------------+       +---+---+---+---+---+
| s1          | ----> | h | e | l | l | o |  位址 0x1000
|   ptr/5/5   |       +---+---+---+---+---+
+-------------+       +---+---+---+---+---+
| s2          | ----> | h | e | l | l | o |  位址 0x2000
|   ptr/5/5   |       +---+---+---+---+---+
+-------------+
```

#### 那為什麼 `i32` 不會失效？`Copy` Trait 登場！

```rust
let x = 5;
let y = x; // 這裡是 Copy，不是 Move！
println!("x = {}, y = {}", x, y); // 完全合法
```

像 `i32` 這種**完全住在 Stack 上、沒有任何需要特別 `drop` 的 Heap 資源**的型別，複製整份資料的成本跟搬指標一樣低，不會有 Double Free 的問題。這類型別實作了 `Copy` trait（第 05 章會詳解 trait）。

常見的 **`Copy` 型別** vs **非 `Copy`（Move）型別**：

- **是 `Copy`**（賦值後原變數仍可用）：
  - 所有整數型別（`i32`、`u8`、`usize`……）、浮點數（`f32`、`f64`）
  - 布林值 `bool`、字元 `char`
  - 不可變參考 `&T`（複製參考本身只是多抄一份唯讀門牌！但 `&mut T` **不是** `Copy`，因為寫入權只能有一份）
  - **全部元素都是 `Copy`** 的元組（如 `(i32, bool)`）與固定陣列（如 `[i32; 3]`）
- **不是 `Copy`**（賦值會發生 Move）：
  - `String`、`Vec<T>`、`HashMap<K, V>`、`Box<T>`
  - 包含任何非 `Copy` 欄位的元組（如 `(i32, String)`）與陣列（如 `[String; 2]`）

#### 何時該用 `.clone()`？

`s1.clone()` 會做**深複製（Deep Copy）**：在 Heap 上重新要一塊地，把資料完整抄一份。正因為這是有成本的動作，Rust 逼你**明確寫出 `.clone()`**，讓你一眼就能在 Code Review 時看到哪裡正在花記憶體和 CPU。

真正適合用 `.clone()` 的情況包括：你確實需要**兩份互不影響、各自獨立修改**的資料，或資料很小且處於冷路徑（不影響效能瓶頸）；**不要**只是因為借用檢查器報錯就反射性補一個 `.clone()`。

---

### 4. 函式呼叫與回傳值的所有權轉移

在 Rust 裡，**把變數傳進函式**跟**賦值給另一個變數**遵循一模一樣的規則：

- 傳入 `Copy` 型別（如 `i32`）→ **複製**一份進去，呼叫端繼續持有原變數。
- 傳入非 `Copy` 型別（如 `String`）→ **Move** 進去，函式結束時如果不把它回傳出來，它就會在函式結尾被 `drop`！
- 函式回傳非 `Copy` 型別 → 所有權 **Move 出來**交給接收者。

```mermaid
flowchart LR
    A["main: s1 擁有 hello"] -->|"move 傳入"| B["takes_ownership(s)"]
    B -->|"函式結束"| C["drop(s) 釋放記憶體"]
    D["main: s2 擁有 world"] -->|"move 傳入"| E["gives_back(s)"]
    E -->|"move 回傳"| F["main: s3 接手所有權"]
    G["main: s4 擁有 rust"] -.->|"borrow &s4 (只借不送)"| H["read_len(s: &str)"]
    H -.->|"歸還借用權"| G
```

你有沒有發現：如果每次呼叫一個小函式（例如計算字串長度），都要把 `String` 送進去、再讓函式用 Tuple `(String, usize)` 送回來，寫程式會痛苦到想摔鍵盤！這就是為什麼我們需要下一節的主角：**借用（Borrowing）**。

---

### 5. 借用（Borrowing）：參考規則、讀寫鎖直覺與 NLL

不想把東西送人，只想讓別人暫時看看或改一下，就用**參考（Reference）**——這個動作在 Rust 裡叫做**借用（Borrowing）**。

你可以把借用規則想像成**編譯期的讀寫鎖（`RWLock`）**：

1. **不可變參考 `&T`（共用借用 / 讀者）**：同一時間可以借給**任意多個人**一起讀，但誰都不能改。
2. **可變參考 `&mut T`（獨佔借用 / 寫者）**：同一時間**只能借給一個人**改，而且在這個可變參考還活著的時候，不能同時有任何其他 `&T` 或 `&mut T`。
3. **禁止懸空參考（Dangling Reference）**：參考指向的資料，**存活時間一定得比參考久**，編譯器絕對不會讓你拿到一個「指向已釋放記憶體」的指標。

```mermaid
flowchart TD
    O["Owner 擁有資料（無活躍借用）"]
    R["多個不可變參考 &T（只讀）"]
    W["單一可變參考 &mut T（獨佔讀寫）"]
    O -->|"建立 &x（可同時多個）"| R
    R -->|"全部 &x 最後一次使用完畢 (NLL)"| O
    O -->|"建立 &mut x（同時只能 1 個）"| W
    W -->|"&mut x 最後一次使用完畢 (NLL)"| O
```

#### 為什麼「有 `&` 就不能有 `&mut`」這麼嚴格？

想想其他語言最經典的崩潰：你在一個 `for` 迴圈裡走訪陣列（你正在**讀**它），迴圈體卻呼叫 `list.push(x)` 導致陣列擴容、把整塊記憶體重新搬到另一個位址（**寫**它）。這時迴圈手上的指標還指著舊位址，輕則讀到垃圾資料（迭代器失效），重則直接崩潰。Rust 在單執行緒就靠這個規則直接擋掉這類災難，而這個思維在第 07 章寫多執行緒時還會直接升級成防 Data Race 的超能力！

#### 必懂現代規則：NLL（Non-Lexical Lifetimes，非詞法作用域生命週期）

很多較舊的網路文章（早期 Rust 2015 時代）會說「參考的作用域會一直活到大括號 `}` 結尾」。**在現代 Rust（2018 / 2021 / 2024 Edition）裡已經不是這樣了！（新版 `rustc` 連 2015 Edition 也已預設啟用 NLL）**

自 **NLL** 上線後，編譯器聰明多了：**一個參考的作用域，從宣告開始，到它「最後一次被使用」的那一行就結束了**，不必傻傻等到 `}`。

```rust
let mut s = String::from("hello");

let r1 = &s; // 沒問題：不可變借用 1 開始
let r2 = &s; // 沒問題：不可變借用 2 開始
println!("{} 和 {}", r1, r2);
// r1、r2 在上面印完之後，後面再也沒有用到 -> 借用在這裡立刻結束！（NLL）

let r3 = &mut s; // 完全合法！因為 r1、r2 已經不再活躍
r3.push_str(" world");
println!("{}", r3);
```

> **記住這個差異**：如果在 `let r3 = &mut s;` 的**下面**又出現 `println!("{}", r1);`，那 `r1` 的最後使用點就被拉到 `r3` 之後，兩個借用產生重疊，這時編譯器才會報 `E0502`！

#### 解參考 `*` 與自動解參考

如果你拿著 `let r = &mut x;`，想直接把 `x` 的數值改掉，要寫 `*r += 1;`（`*` 稱為解參考運算子，意思是「順著門牌走進屋裡改東西」）。不過呼叫**方法**時（例如當 `r` 是 `&mut String` 時寫 `r.len()`、`r.push_str("!")`），Rust 會幫你**自動解參考（Auto-deref）**，所以不需要醜醜地寫 `(*r).len()`。

---

### 6. 切片（Slice）：不複製資料的「連續記憶體視窗」

假設你想拿一個字串裡的某個單字，或一個陣列裡的前三個元素。如果把那一段資料複製一份出來，既浪費記憶體又得煩惱同步問題；如果只記住一個索引 `usize`，原本的字串被改動或清空後，那個數字索引就會變得沒有意義。

Rust 的解法是**切片（Slice）**：一種**不擁有資料**、只借用原集合「連續一段區間」的胖指標（Fat Pointer，固定佔 2 個欄位：`ptr` + `len`，**沒有 `cap`**，因為它無權擴容或釋放記憶體！）。

- **字串切片 `&str`**：借用某段連續的 UTF-8 位元組。
- **一般切片 `&[T]`**：借用陣列 `[T; N]` 或動態陣列 `Vec<T>` 的連續一段元素（例如 `&[i32]`）。

```text
Stack                                         Heap
+-------------------------+
| s: String               |
|   ptr ------------------+-----------------> +---+---+---+---+---+---+---+---+---+---+---+
|   len = 11              |                   | h | e | l | l | o |   | w | o | r | l | d |
|   cap = 11              |                   +---+---+---+---+---+---+---+---+---+---+---+
+-------------------------+                     0   1   2   3   4   5   6   7   8   9  10
| world: &str = &s[6..11] |                                             ^
|   ptr ------------------+---------------------------------------------+（s.ptr + 6）
|   len = 5               |（注意：&str 沒有 cap 欄位，也沒有權力釋放 Heap）
+-------------------------+
```

#### ⚠️ UTF-8 字元邊界提醒（編譯期不會擋，執行期會 Panic！）

Rust 字串內部永遠是合法的 **UTF-8** 編碼。英文 ASCII 字元佔 1 byte，但中文字通常佔 **3 bytes**。**切片範圍的索引單位是「byte（位元組）」，不是「字數」！**

```text
字串："台灣"（共 6 bytes）
+------+------+------+------+------+------+
|  E5  |  8F  |  B0  |  E7  |  81  |  A3  |
+------+------+------+------+------+------+
   0      1      2      3      4      5
|<------ '台' ------>|<------ '灣' ------>|
```

- `&s[0..3]` → `"台"`（合法）
- `&s[3..6]` → `"灣"`（合法）
- `&s[0..2]` → 通過編譯，但**執行期會 `panic!`**，因為切在 `'台'` 的中間，產生不合法的 UTF-8！

在實務上，若要安全地按字元切割或走訪，應使用 `.chars()`、`.char_indices()` 或確認邊界方法（如 `.is_char_boundary(idx)`），不要硬寫數字索引去切非純 ASCII 字串。

#### 為什麼函式參數優先寫 `&str` 而不是 `&String`？

這是寫道地 Rust（Idiomatic Rust）的第一個重要習慣：

```rust
// ❌ 不推薦：只收得進 &String，連字串字面值 "hello" 都要被迫轉成 String 才能傳
fn greet_bad(name: &String) {
    println!("嗨，{}", name);
}

// ✅ 推薦：幾乎任何「借用字串」都能直接傳進來！
fn greet_good(name: &str) {
    println!("嗨，{}", name);
}
```

背後幫你無痛轉換的機制叫做 **Deref Coercion（自動解參考轉型）**（第 07 章會搭配 `Deref` trait 講透徹）。直覺上，你可以先把它想成「`&String` 天生可以免費看成 `&str`」：

- 傳 `&my_string`（型別 `&String`）→ **自動轉成 `&str`**，零複製！
- 傳 `&my_string[0..3]`（型別 `&str`）→ 直接收！
- 傳 `my_string.as_str()`（型別 `&str`）→ 直接收！
- 傳 `"Rust"`（型別 `&'static str`）→ 直接收！

同理，只要函式不需要增減元素或接手所有權，接收陣列／集合的參數也優先寫 **`&[T]`** 而不是 **`&Vec<T>`**，這樣呼叫端不管手上是 `Vec<i32>`（Deref Coercion）、固定陣列 `[i32; 5]`（`&[T; N]` → `&[T]` 屬於 **Unsized Coercion**，而非 Deref Coercion）還是子切片 `&nums[1..4]`，全部都能直接傳！

---

## 完整可執行程式碼範例

以下四個範例都是完整的獨立程式，統一使用 **`edition = "2021"`**。你可以在專案根目錄透過 `cargo new ch02-demo` 建立專案，把任意範例貼進 `src/main.rs` 執行 `cargo run`，或存成單檔用 `rustc --edition 2021 demo.rs` 編譯後執行。

```toml
# Cargo.toml（參考設定）
[package]
name = "ch02-demo"
version = "0.1.0"
edition = "2021"
```

### 範例 1：親眼看見 Copy、Move 與 Clone 的指標差異

```rust
// 檔案：src/main.rs（edition = "2021"）
// 示範：i32 / Tuple 的 Copy、String 的 Move、.clone() 的獨立 Heap 位址

fn main() {
    // 1. Copy 型別：完全位於 Stack，賦值會複製一份，原變數繼續可用
    let x = 42;
    let y = x;
    let point = (x, y); // 所有元素都是 Copy，整個 Tuple 也是 Copy
    let point_copy = point;
    println!("x = {}, y = {}", x, y);
    println!("point = {:?}, point_copy = {:?}", point, point_copy);

    // 2. 非 Copy 型別：String 賦值發生 Move
    let s1 = String::from("hello");
    let addr_before_move = s1.as_ptr(); // 記下 Heap 位址（只是複製一個指標數字）
    let s2 = s1; // s1 被移動給 s2，s1 從此失效！
    // 若在此存取 s1 會觸發 E0382
    println!(
        "Move 後：s2 = \"{}\", 位址相同？{}",
        s2,
        addr_before_move == s2.as_ptr()
    );

    // 3. 深複製 .clone()：Heap 上重新申請空間，兩邊互不影響
    let mut s3 = s2.clone();
    s3.push_str(", Rust!");
    println!(
        "Clone 後：s2 = \"{}\" (len={}, cap>=len? {}), 位址相同？{}",
        s2,
        s2.len(),
        s2.capacity() >= s2.len(),
        s2.as_ptr() == s3.as_ptr()
    );
    println!("修改後的 s3 = \"{}\" (len={})", s3, s3.len());
}
```

**預期輸出**（實際 `s2.capacity()` 在標準庫常見實作中為 `5`，但規範只保證 `>= len`）：

```text
x = 42, y = 42
point = (42, 42), point_copy = (42, 42)
Move 後：s2 = "hello", 位址相同？true
Clone 後：s2 = "hello" (len=5, cap>=len? true), 位址相同？false
修改後的 s3 = "hello, Rust!" (len=12)
```

---

### 範例 2：函式呼叫與回傳值的所有權進出

```rust
// 檔案：src/main.rs（edition = "2021"）
// 示範：傳入參數 Move、回傳值 Move 出來、對比用 Tuple 送回 vs 改用借用

fn main() {
    let num = 10;
    print_number(num); // i32 是 Copy，num 仍可使用
    println!("呼叫後 num 還是：{}", num);

    // 方式 A：送進去就不打算拿回來（Move 給函式，函式結束時自動 drop）
    let msg = String::from("用完即丟");
    consume_message(msg);
    // msg 已經失效，不能再使用

    // 方式 B：送進去算長度，再用 Tuple 把所有權退回來（能跑但非常囉嗦）
    let name = String::from("Alice");
    let (name_back, len) = calculate_len_with_move(name);
    println!("Tuple 退回：\"{}\" 的長度是 {}", name_back, len);

    // 方式 C（推薦）：用 &str 借用出去，所有權全程留在 main
    let fast_len = calculate_len_by_borrow(&name_back);
    println!("借用讀取：\"{}\" 的長度是 {}", name_back, fast_len);
}

fn print_number(n: i32) {
    println!("函式內收到數字：{}", n);
}

fn consume_message(s: String) {
    println!("消費並即將釋放：{}", s);
} // s 離開作用域，Heap 記憶體在此自動 drop

fn calculate_len_with_move(s: String) -> (String, usize) {
    let length = s.len();
    (s, length) // 把 s 的所有權再 Move 回給呼叫端
}

fn calculate_len_by_borrow(s: &str) -> usize {
    s.len() // 只讀取，不奪取所有權
}
```

**預期輸出**：

```text
函式內收到數字：10
呼叫後 num 還是：10
消費並即將釋放：用完即丟
Tuple 退回："Alice" 的長度是 5
借用讀取："Alice" 的長度是 5
```

---

### 範例 3：借用規則、就地修改與 NLL 實戰

```rust
// 檔案：src/main.rs（edition = "2021"）
// 示範：多個 &T 並行讀取、NLL 結束借用後立刻建立 &mut T、函式透過 &mut 修改資料

fn main() {
    let mut article = String::from("Rust");

    // 1. 可以同時持有多個不可變參考（多個讀者）
    let reader1 = &article;
    let reader2 = &article;
    println!("讀者 1 看到：{}；讀者 2 看到：{}", reader1, reader2);
    // ↑ 拜 NLL 所賜，reader1 與 reader2 的借用在此立刻結束！

    // 2. 接著馬上借出可變參考（單一寫者）完全合法
    let writer = &mut article;
    writer.push_str(" 所有權");
    println!("寫者修改後：{}", writer);
    // ↑ writer 的借用在此結束

    // 3. 交給函式就地修改（傳入 &mut String）
    append_suffix(&mut article, "真香");
    println!("最終內容：{}", article);

    // 4. 用 * 解參考修改基本型別的值
    let mut score = 80;
    let score_ref = &mut score;
    *score_ref += 15;
    println!("加分後分數：{}", score);
}

fn append_suffix(target: &mut String, suffix: &str) {
    target.push(' ');
    target.push_str(suffix);
}
```

**預期輸出**：

```text
讀者 1 看到：Rust；讀者 2 看到：Rust
寫者修改後：Rust 所有權
最終內容：Rust 所有權 真香
加分後分數：95
```

---

### 範例 4：切片 `&str`、`&[i32]`、UTF-8 邊界與 Deref Coercion

```rust
// 檔案：src/main.rs（edition = "2021"）
// 示範：first_word(&str) -> &str 同時接受各種字串型別、&[i32] 切片與安全處理中文 UTF-8

fn main() {
    // 1. 函式參數寫 &str，拜 Deref Coercion 所賜全部都能直接傳！
    let owned = String::from("hello world");
    println!("&String      -> \"{}\"", first_word(&owned));
    println!("子切片 &str  -> \"{}\"", first_word(&owned[6..11]));
    println!("字串字面值   -> \"{}\"", first_word("rustacean rocks"));
    println!("沒有空白     -> \"{}\"", first_word("single"));

    // 2. UTF-8 中文切片：一個常見中文字佔 3 bytes
    let city = String::from("台灣");
    println!("city 佔用 {} bytes", city.len()); // 6
    let first = &city[0..3]; // 邊界對齊，安全
    let second = &city[3..6]; // 邊界對齊，安全
    println!("合法切片：\"{}\" / \"{}\"", first, second);
    // 提醒：若寫 &city[0..2] 會在執行期 panic！
    println!("索引 2 是字元邊界嗎？{}", city.is_char_boundary(2));

    // 3. 陣列 / Vec 切片 &[i32]：固定陣列與動態 Vec 都能傳進同一個函式
    let arr = [10, 20, 30, 40];
    let vec_nums = vec![1, 2, 3, 4, 5];
    println!("陣列總和：{}", sum_slice(&arr));
    println!("陣列中間段總和：{}", sum_slice(&arr[1..3]));
    println!("Vec 前三項總和：{}", sum_slice(&vec_nums[0..3]));
}

// 優先寫 &str 而非 &String，回傳的切片直接借用原本的記憶體
fn first_word(s: &str) -> &str {
    let bytes = s.as_bytes();
    for (i, &byte) in bytes.iter().enumerate() {
        // ASCII 空白鍵（0x20）絕不會出現在多位元組 UTF-8 字元內部，切在 i 一定是合法邊界
        if byte == b' ' {
            return &s[0..i];
        }
    }
    s
}

// 優先寫 &[i32] 而非 &Vec<i32>
fn sum_slice(nums: &[i32]) -> i32 {
    let mut total = 0;
    for &n in nums {
        total += n;
    }
    total
}
```

**預期輸出**：

```text
&String      -> "hello"
子切片 &str  -> "world"
字串字面值   -> "rustacean"
沒有空白     -> "single"
city 佔用 6 bytes
合法切片："台" / "灣"
索引 2 是字元邊界嗎？false
陣列總和：100
陣列中間段總和：50
Vec 前三項總和：6
```

---

## 常見編譯錯誤與解法（借用檢查器翻譯蒟蒻）

遇到紅字先別慌，學會辨識這 6 個錯誤碼，你就已經解決了新手期 90% 的卡關。

### 1. `E0382`：借用或使用了已經被移走的值

- **編譯器訊息**：``error[E0382]: borrow of moved value: `s1` ``（註：若不是透過 `println!` 等巨集借用，而是直接再次 move 或使用該值，訊息會是 ``use of moved value: `s1` ``）
- **白話翻譯**：「這個東西的所有權你剛剛已經送給別人了，你手上早就空了！」

```rust
// ❌ 錯誤寫法
fn main() {
    let s1 = String::from("hello");
    let s2 = s1; // s1 的所有權移動到 s2
    println!("{} {}", s1, s2); // E0382!
}

// ✅ 正確寫法（依意圖二選一）
fn main() {
    // 選項 A：真的只想「看一眼」，就用借用 &
    let s1 = String::from("hello");
    let s2 = &s1;
    println!("{} {}", s1, s2);

    // 選項 B：如果是傳給函式後還要用，把函式參數改成 &str 而不是 String
    print_str(&s1);
    println!("main 依然擁有：{}", s1);
}

fn print_str(s: &str) {
    println!("借來印：{}", s);
}
```

---

### 2. `E0499`：同一時間存在超過一個可變參考

- **編譯器訊息**：``error[E0499]: cannot borrow `s` as mutable more than once at a time ``
- **白話翻譯**：「你不能同時把同一枝筆交給兩個人去改同一張白紙，先讓第一個人寫完還你！」

```rust
// ❌ 錯誤寫法
fn main() {
    let mut s = String::from("hello");
    let r1 = &mut s;
    let r2 = &mut s; // E0499：r1 下面還要用，兩個可變借用重疊了！
    r1.push_str("!");
    r2.push_str("?");
    println!("{}", s);
}

// ✅ 正確寫法：錯開使用時機（NLL 會自動在 r1 用完後釋放借用）
fn main() {
    let mut s = String::from("hello");
    let r1 = &mut s;
    r1.push_str("!"); // r1 最後一次使用，借用結束

    let r2 = &mut s;
    r2.push_str("?"); // 現在輪到 r2，完全合法
    println!("{}", s); // 輸出：hello!?
}
```

---

### 3. `E0502`：同時持有不可變參考與可變參考

- **編譯器訊息**：``error[E0502]: cannot borrow `s` as mutable because it is also borrowed as immutable ``
- **白話翻譯**：「有人手上還拿著唯讀視窗在盯著這份資料，你現在不准把它清空或修改！」

```rust
// ❌ 錯誤寫法
fn first_word(s: &str) -> &str {
    s.split(' ').next().unwrap_or(s)
}

fn main() {
    let mut s = String::from("hello world");
    let word = first_word(&s); // 不可變借用開始
    s.clear();                 // E0502！clear 需要 &mut s
    println!("第一個字：{}", word); // word 在這裡還被使用，借用不能提前結束
}

// ✅ 正確寫法：先把唯讀視窗用完，再去修改原資料
fn first_word(s: &str) -> &str {
    s.split(' ').next().unwrap_or(s)
}

fn main() {
    let mut s = String::from("hello world");
    let word = first_word(&s);
    println!("第一個字：{}", word); // word 最後一次使用，借用結束（NLL）
    s.clear();                      // 現在可以安全清空！
}
```

---

### 4. `E0506`：資料正在被借用時，試圖直接重新賦值

- **編譯器訊息**：``error[E0506]: cannot assign to `x` because it is borrowed ``
- **白話翻譯**：「就算 `i32` 是 `Copy` 型別，只要有人拿著 `&x` 在看它，你也不能繞過參考直接把 `x` 改掉！」

```rust
// ❌ 錯誤寫法
fn main() {
    let mut x = 10;
    let r = &x;        // 不可變借用開始
    x = 20;            // E0506！不能在 r 還活著時改寫 x
    println!("{}", r);
}

// ✅ 正確寫法：等 r 用完再賦值，或改用 &mut 透過參考修改
fn main() {
    let mut x = 10;
    let r = &x;
    println!("舊值：{}", r); // r 最後一次使用
    x = 20;                  // 合法！
    println!("新值：{}", x);
}
```

---

### 5. `E0596`：把不可變變數或 `&T` 借出成 `&mut`

- **編譯器訊息**：
  - 情況 A：``error[E0596]: cannot borrow `s` as mutable, as it is not declared as mutable ``
  - 情況 B：``error[E0596]: cannot borrow `*text` as mutable, as it is behind a `&` reference ``
- **白話翻譯**：「主人自己都沒有修改權（沒加 `mut`），或手上的門牌只是唯讀（`&`），不能發可寫的鑰匙出去！」

```rust
// ❌ 錯誤寫法（同時踩到情況 A 與情況 B）
fn append_world(text: &String) {
    text.push_str(" world"); // E0596（情況 B）：text 是不可變參考 &String
}

fn main() {
    let s = String::from("hello"); // 沒有 mut
    append_world_mut(&mut s);      // E0596（情況 A）：s 未宣告為 mut
}

fn append_world_mut(text: &mut String) {
    text.push_str(" world");
}

// ✅ 正確寫法：變數宣告加 mut，函式參數寫 &mut String
fn append_world(text: &mut String) {
    text.push_str(" world");
}

fn main() {
    let mut s = String::from("hello");
    append_world(&mut s);
    println!("{}", s);
}
```

---

### 6. `E0106`：函式回傳參考缺乏生命週期（與懸空參考 `E0515`）

- **編譯器訊息**：`error[E0106]: missing lifetime specifier`
- **白話翻譯**：「你說你要回傳一個參考，但沒告訴編譯器它跟哪個傳入的參考一樣長命（若你根本想回傳函式內的區域變數，那就是危險的懸空參考！）。」

```rust
// ❌ 錯誤寫法：試圖回傳函式內部建立的區域變數參考
fn dangle() -> &String { // E0106: missing lifetime specifier
    let s = String::from("hello");
    &s
}
// 補充：即使你強行補上生命週期 fn dangle<'a>() -> &'a String，
// 編譯器仍會立刻用 error[E0515]: cannot return reference to local variable `s` 擋下來，
// 因為 s 在函式結束時就被 drop 了！

// ✅ 正確寫法：直接把所有權 Move 出去，回傳 String
fn no_dangle() -> String {
    let s = String::from("hello");
    s
}

fn main() {
    let greeting = no_dangle();
    println!("{}", greeting);
}
```

> **預告第 05 章**：如果函式真的需要「從多個輸入參考之中挑一個回傳」（例如 `fn longest(a: &str, b: &str) -> &str`），也會遇到 `E0106`。那種情況不是懸空參考，只需要加上生命週期標註 `'a` 跟編譯器講清楚關聯即可，詳見[第 05 章：泛型、Trait 與生命週期](#/languages/rust/ch05-generics-traits-lifetimes)。

---

### 為什麼不要無腦 `.clone()`？

新手最容易養成的壞習慣，就是一看到 `E0382` 或 `E0502` 就到處塞 `.clone()`。短期好像編譯過了，但會帶來三個問題：

1. **隱形效能與記憶體黑洞**：把一個 10 MB 的 `Vec` 或在迴圈裡反覆 `.clone()`，等於主動放棄 Rust 的效能優勢，退回比 GC 語言還慢的寫法。
2. **隱藏邏輯 Bug**：如果你以為兩個變數指向同一份資料，結果中間 `.clone()` 了，改動複本**不會**反映到原件上，除錯會非常痛苦。
3. **永遠練不出借用直覺**：到了多執行緒、非同步或大型開源專案時，很多 API 會直接要求你理解誰借誰、誰擁有誰，無腦 `.clone()` 終究行不通。

> **排錯思考順序（先借、再搬、最後才複製）**：遇到所有權報錯時，先問自己三件事——① 這裡**真的需要所有權**嗎？只需要讀寫的話改成 `&T` / `&mut T` / `&str` / `&[T]`。② **借用範圍**是不是拉太長了？調整順序讓前一個借用早點結束。③ 前兩項都不行，且我確實需要「兩份互相獨立的資料」時，才大方寫下 `.clone()`。

---

## Rustlings 與 Exercism 對應練習提示

### 核心必做：Rustlings `move_semantics` 題組

> **版本提醒**：經典 Rustlings v5 的 `move_semantics` 有 6 題（`1`～`6`）；較新的 **Rustlings v6** 移除舊 v5 第 4 題，並將原 #5、#6 遞補為 `06_move_semantics/` 底下的 `4`、`5`（其中 v6 #4 也從整數改寫為 `Vec::new()`）。不管哪一版，練習目標完全一樣！

| 題號（v5 / v6） | 常見卡關點 | 破題提示（避免無腦 `.clone()`） |
| :--- | :--- | :--- |
| `move_semantics1`（v5 #1 / v6 #1） | `fill_vec` 拿走 `vec` 所有權後呼叫 `.push(88)` 失敗，因為參數預設不可變 | 在函式內用變數遮蔽 `let mut vec = vec;`（或依題目要求替接收變數加上 `mut`） |
| `move_semantics2`（v5 #2 / v6 #2） | `vec0` 傳進 `fill_vec(vec0)` 被 Move 掉，後面又要檢查／印出 `vec0`（且要求 `vec0` 內容不變、`vec1` 多了新元素） | 這裡**是少數真的需要兩份獨立 `Vec` 的情境**：可依題意在呼叫端保留 `vec0`，或改讓 `fill_vec` 接收 `&Vec<i32>` / `&[i32]`（由函式內部建立並回傳新 `Vec`），看清「為何不同於無腦 clone」 |
| `move_semantics3`（v5 #3 / v6 #3） | 題目禁止「新增行數」，所以不能再寫 `let mut vec = vec;` | 直接把 `mut` 加在函式參數簽名上：`fn fill_vec(mut vec: Vec<i32>) -> Vec<i32>` |
| `move_semantics4`（僅 v5 #4） | 題目要求重構 `fill_vec()`，讓它**不接收參數**、直接回傳建立好的 `Vec` | 把 `let mut vec = Vec::new();` 搬進 `fill_vec` 裡面，塞完資料直接回傳（示範所有權從函式內部往外 Move） |
| `move_semantics5`（v5 #5 / v6 #4） | 同時宣告 `let y = &mut x;` 與 `let z = &mut x;` 後才使用，觸發 `E0499`，且限制只能調整行順序（v5 為整數 `*y += 100;`；v6 #4 改寫為 `Vec::new()` 與 `y.push(42); z.push(13); assert_eq!(x, [42, 13]);`） | **完全不用 `.clone()`**：先寫完 `y` 的宣告與操作，利用 NLL 讓 `y` 提前結束，再宣告 `let z = &mut x;` 並完成操作 |
| `move_semantics6`（v5 #6 / v6 #5） | 限制只能「加上或拿掉 `&`」，`get_char` 不該拿走所有權、`string_uppercase` 應該拿走所有權 | **完全不用 `.clone()`**：`get_char` 改借用 `data: &String`（呼叫端傳 `&data`）；`string_uppercase` 改接 `mut data: String`（呼叫端直接傳 `data` 把所有權移進去） |

### 延伸挑戰：[Exercism — Rust Track](https://exercism.org/tracks/rust)

完成 Rustlings 後，推薦到 [Exercism — Rust Track](https://exercism.org/tracks/rust) 做字串切片與借用相關的入門題，完成後記得點進 **Community Solutions** 比較別人怎麼寫得更精簡：

- **Reverse String**：練習接收 `&str` 並安全反轉 UTF-8 字串（你會體會到為什麼不能用 byte 索引直接反轉！）。
- **Gigasecond / Leap / Bob**：這類題目能幫你習慣「什麼時候回傳新擁有的 `String`、什麼時候參數直接寫 `&str`」。

---

## 章末自我檢核題

先遮住答案自己用白話講一遍，再點開核對。**前兩題是本章必過關檢核點！**

### 第 1 題（必答）：`String` 和 `&str` 差在哪？

**參考解答**

1. **所有權**：`String` **擁有**它的字串資料（通常放在 Heap 上，離開作用域會自動 `drop`）；`&str` 是**借用**的字串切片，不擁有資料、無權釋放，它只是指向某段合法 UTF-8 記憶體的「唯讀視窗」。
2. **記憶體結構**：`String` 在 Stack 上存 `(ptr, len, cap)` 三欄，可以動態伸縮（例如 `.push_str()`）；`&str` 只存 `(ptr, len)` 兩欄，長度固定且不能直接修改內容。
3. **資料來源**：`String` 的內容來自 Heap 配置；`&str` 可以借自某個 `String` 的一部分，也可以指向寫死在執行檔唯讀區的字串字面值（`&'static str`）。
4. **函式參數慣例**：只需要讀取字串時，參數優先寫 `&str` 而非 `&String`（拜 Deref Coercion 所賜相容性最好）；需要拿走所有權或回傳新組裝的字串時，才用 `String`。

### 第 2 題（必答）：為什麼 Rust 不能同時持有不可變參考（`&T`）跟可變參考（`&mut T`）？

**參考解答**

因為「有人正在讀，同時又有人在寫」會破壞記憶體安全與資料一致性——哪怕在**單執行緒**也一樣！典型案例是：你拿了一個指向 `String` 或 `Vec` 內部緩衝區的 `&str` / `&T` 參考（讀者），接著又呼叫 `push` 或 `clear`（寫者）。`push` 可能會觸發容量不足而重新配置 Heap 記憶體（`realloc`），原本的舊位址立刻變成無效垃圾，原本的讀者指標就成了懸空指標（Use-After-Free／迭代器失效）。

Rust 把它抽象成編譯期的「讀寫鎖」規則：同一時間要嘛任意多個讀者（`&T`），要嘛唯一一個寫者（`&mut T`），徹底消除這類 Bug（多執行緒下也連帶防止 Data Race）。

### 第 3 題：為什麼 `let s2 = s1;`（`String`）之後 `s1` 不能再用，但 `let y = x;`（`i32`）可以？

**參考解答**

`String` 背後管理著一塊 Heap 記憶體，且沒有實作 `Copy` trait；如果允許 `s1` 和 `s2` 同時有效，離開作用域時兩人會重複釋放同一塊 Heap 記憶體（Double Free）。因此 Rust 預設執行 **Move**，把所有權轉交給 `s2` 並將 `s1` 標為失效。

而 `i32` 完全住在 Stack 上，沒有需要額外釋放的 Heap 資源，並實作了 `Copy` trait，賦值時直接逐位元複製一份給 `y`，兩者彼此獨立，不會有任何 Double Free 問題。

### 第 4 題：在 Rust 2021 Edition 下，下面這段程式碼會編譯失敗嗎？為什麼？

```rust
let mut s = String::from("hi");
let r1 = &s;
let r2 = &s;
println!("{} {}", r1, r2);
let r3 = &mut s;
r3.push_str("!");
println!("{}", r3);
```

**參考解答**

**不會失敗，可以正常編譯並印出 `hi hi` 與 `hi!`！**

原因在於 **NLL（Non-Lexical Lifetimes）**：參考的作用域結束於它「最後一次被使用」的那一行，而不是大括號 `}` 結尾。`r1` 與 `r2` 在第一行 `println!` 之後就再也沒有被使用，所以它們的不可變借用在那一行結束後便已釋放，接著建立可變借用 `r3 = &mut s` 完全符合借用規則。

### 第 5 題：為什麼函式參數建議寫 `fn count_words(text: &str)` 而不是 `fn count_words(text: &String)`？

**參考解答**

拜 **Deref Coercion（自動解參考轉型）** 所賜，`&String` 可以零成本自動轉成 `&str`。如果簽名寫成 `&str`，呼叫端同時可以傳入 `&String`、字串字面值 `"hello world"`、以及子切片 `&s[0..5]`；反之，若寫成 `&String`，呼叫端遇到字串字面值或切片時就被迫多做一次 Heap 配置轉成 `String`，既麻煩又浪費效能。

### 第 6 題：`let s = String::from("你好"); let part = &s[0..1];` 可以通過編譯嗎？執行時會發生什麼事？

**參考解答**

**可以通過編譯，但執行時會發生 `panic!`！**

因為 Rust 的字串內部是 UTF-8 編碼，切片範圍 `[0..1]` 的單位是 **byte** 而不是字元數。中文 `'你'` 佔用 3 個 bytes（`0..3`），切在索引 `1` 會把一個合法的 UTF-8 字元硬生生劈開，所以 Rust 會在執行期立刻 panic 保護記憶體與字串合法性。

### 第 7 題：什麼情況下「不該」用 `.clone()`？什麼情況下用 `.clone()` 是合理的？

**參考解答**

- **不該用**：只是為了讓借用檢查器閉嘴、函式明明只需要讀取或暫時借用（用 `&T` / `&mut T` / `&str` 就能解決）、或是在熱路徑迴圈裡重複深複製大型資料。這不只拖垮效能，還可能因為「改了複本卻以為改了原件」而埋下邏輯 Bug。
- **合理使用**：業務邏輯上你確實需要**兩份彼此獨立、各自修改且互不影響**的擁有權資料；或者資料非常小、處於非效能關鍵路徑，明確用 `.clone()` 換取簡潔清晰的設計時。

---

## 免費資源與延伸閱讀

搭配視覺化工具看一遍所有權箭頭圖解，印象會深刻十倍：

- **[布朗大學互動版 The Book](https://rust-book.cs.brown.edu/) 第 4 章**：**最推薦的主讀教材！** 它在官方教材裡額外加入超直覺的 **Stack / Heap 記憶體箭頭圖解**，以及每個小節後面的**互動式隨堂測驗**，專門幫你把腦中的借用檢查器直覺訓練起來。
- **[rust-lang.tw 繁中版](https://rust-lang.tw/book-tw/) 第 4 章**：如果你閱讀英文名詞有點吃力，建議先或同步對照這個繁體中文譯本，快速掌握所有權、參考、借用與切片的術語對應。
- **YouTube：[Let's Get Rusty](https://www.youtube.com/@letsgetrusty/playlists) — `Memory Management` 播放清單**：用動態影片拆解 Ownership、Borrowing、Slices 與常見錯誤訊息，很適合看完文字覺得卡卡的時候換個感官重新吸收。

---

上一章：[第 01 章：環境建置與基本語法體感](#/languages/rust/ch01-basics)｜目錄：[Rust.md](#/languages/rust/overview)｜下一章：[第 03 章：結構、列舉與模式匹配](#/languages/rust/ch03-structs-enums)
