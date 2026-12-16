import { Diagram, C } from './svg.mjs'

/** 泳道底圖：標題列 + 每條泳道的名稱列 */
export function lanes(d, { x0, y0, laneW, headH = 44, names, bottom, title }) {
  let y = y0
  if (title) {
    d.rect(x0, y, laneW * names.length, 48, { fill: C.panel, stroke: C.border, sw: 1 })
    d.text(x0 + (laneW * names.length) / 2, y + 24, title, { size: 17, weight: 600 })
    y += 48
  }
  names.forEach((n, i) => {
    const x = x0 + i * laneW
    d.rect(x, y, laneW, bottom - y, { fill: C.lane, stroke: C.border, sw: 1 })
    d.rect(x, y, laneW, headH, { fill: C.laneHead, stroke: C.border, sw: 1 })
    d.text(x + laneW / 2, y + headH / 2, n, { size: 15, weight: 600, fill: C.accent })
  })
  return names.map((_, i) => x0 + i * laneW + laneW / 2)
}

/** UC-05 儲存範本（泳道） */
export function activitySave() {
  const d = new Diagram(920, 900, { title: '活動圖：儲存範本（泳道）' })
  const [u, f, s] = lanes(d, {
    x0: 20, y0: 20, laneW: 293, bottom: 880,
    names: ['使用者', '產生器（前端）', '範本服務（後端）'],
    title: '儲存範本活動圖',
  })

  const start = d.start(u, 160)
  const a1 = d.action(u, 225, '按「存成範本」')
  const b1 = d.action(f, 225, ['顯示對話框', '預帶資料表名稱'])
  const a2 = d.action(u, 320, ['填寫名稱、標籤', '選擇公開或私人'])
  const b2 = d.action(f, 420, '送出 POST /templates')
  const c1 = d.action(s, 420, ['驗證 Token 與格式', '查詢同名範本'])
  const q = d.diamond(s, 515, { label: '同名？（BR-20）' })
  const b3 = d.action(f, 515, '提示「名稱重複」', { fill: C.nodeAlt })
  const c2 = d.action(s, 610, ['交易內寫入', '範本與標籤'])
  const c3 = d.action(s, 700, '回 201 與 ETag')
  const b4 = d.action(f, 700, '記住範本 id 與版本')
  const b5 = d.action(f, 780, '顯示「已儲存」')
  const end = d.end(f, 845)

  d.edge([start.bottom, a1.top])
  d.edge([a1.right, b1.left])
  d.edge([b1.bottom, [f, 320], a2.right])
  d.edge([a2.bottom, [u, 420], b2.left])
  d.edge([b2.right, c1.left])
  d.edge([c1.bottom, q.top])
  d.edge([q.left, b3.right], { label: '[是]', labelAt: [(q.left[0] + b3.right[0]) / 2, 503] })
  d.edge([b3.left, [48, 515], [48, 320], a2.left])
  d.label(58, 470, '修改名稱後重新送出', { anchor: 'start', size: 12, fill: C.muted, bg: null })
  d.edge([q.bottom, c2.top], { label: '[否]', labelAt: [s + 22, 550] })
  d.edge([c2.bottom, c3.top])
  d.edge([c3.left, b4.right])
  d.edge([b4.bottom, b5.top])
  d.edge([b5.bottom, end.top])
  return d
}

/** UC-02 編輯欄位到產生 SQL：決策、合併、分叉、匯合 */
export function activityEdit() {
  const d = new Diagram(780, 930, { title: '活動圖：編輯欄位到產生 SQL' })
  const m = 330 // 主線
  const side = 600

  const start = d.start(m, 40)
  const a1 = d.action(m, 100, '使用者修改欄位')

  const q1 = d.diamond(m, 175, { label: '改了型別？', labelSide: 'left' })
  const n1 = d.action(side, 175, ['changeType', '清除不適用的設定（BR-03）'])
  const m1 = d.diamond(m, 255)
  d.edge([start.bottom, a1.top])
  d.edge([a1.bottom, q1.top])
  d.edge([q1.right, n1.left], { label: '[是]', labelAt: [(q1.right[0] + n1.left[0]) / 2, 163] })
  d.edge([n1.bottom, [side, 255], m1.right])
  d.edge([q1.bottom, m1.top], { label: '[否]', labelAt: [m + 22, 215] })

  const q2 = d.diamond(m, 335, { label: '設定了 IDENTITY？', labelSide: 'left' })
  const n2 = d.action(side, 335, ['停用預設值', '固定 NOT NULL（BR-04）'])
  const m2 = d.diamond(m, 415)
  d.edge([m1.bottom, q2.top])
  d.edge([q2.right, n2.left], { label: '[是]', labelAt: [(q2.right[0] + n2.left[0]) / 2, 323] })
  d.edge([n2.bottom, [side, 415], m2.right])
  d.edge([q2.bottom, m2.top], { label: '[否]', labelAt: [m + 22, 375] })

  const a2 = d.action(m, 485, '更新 TableDef')
  d.edge([m2.bottom, a2.top])

  const fx = [130, 390, 640]
  d.bar(60, 720, 555)
  d.text(730, 555, '分叉', { size: 12, anchor: 'start', fill: C.muted })
  d.edge([a2.bottom, [m, 552]])

  const g1 = d.action(fx[0], 625, 'generateSql')
  const g2 = d.action(fx[0], 705, '語法上色')
  const v1 = d.action(fx[1], 625, 'validate')
  const v2 = d.action(fx[1], 705, ['列出錯誤與提醒', '不阻擋 SQL（BR-09）'])
  const s1 = d.action(fx[2], 665, ['保存草稿', 'localStorage'])
  d.edge([[fx[0], 558], g1.top])
  d.edge([g1.bottom, g2.top])
  d.edge([[fx[1], 558], v1.top])
  d.edge([v1.bottom, v2.top])
  d.edge([[fx[2], 558], s1.top])

  d.bar(60, 720, 775)
  d.text(730, 775, '匯合', { size: 12, anchor: 'start', fill: C.muted })
  d.edge([g2.bottom, [fx[0], 772]])
  d.edge([v2.bottom, [fx[1], 772]])
  d.edge([s1.bottom, [fx[2], 772]])

  const a3 = d.action(m, 835, '更新畫面：SQL 預覽、檢核訊息')
  const end = d.end(m, 900)
  d.edge([[m, 778], a3.top])
  d.edge([a3.bottom, end.top])
  return d
}
