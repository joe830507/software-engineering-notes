import { useEffect, useState } from 'react'

type MermaidApi = typeof import('mermaid').default

let mermaidPromise: Promise<MermaidApi> | null = null
let renderSeq = 0

function loadMermaid(): Promise<MermaidApi> {
  if (!mermaidPromise) {
    mermaidPromise = import('mermaid').then((mod) => {
      const mermaid = mod.default
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: 'strict',
        theme: 'base',
        markdownAutoWrap: false,
        fontSize: 14,
        fontFamily: "system-ui, -apple-system, 'Segoe UI', 'Noto Sans TC', 'PingFang TC', sans-serif",
        themeVariables: {
          darkMode: true,
          background: '#14191b',
          primaryColor: '#1e2a28',
          primaryTextColor: '#e6ebe7',
          primaryBorderColor: '#8cc5a4',
          secondaryColor: '#222b30',
          secondaryTextColor: '#e6ebe7',
          secondaryBorderColor: '#6f8f82',
          tertiaryColor: '#182022',
          tertiaryTextColor: '#d6dcd8',
          tertiaryBorderColor: '#33403f',
          lineColor: '#a9bcb4',
          textColor: '#e6ebe7',
          mainBkg: '#1e2a28',
          nodeBorder: '#8cc5a4',
          clusterBkg: '#182022',
          clusterBorder: '#33403f',
          titleColor: '#e6ebe7',
          edgeLabelBackground: '#14191b',
          // Sequence diagram
          actorBkg: '#1e2a28',
          actorBorder: '#8cc5a4',
          actorTextColor: '#e6ebe7',
          actorLineColor: '#6f8f82',
          signalColor: '#a9bcb4',
          signalTextColor: '#e6ebe7',
          labelBoxBkgColor: '#1f282b',
          labelBoxBorderColor: '#6f8f82',
          labelTextColor: '#e6ebe7',
          loopTextColor: '#d6dcd8',
          noteBkgColor: '#222b30',
          noteBorderColor: '#8cc5a4',
          noteTextColor: '#e6ebe7',
          activationBkgColor: '#222b30',
          activationBorderColor: '#8cc5a4',
          // ER diagram
          attributeBackgroundColorOdd: '#182022',
          attributeBackgroundColorEven: '#1f282b',
        },
        flowchart: {
          curve: 'basis',
          padding: 14,
          nodeSpacing: 40,
          rankSpacing: 46,
          wrappingWidth: 320,
        },
        sequence: {
          mirrorActors: false,
          wrap: true,
          messageMargin: 36,
        },
      })
      return mermaid
    })
  }
  return mermaidPromise
}

export default function Mermaid({ chart }: { chart: string }) {
  const [svg, setSvg] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    const id = `mermaid-diagram-${++renderSeq}`
    setError(null)
    setSvg(null)

    loadMermaid()
      .then((mermaid) => mermaid.render(id, chart))
      .then((res) => {
        if (!cancelled) setSvg(res.svg)
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : String(err))
        }
      })

    return () => {
      cancelled = true
    }
  }, [chart])

  if (error) {
    return (
      <div className="mermaid-error">
        <div className="mermaid-error-label">Mermaid 圖表渲染失敗：{error}</div>
        <pre>
          <code className="language-mermaid">{chart}</code>
        </pre>
      </div>
    )
  }

  if (!svg) {
    return (
      <div className="mermaid-block mermaid-loading" aria-busy="true">
        圖表載入中…
      </div>
    )
  }

  return (
    <div
      className="mermaid-block"
      // Mermaid render() with securityLevel: 'strict' sanitizes the generated SVG
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  )
}
