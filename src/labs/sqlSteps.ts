import type { Database, SqlJsStatic } from 'sql.js'

export interface Table {
  columns: string[]
  values: string[][]
}
export interface StepResult {
  error?: string
  tables: Table[]
  /** 最後のINSERT、UPDATE、DELETEで変わった行の数 */
  changed?: number
}

export const readTables = (db: Database, code: string): Table[] =>
  db.exec(code).map((t) => ({
    columns: t.columns,
    values: t.values.slice(0, 50).map((row) => row.map((v) => String(v ?? 'NULL').slice(0, 200))),
  }))

/** 新しいデータベースにテーブルを用意し、SQLを順番に実行する。エラーになったSQLがあっても次に進む。 */
export function runSteps(SQL: SqlJsStatic, setup: string, steps: string[]): StepResult[] {
  const db = new SQL.Database()
  try {
    db.run(setup)
    return steps.map((code) => {
      try {
        if (!code.trim()) throw Error('実行するSQLを入力してください。')
        return { tables: readTables(db, code), changed: db.getRowsModified() }
      } catch (error) {
        return { tables: [], error: error instanceof Error ? error.message : String(error) }
      }
    })
  } finally {
    db.close()
  }
}
