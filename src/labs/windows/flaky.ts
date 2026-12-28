import records from '../../../examples/flaky/records.json'
import runs from '../../../examples/test_runs/records.json'
import type { Example } from './trial'

export const flakyData = records
export const runData = runs

/* テストデータの作り方 */
export const makes = [
  { value: 'build', label: 'build' },
  { value: 'build_stubbed', label: 'build_stubbed' },
  { value: 'create', label: 'create' },
  { value: 'list', label: 'create_listで3件' },
  { value: 'shared', label: '同じイベントに3件' },
] as const
export type Make = (typeof makes)[number]['value']
export const cleanups = [
  { value: 'none', label: 'そのまま残す' },
  { value: 'rollback', label: 'ロールバックする' },
] as const
export type Cleanup = (typeof cleanups)[number]['value']
export const makeCode: Record<Make, string> = {
  build: 'ticket = build(:reservation)',
  build_stubbed: 'ticket = build_stubbed(:reservation)',
  create: 'ticket = create(:reservation)',
  list: 'tickets = create_list(:reservation, 3)',
  shared: 'event = create(:event)\ntickets = create_list(:reservation, 3, event:)',
}
const tables = { accounts: '会員', events: 'イベント', reservations: '予約' } as const
type Table = keyof typeof tables
export const pickData = (way: Make, cleanup: Cleanup) => records.data.find((d) => d.way === way && d.cleanup === cleanup)!
export const inserted = (way: Make) =>
  Object.values(pickData(way, 'none').inserts as Partial<Record<Table, number>>).reduce((a, b) => a + b, 0)
export function dataRows(way: Make, cleanup: Cleanup) {
  const d = pickData(way, cleanup)
  const inserts = d.inserts as Partial<Record<Table, number>>
  return (Object.keys(tables) as Table[]).map((t) => [
    tables[t],
    `${inserts[t] ?? 0}回`,
    `${d.inside[t]}行`,
    `${d.outside[t]}行`,
    `${d.after[t]}行`,
  ])
}
export function describeData(way: Make, cleanup: Cleanup) {
  const d = pickData(way, cleanup)
  if (!inserted(way))
    return { good: true, text: `INSERTは0回です。${d.persisted ? '保存済みとして扱われるオブジェクト' : 'まだ保存していないオブジェクト'}だけを作りました。` }
  const left = Object.values(d.after).reduce((a, b) => a + b, 0)
  const made = `INSERTを${inserted(way)}回実行し、予約${d.inside.reservations}件とイベント${d.events}件を作成しました。`
  return left
    ? { good: false, text: `${made}${left}行がテストの後にも残っています。` }
    : { good: true, text: `${made}テストの後には残っていません。` }
}
export const fourth = (way: 'list' | 'shared') => records.fourth.find((f) => f.way === way)!

/* 送信のテストダブル */
export const doubles = [
  { value: 'double', label: 'double' },
  { value: 'instance_double', label: 'instance_double' },
  { value: 'list', label: 'ListMailbox' },
  { value: 'smtp', label: 'ローカルのSMTPサーバー' },
] as const
export type Double = (typeof doubles)[number]['value']
export const breaks = [
  { value: 'none', label: '変更しない' },
  { value: 'renamed', label: 'メソッド名を変える' },
  { value: 'argument', label: '引数を増やす' },
  { value: 'lost', label: '本文を入れ忘れる' },
] as const
export type Break = (typeof breaks)[number]['value']
export const pickDouble = (kind: Double, change: Break) => {
  const d = records.doubles.find((x) => x.kind === kind && (x.change ?? 'none') === change)!
  const real = d.real as { error: string | null; letters: string[] }
  return { passed: d.passed, message: d.message, real, sent: !real.error && !!real.letters[0]?.includes('\n\n') }
}
export function describeDouble(kind: Double, change: Break) {
  const { passed, sent } = pickDouble(kind, change)
  if (passed && sent) return { good: true, text: 'テストは成功し、本物のSmtpMailboxでも通知が届きました。' }
  if (passed) return { good: false, text: 'テストは成功しましたが、本物のSmtpMailboxでは通知が正しく届きません。' }
  return { good: true, text: '通知が正しく届かなくなる変更を、テストで検出できました。' }
}
export const doubleRows = doubles.map((d) => [
  d.label,
  ...breaks.slice(1).map((b) => (pickDouble(d.value, b.value).passed ? '検出できない' : '検出できた')),
])

/* 全件の実行と1件ずつの実行 */
export const flakyTests = [
  { id: 'deadline', name: '締め切りの前なら変更できる' },
  { id: 'intake', name: '残り1席なら1人だけ受け付ける' },
  { id: 'roster', name: '名簿の2人を登録する' },
  { id: 'notice', name: '申し込んだ人に通知する' },
] as const
export const scopes = [
  { value: 'all', label: '全件' },
  { value: 'alone', label: '1件ずつ' },
] as const
export const clocks = [
  { value: 'night', label: '夜8時30分' },
  { value: 'morning', label: '朝9時' },
] as const
export interface Condition {
  scope: (typeof scopes)[number]['value']
  clock: (typeof clocks)[number]['value']
  other: boolean
}
export const pickRuns = ({ scope, clock, other }: Condition) =>
  runs.runs.filter((r) => r.scope === scope && r.clock === clock && r.other === other)
export const failedIn = (c: Condition) => flakyTests.filter((t) => pickRuns(c).some((r) => r.failed.includes(t.id)))
export const runBoard = (c: Condition): Example[] =>
  flakyTests.map((t) => ({ name: t.name, group: '', passed: !failedIn(c).includes(t), message: null }))
/** ターミナルの出力。1件ずつ実行したときは、4回分を並べる。 */
export const terminal = (c: Condition) =>
  flakyTests
    .map((t) => pickRuns(c).find((r) => r.target === t.id))
    .concat(pickRuns(c).filter((r) => !r.target))
    .flatMap((r) => (r ? [`$ ${r.command}\n${r.output}`] : []))
    .join('\n\n')
export function describeRun(c: Condition) {
  const n = failedIn(c).length
  return n === 4 ? 'この4件はすべて失敗しました。' : n ? `この4件のうち${n}件が失敗しました。` : 'この4件はすべて成功しました。'
}
const base: Condition = { scope: 'alone', clock: 'morning', other: false }
const fails = (id: string, c: Partial<Condition>) => failedIn({ ...base, ...c }).some((t) => t.id === id)
/** 朝に1件ずつ実行した場合から条件を1つだけ変え、結果が変わったものを調べる。 */
export const causeRows = flakyTests.map((t) => [
  t.name,
  ...[{ scope: 'all' as const }, { clock: 'night' as const }, { other: true }].map((c) => (fails(t.id, c) ? '失敗' : '成功')),
])
export const seedRows = runs.seeds.map((s) => [
  String(s.seed),
  flakyTests
    .filter((t) => s.failed.includes(t.id))
    .map((t) => t.name)
    .join('、') || 'なし',
])

/** 最後のコマンドは長いので、ファイルごとに折り返す。 */
export const bisect = runs.bisect.trim().replace(/ (?=\.\/spec|--seed \d+$)/g, ' \\\n    ')

/* 仕様とテストの漏れ */
export const bugs = [
  { value: 'none', label: 'なし', spec: '' },
  { value: 'capacity', label: '定員の比較', spec: '予約が定員に達したら、申し込みを受け付けない' },
  { value: 'deadline', label: '締め切りの判定', spec: '締め切りを過ぎたら、申し込みを受け付けない' },
  { value: 'organizer', label: '担当者の確認', spec: '主催者は、担当しているイベントにだけ予約を登録できる' },
  { value: 'status', label: 'APIのステータスコード', spec: '満席のとき、APIは409とfullを返す' },
  { value: 'recipient', label: '通知の宛先', spec: '主催者が予約を登録したら、主催者にも通知する' },
  { value: 'actor', label: '履歴に残す人', spec: '予約を登録した人を履歴に残す' },
] as const
export type Bug = (typeof bugs)[number]['value']
export const layers = { intake: '予約の受付処理', request: '画面とAPI', notice: '通知' } as const
export type Layer = keyof typeof layers
export const actorTest = '主催者が登録した予約の履歴に、主催者を残す'
/** added が偽なら、履歴のテストを書く前の一覧にする。 */
export const pickLayers = (bug: Bug, added: boolean) =>
  (Object.keys(layers) as Layer[]).map((layer) => ({
    title: layers[layer],
    examples: (records.layers.find((l) => l.layer === layer && (l.bug ?? 'none') === bug)!.examples as Example[]).filter(
      (e) => added || e.name !== actorTest,
    ),
  }))
export const found = (bug: Bug, added: boolean) =>
  pickLayers(bug, added).flatMap(({ title, examples }) => examples.filter((e) => !e.passed).map((e) => ({ layer: title, name: e.name })))
export function describeBug(bug: Bug, added: boolean) {
  if (bug === 'none') return { good: true, text: 'すべてのテストが成功しています。' }
  const hits = found(bug, added)
  return hits.length
    ? { good: true, text: `${hits.map((h) => `「${h.layer}」`).join('と')}のテストが失敗し、不具合を検出しました。` }
    : { good: false, text: 'どのテストも失敗しません。不具合に気づかずにマージするおそれがあります。' }
}
export const specRows = bugs.slice(1).map((b) => {
  const hits = found(b.value, false)
  return [b.spec, hits.map((h) => h.layer).join('、') || 'なし', hits.map((h) => h.name).join('、') || 'テストがない']
})
