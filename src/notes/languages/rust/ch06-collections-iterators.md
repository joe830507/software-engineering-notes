上一章：[第 05 章：泛型、Trait 與生命週期](#/languages/rust/ch05-generics-traits-lifetimes)｜目錄：[Rust.md](#/languages/rust/overview)｜下一章：[第 07 章：智慧指標與無懼並行](#/languages/rust/ch07-smart-pointers-concurrency)

# 第 06 章：常用集合、閉包與迭代器

> 本章的轉折點在於：**你的 Rust 程式碼會從「能通過借用檢查器」，進化到「簡潔、地道又零效能損耗」。**  
> 學會 `Vec<T>`、`HashMap<K, V>`、嚴格的 UTF-8 字串，再把閉包與惰性迭代器串成管線之後，寫資料轉換會比傳統的巢狀 `for` 迴圈更清楚，而且編譯器通常還能幫你產生一樣快（甚至更快）的機器碼。

---

## 本章學習目標

完成本章後，你應該能夠：

1. 分辨 `Vec<T>`、`HashMap<K, V>`、`String` 與固定大小陣列的記憶體配置差異，熟練管理容量與避免所有權/借用衝突。
2. 掌握 `HashMap::entry()` API（`or_insert`、`or_default`、`and_modify`），寫出簡潔的字頻統計與分群邏輯。
3. 理解為何 Rust 的 `String` 不能用 `s[0]` 索引，並能安全處理繁體中文等多位元組 UTF-8 字串。
4. 看懂閉包的環境捕捉方式、`move` 關鍵字的真正作用，以及 `FnOnce` ⊇ `FnMut` ⊇ `Fn` 三大 Trait 的層級關係。
5. 熟練運用 `.iter()` / `.iter_mut()` / `.into_iter()` 與常見配接器（`map`、`filter`、`filter_map`、`flat_map`、`enumerate`、`zip`、`take`、`fold`、`collect`），把多層巢狀迴圈重構為清楚的迭代器鏈。
6. 靈活使用 `collect::<Result<Vec<_>, _>>()` 等型別導向收集技巧，並理解 Rust 零成本抽象的威力。

---

## JS / Python / Java 集合與管線 vs Rust 對照表

如果你平常習慣寫 JavaScript、Python 或 Java，以下這張表能幫你快速對齊思維：

| 概念 | JavaScript / TypeScript | Python | Java | Rust |
| :--- | :--- | :--- | :--- | :--- |
| 動態陣列 | `Array`（可混放型別，配置在 Heap） | `list`（可混放型別） | `ArrayList<T>`（泛型，物件參考） | `Vec<T>`（同質型別，連續記憶體，異質資料用 `enum`） |
| 越界存取 | 回傳 `undefined` | 丟出 `IndexError` | 丟出 `IndexOutOfBoundsException` | `[i]` 直接 `panic!`；`.get(i)` 回傳 `Option<&T>` |
| 雜湊表 | `Map` / `Object` | `dict`（可用 `defaultdict`） | `HashMap<K, V>`（`computeIfAbsent`） | `HashMap<K, V>`（所有權 move＋`.entry()` API，預設 `SipHash`） |
| 字串編碼 | UTF-16 code units（`s[0]` 可能切半 Emoji） | Unicode code point 序列（`s[0]` 可用） | UTF-16 `char`（`charAt` 可能切半 Emoji） | 嚴格 UTF-8 `Vec<u8>`（**禁止** `s[0]`，區分 `bytes`/`chars`/grapheme） |
| 閉包捕捉 | 永遠捕捉參考（GC 延長存活期） | 捕捉變數綁定（修改外層需 `nonlocal`） | 只能捕捉 `effectively final` 變數 | 依用途自動選 `&T` / `&mut T` / `move`，由 `Fn`/`FnMut`/`FnOnce` 把關 |
| 處理管線 | `arr.filter().map()`（**急切執行**，每步配置新陣列） | Generator / comprehension（懶惰或急切） | `Stream`（惰性，需終端操作） | `Iterator`（**嚴格惰性**＋編譯期內聯，**零成本抽象**） |

---

## 核心概念白話解說

### 1. 常用集合：全都配置在 Heap

在第 01、02 章我們看過固定長度的陣列 `[i32; 4]` 和 Tuple，它們的大小在編譯期就固定，直接放在 Stack 上。但真實世界裡資料量常常要等執行期才知道，因此 `Vec<T>`、`HashMap<K, V>` 和 `String` 的實際資料**都配置在 Heap**，大小可以動態伸縮。

#### 1.1 `Vec<T>`：動態陣列與容量保護

```text
Stack 上的 Vec<i32>                   Heap 上的連續記憶體
+-------------------+                +----+----+----+----+----+----+
| ptr  -------------+--------------->| 10 | 20 | 30 | 40 |    |    |
| len: 4            |                +----+----+----+----+----+----+
| cap: 6            |                  ^--- 已使用 (len) ---^  ^保留^
+-------------------+
```

- **建立方式**：`Vec::new()` 建立空向量，或用巨集 `vec![1, 2, 3]` 直接帶初始值。
- **增刪元素**：`.push(val)` 接到尾端；`.pop()` 拔出最後一個元素並回傳 `Option<T>`（空的就回傳 `None`）。
- **兩種讀取方式**：
  - `v[i]`：越界直接 `panic!`（適合你**確定**索引合法的場合）。
  - `v.get(i)`：回傳 `Option<&T>`，越界時安全回傳 `None`（適合外部輸入或不確定長度的場合）。
- **容量管理（`len` vs `capacity`）**：
  - `len()` 是「目前裝了幾筆資料」，`capacity()` 是「目前 Heap 空間最多能裝幾筆」。
  - 當 `len == capacity` 又繼續 `push()` 時，`Vec` 會另外申請一塊更大的連續記憶體（標準庫實作通常是倍增），把舊資料搬過去並釋放舊空間（**reallocation**）。
  - 如果事先大概知道會有幾筆資料，用 `Vec::with_capacity(n)` 一次要好空間，就能省下反覆搬移記憶體的成本。
- **為什麼不能邊拿元素參考、邊 `push()`？**  
  想像一下：你拿了 `let first = &v[0];` 指向舊的 Heap 位址，接著呼叫 `v.push(4)` 觸發了 reallocation，舊的 Heap 記憶體立刻被釋放——`first` 當場就會變成指向無效記憶體的懸空指標（Dangling Pointer）！Java/Python 靠 GC 藏住這類危險，C++ 則會悄悄炸掉；Rust 直接靠借用檢查器在編譯期擋下 `E0502`。
- **想在同一個 `Vec` 放不同型別資料怎麼辦？**  
  JS/Python 可以直接 `[1, "hi", true]`，但 Rust 要求 `Vec<T>` 每個元素大小一致。解法是**定義一個 `enum`**（例如 `enum Cell { Int(i32), Float(f64), Text(String) }`），再建立 `Vec<Cell>`。搭配 `match` 還能獲得編譯期窮舉檢查的保護！

#### 1.2 `HashMap<K, V>`：所有權轉移與 `.entry()` 神器

使用前記得 `use std::collections::HashMap;`（它不在預設 prelude 中）。

- **`insert(k, v)` 會拿走所有權**：如果 `K` 或 `V` 實作 `Copy`（例如 `i32`、`&str`），會直接複製；若是 `String` 這種沒有實作 `Copy` 的型別，傳進 `insert()` 後原本的變數就會被 **move** 進去而失效！
- **`get(&k)` 回傳 `Option<&V>`**：找不到鍵時不會丟例外或回傳 `null`。另外多虧標準庫的 `Borrow` trait，對 `HashMap<String, i32>` 查詢時可以直接寫 `map.get("Alice")`，不用每次都多建一個 `String`。
- **預設雜湊演算法**：Rust 的 `HashMap` 預設使用 **SipHash**（具抗 HashDoS 碰撞設計的鍵控雜湊函數，keyed hash function；注意它並非 SHA-256 這類一般密碼學雜湊函數）。若在效能關鍵、且確定鍵來源可信的內部程式中，才會視需求換成非密碼學雜湊器。
- **重點必學：`.entry()` API**：  
  在 Python 你可能會寫 `if k not in d: d[k] = 0; d[k] += 1` 或用 `defaultdict(int)`。在 Rust 裡，查一次再改一次不但囉嗦，還會做兩次雜湊查找！`.entry(k)` 只需查找一次，回傳 `Entry` 列舉，搭配以下方法超級順手：
  - `.or_insert(val)`：沒有就插入 `val`，最後**無論是否存在**都回傳該值的 `&mut V`（改寫字頻統計只要 `*count += 1;`！）。
  - `.or_insert_with(|| compute())`：跟 `or_insert` 類似，但預設值計算成本高時可以延遲執行閉包。
  - `.or_default()`：若 `V` 實作 `Default`（如 `i32` 預設 `0`、`Vec<T>` 預設空向量），直接填入預設值並回傳 `&mut V`。
  - `.and_modify(|v| ...)`：如果鍵**已經存在**，就先用閉包就地修改原本的值；通常接在 `.or_insert(...)` 前面，用來區分「首次出現」和「更新舊值」。

#### 1.3 深入 UTF-8 字串：為什麼 Rust 禁止 `s[0]`？

在 Rust 裡，**`String` 本質上就是一個「保證內容永遠是合法 UTF-8」的 `Vec<u8>`**，而 `&str` 則是借用的一段合法 UTF-8 位元組切片。

我們拿繁體中文 `"你好世界"` 來看看它的底層長相（每個常用中文字在 UTF-8 都佔 **3 bytes**，所以總共 **12 bytes**）：

```text
字串："你好世界"
位元組索引：  0    1    2    3    4    5    6    7    8    9   10   11
十進位值：  [228][189][160][229][165][189][228][184][150][231][149][140]
字元邊界：  |<---- 你 ----->|<---- 好 ----->|<---- 世 ----->|<---- 界 ----->|
```

Rust 刻意禁止 `s[0]`，背後有兩個非常實際的原因：

1. **避免回傳無意義的「半個字」**：`s[0]` 如果回傳 byte，對 `"你好世界"` 會拿到 `228`（`0xE4`），這根本不是 `'你'`，也不是任何合法字元。
2. **效能承諾（沒有隱形 O(n)）**：在 UTF-8 裡，每個字元佔 1～4 個 bytes 不等，根本無法在 O(1) 時間算出「第 k 個字元在哪個位元組」，必須從頭掃描。Rust 不想讓你以為 `s[k]` 是 O(1) 索引而默默拖慢效能。

在 Rust 裡看字串有**三種視角**，使用前要先想清楚你需要哪一種：

| 視角 | 方法 / 工具 | `"你好世界"` 的結果 | 說明 |
| :--- | :--- | :--- | :--- |
| 位元組（Bytes） | `.bytes()` | 12 個 `u8` | 底層原始 UTF-8 編碼，網路傳輸或二進位協定用 |
| Unicode 純量值（Scalar Values） | `.chars()` | `['你', '好', '世', '界']`（4 個 `char`，每個固定 4 bytes） | 多數文字處理已足夠，但遇到組合字元會拆開 |
| 字素叢集（Grapheme Clusters） | 外部 crate `unicode-segmentation` | 最接近「人類肉眼看到的單一字元」 | 例如 `"e\u{0301}"`（é）或家庭 Emoji `"👨‍👩‍👧‍👦"`，標準庫未內建 |

> **切片警告**：對字串做範圍切片（例如 `&s[0..6]`）時，起點與終點**必須剛好落在 UTF-8 字元邊界上**！若寫 `&"你好世界"[0..1]`，編譯會過，但執行期會直接 `panic!`（訊息會指出 `byte index 1 is not a char boundary; it is inside '你' (bytes 0..3)`）。想避免 panic，請改用 `.get(0..6)`（回傳 `Option<&str>`）或先以 `.is_char_boundary(i)` 檢查。

另外補充一個小陷阱：用 `+` 串接字串（`s1 + &s2`）時，底層簽名是 `fn add(self, s: &str) -> String`，**左邊的 `s1` 會被 move 走**！想優雅組合多個字串又不想消耗所有權，優先使用 `format!("{s1}{s2}")`。

---

### 2. 閉包（Closures）：能捕捉環境的匿名函式

閉包的語法用兩條直線包住參數，跟 Ruby 很像：

```rust
let add_one = |x| x + 1;
let add_typed = |x: i32, y: i32| -> i32 { x + y };
let greet = || println!("哈囉，Rust！");
```

有三個容易讓其他語言開發者意外的重點：

1. **型別推論只鎖定一次**：閉包不需要像 `fn` 一樣強制寫型別，但編譯器會從**第一次呼叫**推論並鎖死參數與回傳型別。如果第一次傳 `String`，第二次傳 `i32`，就會直接撞到 `E0308`（它不會自動變成泛型函式）。
2. **三種捕捉方式與 `move` 關鍵字**：  
   編譯器會依閉包內部怎麼使用外部變數，自動選擇**限制最少**的捕捉方式：
   - 不可變借用（`&T`）
   - 可變借用（`&mut T`）
   - 取得所有權（`T`）  
   如果在 `||` 前面加上 `move`，就會**強制**把閉包用到的外部變數以所有權（或 `Copy`）的方式搬進閉包裡。這在開新執行緒（第 07 章）或從函式回傳閉包時非常重要，避免閉包借用已釋放的區域變數而無法通過生命週期檢查。
3. **閉包三大 Trait 層級關係（`FnOnce` ⊇ `FnMut` ⊇ `Fn`）**：

```mermaid
flowchart LR
    subgraph FnOnce["FnOnce（所有閉包至少都會實作）"]
        subgraph FnMut["FnMut（不把捕捉變數 move 出去）"]
            subgraph Fn["Fn（不修改也不 move 捕捉變數）"]
                A["只讀取外部環境，或完全不捕捉"]
            end
            B["會修改外部變數，呼叫時需 &mut"]
        end
        C["會消耗或移出捕捉變數，最多呼叫一次"]
    end
```

用最白話的一句話記住這個包含關係：
- **所有閉包都至少實作 `FnOnce`**（至少能被呼叫一次；如果在閉包體內把捕捉到的變數 move 出去或 `drop` 掉，就**只**有 `FnOnce`）。
- **不把外部變數 move 出去**的閉包，會同時實作 **`FnMut`**（可以呼叫多次，並且能透過 `&mut` 修改捕捉到的變數；呼叫端必須把閉包變數宣告成 `mut`）。
- **既不 move 出去、也不修改外部變數**的閉包，會同時實作 **`Fn`**（可以安全地重複呼叫，甚至透過不可變參考 `&self` 呼叫）。

> **超常見誤解澄清**：`move` 關鍵字只決定閉包「**怎麼把外部變數帶進來**」，**不代表**它就只實作 `FnOnce`！  
> 例如 `let s = String::from("hi"); let f = move || println!("{s}");`——雖然 `s` 被 move 進閉包裡，但閉包體內**只讀取** `s`，並沒有把 `s` 移出或改寫它，因此 `f` 依然實作 **`Fn`**，可以被呼叫無限次！

---

### 3. 迭代器（Iterators）：惰性管線與零成本抽象

Rust 裡只要實作了 `Iterator` trait（核心只有一個 `next(&mut self) -> Option<Self::Item>` 方法），就能使用一整套函式式處理方法。

#### 3.1 惰性（Lazy）本質

在 JavaScript 裡，`arr.filter(...).map(...)` **每一層都會立刻跑完整個陣列並配置一個全新的中繼陣列**。  
在 Rust 裡，迭代器配接器（Iterator Adaptors）都是**惰性的**：只呼叫 `.iter().filter(...).map(...)` 其實**一行運算都不會執行**，它只是組裝好一條待命的管線。直到最後接上**消耗型配接器（Consuming Adaptor）**——例如 `.collect()`、`.sum()`、`.fold()`、`.for_each()`、`.count()`、`.find()`——管線才會逐筆把資料「拉」過去執行。

```mermaid
flowchart LR
    Src["集合 Vec"] -->|"v.iter() 借出 &T"| Lazy
    subgraph Lazy["惰性階段（只組裝管線，不執行、不配置中繼 Vec）"]
        F[".filter(...)"] --> M[".map(...)"]
    end
    M -->|"逐筆拉取並計算"| C[".collect()（消耗型配接器）"]
    C --> Out["產出目標集合"]
```

#### 3.2 迭代器三兄弟與 `for` 迴圈對照

| 方法 | 產生元素型別 | 對原集合的影響 | 對應的 `for` 迴圈寫法 |
| :--- | :--- | :--- | :--- |
| `.iter()` | `&T` | 不可變借用（呼叫後集合仍可用） | `for x in &v` |
| `.iter_mut()` | `&mut T` | 可變借用（可就地修改元素） | `for x in &mut v` |
| `.into_iter()` | `T` | **消耗所有權**（呼叫後原集合失效） | `for x in v` |

小祕密：`for x in &v` 底層其實就是呼叫 `(&v).into_iter()`，因為標準庫替 `&Vec<T>` 實作了 `IntoIterator<Item = &T>`（對 `&mut Vec<T>` 也是同理，會產出 `&mut T`）。

#### 3.3 常用配接器速查與 `&&x` 陷阱

- **轉換與篩選**：
  - `.map(|x| ...)`：一對一轉換元素。
  - `.filter(|x| bool)`：保留回傳 `true` 的元素。**注意**：`.filter()` 會把「元素的參考」傳給閉包，所以接在 `.iter()` 後面時（元素已是 `&T`），閉包會收到 **`&&T`**！
    - 寫法 A：`v.iter().filter(|&&x| x > 1)`（拆掉兩層參考，要求 `T: Copy`）
    - 寫法 B：`v.iter().copied().filter(|&x| x > 1)`（先複製成 `T`，閉包只拆一層 `&`，產出也直接是 `T`！）
    - 若型別不是 `Copy`（例如 `String`），想複製改用 `.cloned()`，或直接借用處理 `|s| s.len() > 3`。
  - `.filter_map(|x| Option<U>)`：邊篩選邊轉換，自動保留 `Some(u)`、丟掉 `None`。
  - `.flat_map(|x| iter)`：把每個元素展開成子迭代器後攤平（非常適合取代兩層巢狀迴圈！）。
- **搭配與切片**：
  - `.enumerate()`：幫每個元素加上索引 `(usize, Item)`。
  - `.zip(other)`：把兩條迭代器兩兩配對成 `(A, B)`，以較短者為準。
  - `.take(n)` / `.skip(n)`：只取前 `n` 筆 / 跳過前 `n` 筆。
- **消耗與聚合**：
  - `.fold(init, |acc, x| ...)`：帶初始值的累積計算（類似 JS 的 `reduce`）。
  - `.sum()` / `.count()` / `.any()` / `.all()` / `.find()`：求和、計數、存在性檢查、搜尋。
  - `.collect()`：把結果收集進目標集合。因為目標型別很多（`Vec`、`HashMap`、`String`……），通常要寫**型別註記**（`let out: Vec<i32> = ...`）或 **turbofish 語法**（`.collect::<Vec<_>>()`）。
- **超好用黑魔法：`collect::<Result<Vec<_>, _>>()`**  
  如果你把一堆輸入 `.map()` 成 `Result<T, E>`（例如批次解析整數），可以直接 `.collect::<Result<Vec<_>, _>>()`！全部成功就得到 `Ok(Vec<T>)`；**只要中途遇到第一個 `Err(e)`，它會立刻短路停下來並回傳 `Err(e)`**。同樣的技巧也適用於 `Option<Vec<_>>`！

#### 3.4 零成本抽象（Zero-Cost Abstractions）

在許多語言裡，「寫起來漂亮（函式式管線）」和「跑起來快（手寫迴圈）」常常只能二選一。但 Rust 奉行**零成本抽象**：透過泛型單態化（Monomorphization，第 05 章學過）與編譯器內聯展開（Inlining），你寫的 `.iter().filter().map().collect()` 鏈在 release 編譯下，幾乎會被展開成跟手寫迴圈一樣緊實的機器碼——而且因為編譯器更清楚迭代器的存取邊界，**常常還能消除多餘的陣列邊界檢查**，速度等同甚至超越手寫 `for` 迴圈！

---

## 可直接執行的完整程式碼範例

> 以下所有範例都**只使用 Rust 標準庫（無任何外部 crate）**，適用 `edition = "2021"`（搭配支援 inline format args `{var}` 的 Rust 1.58 以上工具鏈）。
>
> **執行方式**（擇一）：
> - 用 `rustc` 直接編譯單檔：
>   - macOS / Linux：`rustc --edition 2021 demo.rs && ./demo`
>   - Windows PowerShell：`rustc --edition 2021 demo.rs; .\demo.exe`
> - 用 `cargo` 專案執行：建立 `cargo new ch06_demo`，把程式碼貼入 `src/main.rs`，再執行 `cargo run`。

### 範例一：`Vec<T>` 容量管理、安全存取與 `enum` 異質集合

檔名建議：`vec_demo.rs`

```rust
#[derive(Debug)]
enum SpreadsheetCell {
    Int(i32),
    Float(f64),
    Text(String),
}

fn main() {
    // 1. 預先配置容量，減少擴容時重新搬移 Heap 記憶體的次數
    let mut nums: Vec<i32> = Vec::with_capacity(4);
    println!("初始狀態 -> len: {}, capacity: {}", nums.len(), nums.capacity());

    nums.push(10);
    nums.push(20);
    nums.push(30);
    nums.push(40);
    println!("裝滿 4 筆 -> len: {}, capacity: {}", nums.len(), nums.capacity());

    // 超過容量再 push，Vec 會自動重新配置更大的空間（標準庫通常會倍增）
    nums.push(50);
    println!("第 5 筆後 -> len: {}, capacity: {}", nums.len(), nums.capacity());

    // 2. 直接索引 [i] vs 安全存取 get(i)
    let third: i32 = nums[2]; // i32 實作 Copy，這裡直接複製出來
    println!("索引 [2] 的值：{third}");

    match nums.get(10) {
        Some(value) => println!("索引 10 的值：{value}"),
        None => println!("索引 10 超出範圍，get() 安全回傳 None（不會 panic）"),
    }

    // 3. pop() 移除並回傳最後一個元素（Option<T>）
    if let Some(last) = nums.pop() {
        println!("pop() 取出：{last}，目前長度：{}", nums.len());
    }

    // 4. 在同一個 Vec 中透過 enum 存放不同型別的資料
    let row = vec![
        SpreadsheetCell::Int(42),
        SpreadsheetCell::Float(3.14),
        SpreadsheetCell::Text(String::from("臺北")),
    ];

    for cell in &row {
        match cell {
            SpreadsheetCell::Int(n) => println!("整數儲存格：{n}"),
            SpreadsheetCell::Float(f) => println!("浮點數儲存格：{f}"),
            SpreadsheetCell::Text(s) => println!("文字儲存格：{s}"),
        }
    }
}
```

預期輸出（`capacity` 在擴容後的確切數值屬標準庫實作細節，通常為 `8`）：

```text
初始狀態 -> len: 0, capacity: 4
裝滿 4 筆 -> len: 4, capacity: 4
第 5 筆後 -> len: 5, capacity: 8
索引 [2] 的值：30
索引 10 超出範圍，get() 安全回傳 None（不會 panic）
pop() 取出：50，目前長度：4
整數儲存格：42
浮點數儲存格：3.14
文字儲存格：臺北
```

### 範例二：`HashMap::entry` 字頻統計與多種慣用法

檔名建議：`hashmap_entry_demo.rs`

```rust
use std::collections::HashMap;

fn main() {
    let text = "rust is fast rust is safe fast and fun";

    // 1. 最經典的字頻統計慣用法：entry().or_insert(0)
    let mut counts: HashMap<&str, usize> = HashMap::new();
    for word in text.split_whitespace() {
        // or_insert(0) 若鍵不存在會先插入 0，最後一律回傳該值的 &mut usize
        let count = counts.entry(word).or_insert(0);
        *count += 1;
    }

    // HashMap 走訪順序不固定（受 SipHash 隨機化影響），這裡排序後方便觀察
    let mut sorted: Vec<(&str, usize)> = counts.iter().map(|(&w, &c)| (w, c)).collect();
    sorted.sort_by_key(|&(w, _)| w);
    println!("字頻統計：");
    for (word, count) in sorted {
        println!("  {word}: {count}");
    }

    // 2. or_default()：利用 Default trait 自動填入空 Vec
    let mut groups: HashMap<&str, Vec<&str>> = HashMap::new();
    for item in [("水果", "蘋果"), ("蔬菜", "高麗菜"), ("水果", "芒果")] {
        groups.entry(item.0).or_default().push(item.1);
    }
    println!("水果群組：{:?}", groups.get("水果"));

    // 3. and_modify() + or_insert()：區分「首次新增」與「已有資料就更新」
    let mut scores: HashMap<String, i32> = HashMap::new();
    let player = String::from("Alice");

    // 第一次：沒有 Alice，跳過 and_modify，執行 or_insert(10)
    scores
        .entry(player.clone())
        .and_modify(|s| *s += 5)
        .or_insert(10);

    // 第二次：已有 Alice，執行 and_modify 加 5 變成 15
    // 這裡直接把 player move 進 HashMap，之後就不能再使用 player
    scores
        .entry(player)
        .and_modify(|s| *s += 5)
        .or_insert(10);

    // 拜 Borrow trait 之賜，HashMap<String, i32> 可以直接用 &str 查詢！
    println!("Alice 分數：{:?}", scores.get("Alice"));
}
```

預期輸出：

```text
字頻統計：
  and: 1
  fast: 2
  fun: 1
  is: 2
  rust: 2
  safe: 1
水果群組：Some(["蘋果", "芒果"])
Alice 分數：Some(15)
```

### 範例三：UTF-8 字串深入（繁體中文多位元組切片安全示範）

檔名建議：`utf8_demo.rs`

```rust
fn main() {
    let greeting = String::from("你好世界");

    // 1. len() 回傳的是「位元組數」，每個繁體中文字佔 3 個 bytes
    println!("字串內容：{greeting}");
    println!("len() 位元組數：{}", greeting.len());
    println!("chars().count() 字元數：{}", greeting.chars().count());

    // 2. 檢視底層 UTF-8 bytes（共 12 個位元組）
    let raw_bytes: Vec<u8> = greeting.bytes().collect();
    println!("UTF-8 bytes ({} bytes)：{:?}", raw_bytes.len(), raw_bytes);

    // 3. 逐個 Unicode 純量值（char）走訪
    print!("chars()：");
    for (idx, ch) in greeting.chars().enumerate() {
        print!("[{idx}: {ch}] ");
    }
    println!();

    // 4. 切片必須落在字元邊界上：「你」佔 0..3，「好」佔 3..6
    let first_two = &greeting[0..6];
    println!("合法切片 [0..6]：{first_two}");

    // 注意：若取消下一行註解並執行，程式會當場 panic：
    // byte index 1 is not a char boundary; it is inside '你' (bytes 0..3) of `你好世界`
    // let _bad = &greeting[0..1];

    // 改用 is_char_boundary() 與 get() 就能安全處理，不會 panic
    println!("is_char_boundary(1)：{}", greeting.is_char_boundary(1));
    println!("安全切片 get(0..1)：{:?}", greeting.get(0..1));
    println!("安全切片 get(6..12)：{:?}", greeting.get(6..12));

    // 5. 字串串接：優先用 format!，不會像 `+` 一樣把左側 String move 走
    let prefix = String::from("哈囉");
    let full = format!("{prefix}，{greeting}！");
    println!("format! 結果：{full}（prefix 仍可用：{prefix}）");

    // 6. 組合字元陷阱：外觀是一個 é，底層卻是 'e' + 結合重音符號 U+0301
    let accented = String::from("e\u{0301}");
    println!(
        "組合字元 `{accented}` -> bytes: {}, chars: {}",
        accented.len(),
        accented.chars().count()
    );
}
```

預期輸出：

```text
字串內容：你好世界
len() 位元組數：12
chars().count() 字元數：4
UTF-8 bytes (12 bytes)：[228, 189, 160, 229, 165, 189, 228, 184, 150, 231, 149, 140]
chars()：[0: 你] [1: 好] [2: 世] [3: 界] 
合法切片 [0..6]：你好
is_char_boundary(1)：false
安全切片 get(0..1)：None
安全切片 get(6..12)：Some("世界")
format! 結果：哈囉，你好世界！（prefix 仍可用：哈囉）
組合字元 `é` -> bytes: 3, chars: 2
```

### 範例四：`Fn` / `FnMut` / `FnOnce` 閉包三大 Trait 與 `move`

檔名建議：`closures_demo.rs`

```rust
// Fn：只需讀取外部環境，可重複呼叫
fn apply_twice<F: Fn()>(f: F) {
    f();
    f();
}

// FnMut：會修改外部環境，接收端必須宣告 mut f
fn run_mut_twice<F: FnMut()>(mut f: F) {
    f();
    f();
}

// FnOnce：消耗外部環境（或只保證能呼叫一次）
fn consume_once<F: FnOnce() -> String>(f: F) -> String {
    f()
}

fn main() {
    // 1. Fn：只借用外部變數來讀取
    let label = String::from("Rust");
    let read_only = || println!("讀取外部變數：{label}");
    apply_twice(read_only);
    println!("呼叫後 label 仍在：{label}");

    // 2. FnMut：修改外部變數，閉包綁定本身必須宣告為 mut
    let mut counter = 0;
    let mut increment = || {
        counter += 1;
        println!("計數器：{counter}");
    };
    // &mut F 在 F: FnMut 時也實作 FnMut，因此借出去呼叫完後仍可再用 increment
    run_mut_twice(&mut increment);
    increment();
    println!("最終計數：{counter}");

    // 3. FnOnce：直接把捕捉到的變數 move 出去回傳
    let secret = String::from("一次性密鑰");
    let take_secret = || secret;
    let received = consume_once(take_secret);
    println!("取得：{received}");

    // 4. 關鍵觀念：加上 move 只代表「捕捉時取得所有權」，不代表不能實作 Fn！
    let owned_msg = String::from("搬進閉包但只做讀取");
    let moved_but_fn = move || println!("move 閉包：{owned_msg}");
    apply_twice(moved_but_fn);
}
```

預期輸出：

```text
讀取外部變數：Rust
讀取外部變數：Rust
呼叫後 label 仍在：Rust
計數器：1
計數器：2
計數器：3
最終計數：3
取得：一次性密鑰
move 閉包：搬進閉包但只做讀取
move 閉包：搬進閉包但只做讀取
```

### 範例五（檢核點核心）：兩層巢狀迴圈過濾 → 改寫為清楚的迭代器鏈

檔名建議：`nested_loop_vs_iter.rs`

這個範例模擬一個常見需求：從一批訂單（`Order`）中找出**已付款**、且明細項目（`Item`）符合「數量 ≥ 2 且單價 ≥ 300」的項目，格式化為報表字串。

```rust
struct Item {
    name: &'static str,
    price: u32,
    qty: u32,
}

struct Order {
    id: u32,
    paid: bool,
    items: Vec<Item>,
}

// 改寫前：兩層巢狀 for 迴圈（狀態分散、必須維護可變的 results 陣列）
fn filter_with_loops(orders: &[Order]) -> Vec<String> {
    let mut results = Vec::new();
    for order in orders {
        if !order.paid {
            continue;
        }
        for item in &order.items {
            if item.qty >= 2 && item.price >= 300 {
                let subtotal = item.price * item.qty;
                results.push(format!(
                    "訂單#{} - {} (x{} = ${})",
                    order.id, item.name, item.qty, subtotal
                ));
            }
        }
    }
    results
}

// 改寫後：一條清楚的迭代器鏈（宣告式描述「留下什麼、怎麼轉換」）
fn filter_with_iterators(orders: &[Order]) -> Vec<String> {
    orders
        .iter()
        .filter(|order| order.paid)
        .flat_map(|order| {
            order
                .items
                .iter()
                .filter(|item| item.qty >= 2 && item.price >= 300)
                // 這裡需要 `move` 把參考 `order: &Order` 複製進內層閉包，
                // 否則內層閉包會借用 flat_map 參數的區域綁定而無法回傳！
                .map(move |item| {
                    let subtotal = item.price * item.qty;
                    format!(
                        "訂單#{} - {} (x{} = ${})",
                        order.id, item.name, item.qty, subtotal
                    )
                })
        })
        .collect()
}

fn main() {
    let orders = vec![
        Order {
            id: 101,
            paid: true,
            items: vec![
                Item { name: "機械鍵盤", price: 2500, qty: 2 },
                Item { name: "滑鼠墊", price: 200, qty: 5 },
            ],
        },
        Order {
            id: 102,
            paid: false,
            items: vec![
                Item { name: "螢幕支架", price: 1200, qty: 2 },
            ],
        },
        Order {
            id: 103,
            paid: true,
            items: vec![
                Item { name: "USB-C 傳輸線", price: 350, qty: 1 },
                Item { name: "行動電源", price: 890, qty: 3 },
            ],
        },
    ];

    let by_loop = filter_with_loops(&orders);
    let by_iter = filter_with_iterators(&orders);
    assert_eq!(by_loop, by_iter);

    for line in &by_iter {
        println!("{line}");
    }
}
```

預期輸出：

```text
訂單#101 - 機械鍵盤 (x2 = $5000)
訂單#103 - 行動電源 (x3 = $2670)
```

### 範例六：常用配接器全餐與 `collect::<Result<Vec<_>, _>>()` 黑魔法

檔名建議：`iterator_adaptors_demo.rs`

```rust
use std::num::ParseIntError;

fn main() {
    // 1. 驗證惰性：沒有接消耗型配接器前，map 閉包完全不會被呼叫
    //    小提醒：[1, 2, 3].iter() 因常數陣列的 rvalue static promotion 可跨陳述句存活；
    //    若改寫成 vec![1, 2, 3].iter() 則會撞 E0716（暫時值提早釋放），須先綁定變數再取 .iter()。
    let lazy_iter = [1, 2, 3].iter().map(|x| {
        println!("正在處理：{x}");
        x * 10
    });
    println!("建立完 lazy_iter 了（這行之前不會有任何處理輸出）");
    let materialized: Vec<i32> = lazy_iter.collect();
    println!("collect() 觸發後：{materialized:?}");

    // 2. &&x vs copied() + &x
    let nums = vec![1, 2, 3, 4, 5, 6];
    let evens_v1: Vec<i32> = nums
        .iter()
        .filter(|&&x| x % 2 == 0) // iter() 給 &i32，filter 再借一層變成 &&i32
        .copied()
        .collect();
    let evens_v2: Vec<i32> = nums
        .iter()
        .copied() // 先複製成 i32
        .filter(|&x| x % 2 == 0) // filter 只需拆一層 &i32
        .collect();
    assert_eq!(evens_v1, evens_v2);
    println!("偶數：{evens_v2:?}");

    // 3. zip() + enumerate() + take() + fold()
    let names = ["小明", "小華", "小美", "阿強"];
    let scores = [85, 92, 78, 95];
    let top3: Vec<String> = names
        .iter()
        .zip(scores.iter())
        .enumerate()
        .take(3)
        .map(|(idx, (name, score))| format!("{}. {name}: {score} 分", idx + 1))
        .collect();
    println!("前三筆：{top3:?}");

    let total: i32 = scores.iter().copied().fold(0, |acc, s| acc + s);
    println!("總分（fold）：{total}");

    // 4. filter_map()：解析成功留下 Some(v)，失敗變 None 自動丟棄
    let raw = ["10", "oops", "25", "N/A", "7"];
    let valid_nums: Vec<i32> = raw
        .iter()
        .filter_map(|s| s.parse::<i32>().ok())
        .collect();
    println!("只留合法數字（filter_map）：{valid_nums:?}");

    // 5. 黑魔法：collect::<Result<Vec<_>, _>>() —— 遇錯立刻短路回傳 Err！
    let ok_inputs = ["10", "20", "30"];
    let bad_inputs = ["10", "abc", "30"];

    let ok_result: Result<Vec<i32>, ParseIntError> =
        ok_inputs.iter().map(|s| s.parse::<i32>()).collect();
    let bad_result = bad_inputs
        .iter()
        .map(|s| s.parse::<i32>())
        .collect::<Result<Vec<_>, _>>();

    println!("全部合法：{ok_result:?}");
    println!("含非法輸入：{bad_result:?}");
}
```

預期輸出：

```text
建立完 lazy_iter 了（這行之前不會有任何處理輸出）
正在處理：1
正在處理：2
正在處理：3
collect() 觸發後：[10, 20, 30]
偶數：[2, 4, 6]
前三筆：["1. 小明: 85 分", "2. 小華: 92 分", "3. 小美: 78 分"]
總分（fold）：350
只留合法數字（filter_map）：[10, 25, 7]
全部合法：Ok([10, 20, 30])
含非法輸入：Err(ParseIntError { kind: InvalidDigit })
```

---

## 常見編譯錯誤與解法

### 1. `E0277`：試圖用 `[0]` 直接索引 `String`

- **錯誤寫法**：
  ```rust
  fn main() {
      let s = String::from("你好世界");
      let first = s[0];
      println!("{first}");
  }
  ```
- **近似 `rustc` 訊息**：
  ```text
  error[E0277]: the type `str` cannot be indexed by `{integer}`
   --> src/main.rs:3:19
    |
  3 |     let first = s[0];
    |                   ^ string indices are ranges of `usize`
    |
    = help: the trait `SliceIndex<str>` is not implemented for `{integer}`
    = note: required for `String` to implement `Index<{integer}>`
  ```
- **白話翻譯**：UTF-8 字串不支援整數單點索引，只能用「位元組範圍」切片或走訪字元。
- **正確寫法**：
  ```rust
  let first_char = s.chars().next(); // Option<char> -> Some('你')
  let first_slice = s.get(0..3);     // Option<&str> -> Some("你")
  ```

### 2. `E0502`：拿著 `Vec` 元素的不可變參考，同時 `push()`

- **錯誤寫法**：
  ```rust
  fn main() {
      let mut v = vec![1, 2, 3];
      let first = &v[0];
      v.push(4);
      println!("第一個元素：{first}");
  }
  ```
- **近似 `rustc` 訊息**：
  ```text
  error[E0502]: cannot borrow `v` as mutable because it is also borrowed as immutable
   --> src/main.rs:4:5
    |
  3 |     let first = &v[0];
    |                  - immutable borrow occurs here
  4 |     v.push(4);
    |     ^^^^^^^^^ mutable borrow occurs here
  5 |     println!("第一個元素：{first}");
    |                            ----- immutable borrow later used here
  ```
- **白話翻譯**：`v.push(4)` 可能觸發重新配置（reallocation），會讓 `first` 指向被釋放的舊記憶體！
- **正確寫法**：若是 `Copy` 型別直接複製數值（`let first = v[0];`），或先把 `first` 用完再 `push()`。

### 3. `E0382`：`for x in v` 或 `HashMap::insert()` 消耗所有權後又繼續使用

- **錯誤寫法 A（`for x in nums` 等同 `into_iter()`）**：
  ```rust
  fn main() {
      let nums = vec![10, 20, 30];
      for n in nums {
          println!("{n}");
      }
      println!("共有 {} 筆", nums.len());
  }
  ```
- **錯誤寫法 B（`HashMap::insert()` 拿走 `String` 所有權）**：
  ```rust
  use std::collections::HashMap;

  fn main() {
      let key = String::from("Rust");
      let mut map = HashMap::new();
      map.insert(key, 100);
      println!("鍵名：{key}");
  }
  ```
- **近似 `rustc` 訊息**：
  ```text
  error[E0382]: borrow of moved value: `nums`
  error[E0382]: borrow of moved value: `key`
  ```
- **白話翻譯**：值已經被搬進迭代器或 `HashMap` 裡了，原本的變數是空的，不能再用。
- **正確寫法**：
  - 走訪時改成借用：`for n in &nums { println!("{n}"); }`
  - `HashMap` 插入前先使用 `key`，或傳入 `key.clone()`（若只是短暫使用且生命週期許可，也可設計成 `HashMap<&str, i32>`）。

### 4. `E0283`（與 `E0282`、`E0277`）：`.collect()` 推不出目標型別

- **錯誤寫法**：
  ```rust
  fn main() {
      let doubled = [1, 2, 3].iter().map(|x| x * 2).collect();
      println!("{doubled:?}");
  }
  ```
- **近似 `rustc` 訊息**：
  ```text
  error[E0283]: type annotations needed
   --> src/main.rs:2:9
    |
  2 |     let doubled = [1, 2, 3].iter().map(|x| x * 2).collect();
    |         ^^^^^^^
  ...
    = note: cannot satisfy `_: FromIterator<i32>`
  ```
- **白話翻譯**：`.collect()` 太多才多藝了，有多個型別都實作了 `FromIterator<i32>`（`Vec`、`HashSet`、`BTreeSet`……），編譯器無法決定要選哪一個。
- **小區別（`E0283` vs `E0282`）**：
  - `E0283`：trait 實作有歧義，無法確定哪個型別要提供實作（如上方的 `.collect()`）。
  - `E0282`：型別變數本身完全無法推論（例如 `let v = Vec::new(); println!("{v:?}");`，連元素型別都沒任何線索）。
- **正確寫法**：
  ```rust
  let doubled: Vec<i32> = [1, 2, 3].iter().map(|x| x * 2).collect();
  // 或使用 turbofish 語法：
  let doubled = [1, 2, 3].iter().map(|x| x * 2).collect::<Vec<_>>();
  ```
  > 補充：如果你指定了**不支援 `FromIterator`** 的型別（例如 `let bad: i32 = [1, 2, 3].iter().collect();`），則會報 `E0277`（`a value of type i32 cannot be built from an iterator...`）。

### 5. `E0596`：呼叫會改外部變數的 `FnMut` 閉包，卻忘了宣告 `mut`

- **錯誤寫法**：
  ```rust
  fn main() {
      let mut count = 0;
      let inc = || {
          count += 1;
      };
      inc();
      println!("{count}");
  }
  ```
- **近似 `rustc` 訊息**：
  ```text
  error[E0596]: cannot borrow `inc` as mutable, as it is not declared as mutable
   --> src/main.rs:6:5
    |
  6 |     inc();
    |     ^^^ cannot borrow as mutable
    |
  help: consider changing this to be mutable
    |
  3 |     let mut inc = || {
    |         +++
  ```
- **白話翻譯**：呼叫 `FnMut` 閉包時，會透過 `&mut self` 修改閉包內部存的外部參考，所以閉包變數本身也必須是 `mut`。
- **正確寫法**：改成 `let mut inc = || { count += 1; };`。

### 6. `E0525`：閉包能力不符合函式簽名的 Trait 限制

- **錯誤寫法**：
  ```rust
  fn call_twice<F: Fn()>(f: F) {
      f();
      f();
  }

  fn main() {
      let msg = String::from("hello");
      let consume = || {
          drop(msg);
      };
      call_twice(consume);
  }
  ```
- **近似 `rustc` 訊息**：
  ```text
  error[E0525]: expected a closure that implements the `Fn` trait, but this closure only implements `FnOnce`
   --> src/main.rs:8:19
    |
  8 |     let consume = || {
    |                   ^^ this closure implements `FnOnce`, not `Fn`
  9 |         drop(msg);
    |              --- closure is `FnOnce` because it moves the variable `msg` out of its environment
  ```
- **白話翻譯**：函式承諾會重複呼叫（要求 `Fn`），但你給的閉包第一次執行就把 `msg` 消耗掉了（只有 `FnOnce`）。同樣的，把會修改外部變數的 `FnMut` 閉包傳給要求 `Fn` 的函式也無法編譯：閉包先存進變數再傳入會報 `E0525`，直接寫在引數位置則報 `E0594`。
- **正確寫法**：如果閉包不需要銷毀 `msg`，就改成借用讀取（例如 `|| println!("{msg}")`）；若邏輯上真的只該執行一次，就把函式簽名改成 `F: FnOnce()`，並將函式體改為只呼叫一次 `f();`（例如改名為 `call_once`）。

### 7. `E0308`：閉包型別推論在第一次呼叫就被鎖定

- **錯誤寫法**：
  ```rust
  fn main() {
      let echo = |x| x;
      let s = echo(String::from("哈囉"));
      let n = echo(42);
      println!("{s} {n}");
  }
  ```
- **近似 `rustc` 訊息**：
  ```text
  error[E0308]: mismatched types
   --> src/main.rs:4:18
    |
  4 |     let n = echo(42);
    |             ---- ^^ expected `String`, found integer
  ```
- **白話翻譯**：閉包不是泛型函式，第一次呼叫 `echo(String::from("哈囉"))` 時，`echo` 就已經被固定成 `String -> String` 了。
- **正確寫法**：需要支援多種型別請改寫成泛型函式 `fn echo<T>(x: T) -> T { x }`，或分別定義不同的閉包。

---

## Rustlings 與 Exercism 對應練習提示

### Rustlings 必做題組

1. **`vecs`**：熟悉 `vec![]`、`Vec::new()` 與 `push`，並練習用 `.iter_mut()` 原地修改元素，對照 `.iter().map().collect()` 產生新集合的差別。
2. **`hashmaps`**：重點練 `.entry().or_insert()` 與 `.entry().or_default()`，遇到更新 struct 欄位時記得 `.or_default()` 會回傳 `&mut`，可以直接改欄位！
3. **`strings`**：專門訓練分辨 `String`（擁有所有權）與 `&str`（借用切片），善用 `.to_string()`、`String::from()`、`.trim()`、`.replace()`、`format!()`，並看回傳型別決定要回傳哪一種。
4. **`iterators`**：本章最過癮的題組！
   - 基礎：用 `.iter()`、`.next()`、`.map()`、`.collect()` 完成字串轉換。
   - 進階亮點：留意把迭代器結果直接收集成 `Result<Vec<_>, _>` 或 `Vec<Result<_, _>>` 的差別，以及用 `.fold()` 寫出無可變變數的累積邏輯（如階乘），還有在巢狀集合裡計數。
5. **`clippy`**：學著讓 `cargo clippy` 幫你抓出「會編譯但不地道」的寫法（例如浮點數常數應使用 `std::f32::consts::PI`、冗餘的 `if let` / `match`、更安全的交換寫法 `std::mem::swap` 等）。

### 強力推薦：Exercism 社群解題比對

完成 Rustlings 後，非常建議到 [Exercism — Rust Track](https://exercism.org/tracks/rust) 刷幾題字串與集合類練習（例如字數統計、字串反轉與 Unicode 字素處理、變位詞篩選、資料管線轉換等題型）。

**最大收穫祕訣**：每次自己的解答通過測試後，**一定要點開「Community Solutions」看高評分解法**！你會驚訝地發現，自己原本用 20 行 `for` 迴圈＋`mut` 變數寫完的邏輯，社群高手常常只用 5 行 `.iter().filter_map().fold()` 就表達得既乾淨又安全。

---

## 章末自我檢核題

1. **為什麼 Rust 不允許你在持有 `let first = &v[0];` 的同時呼叫 `v.push(4);`，並於之後再印出 `first`？這跟 Heap 記憶體的哪個行為有關？**
   **參考解答與解析**

當 `Vec` 的 `len == capacity` 時，再次 `push()` 會觸發 **reallocation（重新配置）**：在 Heap 另外申請更大的連續空間、把舊資料搬過去並釋放舊空間。如果允許 `first` 同時存活，它就會指向已被釋放的舊位址，變成懸空指標（Use-After-Free）。借用檢查器透過 `E0502` 禁止不可變借用與可變借用同時存在，從編譯期就根除這個風險。

2. **`"你好世界"` 呼叫 `.len()` 和 `.chars().count()` 分別回傳多少？如果想正確反轉像 `"👨‍👩‍👧‍👦"` 這種組合型 Emoji，只用 `.chars().rev()` 夠用嗎？**
   **參考解答與解析**

- `"你好世界".len()` 回傳 **`12`**（每個繁體中文字在 UTF-8 佔 3 bytes）。
   - `"你好世界".chars().count()` 回傳 **`4`**（4 個 Unicode 純量值）。
   - 對 `"👨‍👩‍👧‍👦"` 這種組合 Emoji，只用 `.chars().rev()` **不夠用**，因為它其實是由多個 Unicode 純量值（含 Zero-Width Joiner）組成的單一**字素叢集（Grapheme Cluster）**，直接反轉 `char` 會把它拆碎變亂碼。此時應該改用社群標準套件 `unicode-segmentation` crate 來以 grapheme 為單位切分。

3. **`HashMap::entry(k).and_modify(|v| *v += 1).or_insert(1)` 與單純寫 `map.insert(k, 1)` 差在哪裡？對 `k` 的所有權又有什麼影響？**
   **參考解答與解析**

- `map.insert(k, 1)` 會**無條件覆蓋**舊值（並回傳 `Option<V>` 表示舊值）。
   - `.entry(k).and_modify(|v| *v += 1).or_insert(1)` 只需雜湊查找一次：若鍵**已存在**就執行 `and_modify` 加 1；若**不存在**才插入 `1`，最後回傳 `&mut V`。
   - 所有權方面：若 `k` 是 `String` 等非 `Copy` 型別，**兩者都會把 `k` move 進去**（`entry(k)` 在鍵存在時不會多配置一份，直接沿用原鍵；不存在時直接放入該鍵）。

4. **請說明 `FnOnce`、`FnMut`、`Fn` 三個 Trait 的包含關係。若寫出 `let s = String::from("hi"); let f = move || println!("{s}");`，`f` 有實作 `Fn` 嗎？為什麼？**
   **參考解答與解析**

- 包含關係：`Fn` ⊂ `FnMut` ⊂ `FnOnce`（換句話說，實作 `Fn` 的一定也實作 `FnMut` 與 `FnOnce`；所有閉包至少實作 `FnOnce`）。
   - **`f` 有實作 `Fn`！** 因為 `move` 關鍵字只控制「捕捉環境的方式」（把 `s` 的所有權搬進閉包結構體中），而閉包是否實作 `Fn` / `FnMut` / `FnOnce` 取決於**閉包函式體內怎麼使用捕捉到的變數**。`println!("{s}")` 只讀取 `s`，既沒有修改也沒有把 `s` move 出去，所以 `f` 依然實作 `Fn`，可以重複呼叫。

5. **解釋 `.filter(|&&x| x > 1)` 與 `.copied().filter(|&x| x > 1)`（接在 `Vec<i32>` 的 `.iter()` 後面）為何一個寫 `&&x`、一個寫 `&x`？**
   **參考解答與解析**

因為 `Iterator::filter` 的閉包簽名接收的是 **`&Self::Item`**（避免 `filter` 自己消耗元素）：
   - `v.iter()` 產出的 `Item` 是 `&i32`，經過 `.filter()` 再借一層就變成 **`&&i32`**，所以必須用 `|&&x|` 模式匹配才能拿到 `x: i32`（且最後 `.collect()` 會得到 `Vec<&i32>`）。
   - `v.iter().copied()` 會先把 `&i32` 複製成 `i32`，所以 `Item` 變成 `i32`，經過 `.filter()` 借一層只剩 **`&i32`**，用 `|&x|` 就能拿到 `x: i32`（且最後 `.collect()` 直接得到 `Vec<i32>`）。

6. **如果程式裡只寫 `let _ = vec![1, 2, 3].iter().map(|x| println!("{x}"));`，終端機會印出東西嗎？為什麼？**
   **參考解答與解析**

**什麼都不會印！** 因為 Rust 的迭代器是**惰性（Lazy）的**，`.map()` 只回傳一個包裝好的 `Map` 迭代器物件，沒有接上任何消耗型配接器（如 `.collect()`、`.for_each()`、`.count()` 等）去推動 `.next()`，閉包永遠不會被執行。如果沒加上 `let _ =`，編譯器還會貼心發出 `unused Map that must be used` 警告提醒你。

7. **實作改寫挑戰**：把下面這個計算所有班級「及格分數（≥ 60）總和」的巢狀迴圈函式改寫成清楚的迭代器鏈；並補寫一段用 `collect::<Result<Vec<i32>, _>>()` 批次解析 `&[&str]` 的短函式。
   ```rust
   fn passing_total_loop(rooms: &[Vec<u32>]) -> u32 {
       let mut total = 0;
       for scores in rooms {
           for &s in scores {
               if s >= 60 {
                   total += s;
               }
           }
       }
       total
   }
   ```
   **參考解答與解析**

```rust
   use std::num::ParseIntError;

   fn passing_total_iter(rooms: &[Vec<u32>]) -> u32 {
       rooms
           .iter()
           .flat_map(|scores| scores.iter())
           .copied()
           .filter(|&s| s >= 60)
           .sum()
   }

   fn parse_all(inputs: &[&str]) -> Result<Vec<i32>, ParseIntError> {
       inputs.iter().map(|s| s.parse::<i32>()).collect()
   }
   ```
   解析：`flat_map` 把外層的 `&Vec<u32>` 攤平成一條 `&u32` 迭代器；`.copied()` 轉成 `u32` 讓 `.filter(|&s| s >= 60)` 更清爽；最後由消耗型配接器 `.sum()` 加總並驅動整條管線。`parse_all` 則直接利用 `Result` 的 `FromIterator` 實作，遇到第一個非法字串就會短路回傳 `Err`。

---

## 免費資源與延伸閱讀

- [The Rust Programming Language（The Book）](https://doc.rust-lang.org/book/) 第 8 章、第 13 章
  - **閱讀建議**：第 8 章（8.1 `Vec`、8.2 UTF-8 `String`、8.3 `HashMap`）看懂官方對字串與 `entry()` 的設計理由；第 13 章（13.1 閉包、13.2 迭代器、13.4 效能比較）建立零成本抽象的完整直覺。
- [Exercism — Rust Track](https://exercism.org/tracks/rust)（非常適合用來練習迭代器寫法並對比社群高評分解）
  - **使用建議**：每完成一題集合或字串處理題目，就去對比社群高評分解法，專門觀察別人怎麼把巢狀迴圈簡化成 `filter_map`、`flat_map`、`fold` 與 `entry()`。

---

上一章：[第 05 章：泛型、Trait 與生命週期](#/languages/rust/ch05-generics-traits-lifetimes)｜目錄：[Rust.md](#/languages/rust/overview)｜下一章：[第 07 章：智慧指標與無懼並行](#/languages/rust/ch07-smart-pointers-concurrency)
