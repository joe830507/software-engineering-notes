import { Diagram, C } from './svg.mjs'

/** 類別圖：前端資料結構與 v2 方言介面 */
export function classFrontend() {
  const d = new Diagram(860, 800, { title: '類別圖：前端資料結構' })

  const table = d.classBox(40, 40, 260, {
    stereo: 'interface', name: 'TableDef',
    attrs: ['+ schema: string', '+ name: string', '+ version: number', '+ upper: boolean', '+ quote: boolean', '+ columns: Column[]', '…'],
  })
  const col = d.classBox(560, 40, 260, {
    stereo: 'interface', name: 'Column',
    attrs: ['+ id: string', '+ name: string', '+ type: string', '+ size: string', '+ pk: boolean', '+ identity: Identity', '…'],
  })
  const dialect = d.classBox(40, 340, 260, {
    stereo: 'interface', name: 'Dialect  (v2.0)',
    attrs: ['+ id: DialectId', '+ types: TypeSpec[]'],
    methods: ['+ generate(t): string', '+ validate(t): Issue[]'],
  })
  const spec = d.classBox(560, 340, 260, {
    stereo: 'interface', name: 'TypeSpec',
    attrs: ['+ name: string', '+ args: ArgKind', '+ max?: number', '+ lob?: boolean', '+ since?: number'],
  })
  const issue = d.classBox(360, 600, 220, {
    stereo: 'interface', name: 'Issue',
    attrs: ["+ level: 'error' | 'warn'", '+ msg: string'],
  })
  const oracle = d.classBox(20, 660, 140, { name: 'OracleDialect' })
  const mysql = d.classBox(180, 660, 140, { name: 'MySqlDialect' })

  // TableDef ◆──> Column
  d.edge([table.right, [col.x, table.cy]], { start: 'diamond', end: 'open' })
  d.label(table.x + table.w + 26, table.cy - 16, '1', { size: 13, bg: null })
  d.label(col.x - 30, table.cy - 16, '0..*', { size: 13, bg: null })
  d.label((table.x + table.w + col.x) / 2, table.cy + 16, 'columns', { size: 13, mono: true })

  // Column ┄┄> TypeSpec
  d.edge([col.bottom, spec.top], { dash: true, end: 'open' })
  d.label(col.cx + 10, (col.y + col.h + spec.y) / 2, 'type = TypeSpec.name', { anchor: 'start', size: 12.5, mono: true })

  // Dialect ┄┄> TableDef «use»
  d.edge([dialect.top, table.bottom], { dash: true, end: 'open' })
  d.label(dialect.cx + 10, (table.y + table.h + dialect.y) / 2, '«use»', { anchor: 'start', size: 12.5 })

  // Dialect ◇──> TypeSpec
  d.edge([[dialect.x + dialect.w, dialect.y + 40], [spec.x, dialect.y + 40]], { start: 'odiamond', end: 'open' })
  d.label(dialect.x + dialect.w + 26, dialect.y + 24, '1', { size: 13, bg: null })
  d.label(spec.x - 18, dialect.y + 24, '*', { size: 13, bg: null })
  d.label((dialect.x + dialect.w + spec.x) / 2, dialect.y + 56, 'types', { size: 13, mono: true })

  // Dialect ┄┄> Issue «create»
  const cy = dialect.y + dialect.h - 24
  d.edge([[dialect.x + dialect.w, cy], [issue.cx, cy], issue.top], { dash: true, end: 'open' })
  d.label(issue.cx + 10, cy + 40, '«create»', { anchor: 'start', size: 12.5 })

  // 實現：OracleDialect、MySqlDialect ┄┄▷ Dialect
  const jy = 625
  d.edge([oracle.top, [oracle.cx, jy], [dialect.cx, jy], dialect.bottom], { dash: true, end: 'triangle' })
  d.edge([mysql.top, [mysql.cx, jy], [dialect.cx, jy]], { dash: true, end: null })
  return d
}

/** 類別圖：後端範本模組 */
export function classBackend() {
  const d = new Diagram(940, 850, { title: '類別圖：後端範本模組' })

  const ctrl = d.classBox(30, 40, 250, {
    name: 'TemplateController', attrs: [],
    methods: ['+ create(req)', '+ update(id, req, etag)', '+ delete(id)'],
  })
  const svc = d.classBox(340, 40, 260, {
    name: 'TemplateService', attrs: [],
    methods: ['+ create(user, req)', '+ update(user, id, req, v)', '+ delete(user, id)'],
  })
  const repo = d.classBox(660, 40, 250, {
    stereo: 'interface', name: 'TemplateRepository', attrs: [],
    methods: ['+ findById(id)', '+ insert(t): long', '+ update(t, v): int'],
  })
  const jdbc = d.classBox(660, 290, 250, {
    name: 'JdbcTemplateRepository', attrs: ['- jdbc: JdbcClient'], methods: [],
  })
  const policy = d.classBox(30, 290, 250, {
    name: 'TemplatePolicy', attrs: [],
    methods: ['+ canView(user, t): bool', '+ canEdit(user, t): bool'],
  })
  const tpl = d.classBox(400, 470, 290, {
    name: 'Template',
    attrs: ['- id: long', '- ownerId: String', '- name: String', '- visibility: Visibility', '- tags: List<String>', '- versionNo: int', '- deletedAt: Instant'],
    methods: ['+ state(): TemplateState', '+ changeVisibility(v)', '+ markDeleted(now)'],
  })
  const def = d.classBox(30, 470, 230, {
    name: 'TemplateDefinition', attrs: ['- json: String'],
    methods: ['+ schemaVersion(): int', '+ sizeInBytes(): int'],
  })
  const vis = d.classBox(30, 680, 230, {
    stereo: 'enumeration', name: 'Visibility', attrs: ['PUBLIC', 'PRIVATE'],
  })

  d.edge([[ctrl.x + ctrl.w, 75], [svc.x, 75]], { end: 'open' })
  d.edge([[svc.x + svc.w, 75], [repo.x, 75]], { end: 'open' })
  d.edge([jdbc.top, repo.bottom], { dash: true, end: 'triangle' })
  d.edge([[svc.x + 40, svc.y + svc.h], [svc.x + 40, policy.cy], [policy.x + policy.w, policy.cy]], { end: 'open' })
  d.edge([[tpl.cx, svc.y + svc.h], tpl.top], { dash: true, end: 'open' })
  d.label(tpl.cx + 10, 330, '«use»', { anchor: 'start', size: 12.5 })

  // Template ◆──> TemplateDefinition
  const dy = def.y + 50
  d.edge([[tpl.x, dy], [def.x + def.w, dy]], { start: 'diamond', end: 'open' })
  d.label(tpl.x - 24, dy - 16, '1', { size: 13, bg: null })
  d.label(def.x + def.w + 16, dy - 16, '1', { size: 13, bg: null })
  d.label((tpl.x + def.x + def.w) / 2, dy + 16, 'definition', { size: 13, mono: true })

  // Template ──> Visibility
  const vy = vis.y + 50
  d.edge([[tpl.x, vy], [vis.x + vis.w, vy]], { end: 'open' })
  d.label(vis.x + vis.w + 16, vy - 16, '1', { size: 13, bg: null })
  d.label((tpl.x + vis.x + vis.w) / 2, vy + 16, 'visibility', { size: 13, mono: true })
  return d
}

/** 元件圖：SQL 產生器 v1.1 */
export function componentDiagram() {
  const d = new Diagram(1060, 750, { title: '元件圖：SQL 產生器 v1.1' })

  // 前端
  d.frame(20, 30, 480, 330, '«subsystem» Browser（GitHub Pages）', { fill: C.panel, tab: true })
  const shell = d.component(45, 80, 200, 56, 'AppShell')
  const reg = d.component(275, 80, 200, 56, 'ToolRegistry')
  const gen = d.component(45, 180, 200, 56, 'generate')
  const otg = d.component(275, 180, 200, 56, 'OracleTableGenerator')
  const tapi = d.component(275, 280, 200, 56, 'templateApi')
  d.edge([shell.right, reg.left], { end: 'open' })
  d.edge([reg.bottom, otg.top], { end: 'open' })
  d.edge([otg.left, gen.right], { end: 'open' })
  d.edge([otg.bottom, tapi.top], { end: 'open' })

  // 範本服務
  d.frame(590, 220, 450, 430, '«subsystem» template-service', { fill: C.panel, tab: true })
  const api = d.component(620, 280, 180, 56, 'api')
  const app = d.component(620, 400, 180, 56, 'application')
  const dom = d.component(620, 540, 180, 56, 'domain')
  const inf = d.component(840, 540, 180, 56, 'infra')
  d.edge([api.bottom, app.top], { end: 'open' })
  d.edge([app.bottom, dom.top], { end: 'open' })
  d.edge([inf.left, dom.right], { end: 'open' })

  // Templates API：templateApi ──( ○── api
  const ty = tapi.cy
  const s1 = d.socket(545, ty, 0)
  d.edge([tapi.right, s1], { end: null })
  d.edge([[552, ty], [api.x, ty]], { end: null })
  d.label(545, ty - 30, 'Templates API', { size: 13, bg: null })
  d.label(545, ty + 30, 'REST + JWT', { size: 12, fill: C.muted, bg: null })

  // 公司 SSO
  const sso = d.component(800, 50, 220, 64, 'Company SSO', { stereo: 'external' })
  const oy = sso.cy
  const s2 = d.socket(750, oy, 0)
  d.edge([[tapi.x + tapi.w - 30, tapi.y], [tapi.x + tapi.w - 30, 260], [530, 260], [530, oy], s2], { end: null })
  d.edge([[757, oy], sso.left], { end: null })
  d.label(640, oy - 18, 'OIDC', { size: 13, bg: null })

  const jx = 920
  const s3 = d.socket(jx, 165, -90)
  d.edge([api.right, [jx, api.cy], s3], { end: null })
  d.edge([[jx, 158], sso.bottom.map((v, k) => (k === 0 ? jx : v))], { end: null })
  d.label(jx + 22, 165, 'JWKS', { anchor: 'start', size: 13, bg: null })

  // Oracle
  const db = d.cylinder(inf.cx - 75, 670, 150, 64, ['«database»', 'Oracle 19c'])
  const s4 = d.socket(inf.cx, 630, 90)
  d.edge([inf.bottom, s4], { end: null })
  d.edge([[inf.cx, 637], [inf.cx, db.y]], { end: null })
  d.label(inf.cx - 22, 630, 'JDBC', { anchor: 'end', size: 13, bg: null })
  return d
}
