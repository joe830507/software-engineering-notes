# 動態規劃：區間、背包、狀態壓縮與樹形

> 四種狀態設計比較不直覺的 DP。共同的訣竅是**選對「最後一步」**與**安排對計算順序**。基本觀念與四步驟見〈動態規劃：基礎、線性與雙序列〉。

## 區間 DP

### 按長度由短到長算

狀態是「區間 [i, j] 的最佳解」，轉移是在區間內枚舉分割點 k，把大區間拆成兩個更短的。所以**一定要先算短區間**：外層迴圈是長度，不是左端點。

### 矩陣鏈乘法

矩陣乘法可以任意加括號，但成本差很多。矩陣 i 的維度是 `p[i−1] × p[i]`，枚舉最後一次相乘的位置 k：

```java
static long matrixChain(int[] p) {                    // p.length = 矩陣數 + 1
    int n = p.length - 1;
    long[][] dp = new long[n + 1][n + 1];
    for (int len = 2; len <= n; len++)                // 由短到長
        for (int i = 1, j = len; j <= n; i++, j++) {
            dp[i][j] = Long.MAX_VALUE;
            for (int k = i; k < j; k++)
                dp[i][j] = Math.min(dp[i][j],
                    dp[i][k] + dp[k + 1][j] + (long) p[i - 1] * p[k] * p[j]);
        }
    return dp[1][n];                                  // {10,30,5,60} → 4500（另一種括法是 27000）
}
```

O(n²) 個狀態、每個 O(n) 轉移，共 O(n³)。資料庫的 **join 順序最佳化**是同一類問題（經典做法是對資料表的子集合做 DP），資料表太多時改用啟發式。

### 戳氣球：反過來想最後一步

戳破 i 得到 `左鄰 × 自己 × 右鄰`。若枚舉「**第一顆**戳哪個」，戳完後左右兩邊變成相鄰，兩個子問題互相影響，無法拆開。

改成枚舉開區間 (i, j) 裡「**最後一顆**戳的 k」：那時 i 與 j 之間只剩 k，所以得分一定是 `v[i]·v[k]·v[j]`，而 (i, k) 與 (k, j) 被還沒破的 k 隔開，彼此獨立。

```java
static int burstBalloons(int[] a) {
    int n = a.length + 2;
    int[] v = new int[n];
    v[0] = v[n - 1] = 1;                              // 兩端補虛擬氣球
    System.arraycopy(a, 0, v, 1, a.length);
    int[][] dp = new int[n][n];
    for (int len = 2; len < n; len++)
        for (int i = 0, j = len; j < n; i++, j++)
            for (int k = i + 1; k < j; k++)
                dp[i][j] = Math.max(dp[i][j], dp[i][k] + dp[k][j] + v[i] * v[k] * v[j]);
    return dp[0][n - 1];                              // [3,1,5,8] → 167
}
```

## 背包

### 三種背包

容量 W、物品重 w 值 v，一維狀態 `dp[c]` = 容量 c 能得到的最大價值，轉移都是 `dp[c] = max(dp[c], dp[c − w] + v)`，**差別只在容量迴圈的方向**：

| 類型 | 每種可拿 | 容量迴圈 | 時間 |
|---|---|---|---|
| 0/1 | 1 件 | **由大到小** | O(nW) |
| 完全 | 無限 | **由小到大** | O(nW) |
| 多重 | cᵢ 件 | 拆成 1, 2, 4, …, 餘數 幾包後當 0/1 | O(W · Σ log cᵢ) |

```java
static int knapsack01(int[] w, int[] v, int cap) {
    int[] dp = new int[cap + 1];
    for (int i = 0; i < w.length; i++)
        for (int c = cap; c >= w[i]; c--)             // 由大到小：dp[c-w] 還是上一輪的值
            dp[c] = Math.max(dp[c], dp[c - w[i]] + v[i]);
    return dp[cap];
}
static int knapsackUnbounded(int[] w, int[] v, int cap) {
    int[] dp = new int[cap + 1];
    for (int i = 0; i < w.length; i++)
        for (int c = w[i]; c <= cap; c++)             // 由小到大：dp[c-w] 已含本輪，可重複拿
            dp[c] = Math.max(dp[c], dp[c - w[i]] + v[i]);
    return dp[cap];
}
```

**為什麼方向這麼重要？** 0/1 背包要的是「還沒考慮這件物品」時的 `dp[c − w]`。由大到小時，較小的格子還沒被本輪改過，是舊值；由小到大時它可能已經放過這件物品，等於又拿一次——剛好就是完全背包的語意。

多重背包的拆分：13 件拆成 1、2、4、6 四包，任意挑幾包可以湊出 0～13 的每個數量，而且不會超過。

### 變形

| 題目 | 對應 |
|---|---|
| 能否分成和相等的兩半 | 0/1 背包，`dp` 改成布林、容量 = 總和 / 2 |
| 湊到金額的最少硬幣數 | 完全背包，取 min |
| 湊到金額有幾種**組合** | 完全背包，取和，**外層物品、內層容量** |
| 湊到金額有幾種**排列** | 完全背包，取和，**外層容量、內層物品** |

```java
static int coinChangeWays(int[] coins, int amount) {  // 組合數：{1,2} 和 {2,1} 算一種
    int[] dp = new int[amount + 1];
    dp[0] = 1;
    for (int coin : coins)                            // 外層物品：硬幣的先後順序固定
        for (int c = coin; c <= amount; c++) dp[c] += dp[c - coin];
    return dp[amount];                                // coins {1,2,5}、5 → 4
}
static int coinChangeMin(int[] coins, int amount) {   // 湊不出回 −1
    int[] dp = new int[amount + 1];
    Arrays.fill(dp, amount + 1);                      // 比任何合法答案都大，又不會溢位
    dp[0] = 0;
    for (int coin : coins)
        for (int c = coin; c <= amount; c++) dp[c] = Math.min(dp[c], dp[c - coin] + 1);
    return dp[amount] > amount ? -1 : dp[amount];
}
```

求最大最小值時兩層迴圈可以互換；**求方案數時不行**。

### 偽多項式時間

O(nW) 看起來是多項式，但 W 是**數值**，輸入它只需要 log W 個位元。W 多一位數，時間就乘以 10，所以對輸入長度來說其實是指數。W = 10⁹ 時陣列根本開不出來——0/1 背包是 NP 完備問題（見〈NP 完備性與近似解〉）。

## 狀態壓縮 DP

### 用整數表示集合

需要記「哪些元素用過了」且 n ≤ 約 20 時，用 `int` 的位元表示集合：

| 操作 | 寫法 |
|---|---|
| 全集 | `(1 << n) - 1` |
| i 在不在 | `(mask >> i & 1) == 1` |
| 加入 i | `mask \| (1 << i)` |
| 移除 i | `mask & ~(1 << i)` |
| 元素個數 | `Integer.bitCount(mask)` |
| 枚舉非空子集 | `for (int s = mask; s > 0; s = (s - 1) & mask)` |

對所有 mask 各自枚舉子集，總計是 O(3ⁿ)：每個元素有「不在 mask」「在 mask 不在子集」「都在」三種狀態。

### 旅行推銷員（Held-Karp）

從城市 0 出發，每座城市恰好走一次再回來，求最短。暴力是 (n − 1)!；`dp[mask][u]` = 走過集合 mask、目前停在 u 的最短距離，O(n² · 2ⁿ)：

```java
static int tsp(int[][] d) {
    int n = d.length, full = 1 << n, inf = Integer.MAX_VALUE / 2;
    int[][] dp = new int[full][n];
    for (int[] row : dp) Arrays.fill(row, inf);
    dp[1][0] = 0;                                     // 只走過城市 0
    for (int mask = 1; mask < full; mask += 2)        // 奇數才包含城市 0
        for (int u = 0; u < n; u++) {
            if (dp[mask][u] >= inf) continue;
            for (int v = 0; v < n; v++)
                if ((mask >> v & 1) == 0) {
                    int next = mask | 1 << v;
                    dp[next][v] = Math.min(dp[next][v], dp[mask][u] + d[u][v]);
                }
        }
    int best = inf;
    for (int u = 0; u < n; u++) best = Math.min(best, dp[full - 1][u] + d[u][0]);
    return best;
}
```

n = 15 時約 737 萬次運算，暴力則是 14! ≈ 872 億。n = 20 還行，n = 30 就要改用近似或啟發式。mask 只會變大，所以由小到大掃就是正確的計算順序。

## 樹形 DP

### 後序走訪回傳多個狀態

子樹先算完，再由父節點合併。樹上的打家劫舍（父子不能同時選）讓每個節點回傳兩個值：

```java
record Node(int val, Node left, Node right) {}

static int robTree(Node root) {
    int[] r = robDfs(root);
    return Math.max(r[0], r[1]);
}
private static int[] robDfs(Node n) {                 // {不選 n, 選 n}
    if (n == null) return new int[2];
    int[] l = robDfs(n.left()), r = robDfs(n.right());
    return new int[]{
        Math.max(l[0], l[1]) + Math.max(r[0], r[1]),  // 不選：子節點隨意
        n.val() + l[0] + r[0]                         // 選：子節點都不能選
    };
}
```

一趟 O(n)。同樣的寫法可以解樹的直徑（回傳深度，順便更新左右深度和）、最大路徑和、最小點覆蓋。

「每個節點當根的答案」不要跑 n 次：先算好以某節點為根的答案，再由父到子推算「把根移過去」的變化（換根 DP），仍是 O(n)。

退化成鏈的樹會讓遞迴深達 n 層；節點數很大時改成先取得走訪順序，再倒著迭代。

## 面試速查

**Q：0/1 背包壓成一維為什麼要倒著掃？**
確保 `dp[c − w]` 是還沒放過這件物品的舊值，否則同一件會被拿好幾次。

**Q：組合數與排列數的迴圈差在哪？**
外層物品 → 組合（固定物品順序）；外層容量 → 排列（每個容量都重新考慮最後一枚是誰）。

**Q：戳氣球為什麼要枚舉最後一顆？**
最後一顆戳的時候左右鄰居固定是區間邊界，兩側子問題才獨立。

**Q：背包 O(nW) 是多項式時間嗎？**
不是，是偽多項式：W 是數值大小，不是輸入長度。

**Q：什麼時候想到狀態壓縮？**
n ≤ 20 左右，而且需要記住「哪些用過了」。
