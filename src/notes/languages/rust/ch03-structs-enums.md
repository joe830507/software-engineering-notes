上一章：[第 02 章：所有權、借用與切片](#/languages/rust/ch02-ownership)｜目錄：[Rust.md](#/languages/rust/overview)｜下一章：[第 04 章：錯誤處理、模組與專案架構](#/languages/rust/ch04-errors-modules)

# 第 03 章：結構、列舉與模式匹配

學會所有權與借用規則後，這章要解決下一個核心問題：**怎麼用 Rust 的型別系統，把現實世界的資料與狀態「精準地」表達出來？**

如果你來自 Java、C#、Python、TypeScript 或 C++，習慣的大概是 `class`、繼承樹、無所不在的 `null`，再加上 `instanceof` 或 `switch` 來判斷狀態。Rust 走的是另一條路——源自函式式程式設計的 **代數資料型別（Algebraic Data Types，ADT）** 與 **組合思維**：

- 用 **`struct`（積型別，Product Type）** 把「同時存在」的欄位打包在一起（例如：會員**同時**有帳號、信箱與啟用狀態）。
- 用 **`enum`（和型別，Sum Type）** 把「互斥」的狀態列出所有可能（例如：訂單**只會**處於待付款、已付款、已出貨、已送達、已取消之一）。
- 用 **`Option<T>`** 取代 `null`，把「可能缺值」寫進型別簽名。
- 用 **`match`** 搭配編譯期窮舉檢查，確保每一種可能都被妥善處理，不會漏改。

---

## 本章學習目標

讀完並完成本章練習後，你應該能夠：

1. 熟練使用 Rust 三種 `struct` 形式（具名欄位、Tuple Struct、Unit-like Struct），並避開 `..other` 更新語法的所有權 move 陷阱。
2. 用 `impl` 區塊撰寫關聯函式（如 `Self::new`）與三種接收者的方法（`&self`、`&mut self`、`self`），並理解自動參考／解參考。
3. 善用 `#[derive(Debug)]`、`{:?}`、`{:#?}` 與 `dbg!` 進行除錯輸出。
4. 設計能攜帶資料的 `enum`，把非法狀態擋在編譯期之外（Make illegal states unrepresentable）。
5. 習慣沒有 `null` 的世界，運用 `Option<T>` 與 `unwrap_or`、`unwrap_or_else`、`map`、`and_then` 安全處理缺值。
6. 靈活選擇 `match`、`if let`、`let ... else` 與 `while let`，掌握 Match Guard、`@` 綁定與避免 partial move 的寫法。

---

## OOP `class` / `null` / `switch` vs Rust `struct` / `enum` / `Option` / `match` 對照表

| 概念 | 傳統 OOP 語言（Java / C# / Python / TS） | Rust 的做法 | 關鍵差異與優點 |
| :--- | :--- | :--- | :--- |
| 資料封裝 | `class`（欄位與方法混在一起） | `struct` 定義資料 + `impl` 定義行為 | 資料與邏輯分離，可拆成多個 `impl` 區塊；不靠類別繼承 |
| 建構子 | `new Foo(...)` / `__init__` | 關聯函式 `Foo::new(...) -> Self`（慣例名稱） | 沒有特殊建構子語法，只是一般函式，命名更自由（如 `from_str`） |
| `this` / `self` | 隱含 `this`（或 Python 明確 `self`） | 明確區分 `&self`、`&mut self`、`self` | 從簽名一眼看出會不會改資料、會不會消耗所有權 |
| 指標／成員存取 | C++ 區分 `.` 與 `->`；GC 語言全用 `.` | 一律用 `.`，編譯器自動參考／解參考 | 安全又省心，不必手動寫 `(*ptr).method()` |
| 列舉／狀態 | 多數只是具名整數常數（TS discriminated union 最接近） | `enum`（Tagged Union），每個變體可帶不同型別資料 | 直接把「狀態專屬資料」綁進狀態本身，杜絕非法組合 |
| 表示「沒有值」 | `null` / `None` / `undefined`（任何參考都可能為空） | `Option<T>`（`Some(T)` 或 `None`） | `Option<T>` 與 `T` 是不同型別，編譯器強制你處理 `None` |
| 條件分派 | `switch` / `if-elif` / `instanceof`（常忘記某分支） | `match`、`if let`、`let ... else`、`while let` | 編譯期窮舉檢查（Exhaustiveness），漏處理新變體直接編譯失敗 |
| 繼承與多型 | `extends` 繼承類別階層 | 組合（Struct/Enum 內嵌）+ Trait（第 05 章） | 避免脆弱的深層繼承樹，結構更扁平好維護 |

---

## 一、用 `struct` 打包相關資料（Product Type）

Rust 的 `struct` 有三種形式，各有明確的建模用途：

### 1. 具名欄位 Struct（Named-field Struct）

最常見的形式，用來表達有多個屬性的資料：

```rust
struct User {
    username: String,
    email: String,
    active: bool,
    sign_in_count: u64,
}
```

> **反直覺提醒**：在 Rust 裡，你**不能**把單一欄位標記成 `mut`（例如沒有 `mut sign_in_count: u64` 這種語法）。可變性屬於整個實例的變數綁定：只有宣告 `let mut user = User { ... };`，才能修改 `user.sign_in_count`。

### 2. Tuple Struct（Newtype 模式預告）

沒有欄位名稱，只靠位置區分欄位，但擁有**獨立的型別名稱**：

```rust
struct Color(u8, u8, u8);
struct Point(i32, i32, i32);

// 只包單一欄位的 Tuple Struct，就是 Rust 經典的 Newtype 模式
struct OrderId(u64);
struct UserId(u64);
```

即使 `OrderId` 和 `UserId` 底層都是 `u64`，它們在編譯器眼裡是**完全不同的型別**。如果函式簽名寫成 `fn find_order(order_id: OrderId, user_id: UserId)`，不小心把兩個參數傳反時，編譯器會直接幫你擋下來，而且通常**沒有任何執行期效能損耗**（第 08 章會進一步介紹 Newtype 模式）。

### 3. Unit-like Struct（單元結構）

完全沒有任何欄位，連大括號都不用寫：

```rust
struct AlwaysEqual;
```

它是「零大小型別（Zero-Sized Type，ZST）」，在執行期佔用 **0 bytes**。常見用途是在尚未決定內部狀態時，先建立一個具名型別來實作某個 Trait，或當作編譯期標記（Marker Type）。

### 4. 欄位簡寫（Field Init Shorthand）

當區域變數名稱與欄位名稱完全一致時，不必重複寫 `username: username`（就像 JavaScript 的物件簡寫）：

```rust
fn build_user(username: String, email: String) -> User {
    User {
        username, // 等同於 username: username
        email,    // 等同於 email: email
        active: true,
        sign_in_count: 1,
    }
}
```

### 5. Struct Update Syntax（`..other`）與所有權 Move 陷阱！

想以既有實例為範本，只改少數欄位來建立新實例時，可以使用 `..user1`：

```rust
let user2 = User {
    email: String::from("new@example.com"),
    ..user1
};
```

語法長得很像 JS 的物件展開 `{ ...user1, email: "new@example.com" }`，但**背後是嚴格的所有權規則**，這是第 03 章第一個常見踩坑點：

| `user1` 的欄位 | 是否被 `user2` 覆蓋？ | 型別是否實作 `Copy`？ | 執行 `..user1` 後，`user1` 的該欄位還能用嗎？ |
| :--- | :---: | :---: | :--- |
| `email: String` | 是（給了新值） | 否 | **可以**（沒有被移動） |
| `username: String` | 否（從 `user1` 取用） | 否 | **不行！**（已被 move 進 `user2`，存取會報 `E0382`） |
| `active: bool` | 否 | 是 | **可以**（純粹複製一份位元） |
| `sign_in_count: u64` | 否 | 是 | **可以**（純粹複製一份位元） |

- 因為 `username` 被搬走了，**整個 `user1` 也不能再當成完整實例使用**（例如不能整包丟進函式或 `println!("{:?}", user1)`）。
- 反過來說，如果你把**所有非 `Copy` 欄位**（`username` 和 `email`）都給了新值，只透過 `..user1` 沿用 `active` 與 `sign_in_count`，那麼 `user1` 就會**完整保留、毫髮無傷**！

---

## 二、`impl` 區塊：幫資料加上行為

在 Rust 裡，欄位定義放在 `struct`（或 `enum`）中，行為則寫在 **`impl`（implementation）區塊**裡。同一個型別可以有多個 `impl` 區塊，方便依職責拆分整理。

### 關聯函式（Associated Functions）vs 方法（Methods）

| 類型 | 第一個參數 | 呼叫語法 | 常見用途與對比 |
| :--- | :--- | :--- | :--- |
| 關聯函式 | **沒有** `self` | `TypeName::func(...)` | 類似 Java/C# 的 `static` 方法；最常用於 `Self::new(...)` 建構函式 |
| 唯讀方法 | `&self`（`self: &Self` 簡寫） | `instance.method(...)` | 查詢、格式化、計算（可同時多次借用） |
| 可變方法 | `&mut self`（`self: &mut Self` 簡寫） | `instance.method(...)` | 原地修改狀態；呼叫端變數必須宣告 `let mut` |
| 消耗方法 | `self`（`self: Self` 簡寫） | `instance.method(...)` | **拿走所有權**；適合轉型（`into_...`）或不可逆的狀態移交 |

> **小提示**：在 `impl Foo` 區塊內，`Self`（大寫 S）是 `Foo` 的型別別名；寫 `fn new(...) -> Self` 之後若改名，不必改動函式簽名與回傳型別名稱（`Self { ... }`）。

### 自動參考與解參考（Automatic Referencing / Dereferencing）

寫過 C/C++ 的人應該都遇過「這個變數是指標還是物件？要用 `->` 還是 `.`？」的煩惱。Rust 乾脆取消了 `->` 成員存取運算子。

當你寫 `rect.area()` 時，編譯器會自動檢查 `area` 的簽名需要的是 `&self`、`&mut self` 還是 `self`，然後**自動幫 `rect` 補上 `&`、`&mut` 或 `*` 解參考**：

```rust
rect.area();      // 等價於 (&rect).area();
rect.scale(2);    // 等價於 (&mut rect).scale(2);（若 rect 是 mut）
rect_ref.area();  // 即使 rect_ref 已經是 &Rectangle，一樣直接寫 .area()
```

---

## 三、除錯輸出：`#[derive(Debug)]`、`{:?}`、`{:#?}` 與 `dbg!`

自己定義的 `struct` 或 `enum` 預設**無法**直接用 `println!("{}", val)` 印出（因為編譯器不知道使用者想要的正式顯示格式是什麼，那需要實作第 05 章的 `Display` Trait）。

開發除錯時，只要在型別定義上方加上屬性 `#[derive(Debug)]`（前提是所有內部欄位也都有實作 `Debug`），就能開啟三種便利輸出：

1. **`println!("{:?}", val);`**：單行緊湊格式，輸出到 `stdout`。
2. **`println!("{:#?}", val);`**：自動縮排換行的 Pretty-print 格式，看巢狀結構超清楚。
3. **`dbg!(expr)`**：
   - 輸出到 **`stderr`**，會同時印出「檔案路徑、行號、欄號、原始表達式名稱與結果」。
   - **所有權注意**：`dbg!` 會**拿走參數的所有權，再原封不動把值回傳**！
     - 只想偷看變數、不移交所有權：寫 `dbg!(&order);`。
     - 想插在計算表達式中間觀察數值：寫 `let width = dbg!(30 * scale);`，它會印出算式結果，同時把值交給 `width`！

---

## 四、強大的 `enum`：代數資料型別（Sum Type）

在 C、Java、C# 的傳統印象裡，`enum` 通常只是一組「具名整數常數」。但 Rust 的 `enum` 是 **Tagged Union（帶標籤聯合體）**，也就是 **Sum Type（和型別）**——**每個變體都可以攜帶完全不同型別與數量的資料**！

### 跨語言對照：誰最接近 Rust `enum`？

- **TypeScript（最接近！）**：TS 的 **Discriminated Union**（`type Status = { kind: "pending" } | { kind: "shipped"; code: string }`）概念幾乎一致，但 TS 的檢查只存在於編譯階段（可能被 `as any` 或執行期外部 JSON 打破），也沒有 Rust 的所有權保護。
- **Java / C#**：傳統 `enum` 無法替不同變體帶不同欄位。若要表達同樣結構，過去通常得寫成抽象類別／子類別階層，或較新版本才提供的 `sealed interface` + `record` 組合，語法仍明顯比 Rust 繁瑣。

### 三種變體可以混在同一個 `enum` 裡

```rust
enum OrderStatus {
    PendingPayment, // 1. 單元變體（不帶資料）
    Paid(u64),      // 2. Tuple 變體（依位置帶資料，此處為付款金額）
    Shipped {       // 3. Struct 變體（帶具名欄位）
        tracking_code: TrackingCode,
        carrier: String,
    },
    Delivered,
    Cancelled {
        reason: String,
    },
}
```

而且 `enum` **一樣可以寫 `impl` 區塊**，替狀態本身封裝查詢、顯示或轉換邏輯。

### 核心設計心法：讓非法狀態無法被表達（Make Illegal States Unrepresentable）

看看下面兩種訂單建模方式的差別：

```rust
// ❌ 常見 OOP／扁平資料表寫法：充滿「彼此矛盾」的合法組合
struct BadOrder {
    status: String,                // 打錯字變成 "shiped" 編譯器也不知道
    paid_amount: Option<u64>,
    tracking_code: Option<String>, // 待付款卻填了追蹤碼，型別系統完全放行！
    cancel_reason: Option<String>, // 已出貨卻有取消原因，執行期才炸雷！
}

// ✅ Rust enum 寫法：資料直接綁在合法狀態上
// 「已出貨」一定有追蹤碼；「待付款」物理上不可能帶有取消原因！
```

搭配本章後面的完整範例，訂單的生命週期可以一目了然：

```mermaid
stateDiagram-v2
    [*] --> PendingPayment: 建立訂單
    PendingPayment --> Paid: 確認付款（記錄金額）
    PendingPayment --> Cancelled: 取消訂單（附原因）
    Paid --> Shipped: 出貨（附追蹤碼與物流商）
    Paid --> Cancelled: 取消訂單（附原因）
    Shipped --> Delivered: 買家簽收
    Delivered --> [*]
    Cancelled --> [*]
```

---

## 五、沒有 `null`，只有 `Option<T>`

`null` 的問題不在「需要表達沒有值」，而在於多數語言讓**每一個型別都有可能是 `null`**，編譯器卻分不出來，導致執行期動輒 `NullPointerException` 或 `TypeError: Cannot read properties of undefined`。

Rust 直接拿掉了 `null`，改由標準庫定義泛型列舉 `Option<T>`（已放在 prelude 中，直接寫 `Some`、`None` 即可，不必加 `Option::` 前綴）：

```rust
enum Option<T> {
    Some(T), // 有值，裡面裝著一個型別為 T 的值
    None,    // 沒有值
}
```

記住一個鐵律：**`Option<i32>` 和 `i32` 是完全不同的兩種型別**。你不能直接把 `Option<i32>` 拿去相加或當成 `i32` 傳入函式；你必須先明確解開它，向編譯器交代清楚 `None` 時要怎麼辦。

### `Option<T>` 常用方法速查

| 方法 | 作用 | 使用時機與注意事項 |
| :--- | :--- | :--- |
| `is_some()` / `is_none()` | 回傳 `bool`，判斷有沒有值 | 只想知道狀態、不打算取出內部值時 |
| `unwrap_or(default)` | `Some(v)` 回傳 `v`；`None` 回傳 `default` | 預設值是簡單常數（如 `0`、`""`）；注意 **`default` 表達式一定會先被求值** |
| `unwrap_or_else(\|\| ...)` | `Some(v)` 回傳 `v`；`None` 才執行閉包算預設值 | 預設值需要呼叫函式或配置記憶體（如 `String::from`）時，優先用這個（惰性求值） |
| `map(\|v\| ...)` | `Some(v)` 套用轉換並包回 `Some`；`None` 維持 `None` | 單純轉換內部值型別或內容，例如 `opt.map(\|s\| s.len())` |
| `and_then(\|v\| ...)` | 類似 `map`，但閉包本身也回傳 `Option<U>` | 串接多個「也可能回傳 `None`」的步驟，避免變成 `Option<Option<U>>` |
| `expect("原因")` | 取出值，若是 `None` 則 `panic!` 並印出原因 | 邏輯上保證不可能為空，且想留下清楚的錯誤線索時 |
| `unwrap()` | 取出值，若是 `None` 直接 `panic!` 當掉 | **務必謹慎使用！** 僅建議在快速原型或單元測試裡使用 |

> **預告**：第 04 章會介紹錯誤處理的 `Result<T, E>` 與 `?` 運算子（其實 `?` 也可以用在回傳 `Option` 的函式中），讓錯誤與缺值傳遞更加俐落。

---

## 六、模式匹配：`match`、`if let`、`let ... else` 與 `while let`

### 1. `match` 與窮舉檢查（Exhaustiveness）

`match` 是表達式（Expression），因此**所有分支回傳的型別必須一致**。更重要的是，編譯器會嚴格驗證你是否窮舉了所有可能：

```rust
let fee = match status {
    OrderStatus::PendingPayment => 0,
    OrderStatus::Paid(_) => 30,
    OrderStatus::Shipped { .. } => 60,
    OrderStatus::Delivered => 60,
    OrderStatus::Cancelled { .. } => 0,
};
```

- `_`：忽略不需要的值（如 `Paid(_)`、`Cancelled { .. }`），或當作匹配其餘情況的萬用字元分支。
- `other`：若需要用到預設分支的數值，寫具名綁定 `other => ...`。

> **重要提醒：不要在 `enum` 的 `match` 裡濫用 `_` 萬用字元！**
> 寫 `_ => 0` 看似省事，但你等於親手關掉了 Rust 最珍貴的「編譯期安全網」。半年後團隊替 `OrderStatus` 新增了 `Refunded` 變體，如果到處都是 `_ => ...`，編譯器**不會發出任何警告**，新狀態會默默掉進舊邏輯產生隱藏 Bug！對有限變體的 `enum`，能明確列舉就明確列舉。

### 2. Match Guard（`if` 額外條件）

在模式後面加上 `if 條件`，可以表達比結構更細緻的篩選：

```rust
match num {
    Some(x) if x % 2 == 0 => println!("偶數：{x}"),
    Some(x) => println!("奇數：{x}"),
    None => println!("沒有數字"),
}
```

**注意**：編譯器**不會**分析 `if` 條件是否在數學上涵蓋所有可能（就算你同時寫了 `Some(x) if x >= 0` 和 `Some(x) if x < 0`，編譯器仍會認為漏了情況而報 `E0004`），所以後方通常要補上無條件的匹配分支。

### 3. `@` 綁定

當你既想**檢查數值是否符合範圍或模式**，又想**把這個值綁定成變數來用**時，用 `@` 一次搞定：

```rust
match ticket_id {
    Some(n @ 1..=99) => println!("優先工單編號 #{n}"),
    Some(n @ 100..=999) => println!("標準工單編號 #{n}"),
    Some(other) => println!("其他工單編號 #{other}"),
    None => println!("未指派"),
}
```

### 4. `match` 時的 Partial Move 陷阱：`match &value` vs `ref`

當 `enum` 的某個變體裝有非 `Copy` 資料（如 `String`），直接寫 `match status` 並把欄位解構出來時，該欄位會被 **move** 走，導致原本的 `status` 發生 **partial move** 而無法再整包使用！

```rust
// ❌ 直接 match 會把 reason (String) 搬移出來，之後 status 就不能再整包使用了
match status {
    OrderStatus::Cancelled { reason } => println!("原因：{reason}"),
    _ => {}
}
// println!("{:?}", status); // 編譯錯誤 E0382！

// ✅ 解法一（現代 Rust 推薦）：match &status（Match Ergonomics，Rust 2018+）
// 綁定出的 reason 自動變成 &String，完全不搬移所有權！
match &status {
    OrderStatus::Cancelled { reason } => println!("原因：{reason}"),
    _ => {}
}

// ✅ 解法二（局部借用或看懂舊程式碼）：在模式中使用 ref / ref mut
match status {
    OrderStatus::Cancelled { ref reason } => println!("原因：{reason}"),
    _ => {}
}
```

如果是想原地修改欄位，直接寫 `match &mut status`，綁定出來的欄位就會自動變成 `&mut String`（搭配舊寫法則是 `ref mut`）。現代 Rust 程式碼絕大多數情況直接寫 `match &value` 或 `match &mut value` 最簡潔。

### 5. 三種精簡語法糖：`if let`、`let ... else`、`while let`

並不是每個地方都需要寫完整的 `match`，依情境選用更清楚：

| 語法 | 適用情境 | 關鍵規則與提醒 |
| :--- | :--- | :--- |
| `match` | 需要處理多種變體，或重視窮舉檢查 | 編譯期強制涵蓋所有可能 |
| `if let` | 只關心**單一**模式，其餘忽略（或單一 `else`） | 放棄窮舉檢查；常見於讀取 `Option` |
| `let ... else`（Rust 1.65+） | 提早回傳守衛（Early Return）：確保有值就留在**外層作用域**繼續往下寫 | 壓平巢狀縮排！`else` 區塊**必須發散**（`return` / `continue` / `break` / `panic!`） |
| `while let` | 只要模式持續匹配就重複執行迴圈 | 最適合 `while let Some(item) = stack.pop()` |

---

## 七、可直接執行的完整程式碼範例

所有範例皆以 **`edition = "2021"`** 撰寫（無任何外部 crate 依賴；`let ... else` 需 Rust 1.65 以上版本）。你可以用任一種方式執行：

- **用 `rustc` 直接編譯執行**（將程式碼存成 `main.rs`）：
  - macOS / Linux：`rustc --edition 2021 main.rs && ./main`
  - Windows PowerShell：`rustc --edition 2021 main.rs; .\main.exe`
- **用 `cargo` 執行**（放進 `cargo new` 專案的 `src/main.rs`）：
  - 跨平台統一：`cargo run`（新版 `cargo new` 預設產生 `edition = "2024"`，本章範例在 2021 與 2024 下都能編譯）

### 範例 1：`struct` 三種形式、`impl`、自動解參考與 `..other`

```rust
// Tuple Struct（Newtype 模式）：避免把 OrderId 與一般 u64 混淆
#[derive(Debug)]
struct OrderId(u64);

// Unit-like Struct（零大小型別，佔用 0 bytes）
#[derive(Debug)]
struct DefaultConfig;

// 具名欄位 Struct
#[derive(Debug)]
struct Member {
    username: String,
    email: String,
    active: bool,     // bool 有實作 Copy
    login_count: u64, // u64 有實作 Copy
}

// impl 區塊 1：關聯函式
impl Member {
    // 沒有 self 參數，透過 Member::new(...) 呼叫
    // 使用欄位簡寫（Field Init Shorthand）
    fn new(username: String, email: String) -> Self {
        Self {
            username,
            email,
            active: true,
            login_count: 1,
        }
    }
}

// impl 區塊 2：方法（同一型別可拆分多個 impl 區塊）
impl Member {
    // &self：唯讀借用
    fn summary(&self) -> String {
        format!(
            "{} <{}>（啟用：{}，登入次數：{}）",
            self.username, self.email, self.active, self.login_count
        )
    }

    // &mut self：獨占可變借用，呼叫端變數必須宣告為 mut
    fn record_login(&mut self) {
        self.login_count += 1;
    }

    // self：消耗所有權，將 email 的 String 直接移交出來
    fn into_email(self) -> String {
        self.email
    }
}

fn main() {
    let order_id = OrderId(2026001);
    let cfg = DefaultConfig;
    println!("訂單編號：{:?}（內部數值：{}），設定：{:?}", order_id, order_id.0, cfg);

    // 必須宣告 mut 才能呼叫 &mut self 方法
    let mut m1 = Member::new(
        String::from("lin_mei"),
        String::from("lin@example.com"),
    );

    // 自動參考與解參考：底下兩行完全等價
    m1.record_login();
    (&mut m1).record_login();

    // dbg!(&m1) 借用並列印至 stderr，不會消耗 m1 的所有權
    dbg!(&m1);
    println!("會員資訊：{}", m1.summary());

    // dbg! 會把算式結果印出後原封不動回傳，方便塞進表達式觀察
    let bonus_logins = dbg!(m1.login_count * 2);
    println!("加倍後登入點數：{bonus_logins}");

    // Struct Update Syntax（..m1）：
    // - email 被覆蓋 -> m1.email 不會被 move
    // - username 未覆蓋且 String 非 Copy -> 會被 move 進 m2！
    // - active、login_count 實作 Copy -> 僅複製
    let m2 = Member {
        email: String::from("lin_work@example.com"),
        ..m1
    };

    // OK：Copy 欄位與已被覆蓋的欄位依然能讀取
    println!(
        "m1 仍可讀取的欄位：active={}, login_count={}, email={}",
        m1.active, m1.login_count, m1.email
    );
    // 若取消註解下面這行，會觸發 E0382（m1.username 已被 move）
    // println!("{}", m1.username);

    println!("m2 詳細內容：\n{:#?}", m2);

    // 消耗 m2，取出 email 所有權
    let m2_email = m2.into_email();
    println!("已移交出來的 email：{m2_email}");
}
```

**預期輸出**（`dbg!` 會輸出至 `stderr`，行號依實際檔案而異）：

```text
訂單編號：OrderId(2026001)（內部數值：2026001），設定：DefaultConfig
[src/main.rs:69:5] &m1 = Member {
    username: "lin_mei",
    email: "lin@example.com",
    active: true,
    login_count: 3,
}
會員資訊：lin_mei <lin@example.com>（啟用：true，登入次數：3）
[src/main.rs:73:24] m1.login_count * 2 = 6
加倍後登入點數：6
m1 仍可讀取的欄位：active=true, login_count=3, email=lin@example.com
m2 詳細內容：
Member {
    username: "lin_mei",
    email: "lin_work@example.com",
    active: true,
    login_count: 3,
}
已移交出來的 email：lin_work@example.com
```

---

### 範例 2（本章核心檢核點）：訂單狀態機完整實作

完整整合 Tuple Struct（`TrackingCode`）、三種 `enum` 變體、`impl` 方法（`&self`、`&mut self`、`self`）、`match` 窮舉檢查（不使用 `_` 萬用字元）與 `Option<&str>` / `if let`：

```rust
// Tuple Struct（Newtype）：把追蹤碼與一般字串區隔開來
#[derive(Debug)]
struct TrackingCode(String);

impl TrackingCode {
    fn new(code: &str) -> Self {
        Self(String::from(code))
    }

    fn as_str(&self) -> &str {
        self.0.as_str()
    }
}

// 單一 enum 內涵蓋三種變體形式：
// - 單元變體：PendingPayment、Delivered
// - Tuple 變體：Paid(u64)
// - Struct 變體：Shipped { ... }、Cancelled { ... }
#[derive(Debug)]
enum OrderStatus {
    PendingPayment,
    Paid(u64),
    Shipped {
        tracking_code: TrackingCode,
        carrier: String,
    },
    Delivered,
    Cancelled {
        reason: String,
    },
}

#[derive(Debug)]
struct Order {
    id: u64,
    customer: String,
    status: OrderStatus,
}

impl Order {
    // 關聯函式：新訂單一律從「待付款」出發，避免建立出非法初始狀態
    fn new(id: u64, customer: &str) -> Self {
        Self {
            id,
            customer: String::from(customer),
            status: OrderStatus::PendingPayment,
        }
    }

    // &self：使用 match &self.status（match ergonomics）唯讀借用並窮舉所有狀態
    // 刻意不使用 _ 萬用字元，確保未來新增變體時編譯器會強制檢查這裡
    fn describe(&self) -> String {
        match &self.status {
            OrderStatus::PendingPayment => {
                format!("訂單 #{}（{}）：待付款", self.id, self.customer)
            }
            OrderStatus::Paid(amount) => {
                format!("訂單 #{}（{}）：已付款 NT${amount}", self.id, self.customer)
            }
            OrderStatus::Shipped {
                tracking_code,
                carrier,
            } => {
                format!(
                    "訂單 #{}（{}）：已由 {} 出貨，追蹤碼 {}",
                    self.id,
                    self.customer,
                    carrier,
                    tracking_code.as_str()
                )
            }
            OrderStatus::Delivered => {
                format!("訂單 #{}（{}）：已送達完成", self.id, self.customer)
            }
            OrderStatus::Cancelled { reason } => {
                format!(
                    "訂單 #{}（{}）：已取消，原因：{reason}",
                    self.id, self.customer
                )
            }
        }
    }

    // &self：只有「已出貨」才有追蹤碼，用 Option<&str> 表達可能不存在
    fn tracking_code(&self) -> Option<&str> {
        if let OrderStatus::Shipped { tracking_code, .. } = &self.status {
            Some(tracking_code.as_str())
        } else {
            None
        }
    }

    // &mut self：待付款 -> 已付款
    fn mark_paid(&mut self, amount: u64) -> bool {
        match self.status {
            OrderStatus::PendingPayment => {
                self.status = OrderStatus::Paid(amount);
                true
            }
            OrderStatus::Paid(_)
            | OrderStatus::Shipped { .. }
            | OrderStatus::Delivered
            | OrderStatus::Cancelled { .. } => {
                println!(
                    "[拒絕] 訂單 #{} 目前無法付款，狀態為：{:?}",
                    self.id, self.status
                );
                false
            }
        }
    }

    // &mut self：已付款 -> 已出貨（強制要求追蹤碼與物流商）
    fn ship(&mut self, tracking_code: TrackingCode, carrier: &str) -> bool {
        match self.status {
            OrderStatus::Paid(_) => {
                self.status = OrderStatus::Shipped {
                    tracking_code,
                    carrier: String::from(carrier),
                };
                true
            }
            OrderStatus::PendingPayment
            | OrderStatus::Shipped { .. }
            | OrderStatus::Delivered
            | OrderStatus::Cancelled { .. } => {
                println!(
                    "[拒絕] 訂單 #{} 目前無法出貨，狀態為：{:?}",
                    self.id, self.status
                );
                false
            }
        }
    }

    // &mut self：已出貨 -> 已送達
    fn deliver(&mut self) -> bool {
        match self.status {
            OrderStatus::Shipped { .. } => {
                self.status = OrderStatus::Delivered;
                true
            }
            OrderStatus::PendingPayment
            | OrderStatus::Paid(_)
            | OrderStatus::Delivered
            | OrderStatus::Cancelled { .. } => {
                println!(
                    "[拒絕] 訂單 #{} 目前無法標記送達，狀態為：{:?}",
                    self.id, self.status
                );
                false
            }
        }
    }

    // &mut self：只有「待付款」或「已付款」可以取消
    fn cancel(&mut self, reason: &str) -> bool {
        match self.status {
            OrderStatus::PendingPayment | OrderStatus::Paid(_) => {
                self.status = OrderStatus::Cancelled {
                    reason: String::from(reason),
                };
                true
            }
            OrderStatus::Shipped { .. }
            | OrderStatus::Delivered
            | OrderStatus::Cancelled { .. } => {
                println!(
                    "[拒絕] 訂單 #{} 目前無法取消，狀態為：{:?}",
                    self.id, self.status
                );
                false
            }
        }
    }

    // self：消耗 Order 所有權，零額外複製地搬出取消原因
    fn into_cancel_reason(self) -> Option<String> {
        if let OrderStatus::Cancelled { reason } = self.status {
            Some(reason)
        } else {
            None
        }
    }
}

fn main() {
    // 情境 1：正常完成流程
    let mut order1 = Order::new(101, "王小明");
    println!("{}", order1.describe());

    order1.ship(TrackingCode::new("TW-998877"), "黑貓宅急便"); // 尚未付款，會被拒絕
    order1.mark_paid(1280);
    println!("{}", order1.describe());

    order1.ship(TrackingCode::new("TW-998877"), "黑貓宅急便");
    println!("{}", order1.describe());

    if let Some(code) = order1.tracking_code() {
        println!("查詢追蹤碼：{code}");
    }

    order1.deliver();
    println!("{}", order1.describe());
    order1.cancel("買家反悔"); // 已送達，無法取消

    println!("---");

    // 情境 2：待付款階段取消，並消耗訂單取得原因
    let mut order2 = Order::new(102, "陳小華");
    order2.cancel("重複下單");
    println!("{}", order2.describe());
    order2.mark_paid(500); // 已取消，無法付款

    let reason = order2.into_cancel_reason();
    println!("order2 歸檔取消原因：{:?}", reason);
}
```

**預期輸出**：

```text
訂單 #101（王小明）：待付款
[拒絕] 訂單 #101 目前無法出貨，狀態為：PendingPayment
訂單 #101（王小明）：已付款 NT$1280
訂單 #101（王小明）：已由 黑貓宅急便 出貨，追蹤碼 TW-998877
查詢追蹤碼：TW-998877
訂單 #101（王小明）：已送達完成
[拒絕] 訂單 #101 目前無法取消，狀態為：Delivered
---
訂單 #102（陳小華）：已取消，原因：重複下單
[拒絕] 訂單 #102 目前無法付款，狀態為：Cancelled { reason: "重複下單" }
order2 歸檔取消原因：Some("重複下單")
```

> **靜態觀察**：在 `mark_paid`、`ship`、`deliver`、`cancel` 的 `match self.status` 中，我們只在條件成立的分支才重新指派 `self.status`，其他分支則以 `_` 或 `..` 忽略內部欄位，因此沒有觸發任何 partial move 或借用衝突！

---

### 範例 3：`Option<T>` 組合器、Match Guard、`@` 綁定、`let ... else` 與 `while let`

```rust
struct Coupon {
    code: String,
    discount_amount: u64,
}

fn find_coupon(code: &str) -> Option<Coupon> {
    match code {
        "RUST100" => Some(Coupon {
            code: String::from("RUST100"),
            discount_amount: 100,
        }),
        "VIP500" => Some(Coupon {
            code: String::from("VIP500"),
            discount_amount: 500,
        }),
        _ => None, // &str 有無限多種可能，必須用 _ 作為預設分支
    }
}

// 示範 let ... else（Rust 1.65+）與 Option 的 and_then / map / unwrap_or_else
fn apply_coupon(order_total: u64, raw_code: Option<&str>) -> u64 {
    // 若 raw_code 不是 Some，就提早回傳；else 區塊必須發散（return/break/continue/panic!）
    let Some(code) = raw_code else {
        println!("未輸入折扣碼，維持原價 NT${order_total}");
        return order_total;
    };

    find_coupon(code)
        .and_then(|coupon| {
            // 滿 NT$300 才允許折抵；and_then 可避免產生 Option<Option<u64>>
            if order_total >= 300 {
                println!(
                    "套用折扣碼 {}，折抵 NT${}",
                    coupon.code, coupon.discount_amount
                );
                Some(coupon.discount_amount)
            } else {
                println!("未滿 NT$300，折扣碼 {} 不適用", coupon.code);
                None
            }
        })
        .map(|off| order_total.saturating_sub(off))
        .unwrap_or_else(|| {
            // 只有 None 時才會執行這個閉包（惰性求值）
            println!("折扣碼 {code} 無效或不適用，維持原價");
            order_total
        })
}

// 示範 Match Guard（if 條件）與 @ 綁定
fn classify_ticket_id(id: Option<u32>, is_urgent: bool) {
    match id {
        Some(n @ 1..=99) if is_urgent => {
            println!("緊急優先工單（編號 #{n}）");
        }
        Some(n @ 1..=99) => {
            println!("一般優先工單（編號 #{n}）");
        }
        Some(n @ 100..=999) => {
            println!("標準工單（編號 #{n}）");
        }
        Some(other) => {
            println!("批次或外部工單（編號 #{other}）");
        }
        None => {
            println!("尚未指派工單編號");
        }
    }
}

fn main() {
    let p1 = apply_coupon(1200, Some("RUST100"));
    println!("實付金額：NT${p1}");

    let p2 = apply_coupon(200, Some("VIP500"));
    println!("實付金額：NT${p2}");

    let p3 = apply_coupon(800, None);
    println!("實付金額：NT${p3}");

    // 補充：is_some() / is_none() 與立即求值的 unwrap_or()
    let retry_limit: Option<u32> = None;
    if retry_limit.is_none() {
        println!("未指定重試上限，採用預設值：{}", retry_limit.unwrap_or(3));
    }

    println!("---");

    classify_ticket_id(Some(42), true);
    classify_ticket_id(Some(42), false);
    classify_ticket_id(Some(256), false);
    classify_ticket_id(Some(2048), false);
    classify_ticket_id(None, false);

    println!("---");

    // 示範 while let：持續 pop() 直到 Vec 變成空（回傳 None）
    let mut tasks = vec!["檢查庫存", "開立發票", "通知物流"];
    while let Some(task) = tasks.pop() {
        println!("處理任務：{task}");
    }
}
```

**預期輸出**：

```text
套用折扣碼 RUST100，折抵 NT$100
實付金額：NT$1100
未滿 NT$300，折扣碼 VIP500 不適用
折扣碼 VIP500 無效或不適用，維持原價
實付金額：NT$200
未輸入折扣碼，維持原價 NT$800
實付金額：NT$800
未指定重試上限，採用預設值：3
---
緊急優先工單（編號 #42）
一般優先工單（編號 #42）
標準工單（編號 #256）
批次或外部工單（編號 #2048）
尚未指派工單編號
---
處理任務：通知物流
處理任務：開立發票
處理任務：檢查庫存
```

---

## 八、常見編譯錯誤與解法

本章的錯誤大多是編譯器在幫你把關「型別安全」與「狀態完整性」。看懂這 6 個經典錯誤碼，就掌握了大半節奏：

### 1. `E0004`：`match` 未窮舉所有分支

**近似錯誤訊息**：
```text
error[E0004]: non-exhaustive patterns: `OrderStatus::Cancelled { .. }` not covered
  --> src/main.rs:10:11
   |
10 |     match status {
   |           ^^^^^^ pattern `OrderStatus::Cancelled { .. }` not covered
   |
   = note: the matched value is of type `OrderStatus`
```

- **白話翻譯**：你漏處理 `OrderStatus::Cancelled` 了！編譯器拒絕放行。
- **錯誤寫法**：
  ```rust
  match status {
      OrderStatus::PendingPayment => "待付款",
      OrderStatus::Paid(_) => "已付款",
      OrderStatus::Shipped { .. } => "已出貨",
      OrderStatus::Delivered => "已送達",
      // 漏寫 Cancelled！
  }
  ```
- **正確寫法**：補上遺漏的 `OrderStatus::Cancelled { .. } => "已取消"`（而非偷懶補 `_ => "其他"`，這樣以後再加新狀態時編譯器還是能繼續幫你抓漏）。

### 2. `E0308`：把 `Option<T>` 直接當 `T` 用（或 `match` 分支型別不一致）

**近似錯誤訊息**：
```text
error[E0308]: mismatched types
 --> src/main.rs:6:32
  |
6 |     let total = add_bonus(100, bonus);
  |                 ---------      ^^^^^ expected `i32`, found `Option<i32>`
```

- **白話翻譯**：函式要的是確定的 `i32`，你給的卻是「可能為空的盒子」`Option<i32>`。
- **錯誤寫法**：
  ```rust
  fn add_bonus(base: i32, bonus: i32) -> i32 {
      base + bonus
  }

  let bonus: Option<i32> = Some(20);
  let total = add_bonus(100, bonus); // ❌ E0308
  ```
  > 順帶一提：如果直接寫 `100 + bonus`，會觸發 `E0277`（`cannot add Option<i32> to {integer}`）；寫成 `bonus + 100` 則會觸發 `E0369`（`cannot add {integer} to Option<i32>`）。而 `match` 的一個分支回傳 `&str`、另一個分支回傳 `i32`，同樣會報 **`E0308`**（`` `match` arms have incompatible types ``）。
- **正確寫法**：
  ```rust
  let total = add_bonus(100, bonus.unwrap_or(0)); // 明確決定 None 時代表 0
  ```

### 3. `E0382`：`..other` 或 `match` 搬移欄位後，再使用原變數

**近似錯誤訊息（struct update 情境）**：
```text
error[E0382]: borrow of moved value: `m1.username`
  --> src/main.rs:14:20
   |
 8 |     let m2 = Member { email: String::from("new@example.com"), ..m1 };
   |                                                               ---- value moved here
...
14 |     println!("{}", m1.username);
   |                    ^^^^^^^^^^^ value borrowed here after move
```

**近似錯誤訊息（`match` partial move 情境）**：
```text
error[E0382]: borrow of partially moved value: `status`
```

- **白話翻譯**：裡面的 `String` 已經被搬到新變數（或 `match` 分支）了，原來的變數缺了一塊，不能再讀或整包印出。
- **錯誤寫法**：
  ```rust
  match status {
      OrderStatus::Cancelled { reason } => println!("原因：{reason}"),
      _ => {}
  }
  println!("{:?}", status); // ❌ status.reason 已被 move 走
  ```
- **正確寫法**：
  ```rust
  match &status { // 用 match &status（或 ref reason）改為借用
      OrderStatus::Cancelled { reason } => println!("原因：{reason}"),
      _ => {}
  }
  println!("{:?}", status); // ✅ status 依然完整
  ```
  若發生在 `..m1` 上，則思考該欄位是否需要獨立擁有一份（必要時明確呼叫 `username: m1.username.clone()`），或是原本的 `m1` 本就不再需要被使用。

### 4. `E0596`：呼叫 `&mut self` 方法，但變數未宣告 `mut`

**近似錯誤訊息**：
```text
error[E0596]: cannot borrow `order` as mutable, as it is not declared as mutable
 --> src/main.rs:4:5
  |
4 |     order.mark_paid(1280);
  |     ^^^^^ cannot borrow as mutable
```

- **白話翻譯**：`mark_paid` 需要可變借用 `&mut self`，但 `order` 宣告成不可變。
- **錯誤寫法**：
  ```rust
  let order = Order::new(101, "王小明");
  order.mark_paid(1280); // ❌ E0596
  ```
- **正確寫法**：
  ```rust
  let mut order = Order::new(101, "王小明");
  order.mark_paid(1280); // ✅
  ```

### 5. `E0277`：忘記 `#[derive(Debug)]` 卻用 `{:?}` 或 `dbg!`

**近似錯誤訊息**：
```text
error[E0277]: `Order` doesn't implement `Debug`
 --> src/main.rs:5:22
  |
5 |     println!("{:?}", order);
  |                      ^^^^^ `Order` cannot be formatted using `{:?}`
```

- **白話翻譯**：`Order` 沒有告訴編譯器怎麼產生除錯字串，不能使用 `{:?}`、`{:#?}` 或 `dbg!`。
- **錯誤寫法**：定義 `struct Order { ... }` 時忘記加上 derive 屬性。
- **正確寫法**：在 `struct Order`（以及它內部包含的自訂型別如 `OrderStatus`、`TrackingCode`）上方都補上 `#[derive(Debug)]`。

### 6. `E0507`：在 `&self` 方法裡，試圖把欄位的所有權 move 出來

**近似錯誤訊息**：
```text
error[E0507]: cannot move out of `self.status` as enum variant `Cancelled` which is behind a shared reference
 --> src/main.rs:5:15
  |
5 |         match self.status {
  |               ^^^^^^^^^^^
6 |             OrderStatus::Cancelled { reason } => Some(reason),
  |                                      ------ data moved here
```

- **白話翻譯**：你只借到了唯讀的 `&self`，卻想把裡面的 `String` 整條抽出來交給呼叫端，這會破壞原本的 `Order`。
- **錯誤寫法**：
  ```rust
  impl Order {
      fn cancel_reason(&self) -> Option<String> {
          match self.status {
              OrderStatus::Cancelled { reason } => Some(reason), // ❌ E0507
              _ => None,
          }
      }
  }
  ```
- **正確寫法（依需求三選一）**：
  ```rust
  // 1. 最推薦（零複製）：借出 &str
  fn cancel_reason(&self) -> Option<&str> {
      match &self.status {
          OrderStatus::Cancelled { reason } => Some(reason.as_str()),
          _ => None,
      }
  }

  // 2. 呼叫端真的需要獨立的 String：將回傳型別改為 Option<String> 並明確 clone
  //    Some(reason.clone())

  // 3. 呼叫後不再需要原本的 Order：改收 self（參考範例 2 的 into_cancel_reason）
  ```

---

## 九、Rustlings 與 Exercism 對應練習提示

### 1. Rustlings 必做題組

- **`structs` 題組**（依序涵蓋三種 struct、更新語法與 `impl` 方法）：
  - 破題提示：區分「要定義具名欄位、Tuple Struct 還是 Unit-like Struct」；用到 `..template` 時注意只覆蓋題目要求變動的欄位；替 struct 實作方法時先看呼叫端是只讀（`&self`）還是會改變狀態（`&mut self`）。
- **`enums` 題組**（涵蓋單元／Tuple／Struct 變體、搭配 `match` 處理狀態變更）：
  - 破題提示：先確認每個變體要攜帶哪些型別的資料（例如顏色可能是 `(u8, u8, u8)`，移動可能是 `{ x, y }`），再把對應的方法掛在 `impl` 區塊內，用 `match` 把所有變體逐一分派。
- **`options` 題組**（涵蓋 `Option<T>` 處理、`if let` / `while let` 與 partial move）：
  - 破題提示：別急著用 `.unwrap()`！優先試試 `if let`、`while let` 或 `match`；如果遇到「`match` 完原本的 `Option` 變數不能再使用」的編譯錯誤，立刻想到 **`match &y` 或 `ref` 借用**！

### 2. Exercism 延伸練習

完成 Rustlings 後，前往 [Exercism — Rust Track](https://exercism.org/tracks/rust) 挑選與以下主題相關的練習題：
- **自訂資料建模**：用 `struct` 與 `enum` 表達領域狀態（避免退回整數常數或字串狀態碼）。
- **缺值與邊界處理**：練習回傳 `Option<T>` 而不依賴 magic value（如 `-1` 或空字串），並搭配 `map`、`and_then`、`unwrap_or_else` 寫出乾淨的轉換管線。
- 解完後記得點開社群高評分解，觀察地道寫法怎麼活用 `match`、Tuple 解構與 `impl`。

---

## 十、章末自我檢核題

試著先不看解答，在腦中或筆記本上作答：

### 第 1 題（觀念）
為什麼在 Rust 裡不能寫 `struct Counter { mut count: u32 }`？如果一個函式要呼叫 `counter.increment()`，必須滿足哪兩個條件？

**參考解答與解析**

Rust 把可變性綁定在「變數綁定」與「參考」上，而不是單一欄位，好處是閱讀呼叫端程式碼時，一眼就能看出這個實例是否可能被修改（不必跳進定義查哪幾個欄位偷加了 `mut`）。

若以最常見的**原地遞增**寫法呼叫 `counter.increment()`，必須同時滿足：
1. `increment` 方法的接收者必須是 **`&mut self`**（也可以改用消耗所有權的 `self` 並回傳新實例，但下列 `let mut` 與 `E0596` 條件針對的是原地遞增的 `&mut self` 版本）。
2. 呼叫端的變數必須宣告為 **`let mut counter = ...;`**（否則編譯器會報 `E0596`）。

### 第 2 題（所有權陷阱）
檢視以下程式碼，哪些 `println!` 可以通過編譯？哪些行會觸發錯誤？錯誤碼是什麼？

```rust
#[derive(Debug)]
struct Profile {
    name: String,
    level: u32,
    tag: String,
}

fn main() {
    let p1 = Profile {
        name: String::from("Ada"),
        level: 10,
        tag: String::from("admin"),
    };

    let p2 = Profile {
        name: String::from("Grace"),
        ..p1
    };

    println!("{}", p1.name);   // (A)
    println!("{}", p1.level);  // (B)
    println!("{}", p1.tag);    // (C)
    println!("{:?}", p1);      // (D)
}
```

**參考解答與解析**

- **(A) 可以編譯**：`name` 在建立 `p2` 時被明確覆蓋了，沒有從 `p1` 搬走。
- **(B) 可以編譯**：`level` 是 `u32`（實作 `Copy`），透過 `..p1` 只會複製。
- **(C) 編譯失敗（`E0382`）**：`tag` 是 `String`（非 `Copy`）且未被覆蓋，已從 `p1` **move** 進 `p2`。
- **(D) 編譯失敗（`E0382`）**：`p1` 已經發生 **partial move**，不能再把整個 `p1` 借給 `println!("{:?}", p1)`。

若同時把 `tag` 也重新給值（覆蓋掉所有非 `Copy` 欄位），(A)～(D) 就會全部通過編譯！

### 第 3 題（狀態建模設計）
假設舊系統有個扁平結構用來表示下載任務：

```rust
struct BadDownload {
    state: String,            // "queued" | "downloading" | "completed" | "failed"
    progress_pct: Option<u8>, // 只有 downloading 時有意義
    saved_path: Option<String>, // 只有 completed 時有意義
    error_msg: Option<String>,  // 只有 failed 時有意義
}
```

請將它重構為 Rust 的 `enum`，做到「讓非法狀態無法被表達」。

**參考解答與解析**

```rust
#[derive(Debug)]
enum DownloadStatus {
    Queued,
    Downloading { progress_pct: u8 },
    Completed { saved_path: String },
    Failed { error_msg: String },
}
```

這樣一來：「排隊中」不可能帶有錯誤訊息，「已完成」必定有儲存路徑，「下載中」必定有進度百分比，且永遠不會出現 `"completd"` 這種拼字錯誤！（若要更嚴格限制 `progress_pct` 在 `0..=100`，還可以再搭配一個 Newtype 封裝檢查。）

### 第 4 題（觀念）
請簡短回答：
1. `opt.unwrap_or(build_default())` 和 `opt.unwrap_or_else(|| build_default())` 差在哪？
2. 為什麼在 `enum` 的 `match` 裡過度使用 `_ => ...` 很危險？

**參考解答與解析**

1. **求值時機不同**：
   - `unwrap_or` 的參數會在呼叫前就**立刻求值**，即使 `opt` 是 `Some(...)`，`build_default()` 還是會白跑一次。
   - `unwrap_or_else` 接收閉包，是**惰性求值**，只有 `opt` 是 `None` 時才會執行 `build_default()`。涉及配置記憶體（如 `String::from`）或較昂貴的運算時，應優先選用 `unwrap_or_else`。
2. **失去編譯期窮舉保護**：加上 `_ => ...` 後，未來只要有人替 `enum` 新增一個變體，編譯器不會提醒這裡還沒處理，新變體會默默落入 `_` 分支，造成難以察覺的邏輯錯誤。

### 第 5 題（改寫實作：`let ... else`）
請將下面這段巢狀 `if let` 函式改寫成更扁平的 `let ... else` 寫法（Rust 1.65+）：

```rust
fn format_port(config: Option<&str>) -> String {
    if let Some(raw) = config {
        if let Ok(port) = raw.parse::<u16>() {
            format!("Port: {port}")
        } else {
            String::from("Invalid port")
        }
    } else {
        String::from("No port configured")
    }
}
```

**參考解答與解析**

```rust
fn format_port(config: Option<&str>) -> String {
    let Some(raw) = config else {
        return String::from("No port configured");
    };
    let Ok(port) = raw.parse::<u16>() else {
        return String::from("Invalid port");
    };

    format!("Port: {port}")
}
```

兩層 `if let` 巢狀直接壓平為直覺的「由上往下」流程！每個 `else` 區塊都用 `return` 發散，確保成功解構出來的 `raw` 與 `port` 可直接在外層作用域使用。（`parse()` 回傳的 `Result<u16, _>` 在第 04 章會正式深入介紹，但 `let ... else` 對任何可反駁模式都適用。）

### 第 6 題（綜合實作挑戰）
定義一個付款方式 `enum PaymentMethod`：
- `Cash`（現金，無手續費）
- `CreditCard { last4: String, installments: u8 }`（信用卡，含末四碼與分期數：1 期手續費 2%、大於 1 期手續費 5%）
- `BankTransfer(String)`（銀行轉帳，含帳號後五碼，固定手續費 15 元）

請實作 `impl PaymentMethod`，包含：
1. `fn fee(&self, amount: u64) -> u64`（搭配範圍模式、Match Guard 或 `@` 綁定，整數計算如 `amount * 2 / 100`）
2. `fn summary(&self) -> String`（直接 `match self` 借用解構，不使用 `_` 萬用字元）

**參考解答與解析**

```rust
#[derive(Debug)]
enum PaymentMethod {
    Cash,
    CreditCard { last4: String, installments: u8 },
    BankTransfer(String),
}

impl PaymentMethod {
    fn fee(&self, amount: u64) -> u64 {
        match self {
            PaymentMethod::Cash => 0,
            PaymentMethod::CreditCard {
                installments: 0..=1,
                ..
            } => amount * 2 / 100,
            PaymentMethod::CreditCard { .. } => amount * 5 / 100,
            PaymentMethod::BankTransfer(_) => 15,
        }
    }

    fn summary(&self) -> String {
        match self {
            PaymentMethod::Cash => String::from("現金付款"),
            PaymentMethod::CreditCard {
                last4,
                installments: n @ 2..=u8::MAX,
            } => {
                format!("信用卡末四碼 {last4}（分 {n} 期）")
            }
            PaymentMethod::CreditCard { last4, .. } => {
                format!("信用卡末四碼 {last4}（一次付清）")
            }
            PaymentMethod::BankTransfer(suffix) => {
                format!("銀行轉帳（帳號後五碼 {suffix}）")
            }
        }
    }
}

fn main() {
    let methods = [
        PaymentMethod::Cash,
        PaymentMethod::CreditCard {
            last4: String::from("1234"),
            installments: 1,
        },
        PaymentMethod::CreditCard {
            last4: String::from("5678"),
            installments: 6,
        },
        PaymentMethod::BankTransfer(String::from("98765")),
    ];

    for m in &methods {
        println!("{}，手續費 NT${}", m.summary(), m.fee(1000));
    }
}
```

**預期輸出**：
```text
現金付款，手續費 NT$0
信用卡末四碼 1234（一次付清），手續費 NT$20
信用卡末四碼 5678（分 6 期），手續費 NT$50
銀行轉帳（帳號後五碼 98765），手續費 NT$15
```

亮點：在 `fee` 與 `summary` 中，`self` 本身就已經是 `&PaymentMethod`，所以直接 `match self` 就會套用 match ergonomics，不會 move 走 `last4` 或 `suffix`！且利用範圍模式 `0..=1` 與 `@` 綁定 `n @ 2..=u8::MAX`，完全沒動用到 `_` 萬用字元分支。

### 第 7 題（偵錯題）
以下函式編譯會失敗，請指出**錯誤碼**與**原因**，並提供修正寫法：

```rust
fn describe_score(score: Option<i32>) -> &'static str {
    match score {
        Some(s) if s >= 60 => "及格",
        Some(s) if s < 60 => "不及格",
        None => "缺考",
    }
}
```

**參考解答與解析**

- **錯誤碼**：`E0004`（`non-exhaustive patterns`）
- **原因**：雖然人類一眼看出 `s >= 60` 與 `s < 60` 已經涵蓋所有 `i32`，但 Rust 編譯器**不會**對 Match Guard 裡的 `if` 條件做數學完備性分析，它依然認為 `Some(_)` 可能沒被涵蓋。
- **修正寫法**（去掉多餘的 `if s < 60` 條件即可，更簡潔且保留 `None` 明確檢查）：

```rust
fn describe_score(score: Option<i32>) -> &'static str {
    match score {
        Some(s) if s >= 60 => "及格",
        Some(_) => "不及格",
        None => "缺考",
    }
}
```

---

## 十一、免費資源與延伸閱讀

- **[The Rust Programming Language（The Book）](https://doc.rust-lang.org/book/) 第 5～6 章**
  - 第 5 章完整涵蓋 `struct`、欄位簡寫、update syntax、`#[derive(Debug)]`、`dbg!` 與 `impl` 方法（搭配經典 `Rectangle` 範例）。
  - 第 6 章深入講解 `enum`、`Option<T>`、`match` 窮舉性、`if let` 與 `let ... else`。
- **[Rust by Example](https://doc.rust-lang.org/rust-by-example/) — `Custom Types` 與 `Flow of Control`**
  - 適合用「直接看可跑程式碼」的方式複習 `struct`、`enum`（含 `use` 簡化變體前綴、linked-list 預告）與 `Flow of Control` 中的 `match` 解構、`@` 綁定、Match Guard、`if let`、`let-else`、`while let`。

---

上一章：[第 02 章：所有權、借用與切片](#/languages/rust/ch02-ownership)｜目錄：[Rust.md](#/languages/rust/overview)｜下一章：[第 04 章：錯誤處理、模組與專案架構](#/languages/rust/ch04-errors-modules)
