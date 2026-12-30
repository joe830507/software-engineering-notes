上一章：[第 06 章：常用集合、閉包與迭代器](#/languages/rust/ch06-collections-iterators)｜目錄：[Rust.md](#/languages/rust/overview)｜下一章：[第 08 章：非同步程式設計、測試與專案實戰](#/languages/rust/ch08-async-testing-projects)

# 第 07 章：智慧指標與無懼並行

前面六章我們一直遵守 Rust 最嚴格的「預設規則」：**單一擁有者、單執行緒、編譯期決定所有借用**。這組規則非常安全，但真實世界總會遇到以下需求：

- 資料結構本身是遞迴的（例如鏈結串列、語法樹），編譯期算不出固定大小。
- 一塊資料需要同時被好幾個模組持有（例如 UI 面板、快取、圖形節點），不知道誰最後才用完。
- 介面簽名只給你不可變參考 `&self`，但內部確實需要更新狀態（例如測試用的 Mock 記錄器、快取）。
- 程式要開好幾個執行緒平行運算，還得安全地共享狀態或互傳訊息。

這一章要學的，就是 Rust 如何在**不放棄記憶體安全與執行緒安全**的前提下，有控制地「放寬」單一所有權與單執行緒限制——前半段是**智慧指標（Smart Pointers）**，後半段則是 Rust 最引以為傲的**無懼並行（Fearless Concurrency）**。

---

## 本章學習目標

學完本章後，你應該能夠：

1. 理解智慧指標背後的兩個核心 Trait：`Deref`（自動解參考與 Deref Coercion）與 `Drop`（RAII 自動釋放與 `std::mem::drop`）。
2. 根據「單／多執行緒」與「不可變／可變」，正確選擇 `Box<T>`、`Rc<T>`、`Arc<T>`、`Weak<T>`、`RefCell<T>`、`Mutex<T>`、`RwLock<T>` 與黃金組合 `Rc<RefCell<T>>`／`Arc<Mutex<T>>`。
3. 分清楚 **Data Race（資料競爭）**、**Race Condition（競態邏輯）** 與 **Deadlock（死鎖）** 的差異，並知道 Rust 保證防什麼、不保證防什麼。
4. 解釋 `Send` 與 `Sync` 的定義（包含 `T: Sync` ⇔ `&T: Send`），並說明為什麼 `Rc<T>` 既非 `Send` 也非 `Sync`，而 `RefCell<T>` 是 `Send` 但非 `Sync`。
5. 熟練使用 `std::thread::spawn`、`move` 閉包、`JoinHandle::join()`、`std::thread::scope`（Rust 1.63+）、`mpsc::channel()`，以及完成 `Arc<Mutex<i32>>` 多執行緒累加計數器。

---

## C++ / Java / Go / Python vs Rust 智慧指標與並行對照表

| 面向 | C++ | Java / C# | Go | Python | Rust |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Heap 單一擁有權 | `std::unique_ptr<T>` | 物件預設在 Heap（交給 GC） | 由逃逸分析決定（交給 GC） | 物件預設在 Heap（交給 GC） | `Box<T>`（離開作用域立刻釋放） |
| 多重所有權（單／多執行緒） | `std::shared_ptr<T>`（控制區塊預設原子操作） | GC 自動追蹤參考 | GC 自動追蹤參考 | 參考計數＋循環偵測 GC | `Rc<T>`（單執行緒）／`Arc<T>`（多執行緒原子計數） |
| 防止循環參考洩漏 | `std::weak_ptr<T>` | GC 可回收循環參考 | GC 可回收循環參考 | 循環 GC 可回收 | `Weak<T>`（搭配 `Rc`／`Arc`） |
| 資源自動釋放 | 解構子（RAII） | `try-with-resources`／`using` | `defer` | `with` context manager | `Drop` Trait（編譯期自動插入） |
| 鎖與被保護的資料 | `std::mutex` 與資料**分開**（容易忘記鎖） | `synchronized` 與欄位**分開** | `sync.Mutex` 與欄位**分開** | `threading.Lock` 與資料**分開**（且受限 GIL） | `Mutex<T>` 把資料**包在鎖裡面**，不鎖根本摸不到（僅獨佔 `&mut` 可用 `.get_mut()` 免鎖存取） |
| Data Race 防護 | **執行期 UB**（靠自律或 TSan） | 執行期風險（靠開發者加鎖） | 執行期風險（靠 `go test -race`） | GIL 保護直譯器狀態，但複合操作仍可能競態 | **編譯期直接拒編**（`Send`／`Sync` + 借用檢查） |
| 訊息傳遞 | 需自行組裝或第三方函式庫 | `BlockingQueue` 等 | `chan T`（MPMC，傳指標仍可能競爭） | `queue.Queue` | `std::sync::mpsc`（單消費者，傳送直接 **move 所有權**） |
| 借用外部區域變數跑執行緒 | 容易變懸空參考（UB） | 物件在 Heap 由 GC 撐著 | goroutine 閉包可擷取，需防競態 | 閉包可擷取 | `thread::spawn` 要求 `Send + 'static`（擷取區域變數時需搭配 `move`）；`thread::scope` 可安全借用 |

> [!TIP]
> **一句話抓核心**：其他語言多半靠「文件約定 + 執行期偵測工具」抓多執行緒 Bug；Rust 則把「誰能跨執行緒、誰負責解鎖、這份資料有沒有包進鎖裡」全部寫進**型別系統**，只要能通過編譯（在 Safe Rust 裡），就保證不會有 Data Race。

---

## 一、核心概念白話解說：智慧指標

在 Rust 裡，一般參考（`&T`、`&mut T`）只是「借來看／借來改」，並不擁有資料；而**智慧指標（Smart Pointer）**通常是一個 `struct`，它**擁有**底層資料，且額外記錄中繼資訊（例如參考計數、借用狀態或鎖）。我們早已用過的 `String` 和 `Vec<T>` 嚴格來說也是智慧指標。

智慧指標之所以「智慧」，關鍵在於它通常實作了 `Deref` 與 `Drop` 兩個 Trait。

### 1.1 `Deref`：讓智慧指標像一般參考一樣順手

實作 `Deref` 後，你可以對智慧指標使用 `*x` 解參考——背後其實就是編譯器幫你展開成 `*(x.deref())`。

更方便的是 **Deref Coercion（自動解參考轉型）**：當某個函式要求 `&str`，你傳入 `&Box<String>`（或 `&MyBox<String>`）時，編譯器會自動連續套用 `deref()`：

```text
&Box<String>  ──(Box::deref)──▶  &String  ──(String::deref)──▶  &str
```

這整條轉換完全在**編譯期**決定，執行期**零額外成本**。對比 C++ 要區分 `.` 與 `->`，Rust 統一用 `.` 就能順暢操作。

### 1.2 `Drop`：離開作用域就自動打掃（RAII）

實作 `Drop` Trait 的型別，只要變數離開大括號作用域，編譯器就會自動呼叫它的 `drop(&mut self)`（多個變數在同一作用域會以**建立的相反順序 LIFO** 釋放）：

- **對 `Box<T>`**：釋放 Heap 記憶體。
- **對 `Rc<T>`／`Arc<T>`**：將參考計數減 1，歸零時才真正釋放資料。
- **對 `MutexGuard`／`RefMut`**：自動**解鎖**或**歸還借用**——你永遠不會忘記 `unlock()`！

想提早釋放資源時，**不能**自己呼叫 `x.drop()`（會觸發 `E0040` 避免未來離開作用域時二次釋放 Double Free），而是改呼叫標準函式 **`std::mem::drop(x)`**（已在 prelude，直接寫 `drop(x)` 即可）。它的實作其實超級樸實：`pub fn drop<T>(_x: T) {}`——純粹把 `x` 的所有權 move 進空函式，讓它立刻走出作用域自動清理。

---

### 1.3 智慧指標全家桶分工

#### `Box<T>`：最單純的 Heap 指標（單一所有權）

`Box<T>` 只是把資料放到 Heap，Stack 上留一個指標指向它。它適合三個經典場景：

1. **遞迴資料結構**：像 `enum List { Cons(i32, List), Nil }` 會無限套娃，編譯器無法決定大小；改成 `Box<List>` 後，該欄位固定只佔一個指標大小。
2. **大型資料避免 Stack 複製**：如果一個 `struct` 高達幾 MB，移動它時複製整個結構成本很高；放進 `Box` 後，所有權移交只需要複製一個指標（64 位元系統上為 8 bytes）。
3. **Trait Object（動態分派）**：像 `Vec<Box<dyn Draw>>`，把大小不同的實作型別裝進同一個集合。

#### `Rc<T>` vs `Arc<T>`：多重所有權與參考計數

有時資料確實需要「同時有多個主人」（例如圖形結構中多個節點共用同一個邊，或多個元件同時訂閱同一份設定），這時就交給參考計數指標：

- **`Rc<T>`（Reference Counted）**：僅限**單執行緒**使用，只提供不可變參考 `&T`。
  - 增加擁有者要寫 **`Rc::clone(&x)`**。它**不會深複製**底層資料，只是把計數器加 1（O(1) 操作）。雖然寫 `x.clone()` 效果相同，但 Rust 社群慣例寫 `Rc::clone(&x)`，讓讀程式碼的人一眼看出「這裡沒有昂貴的深複製」。
  - `Rc::strong_count(&x)` 可觀察目前的強參考數量，歸零時才釋放資料。
- **`Weak<T>`（弱參考）**：用 `Rc::downgrade(&x)` 產生，只增加 `weak_count`，**不會阻止資料在 `strong_count` 歸零時被釋放**。讀取時呼叫 `.upgrade()` 會回傳 `Option<Rc<T>>`（可能已經釋放了所以回傳 `None`）。這是打破「A 指 B、B 指 A」**循環參考記憶體洩漏**的標準工具。
  > [!NOTE]
  > Rust 的「記憶體安全」保證的是沒有 UB、懸空指標與 Data Race，**並不保證不會發生記憶體洩漏（Memory Leak）**。雙向 `Rc` 循環就是少數不需要 `unsafe` 也能洩漏記憶體的例子。
- **`Arc<T>`（Atomically Reference Counted）**：`Rc<T>` 的**跨執行緒安全版**，內部改用 CPU 原子操作（Atomic）更新計數器。因為原子操作需要跨核心同步快取，效能成本略高於 `Rc<T>`，所以單執行緒用 `Rc<T>`、跨執行緒才換 `Arc<T>`。

#### `RefCell<T>` vs `Mutex<T>`（與 `RwLock<T>`）：內部可變性

**內部可變性（Interior Mutability）**是指：外觀上看起來是不可變參考 `&T`，但你依然能安全地修改內部的值——本質上是把借用檢查的責任從「編譯期」移到「執行期」或「鎖機制」。

- **`RefCell<T>`（單執行緒）**：
  - 呼叫 `.borrow()` 取得 `Ref<'_, T>`（唯讀）；呼叫 `.borrow_mut()` 取得 `RefMut<'_, T>`（可寫）。
  - 借用規則**完全沒變**（多個讀者或單一寫者），只是改到**執行期檢查**；一旦同時持有兩個 `RefMut`，或 `Ref` 與 `RefMut` 重疊，程式會直接 **`panic!`**（`BorrowMutError`／`BorrowError`）。
  - 提醒：若只需存放 `Copy` 型別（如 `i32`、`bool`）且不需借出參考，標準庫還有更輕量的 `Cell<T>`（透過 `.get()`／`.set()` 讀寫，不會 panic）。
- **`Mutex<T>`（多執行緒互斥鎖）**：
  - 呼叫 `.lock()` 會阻塞直到搶到鎖，並回傳 **`LockResult<MutexGuard<'_, T>>`**。
  - **為什麼是 `Result`？（Poisoned Lock 中毒鎖）**：如果某個執行緒在持有鎖的期間發生 `panic!`，被保護的資料可能停在改到一半的詭異狀態。為了提醒後來的執行緒，Rust 會把鎖標記為 **Poisoned**，之後 `.lock()` 會回傳 `Err(PoisonError)`。寫 `.unwrap()` 代表「如果前人 panic 了，我也跟著 panic」；若確定能自行修復或接受目前狀態，可改用 `.unwrap_or_else(|e| e.into_inner())`。
  - **自動解鎖**：拿到 `MutexGuard` 後，透過 `Deref`／`DerefMut` 讀寫裡面的 `T`（記得宣告 `let mut guard = ...` 才能寫入）；一旦 `guard` 離開作用域，它的 `Drop` 會自動解鎖。
- **`RwLock<T>`（讀寫鎖）**：
  - 允許多個執行緒同時拿讀鎖（`.read()`），或單一執行緒獨佔寫鎖（`.write()`），適合**讀多寫少**的設定檔／快取場景。
  - 提醒：在部分作業系統實作下，連續不斷的讀者可能讓寫者等很久（Writer Starvation），且鎖本身開銷略高於單純的 `Mutex`，請先量測再決定是否替換。

#### 兩大黃金組合

| 組合 | 適用情境 | 怎麼分工 |
| :--- | :--- | :--- |
| **`Rc<RefCell<T>>`** | **單執行緒**、多方共享＋需要修改 | `Rc` 解決「多個擁有者」，`RefCell` 解決「執行期可變借用」 |
| **`Arc<Mutex<T>>`**（或 `Arc<RwLock<T>>`） | **多執行緒**、多方共享＋需要修改 | `Arc` 解決「跨執行緒多個擁有者」，`Mutex` 解決「同一時間只能一人修改」 |

> [!CAUTION]
> **重要邊界：Rust 不防 Deadlock（死鎖）！**
> 假設執行緒 A 先鎖 `m1` 再等 `m2`，執行緒 B 先鎖 `m2` 再等 `m1`，兩個執行緒會永遠互相乾等。Rust 的型別系統只能保證「資料不會同時被兩人亂改」，**不會阻止你把程式鎖死**（包含同一執行緒重複對同一個 `std::sync::Mutex` 呼叫 `.lock()` 也會自己鎖死自己）。解法：所有執行緒**固定依相同順序上鎖**，並**盡量縮小 `MutexGuard` 的存活範圍**（或用完立刻 `drop(guard)`）。

---

### 1.4 智慧指標選型決策樹

```mermaid
flowchart TD
    Start["需要智慧指標或共享資料"] --> MT{"會跨多個執行緒存取嗎？"}
    MT -- "會（多執行緒）" --> Scope{"可改用 thread::scope 只借用區域變數嗎？"}
    Scope -- "可以" --> ScopedRef["thread::scope 借用（免 Arc）"]
    Scope -- "不行（需多重所有權或活更久）" --> MTMut{"需要修改內部資料嗎？"}
    MTMut -- "否（唯讀）" --> ArcOnly["Arc&lt;T&gt;"]
    MTMut -- "是" --> ReadHeavy{"讀遠多於寫嗎？"}
    ReadHeavy -- "否（或一般情境）" --> ArcMutex["Arc&lt;Mutex&lt;T&gt;&gt;"]
    ReadHeavy -- "是" --> ArcRwLock["Arc&lt;RwLock&lt;T&gt;&gt;"]

    MT -- "不會（單執行緒）" --> SingleOwner{"單一擁有者就夠嗎？"}
    SingleOwner -- "是" --> NeedMut{"受限 &amp;self API 需要內部可變嗎？"}
    NeedMut -- "是" --> RefCellOnly["RefCell&lt;T&gt;"]
    NeedMut -- "否（遞迴/大型/dyn Trait）" --> BoxOnly["Box&lt;T&gt;"]
    SingleOwner -- "否（多重所有權）" --> RcMut{"需要修改內部資料嗎？"}
    RcMut -- "否（唯讀）" --> RcOnly["Rc&lt;T&gt;（防循環搭 Weak&lt;T&gt;）"]
    RcMut -- "是" --> RcRefCell["Rc&lt;RefCell&lt;T&gt;&gt;（防循環搭 Weak&lt;T&gt;）"]
```

---

## 二、核心概念白話解說：無懼並行（Fearless Concurrency）

### 2.1 Data Race vs Race Condition vs Deadlock

這三個詞在中文常被混為一談，但 Rust 的保證界線必須分得非常清楚：

| 問題 | 白話定義 | Rust（Safe Rust）能編譯期防住嗎？ |
| :--- | :--- | :---: |
| **Data Race（資料競爭）** | **同時滿足三個條件**：(1) 兩個以上指標同時存取同一資料、(2) 至少一個在寫入、(3) 沒有同步機制協調。在 C/C++ 中屬於未定義行為（UB）。 | **保證防住！**（無法通過編譯） |
| **Race Condition（競態條件／邏輯競態）** | 程式邏輯仰賴「執行緒執行的先後順序」，例如先解鎖檢查餘額大於 0、再重新上鎖扣款，結果被別的執行緒插隊扣成負數。即使每次存取都加了鎖，結果依然可能錯誤。 | **不保證**（屬商業邏輯設計問題） |
| **Deadlock（死鎖）** | 多個執行緒互相等對方釋放鎖，程式永久卡住。 | **不保證**（需靠固定加鎖順序等設計避免） |

---

### 2.2 `Send` 與 `Sync`：Rust 執行緒安全的守門員

Rust 標準庫本身並沒有把多執行緒規則寫死在編譯器裡，而是透過兩個沒有任何方法的「標記 Trait（Marker Traits）」——**`Send`** 與 **`Sync`**——表達型別是否執行緒安全。絕大多數型別會由編譯器**自動推導**（Auto Traits）：

- **`Send`**：這個型別的值，**所有權可以安全地移交（move）給另一個執行緒**。
- **`Sync`**：這個型別的值，**可以安全地被多個執行緒透過不可變參考（`&T`）同時共享**。
  - 等價公式：對於任何型別 `T`，**`T: Sync` ⇔ `&T: Send`**（如果把 `&T` 送到別的執行緒是安全的，就代表多個執行緒可以同時拿著 `&T` 讀它）。

這張表務必看清楚，特別是 `RefCell<T>` 與 `Arc<T>` 的細節：

| 型別 | `Send`？ | `Sync`？ | 白話原因 |
| :--- | :---: | :---: | :--- |
| `i32`、`bool`、`String`、`Vec<T>`（若 `T` 符合） | 是 | 是 | 不含非原子共享內部狀態 |
| `Box<T>` | 若 `T: Send` | 若 `T: Sync` | 單一所有權指標，安全性完全取決於 `T` |
| **`Rc<T>`** | **否** | **否** | 參考計數是**非原子操作**，跨執行緒 clone／drop 會直接競寫計數器 |
| **`RefCell<T>`** | **若 `T: Send`** | **否** | 把整個 `RefCell` 交出去（唯一擁有者移到新執行緒）沒問題，所以是 `Send`；但若同時讓多執行緒拿 `&RefCell<T>`，非原子借用計數會被搶寫，所以**不是 `Sync`**！ |
| **`Arc<T>`** | 若 `T: Send + Sync` | 若 `T: Send + Sync` | 計數本身是原子的；但多個執行緒能同時讀 `&T`（需 `T: Sync`），且任一執行緒都可能變成最後一個 drop `T` 的人（需 `T: Send`） |
| **`Mutex<T>`** | 若 `T: Send` | 若 `T: Send` | 鎖保證同一時間只有一個執行緒接觸 `T`，所以即使 `T` 不是 `Sync`（例如 `Mutex<RefCell<i32>>`），`Mutex<T>` 依然是 `Sync`！ |
| **`RwLock<T>`** | 若 `T: Send` | 若 `T: Send + Sync` | 讀鎖允許多執行緒同時持有 `&T`，所以需要 `T: Sync` |

> [!IMPORTANT]
> 額外小知識：`MutexGuard<'_, T>` 故意實作為 **`!Send`**（不能把鎖住的 guard 移交給別的執行緒去解鎖），因為在 POSIX threads 等底層實作中，從別的執行緒 unlock 屬於未定義行為；另外裸指標 `*const T` 與 `*mut T` 既非 `Send` 也非 `Sync`。

---

### 2.3 兩種並行協作模式：共享狀態 vs 訊息傳遞

Rust 同時支援兩種主流並行思維：

```mermaid
flowchart LR
    subgraph Shared["共享狀態（Shared State）"]
        T1["執行緒 A"] --> AM["Arc&lt;Mutex&lt;T&gt;&gt;"]
        T2["執行緒 B"] --> AM
    end

    subgraph Msg["訊息傳遞（Message Passing）"]
        P1["生產者 1 (tx.clone())"] -- "send(val) 移交所有權" --> CH["mpsc::channel"]
        P2["生產者 2 (tx.clone())"] -- "send(val) 移交所有權" --> CH
        CH -- "recv() / for msg in rx" --> C["單一消費者 (rx)"]
    end
```

#### 模式 A：共享狀態（`thread::spawn` + `Arc<Mutex<T>>` / `thread::scope`）

- **`thread::spawn(move || { ... })`**：建立 OS 原生執行緒。它回傳 `JoinHandle<T>`，呼叫 `.join()` 會等待該執行緒結束並取回 `Result<T, Box<dyn Any + Send>>`。若忘記 `.join()`，主執行緒一結束，還沒跑完的子執行緒會直接被作業系統終止。
- **為什麼常常要寫 `move`？**：子執行緒可能活得比建立它的函式還久，所以閉包預設需要 `'static`——也就是**不能隨便借用區域變數**，必須用 `move` 接管所需資料的所有權。
- **`std::thread::scope`（Rust 1.63+）**：保證在 `scope` 區塊回傳之前，內部 spawn 的所有執行緒一定會自動 join 完畢。因為編譯器能確定執行緒**絕對不會活過區域變數**，所以就能安全地直接借用 Stack 變數，省下 `Arc` 的包裝與開銷！

#### 模式 B：訊息傳遞（`std::sync::mpsc`）

`mpsc` 代表 **Multiple Producer, Single Consumer（多生產者、單消費者）**：

- `let (tx, rx) = mpsc::channel();` 建立非同步無界通道（若需要像 Go `make(chan T, N)` 那樣的有界緩衝通道，請改用 `mpsc::sync_channel(bound)`）。
- 多個執行緒各自持有 `tx.clone()` 負責送出；唯一持有 `rx` 的執行緒負責接收（`rx.recv()` 會阻塞、`rx.try_recv()` 不阻塞）。
- **與 Go channel 的關鍵差異**：
  1. Go channel 是多對多（MPMC），Rust `mpsc` 是多對一（要 MPMC 可考慮社群套件如 `crossbeam-channel`）。
  2. Go 把指標、slice 或 map 丟進 channel 後，原本的 goroutine 依然持有參考，忘記遵守約定就會 Data Race；Rust 的 **`tx.send(val)` 會直接 move 走 `val` 的所有權**，送出後編譯器就不准你再碰它！
- **常見卡死陷阱**：`for received in rx` 會持續等待，直到**所有 `Sender` 都被 drop**。如果你 `clone()` 給子執行緒後，忘了把主執行緒手中原本的 `tx` 給 **`drop(tx)`**，接收迴圈會永遠以為「還有人可能送訊息」而卡死！

---

## 三、可直接執行的完整程式碼範例

本章所有範例皆採 **`edition = "2021"`**、僅使用標準庫 `std`，無須任何外部套件。建議建立暫存專案執行（`thread::scope` 範例需 **Rust 1.63 以上**）：

```bash
# macOS / Linux
cargo new ch07-demo && cd ch07-demo
# 將任一範例貼進 src/main.rs 後執行
cargo run
```

```powershell
# Windows PowerShell（用分號 ; 取代 &&）
cargo new ch07-demo; cd ch07-demo
cargo run
```

若只想直接用 `rustc` 編譯單一檔案：

```bash
rustc --edition 2021 main.rs && ./main      # macOS / Linux
rustc --edition 2021 main.rs; .\main.exe    # Windows PowerShell
```

---

### 範例 1：`Deref` 自動解參考轉型與 `Drop`（RAII 提前釋放）

```rust
use std::ops::Deref;

// 自訂簡易智慧指標，示範 Deref（此範例資料仍在 Stack）
struct MyBox<T>(T);

impl<T> MyBox<T> {
    fn new(x: T) -> MyBox<T> {
        MyBox(x)
    }
}

impl<T> Deref for MyBox<T> {
    type Target = T;

    fn deref(&self) -> &Self::Target {
        &self.0
    }
}

// 示範 Drop Trait（RAII 自動釋放）
struct FileGuard {
    name: String,
}

impl Drop for FileGuard {
    fn drop(&mut self) {
        println!("[Drop] 自動關閉資源：{}", self.name);
    }
}

fn greet(name: &str) {
    println!("嗨，{}！", name);
}

fn main() {
    let boxed_name = MyBox::new(String::from("Rust"));
    // Deref Coercion：&MyBox<String> -> &String -> &str（編譯期自動完成）
    greet(&boxed_name);

    let first = FileGuard {
        name: String::from("config.toml"),
    };
    let second = FileGuard {
        name: String::from("data.db"),
    };

    println!("工作進行中...");
    // 不能寫 first.drop()，請改用 std::mem::drop 提早釋放
    // 若移除 drop(first)，離開 main 時會依 LIFO 順序先釋放 second、再釋放 first
    drop(first);
    println!("first 已提前釋放");

    println!("目前仍持有資源：{}", second.name);
    // 離開 main 作用域時，second 自動觸發 drop
}
```

**預期輸出**：

```text
嗨，Rust！
工作進行中...
[Drop] 自動關閉資源：config.toml
first 已提前釋放
目前仍持有資源：data.db
[Drop] 自動關閉資源：data.db
```

---

### 範例 2：`Box<T>` 遞迴資料結構（`Cons` List）與 Trait Object

```rust
// 使用 Box<List> 打破無限遞迴，編譯期就能決定 List 大小
enum List {
    Cons(i32, Box<List>),
    Nil,
}

impl List {
    fn sum(&self) -> i32 {
        match self {
            List::Cons(value, next) => *value + next.sum(),
            List::Nil => 0,
        }
    }

    fn print_all(&self) {
        match self {
            List::Cons(value, next) => {
                print!("{} -> ", value);
                next.print_all();
            }
            List::Nil => println!("Nil"),
        }
    }
}

// 示範 Box<dyn Trait>：把不同實作型別裝進同一個 Vec
trait Speak {
    fn speak(&self) -> &'static str;
}

struct Dog;
struct Cat;

impl Speak for Dog {
    fn speak(&self) -> &'static str {
        "汪汪"
    }
}

impl Speak for Cat {
    fn speak(&self) -> &'static str {
        "喵喵"
    }
}

fn main() {
    use List::{Cons, Nil};

    let list = Cons(10, Box::new(Cons(20, Box::new(Cons(30, Box::new(Nil))))));
    print!("串列內容：");
    list.print_all();
    println!("總和：{}", list.sum());

    // Vec 要求每個元素編譯期大小一致，Box<dyn Speak> 統一成指標大小（胖指標）
    let animals: Vec<Box<dyn Speak>> = vec![Box::new(Dog), Box::new(Cat)];
    for animal in &animals {
        println!("叫聲：{}", animal.speak());
    }
}
```

**預期輸出**：

```text
串列內容：10 -> 20 -> 30 -> Nil
總和：60
叫聲：汪汪
叫聲：喵喵
```

---

### 範例 3：`Rc<RefCell<T>>` 單執行緒共享可變 ＋ `Weak<T>` 防循環參考

```rust
use std::cell::RefCell;
use std::rc::{Rc, Weak};

#[derive(Debug)]
struct Task {
    title: String,
    done: bool,
}

#[derive(Debug)]
struct Node {
    value: i32,
    // 父節點改用 Weak，避免「父 -> 子（Rc）」與「子 -> 父（Rc）」形成循環參考洩漏
    parent: RefCell<Weak<Node>>,
    children: RefCell<Vec<Rc<Node>>>,
}

fn main() {
    // === 第一部分：Rc<RefCell<T>> 單執行緒共享可變 ===
    let shared_task = Rc::new(RefCell::new(Task {
        title: String::from("完成 Rustlings"),
        done: false,
    }));
    println!("建立後 strong_count = {}", Rc::strong_count(&shared_task));

    // 用 Rc::clone(&x) 增加參考計數（只加計數，不深複製 Task）
    let ui_panel = Rc::clone(&shared_task);
    let notifier = Rc::clone(&shared_task);
    println!("分享給兩個元件後 strong_count = {}", Rc::strong_count(&shared_task));

    // 限制 RefMut 借用的作用域，確保後續 borrow() 不會發生執行期 panic
    {
        let mut task = ui_panel.borrow_mut();
        task.done = true;
    }

    // 另一個擁有者立刻看到更新後的狀態
    let snapshot = notifier.borrow();
    println!(
        "通知器讀取：「{}」done={}（完整 {:?}）",
        snapshot.title, snapshot.done, *snapshot
    );
    drop(snapshot);

    drop(ui_panel);
    println!("釋放 ui_panel 後 strong_count = {}", Rc::strong_count(&shared_task));

    // === 第二部分：Weak<T> 防止循環參考記憶體洩漏 ===
    let leaf = Rc::new(Node {
        value: 3,
        parent: RefCell::new(Weak::new()),
        children: RefCell::new(vec![]),
    });

    println!(
        "leaf 初始 parent = {:?} (strong={}, weak={})",
        leaf.parent.borrow().upgrade(),
        Rc::strong_count(&leaf),
        Rc::weak_count(&leaf)
    );

    {
        let branch = Rc::new(Node {
            value: 5,
            parent: RefCell::new(Weak::new()),
            children: RefCell::new(vec![Rc::clone(&leaf)]),
        });

        // downgrade() 只增加 weak_count，不延長 branch 的壽命
        *leaf.parent.borrow_mut() = Rc::downgrade(&branch);

        println!(
            "建立父子後 branch 子節點數={} (strong={}, weak={}), leaf (strong={}, weak={})",
            branch.children.borrow().len(),
            Rc::strong_count(&branch),
            Rc::weak_count(&branch),
            Rc::strong_count(&leaf),
            Rc::weak_count(&leaf)
        );
        println!(
            "leaf 的父節點值 = {:?}",
            leaf.parent.borrow().upgrade().map(|n| n.value)
        );
    } // branch 離開作用域，strong_count 歸零，Node 資料會立刻 drop；控制區塊則待所有 Weak 也歸零後才回收！

    println!(
        "branch 釋放後 leaf.parent = {:?} (strong={}, weak={})",
        leaf.parent.borrow().upgrade(),
        Rc::strong_count(&leaf),
        Rc::weak_count(&leaf)
    );
}
```

**預期輸出**：

```text
建立後 strong_count = 1
分享給兩個元件後 strong_count = 3
通知器讀取：「完成 Rustlings」done=true（完整 Task { title: "完成 Rustlings", done: true }）
釋放 ui_panel 後 strong_count = 2
leaf 初始 parent = None (strong=1, weak=0)
建立父子後 branch 子節點數=1 (strong=1, weak=1), leaf (strong=2, weak=0)
leaf 的父節點值 = Some(5)
branch 釋放後 leaf.parent = None (strong=1, weak=0)
```

---

### 範例 4（本章檢核點）：4 個執行緒透過 `Arc<Mutex<i32>>` 安全累加計數器

```rust
use std::sync::{Arc, Mutex};
use std::thread;

fn main() {
    // Arc：原子參考計數（跨執行緒多重所有權）
    // Mutex：互斥鎖（把 i32 包在鎖裡，同一時間只允許一個執行緒寫入）
    let counter = Arc::new(Mutex::new(0_i32));
    let mut handles = Vec::with_capacity(4);

    for id in 0..4 {
        // 關鍵！這行必須寫在 thread::spawn(move || ...) 「外面」
        // 每次迴圈複製一份 Arc 指標（原子計數 +1），底層的 Mutex 與 i32 仍是同一份
        let counter = Arc::clone(&counter);

        let handle = thread::spawn(move || {
            for _ in 0..1_000 {
                // lock() 回傳 LockResult<MutexGuard<'_, i32>>
                // 必須加上 mut 才能透過 *num 修改值
                let mut num = counter.lock().unwrap();
                *num += 1;
                // num（MutexGuard）在此行結束時離開作用域並自動解鎖
            }
            println!("執行緒 {} 完成累加", id);
        });

        handles.push(handle);
    }

    // 等待全部 4 個執行緒完成，否則主執行緒提前結束會砍掉子執行緒
    for handle in handles {
        handle.join().unwrap();
    }

    println!("最終總和：{}", *counter.lock().unwrap());
}
```

**預期輸出**（4 個執行緒的完成順序每次執行可能不同，但總和**保證**永遠是 `4000`）：

```text
執行緒 1 完成累加
執行緒 0 完成累加
執行緒 3 完成累加
執行緒 2 完成累加
最終總和：4000
```

> [!TIP]
> **實務小最佳化**：上面範例為了示範「鎖的粒度與自動解鎖」，每次迴圈都鎖／解鎖一次（共 4,000 次）。真正效能敏感的程式碼會先在區域變數 `let mut local = 0;` 算完 1,000 次，最後再 `*counter.lock().unwrap() += local;`（只需搶 4 次鎖）。另外，若擔心前一個執行緒 panic 導致 Poisoned Lock 需要容錯恢復，可將 `.lock().unwrap()` 改為 `.lock().unwrap_or_else(|e| e.into_inner())`。

---

### 範例 5：`std::sync::mpsc` 多生產者單消費者訊息傳遞

```rust
use std::sync::mpsc;
use std::thread;
use std::time::Duration;

fn main() {
    // mpsc = Multiple Producer, Single Consumer（多生產者、單消費者）
    let (tx, rx) = mpsc::channel::<String>();

    // 開 3 個生產者執行緒
    for worker_id in 0..3 {
        // 每個生產者都需要 clone 一份 Sender
        let tx_clone = tx.clone();

        thread::spawn(move || {
            let messages = vec![
                format!("Worker {} - 任務 A 完成", worker_id),
                format!("Worker {} - 任務 B 完成", worker_id),
            ];

            for msg in messages {
                // send() 會移交 msg 所有權；送出後無法在此執行緒再使用 msg
                tx_clone.send(msg).unwrap();
                thread::sleep(Duration::from_millis(20));
            }
            // tx_clone 隨執行緒結束自動 drop
        });
    }

    // 關鍵！主執行緒手上仍持有最原本的 tx
    // 若忘了手動 drop(tx)，下面的 for 迴圈會永遠阻塞等待不存在的新訊息！
    drop(tx);

    // 當 3 個 tx_clone 與原本的 tx 全部 drop 後，迴圈自然結束
    let mut count = 0;
    for received in rx {
        println!("主執行緒收到：{}", received);
        count += 1;
    }

    println!("所有生產者已關閉，共收到 {} 則訊息。", count);
}
```

**預期輸出**（6 則訊息的抵達順序每次執行可能不同，總數必為 6）：

```text
主執行緒收到：Worker 0 - 任務 A 完成
主執行緒收到：Worker 2 - 任務 A 完成
主執行緒收到：Worker 1 - 任務 A 完成
主執行緒收到：Worker 0 - 任務 B 完成
主執行緒收到：Worker 1 - 任務 B 完成
主執行緒收到：Worker 2 - 任務 B 完成
所有生產者已關閉，共收到 6 則訊息。
```

> [!NOTE]
> 在本範例裡，生產者執行緒在最後一次 `send()` 後就立刻結束並釋放 `tx_clone`，因此 `for received in rx` 結束時所有工作都已送達。若實務上生產者在送完訊息後還有後續清理工作，仍建議收集 `JoinHandle` 並一一 `.join()`。

---

### 範例 6：`std::thread::scope` 借用外部區域變數（Rust 1.63+，免 `Arc`！）

```rust
use std::thread;

fn main() {
    let numbers = vec![10_i32, 20, 30, 40, 50, 60];
    let (left, right) = numbers.split_at(3);

    // 兩個獨立的結果變數，各自只被一個執行緒可變借用
    let mut left_sum = 0_i32;
    let mut right_sum = 0_i32;

    // thread::scope 保證在回傳前，內部所有執行緒都會完成 join
    // 因此閉包不需 'static，可直接借用區域變數，省去 Arc 的包裝與開銷！
    thread::scope(|s| {
        s.spawn(|| {
            left_sum = left.iter().sum();
            println!("左半邊 {:?} 計算完成", left);
        });

        s.spawn(|| {
            right_sum = right.iter().sum();
            println!("右半邊 {:?} 計算完成", right);
        });

        // 也可同時再借用整個 numbers 做唯讀存取（多個不可變參考完全合法）
        s.spawn(|| {
            println!("整組資料長度：{}", numbers.len());
        });
    }); // 離開 scope 時保證所有子執行緒已結束，借用安全歸還

    println!(
        "左和 = {}, 右和 = {}, 總和 = {}",
        left_sum,
        right_sum,
        left_sum + right_sum
    );
}
```

**預期輸出**（前三行順序每次執行可能不同，最後一行固定）：

```text
整組資料長度：6
左半邊 [10, 20, 30] 計算完成
右半邊 [40, 50, 60] 計算完成
左和 = 60, 右和 = 150, 總和 = 210
```

---

## 四、常見編譯錯誤與解法

### 錯誤 1：`E0072` — 遞迴型別沒有使用 `Box`（編譯期大小無限）

**錯誤寫法**：

```rust
enum List {
    Cons(i32, List),
    Nil,
}
```

**編譯器訊息（近似）**：

```text
error[E0072]: recursive type `List` has infinite size
 --> src/main.rs:1:1
  |
1 | enum List {
  | ^^^^^^^^^
2 |     Cons(i32, List),
  |               ---- recursive without indirection
  |
help: insert some indirection (e.g., a `Box`, `Rc`, or `&`) to break the cycle
  |
2 |     Cons(i32, Box<List>),
  |               ++++    +
```

**白話翻譯**：Rust 必須在編譯期算出每個型別要佔幾個 bytes，但 `List` 裡面直接塞了另一個完整的 `List`，大小會無限膨脹。

**正確寫法**：用 `Box<List>` 把下一層放到 Heap，讓 `Cons` 內固定只存一個指標。

```rust
enum List {
    Cons(i32, Box<List>),
    Nil,
}
```

---

### 錯誤 2：`E0277`（缺少 `Send`）— 把 `Rc<T>` 移交到另一個執行緒

**錯誤寫法**：

```rust
use std::rc::Rc;
use std::thread;

fn main() {
    let data = Rc::new(42);
    let data_clone = Rc::clone(&data);
    thread::spawn(move || {
        println!("{}", data_clone);
    })
    .join()
    .unwrap();
}
```

**編譯器訊息（近似）**：

```text
error[E0277]: `Rc<i32>` cannot be sent between threads safely
  --> src/main.rs:7:19
   |
7  |     thread::spawn(move || {
   |     ------------- ^------
   |     |             |
   |     |             `Rc<i32>` cannot be sent between threads safely
   |     required by a bound introduced by this call
   |
   = help: within `{closure@src/main.rs:7:19}`, the trait `Send` is not implemented for `Rc<i32>`
```

**白話翻譯**：`Rc<T>` 的參考計數器沒有做原子同步，如果兩個執行緒同時複製或釋放它，計數器會壞掉，所以編譯器直接拒絕你把它送去別的執行緒。

**正確寫法**：改用原子版本的 `Arc<T>`。

```rust
use std::sync::Arc;
use std::thread;

fn main() {
    let data = Arc::new(42);
    let data_clone = Arc::clone(&data);
    thread::spawn(move || {
        println!("{}", data_clone);
    })
    .join()
    .unwrap();
}
```

---

### 錯誤 3：`E0277`（缺少 `Sync`）— 把 `Arc<RefCell<T>>` 跨執行緒共享

**錯誤寫法**：

```rust
use std::cell::RefCell;
use std::sync::Arc;
use std::thread;

fn main() {
    let count = Arc::new(RefCell::new(0));
    let count_clone = Arc::clone(&count);
    thread::spawn(move || {
        *count_clone.borrow_mut() += 1;
    })
    .join()
    .unwrap();
}
```

**編譯器訊息（近似）**：

```text
error[E0277]: `RefCell<i32>` cannot be shared between threads safely
  --> src/main.rs:8:19
   |
8  |     thread::spawn(move || {
   |     ------------- ^------
   |     |             |
   |     |             `RefCell<i32>` cannot be shared between threads safely
   |     required by a bound introduced by this call
   |
   = help: the trait `Sync` is not implemented for `RefCell<i32>`
   = note: required for `Arc<RefCell<i32>>` to implement `Send`
```

**白話翻譯**：`RefCell<i32>` 本身其實是 **`Send`**（單獨移交一整個 `RefCell` 給新執行緒是會通過編譯的！），但它**不是 `Sync`**，因為它的執行期借用計數不是原子操作。一旦包進 `Arc`，就代表兩個執行緒可能同時呼叫 `borrow_mut()`，所以被編譯器擋下。

**正確寫法**：把 `RefCell` 換成 `Mutex`（`Arc<Mutex<T>>`）。

```rust
use std::sync::{Arc, Mutex};
use std::thread;

fn main() {
    let count = Arc::new(Mutex::new(0));
    let count_clone = Arc::clone(&count);
    thread::spawn(move || {
        *count_clone.lock().unwrap() += 1;
    })
    .join()
    .unwrap();
    println!("結果：{}", *count.lock().unwrap());
}
```

---

### 錯誤 4：`E0373` — `thread::spawn` 閉包忘記加 `move`

**錯誤寫法**：

```rust
use std::thread;

fn main() {
    let v = vec![1, 2, 3];
    let handle = thread::spawn(|| {
        println!("向量：{:?}", v);
    });
    handle.join().unwrap();
}
```

**編譯器訊息（近似）**：

```text
error[E0373]: closure may outlive the current function, but it borrows `v`, which is owned by the current function
 --> src/main.rs:5:32
  |
5 |     let handle = thread::spawn(|| {
  |                                ^^ may outlive borrowed value `v`
6 |         println!("向量：{:?}", v);
  |                                - `v` is borrowed here
  |
help: to force the closure to take ownership of `v` (and any other referenced variables), use the `move` keyword
  |
5 |     let handle = thread::spawn(move || {
  |                                ++++
```

**白話翻譯**：`thread::spawn` 不知道子執行緒什麼時候會結束；萬一 `main` 先退出、`v` 被釋放了，子執行緒還在印 `v` 就會變成懸空參考。

**正確寫法**：加上 `move` 把 `v` 移進子執行緒；或者若希望保留 `v` 在原本作用域只借用出去，改用 `std::thread::scope`。

```rust
use std::thread;

fn main() {
    let v = vec![1, 2, 3];
    let handle = thread::spawn(move || {
        println!("向量：{:?}", v);
    });
    handle.join().unwrap();
}
```

---

### 錯誤 5：`E0382` — 在迴圈中重複 move 同一個 `Arc<Mutex<T>>` 或 `tx`

**錯誤寫法**：

```rust
use std::sync::{Arc, Mutex};
use std::thread;

fn main() {
    let counter = Arc::new(Mutex::new(0));
    for _ in 0..4 {
        thread::spawn(move || {
            *counter.lock().unwrap() += 1;
        });
    }
}
```

**編譯器訊息（近似）**：

```text
error[E0382]: the type `Arc` does not implement `Copy`
 --> src/main.rs:7:23
  |
5 |     let counter = Arc::new(Mutex::new(0));
  |         ------- move occurs because `counter` has type `Arc<Mutex<i32>>`, which does not implement the `Copy` trait
6 |     for _ in 0..4 {
7 |         thread::spawn(move || {
  |                       ^^^^^^^ value moved into closure here, in previous iteration of loop
8 |             *counter.lock().unwrap() += 1;
  |              ------- use occurs due to use in closure
```

> 註：錯誤標題依 `rustc` 版本略有差異（舊版 `rustc` 會顯示 ``use of moved value: `counter` ``，新版 `rustc` 1.101+ 會顯示 ``the type `Arc` does not implement `Copy` ``）。

**白話翻譯**：第一圈迴圈就把唯一的 `counter` 變數 move 進第一個執行緒了，第二圈根本沒有東西可以再 move。（同樣的錯誤也常發生在 `mpsc` 迴圈直接用 `tx` 而忘了先 `tx.clone()`！）

**正確寫法**：在 `thread::spawn(move || ...)` **外面**先呼叫 `Arc::clone(&counter)`（`mpsc` 則是 `let tx_clone = tx.clone();`）。

```rust
use std::sync::{Arc, Mutex};
use std::thread;

fn main() {
    let counter = Arc::new(Mutex::new(0));
    let mut handles = vec![];
    for _ in 0..4 {
        let counter = Arc::clone(&counter);
        handles.push(thread::spawn(move || {
            *counter.lock().unwrap() += 1;
        }));
    }
    for h in handles {
        h.join().unwrap();
    }
    println!("總和：{}", *counter.lock().unwrap());
}
```

---

### 錯誤 6：`E0596` — 直接修改 `Rc<T>` 內部資料，或 `MutexGuard` 忘記加 `mut`

**錯誤寫法 A（修改 `Rc<String>`）**：

```rust
use std::rc::Rc;

fn main() {
    let mut msg = Rc::new(String::from("Hello"));
    msg.push_str(" Rust");
}
```

**編譯器訊息（近似）**：

```text
error[E0596]: cannot borrow data in an `Rc` as mutable
 --> src/main.rs:5:5
  |
5 |     msg.push_str(" Rust");
  |     ^^^ cannot borrow as mutable
  |
  = help: trait `DerefMut` is required to modify through a dereference, but it is not implemented for `Rc<String>`
```

就算把變數寫成 `let mut msg` 也沒用，因為 `Rc<T>` 刻意不實作 `DerefMut`（如果允許直接改，其他共同擁有者就會意外看到不一致的變異）。

**錯誤寫法 B（`MutexGuard` 忘記宣告 `mut`）**：

```rust
use std::sync::Mutex;

fn main() {
    let m = Mutex::new(0);
    let num = m.lock().unwrap();
    *num += 1;
}
```

**編譯器訊息（近似）**：

```text
error[E0596]: cannot borrow `num` as mutable, as it is not declared as mutable
 --> src/main.rs:6:5
  |
6 |     *num += 1;
  |     ^^^^ cannot borrow as mutable
  |
help: consider changing this to be mutable
  |
5 |     let mut num = m.lock().unwrap();
  |         +++
```

**正確寫法**：情境 A 改用 `Rc<RefCell<String>>`；情境 B 幫 `num` 補上 `mut`。

```rust
use std::cell::RefCell;
use std::rc::Rc;
use std::sync::Mutex;

fn main() {
    // 情境 A
    let msg = Rc::new(RefCell::new(String::from("Hello")));
    msg.borrow_mut().push_str(" Rust");
    println!("{}", msg.borrow());

    // 情境 B
    let m = Mutex::new(0);
    let mut num = m.lock().unwrap();
    *num += 1;
    println!("{}", *num);
}
```

---

> [!WARNING]
> **別忘了兩個「編譯會過、執行會炸／卡死」的陷阱！**
> 1. **`RefCell` 執行期 panic**：如果在同一個作用域內寫了 `let a = cell.borrow(); let mut b = cell.borrow_mut();`，編譯器不會報錯，但執行時會 panic（`already borrowed: BorrowMutError`）。記得用 `{ ... }` 或 `drop(a)` 縮短借用生命週期。
> 2. **`Mutex` 死鎖（Deadlock）**（切勿直接執行，會永遠卡住）：
>    - 執行緒 1 鎖 `m1` → 等 `m2`；執行緒 2 鎖 `m2` → 等 `m1`。
>    - 解法：全專案約定統一的加鎖順序（永遠先 `m1` 再 `m2`），且不要帶著鎖去呼叫未知外部回呼函式。

---

## 五、Rustlings 與 Exercism 對應練習提示

### Rustlings 必做題組

本章對應以下兩個題組（不同版本的 Rustlings 題號細節可能略有增減，可依題目名稱對應）：

1. **`smart_pointers`**：
   - `box1`：在遞迴型別的欄位補上 `Box<List>`，並在函式中用 `Box::new(...)` 建立串列，破解 `E0072`。
   - `rc1`：多個行星共同持有同一個太陽，用 `Rc::clone(&sun)` 取代 move，並觀察 `strong_count` 在每個區塊進出時的變化。
   - `arc1`：把一份唯讀數字陣列同時分享給 8 個執行緒計算分組總和——提示：外面包 `Arc::new(numbers)`，迴圈內 `let child_numbers = Arc::clone(&shared_numbers);` 再 `move` 進 `thread::spawn`。
   - `cow1`：認識 `Cow<'a, B>`（Clone-on-Write）智慧指標，只在真的需要修改時才配置新記憶體進行複製，適合讀多改少且想省配置成本的場景。
2. **`threads`**：
   - `threads1`：收集 `thread::spawn` 回傳的 `JoinHandle`，並逐一呼叫 `.join().unwrap()` 取得每個執行緒的計算結果。
   - `threads2`：多執行緒同時更新共享狀態，題目給了 `Arc<JobStatus>`，必須再補上 `Mutex` 包住（`Arc<Mutex<JobStatus>>`），並在更新時呼叫 `.lock().unwrap()`。
   - `threads3`：透過 `mpsc` 讓兩個執行緒各自送出前半段與後半段數字；關鍵提示是在送入執行緒前先 `let tx1 = tx.clone();`，避免同一個 `tx` 被重複 move。

### Exercism 延伸練習

完成 Rustlings 後，推薦前往 [Exercism — Rust Track](https://exercism.org/tracks/rust) 挑戰需要智慧指標與多執行緒的進階題目（如平行計算字元頻率統計、樹狀／鏈結串列等資料結構實作），並參考社群高評分解來比較「手寫 `thread::spawn` + `Arc`」與「`std::thread::scope`／工作切分」的寫法差異。

---

## 六、章末自我檢核題

試著先不看解答，用自己的話回答下列 8 題（第 8 題為動手實作題）：

1. **`Rc::clone(&x)` 和 `String::clone(&s)` 的成本差在哪？為什麼 Rust 社群偏好寫 `Rc::clone(&x)` 而不是 `x.clone()`？**
   **參考解答與解析**

- `String::clone` 會重新配置一塊 Heap 記憶體並逐位元組複製整個字串（時間與空間都是 O(n)）。
   - `Rc::clone(&x)` 只會把控制區塊中的參考計數器加 1，完全不複製底層資料（O(1)）。
   - 雖然 `x.clone()` 在語意與效能上和 `Rc::clone(&x)` 完全一樣，但寫成 `Rc::clone(&x)` 是一個明確的視覺訊號，讓審查程式碼的人不必追型別就能安心知道「這裡沒有隱藏的深複製」。

2. **請用 `Send` 與 `Sync` 解釋：為什麼「單獨把一個 `RefCell<i32>` 移進 `thread::spawn`」能通過編譯，但「把 `Arc<RefCell<i32>>` 移進 `thread::spawn`」卻會報 `E0277`？**
   **參考解答與解析**

- `RefCell<T>` 在 `T: Send` 時實作 **`Send`**，因為把整個 `RefCell` 的唯一所有權移交給另一個執行緒後，只有那一個執行緒能呼叫 `borrow()`／`borrow_mut()`，沒有任何併發存取。
   - 但 `RefCell<T>` **不是 `Sync`**，因為它內部的借用計數器沒有原子保護；若允許多個執行緒同時持有 `&RefCell<T>`，就會競寫計數器導致 Data Race。
   - `Arc<T>` 必須在 **`T: Send + Sync`** 時才會實作 `Send`，所以 `Arc<RefCell<i32>>` 不滿足 `Send`，編譯器報 `E0277` 拒絕編譯。

3. **Data Race、Race Condition 與 Deadlock 有什麼不同？Rust 的 Safe 程式碼保證消除哪一個？**
   **參考解答與解析**

- **Data Race**：兩個以上指標同時存取同一資料、至少一個是寫入、且缺乏同步機制（導致記憶體狀態損毀／UB）。Safe Rust 在**編譯期保證完全消除**。
   - **Race Condition（競態邏輯）**：即使所有存取都有加鎖，但執行順序不確定導致商業邏輯結果錯誤（例如先查後扣沒包進同一個鎖內）。Rust **不保證**防住。
   - **Deadlock（死鎖）**：執行緒互相等待彼此釋放資源而永久停滯。Rust **不保證**防住，需靠一致的加鎖順序與縮小鎖範圍等設計避免。

4. **在 `Box<T>`、`Rc<T>`、`Weak<T>`、`Arc<T>`、`Rc<RefCell<T>>`、`Arc<Mutex<T>>`、`Arc<RwLock<T>>` 中，你會分別用哪一個來解決下列情境？**
   - (a) 單執行緒的樹狀結構，父節點需要擁有多個子節點，子節點也需要反查父節點
   - (b) 多執行緒共享一份啟動時載入完成、之後永遠不會改的設定檔
   - (c) 多執行緒共享一份偶爾更新、但每秒會被讀取數萬次的路由快取
   - (d) 在編譯期定義一個二元樹 `enum Tree`
   **參考解答與解析**

- (a) 父 → 子用 `Rc<RefCell<Node>>`（或唯讀時用 `Rc<Node>`），**子 → 父改用 `Weak<Node>`**（包在 `RefCell` 中），避免循環參考造成記憶體洩漏。
   - (b) `Arc<Config>`（若工作全在同一個函式範圍內，甚至可直接用 `std::thread::scope` 借用 `&Config` 免 `Arc`）。
   - (c) `Arc<RwLock<Cache>>`（讀多寫少可讓多個讀者並行讀取；若實際量測發現鎖競爭很低或寫者有飢餓風險，也可改用 `Arc<Mutex<Cache>>`）。
   - (d) `Box<Tree>`（例如 `Node(i32, Box<Tree>, Box<Tree>)`），單一所有權遞迴結構最輕量的選擇。

5. **寫 `mpsc` 多生產者單消費者程式時，若忘記呼叫 `drop(tx)`，程式會發生什麼事？為什麼？**
   **參考解答與解析**

- 主執行緒會**永遠卡死**在 `for received in rx`（或後續的 `rx.recv()`）。
   - 因為 `mpsc` 通道只在**所有 `Sender` 都被 drop** 時才會關閉。你雖然把 `tx.clone()` 交給了各子執行緒且它們都結束釋放了，但主執行緒自己還抓著最原本那份 `tx`，所以 `rx` 以為「未來可能還會有人送訊息進來」，只好永久阻塞等待。

6. **為什麼 `Mutex::lock()` 回傳的是 `LockResult<MutexGuard<'_, T>>` 而不是直接回傳 `MutexGuard<'_, T>`？**
   **參考解答與解析**

- 因為可能發生 **Poisoned Lock（中毒鎖）**。如果有某個執行緒在持有鎖、修改資料到一半時發生 `panic!`，資料可能停在被破壞的中間狀態。
   - 回傳 `Result` 強迫後續搶到鎖的執行緒明確表態：要用 `.unwrap()` 跟著中止，還是用 `.unwrap_or_else(|e| e.into_inner())` 接手並自行修復資料狀態。

7. **既然 `Arc<Mutex<T>>` 已經很萬用，什麼時候應該優先改用 `std::thread::scope`（Rust 1.63+）？**
   **參考解答與解析**

- 當所有子執行緒的任務都在**同一個函式作用域內**完成（例如平行切分陣列做加總、批次處理同一份區域資料），且不需要把執行緒丟到背景脫離當前函式存活時。
   - `thread::scope` 保證回傳前會 join 所有子執行緒，因此能直接借用區域變數（`&data` 或互不重疊的 `&mut`），免去 `Arc` 的堆積配置、原子參考計數成本與 `'static` 限制。

8. **實作挑戰：改寫本章範例 4，開 8 個執行緒透過 `Arc<Mutex<i32>>` 對計數器各加 10,000 次（目標總和 `80,000`），但「每個執行緒只能呼叫一次 `counter.lock()`」，而且要自行寫出正確的 `Arc::clone` 位置與 `join()` 流程。**
   **參考解答與解析**

```rust
   use std::sync::{Arc, Mutex};
   use std::thread;

   fn main() {
       let counter = Arc::new(Mutex::new(0_i32));
       let mut handles = Vec::with_capacity(8);

       for _ in 0..8 {
           let counter = Arc::clone(&counter);
           let handle = thread::spawn(move || {
               // 先在執行緒區域變數完成累加，大幅減少鎖競爭
               let mut local_sum = 0_i32;
               for _ in 0..10_000 {
                   local_sum += 1;
               }
               // 每個執行緒只在最後鎖一次並寫回總和
               let mut total = counter.lock().unwrap();
               *total += local_sum;
           });
           handles.push(handle);
       }

       for handle in handles {
           handle.join().unwrap();
       }

       println!("最終總和：{}", *counter.lock().unwrap());
   }
   ```

   **解析重點**：8 個執行緒總共只搶 8 次鎖而非 80,000 次，最終總和必為 `80000`。別忘了 `let counter = Arc::clone(&counter);` 寫在 `thread::spawn(move || ...)` 外面，以及 `total` 需要 `mut`。

---

## 七、免費資源與延伸閱讀

- [The Rust Programming Language（The Book）](https://doc.rust-lang.org/book/) — **第 15 章（Smart Pointers）**深入拆解 `Box`、`Deref`、`Drop`、`Rc`、`RefCell` 與第 15.6 節的循環參考／`Weak`；**第 16 章（Fearless Concurrency）**涵蓋執行緒、`mpsc`、`Mutex`/`Arc` 以及第 16.4 節的 `Send` 與 `Sync`。
- [Comprehensive Rust 繁中版](https://google.github.io/comprehensive-rust/zh-TW/) — **Concurrency 單元**：用精簡投影片快速複習執行緒、Channels、Shared State 與 `Send`/`Sync` 實戰心法。

---

上一章：[第 06 章：常用集合、閉包與迭代器](#/languages/rust/ch06-collections-iterators)｜目錄：[Rust.md](#/languages/rust/overview)｜下一章：[第 08 章：非同步程式設計、測試與專案實戰](#/languages/rust/ch08-async-testing-projects)
