# 排序

> 重點不是背九種寫法，而是知道**每種排序靠什麼換到它的速度**，以及穩定性、額外空間、最壞情況這三個選型條件。堆積排序需要先懂堆積，放在〈堆積、Trie 與併查集〉。

## 總覽與選型

### 比較表

| 排序 | 最好 | 平均 | 最壞 | 輔助空間 | 穩定 |
|---|---|---|---|---|---|
| 選擇 | Θ(n²) | Θ(n²) | Θ(n²) | O(1) | 否 |
| 插入 | Θ(n) | Θ(n²) | Θ(n²) | O(1) | 是 |
| 氣泡（含提早結束） | Θ(n) | Θ(n²) | Θ(n²) | O(1) | 是 |
| 希爾（Knuth 間隔） | O(n log n) | 視間隔，經驗約 n^1.25 | O(n^1.5) | O(1) | 否 |
| 合併 | Θ(n log n)¹ | Θ(n log n) | Θ(n log n) | Θ(n) | 是 |
| 快速（隨機基準） | Θ(n log n)² | Θ(n log n) | O(n²) | 堆疊平均 O(log n) | 否 |
| 堆積 | O(n log n) | Θ(n log n) | Θ(n log n) | O(1) | 否 |
| 計數（值域 k） | Θ(n + k) | Θ(n + k) | Θ(n + k) | Θ(n + k) | 是 |
| 桶（k 個桶） | Θ(n + k) | Θ(n + k)（均勻分布） | 看桶內排序 | Θ(n + k) | 看桶內排序 |
| 基數（d 位、基數 b） | Θ(d(n + b)) | Θ(d(n + b)) | Θ(d(n + b)) | Θ(n + b) | 是 |

¹ 加上「兩半已經有序就跳過合併」可到 Θ(n)。² 三向切分遇到全部相同的值是 Θ(n)。

### 穩定性

**穩定**：鍵值相同的元素，排序後保持原本的先後。多欄位排序就靠它：先依姓名排，再**穩定地**依部門排，同部門內仍按姓名排列。

選擇排序為什麼不穩定：`[5a, 5b, 2]` 第一輪把 `5a` 和 `2` 交換，得到 `[2, 5b, 5a]`，兩個 5 顛倒了。**長距離交換**是不穩定的常見來源，快速、希爾、堆積排序都一樣。

### Java 用哪一種

| 呼叫 | 演算法 | 原因 |
|---|---|---|
| `Arrays.sort(int[])` 等基本型別 | 雙軸快速排序，小區段用插入排序，切分太深時改用堆積排序 | 基本型別沒有「相同但不同的兩個物件」，不需要穩定 |
| `Arrays.sort(Object[])`、`List.sort` | TimSort（合併＋插入，利用既有的有序片段） | 物件排序**保證穩定** |

所以在 Java 裡不必手刻通用排序；手刻的價值在於**改造它的中間步驟**：合併時數逆序對、切分時找第 K 大、計數排序處理小值域。

## 基礎排序

### 三種 O(n²)

- **選擇**：每輪挑出剩餘最小的換到前面。比較次數固定 `n(n−1)/2`，但交換最多 n − 1 次，適合寫入很貴的場合。
- **插入**：左邊維持有序，把新元素往左塞到定位，像整理撲克牌。
- **氣泡**：相鄰比較交換，一整輪沒有交換就提早結束。教學用，實務上插入排序全面優於它。

```java
static void insertionSort(int[] a) {
    for (int i = 1; i < a.length; i++) {
        int x = a[i], j = i - 1;
        while (j >= 0 && a[j] > x) a[j + 1] = a[j--];   // 用 > 不用 >=，才會穩定
        a[j + 1] = x;
    }
}
```

插入排序的成本是 `O(n + 逆序對數)`，所以對**幾乎有序**或很短的陣列非常快，這正是各家函式庫在小區段切換成它的原因。

### 希爾排序

插入排序每次只移動一格，最小值在最右邊就要走 n − 1 步。希爾排序先用大間隔做插入排序，讓元素大步跳到附近，再縮小間隔到 1 收尾：

```java
static void shellSort(int[] a) {
    int gap = 1;
    while (gap < a.length / 3) gap = 3 * gap + 1;       // Knuth：1, 4, 13, 40…
    for (; gap > 0; gap /= 3)
        for (int i = gap; i < a.length; i++) {
            int x = a[i], j = i;
            while (j >= gap && a[j - gap] > x) { a[j] = a[j - gap]; j -= gap; }
            a[j] = x;
        }
}
```

不需要額外空間也不用遞迴，嵌入式環境偶爾會用；一般後端用不到。

## 合併與快速排序

### 合併排序與逆序對

對半切到剩一個元素，再把兩個有序的半邊合併。逆序對是 `i < j` 但 `a[i] > a[j]` 的配對數，衡量「多亂」；暴力要 O(n²)，借合併的過程可以順便算出來：

```java
static long countInversions(int[] a) {                  // 副作用：a 會被排好
    return mergeSort(a, new int[a.length], 0, a.length - 1);
}
private static long mergeSort(int[] a, int[] tmp, int lo, int hi) {
    if (lo >= hi) return 0;
    int mid = (lo + hi) >>> 1;
    long inv = mergeSort(a, tmp, lo, mid) + mergeSort(a, tmp, mid + 1, hi);
    if (a[mid] <= a[mid + 1]) return inv;               // 已經有序，跳過合併
    System.arraycopy(a, lo, tmp, lo, hi - lo + 1);
    for (int k = lo, i = lo, j = mid + 1; k <= hi; k++) {
        if (i > mid) a[k] = tmp[j++];
        else if (j > hi || tmp[i] <= tmp[j]) a[k] = tmp[i++];   // <= 維持穩定
        else {
            inv += mid - i + 1;                         // 左半剩下的全都大於 tmp[j]
            a[k] = tmp[j++];
        }
    }
    return inv;                                         // [2,4,1,3,5] → 3
}
```

關鍵在 `inv += mid - i + 1`：左半已經遞增，`tmp[i]` 比 `tmp[j]` 大，那 `tmp[i..mid]` 全部都比它大，一次數完。

合併排序的實務價值還有：最壞也是 O(n log n)、穩定、只需要循序存取——所以**外部排序**（資料大於記憶體）與鏈結串列排序都用它。

### 快速排序

挑一個基準值，把小的放左邊、大的放右邊，再各自遞迴。工作全在「切」，不需要合併。

| 問題 | 症狀 | 對策 |
|---|---|---|
| 固定選頭或尾當基準 | 輸入已排序時每次只排除一個，O(n²) 且遞迴 n 層 | **隨機基準** |
| 大量重複值 | 二向切分嚴重失衡或重複處理相同值 | **三向切分** |
| 遞迴太深 | 堆疊溢位 | 只遞迴**較小**的一側，另一側用迴圈，深度保證 O(log n) |

```java
static void quickSort3(int[] a, int lo, int hi) {
    while (lo < hi) {
        int p = a[ThreadLocalRandom.current().nextInt(lo, hi + 1)];
        int lt = lo, i = lo, gt = hi;                   // [lo,lt) < p、[lt,i) = p、(gt,hi] > p
        while (i <= gt) {
            if (a[i] < p) swap(a, lt++, i++);
            else if (a[i] > p) swap(a, i, gt--);        // 換過來的還沒看過，i 不動
            else i++;
        }
        if (lt - lo < hi - gt) { quickSort3(a, lo, lt - 1); lo = gt + 1; }
        else                   { quickSort3(a, gt + 1, hi); hi = lt - 1; }
    }
}
private static void swap(int[] a, int i, int j) { int t = a[i]; a[i] = a[j]; a[j] = t; }
```

中間那段等於基準的元素已經就位，不再參與遞迴；整個陣列都一樣時一趟就結束。

隨機化並沒有消除最壞情況，而是讓最壞情況**取決於骰子而不是輸入**，沒有人能事先準備一份讓它變慢的資料。

### Quickselect：第 K 小

快速排序切完之後，答案只在其中一側，只處理那一側就好：期望成本 `n + n/2 + n/4 + … = O(n)`，最壞 O(n²)。

```java
static int kthSmallest(int[] a, int k) {                // k 從 1 起算，會重排 a
    int lo = 0, hi = a.length - 1, t = k - 1;
    while (true) {
        int p = a[ThreadLocalRandom.current().nextInt(lo, hi + 1)], lt = lo, i = lo, gt = hi;
        while (i <= gt) {
            if (a[i] < p) swap(a, lt++, i++);
            else if (a[i] > p) swap(a, i, gt--);
            else i++;
        }
        if (t < lt) hi = lt - 1;
        else if (t > gt) lo = gt + 1;
        else return p;
    }
}
```

和大小為 K 的堆積相比：Quickselect 平均更快，但要全部載入記憶體、會改動輸入；堆積 O(n log K) 適合**資料流**。

## 線性時間排序

### 為什麼比較排序跨不過 n log n

只靠「a 是否小於 b」決定順序的演算法，都能畫成一棵二元決策樹：內部節點是一次比較，葉子是一種排列。

1. n 個相異元素有 n! 種排列，每一種都至少要有一片葉子。
2. 高度 h 的二元樹最多 2ʰ 片葉子，所以 `2ʰ ≥ n!`。
3. n! 較大的那一半因子都 ≥ n/2，因此 `n! ≥ (n/2)^(n/2)`，取對數得 `h ≥ (n/2)·log₂(n/2) = Ω(n log n)`。

h 就是最壞情況的比較次數。想更快，只能**不靠比較**，改用數值本身的資訊。

### 計數排序

值域小（例如年齡、分數、狀態碼）時，直接數每個值出現幾次：

```java
static int[] countingSort(int[] a) {
    if (a.length == 0) return a;
    int min = Arrays.stream(a).min().getAsInt(), max = Arrays.stream(a).max().getAsInt();
    int[] cnt = new int[Math.toIntExact((long) max - min + 1)];   // 值域太大會丟例外
    for (int x : a) cnt[x - min]++;
    for (int i = 1; i < cnt.length; i++) cnt[i] += cnt[i - 1];    // 前綴和 = 該值的結束位置
    int[] out = new int[a.length];
    for (int i = a.length - 1; i >= 0; i--)                       // 由後往前才穩定
        out[--cnt[a[i] - min]] = a[i];
    return out;
}
```

成本 O(n + k)；k 遠大於 n 時反而慢又吃記憶體。

### 基數排序與桶排序

**基數排序（LSD）**：從個位數開始，每一位做一次**穩定**的計數排序。穩定性是正確性的關鍵：排十位時 21 與 25 平手，必須保留上一輪個位排出來的先後。`int` 可以用 8 位元一組排四輪；含負數時先把符號位反轉（`v ^ 0x80000000`）再當無號數處理。

**桶排序**：資料**均勻分布**時，依範圍分到 n 個桶、桶內各自排序，期望 O(n)。分布不均時全擠進同一桶，就退化成桶內排序的成本。同樣的分區思路在大數據裡很常見：先依範圍切分，再各分區獨立排序，串起來就是全域有序。

## 陷阱

### 比較器

```java
list.sort((a, b) -> a - b);                       // ✗ 相減會溢位
list.sort(Integer::compare);                      // ✓
list.sort(Comparator.comparing(User::dept).thenComparing(User::name));
```

`Integer.MIN_VALUE - 1` 會變成正數，順序就反了。比較器必須滿足反對稱與遞移，否則 TimSort 可能丟出 `IllegalArgumentException: Comparison method violates its general contract!`——而且只在特定資料下出現，很難重現。

### 其他

- **`Arrays.asList(int[])`** 得到的是只有一個元素的 `List<int[]>`，不能拿來排序數字。
- **資料庫能排就讓資料庫排**：有索引的 `ORDER BY … LIMIT` 不需要排全部，搬回應用程式排序反而是全載入。
- **只要前 K 個就不要全排**：用堆積或 Quickselect。

## 面試速查

**Q：為什麼 `Arrays.sort` 對基本型別和物件用不同演算法？**
基本型別不需要穩定，快排省記憶體又對快取友善；物件排序 API 承諾穩定，所以用 TimSort。

**Q：快速排序最壞 O(n²)，為什麼實務上還常用？**
隨機基準讓最壞情況機率極低，原地、常數小、快取命中率高。函式庫再加上切太深就改用堆積排序的保底。

**Q：什麼時候選合併排序？**
需要穩定、需要最壞保證、排鏈結串列，或資料放不進記憶體。

**Q：線性時間排序違反 Ω(n log n) 下界嗎？**
沒有。下界只限制「只靠比較」的演算法；計數與基數排序用了數值與範圍資訊。

**Q：海量資料怎麼排序？**
外部合併排序：切塊、各自在記憶體排好寫回磁碟，再用最小堆積做 K 路合併。
