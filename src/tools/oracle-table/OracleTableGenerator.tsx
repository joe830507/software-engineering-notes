import { useEffect, useMemo, useRef, useState } from 'react'
import hljs from 'highlight.js/lib/core'
import sqlLang from 'highlight.js/lib/languages/sql'
import {
  TYPES,
  VERSIONS,
  changeType,
  emptyTable,
  generateSql,
  newColumn,
  newId,
  sampleTable,
  sizeLabels,
  typeSpec,
  validate,
  type Column,
  type Identity,
  type OnDelete,
  type Semantics,
  type TableDef,
} from './generate'
import '../tools.css'

hljs.registerLanguage('sql', sqlLang)

const STORAGE_KEY = 'tool:oracle-table'
const GROUPS = [...new Set(TYPES.map((t) => t.group))]

function loadTable(): TableDef {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return emptyTable()
    const saved = JSON.parse(raw) as Partial<TableDef>
    // 與預設值合併，日後新增欄位設定時舊資料也能正常載入
    return {
      ...emptyTable(),
      ...saved,
      columns: (saved.columns ?? []).map((c) => newColumn({ ...c, id: newId() })),
    }
  } catch {
    return emptyTable()
  }
}

/** 進階設定是否有填，用來在齒輪按鈕上提示 */
const hasAdvanced = (c: Column) =>
  !!(c.semantics || c.defaultOnNull || c.identity || c.check.trim() || c.fkTable.trim())

export default function OracleTableGenerator() {
  const [table, setTable] = useState<TableDef>(loadTable)
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const [copied, setCopied] = useState(false)
  const focusId = useRef<string | null>(null)

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(table))
    } catch {
      // 無痕模式等情況下忽略
    }
  }, [table])

  // 新增欄位後把游標移到名稱輸入框
  useEffect(() => {
    if (!focusId.current) return
    document.querySelector<HTMLInputElement>(`[data-col="${focusId.current}"]`)?.focus()
    focusId.current = null
  })

  const sql = useMemo(() => generateSql(table), [table])
  const issues = useMemo(() => validate(table), [table])
  const html = useMemo(() => hljs.highlight(sql, { language: 'sql' }).value, [sql])
  const errors = issues.filter((i) => i.level === 'error').length

  const set = <K extends keyof TableDef>(key: K, value: TableDef[K]) =>
    setTable((t) => ({ ...t, [key]: value }))

  const updateCol = (id: string, patch: Partial<Column> | ((c: Column) => Column)) =>
    setTable((t) => ({
      ...t,
      columns: t.columns.map((c) => (c.id === id ? (typeof patch === 'function' ? patch(c) : { ...c, ...patch }) : c)),
    }))

  const insertCol = (index: number, col = newColumn()) => {
    focusId.current = col.id
    setTable((t) => {
      const columns = [...t.columns]
      columns.splice(index, 0, col)
      return { ...t, columns }
    })
  }

  const removeCol = (id: string) => setTable((t) => ({ ...t, columns: t.columns.filter((c) => c.id !== id) }))

  const moveCol = (index: number, delta: number) =>
    setTable((t) => {
      const j = index + delta
      if (j < 0 || j >= t.columns.length) return t
      const columns = [...t.columns]
      ;[columns[index], columns[j]] = [columns[j], columns[index]]
      return { ...t, columns }
    })

  const duplicateCol = (index: number) => {
    const src = table.columns[index]
    insertCol(index + 1, { ...src, id: newId(), name: src.name ? `${src.name}_COPY` : '', pk: false })
  }

  const reset = (next: TableDef) => {
    setExpanded({})
    setTable(next)
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(sql)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      // 不支援剪貼簿時讓使用者自行選取
    }
  }

  const download = () => {
    const url = URL.createObjectURL(new Blob([sql], { type: 'text/plain;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `${(table.name.trim() || 'table').toLowerCase()}.sql`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <article className="tool">
      <h1>Oracle 資料表產生器</h1>
      <p className="lead">
        填寫資料表與欄位設定，即時產生 <code>CREATE TABLE</code>、具名約束與 <code>COMMENT</code> 語法。內容會自動保存在這個瀏覽器。
      </p>

      {/* ===== 資料表設定 ===== */}
      <section className="tool-card">
        <h2>資料表設定</h2>
        <div className="form-grid">
          <label className="field">
            <span>Schema（選填）</span>
            <input value={table.schema} onChange={(e) => set('schema', e.target.value)} placeholder="HR" />
          </label>
          <label className="field">
            <span>
              資料表名稱 <em>*</em>
            </span>
            <input value={table.name} onChange={(e) => set('name', e.target.value)} placeholder="EMPLOYEE" />
          </label>
          <label className="field">
            <span>資料表空間 TABLESPACE（選填）</span>
            <input value={table.tablespace} onChange={(e) => set('tablespace', e.target.value)} placeholder="USERS" />
          </label>
          <label className="field wide">
            <span>資料表說明（COMMENT ON TABLE）</span>
            <input value={table.comment} onChange={(e) => set('comment', e.target.value)} placeholder="員工基本資料" />
          </label>
          <label className="field">
            <span>主鍵約束名稱</span>
            <input
              value={table.pkName}
              onChange={(e) => set('pkName', e.target.value)}
              placeholder={`自動：PK_${(table.name.trim() || 'TABLE').toUpperCase()}`}
            />
          </label>
          <label className="field">
            <span>目標版本</span>
            <select value={table.version} onChange={(e) => set('version', Number(e.target.value))}>
              {VERSIONS.map((v) => (
                <option key={v.value} value={v.value}>
                  {v.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="checks">
          <label>
            <input type="checkbox" checked={table.upper} onChange={(e) => set('upper', e.target.checked)} />
            名稱轉大寫
          </label>
          <label title="加引號後名稱會區分大小寫，之後查詢也必須加引號">
            <input type="checkbox" checked={table.quote} onChange={(e) => set('quote', e.target.checked)} />
            加上雙引號
          </label>
          <label>
            <input type="checkbox" checked={table.drop} onChange={(e) => set('drop', e.target.checked)} />
            先刪除舊表（DROP TABLE）
          </label>
          <label className={table.version < 23 ? 'disabled' : ''} title="Oracle 23ai 以上才支援">
            <input
              type="checkbox"
              disabled={table.version < 23}
              checked={table.ifNotExists && table.version >= 23}
              onChange={(e) => set('ifNotExists', e.target.checked)}
            />
            IF NOT EXISTS（23ai+）
          </label>
        </div>
      </section>

      {/* ===== 欄位 ===== */}
      <section className="tool-card">
        <div className="card-head">
          <h2>欄位（{table.columns.length}）</h2>
          <div className="btn-row">
            <button className="btn primary" onClick={() => insertCol(table.columns.length)}>
              ＋ 新增欄位
            </button>
            <button className="btn" onClick={() => reset(sampleTable())}>
              載入範例
            </button>
            <button className="btn danger" onClick={() => reset(emptyTable())}>
              全部重設
            </button>
          </div>
        </div>

        <div className="col-table-wrap">
          <table className="col-table">
            <thead>
              <tr>
                <th className="c-no">#</th>
                <th className="c-name">欄位名稱</th>
                <th className="c-type">型別</th>
                <th className="c-size">長度／精度</th>
                <th className="c-size">小數位</th>
                <th className="c-flag" title="主鍵 PRIMARY KEY">PK</th>
                <th className="c-flag" title="不可為空 NOT NULL">NN</th>
                <th className="c-flag" title="唯一 UNIQUE">UQ</th>
                <th className="c-default">預設值</th>
                <th className="c-comment">說明（COMMENT）</th>
                <th className="c-actions">操作</th>
              </tr>
            </thead>
            <tbody>
              {table.columns.map((c, i) => {
                const spec = typeSpec(c.type)
                const [sizeLabel, scaleLabel] = sizeLabels(spec)
                const open = expanded[c.id] ?? false
                const implicitNN = c.pk || c.identity !== ''
                return (
                  <ColumnRows
                    key={c.id}
                    open={open}
                    row={
                      <tr className={open ? 'is-open' : ''}>
                        <td className="c-no">{i + 1}</td>
                        <td>
                          <input
                            data-col={c.id}
                            value={c.name}
                            onChange={(e) => updateCol(c.id, { name: e.target.value })}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') insertCol(i + 1)
                            }}
                            placeholder="COLUMN_NAME"
                            aria-label={`第 ${i + 1} 欄名稱`}
                          />
                        </td>
                        <td>
                          <select
                            value={c.type}
                            onChange={(e) => updateCol(c.id, (col) => changeType(col, e.target.value))}
                            aria-label={`第 ${i + 1} 欄型別`}
                          >
                            {GROUPS.map((g) => (
                              <optgroup key={g} label={g}>
                                {TYPES.filter((t) => t.group === g).map((t) => (
                                  <option key={t.name} value={t.name}>
                                    {t.name}
                                    {t.since && table.version < t.since ? `（需 ${t.since === 23 ? '23ai' : `${t.since}c`}）` : ''}
                                  </option>
                                ))}
                              </optgroup>
                            ))}
                          </select>
                        </td>
                        <td>
                          <input
                            inputMode="numeric"
                            value={c.size}
                            disabled={!sizeLabel}
                            placeholder={sizeLabel ?? '—'}
                            title={sizeLabel}
                            onChange={(e) => updateCol(c.id, { size: e.target.value })}
                            aria-label={`第 ${i + 1} 欄${sizeLabel ?? '長度'}`}
                          />
                        </td>
                        <td>
                          <input
                            inputMode="numeric"
                            value={c.scale}
                            disabled={!scaleLabel}
                            placeholder={scaleLabel ?? '—'}
                            title={scaleLabel}
                            onChange={(e) => updateCol(c.id, { scale: e.target.value })}
                            aria-label={`第 ${i + 1} 欄${scaleLabel ?? '小數位'}`}
                          />
                        </td>
                        <td className="c-flag">
                          <input
                            type="checkbox"
                            checked={c.pk}
                            disabled={spec.lob}
                            onChange={(e) => updateCol(c.id, { pk: e.target.checked })}
                            aria-label={`第 ${i + 1} 欄主鍵`}
                          />
                        </td>
                        <td className="c-flag">
                          <input
                            type="checkbox"
                            checked={c.notNull || implicitNN}
                            disabled={implicitNN}
                            title={implicitNN ? '主鍵與 IDENTITY 欄位必定 NOT NULL' : undefined}
                            onChange={(e) => updateCol(c.id, { notNull: e.target.checked })}
                            aria-label={`第 ${i + 1} 欄不可為空`}
                          />
                        </td>
                        <td className="c-flag">
                          <input
                            type="checkbox"
                            checked={c.unique}
                            disabled={spec.lob}
                            onChange={(e) => updateCol(c.id, { unique: e.target.checked })}
                            aria-label={`第 ${i + 1} 欄唯一`}
                          />
                        </td>
                        <td>
                          <input
                            className="mono"
                            value={c.defaultValue}
                            disabled={c.identity !== ''}
                            placeholder={c.identity ? 'IDENTITY' : "例：0、'Y'、SYSDATE"}
                            onChange={(e) => updateCol(c.id, { defaultValue: e.target.value })}
                            aria-label={`第 ${i + 1} 欄預設值`}
                          />
                        </td>
                        <td>
                          <input
                            value={c.comment}
                            onChange={(e) => updateCol(c.id, { comment: e.target.value })}
                            placeholder="欄位說明"
                            aria-label={`第 ${i + 1} 欄說明`}
                          />
                        </td>
                        <td className="c-actions">
                          <button
                            className={`mini${hasAdvanced(c) ? ' marked' : ''}${open ? ' on' : ''}`}
                            title="進階設定：IDENTITY、CHECK、外鍵、字元語意"
                            aria-expanded={open}
                            onClick={() => setExpanded((x) => ({ ...x, [c.id]: !open }))}
                          >
                            進階
                          </button>
                          <button className="mini" title="上移" disabled={i === 0} onClick={() => moveCol(i, -1)}>
                            ↑
                          </button>
                          <button
                            className="mini"
                            title="下移"
                            disabled={i === table.columns.length - 1}
                            onClick={() => moveCol(i, 1)}
                          >
                            ↓
                          </button>
                          <button className="mini" title="複製此欄" onClick={() => duplicateCol(i)}>
                            ⧉
                          </button>
                          <button className="mini danger" title="刪除此欄" onClick={() => removeCol(c.id)}>
                            ✕
                          </button>
                        </td>
                      </tr>
                    }
                    detail={
                      <tr className="detail">
                        <td />
                        <td colSpan={10}>
                          <div className="detail-grid">
                            <label className="field">
                              <span>字元長度語意</span>
                              <select
                                value={c.semantics}
                                disabled={!spec.semantics}
                                onChange={(e) => updateCol(c.id, { semantics: e.target.value as Semantics })}
                              >
                                <option value="">{spec.semantics ? '預設（依 NLS_LENGTH_SEMANTICS）' : '不適用'}</option>
                                <option value="BYTE">BYTE（以位元組計）</option>
                                <option value="CHAR">CHAR（以字元計，適合中文）</option>
                              </select>
                            </label>
                            <label className="field">
                              <span>自動編號 IDENTITY（12c+）</span>
                              <select
                                value={c.identity}
                                disabled={!spec.numeric}
                                onChange={(e) => updateCol(c.id, { identity: e.target.value as Identity })}
                              >
                                <option value="">{spec.numeric ? '不使用' : '僅限 NUMBER / INTEGER'}</option>
                                <option value="ALWAYS">GENERATED ALWAYS（不可手動指定）</option>
                                <option value="BY DEFAULT">GENERATED BY DEFAULT（可手動指定）</option>
                                <option value="BY DEFAULT ON NULL">BY DEFAULT ON NULL（給 NULL 也自動編號）</option>
                              </select>
                            </label>
                            <label className="field narrow">
                              <span>START WITH</span>
                              <input
                                inputMode="numeric"
                                value={c.identityStart}
                                disabled={!c.identity}
                                placeholder="1"
                                onChange={(e) => updateCol(c.id, { identityStart: e.target.value })}
                              />
                            </label>
                            <label className="field narrow">
                              <span>INCREMENT BY</span>
                              <input
                                inputMode="numeric"
                                value={c.identityIncrement}
                                disabled={!c.identity}
                                placeholder="1"
                                onChange={(e) => updateCol(c.id, { identityIncrement: e.target.value })}
                              />
                            </label>
                            <label className="field checkbox-field">
                              <span>預設值選項</span>
                              <span className="inline-check">
                                <input
                                  type="checkbox"
                                  checked={c.defaultOnNull}
                                  disabled={c.identity !== ''}
                                  onChange={(e) => updateCol(c.id, { defaultOnNull: e.target.checked })}
                                />
                                DEFAULT ON NULL（12c+）
                              </span>
                            </label>
                            <label className="field wide">
                              <span>CHECK 條件（只寫條件本身）</span>
                              <input
                                className="mono"
                                value={c.check}
                                placeholder={`例：${c.name.trim() || 'STATUS'} IN ('A', 'I')`}
                                onChange={(e) => updateCol(c.id, { check: e.target.value })}
                              />
                            </label>
                            <label className="field">
                              <span>外鍵：參照資料表</span>
                              <input
                                value={c.fkTable}
                                placeholder="DEPARTMENT 或 HR.DEPARTMENT"
                                onChange={(e) => updateCol(c.id, { fkTable: e.target.value })}
                              />
                            </label>
                            <label className="field">
                              <span>參照欄位（空白＝對方主鍵）</span>
                              <input
                                value={c.fkColumn}
                                placeholder="DEPT_ID"
                                onChange={(e) => updateCol(c.id, { fkColumn: e.target.value })}
                              />
                            </label>
                            <label className="field">
                              <span>ON DELETE</span>
                              <select
                                value={c.fkOnDelete}
                                disabled={!c.fkTable.trim()}
                                onChange={(e) => updateCol(c.id, { fkOnDelete: e.target.value as OnDelete })}
                              >
                                <option value="">不指定（有子資料時禁止刪除）</option>
                                <option value="CASCADE">CASCADE（一併刪除子資料）</option>
                                <option value="SET NULL">SET NULL（子資料設為 NULL）</option>
                              </select>
                            </label>
                          </div>
                        </td>
                      </tr>
                    }
                  />
                )
              })}
            </tbody>
          </table>
        </div>
        {table.columns.length === 0 && <p className="empty">還沒有欄位，按「＋ 新增欄位」開始。</p>}
        <p className="hint">
          在欄位名稱按 <kbd>Enter</kbd> 可在下方插入新欄位。預設值會原樣輸出，字串請自行加單引號，例如 <code>'Y'</code>。
        </p>
      </section>

      {/* ===== 結果 ===== */}
      <section className="tool-card">
        <div className="card-head">
          <h2>產生結果</h2>
          <div className="btn-row">
            <button className="btn primary" onClick={copy}>
              {copied ? '✓ 已複製' : '複製 SQL'}
            </button>
            <button className="btn" onClick={download}>
              下載 .sql
            </button>
          </div>
        </div>
        {issues.length > 0 && (
          <ul className="issues">
            {issues.map((it, i) => (
              <li key={i} className={it.level}>
                <span className="tag">{it.level === 'error' ? '錯誤' : '提醒'}</span>
                {it.msg}
              </li>
            ))}
          </ul>
        )}
        {errors > 0 && <p className="hint">有 {errors} 個錯誤，產生的 SQL 執行時可能會失敗。</p>}
        <pre className="sql-out">
          <code className="hljs language-sql" dangerouslySetInnerHTML={{ __html: html }} />
        </pre>
      </section>
    </article>
  )
}

/** 一個欄位佔一列，展開時多一列進階設定 */
function ColumnRows({ row, detail, open }: { row: React.ReactNode; detail: React.ReactNode; open: boolean }) {
  return (
    <>
      {row}
      {open && detail}
    </>
  )
}
