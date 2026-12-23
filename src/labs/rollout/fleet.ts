import records from '../../../examples/fleet/records.json'
import jobs from '../../../examples/job_stop/records.json'
import type { BarRow, Beat } from '../../components/Lab'

export const fleetData = records
export const stranger = jobs.stranger
export const names = ['app01', 'app02', 'app03'] as const
const count = (n: number) => n.toLocaleString('ja-JP')

/* キャパシティ。一定の速さで届き、一定の速さで処理すると仮定した計算 */
export const PER_SERVER = 40
export const SWAP_SECONDS = 60
export const BASE = 0.1
export const GOAL = 1
export const fleets = ['2', '3', '4'] as const
export const batches = ['1', '2'] as const
export interface Load {
  servers: (typeof fleets)[number]
  batch: (typeof batches)[number]
  arrive: number
}
export function simulate({ servers, batch, arrive }: Load) {
  const all = Number(servers)
  const phases: { label: string; left: number; capacity: number; queue: number; seconds: number }[] = []
  let queue = 0
  const settle = (label: string, left: number) => {
    const capacity = left * PER_SERVER
    queue = Math.max(0, queue + (arrive - capacity) * SWAP_SECONDS)
    phases.push({ label, left, capacity, queue, seconds: capacity ? BASE + queue / capacity : Infinity })
  }
  settle('更新前', all)
  for (let done = 0; done < all; done += Number(batch)) {
    const out = ['app01', 'app02', 'app03', 'app04'].slice(done, Math.min(all, done + Number(batch)))
    settle(`${out.join('、')}を外す`, all - out.length)
  }
  const worst = Math.max(...phases.map((p) => p.seconds))
  return { phases, worst, ok: worst <= GOAL }
}
export const seconds = (n: number) => (Number.isFinite(n) ? `${n < 10 ? n.toFixed(1) : count(Math.round(n))}秒` : 'レスポンスなし')
export function loadRows(load: Load) {
  return simulate(load).phases.map((p) => [p.label, `${p.left}台`, `${p.capacity}件`, `${count(p.queue)}件`, seconds(p.seconds)])
}
export function loadBars(load: Load): BarRow[] {
  const { phases } = simulate(load)
  const least = Math.min(...phases.map((p) => p.capacity))
  return [
    { label: '1秒に届くリクエスト', parts: [{ name: '件数', value: load.arrive, tone: 1 }] },
    { label: '更新中に処理できる件数', parts: [{ name: '件数', value: least, tone: 0 }] },
  ]
}

/* 1台ずつ更新 */
export const rollings = [
  { value: 'drained', label: '転送先から外して更新する' },
  { value: 'straight', label: '外さずに更新する' },
] as const
export type Rolling = (typeof rollings)[number]['value']
interface Answer {
  server: string
  version: string | null
  code: number
  count: number
}
export interface Stage {
  at: string
  server: string | null
  servers: Record<(typeof names)[number], { pool: boolean; version: string | null }>
  answers: Answer[]
}
export const stagesOf = (way: Rolling) => records.rolling[way] as Stage[]
const stageTexts: Record<string, string> = {
  before: '3台ともv6で動いています。',
  out: 'を転送先から外し、処理中のリクエストが終わるのを待ちました。',
  stopped: 'のPumaを停止しました。',
  started: 'のPumaをv7で起動しました。',
  in: 'を転送先に戻しました。',
}
export const stageText = (s: Stage) => (s.server ?? '') + stageTexts[s.at]
export const failures = (s: Stage) => s.answers.filter((a) => a.code >= 500).reduce((n, a) => n + a.count, 0)
export const asked = (s: Stage) => s.answers.reduce((n, a) => n + a.count, 0)

/* ヘルスチェック */
export const states = [
  { value: 'ok', label: '3台とも正常' },
  { value: 'stopped', label: 'app01のPumaが停止' },
  { value: 'booting', label: 'app01のPumaが起動処理中' },
  { value: 'db', label: 'DBが停止' },
] as const
export type HealthState = (typeof states)[number]['value']
export const urls = [
  { value: '/up', label: '/up' },
  { value: '/ready', label: '/ready' },
] as const
export type HealthUrl = (typeof urls)[number]['value']
type Codes = Record<string, number | null>
export function health(state: HealthState, url: HealthUrl) {
  const servers = records.health.find((h) => h.state === state)!.servers as Record<string, Codes>
  const rows = names.map((name) => ({ name, check: servers[name][url], page: servers[name]['/events/7'], passed: servers[name][url] === 200 }))
  const passed = rows.filter((r) => r.passed)
  return { rows, passed, pages: passed.map((r) => r.page) }
}
export const codeText = (code: number | null) => (code === null ? '2秒でタイムアウト' : String(code))
export function healthResult(state: HealthState, url: HealthUrl) {
  const { passed, pages } = health(state, url)
  if (!passed.length) return { ok: false, text: '3台とも異常と判定されました。正常な転送先がありません。' }
  if (pages.some((p) => p !== 200)) return { ok: false, text: `${passed.length}台とも正常と判定されましたが、募集ページは${pages[0]}を返しています。` }
  return { ok: true, text: `${passed.map((r) => r.name).join('、')}に転送します。転送先のサーバーはすべて募集ページを返せます。` }
}
/** 続けて失敗したら外す設定で、外れるまでに届くリクエスト数。1秒に60件を3台に振り分けると仮定する。 */
export const lateRows = [
  [30, 2],
  [10, 2],
  [5, 2],
].map(([interval, times]) => [`${interval}秒`, `${times}回`, `約${interval * times}秒`, `約${count(interval * times * 20)}件`])

/* 処理中のリクエスト */
export const stops = [
  { value: 'drain', label: '転送先から外して待つ' },
  { value: 'term', label: '外さずにTERM' },
  { value: 'kill', label: '外さずにKILL' },
] as const
export type Stop = (typeof stops)[number]['value']
export const pickStop = (way: Stop) => records.stop.find((s) => s.way === way)!
export function stopBeats(way: Stop): Beat[] {
  const { during, code } = pickStop(way)
  const failed = during.filter((a) => a.code >= 500).reduce((n, a) => n + a.count, 0)
  const total = during.reduce((n, a) => n + a.count, 0)
  const others: Beat = failed
    ? { lane: 1, state: 'refused', text: `ほかの人のリクエスト${total}件のうち、${failed}件が${during.find((a) => a.code >= 500)!.code}になりました。` }
    : { lane: 1, text: `ほかの人のリクエスト${total}件は、app02とapp03がレスポンスを返しました。` }
  return [
    { lane: 0, code: 'POST /events/7/reservations', text: '森さんが申し込みました。' },
    { lane: 2, state: 'waiting', code: 'INSERT … COMMIT', text: '予約を保存しました。レスポンスを作成しています。' },
    way === 'drain'
      ? { lane: 1, text: 'app01を転送先から外しました。処理中のリクエストはそのまま続けます。' }
      : {
          lane: 2,
          state: way === 'kill' ? 'refused' : 'waiting',
          code: way === 'kill' ? 'kill -KILL' : 'kill -TERM',
          text: way === 'kill' ? 'Pumaがその場で停止しました。' : 'Pumaは新しい接続を拒否し、処理中のリクエストだけを最後まで処理します。',
        },
    others,
    ...(way === 'kill' ? [] : [{ lane: 2, text: '森さんにレスポンスを返しました。' } as Beat]),
    ...(way === 'drain' ? [{ lane: 2, text: '処理中のリクエストがなくなったので、Pumaを停止しました。' } as Beat] : []),
    way === 'kill'
      ? { lane: 0, state: 'refused', code: String(code), text: '森さんの画面はエラーになりました。' }
      : { lane: 0, code: String(code), text: '予約番号の画面を表示しました。' },
  ]
}

/* 次の1台へ進む条件 */
export const rates = [
  { value: '0.1', label: '0.1%' },
  { value: '0.5', label: '0.5%' },
  { value: '1', label: '1%' },
  { value: '3', label: '3%' },
] as const
export type Rate = (typeof rates)[number]['value']
/** エラー率がrate%のバージョンにn件送って、1件もエラーにならない確率（%）。リクエストどうしは影響し合わないと仮定する。 */
export const unseen = (rate: Rate, n: number) => 100 * (1 - Number(rate) / 100) ** n
/** 1件もエラーにならない確率を5%以下にするのに必要な件数。 */
export const needed = (rate: Rate) => Math.ceil(Math.log(0.05) / Math.log(1 - Number(rate) / 100))
export const percent = (n: number) => (n < 0.1 ? '0.1%未満' : n >= 10 ? `${Math.round(n)}%` : `${n.toFixed(1)}%`)
export const flows = [
  { value: '60', label: '1分に60件' },
  { value: '600', label: '1分に600件' },
] as const
export type Flow = (typeof flows)[number]['value']
export const minutes = (n: number, flow: Flow) => {
  const m = n / Number(flow)
  return m < 1 ? '1分未満' : `約${Math.ceil(m)}分`
}
