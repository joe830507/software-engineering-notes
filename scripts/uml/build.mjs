// 產生 public/uml/*.svg。用法：npm run uml
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { activityEdit, activitySave } from './activity.mjs'
import { sequenceCreate, sequenceUpdate } from './sequence.mjs'
import { stateTemplate, useCase } from './behavior.mjs'
import { classBackend, classFrontend, componentDiagram } from './structure.mjs'
import { erdTemplate } from './erd.mjs'

const out = join(dirname(fileURLToPath(import.meta.url)), '../../public/uml')
mkdirSync(out, { recursive: true })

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
}

for (const [name, make] of Object.entries(diagrams)) {
  writeFileSync(join(out, `${name}.svg`), make().toString())
  console.log(`public/uml/${name}.svg`)
}
