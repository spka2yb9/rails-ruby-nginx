import records from '../../../examples/confirmation_job/records.json'
import web from '../../../examples/sidekiq_web/records.json'
import type { BarRow, Beat } from '../../components/Lab'

export const jobData = records
export const webData = web

const visitors: Record<string, string> = { none: 'ログインしていない人', member: '参加者の伊藤さん', operator: '運営の担当者' }
export const webVisits = web.visits.map((v) => [visitors[v.who], ...[v.open, v.guarded].map((s) => (s === 200 ? '200 開ける' : `${s} 開けない`))])

export const whereOptions = [
  { value: 'now', label: 'リクエストの処理中に送信' },
  { value: 'later', label: 'ジョブで送信' },
] as const
export type Where = (typeof whereOptions)[number]['value']
export const speedOptions = [
  { value: 'fast', label: 'すぐに受け付ける' },
  { value: 'slow', label: '受け付けに3秒かかる' },
  { value: 'closed', label: '接続できない' },
] as const
export type Speed = (typeof speedOptions)[number]['value']
export const pickAnswer = (where: Where, speed: Speed) => records.answers.find((a) => a.where === where && a.smtp === speed)!
export const waited = (seconds: number) => (seconds ? `${seconds}秒以上` : '1秒未満')

export function answerBeats(where: Where, speed: Speed): Beat[] {
  const { status, seconds, received, retries } = pickAnswer(where, speed)
  const took = `返しました（${waited(seconds)}）。`
  const http: Beat = {
    lane: 0,
    code: `HTTP ${status}`,
    text: status === 303 ? `完了画面へのリダイレクトを${took}` : `エラーページを${took}`,
    state: status === 303 ? 'done' : 'refused',
  }
  const server: Beat = received
    ? { lane: 3, text: speed === 'slow' ? '3秒後にメールを受け付けました。' : 'メールを受け付けました。' }
    : { lane: 3, text: 'SMTPサーバーが起動していないので、接続できません。', state: 'refused' }
  const booked: Beat = { lane: 0, text: '予約を確定しました。' }
  if (where === 'now') return [booked, { lane: 0, text: 'SMTPサーバーに接続します。' }, server, http]
  return [
    booked,
    { lane: 1, code: 'ConfirmationJob', text: '予約番号1を渡したジョブが追加されました。' },
    http,
    { lane: 2, text: 'ジョブを取り出し、予約番号1の予約を読み込みました。' },
    server,
    ...(received
      ? [{ lane: 2, text: 'ジョブが終了しました。' }]
      : [
          { lane: 2, code: retries[0].error, text: 'ジョブが失敗しました。', state: 'refused' as const },
          { lane: 1, text: '時間を置いてリトライするジョブとして残りました。', state: 'waiting' as const },
        ]),
  ]
}
export function answerResult(where: Where, speed: Speed) {
  const { status, seconds, received } = pickAnswer(where, speed)
  if (status !== 303) return { good: false, text: '予約は確定しましたが、エラーページが表示されました。' }
  if (seconds) return { good: false, text: 'メールの送信が終わるまで、完了画面が表示されませんでした。' }
  return {
    good: true,
    text: received ? '完了画面をすぐに表示し、メールも送信できました。' : '完了画面をすぐに表示しました。メールはまだ送信できていません。',
  }
}

export const workerOptions = [
  { value: 'stopped', label: '停止したまま' },
  { value: 'default', label: 'defaultだけを処理' },
  { value: 'both', label: 'mailersも処理' },
] as const
export type WorkerView = (typeof workerOptions)[number]['value']
const counted = (step: string) => records.counts.find((c) => c.step === step)!
const names = ['伊藤', '青木 葵', '森']
/** 進んだ段ごとの件数。先頭は申し込む前。 */
export const countSteps = (view: WorkerView) => [
  counted('stopped'),
  ...names.map(counted),
  ...(view === 'stopped' ? [] : [counted(view === 'both' ? 'started' : 'default')]),
]
export function countBeats(view: WorkerView): Beat[] {
  const steps = countSteps(view)
  return [
    ...names.map((name, i): Beat => ({ lane: 0, code: 'HTTP 303', text: `${name}さんの予約を確定し、${steps[i + 1].queued}件目のジョブをエンキューしました。` })),
    ...(view === 'stopped'
      ? []
      : view === 'default'
        ? [{ lane: 1, code: 'bundle exec sidekiq -q default', text: 'default キューにジョブはありません。', state: 'waiting' as const }]
        : [{ lane: 1, code: 'bundle exec sidekiq -q mailers -q default', text: `mailers キューから${steps.at(-1)!.received}件を取り出し、すべて実行しました。` }]),
  ]
}
export const countBars = ({ reservations, queued, received }: { reservations: number; queued: number; received: number }): BarRow[] => [
  { label: '予約テーブル', parts: [{ name: '件数', value: reservations }] },
  { label: 'mailers キュー', parts: [{ name: '件数', value: queued, tone: 2 }] },
  { label: '受け付けたメール', parts: [{ name: '件数', value: received, tone: 1 }] },
]
export function countResult(view: WorkerView) {
  const last = countSteps(view).at(-1)!
  if (last.received) return { good: true, text: `停止していた間の予約も含めて、${last.received}通を送信しました。` }
  return {
    good: false,
    text:
      view === 'stopped'
        ? `予約は${last.reservations}件ありますが、メールは1通も送信されていません。`
        : `Sidekiqは動いていますが、mailers キューの${last.queued}件は残ったままです。`,
  }
}
export const payload = JSON.stringify(records.payload, null, 2)

export const kindOptions = [
  { value: 'copied', label: '名前とメールアドレス' },
  { value: 'unchecked', label: '予約番号' },
  { value: 'checked', label: '予約番号（ステータスも確認）' },
] as const
export type Kind = (typeof kindOptions)[number]['value']
export const changeOptions = [
  { value: 'none', label: '変更しない' },
  { value: 'renamed', label: '名前を変更する' },
  { value: 'cancelled', label: '予約をキャンセルする' },
  { value: 'deleted', label: '予約の行を削除する' },
] as const
export type Change = (typeof changeOptions)[number]['value']
export const pickChange = (kind: string, change: Change) => records.changes.find((c) => c.kind === kind && c.change === change)!
const nowIn: Record<Change, string> = {
  none: '伊藤　confirmed',
  renamed: '伊藤 光　confirmed',
  cancelled: '伊藤　cancelled',
  deleted: '行がありません',
}
export function changeStops(kind: Kind, change: Change) {
  const { mails, error } = pickChange(kind, change)
  const good = changeResult(kind, change).good
  return [
    { name: 'エンキューしたジョブの引数', lines: [argumentsOf(kind)] },
    { name: 'ジョブを実行するときの予約', lines: [nowIn[change]] },
    { name: '送信したメールの宛名', lines: mails[0] ? [mails[0]] : ['送信なし', ...(error ? [error] : [])], tone: good ? ('good' as const) : ('bad' as const) },
  ]
}
export const argumentsOf = (kind: keyof typeof records.arguments) =>
  records.arguments[kind].map((v) => JSON.stringify(v).replaceAll('":"', '": "')).join(', ')
/** 同じ値を、Active JobとSidekiqのクラスのジョブに渡した結果 */
const given = {
  number: '予約番号',
  object: '予約のオブジェクト',
  symbol: 'シンボル',
  date: '日付',
  symbol_key: 'キーがシンボルのハッシュ',
  string_key: 'キーが文字列のハッシュ',
}
const { native } = records
export const nativeRows = (Object.keys(given) as (keyof typeof given)[]).map((key) => [
  given[key],
  native.active_job[key] ? '渡せる' : 'エラー',
  native.refused[key] ? 'エラー' : '渡せる',
  JSON.stringify(key === 'number' ? native.job.args[0] : native.loose[key]).replace('0x0000', '0x…').replace('":', '": '),
])
export function changeResult(kind: Kind, change: Change): { good: boolean; text: string } {
  const { mails, error } = pickChange(kind, change)
  if (error) return { good: false, text: 'ジョブが失敗しました。Sidekiqは時間を置いてリトライしますが、削除した行は元に戻りません。' }
  if (!mails.length) return { good: true, text: '予約がキャンセル済みなので、メールを送信しませんでした。' }
  if (change === 'cancelled') return { good: false, text: 'キャンセルした人に「予約を受け付けました」というメールを送信しました。' }
  if (change === 'deleted') return { good: false, text: '削除された予約について、「予約を受け付けました」というメールを送信しました。' }
  if (change === 'renamed')
    return mails[0] === '伊藤 光 様'
      ? { good: true, text: '変更後の名前でメールが届きました。' }
      : { good: false, text: '変更前の名前でメールが届きました。' }
  return { good: true, text: '本人に、正しい内容のメールが届きました。' }
}

export const brokenOptions = [
  { value: 'none', label: 'バグなし' },
  { value: 'forgotten', label: 'エンキューを忘れる' },
  { value: 'named', label: '予約番号の代わりに名前を渡す' },
  { value: 'unchecked', label: 'ステータスを確認しない' },
  { value: 'refused', label: '満席でもエンキューする' },
] as const
export type Broken = (typeof brokenOptions)[number]['value']
export const specRows = (broken: Broken) =>
  records.specs.find((s) => s.broken === broken)!.results.map(([title, status], i) => ({ no: i + 1, title, passed: status === 'passed' }))
export function specResult(broken: Broken) {
  const failed = specRows(broken).filter((r) => !r.passed)
  return failed.length
    ? { good: false, text: `${failed.map((r) => r.no).join('番、')}番のテストが失敗し、バグに気づけます。` }
    : { good: true, text: '4つのテストがすべて成功しました。' }
}
