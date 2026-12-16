import { Diagram, C, box } from './svg.mjs'

/** 使用案例圖 */
export function useCase() {
  const d = new Diagram(940, 600, { title: '使用案例圖：SQL 產生器 v1.1' })
  d.frame(210, 30, 520, 540, 'SQL 產生器 v1.1', { fill: C.panel, stroke: C.strokeSoft })

  const guest = d.actor(100, 190, '訪客')
  const member = d.actor(100, 440, '成員')
  const sso = d.actor(840, 455, '公司 SSO', { sub: '«system»' })

  const ux = 370
  const ucs = {
    UC01: d.ellipse(ux, 95, 'UC-01 設定資料表', { rx: 108 }),
    UC02: d.ellipse(ux, 148, 'UC-02 編輯欄位', { rx: 108 }),
    UC03: d.ellipse(ux, 201, 'UC-03 取得 SQL', { rx: 108 }),
    UC04: d.ellipse(ux, 254, 'UC-04 還原草稿', { rx: 108 }),
    UC06: d.ellipse(ux, 307, 'UC-06 搜尋範本', { rx: 108 }),
    UC07: d.ellipse(ux, 360, 'UC-07 從範本開始', { rx: 108 }),
    UC05: d.ellipse(ux, 435, 'UC-05 儲存範本', { rx: 108 }),
    UC08: d.ellipse(ux, 500, 'UC-08 收藏範本', { rx: 108 }),
  }
  const auth = d.ellipse(610, 467, '驗證登入', { rx: 70 })

  const g = [guest.right[0] + 6, guest.cy - 10]
  for (const k of ['UC01', 'UC02', 'UC03', 'UC04', 'UC06', 'UC07']) d.edge([g, ucs[k].left], { end: null })
  const m = [member.right[0] + 6, member.cy - 10]
  for (const k of ['UC05', 'UC08']) d.edge([m, ucs[k].left], { end: null })

  // 成員 ──▷ 訪客（一般化）
  d.edge([[member.cx, member.y - 4], [guest.cx, guest.y + guest.h + 34]], { end: 'triangle' })
  d.label(member.cx + 8, 345, '一般化', { anchor: 'start', size: 12, fill: C.muted, bg: null })

  // UC-07 ┄┄> UC-06 «extend»
  const e7 = ucs.UC07.right, e6 = ucs.UC06.right
  d.edge([e7, [e7[0] + 40, e7[1]], [e6[0] + 40, e6[1]], e6], { end: 'open', dash: true })
  d.label(e7[0] + 48, (e6[1] + e7[1]) / 2, '«extend»', { anchor: 'start', size: 12.5 })

  // UC-05、UC-08 ┄┄> 驗證登入 «include»
  d.edge([ucs.UC05.right, [auth.x + 30, auth.y + 4]], { end: 'open', dash: true, label: '«include»', labelAt: [530, 432], labelOpts: { size: 12.5 } })
  d.edge([ucs.UC08.right, [auth.x + 30, auth.y + auth.h - 4]], { end: 'open', dash: true, label: '«include»', labelAt: [530, 505], labelOpts: { size: 12.5 } })

  // 驗證登入 ── 公司 SSO
  d.edge([auth.right, [sso.x - 8, auth.cy]], { end: null })
  return d
}

/** 狀態機圖：範本的生命週期 */
export function stateTemplate() {
  const d = new Diagram(700, 700, { title: '狀態機圖：範本的生命週期' })
  const mx = 340

  const init = d.start(mx, 40)
  // 複合狀態「有效」
  d.rect(80, 100, 520, 300, { rx: 18, fill: C.panel, stroke: C.stroke })
  d.text(104, 122, '有效', { size: 15, weight: 700, anchor: 'start', fill: C.accent })
  d.add(`<line x1="80" y1="140" x2="600" y2="140" stroke="${C.strokeSoft}" stroke-width="1"/>`)

  const choice = d.diamond(mx, 180, { w: 30, h: 30 })
  const state = (cx, cy, name, en) => {
    d.rect(cx - 80, cy - 32, 160, 64, { rx: 16, fill: C.node })
    d.text(cx, cy - 10, name, { size: 15, weight: 600 })
    d.text(cx, cy + 12, en, { size: 12, fill: C.muted, mono: true })
    return box(cx - 80, cy - 32, 160, 64)
  }
  const pri = state(210, 270, '私人', 'PRIVATE')
  const pub = state(470, 270, '公開', 'PUBLIC')

  d.edge([init.bottom, [mx, 100]], { end: null })
  d.edge([[mx, 100], choice.top])
  d.label(mx + 10, 70, '儲存 / VERSION_NO = 1', { anchor: 'start', size: 13 })
  d.edge([choice.left, [pri.cx, 180], pri.top], { label: '[PRIVATE]', labelAt: [255, 168], labelOpts: { bg: C.panel } })
  d.edge([choice.right, [pub.cx, 180], pub.top], { label: '[PUBLIC]', labelAt: [425, 168], labelOpts: { bg: C.panel } })
  d.edge([[pri.x + pri.w, 258], [pub.x, 258]], { label: '改為公開', labelAt: [mx, 245], labelOpts: { bg: C.panel } })
  d.edge([[pub.x, 282], [pri.x + pri.w, 282]], { label: '改為私人', labelAt: [mx, 296], labelOpts: { bg: C.panel } })

  // 自我轉移：修改
  for (const s of [pri, pub]) {
    const y0 = s.y + s.h
    d.edge([[s.cx - 30, y0], [s.cx - 30, y0 + 30], [s.cx + 30, y0 + 30], [s.cx + 30, y0]])
    d.label(s.cx, y0 + 52, ['修改 [版本相符]', '/ VERSION_NO + 1'], { size: 12.5, bg: C.panel })
  }

  // 刪除
  const del = state(mx, 500, '已刪除', 'DELETED')
  d.edge([[mx, 400], del.top])
  d.label(mx + 12, 434, '刪除 [是擁有者] / DELETED_AT = now', { anchor: 'start', size: 13 })
  d.edge([[del.x + del.w, 488], [del.x + del.w + 40, 488], [del.x + del.w + 40, 512], [del.x + del.w, 512]])
  d.label(del.x + del.w + 52, 500, '刪除 / 無動作（冪等）', { anchor: 'start', size: 13 })

  const end = d.end(mx, 640)
  d.edge([del.bottom, end.top])
  d.label(mx + 12, 586, 'after(30 天) / 排程實體刪除', { anchor: 'start', size: 13 })
  return d
}
