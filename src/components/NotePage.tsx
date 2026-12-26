import { isValidElement, useMemo, useState, type ReactNode } from 'react'
import { useParams } from 'react-router-dom'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import rehypeHighlight from 'rehype-highlight'
import { getNote } from '../notes'
import { getTool } from '../tools/registry'
import { findItem } from '../navigation'
import { parseNote, plainTitle } from '../markdown'
import WordView from './WordView'
import Mermaid from './Mermaid'

function Md({ children }: { children: string }) {
  if (!children) return null
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      rehypePlugins={[[rehypeHighlight, { aliases: { xml: ['jsp'] }, plainText: ['mermaid'] }]]}
      components={{
        // 外部連結（如 LeetCode 官方題目）另開新分頁；本地靜態 SQL 檔加上 download 避免離開單頁應用
        a: ({ node: _node, href, ...props }) => {
          const external = !!href && /^https?:\/\//.test(href)
          const isSqlAsset = !!href && !external && !href.startsWith('#') && /\.sql$/i.test(href)
          if (external) {
            return <a href={href} target="_blank" rel="noopener noreferrer" {...props} />
          }
          if (isSqlAsset) {
            return <a href={href} download {...props} />
          }
          return <a href={href} {...props} />
        },
        // 表格外包一層，窄螢幕可橫向捲動
        table: ({ node: _node, ...props }) => (
          <div className="table-wrap">
            <table {...props} />
          </div>
        ),
        // Mermaid 圖表區塊改交給 Mermaid 元件渲染
        pre: ({ node: _node, children, ...props }) => {
          const child = Array.isArray(children) ? children[0] : children
          if (
            isValidElement<{ className?: string; children?: ReactNode }>(child) &&
            /\blanguage-mermaid\b/.test(child.props.className ?? '')
          ) {
            const chart = String(child.props.children ?? '').replace(/\n$/, '')
            return <Mermaid chart={chart} />
          }
          return <pre {...props}>{children}</pre>
        },
      }}
    >
      {children}
    </ReactMarkdown>
  )
}

function NoteView({ md }: { md: string }) {
  const note = useMemo(() => parseNote(md), [md])
  const [tab, setTab] = useState(0)
  const [sub, setSub] = useState(0)

  // 少於 2 個章節就不需要 tabs，整頁直接顯示
  if (note.sections.length < 2) {
    const rest = md.slice(note.preamble.length).trim()
    return (
      <>
        <Md>{note.preamble}</Md>
        {rest && (
          <div className="panel">
            <Md>{rest}</Md>
          </div>
        )}
      </>
    )
  }

  const section = note.sections[tab]
  const hasPills = section.subs.length >= 2

  const selectTab = (i: number) => {
    setTab(i)
    setSub(0)
  }

  return (
    <>
      <Md>{note.preamble}</Md>

      <ul className="nav nav-tabs" role="tablist">
        {note.sections.map((s, i) => (
          <li key={s.title} role="presentation">
            <button
              role="tab"
              aria-selected={i === tab}
              className={`nav-link${i === tab ? ' active' : ''}`}
              onClick={() => selectTab(i)}
            >
              {plainTitle(s.title)}
            </button>
          </li>
        ))}
      </ul>

      <div className="tab-content">
        <Md>{section.intro}</Md>

        {hasPills ? (
          <>
            <ul className="nav nav-pills" role="tablist">
              {section.subs.map((s, i) => (
                <li key={s.title} role="presentation">
                  <button
                    role="tab"
                    aria-selected={i === sub}
                    className={`nav-link${i === sub ? ' active' : ''}`}
                    onClick={() => setSub(i)}
                  >
                    {plainTitle(s.title)}
                  </button>
                </li>
              ))}
            </ul>
            <Md>{section.subs[sub].body}</Md>
          </>
        ) : (
          // 只有 0 或 1 個 ### 時不用 pills，保留原本的小標題直接顯示
          section.subs.map((s) => (
            <div key={s.title}>
              <h3>{plainTitle(s.title)}</h3>
              <Md>{s.body}</Md>
            </div>
          ))
        )}
      </div>
    </>
  )
}

export default function NotePage() {
  const { group = '', '*': slug = '' } = useParams()
  const Tool = getTool(group, slug)
  const md = getNote(group, slug)
  const title = findItem(group, slug)?.title
  const [view, setViewState] = useState<View>(() => (localStorage.getItem(VIEW_KEY) === 'word' ? 'word' : 'web'))
  const setView = (v: View) => {
    setViewState(v)
    localStorage.setItem(VIEW_KEY, v)
  }

  // 工具頁不是 Markdown，直接渲染對應的互動元件
  if (Tool) return <Tool key={`${group}/${slug}`} />

  if (md === undefined) {
    return (
      <article className="note">
        <h1>{title ?? '找不到頁面'}</h1>
        <p className="empty">這個主題還沒有筆記。</p>
      </article>
    )
  }
  // 規格文件範例可切換成 Word 版面，方便貼到 Word
  const wordable = group === 'examples' && /^(spec|uml)\//.test(slug)
  const downloadFile =
    group === 'database' && slug === 'oracle/full-text-search' ? 'oracle-19c-full-text-search.md' : undefined
  return (
    <article className="note">
      {(wordable || downloadFile) && (
        <div className="note-toolbar">
          {wordable ? <ViewSwitch view={view} onChange={setView} /> : <span />}
          {downloadFile && <DownloadMdButton md={md} filename={downloadFile} />}
        </div>
      )}
      {/* 以路徑當 key，換頁時 tab 狀態自動重置 */}
      {wordable && view === 'word' ? (
        <WordView key={`${group}/${slug}`} md={md} />
      ) : (
        <NoteView key={`${group}/${slug}`} md={md} />
      )}
    </article>
  )
}

function DownloadMdButton({ md, filename }: { md: string; filename: string }) {
  const download = () => {
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  }
  return (
    <button type="button" className="download-md-btn" onClick={download}>
      下載 Markdown (.md)
    </button>
  )
}

type View = 'web' | 'word'
const VIEW_KEY = 'spec-view'

function ViewSwitch({ view, onChange }: { view: View; onChange: (v: View) => void }) {
  return (
    <div className="view-switch" role="tablist" aria-label="檢視方式">
      {(
        [
          ['web', '網頁檢視'],
          ['word', 'Word 檢視'],
        ] as const
      ).map(([v, label]) => (
        <button key={v} role="tab" aria-selected={view === v} className={view === v ? 'active' : ''} onClick={() => onChange(v)}>
          {label}
        </button>
      ))}
    </div>
  )
}
