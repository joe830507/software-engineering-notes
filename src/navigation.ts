export interface NavItem {
  /** 對應 src/notes/<group>/<slug>.md；slug 可含子資料夾，例如 java/basics。有 children 的項目可省略 */
  slug?: string
  title: string
  /** 子頁面，會在 sidebar 形成第三層 */
  children?: NavItem[]
}

export interface NavGroup {
  /** 資料夾名稱，同時是網址的第一段 */
  id: string
  title: string
  items: NavItem[]
}

// 擴充分類：在這裡新增 group / item，再到 src/notes/<id>/<slug>.md 寫筆記即可
// 互動工具頁（例如 tools 分類）則改到 src/tools/registry.ts 註冊元件
export const navigation: NavGroup[] = [
  {
    id: 'languages',
    title: '程式語言',
    items: [
      {
        title: 'Java',
        children: [
          { slug: 'java/overview', title: '總覽與學習地圖' },
          { slug: 'java/platform-modules', title: '平台、編譯與模組化' },
          { slug: 'java/build-tools', title: 'Maven 與 Gradle' },
          { slug: 'java/basics', title: '基礎語法' },
          { slug: 'java/control-arrays', title: '流程控制與陣列' },
          { slug: 'java/string', title: '字串' },
          { slug: 'java/oop', title: '物件導向' },
          { slug: 'java/exception', title: '例外處理' },
          { slug: 'java/collections', title: '集合框架' },
          { slug: 'java/generics-lambda', title: '泛型、Lambda 與 Stream' },
          { slug: 'java/stream-advanced', title: 'Stream 進階與函式式食譜' },
          { slug: 'java/time-versions', title: '日期時間與版本特性' },
          { slug: 'java/io-nio', title: 'I/O、NIO 與檔案' },
          { slug: 'java/security-crypto', title: '密碼學與密碼儲存' },
          {
            title: '進階',
            children: [
              { slug: 'java/advanced/concurrency-basics', title: '執行緒基礎' },
              { slug: 'java/advanced/concurrency-sync', title: '執行緒安全與鎖' },
              { slug: 'java/advanced/concurrency-atomic', title: 'CAS、原子類別與 ThreadLocal' },
              { slug: 'java/advanced/thread-pool', title: '執行緒池' },
              { slug: 'java/advanced/concurrency-tools', title: '並行工具與 CompletableFuture' },
              { slug: 'java/advanced/deadlock-virtual-thread', title: '死結、虛擬執行緒與 Scoped Values' },
              { slug: 'java/advanced/collections-advanced', title: '集合進階' },
              { slug: 'java/advanced/jvm-memory', title: 'JVM 記憶體與類別載入' },
              { slug: 'java/advanced/jvm-gc', title: '垃圾回收' },
              { slug: 'java/advanced/jvm-troubleshooting', title: 'JVM 排查與調校' },
              { slug: 'java/advanced/reflection-serialization', title: '反射、註解與序列化' },
            ],
          },
          {
            title: '網路與高效能',
            children: [
              { slug: 'java/network/netty', title: '網路 I/O 與 Netty' },
              { slug: 'java/network/rpc-grpc', title: 'RPC 與 gRPC' },
              { slug: 'java/network/disruptor-ffm', title: 'Disruptor 與原生互操作' },
            ],
          },
          {
            title: '設計與測試',
            children: [
              { slug: 'java/design/principles', title: '設計原則與架構' },
              { slug: 'java/design/testing', title: '測試與 TDD' },
            ],
          },
          {
            title: '分散式與資料',
            children: [
              { slug: 'java/distributed/architecture', title: '分散式架構與服務保護' },
              { slug: 'java/distributed/jdbc', title: 'JDBC：連線池、交易與批次' },
              { slug: 'java/distributed/mysql', title: 'MySQL 調優與擴展' },
              { slug: 'java/distributed/redis', title: 'Redis 實戰' },
              { slug: 'java/distributed/spring-boot-order', title: 'Spring Boot 下單服務實作' },
              { slug: 'java/distributed/rabbitmq', title: '訊息佇列：RabbitMQ' },
            ],
          },
          {
            title: '工程化與交付',
            children: [
              { slug: 'java/delivery/cicd', title: 'Git 協作、CI/CD 與供應鏈安全' },
              { slug: 'java/delivery/docker', title: 'Java 容器化' },
              { slug: 'java/delivery/kubernetes', title: 'Kubernetes 部署' },
              { slug: 'java/delivery/observability', title: '可觀測性與可用性' },
            ],
          },
          {
            title: '附錄',
            children: [
              { slug: 'java/appendix/classics-deprecated', title: '經典範例與已移除 API' },
              { slug: 'java/appendix/practice-checklist', title: '實戰練習與自我檢核' },
              { slug: 'java/appendix/verification', title: '實測驗證紀錄' },
              { slug: 'java/appendix/cheatsheet', title: '常用命令速查' },
            ],
          },
        ],
      },
      {
        title: 'Javascript',
        children: [
          { slug: 'javascript/types', title: '型別與運算' },
          { slug: 'javascript/scope-closure', title: '作用域、提升與閉包' },
          { slug: 'javascript/functions-this', title: '函式與 this' },
          { slug: 'javascript/objects-prototype', title: '物件、原型與類別' },
          { slug: 'javascript/arrays-strings', title: '陣列、字串與正規表示式' },
          { slug: 'javascript/es-modern', title: 'ES6+ 語法與版本特性' },
          {
            title: '進階',
            children: [
              { slug: 'javascript/advanced/event-loop', title: '事件迴圈' },
              { slug: 'javascript/advanced/promise-async', title: 'Promise 與 async/await' },
              { slug: 'javascript/advanced/generators-workers', title: '產生器、非同步迭代與 Worker' },
              { slug: 'javascript/advanced/memory-gc', title: '記憶體與垃圾回收' },
              { slug: 'javascript/advanced/modules-typescript', title: '模組、工具鏈與 TypeScript' },
              { slug: 'javascript/advanced/browser-dom', title: '瀏覽器與 DOM' },
              { slug: 'javascript/advanced/web-network-security', title: '網路、效能與安全' },
              { slug: 'javascript/advanced/handwriting', title: '手寫程式題' },
              { slug: 'javascript/advanced/troubleshooting', title: '問題排查與工程實務' },
            ],
          },
        ],
      },
      {
        title: 'Node.js',
        children: [
          { slug: 'node/overview', title: '總覽與學習地圖' },
          {
            title: '執行環境與架構',
            children: [
              { slug: 'node/runtime/concept', title: '執行環境的概念' },
              { slug: 'node/runtime/architecture', title: 'V8 引擎與 libuv' },
              { slug: 'node/runtime/single-thread', title: '單執行緒與非阻塞 I/O' },
              { slug: 'node/runtime/install-repl', title: '安裝、版本管理與 REPL' },
              { slug: 'node/runtime/globals', title: '全域物件' },
              { slug: 'node/runtime/exercises', title: '執行環境練習' },
            ],
          },
          {
            title: '模組與 npm',
            children: [
              { slug: 'node/modules/commonjs', title: 'CommonJS 模組' },
              { slug: 'node/modules/esm', title: 'ES Modules' },
              { slug: 'node/modules/resolution', title: 'CJS 與 ESM 互通、模組解析' },
              { slug: 'node/modules/npm', title: 'npm 與套件管理' },
              { slug: 'node/modules/scripts-npx', title: 'npm scripts 與 npx' },
              { slug: 'node/modules/exercises', title: '模組與 npm 練習' },
            ],
          },
          {
            title: '非同步與事件迴圈',
            children: [
              { slug: 'node/async/blocking', title: '同步與非同步' },
              { slug: 'node/async/callbacks', title: 'Callback 與錯誤優先慣例' },
              { slug: 'node/async/promise', title: 'Promise' },
              { slug: 'node/async/async-await', title: 'async / await' },
              { slug: 'node/async/event-loop', title: 'Node.js 事件迴圈' },
              { slug: 'node/async/exercises', title: '非同步練習' },
            ],
          },
          {
            title: '核心內建模組',
            children: [
              { slug: 'node/core/path-os', title: '路徑與作業系統：path、os' },
              { slug: 'node/core/events', title: '事件驅動：EventEmitter' },
              { slug: 'node/core/fs', title: '檔案系統：fs' },
              { slug: 'node/core/buffer', title: 'Buffer 與二進位資料' },
              { slug: 'node/core/streams', title: 'Streams 串流' },
              { slug: 'node/core/exercises', title: '核心模組練習' },
            ],
          },
          {
            title: 'HTTP 與 Web 框架',
            children: [
              { slug: 'node/http/protocol', title: 'HTTP 協定基礎' },
              { slug: 'node/http/server', title: '用 node:http 建立伺服器' },
              { slug: 'node/http/frameworks', title: 'Web 框架：Express、Fastify 與 Hono' },
              { slug: 'node/http/express', title: 'Express 路由與中介軟體' },
              { slug: 'node/http/exercises', title: 'HTTP 練習' },
            ],
          },
          {
            title: '資料庫串接',
            children: [
              { slug: 'node/data/sql', title: '關聯式資料庫：pg 與 mysql2' },
              { slug: 'node/data/mongodb', title: 'MongoDB 與 Mongoose' },
              { slug: 'node/data/pooling', title: '連線池' },
              { slug: 'node/data/orm', title: 'SQL Injection、Query Builder 與 ORM' },
              { slug: 'node/data/exercises', title: '資料庫練習' },
            ],
          },
          {
            title: '驗證與資安',
            children: [
              { slug: 'node/security/passwords', title: '密碼雜湊與加鹽' },
              { slug: 'node/security/session-jwt', title: 'Session 與 JWT' },
              { slug: 'node/security/authorization', title: '權限控制' },
              { slug: 'node/security/web-security', title: 'Web 安全防護與敏感資訊' },
              { slug: 'node/security/exercises', title: '驗證與資安練習' },
            ],
          },
          {
            title: '效能擴展與架構',
            children: [
              { slug: 'node/scaling/multicore', title: '多核心擴展：child_process、worker_threads 與 cluster' },
              { slug: 'node/scaling/layered-architecture', title: '專案分層架構' },
              { slug: 'node/scaling/error-handling', title: '錯誤處理策略' },
              { slug: 'node/scaling/exercises', title: '擴展與架構練習' },
            ],
          },
          {
            title: '測試與部署',
            children: [
              { slug: 'node/production/debugging', title: '除錯技巧' },
              { slug: 'node/production/testing', title: '自動化測試' },
              { slug: 'node/production/logging', title: '日誌紀錄' },
              { slug: 'node/production/deployment', title: '上線部署與行程管理' },
              { slug: 'node/production/exercises', title: '測試與部署練習' },
            ],
          },
          {
            title: '附錄',
            children: [
              { slug: 'node/appendix/errors', title: '常見錯誤速查' },
              { slug: 'node/appendix/checklist', title: '自我檢核清單' },
              { slug: 'node/appendix/references', title: '官方文件與延伸閱讀' },
            ],
          },
        ],
      },
      {
        title: 'Python',
        children: [
          { slug: 'python/overview', title: '總覽與學習地圖' },
          {
            title: '基礎語法',
            children: [
              { slug: 'python/basics/interpreter', title: '直譯器與執行方式' },
              { slug: 'python/basics/types', title: '數字、字串與串列' },
              { slug: 'python/basics/first-program', title: '變數、print 與第一支程式' },
              { slug: 'python/basics/control-flow', title: '條件判斷與迴圈' },
              { slug: 'python/basics/functions', title: '函式' },
              { slug: 'python/basics/exercises', title: '基礎語法練習' },
            ],
          },
          {
            title: '資料結構',
            children: [
              { slug: 'python/data/list', title: '串列進階' },
              { slug: 'python/data/tuple-set-dict', title: '元組、集合與字典' },
              { slug: 'python/data/looping', title: '迴圈技巧與比較規則' },
              { slug: 'python/data/exercises', title: '資料結構練習' },
            ],
          },
          {
            title: '模組與環境',
            children: [
              { slug: 'python/modules/modules', title: '模組' },
              { slug: 'python/modules/packages', title: '套件' },
              { slug: 'python/modules/venv', title: '虛擬環境' },
              { slug: 'python/modules/pip', title: 'pip 與 requirements.txt' },
              { slug: 'python/modules/exercises', title: '模組與環境練習' },
            ],
          },
          {
            title: '輸入輸出與例外',
            children: [
              { slug: 'python/io/formatting', title: '輸出格式化' },
              { slug: 'python/io/files-json', title: '檔案讀寫與 JSON' },
              { slug: 'python/io/exceptions', title: '錯誤與例外' },
              { slug: 'python/io/exercises', title: '輸入輸出與例外練習' },
            ],
          },
          {
            title: '物件導向',
            children: [
              { slug: 'python/oop/scope', title: '作用域與命名空間' },
              { slug: 'python/oop/classes', title: '類別基礎' },
              { slug: 'python/oop/inheritance', title: '繼承與進階特性' },
              { slug: 'python/oop/iterators-generators', title: '疊代器與產生器' },
              { slug: 'python/oop/exercises', title: '物件導向練習' },
            ],
          },
          {
            title: '標準函式庫',
            children: [
              { slug: 'python/stdlib/system-files', title: '系統、路徑與壓縮' },
              { slug: 'python/stdlib/data', title: '正規表達式、日期與數學' },
              { slug: 'python/stdlib/testing', title: '效能測量與測試' },
              { slug: 'python/stdlib/advanced', title: '日誌、Decimal、執行緒與三大工具模組' },
              { slug: 'python/stdlib/exercises', title: '標準函式庫練習' },
            ],
          },
          {
            title: '進階',
            children: [
              { slug: 'python/advanced/data-model', title: '資料模型與魔術方法' },
              { slug: 'python/advanced/descriptors-decorators', title: '描述器與裝飾器' },
              { slug: 'python/advanced/type-hints', title: '型別提示' },
              { slug: 'python/advanced/installation', title: '安裝與直譯器管理' },
              { slug: 'python/advanced/howto', title: '官方 HOWTO 導讀' },
              { slug: 'python/advanced/exercises', title: '進階主題練習' },
            ],
          },
          {
            title: '附錄',
            children: [
              { slug: 'python/appendix/errors', title: '常見錯誤速查' },
              { slug: 'python/appendix/checklist', title: '自我檢核清單' },
              { slug: 'python/appendix/lookup', title: '模組選用與查文件' },
            ],
          },
        ],
      },
      {
        title: 'Go',
        children: [
          { slug: 'go/overview', title: '總覽與環境準備' },
          {
            title: '一、語法',
            children: [
              { slug: 'go/variables-operators', title: '1. 變數與算符' },
              { slug: 'go/control-flow', title: '2. 條件判斷與迴圈' },
              { slug: 'go/core-types', title: '3. 核心型別' },
              { slug: 'go/composite-types', title: '4. 複合型別' },
              { slug: 'go/functions', title: '5. 函式' },
            ],
          },
          {
            title: '二、Go 的思維',
            children: [
              { slug: 'go/errors', title: '6. 錯誤處理' },
              { slug: 'go/interfaces', title: '7. 介面' },
              { slug: 'go/generics-iterators', title: '20. 泛型與迭代器' },
            ],
          },
          {
            title: '三、工程能力',
            children: [
              { slug: 'go/packages-modules', title: '8. 套件與模組' },
              { slug: 'go/debugging-testing', title: '9. 除錯：格式化、日誌與測試' },
              { slug: 'go/time', title: '10. 時間處理' },
              { slug: 'go/json', title: '11. JSON' },
              { slug: 'go/cli-signals-files', title: '12. 命令列、訊號與檔案' },
              { slug: 'go/tools', title: '17. Go 工具' },
            ],
          },
          {
            title: '四、後端實戰',
            children: [
              { slug: 'go/sql-database', title: '13. SQL 與資料庫' },
              { slug: 'go/http-client', title: '14. HTTP 客戶端' },
              { slug: 'go/http-server', title: '15. HTTP 伺服器' },
              { slug: 'go/concurrency', title: '16. 並行性運算' },
              { slug: 'go/rest-service', title: '21. 綜合實作：REST 服務' },
            ],
          },
          {
            title: '五、效能',
            children: [{ slug: 'go/performance', title: '22. 效能：先測量再優化' }],
          },
          {
            title: '六、進階選讀',
            children: [
              { slug: 'go/crypto', title: '18. 加密安全' },
              { slug: 'go/reflect-unsafe', title: '19. 反射與 unsafe' },
            ],
          },
          {
            title: '附錄',
            children: [
              { slug: 'go/appendix-errata', title: '附錄 A：原書勘誤與過時內容' },
              { slug: 'go/appendix-java-mapping', title: '附錄 B：Java 與 Go 對照' },
              { slug: 'go/appendix-cheatsheet', title: '附錄 C：速查表' },
              { slug: 'go/appendix-answers', title: '附錄 D：自我檢測參考答案' },
              { slug: 'go/appendix-references', title: '附錄 E：參考資料' },
            ],
          },
        ],
      },
      {
        title: 'Rust',
        children: [
          { slug: 'rust/overview', title: '總覽與學習大綱' },
          { slug: 'rust/ch01-basics', title: '第 1 章：環境建置與基本語法' },
          { slug: 'rust/ch02-ownership', title: '第 2 章：所有權、借用與切片' },
          { slug: 'rust/ch03-structs-enums', title: '第 3 章：結構、列舉與模式匹配' },
          { slug: 'rust/ch04-errors-modules', title: '第 4 章：錯誤處理與模組架構' },
          { slug: 'rust/ch05-generics-traits-lifetimes', title: '第 5 章：泛型、Trait 與生命週期' },
          { slug: 'rust/ch06-collections-iterators', title: '第 6 章：集合、閉包與迭代器' },
          { slug: 'rust/ch07-smart-pointers-concurrency', title: '第 7 章：智慧指標與無懼並行' },
          { slug: 'rust/ch08-async-testing-projects', title: '第 8 章：非同步、測試與專案實戰' },
        ],
      },
      {
        title: 'Report Program Generator',
        children: [
          { slug: 'rpg/overview', title: '總覽、平台與版本演進' },
          { slug: 'rpg/fixed-format', title: '固定格式規格表' },
          { slug: 'rpg/free-format', title: '自由格式語法' },
          { slug: 'rpg/file-io-indicators', title: '檔案 I/O、指示器與 RPG Cycle' },
          { slug: 'rpg/ile-procedures', title: '子程序、原型與 ILE 模組化' },
          { slug: 'rpg/embedded-sql', title: '嵌入式 SQL（SQLRPGLE）' },
          { slug: 'rpg/dds', title: 'DDS：檔案、螢幕與報表' },
          { slug: 'rpg/java-mapping', title: 'Java ↔ RPG 對照' },
          { slug: 'rpg/reading-legacy', title: '讀懂舊程式' },
          { slug: 'rpg/documentation', title: '撰寫程式文件' },
          { slug: 'rpg/study-plan-cheatsheet', title: '學習計畫、資源與速查' },
        ],
      },
    ],
  },
  {
    id: 'frameworks',
    title: '語言框架',
    items: [
      {
        title: 'JSP',
        children: [
          { slug: 'jsp/overview', title: '總覽、運作原理與專案建置' },
          { slug: 'jsp/syntax', title: '基本語法、隱含物件與作用域' },
          { slug: 'jsp/el-jstl', title: 'EL 與 JSTL' },
          { slug: 'jsp/custom-tags', title: '自訂標籤與版型共用' },
          { slug: 'jsp/servlet-mvc', title: 'Servlet 與 MVC Model 2' },
          {
            title: '案例',
            children: [
              { slug: 'jsp/case-crud', title: '商品管理 CRUD' },
              { slug: 'jsp/case-auth', title: '登入、權限與 CSRF' },
            ],
          },
          { slug: 'jsp/spring-mvc', title: 'Spring MVC 整合 JSP' },
          { slug: 'jsp/pitfalls-interview', title: '常見錯誤、維護舊系統與面試題' },
        ],
      },
      {
        title: 'Spring/Spring Boot',
        children: [
          {
            title: '核心',
            children: [
              { slug: 'spring/overview-ioc', title: '全景與 IoC 容器' },
              { slug: 'spring/bean-lifecycle-config', title: 'Bean 生命週期、作用域與設定' },
              { slug: 'spring/aop-proxy', title: 'AOP 與代理' },
              { slug: 'spring/events-async-resilience', title: '事件、非同步、排程與韌性' },
            ],
          },
          {
            title: 'Spring Boot',
            children: [
              { slug: 'spring/boot-startup-autoconfig', title: '啟動流程與自動配置' },
              { slug: 'spring/config-logging', title: '外部化設定與日誌' },
            ],
          },
          {
            title: 'Web',
            children: [
              { slug: 'spring/web-mvc', title: 'Spring MVC 請求流程' },
              { slug: 'spring/rest-api', title: 'REST API 實務' },
              { slug: 'spring/http-client-concurrency', title: 'HTTP 客戶端與並行模型' },
            ],
          },
          {
            title: '資料',
            children: [
              { slug: 'spring/jdbc-transaction', title: 'JDBC 與交易管理' },
              { slug: 'spring/data-jpa', title: 'Spring Data JPA' },
              { slug: 'spring/database-infra', title: '連線池、遷移與多資料來源' },
              { slug: 'spring/cache-kafka', title: '快取、Redis 與 Kafka' },
            ],
          },
          {
            title: 'ORM 與資料存取',
            children: [
              { slug: 'spring/orm-overview', title: '選型總覽' },
              { slug: 'spring/jpa-hibernate-advanced', title: 'JPA / Hibernate 進階' },
              { slug: 'spring/mybatis-basics', title: 'MyBatis 基礎' },
              { slug: 'spring/mybatis-advanced', title: 'MyBatis 進階' },
              { slug: 'spring/mybatis-plus', title: 'MyBatis-Plus' },
              { slug: 'spring/jdbc-client-data-jdbc', title: 'JdbcClient 與 Spring Data JDBC' },
              { slug: 'spring/jooq', title: 'jOOQ' },
            ],
          },
          {
            title: '安全',
            children: [
              { slug: 'spring/security-architecture', title: 'Spring Security 架構' },
              { slug: 'spring/security-jwt-oauth2', title: 'JWT、OAuth2 與方法層級授權' },
            ],
          },
          {
            title: '測試與維運',
            children: [
              { slug: 'spring/testing', title: '測試' },
              { slug: 'spring/actuator-observability', title: 'Actuator 與可觀測性' },
              { slug: 'spring/packaging-deployment', title: '打包、部署與啟動效能' },
              { slug: 'spring/cloud-upgrade', title: 'Spring Cloud 與版本升級' },
            ],
          },
          { slug: 'spring/interview', title: '面試題與速查' },
        ],
      },
      {
        title: 'Vue.js',
        children: [
          { slug: 'vue/vue3-overview-reactivity', title: 'Vue 3 總覽與響應式' },
          { slug: 'vue/vue3-components', title: '元件' },
          { slug: 'vue/vue3-composables-ecosystem', title: 'Composables 與生態系' },
          { slug: 'vue/vue3-typescript-performance', title: 'TypeScript 與效能' },
          { slug: 'vue/vue2-migration', title: 'Vue 2 遷移與學習路線' },
        ],
      },
      {
        title: 'React.js',
        children: [
          { slug: 'react/components-jsx', title: '總覽、JSX 與元件' },
          { slug: 'react/state-events', title: '事件、State 與渲染機制' },
          { slug: 'react/state-design', title: 'State 設計、Reducer 與 Context' },
          { slug: 'react/refs-effects', title: 'Ref 與 Effect' },
          { slug: 'react/hooks-performance', title: 'Hook 與效能速查' },
          { slug: 'react/react19', title: 'React 19 新功能' },
          { slug: 'react/thinking-typescript', title: '以 React 思考與 TypeScript' },
        ],
      },
    ],
  },
  {
    id: 'database',
    title: 'SQL與資料庫',
    items: [
      {
        title: 'SQL',
        children: [
          { slug: 'sql/basics', title: '基礎查詢與篩選' },
          { slug: 'sql/joins-sets', title: '結合與集合運算' },
          { slug: 'sql/functions-aggregation', title: '函式、分組、子查詢與 CASE' },
          { slug: 'sql/window', title: '視窗函數' },
          { slug: 'sql/ddl-transaction', title: '資料定義、約束、交易與檢視表' },
          { slug: 'sql/advanced-patterns', title: '進階技巧' },
          { slug: 'sql/style-theory', title: '寫法風格與關聯模型理論' },
        ],
      },
      {
        title: 'Oracle',
        children: [{ slug: 'oracle/full-text-search', title: '全文檢索（Oracle 19c）' }],
      },
      {
        title: 'PostgreSQL',
        children: [
          { slug: 'postgresql/overview', title: '總覽與學習環境' },
          { slug: 'postgresql/syllabus', title: '教材總大綱' },
          {
            title: '核心章節',
            children: [
              { slug: 'postgresql/chapters/00-learning-map', title: '第 0 章：學習地圖與免安裝暖身' },
              { slug: 'postgresql/chapters/01-basics-and-types', title: '第 1 章：基礎語法與核心型別' },
              { slug: 'postgresql/chapters/02-query-and-analytics', title: '第 2 章：實戰查詢與報表分析' },
              { slug: 'postgresql/chapters/03-jsonb-and-plpgsql', title: '第 3 章：JSONB、交易與 PL/pgSQL' },
              { slug: 'postgresql/chapters/04-indexing-and-tuning', title: '第 4 章：索引策略與查詢效能調校' },
              { slug: 'postgresql/chapters/05-dba-and-operations', title: '第 5 章：資料庫管理與日常維運' },
              { slug: 'postgresql/chapters/06-internals-and-features', title: '第 6 章：底層核心架構與新特性' },
            ],
          },
          {
            title: '速查表',
            children: [
              { slug: 'postgresql/cheatsheets/psql-commands', title: 'psql 指令與備份還原' },
              { slug: 'postgresql/cheatsheets/data-types-and-gotchas', title: '資料型別與避坑清單' },
              { slug: 'postgresql/cheatsheets/explain-analyze-guide', title: 'EXPLAIN ANALYZE 調校指南' },
              { slug: 'postgresql/cheatsheets/oracle-to-postgresql', title: 'Oracle 轉 PostgreSQL 對照' },
            ],
          },
          {
            title: '練習資料庫與 SQL 腳本',
            children: [
              { slug: 'postgresql/sql/00-sample-schema', title: '建表腳本（schema）' },
              { slug: 'postgresql/sql/01-sample-data', title: '測試資料（data）' },
              { slug: 'postgresql/sql/ch00-practice', title: '第 0 章練習 SQL' },
              { slug: 'postgresql/sql/ch01-practice', title: '第 1 章練習 SQL' },
              { slug: 'postgresql/sql/ch02-practice', title: '第 2 章練習 SQL' },
              { slug: 'postgresql/sql/ch03-practice', title: '第 3 章練習 SQL' },
              { slug: 'postgresql/sql/ch04-practice', title: '第 4 章練習 SQL' },
              { slug: 'postgresql/sql/ch05-practice', title: '第 5 章練習 SQL' },
              { slug: 'postgresql/sql/ch06-practice', title: '第 6 章練習 SQL' },
            ],
          },
        ],
      },
      {
        title: 'MySQL',
        children: [
          { slug: 'mysql/overview', title: '總覽與學習路線' },
          { slug: 'mysql/syllabus', title: '教材總大綱' },
          { slug: 'mysql/qa-report', title: '品質驗收與實測紀錄' },
          {
            title: '核心章節',
            children: [
              { slug: 'mysql/chapters/00-environment-setup', title: '第 0 章：環境準備與起手式' },
              { slug: 'mysql/chapters/01-sql-basics-and-dml', title: '第 1 章：SQL 查詢與 DML' },
              { slug: 'mysql/chapters/02-schema-design-and-types', title: '第 2 章：資料表設計與型態' },
              { slug: 'mysql/chapters/03-advanced-sql-and-objects', title: '第 3 章：進階語法與物件' },
              { slug: 'mysql/chapters/04-indexing-and-performance', title: '第 4 章：索引原理與效能調校' },
              { slug: 'mysql/chapters/05-innodb-transactions-and-locks', title: '第 5 章：InnoDB、交易與鎖' },
              { slug: 'mysql/chapters/06-operations-and-architecture', title: '第 6 章：維運管理與架構進階' },
            ],
          },
          {
            title: '速查表',
            children: [
              { slug: 'mysql/cheatsheets/sql-syntax', title: 'SQL 語法速查表' },
              { slug: 'mysql/cheatsheets/explain-and-indexing', title: '索引設計與 EXPLAIN 判讀' },
              { slug: 'mysql/cheatsheets/mysql-pitfalls', title: '版本避坑與常見踩雷' },
            ],
          },
          {
            title: '實作練習庫（Labs）',
            children: [
              { slug: 'mysql/labs/overview', title: '實作練習庫總覽' },
              { slug: 'mysql/labs/00-setup-verify', title: '第 0 章環境驗證 SQL' },
              { slug: 'mysql/labs/01-sql-basics-and-dml', title: '第 1 章練習 SQL' },
              { slug: 'mysql/labs/02-schema-design-and-types', title: '第 2 章練習 SQL' },
              { slug: 'mysql/labs/03-advanced-sql-and-objects', title: '第 3 章練習 SQL' },
              { slug: 'mysql/labs/04-indexing-and-performance', title: '第 4 章練習 SQL' },
              { slug: 'mysql/labs/05-innodb-transactions-and-locks', title: '第 5 章練習 SQL' },
              { slug: 'mysql/labs/06-operations-and-architecture', title: '第 6 章練習 SQL' },
            ],
          },
        ],
      },
      {
        title: '效能最佳化',
        children: [
          { slug: 'performance/overview', title: '最佳化流程與核心名詞' },
          { slug: 'performance/index-design', title: '索引設計' },
          { slug: 'performance/query-rewriting', title: 'SQL 改寫準則' },
          { slug: 'performance/execution-plan', title: '執行計畫判讀' },
          { slug: 'performance/application-production', title: '應用層調校與上線' },
        ],
      },
    ],
  },
  {
    id: 'cloud',
    title: '雲端',
    items: [
      {
        title: 'AWS',
        children: [
          { slug: 'aws/overview', title: '總覽、全球基礎設施與認證地圖' },
          {
            title: '核心服務（SAA-C03）',
            children: [
              { slug: 'aws/iam-organizations', title: 'IAM、Organizations 與身分整合' },
              { slug: 'aws/data-protection', title: '加密、機密與偵測' },
              { slug: 'aws/vpc-networking', title: 'VPC 與網路連線' },
              { slug: 'aws/dns-delivery-lb', title: 'DNS、負載平衡與邊緣' },
              { slug: 'aws/compute', title: '運算：EC2、Lambda 與容器' },
              { slug: 'aws/storage', title: '儲存：EBS、檔案系統與 S3' },
              { slug: 'aws/database', title: '資料庫與備份' },
              { slug: 'aws/integration-analytics', title: '整合與分析' },
              { slug: 'aws/resilience-dr', title: '韌性與災難復原' },
              { slug: 'aws/cost-operations', title: '成本與維運' },
            ],
          },
          {
            title: '進階架構（SAP-C03）',
            children: [
              { slug: 'aws/sap-c03/overview', title: '總覽、考綱與章節導覽' },
              { slug: 'aws/sap-c03/ch00-exam-alignment', title: '第 0 章：考綱對齊與基準線測試' },
              { slug: 'aws/sap-c03/ch01a-multi-account-governance', title: '第 1 章（上）：多帳戶治理、IAM 與 SCP' },
              { slug: 'aws/sap-c03/ch01b-security-compliance-pqc', title: '第 1 章（下）：合規、資料駐留、威脅建模與 PQC' },
              { slug: 'aws/sap-c03/ch02-networking-hybrid-connectivity', title: '第 2 章：進階網路與混合雲連線' },
              { slug: 'aws/sap-c03/ch03-cloud-native-lakehouse', title: '第 3 章：雲端原生與資料湖倉' },
              { slug: 'aws/sap-c03/ch04-genai-agentic-ai', title: '第 4 章：GenAI 與 Agentic AI 治理' },
              { slug: 'aws/sap-c03/ch05-resilience-dr-migration', title: '第 5 章：韌性、DR 與大規模遷移' },
              { slug: 'aws/sap-c03/ch06-operational-excellence-observability', title: '第 6 章：營運卓越、IaC 與可觀測性' },
              { slug: 'aws/sap-c03/ch07-cost-optimization', title: '第 7 章：成本最佳化架構設計' },
              { slug: 'aws/sap-c03/ch08-exam-sprint-review', title: '第 8 章：考前衝刺與弱點補強' },
              { slug: 'aws/sap-c03/appx-a-sandbox-and-study-plan', title: '附錄 A：實作環境與 12 週學習計畫' },
            ],
          },
          {
            title: '生成式 AI（AIF-C01）',
            children: [
              { slug: 'aws/ai-ml-foundations', title: 'AI／ML 基礎與 AWS 生成式 AI 服務' },
              { slug: 'aws/genai-apps-responsible', title: 'FM 應用、負責任 AI 與安全治理' },
            ],
          },
          { slug: 'aws/cheat-sheet', title: '易混淆比較與情境關鍵字速查' },
          { slug: 'aws/azure-mapping', title: 'AWS 與 Azure 服務對照' },
        ],
      },
    ],
  },
  {
    id: 'engineering',
    title: '軟體工程',
    items: [
      {
        title: '資料結構',
        children: [
          { slug: 'data-structures/complexity-array-string', title: '複雜度、陣列與字串' },
          { slug: 'data-structures/list-stack-queue', title: '鏈結串列、堆疊、佇列與遞迴' },
          { slug: 'data-structures/hash', title: '雜湊表' },
          { slug: 'data-structures/tree', title: '樹：BST、AVL 與 B-Tree' },
          { slug: 'data-structures/heap-trie-unionfind', title: '堆積、Trie 與併查集' },
          { slug: 'data-structures/graph', title: '圖' },
          { slug: 'data-structures/advanced-selection', title: '進階結構、集合選型與後端對照' },
        ],
      },
      {
        title: '演算法',
        children: [
          { slug: 'algorithms/overview', title: '總覽與學習地圖' },
          { slug: 'algorithms/complexity-analysis', title: '漸進分析、攤還分析與主定理' },
          { slug: 'algorithms/two-pointers', title: '雙指標、滑動視窗與單調結構' },
          { slug: 'algorithms/sorting', title: '排序' },
          { slug: 'algorithms/binary-search', title: '二分搜尋' },
          { slug: 'algorithms/divide-conquer', title: '分治法' },
          { slug: 'algorithms/backtracking', title: '回溯法' },
          { slug: 'algorithms/greedy', title: '貪婪法' },
          { slug: 'algorithms/dynamic-programming', title: '動態規劃：基礎、線性與雙序列' },
          { slug: 'algorithms/dynamic-programming-advanced', title: '動態規劃：區間、背包、狀態壓縮與樹形' },
          { slug: 'algorithms/graph-algorithms', title: '圖演算法' },
          { slug: 'algorithms/range-query', title: '前綴和、樹狀陣列與線段樹' },
          { slug: 'algorithms/string-matching', title: '字串匹配' },
          { slug: 'algorithms/np-completeness', title: 'NP 完備性與近似解' },
        ],
      },
      {
        title: '設計模式',
        children: [
          { slug: 'design-patterns/overview', title: '總覽與答題方法' },
          { slug: 'design-patterns/creational', title: '創建型模式' },
          { slug: 'design-patterns/structural', title: '結構型模式' },
          { slug: 'design-patterns/behavioral', title: '行為型模式' },
          { slug: 'design-patterns/comparison', title: '比較與速查' },
          { slug: 'design-patterns/interview', title: '面試自測' },
        ],
      },
      {
        title: '系統設計',
        children: [
          { slug: 'system-design/overview', title: '總覽與面試框架' },
          { slug: 'system-design/scaling-estimation', title: '擴展與粗略估算' },
          { slug: 'system-design/building-blocks', title: '基礎元件' },
          {
            title: '案例',
            children: [
              { slug: 'system-design/case-url-crawler-notification', title: '短網址、爬蟲、通知' },
              { slug: 'system-design/case-feed-chat-autocomplete', title: '動態訊息、聊天、自動補全' },
              { slug: 'system-design/case-video-drive', title: 'YouTube、Google Drive' },
            ],
          },
          {
            title: 'Clean Architecture',
            children: [
              { slug: 'system-design/clean-principles', title: '範式與 SOLID' },
              { slug: 'system-design/clean-architecture', title: '元件、邊界與整潔架構' },
            ],
          },
          {
            title: '軟體架構原理',
            children: [
              { slug: 'system-design/architecture-fundamentals', title: '思維、模組化與架構特性' },
              { slug: 'system-design/architecture-styles', title: '架構風格與選擇' },
              { slug: 'system-design/architecture-decisions', title: '決策、溝通與自測' },
            ],
          },
        ],
      },
      {
        title: '敏捷開發',
        children: [
          { slug: 'agile/overview', title: '總覽與學習路線' },
          { slug: 'agile/syllabus', title: '教材總大綱' },
          { slug: 'agile/00-agile-mindset', title: '第 0 章：敏捷心態與經驗主義' },
          { slug: 'agile/01-scrum-basics', title: '第 1 章：Scrum 基礎框架' },
          { slug: 'agile/02-kanban-and-flow', title: '第 2 章：Kanban 看板與流動' },
          { slug: 'agile/03-backlog-slicing-and-estimation', title: '第 3 章：需求拆解與相對估算' },
          { slug: 'agile/04-engineering-practices-and-devops', title: '第 4 章：工程實踐與 DevOps' },
          { slug: 'agile/05-metrics-and-scaling', title: '第 5 章：度量指標與大規模敏捷' },
          { slug: 'agile/06-assessments-and-ai-collaboration', title: '第 6 章：刷題檢驗與 AI 協作' },
          { slug: 'agile/glossary', title: '核心術語表' },
        ],
      },
    ],
  },
  {
    id: 'interview',
    title: '面試',
    items: [
      {
        title: 'LeetCode',
        children: [
          { slug: 'leetcode/overview', title: '刷題方法與面試流程' },
          { slug: 'leetcode/patterns', title: '解題模式速查' },
          { slug: 'leetcode/arrays-hashing', title: '陣列與雜湊表' },
          { slug: 'leetcode/two-pointers-window', title: '雙指標與滑動視窗' },
          { slug: 'leetcode/linked-list', title: '鏈結串列' },
          { slug: 'leetcode/stack-monotonic', title: '堆疊與單調堆疊' },
          { slug: 'leetcode/tree-graph', title: '二元樹與圖' },
          { slug: 'leetcode/backtracking', title: '遞迴與回溯' },
          { slug: 'leetcode/binary-search-intervals', title: '二分搜尋與區間' },
          { slug: 'leetcode/dp', title: '動態規劃' },
          { slug: 'leetcode/heap-trie', title: '堆積與字典樹' },
          { slug: 'leetcode/graph-advanced', title: '拓撲排序、並查集與最短路徑' },
          { slug: 'leetcode/greedy-bit', title: '貪婪與位元運算' },
        ],
      },
      { slug: 'behavior-interview', title: 'Behavior Interview' },
    ],
  },
  {
    id: 'tools',
    title: '工具',
    items: [
      {
        title: 'SQL產生器',
        children: [{ slug: 'sql-generator/oracle-table', title: 'Oracle 資料表' }],
      },
    ],
  },
  {
    id: 'examples',
    title: '範例',
    items: [
      {
        title: '規格文件',
        children: [
          { slug: 'spec/overview', title: '總覽：規格文件一覽' },
          {
            title: '需求規劃',
            children: [
              { slug: 'spec/prd', title: '產品需求文件（PRD）' },
              { slug: 'spec/srs', title: '軟體需求規格書（SRS）' },
            ],
          },
          {
            title: '系統設計',
            children: [
              { slug: 'spec/sa', title: '系統分析文件（SA）' },
              { slug: 'spec/sdd', title: '系統設計文件（SDD）' },
              { slug: 'spec/screen-oracle-table', title: '畫面說明' },
              { slug: 'spec/adr', title: '架構決策紀錄（ADR）' },
            ],
          },
          {
            title: '開發串接',
            children: [
              { slug: 'spec/api-spec', title: 'API 規格書' },
              { slug: 'spec/db-design', title: '資料庫設計文件' },
            ],
          },
          {
            title: '測試維運',
            children: [{ slug: 'spec/test-plan', title: '測試計畫與案例' }],
          },
        ],
      },
      {
        title: 'UML 圖',
        children: [
          { slug: 'uml/overview', title: '總覽：UML 常見圖' },
          {
            title: '行為圖',
            children: [
              { slug: 'uml/use-case', title: '使用案例圖' },
              { slug: 'uml/sequence', title: '循序圖' },
              { slug: 'uml/activity', title: '活動圖' },
              { slug: 'uml/state-machine', title: '狀態機圖' },
            ],
          },
          {
            title: '結構圖',
            children: [
              { slug: 'uml/class', title: '類別圖' },
              { slug: 'uml/component', title: '元件圖' },
            ],
          },
        ],
      },
    ],
  },
]

/** 找出第一個有 slug 的頁面（首頁導向用） */
export function firstLeaf(): { group: string; slug: string } | undefined {
  for (const g of navigation) {
    const slug = firstSlug(g.items)
    if (slug) return { group: g.id, slug }
  }
  return undefined
}

export function firstSlug(items: NavItem[]): string | undefined {
  for (const it of items) {
    if (it.slug) return it.slug
    const s = it.children && firstSlug(it.children)
    if (s) return s
  }
  return undefined
}

/** 依網址的 group 與 slug 找到導覽項目（取標題用） */
export function findItem(group: string, slug: string): NavItem | undefined {
  const walk = (items: NavItem[]): NavItem | undefined => {
    for (const it of items) {
      if (it.slug === slug) return it
      const hit = it.children && walk(it.children)
      if (hit) return hit
    }
    return undefined
  }
  return walk(navigation.find((g) => g.id === group)?.items ?? [])
}
