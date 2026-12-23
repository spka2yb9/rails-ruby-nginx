import records from '../../../examples/designs/records.json'
import { lineCount, type Example, type Stat } from './trial'

export const designData = records

/* インポートの状態 */
export const ways = [
  { value: 'flags', label: '真偽値の3つのカラム' },
  { value: 'state', label: '状態を表す1つのカラム' },
] as const
export type Way = (typeof ways)[number]['value']
export const stories = [
  { value: 'clean', label: '開始して完了する' },
  { value: 'retry', label: '失敗した後に再実行する' },
  { value: 'again', label: '完了した後にもう一度開始する' },
  { value: 'skip', label: '開始せずに完了にする' },
] as const
export type Story = (typeof stories)[number]['value']
interface Step {
  job: string | null
  error: string | null
  row: Record<string, boolean | string>
  label: string
}
export const jobs: Record<string, string> = { 'start!': '開始する', 'finish!': '完了にする', 'fail!': '失敗にする' }
export const pickSteps = (way: Way, story: Story) =>
  records.states.find((s) => s.way === way && s.story === story)!.steps as unknown as Step[]
export const stateRows = (way: Way, story: Story) =>
  pickSteps(way, story).map((s) => [
    s.job ? jobs[s.job] : 'アップロードした直後',
    ...Object.values(s.row).map(String),
    s.label,
    s.error ? 'エラー' : '',
  ])
export const describeStory: Record<Way, Record<Story, { good: boolean; text: string }>> = {
  flags: {
    clean: { good: true, text: '最後に「完了」と表示されました。' },
    retry: { good: false, text: '再実行は最後まで終わったのに、「失敗」と表示されています。' },
    again: { good: false, text: '完了したインポートを、もう一度開始しました。' },
    skip: { good: false, text: '1行も処理していないインポートが「完了」と表示されています。' },
  },
  state: {
    clean: { good: true, text: '最後に「完了」と表示されました。' },
    retry: { good: true, text: '再実行した後は「完了」と表示されました。' },
    again: { good: true, text: '完了したインポートを開始しようとすると、エラーになりました。' },
    skip: { good: true, text: '開始していないインポートを完了にしようとすると、エラーになりました。' },
  },
}
export const states: Record<string, string> = {
  uploaded: '待機中',
  running: '処理中',
  failed: '失敗',
  finished: '完了',
}
export const moveRows = Object.keys(states).map((from) => [
  `${states[from]}（${from}）`,
  ...Object.keys(jobs).map((job) => {
    const { to } = records.moves.find((m) => m.from === from && m.job === job)!
    return to ? states[to] : 'エラー'
  }),
])
export const typoRows = (
  [
    ['plain', '文字列のカラムだけ'],
    ['validates', 'validates に値の一覧を書く'],
    ['enum', 'enum に値の一覧を書く'],
  ] as const
).map(([way, label]) => {
  const t = records.typos.find((x) => x.way === way)!
  return [label, t.error ? 'エラー' : '保存できた', t.saved]
})

/* 通知の3つの設計案 */
export const designs = [
  { value: 'by_case', label: '案A　1か所で分岐する' },
  { value: 'by_class', label: '案B　申し込み経路ごとのクラス' },
  { value: 'by_caller', label: '案C　呼び出し元に書く' },
] as const
export type Design = (typeof designs)[number]['value']
export const requests = [
  { value: 'none', label: '変更なし' },
  { value: 'kiosk', label: '申し込み経路を増やす' },
  { value: 'place', label: '共通の文面を変える' },
  { value: 'summary', label: '1つの経路だけ変える' },
] as const
export type Request = (typeof requests)[number]['value']
export const pickTrial = (design: Design, request: Request) => {
  const t = records.trials.find((x) => x.design === design && (x.request ?? 'none') === request)!
  return { files: t.files as Stat[], examples: t.examples as Example[] }
}
export const sizeOf = (design: Design, request: Request) => {
  const { files } = pickTrial(design, request)
  return { files: files.length, lines: lineCount(files) }
}
const callers: Record<string, string> = {
  'reservations_controller.rb': '本人の画面',
  'host_reservations_controller.rb': '主催者の代理入力',
  'roster_registration.rb': 'CSVのインポート',
  'api_reservations_controller.rb': 'API',
  'kiosk_reservations_controller.rb': '会場の受付端末',
}
export const notices: Record<string, string> = {
  'booking_notice.rb': '通知を選ぶ',
  'web_notice.rb': '本人が申し込んだときの通知',
  'host_notice.rb': '主催者が登録したときの通知',
  'roster_notice.rb': 'CSVをインポートしたときの通知',
  'no_notice.rb': '通知しない',
  'kiosk_notice.rb': '受付端末から申し込んだときの通知',
}
export const paths: Record<string, string> = {
  ...Object.fromEntries(Object.keys(notices).map((f) => [f, 'app/models/' + f])),
  'reservations_controller.rb': 'app/controllers/reservations_controller.rb',
  'host_reservations_controller.rb': 'app/controllers/host/reservations_controller.rb',
  'kiosk_reservations_controller.rb': 'app/controllers/host/kiosk_reservations_controller.rb',
  'api_reservations_controller.rb': 'app/controllers/api/v1/reservations_controller.rb',
  'roster_registration.rb': 'app/models/roster_registration.rb',
  'reservation.rb': 'app/models/reservation.rb',
}
export interface FileBox {
  file: string
  name: string
  change?: string
}
/** 設計案のファイルを役割ごとの列に分け、変更したものに行数を付ける。 */
export function fileMap(design: Design, request: Request): { title: string; files: FileBox[] }[] {
  const { files } = pickTrial(design, request)
  const all = [...records.designs[design], ...files.map((f) => f.file)]
  const box = (names: Record<string, string>) =>
    Object.keys(names)
      .filter((f) => all.includes(f))
      .map((file) => {
        const s = files.find((f) => f.file === file)
        return { file, name: names[file], change: s && `+${s.added}　−${s.removed}` }
      })
  return [
    { title: '呼び出し元', files: box(callers) },
    { title: '予約の受付', files: [{ file: 'booking_intake.rb', name: '予約の受付処理' }, ...box({ 'reservation.rb': '予約のモデル' })] },
    { title: '通知', files: box(notices) },
  ]
}
export function describeDesign(design: Design, request: Request) {
  const { files, lines } = sizeOf(design, request)
  const { examples } = pickTrial(design, request)
  const passed = `RSpecのテストは${examples.length}件中${examples.filter((e) => e.passed).length}件が成功しました。`
  return request === 'none' ? passed : `${files}個のファイルで${lines}行を変更しました。${passed}`
}
export const sizeRows = requests.slice(1).map((r) => [
  r.label,
  ...designs.map((d) => {
    const { files, lines } = sizeOf(d.value, r.value)
    return `${files}ファイル、${lines}行`
  }),
])

/* 通知の送信先 */
export const targets = [
  { value: 'smtp', label: 'SMTPサーバー' },
  { value: 'stopped', label: '停止中のSMTPサーバー' },
  { value: 'screen', label: 'ターミナル' },
  { value: 'list', label: '配列' },
] as const
export type Target = (typeof targets)[number]['value']
export const pickSending = (target: Target) => records.sending.find((s) => s.target === target)!
export const passing: Record<Target, string> = {
  smtp: 'BookingNotice.deliver(ticket)',
  stopped: 'BookingNotice.deliver(ticket)',
  screen: 'BookingNotice.deliver(ticket, mailbox: ScreenMailbox.new)',
  list: 'BookingNotice.deliver(ticket, mailbox: ListMailbox.new)',
}
export function sendingRows(target: Target) {
  const s = pickSending(target)
  const none = 'なし'
  return [
    ['予約のテーブル', `森さんの予約 ${s.booked}件`],
    ['SMTPサーバーに届いた内容', s.smtp.join('、').replace(/\n+/g, '　') || none],
    ['ターミナルの出力', s.screen.join('、') || none],
    ['配列の内容', s.list.map((l) => l.join('　')).join('、') || none],
    ['呼び出し元に伝わった例外', s.error?.split(':')[0] ?? none],
  ]
}
export const specRows = (['inside', 'injected'] as const).map((way) => {
  const [before, after] = records.specs.filter((s) => s.way === way)
  const say = (s: { passed: boolean }) => (s.passed ? '成功' : '失敗')
  return [way === 'inside' ? 'メソッドの中で作る' : '引数で受け取る', `${before.setup}行`, say(before), say(after)]
})

/* 今後の仕様変更 */
export type Plan = Record<Exclude<Request, 'none'>, number>
export const planTotal = (design: Design, plan: Plan) =>
  requests.slice(1).reduce(
    (sum, { value }) => {
      const one = sizeOf(design, value)
      const n = plan[value as keyof Plan]
      return { files: sum.files + one.files * n, lines: sum.lines + one.lines * n }
    },
    { files: 0, lines: 0 },
  )
export function smallest(plan: Plan) {
  const totals = designs.map((d) => ({ name: d.label.slice(0, 2), ...planTotal(d.value, plan) }))
  const least = (key: 'files' | 'lines') => {
    const min = Math.min(...totals.map((t) => t[key]))
    return totals.filter((t) => t[key] === min).map((t) => t.name)
  }
  return { files: least('files'), lines: least('lines') }
}
