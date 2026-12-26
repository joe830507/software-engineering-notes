# 字串匹配

> 在長度 n 的文字裡找長度 m 的模式。暴力最壞 O(nm)；聰明的演算法都在做同一件事：**失敗時，利用已經比對過的資訊，不要從頭再來**。

## 總覽

| 演算法 | 預處理 | 匹配 | 空間 | 適合 |
|---|---|---|---|---|
| 暴力 | — | 平均接近 O(n)，最壞 O(nm) | O(1) | 模式短、一般文字 |
| Rabin-Karp | O(m) | 平均 O(n + m)，最壞 O(nm) | O(1) | 多個等長模式、找重複片段 |
| **KMP** | O(m) | **最壞 O(n)** | O(m) | 串流、需要最壞保證 |
| Boyer-Moore | O(m + 字元集) | 常低於 O(n)，最好 O(n/m) | O(m + 字元集) | 長模式、大字元集 |
| **Aho-Corasick** | O(模式總長) | O(n + 命中數) | 模式總長 × 字元集（陣列版） | **一次找很多關鍵字** |

Java 的 `String.indexOf` 是暴力掃描加上 JVM 的向量化內建函式，一般情況非常快；**不要為了短字串手刻 KMP**。

## 單一模式

### Rabin-Karp：滾動雜湊

先比雜湊值，相同才逐字元確認。把字串看成 B 進位的數字，視窗右移時減掉最高位、進一位、加上新字元，O(1) 更新：

```java
static int rabinKarp(String t, String p) {            // 回傳第一個位置，沒有則 −1
    int n = t.length(), m = p.length();
    if (m > n) return -1;
    final long B = 131, M = 1_000_000_007L;
    long hp = 0, ht = 0, high = 1;
    for (int i = 0; i < m; i++) {
        hp = (hp * B + p.charAt(i)) % M;
        ht = (ht * B + t.charAt(i)) % M;
        if (i > 0) high = high * B % M;               // B^(m-1)
    }
    for (int i = 0; ; i++) {
        if (hp == ht && t.startsWith(p, i)) return i; // 雜湊相同仍要驗證，可能是碰撞
        if (i + m >= n) return -1;
        ht = (ht - t.charAt(i) * high % M + M) % M;   // 先加 M，避免負數
        ht = (ht * B + t.charAt(i + m)) % M;
    }
}
```

底數與模數固定時，對手可以造出大量碰撞讓它退化成 O(nm)；對外服務應使用隨機底數。

滾動雜湊真正的舞台不是找單一字串，而是**找重複**：rsync 與備份系統的可變長度切塊（content-defined chunking）、論文抄襲比對、二分長度找最長重複子字串。

### KMP：前綴函數

`lps[i]` = `p[0..i]` 中，「同時是開頭也是結尾」的最長長度（不能是整段）：

| i | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
|---|---|---|---|---|---|---|---|---|---|
| p[i] | A | B | A | B | C | A | B | A | B |
| lps[i] | 0 | 0 | 1 | 2 | 0 | 1 | 2 | 3 | 4 |

比到 `p[j]` 失敗時，前面 j 個字元都已經對上。它們的結尾有 `lps[j−1]` 個字元剛好等於模式的開頭，所以把 j 退到 `lps[j−1]` 接著比就好，**文字的指標永遠不後退**。

```java
static int[] lps(String p) {
    int[] f = new int[p.length()];
    for (int i = 1, j = 0; i < p.length(); i++) {
        while (j > 0 && p.charAt(i) != p.charAt(j)) j = f[j - 1];   // 退到次長的
        if (p.charAt(i) == p.charAt(j)) j++;
        f[i] = j;
    }
    return f;
}
static List<Integer> kmp(String t, String p) {        // p 非空，回傳所有位置（可重疊）
    List<Integer> res = new ArrayList<>();
    int[] f = lps(p);
    for (int i = 0, j = 0; i < t.length(); i++) {
        while (j > 0 && t.charAt(i) != p.charAt(j)) j = f[j - 1];
        if (t.charAt(i) == p.charAt(j)) j++;
        if (j == p.length()) { res.add(i - j + 1); j = f[j - 1]; }  // 繼續找下一個
    }
    return res;                                       // "ababa" 找 "aba" → [0, 2]
}
```

**為什麼是 O(n)？** j 每輪最多加 1，全程最多加 n 次；`while` 每次都讓 j 變小，所以總共最多減 n 次。又是攤還分析。

`lps` 本身也能解題：字串由重複片段組成 ⇔ `lps` 最後一格 L > 0 且 `n % (n − L) == 0`，最小週期是 `n − L`。

### Boyer-Moore：從右邊比

模式從**右端**開始比。失敗時看文字上那個「壞字元」：模式裡沒有它，就整段跳過去，所以常常不必看完所有字元，最好只看 n/m 個。

只用壞字元規則、並以視窗最右邊的字元決定位移的簡化版（Horspool）：

```java
static int horspool(String t, String p) {
    int n = t.length(), m = p.length();
    if (m == 0) return 0;
    Map<Character, Integer> shift = new HashMap<>();
    for (int i = 0; i < m - 1; i++) shift.put(p.charAt(i), m - 1 - i);   // 不含最後一個字元
    for (int i = 0; i + m <= n; i += shift.getOrDefault(t.charAt(i + m - 1), m)) {
        int j = m - 1;
        while (j >= 0 && t.charAt(i + j) == p.charAt(j)) j--;
        if (j < 0) return i;
    }
    return -1;
}
```

完整的 Boyer-Moore 再加上**好後綴規則**：已經對上的尾巴如果在模式別處也出現，就對齊過去；兩個規則取位移較大的。最壞仍是 O(nm)，加上 Galil 規則才能保證線性。GNU `grep` 的固定字串搜尋就是這一系的變形。

## 多個模式

### Aho-Corasick：Trie 加失敗連結

要同時找 k 個關鍵字，逐一跑 KMP 是 O(k·n)。Aho-Corasick 把所有關鍵字放進 Trie，再幫每個節點加上**失敗連結**：指向「目前這串的最長後綴，且它也是某個關鍵字的開頭」。這就是 KMP 的 `lps` 搬到樹上。文字只掃一遍。

```java
static class AhoCorasick {                            // 僅支援 a～z
    private final List<int[]> next = new ArrayList<>();
    private final List<List<String>> out = new ArrayList<>();
    AhoCorasick(List<String> words) {
        node();
        for (String w : words) {
            int u = 0;
            for (char c : w.toCharArray()) {
                if (next.get(u)[c - 'a'] == 0) { int v = node(); next.get(u)[c - 'a'] = v; }
                u = next.get(u)[c - 'a'];
            }
            out.get(u).add(w);
        }
        int[] fail = new int[next.size()];
        Queue<Integer> q = new ArrayDeque<>();
        for (int v : next.get(0)) if (v != 0) q.offer(v);
        while (!q.isEmpty()) {                        // BFS：淺的先完成
            int u = q.poll();
            out.get(u).addAll(out.get(fail[u]));      // 後綴也是關鍵字：找到 she 就同時找到 he
            for (int c = 0; c < 26; c++) {
                int v = next.get(u)[c], via = next.get(fail[u])[c];
                if (v == 0) next.get(u)[c] = via;     // 沒有這條路就直接接到失敗後的去處
                else { fail[v] = via; q.offer(v); }
            }
        }
    }
    private int node() { next.add(new int[26]); out.add(new ArrayList<>()); return next.size() - 1; }

    List<String> search(String text) {
        List<String> hits = new ArrayList<>();
        int u = 0;
        for (int i = 0; i < text.length(); i++) {
            u = next.get(u)[text.charAt(i) - 'a'];
            for (String w : out.get(u)) hits.add(w + "@" + (i - w.length() + 1));
        }
        return hits;                                  // {he,she,his,hers} 掃 "ushers" → she@1, he@2, hers@2
    }
}
```

- 直接把輸出清單合併進每個節點，寫起來簡單，但關鍵字互為後綴很多時會膨脹；正式實作改用「輸出連結」指向下一個有輸出的節點。
- 中文字元集太大，子節點改用 `Map`，或直接用現成函式庫。

用途：敏感詞過濾、日誌關鍵字告警、入侵偵測規則、病毒特徵碼。

## 陷阱與實務

- **空模式**：`"abc".indexOf("")` 回傳 0。自己寫時要先決定語意，否則 `lps[m − 1]` 直接越界。
- **Java 的 `char` 不等於一個字**：表情符號是兩個 `char`；大小寫與全半形、組合字元要先正規化（`Normalizer`）再比對。
- **全文檢索不是字串匹配**：大量文件找關鍵字要用**倒排索引**（Elasticsearch、PostgreSQL GIN），查詢成本和文件總長無關。`LIKE '%abc%'` 用不到一般 B-tree 索引，就是在做逐列掃描。
- **前綴查詢用 Trie**，見〈堆積、Trie 與併查集〉。

## 面試速查

**Q：KMP 的核心是什麼？**
失敗時利用「已比對部分的最長相同前後綴」決定退到哪裡，文字指標不後退，最壞 O(n + m)。

**Q：Rabin-Karp 雜湊相同為什麼還要逐字比？**
不同字串可能有相同雜湊值，不驗證就會誤判。

**Q：同時過濾一萬個敏感詞怎麼做？**
Aho-Corasick，文字只掃一遍，成本與關鍵字數量無關（只和命中數有關）。

**Q：Boyer-Moore 為什麼可以比 O(n) 快？**
從右端比，遇到模式裡沒有的字元可以整段跳過，中間的字元根本沒看。
