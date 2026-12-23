/** 2つのコネクションが発行したSQL。発行した順に並べて表示するために使う。 */
export interface Sent {
  who: string
  sql: string
  start: number
  finish: number
  error?: string | null
}
export interface Moment {
  who: string
  sql: string
  state: 'done' | 'waiting' | 'refused'
}

/** BEGINは最初のSQLの直前に発行される。ロックを待ったSQLは、待ち始めと実行後の2件に分ける。 */
export const timeline = (log: Sent[]): Moment[] =>
  log
    .flatMap((e) => {
      const outer = log.find((o) => o !== e && o.who === e.who && o.start < e.start && o.finish > e.finish)
      const blocker = log.find(
        (o) => o.who !== e.who && o.sql === 'COMMIT' && o.start > e.start && o.start < e.finish,
      )
      const end = { who: e.who, sql: e.sql, state: e.error ? ('refused' as const) : ('done' as const) }
      if (blocker)
        return [
          { at: e.start, moment: { ...end, state: 'waiting' as const } },
          { at: blocker.start + 0.5, moment: end },
        ]
      return [{ at: outer ? outer.start - 0.5 : e.start, moment: end }]
    })
    .sort((a, b) => a.at - b.at)
    .map((m) => m.moment)

/** カラム名の前に付くテーブル名と、作成日時・更新日時のカラムを省く。 */
export const tidy = (sql: string) =>
  sql
    .replace(/\b(?:reservations|events|accounts|booking_changes)\.(?=\w)/g, '')
    .replace(', created_at, updated_at', '')
    .replace(/, '2027-08-01 09:00:00', '2027-08-01 09:00:00'/, '')

/** examples/turns.rb が記録した、2つのコネクションの実行順。 */
export interface Turn {
  who: string
  sql: string
  state: string
  error?: string
}
/** 記録した実行順を、図の左右の列に表示する形に変換する。 */
export const lanes = (turns: Turn[], describe: (turn: Turn, index: number) => string) =>
  turns.map((t, i) => ({
    lane: t.who === 'A' ? 0 : 1,
    code: tidy(t.sql),
    text: describe(t, i),
    state: t.state === 'resumed' ? ('done' as const) : (t.state as 'done' | 'waiting' | 'refused'),
  }))
