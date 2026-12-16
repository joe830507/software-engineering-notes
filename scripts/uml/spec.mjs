// 規格文件範例（docs/examples/spec）用的圖
import { Diagram, C, box, textWidth } from './svg.mjs'

/** 外部實體／一般方框 */
function block(d, x, y, w, h, lines, { fill = C.node, dash, sub } = {}) {
  d.rect(x, y, w, h, { rx: 8, fill, dash })
  if (sub) {
    d.text(x + w / 2, y + h / 2 - 9, lines, { size: 14, weight: 600 })
    d.text(x + w / 2, y + h / 2 + 11, sub, { size: 12, fill: C.muted })
  } else d.lines(x + w / 2, y + h / 2, Array.isArray(lines) ? lines : [lines], { size: 14, weight: 600 })
  return box(x, y, w, h)
}

/** UML 部署圖的立體節點 */
function node3d(d, x, y, w, h, title, sub, { depth = 10 } = {}) {
  d.poly([[x, y], [x + depth, y - depth], [x + w + depth, y - depth], [x + w, y]], { fill: C.nodeAlt })
  d.poly([[x + w, y], [x + w + depth, y - depth], [x + w + depth, y + h - depth], [x + w, y + h]], { fill: C.nodeAlt })
  d.rect(x, y, w, h, { fill: C.node })
  if (sub) {
    d.text(x + w / 2, y + h / 2 - 9, title, { size: 14, weight: 600 })
    d.text(x + w / 2, y + h / 2 + 11, sub, { size: 12, fill: C.muted })
  } else d.text(x + w / 2, y + h / 2, title, { size: 14, weight: 600 })
  return box(x, y, w, h)
}

// ---------------------------------------------------------------- 總覽
export function specFlow() {
  const d = new Diagram(820, 610, { title: '規格文件由上而下的推導' })
  const bx = 40, bw = 140, bh = 50
  const rows = [
    ['PRD', 50, '為什麼做？給誰用？做哪些功能？', '產出：商業目標、使用者、功能清單'],
    ['SRS', 140, '系統「必須」做到什麼？做到多好？', '產出：可驗證的需求條目'],
    ['SA', 230, '業務規則是什麼？系統邊界在哪？流程怎麼走？', '產出：用例、流程、業務規則'],
    ['SDD', 320, '用什麼架構、拆成哪些模組、怎麼實作？', '拆成以下四份設計文件'],
    ['Test', 555, '怎麼證明上面每一條都做到了？', '產出：測試計畫與測試案例'],
  ]
  const boxes = rows.map(([name, cy, q, out]) => {
    const b = d.action(bx + bw / 2, cy, name, { w: bw, h: bh, size: 16 })
    d.text(bx + bw + 30, cy - 10, q, { size: 15, anchor: 'start' })
    d.text(bx + bw + 30, cy + 13, out, { size: 13, anchor: 'start', fill: C.muted })
    return b
  })
  for (let i = 0; i < boxes.length - 1; i++) d.edge([boxes[i].bottom, boxes[i + 1].top])

  // SDD 之下的四份文件
  const subs = [
    ['畫面說明', '每個畫面長怎樣', '按鈕和規則'],
    ['ADR', '為什麼選這個方案', '而不是另一個'],
    ['API Spec', '服務之間', '怎麼溝通'],
    ['DB Design', '資料怎麼存', ''],
  ]
  const sdd = boxes[3]
  const busY = 395
  const xs = subs.map((_, i) => 225 + i * 145)
  d.edge([[sdd.x + bw - 30, sdd.y + bh], [sdd.x + bw - 30, busY], [xs[xs.length - 1] + 65, busY]], { end: null })
  subs.forEach(([name, a, b], i) => {
    const x = xs[i]
    d.edge([[x + 65, busY], [x + 65, 415]])
    d.rect(x, 415, 130, 82, { rx: 8, fill: C.nodeAlt })
    d.text(x + 65, 437, name, { size: 14, weight: 700 })
    d.text(x + 65, 461, a, { size: 12, fill: C.muted })
    if (b) d.text(x + 65, 479, b, { size: 12, fill: C.muted })
  })
  return d
}

// ---------------------------------------------------------------- PRD
export function prdMainFlow() {
  const d = new Diagram(720, 880, { title: 'PRD 主流程：建立資料表 DDL' })
  const m = 300, side = 560
  const start = d.start(m, 36)
  const open = d.action(m, 96, '開啟工具')
  const q1 = d.diamond(m, 170, { label: '有上次內容？', labelSide: 'left' })
  const restore = d.action(side, 170, '自動還原')
  const def = d.action(m, 245, ['顯示預設', '（一個 ID 主鍵欄）'])
  const m1 = d.diamond(m, 325)
  const setup = d.action(m, 395, ['填寫資料表設定', '（表名、版本…）'])
  const edit = d.action(m, 475, '新增／編輯欄位')
  const view = d.action(m, 550, '查看即時 SQL 與檢核訊息')
  const q2 = d.diamond(m, 625, { label: '有錯誤？', labelSide: 'left' })
  const fix = d.action(side, 625, '修正')
  const copy = d.action(m, 700, '複製 SQL 或下載 .sql')
  const send = d.action(m, 775, '貼到遷移腳本／送 DBA 審核')
  const end = d.end(m, 842)

  d.edge([start.bottom, open.top])
  d.edge([open.bottom, q1.top])
  d.edge([q1.right, restore.left], { label: '[是]', labelAt: [(q1.right[0] + restore.left[0]) / 2, 158] })
  d.edge([q1.bottom, def.top], { label: '[否]', labelAt: [m + 22, 200] })
  d.edge([def.bottom, m1.top])
  d.edge([restore.bottom, [side, 325], m1.right])
  d.edge([m1.bottom, setup.top])
  d.edge([setup.bottom, edit.top])
  d.edge([edit.bottom, view.top])
  d.edge([view.bottom, q2.top])
  d.edge([q2.right, fix.left], { label: '[是]', labelAt: [(q2.right[0] + fix.left[0]) / 2, 613] })
  d.edge([fix.top, [side, 475], edit.right])
  d.edge([q2.bottom, copy.top], { label: '[否]', labelAt: [m + 22, 660] })
  d.edge([copy.bottom, send.top])
  d.edge([send.bottom, end.top])
  return d
}

export function prdTemplateFlow() {
  const d = new Diagram(860, 230, { title: 'PRD v1.1 流程：從範本建表' })
  const steps = ['登入', '範本庫', '搜尋（關鍵字／標籤）', '預覽 SQL', '「用這個範本開始」', '載入到產生器', '修改表名與欄位', '複製 SQL']
  const w = 180, h = 52, xs = [25, 235, 445, 655], ys = [40, 150]
  const bs = steps.map((s, i) => {
    const x = xs[i % 4], y = ys[Math.floor(i / 4)]
    d.rect(x, y, w, h, { rx: 10, fill: C.node })
    d.circle(x + 18, y + h / 2, 11, { fill: C.stroke })
    d.text(x + 18, y + h / 2, String(i + 1), { size: 12, weight: 700, fill: C.bg })
    d.text(x + 32 + (w - 32) / 2, y + h / 2, s, { size: 13 })
    return box(x, y, w, h)
  })
  for (let i = 0; i < bs.length - 1; i++) {
    if (i === 3) d.edge([bs[3].bottom, [bs[3].cx, 121], [bs[4].cx, 121], bs[4].top])
    else d.edge([bs[i].right, bs[i + 1].left])
  }
  return d
}

// ---------------------------------------------------------------- SA
export function saContext() {
  const d = new Diagram(860, 480, { title: 'SA 系統環境圖' })
  d.actor(430, 58, '使用者（工程師）')
  const sys = d.rect(300, 200, 260, 86, { rx: 14, fill: C.nodeAlt, sw: 2 }) && box(300, 200, 260, 86)
  d.text(430, 230, 'SQL 產生器', { size: 17, weight: 700 })
  d.text(430, 256, 'v1.0 純前端；v1.1 前端 + 範本服務', { size: 12.5, fill: C.muted })

  d.edge([[412, 122], [412, sys.y]], { label: '表單輸入', labelAt: [404, 160], labelOpts: { anchor: 'end' } })
  d.edge([[448, sys.y], [448, 122]], { label: 'SQL 預覽、檢核訊息', labelAt: [456, 160], labelOpts: { anchor: 'start' } })

  const clip = block(d, 40, 211, 170, 64, '剪貼簿／.sql 檔')
  d.edge([sys.left, clip.right], { label: 'SQL 文字', labelAt: [255, 228] })
  const sso = block(d, 650, 211, 170, 64, '公司 SSO', { sub: 'v1.1' })
  d.edge([sys.right, sso.left], { label: '登入', labelAt: [605, 228] })
  const store = block(d, 250, 380, 170, 64, '瀏覽器儲存', { sub: 'localStorage' })
  d.edge([[335, sys.y + sys.h], [335, store.y]], { start: 'arrow', label: '草稿（讀寫）', labelAt: [335, 333] })
  const db = block(d, 470, 380, 170, 64, '範本資料庫', { sub: 'v1.1' })
  d.edge([[525, sys.y + sys.h], [525, 330], [555, 330], [555, db.y]], { start: 'arrow', label: '範本 CRUD', labelAt: [555, 352] })

  // 系統外
  const ora = block(d, 40, 380, 170, 64, 'Oracle 目標資料庫', { sub: '系統外，不連線', fill: C.bg, dash: '6 4' })
  d.edge([clip.bottom, ora.top], { dash: true, end: 'open', label: '使用者自行執行', labelAt: [125, 328] })
  return d
}

export function saProcess() {
  const d = new Diagram(900, 340, { title: 'SA 產生 SQL 的處理流程' })
  const input = d.action(90, 170, '使用者輸入')
  const upd = d.action(285, 170, ['更新資料表定義', '（記憶體中）'])
  const g1 = d.action(490, 70, '產生 SQL')
  const g2 = d.action(660, 70, '語法上色')
  const v1 = d.action(490, 170, '執行檢核')
  const v2 = d.action(660, 170, '錯誤／提醒')
  const s1 = d.action(490, 270, '保存草稿')
  const ui = d.action(815, 170, '更新畫面')
  d.edge([input.right, upd.left])
  const bx = 395
  d.edge([upd.right, [bx, 170]], { end: null })
  d.edge([[bx, 70], [bx, 270]], { end: null })
  d.edge([[bx, 70], g1.left])
  d.edge([[bx, 170], v1.left])
  d.edge([[bx, 270], s1.left])
  d.edge([g1.right, g2.left])
  d.edge([v1.right, v2.left])
  d.edge([g2.right, [ui.cx, 70], ui.top])
  d.edge([v2.right, ui.left])
  d.label(490, 318, '三條分支讀同一份資料表定義，彼此獨立', { size: 12.5, fill: C.muted, bg: null })
  return d
}

// ---------------------------------------------------------------- 畫面說明
export function screenLayout() {
  const d = new Diagram(860, 580, { title: '畫面配置：Oracle 資料表產生器' })
  d.rect(20, 20, 820, 540, { rx: 12, fill: C.panel, stroke: C.border })
  d.text(44, 48, 'Oracle 資料表產生器', { size: 18, weight: 700, anchor: 'start' })
  d.add(`<line x1="20" y1="70" x2="840" y2="70" stroke="${C.border}"/>`)

  const section = (y, label) => d.text(44, y, label, { size: 15, weight: 700, anchor: 'start', fill: C.accent })
  const input = (x, y, w, ph) => {
    d.rect(x, y, w, 30, { rx: 5, fill: C.bg, stroke: C.border, sw: 1 })
    d.text(x + 10, y + 15, ph, { size: 12.5, anchor: 'start', fill: C.muted })
  }
  const check = (x, y, label, on = false) => {
    d.rect(x, y - 7, 14, 14, { rx: 3, fill: on ? C.stroke : C.bg, stroke: C.strokeSoft, sw: 1.2 })
    if (on) d.add(`<path d="M${x + 3},${y} L${x + 6},${y + 3} L${x + 11},${y - 4}" fill="none" stroke="${C.bg}" stroke-width="2"/>`)
    if (label) d.text(x + 22, y, label, { size: 13, anchor: 'start' })
  }
  const button = (xr, y, labels, primary = false) => {
    let x = xr
    for (const l of [...labels].reverse()) {
      const w = textWidth(l, 12.5) + 24
      x -= w
      d.rect(x, y - 14, w, 28, { rx: 6, fill: primary ? C.stroke : C.nodeAlt, stroke: primary ? C.stroke : C.border, sw: 1 })
      d.text(x + w / 2, y, l, { size: 12.5, fill: primary ? C.bg : C.text, weight: primary ? 700 : 400 })
      x -= 8
    }
  }

  // ① 資料表設定
  section(94, '① 資料表設定')
  input(44, 110, 250, 'Schema')
  input(304, 110, 250, '資料表名稱＊')
  input(564, 110, 250, '資料表空間')
  input(44, 150, 250, '資料表說明（COMMENT）')
  input(304, 150, 250, '主鍵約束名稱')
  input(564, 150, 250, '目標版本　▾')
  check(46, 202, '名稱轉大寫', true)
  check(176, 202, '加上雙引號')
  check(306, 202, '先刪除舊表')
  check(436, 202, 'IF NOT EXISTS')
  d.add(`<line x1="44" y1="228" x2="816" y2="228" stroke="${C.border}"/>`)

  // ② 欄位
  section(254, '② 欄位（N）')
  button(816, 254, ['＋ 新增欄位', '載入範例', '全部重設'])
  const cols = [['#', 32], ['名稱', 84], ['型別', 84], ['長度', 52], ['小數', 52], ['PK', 38], ['NN', 38], ['UQ', 38], ['預設值', 78], ['說明', 80], ['操作', 196]]
  let x = 44
  d.rect(44, 276, 772, 30, { rx: 0, fill: C.nodeAlt, stroke: C.border, sw: 1 })
  d.rect(44, 306, 772, 34, { rx: 0, fill: C.bg, stroke: C.border, sw: 1 })
  const cells = ['1', 'ID', 'NUMBER', '10', '', 'on', 'on', 'off', '', '主鍵', 'ops']
  cols.forEach(([h, w], i) => {
    d.text(x + w / 2, 291, h, { size: 12.5, weight: 700 })
    const v = cells[i]
    if (v === 'on' || v === 'off') check(x + w / 2 - 7, 323, '', v === 'on')
    else if (v === 'ops') {
      ;['進階', '↑', '↓', '⧉', '✕'].forEach((o, k) => {
        const bw = k === 0 ? 44 : 26
        const bx = x + 8 + (k === 0 ? 0 : 52 + (k - 1) * 32)
        d.rect(bx, 312, bw, 22, { rx: 4, fill: C.nodeAlt, stroke: C.border, sw: 1 })
        d.text(bx + bw / 2, 323, o, { size: 11.5 })
      })
    } else if (v) d.text(x + w / 2, 323, v, { size: 12.5, mono: /^[A-Z0-9]+$/.test(v) })
    if (i > 0) d.add(`<line x1="${x}" y1="276" x2="${x}" y2="340" stroke="${C.border}"/>`)
    x += w
  })
  d.rect(60, 340, 756, 28, { rx: 0, fill: 'none', stroke: C.border, sw: 1, dash: '5 4' })
  d.text(72, 354, '└ 進階設定列（按「進階」展開）', { size: 12.5, anchor: 'start', fill: C.muted })
  d.add(`<line x1="44" y1="392" x2="816" y2="392" stroke="${C.border}"/>`)

  // ③ 產生結果
  section(418, '③ 產生結果')
  button(816, 418, ['複製 SQL', '下載 .sql'], true)
  d.rect(44, 440, 772, 28, { rx: 5, fill: C.bg, stroke: C.warn, sw: 1 })
  d.text(56, 454, '⚠ 錯誤／提醒清單', { size: 12.5, anchor: 'start', fill: C.warn })
  d.rect(44, 476, 772, 70, { rx: 5, fill: C.bg, stroke: C.border, sw: 1 })
  ;['CREATE TABLE EMPLOYEE (', '    ID    NUMBER(10)    NOT NULL,', '    …'].forEach((l, i) =>
    d.text(58, 492 + i * 18, l.replace(/ /g, '\u00a0'), { size: 12.5, anchor: 'start', mono: true, fill: i === 0 ? C.accent : C.text }),
  )
  d.text(808, 534, 'SQL 預覽（語法上色）', { size: 11.5, anchor: 'end', fill: C.muted })
  return d
}

// ---------------------------------------------------------------- SDD
export function sddDeploy() {
  const d = new Diagram(920, 640, { title: 'SDD 部署架構' })
  const tag = (y, t) => {
    d.rect(30, y - 13, 52, 26, { rx: 13, fill: C.stroke, stroke: C.stroke })
    d.text(56, y, t, { size: 13, weight: 700, fill: C.bg })
  }
  // v1.0
  tag(36, 'v1.0')
  const b0 = node3d(d, 40, 70, 200, 64, '瀏覽器', '«device»')
  const p0 = node3d(d, 360, 70, 240, 64, 'GitHub Pages', '靜態檔案')
  d.edge([b0.right, p0.left], { label: 'HTTPS', labelAt: [300, 88] })
  d.text(40, 158, '所有運算在瀏覽器完成，資料只存 localStorage', { size: 13, anchor: 'start', fill: C.muted })
  d.add(`<line x1="30" y1="190" x2="890" y2="190" stroke="${C.border}" stroke-dasharray="6 5"/>`)

  // v1.1
  tag(222, 'v1.1')
  const b1 = node3d(d, 40, 256, 200, 64, '瀏覽器', '«device»')
  const p1 = node3d(d, 360, 256, 240, 64, 'GitHub Pages', '靜態檔案')
  const sso = node3d(d, 360, 366, 240, 64, '公司 SSO', '取得 Access Token')
  const gw = node3d(d, 360, 476, 240, 64, 'API Gateway')
  // template-service 兩個實例：後面再疊一個
  node3d(d, 668, 466, 220, 64, '', '')
  const svc = node3d(d, 660, 476, 220, 64, 'template-service', 'Spring Boot × 2 個實例')
  const ora = node3d(d, 660, 572, 220, 50, 'Oracle 19c', 'SG_ 系列資料表')

  d.edge([b1.right, p1.left], { label: 'HTTPS', labelAt: [300, 274] })
  d.edge([[140, b1.y + b1.h], [140, sso.cy], sso.left], { label: 'OIDC', labelAt: [250, sso.cy - 14] })
  d.edge([[140, sso.cy], [140, gw.cy], gw.left], { label: 'HTTPS + Bearer Token', labelAt: [250, gw.cy - 14] })
  d.edge([gw.right, svc.left])
  d.edge([[svc.cx, svc.y + svc.h], [svc.cx, ora.y]], { label: 'JDBC', labelAt: [svc.cx + 30, 556], labelOpts: { anchor: 'start', bg: null } })
  return d
}

/** 目錄樹：rows = [depth, name, comment, isDir] */
function tree(title, rows, { width, commentX }) {
  const rowH = 32, top = 36, indent = 26
  const d = new Diagram(width, top + rows.length * rowH + 20, { title })
  const X = (dep) => 36 + dep * indent
  const Y = (i) => top + i * rowH
  rows.forEach(([dep, name, comment, dir], i) => {
    // 連到父節點的線
    if (dep > 0) {
      let p = i - 1
      while (rows[p][0] >= dep) p--
      const vx = X(dep - 1) + 8
      d.add(`<path d="M${vx},${Y(p) + 10} L${vx},${Y(i)} L${X(dep) - 4},${Y(i)}" fill="none" stroke="${C.strokeSoft}" stroke-width="1.2"/>`)
    }
    const x = X(dep), y = Y(i)
    if (dir) {
      d.add(`<path d="M${x},${y - 7} L${x + 6},${y - 7} L${x + 8},${y - 4} L${x + 16},${y - 4} L${x + 16},${y + 7} L${x},${y + 7} Z" fill="${C.stroke}" stroke="${C.stroke}" stroke-width="1"/>`)
    } else {
      d.add(`<path d="M${x + 2},${y - 8} L${x + 10},${y - 8} L${x + 14},${y - 4} L${x + 14},${y + 8} L${x + 2},${y + 8} Z" fill="${C.bg}" stroke="${C.strokeSoft}" stroke-width="1.2"/>`)
    }
    d.text(x + 24, y, name, { size: 13.5, anchor: 'start', mono: true, weight: dir ? 700 : 400 })
    if (comment) {
      d.add(`<line x1="${x + 30 + textWidth(name, 13.5, true)}" y1="${y}" x2="${commentX - 10}" y2="${y}" stroke="${C.border}" stroke-dasharray="2 4"/>`)
      d.text(commentX, y, comment, { size: 13, anchor: 'start', fill: C.muted })
    }
  })
  return d
}

export function sddFrontendTree() {
  return tree('SDD 前端檔案結構', [
    [0, 'src/', '', true],
    [1, 'navigation.ts', '側邊欄設定；tools 分類指向工具頁'],
    [1, 'components/', '', true],
    [2, 'NotePage.tsx', '先查工具註冊表，找到就渲染工具，否則讀 Markdown'],
    [1, 'tools/', '', true],
    [2, 'registry.ts', '「group/slug」→ 元件'],
    [2, 'tools.css', '工具頁共用樣式'],
    [2, 'oracle-table/', '', true],
    [3, 'generate.ts', '型別表、generateSql、validate（無 React 依賴）'],
    [3, 'OracleTableGenerator.tsx', '畫面'],
    [3, 'templateApi.ts', '（v1.1）範本 API 用戶端'],
  ], { width: 760, commentX: 340 })
}

export function sddPackageTree() {
  return tree('SDD 後端套件結構', [
    [0, 'com.example.sqlgen.template', '', true],
    [1, 'api/', 'TemplateController、TemplateRequest/Response、ExceptionHandler', true],
    [1, 'application/', 'TemplateService（交易邊界、權限檢查）', true],
    [1, 'domain/', 'Template、TemplateDefinition、Visibility、TemplatePolicy', true],
    [1, 'infra/', 'TemplateRepository（JdbcClient）、TagRepository、FavoriteRepository', true],
  ], { width: 760, commentX: 210 })
}
