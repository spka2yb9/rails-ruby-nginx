import data from '../../../examples/spike/records.json'
import { addDays, dateName, daysTo } from './calendar'
import { rails81 } from './upgrade'

export const spikeData = data

/* 目的と代替案 */
export const questions = [
  {
    id: 'reach',
    text: '席が空いて、何に困っていますか',
    column: '諦めた人への連絡',
    answer:
      '流星群の観測会は7月10日から満席でしたが、先週の終わりから18人がキャンセルしました。募集ページには残席18と表示されています。それでも、満席のときに諦めた人は、もう一度ページを開きません。',
  },
  {
    id: 'order',
    text: '空いた席は、誰から案内しますか',
    column: '案内する順番',
    answer: '先に待っていた人からです。以前、電話がつながった人から案内したら、もっと前から待っていた人から苦情が届きました。',
  },
  {
    id: 'reply',
    text: '案内した人の返事を、どのくらい待ちますか',
    column: '返事を待つ間の席',
    answer: '2日です。返事を待つ間は、ほかの人が予約できないようにしてください。',
  },
  {
    id: 'work',
    text: '主催者の作業に、1日どのくらい使えますか',
    column: '18席を案内する作業',
    answer: '受付の準備もあるので、1日30分までです。1人に連絡して記録するのに10分かかります。',
  },
] as const
export type Question = (typeof questions)[number]['id']

/** それぞれの案の結果。false は主催者の答えに合わないことを表す。 */
type Cell = readonly [text: string, fit: boolean]
export const proposals: { name: string; build: boolean; cells: Record<Question, Cell> }[] = [
  {
    name: '今の募集ページのまま、申し込みを待つ',
    build: false,
    cells: { reach: ['届かない', false], order: ['申し込んだ順', false], reply: ['案内しない', true], work: ['なし', true] },
  },
  {
    name: '席が空いたら、待っている全員にメールを送る',
    build: true,
    cells: { reach: ['届く', true], order: ['申し込んだ順', false], reply: ['取っておけない', false], work: ['なし', true] },
  },
  {
    name: '主催者が電話で連絡し、代わりに予約する',
    build: false,
    cells: { reach: ['届く', true], order: ['待っていた順', true], reply: ['取っておけない', false], work: ['3時間（6日に分ける）', true] },
  },
  {
    name: '待っている人の登録フォームと一覧を作る',
    build: true,
    cells: { reach: ['届く', true], order: ['待っていた順', true], reply: ['取っておけない', false], work: ['3時間（6日に分ける）', true] },
  },
  {
    name: '先頭の人に自動で案内し、2日過ぎたら次の人に移す',
    build: true,
    cells: { reach: ['届く', true], order: ['待っていた順', true], reply: ['2日間取っておく', true], work: ['なし', true] },
  },
]
export function compareProposals(asked: readonly Question[]) {
  const rows = proposals.map((p) => ({ ...p, fit: asked.every((q) => p.cells[q][1]) }))
  const left = rows.filter((r) => r.fit)
  return {
    rows,
    left: left.length,
    result: !asked.length
      ? '5つの案が残っています。依頼文だけでは、どの案を選べばよいか決まりません。'
      : left.length > 1
        ? `主催者の答えに合う案は${left.length}つです。`
        : `主催者の答えにすべて合う案は「${left[0].name}」です。何日で作れるかは、まだ調べていません。`,
  }
}

/* 作業日。土曜日、日曜日、祝日を除き、7月29日を1日目として数える。 */
const holidays = ['2027-08-11', '2027-09-20', '2027-09-23', '2027-10-11']
const isWorkday = (iso: string) => ![0, 6].includes(new Date(iso).getUTCDay()) && !holidays.includes(iso)
export const firstDay = '2027-07-29'
export const workdays: string[] = []
for (let d = firstDay; workdays.length < 80; d = addDays(d, 1)) if (isWorkday(d)) workdays.push(d)
/** 作業を始めてからの日数を、その作業が終わる日付にする。 */
const dateAt = (days: number) => workdays[Math.max(0, Math.ceil(days) - 1)]
const startAt = (days: number) => workdays[Math.floor(days)]

/* 作業と見積もり */
export type Days = readonly [short: number, usual: number, long: number]
type Who = '担当A' | '担当B' | '加わった担当者'
interface Task {
  id: TaskId
  who: Who
  days: Days
  needs: TaskId[]
}
export const taskNames = {
  spec: '仕様の合意',
  spike: '試作',
  form: '登録フォーム',
  list: '主催者用の一覧',
  offer: '席の案内',
  accept: '承諾の画面とメール',
  expire: '期限切れの処理',
  release: 'デプロイと確認',
} as const
export type TaskId = keyof typeof taskNames
const usual: Record<TaskId, Days> = {
  spec: [1, 2, 3],
  spike: [1, 1, 1],
  form: [1, 2, 3],
  list: [1, 2, 3],
  offer: [2, 4, 12],
  accept: [2, 3, 4],
  expire: [1, 3, 4],
  release: [1, 2, 3],
}
export type Spike = 'none' | 'mail' | 'offer'
/** 試作した後の見積もり。試作していない作業の幅は変わらない。 */
const estimate = (id: TaskId, spike: Spike): Days =>
  id === 'offer' && spike === 'offer' ? [3, 4, 6] : id === 'accept' && spike === 'mail' ? [2, 3, 3] : usual[id]

export type First = 'offer' | 'form'
/** 自動の案内までの作業。担当者は、並んだ順番に1つずつ進める。 */
export function autoTasks(spike: Spike, first: First = 'offer', extra = false): Task[] {
  const task = (id: TaskId, who: Who, needs: TaskId[]): Task => ({ id, who, needs, days: estimate(id, spike) })
  const tried: TaskId[] = spike === 'none' ? [] : ['spike']
  return [
    ...tried.map((id) => task(id, '担当A', [])),
    task('spec', '担当B', []),
    task('form', first === 'form' ? '担当A' : '担当B', ['spec', ...(first === 'form' ? tried : [])]),
    task('offer', '担当A', first === 'form' ? ['form'] : ['spec', ...tried]),
    task('accept', extra ? '加わった担当者' : '担当B', ['spec']),
    task('expire', '担当A', ['offer']),
    task('release', '担当A', ['accept', 'expire']),
  ]
}
export const listTasks: Task[] = [
  { id: 'spec', who: '担当B', needs: [], days: usual.spec },
  { id: 'form', who: '担当B', needs: ['spec'], days: usual.form },
  { id: 'list', who: '担当A', needs: ['spec'], days: usual.list },
  { id: 'release', who: '担当A', needs: ['form', 'list'], days: usual.release },
]

/* 日数を変えながら、同じ計画を2,000回計算する。乱数は作業ごとに固定し、計画だけの違いを比べられるようにする。 */
export const trials = 2000
const draws = new Map<string, number[]>()
function draw(id: string) {
  if (!draws.has(id)) {
    let seed = [...id].reduce((n, c) => Math.imul(n, 31) + c.charCodeAt(0), 75)
    const next = () => {
      seed = (seed + 0x6d2b79f5) | 0
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
    draws.set(id, Array.from({ length: trials }, next))
  }
  return draws.get(id)!
}
/** 短い、ふつう、長いの3つの値を結んだ三角形の分布から、1つの日数を選ぶ。 */
function pick([low, mode, high]: Days, u: number) {
  if (low === high) return low
  const turn = (mode - low) / (high - low)
  return u < turn ? low + Math.sqrt(u * (high - low) * (mode - low)) : high - Math.sqrt((1 - u) * (high - low) * (high - mode))
}
type Run = Partial<Record<TaskId, [start: number, end: number]>>
const lastDay = (run: Run) => Math.max(...Object.values(run).map(([, end]) => end))
function simulate(tasks: Task[], length = (t: Task, u: number) => pick(t.days, u)): Run[] {
  return Array.from({ length: trials }, (_, n) => {
    const run: Run = {}
    const free: Partial<Record<Who, number>> = {}
    for (const t of tasks) {
      const start = Math.max(free[t.who] ?? 0, 0, ...t.needs.map((id) => run[id]![1]))
      run[t.id] = [start, (free[t.who] = start + length(t, draw(t.id)[n]))]
    }
    return run
  })
}
/** 小さい順に並べたときに、全体の p の位置にある値 */
const at = (values: number[], p: number) => [...values].sort((a, b) => a - b)[Math.floor(values.length * p)]
export const percent = (share: number) => (share >= 0.995 ? '99%以上' : share < 0.005 ? '1%未満' : `${Math.round(share * 100)}%`)
const within = (ends: number[], limit: number) => ends.filter((e) => e <= limit).length / ends.length

/** 終わる日ごとの割合と、公開の期限に間に合う確率を求める。 */
export function finishDates(spike: Spike) {
  const limit = events.night.limit
  const ends = simulate(autoTasks(spike)).map(lastDay)
  const share = within(ends, limit)
  const [half, most] = [at(ends, 0.5), at(ends, 0.85)].map(dateAt)
  const bars = workdays.slice(6, 23).map((date, i) => {
    const day = i + 7
    return { date, late: day > limit, share: ends.filter((e) => Math.ceil(e) === day).length / trials }
  })
  return {
    bars,
    share,
    half,
    most,
    rows: autoTasks(spike).map((t) => ({ ...t, changed: t.id === 'spike' || t.days !== usual[t.id] })),
    result: `${dateName(events.night.deadline)}までに終わる確率は${percent(share)}です。終わる確率が50%を超えるのは${dateName(half)}、85%を超えるのは${dateName(most)}です。`,
  }
}
/** 「ふつう」の日数だけを足した場合に終わる日と、その日までに終わる確率 */
export function usualOnly(spike: Spike) {
  const tasks = autoTasks(spike)
  const days = lastDay(simulate(tasks, (t) => t.days[1])[0])
  return { days, date: dateAt(days), share: within(simulate(tasks).map(lastDay), days) }
}

/* 開催日ごとの計画 */
const limitOf = (deadline: string) => workdays.filter((d) => d <= deadline).length
const event = (name: string, date: string, deadline: string, reason: string) => ({ name, date, deadline, reason, limit: limitOf(deadline) })
export const events = {
  meteor: event('流星群の観測会', '2027-08-12', '2027-08-04', '空いている18席に1日3人ずつ連絡し、返事を2日待てる日'),
  night: event('夜の天体観測会', '2027-08-21', '2027-08-16', '返事を2日ずつ待って、2人まで順番に案内できる日'),
  moon: event('月の観測会', '2027-09-18', '2027-09-13', '返事を2日ずつ待って、2人まで順番に案内できる日'),
}
export type EventId = keyof typeof events
export type Scope = 'list' | 'auto' | 'switch'
export interface Plan {
  event: EventId
  scope: Scope
  first: First
  extra: boolean
  /** 切り替えを判断する日が、公開の期限の何作業日前か */
  before: number
}
export const judgeRange = (id: EventId) => Math.min(9, events[id].limit - 1)
export const judgeDate = (id: EventId, before: number) => workdays[events[id].limit - before - 1]

/** アップグレードから1人移した日数の半分だけ、残った人の作業が延びる。 */
export function upgradeEnd(from: string, to: string) {
  const lent = workdays.filter((d) => d >= from && d <= to).length
  const end = workdays[limitOf(rails81.security) - 1 + Math.ceil(lent / 2)]
  return { end, exposed: daysTo(rails81.security, end) }
}
const upgradeNote = (from: string, to: string) => {
  const { end, exposed } = upgradeEnd(from, to)
  return `アップグレードは${dateName(end)}に終わり、10月11日からの${exposed}日間はRails 8.1のセキュリティ修正を受け取れません。`
}

export function planRelease({ event: id, scope, first, extra, before }: Plan) {
  const { limit, deadline } = events[id]
  const tasks = scope === 'list' ? listTasks : autoTasks('offer', first, extra)
  const runs = simulate(tasks)
  const judge = limit - before
  const [list, release] = [draw('list'), draw('release')]
  const ended = runs.map((run, n) => {
    if (scope === 'list') return lastDay(run) <= limit ? 'list' : 'late'
    if (scope === 'auto' || run.offer![1] <= judge) return lastDay(run) <= limit ? 'auto' : 'late'
    const ready = Math.max(judge + pick(usual.list, list[n]), run.form![1])
    return ready + pick(usual.release, release[n]) <= limit ? 'list' : 'late'
  })
  const share = (kind: 'auto' | 'list' | 'late') => ended.filter((e) => e === kind).length / trials
  const shares = { auto: share('auto'), list: share('list'), late: share('late') }
  const until = `${dateName(deadline)}までに`
  return {
    shares,
    rows: tasks.map((t) => {
      const [starts, ends] = [0, 1].map((i) => runs.map((r) => r[t.id]![i]))
      return { ...t, name: taskNames[t.id], from: startAt(at(starts, 0.5)), to: addDays(dateAt(at(ends, 0.5)), 1) }
    }),
    fit: shares.late < 0.2,
    result:
      (scope === 'list'
        ? `${until}登録フォームと一覧を公開できる確率は${percent(shares.list)}です。`
        : scope === 'auto'
          ? `${until}自動の案内を公開できる確率は${percent(shares.auto)}です。間に合わなかったときに公開できるものはありません。`
          : `${until}自動の案内を公開できる確率は${percent(shares.auto)}、登録フォームと一覧を公開する確率は${percent(shares.list)}、どちらも間に合わない確率は${percent(shares.late)}です。`) +
      (extra && scope !== 'list' ? upgradeNote('2027-08-02', deadline) : ''),
  }
}

/* 8月4日の時点での見直し */
export const today = '2027-08-04'
export const progress: { id: TaskId; spent?: number; state: string }[] = [
  { id: 'spec', spent: 3, state: '終わった' },
  { id: 'spike', spent: 1, state: '終わった' },
  { id: 'form', spent: 2, state: '終わった' },
  { id: 'offer', state: '2日たった。4件のテストのうち1件が成功' },
  { id: 'accept', state: 'まだ始めていない' },
  { id: 'expire', state: 'まだ始めていない' },
  { id: 'release', state: 'まだ始めていない' },
]
const finished = progress.filter((p) => p.spent)
export const spent = finished.reduce((n, p) => n + p.spent!, 0)
export const planned = finished.reduce((n, p) => n + estimate(p.id, 'offer')[1], 0)
export const usualDays = (id: TaskId) => estimate(id, 'offer')[1]

export type Measure = 'feeling' | 'record'
export type Action = 'keep' | 'extra' | 'split' | 'list'
export function replan(measure: Measure, action: Action) {
  const [done, limit] = [limitOf(today), events.night.limit]
  const rate = measure === 'record' ? spent / planned : 1
  const all = autoTasks('offer').filter((t) => !finished.some((p) => p.id === t.id))
  const left =
    action === 'list'
      ? listTasks.filter((t) => t.id === 'list' || t.id === 'release')
      : all.filter((t) => action !== 'split' || t.id !== 'expire').map((t) => (action === 'extra' && t.id === 'expire' ? { ...t, who: '加わった担当者' as const } : t))
  const known = new Set(left.map((t) => t.id))
  const runs = simulate(
    left.map((t) => ({ ...t, needs: t.needs.filter((id) => known.has(id)) })),
    (t, u) => {
      const days = pick(t.days, u)
      if (t.id !== 'offer') return days * rate
      return measure === 'record' ? Math.max(1, days * rate - 2) : days * 0.2
    },
  )
  const share = within(runs.map(lastDay), limit - done)
  const basis = measure === 'record' ? `終わった作業は見積もりの${rate}倍の日数でした。残りも同じだと仮定すると、` : '「8割終わった」という報告から計算すると、'
  const change = {
    keep: '',
    extra: upgradeNote('2027-08-05', events.night.deadline),
    split: '期限を過ぎた人から次の人に案内を移す操作は、主催者が行います。',
    list: '空いた席の連絡は、主催者が行います。',
  }[action]
  return { share, result: `${basis}8月16日までに公開できる確率は${percent(share)}です。${change}` }
}

/** 主催者に送るメール。確率は計算した値を使う。 */
export function letterFor(measure: Measure, action: Action) {
  const { share } = replan(measure, action)
  const body =
    measure === 'feeling'
      ? ['キャンセル待ちの開発の進み具合をお知らせします。', '席の案内は8割ほど終わりました。順調に進んでいて、8月16日に公開する予定です。']
      : [
          'キャンセル待ちの開発の進み具合をお知らせします。',
          '終わったこと\n登録フォームが終わりました。席の案内は、確認する4件のテストのうち1件が成功しています。',
          `見込み\n${{ keep: 'このまま進めると、', extra: '担当者を1人増やしても、', split: '下のお願いを引き受けていただければ、', list: '下のお願いを引き受けていただければ、' }[action]}8月16日までに公開できる見込みは${percent(share)}です。`,
          ...(action === 'split'
            ? [
                '決めていただきたいこと\n返事の期限を過ぎた人から次の人へ案内を移す操作を、9月の公開までは主催者の画面のボタンで行っていただけないでしょうか。1日1回、1分ほどで終わります。',
                '間に合わない場合\n8月10日の時点で席の案内が終わっていなければ、8月21日は電話での連絡をお願いします。その場合は、8月10日のうちにお知らせします。',
              ]
            : action === 'list'
              ? ['決めていただきたいこと\n8月21日は登録フォームと一覧だけを公開し、空いた席の連絡は主催者にお願いできないでしょうか。1人につき10分ほどかかります。']
              : ['決めていただきたいこと\n今回はありません。']),
          `${action === 'split' || action === 'list' ? 'この進め方でよいか、8月5日の17時までにお返事をください。' : ''}次の進み具合は8月6日にお知らせします。`,
        ]
  return { from: '予約サービスの開発チーム', to: ['夜の天体観測会の主催者'], subject: 'キャンセル待ちの進み具合（8月4日）', body: body.join('\n\n') }
}
