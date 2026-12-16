import { Diagram, C, box, textWidth } from './svg.mjs'

const ROW = 26
const HEAD = 38

/** 資料表方框：cols 為 [鍵, 欄位, 型別]；回傳 box 與 row(name) 取得某欄位的 y */
function table(d, x, y, name, cols, { w } = {}) {
  const keyW = 54
  const nameW = Math.max(...cols.map((c) => textWidth(c[1], 13, true)))
  const typeW = Math.max(...cols.map((c) => textWidth(c[2], 12, true)))
  w = w ?? keyW + nameW + typeW + 44
  const h = HEAD + cols.length * ROW + 8
  d.rect(x, y, w, h, { rx: 6, fill: C.node })
  d.add(`<rect x="${x + 0.7}" y="${y + 0.7}" width="${w - 1.4}" height="${HEAD - 0.7}" rx="6" fill="${C.nodeAlt}"/>`)
  d.text(x + w / 2, y + HEAD / 2, name, { size: 15, weight: 700, mono: true })
  d.add(`<line x1="${x}" y1="${y + HEAD}" x2="${x + w}" y2="${y + HEAD}" stroke="${C.stroke}" stroke-width="1.2"/>`)
  d.add(`<line x1="${x + keyW}" y1="${y + HEAD}" x2="${x + keyW}" y2="${y + h}" stroke="${C.border}" stroke-width="1"/>`)
  const rows = {}
  cols.forEach(([key, col, type], i) => {
    const cy = y + HEAD + 4 + ROW / 2 + i * ROW
    rows[col] = cy
    if (key) d.text(x + keyW / 2, cy, key, { size: 11, weight: 700, fill: key.includes('PK') ? C.warn : C.accent, mono: true })
    d.text(x + keyW + 12, cy, col, { size: 13, anchor: 'start', mono: true, weight: key.includes('PK') ? 700 : 400 })
    d.text(x + w - 12, cy, type, { size: 12, anchor: 'end', mono: true, fill: C.muted })
  })
  const b = box(x, y, w, h)
  b.row = (col) => rows[col]
  return b
}

/** 規格文件：範本庫 ERD（鴨掌表示法） */
export function erdTemplate() {
  const d = new Diagram(860, 670, { title: 'ERD：範本庫' })

  const user = table(d, 40, 40, 'SG_USER', [
    ['PK', 'USER_ID', 'VARCHAR2(20)'],
    ['', 'USER_NAME', 'NVARCHAR2(50)'],
    ['', 'EMAIL', 'VARCHAR2(200)'],
    ['', 'CREATED_AT', 'TIMESTAMP(6)'],
    ['', 'LAST_LOGIN_AT', 'TIMESTAMP(6)'],
  ])
  const tpl = table(d, 510, 40, 'SG_TEMPLATE', [
    ['PK', 'TEMPLATE_ID', 'NUMBER(12)'],
    ['FK', 'OWNER_ID', 'VARCHAR2(20)'],
    ['', 'TEMPLATE_NAME', 'NVARCHAR2(100)'],
    ['', 'DESCRIPTION', 'NVARCHAR2(500)'],
    ['', 'VISIBILITY', 'VARCHAR2(10)'],
    ['', 'DEFINITION', 'CLOB (JSON)'],
    ['', 'FAVORITE_COUNT', 'NUMBER(10)'],
    ['', 'VERSION_NO', 'NUMBER(10)'],
    ['', 'CREATED_AT', 'TIMESTAMP(6)'],
    ['', 'UPDATED_AT', 'TIMESTAMP(6)'],
    ['', 'DELETED_AT', 'TIMESTAMP(6)'],
  ])
  const fav = table(d, 40, 380, 'SG_TEMPLATE_FAVORITE', [
    ['PK,FK', 'TEMPLATE_ID', 'NUMBER(12)'],
    ['PK,FK', 'USER_ID', 'VARCHAR2(20)'],
    ['', 'CREATED_AT', 'TIMESTAMP(6)'],
  ])
  const tag = table(d, 530, 470, 'SG_TEMPLATE_TAG', [
    ['PK,FK', 'TEMPLATE_ID', 'NUMBER(12)'],
    ['PK', 'TAG_NAME', 'NVARCHAR2(20)'],
  ])

  // SG_USER 1 ── 0..N SG_TEMPLATE（owns）
  const uy = user.row('USER_ID'), oy = tpl.row('OWNER_ID')
  const mx = 430
  d.edge([[user.x + user.w, uy], [mx, uy], [mx, oy], [tpl.x, oy]], { start: 'one', end: 'zmany' })
  d.label((user.x + user.w + mx) / 2, uy - 15, 'owns', { size: 13, mono: true, bg: null })

  // SG_USER 1 ── 0..N SG_TEMPLATE_FAVORITE
  const fx = user.x + 70
  d.edge([[fx, user.y + user.h], [fx, fav.y]], { start: 'one', end: 'zmany' })
  d.label(fx + 12, (user.y + user.h + fav.y) / 2, '收藏者', { anchor: 'start', size: 12, fill: C.muted, bg: null })

  // SG_TEMPLATE 1 ── 0..N SG_TEMPLATE_FAVORITE
  const fy = fav.row('TEMPLATE_ID')
  const tx = tpl.x + 40
  d.edge([[tx, tpl.y + tpl.h], [tx, fy], [fav.x + fav.w, fy]], { start: 'one', end: 'zmany' })
  d.label((tx + fav.x + fav.w) / 2, fy - 14, '被收藏', { size: 12, fill: C.muted, bg: null })

  // SG_TEMPLATE 1 ── 0..5 SG_TEMPLATE_TAG
  const gx = tag.x + 200
  d.edge([[gx, tpl.y + tpl.h], [gx, tag.y]], { start: 'one', end: 'zmany' })
  d.label(gx + 12, (tpl.y + tpl.h + tag.y) / 2, '最多 5 個', { anchor: 'start', size: 12, fill: C.muted, bg: null })

  // 圖例
  const lx = 40, ly = 540
  d.rect(lx, ly, 420, 100, { rx: 8, fill: C.panel, stroke: C.border, sw: 1 })
  d.text(lx + 16, ly + 20, '圖例（鴨掌表示法）', { size: 13, weight: 600, anchor: 'start', fill: C.accent })
  d.edge([[lx + 20, ly + 50], [lx + 90, ly + 50]], { end: 'one' })
  d.text(lx + 104, ly + 50, '恰好一個', { size: 13, anchor: 'start' })
  d.edge([[lx + 220, ly + 50], [lx + 290, ly + 50]], { end: 'zmany' })
  d.text(lx + 304, ly + 50, '零或多個', { size: 13, anchor: 'start' })
  d.text(lx + 20, ly + 80, 'PK 主鍵　FK 外鍵　PK,FK 同時是主鍵與外鍵', { size: 12.5, anchor: 'start', fill: C.muted })
  return d
}
