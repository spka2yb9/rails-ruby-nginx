import keys from '../../../examples/primary_keys/records.json'
import replica from '../../../examples/read_replica/records.json'
import partitions from '../../../examples/partitions/records.json'
import swap from '../../../examples/table_swap/records.json'
import shards from '../../../examples/shards/records.json'
import type { Beat } from '../../components/Lab'
import { msText, num, secText } from './words'

type Said = [text: string, tone?: 'good' | 'bad']
export const mb = (bytes: number) => Math.round(bytes / 1024 / 1024)
/** 300,000 → 30万 */
export const man = (n: number) => n / 10000 + '万'
/** 記録した長いメッセージを、指定した語の前で改行する。 */
export const fold = (text: string, ...words: string[]) => words.reduce((t, word) => t.replace(' ' + word, '\n' + word), text)

/* 主キーの種類を変えて、同じ30万件を追加する */
export const keyKinds = [
  { value: 'number', label: '連番' },
  { value: 'public', label: '連番と公開用のUUID' },
  { value: 'v4_text', label: 'UUID v4（文字列）' },
  { value: 'v4', label: 'UUID v4（バイナリ）' },
  { value: 'v7', label: 'UUID v7（バイナリ）' },
] as const
export type KeyKind = (typeof keyKinds)[number]['value']
export const keyData = keys as unknown as {
  total: number
  small: number
  pool: number
  kinds: Record<KeyKind, { ms: number; data: number; indexes: number; pages: Record<string, number>; splits: number; reads: number }>
  fill: Record<KeyKind, number[]>
  examples: Record<'v4' | 'v7', string[]>
  int_limit: string
}
export const keyColumns: Record<KeyKind, string> = {
  number: 'id BIGINT AUTO_INCREMENT PRIMARY KEY',
  public: 'id BIGINT AUTO_INCREMENT PRIMARY KEY, public_id VARCHAR(36) UNIQUE',
  v4_text: 'id VARCHAR(36) PRIMARY KEY',
  v4: 'id BINARY(16) PRIMARY KEY',
  v7: 'id BINARY(16) PRIMARY KEY',
}
export const sizeOf = (kind: KeyKind) => mb(keyData.kinds[kind].data) + mb(keyData.kinds[kind].indexes)
export const keyBars = () =>
  keyKinds.map(({ value, label }) => {
    const { data, indexes, ms, reads } = keyData.kinds[value]
    return {
      label,
      parts: [
        { name: '行のデータ', value: mb(data), tone: 0 as const },
        { name: 'ほかのインデックス', value: mb(indexes), tone: 2 as const },
      ],
      note: `追加${secText(ms)}、読み直し${num(reads)}ページ`,
    }
  })
export const average = (kind: KeyKind) => {
  const used = keyData.fill[kind]
  return Math.round(used.reduce((n, v) => n + v, 0) / used.length)
}
export function describeKey(kind: KeyKind): Said {
  const size = `${man(keyData.total)}件のテーブルとインデックスの合計は${sizeOf(kind)}MBです。`
  if (kind === 'number') return [size, 'good']
  const times = (sizeOf(kind) / sizeOf('number')).toFixed(1)
  return [`${size}連番の${times}倍になりました。`, kind === 'v4_text' ? 'bad' : undefined]
}

/* 申し込みの直後に、どのDBから読むか */
export const readings = [
  { value: 'replica', label: 'すべてレプリカ' },
  { value: 'selector', label: '書き込みの後の2秒はプライマリ' },
] as const
export const replicaStates = [
  { value: 'late', label: '遅れている' },
  { value: 'ready', label: '追いついている' },
] as const
export type Reading = (typeof readings)[number]['value']
export type ReplicaState = (typeof replicaStates)[number]['value']
interface Seen {
  database: 'db01' | 'db02'
  shown: boolean
}
interface Refused {
  status: number
  error: string
  message: string
}
interface Lag {
  ms: number
  arrived: number
  behind: number
}
export const replicaData = replica as unknown as {
  settings: Record<Reading, Record<ReplicaState, { created: string; status: Record<string, string>; own: Seen; roster: Seen; later: Seen; recovered: Seen }>>
  write_in_get: Refused
  write_after_post: Refused
  lag: { quiet: { median: number; max: number }; rows: number; once: Lag; batches: Lag }
  down: { get: Refused; post: { status: number; database: string }; own: { status: number; database: string } }
}
export const databases = ['db01（プライマリ）', 'db02（レプリカ）']
const reads: [key: 'own' | 'roster' | 'later', who: string, path: string][] = [
  ['own', '伊藤さんが、すぐに予約の一覧を開く', 'GET /reservations'],
  ['roster', '主催者が名簿を開く', 'GET /events/7/roster'],
  ['later', '2秒後に、伊藤さんがもう一度開く', 'GET /reservations'],
]
export function replicaBeats(way: Reading, state: ReplicaState): Beat[] {
  const seen = replicaData.settings[way][state]
  return [
    { lane: 0, code: 'POST /reservations', text: '伊藤さんの予約を保存' },
    state === 'ready'
      ? { lane: 1, text: '伊藤さんの予約が反映される' }
      : { lane: 1, text: '反映が遅れていて、まだ伊藤さんの予約がない', state: 'waiting' },
    ...reads.map(([key, who, code]): Beat => {
      const { database, shown } = seen[key]
      return { lane: database === 'db01' ? 0 : 1, code, text: `${who}　${shown ? '表示された' : '表示されない'}`, state: shown ? 'done' : 'refused' }
    }),
  ]
}
export function describeReplica(way: Reading, state: ReplicaState): Said {
  const seen = replicaData.settings[way][state]
  const missed = [
    [seen.own, '申し込んだ直後の伊藤さん'],
    [seen.roster, '主催者'],
    [seen.later, '2秒後の伊藤さん'],
  ].flatMap(([s, who]) => ((s as Seen).shown ? [] : [who as string]))
  return missed.length ? [`${missed.join('、')}には、保存した予約が表示されません。`, 'bad'] : ['伊藤さんにも主催者にも、保存した予約が表示されました。', 'good']
}

/* 半年分の検索の記録を削除する */
export const purgeWays = [
  { value: 'delete', label: '1回の DELETE' },
  { value: 'batches', label: '1,000行ずつ DELETE' },
  { value: 'drop', label: 'DROP PARTITION' },
] as const
export type PurgeWay = (typeof purgeWays)[number]['value']
interface Purge {
  before: number
  after: number
  ms: number
  wait: number
  sqls: string[]
  /** 1,000行ずつ削除した場合の、DELETE の回数 */
  times?: number
}
interface Plan {
  partitions: string | null
  type: string
  rows: number
}
export const purgeData = partitions as unknown as {
  months: number
  per_month: number
  total: number
  ways: Record<PurgeWay, Purge>
  key_error: string
  foreign_key_error: string
  unique_error: string
  no_partition: string
  created: string
  partitions: [name: string, limit: string, rows: number][]
  plans: Record<'month' | 'id' | 'words', Plan>
  composite: { primary_key: string[]; id: string; sqls: string[]; only_id: string }
  rotated: { added: string[]; dropped: string[] }
  schema: string
  summary: { rows: number; summed: number; raw_ms: number; summed_ms: number }
}
/** 記録したSQLを、句やカンマの後で改行する。 */
export function purgeSql(way: PurgeWay) {
  const { sqls, times } = purgeData.ways[way]
  const lines = sqls.map((sql) =>
    sql
      .replace(/ (?=(WHERE|ORDER BY|DROP) )/g, '\n')
      .replace(' AND ', '\n  AND ')
      .replace('PARTITION ', 'PARTITION\n  ')
      .replace(/((?:p\d+, ){3})/, '$1\n  ')
      .replace(/ +\n/g, '\n'),
  )
  return lines.join('\n\n') + (times ? `\n\n-- この2つを繰り返す。DELETE は${num(times)}回` : '')
}
export const purgeBars = () =>
  purgeWays.map(({ value, label }) => ({ label, parts: [{ name: '時間', value: purgeData.ways[value].ms, tone: 0 as const }] }))
/** 分け方によって元の大きさが違うので、削除する前を100%として比べる。 */
export const leftOf = (way: PurgeWay) => Math.round((100 * purgeData.ways[way].after) / purgeData.ways[way].before)
export const fileBars = () =>
  purgeWays.map(({ value, label }) => ({ label, parts: [{ name: '大きさ', value: leftOf(value), tone: 1 as const }] }))
export function describePurge(way: PurgeWay): Said {
  const { ms } = purgeData.ways[way]
  const took = `${man((purgeData.per_month * purgeData.months) / 2)}行を${ms < 1000 ? msText(ms) : secText(ms)}で削除しました。`
  return leftOf(way) === 100
    ? [`${took}ファイルの大きさは変わっていません。`]
    : [`${took}ファイルの大きさも、削除する前の${leftOf(way)}%になりました。`, 'good']
}

/* booking_changes の型を変更する間の申し込み */
export const swapWays = [
  { value: 'direct', label: 'ALTER TABLE' },
  { value: 'tool', label: 'pt-online-schema-change' },
] as const
export type SwapWay = (typeof swapWays)[number]['value']
type Log = { status: number; lines: [at: number, line: string][] }
interface Swap {
  from: number
  to: number
  bookings: [start: number, end: number, error?: string][]
  slow: number
  longest: number
  median: number
  failed: number
}
export const swapData = swap as unknown as {
  changes: number
  every_ms: number
  direct: Swap
  tool: Swap & { log: Log }
  dry_run: Log
  seen: { tables: string[]; triggers: [event: string, body: string][] }[]
  keys_before: string[][]
  keys_after: string[][]
  schema_before: string[]
  schema_after: string[]
  migration_error: string[]
  referenced: Log
  no_privilege: Log
  words: Swap & { log: Log; found: number; keys: string[][] }
}

/** 2つの方法を同じ目盛りで描くための、横軸の終わり（ミリ秒） */
export const swapEnd = Math.max(...swapWays.flatMap(({ value }) => swapData[value].bookings.map((b) => b[1])))
const didOf: [RegExp, string][] = [
  [/^Creating new table/, '同じ定義で空のテーブルを作る'],
  [/^Altering new table/, '空のテーブルで型を変える'],
  [/^Creating triggers/, '元のテーブルへの変更を、新しいテーブルにも書くトリガーを作る'],
  [/^Copying approximately/, '行を少しずつコピーする'],
  [/^Swapping tables/, '2つのテーブルの名前を入れ替える'],
  [/^Dropping old table/, '元のテーブルを削除する'],
  [/^Dropping triggers/, 'トリガーを削除する'],
]
export const swapSteps = () =>
  didOf.map(([pattern, did]) => {
    const [at, line] = swapData.tool.log.lines.find(([, l]) => pattern.test(l))!
    return [secText(at), line, did]
  })
export function describeSwap(way: SwapWay): Said {
  const { from, to, longest, slow, bookings } = swapData[way]
  const wait = longest < 1000 ? msText(longest) : secText(longest)
  return way === 'direct'
    ? [`変更に${secText(to - from)}かかり、${slow}件の申し込みが1秒以上待ちました。最長は${wait}です。`, 'bad']
    : [`変更に${secText(to - from)}かかりましたが、${bookings.length}件の申し込みの待ち時間は最長${wait}でした。`, 'good']
}

/* 1台のDBと、2台に分けたDBの結果を比べる */
type Divided<T> = Record<'single' | 'sharded', T>
export const shardData = shards as unknown as {
  ids: Divided<number[]>
  email: Divided<string>
  account: Divided<string>
  transfer: Divided<{ error: string; ticket: string; added: number }>
  count: { single: number; each: number[] }
}
export const shardTasks = [
  { value: 'ids', label: '予約番号を付ける' },
  { value: 'email', label: '会員登録' },
  { value: 'account', label: '別の団体に予約' },
  { value: 'transfer', label: '途中で失敗した変更' },
  { value: 'count', label: '全体の件数' },
] as const
export type ShardTask = (typeof shardTasks)[number]['value']
export const shardCode: Record<Exclude<ShardTask, 'transfer'>, string> = {
  ids: '# 天体観測会と写真教室に1件ずつ予約する\nevent.reservations\n     .create!(account: account).id',
  email: '# 伊藤さんは、天体観測会の団体のDBに登録済み\nAccount.create!(name: "伊藤", email: "ito@example.test")',
  account: '# 伊藤さんの会員IDで、写真教室に予約する\nreservation = photo_class.reservations\n                         .create!(account_id: ito_id)\nreservation.account.name',
  count: 'Reservation.count\n\n# 2台に分けた場合は、シャードごとに数える\nApplicationRecord.connected_to_all_shards(role: :writing) do\n  Reservation.count\nend',
}
const states: Record<string, string> = { confirmed: '予約済み', cancelled: 'キャンセル済み' }
export function shardRows(task: ShardTask): string[][] {
  const { ids, email, account, transfer, count } = shardData
  const signed = (result: string) => (result === '成功' ? '2人目の会員として登録できた' : 'メールアドレスの重複でエラー')
  const moved = ({ ticket, added }: { ticket: string; added: number }) =>
    `元の予約は${states[ticket]}、写真教室の予約は${added ? added + '件増えた' : '増えていない'}`
  const [one, two] = {
    ids: [ids.single.join(' と '), ids.sharded.join(' と ')],
    email: [signed(email.single), signed(email.sharded)],
    account: [`${account.single}さんの予約`, `${account.sharded}さんの予約`],
    transfer: [moved(transfer.single), moved(transfer.sharded)],
    count: [`${count.single}件`, `${count.each.join('件と')}件`],
  }[task]
  return [
    ['1台のDB', one],
    ['2台に分けたDB', two],
  ]
}
export function describeShard(task: ShardTask): Said {
  return {
    ids: ['2台に分けると、2つのイベントの予約番号が同じ番号になりました。', 'bad'],
    email: ['2台に分けると、同じメールアドレスの会員が2人できました。', 'bad'],
    account: ['2台に分けると、伊藤さんの予約が森さんの予約として保存されました。', 'bad'],
    transfer: ['2台に分けると、イベントの変更に失敗したのに、写真教室の予約だけが残りました。', 'bad'],
    count: ['2台に分けると、それぞれの件数を取得してから、アプリで合計します。'],
  }[task] as Said
}
