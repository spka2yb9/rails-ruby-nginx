import records from '../../../examples/columns/records.json'
import stuckData from '../../../examples/stuck_ddl/records.json'
import type { Beat, Command } from '../../components/Lab'

export const columnsData = records
/** 上限を付けないマイグレーションが待ち続けた状態と、止める方法ごとの結果 */
export const stuck = Object.fromEntries(stuckData.tries.map((t) => [t.way, t]))
const count = (n: number) => n.toLocaleString('ja-JP')

/* 変更前の確認 */
const consoleNotes: Record<string, string> = {
  table: 'SHOW CREATE TABLE はテーブルの定義を表示します。末尾の \\G は結果を縦に並べる指定です。note は NULL を許可する文字列のカラムで、loan_item はまだありません。',
  note: '「双眼鏡」を含む値は3種類ありますが、「双眼鏡は不要です」は借りない人の回答です。「車いすを使います」に当たる選択肢はありません。',
  long: 'innodb_trx はまだ終わっていないトランザクションの一覧です。IDが41のコネクションにトランザクションが残っています。query が NULL なので、今はSQLを実行していません。',
  wait: '左はテーブルの定義を変更するとき、右は行を更新するときのロック待ちのタイムアウトです。単位は秒で、31536000秒は1年です。',
}
export const checks: Command[] = records.console.map((c) => ({ cmd: c.cmd, output: c.output, note: consoleNotes[c.key] }))

/* バージョンとカラムの組み合わせ */
export const versions = [
  { value: 'v3', label: 'v3' },
  { value: 'v4', label: 'v4' },
  { value: 'v5', label: 'v5' },
  { value: 'v6', label: 'v6' },
  { value: 'v6plain', label: 'v6（設定なし）' },
] as const
export type Version = (typeof versions)[number]['value']
export const tables = [
  { value: 'note', label: 'note だけ' },
  { value: 'both', label: '両方' },
  { value: 'item', label: 'loan_item だけ' },
  { value: 'must', label: '両方（NOT NULL）' },
] as const
export type TableShape = (typeof tables)[number]['value']
interface Tried {
  ok: boolean
  sql?: string | null
  error?: string
}
export interface Cell {
  running: { borrow: Tried; none: Tried; read: Tried }
  restarted: Tried
}
export const pickCell = (version: string, state: string) =>
  records.cells.find((c) => c.version === version && c.state === state) as unknown as Cell
export const works = (version: string, state: string) => Object.values(pickCell(version, state).running).every((t) => t.ok)
export const outcome = (t: Tried) => (t.ok ? '成功' : t.error!.replace(/^\w+::/, ''))
export function cellRows(version: Version, state: TableShape) {
  const { running, restarted } = pickCell(version, state)
  return [
    ['双眼鏡を借りる申し込み', outcome(running.borrow)],
    ['借りない申し込み', outcome(running.none)],
    ['名簿の表示', outcome(running.read)],
    ['再起動した後の申し込み', outcome(restarted)],
  ]
}
export function cellResult(version: Version, state: TableShape) {
  const name = versions.find((v) => v.value === version)!.label
  if (works(version, state)) return `${name}は、このテーブルで申し込みも名簿の表示もできます。`
  const { running, restarted } = pickCell(version, state)
  const bad = [
    ...(running.none.ok ? [] : [running.borrow.ok ? '借りない申し込み' : '申し込み']),
    ...(running.read.ok ? [] : ['名簿の表示']),
  ].join('と')
  // v4以降にとって「note だけ」は、変更前のテーブル。
  if (state === 'note') return `${name}は、変更前のテーブルでは${bad}が失敗します。`
  return `${name}が動いている間にカラムをこのように変更すると、${bad}が失敗します。${restarted.ok && !running.borrow.ok ? '再起動すると成功します。' : ''}`
}
/** あるバージョンが保存した予約を、別のバージョンの名簿に表示したときの文字。 */
export const shown = (writer: string, reader: string) =>
  (records.reads.find((r) => r.writer === writer)!.shown as Record<string, string | null>)[reader] ?? '（空欄）'

/* デプロイを分ける順番 */
export const plans = [
  { value: 'steps', label: '6段階に分ける' },
  { value: 'skip', label: 'バックフィルを飛ばす' },
  { value: 'once', label: '1回で置き換える' },
] as const
export type Plan = (typeof plans)[number]['value']
export interface Phase {
  name: string
  text: string
  table: TableShape
  running: ('v3' | 'v4' | 'v5' | 'v6')[]
  filled?: boolean
}
const stepsPlan: Phase[] = [
  { name: '前', text: 'v3だけが動いています。', table: 'note', running: ['v3'] },
  { name: '1', text: 'NULL を許可する loan_item カラムを追加します。', table: 'both', running: ['v3'] },
  { name: '2', text: '両方のカラムに書き込むv4をデプロイします。再起動の間は、v3とv4が同時に動きます。', table: 'both', running: ['v3', 'v4'] },
  { name: '3', text: 'v3が保存した予約の loan_item を、note からバックフィルします。', table: 'both', running: ['v4'], filled: true },
  { name: '4', text: 'loan_item を読み込むv5をデプロイします。', table: 'both', running: ['v4', 'v5'], filled: true },
  { name: '5', text: 'note を使わないv6をデプロイします。', table: 'both', running: ['v5', 'v6'], filled: true },
  { name: '6', text: 'テーブルから note を削除します。', table: 'item', running: ['v6'], filled: true },
]
export const phases: Record<Plan, Phase[]> = {
  steps: stepsPlan,
  skip: stepsPlan.filter((p) => p.name !== '3').map((p) => ({ ...p, filled: false })),
  once: [
    { name: '前', text: 'v3だけが動いています。', table: 'note', running: ['v3'] },
    { name: '1', text: 'デプロイの途中で note を loan_item に置き換えます。Pumaはまだv3です。', table: 'item', running: ['v3'] },
    { name: '2', text: 'Pumaを再起動します。先に再起動したサーバーだけがv6で動きます。', table: 'item', running: ['v3', 'v6'] },
    { name: '3', text: 'すべてのサーバーがv6になりました。', table: 'item', running: ['v6'] },
  ],
}
/** デプロイ前にv3が受け付けた予約を、そのバージョンの名簿に表示したときの文字。バックフィルした行は両方のカラムに値がある。 */
export function oldBooking(phase: Phase, reader: string) {
  if (!pickCell(reader, phase.table).running.read.ok) return 'エラー'
  if (phase.table === 'item' && !phase.filled) return '（空欄）'
  return shown(phase.filled && ['v5', 'v6'].includes(reader) ? 'v6' : 'v3', reader)
}
export function phaseRows(phase: Phase) {
  const newest = phase.running.at(-1)!
  return phase.running.map((v) => {
    const { running } = pickCell(v, phase.table)
    const all = [running.borrow, running.none]
    const fresh = !pickCell(newest, phase.table).running.borrow.ok || !running.read.ok ? 'エラー' : shown(newest, v)
    return [v, all.every((t) => t.ok) ? '受け付ける' : 'エラー', oldBooking(phase, v), fresh]
  })
}
export function phaseResult(phase: Phase) {
  const cells = phaseRows(phase).flatMap((r) => r.slice(1))
  if (cells.includes('エラー')) return { ok: false, text: `${phase.text}動いているバージョンとテーブルが合わず、エラーになります。` }
  if (cells.includes('（空欄）')) return { ok: false, text: `${phase.text}エラーは出ませんが、以前からある予約の双眼鏡が名簿から抜けます。` }
  return { ok: true, text: phase.text }
}

/* バックフィル */
export const ways = [
  { value: 'once', label: '1回でまとめて更新' },
  { value: 'batches', label: '1,000件ずつ更新' },
  { value: 'read', label: '読み込んでから更新' },
] as const
export type Way = (typeof ways)[number]['value']
type WayRecord = {
  changed?: number
  locked?: number
  waited?: boolean
  quick?: boolean
  steps?: number[]
  stopped?: number[]
  left?: number
  others?: Record<string, number>
  after?: { note: string | null; loan_item: string | null }
  by_sql?: { note: string | null; loan_item: string | null }
}
export const pickWay = (way: Way) => records.backfill.ways.find((w) => w.way === way) as unknown as WayRecord
export function wayBeats(way: Way): Beat[] {
  const w = pickWay(way)
  const rename = "UPDATE … SET name = '森 光' WHERE id = 15000"
  if (way === 'once')
    return [
      { lane: 0, code: "UPDATE … WHERE note IN ('双眼鏡', …)", text: `${count(w.changed!)}件を更新しました。まだコミットしていません。` },
      { lane: 1, code: rename, state: 'waiting', text: '森さんが名前の漢字の修正を送信しました。行ロックが解放されるのを待ちます。' },
      { lane: 0, code: 'COMMIT', text: 'コミットし、ロックを解放しました。' },
      { lane: 1, text: '待っていた更新が終わりました。' },
    ]
  if (way === 'batches') {
    const stopped = w.stopped!.length
    return [
      { lane: 0, code: 'UPDATE … AND id IN (…)', text: `1回目。${count(w.steps![0])}件を更新し、すぐにコミットしました。` },
      { lane: 1, code: rename, text: '森さんが名前の漢字を修正しました。待たずに終わりました。' },
      { lane: 0, code: 'UPDATE … AND id IN (…)', text: `${stopped}回目。合わせて${count(w.stopped!.at(-1)!)}件です。` },
      { lane: 0, state: 'refused', text: 'ここで処理を中断しました。' },
      {
        lane: 0,
        code: 'UPDATE … AND id IN (…)',
        text: `同じ処理をもう一度実行しました。残りの${count(w.changed ?? w.steps!.at(-1)! - w.stopped!.at(-1)!)}件だけが対象です。`,
      },
      { lane: 0, text: `合わせて${count(w.steps!.at(-1)!)}件になり、終わりました。` },
    ]
  }
  return [
    { lane: 0, code: 'SELECT … WHERE id IN (…)', text: '青木さんの note は「双眼鏡」です。' },
    { lane: 1, code: 'UPDATE … SET note = NULL, loan_item = NULL', text: '青木さんが双眼鏡の貸し出しを取り消しました。' },
    { lane: 0, state: 'refused', code: "UPDATE … SET loan_item = 'binoculars' WHERE id = …", text: '先に読み込んだ note で判定し、値を更新しました。' },
  ]
}
export function wayRows(way: Way, at: number): string[][] {
  const w = pickWay(way)
  if (way === 'read') {
    const state = [
      ['双眼鏡', '（空欄）'],
      ['双眼鏡', '（空欄）'],
      ['（空欄）', '（空欄）'],
      [w.after!.note ?? '（空欄）', w.after!.loan_item ?? '（空欄）'],
    ]
    return [state[at]]
  }
  const done = way === 'once' ? [0, 0, 0, w.changed!, w.changed!] : [0, w.steps![0], w.steps![0], w.stopped!.at(-1)!, w.stopped!.at(-1)!, w.stopped!.at(-1)!, w.steps!.at(-1)!]
  return [[`${count(done[at])}件`, `約${count(w.locked!)}行`, w.waited || w.quick === false ? 'コミットまで待つ' : '待たない']]
}

/* ロックと中止 */
export const lockWays = [
  { value: 'free', label: '集計なし' },
  { value: 'wait', label: '集計の実行中' },
  { value: 'limit', label: '5秒でタイムアウト' },
] as const
export type LockWay = (typeof lockWays)[number]['value']
export const pickLock = (way: LockWay) => records.locks.find((l) => l.way === way)!
export function lockBeats(way: LockWay): Beat[] {
  const { queued, error, statements } = pickLock(way)
  const alter = 'ALTER TABLE reservations ADD COLUMN …'
  const read = 'SELECT COUNT(*) FROM reservations …'
  const write = 'INSERT INTO reservations …'
  if (way === 'free')
    return [
      { lane: 1, code: alter, text: 'カラムを追加しました。ロック待ちはありません。' },
      { lane: 2, code: read, text: '募集ページの人数を数えました。' },
      { lane: 2, code: write, text: '森さんの申し込みを受け付けました。' },
    ]
  const [first, second, third] = queued
  const report: Beat = { lane: 0, code: 'BEGIN; SELECT COUNT(*) FROM reservations', text: '人数を数えました。コミットせずに集計を続けています。' }
  const line: Beat[] = [
    { lane: 1, state: 'waiting', code: alter, text: first },
    { lane: 2, state: 'waiting', code: read, text: second },
    { lane: 2, state: 'waiting', code: write, text: third },
  ]
  if (way === 'wait')
    return [
      report,
      ...line,
      { lane: 0, code: 'COMMIT', text: '集計が終わりました。' },
      { lane: 1, text: 'カラムを追加しました。' },
      { lane: 2, text: '待っていた2つのリクエストが処理されました。' },
    ]
  return [
    report,
    { lane: 1, code: statements[0], text: 'ロック待ちのタイムアウトを5秒にしました。' },
    ...line,
    { lane: 1, state: 'refused', text: error!.replace('ActiveRecord::', '').split('　')[0] + '。5秒でタイムアウトし、テーブルの変更を中止しました。' },
    { lane: 2, text: '集計は続いていますが、待っていた2つのリクエストは処理されました。' },
  ]
}

/** 変更の種類ごとに、読み書きへの影響が最も小さいアルゴリズムを選ぶ。 */
const changeNames: Record<string, string> = {
  add: 'カラムを追加する（NULLを許可）',
  drop: 'カラムを削除する',
  index: 'インデックスを追加する',
  null: 'NOT NULLをNULLに変更する',
  must: 'NULLをNOT NULLに変更する',
  longer: 'VARCHAR(255)をVARCHAR(500)に変更する',
  type: 'VARCHARをTEXTに変更する',
  check: 'CHECK制約を追加する',
  foreign: '外部キーを追加する',
}
export function ddlRows() {
  return records.ddl.map((d) => {
    const best = d.tries.find((t) => t.ok)!
    return [changeNames[d.key], best.how.replaceAll('ALGORITHM=', '').replace(', ', '、'), best.how.includes('SHARED') ? '終わるまで待たせる' : '受け付ける']
  })
}
export const ddlError = (key: string, how: string) =>
  records.ddl.find((d) => d.key === key)!.tries.find((t) => t.how === how)!.error!.split('　')[1]
