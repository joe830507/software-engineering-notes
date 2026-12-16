import { useMemo, useRef, useState } from 'react'
import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'

/** 標題加上章節編號：## → 1.、### → 1.1（程式碼區塊內不處理） */
function numberHeadings(md: string): string {
  let inFence = false
  let h2 = 0
  let h3 = 0
  return md
    .split('\n')
    .map((line) => {
      if (/^\s*(```|~~~)/.test(line)) inFence = !inFence
      if (inFence) return line
      const m2 = /^## (.+)/.exec(line)
      if (m2) {
        h2++
        h3 = 0
        return `## ${h2}. ${m2[1]}`
      }
      const m3 = /^### (.+)/.exec(line)
      if (m3 && h2 > 0) {
        h3++
        return `### ${h2}.${h3} ${m3[1]}`
      }
      return line
    })
    .join('\n')
}

// 貼到 Word 時保留的樣式；Word 只認 inline style，不認 class
const PROPS = [
  'font-family', 'font-size', 'font-weight', 'font-style', 'color', 'background-color',
  'text-align', 'vertical-align', 'line-height', 'white-space',
  'border-top', 'border-right', 'border-bottom', 'border-left',
  'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
  'margin-top', 'margin-bottom', 'margin-left',
]

function inlineStyles(src: Element, dst: Element) {
  const cs = getComputedStyle(src)
  const rules: string[] = []
  for (const p of PROPS) {
    const v = cs.getPropertyValue(p)
    if (!v) continue
    if (p.startsWith('border') && (v.startsWith('0px') || v.includes('none'))) continue
    if (p === 'background-color' && (v === 'rgba(0, 0, 0, 0)' || v === 'transparent')) continue
    rules.push(`${p}:${v}`)
  }
  dst.removeAttribute('class')
  dst.setAttribute('style', rules.join(';'))
}

/** SVG 圖轉成 PNG（2 倍解析度），Word 不一定能貼上 SVG */
async function toPng(img: HTMLImageElement): Promise<string> {
  await img.decode().catch(() => undefined)
  const w = img.clientWidth || img.naturalWidth
  const h = img.clientHeight || img.naturalHeight
  const canvas = document.createElement('canvas')
  canvas.width = w * 2
  canvas.height = h * 2
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/png')
}

/** 把 Word 檢視的內容（含格式與圖片）複製到剪貼簿 */
async function copyToWord(page: HTMLElement) {
  const clone = page.cloneNode(true) as HTMLElement
  const srcEls = [page, ...page.querySelectorAll('*')]
  const dstEls = [clone, ...clone.querySelectorAll('*')]
  srcEls.forEach((el, i) => inlineStyles(el, dstEls[i]))

  const srcImgs = [...page.querySelectorAll('img')]
  const dstImgs = [...clone.querySelectorAll('img')]
  for (let i = 0; i < srcImgs.length; i++) {
    const s = srcImgs[i]
    const d = dstImgs[i]
    d.src = await toPng(s)
    d.width = s.clientWidth || s.naturalWidth
    d.height = s.clientHeight || s.naturalHeight
    d.removeAttribute('style')
  }
  clone.querySelectorAll('table').forEach((t) => {
    t.setAttribute('width', '100%')
    t.setAttribute('border', '1')
    t.setAttribute('cellspacing', '0')
    t.setAttribute('cellpadding', '6')
  })

  const html = `<html><head><meta charset="utf-8"></head><body>${clone.innerHTML}</body></html>`
  const text = page.innerText
  try {
    await navigator.clipboard.write([
      new ClipboardItem({
        'text/html': new Blob([html], { type: 'text/html' }),
        'text/plain': new Blob([text], { type: 'text/plain' }),
      }),
    ])
  } catch {
    // 舊瀏覽器或非 HTTPS：用選取範圍複製
    const holder = document.createElement('div')
    holder.innerHTML = clone.innerHTML
    holder.style.cssText = 'position:fixed;left:-99999px;top:0'
    document.body.appendChild(holder)
    const range = document.createRange()
    range.selectNodeContents(holder)
    const sel = getSelection()!
    sel.removeAllRanges()
    sel.addRange(range)
    document.execCommand('copy')
    sel.removeAllRanges()
    holder.remove()
  }
}

// 放在模組層級：元件參照固定，按鈕狀態改變時圖片不會被重新掛載
const components: Components = {
  // 站內連結在 Word 裡無效，改成純文字；外部連結保留
  a: ({ node: _node, href, children }) =>
    href && /^https?:\/\//.test(href) ? <a href={href}>{children}</a> : <span>{children}</span>,
  // 圖改用白底版本
  img: ({ node: _node, src, alt }) => (
    <img src={typeof src === 'string' ? src.replace(/^uml\//, 'uml/light/') : src} alt={alt ?? ''} />
  ),
}

export default function WordView({ md }: { md: string }) {
  const content = useMemo(
    () => (
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {numberHeadings(md)}
      </ReactMarkdown>
    ),
    [md],
  )
  const pageRef = useRef<HTMLDivElement>(null)
  const [status, setStatus] = useState<'idle' | 'copying' | 'done' | 'error'>('idle')

  const copy = async () => {
    if (!pageRef.current) return
    setStatus('copying')
    try {
      await copyToWord(pageRef.current)
      setStatus('done')
    } catch {
      setStatus('error')
    }
    setTimeout(() => setStatus('idle'), 3000)
  }

  return (
    <>
      <div className="word-toolbar">
        <span className="word-hint">A4 版面預覽；按「複製到 Word」後，在 Word 按 Ctrl+V 貼上即可保留格式與圖片。</span>
        <button className="word-copy" onClick={copy} disabled={status === 'copying'}>
          {status === 'copying' ? '複製中…' : status === 'done' ? '已複製 ✓' : status === 'error' ? '複製失敗' : '複製到 Word'}
        </button>
      </div>
      <div className="word-desk">
        <div className="word-page" ref={pageRef}>
          {content}
        </div>
      </div>
    </>
  )
}
