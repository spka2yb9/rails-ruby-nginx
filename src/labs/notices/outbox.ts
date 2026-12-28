import stored from '../../../examples/job_store/records.json'
import records from '../../../examples/outbox/records.json'
import type { Beat } from '../../components/Lab'
import type { TrailStop } from '../../chapters/notices/parts'

export const outboxData = records
export const storeData = stored

export const versionOptions = [
  { value: 'inside', label: 'トランザクションの中' },
  { value: 'after', label: 'トランザクションの後' },
  { value: 'deferred', label: 'トランザクションの中（コミットを待つ設定）' },
] as const
export type Version = (typeof versionOptions)[number]['value']
export const eventOptions = [
  { value: 'late', label: 'コミットの後にワーカーが実行' },
  { value: 'race', label: 'コミットの前にワーカーが実行' },
  { value: 'rollback', label: '名簿のインポートをロールバック' },
] as const
export type Happening = (typeof eventOptions)[number]['value']
export const pickTiming = (version: Version, event: Happening) =>
  records.timings.find((t) => t.version === version && t.event === event)!

const written: Record<string, Beat> = {
  begin: { lane: 0, code: 'BEGIN', text: 'トランザクションを開始しました。' },
  reservation: { lane: 0, code: 'INSERT INTO reservations …', text: '予約の行を追加しました。まだコミットしていません。' },
  enqueue: { lane: 1, text: '予約番号を渡したジョブが追加されました。' },
  commit: { lane: 0, code: 'COMMIT', text: '予約をコミットしました。' },
  rollback: { lane: 0, code: 'ROLLBACK', text: 'ほかの行に誤りがあり、全員の予約をロールバックしました。', state: 'refused' },
}
export function timingBeats(version: Version, event: Happening): Beat[] {
  const { log, error, retried, mails } = pickTiming(version, event)
  const missing = (text: string): Beat => ({ lane: 2, code: error!, text, state: 'refused' })
  return [
    ...log.map((l) => (l === 'worker' ? missing('ジョブを取り出しましたが、予約の行が見つかりません。') : written[l])),
    ...(retried
      ? [{ lane: 2, text: '時間を置いてリトライし、メールを送信しました。' }]
      : mails
        ? [{ lane: 2, text: '予約の行を読み込み、メールを送信しました。' }]
        : error
          ? [missing('予約の行がないので、何度リトライしても失敗します。')]
          : [{ lane: 1, text: 'ジョブはエンキューされませんでした。', state: 'quiet' as const }]),
  ]
}
export function timingResult(version: Version, event: Happening) {
  const { retried, mails, error } = pickTiming(version, event)
  if (retried) return { good: false, text: 'メールは送信されましたが、ジョブの1回目の実行は失敗しました。' }
  if (mails)
    return {
      good: true,
      text:
        event === 'race'
          ? 'コミットの前にはジョブがないので、ワーカーはコミットの後に実行し、メールを1通送信しました。'
          : 'コミットされた予約を読み込み、メールを1通送信しました。',
    }
  return error
    ? { good: false, text: '予約は残っていないのに、メールを送信するジョブが残りました。' }
    : { good: true, text: '予約もジョブも残っていません。ロールバックした予約の確認メールは送信されません。' }
}

export const whenOptions = [
  { value: 'inside', label: 'コミットの前' },
  { value: 'deferred', label: 'コミットの後' },
] as const
export type When = (typeof whenOptions)[number]['value']
export const cutOptions = [
  { value: 'before_commit', label: 'コミットの直前' },
  { value: 'after_commit', label: 'コミットの直後' },
  { value: 'fetched', label: 'ワーカーがジョブを取り出した直後' },
  { value: 'replied', label: 'SMTPサーバーが受け付けた直後' },
] as const
export type Cut = (typeof cutOptions)[number]['value']
export const pickCut = (when: When, cut: Cut) => records.stops.find((s) => s.version === when && s.stop === cut)!
const orders = {
  inside: ['予約の行を追加する', 'ジョブをエンキューする', '予約をコミットする'],
  deferred: ['予約の行を追加する', '予約をコミットする', 'ジョブをエンキューする'],
  mysql: ['予約の行を追加する', 'ジョブの行を追加する', '予約とジョブをコミットする'],
}
/** プロセスが終了するまでに完了した処理と、完了しなかった処理。 */
export function cutSteps(when: keyof typeof orders, cut: Cut) {
  const steps = [...orders[when], 'ワーカーがジョブを取り出す', 'SMTPサーバーがメールを受け付ける', 'ジョブが終了する']
  const commit = steps.findIndex((s) => s.endsWith('をコミットする'))
  const done = { before_commit: commit, after_commit: commit + 1, fetched: 4, replied: 5 }[cut]
  return steps.map((name, i) => ({ name, done: i < done, cut: i === done }))
}
export function cutResult(when: When, cut: Cut) {
  const { reservations, mails, left } = pickCut(when, cut)
  if (mails > 1) return { good: false, text: `残っていたジョブをもう一度実行したので、同じメールを${mails}通送信しました。` }
  if (reservations && !mails) return { good: false, text: '予約は確定していますが、メールを送信するジョブは残っていません。' }
  if (!reservations && left) return { good: false, text: '予約は残っていないのに、メールを送信するジョブが残りました。' }
  return reservations
    ? { good: true, text: 'ワーカーを再起動すると、残っていたジョブがメールを1通送信しました。' }
    : { good: true, text: '予約もジョブも残っていません。もう一度申し込めます。' }
}

export const storeOptions = [
  { value: 'redis', label: 'Redis（Sidekiq）' },
  { value: 'mysql', label: 'MySQL（Solid Queue）' },
] as const
export type Store = (typeof storeOptions)[number]['value']
export function pickStore(store: Store, cut: Cut) {
  if (store === 'redis') {
    const { reservations, left, mails } = pickCut('deferred', cut)
    return { reservations, left, failed: 0, mails }
  }
  const { reservations, left, mails } = stored.stops.find((s) => s.stop === cut)!
  return { reservations, left: left.ready, failed: left.failed, mails }
}
export function storeResult(store: Store, cut: Cut) {
  const { reservations, left, failed, mails } = pickStore(store, cut)
  if (failed) return { good: false, text: 'メールは送信していませんが、失敗したジョブとして残っています。' }
  if (reservations && !left) return { good: false, text: '予約は確定していますが、ジョブはどこにも残っていません。' }
  if (mails > 1) return { good: false, text: `残っていたジョブをもう一度実行したので、同じメールを${mails}通送信しました。` }
  return reservations
    ? { good: true, text: 'ワーカーを再起動すると、残っていたジョブがメールを1通送信しました。' }
    : { good: true, text: '予約もジョブも残っていません。もう一度申し込めます。' }
}

export const wayOptions = [
  { value: 'send_first', label: '送信してから記録する' },
  { value: 'claim_first', label: '記録してから送信する' },
] as const
export type Way = (typeof wayOptions)[number]['value']
export const haltOptions = [
  { value: 'before_commit', label: 'コミットの直前に終了' },
  { value: 'after_commit', label: 'コミットの直後に終了' },
  { value: 'before_deliver', label: 'メールを送信する直前に終了' },
  { value: 'after_deliver', label: 'メールを送信した直後に終了' },
  { value: 'together', label: '2つのワーカーが同時に実行' },
] as const
export type Halt = (typeof haltOptions)[number]['value']
export const pickHalt = (way: Way, halt: Halt) => records.outbox.find((o) => o.way === way && o.stop === halt)!
type Kept = (typeof records.outbox)[number]['stopped']
const kept = ({ messages, mails }: Kept) => [
  ...(messages.length ? messages.flatMap(([state, attempts]) => [`state　${state}`, `attempts　${attempts}`]) : ['メッセージなし']),
  `受け付けたメール　${mails}通`,
]
export function haltStops(way: Way, halt: Halt): TrailStop[] {
  const { reservations, stopped, finished } = pickHalt(way, halt)
  return [
    { name: '予約テーブル', lines: [reservations ? '1件　confirmed' : '0件'] },
    { name: halt === 'together' ? '2つとも実行が終わったとき' : 'プロセスが終了したとき', lines: kept(stopped) },
    { name: 'ワーカーを再起動した後', lines: kept(finished), tone: haltResult(way, halt).good ? 'good' : 'bad' },
  ]
}
export function haltResult(way: Way, halt: Halt) {
  const { reservations, finished } = pickHalt(way, halt)
  if (!reservations) return { good: true, text: '予約もメッセージも残っていません。' }
  if (finished.mails > 1) return { good: false, text: `同じメールを${finished.mails}通送信しました。` }
  if (finished.messages[0][0] === 'unknown')
    return {
      good: false,
      text: finished.mails
        ? 'メールは送信しましたが、記録は unknown のままです。'
        : 'メールは送信していません。記録は unknown のままです。',
    }
  return { good: true, text: 'メールを1通送信し、送信済みと記録しました。' }
}

export const searchTables = {
  reservations: {
    columns: ['id', 'name', 'status', 'created_at'],
    rows: [
      ['1', '伊藤', 'confirmed', '2027-06-01 09:10'],
      ['2', '青木 葵', 'confirmed', '2027-06-01 09:12'],
      ['3', '森', 'cancelled', '2027-06-01 09:20'],
      ['4', '原', 'confirmed', '2027-06-02 14:05'],
      ['5', '小林', 'confirmed', '2027-06-02 14:06'],
      ['6', '岡田', 'confirmed', '2027-06-03 11:58'],
    ],
  },
  outbound_messages: {
    columns: ['id', 'reservation_id', 'state', 'attempts', 'created_at'],
    rows: [
      ['1', '1', 'sent', '1', '2027-06-01 09:10'],
      ['2', '2', 'unknown', '1', '2027-06-01 09:12'],
      ['3', '4', 'pending', '0', '2027-06-02 14:05'],
      ['4', '6', 'pending', '0', '2027-06-03 11:58'],
    ],
  },
}
export const searchSetup = Object.entries(searchTables)
  .map(([table, { columns, rows }]) =>
    [
      `CREATE TABLE ${table} (${columns.map((c) => c + (/id$|attempts/.test(c) ? ' INTEGER' : ' TEXT')).join(', ')});`,
      `INSERT INTO ${table} VALUES ${rows.map((r) => `(${r.map((v) => `'${v}'`).join(', ')})`).join(', ')};`,
    ].join('\n'),
  )
  .join('\n')
/** 実習での現在の日時。1時間以上前に作成したメッセージを検索するときの基準にする。 */
export const searchNow = '2027-06-03 12:00'
export const searches = [
  {
    value: 'missing',
    label: 'メッセージのない予約',
    sql: `SELECT r.id, r.name, r.status
FROM reservations r
LEFT JOIN outbound_messages m
  ON m.reservation_id = r.id
WHERE m.id IS NULL
ORDER BY r.id;`,
  },
  {
    value: 'stale',
    label: '1時間以上送信されていないメッセージ',
    sql: `SELECT id, reservation_id,
  state, created_at
FROM outbound_messages
WHERE state = 'pending'
  AND created_at < datetime(
    '${searchNow}', '-1 hour')
ORDER BY id;`,
  },
  {
    value: 'unknown',
    label: '送信結果が不明なメッセージ',
    sql: `SELECT m.id, r.name, m.attempts
FROM outbound_messages m
JOIN reservations r
  ON r.id = m.reservation_id
WHERE m.state = 'unknown';`,
  },
  {
    value: 'counts',
    label: '状態ごとの件数',
    sql: `SELECT state, COUNT(*) AS 件数
FROM outbound_messages
GROUP BY state
ORDER BY state;`,
  },
] as const
export type Search = (typeof searches)[number]['value']
export const missingFixed = searches[0].sql.replace('WHERE m.id IS NULL', "WHERE m.id IS NULL\n  AND r.status = 'confirmed'")
