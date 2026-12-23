import records from '../../examples/deadlock/records.json'
import { lanes, type Turn } from './timeline'

export const deadlockData = records
export type MoveWay = 'given' | 'sorted'
export type CountWay = 'after' | 'first'

export const pickMove = (way: MoveWay) => records.moves.find((m) => m.way === way)!
export const pickCount = (way: CountWay) => records.counts.find((m) => m.way === way)!

const rowsOf = (sql: string) => (/IN \(/.test(sql) ? [7, 8] : [Number(/id = (\d+)/.exec(sql)?.[1])])
const other = (who: string) => (who === 'A' ? 'B' : 'A')

const describeMove = (t: Turn) => {
  const rows = rowsOf(t.sql)
    .map((n) => 'イベント' + n)
    .join('と')
  if (t.sql === 'BEGIN') return 'トランザクションを開始しました。'
  if (t.sql === 'COMMIT') return 'コミットし、ロックを解放しました。'
  if (t.sql === 'ROLLBACK') return 'Railsが ROLLBACK を発行し、処理を終了しました。'
  if (t.state === 'refused') return 'MySQLがデッドロックを検出し、Bをロールバックしました。'
  if (t.sql.includes('FOR UPDATE'))
    return t.state === 'waiting'
      ? `イベント${rowsOf(t.sql)[0]}は${other(t.who)}がロックしているので、解放されるまで待ちます。`
      : `${rows}の行をロックしました。`
  if (t.sql.startsWith('SELECT')) return '変更先の予約の件数を数えました。'
  return '予約先を変更しました。'
}
export const moveBeats = (way: MoveWay) => lanes(pickMove(way).beats, describeMove)

const describeCount = (way: CountWay) => (t: Turn) => {
  if (t.sql === 'BEGIN') return 'トランザクションを開始しました。'
  if (t.sql === 'COMMIT') return 'コミットし、ロックを解放しました。'
  if (t.sql === 'ROLLBACK') return 'Railsが ROLLBACK を発行し、処理を終了しました。追加した予約も残りません。'
  if (t.state === 'refused') return 'MySQLがデッドロックを検出し、Bをロールバックしました。'
  if (t.sql.startsWith('INSERT'))
    return way === 'first'
      ? '予約を追加しました。すでに排他ロックを取得しているので、共有ロックは増えません。'
      : '予約を追加しました。イベント7の行の共有ロックも取得しています。'
  if (t.state === 'waiting') return `イベント7の行は${other(t.who)}がロックしているので、解放されるまで待ちます。`
  return t.sql.startsWith('UPDATE') ? 'イベント7の予約の件数を1増やしました。' : 'イベント7の行をロックしました。'
}
export const countBeats = (way: CountWay) => lanes(pickCount(way).beats, describeCount(way))

/** 実行済みのSQLから、コネクションごとに、保持しているロックと待っている行を求める。 */
export function lockTable(turns: Turn[], at: number) {
  const held: Record<string, Map<number, string>> = { A: new Map(), B: new Map() }
  const waits: Record<string, string> = { A: '', B: '' }
  for (const t of turns.slice(0, at)) {
    const exclusive = t.sql.includes('FOR UPDATE') || t.sql.startsWith('UPDATE events')
    const shared = t.sql.startsWith('INSERT')
    // 複数の行をロックするSQLも、IDの小さい順に1行ずつロックするので、待つのは最初の行だけ。
    if (t.state === 'waiting') waits[t.who] = 'イベント' + rowsOf(t.sql)[0]
    else if (t.sql === 'COMMIT' || t.sql === 'ROLLBACK' || t.state === 'refused') {
      held[t.who].clear()
      waits[t.who] = ''
    } else {
      if (exclusive || shared) waits[t.who] = ''
      if (exclusive) for (const n of rowsOf(t.sql)) held[t.who].set(n, '排他')
      else if (shared && !held[t.who].has(7)) held[t.who].set(7, '共有')
    }
  }
  return ['A', 'B'].map((who) => [
    who,
    [...held[who]].map(([n, kind]) => `イベント${n}（${kind}）`).join('、') || 'なし',
    waits[who] || 'なし',
  ])
}

export const retryPlaces = [
  { value: 'inside', label: 'トランザクションの中' },
  { value: 'outside', label: 'トランザクションの外' },
  { value: 'mail', label: 'メールの送信も含める' },
  { value: 'limit', label: '3回とも失敗する' },
] as const
export type RetryPlace = (typeof retryPlaces)[number]['value']
export const pickRetry = (place: RetryPlace) => records.retries.find((r) => r.place === place)!
export const retrySteps: Record<string, string> = {
  cancel: '予約番号2をキャンセルする',
  book: '新しい予約を追加する',
  deadlock: 'デッドロックでロールバックされる',
  count: '写真教室の件数を更新する',
  mail: '通知メールを送信する',
}

const status = records.status.join('\n')
const { row, processes } = records.waits
export const waitCommands = [
  {
    cmd: 'SELECT * FROM sys.innodb_lock_waits\\G',
    output: Object.entries(row)
      .map(([k, v]) => k.padStart(17) + ': ' + (v ?? 'NULL'))
      .join('\n'),
    note: 'waiting_pid はロック待ちのコネクション、blocking_pid はロックを保持しているコネクションのIDです。blocking_query が NULL なので、ロックを保持しているコネクションは今SQLを実行していません。',
  },
  {
    cmd: 'SHOW PROCESSLIST;',
    output: ['Id   Command  Info', ...processes.map((p) => `${String(p.id).padEnd(5)}${p.command.padEnd(9)}${p.info ?? 'NULL'}`)].join(
      '\n',
    ),
    note: 'コネクション41の Command は Sleep です。ロックを保持したまま、アプリケーションから次のSQLが届くのを待っています。',
  },
  {
    cmd: 'SHOW ENGINE INNODB STATUS\\G',
    output: 'LATEST DETECTED DEADLOCK\n' + status,
    note: '最後に検出されたデッドロックの記録です。(1) と (2) のそれぞれについて、保持しているロックと待っているロックを見比べます。(1) はイベントの行をロックした後に予約の行を、(2) は予約の行をロックした後にイベントの行を更新しようとしていました。lock_mode の X は排他ロックを表します。最後の行から、(2) がロールバックされたことが分かります。',
  },
]
