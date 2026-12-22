# Oracle 19c 全文檢索（Oracle Text）

> 適用：Oracle Database 19c（Standard Edition 2 / Enterprise Edition 皆免費內建，不需額外授權）。
> 這篇以「專案真的要落地」為出發點，用白話講清楚 Oracle Text 怎麼運作、中文怎麼斷詞、SQL 怎麼寫，以及最容易踩到的坑。

## 觀念與選型

### 白話理解：像書本最後的索引頁

在 SQL 裡做關鍵字搜尋，最直覺的寫法是 `WHERE content LIKE '%報帳%'`。但只要 `%` 放在前面，一般 B-tree 索引就派不上用場，資料庫只好**一筆一筆翻完整張表**（就像要找「報帳」兩個字，從第 1 頁翻到最後一頁）。資料一多、文章一長，查詢就會越來越慢。

**Oracle Text** 的做法，是在背景幫你建一份像書本最後的「**關鍵字索引頁**」（倒排索引，Inverted Index）：

1. **切詞（Tokenize）**：把每篇文章拆成一個一個詞（token）。
2. **建對照表**：記錄「這個詞出現在哪幾筆資料、第幾個位置」。
3. **查索引**：查詢時直接查這個詞對應的資料清單，不用再掃整張表，還能算出「誰比較符合」（相關度分數 `SCORE`）。

但這份「索引頁」有兩個跟一般索引非常不一樣的地方，**一開始一定要知道**：

- **預設不會馬上同步**：你 `INSERT` 或 `UPDATE` 資料後，新資料只會先寫進一張「待處理清單」（DML Queue），要等**同步（Sync）**動作跑過，才會真正寫進關鍵字索引裡，這時才搜得到。
- **中文需要另外設定斷詞方式**：預設切詞器是給英文設計的（靠空白和標點切詞），中文整句沒有空白，不改設定就會搜得很奇怪。

### 四種索引類型怎麼選

Oracle Text 主要有四種索引，專案裡 90% 的情況會用 **`CONTEXT`**。

| 索引類型 | 適合情境 | 搭配語法 | 寫入會自動同步嗎？ | 備註 |
| --- | --- | --- | --- | --- |
| **`CONTEXT`** | 中大型文字、文章、公告、多欄位合併搜尋、PDF / Word 附件 | `CONTAINS()` | 預設不會（可設 `SYNC (ON COMMIT)` 或 `SYNC (EVERY ...)`） | **最常用，新專案首選** |
| **`CTXCAT`** | 短文字欄位（商品名稱、標籤），常混搭價格、分類等條件 | `CATSEARCH()` | 會（寫入當下即時更新） | 19c 仍完整支援；但新版（26ai 起）官方已棄用，改推 `CONTEXT` + 自動 `SYNC` |
| **`CTXRULE`** | 文件分類 / 路由（反過來拿「規則表」去比對一篇文章該歸哪類） | `MATCHES()` | 視設定而定 | 用在自動貼標籤、通知派送等少見場景 |
| **JSON Search Index** | 對 JSON 欄位做全文關鍵字與路徑搜尋（底層也是 Oracle Text） | `JSON_TEXTCONTAINS()` | 預設會（`SYNC (ON COMMIT)`，可改 `MANUAL` / `EVERY`） | 適合資料結構不固定的 JSON 欄位 |

**一句話建議**：只要是新專案，除非你在做文件分類規則引擎（`CTXRULE`）或純 JSON 搜尋，否則一律從 **`CONTEXT`** 開始評估。

### 什麼時候用 Oracle Text / LIKE / Elasticsearch

不是只要有搜尋框就一定要裝 Elasticsearch，也不是什麼都塞進 Oracle Text。

| 方案 | 適合情境 | 優點 | 缺點 / 限制 |
| --- | --- | --- | --- |
| **`LIKE '%關鍵字%'`** | 資料量小、查詢頻率低、或是「一定要求任意子字串精準比對」的後台小功能 | 零設定、不用維護索引、寫完當下就搜得到 | 大表效能差、沒辦法依相關度排序、多關鍵字很難寫 |
| **Oracle Text（19c 內建）** | 資料原本就在 Oracle、幾萬到數百萬筆、不想多養一套搜尋引擎、需要中英文搜尋 / 相關度 / 摘要 / 附件解析 | 免費內建、免資料同步管線、可跟既有 `JOIN` 和權限條件直接寫在同一支 SQL | 要自己顧中文斷詞與 `SYNC` / 碎片維護；進階搜尋體驗（複雜同義詞、自動補全、拼字校正）不如專門搜尋引擎 |
| **Elasticsearch / OpenSearch** | 電商主站等級搜尋、極高查詢 QPS、需要分面統計（Facet）、複雜排序調校、跨多個系統彙整搜尋 | 搜尋功能與橫向擴展最強 | 多一套基礎設施要部署、監控，還要處理 Oracle → ES 的資料同步與一致性 |

## 環境檢查與權限

### 確認 Oracle Text 是否安裝

在開發環境先跑下面兩支 SQL，確認元件和字元集。

```sql
-- 1. 確認 Oracle Text（CONTEXT 元件）是否已安裝且狀態為 VALID
SELECT comp_id, comp_name, version, status
FROM dba_registry
WHERE comp_id = 'CONTEXT';

-- 2. 確認資料庫字元集（中文建議為 AL32UTF8，或既有繁中字元集如 ZHT16BIG5）
SELECT parameter, value
FROM nls_database_parameters
WHERE parameter IN ('NLS_CHARACTERSET', 'NLS_NCHAR_CHARACTERSET');
```

- 如果沒查到 `CONTEXT` 或 `status` 不是 `VALID`，需要請 DBA 補裝或修復 Oracle Text 元件。
- **字元集很重要**：`AL32UTF8` 最省事，繁中、簡中、英文、日文都能好好處理。

### 權限設定

實務上不要圖方便直接給應用帳號 `DBA`，請 DBA 依最小權限原則開下面這幾個就好：

```sql
-- 由 DBA 執行（假設應用 schema 是 APP_USER）
GRANT CTXAPP TO APP_USER;             -- 角色已含常用 CTX_* 套件與建立 preference 權限
GRANT EXECUTE ON CTXSYS.CTX_DDL TO APP_USER;  -- 不想給角色，或在 definer's rights 預存程序／trigger 內呼叫時需直接授權
GRANT EXECUTE ON CTXSYS.CTX_DOC TO APP_USER;  -- 需要摘要（SNIPPET）或高亮（HIGHLIGHT）時直接授權（同上）

-- 只有在索引有使用 SYNC (EVERY "...") 排程同步時才需要（底層走 Oracle Scheduler）
GRANT CREATE JOB TO APP_USER;
```

- 如果使用 `SYNC (ON COMMIT)` 或手動 `CTX_DDL.SYNC_INDEX`，**不需要** `CREATE JOB`。
- 如果要在自己的 schema 裡建 `BEFORE UPDATE` trigger（後面多欄位搜尋會用到），確認帳號有 `CREATE TRIGGER`。

### 第一個最小可跑範例

先用最簡單的範例跑一遍，5 分鐘就能親眼看到 Oracle Text 的效果。

```sql
-- 1. 建一張測試用公告表
CREATE TABLE articles_demo (
  id      NUMBER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title   VARCHAR2(200),
  content CLOB
);

-- 2. 寫入幾筆中文與英文混合的測試資料
INSERT INTO articles_demo (title, content)
VALUES ('差旅報帳說明', '員工國內出差後，需於七日內至系統完成差旅費用報帳與發票上傳。');
INSERT INTO articles_demo (title, content)
VALUES ('Oracle 19c 升級公告', '本週末將進行 Oracle 資料庫例行維護，預計暫停報帳服務兩小時。');
INSERT INTO articles_demo (title, content)
VALUES ('新進員工報到', '歡迎加入團隊，請先領取門禁卡與筆電。');
COMMIT;

-- 3. 先建立中文斷詞偏好（下一節會詳細解釋為什麼要這步）
BEGIN
  CTX_DDL.CREATE_PREFERENCE('demo_zh_lexer', 'CHINESE_LEXER');
END;
/

-- 4. 建立 CONTEXT 索引（這裡為了測試方便先用 ON COMMIT 自動同步）
CREATE INDEX idx_demo_articles_content
  ON articles_demo(content)
  INDEXTYPE IS CTXSYS.CONTEXT
  PARAMETERS ('LEXER demo_zh_lexer SYNC (ON COMMIT)');

-- 5. 全文檢索並依相關度分數由高到低排序
SELECT id, title, SCORE(1) AS score
FROM articles_demo
WHERE CONTAINS(content, '報帳', 1) > 0
ORDER BY SCORE(1) DESC;
```

注意 `CONTAINS(欄位, '查詢詞', 標籤數字) > 0` 的第 3 個參數 `1`，它是用來跟 `SELECT` 裡的 `SCORE(1)` 配對的（同一支 SQL 有多個 `CONTAINS` 時可以分別給 `1`、`2`）。

## 中文斷詞與偏好設定

### 為什麼預設設定搜中文會踩雷

如果你建索引時沒指定 `LEXER`，Oracle Text 預設用的是 **`BASIC_LEXER`**。它的切詞邏輯就是「看到空白或標點符號就切一刀」：

- 英文：`"Oracle database tuning"` → 切成 `ORACLE`、`DATABASE`、`TUNING`（OK）。
- 中文：`"員工出差後需要完成報帳"` → 整句沒有空白，可能變成**一整條超長的詞**！

結果就是：你搜 `'報帳'`，因為索引裡根本沒有 `'報帳'` 這個詞，**一筆都查不到**。所以只要資料裡有中文，一定要明確指定支援中文的 Lexer。

### 三種中文 / 多語系 Lexer 比較

| Lexer 名稱 | 白話原理 | 索引大小 | 建索引速度 | 查詢精準度與召回 | 停用詞支援 | 適用情境 |
| --- | --- | --- | --- | --- | --- | --- |
| **`CHINESE_LEXER`** | 用**詞庫字典**把句子切成真正的詞（例如「差旅 / 報帳 / 系統」） | 較小 | 較慢（要做語意切詞） | 精準度高、回應快；但字典沒收錄的新名詞或專有名詞可能切壞 | 支援 | **一般繁中文章、公告、知識庫首選** |
| **`CHINESE_VGRAM_LEXER`** | 不靠字典，用**字元切塊（N-gram / 雙字切分）**暴力建立索引 | 較大 | 較快 | 不會漏掉新名詞/料號/縮寫，召回率高；但偶爾會命中「跨詞誤中」的結果 | 效果有限（非真實詞切分，不建議依賴） | 專有名詞很多、字典常切壞、或希望行為接近 `LIKE '%詞%'` 的情境 |
| **`WORLD_LEXER`** | **自動偵測語系**，同一欄位混有繁中、簡中、英文、日文、韓文都能自動切 | 中等 | 中等 | 多語系混排表現好；不需額外建一個「語言代碼欄位」 | 支援 | **中英日韓混寫、國際化多語系內容**（建議資料庫為 `AL32UTF8` / `UTF8`） |

**白話選型口訣**：

- 資料主要是繁中 + 少量英文詞 → 先試 **`CHINESE_LEXER`**。
- 如果實測發現產品代號、罕見專有名詞或某個兩個字常常搜不到 → 改試 **`CHINESE_VGRAM_LEXER`**。
- 資料同時大量混雜中、英、日、韓 → 用 **`WORLD_LEXER`**（不用像舊式 `MULTI_LEXER` 那樣另外維護一個語系欄位）。

**常見屬性迷思提醒**：

- `CHINESE_LEXER` 和 `CHINESE_VGRAM_LEXER` 本身只提供一個屬性：`mixed_case_ASCII7`（預設 `NO`，設 `YES` 可讓 ASCII 英文字母區分大小寫）。
- `PRINTJOINS`（把 `-`、`_` 當成詞的一部分）和一般 `MIXED_CASE` 是 **`BASIC_LEXER`** 的屬性，不能拿來設在 `CHINESE_LEXER` 上。

### 完整繁中建立腳本（含停用詞）

停用詞（Stoplist）就是「的、了、is、the」這種到處都出現、對搜尋沒幫助的字。一般建議：

- 若要搜尋精準、不想被預設英文停用詞（例如 `IN`、`IS`、`OR`、`NO`、`AT`）搞到搜不到縮寫 → 用 **`CTXSYS.EMPTY_STOPLIST`**（完全不過濾）。
- 若想過濾掉常見無意義的中文詞（使用 `CHINESE_LEXER` 時）→ 自訂一個 Stoplist。

```sql
-- 如需重建既有 preference / stoplist（且已無索引引用），先執行：
--   EXEC CTX_DDL.DROP_PREFERENCE('app_zh_lexer');
--   EXEC CTX_DDL.DROP_STOPLIST('app_zh_stoplist');
-- 正式環境請配合 migration 腳本，不要誤刪使用中的 preference
BEGIN
  -- 1. 中文斷詞偏好（使用字典斷詞；若需要大小寫區分再加設 mixed_case_ASCII7）
  CTX_DDL.CREATE_PREFERENCE('app_zh_lexer', 'CHINESE_LEXER');
  -- 若想改用 V-Gram：CTX_DDL.CREATE_PREFERENCE('app_zh_lexer', 'CHINESE_VGRAM_LEXER');
  -- 若想改用多語系：CTX_DDL.CREATE_PREFERENCE('app_zh_lexer', 'WORLD_LEXER');

  -- 2. 自訂停用詞（如果不想濾掉任何詞，建索引時直接改傳 STOPLIST CTXSYS.EMPTY_STOPLIST）
  CTX_DDL.CREATE_STOPLIST('app_zh_stoplist', 'BASIC_STOPLIST');
  CTX_DDL.ADD_STOPWORD('app_zh_stoplist', '的');
  CTX_DDL.ADD_STOPWORD('app_zh_stoplist', '了');
  CTX_DDL.ADD_STOPWORD('app_zh_stoplist', 'the');
END;
/

-- 若前面最小範例已建過 idx_demo_articles_content，請先 DROP INDEX idx_demo_articles_content;
CREATE INDEX idx_articles_content
  ON articles_demo(content)
  INDEXTYPE IS CTXSYS.CONTEXT
  PARAMETERS (
    'LEXER app_zh_lexer
     STOPLIST app_zh_stoplist
     SYNC (EVERY "SYSDATE+5/1440")'
  );
```

> **重要提醒**：Preference 的內容修改後，**不會**自動套用到已經建好的索引上。改過 `LEXER`、`DATASTORE`、`STOPLIST` 等核心設定，必須 `DROP INDEX` 再重建（或依該參數規則做 `ALTER INDEX ... REBUILD`）才會生效。

## 查詢語法與實務技巧

### CONTAINS 常用語法速查

| 需求 | 寫法範例 | 白話說明 |
| --- | --- | --- |
| 兩個詞都要出現 | `'差旅 AND 報帳'` | 同時包含這兩個詞 |
| 其中一個出現就好 | `'報帳 OR 請款'` | 包含任一個就命中 |
| 包含 A 但不要 B | `'Oracle NOT 升級'` | 排除包含「升級」的資料 |
| 盡量多命中（分數累加） | `'差旅 ACCUM 報帳 ACCUM 發票'`（也可用 `,`） | 出現越多個詞分數越高，只中一個也能查到 |
| 調整權重 | `'差旅*3 ACCUM 報帳*1'` | 命中「差旅」的加分權重是「報帳」的 3 倍 |
| 精確片語 | `'差旅 報帳'` 或 `'{差旅報帳}'` | 依序相鄰出現（中文字詞配合 Lexer 實測確認） |
| 兩個詞距離不能太遠 | `'NEAR((Oracle, 維護), 10)'` | 兩個詞在 10 個詞的距離內出現（第 3 參數設 `TRUE` 可要求順序） |
| 萬用字元 | `'Oracl%'`、`'_racle'` | `%` 代表任意字元（含 0 個），`_` 代表單一字元（注意前方 `%` 會變慢） |
| 限定搜尋某個欄位區塊 | `'報帳 WITHIN title'` | 只在 `title` 區塊找（需搭配下一節的 Section Group） |
| 英文拼錯也想找到 | `'FUZZY(accomodate, 60, 100, WEIGHT)'` | 依索引裡實際存在的詞做相似度擴展 |

```sql
-- 綜合範例：相關度排序 + 分頁（Oracle 12c+ 支援 FETCH FIRST）
SELECT id, title, SCORE(1) AS score
FROM articles_demo
WHERE CONTAINS(content, '(差旅 AND 報帳) NOT 測試', 1) > 0
ORDER BY SCORE(1) DESC, id DESC
FETCH FIRST 20 ROWS ONLY;
```

**關於 `FUZZY` 的提醒**：

- 語法是 `fuzzy(詞 [, 分數1~80, 預設60] [, 最大擴展數1~5000, 預設100] [, WEIGHT | NOWEIGHT])`。
- 它**只支援特定語系**（英文、法文、德文、西文、日文、OCR、`AUTO` 等），**不是用來做中文同音字或中文拼字校正的**。
- 它是拿「索引裡面現有的詞」做相似度比對，所以資料表不同，擴展結果會不同。

### 特殊字元與保留字跳脫（必看）

這是上線後**最容易爆 500 錯誤**的地方！只要使用者在搜尋框打進了 Oracle Text 的保留字或特殊符號（例如 `C++`、`high-voltage`、`A & B`、`AT&T`、`OR`、`AND`、`MINUS`），直接塞進 `CONTAINS` 就會噴 **`DRG-50901: text query parser syntax error`**。

兩種跳脫方式：

- **大括號 `{ }`**（最常用）：把整段文字包起來，裡面的符號和保留字通通當一般文字看待。
  - 例：`{high-voltage}`、`{OR}`、`{C++}`
  - **如果文字本身就含有反斜線 `\` 或右大括號 `}`**：在 `{ }` 裡面仍要依序處理——先把 **`\` 寫成 `\\`**，再把 **`}` 寫成 `}}`**（例如 `abc}def` → `{abc}}def}`、`C:\temp` → `{C:\\temp}`），否則 `\` 可能被當作逃逸字元、第一個 `}` 會提早結束跳脫區間。
- **反斜線 `\`**：適合在 `{ }` 外面跳脫緊接在後面的單一字元（`\\` 代表一個字面上的反斜線）。
  - 例：`XY\&Z`

**實務安全原則（防報錯 + 防查詢語法注入）**：

1. **一定要用 Bind Variable（參數綁定）**：絕對不要用字串拼接把使用者輸入直接組進 SQL。
2. **先處理使用者輸入裡的 `\`（置換成 `\\`）與右大括號 `}`（置換成 `}}`）**：否則使用者輸入 `\` 或 `}` 可能干擾跳脫解析或提早跳出 `{ ... }` 包裝。
3. **空白輸入不要丟進 `CONTAINS`**：傳空字串 `''` 會直接報錯 `DRG-50901`。
4. **再決定你要怎麼組查詢**：把每個空白切開的詞各自先做 `\` → `\\`、`}` → `}}` 後包進 `{}`，再用 `AND`（或 `ACCUM`）串起來（完整 Java 實作見「完整實戰範例」分頁）。

```sql
-- ❌ 危險：使用者輸入 "foo - bar"、"OR"、"test}" 就會爆 DRG-50901
-- WHERE CONTAINS(content, 'OR', 1) > 0

-- ✅ 安全寫法概念：後端先把關鍵字轉義成 '{詞1} AND {詞2}'，再用 bind variable 傳入
-- 假設使用者輸入：C++ high-voltage
-- 後端轉換成：    {C++} AND {high-voltage}
SELECT id, title, SCORE(1) AS score
FROM articles_demo
WHERE CONTAINS(content, :query_expr, 1) > 0
ORDER BY SCORE(1) DESC;
```

常見保留字清單（看到這些字包進 `{}` 就對了）：`AND`、`OR`、`NOT`、`MINUS`、`NEAR`、`ACCUM`、`ABOUT`、`FUZZY`、`WITHIN`、`SYN`、`BT`、`NT`、`RT`、`PT`、`TT`、`SQE`、`SDATA` 等。

### 摘要與關鍵字高亮（SNIPPET / HIGHLIGHT）

使用者搜完之後，通常會想在結果列表看到「**命中前後的一小段文字，而且關鍵字加粗顯示**」（像 Google 搜尋結果一樣）。Oracle Text 內建 `CTX_DOC.SNIPPET` 可以幫你做這件事。

```sql
-- 方法 A：內層先完成排序與 FETCH FIRST，外層再算 SNIPPET（預設 key type 就是 ROWID）
SELECT id,
       title,
       score,
       CTX_DOC.SNIPPET(
         index_name => 'IDX_ARTICLES_CONTENT',
         textkey    => rid,
         text_query => :query_expr,
         starttag   => '<mark>',
         endtag     => '</mark>',
         separator  => ' ... '
       ) AS snippet
FROM (
  SELECT id,
         title,
         ROWIDTOCHAR(ROWID) AS rid,
         SCORE(1) AS score
  FROM articles_demo
  WHERE CONTAINS(content, :query_expr, 1) > 0
  ORDER BY SCORE(1) DESC
  FETCH FIRST 20 ROWS ONLY
)
ORDER BY score DESC;
```

如果你習慣傳主鍵（PK）而不是 `ROWID`，要先在該 session 設定：

```sql
BEGIN
  CTX_DOC.SET_KEY_TYPE('PRIMARY_KEY');
END;
/
-- 之後 textkey 就可以傳 TO_CHAR(id)（注意 textkey 型別是 VARCHAR2）
```

> **安全性提醒（XSS）**：如果原文來自使用者輸入，`SNIPPET` 吐出的片段裡可能原本就含 `<script>` 等 HTML！不要直接用 `dangerouslySetInnerHTML` / `v-html` 渲染到畫面上。較安全的做法是：
> 1. `starttag` / `endtag` 用不會跟原文衝突的特殊標記（例如 `[[H]]` / `[[/H]]`），回傳給前端後先當純文字做 HTML escape（或交給框架文字節點渲染），再把標記切開包成 `<mark>` 元件。
> 2. 確保 `:query_expr` 已經跳脫，並用內層子查詢先 `FETCH FIRST 20 ROWS ONLY` 限制筆數後再於外層呼叫 `SNIPPET`（避免最佳化器沒走 `STOPKEY` 時對幾萬筆都先算一次摘要）。外層記得補上相同的 `ORDER BY` 確保回傳順序穩定。

### 混合查詢優化：FILTER BY 與 ORDER BY

實務上很少只搜「關鍵字」，通常還會搭一堆條件和排序：

```sql
SELECT id, title, published_at, SCORE(1) AS score
FROM articles
WHERE CONTAINS(search_dummy, :query_expr, 1) > 0
  AND category = 'HR'
  AND status   = 'PUBLISHED'
ORDER BY published_at DESC;
```

如果 `category`、`status`、`published_at` 只是普通欄位，Oracle 常常得先用全文索引撈出幾萬筆，再回主表一筆一筆檢查 `category = 'HR'` 並排序。

Oracle Text 允許你把**常用的過濾欄位和排序欄位**直接寫在 `CREATE INDEX` 的 **`FILTER BY`** 和 **`ORDER BY`** 子句裡（寫在 `PARAMETERS (...)` **外面**），讓最佳化器（CBO）有機會把過濾與排序直接下推到全文索引層完成：

```sql
CREATE INDEX idx_articles_fts
  ON articles(search_dummy)
  INDEXTYPE IS CTXSYS.CONTEXT
  FILTER BY category, status, published_at
  ORDER BY published_at DESC
  PARAMETERS ('DATASTORE app_articles_ds LEXER app_zh_lexer SYNC (EVERY "SYSDATE+5/1440")');
```

- **提醒**：不要把所有欄位都塞進 `FILTER BY`，只放「高頻會跟 `CONTAINS` 一起出現」的欄位（例如租戶 ID、分類、狀態、時間），否則索引會變胖、維護變慢。

## 多欄位、附件與 JSON

### 多欄位一起搜：MULTI_COLUMN_DATASTORE

實務上使用者在搜尋框打一個詞，會希望**「標題」或「內文」或「作者」其中一個有中就算找到**，甚至有時候還要支援「只搜標題」。

Oracle Text 不允許你直接寫 `CREATE INDEX ... ON articles(title, body)`，正確做法是用 **`MULTI_COLUMN_DATASTORE`**，它會自動幫你把多個欄位包成虛擬 XML 標籤串在一起（例如 `<TITLE>...</TITLE><BODY>...</BODY>`），再一起建索引：

```sql
-- 1. 資料表多加一個 dummy 欄位（建議給個 NOT NULL 預設值，方便識別它只是索引掛載點）
CREATE TABLE articles (
  id           NUMBER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title        VARCHAR2(200),
  body         CLOB,
  author       VARCHAR2(100),
  category     VARCHAR2(50),
  status       VARCHAR2(20),
  published_at DATE,
  search_dummy CHAR(1) DEFAULT 'X' NOT NULL
);

-- 2. 建立多欄位 datastore + section group（讓 WITHIN 可以指定欄位）
BEGIN
  CTX_DDL.CREATE_PREFERENCE('app_articles_ds', 'MULTI_COLUMN_DATASTORE');
  CTX_DDL.SET_ATTRIBUTE('app_articles_ds', 'columns', 'title, body, author');

  CTX_DDL.CREATE_SECTION_GROUP('app_articles_sec', 'BASIC_SECTION_GROUP');
  -- visible => TRUE 非常關鍵！下面會解釋
  CTX_DDL.ADD_FIELD_SECTION('app_articles_sec', 'title',  'TITLE',  visible => TRUE);
  CTX_DDL.ADD_FIELD_SECTION('app_articles_sec', 'body',   'BODY',   visible => TRUE);
  CTX_DDL.ADD_FIELD_SECTION('app_articles_sec', 'author', 'AUTHOR', visible => TRUE);

  -- 若前面已建立 app_zh_lexer，這行可略過
  CTX_DDL.CREATE_PREFERENCE('app_zh_lexer', 'CHINESE_LEXER');
END;
/

-- 3. 索引掛在 search_dummy 欄位上（search_dummy 本身的 'X' 不會被索引，除非它有列在 columns 裡）
CREATE INDEX idx_articles_fts
  ON articles(search_dummy)
  INDEXTYPE IS CTXSYS.CONTEXT
  FILTER BY category, status, published_at
  ORDER BY published_at DESC
  PARAMETERS (
    'DATASTORE app_articles_ds
     SECTION GROUP app_articles_sec
     LEXER app_zh_lexer
     STOPLIST CTXSYS.EMPTY_STOPLIST
     SYNC (EVERY "SYSDATE+5/1440")'
  );
```

- **超關鍵參數 `visible => TRUE`**：`ADD_FIELD_SECTION` 的 `visible` **預設是 `FALSE`**！如果是 `FALSE`，這欄的內容就**只能**透過 `WITHIN title` 搜到，一般不分欄位的 `CONTAINS(search_dummy, '報帳')` 會搜不到！專案裡絕大多數情況都要設成 **`TRUE`**。
- 查詢範例：
  - 不分欄位搜：`CONTAINS(search_dummy, '報帳', 1) > 0`
  - 只搜標題：`CONTAINS(search_dummy, '報帳 WITHIN title', 1) > 0`
  - 標題命中加權：`CONTAINS(search_dummy, '(報帳 WITHIN title)*5 ACCUM 報帳', 1) > 0`

### 多欄位最容易踩的大坑：UPDATE 忘記動索引欄位

這是使用 `MULTI_COLUMN_DATASTORE` 時**90% 新手都會踩到的大坑**！

因為你的 `CONTEXT` 索引是掛在 `search_dummy` 上，Oracle Text **只在「被索引的那個欄位有變動」時，才會把該筆資料丟進待同步佇列（`CTX_USER_PENDING`）**：

- `INSERT INTO articles (title, body) VALUES (...)` → 整筆新增，會自動進佇列（OK）。
- `DELETE FROM articles WHERE id = 1` → 整筆刪除，會自動進佇列（OK）。
- **`UPDATE articles SET title = '新標題' WHERE id = 1`** → 你沒動到 `search_dummy`，**Oracle Text 不知道它改過！就算跑完 `SYNC_INDEX`，你還是搜不到 `'新標題'`！**

**標準解法：加一支 `BEFORE UPDATE` Trigger**

```sql
CREATE OR REPLACE TRIGGER trg_articles_fts_touch
BEFORE UPDATE OF title, body, author ON articles
FOR EACH ROW
BEGIN
  -- 只要「碰觸」被索引的欄位（哪怕賦一樣的值），Oracle Text 就會記錄這筆需要重新索引
  :NEW.search_dummy := :OLD.search_dummy;
END;
/
```

- 只有更新 `title`、`body`、`author` 時才觸發（不要寫成整個 table 的 `BEFORE UPDATE`，不然改 `view_count` 這種無關欄位也害它一直重建索引）。
- 若有大量批次匯入或批次 `UPDATE`，記得測一下 trigger 對寫入時間的額外開銷。

### 索引 PDF / Word 附件（BLOB / BFILE）

如果專案有「上傳 PDF / Word 附件，也能用關鍵字搜到內文」的需求，只要把附件存在 `BLOB`（或指向檔案系統的 `BFILE`）欄位，建索引時指定 **`FILTER CTXSYS.AUTO_FILTER`**（取代舊版已淘汰的 `INSO_FILTER`），Oracle Text 就會自動把常見文件格式轉成純文字後再丟給 Lexer 斷詞。

```sql
CREATE INDEX idx_docs_file_blob
  ON documents(file_blob)
  INDEXTYPE IS CTXSYS.CONTEXT
  PARAMETERS (
    'FILTER CTXSYS.AUTO_FILTER
     LEXER app_zh_lexer
     SYNC (MANUAL)'
  );
```

實務注意事項：

- **解析成本高**：抽 PDF / Word 文字比純文字慢很多，建議不要用 `SYNC (ON COMMIT)`（會卡住使用者上傳的 API），改用排程 `SYNC (EVERY ...)` 或非同步呼叫 `CTX_DDL.SYNC_INDEX`。
- **檔案壞掉或加密不會讓 `INSERT` 失敗**：解析失敗的紀錄會寫進 `CTX_USER_INDEX_ERRORS`，要定期監控。
- **掃描版 PDF 圖片沒文字層**：`AUTO_FILTER` 不做 OCR，掃描圖檔抽不出文字。

### JSON 欄位全文檢索

Oracle 19c 支援直接對存有 JSON 的 `CLOB` / `VARCHAR2` / `BLOB`（加上 `IS JSON` 約束）建立 **JSON Search Index**，底層同樣是 Oracle Text。

```sql
-- 預設等同於 SEARCH_ON TEXT_VALUE、DATAGUIDE ON 與 SYNC (ON COMMIT)
CREATE SEARCH INDEX idx_orders_json
  ON orders_json(payload)
  FOR JSON;

-- 只想做文字全文搜尋（不做數值/日期區間比較），可縮小索引與維護成本
CREATE SEARCH INDEX idx_orders_json_text
  ON orders_json(payload)
  FOR JSON
  PARAMETERS ('SEARCH_ON TEXT');

-- 如果只想追蹤 JSON 結構（Data Guide），不建搜尋索引
CREATE SEARCH INDEX idx_orders_json_dg
  ON orders_json(payload)
  FOR JSON
  PARAMETERS ('SEARCH_ON NONE DATAGUIDE ON');
```

查詢範例：

```sql
SELECT id
FROM orders_json
WHERE JSON_TEXTCONTAINS(payload, '$.items.name', '印表機');
```

- `SEARCH_ON` 三選一：
  - `TEXT_VALUE`（預設）：文字 + 數值 / 日期標量都建索引（支援 `JSON_TEXTCONTAINS`、`JSON_EXISTS`、`JSON_VALUE` 範圍比較）。
  - `TEXT`：只建文字全文索引（省空間、寫入負擔較輕）。
  - `NONE`：不做搜尋索引，單純搭配 `DATAGUIDE ON` 維護結構摘要。

## 同步、最佳化與底層架構

### 為什麼剛 INSERT 卻搜不到？三種同步策略

`CONTEXT` 索引預設不是即時交易一致（Non-transactional）。資料改動後會先進 `CTX_USER_PENDING` 佇列，要靠同步策略決定「**什麼時候寫進索引**」：

| 策略 | 寫法 | 行為 | 優點 | 風險 / 適用情境 |
| --- | --- | --- | --- | --- |
| **手動同步**（預設） | `SYNC (MANUAL)` | 等你手動或排程呼叫 `CTX_DDL.SYNC_INDEX('idx_name')` | 寫入最快、完全可控 | 適合批次匯入、或檔案附件這種想自己控管同步時機的場景 |
| **定期排程同步** | `SYNC (EVERY "SYSDATE+5/1440")` | Oracle Scheduler 自動每 5 分鐘同步一次（雙引號包在單引號內） | **寫入效能與即時性的最佳平衡**，避免每筆 commit 都卡住 | 需要 `CREATE JOB` 權限；允許幾秒～幾分鐘延遲的專案首選（`1/1440` 是 1 分鐘） |
| **Commit 時立即同步** | `SYNC (ON COMMIT)` | 每次 `COMMIT` 當下立刻同步索引 | 寫完立刻搜得到 | 高頻寫入容易造成鎖競爭、commit 變慢與嚴重碎片；只建議低頻寫入的表（或搭配下一小節的 `STAGE_ITAB`） |

**還有一個進階選項：`TRANSACTIONAL`**

如果你寫 `PARAMETERS ('SYNC (ON COMMIT) TRANSACTIONAL')`，就算還沒同步的資料，查詢時 Oracle Text 也會**順便去掃描 `CTX_USER_PENDING` 佇列裡還沒處理完的資料**，達到即時搜得到的效果。

- **代價**：如果待處理佇列累積很多筆，每次 `CONTAINS` 查詢都會變慢！所以它通常要搭 `SYNC (ON COMMIT)` 或很短的 `SYNC` 週期使用。
- 既有的索引要開關 `TRANSACTIONAL`（需先確認佇列沒有 pending 資料）：

```sql
ALTER INDEX idx_articles_fts REBUILD PARAMETERS ('REPLACE METADATA TRANSACTIONAL');
-- 關閉則改為 NONTRANSACTIONAL
```

### 避免索引碎片：STAGE_ITAB 與 OPTIMIZE_INDEX

想像你有一本整理好的字典，每次只新加 1 筆資料就往最後硬塞一小行，久了同一個關鍵字會分散在幾十個碎片列裡，查詢時要拼好幾段，**越跑越慢**。另外，刪除資料只是先記在「刪除黑名單」裡，**不會自動釋放空間**。

**解法 1：啟用 `STAGE_ITAB`（19c 高頻同步強烈建議）**

把每次 `SYNC` 新增的小碎片先寫到一張較小的暫存表 **`$G`**（盡量常駐記憶體），等累積到門檻（`STAGE_ITAB_MAX_ROWS`，預設 100 萬列）或由背景自動合併回主表 **`$I`**，大幅減少主索引碎片：

```sql
BEGIN
  CTX_DDL.CREATE_PREFERENCE('app_storage', 'BASIC_STORAGE');
  CTX_DDL.SET_ATTRIBUTE('app_storage', 'STAGE_ITAB', 'TRUE');
  -- 19c 預設已為 TRUE（顯式寫出方便閱讀；若 STAGE_ITAB_MAX_ROWS 設為 0 則不支援開啟）
  CTX_DDL.SET_ATTRIBUTE('app_storage', 'STAGE_ITAB_AUTO_OPT', 'TRUE');
END;
/

-- 若前面已建過同名索引，請先 DROP INDEX idx_articles_fts;
CREATE INDEX idx_articles_fts
  ON articles(search_dummy)
  INDEXTYPE IS CTXSYS.CONTEXT
  PARAMETERS (
    'DATASTORE app_articles_ds
     SECTION GROUP app_articles_sec
     LEXER app_zh_lexer
     STORAGE app_storage
     SYNC (ON COMMIT)'
  );
```

- **19c 注意事項**：啟用 `STAGE_ITAB` 且併發寫入 / sync 很頻繁時，官方文件建議確保 `UNDO` tablespace 與 `UNDO_RETENTION` 足夠，避免出現 `ORA-08176`（consistent read failure；本質是查詢遇到未產生可用 rollback/undo 的變更，與 `ORA-01555` undo 過期不同）。若仍偶發，可錯開大量 sync 與長查詢或於應用層重試。

**解法 2：排程呼叫 `CTX_DDL.OPTIMIZE_INDEX`**

即使沒開 `STAGE_ITAB`（或需要定期回收已刪除資料佔用的空間），可以在離峰時間排程做最佳化：

```sql
BEGIN
  CTX_DDL.OPTIMIZE_INDEX(
    idx_name => 'IDX_ARTICLES_FTS',
    optlevel => 'FULL',   -- 'FAST' | 'FULL' | 'REBUILD'
    maxtime  => 60        -- 主要搭配 FULL，最多跑 60 分鐘就先停（可避免卡到白天尖峰，設 NULL 代表跑到完）
  );
END;
/
```

| `optlevel` | 壓縮碎片 | 清除已刪除資料（回收空間） | 耗時與資源 | 建議時機 |
| --- | --- | --- | --- | --- |
| **`FAST`** | 會 | **不會** | 較輕量 | 平日短暫維護 |
| **`FULL`** | 會 | 會 | 中～高 | 定期（如每週離峰）排程，可搭 `maxtime` 分批做完 |
| **`REBUILD`** | 整個 `$I` 重建到最緊密 | 會 | 最高 | 索引極度肥大碎片化、大批量刪改後（內部會建暫存觸發器擷取異動，需有 `CREATE TRIGGER` 權限） |

### 背後的 DR$ 資料表與維運禁忌

建立一個叫做 `IDX_ARTICLES_FTS` 的 `CONTEXT` 索引後，你的 schema 底下會自動冒出好幾張 **`DR$IDX_ARTICLES_FTS$*`** 開頭的內部資料表，別嚇到、也別誤刪！

| 內部表後綴 | 白話用途 |
| --- | --- |
| **`$I`** | 主索引表（倒排索引本體）：記錄每個詞（`TOKEN_TEXT`）出現在哪些文件與位置 |
| **`$X`** | 建在 `$I` 上的 B-tree 索引，加速尋找某個詞 |
| **`$K`** | 文件內部編號（`DOCID`）↔ 主表 `ROWID` 的對照表 |
| **`$N`** | 「已刪除清單」（Negative List）：被刪除的資料先記在這，查詢時過濾掉，等 `OPTIMIZE FULL / REBUILD` 才真正清掉 |
| **`$R`** | 存放查詢用 `ROWID` 清單的內部表 |
| **`$G` / `$H`** | 只有啟用 `STAGE_ITAB` 才會出現；`$G` 是暫存新增索引的 staging 表，`$H` 是它上面的 B-tree 索引 |

> **兩條絕對不能破的維運禁忌**：
> 1. **絕對不要手動對 `DR$` 表跑 `DBMS_STATS` 或 `ANALYZE`**：Oracle Text 內部查詢靠寫死的 optimizer hints 運作，手動蒐集統計資訊反而可能把執行計畫搞爛。
> 2. **不要讓應用程式直接 `SELECT` 或修改 `DR$` 表**：它們是 Oracle 內部實作細節，升級或重整時結構可能改變；所有操作請走 `CONTAINS`、`CTX_DDL` 與 `CTX_USER_*` 字典檢視表。

## 完整實戰範例

前面各章節把零件拆開講，這個分頁提供**三組可以直接照著改的完整範例**：從頭跑到尾的 Oracle SQL、Spring Boot 安全查詢程式碼，以及中文斷詞行為對照。

### 端到端 SQL：企業公告搜尋（可整段照跑）

情境：企業內部公告系統，需要同時搜尋**標題、內文、作者**，支援**分類/狀態/日期過濾**、**只搜標題或標題加權**、**摘要高亮**，並且確保 `UPDATE` 標題後也能被同步搜到。

> 所有物件都用 `ex_` 前綴，可以直接在測試 schema 跑完，最後再依 Step 7 清理乾淨。

```sql
-- =====================================================
-- Step 1：建立資料表（search_dummy 是索引掛載點）
-- =====================================================
CREATE TABLE ex_announcements (
  id           NUMBER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title        VARCHAR2(200) NOT NULL,
  body         CLOB          NOT NULL,
  author       VARCHAR2(100) NOT NULL,
  category     VARCHAR2(50)  NOT NULL,
  status       VARCHAR2(20)  NOT NULL,
  published_at DATE          NOT NULL,
  search_dummy CHAR(1)       DEFAULT 'X' NOT NULL
);

-- =====================================================
-- Step 2：建立 Preference（多欄位、欄位區塊、中文斷詞、Storage）
-- =====================================================
BEGIN
  -- 多欄位合併
  CTX_DDL.CREATE_PREFERENCE('ex_ann_ds', 'MULTI_COLUMN_DATASTORE');
  CTX_DDL.SET_ATTRIBUTE('ex_ann_ds', 'columns', 'title, body, author');

  -- 欄位區塊（visible => TRUE，一般搜尋才會同時搜到這些欄位）
  CTX_DDL.CREATE_SECTION_GROUP('ex_ann_sec', 'BASIC_SECTION_GROUP');
  CTX_DDL.ADD_FIELD_SECTION('ex_ann_sec', 'title',  'TITLE',  visible => TRUE);
  CTX_DDL.ADD_FIELD_SECTION('ex_ann_sec', 'body',   'BODY',   visible => TRUE);
  CTX_DDL.ADD_FIELD_SECTION('ex_ann_sec', 'author', 'AUTHOR', visible => TRUE);

  -- 繁中斷詞
  CTX_DDL.CREATE_PREFERENCE('ex_ann_lexer', 'CHINESE_LEXER');

  -- 減少索引碎片（19c 支援背景自動合併）
  CTX_DDL.CREATE_PREFERENCE('ex_ann_storage', 'BASIC_STORAGE');
  CTX_DDL.SET_ATTRIBUTE('ex_ann_storage', 'STAGE_ITAB', 'TRUE');
  CTX_DDL.SET_ATTRIBUTE('ex_ann_storage', 'STAGE_ITAB_AUTO_OPT', 'TRUE');
END;
/

-- =====================================================
-- Step 3：建立 CONTEXT 索引（含 FILTER BY / ORDER BY；示範用 MANUAL，正式環境可改 EVERY）
-- 備註：使用 SYNC (EVERY ...) 需有 CREATE JOB 權限；測試環境也可改 SYNC (MANUAL)
-- =====================================================
CREATE INDEX idx_ex_ann_fts
  ON ex_announcements(search_dummy)
  INDEXTYPE IS CTXSYS.CONTEXT
  FILTER BY category, status, published_at
  ORDER BY published_at DESC
  PARAMETERS (
    'DATASTORE     ex_ann_ds
     SECTION GROUP ex_ann_sec
     LEXER         ex_ann_lexer
     STOPLIST      CTXSYS.EMPTY_STOPLIST
     STORAGE       ex_ann_storage
     SYNC (MANUAL)'
  );

-- =====================================================
-- Step 4：加上 BEFORE UPDATE Trigger（沒加這支，改標題會搜不到！）
-- =====================================================
CREATE OR REPLACE TRIGGER trg_ex_ann_fts_touch
BEFORE UPDATE OF title, body, author ON ex_announcements
FOR EACH ROW
BEGIN
  :NEW.search_dummy := :OLD.search_dummy;
END;
/

-- =====================================================
-- Step 5：寫入測試資料 → 手動同步 → 實測查詢
-- =====================================================
INSERT INTO ex_announcements (title, body, author, category, status, published_at)
VALUES (
  '2026 差旅報帳新規定',
  '自下月起，國內出差需於返國或返程七日內完成差旅費用報帳與發票上傳。',
  '王小明', 'HR', 'PUBLISHED', DATE '2026-12-01'
);
INSERT INTO ex_announcements (title, body, author, category, status, published_at)
VALUES (
  'Oracle 19c 例行維護通知',
  '本週六凌晨兩點進行資料庫升級演練，期間報帳與請假系統暫停服務兩小時。',
  '林小華', 'IT', 'PUBLISHED', DATE '2026-12-10'
);
INSERT INTO ex_announcements (title, body, author, category, status, published_at)
VALUES (
  '草稿：差旅補助調整',
  '預計調整差旅高鐵補助標準，尚未定案。',
  '王小明', 'HR', 'DRAFT', DATE '2026-12-15'
);
COMMIT;

-- 同步索引（如果前面改成 SYNC (EVERY ...) 或 ON COMMIT 就不用手動跑）
BEGIN
  CTX_DDL.SYNC_INDEX(idx_name => 'IDX_EX_ANN_FTS', memory => '32M');
END;
/

-- 5-1. 混合查詢：內層先完成全文過濾、排序與分頁，外層再算安全佔位符摘要
SELECT id,
       title,
       category,
       published_at,
       score,
       CTX_DOC.SNIPPET(
         index_name => 'IDX_EX_ANN_FTS',
         textkey    => rid,
         text_query => '{報帳}',
         starttag   => '[[H]]',
         endtag     => '[[/H]]',
         separator  => ' ... '
       ) AS snippet
FROM (
  SELECT id,
         title,
         category,
         published_at,
         ROWIDTOCHAR(ROWID) AS rid,
         SCORE(1) AS score
  FROM ex_announcements
  WHERE CONTAINS(search_dummy, '{報帳}', 1) > 0
    AND status = 'PUBLISHED'
  ORDER BY SCORE(1) DESC, published_at DESC
  FETCH FIRST 20 ROWS ONLY
)
ORDER BY score DESC, published_at DESC;

-- 5-2. 標題加權：命中標題分數放大 5 倍，內文命中也有分數
SELECT id, title, SCORE(1) AS score
FROM ex_announcements
WHERE CONTAINS(search_dummy, '({差旅} WITHIN title)*5 ACCUM {差旅}', 1) > 0
  AND status = 'PUBLISHED'
ORDER BY SCORE(1) DESC;

-- =====================================================
-- Step 6：驗證 Trigger（UPDATE 標題 → 看待同步佇列 → 同步 → 搜新詞）
-- =====================================================
UPDATE ex_announcements
SET title = 'Oracle 19c 資料庫緊急停機公告'
WHERE title = 'Oracle 19c 例行維護通知';
COMMIT;

-- 應該會看到 1 筆等待同步（沒加 Trigger 的話這裡會是 0 筆！）
SELECT pnd_index_name, pnd_rowid, pnd_timestamp
FROM ctx_user_pending
WHERE pnd_index_name = 'IDX_EX_ANN_FTS';

BEGIN
  CTX_DDL.SYNC_INDEX('IDX_EX_ANN_FTS');
END;
/

SELECT id, title
FROM ex_announcements
WHERE CONTAINS(search_dummy, '{緊急停機}', 1) > 0;

-- =====================================================
-- Step 7：清理測試物件（正式環境不要執行）
-- =====================================================
-- DROP TABLE ex_announcements PURGE;
-- BEGIN
--   CTX_DDL.DROP_PREFERENCE('ex_ann_ds');
--   CTX_DDL.DROP_SECTION_GROUP('ex_ann_sec');
--   CTX_DDL.DROP_PREFERENCE('ex_ann_lexer');
--   CTX_DDL.DROP_PREFERENCE('ex_ann_storage');
-- END;
-- /
```

### Java / Spring Boot 安全查詢範例

後端串接 Oracle Text 時，最關鍵的三件事：**轉換使用者輸入避免 `DRG-50901`、使用 Bind Variable、避免 `SNIPPET` 造成 XSS**。以下以 Spring Boot 3.2+ 的 `JdbcClient` 為例：

```java
package com.example.demo.repository;

import java.sql.Types;
import java.util.Arrays;
import java.util.List;
import java.util.stream.Collectors;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class AnnouncementSearchRepository {

  private final JdbcClient jdbcClient;

  public AnnouncementSearchRepository(JdbcClient jdbcClient) {
    this.jdbcClient = jdbcClient;
  }

  public record SearchResult(long id, String title, String category, int score, String snippet) {}

  /**
   * 把使用者輸入轉成安全的 Oracle Text 查詢字串：
   * 1. 依空白切成多個詞
   * 2. 先將 '\' 轉成 '\\'，再將 '}' 轉成 '}}'
   * 3. 每個詞包進 '{...}'，再用 ' AND '（或改用 ' ACCUM ' 提高召回）串起來
   */
  public static String buildContainsQuery(String rawInput) {
    if (rawInput == null || rawInput.isBlank()) {
      return "";
    }
    return Arrays.stream(rawInput.trim().split("\\s+"))
        .filter(token -> !token.isEmpty())
        .map(token -> "{" + token.replace("\\", "\\\\").replace("}", "}}") + "}")
        .collect(Collectors.joining(" AND "));
  }

  public List<SearchResult> search(String rawKeyword, String category, int limit) {
    String queryExpr = buildContainsQuery(rawKeyword);
    if (queryExpr.isEmpty()) {
      // 重要：空字串不能丟進 CONTAINS()，改走一般清單查詢或直接回空集合
      return List.of();
    }

    String sql = """
        SELECT id,
               title,
               category,
               score,
               CTX_DOC.SNIPPET(
                 index_name => 'IDX_EX_ANN_FTS',
                 textkey    => rid,
                 text_query => :queryExpr,
                 starttag   => '[[H]]',
                 endtag     => '[[/H]]',
                 separator  => ' ... '
               ) AS snippet
        FROM (
          SELECT id,
                 title,
                 category,
                 published_at,
                 ROWIDTOCHAR(ROWID) AS rid,
                 SCORE(1) AS score
          FROM ex_announcements
          WHERE CONTAINS(search_dummy, :queryExpr, 1) > 0
            AND status = 'PUBLISHED'
            AND (:category IS NULL OR category = :category)
          ORDER BY SCORE(1) DESC, published_at DESC
          FETCH FIRST :limit ROWS ONLY
        )
        ORDER BY score DESC, published_at DESC
        """;

    return jdbcClient.sql(sql)
        .param("queryExpr", queryExpr)
        .param("category", category, Types.VARCHAR)
        .param("limit", Math.min(Math.max(limit, 1), 100))
        .query((rs, rowNum) -> new SearchResult(
            rs.getLong("id"),
            rs.getString("title"),
            rs.getString("category"),
            rs.getInt("score"),
            rs.getString("snippet")
        ))
        .list();
  }
}
```

**輸入 → 轉換結果對照表**（可以拿來寫單元測試）：

| 使用者輸入 | `buildContainsQuery()` 輸出 | 為什麼這樣處理 |
| --- | --- | --- |
| `報帳 差旅` | `{報帳} AND {差旅}` | 多關鍵字預設都要出現（若希望「中任一詞也排出來」，把 ` AND ` 改成 ` ACCUM `） |
| `C++ high-voltage` | `{C++} AND {high-voltage}` | `+` 和 `-` 是 Oracle Text 運算符號，包進 `{}` 後不會報 `DRG-50901` |
| `a}b OR c` | `{a}}b} AND {OR} AND {c}` | `}` 轉成 `}}` 避免逃出跳脫區間；保留字 `OR` 也會被當一般文字 |
| `C:\temp a\}b` | `{C:\\temp} AND {a\\}}b}` | 先將 `\` 轉成 `\\`，再將 `}` 轉成 `}}`，避免反斜線干擾解析 |
| `"   "`（全空白） | `""`（不呼叫 `CONTAINS`） | 避免傳空字串給 `CONTAINS` 觸發 `DRG-50901` |

> **前端高亮提示**：後端回傳的 `snippet` 含 `[[H]]...[[/H]]` 純文字標記，前端（React / Vue）不要用 `dangerouslySetInnerHTML` / `v-html`；只要用正規表達式依 `[[H]]` 與 `[[/H]]` 切段，命中的那段用 `<mark>{text}</mark>` 輸出、其他段落維持純文字節點，就能**同時有高亮效果又免疫 XSS**。
>
> **補充**：上面的 `(:category IS NULL OR category = :category)` 寫法在查詢非常大時可能讓 CBO 比較難直接吃進 `FILTER BY category`；若追求極致效能，實務上建議依是否有傳 `category` 動態組出兩版固定 SQL（仍然全程使用 bind variable）。

### MyBatis 範例（XML Mapper + 動態條件）

如果專案用的是 MyBatis，其實**比固定 SQL 更適合 Oracle Text**——因為可以直接用 `<if>` 動態省略沒填的條件（例如沒填 `category` 就不加 `category = ...`），讓 CBO 更容易用上 `FILTER BY`；也能避免在沒填關鍵字時誤呼叫 `CONTAINS` 或 `SCORE(1)`。

#### 1. Mapper 介面（`AnnouncementMapper.java`）

```java
package com.example.demo.mapper;

import java.time.LocalDate;
import java.util.List;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

@Mapper
public interface AnnouncementMapper {

  record SearchRow(
      long id,
      String title,
      String category,
      LocalDate publishedAt,
      int score,
      String snippet) {}

  List<SearchRow> search(
      @Param("queryExpr") String queryExpr,
      @Param("category") String category,
      @Param("fromDate") LocalDate fromDate,
      @Param("toDate") LocalDate toDate,
      @Param("sort") String sort,
      @Param("offset") int offset,
      @Param("limit") int limit);
}
```

#### 2. XML Mapper（`src/main/resources/mapper/AnnouncementMapper.xml`）

```xml
<?xml version="1.0" encoding="UTF-8" ?>
<!DOCTYPE mapper
  PUBLIC "-//mybatis.org//DTD Mapper 3.0//EN"
  "http://mybatis.org/dtd/mybatis-3-mapper.dtd">

<mapper namespace="com.example.demo.mapper.AnnouncementMapper">

  <select id="search" resultType="com.example.demo.mapper.AnnouncementMapper$SearchRow">
    SELECT id,
           title,
           category,
           published_at,
           score,
           <choose>
             <when test="queryExpr != null and queryExpr != ''">
               CTX_DOC.SNIPPET(
                 index_name => 'IDX_EX_ANN_FTS',
                 textkey    => rid,
                 text_query => #{queryExpr, jdbcType=VARCHAR},
                 starttag   => '[[H]]',
                 endtag     => '[[/H]]',
                 separator  => ' ... '
               ) AS snippet
             </when>
             <otherwise>
               NULL AS snippet
             </otherwise>
           </choose>
    FROM (
      SELECT id,
             title,
             category,
             published_at,
             ROWIDTOCHAR(ROWID) AS rid,
             <choose>
               <!-- 沒有 CONTAINS(..., 1) 時不能寫 SCORE(1)，否則 Oracle 會報 ORA-29908 -->
               <when test="queryExpr != null and queryExpr != ''">
                 SCORE(1) AS score
               </when>
               <otherwise>
                 0 AS score
               </otherwise>
             </choose>
      FROM ex_announcements
      <where>
        status = 'PUBLISHED'

        <if test="queryExpr != null and queryExpr != ''">
          AND <![CDATA[ CONTAINS(search_dummy, #{queryExpr, jdbcType=VARCHAR}, 1) > 0 ]]>
        </if>

        <if test="category != null and category != ''">
          AND category = #{category, jdbcType=VARCHAR}
        </if>

        <if test="fromDate != null">
          AND <![CDATA[ published_at >= #{fromDate, jdbcType=DATE} ]]>
        </if>

        <if test="toDate != null">
          AND <![CDATA[ published_at < #{toDate, jdbcType=DATE} ]]>
        </if>
      </where>

      <!-- 排序一律用白名單，絕不能寫 ORDER BY ${sort} -->
      <choose>
        <when test="queryExpr != null and queryExpr != '' and sort != 'latest'">
          ORDER BY SCORE(1) DESC, published_at DESC, id DESC
        </when>
        <otherwise>
          ORDER BY published_at DESC, id DESC
        </otherwise>
      </choose>

      OFFSET #{offset} ROWS FETCH NEXT #{limit} ROWS ONLY
    )
    <choose>
      <when test="queryExpr != null and queryExpr != '' and sort != 'latest'">
        ORDER BY score DESC, published_at DESC, id DESC
      </when>
      <otherwise>
        ORDER BY published_at DESC, id DESC
      </otherwise>
    </choose>
  </select>

</mapper>
```

#### 3. Service 層呼叫（`AnnouncementSearchService.java`）

```java
package com.example.demo.service;

import static com.example.demo.repository.AnnouncementSearchRepository.buildContainsQuery;

import com.example.demo.mapper.AnnouncementMapper;
import com.example.demo.mapper.AnnouncementMapper.SearchRow;
import java.time.LocalDate;
import java.util.List;
import org.springframework.stereotype.Service;

@Service
public class AnnouncementSearchService {

  private final AnnouncementMapper announcementMapper;

  public AnnouncementSearchService(AnnouncementMapper announcementMapper) {
    this.announcementMapper = announcementMapper;
  }

  public List<SearchRow> search(
      String rawKeyword,
      String category,
      LocalDate fromDate,
      LocalDate toDate,
      String sort,
      int page,
      int size) {

    // 沿用上一節的 buildContainsQuery()：先將 "\" 轉成 "\\"、再將 "}" 轉成 "}}" 並用 "{...}" 包起來
    String queryExpr = buildContainsQuery(rawKeyword);
    int safeSize = Math.min(Math.max(size, 1), 100);
    int safeOffset = Math.max(page, 0) * safeSize;

    return announcementMapper.search(
        queryExpr,
        category,
        fromDate,
        toDate,
        sort,
        safeOffset,
        safeSize);
  }
}
```

#### MyBatis + Oracle Text 四個最容易踩的坑

1. **一律用 `#{queryExpr}`，禁用 `${queryExpr}`**：`${}` 是字串拼接，會有 SQL Injection 風險；`#{}` 才是 `PreparedStatement` 綁定參數。也不要在 XML 裡用 `concat('{', #{kw}, '}')` 硬包，因為使用者輸入包含 `}` 時沒有做 `}}` 轉義，一樣會爆 `DRG-50901`。
2. **`CONTAINS` 與 `SCORE(1)` 要成對出現**：只要 `WHERE` 裡沒放 `CONTAINS(..., 1)`（例如使用者清空搜尋框），`SELECT` 跟 `ORDER BY` 就**不能**寫 `SCORE(1)`，否則會報 `ORA-29908: missing primary invocation for ancillary operator`。上面用 `<choose>` 同時控制這兩處就能避免。
3. **XML 裡的 `>`、`<` 記得包 `<![CDATA[ ... ]]>`**：特別是 `CONTAINS(...) > 0` 和日期條件 `>=` / `<`，忘了包會直接在啟動解析 XML 時報錯。
4. **設定 `map-underscore-to-camel-case: true` 與 `jdbc-type-for-null: 'NULL'`**：`published_at` 才能自動對應到 `publishedAt`；傳入 `null` 參數給 Oracle 時也不會因型別不明報錯（詳見「MyBatis 基礎」筆記）。若使用 Java `record` 當 `resultType`，記得確認 MyBatis 版本支援 record 建構子對應（3.5.10+）且 `SELECT` 欄位順序與 `record` 欄位順序一致（或改用傳統 POJO / `<resultMap>` 最保險）。

> **補充**：`CTX_DOC.SNIPPET` 在 SQL 環境下回傳的是 `VARCHAR2`（上限 4000 bytes），直接對應 Java `String` 即可；`CTX_DOC.MARKUP` 才回傳 `CLOB`。

### 詞彙切分與查詢結果對照範例

假設資料表有這兩筆文字：

- 文件 A：`員工出差差旅報帳系統，支援 Oracle 19c`
- 文件 B：`X-100型感測器異常`

用不同 Lexer 建索引後，查不同關鍵字的**典型體感差異**（實際斷詞結果仍受資料庫版本字典影響，上線前務必用自家資料實測）：

| 查詢詞 | `BASIC_LEXER`（預設） | `CHINESE_LEXER`（字典斷詞） | `CHINESE_VGRAM_LEXER`（字元切塊） | `WORLD_LEXER`（多語系自動偵測） |
| --- | --- | --- | --- | --- |
| `'報帳'` | ❌ 幾乎找不到（中文沒空白沒切開） | ✅ 命中（切出「報帳」） | ✅ 命中 | ✅ 命中 |
| `'差旅'` | ❌ 找不到 | ✅ 命中（切出「差旅」） | ✅ 命中 | ✅ 命中 |
| `'感測器'` | ❌ 找不到 | ✅ 通常命中；若遇字典沒有的新名詞可能切不開 | ✅ 穩定命中（依字元切塊，不靠字典） | ✅ 視語系判定通常可命中 |
| `'Oracle'` | ✅ 命中 | ✅ 命中 | ✅ 命中 | ✅ 命中 |
| 副作用 / 風險 | 搜中文等於壞掉 | 字典未收錄的新詞可能漏搜 | 索引較大，偶爾跨詞誤中（例如「出**差差**旅」會生出 `差差` 這個 token） | 多語混寫方便；少數極短混合詞建議實測確認 |

> **一句話驗收建議**：專案早期準備 50～100 筆真實資料（包含常見中文詞、產品型號、中英混寫、特殊符號），直接跑一次比較，就能在半小時內決定要用哪個 Lexer。

## 舊表導入實務

實務上最常見的情境，不是從零建新表，而是**「一張用了好幾年的舊表，今天想加全文檢索來搜地址、公司名稱、統一編號或備註」**。這類需求重點在於：**別改壞舊程式、別讓字典斷詞漏掉專有名詞、別在建索引時卡死線上系統。**

### 方案比較：原表加欄位 vs 獨立搜尋表

| 方案 | 做法 | 適合情境 | 留意風險 |
| --- | --- | --- | --- |
| **方案 A：原表加 `search_dummy`** | `ALTER TABLE` 加 `search_dummy CHAR(1) DEFAULT 'X' NOT NULL`，搭配 `MULTI_COLUMN_DATASTORE` + `BEFORE UPDATE` trigger | 舊表結構可異動、所有舊程式都明確列出欄位名 | 須先確認沒有 `INSERT INTO tbl VALUES (...)`（未列欄位名）或 `SELECT *` 綁死欄位的舊程式；DDL 仍建議離峰執行 |
| **方案 B：獨立搜尋表（零侵入）** | 另開 `company_search(company_id PK, search_text ...)`，透過 trigger／排程／事件同步舊表資料，索引只建在新表 | 核心舊表**不能動**、不想影響舊系統寫入、或需先做**地址／公司名正規化** | 多一張表要維護同步一致性（做好歷史回填與定期筆數／異動核對） |

> **常見迷思提醒**：有人會想「不加 `dummy` 欄，直接把 `CONTEXT` 索引掛在既有的 `company_name` 欄上」。技術上可行，但修改 `address` 時 trigger 必須碰觸 `:NEW.company_name := :OLD.company_name`；若舊表原本就有稽核紀錄、異動通知或其他 trigger 監聽 `company_name`，可能會**誤觸發舊邏輯**，因此通常不建議掛在業務欄位上。

### 地址與公司名稱：斷詞與正規化

地址與公司名稱和「文章／公告」的特性不同，直接套用 `CHINESE_LEXER` 常常漏搜：

- **台灣地址**：如 `臺北市信義區松仁路100號5樓之2`、`臺中` vs `台中`、`三段` vs `3段`——字典斷詞容易切不好，使用者只打「信義松仁」或「松仁路100」就可能找不到。
- **公司名稱**：新創公司名、生僻字、簡稱俗稱、英文縮寫（`ABC-123`）經常不在預設詞庫字典裡。

**實務建議**：

1. **優先測試 `CHINESE_VGRAM_LEXER` + `CTXSYS.EMPTY_STOPLIST`**：對地址片段、公司名、型號／統編的召回率遠比字典斷詞穩定，體感接近 `LIKE '%關鍵字%'`；索引較大、偶爾跨詞誤中時，只要多詞查詢改用 `AND` 串接即可拉高精準度。
2. **在獨立搜尋表（或 `USER_DATASTORE`）順便做資料正規化**，並確保**查詢端套用同一套規則**：
   - `臺` → `台`（統一 `臺北市` / `台北市`）
   - 全形 → 半形（`TO_SINGLE_BYTE` 處理全形英數與全形空白，例：`１００` → `100`、`ＡＢＣ` → `ABC`）
   - 合併多餘空白（`REGEXP_REPLACE`），視需求把「中文數字 ↔ 阿拉伯數字」（`三段` / `3段`）或公司簡稱一併拼進 `search_text`

```sql
-- 方案 B 範例：獨立搜尋表 + 正規化函式 + CHINESE_VGRAM_LEXER
-- （以 AL32UTF8 為準；其他字元集使用 TO_SINGLE_BYTE 前請先實測）
CREATE OR REPLACE FUNCTION normalize_search_text(p_text VARCHAR2)
  RETURN VARCHAR2 DETERMINISTIC
IS
  v_text VARCHAR2(4000);
BEGIN
  IF p_text IS NULL THEN
    RETURN NULL;
  END IF;
  -- 1. 異體字統一（臺 → 台）  2. 全形英數／空白轉半形  3. 收斂連續空白
  v_text := TRANSLATE(p_text, '臺', '台');
  v_text := TO_SINGLE_BYTE(v_text);
  v_text := TRIM(REGEXP_REPLACE(v_text, '[[:space:]]+', ' '));
  RETURN v_text;
END;
/

CREATE TABLE company_search (
  company_id   NUMBER         PRIMARY KEY,
  search_text  VARCHAR2(4000) NOT NULL,
  updated_at   DATE           DEFAULT SYSDATE NOT NULL
);

BEGIN
  CTX_DDL.CREATE_PREFERENCE('lg_vgram_lexer', 'CHINESE_VGRAM_LEXER');
END;
/

CREATE INDEX idx_company_search_fts
  ON company_search(search_text)
  INDEXTYPE IS CTXSYS.CONTEXT
  PARAMETERS (
    'LEXER    lg_vgram_lexer
     STOPLIST CTXSYS.EMPTY_STOPLIST
     SYNC (EVERY "SYSDATE+5/1440")'
  );

-- 寫入／回填時合併欄位並正規化（可加上公司別名／統編／地址）
-- INSERT INTO company_search (company_id, search_text)
-- SELECT id, normalize_search_text(company_name || ' ' || alias_name || ' ' || tax_id || ' ' || address)
-- FROM legacy_companies;

-- 查詢時輸入端也套用同一套正規化（實務上建議在後端完成正規化與跳脫，再以 bind variable 傳入）
SELECT company_id, SCORE(1) AS score
FROM company_search
WHERE CONTAINS(search_text, :query_expr, 1) > 0
ORDER BY SCORE(1) DESC
FETCH FIRST 20 ROWS ONLY;
```

### 歷史大表安全上線步驟

1. **先評估是不是真的需要**：如果舊表只有幾萬筆短欄位且查詢頻率不高，先實測原本 `LIKE '%...%'` 或前綴 B-tree 索引（`LIKE '台北%'`）是否已足夠；若是**幾十萬～數百萬筆**、或需要同時混搜「公司名 + 地址 + 統編 + 備註」，再導入 Oracle Text。
2. **抽樣實測斷詞**：從舊表抽 50～100 筆真實公司名與地址，實測 `CHINESE_LEXER`、`CHINESE_VGRAM_LEXER`、`WORLD_LEXER` 的命中率與誤中率，避免盲上。
3. **離峰安全建置歷史索引**：
   - **方案 A**：Oracle 19c 支援 `CREATE INDEX ... ONLINE`（只有開始與結束瞬間短暫鎖表，建置期間仍允許 DML），建議搭配較大的 `MEMORY` 與 `SYNC (MANUAL)` 離峰跑，避免與白天尖峰搶 CPU / I/O；建完後確認同步機制與 trigger 已就位，再追平 `CTX_USER_PENDING`（參考下方 SQL）。
   - **方案 B**：先啟動同步機制（或記下基準時間點）→ 分批把歷史資料回填進 `company_search` → 建好索引並 `SYNC_INDEX` 追平 → 再切換查詢流量（對舊表風險最低）。
4. **雙軌比對後再切換**：拿一批真實查詢詞比對舊 `LIKE` 與新 `CONTAINS` 的結果差異與耗時，確認關鍵案例沒有漏搜，再把查詢 API 切過去（建議保留開關方便必要時退回）。

```sql
-- 方案 A 歷史大表線上建索引（ONLINE 放在 PARAMETERS 外面）
CREATE INDEX idx_legacy_comp_fts
  ON legacy_companies(search_dummy)
  INDEXTYPE IS CTXSYS.CONTEXT
  ONLINE
  PARAMETERS (
    'DATASTORE     lg_comp_ds
     SECTION GROUP lg_comp_sec
     LEXER         lg_vgram_lexer
     STOPLIST      CTXSYS.EMPTY_STOPLIST
     MEMORY        128M
     SYNC (MANUAL)'
  );

-- 建置完補掛 trigger / 確認待處理佇列追平，再視寫入量調整為 SYNC (EVERY ...) 或定期排程
```

## 監控、排錯與上線清單

### 常用監控與診斷 SQL

```sql
-- 1. 查看目前還有多少筆資料排隊等同步（累積太多代表 sync 沒跑或太慢）
SELECT pnd_index_name, COUNT(*) AS pending_cnt, MIN(pnd_timestamp) AS oldest_ts
FROM ctx_user_pending
GROUP BY pnd_index_name;

-- 查看待同步明細
SELECT pnd_index_name, pnd_rowid, TO_CHAR(pnd_timestamp, 'YYYY-MM-DD HH24:MI:SS') AS ts
FROM ctx_user_pending
ORDER BY pnd_timestamp;

-- 2. 查看索引失敗紀錄（附件解析壞掉、資料異常都會記在這裡，不會讓 DML 失敗）
SELECT err_index_name,
       TO_CHAR(err_timestamp, 'YYYY-MM-DD HH24:MI:SS') AS ts,
       err_textkey,
       err_text
FROM ctx_user_index_errors
ORDER BY err_timestamp DESC;

-- 3. 查看索引狀態與基本資訊
SELECT index_name, status, domidx_status, domidx_opstatus
FROM user_indexes
WHERE index_type = 'DOMAIN';

-- 4. 手動立刻同步一次（可指定 memory，預設較小；大批量同步可調高如 '64M'）
BEGIN
  CTX_DDL.SYNC_INDEX(idx_name => 'IDX_ARTICLES_FTS', memory => '64M');
END;
/
```

`USER_INDEXES` 看到 `DOMIDX_STATUS != 'VALID'` 或 `DOMIDX_OPSTATUS != 'VALID'` 時，代表索引有異常（例如建索引途中失敗），要先看 `CTX_USER_INDEX_ERRORS` 查原因。

### 常見問題排查速查表

| 症狀 | 最常見原因 | 排查與解法 |
| --- | --- | --- |
| 剛 `INSERT` 完立刻搜不到 | 索引還沒 `SYNC` | 查 `CTX_USER_PENDING`；確認 `SYNC` 設定（手動就跑 `CTX_DDL.SYNC_INDEX`，要即時就評估 `SYNC (ON COMMIT)` / `TRANSACTIONAL`） |
| 搜中文一筆都查不到 | 忘記設中文 Lexer，用了預設的 `BASIC_LEXER` | 重建索引並指定 `CHINESE_LEXER`、`CHINESE_VGRAM_LEXER` 或 `WORLD_LEXER` |
| 搜某個專有名詞 / 產品代號找不到 | `CHINESE_LEXER` 字典切詞沒切開，或被停用詞濾掉 | 檢查 `STOPLIST`（可改 `EMPTY_STOPLIST` 測試）；若屬新詞/代號問題，評估改用 `CHINESE_VGRAM_LEXER` |
| 搜 `C++`、`A-B`、`OR` 噴 `DRG-50901` | 使用者輸入含保留字或特殊符號，沒跳脫 | 後端先將 `\` 轉 `\\`、`}` 轉 `}}`，再把每個詞包進 `{ ... }` 並用 bind variable 傳入 |
| 多欄位 `UPDATE` 標題後搜不到新標題 | 沒更新掛索引的 `dummy` 欄位 | 加 `BEFORE UPDATE OF ...` trigger，執行 `:NEW.search_dummy := :OLD.search_dummy;` |
| 設了 `MULTI_COLUMN_DATASTORE` + `ADD_FIELD_SECTION`，但一般搜尋搜不到 | `visible` 參數忘了設 `TRUE`（預設 `FALSE`） | 重建 section group 設 `visible => TRUE`，並重建索引 |
| `SYNC (EVERY ...)` 一直沒自動同步 | 帳號缺少 `CREATE JOB` 權限，或 Scheduler job 失敗 | 確認 `CREATE JOB` 權限，檢查 `USER_SCHEDULER_JOBS` / `USER_SCHEDULER_JOB_RUN_DETAILS` |
| 查詢隨時間越來越慢、索引越來越肥 | 頻繁 sync 產生 `$I` 碎片，或刪改資料沒清 | 定期跑 `CTX_DDL.OPTIMIZE_INDEX(..., 'FULL')`；高頻寫入環境啟用 `STAGE_ITAB` + `STAGE_ITAB_AUTO_OPT` |
| `STAGE_ITAB` 環境報 `ORA-08176` | 高併發寫入 + sync / 內部重組導致查詢遇缺乏可用 undo 的變更 | 依官方建議確認 `UNDO` tablespace 與 `UNDO_RETENTION` 足夠；錯開大量 sync 與長查詢或重試 |
| `CTX_DOC.SNIPPET` 報找不到文件 | 傳的是 PK 但沒設 `CTX_DOC.SET_KEY_TYPE('PRIMARY_KEY')` | 改傳 `ROWIDTOCHAR(ROWID)`，或先在 session 呼叫 `SET_KEY_TYPE('PRIMARY_KEY')` |

### 專案上線前檢查清單

- [ ] **確認環境與字元集**：`DBA_REGISTRY` 的 `CONTEXT` 為 `VALID`，`NLS_CHARACTERSET` 確認支援中文（優先 `AL32UTF8`）。
- [ ] **權限最小化**：已確認 `CTXAPP` / `CTX_DDL`（以及需要時的 `CTX_DOC`、`CREATE JOB`）。
- [ ] **實測中文斷詞**：用真實資料測試常見詞、專有名詞、中英混排，決定 `CHINESE_LEXER` / `CHINESE_VGRAM_LEXER` / `WORLD_LEXER` 與 `STOPLIST`。
- [ ] **多欄位確認**：若有 `MULTI_COLUMN_DATASTORE`，確認 `ADD_FIELD_SECTION(..., visible => TRUE)` 且已加上 `BEFORE UPDATE OF ...` trigger，實測 `INSERT` / `UPDATE` / `DELETE` 三種情境。
- [ ] **跳脫與防注入**：後端已對使用者輸入將 `\` 轉 `\\`、`}` 轉 `}}` 後包進 `{}` 隔離保留字，並使用 bind variable。
- [ ] **XSS 防護**：若有使用 `CTX_DOC.SNIPPET` 高亮，前端不會直接將未跳脫的原文當 HTML 渲染。
- [ ] **同步與碎片維護**：已決定 `SYNC` 策略（`EVERY` / `ON COMMIT` / `MANUAL`），高頻寫入評估 `STAGE_ITAB`，並排程 `OPTIMIZE_INDEX`（含 `maxtime`）。
- [ ] **監控告警**：已把 `CTX_USER_PENDING` 堆積數量、`CTX_USER_INDEX_ERRORS` 新增錯誤、`USER_INDEXES.DOMIDX_STATUS` 納入檢查。
- [ ] **確認部署腳本順序**：Preference / Section Group / Stoplist 建在 `CREATE INDEX` 之前；沒有對 `DR$` 表跑 `DBMS_STATS`。
- [ ] **混合查詢效能測試**：搭配實際的 `WHERE` 過濾條件、排序與分頁（`FETCH FIRST`），用接近正式環境的資料量跑過執行計畫（`FILTER BY` / `ORDER BY` 按需加入）。

### 官方參考文件

- [Oracle Text Application Developer's Guide (19c)](https://docs.oracle.com/en/database/oracle/oracle-database/19/ccapp/index.html)
- [Oracle Text Reference (19c)](https://docs.oracle.com/en/database/oracle/oracle-database/19/ccref/index.html)
- [JSON Developer's Guide — JSON Search Index (19c)](https://docs.oracle.com/en/database/oracle/oracle-database/19/adjsn/indexes-for-json-data.html)
