import record from '../../../examples/restore_point/records.json'
import type { BarRow, Beat } from '../../components/Lab'
import { booking, minuteOf, spanOf, timeOf } from './timeline'

export { record }
const pick = <T extends string>(values: readonly (readonly [T, string])[]) => values.map(([value, label]) => ({ value, label }))
export const wrongSql = record.wrong[1]
/** 誤ったSQLを実行した結果のうち、読む行だけを取り出す。長いエラーは途中を省く。 */
export const wrongResult = record.wrong
  .filter((line) => /^(Query|Rows|ERROR)/.test(line))
  .join('\n')
  .replace(/check the manual .+ to use /, '…\n  ')

/* RPOとRTO。作業時間は架空の値で、この日の復元の記録（timeline.ts）に合わせた。 */
const backupAt = '3:00'
/** 準備、ダンプの読み込み、バイナリログの適用、レプリカへの切り替えにかかる時間と、バイナリログを別の場所に保存する間隔（分） */
export const minutes = { prepare: spanOf(timeOf('decide'), timeOf('restore')), load: 18, apply: 10, change: 5, ship: 5 }
export type Loss = 'sql' | 'disk'
export const losses = pick<Loss>([
  ['sql', '誤ったSQLを実行した'],
  ['disk', 'db01のディスクが故障した'],
])
export type Limit = 'short' | 'long'
export const rpos = pick<Limit>([
  ['short', '5分'],
  ['long', '1日'],
])
export const rtos = pick<Limit>([
  ['short', '10分'],
  ['long', '2時間'],
])
const limits = { rpo: { short: 5, long: 24 * 60 }, rto: { short: 10, long: 120 } }
const hours = (n: number) => (n < 60 ? `${n}分` : `${Math.floor(n / 60)}時間${n % 60 ? (n % 60) + '分' : ''}`)
export function backups(loss: Loss) {
  const since = spanOf(backupAt, timeOf('wrong'))
  const { prepare, load, apply, change, ship } = minutes
  const disk = loss === 'disk'
  return [
    { name: 'ダンプだけ', lost: since, lostText: `午前3時以降の変更（${hours(since)}）`, time: prepare + load },
    {
      name: 'ダンプとバイナリログ',
      lost: disk ? ship : 0,
      lostText: disk ? `まだ別の場所に保存していない変更（最大${ship}分）` : 'なし',
      time: prepare + load + apply,
    },
    disk
      ? { name: 'レプリカ', lost: 0, lostText: 'まだ届いていない変更（数秒）', time: change }
      : { name: 'レプリカ', lost: Infinity, lostText: 'レプリカの予約もキャンセル済みになる', time: Infinity },
  ]
}
export function goalResult(loss: Loss, rpo: Limit, rto: Limit) {
  const rows = backups(loss).map((b) => ({ ...b, ok: b.lost <= limits.rpo[rpo] && b.time <= limits.rto[rto] }))
  const good = rows.filter((r) => r.ok).map((r) => `「${r.name}」`)
  return {
    ok: good.length > 0,
    rows: rows.map((r) => [r.name, r.lostText, Number.isFinite(r.time) ? hours(r.time) : '戻せない', r.ok ? '満たす' : '満たさない']),
    text: good.length ? `目標を満たすのは${good.join('と')}です。` : 'どの方法でも目標を満たせません。別の方法を加えるか、目標を見直します。',
  }
}

/* レプリケーションと、切り替え後の書き込み */
export type Change = 'book' | 'wrong' | 'both' | 'guard'
export const changes = pick<Change>([
  ['book', '予約を1件保存する'],
  ['wrong', '誤ったSQLを実行する'],
  ['both', '切り替え後、db01にも書き込む'],
  ['guard', 'db01を読み取り専用にして切り替える'],
])
const near = { cancel: record.near[0], book: record.near[1], wrong: record.near[2], next: record.near[3] }
export { near }
const total = (c: { confirmed: number; cancelled: number }) => `予約中${c.confirmed}件、キャンセル済み${c.cancelled}件`
const { db01, db02, refused } = record.switch
/** 図の下に表示する、2つのサーバーの内容 */
export function serverRows(change: Change) {
  if (change === 'both')
    return [
      ['db01', `予約番号${db01.id}は${db01.name}さん`],
      ['db02', `予約番号${db02.id}は${db02.name}さん`],
    ]
  if (change === 'guard')
    return [
      ['db01', `予約番号${db01.id}はない`],
      ['db02', `予約番号${db02.id}は${db02.name}さん`],
    ]
  const counts = record.replica[change === 'book' ? 'before' : 'after']
  return [
    ['db01', total(counts.db01)],
    ['db02', total(counts.db02)],
  ]
}
export function replicate(change: Change): Beat[] {
  if (change === 'book' || change === 'wrong') {
    const book = change === 'book'
    const { from, to } = near[change]
    return [
      {
        lane: 0,
        text: book ? '14時に空いた1席の予約を保存する。' : '担当者がコマンドで実行する。',
        code: book ? "INSERT INTO reservations … VALUES (12, …, 'confirmed', …)" : wrongSql,
      },
      { lane: 1, text: `コミットし、変更した${book ? 1 : 300}件の予約の内容をバイナリログに書く。`, code: `binlog.000001　${from}〜${to}` },
      { lane: 2, text: 'db01からバイナリログを受け取り、リレーログに保存する。' },
      { lane: 2, text: book ? '同じ予約を保存する。' : '同じ300件をキャンセル済みに変える。', state: book ? 'done' : 'refused' },
    ]
  }
  const save = (server: string) => `${server}に予約を1件保存する。`
  return [
    ...(change === 'guard' ? [{ lane: 1, text: '書き込みを受け付けない設定にする。', code: 'SET GLOBAL super_read_only = ON' } as Beat] : []),
    { lane: 2, text: 'db01からの受信を止め、書き込みを受け付ける。', code: 'STOP REPLICA' },
    { lane: 0, text: `接続先を変更したapp01が、${save('db02')}` },
    { lane: 2, text: `${db02.name}さんの予約を、予約番号${db02.id}で保存する。` },
    { lane: 0, text: `接続先を変更し忘れたapp02が、${save('db01')}` },
    change === 'both'
      ? { lane: 1, text: `${db01.name}さんの予約を、同じ予約番号${db01.id}で保存する。`, state: 'refused' }
      : { lane: 1, text: 'エラーを返し、予約は保存しない。', code: refused, state: 'done' },
  ]
}

/* ポイントインタイムリカバリ */
export type Stop = keyof typeof record.restore
export const stops = pick<Stop>([
  ['dump', '適用しない'],
  ['before', '誤ったSQLの直前まで'],
  ['after', '誤ったSQLまで'],
  ['latest', '最後まで'],
])
export const stopAt = (stop: Stop) => record.restore[stop].position
const [first, last] = [stopAt('dump'), stopAt('latest')]
export function stopRows(stop: Stop) {
  const row = (from: number, to: number, text: string) => [`${from}〜${to}`, text, stopAt(stop) >= to ? '適用した' : '―']
  return [
    [`${first}より前`, '午前3時までの変更', 'ダンプに入っている'],
    row(first, near.cancel.from, '12時からの予約とキャンセル'),
    row(near.cancel.from, near.cancel.to, '予約番号5271を、本人がキャンセルした'),
    row(near.book.from, near.book.to, '空いた1席に、予約番号5321を保存した'),
    row(near.wrong.from, near.wrong.to, `誤ったSQL　${wrongSql}`),
    row(near.next.from, last, '14時28分までの予約とキャンセル'),
  ]
}
const stopTexts: Record<Stop, string> = {
  dump: '12時からの予約が1件もありません。',
  before: '誤ったSQLを実行する直前の状態です。',
  after: '誤ったSQLも適用したので、300件がキャンセル済みに変わりました。',
  latest: '本番と同じ状態で、300件はキャンセル済みのままです。',
}
export const stopResult = (stop: Stop) => ({
  ok: stop === 'before',
  text: `restore01にある流星群の観測会の予約は、${total(record.restore[stop].count)}です。${stopTexts[stop]}`,
})
/** SHOW BINLOG EVENTS の結果。Update_rows は1行にまとめる。 */
export const eventRows = () => {
  const rows = record.events.map((row) => row.map((v) => String(v ?? '')))
  const updates = rows.filter(([, type]) => type === 'Update_rows')
  return rows.flatMap((row) =>
    row[1] !== 'Update_rows' ? [row] : row === updates[0] ? [[row[0], `Update_rows（${updates.length}個）`, updates.at(-1)![2], '']] : [],
  )
}

/* 予約の照合 */
export type Way = keyof typeof record.ways
export const ways = pick<Way>([
  ['switch', 'restore01に切り替える'],
  ['all', 'キャンセル済みをすべて戻す'],
  ['history', '履歴だけで選ぶ'],
  ['different', '違いだけで選ぶ'],
  ['targets', '違いと履歴で選ぶ'],
])
export const wayTexts: Record<Way, string> = {
  switch: 'アプリの接続先をrestore01に変え、本番のデータベースは使わない。',
  all: '流星群の観測会のキャンセル済みの予約を、すべて予約中に変える。',
  history: '流星群の観測会のキャンセル済みの予約のうち、キャンセルの履歴がないものを予約中に変える。restore01は使わない。',
  different: 'restore01とステータスが違う予約を、すべてrestore01と同じステータスに変える。',
  targets: '流星群の観測会の予約のうち、restore01では予約中、本番ではキャンセル済みで、14時20分以降の履歴がないものを予約中に変える。',
}
type Row = (typeof record.compare)[number]
export const sum = (test: (r: Row) => boolean) => record.compare.filter(test).reduce((n, r) => n + r.total, 0)
const names: Record<string, string> = { confirmed: '予約中', cancelled: 'キャンセル済み' }
export const nameOf = (status: string | null) => (status ? names[status] : '予約なし')
const wasCancelled = record.restore.before.count.cancelled
/** 電話で頼まれた担当者が、SQLでキャンセルした予約 */
const phone = record.ways.history.revived
/** 照合で分けた予約。back は、予約中に変える戻し方。 */
export const groups: { what: string; restored: string; now: string; history: boolean; count: number; back: Way[] }[] = [
  {
    what: '誤ったSQLで変わった予約',
    restored: 'confirmed',
    now: 'cancelled',
    history: false,
    count: sum((r) => r.restored === 'confirmed' && !r.actions),
    back: ways.map((w) => w.value),
  },
  {
    what: '天体観測会を本人がキャンセル',
    restored: 'confirmed',
    now: 'cancelled',
    history: true,
    count: sum((r) => r.restored === 'confirmed' && !!r.actions),
    back: ['switch', 'different'],
  },
  {
    what: '14時20分より後に入った予約',
    restored: '',
    now: 'confirmed',
    history: false,
    count: sum((r) => !r.restored && r.current_status === 'confirmed'),
    back: [],
  },
  {
    what: '14時20分より後に入り、キャンセル',
    restored: '',
    now: 'cancelled',
    history: true,
    count: sum((r) => !r.restored && r.current_status === 'cancelled'),
    back: ['all'],
  },
  { what: '14時20分より前にキャンセル', restored: 'cancelled', now: 'cancelled', history: true, count: wasCancelled - phone, back: ['all'] },
  { what: '電話で頼まれ、SQLでキャンセル', restored: 'cancelled', now: 'cancelled', history: false, count: phone, back: ['all', 'history'] },
]
export type Group = (typeof groups)[number]
/** 予約中に戻すのは最初のグループだけで、ほかは変わらないのが望ましい。 */
export function effect(way: Way, group: Group) {
  const lost = way === 'switch' && !group.restored
  const back = group.back.includes(way)
  return { lost, back, ok: !lost && back === (group === groups[0]), text: lost ? '失われる' : back ? '予約中に戻る' : '変わらない' }
}
export const groupRows = (way: Way) =>
  groups.map((g) => {
    const { ok, text } = effect(way, g)
    return [g.what, nameOf(g.restored), nameOf(g.now), g.history ? 'あり' : 'なし', `${g.count}件`, text + (ok ? '' : '（誤り）')]
  })
const revivedNames: Partial<Record<Way, string>> = { switch: '天体観測会を', different: '天体観測会を', history: '電話で頼まれて' }
export function wayResult(way: Way) {
  const { back, lost, revived, confirmed } = record.ways[way]
  const wrong = [
    lost && `新しい予約${lost}件が失われ`,
    revived && `${revivedNames[way] ?? '本人や担当者が'}キャンセルした${revived}件も予約中に変わり`,
  ].filter(Boolean)
  return {
    ok: !wrong.length,
    text: wrong.length ? `300件は戻りますが、${wrong.join('、')}ます。` : `${back}件だけが戻り、流星群の観測会の予約中は${confirmed}件になります。`,
  }
}
/** compare.sql の結果 */
export const compareRows = () =>
  record.compare.map((r) => [r.restored, r.current_status, r.actions, r.event_id, r.total].map((v) => String(v ?? 'NULL')))

/* 受付の再開。止めるまでの申し込みは、実際の8分間と同じ割合で続くと仮定する。 */
/** 戻した300件から、依頼どおりにキャンセルした2件を引いた件数 */
const kept = record.targets.total - 2
const stream = (r: Row) => r.event_id === booking.id && r.actions === 'booked'
const perMinute = sum(stream) / spanOf(timeOf('wrong'), timeOf('pause'))
export type Capacity = '300' | '350'
export const capacities = pick<Capacity>([
  ['300', '300人のまま'],
  ['350', '350人に増やす'],
])
export const pauseRange = [minuteOf(timeOf('host')), minuteOf(timeOf('compare'))] as const
export function reopen(pausedAt: number, capacity: Capacity) {
  const added = Math.min(booking.capacity, Math.round((pausedAt - minuteOf(timeOf('wrong'))) * perMinute))
  const all = kept + added
  const left = Number(capacity) - all
  return {
    ok: left >= 0,
    bars: [
      {
        label: '予約中',
        parts: [
          { name: '戻した予約', value: kept, tone: 0 },
          { name: '誤ったSQLの後に入った予約', value: added, tone: 3 },
        ],
      },
      { label: '定員', parts: [{ name: '定員', value: Number(capacity), tone: 2 }] },
    ] as BarRow[],
    text: left >= 0 ? `予約中は${all}件で、残りは${left}席です。` : `予約中は${all}件で、定員を${-left}人超えています。このままでは受付を再開できません。`,
  }
}
export const hourOf = (n: number) => `${Math.floor(n / 60)}時${String(n % 60).padStart(2, '0')}分`

/** 誤ったSQLを実行してから受付を再開するまでの90分の内訳 */
export const spentRows = () => {
  const row = (text: string, from: string, to: string) => [text, `${timeOf(from)}〜${timeOf(to)}`, `${spanOf(timeOf(from), timeOf(to))}分`]
  return [
    row('主催者からの電話で気づくまで', 'wrong', 'host'),
    row('受付を止め、復元すると決める', 'host', 'decide'),
    row('restore01を準備する', 'decide', 'restore'),
    row('ダンプを読み込み、バイナリログを適用する', 'restore', 'reached'),
    row('予約を照合し、戻す300件を決める', 'reached', 'compare'),
    row('300件を予約中に戻す', 'compare', 'repair'),
    row('主催者が会場に確認し、定員を決める', 'repair', 'more'),
    row('確認して受付を再開する', 'more', 'reopen'),
  ]
}
