# 演算法總覽與學習地圖

> 這一區談**怎麼解題與為什麼正確**；結構本身（陣列、雜湊表、樹、堆積、圖的表示法）在〈資料結構〉各頁。範例都是 Java，完整的方法都實際編譯並跑過測試（示意用的片段除外）。

## 學習地圖

### 閱讀順序

| 順序 | 頁面 | 先備 | 讀完要會 |
|---|---|---|---|
| 1 | 漸進分析、攤還分析與主定理 | 〈複雜度、陣列與字串〉 | 推導遞迴與攤還成本 |
| 2 | 雙指標、滑動視窗與單調結構 | 〈鏈結串列、堆疊、佇列與遞迴〉 | O(n²) 掃描降到 O(n) |
| 3 | 排序 | 1 | 穩定性、選型、下界 |
| 4 | 二分搜尋 | — | 邊界與對答案二分 |
| 5 | 分治法 | 1、3 | 用主定理看懂加速從哪來 |
| 6 | 回溯法 | 遞迴 | 模板、去重、剪枝 |
| 7 | 貪婪法 | 〈堆積、Trie 與併查集〉 | 交換論證與找反例 |
| 8 | 動態規劃（兩頁） | 6 | 定義狀態、安排計算順序 |
| 9 | 圖演算法 | 〈圖〉、7 | 依邊權與規模選最短路徑 |
| 10 | 前綴和、樹狀陣列與線段樹 | 〈樹〉 | 依修改方式選結構 |
| 11 | 字串匹配 | 〈堆積、Trie 與併查集〉 | KMP 與多模式匹配 |
| 12 | NP 完備性與近似解 | 8、9 | 認出難題並換問法 |

時間有限就先讀 1～4、6、8 和〈圖〉：面試與日常工作大部分落在這裡。

### 看到什麼想到什麼

| 題目線索 | 先想 |
|---|---|
| 是否出現過、計數、配對 | 雜湊表 |
| 已排序，或求「最小的可行值」 | 二分搜尋 |
| 連續子陣列／子字串，條件單調 | 滑動視窗 |
| 連續子陣列和，含負數 | 前綴和＋雜湊表 |
| 下一個更大、視窗極值 | 單調堆疊／佇列 |
| 前 K 大、不斷取最小 | 堆積 |
| 列出所有組合 | 回溯 |
| 有幾種／最多／最少，選擇互相影響 | 動態規劃 |
| 區間重疊、會議排程 | 排序＋貪婪 |
| 最少步數（每步成本相同） | BFS |
| 有權重的最短路徑 | Dijkstra；有負邊用 Bellman-Ford |
| 先後相依 | 拓撲排序 |
| 是否連通、動態合併 | 併查集 |
| 前綴、自動完成 | Trie |
| 邊修改邊查區間 | 樹狀陣列／線段樹 |

再用資料範圍確認量級：見〈複雜度、陣列與字串〉的「由資料範圍反推解法」。

### 解題流程

1. **確認輸入**：大小、範圍、有沒有負數、重複、空值，能不能修改輸入。
2. **先說暴力解**與它的複雜度，找出重複做了什麼。
3. **消除重複**：排序、雜湊表、指標、記憶化。
4. **寫之前先說不變量**：例如「`[0, write)` 永遠是處理好的」。
5. **手跑邊界**：空、一個元素、全部相同、最大值會不會溢位。
6. **說出時間與空間**，包含遞迴堆疊。

## 練習題單

### 線性結構與搜尋

題名以 LeetCode 英文名稱為主，直接搜尋即可。

| 主題 | 難度 | 題目 | 考點 |
|---|---|---|---|
| 快速冪 | 中 | Pow(x, n) | 指數為 `Integer.MIN_VALUE` 時取負會溢位 |
| 反轉串列 | 易 | Reverse Linked List | 先存 next |
| 找環 | 易～中 | Linked List Cycle、Linked List Cycle II | 快慢指標、入口推導 |
| 括號配對 | 易 | Valid Parentheses | 堆疊為空時的邊界 |
| 環狀佇列 | 中 | Design Circular Queue | 空與滿的判斷 |
| 單調堆疊 | 中～難 | Daily Temperatures、Largest Rectangle in Histogram | 存索引 |
| 單調佇列 | 難 | Sliding Window Maximum | 淘汰過期與較弱者 |
| 對撞指標 | 中 | Two Sum II、Container With Most Water | 為什麼能排除一側 |
| 滑動視窗 | 中 | Longest Substring Without Repeating Characters、Minimum Size Subarray Sum | 收縮條件 |
| 二分邊界 | 易～中 | Binary Search、Find First and Last Position of Element in Sorted Array | lowerBound／upperBound |
| 旋轉陣列 | 中 | Search in Rotated Sorted Array | 哪一半有序 |
| 對答案二分 | 中 | Koko Eating Bananas、Capacity To Ship Packages Within D Days | 可行性單調 |
| 三向切分 | 中 | Sort Colors | 三個指標的不變量 |
| 合併排序應用 | 難 | Reverse Pairs、Count of Smaller Numbers After Self | 合併時計數 |

### 雜湊、堆積與樹

| 主題 | 難度 | 題目 | 考點 |
|---|---|---|---|
| 查找與計數 | 易 | Two Sum、Valid Anagram、Contains Duplicate | 空間換時間 |
| 設計 key | 中 | Group Anagrams、Longest Consecutive Sequence | 正規化 key；只從起點展開 |
| Top-K | 中 | Kth Largest Element in an Array、Top K Frequent Elements | 大小 K 的最小堆積 |
| 堆積＋貪婪 | 中 | Task Scheduler、Reorganize String | 先處理最多的 |
| 雙堆積 | 難 | Find Median from Data Stream、Sliding Window Median | 平衡條件、延遲刪除 |
| K 路合併 | 難 | Merge k Sorted Lists | O(N log k) |
| 樹的遞迴 | 易 | Maximum Depth of Binary Tree、Invert Binary Tree、Balanced Binary Tree | 後序回傳資訊 |
| 層序 | 中 | Binary Tree Level Order Traversal、Binary Tree Right Side View | 先鎖定該層大小 |
| BST | 中 | Validate Binary Search Tree、Kth Smallest Element in a BST | 傳上下界、中序有序 |
| 建樹與序列化 | 中～難 | Construct Binary Tree from Preorder and Inorder Traversal、Serialize and Deserialize Binary Tree | null 標記 |
| Trie | 中～難 | Implement Trie、Design Add and Search Words Data Structure、Word Search II | 萬用字元、與回溯同步剪枝 |
| 併查集 | 中 | Redundant Connection、Number of Connected Components in an Undirected Graph | 加邊前先查 |

### 回溯、貪婪與動態規劃

| 主題 | 難度 | 題目 | 考點 |
|---|---|---|---|
| 子集與組合 | 中 | Subsets、Subsets II、Combination Sum、Combination Sum II | `start` 與同層去重 |
| 排列與分割 | 中 | Permutations、Palindrome Partitioning | `used[]`、合法前綴 |
| 限制滿足 | 難 | N-Queens、Sudoku Solver | O(1) 衝突檢查 |
| 區間貪婪 | 中 | Non-overlapping Intervals、Minimum Number of Arrows to Burst Balloons | 按結束時間排序 |
| 掃描貪婪 | 中 | Jump Game、Jump Game II、Gas Station | 最遠可達、重設起點 |
| 線性 DP | 易～中 | Climbing Stairs、House Robber、House Robber II | 環狀拆成兩次 |
| 子陣列 | 中 | Maximum Subarray、Maximum Product Subarray | 乘積要同時記最大與最小 |
| 子序列 | 中 | Longest Increasing Subsequence | tails＋二分 |
| 網格 | 中 | Unique Paths、Minimum Path Sum | 一維滾動 |
| 雙序列 | 中 | Longest Common Subsequence、Edit Distance | 前綴對齊 |
| 區間 DP | 難 | Burst Balloons、Minimum Cost to Cut a Stick | 最後一步、由短到長 |
| 0/1 背包 | 中 | Partition Equal Subset Sum、Target Sum | 容量倒序 |
| 完全背包 | 中 | Coin Change、Coin Change II | 組合與排列的迴圈順序 |
| 樹形與狀態壓縮 | 中～難 | House Robber III、Partition to K Equal Sum Subsets、Shortest Path Visiting All Nodes | 回傳多狀態、mask |

### 圖、區間與字串

| 主題 | 難度 | 題目 | 考點 |
|---|---|---|---|
| 網格走訪 | 中 | Number of Islands、Rotting Oranges | 多源 BFS |
| 反向思考 | 中 | Clone Graph、Pacific Atlantic Water Flow | 從邊界往回走 |
| 拓撲排序 | 中～難 | Course Schedule、Course Schedule II、Alien Dictionary | 判環、由資料推出邊 |
| MST | 中 | Min Cost to Connect All Points | 稠密圖用 Prim |
| 最短路徑 | 中 | Network Delay Time、Cheapest Flights Within K Stops | 限制邊數時用分輪鬆弛 |
| 隱式圖 | 難 | Word Ladder、Evaluate Division | 狀態就是節點 |
| Tarjan | 難 | Critical Connections in a Network | `low` 與橋 |
| 前綴和 | 中 | Subarray Sum Equals K、Range Sum Query 2D - Immutable | 雜湊表、容斥 |
| 差分 | 中 | Car Pooling、Corporate Flight Bookings | 端點標記 |
| 動態區間 | 中～難 | Range Sum Query - Mutable、My Calendar III、Falling Squares | 樹狀陣列、線段樹 |
| 滾動雜湊 | 中～難 | Repeated DNA Sequences、Longest Duplicate Substring | 固定視窗、二分長度 |
| KMP | 易～難 | Find the Index of the First Occurrence in a String、Shortest Palindrome | `lps` |
| 多模式 | 難 | Stream of Characters | 反向 Trie／自動機 |

### 練習方法

- 每讀完一頁，做同主題 5～10 題再往下。一題卡 30 分鐘就看解法，隔幾天**不看答案重寫一次**。
- 做完寫下一句話：「看到＿＿就想到＿＿，因為＿＿」，比累積題數有用。
- 題單工具：NeetCode Roadmap 依主題排序；Grind 75 可以依可用週數產生清單。

## 自我檢核

### 能不看筆記做到

- **分析**：說出 O／Ω／Θ 的差別、用主定理判斷遞迴、解釋動態陣列為什麼攤還 O(1)。
- **線性**：手寫串列反轉、環狀佇列、單調堆疊、可變視窗。
- **排序與搜尋**：說明比較排序的 Ω(n log n) 下界；一次寫對 lowerBound 與對答案二分。
- **雜湊與堆積**：解釋負載因子與刪除的問題；寫出上浮、下沉與雙堆積中位數。
- **樹**：四種旋轉、紅黑樹與 2-3 樹的對應、Trie、含路徑壓縮的併查集。
- **設計範式**：回溯模板與同層去重；用交換論證證明區間排程。
- **動態規劃**：獨立寫出狀態與轉移；解釋 0/1 背包倒序、完全背包正序。
- **圖**：依邊權、規模、單源或全源選演算法；說明反向邊的作用。
- **區間與字串**：依修改方式選前綴和、差分、樹狀陣列、線段樹；手算 `lps`。
- **難題**：分清 P、NP、NP 完備、NP 困難，並提出近似、啟發式或求解器的替代方案。

### 參考資源

| 資源 | 適合 |
|---|---|
| [Hello 算法](https://www.hello-algo.com/) | 圖解入門，有繁中版 |
| [VisuAlgo](https://visualgo.net/zh) | 看動畫理解排序、樹、圖 |
| [Princeton Algorithms](https://algs4.cs.princeton.edu/) | Java 實作與正規教材 |
| [MIT 6.006](https://ocw.mit.edu/courses/6-006-introduction-to-algorithms-spring-2020/) | 完整課程影片與講義 |
| [Jeff Erickson, Algorithms](https://jeffe.cs.illinois.edu/teaching/algorithms/) | 免費教科書，DP 與 NP 困難寫得最清楚 |
| [演算法筆記](https://web.ntnu.edu.tw/~algo/) | 繁中，主題非常廣 |
| [CP-Algorithms](https://cp-algorithms.com/)、[OI Wiki](https://oi-wiki.org/) | 競賽等級的查閱手冊 |
| [NeetCode Roadmap](https://neetcode.io/roadmap)、[Grind 75](https://www.techinterviewhandbook.org/grind75/) | 刷題路線 |
