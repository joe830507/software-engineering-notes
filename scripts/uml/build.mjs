// 產生 public/uml/*.svg（深色，網頁用）與 public/uml/light/*.svg（白底，Word 用）。用法：npm run uml
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { activityEdit, activitySave } from './activity.mjs'
import { sequenceCreate, sequenceUpdate } from './sequence.mjs'
import { stateTemplate, useCase } from './behavior.mjs'
import { classBackend, classFrontend, componentDiagram } from './structure.mjs'
import { erdTemplate } from './erd.mjs'
import { DARK, LIGHT, useTheme } from './svg.mjs'
import * as spec from './spec.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '../../public/uml')

const diagrams = {
  'use-case': useCase,
  'state-template': stateTemplate,
  'sequence-create': sequenceCreate,
  'sequence-update': sequenceUpdate,
  'activity-edit': activityEdit,
  'activity-save': activitySave,
  'class-frontend': classFrontend,
  'class-backend': classBackend,
  component: componentDiagram,
  'db-erd': erdTemplate,
  'spec-flow': spec.specFlow,
  'prd-main-flow': spec.prdMainFlow,
  'prd-template-flow': spec.prdTemplateFlow,
  'sa-context': spec.saContext,
  'sa-process': spec.saProcess,
  'screen-layout': spec.screenLayout,
  'sdd-deploy': spec.sddDeploy,
  'sdd-frontend-tree': spec.sddFrontendTree,
  'sdd-package-tree': spec.sddPackageTree,
}

for (const [theme, dir] of [[DARK, root], [LIGHT, join(root, 'light')]]) {
  useTheme(theme)
  mkdirSync(dir, { recursive: true })
  for (const [name, make] of Object.entries(diagrams)) writeFileSync(join(dir, `${name}.svg`), make().toString())
}
console.log(`${Object.keys(diagrams).length} diagrams × 2 themes → public/uml/, public/uml/light/`)
