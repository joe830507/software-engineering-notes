# 前綴和、樹狀陣列與線段樹

> 同一個問題：陣列上做很多次「查一段區間」與「改值」。暴力是 O(n·q)，選哪個結構取決於**改不改、改一點還是改一段、運算能不能反推**。

## 選型

| 結構 | 單點修改 | 區間修改 | 區間查詢 | 運算限制 |
|---|---|---|---|---|
| 直接掃描 | O(1) | O(n) | O(n) | 無 |
| **前綴和** | O(n) 重建 | O(n) 重建 | **O(1)** | 可逆（加法、XOR） |
| **差分陣列** | O(1) | **O(1)** | O(n) 還原後才能查 | 可逆 |
| **樹狀陣列** | O(log n) | 搭配差分 | O(log n) | 可逆 |
| **線段樹**（懶標記） | O(log n) | O(log n) | O(log n) | 只要有結合律（最大、最小、GCD 也行） |

決策：

1. 資料不變 → 前綴和。
2. 一堆區間加減，最後才查一次 → 差分。
3. 邊改邊查、求和 → 樹狀陣列（程式短、常數小）。
4. 邊改邊查、求最大最小，或區間修改 → 線段樹。

**可逆**的意思是能用減的：`[l, r]` 的和 = 前 r 個 − 前 l−1 個。最大值不行，知道前 r 個的最大值無法扣掉前面一段。

## 前綴和與差分

### 前綴和

多留一格 `p[0] = 0`，查詢就不用特判 `l == 0`：

```java
static long[] prefix(int[] a) {
    long[] p = new long[a.length + 1];                // 用 long，累加很容易溢位
    for (int i = 0; i < a.length; i++) p[i + 1] = p[i] + a[i];
    return p;
}
static long rangeSum(long[] p, int l, int r) { return p[r + 1] - p[l]; }   // 閉區間 [l, r]
```

二維用容斥：矩形和 = 大矩形 − 上面 − 左邊 + 左上（被扣了兩次）：

```text
P[r+1][c+1] = P[r][c+1] + P[r+1][c] − P[r][c] + A[r][c]
sum(r1,c1,r2,c2) = P[r2+1][c2+1] − P[r1][c2+1] − P[r2+1][c1] + P[r1][c1]
```

### 前綴和加雜湊表：和為 K 的子陣列

`p[j] − p[i] = K`，所以掃到 j 時，只要問「之前有幾個前綴和等於 `p[j] − K`」。**含負數也能用**，這是滑動視窗做不到的：

```java
static int subarraySum(int[] a, int k) {
    Map<Long, Integer> seen = new HashMap<>(Map.of(0L, 1));    // 空前綴，處理從頭開始的子陣列
    long sum = 0;
    int count = 0;
    for (int x : a) {
        sum += x;
        count += seen.getOrDefault(sum - k, 0);                // 先查再放
        seen.merge(sum, 1, Integer::sum);
    }
    return count;                                              // [1,1,1]、2 → 2
}
```

變形：和能被 k 整除（存餘數，負數要先轉正）、0 與 1 數量相等的最長子陣列（0 當 −1，存最早出現的位置）。

### 差分陣列

前綴和的反運算。整段 `[l, r]` 加 Δ，只要在起點 +Δ、終點的下一格 −Δ，最後做一次前綴和還原：

```java
static int[] applyRangeAdds(int n, int[][] ops) {     // ops: {l, r, delta}
    int[] d = new int[n + 1];                         // 多一格，r + 1 不用檢查越界
    for (int[] op : ops) { d[op[0]] += op[2]; d[op[1] + 1] -= op[2]; }
    int[] a = new int[n];
    for (int i = 0, cur = 0; i < n; i++) a[i] = cur += d[i];
    return a;
}
```

航班訂位、同時在線人數、會議室尖峰都是這個形狀。座標太大（例如時間戳記）時改用 `TreeMap` 存變化點，就成了**掃描線**。

## 樹狀陣列

### 用二進位決定管轄範圍

`lowbit(x) = x & −x` 取出最右邊的 1。`tree[i]` 管「結尾在 i、長度 lowbit(i)」的一段（索引從 1 開始）：

```text
i        1      2      3      4      5      6      7      8
管轄   [1,1]  [1,2]  [3,3]  [1,4]  [5,5]  [5,6]  [7,7]  [1,8]
```

- **查詢前 7 個**：7 → 6 → 4 → 0，加總 [7,7]、[5,6]、[1,4]，不重疊又剛好拼滿。每次拿掉最右邊的 1。
- **修改位置 3**：3 → 4 → 8，更新所有包含 3 的區段。每次加上 lowbit。

```java
static class Fenwick {
    private final long[] t;
    Fenwick(int[] a) {                                // O(n) 建立
        t = new long[a.length + 1];
        for (int i = 1; i < t.length; i++) {
            t[i] += a[i - 1];
            int p = i + (i & -i);
            if (p < t.length) t[p] += t[i];           // 只往上傳給直接的父節點
        }
    }
    void add(int i, long delta) {                     // i 為 0-based
        for (int x = i + 1; x < t.length; x += x & -x) t[x] += delta;
    }
    long sum(int i) {                                 // 前 i 個的和，sum(0) = 0
        long s = 0;
        for (int x = i; x > 0; x -= x & -x) s += t[x];
        return s;
    }
    long range(int l, int r) { return sum(r + 1) - sum(l); }
}
```

**一定要 1-based**：`lowbit(0) = 0`，從 0 開始更新會原地無窮迴圈。

`add` 是加上**差值**，要「設為新值」得先算 `新值 − 舊值`，所以通常另外保留原陣列。

### 延伸

- **區間加、單點查**：對差分陣列建樹狀陣列；區間加變成兩次 `add`，單點值就是前綴和。
- **區間加、區間查**：維護 `D[j]` 與 `j·D[j]` 兩棵。
- **數逆序對**：值離散化後由右往左掃，查「目前已出現、比我小的有幾個」。
- **即時排名**：以分數為索引計數，「比我高的人數」就是一次前綴查詢。

## 線段樹

### 結構

每個節點代表一段區間，左右子各管一半，葉子是單一元素。一個查詢區間最多被拆成 O(log n) 個現成的節點。

陣列實作時節點 i 的子節點是 `2i` 與 `2i + 1`，**要開 4n**：n 不是 2 的冪時底層有空洞，例如 n = 6 時編號會用到 13，開 2n 就越界。

### 懶標記

整段加值時不必改到每片葉子：節點的區間完全被涵蓋時，更新它自己並記一筆「**還沒告訴子孫的債**」，之後真的要往下走才發下去。

```java
static class SegTree {                                // 區間加、區間最大值
    private final long[] max, lazy;
    private final int n;
    SegTree(int[] a) {
        n = a.length; max = new long[4 * n]; lazy = new long[4 * n];
        build(a, 1, 0, n - 1);
    }
    private void build(int[] a, int o, int l, int r) {
        if (l == r) { max[o] = a[l]; return; }
        int m = (l + r) >>> 1;
        build(a, 2 * o, l, m); build(a, 2 * o + 1, m + 1, r);
        max[o] = Math.max(max[2 * o], max[2 * o + 1]);
    }
    private void apply(int o, long d) { max[o] += d; lazy[o] += d; }
    private void push(int o) {
        if (lazy[o] == 0) return;
        apply(2 * o, lazy[o]); apply(2 * o + 1, lazy[o]);
        lazy[o] = 0;
    }
    void add(int l, int r, long d) { add(1, 0, n - 1, l, r, d); }
    private void add(int o, int nl, int nr, int l, int r, long d) {
        if (r < nl || nr < l) return;
        if (l <= nl && nr <= r) { apply(o, d); return; }     // 完全涵蓋：記帳就好
        push(o);                                             // 要往下走，先還債
        int m = (nl + nr) >>> 1;
        add(2 * o, nl, m, l, r, d); add(2 * o + 1, m + 1, nr, l, r, d);
        max[o] = Math.max(max[2 * o], max[2 * o + 1]);
    }
    long query(int l, int r) { return query(1, 0, n - 1, l, r); }
    private long query(int o, int nl, int nr, int l, int r) {
        if (r < nl || nr < l) return Long.MIN_VALUE;         // 不影響 max 的單位元素
        if (l <= nl && nr <= r) return max[o];
        push(o);
        int m = (nl + nr) >>> 1;
        return Math.max(query(2 * o, nl, m, l, r), query(2 * o + 1, m + 1, nr, l, r));
    }
}
```

改成別的運算要動三個地方：

| 運算 | 合併 | 套用「加 d」 | 不相交時回傳 |
|---|---|---|---|
| 最大值 | max | `+ d` | 負無限大 |
| 最小值 | min | `+ d` | 正無限大 |
| 總和 | + | `+ d × 區間長度` | 0 |

**同時有「加」與「設為」兩種標記**時，必須定好順序：新的「設為」會蓋掉之前的「加」。

### 陷阱

- 查詢與修改往下走前都要 `push`，漏掉一個就會讀到舊值。
- 求和忘了乘區間長度。
- 不相交時回傳 0 去求最小值，答案會變成 0。

### 實務對照

- **預先彙總**：監控系統把分鐘資料再彙整成小時、日，查長區間時用大塊、兩端用小塊拼起來——和線段樹拆區間是同一個想法。
- **資料倉儲的累計欄位**：`SUM(...) OVER (ORDER BY ...)` 就是前綴和。
- 一般後端很少手刻線段樹，資料在資料庫裡就用索引與彙總表；記憶體內的即時計算（風控額度、撮合深度、遊戲伺服器）才會用到。

## 面試速查

**Q：前綴和與差分的關係？**
互為反運算：前綴和讓查詢變 O(1)，差分讓區間修改變 O(1)。

**Q：樹狀陣列和線段樹怎麼選？**
求和、單點修改用樹狀陣列，短又快；要最大最小或區間修改加懶標記用線段樹。

**Q：樹狀陣列為什麼不能求任意區間的最大值？**
它靠兩個前綴相減，最大值沒有反運算。

**Q：線段樹為什麼開 4n？**
n 不是 2 的冪時最底層有空洞，最大編號可能超過 2n，但一定小於 4n。

**Q：和為 K 的子陣列為什麼不用滑動視窗？**
有負數時沒有單調性；前綴和加雜湊表不需要單調。
