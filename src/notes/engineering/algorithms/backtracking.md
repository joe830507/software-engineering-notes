# 回溯法

> 回溯 = 在**決策樹**上做 DFS：每一層做一個選擇，走不通就撤銷、換下一個。複雜度天生是指數或階乘級，所以重點永遠是**剪枝**。

## 模板

### 選擇、探索、撤銷

```java
static List<List<Integer>> subsets(int[] a) {
    List<List<Integer>> res = new ArrayList<>();
    subsets(a, 0, new ArrayList<>(), res);
    return res;
}
private static void subsets(int[] a, int start, List<Integer> path, List<List<Integer>> res) {
    res.add(new ArrayList<>(path));                   // ★ 一定要複製，path 之後還會變
    for (int i = start; i < a.length; i++) {
        path.add(a[i]);                               // 選擇
        subsets(a, i + 1, path, res);                 // 探索
        path.remove(path.size() - 1);                 // 撤銷
    }
}
```

`[1,2,3]` 的決策樹，每個節點都是一個答案：

```text
[]
├─ 1
│  ├─ 1,2
│  │  └─ 1,2,3
│  └─ 1,3
├─ 2
│  └─ 2,3
└─ 3
```

### 五種題型差在哪

| 題型 | 順序算不同解？ | 可重複選？ | 怎麼控制 | 最壞量級 |
|---|---|---|---|---|
| 子集 | 否 | 否 | 下一層從 `i + 1` 開始；每個節點都收 | O(n · 2ⁿ) |
| 組合總和 | 否 | 是 | 下一層從 `i` 開始 | 指數，看目標值 ÷ 最小值 |
| 全排列 | 是 | 否 | `used[]`，每層都從 0 開始；只收葉子 | O(n · n!) |
| N 皇后 | 逐列放 | — | 欄、兩條對角線的佔用表 | O(n!) 級 |
| 數獨 | 逐格填 | — | 列、行、宮的佔用表 | 9^空格數（剪枝後很小） |

`start` 的用意是規定「只能往後選」，讓 `[2,3]` 和 `[3,2]` 只出現一次。

## 剪枝

### 三種剪枝

| 種類 | 作法 | 例子 |
|---|---|---|
| **可行性** | 一違反限制就停 | N 皇后同欄或同對角線 |
| **界限** | 證明這條路不可能更好就停 | 組合總和排序後，剩餘值 < 目前候選就 `break` |
| **去重** | 同一層不選相同的值 | 排序後 `i > start && a[i] == a[i−1]` 就跳過 |

```java
static List<List<Integer>> combinationSum2(int[] a, int target) {   // 每個元素用一次，a 含重複正數
    Arrays.sort(a);
    List<List<Integer>> res = new ArrayList<>();
    combine(a, 0, target, new ArrayList<>(), res);
    return res;
}
private static void combine(int[] a, int start, int remain, List<Integer> path, List<List<Integer>> res) {
    if (remain == 0) { res.add(new ArrayList<>(path)); return; }
    for (int i = start; i < a.length; i++) {
        if (a[i] > remain) break;                     // 界限剪枝：後面只會更大
        if (i > start && a[i] == a[i - 1]) continue;  // 去重：同一層的相同值只試第一個
        path.add(a[i]);
        combine(a, i + 1, remain - a[i], path, res);
        path.remove(path.size() - 1);
    }
}
```

**`i > start` 而不是 `i > 0`**：`[1,1,6]` 目標 8，答案 `1,1,6` 需要在**不同層**各選一個 1；`i > start` 只擋同一層的重複，寫成 `i > 0` 會漏掉這組解。

### 全排列含重複值

```java
static List<List<Integer>> permuteUnique(int[] a) {
    Arrays.sort(a);
    List<List<Integer>> res = new ArrayList<>();
    permute(a, new boolean[a.length], new ArrayList<>(), res);
    return res;
}
private static void permute(int[] a, boolean[] used, List<Integer> path, List<List<Integer>> res) {
    if (path.size() == a.length) { res.add(new ArrayList<>(path)); return; }
    for (int i = 0; i < a.length; i++) {
        if (used[i] || (i > 0 && a[i] == a[i - 1] && !used[i - 1])) continue;
        used[i] = true; path.add(a[i]);
        permute(a, used, path, res);
        path.remove(path.size() - 1); used[i] = false;
    }
}
```

`!used[i − 1]` 的意思是「相同的值必須照順序使用」：前一個相同值還沒用就想用後一個，代表是同一層的重複分支。

## 限制滿足問題

### N 皇后

逐列放置，所以同列不會衝突；同一條「左上到右下」對角線 `row − col` 相同，「右上到左下」則是 `row + col` 相同。三張佔用表讓檢查變成 O(1)：

```java
static int nQueens(int n) {
    return place(0, n, new boolean[n], new boolean[2 * n], new boolean[2 * n]);
}
private static int place(int r, int n, boolean[] col, boolean[] d1, boolean[] d2) {
    if (r == n) return 1;
    int count = 0;
    for (int c = 0; c < n; c++) {
        int a = r - c + n, b = r + c;
        if (col[c] || d1[a] || d2[b]) continue;
        col[c] = d1[a] = d2[b] = true;
        count += place(r + 1, n, col, d1, d2);
        col[c] = d1[a] = d2[b] = false;
    }
    return count;                                     // n = 8 → 92
}
```

### 數獨

找到**一個**解就要停，所以遞迴回傳 `boolean`，成功時一路 `return true` 不再撤銷：

```java
static boolean solve(char[][] b) {                    // '.' 為空格
    int[] rows = new int[9], cols = new int[9], boxes = new int[9];   // 位元遮罩：第 v 位代表 v 已用
    for (int r = 0; r < 9; r++) for (int c = 0; c < 9; c++)
        if (b[r][c] != '.') {
            int bit = 1 << (b[r][c] - '0');
            rows[r] |= bit; cols[c] |= bit; boxes[r / 3 * 3 + c / 3] |= bit;
        }
    return fill(b, rows, cols, boxes);
}
private static boolean fill(char[][] b, int[] rows, int[] cols, int[] boxes) {
    int br = -1, bc = -1, best = 10, avail = 0;
    for (int r = 0; r < 9; r++) for (int c = 0; c < 9; c++)
        if (b[r][c] == '.') {                         // 先填候選數最少的格子
            int free = 0x3FE & ~(rows[r] | cols[c] | boxes[r / 3 * 3 + c / 3]);
            if (Integer.bitCount(free) < best) { best = Integer.bitCount(free); br = r; bc = c; avail = free; }
        }
    if (br < 0) return true;                          // 沒有空格了
    int box = br / 3 * 3 + bc / 3;
    for (int f = avail; f != 0; f &= f - 1) {
        int bit = f & -f;
        rows[br] |= bit; cols[bc] |= bit; boxes[box] |= bit;
        b[br][bc] = (char) ('0' + Integer.numberOfTrailingZeros(bit));
        if (fill(b, rows, cols, boxes)) return true;
        rows[br] ^= bit; cols[bc] ^= bit; boxes[box] ^= bit;
        b[br][bc] = '.';
    }
    return false;
}
```

「先處理選擇最少的」是限制滿足問題最有效的啟發式：越早碰到矛盾，剪掉的子樹越大。

### 陷阱

- **忘了複製**：`res.add(path)` 加進去的是同一個 `List`，最後全部變成空的。
- **撤銷不完整**：改了幾個狀態就要還原幾個，順序與選擇時相反。
- **`path.remove(int)` 與 `remove(Object)`**：`List<Integer>` 呼叫 `remove(1)` 是刪索引 1，不是刪值 1。
- **字串當 path**：`dfs(path + c)` 不用撤銷但每步複製；長字串改用 `StringBuilder` 加 `setLength`。
- **其實可以用 DP**：只問「有幾種」或「最少幾個」而不用列出每一組，且狀態會重複時，改用動態規劃。

### 實務對照

排班、排課、設定組合測試、正規表示式引擎都是回溯。**正規表示式的 ReDoS** 就是回溯爆炸：`(a+)+$` 遇到 `aaaa…b` 會嘗試指數多種切法；對外部輸入要限制長度，或改用不回溯的引擎（RE2）。套件版本解析同樣是限制滿足問題，一般情形是 NP 完備的（見〈NP 完備性與近似解〉）。

## 面試速查

**Q：回溯和 DFS 差在哪？**
回溯是 DFS 走在「決策樹」上，並且會撤銷共用狀態；一般圖的 DFS 標記走過後通常不還原。

**Q：去重為什麼要先排序？**
排序後相同值相鄰，才能用 `a[i] == a[i−1]` 判斷同層重複。

**Q：如何分析回溯的複雜度？**
節點數 × 每個節點的工作。子集 2ⁿ 個節點、每次複製 O(n)，所以是 O(n · 2ⁿ)。剪枝通常只降低實際耗時，不改變最壞量級。
