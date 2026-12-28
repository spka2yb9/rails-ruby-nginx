import records from '../../../examples/load/records.json'
import type { BarRow } from '../../components/Lab'
import { percent } from './goals'
import { JOB, SPARE } from '../waiting/pool'

export const loadData = records
export const count = (n: number) => Math.round(n).toLocaleString('ja-JP')
export const took = (n: number) => (n < 10 ? n.toFixed(2) : n.toFixed(1)) + '秒'
/** 目標に届いていない割合が、丸めで99.0%と表示されないように切り捨てる。 */
export const share = (rate: number) => percent(Math.floor(rate * 1000 + 1e-6) / 1000)

/* 負荷試験の結果 */
export interface Run {
  sent: number
  refused: number
  good: number
  p50: number
  p95: number
  max: number
  throughput: number
  line: number[][]
}
export const sendings = [
  { value: 'open', label: '一定の間隔で送る' },
  { value: 'closed', label: 'レスポンスを待ってから次を送る' },
] as const
export type Sending = (typeof sendings)[number]['value']
export const levelsOf = (way: Sending) =>
  Object.keys(records[way]).map((value) => ({ value, label: way === 'open' ? `1秒に${value}件` : `${value}人` }))
export const runOf = (way: Sending, level: string) => (records[way] as Record<string, Run>)[level]
export const runRows = (way: Sending) =>
  levelsOf(way).map(({ value, label }) => {
    const r = runOf(way, value)
    return [label, `${r.throughput}件`, took(r.p50), took(r.p95), share(r.good / r.sent)]
  })
export function describeRun(way: Sending, level: string) {
  const r = runOf(way, level)
  if (way === 'closed')
    return `${level}人が4秒間、レスポンスを受け取るたびに次の申し込みを送りました。1秒に処理したのは${r.throughput}件、p95は${took(r.p95)}です。`
  const speed = `1秒に${level}件の申し込みを8秒間送りました。1秒に処理したのは${r.throughput}件、p95は${took(r.p95)}です。`
  return Number(level) > r.throughput ? `${speed}後に送った申し込みほど、時間がかかっています。` : speed
}
/** 同じイベントの申し込みを1秒に何件処理できるか。行ロックを保持する時間から計算する。 */
export const lockLimit = Math.floor(1000 / records.lock.milliseconds)

/*
 * 受付開始の計算。1秒ごとに、届いたリクエストの処理時間の合計と、全スレッドが1秒間に処理できる時間を比べ、
 * 処理しきれない分を次の秒に残す。
 */
export const model = {
  threads: 10,
  booking: 0.25,
  page: 0.1,
  pages: 3,
  goal: 2,
  slo: 0.99,
  length: 600,
  retry: 30,
} as const
export const rushes = [
  { value: 'even', label: '10分間に均等' },
  { value: 'minute', label: '最初の1分に半分' },
  { value: 'seconds', label: '最初の10秒に半分' },
] as const
export type Rush = (typeof rushes)[number]['value']
const spans = { even: model.length, minute: 60, seconds: 10 }
/** 12時からt秒後の1秒間に申し込む人数 */
export function arriving(people: number, rush: Rush, t: number) {
  if (t >= model.length) return 0
  if (rush === 'even') return people / model.length
  return t < spans[rush] ? people / 2 / spans[rush] : people / 2 / (model.length - spans[rush])
}
export interface Setting {
  people: number
  rush: Rush
  servers: number
  /** 1台が停止する時刻と、転送先から外れるまでの秒数 */
  stop?: { at: number; detect: number }
  /** 募集ページを共有キャッシュから返す */
  cached?: boolean
  /** 1台が1秒に受け付ける申し込みの上限 */
  limit?: number
  /** 申し込みと募集ページの表示のほかに、1秒間に必要な処理時間（秒） */
  other?: number
}
export function simulate({ people, rush, servers, stop, cached = false, limit = Infinity, other = 0 }: Setting) {
  const again: Record<number, number> = {}
  const spent: number[] = []
  let left = 0
  let good = 0
  let slow = 0
  let failed = 0
  let refused = 0
  for (let t = 0; t < model.length || left > 0 || again[t] > 0; t++) {
    const down = stop !== undefined && t >= stop.at
    const lost = down && t < stop.at + stop.detect ? 1 / servers : 0
    const alive = down ? servers - 1 : servers
    const asked = arriving(people, rush, t) + (again[t] ?? 0)
    const reached = asked * (1 - lost)
    const passed = Math.min(reached, alive * limit)
    failed += asked * lost
    refused += reached - passed
    if (reached > passed) again[t + model.retry] = reached - passed
    const pages = cached ? 0 : arriving(people, rush, t) * model.pages * (1 - lost)
    const power = alive * model.threads
    left = Math.max(0, left + passed * model.booking + pages * model.page + other - power)
    const time = model.booking + left / power
    spent.push(time)
    if (time <= model.goal) good += passed
    else slow += passed
  }
  return { good, slow, failed, refused, spent, worst: Math.max(...spent), rate: good / (good + slow + failed + refused) }
}
export type Outcome = ReturnType<typeof simulate>
export const met = (o: Outcome) => o.rate >= model.slo

/* 台数の見積もり */
export const serverCounts = [1, 2, 3, 4, 5, 6]
export const connections = (servers: number) => servers * model.threads + JOB + SPARE
export const CONNECTION_LIMIT = 60
export const needed = (people: number, rush: Rush) => serverCounts.find((servers) => met(simulate({ people, rush, servers })))
export const peopleRows = (people: number, rush: Rush) =>
  serverCounts.map((servers) => {
    const o = simulate({ people, rush, servers })
    return [`${servers}台`, share(o.rate), took(o.worst), `${connections(servers)}本${connections(servers) > CONNECTION_LIMIT ? '（上限を超える）' : ''}`]
  })
export function describePeople(people: number, rush: Rush) {
  const least = needed(people, rush)
  const peak = arriving(people, rush, 0)
  const speed = `1秒に最大${count(peak)}件の申し込みと${count(peak * model.pages)}回の募集ページの表示が届きます。`
  if (!least) return speed + '6台でも目標を守れません。'
  return `${speed}目標を守るには${least}台必要です。${connections(least) > CONNECTION_LIMIT ? 'ただし、MySQLの接続数が上限を超えます。' : ''}`
}

/* 1台停止時の余裕 */
export const stops = [
  { value: 'before', label: '受付開始の5分前', at: -300 },
  { value: 'start', label: '12時ちょうど', at: 0 },
  { value: 'later', label: '12時5分', at: 300 },
] as const
export type StopTime = (typeof stops)[number]['value']
export const detects = [
  { value: '60', label: '30秒間隔で2回' },
  { value: '20', label: '10秒間隔で2回' },
  { value: '10', label: '5秒間隔で2回' },
] as const
export type Detect = (typeof detects)[number]['value']
export const stopOf = (when: StopTime, detect: Detect, servers: number) =>
  simulate({ people: 1200, rush: 'seconds', servers, stop: { at: stops.find((s) => s.value === when)!.at, detect: Number(detect) } })
/** 値が0の区分は、棒にも凡例にも出さない。 */
const filled = (parts: BarRow['parts']) => parts.filter((p) => p.value > 0)
export const stopBars = (when: StopTime, detect: Detect): BarRow[] =>
  [3, 4, 5, 6].map((servers) => {
    const o = stopOf(when, detect, servers)
    return {
      label: `${servers}台`,
      parts: filled([
        { name: '2秒以内', value: Math.round(o.good), tone: 1 },
        { name: '2秒を超えた', value: Math.round(o.slow), tone: 2 },
        { name: 'エラー', value: Math.round(o.failed), tone: 4 },
      ]),
      note: `2秒以内に結果を返せた割合　${share(o.rate)}`,
    }
  })
export function describeStop(when: StopTime, detect: Detect) {
  const least = [3, 4, 5, 6].find((servers) => met(stopOf(when, detect, servers)))
  if (least) return { ok: true, text: `${least}台あれば、1台停止しても99%以上の申し込みに2秒以内に結果を返せます。` }
  return { ok: false, text: `6台に増やしても、2秒以内に結果を返せるのは${share(stopOf(when, detect, 6).rate)}です。` }
}

/* レート制限の実行記録 */
export const limits = [
  { value: 'plain', label: '制限しない' },
  { value: 'limited', label: '1秒に30件に制限する' },
] as const
export type Limit = (typeof limits)[number]['value']
export const limitBars: BarRow[] = limits.map(({ value, label }) => {
  const r: Run = records.limit[value]
  return {
    label,
    parts: filled([
      { name: '2秒以内', value: r.good, tone: 1 },
      { name: '2秒を超えた', value: r.sent - r.good - r.refused, tone: 2 },
      { name: '429', value: r.refused, tone: 3 },
    ]),
  }
})
export function describeLimit(way: Limit) {
  const r: Run = records.limit[way]
  return way === 'plain'
    ? `${r.sent}件のうち、2秒以内に結果を返せたのは${r.good}件でした。最後のほうに申し込んだ人は${took(r.max)}待ちました。`
    : `${r.sent}件のうち${r.good}件を受け付け、どれも${took(r.max)}以内に結果を返しました。残りの${r.refused}件にはすぐに429を返しました。`
}

/* 対策の比較 */
export const scenes = [
  { value: 'usual', label: '想定どおり', people: 1200, stopped: false },
  { value: 'stopped', label: '開始前に1台停止', people: 1200, stopped: true },
  { value: 'double', label: '2倍の2,400人', people: 2400, stopped: false },
  { value: 'both', label: '2,400人で1台停止', people: 2400, stopped: true },
] as const
export type Scene = (typeof scenes)[number]['value']
export const PRICE = 120
export const plans = [
  { name: '3台のまま', servers: 3, cached: false, limited: false, work: 0 },
  { name: '4台に増やす', servers: 4, cached: false, limited: false, work: 4 },
  { name: '3台＋キャッシュ', servers: 3, cached: true, limited: false, work: 5 },
  { name: '3台＋キャッシュ＋制限', servers: 3, cached: true, limited: true, work: 8 },
  { name: '4台＋キャッシュ＋制限', servers: 4, cached: true, limited: true, work: 12 },
] as const
/** 当日の10時から14時までの4時間だけ増やす料金 */
export const priceOf = (servers: number, hours = 4) => (servers - 3) * hours * PRICE
export function outcomeOf(scene: Scene, plan: (typeof plans)[number], limit: number) {
  const { people, stopped } = scenes.find((s) => s.value === scene)!
  return simulate({
    people,
    rush: 'seconds',
    servers: plan.servers,
    cached: plan.cached,
    limit: plan.limited ? limit : undefined,
    stop: stopped ? { at: -300, detect: 20 } : undefined,
  })
}
export const planRows = (scene: Scene, limit: number) =>
  plans.map((plan) => {
    const o = outcomeOf(scene, plan, limit)
    return [
      plan.name,
      o.refused >= 0.5 ? `${count(o.refused)}回` : 'なし',
      took(o.worst),
      `${count(priceOf(plan.servers))}円`,
      `${plan.work}時間`,
    ]
  })
export const planBars = (scene: Scene, limit: number): BarRow[] =>
  plans.map((plan) => {
    const o = outcomeOf(scene, plan, limit)
    return { label: plan.name, parts: [{ name: '割合', value: Math.floor(o.rate * 1000 + 1e-6) / 10, tone: met(o) ? 1 : 2 }] }
  })
export function describePlans(scene: Scene, limit: number) {
  const fine = plans.filter((plan) => met(outcomeOf(scene, plan, limit)))
  return fine.length === plans.length
    ? 'どの案でも目標を守れます。'
    : fine.length
      ? `目標を守れるのは、${fine.map((p) => `「${p.name}」`).join('')}です。`
      : 'どの案でも目標を守れません。'
}
