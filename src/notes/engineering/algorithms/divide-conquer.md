# 分治法

> 把問題切成**彼此獨立**的小問題，各自解完再合併。遞迴式與主定理見〈漸進分析、攤還分析與主定理〉；合併排序與快速排序是最典型的分治，見〈排序〉。

## 觀念

### 三個步驟

1. **分解**：切成 a 個規模約 n/b 的同型子問題。
2. **解決**：夠小就直接算，否則遞迴。
3. **合併**：用子問題的答案組出原問題的答案，成本 f(n)。

`T(n) = a·T(n/b) + f(n)` 直接告訴你怎麼加速：**減少子問題數量 a**（Karatsuba、Strassen），或**降低合併成本 f(n)**（最近點對）。

### 四種設計範式怎麼分

| 範式 | 子問題關係 | 決策方式 | 典型成本 | 例子 |
|---|---|---|---|---|
| 分治 | 獨立、不重疊 | 全部解完再合併 | O(log n)～O(n log n) | 合併排序、快速冪 |
| 回溯 | 狀態樹的分支 | 嘗試、失敗就撤銷 | 指數或階乘 | 排列、N 皇后、數獨 |
| 貪婪 | 只剩一個子問題 | 當下最好，不反悔 | O(n log n)（多半先排序） | 區間排程、霍夫曼 |
| 動態規劃 | **大量重疊** | 查表比較所有選項 | 多項式 | 背包、編輯距離 |

判斷順序：子問題會重複嗎？會 → DP。不會，但要列出所有解 → 回溯。能證明局部最好就是全域最好 → 貪婪。

## 數學類

### 快速冪

`aⁿ = (a^(n/2))²`，奇數時再多乘一個 a。每次指數減半、只遞迴**一次**，所以是 O(log n)。迭代寫法見〈漸進分析、攤還分析與主定理〉的 `powMod`。

- RSA、Diffie-Hellman 的模冪就是它（`BigInteger.modPow`；密碼學實作還要防時序攻擊，不要自己寫）。
- 同一招可以套在任何滿足結合律的運算上，例如**矩陣快速冪**把線性遞推（費氏數列、固定步數的路徑數）降到 O(k³ log n)。

### Karatsuba 大數乘法

把兩個 n 位數各切成高低兩半：`X = X₁·B + X₀`、`Y = Y₁·B + Y₀`。直接展開要 4 次半長乘法，仍是 O(n²)。Karatsuba 只用 **3 次**：

```text
z2 = X1·Y1
z0 = X0·Y0
z1 = (X1 + X0)·(Y1 + Y0) − z2 − z0      ← 恰好等於 X1·Y0 + X0·Y1
XY = z2·B² + z1·B + z0
```

用幾次便宜的加減換掉一次昂貴的乘法：`T(n) = 3T(n/2) + O(n) = O(n^1.585)`。

```java
static BigInteger karatsuba(BigInteger x, BigInteger y) {     // x、y ≥ 0
    int n = Math.max(x.bitLength(), y.bitLength());
    if (n <= 2048) return x.multiply(y);                      // 夠小就用直式乘法
    int half = n / 2;
    BigInteger mask = BigInteger.ONE.shiftLeft(half).subtract(BigInteger.ONE);
    BigInteger x1 = x.shiftRight(half), x0 = x.and(mask);
    BigInteger y1 = y.shiftRight(half), y0 = y.and(mask);
    BigInteger z2 = karatsuba(x1, y1), z0 = karatsuba(x0, y0);
    BigInteger z1 = karatsuba(x1.add(x0), y1.add(y0)).subtract(z2).subtract(z0);
    return z2.shiftLeft(2 * half).add(z1.shiftLeft(half)).add(z0);
}
```

JDK 的 `BigInteger.multiply` 內部已經依長度自動切換直式、Karatsuba、Toom-Cook，所以實務上直接用它。

**Strassen 矩陣乘法**是同一個想法：分塊後把 8 次子矩陣乘法減成 7 次，O(n³) → O(n^2.807)。但加法多、常數大、數值穩定性較差，只有很大的矩陣才划算，切到夠小就換回一般乘法。

## 幾何類

### 最近點對

平面上 n 個點，找距離最小的兩點。暴力 O(n²)，分治 O(n log n)：

1. 依 x 排序，從中位數切成左右兩半，各自遞迴得到 d_L、d_R，令 `d = min(d_L, d_R)`。
2. 跨越中線的更近點對，兩點都必須在中線左右各 d 的**條帶**內。
3. 條帶內依 y 排序，每個點只需要往後看 **y 差小於 d** 的點。

**為什麼每個點最多看 7 個？** 考慮寬 2d、高 d 的矩形，切成 8 個邊長 d/2 的小方格，每格對角線約 0.707d < d。同一格的兩點必在中線同側，而同側的點距離至少 d，所以每格最多一點：扣掉自己，最多 7 個。合併因此是 O(n)。

```java
record Pt(double x, double y) {}

static double closestPair(Pt[] pts) {                          // 少於 2 點回無限大
    Pt[] p = pts.clone();
    Arrays.sort(p, Comparator.comparingDouble(Pt::x));
    return closest(p, new Pt[p.length], 0, p.length);
}
private static double closest(Pt[] p, Pt[] tmp, int lo, int hi) {   // [lo, hi)，回傳後依 y 有序
    if (hi - lo < 2) return Double.POSITIVE_INFINITY;
    int mid = (lo + hi) >>> 1;
    double midX = p[mid].x();
    double d = Math.min(closest(p, tmp, lo, mid), closest(p, tmp, mid, hi));
    for (int k = lo, i = lo, j = mid; k < hi; k++)              // 依 y 合併，順便排序
        tmp[k] = j >= hi || (i < mid && p[i].y() <= p[j].y()) ? p[i++] : p[j++];
    System.arraycopy(tmp, lo, p, lo, hi - lo);
    int m = 0;
    for (int k = lo; k < hi; k++) {
        if (Math.abs(p[k].x() - midX) >= d) continue;
        for (int q = m - 1; q >= 0 && p[k].y() - tmp[q].y() < d; q--)
            d = Math.min(d, Math.hypot(p[k].x() - tmp[q].x(), p[k].y() - tmp[q].y()));
        tmp[m++] = p[k];                                        // tmp 前段借來放條帶
    }
    return d;
}
```

重點在「借合併排序順便按 y 排好」；若每層都重新排序條帶，會變成 O(n log² n)。

### 陷阱

- **切分要真的縮小**：`[lo, mid]` 與 `[mid + 1, hi]` 搭配往下取整才不會無限遞迴。
- **遞迴到 1 太浪費**：小區段換成簡單演算法（插入排序、直式乘法）通常更快。
- **子問題其實會重複**：樸素費氏也是「切成兩個」，但大量重疊，要改用 DP。

### 實務對照

- **MapReduce／Spark**：分區各自計算、shuffle 後合併，就是分散式的分治。合併函式要滿足結合律，才能任意切分。
- **`ForkJoinPool` 與 parallel stream**：分治加工作竊取。只適合 CPU 密集、可獨立切分的工作，別在裡面做阻塞 I/O。

## 面試速查

**Q：分治和動態規劃的差別？**
都拆子問題；分治的子問題互相獨立，DP 的子問題大量重疊所以要記住答案。

**Q：Karatsuba 快在哪？**
把 4 次遞迴乘法減成 3 次，用加減法補回交叉項，O(n²) 變成 O(n^1.585)。

**Q：最近點對為什麼合併是 O(n)？**
條帶內每個點只需要跟常數個鄰居比，前提是條帶已按 y 排好。
