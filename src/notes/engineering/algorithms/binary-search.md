# 二分搜尋

> 二分搜尋的前提不是「陣列有序」，而是「**存在一條分界線**，左邊全是 false、右邊全是 true」。看懂這點，「找邊界」與「對答案二分」就是同一個模板。

## 兩種區間寫法

### 先決定開閉，其他就跟著定了

差一錯誤與無窮迴圈幾乎都來自混用兩種定義。動筆前先選一種：

| 項目 | 左閉右閉 `[l, r]` | 左閉右開 `[l, r)` |
|---|---|---|
| 初始 | `r = n − 1` | `r = n` |
| 迴圈條件 | `l <= r` | `l < r` |
| 往右找 | `l = mid + 1` | `l = mid + 1` |
| 往左找 | `r = mid − 1` | `r = mid` |
| 結束時 | `l == r + 1` | `l == r` |
| 適合 | 精確查找 | **找邊界**（回傳誰都一樣，沒有歧義） |

### 精確查找

```java
static int search(int[] a, int target) {              // 找不到回 −1
    int l = 0, r = a.length - 1;
    while (l <= r) {
        int mid = l + (r - l) / 2;                    // 不寫 (l + r) / 2，大陣列會溢位
        if (a[mid] == target) return mid;
        if (a[mid] < target) l = mid + 1; else r = mid - 1;
    }
    return -1;
}
```

`(l + r) / 2` 的溢位在 JDK 自己的 `Arrays.binarySearch` 裡也潛伏過多年，後來改成 `(l + r) >>> 1`。

### lowerBound 與 upperBound

```java
static int lowerBound(int[] a, int target) {          // 第一個 ≥ target 的位置，沒有則回 n
    int l = 0, r = a.length;
    while (l < r) {
        int mid = (l + r) >>> 1;
        if (a[mid] >= target) r = mid; else l = mid + 1;
    }
    return l;
}
static int upperBound(int[] a, int target) {          // 第一個 > target 的位置
    int l = 0, r = a.length;
    while (l < r) {
        int mid = (l + r) >>> 1;
        if (a[mid] > target) r = mid; else l = mid + 1;
    }
    return l;
}
```

有了這兩個，常見需求都是一行：

| 需求 | 寫法 |
|---|---|
| target 出現幾次 | `upperBound − lowerBound` |
| 最後一個 ≤ target | `upperBound − 1` |
| 最後一個 < target | `lowerBound − 1` |
| 插入後仍有序的位置 | `lowerBound`（或 `upperBound`，差在相同值的前後） |

## 對答案二分

### 什麼時候想到它

題目要「**最小的**可行速度／容量／時間」或「**最大的**可行間距」，直接構造很難，但**給定一個答案，檢查它可不可行很容易**，而且可行性單調（速度越快越做得完）。那就在答案的值域上二分。

```java
static int minEatingSpeed(int[] piles, int h) {       // h ≥ piles.length
    int l = 1, r = Arrays.stream(piles).max().getAsInt();
    while (l < r) {
        int mid = l + (r - l) / 2;
        if (canFinish(piles, h, mid)) r = mid;        // 可行，試更慢的
        else l = mid + 1;
    }
    return l;                                         // [3,6,7,11], h=8 → 4
}
private static boolean canFinish(int[] piles, int h, int speed) {
    long hours = 0;
    for (int p : piles) hours += (p + speed - 1L) / speed;   // 無條件進位
    return hours <= h;
}
```

時間 O(n log M)，M 是答案的值域。

### 求最大值的無窮迴圈

找「最大的可行值」時要保留 `mid`，寫成 `l = mid`。這時中點**必須往上取整**，否則 `l = r − 1` 時 `mid == l`，永遠不動：

```java
static int maxFeasible(int lo, int hi, IntPredicate ok) {   // ok 為 true…true false…false
    while (lo < hi) {
        int mid = lo + (hi - lo + 1) / 2;             // 往上取整
        if (ok.test(mid)) lo = mid; else hi = mid - 1;
    }
    return lo;                                        // 前提：ok(原本的 lo) 為真
}
```

也可以永遠只用「第一個不可行」的 lowerBound 模板，答案再減 1，就不用記取整方向。

### 三個檢查點

1. **單調**：可行性函式真的只翻轉一次嗎？
2. **值域**：下界與上界是否一定包含答案？例如運送容量的下界是「最重的一件」，不是 1。
3. **溢位**：累加用 `long`。

## 變形

### 旋轉陣列

`[4,5,6,7,0,1,2]` 從中間切開，**至少有一半是有序的**。先判斷哪一半有序，再看目標是否落在那一半：

```java
static int searchRotated(int[] a, int target) {       // 元素相異
    int l = 0, r = a.length - 1;
    while (l <= r) {
        int mid = (l + r) >>> 1;
        if (a[mid] == target) return mid;
        if (a[l] <= a[mid]) {                         // 左半有序
            if (a[l] <= target && target < a[mid]) r = mid - 1; else l = mid + 1;
        } else {                                      // 右半有序
            if (a[mid] < target && target <= a[r]) l = mid + 1; else r = mid - 1;
        }
    }
    return -1;
}
```

有重複值時 `a[l] == a[mid]` 無法判斷哪半有序，只能 `l++`，最壞退化成 O(n)。

### Java 內建

- `Arrays.binarySearch` 找不到時回傳 `−(插入點) − 1`；有重複值時**不保證**回傳哪一個，要邊界就自己寫。
- `TreeMap` 的 `ceilingKey`（≥）、`higherKey`（>）、`floorKey`（≤）、`lowerKey`（<）等於會自動維護的邊界搜尋。
- 對 `LinkedList` 呼叫 `Collections.binarySearch`，比較次數雖是 O(log n)，但每次走訪是 O(n)。

### 實務對照

- **`git bisect`**：commit 序列上「好…好壞…壞」，二分找出第一個壞的。
- **容量規劃與壓測**：逐步二分出系統撐得住的最大 QPS，就是求最大可行值。
- **B+ Tree 索引**：節點內用二分找下一層的子節點；`WHERE created_at >= ?` 就是 lowerBound 之後往右掃。
- **SSTable／Parquet**：靠檔尾的索引或統計值先跳到正確區塊。

## 面試速查

**Q：二分搜尋一定要排序嗎？**
不用，只要條件單調。旋轉陣列、找山峰、對答案二分都不是對完整排序的陣列做。

**Q：迴圈寫 `<` 還是 `<=`？**
看區間定義：`[l, r]` 用 `<=`，`[l, r)` 用 `<`。不能混搭。

**Q：什麼情況會無窮迴圈？**
區間只剩兩個元素、更新卻沒縮小。最常見是 `l = mid` 配上往下取整。

**Q：怎麼看出可以對答案二分？**
題目求極值，且「給定答案檢查可行性」明顯比「直接算出答案」簡單，同時可行性只翻轉一次。
