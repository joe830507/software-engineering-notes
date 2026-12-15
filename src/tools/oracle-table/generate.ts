// Oracle CREATE TABLE 產生邏輯（純函式，不含畫面）

/** 尺寸欄位的意義：決定「長度/精度」「小數位」兩個輸入框怎麼用 */
export type ArgKind =
  | 'none' // 不需要參數
  | 'len' // 長度，例如 VARCHAR2(100)
  | 'num' // 精度 + 小數位，例如 NUMBER(10,2)
  | 'prec' // 只有精度，例如 FLOAT(126)
  | 'frac' // 小數秒位數，例如 TIMESTAMP(6)
  | 'ivl-ym' // INTERVAL YEAR(p) TO MONTH
  | 'ivl-ds' // INTERVAL DAY(p) TO SECOND(s)

export interface TypeSpec {
  name: string
  group: string
  args: ArgKind
  /** 長度必填 */
  required?: boolean
  /** 長度上限（一般設定下） */
  max?: number
  /** 可指定 BYTE / CHAR 長度語意 */
  semantics?: boolean
  /** 可作為 IDENTITY 自動編號欄位 */
  numeric?: boolean
  /** LOB 類型：不能當主鍵或唯一鍵 */
  lob?: boolean
  /** 從哪個主版本開始支援 */
  since?: number
  /** 新增欄位時預帶的長度 */
  defaultSize?: string
}

export const TYPES: TypeSpec[] = [
  { name: 'VARCHAR2', group: '字串', args: 'len', required: true, max: 4000, semantics: true, defaultSize: '100' },
  { name: 'NVARCHAR2', group: '字串', args: 'len', required: true, max: 2000, defaultSize: '100' },
  { name: 'CHAR', group: '字串', args: 'len', max: 2000, semantics: true, defaultSize: '1' },
  { name: 'NCHAR', group: '字串', args: 'len', max: 1000, defaultSize: '1' },
  { name: 'CLOB', group: '字串', args: 'none', lob: true },
  { name: 'NCLOB', group: '字串', args: 'none', lob: true },
  { name: 'NUMBER', group: '數值', args: 'num', numeric: true },
  { name: 'INTEGER', group: '數值', args: 'none', numeric: true },
  { name: 'FLOAT', group: '數值', args: 'prec' },
  { name: 'BINARY_FLOAT', group: '數值', args: 'none' },
  { name: 'BINARY_DOUBLE', group: '數值', args: 'none' },
  { name: 'DATE', group: '日期時間', args: 'none' },
  { name: 'TIMESTAMP', group: '日期時間', args: 'frac' },
  { name: 'TIMESTAMP WITH TIME ZONE', group: '日期時間', args: 'frac' },
  { name: 'TIMESTAMP WITH LOCAL TIME ZONE', group: '日期時間', args: 'frac' },
  { name: 'INTERVAL YEAR TO MONTH', group: '日期時間', args: 'ivl-ym' },
  { name: 'INTERVAL DAY TO SECOND', group: '日期時間', args: 'ivl-ds' },
  { name: 'RAW', group: '二進位', args: 'len', required: true, max: 2000, defaultSize: '16' },
  { name: 'BLOB', group: '二進位', args: 'none', lob: true },
  { name: 'BOOLEAN', group: '其他', args: 'none', since: 23 },
  { name: 'JSON', group: '其他', args: 'none', since: 21, lob: true },
]

export const typeSpec = (name: string): TypeSpec => TYPES.find((t) => t.name === name) ?? TYPES[0]

/** 依型別說明兩個尺寸輸入框的用途；undefined 代表停用 */
export function sizeLabels(spec: TypeSpec): [string | undefined, string | undefined] {
  switch (spec.args) {
    case 'len':
      return [spec.required ? '長度（必填）' : '長度', undefined]
    case 'num':
      return ['精度 1–38', '小數位']
    case 'prec':
      return ['二進位精度 1–126', undefined]
    case 'frac':
      return ['小數秒 0–9', undefined]
    case 'ivl-ym':
      return ['年精度 0–9', undefined]
    case 'ivl-ds':
      return ['日精度 0–9', '秒小數 0–9']
    default:
      return [undefined, undefined]
  }
}

export const VERSIONS = [
  { value: 11, label: '11g' },
  { value: 12, label: '12c（12.1）' },
  { value: 19, label: '19c' },
  { value: 21, label: '21c' },
  { value: 23, label: '23ai / 26ai' },
]

export type Identity = '' | 'ALWAYS' | 'BY DEFAULT' | 'BY DEFAULT ON NULL'
export type OnDelete = '' | 'CASCADE' | 'SET NULL'
export type Semantics = '' | 'BYTE' | 'CHAR'

export interface Column {
  id: string
  name: string
  type: string
  size: string
  scale: string
  semantics: Semantics
  pk: boolean
  notNull: boolean
  unique: boolean
  defaultValue: string
  defaultOnNull: boolean
  identity: Identity
  identityStart: string
  identityIncrement: string
  check: string
  fkTable: string
  fkColumn: string
  fkOnDelete: OnDelete
  comment: string
}

export interface TableDef {
  schema: string
  name: string
  comment: string
  tablespace: string
  pkName: string
  version: number
  upper: boolean
  quote: boolean
  drop: boolean
  ifNotExists: boolean
  columns: Column[]
}

let seq = 0
export const newId = () => `c${Date.now().toString(36)}${(seq++).toString(36)}`

export function newColumn(patch: Partial<Column> = {}): Column {
  return {
    id: newId(),
    name: '',
    type: 'VARCHAR2',
    size: '100',
    scale: '',
    semantics: '',
    pk: false,
    notNull: false,
    unique: false,
    defaultValue: '',
    defaultOnNull: false,
    identity: '',
    identityStart: '',
    identityIncrement: '',
    check: '',
    fkTable: '',
    fkColumn: '',
    fkOnDelete: '',
    comment: '',
    ...patch,
  }
}

export function emptyTable(): TableDef {
  return {
    schema: '',
    name: '',
    comment: '',
    tablespace: '',
    pkName: '',
    version: 19,
    upper: true,
    quote: false,
    drop: false,
    ifNotExists: false,
    columns: [newColumn({ name: 'ID', type: 'NUMBER', size: '10', pk: true, comment: '主鍵' })],
  }
}

export function sampleTable(): TableDef {
  return {
    ...emptyTable(),
    name: 'EMPLOYEE',
    comment: '員工基本資料',
    columns: [
      newColumn({ name: 'EMP_ID', type: 'NUMBER', size: '10', pk: true, identity: 'BY DEFAULT ON NULL', comment: '員工流水號' }),
      newColumn({ name: 'EMP_NO', type: 'VARCHAR2', size: '20', semantics: 'CHAR', notNull: true, unique: true, comment: '員工編號' }),
      newColumn({ name: 'EMP_NAME', type: 'NVARCHAR2', size: '50', notNull: true, comment: '姓名' }),
      newColumn({ name: 'EMAIL', type: 'VARCHAR2', size: '200', unique: true, comment: '電子郵件' }),
      newColumn({ name: 'DEPT_ID', type: 'NUMBER', size: '10', fkTable: 'DEPARTMENT', fkColumn: 'DEPT_ID', comment: '所屬部門' }),
      newColumn({ name: 'SALARY', type: 'NUMBER', size: '12', scale: '2', defaultValue: '0', check: 'SALARY >= 0', comment: '月薪' }),
      newColumn({ name: 'STATUS', type: 'CHAR', size: '1', notNull: true, defaultValue: "'A'", check: "STATUS IN ('A', 'I')", comment: '狀態：A=在職、I=離職' }),
      newColumn({ name: 'HIRE_DATE', type: 'DATE', size: '', notNull: true, defaultValue: 'SYSDATE', comment: '到職日' }),
      newColumn({ name: 'CREATED_AT', type: 'TIMESTAMP', size: '6', notNull: true, defaultValue: 'SYSTIMESTAMP', comment: '建立時間' }),
      newColumn({ name: 'REMARK', type: 'CLOB', size: '', comment: "備註（可含單引號，例如 O'Brien）" }),
    ],
  }
}

/** 換型別時調整尺寸欄位，避免留下不合法的值 */
export function changeType(col: Column, type: string): Column {
  const spec = typeSpec(type)
  const [sizeLabel, scaleLabel] = sizeLabels(spec)
  const prev = typeSpec(col.type)
  return {
    ...col,
    type,
    size: !sizeLabel ? '' : prev.args === spec.args ? col.size : (spec.defaultSize ?? ''),
    scale: scaleLabel && prev.args === spec.args ? col.scale : '',
    semantics: spec.semantics ? col.semantics : '',
    identity: spec.numeric ? col.identity : '',
    pk: spec.lob ? false : col.pk,
    unique: spec.lob ? false : col.unique,
  }
}

// ---------- 識別字 ----------

/** Oracle 保留字（V$RESERVED_WORDS 中 RESERVED = 'Y'），未加引號時不能當名稱 */
const RESERVED = new Set(
  `ACCESS ADD ALL ALTER AND ANY AS ASC AUDIT BETWEEN BY CHAR CHECK CLUSTER COLUMN COMMENT COMPRESS CONNECT
  CREATE CURRENT DATE DECIMAL DEFAULT DELETE DESC DISTINCT DROP ELSE EXCLUSIVE EXISTS FILE FLOAT FOR FROM
  GRANT GROUP HAVING IDENTIFIED IMMEDIATE IN INCREMENT INDEX INITIAL INSERT INTEGER INTERSECT INTO IS LEVEL
  LIKE LOCK LONG MAXEXTENTS MINUS MLSLABEL MODE MODIFY NOAUDIT NOCOMPRESS NOT NOWAIT NULL NUMBER OF OFFLINE
  ON ONLINE OPTION OR ORDER PCTFREE PRIOR PUBLIC RAW RENAME RESOURCE REVOKE ROW ROWID ROWNUM ROWS SELECT
  SESSION SET SHARE SIZE SMALLINT START SUCCESSFUL SYNONYM SYSDATE TABLE THEN TO TRIGGER UID UNION UNIQUE
  UPDATE USER VALIDATE VALUES VARCHAR VARCHAR2 VIEW WHENEVER WHERE WITH`.split(/\s+/),
)

const SIMPLE_IDENT = /^[A-Za-z][A-Za-z0-9_$#]*$/

interface IdentOpts {
  upper: boolean
  quote: boolean
}

function norm(raw: string, o: IdentOpts) {
  const s = raw.trim()
  return o.upper ? s.toUpperCase() : s
}

function ident(raw: string, o: IdentOpts) {
  const s = norm(raw, o)
  return o.quote ? `"${s}"` : s
}

/** 「SCHEMA.TABLE」這類以點分隔的名稱，逐段處理 */
function qualified(raw: string, o: IdentOpts) {
  return raw
    .split('.')
    .map((p) => ident(p, o))
    .join('.')
}

const byteLen = (s: string) => new TextEncoder().encode(s).length
const maxIdent = (version: number) => (version >= 19 ? 128 : 30)

/** 字串常值：單引號要寫成兩個 */
const literal = (s: string) => `'${s.replace(/'/g, "''")}'`

// ---------- 型別 ----------

export function renderType(col: Column): string {
  const spec = typeSpec(col.type)
  const size = col.size.trim()
  const scale = col.scale.trim()
  switch (spec.args) {
    case 'len':
      if (!size) return spec.name
      return `${spec.name}(${size}${col.semantics ? ` ${col.semantics}` : ''})`
    case 'num':
      if (size && scale) return `NUMBER(${size},${scale})`
      if (size) return `NUMBER(${size})`
      if (scale) return `NUMBER(*,${scale})`
      return 'NUMBER'
    case 'prec':
      return size ? `FLOAT(${size})` : 'FLOAT'
    case 'frac':
      return size ? spec.name.replace('TIMESTAMP', `TIMESTAMP(${size})`) : spec.name
    case 'ivl-ym':
      return size ? `INTERVAL YEAR(${size}) TO MONTH` : spec.name
    case 'ivl-ds':
      return `INTERVAL DAY${size ? `(${size})` : ''} TO SECOND${scale ? `(${scale})` : ''}`
    default:
      return spec.name
  }
}

const effectiveNotNull = (c: Column) => c.notNull || c.pk || c.identity !== ''

// ---------- 產生 SQL ----------

export function generateSql(t: TableDef): string {
  const o: IdentOpts = { upper: t.upper, quote: t.quote }
  const cols = t.columns.filter((c) => c.name.trim())
  const tableName = t.name.trim() || 'TABLE_NAME'
  const table = (t.schema.trim() ? `${ident(t.schema, o)}.` : '') + ident(tableName, o)
  const base = norm(tableName, o).toUpperCase()
  const cname = (prefix: string, col?: Column) =>
    ident(col ? `${prefix}_${base}_${norm(col.name, o).toUpperCase()}` : `${prefix}_${base}`, o)

  const out: string[] = []

  if (t.drop) {
    if (t.version >= 23) {
      out.push(`DROP TABLE IF EXISTS ${table} CASCADE CONSTRAINTS PURGE;`, '')
    } else {
      // 舊版沒有 IF EXISTS：用 PL/SQL 吃掉 ORA-00942（表格不存在）
      out.push(
        'BEGIN',
        `    EXECUTE IMMEDIATE ${literal(`DROP TABLE ${table} CASCADE CONSTRAINTS PURGE`)};`,
        'EXCEPTION',
        '    WHEN OTHERS THEN',
        '        IF SQLCODE != -942 THEN',
        '            RAISE;',
        '        END IF;',
        'END;',
        '/',
        '',
      )
    }
  }

  // 欄位定義：名稱、型別對齊排版
  const names = cols.map((c) => ident(c.name, o))
  const types = cols.map(renderType)
  const nameW = Math.max(0, ...names.map((n) => n.length))
  const typeW = Math.max(0, ...types.map((n) => n.length))

  const lines = cols.map((c, i) => {
    const parts = [names[i].padEnd(nameW), types[i].padEnd(typeW)]
    if (c.identity) {
      const opts: string[] = []
      if (c.identityStart.trim()) opts.push(`START WITH ${c.identityStart.trim()}`)
      if (c.identityIncrement.trim()) opts.push(`INCREMENT BY ${c.identityIncrement.trim()}`)
      parts.push(`GENERATED ${c.identity} AS IDENTITY${opts.length ? ` (${opts.join(' ')})` : ''}`)
    } else if (c.defaultValue.trim()) {
      parts.push(`DEFAULT ${c.defaultOnNull ? 'ON NULL ' : ''}${c.defaultValue.trim()}`)
    }
    if (effectiveNotNull(c)) parts.push('NOT NULL')
    return `    ${parts.join(' ').trimEnd()}`
  })

  // 表格層級約束（具名，方便日後維護與錯誤訊息辨識）
  const pkCols = cols.filter((c) => c.pk)
  if (pkCols.length) {
    const pkName = t.pkName.trim() ? ident(t.pkName, o) : cname('PK')
    lines.push(`    CONSTRAINT ${pkName} PRIMARY KEY (${pkCols.map((c) => ident(c.name, o)).join(', ')})`)
  }
  for (const c of cols) {
    if (c.unique) lines.push(`    CONSTRAINT ${cname('UK', c)} UNIQUE (${ident(c.name, o)})`)
  }
  for (const c of cols) {
    if (c.check.trim()) lines.push(`    CONSTRAINT ${cname('CK', c)} CHECK (${c.check.trim()})`)
  }
  for (const c of cols) {
    if (!c.fkTable.trim()) continue
    const ref = qualified(c.fkTable.trim(), o) + (c.fkColumn.trim() ? ` (${ident(c.fkColumn, o)})` : '')
    const del = c.fkOnDelete ? ` ON DELETE ${c.fkOnDelete}` : ''
    lines.push(`    CONSTRAINT ${cname('FK', c)} FOREIGN KEY (${ident(c.name, o)}) REFERENCES ${ref}${del}`)
  }

  const ine = t.ifNotExists && t.version >= 23 ? 'IF NOT EXISTS ' : ''
  out.push(`CREATE TABLE ${ine}${table} (`)
  out.push(lines.length ? lines.join(',\n') : '    -- 尚未定義欄位')
  out.push(t.tablespace.trim() ? `)\nTABLESPACE ${ident(t.tablespace, o)};` : ');')

  // 註解
  const comments: string[] = []
  if (t.comment.trim()) comments.push(`COMMENT ON TABLE ${table} IS ${literal(t.comment.trim())};`)
  for (const c of cols) {
    if (c.comment.trim()) {
      comments.push(`COMMENT ON COLUMN ${table}.${ident(c.name, o)} IS ${literal(c.comment.trim())};`)
    }
  }
  if (comments.length) out.push('', ...comments)

  return out.join('\n') + '\n'
}

// ---------- 檢查 ----------

export interface Issue {
  level: 'error' | 'warn'
  msg: string
}

export function validate(t: TableDef): Issue[] {
  const o: IdentOpts = { upper: t.upper, quote: t.quote }
  const issues: Issue[] = []
  const err = (msg: string) => issues.push({ level: 'error', msg })
  const warn = (msg: string) => issues.push({ level: 'warn', msg })
  const max = maxIdent(t.version)

  const checkIdent = (raw: string, what: string) => {
    const s = norm(raw, o)
    if (!s) return
    if (byteLen(s) > max) err(`${what}「${s}」超過 ${max} bytes（${t.version >= 19 ? '12.2 以後' : '12.1 以前'}的上限）`)
    if (o.quote) {
      if (s.includes('"')) err(`${what}「${s}」不能包含雙引號`)
      return
    }
    if (!SIMPLE_IDENT.test(s)) err(`${what}「${s}」須以英文字母開頭，只能含英數字、_、$、#；或勾選「加上雙引號」`)
    else if (RESERVED.has(s.toUpperCase())) err(`${what}「${s}」是 Oracle 保留字，請改名或勾選「加上雙引號」`)
  }

  if (!t.name.trim()) err('請輸入資料表名稱')
  checkIdent(t.name, '資料表名稱')
  checkIdent(t.schema, 'Schema')
  checkIdent(t.tablespace, '資料表空間')
  checkIdent(t.pkName, '主鍵約束名稱')
  if (byteLen(t.comment) > 4000) warn('資料表說明超過 4000 bytes，COMMENT 會被拒絕')
  if (t.ifNotExists && t.version < 23) warn('IF NOT EXISTS 需要 23ai 以上，已自動略過')

  const named = t.columns.filter((c) => c.name.trim())
  if (!named.length) err('至少需要一個有名稱的欄位')

  const seen = new Map<string, number>()
  t.columns.forEach((c, i) => {
    const label = `第 ${i + 1} 欄${c.name.trim() ? `「${norm(c.name, o)}」` : ''}`
    if (!c.name.trim()) {
      warn(`第 ${i + 1} 欄沒有名稱，產生時會略過`)
      return
    }
    checkIdent(c.name, `第 ${i + 1} 欄名稱`)
    const key = o.quote ? norm(c.name, o) : norm(c.name, o).toUpperCase()
    if (seen.has(key)) err(`${label}與第 ${seen.get(key)! + 1} 欄名稱重複`)
    else seen.set(key, i)

    const spec = typeSpec(c.type)
    if (spec.since && t.version < spec.since) err(`${label}：${spec.name} 型別需要 ${spec.since === 23 ? '23ai' : `${spec.since}c`} 以上`)

    const size = c.size.trim()
    const scale = c.scale.trim()
    const intIn = (v: string, lo: number, hi: number) => /^-?\d+$/.test(v) && +v >= lo && +v <= hi
    if (spec.args === 'len') {
      if (spec.required && !size) err(`${label}：${spec.name} 必須指定長度`)
      else if (size && !intIn(size, 1, 32767)) err(`${label}：長度須為 1–32767 的整數`)
      else if (size && spec.max && +size > spec.max) {
        warn(`${label}：${spec.name} 超過 ${spec.max}${spec.semantics || spec.name === 'RAW' ? '' : ' 個字元'}，需要 MAX_STRING_SIZE = EXTENDED（12c 以上）`)
      }
    }
    if (spec.args === 'num') {
      if (size && !intIn(size, 1, 38)) err(`${label}：NUMBER 精度須為 1–38`)
      if (scale && !intIn(scale, -84, 127)) err(`${label}：NUMBER 小數位須為 -84–127`)
    }
    if (spec.args === 'prec' && size && !intIn(size, 1, 126)) err(`${label}：FLOAT 精度須為 1–126`)
    if (['frac', 'ivl-ym', 'ivl-ds'].includes(spec.args)) {
      if (size && !intIn(size, 0, 9)) err(`${label}：精度須為 0–9`)
      if (scale && !intIn(scale, 0, 9)) err(`${label}：秒小數須為 0–9`)
    }

    if (spec.lob && (c.pk || c.unique)) err(`${label}：${spec.name} 不能當主鍵或唯一鍵`)
    if (c.pk && c.unique) warn(`${label}：主鍵本身已唯一，不需要再加 UNIQUE`)
    if (c.identity) {
      if (t.version < 12) err(`${label}：IDENTITY 自動編號需要 12c 以上（11g 請改用 SEQUENCE + TRIGGER）`)
      if (!spec.numeric) err(`${label}：IDENTITY 只能用在 NUMBER / INTEGER 欄位`)
      if (c.defaultValue.trim()) warn(`${label}：已設定 IDENTITY，預設值會被忽略`)
      for (const [v, n] of [[c.identityStart, 'START WITH'], [c.identityIncrement, 'INCREMENT BY']]) {
        if (v.trim() && !/^-?\d+$/.test(v.trim())) err(`${label}：${n} 須為整數`)
      }
    }
    if (c.defaultOnNull && !c.identity && c.defaultValue.trim() && t.version < 12) err(`${label}：DEFAULT ON NULL 需要 12c 以上`)
    if (c.defaultOnNull && !c.defaultValue.trim() && !c.identity) warn(`${label}：勾了 DEFAULT ON NULL 但沒有預設值`)
    if (c.fkColumn.trim() && !c.fkTable.trim()) warn(`${label}：有參照欄位但沒有參照資料表，外鍵會略過`)
    if (c.fkTable.trim()) {
      c.fkTable.split('.').forEach((p) => checkIdent(p, `${label} 參照資料表`))
      checkIdent(c.fkColumn, `${label} 參照欄位`)
    }
    if (c.fkOnDelete === 'SET NULL' && effectiveNotNull(c)) err(`${label}：NOT NULL 欄位不能用 ON DELETE SET NULL`)
    if (byteLen(c.comment) > 4000) warn(`${label}：說明超過 4000 bytes`)
  })

  if (named.filter((c) => c.identity).length > 1) err('一張表只能有一個 IDENTITY 欄位')

  // 自動命名的約束可能超過長度上限
  const base = norm(t.name.trim() || 'TABLE_NAME', o).toUpperCase()
  for (const c of named) {
    const col = norm(c.name, o).toUpperCase()
    const kinds = [c.unique && 'UK', c.check.trim() && 'CK', c.fkTable.trim() && 'FK'].filter(Boolean)
    for (const k of kinds) {
      const n = `${k}_${base}_${col}`
      if (byteLen(n) > max) warn(`約束名稱「${n}」超過 ${max} bytes，請縮短資料表或欄位名稱`)
    }
  }
  if (named.some((c) => c.pk) && !t.pkName.trim() && byteLen(`PK_${base}`) > max) {
    warn(`主鍵約束名稱「PK_${base}」超過 ${max} bytes，請自訂主鍵約束名稱`)
  }

  return issues
}
