import type { ComponentType } from 'react'
import OracleTableGenerator from './oracle-table/OracleTableGenerator'

// 互動工具頁：key 為「<group>/<slug>」，對應 navigation.ts 的項目。新增工具時在這裡註冊即可
const tools: Record<string, ComponentType> = {
  'tools/sql-generator/oracle-table': OracleTableGenerator,
}

export function getTool(group: string, slug: string): ComponentType | undefined {
  return tools[`${group}/${slug}`]
}
