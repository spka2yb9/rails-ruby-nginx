/** テーブルの行。先頭のカラムは id。 */
export type Row = (string | null)[]
export type Tables = Record<string, Row[]>
export type Columns = Record<string, string[]>

export interface ChangedRow {
  id: string
  state: 'same' | 'added' | 'removed' | 'changed'
  cells: { value: string | null; was?: string | null }[]
}
/** id で行を対応させ、追加、削除、変更のどれかを調べる。 */
export function compareRows(before: Row[], after: Row[]): ChangedRow[] {
  const old = new Map(before.map((r) => [r[0]!, r]))
  const now = new Map(after.map((r) => [r[0]!, r]))
  return [...new Set([...old.keys(), ...now.keys()])]
    .sort((a, b) => Number(a) - Number(b))
    .map((id) => {
      const [was, is] = [old.get(id), now.get(id)]
      const cells = (is ?? was)!.map((value, i) => (was && is && was[i] !== value ? { value, was: was[i] } : { value }))
      const state = !was ? 'added' : !is ? 'removed' : cells.some((c) => 'was' in c) ? 'changed' : 'same'
      return { id, state, cells }
    })
}

/** RowLog が記録したSQL。rows は、行が変わったときだけある。 */
export interface SqlStep {
  sql: string
  error?: string
  rows?: Tables
}
/** at 件のSQLを実行した後の行 */
export const rowsAt = (start: Tables, steps: SqlStep[], at: number) =>
  steps.slice(0, at).findLast((s) => s.rows)?.rows ?? start

/** 1つのテーブルだけを使うSQLから、カラムの前に繰り返されるテーブル名を省く。 */
export const brief = (sql: string) =>
  /\bJOIN\b/.test(sql) ? sql : sql.replace(/\b[a-z_]+s\.(?=[a-z_*])/g, '').replace(/^(DELETE .*?) ORDER BY .*$/, '$1')
