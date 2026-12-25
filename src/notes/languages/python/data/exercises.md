# 資料結構練習

先自己動手寫完、執行過，再切到「參考解答」核對。

建議先自己動手寫完並執行驗證，再展開參考解答對照。

## 串列生成式與矩陣轉置

### 題目

給定二維矩陣：

```python
grid = [
    [1, 2, 3],
    [4, 5, 6],
    [7, 8, 9],
    [10, 11, 12],
]
```

請使用串列生成式完成兩項任務：
1. 攤平 `grid`，並只保留**偶數**，存入 `evens`。
2. 計算 `grid` 的轉置矩陣（3×4），存入 `transposed`。

### 參考解答

```python
grid = [
    [1, 2, 3],
    [4, 5, 6],
    [7, 8, 9],
    [10, 11, 12],
]

evens = [num for row in grid for num in row if num % 2 == 0]
transposed = [[row[i] for row in grid] for i in range(3)]

print("偶數：", evens)
print("轉置：", transposed)
```

預期輸出：

```text
偶數： [2, 4, 6, 8, 10, 12]
轉置： [[1, 4, 7, 10], [2, 5, 8, 11], [3, 6, 9, 12]]
```

## 使用 `collections.deque` 模擬排隊叫號

### 題目

建立一個 `deque` 佇列 `waiting = deque(['A01', 'A02'])`：
1. 依序新增 `'A03'` 與 `'A04'` 到隊尾。
2. 模擬叫號兩次（從隊首取出並印出）。
3. 最後印出目前仍在排隊的名單（轉成 `list` 顯示）。

### 參考解答

```python
from collections import deque

waiting = deque(['A01', 'A02'])
waiting.append('A03')
waiting.append('A04')

print("請服務號碼：", waiting.popleft())
print("請服務號碼：", waiting.popleft())
print("尚在等候：", list(waiting))
```

預期輸出：

```text
請服務號碼： A01
請服務號碼： A02
尚在等候： ['A03', 'A04']
```

## 集合運算與字詞頻率統計字典

### 題目

1. 給定兩位開發者的技能串列：
   - `alice_skills = ['python', 'sql', 'git', 'python', 'docker']`
   - `bob_skills = ['git', 'linux', 'python', 'aws']`
   請轉為集合，分別找出「**兩人共同會的技能**」與「**只有 Alice 會的技能**」（以排序後的串列印出）。
2. 給定文字 `text = "apple banana apple cherry banana apple"`，請用字典與 `.get()` 統計每個單字出現次數，並依照**次數由高到低**印出結果。

### 參考解答

```python
alice_skills = ['python', 'sql', 'git', 'python', 'docker']
bob_skills = ['git', 'linux', 'python', 'aws']

alice = set(alice_skills)
bob = set(bob_skills)

print("共同技能：", sorted(alice & bob))
print("只有 Alice 會：", sorted(alice - bob))

text = "apple banana apple cherry banana apple"
counts = {}
for word in text.split():
    counts[word] = counts.get(word, 0) + 1

# 依出現次數由大到小排序
ranked = sorted(counts.items(), key=lambda item: item[1], reverse=True)
for word, count in ranked:
    print(word, ":", count)
```

預期輸出：

```text
共同技能： ['git', 'python']
只有 Alice 會： ['docker', 'sql']
apple : 3
banana : 2
cherry : 1
```

## 綜合迴圈技巧（成績報表）

### 題目

給定：

```python
names = ['Carol', 'Alice', 'Bob']
scores = [88, 95, 76]
```

請完成：
1. 使用 `dict(zip(...))` 建立姓名對分數的字典 `score_map`。
2. 依分數**由高到低**排序，並用 `enumerate(..., start=1)` 印出名次、姓名與分數。
3. 使用字典生成式找出所有**及格**（>= 80）的學生，存入 `passed`。

### 參考解答

```python
names = ['Carol', 'Alice', 'Bob']
scores = [88, 95, 76]

score_map = dict(zip(names, scores))

ranked = sorted(score_map.items(), key=lambda item: item[1], reverse=True)
for rank, (name, score) in enumerate(ranked, start=1):
    print("第", rank, "名：", name, score, "分")

passed = {name: score for name, score in score_map.items() if score >= 80}
print("80 分以上：", passed)
```

預期輸出：

```text
第 1 名： Alice 95 分
第 2 名： Carol 88 分
第 3 名： Bob 76 分
80 分以上： {'Carol': 88, 'Alice': 95}
```
