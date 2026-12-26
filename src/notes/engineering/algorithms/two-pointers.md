# 雙指標、滑動視窗與單調結構

> 三種把 O(n²) 雙迴圈壓成 O(n) 單趟掃描的手法。共同原理只有一個：**指標只往前走，不回頭**，所以總移動次數有上限。鏈結串列版的快慢指標（中點、環、倒數第 k 個）見〈鏈結串列、堆疊、佇列與遞迴〉。

## 雙指標

### 先判斷能不能用

| 模式 | 指標關係 | 前提與不變量 | 典型題 |
|---|---|---|---|
| 對撞 | `left`、`right` 從兩端向內 | 每一步都能**確定排除一側**（通常要先排序） | 有序兩數之和、盛最多水、回文 |
| 讀寫（同向） | `read` 探索、`write ≤ read` 寫入 | `[0, write)` 永遠是處理好的結果 | 有序去重、移動零 |
| 快慢 | 步長 1 與 2 | 利用速度差定位或偵測週期 | 串列中點、環 |
| 固定視窗 | `right − left + 1 == k` | 加右端、減左端 | 長度 k 的最大和、異位詞 |
| 可變視窗 | `right` 擴張、`left` 收縮 | 擴張與收縮對條件的影響**單調** | 最短達標子陣列、無重複最長子字串 |

沒有單調性就不能用：找任意兩數之和且不能排序 → 雜湊表；子陣列和且有負數 → 前綴和（見〈前綴和、樹狀陣列與線段樹〉）。

### 對撞指標

```java
static int[] twoSumSorted(int[] a, int target) {      // a 必須已排序
    int l = 0, r = a.length - 1;
    while (l < r) {
        long sum = (long) a[l] + a[r];                // 先轉 long，避免溢位
        if (sum == target) return new int[]{l, r};
        if (sum < target) l++; else r--;
    }
    return new int[0];
}
```

**為什麼可以直接丟掉一側？** `a[l] + a[r] < target` 時，`a[r]` 已經是剩下最大的，`a[l]` 配誰都不夠，所以 `l` 可以永久排除。反方向同理。每步排除一個，最多 n − 1 步。

盛最多水是同一套排除法，只是理由換成「面積受較短邊限制」：移動較長邊時寬度變小、高度不可能超過短邊，面積只會更小，所以一定移動較短邊。

### 讀寫指標

```java
static int dedupSorted(int[] a) {                     // 回傳去重後的長度
    if (a.length == 0) return 0;
    int write = 1;
    for (int read = 1; read < a.length; read++)
        if (a[read] != a[write - 1]) a[write++] = a[read];
    return write;
}
```

不需要額外陣列，也避開了在陣列中間一直刪除造成的 O(n²) 搬移。

## 滑動視窗

### 可變長度

求「和 ≥ target 的最短子陣列」，元素全是正整數：

```java
static int minSubArrayLen(int target, int[] a) {      // a 全為正數
    long sum = 0;
    int left = 0, best = Integer.MAX_VALUE;
    for (int right = 0; right < a.length; right++) {
        sum += a[right];                              // 擴張
        while (sum >= target) {                       // 達標後盡量收縮
            best = Math.min(best, right - left + 1);
            sum -= a[left++];
        }
    }
    return best == Integer.MAX_VALUE ? 0 : best;
}
```

雖然是 `for` 包 `while`，但 `left` 與 `right` 都只增不減，合計最多移動 2n 次，所以是 **O(n)**。

> **⚠️ 有負數就壞掉。** 正數保證「右擴一定變大、左縮一定變小」。混入負數後縮左界反而可能讓總和變大，單調性消失，要改用前綴和搭配單調佇列。

### 最長無重複子字串

```java
static int longestUnique(String s) {
    Map<Character, Integer> last = new HashMap<>();
    int left = 0, best = 0;
    for (int right = 0; right < s.length(); right++) {
        Integer p = last.put(s.charAt(right), right);
        if (p != null && p >= left) left = p + 1;     // 舊位置在視窗內才需要跳
        best = Math.max(best, right - left + 1);
    }
    return best;                                      // "abcabcbb" → 3，"abba" → 2
}
```

`p >= left` 這個條件是 `"abba"` 的考點：掃到最後的 `a` 時，舊的 `a` 早就在視窗外，少了判斷 `left` 會倒退。

### 寫視窗題的四個問題

1. 視窗裡要維護什麼（總和、次數表、不同字元數）？
2. 右端進來時怎麼更新？
3. 什麼條件要收縮？
4. 答案在收縮**前**、收縮**中**還是收縮**後**更新？求最短在收縮中更新，求最長在收縮後更新。

## 單調結構

### 單調堆疊

解「下一個更大／更小元素」：還沒等到答案的元素按遞減順序放在堆疊裡，來了一個更大的，就一次結算所有比它小的。基本寫法與下一個更大元素見〈鏈結串列、堆疊、佇列與遞迴〉。變化題多半只差在**存索引**，因為要算距離或寬度：

```java
static int largestRectangle(int[] h) {                // 長條圖最大矩形
    Deque<Integer> st = new ArrayDeque<>();           // 索引，高度由底到頂遞增
    int best = 0;
    for (int i = 0; i <= h.length; i++) {
        int cur = i == h.length ? 0 : h[i];           // 尾端補 0，強迫全部結算
        while (!st.isEmpty() && h[st.peek()] >= cur) {
            int height = h[st.pop()];
            int left = st.isEmpty() ? -1 : st.peek(); // 左邊第一個比它矮的
            best = Math.max(best, height * (i - left - 1));
        }
        st.push(i);
    }
    return best;                                      // [2,1,5,6,2,3] → 10
}
```

### 單調佇列：滑動視窗最大值

雙端佇列只留「還有機會當最大值」的索引，對應的值由前到後遞減：

1. **尾端淘汰弱者**：新元素 ≥ 尾端時，尾端既比較小又比較早過期，永遠沒機會了。
2. **前端淘汰過期者**：索引已滑出視窗左界。
3. 前端就是目前視窗的最大值。

```java
static int[] maxSlidingWindow(int[] a, int k) {       // 1 ≤ k ≤ a.length
    int[] res = new int[a.length - k + 1];
    Deque<Integer> dq = new ArrayDeque<>();
    for (int i = 0; i < a.length; i++) {
        while (!dq.isEmpty() && a[dq.peekLast()] <= a[i]) dq.pollLast();
        dq.offerLast(i);
        if (dq.peekFirst() <= i - k) dq.pollFirst();
        if (i >= k - 1) res[i - k + 1] = a[dq.peekFirst()];
    }
    return res;                                       // [1,3,-1,-3,5,3,6,7], k=3 → [3,3,5,5,6,7]
}
```

每個索引最多進出各一次，時間 O(n)、與 k 無關，空間 O(k)。用 `PriorityQueue` 也能做，但要 O(n log n)，還得處理過期元素留在堆積裡的問題。

### 常見陷阱

- **存值還是存索引**：要算距離或判斷過期就一定要存索引。
- **`>` 還是 `>=`**：重複值時結果不同。滑動視窗最大值用 `<=` 淘汰舊的相同值，留下較晚過期的那個。
- **同一個 `ArrayDeque` 混用兩套語意**：`push`/`pop` 操作頭端，`offerLast`/`pollFirst` 操作兩端；一個實例只用一套。

## 面試速查

**Q：雙層迴圈的滑動視窗為什麼是 O(n)？**
兩個指標都只往右走，合計最多 2n 步，屬於攤還分析。

**Q：滑動視窗什麼時候不能用？**
擴張或收縮對條件的影響不是單調的時候，最典型是子陣列和含負數。

**Q：兩數之和用雜湊表還是雙指標？**
未排序且要原索引 → 雜湊表 O(n) 時間、O(n) 空間；已排序 → 對撞指標 O(n) 時間、O(1) 空間。

**Q：滑動視窗最大值為什麼不用堆積？**
堆積無法便宜地刪除過期元素，只能延遲刪除，成本 O(n log n)；單調佇列 O(n)。
