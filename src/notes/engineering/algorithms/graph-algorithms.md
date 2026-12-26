# 圖演算法：強連通、最短路徑與網路流

> 圖的表示法、DFS／BFS、拓撲排序、Dijkstra 與 Kruskal 的實作在〈圖〉；這一頁補上**為什麼正確**，以及負邊、全源、強連通分量、A\* 與最大流。

## 強連通分量

### 定義與縮點

有向圖中，彼此都能互相到達的最大一群節點稱為強連通分量（SCC）。把每個 SCC 縮成一個點，剩下的圖**一定是 DAG**（若縮點之間還有環，它們本來就該是同一個 SCC）。所以「有環的相依圖」都可以先縮點，再做拓撲排序。

用途：找循環相依（套件、模組、微服務互相呼叫）、死結偵測、2-SAT。

### Tarjan：一次 DFS

- `disc[u]`：第幾個被拜訪。
- `low[u]`：從 u 出發，能回到的**仍在堆疊上**的最早節點。
- 處理完 u 的所有鄰居後，如果 `low[u] == disc[u]`，u 就是這個 SCC 的最高點，把堆疊彈到 u 為止就是一組。

```java
static class Tarjan {
    final List<Integer>[] adj; final int[] disc, low; final boolean[] on;
    final Deque<Integer> st = new ArrayDeque<>();
    final List<List<Integer>> sccs = new ArrayList<>();
    int time;
    Tarjan(List<Integer>[] adj) {
        this.adj = adj;
        disc = new int[adj.length]; low = new int[adj.length]; on = new boolean[adj.length];
        for (int u = 0; u < adj.length; u++) if (disc[u] == 0) dfs(u);   // 圖可能不連通
    }
    void dfs(int u) {
        disc[u] = low[u] = ++time;                    // 從 1 開始，0 代表未拜訪
        st.push(u); on[u] = true;
        for (int v : adj[u]) {
            if (disc[v] == 0) { dfs(v); low[u] = Math.min(low[u], low[v]); }
            else if (on[v]) low[u] = Math.min(low[u], disc[v]);
        }
        if (low[u] == disc[u]) {
            List<Integer> c = new ArrayList<>();
            int v;
            do { v = st.pop(); on[v] = false; c.add(v); } while (v != u);
            sccs.add(c);
        }
    }
}
```

**`on[v]` 的檢查不能省**：走到已經結案的 SCC 是單向的交叉邊，不該讓 `low` 變小，否則會把兩個 SCC 誤併。

### Kosaraju：兩次 DFS

1. 在原圖做 DFS，記下節點**完成**的先後。
2. 把所有邊反向。
3. 依完成順序由後到前，在反圖上 DFS，每一趟走到的就是一個 SCC。

最後完成的節點位在縮點圖的源頭；邊反向之後，它就走不出自己的 SCC 了。

| | Tarjan | Kosaraju |
|---|---|---|
| DFS 次數 | 1 | 2（還要建反圖） |
| 輸出順序 | 縮點圖的**逆**拓撲序 | 縮點圖的拓撲序 |
| 時間 | O(V + E) | O(V + E) |

## 最小生成樹

### 為什麼貪婪是對的：切分定理

把節點任意分成兩邊，**跨越兩邊的最輕邊一定屬於某棵 MST**。

證明用交換論證：假設某棵 MST 不含這條邊 e。把 e 加進去會形成一個環，環上必定還有另一條跨越兩邊的邊 e′，而 w(e) ≤ w(e′)。拿掉 e′ 留下 e，仍是生成樹且總重不增加。

Kruskal 與 Prim 都是反覆套用這個定理，只是切法不同：Kruskal 的切分是「目前這一塊」對「其他」，Prim 是「已經長出的樹」對「其他」。

### Prim

```java
static long prim(List<int[]>[] g) {                   // g[u] 的元素是 {v, 權重}，無向圖
    boolean[] in = new boolean[g.length];
    PriorityQueue<int[]> pq = new PriorityQueue<>(Comparator.comparingInt(a -> a[1]));
    pq.offer(new int[]{0, 0});
    long total = 0; int used = 0;
    while (!pq.isEmpty() && used < g.length) {
        int[] cur = pq.poll();
        if (in[cur[0]]) continue;                     // 已經在樹裡，這條邊作廢
        in[cur[0]] = true; used++; total += cur[1];
        for (int[] e : g[cur[0]]) if (!in[e[0]]) pq.offer(e);
    }
    if (used < g.length) throw new IllegalArgumentException("disconnected graph");
    return total;
}
```

和 Dijkstra 幾乎一樣，差別是堆積的鍵：Prim 用**這條邊的權重**，Dijkstra 用**從起點累計的距離**。所以 MST 不等於最短路徑樹。

| | Kruskal | Prim（堆積版） |
|---|---|---|
| 視角 | 全域挑最輕、不成環的邊 | 從一棵樹往外長 |
| 需要 | 排序＋併查集 | 鄰接串列＋堆積 |
| 時間 | O(E log E) | O((V + E) log V) |
| 適合 | 稀疏圖、輸入就是邊清單 | 已有鄰接串列；稠密圖用 O(V²) 陣列版 |

兩者都能處理負權重。別忘了檢查邊數是不是 V − 1，否則不連通時會默默算出森林的總重。

## 最短路徑

### 選哪一個

| 演算法 | 範圍 | 負邊 | 偵測負環 | 時間 |
|---|---|---|---|---|
| BFS | 單源 | 只限無權圖 | — | O(V + E) |
| DAG 依拓撲序鬆弛 | 單源 | ✓ | 不會有環 | O(V + E) |
| Dijkstra | 單源 | ✗ | ✗ | O((V + E) log V) |
| Bellman-Ford | 單源 | ✓ | ✓ | O(V · E) |
| Floyd-Warshall | 所有配對 | ✓ | ✓ | O(V³)，V 約 500 以內 |
| A\* | 單一目標 | ✗ | ✗ | 看啟發函數多準 |

共同的基本動作是**鬆弛**：`dist[u] + w < dist[v]` 就更新 `dist[v]`。各演算法差在用什麼順序鬆弛。

### Dijkstra 遇到負邊

Dijkstra 的前提是「取出來的那個點，距離已經是最終值」，而這要靠「之後再走任何邊都不會變短」。反例：

```text
0 → 1（4）、0 → 2（5）、2 → 1（−3）
先取出 1 並確定距離 4；之後才發現 0 → 2 → 1 = 2
```

用 `visited` 鎖定節點的寫法會得到錯誤答案。允許重複入堆的寫法（〈圖〉裡的版本）在這個例子剛好會修正回來，但有負邊時不再保證效率，最壞會到指數級；遇到負環則不會停。所以有負邊就換演算法。

「每條邊都加上一個常數把負的變正」是**錯的**：邊數多的路徑被加得比較多，最短路徑會改變。

### Bellman-Ford

沒有負環時，最短路徑最多 V − 1 條邊。每一輪鬆弛所有邊，第 r 輪後所有「最多 r 條邊」的最短路徑都正確，所以 V − 1 輪一定收斂。再多跑一輪還能更新，就代表有負環。

```java
static final long INF = Long.MAX_VALUE / 4;           // 留空間，避免 INF + w 溢位

static long[] bellmanFord(int n, int[][] edges, int s) {     // edges: {u, v, w}
    long[] dist = new long[n];
    Arrays.fill(dist, INF);
    dist[s] = 0;
    for (int round = 1; round <= n; round++) {
        boolean changed = false;
        for (int[] e : edges)
            if (dist[e[0]] < INF && dist[e[0]] + e[2] < dist[e[1]]) {
                dist[e[1]] = dist[e[0]] + e[2];
                changed = true;
            }
        if (!changed) return dist;                    // 提早收斂
    }
    throw new IllegalStateException("negative cycle reachable from source");
}
```

- **`dist[u] < INF` 不能省**：否則負邊會讓 `INF + (−5) < INF` 成立，把根本走不到的點標成可達。
- 只能偵測**從起點走得到**的負環。要查整張圖，把所有點的初始距離都設成 0（等於加一個連到所有點的虛擬起點）。
- 套利偵測：匯率取 `−log(rate)` 當權重，繞一圈乘積大於 1 就是負環。
- 距離向量路由協定（RIP）就是分散式的 Bellman-Ford。

### Floyd-Warshall

所有配對的最短路徑，本質是 DP：`dp[k][i][j]` = 只允許用編號 ≤ k 的節點當中繼時，i 到 j 的最短距離。第 k 個點要嘛不用，要嘛恰好經過一次。

```java
static void floydWarshall(long[][] d) {               // 對角線 0，無邊填 INF；INF 同上
    int n = d.length;
    for (int k = 0; k < n; k++)                       // ★ 中繼點一定在最外層
        for (int i = 0; i < n; i++)
            for (int j = 0; j < n; j++)
                if (d[i][k] < INF && d[k][j] < INF)
                    d[i][j] = Math.min(d[i][j], d[i][k] + d[k][j]);
}                                                     // 結束後若 d[i][i] < 0，i 在負環上
```

把 k 放到內層是最常見的錯：此時 `d[i][k]` 還沒算到最終值。把 `min` 與 `+` 換成 `||` 與 `&&` 就是**遞移閉包**（誰能走到誰，例如權限繼承）。

### A\*

Dijkstra 朝四面八方擴散；A\* 用「估計還剩多遠」引導方向，堆積改用 `f(n) = g(n) + h(n)` 排序，g 是已走的實際成本，h 是到終點的估計。

| h 的性質 | 意思 | 保證 |
|---|---|---|
| h = 0 | 沒有資訊 | 退化成 Dijkstra |
| **可採納** | 從不高估真正的剩餘距離 | 找得到最短路徑 |
| **一致** | `h(u) ≤ w(u,v) + h(v)` | 每個節點只需展開一次 |

網格地圖：四方向用曼哈頓距離，八方向用對角線距離（切比雪夫距離適用於斜走成本也是 1），任意角度用直線距離。h 高估會更快，但不保證最短——遊戲尋路常刻意這樣取捨。

## 網路流

### 問題與殘差圖

每條邊有容量，從源點 s 到匯點 t 最多能送多少？限制是不超過容量，以及中間節點流入等於流出。

只是「找一條路、扣掉容量」會被早期的壞選擇卡住。解法是替每條邊建一條容量 0 的**反向邊**：送出 x 時正向減 x、反向加 x。之後的路徑若走過反向邊，意思就是「**把先前那筆流量退回，改走別的路**」。

### Edmonds-Karp

反覆用 **BFS** 找邊數最少的增廣路徑，直到找不到。O(V · E²)，與容量大小無關。

```java
static class MaxFlow {
    private final List<int[]> edges = new ArrayList<>();      // {終點, 剩餘容量}
    private final List<Integer>[] adj;
    @SuppressWarnings("unchecked")
    MaxFlow(int n) {
        adj = new List[n];
        for (int i = 0; i < n; i++) adj[i] = new ArrayList<>();
    }
    void addEdge(int u, int v, int cap) {
        adj[u].add(edges.size()); edges.add(new int[]{v, cap});
        adj[v].add(edges.size()); edges.add(new int[]{u, 0});  // 成對放，編號 e 的反向邊是 e ^ 1
    }
    long run(int s, int t) {
        long flow = 0;
        while (true) {
            int[] via = new int[adj.length];                   // 走哪條邊到這個點
            Arrays.fill(via, -1); via[s] = -2;
            Queue<Integer> q = new ArrayDeque<>(List.of(s));
            while (!q.isEmpty() && via[t] == -1) {
                int u = q.poll();
                for (int e : adj[u]) {
                    int v = edges.get(e)[0];
                    if (via[v] == -1 && edges.get(e)[1] > 0) { via[v] = e; q.offer(v); }
                }
            }
            if (via[t] == -1) return flow;
            int push = Integer.MAX_VALUE;                      // 沿路最窄的地方
            for (int v = t; v != s; v = edges.get(via[v] ^ 1)[0]) push = Math.min(push, edges.get(via[v])[1]);
            for (int v = t; v != s; v = edges.get(via[v] ^ 1)[0]) {
                edges.get(via[v])[1] -= push;
                edges.get(via[v] ^ 1)[1] += push;
            }
            flow += push;
        }
    }
}
```

為什麼要 BFS？`s→a`、`s→b`、`a→t`、`b→t` 容量各 100 萬、中間 `a→b` 容量 1 的菱形圖：隨意挑路徑可能每次都繞經中間那條，一次只加 1，要跑**兩百萬次**；BFS 直接選兩條短路，兩次就結束。

| 方法 | 找路徑的方式 | 時間 |
|---|---|---|
| Ford-Fulkerson | 任意 | O(E · 最大流量)，偽多項式 |
| Edmonds-Karp | BFS | O(V · E²) |
| Dinic | 分層圖＋一次推多條 | O(V² · E)，實務首選 |

### 最大流 = 最小割

把節點分成含 s 的一邊與含 t 的一邊，從 s 側指向 t 側的邊容量總和稱為**割**。任何流都得穿過任何一個割，所以流 ≤ 割；而當殘差圖找不到增廣路徑時，兩者恰好相等。

找出最小割：跑完最大流後，從 s 在殘差圖上走得到的點是一邊，其餘是另一邊。跨越的邊就是**系統的瓶頸**：只擴充其他邊完全沒用。

### 能化成最大流的問題

| 問題 | 建模 |
|---|---|
| 二分圖最大匹配（工作分配、派單） | 源點連所有人、所有工作連匯點，容量都是 1 |
| 最多有幾條不共用邊的路徑（備援） | 每條邊容量 1 |
| 最少切斷幾條線能隔開兩點 | 最小割 |
| 節點也有容量 | 把節點拆成「進」「出」兩點，中間連一條該容量的邊 |

## 面試速查

**Q：Dijkstra 為什麼不能有負邊？**
它假設取出的點距離已定案；負邊會讓後來的路更短，假設失效。

**Q：Bellman-Ford 為什麼跑 V − 1 輪？**
沒有負環時，最短路徑最多 V − 1 條邊，每輪至少確定多一條邊的路徑。

**Q：Floyd-Warshall 的 k 為什麼在最外層？**
DP 的階段是「允許哪些中繼點」，要先完成上一階段才能算下一階段。

**Q：怎麼找出循環相依有哪些成員？**
拓撲排序只能告訴你有環；SCC 中大小超過 1 的分量（或有自環的點）就是成員。

**Q：反向邊的用途？**
讓後來的增廣路徑可以撤回先前的選擇，否則貪婪會卡在非最佳解。
