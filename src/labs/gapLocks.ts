import records from '../../examples/gap_locks/records.json'
import { lanes, type Turn } from './timeline'

export const gapData = records
export const gapWays = [
  { value: 'missing', label: '自分の予約をロックして探す' },
  { value: 'event', label: 'イベントの行をロックする' },
  { value: 'insert', label: 'ロックせずに追加する' },
] as const
export type GapWay = (typeof gapWays)[number]['value']
export const pickGap = (way: GapWay) => records.ways.find((w) => w.way === way)!

const accountOf = (who: string) => (who === 'A' ? 2 : 3)
const describe = (t: Turn) => {
  if (t.sql === 'BEGIN') return 'トランザクションを開始しました。'
  if (t.sql === 'COMMIT') return 'コミットし、ロックを解放しました。'
  if (t.sql === 'ROLLBACK') return 'Railsが ROLLBACK を発行し、処理を終了しました。'
  if (t.state === 'refused') return 'MySQLがデッドロックを検出し、Bをロールバックしました。'
  if (t.sql.startsWith('INSERT'))
    return t.state === 'waiting' ? '予約を追加する場所をBもロックしているので、解放されるまで待ちます。' : '予約を追加しました。'
  if (t.sql.includes('FROM events'))
    return t.state === 'waiting' ? 'イベント8の行はAがロックしているので、解放されるまで待ちます。' : 'イベント8の行をロックしました。'
  const none = `会員${accountOf(t.who)}の予約を検索し、0件でした。`
  return t.sql.includes('FOR UPDATE') ? none + '予約が入る場所をロックしました。' : none
}
export const gapBeats = (way: GapWay) => lanes(pickGap(way).beats, describe)

export interface Entry {
  event: number
  account?: number
  /** その場所の状態 */
  note: string
  kind: 'row' | 'gap' | 'new'
}
/** 実行済みのSQLから、インデックスに並ぶ行と、ロックされた間を求める。 */
export function indexAt(way: GapWay, at: number): Entry[] {
  const holders = new Set<string>()
  const added = new Map<string, boolean>()
  let waiting = ''
  for (const t of pickGap(way).beats.slice(0, at)) {
    if (t.state === 'waiting') waiting = t.sql.startsWith('INSERT') ? t.who : ''
    else if (t.sql === 'ROLLBACK' || t.state === 'refused') {
      holders.delete(t.who)
      added.delete(t.who)
    } else if (t.sql === 'COMMIT') {
      holders.delete(t.who)
      added.set(t.who, true)
    } else if (t.sql.startsWith('INSERT')) {
      added.set(t.who, false)
      if (waiting === t.who) waiting = ''
    } else if (t.sql.includes('FROM reservations') && t.sql.includes('FOR UPDATE')) holders.add(t.who)
  }
  const rows: Entry[] = records.index.map(([event, account]) => ({ event, account, note: '予約がある', kind: 'row' }))
  for (const [who, done] of added)
    rows.push({ event: 8, account: accountOf(who), note: `${who}が追加した${done ? '' : '（コミット前）'}`, kind: 'new' })
  if (holders.size)
    rows.push({
      event: 8,
      note: [...holders].sort().join('と') + 'がロックしている' + (waiting ? `。${waiting}は追加を待っている` : ''),
      kind: 'gap',
    })
  return rows.sort((a, b) => a.event - b.event || (a.account ?? 0) - (b.account ?? 0))
}

const places: Record<string, string> = {
  '7,2': 'イベント7、会員1と会員3の間',
  '7,5': 'イベント7、会員3の後ろ',
  '8,3': 'イベント7とイベント9の間',
  '9,1': 'イベント9、会員2の前',
  '9,3': 'イベント9、会員2の後ろ',
}
/** Aが0件の検索でロックした後に、別のコネクションで予約を追加した結果。 */
export const tryRows = records.tries.map((t) => [
  `イベント${t.event_id}、会員${t.account_id}`,
  places[`${t.event_id},${t.account_id}`],
  t.waited ? '待った' : '追加できた',
])

/** ユニークインデックスに取得されたロック。表示は performance_schema.data_locks の LOCK_MODE。 */
export const modesOf = (kind: keyof typeof records.locks) =>
  records.locks[kind].rows.filter(([index]) => index !== 'PRIMARY').map(([, mode]) => mode)
