# Buffer 與二進位資料

在瀏覽器裡，前端 JavaScript 過去幾乎只處理字串、數字與 JSON；但後端伺服器每天都要處理**圖片（PNG/JPEG）、影片（MP4）、PDF、壓縮檔（ZIP）、密碼雜湊值**，以及來自底層 TCP 網路連線的原始封包——這些全都是**二進位資料（Binary Data）**。

> 範例以 CommonJS 撰寫，並以 Node.js v24.15.0 實測。專案若設定了 `"type": "module"`，請把範例存成 `.cjs` 執行，或把 `require()` 改寫成 `import`。

## Bit、Byte、Hex 與 UTF-8

電腦最底層只認識 `0` 和 `1`：
- **1 bit（位元）**：一個 `0` 或 `1`。
- **1 byte（位元組）**：**8 個 bits**，可以表示 `0` ～ `255` 共 256 種數值。
- **十六進位（Hex）**：因為 8 個二進位數字寫起來太長，通常每 4 bits 寫成 1 個十六進位字元（`0`–`9`、`a`–`f`），因此 **1 byte 剛好對應 2 個十六進位字元**（範圍 `00` ～ `ff`）。
- **字元編碼（UTF-8）**：文字必須靠「編碼表」轉成位元組才能存檔或透過網路傳輸。在最通用的 UTF-8 編碼下：
  - 英文與常見半形符號（ASCII）：**1 個字元 = 1 byte**。
  - 繁體／簡體中文字：通常是 **1 個字元 = 3 bytes**（例如「你」= `e4 bd a0`）。
  - 部分 Emoji（如 😀）：通常是 **1 個字元 = 4 bytes**。

## 認識 Buffer

**`Buffer`** 是 Node.js 內建用來存放與操作**固定長度連續位元組序列**（原始二進位資料）的全域類別（不需 `require` 也能直接使用，若想明確引入可寫 `const { Buffer } = require('node:buffer')`）。

- 它在底層繼承自標準 JavaScript 的 **`Uint8Array`**（每個元素都是 `0` ～ `255` 的無號 8 位元整數）。
- 記憶體空間配置在 V8 JavaScript 堆積之外的原始記憶體區，讓 Node.js 能高效率地直接將資料交給作業系統做檔案與網路 I/O。
- **一旦建立，長度就固定不可更改**（類似陣列容量固定，但裡面的位元組數值是可以修改的）。

## 建立 Buffer

| 方法 | 作用與特性 | 安全性與適用情境 |
| :--- | :--- | :--- |
| **`Buffer.from(source, encoding?)`** | 從現有的字串、陣列或另一個 `Buffer` **複製**建立；若傳入 `ArrayBuffer` 則**不會複製，而是共用同一塊記憶體** | **最常用、安全**（轉換文字或位元組陣列）；傳入 `ArrayBuffer` 時，任一邊修改都會影響另一邊 |
| **`Buffer.alloc(size, fill?)`** | 配置指定大小的新 `Buffer`，並自動填滿 `0`（或指定的 `fill` 值） | **安全**（配置空白緩衝區，預設全零，不外洩舊資料） |
| **`Buffer.allocUnsafe(size)`** | 配置指定大小的新 `Buffer`，但**不清空**記憶體裡原本殘留的資料 | ⚠️ **效能較快但有資安風險**！舊資料可能包含密碼或金鑰片段，**必須確保立刻全部覆寫後才讀取或回傳** |

> **絕對不要再使用 `new Buffer(...)`**：舊式建構子早已被 Node.js 棄用（Deprecated），因為當傳入數字或外部輸入時容易產生嚴重的記憶體資訊外洩漏洞！

## 常用操作與編碼轉換

```javascript
// 1. 字串轉 Buffer（預設 UTF-8）
const text = '你好';
const buf = Buffer.from(text, 'utf8');

console.log('字串 .length（字元數）：', text.length);
console.log('Buffer .length（位元組數）：', buf.length);
console.log('Buffer.byteLength()：', Buffer.byteLength(text, 'utf8'));
console.log('原始 Buffer（十六進位檢視）：', buf);

// 2. Buffer 轉回各種編碼字串
const hexStr = buf.toString('hex');       // 十六進位
const base64Str = buf.toString('base64'); // Base64（常用於 API 傳遞二進位或 Data URI）
console.log('hex:', hexStr);
console.log('base64:', base64Str);
console.log('base64 解碼回 UTF-8:', Buffer.from(base64Str, 'base64').toString('utf8'));

// 3. 安全建立 5 個歸零位元組
console.log('alloc(5):', Buffer.alloc(5));

// 4. 合併多個 Buffer（處理網路封包或串流片段極常用！）
const combined = Buffer.concat([Buffer.from('Hello, '), Buffer.from('Node.js!')]);
console.log('concat:', combined.toString('utf8'));

// 5. 切片 subarray() —— 注意：會「共用同一塊底層記憶體」！
const orig = Buffer.from('ABCDEF');
const sub = orig.subarray(0, 3);
sub[0] = 0x5A; // 十六進位 0x5A = ASCII 的 'Z'
console.log('修改 sub 後的 orig：', orig.toString('utf8'));
```

**實測輸出（Node.js v24.15.0）：**

```text
字串 .length（字元數）： 2
Buffer .length（位元組數）： 6
Buffer.byteLength()： 6
原始 Buffer（十六進位檢視）： <Buffer e4 bd a0 e5 a5 bd>
hex: e4bda0e5a5bd
base64: 5L2g5aW9
base64 解碼回 UTF-8: 你好
alloc(5): <Buffer 00 00 00 00 00>
concat: Hello, Node.js!
修改 sub 後的 orig： ZBCDEF
```

> **重要細節**：
> - `Buffer.prototype.subarray()`（與舊的 `.slice()`）回傳的是原記憶體的**檢視（View）**，並**不會**複製資料；改動 `sub` 會連帶改動 `orig`！若需要真正獨立的複本，請使用 `Buffer.from(orig.subarray(0, 3))`。
> - 比較兩個 `Buffer` 的內容是否相同，請用 **`bufA.equals(bufB)`**（直接寫 `bufA === bufB` 是在比較記憶體參考位置，幾乎總是 `false`）。

## 實戰：檢查 Magic Bytes

在開發檔案上傳功能時，**千萬不能只相信檔名副檔名**（攻擊者可以把惡意執行檔改名成 `avatar.png` 上傳）。許多二進位格式在檔案最開頭都有固定的「魔術位元組（Magic Bytes）」簽章：

- **PNG**：前 4 bytes 固定為 `89 50 4e 47`
- **JPEG**：前 3 bytes 固定為 `ff d8 ff`
- **GIF**：前 4 bytes 固定為 `47 49 46 38`（即 ASCII 字串 `GIF8`）

```javascript
function detectFileType(buf) {
  const headerHex = buf.subarray(0, 4).toString('hex');
  if (headerHex === '89504e47') return 'image/png';
  if (headerHex.startsWith('ffd8ff')) return 'image/jpeg';
  if (headerHex === '47494638') return 'image/gif';
  return 'unknown';
}

const samplePngHeader = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);
console.log(samplePngHeader.subarray(0, 4).toString('hex')); // 89504e47
console.log(detectFileType(samplePngHeader));                // image/png
```

## 常見陷阱

1. **把 `str.length` 當成 HTTP 的 `Content-Length`**：
   送出 `'你好'` 時，`'你好'.length` 是 `2`，但實際傳輸的位元組長度是 **`6`**！如果錯設 `Content-Length: 2`，客戶端收到前 2 bytes 就會截斷並產生亂碼。正確做法是使用 **`Buffer.byteLength(str, 'utf8')`**。
2. **誤把多個 UTF-8 `Buffer` 片段各自 `.toString('utf8')` 再相加**：
   一個中文字佔 3 bytes，如果第 1 個資料塊尾端剛好切到前 2 bytes、第 2 個資料塊開頭是最後 1 byte，分開呼叫 `.toString('utf8')` 會各自轉出替代字元（`U+FFFD`）亂碼！解法：收集完整後用 **`Buffer.concat(chunks).toString('utf8')`**，或在串流中設定 `setEncoding('utf8')` / 使用 `node:string_decoder` 的 `StringDecoder`（詳見 [Streams](#/languages/node/core/streams)）。
