上一章：[第 04 章：錯誤處理、模組與專案架構](#/languages/rust/ch04-errors-modules)｜目錄：[Rust.md](#/languages/rust/overview)｜下一章：[第 06 章：常用集合、閉包與迭代器](#/languages/rust/ch06-collections-iterators)

# 第 05 章：泛型、Trait 與生命週期

如果前四章教的是「怎麼安全地寫出單一型別的 Rust 程式」，這一章就是打開 **Rust 抽象能力與標準庫原始碼** 的鑰匙。你之後在開源套件裡看到的函式簽名——像是 `fn parse<'a, T: FromStr>(input: &'a str) -> Result<T, T::Err>`——拆解開來，其實全都是本章的三個主角：**泛型（Generics）**、**Trait** 與 **生命週期（Lifetimes）**。

對有 Java、C#、Python、Go 或 C++ 經驗的開發者來說，這章最需要翻轉的三個直覺是：

1. **泛型不是「執行期擦除」或「萬物皆指標」**：Rust 在編譯期會把泛型展開成具體型別的機器碼（**單態化**），換來零執行期額外成本。
2. **沒有類別繼承，改用 Trait 組合**：Trait 像加強版的 Interface，甚至能替**別人的型別**加上你定義的行為（但在孤兒規則保護下不會亂撞名）。
3. **生命週期 `'a` 不會延長資料壽命**：它只是跟編譯器描述「回傳的參考跟參數之間誰先誰後」的契約，讓借用檢查器能在函式簽名層級驗證沒有懸空指標。

---

## 本章學習目標

讀完本章並完成練習後，你應該能夠：

- 撰寫泛型函式、`struct`、`enum`，並區分 `impl<T> Foo<T>` 與特化 `impl Foo<f64>` 的適用場景。
- 用自己的話解釋**單態化（Monomorphization）**的效能優勢與編譯時間／執行檔大小的取捨。
- 定義與實作自訂 Trait（含預設方法、Supertrait 與 Blanket Implementation），並靈活運用 `impl Trait`、`<T: Trait>` 與 `where` 子句。
- 說明**孤兒規則（Orphan Rule）**為什麼存在，以及何時該用 **靜態派發** vs **動態派發（`&dyn Trait` / `Box<dyn Trait>`）**。
- 正確選用常見標準 Trait（`Debug`、`Clone`、`Copy`、`Display`、`PartialEq`/`Eq`、`PartialOrd`/`Ord`、`Default`、`From`/`Into`、`TryFrom`），知道哪些能 `#[derive(...)]`、哪些不行。
- 手寫 `longest<'a>(x: &'a str, y: &'a str) -> &'a str` 與帶生命週期欄位的 `struct`，說清楚 **生命週期省略規則的三條規則** 與 `'static` 的真實含義。

---

## 跨語言觀念對照表

| 觀念維度 | Java / C# | Python / Go | C++ | Rust |
| :--- | :--- | :--- | :--- | :--- |
| **泛型實作機制** | Java：型別擦除（Type Erasure），只留單份位元組碼且基本型別需裝箱；C#：JIT 特化（值型別獨立、參考型別共享） | Python：型別註記僅供靜態分析，執行期動態鴨子型別；Go：GCShape 樣板化＋執行期字典（Dictionary） | Template 編譯期展開；錯誤常在實例化時才炸出一長串訊息 | **單態化（Monomorphization）**：編譯期替每個實際型別產生專屬機器碼，並在泛型定義處就用 Trait Bound 先做型別檢查 |
| **行為抽象機制** | `interface` + `class` 繼承階層（單繼承為主） | Python：`Protocol` / ABC；Go：`interface` 隱式實作 | 抽象基底類別、虛擬函式、C++20 Concepts | **Trait** 顯式 `impl Trait for Type`；組合優於繼承，可替既有外部型別擴充自訂 Trait |
| **多型呼叫成本** | 預設多數方法為虛擬呼叫（Virtual Call），依賴 JIT 去虛擬化 | Python：動態查表；Go：interface 值帶型別指標與 itable | 範本靜態派發；`virtual` 走 vtable | **預設靜態派發**（零成本、可內聯）；需要異質集合或執行期決定型別時，顯式寫 `dyn Trait` 走 vtable |
| **參考有效範圍保證** | 交給垃圾回收器（GC）追蹤，不會出現懸空參考 | 交給 GC（Python 參考計數＋循環偵測；Go 並行三色標記 GC） | 靠工程師自律或智慧指標，編譯器通常不攔截跨函式懸空參考 | **編譯期生命週期（`'a`）**檢查；零 GC、零執行期成本，違反直接編譯失敗 |

---

## 核心概念白話解說

### 1. 泛型（Generics）與單態化

泛型解決的問題很單純：**同一套邏輯要處理多種型別，但不想複製貼上寫五份**。

Rust 支援在四個地方掛上泛型參數（習慣用單一大寫字母，如 `T`、`U`、`E`）：

- **函式**：`fn largest<T: PartialOrd>(list: &[T]) -> Option<&T>`
- **結構（Struct）**：`struct Point<T> { x: T, y: T }`（若要不同型別就寫 `Point<T, U>`）
- **列舉（Enum）**：標準庫的 `Option<T>` 與 `Result<T, E>` 就是最好的範例
- **方法區塊（`impl`）**：
  - `impl<T> Point<T>`：替**所有** `Point<T>` 定義方法。
  - `impl Point<f64>`：只替 `Point<f64>` 定義特化方法（`Point<i32>` 呼叫不到）。
  - `impl<T: Display + PartialOrd> Point<T>`：條件式實作，只有滿足 Trait Bound 的型別才有這些方法。

> [!NOTE]
> 同一個方法名稱不能同時出現在 `impl<T> Point<T>` 和 `impl Point<f64>` 裡，否則編譯器不知道該呼叫哪一份。特化區塊是用來「額外加上特定型別才有的行為」（例如浮點數才計算歐幾里得距離）。

#### 什麼是單態化（Monomorphization）？

如果你寫了一個泛型函式 `fn largest<T: PartialOrd>(list: &[T]) -> Option<&T>`，並在程式裡分別拿 `&[i32]` 和 `&[char]` 呼叫它，Rust 編譯器會在編譯期間自動展開出兩份專門的機器碼：

```mermaid
flowchart LR
    G["泛型程式碼: largest＜T＞(list: &[T])"] --> C["編譯期單態化"]
    C --> I["專屬函式: largest_i32(list: &[i32])"]
    C --> CH["專屬函式: largest_char(list: &[char])"]
    I --> B["最終執行檔: 零執行期型別判斷"]
    CH --> B
```

這就是 Rust 常說的**零成本抽象（Zero-Cost Abstraction）**：你寫起來像泛型，跑起來跟手寫兩份特化函式一樣快——沒有 Java 的裝箱／拆箱（boxing `Integer`），也沒有額外的執行期轉型檢查。

**但天下沒有白吃的午餐**，單態化有兩個現實取捨：

- **編譯時間變長**：每個具體型別組合都要各自做最佳化與程式碼產生。
- **執行檔膨脹（Code Bloat）**：如果一個超大的泛型函式被 20 種型別呼叫，它就可能產生 20 份機器碼（實務上會用「非泛型核心邏輯抽成內部函式」或 `dyn Trait` 來瘦身）。

---

### 2. Trait 系統：組合優於繼承

如果你寫過 Java 或 Go，可以先用這句話建立直覺：

- **像 Java `interface`**：定義一組「必須提供的方法簽名」（必要方法），也可以附帶**預設實作（Default Method）**，而且預設方法能呼叫同 Trait 的其他必要方法。
- **跟 Java 不同的地方**：覆寫預設方法時，Rust **不能**直接呼叫「父版預設實作」（沒有 `super.notify()` 這種語法）。
- **像 TypeScript/Go 的行為合約，但必須顯式宣告**：Rust 不走隱式鴨子型別，你必須寫 `impl Summary for Article`（編譯器會直接檢查有沒有漏實作）。

#### Trait Bound 的三種寫法

這三種寫法在多數情況下背後都是**泛型＋靜態派發**，只是可讀性與約束力不同：

| 寫法 | 範例 | 重點差異 |
| :--- | :--- | :--- |
| **`impl Trait` 語法糖** | `fn f(a: &impl Summary, b: &impl Summary)` | 寫起來最簡潔；但**兩個參數可以是不同具體型別**（例如一個 `Article`、一個 `Tweet`） |
| **完整泛型 `<T: Trait>`** | `fn f<T: Summary>(a: &T, b: &T)` | **強制兩個參數是同一種具體型別**；支援 turbofish `f::<Article>(...)` 顯式指定 |
| **`where` 子句** | `fn f<T, U>(a: &T, b: &U) where T: Summary + Display, U: Clone` | 泛型參數與條件變多時，把約束搬到函式簽名下方，讀起來最乾淨 |

> [!TIP]
> 在**回傳位置**寫 `fn make_summary() -> impl Summary` 也很常用（特別是第 06 章回傳複雜的迭代器鏈或閉包時）。但請記住：**它依然是靜態派發，只能回傳「單一固定」的具體型別**。如果 `if` 回傳 `Dog`、`else` 回傳 `Cat`，編譯器會直接回報 `E0308`！

#### Supertrait 與 Blanket Implementation

- **Supertrait（前置 Trait 要求）**：寫 `trait Printable: Display { ... }`，意思是「任何想實作 `Printable` 的型別，**必須先實作 `Display`**」。這不是 OOP 的類別繼承，也不會有欄位被子類繼承。
- **Blanket Implementation（覆蓋式實作）**：替「所有滿足某條件的泛型型別 `T`」一次實作另一個 Trait。最經典的例子就在標準庫裡：
  - `impl<T: Display + ?Sized> ToString for T` —— 只要你實作了 `Display`，就**免費自動獲得** `.to_string()`。
  - `impl<T, U> Into<U> for T where U: From<T>` —— 只要你實作了 `From<A> for B`，就**免費自動獲得** `Into<B> for A`。

#### 孤兒規則（Orphan Rule）

初學者常被這條規則擋住，但它的邏輯超級白話：

> **替某個型別實作某個 Trait 時，這個 Trait 或這個型別「至少要有一個」是你目前這個 crate 自己定義的。**

| Trait 來源 | 型別來源 | 是否允許？ | 原因 |
| :--- | :--- | :--- | :--- |
| 你的 crate | 你的 crate | 可以 | 兩者都在你掌控中 |
| 你的 crate | 外部 crate / 標準庫（如 `Vec<i32>`） | 可以 | 只有你會定義這個 Trait 的行為 |
| 外部 crate / 標準庫（如 `Display`） | 你的 crate | 可以 | 只有你擁有這個型別 |
| 外部 crate / 標準庫（如 `Display`） | 外部 crate / 標準庫（如 `Vec<i32>`） | **禁止（`E0117`）** | 否則兩個套件各自幫 `Vec<i32>` 實作 `Display`，一起引入時編譯器無從選擇 |

**實務繞過解法：Newtype 模式**。用一層單欄位 Tuple Struct 把外部型別包起來，例如 `struct MyVec(Vec<i32>);`，它就是你本地定義的新型別，可以合法實作 `Display`（幾乎沒有執行期額外成本）。

#### 靜態派發 vs 動態派發（`dyn Trait`）

如果需要在同一個 `Vec` 裡同時裝 `EmailNotifier` 和 `SmsNotifier`，或必須在執行期依設定檔決定要回傳哪種實作，泛型單態化就做不到了（`Vec<T>` 要求所有元素型別大小相同）。這時要改用 **Trait 物件（Trait Object）**：`&dyn Trait` 或 `Box<dyn Trait>`。

```mermaid
flowchart TD
    subgraph S["靜態派發: fn notify＜T: Notifier＞(n: &T)"]
        SC["編譯期決定型別 → 直接呼叫 EmailNotifier::notify 或 SmsNotifier::notify"]
    end
    subgraph D["動態派發: fn notify(n: &dyn Notifier)"]
        FP["胖指標 Fat Pointer (2 個指標大小)"]
        FP --> DATA["data 指標 → 實際物件資料"]
        FP --> VT["vtable 指標 → 方法函式指標表"]
        VT --> CALL["執行期查表跳轉呼叫"]
    end
```

| 比較項目 | 靜態派發（`<T: Trait>` / `impl Trait`） | 動態派發（`&dyn Trait` / `Box<dyn Trait>`） |
| :--- | :--- | :--- |
| **呼叫決定時機** | 編譯期 | 執行期（查 vtable） |
| **效能與內聯** | 可內聯最佳化，零額外成本 | 多一次間接跳轉，通常無法內聯 |
| **執行檔大小** | 每個具體型別展開一份，可能膨脹 | 共用同一份函式程式碼 |
| **異質集合** | 不行（需搭配 `enum` 包裝封閉集合） | 可以（`Vec<Box<dyn Notifier>>`，開放擴充） |
| **Trait 限制** | 無限制 | 該 Trait 必須是 **物件安全 / dyn-compatible** |

> [!IMPORTANT]
> **物件安全（Object Safety，新版 Rust 文件也稱為 dyn-compatible）白話判斷**：
> 為了能組出固定格式的 vtable，可作為 `dyn Trait` 的 Trait 方法**不能**：
> 1. **回傳 `Self` 型別**（例如 `Clone::clone(&self) -> Self`，因為呼叫端不知道實際回傳值有多大；此外 `Clone` 還帶有 `Sized` supertrait：`pub trait Clone: Sized`）。
> 2. **帶有泛型參數**（例如 `fn send<T>(&self, x: T)`，因為 vtable 格子數量固定，塞不下無限多種單態化版本）。
> 3. **缺少 `self` 接收者**（關聯函式）或無法透過指標派發（除非加上 `where Self: Sized` 把該方法排除在 `dyn` 呼叫範圍之外）。
>
> 順帶一提：泛型參數 `T` 預設隱含 **`T: Sized`**（編譯期必須知道大小）。如果想讓函式或 Blanket Impl 同時支援 `str` 或 `dyn Trait` 這類動態大小型別（DST），要寫 `T: ?Sized`（並搭配參考或 `Box` 使用）。

---

### 3. 常見標準 Trait 與 `#[derive(...)]`

在 Rust 裡，很多其他語言「內建在基礎類別 `Object`」的能力（印出除錯資訊、比較相等、複製、排序），全都是靠 **標準 Trait** 表達的。如果型別的所有欄位都實作了某個 Trait，多數情況下加一行 `#[derive(...)]` 就能讓編譯器自動幫你生成實作：

| Trait | 用途白話說明 | 能否 `derive` | 常見眉角與注意事項 |
| :--- | :--- | :--- | :--- |
| **`Debug`** | 開發者看的除錯格式（`{:?}`、`{:#?}`、`dbg!`） | 可以 | 寫任何 `struct`/`enum` 幾乎都先掛上它 |
| **`Display`** | 給使用者看的格式化輸出（`{}`） | **不行** | 每個型別怎麼排版只有你決定，需手寫 `fmt::Display`；實作後自動免費得到 `.to_string()` |
| **`Clone`** | 顯式深複製／呼叫 `.clone()` | 可以 | 可能涉及 Heap 配置（`String`、`Vec`）；對 `Rc`/`Arc` 只是便宜的計數 +1 |
| **`Copy`** | 賦值或傳參時**自動逐位元複製**（不 Move） | 可以（須同時 `derive(Copy, Clone)`） | 只是標記 Trait，且依賴 `Clone`；**只要有任何一個欄位不是 `Copy`（例如 `String`、`Vec`、`Box`、`&mut T`），或型別有實作 `Drop`，就不能 derive `Copy`**（注意：`&T` 是 `Copy`，`&mut T` 不是！） |
| **`PartialEq`** | 支援 `==` 與 `!=` | 可以 | 只要求對稱與遞移性，**不要求反身性（`a == a`）**；因為浮點數 `NaN != NaN` |
| **`Eq`** | 承諾「完全等價關係」（包含 `a == a`） | 可以 | 標記 Trait，依賴 `PartialEq`；`f32`/`f64` **不能**實作 `Eq`。`HashMap` 的 Key 通常需要 `Eq + Hash` |
| **`PartialOrd`** | 支援 `<`、`<=`、`>`、`>=`（`partial_cmp` 回傳 `Option<Ordering>`） | 可以 | `f64` 有 `PartialOrd`（遇 `NaN` 回傳 `None`）；`derive` 會依欄位或變體**宣告順序**逐一比較 |
| **`Ord`** | 承諾「全序關係」（`cmp` 回傳 `Ordering`） | 可以 | 依賴 `Eq + PartialOrd`；`Vec::sort()` 需要 `Ord`（浮點數要改用 `.sort_by(\|a, b\| a.total_cmp(b))`） |
| **`Default`** | 提供合理預設值 `T::default()` | 可以 | 超適合搭配 struct update 語法 `..Default::default()`；Rust 1.62 起 `enum` 也能 `derive(Default)`（在預設變體上標 `#[default]`） |
| **`From<T>` / `Into<U>`** | 不會失敗的型別轉換 | 不行 | **永遠優先實作 `From<A> for B`**，標準庫的 Blanket Impl 會自動送你 `Into<B> for A`；`?` 運算子背後也會呼叫 `From`（第 04 章已遇過） |
| **`TryFrom<T>` / `TryInto<U>`** | **可能失敗**的轉換，回傳 `Result<Self, Self::Error>` | 不行 | 同樣實作 `TryFrom` 就自動得到 `TryInto`；Rust 2021 prelude 已內建，不必額外 `use` |

---

### 4. 生命週期（Lifetimes，`'a`）：不是延長壽命，而是描述交集契約

這是本章最容易讓人緊張、但其實邏輯最純粹的概念。先記住這句最重要的心法：

> **生命週期標註 `'a` 絕對不會改變任何資料實際存活多久！**
> 它跟泛型型別 `<T>` 一樣，只是寫給編譯器看的「**約束標籤**」，用來描述多個參考之間「**有效範圍的交集**」。

#### 為什麼需要 `longest<'a>`？

假設你寫了一個函式，接收兩個 `&str`，回傳較長的那一個：

```rust
fn longest<'a>(x: &'a str, y: &'a str) -> &'a str {
    if x.len() >= y.len() { x } else { y }
}
```

如果不寫 `'a`，借用檢查器只看函式簽名時，**根本不知道回傳的 `&str` 借自 `x` 還是 `y`**。加上 `<'a>` 後，這個簽名像是一份契約：

> 「存在某個作用域 `'a`，傳進來的 `x` 跟 `y` **至少**都活得跟 `'a` 一樣久；我保證回傳的參考**最多**也只會活在 `'a` 裡面。」

在實際呼叫點，編譯器會把 `'a` 代入成 **`x` 與 `y` 作用域的交集（比較短的那一個）**：

```text
時間軸 ──────────────────────────────────────────────────────────►

情境 A（合法！result 在內層結束前就用完）：
string1: ├──────────────────────────────────────────┤
string2:         ├──────────┤
'a 交集:         ├──────────┤
result:          ├─建立─使用┤           ← 使用點在 string2 失效前，編譯通過！

情境 B（編譯失敗 E0597！result 在內層結束後還被使用）：
string1: ├──────────────────────────────────────────┤
string2:         ├──────────┤
'a 交集:         ├──────────┤
result:          ├─建立──────────────使用──┤
                                     ▲
                                     └─ 超出 'a 交集（string2 已 drop），就算執行期
                                        string1 其實比較長，編譯器仍會擋下！
```

> [!WARNING]
> **新手超常見誤解**：「只要 `string2` 活得比 `string1` 短，呼叫 `longest` 就一定會編譯失敗嗎？」
> **錯！** 關鍵不在 `string2` 活得多短，而在 **`result` 最後一次被使用的點（NLL），有沒有超過 `string2` 的作用域**。如果在內層大括號結束前就把 `result` 印完、不再碰它，編譯完全合法！

#### Struct 持有參考

只要 `struct` 的欄位裡有參考（而不只是擁有型別 `String`、`i32`），就必須宣告生命週期參數：

```rust
struct Excerpt<'a> {
    part: &'a str,
}
```

翻譯成白話：**「`Excerpt` 實例活著的每一刻，它內部 `part` 指向的那段文字都必須還活著，絕不能提早 drop。」**

#### 生命週期省略規則（Lifetime Elision Rules）

你一定好奇：第 02 章寫的 `fn first_word(s: &str) -> &str` 根本沒寫 `'a`，為什麼能編譯？
因為早期 Rust 團隊發現某些參考模式重複率極高，於是把三條**完全確定、沒有猜測成分**的推導規則寫進編譯器：

1. **規則一（輸入各自分家）**：函式簽名裡，每一個被省略生命週期的參考參數，各自獲得一個獨立的生命週期參數。
   - 例：`fn f(x: &str, y: &str)` → `fn f<'a, 'b>(x: &'a str, y: &'b str)`。
2. **規則二（單一輸入直接給輸出）**：如果輸入裡**恰好只有一個**輸入生命週期參數，它會被套用到**所有**被省略的輸出參考上。
   - 例：`fn first_word(s: &str) -> &str` → 經規則一變成 `fn first_word<'a>(s: &'a str) -> &str` → 恰好只有一個輸入 `'a`，套用規則二得到 `fn first_word<'a>(s: &'a str) -> &'a str`！
3. **規則三（方法優先跟隨 `self`）**：如果輸入有多個生命週期參數，但其中一個是 `&self` 或 `&mut self`（也就是方法），`self` 的生命週期會被套用到所有被省略的輸出參考上。
   - 例：`fn label(&self, prefix: &str) -> &str` → 輸出參考自動綁定到 `&self` 的生命週期。

**三條規則跑完後，如果回傳值的參考仍然不知道該綁給誰，編譯器才會要求你手動標註（否則回報 `E0106`）。** 這就是為什麼：
- `first_word(s: &str) -> &str` **不用寫** `'a`（符合規則 2）。
- `longest(x: &str, y: &str) -> &str` **必須寫** `'a`（規則 1 得到 `'a`, `'b`，規則 2 不適用、規則 3 沒 `&self`，編譯器不能亂猜你會回傳 `x` 還是 `y`）。

> [!NOTE]
> 在第 04 章實作 `Display` 時你見過 `f: &mut fmt::Formatter<'_>`，其中的 `'_` 稱為**匿名生命週期（Anonymous Lifetime）**，意思是「這個型別需要一個生命週期參數，但我不需要幫它取名字，請編譯器依省略規則推導」。

#### `'static` 的真實含義（打破最大迷思）

`'static` 常常被誤解成「永遠常駐記憶體、會記憶體洩漏」，其實它有**兩種不同語境**：

1. **參考型別 `&'static T`**：這個參考指向的資料，在**整個程式接下來的執行期間都保證有效**。最常見的是字串字面值 `let s: &'static str = "你好";`（內容直接編譯進執行檔的唯讀區段，從啟動活到程式結束）。
2. **Trait Bound `T: 'static`**（第 07 章 `std::thread::spawn` 與第 04 章 `Box<dyn Error + 'static>` 都會看到）：它**不是**說這個變數必須活到程式結束，而是說「**`T` 型別裡面不包含任何非 `'static` 的短暫借用**」。
   - 例如一個區域變數 `let name = String::from("小明");`，它的型別 `String` 自己擁有 Heap 資料、內部不含任何短暫參考，所以 `String: 'static` **成立**——即使它一毫秒後就會在作用域結束時正常釋放！

---

## 完整可執行程式碼範例

本章所有範例皆使用 **Rust Edition 2021**、純標準庫（無外部套件）。

> **執行方式提醒**：
> - **單檔快速編譯**：
>   - Windows PowerShell：`rustc --edition 2021 generics_demo.rs; .\generics_demo.exe`
>   - macOS / Linux：`rustc --edition 2021 generics_demo.rs && ./generics_demo`
> - **用 Cargo 執行**：先 `cargo new ch05_demo`（預設的 `edition = "2024"` 也能編譯本章範例），將範例貼入 `src/main.rs`，再執行 `cargo run`。

### 範例一：泛型 Struct、Enum、函式與特化 `impl`（`generics_demo.rs`）

示範泛型資料結構、`impl<T>` 與 `impl Point<f64>` 分工、條件式 Trait Bound 實作、多型別參數方法 `mixup`，以及零複製泛型函式 `largest`。

```rust
use std::fmt::Display;

// 1. 泛型 Struct：x 與 y 必須是相同型別 T
#[derive(Debug)]
struct Point<T> {
    x: T,
    y: T,
}

// 針對「所有型別 T」實作方法
// impl 後面的 <T> 用來宣告型別參數，Point<T> 才是使用它
impl<T> Point<T> {
    fn x(&self) -> &T {
        &self.x
    }
}

// 針對「只有 f64」實作特化方法
// Point<i32> 不會有這個方法，也沒有命名衝突
impl Point<f64> {
    fn distance_from_origin(&self) -> f64 {
        (self.x.powi(2) + self.y.powi(2)).sqrt()
    }
}

// 針對「同時實作 Display + PartialOrd 的 T」條件式實作方法
impl<T: Display + PartialOrd> Point<T> {
    fn print_larger_coord(&self) {
        if self.x >= self.y {
            println!("較大的座標是 x = {}", self.x);
        } else {
            println!("較大的座標是 y = {}", self.y);
        }
    }
}

// 2. 多型別參數 Struct：first 與 second 可以是不同型別
#[derive(Debug)]
struct Pair<T, U> {
    first: T,
    second: U,
}

impl<T, U> Pair<T, U> {
    // 方法本身也能宣告額外的泛型參數 <V, W>
    fn mixup<V, W>(self, other: Pair<V, W>) -> Pair<T, W> {
        Pair {
            first: self.first,
            second: other.second,
        }
    }
}

// 3. 泛型 Enum：模擬 API 回應結構
#[derive(Debug)]
enum ApiOutcome<T, E> {
    Success(T),
    Failure(E),
}

// 4. 泛型函式：找出切片中的最大值
// 只需 PartialOrd 就能用 `>` 比較；回傳參考 &T 就不必額外要求 Copy 或 Clone
fn largest<T: PartialOrd>(list: &[T]) -> Option<&T> {
    let mut max = list.first()?;
    for item in &list[1..] {
        if item > max {
            max = item;
        }
    }
    Some(max)
}

fn main() {
    let int_point = Point { x: 3, y: 7 };
    let float_point = Point { x: 3.0_f64, y: 4.0_f64 };
    println!("int_point.x = {}", int_point.x());
    println!("距離原點 = {:.1}", float_point.distance_from_origin());
    int_point.print_larger_coord();

    // int_point.distance_from_origin(); // 編譯錯誤！只有 Point<f64> 有此方法

    let mixed = Pair { first: 10, second: 3.14 }
        .mixup(Pair { first: "hello", second: '臺' });
    println!("mixed = {:?}", mixed);

    let ok_res: ApiOutcome<i32, &str> = ApiOutcome::Success(200);
    let err_res: ApiOutcome<i32, &str> = ApiOutcome::Failure("找不到資源");
    println!("{:?} / {:?}", ok_res, err_res);

    let numbers = vec![34, 50, 25, 100, 65];
    let chars = vec!['y', 'm', 'a', 'q'];
    let words = vec!["rust", "go", "typescript"];

    println!("最大數字：{:?}", largest(&numbers));
    println!("最大字元：{:?}", largest(&chars));
    println!("字典序最大字串：{:?}", largest(&words));
    println!("空切片：{:?}", largest::<i32>(&[]));
}
```

**預期輸出**：

```text
int_point.x = 3
距離原點 = 5.0
較大的座標是 y = 7
mixed = Pair { first: 10, second: '臺' }
Success(200) / Failure("找不到資源")
最大數字：Some(100)
最大字元：Some('y')
字典序最大字串：Some("typescript")
空切片：None
```

---

### 範例二：自訂 Trait、預設實作、Blanket Impl 與 `dyn Trait` 對比（`traits_dispatch_demo.rs`）

完整對照靜態派發（`impl Trait`、`<T: Trait>`、`where`）與動態派發（`Box<dyn Trait>`），並示範 Supertrait 與覆蓋式實作。

```rust
use std::fmt::Display;

// 1. 定義 Trait：包含「必要方法」與「預設方法」
trait Notifier {
    // 必要方法：實作者必須提供
    fn channel_name(&self) -> &str;
    fn send_raw(&self, message: &str);

    // 預設方法：可呼叫同 Trait 的其他方法，實作者可選擇覆寫
    fn notify(&self, target: &str, body: &str) {
        let formatted = format!("[{}] 給 {}：{}", self.channel_name(), target, body);
        self.send_raw(&formatted);
    }
}

// 2. Supertrait：想實作 Auditable，必須先實作 Notifier + Display
trait Auditable: Notifier + Display {
    fn audit_log(&self) -> String {
        format!("稽核紀錄 -> 管道：{}（{}）", self.channel_name(), self)
    }
}

struct EmailNotifier {
    sender: String,
}

impl Notifier for EmailNotifier {
    fn channel_name(&self) -> &str {
        "Email"
    }

    fn send_raw(&self, message: &str) {
        println!("透過 {} 寄出 -> {}", self.sender, message);
    }
}

impl Display for EmailNotifier {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "Email<{}>", self.sender)
    }
}

// 所有必要條件都滿足，直接沿用預設方法 audit_log
impl Auditable for EmailNotifier {}

struct SmsNotifier {
    provider: String,
}

impl Notifier for SmsNotifier {
    fn channel_name(&self) -> &str {
        "SMS"
    }

    fn send_raw(&self, message: &str) {
        println!("透過 {} 發簡訊 -> {}", self.provider, message);
    }

    // 覆寫預設方法
    fn notify(&self, target: &str, body: &str) {
        let short_msg = format!("[急件] {}: {}", target, body);
        self.send_raw(&short_msg);
    }
}

// 3. Blanket Implementation（覆蓋式實作）：
//    替「所有實作了 Notifier 的型別（包含 ?Sized 的 dyn Notifier）」自動加上批次通知
trait BatchNotifier {
    fn notify_all(&self, targets: &[&str], body: &str);
}

impl<T: Notifier + ?Sized> BatchNotifier for T {
    fn notify_all(&self, targets: &[&str], body: &str) {
        for &target in targets {
            self.notify(target, body);
        }
    }
}

// 4. 三種靜態派發寫法對比（編譯期單態化）
// 寫法 A：impl Trait 語法糖（簡單直觀；若有多個 impl Notifier 參數，允許不同具體型別）
fn send_once(notifier: &impl Notifier, target: &str, body: &str) {
    notifier.notify(target, body);
}

// 寫法 B：完整泛型參數（強制 a 與 b 是「相同具體型別」）
fn send_twice_same<T: Notifier>(a: &T, b: &T, target: &str) {
    a.notify(target, "第一次通知");
    b.notify(target, "第二次通知");
}

// 寫法 C：where 子句（條件多時最清晰；Supertrait 已隱含 Notifier，不必重複寫）
fn send_with_audit<T>(notifier: &T, target: &str, body: &str)
where
    T: Auditable,
{
    notifier.notify(target, body);
    println!("{}", notifier.audit_log());
}

// 5. 動態派發（Dynamic Dispatch）：
//    同一個容器裝不同具體型別，需透過 &dyn Trait 或 Box<dyn Trait>
fn broadcast_all(notifiers: &[Box<dyn Notifier>], target: &str, body: &str) {
    for n in notifiers {
        // 執行期透過 vtable 決定呼叫哪一個型別的 notify
        n.notify(target, body);
    }
}

// 回傳動態 Trait 物件：讓 if/else 可回傳兩種不同具體型別
fn make_notifier(urgent: bool) -> Box<dyn Notifier> {
    if urgent {
        Box::new(SmsNotifier {
            provider: String::from("中華電信"),
        })
    } else {
        Box::new(EmailNotifier {
            sender: String::from("noreply@example.com"),
        })
    }
}

fn main() {
    let email = EmailNotifier {
        sender: String::from("ops@example.com"),
    };
    let backup_email = EmailNotifier {
        sender: String::from("backup@example.com"),
    };
    let sms = SmsNotifier {
        provider: String::from("台哥大"),
    };

    println!("=== 靜態派發 ===");
    send_once(&email, "小明", "系統維護中");
    send_twice_same(&email, &backup_email, "值班人員");
    send_with_audit(&email, "主管", "備份已完成");

    println!("\n=== Blanket Impl ===");
    sms.notify_all(&["小華", "小美"], "OTP 驗證碼 123456");

    println!("\n=== 動態派發（異質集合）===");
    // 前面都只是借用 email / sms，此處才移交所有權進 Box
    let channels: Vec<Box<dyn Notifier>> = vec![Box::new(email), Box::new(sms)];
    broadcast_all(&channels, "全體", "服務恢復正常");

    println!("\n=== 動態派發（條件建立）===");
    let chosen = make_notifier(true);
    chosen.notify("管理者", "CPU 超過 95%");
}
```

**預期輸出**：

```text
=== 靜態派發 ===
透過 ops@example.com 寄出 -> [Email] 給 小明：系統維護中
透過 ops@example.com 寄出 -> [Email] 給 值班人員：第一次通知
透過 backup@example.com 寄出 -> [Email] 給 值班人員：第二次通知
透過 ops@example.com 寄出 -> [Email] 給 主管：備份已完成
稽核紀錄 -> 管道：Email（Email<ops@example.com>）

=== Blanket Impl ===
透過 台哥大 發簡訊 -> [急件] 小華: OTP 驗證碼 123456
透過 台哥大 發簡訊 -> [急件] 小美: OTP 驗證碼 123456

=== 動態派發（異質集合）===
透過 ops@example.com 寄出 -> [Email] 給 全體：服務恢復正常
透過 台哥大 發簡訊 -> [急件] 全體: 服務恢復正常

=== 動態派發（條件建立）===
透過 中華電信 發簡訊 -> [急件] 管理者: CPU 超過 95%
```

---

### 範例三：常用標準 Trait 與 `#[derive(...)]` 實戰（`std_traits_demo.rs`）

一次涵蓋 `Debug`、`Copy`/`Clone`、`Display`、`PartialEq`/`Eq`、`PartialOrd`/`Ord`、`Default`、`From`/`Into` 與 `TryFrom`。

```rust
use std::fmt;

// 1. 全欄位都是純量型別 -> 可同時 derive Copy 與 Clone（Copy 依賴 Clone）
#[derive(Debug, Copy, Clone, PartialEq, Eq, PartialOrd, Ord, Default)]
struct Version {
    major: u32,
    minor: u32,
    patch: u32,
}

// Display 無法 derive，必須手動實作
impl fmt::Display for Version {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "v{}.{}.{}", self.major, self.minor, self.patch)
    }
}

// 2. 含有 String 欄位 -> 不能 derive Copy，但可以 derive Clone
#[derive(Debug, Clone, PartialEq, Eq, Default)]
struct User {
    name: String,
    age: u8,
}

// 實作 From<(&str, u8)>，標準庫透過 Blanket Impl 自動送你 Into<User>
// 因 User 是本 crate 的型別，符合孤兒規則
impl From<(&str, u8)> for User {
    fn from((name, age): (&str, u8)) -> Self {
        Self {
            name: String::from(name),
            age,
        }
    }
}

// 3. 可能失敗的轉換：實作 TryFrom（Rust 2021 prelude 已內建 TryFrom / TryInto）
#[derive(Debug, PartialEq, Eq)]
struct Percentage(u8);

#[derive(Debug, PartialEq, Eq)]
struct OutOfRangeError(u8);

impl fmt::Display for OutOfRangeError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "數值 {} 超出 0..=100 範圍", self.0)
    }
}

impl TryFrom<u8> for Percentage {
    type Error = OutOfRangeError;

    fn try_from(value: u8) -> Result<Self, Self::Error> {
        if value <= 100 {
            Ok(Self(value))
        } else {
            Err(OutOfRangeError(value))
        }
    }
}

// 接受任何能透過 Into<String> 轉成 String 的參數（例如 &str 或 String）
fn greet(name: impl Into<String>) {
    let owned: String = name.into();
    println!("哈囉，{}！", owned);
}

fn main() {
    // Copy vs Clone
    let v1 = Version { major: 1, minor: 2, patch: 0 };
    let v2 = v1; // Version 實作了 Copy，v1 不會失效
    println!("Display: {} | Debug: {:?} | v2: {}", v1, v1, v2);

    // PartialOrd / Ord：依欄位宣告順序比較（major -> minor -> patch）
    let v_new = Version { major: 1, minor: 10, patch: 0 };
    let v_default = Version::default();
    println!("{} < {} ? {}", v1, v_new, v1 < v_new);
    println!("預設版本：{}", v_default);

    // Eq / PartialEq 提醒：浮點數 NaN != NaN
    let nan = f64::NAN;
    println!("NaN == NaN ? {}", nan == nan);

    // Sort 示範：Version 實作了 Ord，可以直接呼叫 .sort()
    let mut versions = vec![v_new, v1, Version { major: 2, minor: 0, patch: 0 }, v_default];
    versions.sort();
    println!("排序後：{:?}", versions);

    // From / Into 與 Default 搭配 struct update 語法
    let u1 = User::from(("小志", 28));
    let u2: User = ("阿芬", 25).into(); // 由 From 自動獲得
    let u3 = User {
        name: String::from("預設年齡用戶"),
        ..User::default()
    };
    let u1_backup = u1.clone(); // String 不能 Copy，改用顯式 clone
    println!("u1 = {:?}, u2 = {:?}, u3 = {:?}", u1, u2, u3);
    println!("u1 == u1_backup ? {}", u1 == u1_backup);

    // impl Into<String>
    greet("Rustaceans");
    greet(String::from("臺灣開發者"));

    // TryFrom
    match Percentage::try_from(85) {
        Ok(p) => println!("有效百分比：{}%", p.0),
        Err(e) => println!("轉換失敗：{}", e),
    }
    match Percentage::try_from(150) {
        Ok(p) => println!("有效百分比：{}%", p.0),
        Err(e) => println!("轉換失敗：{}", e),
    }

    // Display 自動透過 Blanket Impl 提供 .to_string()
    let text: String = v_new.to_string();
    println!("to_string(): {}", text);
}
```

**預期輸出**：

```text
Display: v1.2.0 | Debug: Version { major: 1, minor: 2, patch: 0 } | v2: v1.2.0
v1.2.0 < v1.10.0 ? true
預設版本：v0.0.0
NaN == NaN ? false
排序後：[Version { major: 0, minor: 0, patch: 0 }, Version { major: 1, minor: 2, patch: 0 }, Version { major: 1, minor: 10, patch: 0 }, Version { major: 2, minor: 0, patch: 0 }]
u1 = User { name: "小志", age: 28 }, u2 = User { name: "阿芬", age: 25 }, u3 = User { name: "預設年齡用戶", age: 0 }
u1 == u1_backup ? true
哈囉，Rustaceans！
哈囉，臺灣開發者！
有效百分比：85%
轉換失敗：數值 150 超出 0..=100 範圍
to_string(): v1.10.0
```

---

### 範例四：`longest<'a>` 與零複製切片解析器（`lifetimes_parser_demo.rs`）

示範手寫 `'a`（含內層作用域合法使用）、單參數省略規則、泛型＋生命週期組合，以及「讓方法回傳 `'a` 而非短暫的 `&self`」的進階實戰技巧。

```rust
use std::fmt::Display;

// 1. 經典手寫生命週期：回傳參考的有效範圍 <= x 與 y 的交集
//    注意：.len() 比較的是 UTF-8 位元組長度，而非字元個數
fn longest<'a>(x: &'a str, y: &'a str) -> &'a str {
    if x.len() >= y.len() {
        x
    } else {
        y
    }
}

// 2. 只有 x 可能被回傳，所以 _ignored 不需要綁定 'a
fn choose_first<'a>(x: &'a str, _ignored: &str) -> &'a str {
    x
}

// 3. 生命週期省略規則（規則 1 + 規則 2）：編譯器自動展開為 fn first_word<'a>(s: &'a str) -> &'a str
fn first_word(s: &str) -> &str {
    match s.find(' ') {
        Some(idx) => &s[..idx],
        None => s,
    }
}

// 4. 同時結合生命週期 'a、泛型 T 與 where 子句（'a 必須寫在 T 前面）
fn longest_with_announcement<'a, T>(x: &'a str, y: &'a str, ann: T) -> &'a str
where
    T: Display,
{
    println!("公告：{}", ann);
    if x.len() >= y.len() {
        x
    } else {
        y
    }
}

// 5. 持有參考切片的 Struct：零複製解析器
//    語意：LogSlice<'a> 的實例，絕對不能活得比它借用的原始字串更久
#[derive(Debug)]
struct LogSlice<'a> {
    raw: &'a str,
}

impl<'a> LogSlice<'a> {
    fn new(raw: &'a str) -> Self {
        Self { raw }
    }

    // 省略規則 3：有 &self 時，回傳參考預設綁定到 &self 的生命週期
    fn level(&self) -> &str {
        match self.raw.split_once(':') {
            Some((lvl, _)) => lvl.trim(),
            None => "UNKNOWN",
        }
    }

    // 明確標註回傳值跟原始資料 'a 一樣長，而不是只跟短暫的 &self 一樣長！
    fn message(&self) -> &'a str {
        match self.raw.split_once(':') {
            Some((_, msg)) => msg.trim(),
            None => self.raw.trim(),
        }
    }
}

// 字串字面值編譯進執行檔唯讀區段，整個程式執行期間都有效
fn app_banner() -> &'static str {
    "Rust 生命週期解析器 v1.0"
}

fn main() {
    println!("{}", app_banner());

    // 情境 A：兩個參考作用域涵蓋使用點
    let a = String::from("hello rust");
    let b = "hi";
    println!("較長字串：{}", longest(a.as_str(), b));

    // 情境 B：string2 活得比較短，但 result 在內層結束「前」就用完 -> 完全合法！
    let string1 = String::from("長字串在這裡");
    {
        let string2 = String::from("短");
        let result = longest(string1.as_str(), string2.as_str());
        println!("內層作用域內使用 result：{}", result);
    }

    // 情境 C：只有 x 綁定 'a，temp 提早結束完全不影響 chosen
    let kept = String::from("一直活著");
    let chosen: &str;
    {
        let temp = String::from("很快就消失");
        chosen = choose_first(kept.as_str(), temp.as_str());
    }
    println!("外層仍可使用 chosen：{}", chosen);

    // 情境 D：省略規則
    let sentence = String::from("Ownership makes memory safe");
    println!("第一個單字：{}", first_word(&sentence));

    // 情境 E：結合泛型與生命週期
    let winner = longest_with_announcement("alpha", "beta", 42);
    println!("勝出者：{}", winner);

    // 情境 F：零複製切片解析器（示範 'a 與 &self 的差別）
    let log_line = String::from("ERROR: 資料庫連線逾時");
    let msg_out: &str;
    let lvl_out: &str;
    {
        let parser = LogSlice::new(&log_line);
        lvl_out = parser.level();
        msg_out = parser.message();
        // lvl_out 借用 parser，在此處最後一次使用（符合 NLL）
        println!("等級（內層使用）：{}", lvl_out);
    }
    // parser 已 drop，但 msg_out 綁定的是 'a（log_line），外層照樣能用！
    println!("訊息（parser 結束後仍可用）：{}", msg_out);
}
```

**預期輸出**：

```text
Rust 生命週期解析器 v1.0
較長字串：hello rust
內層作用域內使用 result：長字串在這裡
外層仍可使用 chosen：一直活著
第一個單字：Ownership
公告：42
勝出者：alpha
等級（內層使用）：ERROR
訊息（parser 結束後仍可用）：資料庫連線逾時
```

---

## 常見編譯錯誤與解法

本章回報錯誤的共同哲學是：**Rust 拒絕「假設呼叫端不會出錯」，要求你在簽名上把所有能力需求與借用契約講清楚。**

### 錯誤 1：`E0369` — 泛型缺少比較／運算子 Trait Bound

- **錯誤寫法**：
  ```rust
  fn max_of<T>(a: T, b: T) -> T {
      if a > b { a } else { b }
  }
  ```
- **近似 `rustc` 訊息**：
  ```text
  error[E0369]: binary operation `>` cannot be applied to type `T`
   --> main.rs:2:10
    |
  2 |     if a > b { a } else { b }
    |        - ^ - T
    |        |
    |        T
    |
  help: consider restricting type parameter `T` with trait `PartialOrd`
  ```
- **白話翻譯**：不是所有型別都能用 `>` 比較大小（例如一個未實作排序的 `User`），編譯器在泛型定義處就先幫你把關，不等到呼叫端才炸（這是比 C++ Template 友善太多的地方）。
- **正確寫法**：
  ```rust
  fn max_of<T: PartialOrd>(a: T, b: T) -> T {
      if a > b { a } else { b }
  }
  ```

---

### 錯誤 2：`E0277` — 泛型缺少 Trait Bound（如 `Display`）

- **錯誤寫法**：
  ```rust
  fn print_value<T>(value: T) {
      println!("{}", value);
  }
  ```
- **近似 `rustc` 訊息**：
  ```text
  error[E0277]: `T` doesn't implement `std::fmt::Display`
   --> main.rs:2:20
    |
  2 |     println!("{}", value);
    |                    ^^^^^ `T` cannot be formatted with the default formatter
  ```
- **白話翻譯**：`{}` 要求型別必須實作 `std::fmt::Display`，光寫 `<T>` 不代表它會被印出來。
- **正確寫法**：
  ```rust
  use std::fmt::Display;

  fn print_value<T: Display>(value: T) {
      println!("{}", value);
  }
  ```

---

### 錯誤 3：`E0106` — 回傳參考缺少生命週期標註

- **錯誤寫法**：
  ```rust
  fn longest(x: &str, y: &str) -> &str {
      if x.len() >= y.len() { x } else { y }
  }
  ```
- **近似 `rustc` 訊息**：
  ```text
  error[E0106]: missing lifetime specifier
   --> main.rs:1:33
    |
  1 | fn longest(x: &str, y: &str) -> &str {
    |               ----     ----     ^ expected named lifetime parameter
    |
    = help: this function's return type contains a borrowed value,
            but the signature does not say whether it is borrowed from `x` or `y`
  ```
- **白話翻譯**：輸入有兩個參考且沒有 `&self`，三條省略規則都推不出來，編譯器要求你明確告訴它回傳參考的存活上限跟誰掛鉤。
- **正確寫法**：
  ```rust
  fn longest<'a>(x: &'a str, y: &'a str) -> &'a str {
      if x.len() >= y.len() { x } else { y }
  }
  ```

---

### 錯誤 4：`E0597` — 借用的值活得不夠久

- **錯誤寫法**：
  ```rust
  fn main() {
      let string1 = String::from("很長的字串");
      let result;
      {
          let string2 = String::from("短");
          result = longest(string1.as_str(), string2.as_str());
      } // string2 在此 drop
      println!("較長字串：{}", result);
  }
  ```
- **近似 `rustc` 訊息**：
  ```text
  error[E0597]: `string2` does not live long enough
   --> main.rs:6:44
    |
  6 |         result = longest(string1.as_str(), string2.as_str());
    |                                            ^^^^^^^ borrowed value does not live long enough
  7 |     }
    |     - `string2` dropped here while still borrowed
  8 |     println!("較長字串：{}", result);
    |                              ------ borrow later used here
  ```
- **白話翻譯**：`longest` 的簽名承諾 `result` 的壽命不超過 `string1` 與 `string2` 的交集，但你在 `string2` 被釋放之後還使用了 `result`！
- **正確寫法**：把使用 `result` 的程式碼移進內層作用域（或若真的需要把結果帶出去，回傳擁有所有權的 `String`）：
  ```rust
  fn main() {
      let string1 = String::from("很長的字串");
      {
          let string2 = String::from("短");
          let result = longest(string1.as_str(), string2.as_str());
          println!("較長字串：{}", result);
      }
  }
  ```

---

### 錯誤 5：`E0515` — 回傳區域變數的參考（懸空參考）

- **錯誤寫法**：
  ```rust
  fn make_greeting<'a>() -> &'a str {
      let s = String::from("哈囉");
      s.as_str()
  }
  ```
- **近似 `rustc` 訊息**：
  ```text
  error[E0515]: cannot return value referencing local variable `s`
   --> main.rs:3:5
    |
  3 |     s.as_str()
    |     ^^^^^^^^^^ returns a value referencing data owned by the current function
  ```
- **白話翻譯**：`s` 擁有 Heap 上的字串資料，但函式一結束 `s` 就會被釋放。**加再多 `'a` 也救不了懸空指標**，因為 `'a` 不能延長 `s` 的壽命！
- **正確寫法**：直接把所有權 Move 回傳給呼叫端：
  ```rust
  fn make_greeting() -> String {
      String::from("哈囉")
  }
  ```

---

### 錯誤 6：`E0117` — 違反孤兒規則（Orphan Rule）

- **錯誤寫法**：
  ```rust
  use std::fmt;

  impl fmt::Display for Vec<i32> {
      fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
          write!(f, "{:?}", self)
      }
  }
  ```
- **近似 `rustc` 訊息**：
  ```text
  error[E0117]: only traits defined in the current crate can be implemented for types defined outside of the crate
   --> main.rs:3:1
    |
  3 | impl fmt::Display for Vec<i32> {
    | ^^^^^^^^^^^^^^^^^^^^^^--------
    |                       |
    |                       `Vec` is not defined in the current crate
  ```
- **白話翻譯**：`Display` 和 `Vec` 都是標準庫定義的，兩者都屬於外部，Rust 禁止你直接把它們配對實作，以防生態系套件彼此衝突。
- **正確寫法**：使用 Newtype 模式包一層本地型別：
  ```rust
  use std::fmt;

  struct IntVec(Vec<i32>);

  impl fmt::Display for IntVec {
      fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
          write!(f, "{:?}", self.0)
      }
  }
  ```

---

### 錯誤 7：`E0308` — `-> impl Trait` 在分支回傳不同具體型別

- **錯誤寫法**：
  ```rust
  trait Animal { fn speak(&self); }
  struct Dog;
  struct Cat;
  impl Animal for Dog { fn speak(&self) { println!("汪"); } }
  impl Animal for Cat { fn speak(&self) { println!("喵"); } }

  fn get_pet(is_dog: bool) -> impl Animal {
      if is_dog {
          Dog
      } else {
          Cat
      }
  }
  ```
- **近似 `rustc` 訊息**：
  ```text
  error[E0308]: `if` and `else` have incompatible types
    --> main.rs:11:9
     |
  8  |       if is_dog {
     |  _____-
  9  | |         Dog
     | |         --- expected because of this
  10 | |     } else {
  11 | |         Cat
     | |         ^^^ expected `Dog`, found `Cat`
  12 | |     }
     | |_____- `if` and `else` have incompatible types
  ```
- **白話翻譯**：`-> impl Animal` 只是「幫你隱藏單一具體型別的名字」，本質仍然是靜態派發，不能在執行期同時回傳 `Dog` 或 `Cat` 兩種不同型別。
- **正確寫法**：需要開放擴充時改回傳 `Box<dyn Animal>`；若型別固定且少量，也可用 `enum Pet { Dog(Dog), Cat(Cat) }` 保持零成本靜態派發：
  ```rust
  fn get_pet(is_dog: bool) -> Box<dyn Animal> {
      if is_dog {
          Box::new(Dog)
      } else {
          Box::new(Cat)
      }
  }
  ```

---

## Rustlings 與 Exercism 對應練習提示

### Rustlings 必做題組

1. **`generics` 題組**：
   - `generics1`：練習讓 `Vec` 接納泛型型別提示（或利用型別推論／`&str` 與 `Into`）。
   - `generics2`：把原本寫死 `u32` 的 `Wrapper` struct 改寫成 `Wrapper<T>`，注意 `impl<T> Wrapper<T>` 兩個 `<T>` 都要補上。
2. **`traits` 題組**：
   - 熟悉 `impl Trait for Type`、覆寫預設方法、在函式參數寫多重 Trait Bound（`item: impl TraitA + TraitB` 或 `where` 子句）以及回傳值寫 `-> impl Trait`。
   - 卡關時先看編譯器錯誤碼：缺方法會指出必要方法名稱，缺邊界多半是 `E0277`。
3. **`lifetimes` 題組**：
   - `lifetimes1`：經典 `longest` 題型，回傳參考要跟兩個參數共享 `'a`。
   - `lifetimes2`：經典 `E0597` 題型！檢查哪一行是 `result` 的使用點、哪一行是短命字串的 `}`，試著移動大括號或 `println!`（不要急著改函式簽名或無腦 `.clone()`）。
   - `lifetimes3`：在持有 `&str` 欄位的 `struct Book<'a>` 與其 `impl` 補上生命週期。

### Exercism 延伸練習

完成 Rustlings 後，推薦前往 [Exercism — Rust Track](https://exercism.org/tracks/rust) 挑幾題練習「泛型介面設計、標準 Trait 實作（例如 `From`、`Display`、`PartialEq`）與切片借用」，寫完後特別記得點開社群高評分解（Community Solutions）——你會學到怎麼用 `where`、`From` 與 `impl Into<...>` 把 API 寫得既道地又簡潔。

---

## 章末自我檢核題

試著先不看解答，在腦中或草稿紙上作答（前 2 題為 `Rust.md` 核心檢核點必答題！）：

1. **【檢核點必答】請手寫 `fn longest<'a>(x: &'a str, y: &'a str) -> &'a str`。假設 `string1` 在外層作用域、`string2` 在內層作用域，請問在哪些情況下呼叫 `longest(string1.as_str(), string2.as_str())` 是合法的？哪些情況會編譯失敗？為什麼？**
   **參考解答與解析**

```rust
   fn longest<'a>(x: &'a str, y: &'a str) -> &'a str {
       if x.len() >= y.len() { x } else { y }
   }
   ```
   - **合法情況**：只要回傳值 `result` 的最後一次使用點在 `string2` 的內層作用域結束**之前**，就完全合法（`'a` 是兩者交集，`result` 沒超出這個交集）。
   - **失敗情況（`E0597`）**：如果把 `result` 存到外層變數，並在 `string2` drop **之後**才使用 `result`，就會編譯失敗。
   - **原因**：借用檢查器只根據函式簽名驗證，不看 `if x.len() >= y.len()` 的執行期結果。即使實際上 `string1` 比較長，編譯器仍必須假設 `result` 可能指向較短命的 `string2`。

2. **【檢核點必答】請說出生命週期省略規則的三條規則，並解釋為什麼 `fn first_word(s: &str) -> &str` 與 `fn title(&self, prefix: &str) -> &str` 都不用寫 `'a`，但 `fn longest(x: &str, y: &str) -> &str` 不行？**
   **參考解答與解析**

1. 每個省略生命週期的輸入參考各自得到一個獨立的生命週期參數。
   2. 若只有**一個**輸入生命週期參數，它會自動指派給所有省略的輸出參考。
   3. 若有多個輸入生命週期參數，但其中一個是 `&self` 或 `&mut self`，`self` 的生命週期會指派給所有省略的輸出參考。

   - `first_word` 經規則 1 得 `fn first_word<'a>(s: &'a str) -> &str`，因只有一個輸入生命週期，規則 2 自動將輸出補為 `&'a str`。
   - `title` 經規則 1 得兩組不同生命週期，因含有 `&self`，規則 3 自動將輸出補成 `&self` 的生命週期。
   - `longest` 經規則 1 得 `'a` 與 `'b` 兩個輸入，規則 2 不適用（超過一個輸入）、規則 3 也不適用（不是方法、沒有 `&self`），輸出仍未知，因此編譯器回報 `E0106` 要求手動標註。

3. **為什麼 `f64` 可以實作 `PartialEq` 和 `PartialOrd`，卻不能實作 `Eq` 和 `Ord`？**
   **參考解答與解析**

因為 IEEE 754 浮點數規範中存在 `NaN`（Not a Number），且 `NaN != NaN`、`NaN < x` 與 `NaN > x` 皆為 `false`。這違反了 `Eq` 要求的反身性（`a == a` 必為真）以及 `Ord` 要求的全序關係。因此 `Vec<f64>` 不能直接呼叫 `.sort()`，需改用 `.sort_by(|a, b| a.total_cmp(b))`。

4. **函式簽名 `fn f(a: &impl Summary, b: &impl Summary)` 和 `fn g<T: Summary>(a: &T, b: &T)` 有什麼實質差別？**
   **參考解答與解析**

- `f` 相當於 `fn f<T: Summary, U: Summary>(a: &T, b: &U)`，允許 `a` 和 `b` 傳入**兩種不同**的具體型別（例如一個 `Article`、一個 `Tweet`）。
   - `g` 強制 `a` 和 `b` 必須是**完全相同**的具體型別（都是 `Article` 或都是 `Tweet`）。

5. **下面這段程式碼能不能編譯？如果不能，請說明原因與修法。**
   ```rust
   #[derive(Copy, Clone)]
   struct Packet {
       id: u32,
       payload: String,
   }
   ```
   **參考解答與解析**

**不能編譯**（`E0204: the trait Copy cannot be implemented for this type`）。
   原因是 `payload` 的型別是 `String`，它擁有 Heap 上的緩衝區，且內部包裹的 `Vec<u8>` 實作了 `Drop`（使 `String` 具有 drop glue、屬於需要釋放資源的非 `Copy` 型別），不能用單純的逐位元複製（否則會造成 double free）。
   修法：移除 `Copy`，只保留 `#[derive(Clone)]`，需要複製時明確呼叫 `.clone()`。

6. **請問 `let s = String::from("你好");` 的 `s` 是否滿足 `T: 'static` 約束？`&'static str` 和 `T: 'static` 有何差別？**
   **參考解答與解析**

**滿足！**
   - **`&'static str`（參考型別）**：指向的資料必須在整個程式接下來的生命期間都活著（例如字串字面值）。
   - **`T: 'static`（Trait Bound）**：要求型別 `T` 內部**不包含任何非 `'static` 的短暫參考**。`String` 擁有自己的資料、不含任何外部借用，因此完全滿足 `String: 'static`——它離開作用域時依然會正常釋放，不會造成記憶體洩漏。

7. **實作挑戰：假設你已經有外部套件提供的 `struct Report`（無法修改原始碼），你想幫 `Report` 加上自訂方法 `to_markdown(&self) -> String`，但同時你想替標準庫的 `Vec<String>` 實作 `std::fmt::Display`。這兩件事分別合法嗎？怎麼處理？**
   **參考解答與解析**

- **替 `Report` 加上自訂方法 `to_markdown`**：合法！只要你自己在目前的 crate 定義 `trait ToMarkdown { fn to_markdown(&self) -> String; }`，再 `impl ToMarkdown for Report`，因為 Trait 是本地的，符合孤兒規則。
   - **替 `Vec<String>` 實作 `std::fmt::Display`**：**違反孤兒規則（`E0117`）**，因為 `Display` 與 `Vec<String>` 都是外部型別／Trait。解法是建立本地 Newtype：`struct Lines(Vec<String>);`，再替 `Lines` 實作 `fmt::Display`。

8. **為什麼標準庫的 `Clone` Trait 不能用來寫 `Box<dyn Clone>`？**
   **參考解答與解析**

因為 `Clone` 帶有 `Sized` supertrait（`pub trait Clone: Sized`），且 `Clone::clone(&self) -> Self` 的回傳型別是 `Self`（具體大小隨實作者而不同），違反了物件安全（dyn-compatible）的條件——呼叫端拿著 `Box<dyn Clone>` 時，在編譯期不知道該替回傳的 `Self` 配置多少 Stack 空間，因此編譯器會回報 `E0038`（trait cannot be made into an object / is not dyn compatible）。

---

## 免費資源與延伸閱讀

- [布朗大學互動版 The Book](https://rust-book.cs.brown.edu/) 第 10 章：最推薦搭配互動測驗逐段閱讀，特別注意生命週期圖解與 Trait 物件安全性章節（第 18 章／舊版第 17 章會再深入 `dyn Trait`）。
- [Easy Rust](https://dhghomon.github.io/easy_rust/Chapter_1.html)（泛型與生命週期白話解說）：用極淺白的英文與大量生活比喻拆解泛型、Trait 與 `'a`，非常適合讀官方文件覺得太學術時切換閱讀。
- [100 Exercises To Learn Rust](https://rust-exercises.com/) — Traits 與 Generics 相關單元：帶實戰角度的循序練習，涵蓋 `From`/`Into`、運算子重載、泛型邊界與 Trait 設計思維。

---

上一章：[第 04 章：錯誤處理、模組與專案架構](#/languages/rust/ch04-errors-modules)｜目錄：[Rust.md](#/languages/rust/overview)｜下一章：[第 06 章：常用集合、閉包與迭代器](#/languages/rust/ch06-collections-iterators)
