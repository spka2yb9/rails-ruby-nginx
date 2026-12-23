import alb from '../../../examples/alb_log/records.json'
import { apps, booking, callers, clock, firstId, impactAt, minuteOf, pageTrouble, spanOf, timeOf, views, type App } from './timeline'

export { alb }
const pick = <T extends string>(values: readonly (readonly [T, string])[]) => values.map(([value, label]) => ({ value, label }))

/* 第1節 事実と推測 */
export type Time = '12:05' | '12:14' | '12:16' | '12:22'
export const times = (['12:05', '12:14', '12:16', '12:22'] as const).map((value) => ({ value, label: clock(value) }))
export type Claim = 'fail' | 'double' | 'load' | 'only'
export const claims = pick<Claim>([
  ['fail', '申し込みに失敗している'],
  ['double', '500円が2回引かれる'],
  ['load', 'アクセスが多すぎて落ちた'],
  ['only', 'app02だけで起きている'],
])
/** その時刻までに届いた記録を、届いた順に並べる。 */
export const received = (time: Time) =>
  pageTrouble
    .map((m) => ({ ...m, known: m.known ?? m.at }))
    .filter((m) => m.known <= time)
    .sort((a, b) => minuteOf(a.known) - minuteOf(b.known))

export type Sign = 'for' | 'against' | 'guess'
export const signNames: Record<Sign, string> = { for: '裏付ける記録', against: '反する記録', guess: '推測' }
interface Reading {
  signs: Record<string, Sign>
  /** 時刻ごとの判断。書いてある時刻から、次の時刻の前まで使う。 */
  steps: [Time, 'unknown' | 'yes' | 'no', string][]
}
const readings: Record<Claim, Reading> = {
  fail: {
    signs: { ito: 'for', watch: 'against', aoki: 'against', mori: 'against', match: 'against' },
    steps: [
      ['12:05', 'unknown', '伊藤さんが見た画面だけでは、予約が保存されたかは分かりません。'],
      ['12:14', 'unknown', '青木さんと森さんの予約は保存されています。ほかの人は、まだ調べていません。'],
      ['12:16', 'unknown', '申し込みには成功のレスポンスを返しています。保存された予約は、まだ調べていません。'],
      ['12:22', 'no', '500を受け取った104人全員の予約が確定しています。'],
    ],
  },
  double: {
    signs: { match: 'against' },
    steps: [
      ['12:05', 'unknown', '支払いについての記録は、まだ1つもありません。'],
      ['12:14', 'unknown', '青木さんの2回目の申し込みはエラーになりました。支払いの記録は、まだ調べていません。'],
      ['12:16', 'unknown', 'ロードバランサーのログには、支払いの件数が残りません。'],
      ['12:22', 'no', '支払いは1人500円ずつで、2回引かれた人はいません。'],
    ],
  },
  load: {
    signs: { guess: 'guess', watch: 'against', count: 'against' },
    steps: [
      ['12:05', 'unknown', '申し込みの成功率もレスポンスタイムも、目標の範囲内です。'],
      ['12:14', 'unknown', '会話に出てきた推測です。裏付ける記録は、まだありません。'],
      ['12:16', 'no', '500を返したのはapp02だけです。ほかの2台は、同じ画面を表示しています。'],
    ],
  },
  only: {
    signs: { count: 'for' },
    steps: [
      ['12:05', 'unknown', 'どのサーバーがエラーを返したかは、まだ調べていません。'],
      ['12:16', 'yes', `12時15分までの${impactAt('12:15').errors}件の500は、すべてapp02が返しました。`],
    ],
  },
}
export const stateNames = { unknown: '未確認', yes: '確認済み', no: '事実と違う' } as const
export function judge(claim: Claim, time: Time) {
  const { signs, steps } = readings[claim]
  const [, state, text] = steps.filter(([from]) => from <= time).at(-1)!
  return { signs, state, text }
}

/* 第2節 影響の数え方 */
export type Way = 'asked' | 'errors' | 'people' | 'unseen'
export const ways = pick<Way>([
  ['asked', '問い合わせた人'],
  ['errors', '500の件数'],
  ['people', '500を受け取った人'],
  ['unseen', '完了画面を見ていない人'],
])
export const lastMinute = spanOf('12:00', timeOf('stop'))
export const timeAfter = (minutes: number) => `12:${String(minutes).padStart(2, '0')}`
const asked = (time: string) =>
  (Object.keys(callers) as (keyof typeof callers)[]).filter((key) => timeOf(key) <= time).map((key) => callers[key])
/** 300件の予約を1マスずつ表す。数字は、その予約番号で500を受け取った回数。 */
export function crowd(minutes: number) {
  const seen = views.filter((v) => v.second < minutes * 60)
  const contacted = asked(timeAfter(minutes)) as number[]
  return Array.from({ length: booking.capacity }, (_, i) => {
    const id = firstId + i
    const mine = seen.filter((v) => v.id === id)
    const errors = mine.filter((v) => v.status === 500).length
    return { id, errors, shown: mine.some((v) => v.status === 200), asked: contacted.includes(id) }
  })
}
export type Seat = ReturnType<typeof crowd>[number]
export const counted: Record<Way, (s: Seat) => boolean> = {
  asked: (s) => s.asked,
  errors: (s) => s.errors > 0,
  people: (s) => s.errors > 0,
  unseen: (s) => s.errors > 0 && !s.shown,
}
export function measure(way: Way, minutes: number) {
  const seats = crowd(minutes)
  const { errors, people } = impactAt(timeAfter(minutes))
  const value = way === 'errors' ? errors : seats.filter(counted[way]).length
  const text = {
    asked: `問い合わせた人は${value}人です。500を受け取った${people}人のうち、${people - value}人はまだ連絡していません。`,
    errors: `500は${value}件です。同じ人が再読み込みした分も含むので、人数より${value - people}多くなります。`,
    people: `${value}人が500を1回以上受け取りました。3台のうち1台に転送された人です。`,
    unseen: `${value}人は、まだ完了画面を見ていません。残りの${people - value}人は、再読み込みでほかのサーバーに転送されました。`,
  }[way]
  return { value, text }
}
/** ログの1行を、読む項目だけに分ける。番号は、スペースで区切ったときの順番。 */
export const logFields = () => {
  const cells = alb.line.split(' ')
  return (
    [
      [2, 'レスポンスを返した時刻（UTC）'],
      [5, '転送先のサーバー。10.0.1.12はapp02のIPアドレス'],
      [9, 'ロードバランサーが返したステータスコード'],
      [13, 'リクエストのメソッド。前に引用符が付いている'],
      [14, 'リクエストのURL'],
    ] as const
  ).map(([n, note]) => [String(n), cells[n - 1], note])
}
export const severities = [
  ['SEV1', '申し込みができない。予約や支払いの記録が失われた。個人情報が漏れたおそれがある', '責任者も含めて全員に電話する', '20分ごと'],
  ['SEV2', '一部の人が、申し込みの結果や予約の内容を確認できない', '調査と連絡の担当者に電話する', '90分ごと'],
  ['SEV3', '別の方法で操作できる。表示の崩れなど', 'オンコール担当が営業時間内に対応する', '必要なときだけ'],
]

/* 第3節 分担のシミュレーション */
export type Plan = 'solo' | 'pair' | 'direct' | 'trio'
export const plans = pick<Plan>([
  ['solo', '1人ですべて'],
  ['pair', '2人（調査と連絡）'],
  ['direct', '3人、質問は調査担当へ'],
  ['trio', '3人、質問は指揮担当へ'],
])
const jobs = {
  declare: { label: '対応の開始を連絡する', minutes: 2 },
  count: { label: 'ログを集計する', minutes: 4 },
  remove: { label: 'app02を転送先から外す', minutes: 3 },
  check: { label: '500が止まったか確認する', minutes: 2 },
  match: { label: '予約と支払いを照合する', minutes: 1 },
  reply: { label: '問い合わせに返信する', minutes: 4 },
  draft: { label: 'お知らせの文を書く', minutes: 6 },
  post: { label: '確認して掲載する', minutes: 2 },
} as const
export type Job = keyof typeof jobs
const probe: Job[] = ['count', 'remove', 'check', 'match']
const voice: Job[] = ['reply', 'draft', 'post']
const crews: Record<Plan, { name: string; jobs: Job[]; asked?: true }[]> = {
  solo: [{ name: 'オンコール担当', jobs: ['declare', ...probe, ...voice], asked: true }],
  pair: [
    { name: '調査担当（指揮も兼ねる）', jobs: ['declare', ...probe] },
    { name: '連絡担当', jobs: voice, asked: true },
  ],
  direct: [
    { name: '指揮担当', jobs: ['declare'] },
    { name: '調査担当', jobs: probe, asked: true },
    { name: '連絡担当', jobs: voice },
  ],
  trio: [
    { name: '指揮担当', jobs: ['declare'], asked: true },
    { name: '調査担当', jobs: probe },
    { name: '連絡担当', jobs: voice },
  ],
}
/** 「いつ直りますか」という質問が届く時刻と相手 */
export const questions = [
  { at: '12:14', who: '問い合わせ担当' },
  { at: '12:16', who: '主催者' },
  { at: '12:18', who: '営業担当' },
  { at: '12:20', who: '開発の責任者' },
]
export const questionMinutes = 2
export const startAt = minuteOf(timeOf('support'))

export interface Shift {
  key: Job | 'question'
  label: string
  from: number
  to: number
}
/** 1分ずつ進める。質問が届いたら、今の作業を止めて先に対応する。 */
export function schedule(plan: Plan) {
  const done = new Map<Job, number>()
  const crew = crews[plan].map((p) => ({
    name: p.name,
    queue: p.jobs.map((key) => ({ key, left: jobs[key].minutes as number })),
    calls: p.asked ? [...questions] : [],
    caller: '',
    busy: 0,
    shifts: [] as Shift[],
  }))
  for (let now = startAt; crew.some((p) => p.queue.length); now++) {
    const finished: Job[] = []
    for (const person of crew) {
      if (!person.busy && person.calls.length && minuteOf(person.calls[0].at) <= now) {
        person.caller = person.calls.shift()!.who
        person.busy = questionMinutes
      }
      const job = person.queue[0]
      if (!person.busy && (!job || (job.key === 'post' && !((done.get('match') ?? Infinity) <= now)))) continue
      const key = person.busy ? 'question' : job.key
      const last = person.shifts.at(-1)
      if (last?.key === key && last.to === now && (key !== 'question' || person.busy < questionMinutes)) last.to++
      else person.shifts.push({ key, label: key === 'question' ? `${person.caller}に状況を説明する` : jobs[key].label, from: now, to: now + 1 })
      if (person.busy) person.busy--
      else if (!--job.left) {
        person.queue.shift()
        finished.push(job.key)
      }
    }
    for (const key of finished) done.set(key, now + 1)
  }
  return { crew: crew.map(({ name, shifts }) => ({ name, shifts })), removed: done.get('remove')!, posted: done.get('post')! }
}
export const hourOf = (minute: number) => `${Math.floor(minute / 60)}:${String(minute % 60).padStart(2, '0')}`

/* 第4節 暫定対応 */
export type Trouble = 'page' | 'post' | 'paid'
export const troubles = pick<Trouble>([
  ['page', '完了画面だけが失敗'],
  ['post', 'app02で申し込みも失敗'],
  ['paid', '3台とも支払い後の保存が失敗'],
])
export type Action = 'keep' | 'remove' | 'stop'
export const actions = pick<Action>([
  ['keep', 'そのまま原因を調べる'],
  ['remove', 'app02を転送先から外す'],
  ['stop', '受付を止める'],
])
export interface Serving {
  name: App
  pool: boolean
  post: boolean | null
  page: boolean
}
export function serve(trouble: Trouble, action: Action): Serving[] {
  return apps.map((name) => ({
    name,
    pool: !(action === 'remove' && name === 'app02'),
    post: action === 'stop' ? null : trouble === 'paid' ? false : trouble === 'post' ? name !== 'app02' : true,
    page: trouble === 'paid' || name !== 'app02',
  }))
}
const outcomes: Record<Trouble, Record<Action, [boolean, string, string, string]>> = {
  page: {
    keep: [false, '完了画面を開く人の約3人に1人', 'いない', '予約は保存されていても、結果を確認できない人が増え続けます。'],
    remove: [true, 'いない', 'いない', '新しい500は止まります。app02は動いたままなので、原因を続けて調べられます。'],
    stop: [false, '完了画面を開く人の約3人に1人', '新しく申し込む全員', '正常な申し込みを止めたうえに、完了画面の500は続きます。'],
  },
  post: {
    keep: [false, '申し込む人の約3人に1人', 'app02に転送された人', '申し込めない人が増え続けます。'],
    remove: [true, 'いない', 'いない', '残りの2台で受付を続けられます。'],
    stop: [false, '完了画面を開く人の約3人に1人', '新しく申し込む全員', '申し込みの失敗は止まりますが、正常な2台の受付も止まり、完了画面の500は続きます。'],
  },
  paid: {
    keep: [false, '申し込む人の全員', '全員', '500円を支払ったのに予約がない人が増え続けます。'],
    remove: [false, '申し込む人の全員', '全員', 'app01とapp03でも同じ失敗が続きます。'],
    stop: [true, 'いない', '新しく申し込む全員', '新しい支払いが止まります。支払い済みの人の予約と返金を調べます。'],
  },
}
export function outcome(trouble: Trouble, action: Action) {
  const [ok, hurt, blocked, text] = outcomes[trouble][action]
  return { ok, text, rows: [['新しくエラーになる人', hurt], ['申し込めない人', blocked]] }
}

/* 第5節 最初のお知らせ */
export type PostTime = '12:17' | '12:24'
export const postTimes = [
  { value: '12:17' as const, label: '12時17分（照合の前）' },
  { value: '12:24' as const, label: '12時24分（照合の後）' },
]
export type Item = 'what' | 'state' | 'todo' | 'check' | 'next' | 'contact' | 'cause'
export const items: { key: Item; label: string; text: Record<PostTime, string> }[] = [
  {
    key: 'what',
    label: '起きていること',
    text: {
      '12:17': '流星群の観測会の予約完了画面を開くと、エラーが表示されることがあります。現在、対応しています。',
      '12:24': '12時から12時19分まで、流星群の観測会の予約完了画面でエラーが表示されることがありました。現在は表示できます。',
    },
  },
  {
    key: 'state',
    label: '予約と支払いの状態',
    text: {
      '12:17': '予約とお支払いが完了しているかは、確認しています。',
      '12:24': 'エラーが表示された方の予約は、すべて完了しています。お支払いは1人500円のみです。',
    },
  },
  {
    key: 'todo',
    label: 'してほしいこと',
    text: {
      '12:17': '確認が終わるまで、もう一度申し込まずにお待ちください。',
      '12:24': 'もう一度申し込む必要はありません。',
    },
  },
  {
    key: 'check',
    label: '自分で確認する方法',
    text: {
      '12:17': '予約確認メールが届いている方の予約は、完了しています。',
      '12:24': '予約の内容は、予約確認メールか完了画面で確認できます。',
    },
  },
  {
    key: 'next',
    label: '次のお知らせの時刻',
    text: {
      '12:17': '次のお知らせは、12時30分までに掲載します。',
      '12:24': '原因を調べています。エラーが表示された方には、13時30分までにメールでもお知らせします。',
    },
  },
  {
    key: 'contact',
    label: '問い合わせ先',
    text: { '12:17': 'お問い合わせ　support@events.example.com', '12:24': 'お問い合わせ　support@events.example.com' },
  },
  {
    key: 'cause',
    label: '原因の推測',
    text: { '12:17': 'アクセスの集中が原因とみられます。', '12:24': 'アクセスの集中が原因とみられます。' },
  },
]
const wants: { who: string; asks: [Item, string][] }[] = [
  {
    who: '伊藤さん',
    asks: [
      ['what', '自分が見たエラーのことなのか'],
      ['state', '予約できているか'],
      ['check', '自分の予約をどこで確認できるか'],
    ],
  },
  {
    who: '青木 葵さん',
    asks: [
      ['state', '500円が2回引かれるか'],
      ['todo', 'もう一度申し込んだほうがよいか'],
      ['contact', 'どこに相談できるか'],
    ],
  },
  {
    who: '主催者',
    asks: [
      ['what', '参加者に何と説明すればよいか'],
      ['next', 'いつまで待てば詳しいことが分かるか'],
    ],
  },
]
/** お知らせを読んだ後に残る疑問 */
export function doubts(time: PostTime, keys: readonly Item[]) {
  return wants.map(({ who, asks }) => ({
    who,
    left: asks.flatMap(([key, text]) => {
      if (!keys.includes(key)) return [text]
      return key === 'state' && time === '12:17' ? [`${text}（${keys.includes('next') ? '12時30分までに分かる' : 'いつ分かるかも不明'}）`] : []
    }),
  }))
}
export function noticeResult(time: PostTime, keys: readonly Item[]) {
  if (keys.includes('cause'))
    return { ok: false, text: 'アクセスの集中が原因だという推測は、12時16分の記録と合いません。後で訂正が必要になります。' }
  const left = doubts(time, keys).flatMap((d) => d.left)
  const missing = left.filter((t) => !t.includes('12時30分までに分かる'))
  if (missing.length) return { ok: false, text: `読んだ後も、${missing.length}つの疑問が残ります。` }
  return time === '12:17'
    ? { ok: true, text: '予約と支払いの結果はまだ伝えられませんが、いつ分かるかは伝わります。' }
    : { ok: true, text: '予約できていることと、次にすることが3人に伝わります。' }
}
