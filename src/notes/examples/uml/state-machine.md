# 狀態機圖（State Machine Diagram）：範本的生命週期

> 狀態機圖只關心**一個物件**：它可能處在哪些狀態、什麼事件會讓它換狀態、換的時候要做什麼。訂單、請假單、範本這類「有生命週期」的資料最適合用它說明，畫清楚之後，哪些操作在哪個狀態下不合法也就一目了然。

| 項目 | 內容 |
|---|---|
| 分類 | 行為圖 |
| 常見對應文件 | [SA](#/examples/spec/sa)、[SDD](#/examples/spec/sdd) |
| 本例物件 | 範本（`SG_TEMPLATE` 一筆資料） |
| 引用編號 | BR-23 樂觀鎖、BR-24 軟刪除、BR-25 公開／私人切換 |

## 符號

### 基本元素

| 元素 | 畫法 | 說明 |
|---|---|---|
| 初始狀態 | 實心圓 `●` | 物件被建立的起點 |
| 結束狀態 | 圓中有實心圓 `◉` | 物件生命結束（例如被實體刪除） |
| 狀態 | 圓角方框 | 物件**持續一段時間**的情況，用形容詞或過去分詞命名 |
| 轉移（Transition） | 實線箭頭 `──▶` | 從一個狀態換到另一個狀態 |
| 自我轉移 | 從自己出發、繞回自己 | 事件發生、執行動作，但狀態不變 |
| 選擇（Choice） | 菱形 `◇` | 依條件決定進入哪個狀態 |
| 複合狀態 | 大方框包住子狀態 | 子狀態共用的轉移只要從外框畫一次 |

### 轉移的標示

轉移上的文字格式是 **`事件 [守衛條件] / 動作`**，三段都可省略：

| 部分 | 意義 | 本例 |
|---|---|---|
| 事件（Trigger） | 觸發轉移的事 | `刪除`、`after(30 天)` |
| 守衛條件（Guard） | 事件發生時還要成立的條件，不成立就不轉移 | `[版本相符]`、`[是擁有者]` |
| 動作（Effect） | 轉移時執行的動作，瞬間完成 | `/ VERSION_NO + 1` |

> `after(時間)` 是時間事件，`when(條件)` 是條件變成真時觸發的變化事件。排程、逾時通常用 `after` 表示。

## 範例

### 範本狀態機

![狀態機圖：範本的生命週期](uml/state-template.svg)

### 怎麼讀這張圖

| 圖上 | 說明 | 規則 |
|---|---|---|
| 初始 → 選擇 `◇` | 新增時依 `visibility` 進入私人或公開 | API `POST /templates` |
| 私人 ⇄ 公開 | 擁有者可隨時切換；切換為私人時，他人的收藏隱藏但不刪除 | BR-25 |
| 私人、公開的自我轉移 | 修改內容不改變狀態；版本不符時守衛條件不成立，回 `412`、不轉移 | BR-23 |
| 「有效」複合狀態 | 私人與公開都能刪除，只從外框畫**一條**刪除轉移，不必各畫一條 | |
| 已刪除的自我轉移 | 對已刪除的範本再刪一次仍回 `204`，狀態不變 | API `DELETE /templates/{id}` |
| `after(30 天)` | 每日排程清除刪除超過 30 天的範本，生命結束 | BR-24 |

> 圖上**沒有**「已刪除 → 有效」的轉移，代表系統不提供復原。這也是規格：日後要加「從垃圾桶復原」，就是在這張圖上多一條箭頭，並一起檢查 BR-20 同名規則會不會衝突。

### 狀態轉換表

狀態機圖適合看全貌，轉換表適合逐格檢查「有沒有漏掉的組合」。每一格是「在這個狀態收到這個事件會怎樣」：

| 狀態 ＼ 事件 | 修改 | 改為公開 | 改為私人 | 刪除 | 30 天到期 |
|---|---|---|---|---|---|
| **私人** | 私人（版本 +1） | 公開 | ─（不變） | 已刪除 | ─ |
| **公開** | 公開（版本 +1） | ─（不變） | 私人 | 已刪除 | ─ |
| **已刪除** | ✗ 404 | ✗ 404 | ✗ 404 | 已刪除（204） | 結束 |

> `✗` 是「不合法的事件」，要決定系統怎麼回應。這張表直接變成測試案例：每一格至少一個 TC，見[測試計畫與案例](#/examples/spec/test-plan)。

### 對應實作

資料表沒有一個 `STATUS` 欄位，狀態由兩個欄位**推導**：

| 狀態 | `VISIBILITY` | `DELETED_AT` |
|---|---|---|
| 私人 | `PRIVATE` | `NULL` |
| 公開 | `PUBLIC` | `NULL` |
| 已刪除 | 任一 | 有值 |

```java
public enum TemplateState { PRIVATE, PUBLIC, DELETED }

public TemplateState state() {
    if (deletedAt != null) return TemplateState.DELETED;
    return visibility == Visibility.PUBLIC ? TemplateState.PUBLIC : TemplateState.PRIVATE;
}

public void changeVisibility(Visibility target) {
    if (state() == TemplateState.DELETED) {
        throw new TemplateNotFoundException(id);   // 對應轉換表的 ✗ 404
    }
    this.visibility = target;
}
```

> 把「哪個狀態能接受哪個事件」集中在領域物件，Controller 與 Service 就不必到處寫 `if (deletedAt != null)`。

### PlantUML

```text
@startuml
[*] --> Choice : 儲存 / VERSION_NO = 1
state Choice <<choice>>

state 有效 {
  state "私人\nPRIVATE" as Private
  state "公開\nPUBLIC" as Public
  Choice --> Private : [PRIVATE]
  Choice --> Public  : [PUBLIC]
  Private --> Public  : 改為公開
  Public  --> Private : 改為私人
  Private --> Private : 修改 [版本相符] / VERSION_NO + 1
  Public  --> Public  : 修改 [版本相符] / VERSION_NO + 1
}

state "已刪除\nDELETED" as Deleted
有效 --> Deleted : 刪除 [是擁有者] / DELETED_AT = now
Deleted --> Deleted : 刪除 / 無動作
Deleted --> [*] : after(30 天) / 排程實體刪除
@enduml
```

## 撰寫要點

### 狀態和活動的差別

| | 狀態 | 活動（動作） |
|---|---|---|
| 時間 | 持續一段時間，等待事件 | 做完就結束 |
| 命名 | 形容詞、過去分詞：「公開」、「已刪除」 | 動詞：「刪除範本」 |
| 畫在 | 狀態機圖 | [活動圖](#/examples/uml/activity) |

> 檢驗方式：問「物件可以**停**在這裡嗎？」可以的話它是狀態；如果只是經過，它是動作，應該寫在轉移的 `/ 動作` 上。

### 常見錯誤

- **把畫面當狀態**：「編輯畫面」、「確認對話框」是 UI 流程，不是範本的狀態。狀態機圖描述的是**資料**的生命週期。
- **把每個欄位值當狀態**：名稱、說明變了不算換狀態。只有會改變「哪些操作合法」的差異，才值得獨立成一個狀態。
- **漏畫不合法的事件**：圖上只畫合法轉移，不合法的組合（如對已刪除範本改公開）要在轉換表或文字補上系統的回應。
- **守衛條件不互斥**：同一個事件從同一狀態出發的多條轉移，守衛條件必須互斥，否則系統不知道該走哪條。
