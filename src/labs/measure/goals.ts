import source from '../../../examples/goals/requests.json'

/* レスポンスタイムの分布 */
export const receptions = [
  { value: 'stars', label: '天体観測会' },
  { value: 'photo', label: '写真教室' },
] as const
export type Reception = (typeof receptions)[number]['value']
export const waitsOf = (id: Reception) => source.waits.find((w) => w.id === id)!.ms
export const average = (ms: number[]) => ms.reduce((n, v) => n + v, 0) / ms.length
export const sorted = (ms: number[]) => [...ms].sort((a, b) => a - b)
/** 短い順に並べたときの何件目を選ぶか。1から数える。 */
export const rankOf = (size: number, percent: number) => Math.ceil((size * percent) / 100)
export const percentile = (ms: number[], percent: number) => sorted(ms)[rankOf(ms.length, percent) - 1]
export const seconds = (ms: number) => (ms / 1000).toFixed(1) + '秒'
/** 20件を、届いた順に2台のサーバーへ交互に割り当てる。 */
export const byServer = (ms: number[]) => [0, 1].map((n) => ms.filter((_, i) => i % 2 === n))

/* 成功率の計算 */
export const places = [
  { value: 'balancer', label: 'ロードバランサー' },
  { value: 'rails', label: 'Rails' },
] as const
export type Place = (typeof places)[number]['value']
export const targets = [
  { value: 'all', label: 'すべて' },
  { value: 'booking', label: '予約の申し込みだけ' },
] as const
export type Target = (typeof targets)[number]['value']
export const goods = [
  { value: 'done', label: '200と303だけ' },
  { value: 'answered', label: '409と422も含める' },
  { value: 'soon', label: 'さらに2秒以内' },
] as const
export type Good = (typeof goods)[number]['value']
export type Verdict = 'good' | 'bad' | 'out'
export const verdictNames: Record<Verdict, string> = { good: '成功', bad: '失敗', out: '対象外' }
export function countLines(place: Place, target: Target, good: Good) {
  const rows = source.lines.map((l) => {
    const status = place === 'balancer' ? l.status : l.rails
    const inside = status !== null && (target === 'all' || l.method === 'POST')
    const fine =
      [200, 303].includes(status ?? 0) || (good !== 'done' && [409, 422].includes(status ?? 0))
    /** Nginxが504を返した後も、Railsは処理を続けた */
    const ms = (place === 'rails' && l.rails_ms) || l.ms
    const verdict: Verdict = !inside ? 'out' : fine && (good !== 'soon' || ms <= 2000) ? 'good' : 'bad'
    return { ...l, ms, shown: status, verdict }
  })
  const total = rows.filter((r) => r.verdict !== 'out').length
  const fine = rows.filter((r) => r.verdict === 'good').length
  return { rows, total, fine, rate: fine / total }
}
export const percent = (rate: number, digits = 1) => (rate * 100).toFixed(digits) + '%'

/* エラーバジェット。SLOは1000分率で持つ。 */
export const goalChoices = [
  { value: '990', label: '99%' },
  { value: '995', label: '99.5%' },
  { value: '999', label: '99.9%' },
] as const
export type Goal = (typeof goalChoices)[number]['value']
export const errorBudget = (total: number, goal: Goal) => Math.floor((total * (1000 - Number(goal))) / 1000)
export const hours = [
  { value: 'noon', label: '受付開始の12時' },
  { value: 'night', label: '夜中の3時' },
] as const
export type Hour = (typeof hours)[number]['value']
/** 1分間に届く申し込みの件数（仮定） */
export const arriving: Record<Hour, number> = { noon: 120, night: 0.2 }
/** 停止する前に起きていた失敗の件数（仮定） */
export const alreadyFailed = 10
export function spend(total: number, goal: Goal, hour: Hour, minutes: number) {
  const allowed = errorBudget(total, goal)
  const failed = Math.round(arriving[hour] * minutes)
  return { allowed, failed, left: allowed - alreadyFailed - failed }
}

/* アラートの条件。12時間を1分ずつ計算する。 */
export const scenes = [
  { value: 'short', label: '2分だけ増える' },
  { value: 'sudden', label: '急に増える' },
  { value: 'slow', label: '低いエラー率が続く' },
] as const
export type Scene = (typeof scenes)[number]['value']
export const rules = [
  { value: 'minute', label: '直近1分' },
  { value: 'hour', label: '直近60分' },
  { value: 'both', label: '60分と5分' },
  { value: 'pair', label: '6時間と30分も追加' },
] as const
export type Rule = (typeof rules)[number]['value']
export const alertModel = { minutes: 720, perMinute: 20, usual: 0.001, goal: 0.995, days: 28, start: 120 }
const bad: Record<Scene, { to: number; rate: number }> = {
  short: { to: 122, rate: 0.4 },
  sudden: { to: 180, rate: 0.2 },
  slow: { to: 720, rate: 0.04 },
}
export const sceneOf = (scene: Scene) => ({ from: alertModel.start, ...bad[scene] })
export const errorRates = (scene: Scene) =>
  Array.from({ length: alertModel.minutes }, (_, m) =>
    m >= alertModel.start && m < bad[scene].to ? bad[scene].rate : alertModel.usual,
  )
/** 28日間のエラーバジェット（件） */
export const monthly = Math.round(alertModel.days * 24 * 60 * alertModel.perMinute * (1 - alertModel.goal))

const recent = (rates: number[], m: number, length: number) => {
  // グラフより前の時間は、ふだんのエラー率だったとみなす。
  const seen = rates.slice(Math.max(0, m - length + 1), m + 1)
  return (seen.reduce((n, v) => n + v, 0) + (length - seen.length) * alertModel.usual) / length
}
const over = (value: number, limit: number) => value > limit - 1e-9
const fires: Record<Rule, (rates: number[], m: number) => boolean> = {
  minute: (r, m) => over(recent(r, m, 1), 0.05),
  hour: (r, m) => over(recent(r, m, 60), 0.072),
  both: (r, m) => fires.hour(r, m) && over(recent(r, m, 5), 0.072),
  pair: (r, m) => fires.both(r, m) || (over(recent(r, m, 360), 0.03) && over(recent(r, m, 30), 0.03)),
}
export function watch(scene: Scene, rule: Rule) {
  const rates = errorRates(scene)
  const on = rates.map((_, m) => fires[rule](rates, m))
  const first = on.indexOf(true)
  const last = on.lastIndexOf(true)
  const used = (to: number) => rates.slice(0, to).reduce((n, r) => n + r * alertModel.perMinute, 0) / monthly
  return {
    rates,
    on,
    /** 条件を満たした最初の1分が終わった時刻と、満たさなくなった時刻 */
    from: first < 0 ? null : first + 1,
    to: first < 0 || last === rates.length - 1 ? null : last + 1,
    usedAtStart: first < 0 ? null : used(first + 1),
    usedAll: used(rates.length),
  }
}
/** 0分を9時とした時刻 */
export const clock = (minute: number) =>
  `${String(9 + Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`
const span = (minutes: number) =>
  minutes < 60 ? `${minutes}分` : `${Math.floor(minutes / 60)}時間${minutes % 60 ? (minutes % 60) + '分' : ''}`
export function describeWatch(scene: Scene, rule: Rule) {
  const { from, to, usedAtStart, usedAll } = watch(scene, rule)
  if (from === null || usedAtStart === null)
    return `アラートは出ませんでした。${clock(alertModel.minutes)}までに、エラーバジェットの${percent(usedAll)}を使いました。`
  const delay = span(from - alertModel.start)
  const end = to === null ? `${clock(alertModel.minutes)}になっても続いています` : `${clock(to)}に止まりました`
  return `エラーが増え始めてから${delay}後の${clock(from)}にアラートが出て、${end}。アラートが出た時点で、エラーバジェットの${percent(usedAtStart)}を使っています。`
}
