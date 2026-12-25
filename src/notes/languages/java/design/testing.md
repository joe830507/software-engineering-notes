# 測試與 TDD

> 主要整理自《高生產力軟體開發實務》，範例改用 JUnit 5 / 6。Spring 的測試切片見[Spring 測試](#/frameworks/spring/testing)。

## TDD、測試替身與測試衛生

### 測試驅動開發（TDD）三拍循環

1. **紅燈（Red）**：先寫一個描述預期行為的失敗測試（強迫你從「呼叫端視角」設計乾淨 API）。
2. **綠燈（Green）**：寫出最簡單能讓測試通過的實作（避免過度設計）。
3. **重構（Refactor）**：在測試保護傘下消除重複、改善命名與架構，並確保所有測試持續全綠。

### 測試替身（Test Doubles）精準區分

- **Stub（樁）**：回傳寫死的預設資料，供被測程式走完特定路徑。
- **Mock（模擬，如 Mockito `mock()` + `verify()`）**：除了模擬回傳，更用於**驗證互動行為**（例如確認 `emailPort.send(...)` 確實被以正確參數呼叫了 1 次）。
- **Fake（假物件）**：具備簡化真實邏輯的替代實作（例如用 `HashMap` 實作的 `InMemoryUserRepository`，通常比過度 Mock 更耐重構）。

### 測試衛生（Test Hygiene）六大黃金準則

1. **命名表達業務規格**：`shouldRejectWithdrawalWhenBalanceIsInsufficient()` 遠勝 `testWithdraw2()`。
2. **測外在行為，不綁死內部實作**：否則每次重構內部私有方法都得大改測試（脆弱測試）。
3. **測試本身也要消除重複**：善用輔助工廠方法與自訂斷言（如 AssertJ 連貫斷言）。
4. **提供清晰診斷訊息**：失敗時能一眼看出「預期是什麼、實際是什麼」。
5. **積極測試邊界與錯誤案例**：空清單、負數、邊界值、`null`、異常狀態轉換。
6. **覆蓋率是安全帶，不是 KPI**：80%+ 有意義的分支測試，遠勝為了湊 100% 而寫一堆測 getter/setter 的空洞測試。

## JUnit + AssertJ + Mockito 實作

### 被測程式

```java
interface PaymentGateway { boolean charge(String user, BigDecimal amount); }
interface Mailer { void send(String to, String message); }

final class Checkout {
    private final PaymentGateway gateway;
    private final Mailer mailer;
    Checkout(PaymentGateway gateway, Mailer mailer) { this.gateway = gateway; this.mailer = mailer; }

    void pay(String user, BigDecimal amount) {
        if (amount.signum() <= 0) throw new IllegalArgumentException("金額必須大於 0：" + amount);
        if (!gateway.charge(user, amount)) throw new IllegalStateException("扣款失敗");
        mailer.send(user, "已付款 " + amount);
    }
}
```

`Checkout` 依賴兩個介面，而且由建構子傳入。這就是[依賴反轉](#/languages/java/design/principles)帶來的直接好處：不需要真的金流與郵件伺服器就能測試。

### 完整測試類別

```java
import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import java.math.BigDecimal;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.*;
import org.mockito.*;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)                 // 自動建立 @Mock，並檢查有沒有多餘的 stub
class CheckoutTest {
    @Mock PaymentGateway gateway;
    @Mock Mailer mailer;
    @Captor ArgumentCaptor<String> message;
    Checkout checkout;

    @BeforeEach
    void setUp() { checkout = new Checkout(gateway, mailer); }   // 每個測試方法都拿到全新物件，互不影響

    @Test
    @DisplayName("付款成功後寄出確認信")
    void shouldSendMailAfterSuccessfulPayment() {
        // Given（準備）
        when(gateway.charge(eq("ann"), any())).thenReturn(true);
        // When（執行）
        checkout.pay("ann", new BigDecimal("99.50"));
        // Then（驗證）
        verify(mailer).send(eq("ann"), message.capture());
        assertThat(message.getValue()).contains("99.50");
    }

    @Test
    void shouldNotSendMailWhenChargeFails() {
        when(gateway.charge(anyString(), any())).thenReturn(false);
        assertThatThrownBy(() -> checkout.pay("ann", BigDecimal.TEN))
                .isInstanceOf(IllegalStateException.class)
                .hasMessage("扣款失敗");
        verifyNoInteractions(mailer);
    }

    @ParameterizedTest(name = "金額 {0} 應被拒絕")
    @ValueSource(strings = {"0", "-1", "-0.01"})
    void shouldRejectNonPositiveAmount(BigDecimal amount) {      // 字串自動轉成 BigDecimal
        assertThatIllegalArgumentException().isThrownBy(() -> checkout.pay("ann", amount));
        verifyNoInteractions(gateway, mailer);
    }

    @ParameterizedTest
    @CsvSource({"2024, true", "2025, false", "2000, true", "1900, false"})
    void shouldKnowLeapYear(int year, boolean expected) {
        assertThat(java.time.Year.isLeap(year)).isEqualTo(expected);
    }
}
```

以上 9 個案例（含參數化展開）已用 JUnit 6.0.3、Mockito 5.23、AssertJ 3.27.7 實測通過；只用到 JUnit 5 就有的 API，JUnit 5 專案可直接使用。

### 從舊書的 JUnit 4 寫法換算

《高生產力軟體開發實務》使用 JUnit 4，對照如下：

| JUnit 4（書中） | JUnit 5 / 6 | 備註 |
| --- | --- | --- |
| `org.junit.Test` | `org.junit.jupiter.api.Test` | **套件不同**，匯入錯的話測試不會被執行 |
| `@Before` / `@After` | `@BeforeEach` / `@AfterEach` | |
| `@BeforeClass` | `@BeforeAll` | 方法須為 `static` |
| `@Test(expected = X.class)` | `assertThrows(X.class, () -> ...)` | 能精準指出是**哪一行**拋出，還可檢查訊息 |
| `@Ignore` | `@Disabled("原因")` | |
| `@RunWith(...)` | `@ExtendWith(...)` | 可同時套用多個擴充 |
| Hamcrest `assertThat(list, hasSize(1))` | AssertJ `assertThat(list).hasSize(1)` | IDE 可自動提示可用斷言 |

### Mock 的使用界線

- **只 Mock 自己定義、會跨越系統邊界的介面**（金流、郵件、時鐘）。不要 Mock `List`、`record` 或值物件，直接用真的。
- **不要 Mock 別人的函式庫**：`when(...)` 寫的是你「以為」的行為，與真實行為不同時測試照樣是綠的。改為包一層自己的介面，並用整合測試驗證那一層。
- 需要驗證的是「結果」時用 `assertThat`，是「有沒有發出動作」時才用 `verify`。
- 測試時間相關邏輯，把 `java.time.Clock` 當依賴注入，測試時傳入 `Clock.fixed(...)`。
- 書中提到 Mockito 無法模擬 `final` 類別與靜態方法，這點已過時：Mockito 5 預設可模擬 `final` 類別，並提供 `mockStatic(...)`。不過需要用到它們，多半表示設計該調整了。

### 測試金字塔

| 層級 | 數量 | 範圍 | 工具 |
| --- | --- | --- | --- |
| 單元測試 | 最多，毫秒級 | 單一類別，不啟動框架 | JUnit + AssertJ + Mockito |
| 整合測試 | 適量，秒級 | 真實資料庫、真實 HTTP 層 | `@SpringBootTest`、**Testcontainers** |
| 端對端測試 | 最少，分鐘級 | 整個系統的關鍵流程 | Playwright 等 |

覆蓋率工具 JaCoCo 請看**分支覆蓋率**：一行 `if (a && b)` 只要執行過就算「行覆蓋」，但可能只測到其中一種組合。
