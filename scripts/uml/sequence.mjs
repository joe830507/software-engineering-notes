import { Diagram, C, textWidth } from './svg.mjs'

/**
 * 自動排版的循序圖。
 * parts：[{ name, kind: 'actor' | 'box' | 'db' }]
 * items：['call', from, to, label] | ['reply', from, to, label] | ['self', who, label]
 *        | ['alt', cond] | ['else', cond] | ['end']
 */
function sequence(title, parts, items, { gap = 170, width } = {}) {
  const x0 = 90
  const xs = parts.map((_, i) => x0 + i * gap)
  const W = width ?? xs[xs.length - 1] + 110
  const headTop = 24
  const headH = 50

  // 先算高度
  let y = headTop + headH + 30
  for (const it of items) y += it[0] === 'self' ? 62 : it[0] === 'alt' ? 40 : it[0] === 'else' ? 38 : it[0] === 'end' ? 22 : 46
  const H = y + 30
  const d = new Diagram(W, H, { title })

  // 生命線
  xs.forEach((x) => d.add(`<line x1="${x}" y1="${headTop + headH}" x2="${x}" y2="${H - 20}" stroke="${C.strokeSoft}" stroke-width="1.2" stroke-dasharray="5 5"/>`))

  // 參與者
  parts.forEach((p, i) => {
    const x = xs[i]
    if (p.kind === 'actor') {
      d.add(`<rect x="${x - 40}" y="${headTop - 4}" width="80" height="${headH + 8}" fill="${C.bg}"/>`)
      d.circle(x, headTop + 6, 7, { fill: 'none', stroke: C.text, sw: 1.5 })
      d.add(`<path d="M${x},${headTop + 13} L${x},${headTop + 30} M${x - 12},${headTop + 19} L${x + 12},${headTop + 19} M${x},${headTop + 30} L${x - 9},${headTop + 42} M${x},${headTop + 30} L${x + 9},${headTop + 42}" fill="none" stroke="${C.text}" stroke-width="1.5"/>`)
      d.text(x, headTop + headH + 4, p.name, { size: 13, weight: 600 })
    } else if (p.kind === 'db') {
      const w = Math.max(textWidth(p.name, 14) + 28, 96)
      d.cylinder(x - w / 2, headTop, w, headH, [p.name])
    } else {
      const w = Math.max(textWidth(p.name, 14) + 28, 110)
      d.rect(x - w / 2, headTop + 3, w, headH - 6, { rx: 6, fill: C.nodeAlt })
      d.text(x, headTop + headH / 2, p.name, { size: 14, weight: 600 })
    }
  })

  // 訊息
  y = headTop + headH + 30
  let n = 0
  const frames = []
  const fx1 = xs[0] - 62, fx2 = xs[xs.length - 1] + 62
  for (const it of items) {
    const [kind] = it
    if (kind === 'call' || kind === 'reply') {
      const [, a, b, label] = it
      n++
      y += 30
      const xa = xs[a], xb = xs[b]
      const dir = Math.sign(xb - xa)
      d.edge([[xa + dir * 2, y], [xb - dir * 2, y]], { end: kind === 'call' ? 'arrow' : 'open', dash: kind === 'reply' })
      d.label((xa + xb) / 2, y - 12, `${n}. ${label}`, { size: 12.5, fill: kind === 'call' ? C.text : C.muted, mono: true })
      y += 16
    } else if (kind === 'self') {
      const [, a, label] = it
      n++
      const x = xs[a]
      y += 24
      d.label(x + 10, y - 12, `${n}. ${label}`, { size: 12.5, fill: C.text, anchor: 'start', mono: true })
      d.edge([[x + 2, y], [x + 34, y], [x + 34, y + 22], [x + 3, y + 22]], { end: 'arrow' })
      y += 38
    } else if (kind === 'alt') {
      y += 14
      frames.push({ top: y, conds: [[y, it[1]]] })
      y += 26
    } else if (kind === 'else') {
      y += 18
      frames[frames.length - 1].conds.push([y, it[1]])
      y += 20
    } else if (kind === 'end') {
      y += 14
      const f = frames.pop()
      d.rect(fx1, f.top, fx2 - fx1, y - f.top, { rx: 4, fill: 'none', stroke: C.warn, sw: 1.2 })
      d.add(`<path d="M${fx1},${f.top + 22} L${fx1 + 40},${f.top + 22} L${fx1 + 48},${f.top + 14} L${fx1 + 48},${f.top}" fill="${C.panel}" stroke="${C.warn}" stroke-width="1.2"/>`)
      d.text(fx1 + 22, f.top + 11, 'alt', { size: 13, weight: 700, fill: C.warn })
      f.conds.forEach(([cy, cond], i) => {
        if (i > 0) d.add(`<line x1="${fx1}" y1="${cy}" x2="${fx2}" y2="${cy}" stroke="${C.warn}" stroke-width="1.1" stroke-dasharray="7 5"/>`)
        d.label(i === 0 ? fx1 + 58 : fx1 + 10, cy + 11, cond, { size: 12.5, fill: C.warn, anchor: 'start', mono: true })
      })
      y += 8
    }
  }
  return d
}

const P = [
  { name: 'Member', kind: 'actor' },
  { name: 'Editor' },
  { name: 'templateApi' },
  { name: 'Controller' },
  { name: 'Service' },
  { name: 'Oracle', kind: 'db' },
]
const [M, E, A, Ct, S, O] = [0, 1, 2, 3, 4, 5]

export function sequenceCreate() {
  return sequence('循序圖：新增範本（POST）', P, [
    ['call', M, E, 'save(name, tags, visibility)'],
    ['call', E, A, 'create(definition, meta)'],
    ['call', A, Ct, 'POST /templates'],
    ['self', Ct, 'verify JWT, validate'],
    ['call', Ct, S, 'create(user, req)'],
    ['call', S, O, 'SELECT by name'],
    ['reply', O, S, 'count'],
    ['alt', '[count > 0]'],
    ['reply', S, Ct, 'DuplicatedName'],
    ['reply', Ct, A, '409 NAME_DUPLICATED'],
    ['reply', A, E, 'ApiError'],
    ['reply', E, M, '顯示「名稱重複」'],
    ['else', '[count = 0]'],
    ['call', S, O, 'INSERT (1 tx)'],
    ['reply', O, S, 'id = 1025'],
    ['reply', S, Ct, 'Template(v1)'],
    ['reply', Ct, A, '201 Created, ETag "1"'],
    ['reply', A, E, '{ id: 1025, version: 1 }'],
    ['reply', E, M, '顯示「已儲存」'],
    ['end'],
  ])
}

export function sequenceUpdate() {
  return sequence('循序圖：覆蓋範本（PUT）與版本衝突', P, [
    ['call', M, E, 'save() 覆蓋原範本'],
    ['call', E, A, 'update(1024, def, v=3)'],
    ['call', A, Ct, 'PUT /templates/1024'],
    ['call', Ct, S, 'update(user, id, req, 3)'],
    ['self', S, 'canEdit(user)'],
    ['call', S, O, 'UPDATE … WHERE v=3'],
    ['reply', O, S, 'rows'],
    ['alt', '[rows = 0]'],
    ['reply', S, Ct, 'VersionConflict'],
    ['reply', Ct, A, '412 VERSION_CONFLICT'],
    ['reply', A, E, 'ConflictError'],
    ['reply', E, M, '重新載入或另存新範本？'],
    ['else', '[rows = 1]'],
    ['reply', S, Ct, 'Template(v4)'],
    ['reply', Ct, A, '200 OK, ETag "4"'],
    ['reply', A, E, '{ version: 4 }'],
    ['reply', E, M, '顯示「已儲存」'],
    ['end'],
  ])
}
