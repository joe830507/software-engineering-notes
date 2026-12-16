// 產生 UML 圖用的極簡 SVG 工具：節點、連線、標籤都以座標手動擺放。
// 顏色與本站深色主題一致；字型使用系統字，SVG 以 <img> 嵌入時也能顯示中文。

export const DARK = {
  bg: '#14191b',
  panel: '#1a2124',
  lane: '#182022',
  laneHead: '#1f282b',
  border: '#33403f',
  node: '#1e2a28',
  nodeAlt: '#222b30',
  stroke: '#8cc5a4',
  strokeSoft: '#6f8f82',
  line: '#a9bcb4',
  text: '#e6ebe7',
  muted: '#93a29c',
  accent: '#b0dcc4',
  warn: '#e0b878',
}

/** 白底版本：給 Word 檢視與複製到 Word 使用 */
export const LIGHT = {
  bg: '#ffffff',
  panel: '#f6f8f7',
  lane: '#fbfcfb',
  laneHead: '#edf2ef',
  border: '#c4cec9',
  node: '#f0f6f2',
  nodeAlt: '#e2ece6',
  stroke: '#3d7a59',
  strokeSoft: '#86a597',
  line: '#4b5a54',
  text: '#1d2421',
  muted: '#5d6a64',
  accent: '#2c6a4a',
  warn: '#9a6510',
}

/** 目前使用的配色；build.mjs 以 useTheme 切換 */
export const C = { ...DARK }
export const useTheme = (theme) => Object.assign(C, theme)

const FONT = `system-ui, -apple-system, 'Segoe UI', 'Microsoft JhengHei', 'PingFang TC', 'Noto Sans TC', sans-serif`
const MONO = `Consolas, Menlo, 'Courier New', monospace`

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** 估算文字寬度：中日韓全形字 1em，其餘約 0.56em */
export function textWidth(s, size = 14, mono = false) {
  let w = 0
  for (const ch of String(s)) {
    if (/[⺀-鿿豈-﫿＀-￯　-〿]/.test(ch)) w += 1
    else w += mono ? 0.6 : 0.56
  }
  return w * size
}

export class Diagram {
  constructor(width, height, { title } = {}) {
    this.w = width
    this.h = height
    this.title = title
    this.body = []
    this.top = [] // 標籤等需要畫在最上層的元素
  }

  add(el) { this.body.push(el); return this }
  addTop(el) { this.top.push(el); return this }

  // ---------- 基本圖形 ----------
  rect(x, y, w, h, { rx = 0, fill = C.node, stroke = C.stroke, sw = 1.4, dash } = {}) {
    return this.add(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`)
  }

  text(x, y, s, { size = 14, anchor = 'middle', fill = C.text, weight = 400, mono = false, italic = false, top = false } = {}) {
    const el = `<text x="${x}" y="${y}" font-size="${size}" text-anchor="${anchor}" dominant-baseline="central" fill="${fill}" font-weight="${weight}"${italic ? ' font-style="italic"' : ''} font-family="${mono ? MONO : FONT}">${esc(s)}</text>`
    return top ? this.addTop(el) : this.add(el)
  }

  /** 多行文字，以 (x, cy) 為垂直中心 */
  lines(x, cy, arr, opts = {}) {
    const size = opts.size ?? 14
    const lh = opts.lh ?? size * 1.45
    const y0 = cy - ((arr.length - 1) * lh) / 2
    arr.forEach((s, i) => this.text(x, y0 + i * lh, s, opts))
    return this
  }

  circle(cx, cy, r, { fill = C.text, stroke = 'none', sw = 1.4 } = {}) {
    return this.add(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`)
  }

  poly(points, { fill = C.node, stroke = C.stroke, sw = 1.4 } = {}) {
    return this.add(`<polygon points="${points.map((p) => p.join(',')).join(' ')}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`)
  }

  // ---------- 節點 ----------
  /** 圓角動作框（活動圖） */
  action(cx, cy, label, { w, h, fill = C.node, size = 14 } = {}) {
    const arr = Array.isArray(label) ? label : [label]
    w = w ?? Math.max(...arr.map((s) => textWidth(s, size))) + 32
    h = h ?? arr.length * size * 1.45 + 18
    this.rect(cx - w / 2, cy - h / 2, w, h, { rx: 12, fill })
    this.lines(cx, cy, arr, { size })
    return box(cx - w / 2, cy - h / 2, w, h)
  }

  /** 菱形（決策／合併） */
  diamond(cx, cy, { w = 34, h = 34, label, labelSide = 'right' } = {}) {
    this.poly([[cx, cy - h / 2], [cx + w / 2, cy], [cx, cy + h / 2], [cx - w / 2, cy]])
    if (label) {
      if (labelSide === 'right') this.text(cx + w / 2 + 8, cy, label, { anchor: 'start', size: 13, fill: C.accent })
      else this.text(cx - w / 2 - 8, cy, label, { anchor: 'end', size: 13, fill: C.accent })
    }
    const b = box(cx - w / 2, cy - h / 2, w, h)
    return b
  }

  start(cx, cy) { this.circle(cx, cy, 10, { fill: C.text }); return box(cx - 10, cy - 10, 20, 20) }

  end(cx, cy) {
    this.circle(cx, cy, 12, { fill: 'none', stroke: C.text, sw: 2 })
    this.circle(cx, cy, 7, { fill: C.text })
    return box(cx - 12, cy - 12, 24, 24)
  }

  /** 分叉／匯合粗線 */
  bar(x1, x2, y) {
    return this.add(`<rect x="${x1}" y="${y - 3}" width="${x2 - x1}" height="6" rx="2" fill="${C.text}"/>`)
  }

  /** 用例橢圓 */
  ellipse(cx, cy, label, { rx, ry = 22, size = 14, fill = C.node } = {}) {
    rx = rx ?? textWidth(label, size) / 2 + 26
    this.add(`<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}" stroke="${C.stroke}" stroke-width="1.4"/>`)
    this.text(cx, cy, label, { size })
    return box(cx - rx, cy - ry, rx * 2, ry * 2)
  }

  /** 參與者小人；(cx, cy) 為身體中心，回傳連線用的範圍 */
  actor(cx, cy, name, { sub } = {}) {
    const s = C.text
    this.circle(cx, cy - 26, 9, { fill: 'none', stroke: s, sw: 1.6 })
    this.add(`<path d="M${cx},${cy - 17} L${cx},${cy + 8} M${cx - 16},${cy - 8} L${cx + 16},${cy - 8} M${cx},${cy + 8} L${cx - 12},${cy + 26} M${cx},${cy + 8} L${cx + 12},${cy + 26}" fill="none" stroke="${s}" stroke-width="1.6"/>`)
    this.text(cx, cy + 42, name, { size: 14, weight: 600 })
    if (sub) this.text(cx, cy + 60, sub, { size: 12, fill: C.muted })
    return box(cx - 18, cy - 36, 36, 64)
  }

  /** 外框（系統邊界、子系統、組合片段的外框），左上角放標題 */
  frame(x, y, w, h, title, { rx = 10, fill = 'none', stroke = C.strokeSoft, dash, tab = false, titleSize = 14 } = {}) {
    this.rect(x, y, w, h, { rx, fill, stroke, sw: 1.2, dash })
    if (title) {
      if (tab) {
        const tw = textWidth(title, titleSize) + 24
        this.add(`<path d="M${x},${y + 26} L${x + tw},${y + 26} L${x + tw + 8},${y + 18} L${x + tw + 8},${y} " fill="none" stroke="${stroke}" stroke-width="1.2"/>`)
        this.text(x + 12, y + 13, title, { size: titleSize, anchor: 'start', weight: 600, fill: C.accent })
      } else {
        this.text(x + 14, y + 18, title, { size: titleSize, anchor: 'start', weight: 600, fill: C.accent })
      }
    }
    return box(x, y, w, h)
  }

  /** 類別方框：stereo、name、attrs、methods（methods 為 null 時省略該格） */
  classBox(x, y, w, { stereo, name, attrs = [], methods = null, italic = false }) {
    const lh = 20
    const headH = stereo ? 50 : 34
    const attrH = attrs.length ? attrs.length * lh + 14 : 10
    const methH = methods ? (methods.length ? methods.length * lh + 14 : 10) : 0
    const h = headH + attrH + methH
    this.rect(x, y, w, h, { rx: 6, fill: C.node })
    this.add(`<rect x="${x + 0.7}" y="${y + 0.7}" width="${w - 1.4}" height="${headH - 0.7}" rx="6" fill="${C.nodeAlt}"/>`)
    if (stereo) {
      this.text(x + w / 2, y + 15, `«${stereo}»`, { size: 12, fill: C.muted })
      this.text(x + w / 2, y + 34, name, { size: 15, weight: 700, italic })
    } else {
      this.text(x + w / 2, y + 17, name, { size: 15, weight: 700, italic })
    }
    this.add(`<line x1="${x}" y1="${y + headH}" x2="${x + w}" y2="${y + headH}" stroke="${C.stroke}" stroke-width="1.2"/>`)
    attrs.forEach((a, i) => this.text(x + 12, y + headH + 7 + lh / 2 + i * lh, a, { size: 13, anchor: 'start', mono: true }))
    if (methods) {
      const my = y + headH + attrH
      this.add(`<line x1="${x}" y1="${my}" x2="${x + w}" y2="${my}" stroke="${C.stroke}" stroke-width="1.2"/>`)
      methods.forEach((m, i) => this.text(x + 12, my + 7 + lh / 2 + i * lh, m, { size: 13, anchor: 'start', mono: true }))
    }
    return box(x, y, w, h)
  }

  /** 元件方框：右上角畫元件圖示 */
  component(x, y, w, h, name, { stereo = 'component' } = {}) {
    this.rect(x, y, w, h, { rx: 6, fill: C.node })
    const ix = x + w - 26, iy = y + 8
    this.add(`<rect x="${ix}" y="${iy}" width="16" height="20" fill="none" stroke="${C.stroke}" stroke-width="1.1"/>` +
      `<rect x="${ix - 4}" y="${iy + 4}" width="8" height="4" fill="${C.node}" stroke="${C.stroke}" stroke-width="1.1"/>` +
      `<rect x="${ix - 4}" y="${iy + 12}" width="8" height="4" fill="${C.node}" stroke="${C.stroke}" stroke-width="1.1"/>`)
    if (stereo) {
      this.text(x + w / 2 - 8, y + h / 2 - 9, `«${stereo}»`, { size: 11, fill: C.muted })
      this.text(x + w / 2 - 8, y + h / 2 + 9, name, { size: 14, weight: 600 })
    } else this.text(x + w / 2 - 8, y + h / 2, name, { size: 14, weight: 600 })
    return box(x, y, w, h)
  }

  /** 資料庫圓柱 */
  cylinder(x, y, w, h, lines) {
    const ry = 9
    this.add(`<path d="M${x},${y + ry} L${x},${y + h - ry} A${w / 2},${ry} 0 0 0 ${x + w},${y + h - ry} L${x + w},${y + ry}" fill="${C.node}" stroke="${C.stroke}" stroke-width="1.4"/>`)
    this.add(`<ellipse cx="${x + w / 2}" cy="${y + ry}" rx="${w / 2}" ry="${ry}" fill="${C.nodeAlt}" stroke="${C.stroke}" stroke-width="1.4"/>`)
    this.lines(x + w / 2, y + h / 2 + 5, lines, { size: 13 })
    return box(x, y, w, h)
  }

  /**
   * 組裝連接：requirer 端的插座 + provider 端的棒棒糖。
   * (x, y) 為圓球中心；dir 為「需求方 → 提供方」的方向角度（度），0 = 向右、90 = 向下。
   */
  socket(x, y, dir) {
    const a = (dir * Math.PI) / 180
    const r = 13
    const p = (ang) => [x + r * Math.cos(a + ang), y + r * Math.sin(a + ang)].map((v) => v.toFixed(2)).join(',')
    // 半圓開口朝向提供方
    this.add(`<path d="M${p(-Math.PI / 2)} A${r},${r} 0 0 0 ${p(Math.PI / 2)}" fill="none" stroke="${C.line}" stroke-width="1.4"/>`)
    this.circle(x, y, 7, { fill: C.bg, stroke: C.stroke, sw: 1.4 })
    return [x - r * Math.cos(a), y - r * Math.sin(a)]
  }

  // ---------- 連線 ----------
  /**
   * 折線連線。end / start：'arrow' 實心箭頭、'open' 開放箭頭、'triangle' 空心三角、
   * 'diamond' 實心菱形、'odiamond' 空心菱形、null 無。
   */
  edge(points, { end = 'arrow', start = null, dash = false, color = C.line, label, labelAt, labelOpts = {} } = {}) {
    const d = points.map((p, i) => `${i ? 'L' : 'M'}${p[0]},${p[1]}`).join(' ')
    this.add(`<path d="${d}" fill="none" stroke="${color}" stroke-width="1.4"${dash ? ' stroke-dasharray="6 4"' : ''}/>`)
    if (end) this.add(marker(points[points.length - 2], points[points.length - 1], end, color))
    if (start) this.add(marker(points[1], points[0], start, color))
    if (label) {
      const [lx, ly] = labelAt ?? mid(points)
      this.label(lx, ly, label, labelOpts)
    }
    return this
  }

  /** 帶底色的小標籤，蓋在線上也看得清楚 */
  label(x, y, s, { size = 13, fill = C.accent, anchor = 'middle', bg = C.bg, mono = false } = {}) {
    const arr = Array.isArray(s) ? s : [s]
    const lh = size * 1.4
    const w = Math.max(...arr.map((t) => textWidth(t, size, mono))) + 10
    const h = arr.length * lh + 4
    const x0 = anchor === 'middle' ? x - w / 2 : anchor === 'start' ? x - 5 : x - w + 5
    if (bg) this.addTop(`<rect x="${x0}" y="${y - h / 2}" width="${w}" height="${h}" rx="4" fill="${bg}"/>`)
    const y0 = y - ((arr.length - 1) * lh) / 2
    arr.forEach((t, i) => this.text(x, y0 + i * lh, t, { size, fill, anchor, mono, top: true }))
    return this
  }

  toString() {
    const head = `<svg xmlns="http://www.w3.org/2000/svg" width="${this.w}" height="${this.h}" viewBox="0 0 ${this.w} ${this.h}" role="img"${this.title ? ` aria-label="${esc(this.title)}"` : ''}>`
    const bg = `<rect x="0.5" y="0.5" width="${this.w - 1}" height="${this.h - 1}" rx="12" fill="${C.bg}" stroke="${C.border}"/>`
    return [head, this.title ? `<title>${esc(this.title)}</title>` : '', bg, ...this.body, ...this.top, '</svg>', ''].join('\n')
  }
}

export function box(x, y, w, h) {
  return {
    x, y, w, h,
    cx: x + w / 2, cy: y + h / 2,
    top: [x + w / 2, y], bottom: [x + w / 2, y + h],
    left: [x, y + h / 2], right: [x + w, y + h / 2],
    at: (fx, fy) => [x + w * fx, y + h * fy],
  }
}

function mid(points) {
  // 取總長度的中點
  let total = 0
  const segs = []
  for (let i = 1; i < points.length; i++) {
    const l = Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1])
    segs.push(l); total += l
  }
  let r = total / 2
  for (let i = 0; i < segs.length; i++) {
    if (r <= segs[i]) {
      const t = r / segs[i]
      return [points[i][0] + (points[i + 1][0] - points[i][0]) * t, points[i][1] + (points[i + 1][1] - points[i][1]) * t]
    }
    r -= segs[i]
  }
  return points[0]
}

/** 在 to 點畫出朝向 (from → to) 的端點符號 */
function marker(from, to, kind, color) {
  const ang = Math.atan2(to[1] - from[1], to[0] - from[0])
  const pt = (dx, dy) => {
    const c = Math.cos(ang), s = Math.sin(ang)
    return [to[0] + dx * c - dy * s, to[1] + dx * s + dy * c].map((v) => +v.toFixed(2)).join(',')
  }
  switch (kind) {
    case 'arrow':
      return `<polygon points="${pt(0, 0)} ${pt(-11, -5)} ${pt(-11, 5)}" fill="${color}"/>`
    case 'open':
      return `<polyline points="${pt(-11, -6)} ${pt(0, 0)} ${pt(-11, 6)}" fill="none" stroke="${color}" stroke-width="1.4"/>`
    case 'triangle':
      return `<polygon points="${pt(0, 0)} ${pt(-14, -8)} ${pt(-14, 8)}" fill="${C.bg}" stroke="${color}" stroke-width="1.4"/>`
    case 'diamond':
      return `<polygon points="${pt(0, 0)} ${pt(-9, -6)} ${pt(-18, 0)} ${pt(-9, 6)}" fill="${color}" stroke="${color}" stroke-width="1.2"/>`
    case 'odiamond':
      return `<polygon points="${pt(0, 0)} ${pt(-9, -6)} ${pt(-18, 0)} ${pt(-9, 6)}" fill="${C.bg}" stroke="${color}" stroke-width="1.4"/>`
    // ERD 鴨掌表示法
    case 'one': // 恰好一個 ||
      return `<path d="M${pt(-8, -8)} L${pt(-8, 8)} M${pt(-14, -8)} L${pt(-14, 8)}" stroke="${color}" stroke-width="1.6"/>`
    case 'zmany': // 零或多個 ○<
      return `<path d="M${pt(-14, 0)} L${pt(0, -8)} M${pt(-14, 0)} L${pt(0, 8)}" stroke="${color}" stroke-width="1.6"/>` +
        `<circle cx="${pt(-20, 0).split(',')[0]}" cy="${pt(-20, 0).split(',')[1]}" r="5" fill="${C.bg}" stroke="${color}" stroke-width="1.6"/>`
    case 'omany': // 一或多個 |<
      return `<path d="M${pt(-14, 0)} L${pt(0, -8)} M${pt(-14, 0)} L${pt(0, 8)} M${pt(-19, -8)} L${pt(-19, 8)}" stroke="${color}" stroke-width="1.6"/>`
    default:
      return ''
  }
}
