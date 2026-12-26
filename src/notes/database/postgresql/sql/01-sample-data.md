[回總覽](#/database/postgresql/overview) | 對應頁面：[總覽與學習環境](#/database/postgresql/overview)

# `01_sample_data.sql` — 寶島選物（Formosa Select）— 確定性測試資料腳本

> [下載原始 `01_sample_data.sql` 檔案](postgresql/sql/01_sample_data.sql)

```sql
-- =============================================================================
-- 寶島選物（Formosa Select）練習資料庫 — 確定性測試資料腳本
-- 檔案：docs/sql/01_sample_data.sql
-- 前置條件：請先執行 docs/sql/00_sample_schema.sql
-- 說明：
--   本腳本完全採用確定性資料（不使用亂數），方便各章節 SQL 範例與預期結果一致：
--     - departments    : 6 筆（department_id = 6 尚無員工）
--     - employees      : 16 筆（employee_id = 1 為執行長，16 為未指派部門顧問）
--     - categories     : 14 筆（4 層樹狀結構，category_id = 14 尚無商品）
--     - products       : 36 筆（35 未分類、36 已停售、34–36 從未被訂購）
--     - customers      : 60 筆（56–60 從未下單，含未格式化 phone 與 raw_note）
--     - wallets        : 60 筆（對應每位會員）
--     - orders         : 1,000 筆（涵蓋台灣時間 2025-07-02 至 2026-12-20；UTC 為 2025-07-01 至 2026-12-20，含午夜邊界時間）
--     - order_items    : 2,500 筆（每筆訂單 1–4 件不重複商品）
--     - inventory_logs : 236 筆（36 筆期初進貨 + 200 筆訂單扣庫存）
--     - event_logs     : 500 筆（含多樣化 JSONB payload）
--     - audit_events   : 0 筆（保留給第 3 章 Trigger 演練）
-- =============================================================================

BEGIN;

-- 1. 部門（6 筆；部門 6 刻意不指派任何員工）
INSERT INTO public.departments (department_id, department_code, department_name, cost_center, created_at)
OVERRIDING SYSTEM VALUE VALUES
    (1, 'EXEC',   '經營管理部', 'CC-100', '2023-01-02 09:00:00+08'),
    (2, 'ENG',    '平台研發部', 'CC-200', '2023-01-02 09:00:00+08'),
    (3, 'MKT',    '品牌行銷部', 'CC-300', '2023-01-15 09:00:00+08'),
    (4, 'OPS',    '營運物流部', 'CC-400', '2023-02-01 09:00:00+08'),
    (5, 'CS',     '客戶服務部', 'CC-500', '2023-02-15 09:00:00+08'),
    (6, 'FUTURE', '儲備專案部', 'CC-900', '2026-06-01 09:00:00+08');

-- 2. 員工（16 筆；4 層組織階層；員工 16 無所屬部門）
INSERT INTO public.employees (
    employee_id, employee_code, full_name, email, department_id, manager_id,
    job_title, salary, hired_on, is_active, created_at
)
OVERRIDING SYSTEM VALUE VALUES
    ( 1, 'E001', '陳志明', 'chen.zhiming@formosa-select.example',   1, NULL, '執行長',         180000.00, '2023-01-02', TRUE,  '2023-01-02 09:00:00+08'),
    ( 2, 'E002', '林雅婷', 'lin.yating@formosa-select.example',     2,    1, '技術副總',       140000.00, '2023-01-10', TRUE,  '2023-01-10 09:00:00+08'),
    ( 3, 'E003', '王建豪', 'wang.jianhao@formosa-select.example',   3,    1, '行銷總監',       120000.00, '2023-01-16', TRUE,  '2023-01-16 09:00:00+08'),
    ( 4, 'E004', '張淑芬', 'chang.shufen@formosa-select.example',   4,    1, '營運總監',       118000.00, '2023-02-01', TRUE,  '2023-02-01 09:00:00+08'),
    ( 5, 'E005', '李俊傑', 'li.junjie@formosa-select.example',      5,    4, '客服經理',        88000.00, '2023-02-20', TRUE,  '2023-02-20 09:00:00+08'),
    ( 6, 'E006', '黃詩涵', 'huang.shihan@formosa-select.example',   2,    2, '後端架構師',     112000.00, '2023-03-05', TRUE,  '2023-03-05 09:00:00+08'),
    ( 7, 'E007', '吳承翰', 'wu.chenghan@formosa-select.example',    2,    2, '資料工程師',      96000.00, '2023-04-12', TRUE,  '2023-04-12 09:00:00+08'),
    ( 8, 'E008', '蔡佳穎', 'tsai.jiaying@formosa-select.example',   2,    6, '資料庫管理師',   102000.00, '2023-06-01', TRUE,  '2023-06-01 09:00:00+08'),
    ( 9, 'E009', '許哲銘', 'hsu.zheming@formosa-select.example',    2,    6, '全端工程師',      78000.00, '2024-01-08', TRUE,  '2024-01-08 09:00:00+08'),
    (10, 'E010', '鄭宛臻', 'cheng.wanzhen@formosa-select.example',  3,    3, '數位行銷專員',    62000.00, '2023-07-03', TRUE,  '2023-07-03 09:00:00+08'),
    (11, 'E011', '謝明軒', 'hsieh.mingxuan@formosa-select.example', 3,    3, '內容企劃專員',    58000.00, '2024-03-11', TRUE,  '2024-03-11 09:00:00+08'),
    (12, 'E012', '楊詠晴', 'yang.yongqing@formosa-select.example',  4,    4, '倉儲調度專員',    56000.00, '2023-08-14', TRUE,  '2023-08-14 09:00:00+08'),
    (13, 'E013', '劉家豪', 'liu.jiahao@formosa-select.example',     4,    4, '供應鏈專員',      64000.00, '2024-02-19', TRUE,  '2024-02-19 09:00:00+08'),
    (14, 'E014', '郭怡君', 'kuo.yijun@formosa-select.example',      5,    5, '資深客服專員',    54000.00, '2023-09-01', TRUE,  '2023-09-01 09:00:00+08'),
    (15, 'E015', '賴柏宇', 'lai.boyu@formosa-select.example',       5,    5, '客服專員',        46000.00, '2025-01-06', FALSE, '2025-01-06 09:00:00+08'),
    (16, 'E016', '周佩珊', 'chou.peishan@formosa-select.example', NULL,   1, '外部法務顧問',    95000.00, '2025-06-01', TRUE,  '2025-06-01 09:00:00+08');

-- 3. 商品分類（14 筆；4 層樹狀結構；分類 14 刻意保留為空分類）
INSERT INTO public.categories (category_id, category_slug, category_name, parent_id, sort_order, is_active)
OVERRIDING SYSTEM VALUE VALUES
    ( 1, 'electronics',         '電子產品',       NULL, 10, TRUE),
    ( 2, 'home-living',         '居家生活',       NULL, 20, TRUE),
    ( 3, 'outdoor',             '戶外休閒',       NULL, 30, TRUE),
    ( 4, 'computers',           '電腦與周邊',        1, 11, TRUE),
    ( 5, 'audio',               '影音設備',          1, 12, TRUE),
    ( 6, 'kitchen',             '廚房用品',          2, 21, TRUE),
    ( 7, 'bedding',             '寢具織品',          2, 22, TRUE),
    ( 8, 'camping',             '露營裝備',          3, 31, TRUE),
    ( 9, 'keyboards',           '機械式鍵盤',        4, 111, TRUE),
    (10, 'monitors',            '顯示器',            4, 112, TRUE),
    (11, 'headphones',          '耳機',              5, 121, TRUE),
    (12, 'coffee-gear',         '手沖咖啡器具',      6, 211, TRUE),
    (13, 'wireless-keyboards',  '無線機械鍵盤',      9, 1111, TRUE),
    (14, 'seasonal-clearance',  '季節特賣保留區',    3, 39, FALSE);

-- 4. 商品（36 筆；35 無分類、36 停售、34–36 不會出現在任何訂單明細中）
INSERT INTO public.products (
    product_id, sku, product_name, category_id, unit_price, cost_price,
    stock_qty, tags, attributes, is_active, discontinued_at, created_at
)
OVERRIDING SYSTEM VALUE VALUES
    ( 1, 'SKU-KB-001', '青軸機械鍵盤 87 鍵',     9,  2490.00, 1450.00,  85, ARRAY['辦公', '機械鍵盤', '有線'],       '{"brand":"極光","switch":"blue","layout":"87","warranty_months":24,"weight_g":890}'::JSONB,  TRUE,  NULL, '2025-01-05 10:00:00+08'),
    ( 2, 'SKU-KB-002', '紅軸靜音機械鍵盤 104 鍵', 9,  2890.00, 1680.00,  60, ARRAY['辦公', '靜音', '機械鍵盤'],       '{"brand":"極光","switch":"red","layout":"104","warranty_months":24,"weight_g":1050}'::JSONB, TRUE,  NULL, '2025-01-06 10:00:00+08'),
    ( 3, 'SKU-WK-001', '三模無線茶軸鍵盤 75%',   13,  3490.00, 2050.00,  45, ARRAY['無線', '熱銷', '機械鍵盤'],       '{"brand":"島風","switch":"brown","layout":"75","wireless":["bluetooth","2.4g"],"battery_mah":4000}'::JSONB, TRUE, NULL, '2025-01-10 10:00:00+08'),
    ( 4, 'SKU-WK-002', '矮軸便攜無線鍵盤',       13,  2990.00, 1790.00,  70, ARRAY['無線', '輕薄', '出差'],           '{"brand":"島風","switch":"low-brown","layout":"68","wireless":["bluetooth","2.4g"],"weight_g":520}'::JSONB, TRUE, NULL, '2025-01-12 10:00:00+08'),
    ( 5, 'SKU-WK-003', '客製化鋁合金無線鍵盤',   13,  5690.00, 3400.00,  22, ARRAY['無線', '旗艦', '限量'],           '{"brand":"山岳","switch":"tactile","layout":"75","case":"cnc-aluminum","hot_swap":true}'::JSONB, TRUE, NULL, '2025-02-01 10:00:00+08'),
    ( 6, 'SKU-MN-001', '27 吋 2K IPS 螢幕',      10,  7990.00, 5200.00,  35, ARRAY['螢幕', '護眼', '熱銷'],           '{"brand":"澄視","size_inch":27,"resolution":"2560x1440","panel":"IPS","hz":100}'::JSONB, TRUE, NULL, '2025-01-15 10:00:00+08'),
    ( 7, 'SKU-MN-002', '32 吋 4K Type-C 螢幕',   10, 14900.00, 9800.00,  18, ARRAY['螢幕', '4K', '旗艦'],             '{"brand":"澄視","size_inch":32,"resolution":"3840x2160","panel":"IPS","usb_c_pd_w":90}'::JSONB, TRUE, NULL, '2025-01-20 10:00:00+08'),
    ( 8, 'SKU-MN-003', '24 吋 FHD 辦公螢幕',     10,  3890.00, 2550.00,  90, ARRAY['螢幕', '辦公', '入門'],           '{"brand":"澄視","size_inch":24,"resolution":"1920x1080","panel":"IPS","hz":75}'::JSONB, TRUE, NULL, '2025-01-22 10:00:00+08'),
    ( 9, 'SKU-CP-001', '人體工學垂直滑鼠',        4,  1290.00,  680.00, 110, ARRAY['辦公', '無線', '護腕'],           '{"brand":"島風","dpi":4000,"wireless":["bluetooth","2.4g"],"color":"graphite"}'::JSONB, TRUE, NULL, '2025-02-05 10:00:00+08'),
    (10, 'SKU-CP-002', 'USB-C 八合一擴充座',      4,  1690.00,  890.00, 130, ARRAY['出差', '辦公', '配件'],           '{"brand":"極光","ports":["hdmi","usb-a","sd","pd-100w"],"warranty_months":18}'::JSONB, TRUE, NULL, '2025-02-08 10:00:00+08'),
    (11, 'SKU-CP-003', '鋁合金筆電增高架',        4,   990.00,  460.00, 150, ARRAY['辦公', '收納', '入門'],           '{"brand":"禾作","material":"aluminum","max_inch":17,"foldable":true}'::JSONB, TRUE, NULL, '2025-02-10 10:00:00+08'),
    (12, 'SKU-HP-001', '主動降噪耳罩式耳機',     11,  6490.00, 3900.00,  40, ARRAY['無線', '降噪', '熱銷'],           '{"brand":"聲嶼","anc":true,"battery_hours":40,"codec":["aac","ldac"]}'::JSONB, TRUE, NULL, '2025-02-14 10:00:00+08'),
    (13, 'SKU-HP-002', '真無線通勤藍牙耳機',     11,  2690.00, 1490.00,  95, ARRAY['無線', '通勤', '輕量'],           '{"brand":"聲嶼","anc":true,"battery_hours":28,"waterproof":"IPX4"}'::JSONB, TRUE, NULL, '2025-02-18 10:00:00+08'),
    (14, 'SKU-HP-003', '監聽級有線開放式耳機',   11,  4590.00, 2750.00,  28, ARRAY['有線', '監聽', '發燒'],           '{"brand":"聲嶼","impedance_ohm":150,"cable_m":3.0,"connector":"6.35mm"}'::JSONB, TRUE, NULL, '2025-02-20 10:00:00+08'),
    (15, 'SKU-AU-001', '桌面藍牙書架喇叭組',      5,  4990.00, 3050.00,  32, ARRAY['音響', '無線', '居家'],           '{"brand":"聲嶼","power_w":60,"inputs":["bluetooth","optical","rca"]}'::JSONB, TRUE, NULL, '2025-03-01 10:00:00+08'),
    (16, 'SKU-AU-002', 'USB 動圈式播客麥克風',    5,  2290.00, 1280.00,  55, ARRAY['錄音', '辦公', '直播'],           '{"brand":"聲嶼","polar_pattern":"cardioid","sample_rate":"24bit/96kHz"}'::JSONB, TRUE, NULL, '2025-03-05 10:00:00+08'),
    (17, 'SKU-CF-001', '不鏽鋼細口溫控手沖壺',   12,  2190.00, 1180.00,  64, ARRAY['咖啡', '熱銷', '溫控'],           '{"brand":"霧焙","capacity_ml":600,"temp_range_c":[40,100],"material":"304-steel"}'::JSONB, TRUE, NULL, '2025-03-10 10:00:00+08'),
    (18, 'SKU-CF-002', '錐形陶瓷濾杯 V60 組',    12,   780.00,  340.00, 180, ARRAY['咖啡', '入門', '台灣製'],         '{"brand":"霧焙","size":"02","material":"ceramic","origin":"Taiwan"}'::JSONB, TRUE, NULL, '2025-03-12 10:00:00+08'),
    (19, 'SKU-CF-003', '五軸不鏽鋼刀盤手搖磨豆機',12,  3290.00, 1850.00,  48, ARRAY['咖啡', '露營', '旗艦'],           '{"brand":"霧焙","burr_mm":38,"clicks_per_round":36,"weight_g":465}'::JSONB, TRUE, NULL, '2025-03-15 10:00:00+08'),
    (20, 'SKU-CF-004', '計時電子咖啡秤 0.1g',    12,  1090.00,  520.00, 120, ARRAY['咖啡', '配件', '防水'],           '{"brand":"霧焙","precision_g":0.1,"max_g":2000,"usb_c":true}'::JSONB, TRUE, NULL, '2025-03-18 10:00:00+08'),
    (21, 'SKU-KT-001', '日本鑄鐵平底煎鍋 26cm',   6,  2890.00, 1690.00,  42, ARRAY['廚房', '鑄鐵', '耐用'],           '{"brand":"灶光","diameter_cm":26,"induction":true,"weight_kg":2.1}'::JSONB, TRUE, NULL, '2025-03-20 10:00:00+08'),
    (22, 'SKU-KT-002', '雙層真空保溫隨行杯 500ml',6,   690.00,  290.00, 210, ARRAY['通勤', '環保', '熱銷'],           '{"brand":"灶光","capacity_ml":500,"keep_hot_h":8,"coating":"ceramic"}'::JSONB, TRUE, NULL, '2025-03-25 10:00:00+08'),
    (23, 'SKU-KT-003', '相思木砧板大容量款',      6,   890.00,  390.00,  88, ARRAY['廚房', '木質', '收納'],           '{"brand":"禾作","material":"acacia","size_cm":"40x28x2.5"}'::JSONB, TRUE, NULL, '2025-04-01 10:00:00+08'),
    (24, 'SKU-BD-001', '天絲涼感雙人床包四件組',  7,  3690.00, 2050.00,  52, ARRAY['居家', '涼感', '熱銷'],           '{"brand":"眠森","size":"queen","material":"lyocell-100","thread_count":60}'::JSONB, TRUE, NULL, '2025-04-05 10:00:00+08'),
    (25, 'SKU-BD-002', '記憶棉護頸人體工學枕',    7,  1590.00,  780.00,  76, ARRAY['居家', '護頸', '舒眠'],           '{"brand":"眠森","height_cm":[9,11],"washable_cover":true}'::JSONB, TRUE, NULL, '2025-04-08 10:00:00+08'),
    (26, 'SKU-BD-003', '四季款有機棉華夫格蓋毯',  7,  1890.00,  960.00,  66, ARRAY['居家', '棉質', '四季'],           '{"brand":"眠森","size_cm":"150x200","material":"organic-cotton"}'::JSONB, TRUE, NULL, '2025-04-12 10:00:00+08'),
    (27, 'SKU-BD-004', '亞麻透氣抱枕套（二入）',  7,   650.00,  260.00, 140, ARRAY['居家', '棉質', '佈置'],           '{"brand":"禾作","size_cm":"45x45","pack":2,"color":"oatmeal"}'::JSONB, TRUE, NULL, '2025-04-15 10:00:00+08'),
    (28, 'SKU-CM-001', '輕量雙人自立露營帳篷',    8,  5990.00, 3600.00,  26, ARRAY['露營', '輕量', '防水'],           '{"brand":"山岳","capacity":2,"waterproof_mm":3000,"weight_kg":1.85}'::JSONB, TRUE, NULL, '2025-04-20 10:00:00+08'),
    (29, 'SKU-CM-002', '摺疊鋁合金高背露營椅',    8,  1790.00,  920.00,  74, ARRAY['露營', '輕量', '熱銷'],           '{"brand":"山岳","max_load_kg":120,"weight_kg":1.15,"fold_cm":"42x14"}'::JSONB, TRUE, NULL, '2025-04-22 10:00:00+08'),
    (30, 'SKU-CM-003', '充電式復古露營燈',        8,  1190.00,  560.00,  92, ARRAY['露營', '防水', '氣氛'],           '{"brand":"山岳","lumens":[20,380],"battery_hours":70,"color_temp":"warm"}'::JSONB, TRUE, NULL, '2025-04-25 10:00:00+08'),
    (31, 'SKU-OD-001', '防潑水登山後背包 30L',    3,  2790.00, 1520.00,  58, ARRAY['戶外', '防水', '登山'],           '{"brand":"山岳","volume_l":30,"rain_cover":true,"weight_kg":0.95}'::JSONB, TRUE, NULL, '2025-05-01 10:00:00+08'),
    (32, 'SKU-OD-002', '碳纖維三節快扣登山杖',    3,  1490.00,  740.00,  84, ARRAY['戶外', '輕量', '登山'],           '{"brand":"山岳","material":"carbon","length_cm":[63,135],"pair":false}'::JSONB, TRUE, NULL, '2025-05-05 10:00:00+08'),
    (33, 'SKU-OD-003', '鈦金屬折疊餐具組',        3,   880.00,  420.00, 115, ARRAY['露營', '環保', '輕量'],           '{"brand":"山岳","material":"titanium","pieces":3,"weight_g":52}'::JSONB, TRUE, NULL, '2025-05-08 10:00:00+08'),
    (34, 'SKU-EX-001', '限量紀念純銅濾架（未售）',12,  4200.00, 2600.00,  10, ARRAY['咖啡', '限量', '收藏'],           '{"brand":"霧焙","material":"brass","edition":"2026-annual"}'::JSONB, TRUE, NULL, '2026-10-01 10:00:00+08'),
    (35, 'SKU-EX-002', '待分類樣品展示組',      NULL,   500.00,  200.00,   5, ARRAY['樣品'],                           '{"note":"尚未指定分類","draft":true}'::JSONB, TRUE, NULL, '2026-10-15 10:00:00+08'),
    (36, 'SKU-EX-003', '舊版藍牙耳機初代（停售）',11,  1990.00, 1100.00,   0, ARRAY['停售', '無線'],                   '{"brand":"聲嶼","generation":1,"eol":true}'::JSONB, FALSE, '2025-12-31 23:59:59+08', '2024-05-01 10:00:00+08');

-- 5. 會員（60 筆；56–60 不會出現在任何訂單；刻意保留部分未清理 phone / raw_note）
INSERT INTO public.customers (
    customer_id, email, full_name, phone, city, tier, referred_by,
    referral_code, interests, preferences, raw_note, registered_at
)
OVERRIDING SYSTEM VALUE
SELECT
    g AS customer_id,
    'member' || LPAD(g::TEXT, 3, '0') || '@example.tw' AS email,
    (ARRAY['陳', '林', '黃', '張', '李', '王', '吳', '劉', '蔡', '楊'])[1 + ((g - 1) % 10)] ||
    (ARRAY['小明', '佳慧', '俊傑', '雅雯', '家豪', '心怡', '冠宇', '佩君', '建廷', '怡芳', '志偉', '詩婷'])[1 + ((g - 1) % 12)] AS full_name,
    CASE
        WHEN g % 10 = 0 THEN NULL
        WHEN g % 5 = 0  THEN '  09' || LPAD((10000000 + g * 12345)::TEXT, 8, '0') || ' '
        WHEN g % 3 = 0  THEN '09' || LPAD((10 + (g % 80))::TEXT, 2, '0') || '-' || LPAD((100 + g)::TEXT, 3, '0') || '-' || LPAD((200 + g)::TEXT, 3, '0')
        ELSE '09' || LPAD((20000000 + g * 11111)::TEXT, 8, '0')
    END AS phone,
    (ARRAY['台北市', '新北市', '桃園市', '台中市', '台南市', '高雄市', '新竹市', '嘉義市'])[1 + ((g - 1) % 8)] AS city,
    CASE
        WHEN g <= 6  THEN 'platinum'
        WHEN g <= 18 THEN 'gold'
        WHEN g <= 36 THEN 'silver'
        ELSE 'standard'
    END AS tier,
    CASE
        WHEN g <= 10 OR g % 7 = 0 THEN NULL
        ELSE 1 + ((g - 2) % 10)
    END AS referred_by,
    CASE
        WHEN g % 12 = 0 THEN NULL
        ELSE 'REF-' || LPAD(g::TEXT, 4, '0')
    END AS referral_code,
    CASE (g % 4)
        WHEN 0 THEN ARRAY['咖啡', '居家']
        WHEN 1 THEN ARRAY['科技', '辦公', '音響']
        WHEN 2 THEN ARRAY['露營', '登山']
        ELSE        ARRAY['居家', '廚房', '咖啡']
    END AS interests,
    jsonb_build_object(
        'newsletter', (g % 2 = 0),
        'invoice_type', (ARRAY['cloud', 'paper', 'company'])[1 + (g % 3)],
        'preferred_lang', 'zh-TW',
        'delivery_window', (ARRAY['morning', 'afternoon', 'evening'])[1 + (g % 3)]
    ) AS preferences,
    CASE
        WHEN g % 6 = 0 THEN '  VIP 優先出貨 /  vip_tag  '
        WHEN g % 6 = 1 THEN '平日上班時間收件'
        WHEN g % 6 = 2 THEN '  請放管理室代收 '
        WHEN g % 6 = 3 THEN NULL
        WHEN g % 6 = 4 THEN 'PHONE_VERIFY: ok'
        ELSE '  偏好週末配送  '
    END AS raw_note,
    TIMESTAMPTZ '2024-01-10 09:00:00+08'
        + ((g * 9) % 520) * INTERVAL '1 day'
        + (g % 12) * INTERVAL '1 hour' AS registered_at
FROM generate_series(1, 60) AS g;

-- 6. 會員錢包（60 筆）
INSERT INTO public.wallets (wallet_id, customer_id, balance, updated_at)
OVERRIDING SYSTEM VALUE
SELECT
    g AS wallet_id,
    g AS customer_id,
    ROUND((500 + ((g * 173) % 9500))::NUMERIC, 2) AS balance,
    TIMESTAMPTZ '2026-06-01 00:00:00+08' + (g * INTERVAL '1 hour') AS updated_at
FROM generate_series(1, 60) AS g;

-- 7. 訂單主表（1,000 筆；金額將於插入 order_items 後以匯總結果精確回填）
-- 訂單 1–3 刻意設定在 2026-02-28 23:59:59.500+08 與 2026-03-01 00:00:00+08，
-- 用來重現 BETWEEN 查詢時間邊界誤差。
INSERT INTO public.orders (
    order_id, order_no, customer_id, handled_by, status, coupon_code,
    subtotal_amount, discount_amount, total_amount, ordered_at, paid_at, metadata
)
OVERRIDING SYSTEM VALUE
SELECT
    g AS order_id,
    'FS-' || TO_CHAR(ts.ordered_at AT TIME ZONE 'Asia/Taipei', 'YYYYMM') || '-' || LPAD(g::TEXT, 5, '0') AS order_no,
    1 + ((g - 1) % 55) AS customer_id,
    CASE WHEN g % 5 = 0 THEN NULL ELSE 1 + (g % 15) END AS handled_by,
    st.status,
    CASE
        WHEN g % 11 = 0 THEN 'WELCOME100'
        WHEN g % 17 = 0 THEN 'VIP200'
        WHEN g % 23 = 0 THEN 'FREESHIP'
        ELSE NULL
    END AS coupon_code,
    0.00 AS subtotal_amount,
    0.00 AS discount_amount,
    0.00 AS total_amount,
    ts.ordered_at,
    CASE
        WHEN st.status IN ('pending', 'cancelled') THEN NULL
        ELSE ts.ordered_at + ((g % 45) + 5) * INTERVAL '1 minute'
    END AS paid_at,
    jsonb_build_object(
        'channel', (ARRAY['web', 'ios_app', 'android_app', 'line_mini'])[1 + (g % 4)],
        'payment_method', (ARRAY['credit_card', 'line_pay', 'atm_transfer', 'apple_pay'])[1 + ((g * 3) % 4)],
        'shipping_city', (ARRAY['台北市', '新北市', '桃園市', '台中市', '台南市', '高雄市', '新竹市', '嘉義市'])[1 + ((g - 1) % 8)],
        'is_gift', (g % 15 = 0),
        'utm', jsonb_build_object(
            'source', (ARRAY['direct', 'google', 'newsletter', 'instagram'])[1 + (g % 4)],
            'campaign', CASE WHEN g % 4 = 0 THEN 'none' ELSE '2026_promo' END
        )
    ) AS metadata
FROM generate_series(1, 1000) AS g
CROSS JOIN LATERAL (
    SELECT CASE
        WHEN g = 1 THEN TIMESTAMPTZ '2026-02-28 23:59:59.500+08'
        WHEN g = 2 THEN TIMESTAMPTZ '2026-03-01 00:00:00+08'
        WHEN g = 3 THEN TIMESTAMPTZ '2026-03-01 00:00:00.001+08'
        ELSE TIMESTAMPTZ '2025-07-01 08:00:00+08'
             + ((g * 13) % 538) * INTERVAL '1 day'
             + ((g * 37) % 1440) * INTERVAL '1 minute'
    END AS ordered_at
) AS ts
CROSS JOIN LATERAL (
    SELECT CASE
        WHEN g % 20 = 0        THEN 'pending'
        WHEN g % 33 = 0        THEN 'refunded'
        WHEN g % 8  = 0        THEN 'cancelled'
        WHEN g % 10 = 1        THEN 'paid'
        WHEN g % 10 IN (2, 3)  THEN 'shipped'
        ELSE 'completed'
    END AS status
) AS st;

-- 8. 訂單明細（每張訂單 1–4 筆；只取商品 1–33，確保商品 34–36 從未被訂購）
-- 因 gcd(5, 33) = 1，同一 order_id 內 k = 0..3 的 product_id 保證不重複。
INSERT INTO public.order_items (order_id, product_id, quantity, unit_price)
SELECT
    o.order_id,
    1 + ((o.order_id * 7 + k * 5) % 33) AS product_id,
    1 + ((o.order_id + k) % 3) AS quantity,
    p.unit_price
FROM public.orders AS o
CROSS JOIN LATERAL generate_series(0, (o.order_id % 4)) AS k
INNER JOIN public.products AS p
    ON p.product_id = 1 + ((o.order_id * 7 + k * 5) % 33);

-- 依明細匯總回填 orders 金額，確保符合 ck_orders_total_matches
UPDATE public.orders AS o
SET
    subtotal_amount = sub.subtotal,
    discount_amount = LEAST(
        sub.subtotal,
        CASE o.coupon_code
            WHEN 'WELCOME100' THEN 100.00
            WHEN 'VIP200'     THEN 200.00
            WHEN 'FREESHIP'   THEN  60.00
            ELSE 0.00
        END
    ),
    total_amount = sub.subtotal - LEAST(
        sub.subtotal,
        CASE o.coupon_code
            WHEN 'WELCOME100' THEN 100.00
            WHEN 'VIP200'     THEN 200.00
            WHEN 'FREESHIP'   THEN  60.00
            ELSE 0.00
        END
    )
FROM (
    SELECT order_id, SUM(line_total) AS subtotal
    FROM public.order_items
    GROUP BY order_id
) AS sub
WHERE o.order_id = sub.order_id;

-- 9. 庫存異動紀錄（36 筆期初進貨 + 前 200 筆明細的扣庫存紀錄）
INSERT INTO public.inventory_logs (product_id, change_qty, reason, reference_order_id, recorded_at)
SELECT
    p.product_id,
    p.stock_qty + 50,
    'restock',
    NULL,
    TIMESTAMPTZ '2025-06-20 09:00:00+08' + (p.product_id * INTERVAL '10 minutes')
FROM public.products AS p
ORDER BY p.product_id;

INSERT INTO public.inventory_logs (product_id, change_qty, reason, reference_order_id, recorded_at)
SELECT
    oi.product_id,
    -oi.quantity,
    'order_deduct',
    oi.order_id,
    o.ordered_at + INTERVAL '2 minutes'
FROM public.order_items AS oi
INNER JOIN public.orders AS o ON o.order_id = oi.order_id
ORDER BY oi.order_item_id
LIMIT 200;

-- 10. 行為事件日誌（500 筆 JSONB payload，供第 3 章與第 4 章 GIN 索引練習）
INSERT INTO public.event_logs (event_type, customer_id, severity, payload, occurred_at)
SELECT
    ev.event_type,
    CASE WHEN g % 13 = 0 THEN NULL ELSE 1 + ((g - 1) % 60) END AS customer_id,
    CASE
        WHEN ev.event_type = 'payment_failed' THEN 'error'
        WHEN g % 19 = 0 THEN 'warn'
        WHEN g % 29 = 0 THEN 'debug'
        ELSE 'info'
    END AS severity,
    CASE ev.event_type
        WHEN 'search' THEN jsonb_build_object(
            'keyword', (ARRAY['機械鍵盤', '咖啡壺', '露營帳篷', '降噪耳機', '天絲床包'])[1 + (g % 5)],
            'results_count', (g * 3) % 24,
            'filters', jsonb_build_object('in_stock', true, 'sort', (ARRAY['price_asc', 'popular'])[1 + (g % 2)]),
            'tags', jsonb_build_array('web', 'search')
        )
        WHEN 'payment_failed' THEN jsonb_build_object(
            'order_no', 'FS-RETRY-' || LPAD(g::TEXT, 4, '0'),
            'gateway', (ARRAY['ecpay', 'newebpay', 'line_pay'])[1 + (g % 3)],
            'error_code', (ARRAY['CARD_DECLINED', 'TIMEOUT', '3DS_FAILED'])[1 + (g % 3)],
            'retryable', (g % 3 <> 0),
            'latency_ms', 800 + ((g * 71) % 4200)
        )
        ELSE jsonb_build_object(
            'page', (ARRAY['/products', '/cart', '/checkout', '/categories/coffee-gear'])[1 + (g % 4)],
            'sku', 'SKU-KB-00' || (1 + (g % 2))::TEXT,
            'duration_ms', 120 + ((g * 43) % 900),
            'device', jsonb_build_object('os', (ARRAY['macOS', 'Windows', 'iOS', 'Android'])[1 + (g % 4)], 'mobile', (g % 2 = 0)),
            'tags', jsonb_build_array('funnel', ev.event_type)
        )
    END AS payload,
    TIMESTAMPTZ '2026-01-01 00:00:00+08'
        + ((g * 7) % 350) * INTERVAL '1 day'
        + ((g * 29) % 1440) * INTERVAL '1 minute' AS occurred_at
FROM generate_series(1, 500) AS g
CROSS JOIN LATERAL (
    SELECT CASE
        WHEN g % 16 = 0 THEN 'payment_failed'
        WHEN g % 5  = 0 THEN 'search'
        WHEN g % 4  = 0 THEN 'checkout_start'
        WHEN g % 3  = 0 THEN 'add_to_cart'
        ELSE 'page_view'
    END AS event_type
) AS ev;

-- 11. 同步所有 Identity 欄位對應的序列，確保後續練習 INSERT 不會主鍵衝突
SELECT setval(pg_get_serial_sequence('public.departments',    'department_id'), COALESCE((SELECT MAX(department_id) FROM public.departments), 1),    TRUE);
SELECT setval(pg_get_serial_sequence('public.employees',      'employee_id'),   COALESCE((SELECT MAX(employee_id)   FROM public.employees), 1),      TRUE);
SELECT setval(pg_get_serial_sequence('public.categories',     'category_id'),   COALESCE((SELECT MAX(category_id)   FROM public.categories), 1),     TRUE);
SELECT setval(pg_get_serial_sequence('public.products',       'product_id'),    COALESCE((SELECT MAX(product_id)    FROM public.products), 1),       TRUE);
SELECT setval(pg_get_serial_sequence('public.customers',      'customer_id'),   COALESCE((SELECT MAX(customer_id)   FROM public.customers), 1),      TRUE);
SELECT setval(pg_get_serial_sequence('public.wallets',        'wallet_id'),     COALESCE((SELECT MAX(wallet_id)     FROM public.wallets), 1),        TRUE);
SELECT setval(pg_get_serial_sequence('public.orders',         'order_id'),      COALESCE((SELECT MAX(order_id)      FROM public.orders), 1),         TRUE);
SELECT setval(pg_get_serial_sequence('public.order_items',    'order_item_id'), COALESCE((SELECT MAX(order_item_id) FROM public.order_items), 1),    TRUE);
SELECT setval(pg_get_serial_sequence('public.inventory_logs', 'log_id'),        COALESCE((SELECT MAX(log_id)        FROM public.inventory_logs), 1), TRUE);
SELECT setval(pg_get_serial_sequence('public.event_logs',     'event_id'),      COALESCE((SELECT MAX(event_id)      FROM public.event_logs), 1),     TRUE);
SELECT setval(pg_get_serial_sequence('public.audit_events',   'audit_id'),      1, FALSE);

COMMIT;

-- 更新統計資訊，讓第 4 章 EXPLAIN ANALYZE 一開始就有準確估計
ANALYZE;

-- 快速驗證筆數
SELECT 'departments'    AS table_name, COUNT(*) AS row_count FROM public.departments
UNION ALL SELECT 'employees',      COUNT(*) FROM public.employees
UNION ALL SELECT 'categories',     COUNT(*) FROM public.categories
UNION ALL SELECT 'products',       COUNT(*) FROM public.products
UNION ALL SELECT 'customers',      COUNT(*) FROM public.customers
UNION ALL SELECT 'wallets',        COUNT(*) FROM public.wallets
UNION ALL SELECT 'orders',         COUNT(*) FROM public.orders
UNION ALL SELECT 'order_items',    COUNT(*) FROM public.order_items
UNION ALL SELECT 'inventory_logs', COUNT(*) FROM public.inventory_logs
UNION ALL SELECT 'event_logs',     COUNT(*) FROM public.event_logs
UNION ALL SELECT 'audit_events',   COUNT(*) FROM public.audit_events
ORDER BY table_name;
```
