import records from '../../../examples/spans/records.json'
import { percentile } from './goals'

export const spanData = records
export interface Span {
  name: string
  parent?: number
  from: number
  to: number
  detail?: string
  rows?: number
}
export const asks = records.asks as { id: string; status: number; lines: string[]; spans: Span[] }[]
export const pickAsk = (id: string) => asks.find((a) => a.id === id)!
export const isRoster = (id: string) => pickAsk(id).status === 200
export const tookOf = (id: string) => pickAsk(id).spans[0].to
export const completed = (id: string) => pickAsk(id).lines.at(-1)!.replace(/^\[\w+\] /, '')
export const [slowBooking, rosterAsk] = [
  asks.filter((a) => a.status === 303).reduce((a, b) => (b.spans[0].to > a.spans[0].to ? b : a)).id,
  asks.find((a) => a.status === 200)!.id,
]
/** 画面ごとのリクエスト数、p50、p95 */
export const metrics = [
  { path: 'POST /events/12/reservations', ids: asks.filter((a) => a.status === 303).map((a) => a.id) },
  { path: 'GET /events/12/roster', ids: [rosterAsk] },
].map(({ path, ids }) => {
  const took = ids.map(tookOf)
  return [path, `${ids.length}件`, ...[50, 95].map((p) => `${Math.round(percentile(took, p))}ミリ秒`)]
})

export const lockSpan = 'イベントの行をロック'
export const markSpan = '同姓同名のチェック'
const labels: [RegExp, string][] = [
  [/^BEGIN/, 'トランザクションの開始'],
  [/^COMMIT/, 'コミット'],
  [/FROM logins/, 'ログイン情報の検索'],
  [/FROM accounts/, '会員の検索'],
  [/FOR UPDATE/, lockSpan],
  [/FROM events/, 'イベントの検索'],
  [/^SELECT 1/, '予約済みかどうかの確認'],
  [/^SELECT COUNT/, '予約数の集計'],
  [/^SELECT reservations/, '名簿の予約を取得'],
  [/^INSERT INTO reservations/, '予約の追加'],
  [/^INSERT INTO booking_changes/, '変更履歴の追加'],
]
const others: Record<string, string> = {
  'process_action.action_controller': 'アクション全体',
  'render_template.action_view': 'ビューの描画',
  'render_collection.action_view': '300行の描画',
  'mark_names.roster': markSpan,
  'redirect_to.action_controller': 'リダイレクト',
}
export type Kind = 'whole' | 'sql' | 'view' | 'own'
export const kindOf = (s: Span): Kind =>
  s.name.startsWith('process_action') ? 'whole' : s.name.startsWith('sql') ? 'sql' : s.name.startsWith('mark_names') ? 'own' : 'view'
export const labelOf = (s: Span) =>
  s.name.startsWith('sql') ? labels.find(([re]) => re.test(s.detail ?? ''))![1] : others[s.name]
export const depthOf = (spans: Span[], i: number): number =>
  spans[i].parent === undefined ? 0 : 1 + depthOf(spans, spans[i].parent!)

/* 記録する計測イベントを増やすと、内訳の分かる時間が増える */
export const scopes = [
  { value: 'whole', label: 'アクションだけ' },
  { value: 'rails', label: 'SQLとビューも' },
  { value: 'own', label: '自分で追加したものも' },
] as const
export type Scope = (typeof scopes)[number]['value']
const seen: Record<Scope, Kind[]> = { whole: ['whole'], rails: ['whole', 'sql', 'view'], own: ['whole', 'sql', 'view', 'own'] }
export function breakdown(scope: Scope) {
  const { spans } = pickAsk(rosterAsk)
  const shown = spans.filter((s) => seen[scope].includes(kindOf(s)))
  // 子のスパンを二重に数えないように、アクションのすぐ下にあるスパンだけを足す。
  const direct = (kind: Kind) => shown.filter((s) => s.parent === 0 && kindOf(s) === kind).reduce((n, s) => n + s.to - s.from, 0)
  const parts = { sql: direct('sql'), view: direct('view'), own: direct('own') }
  const total = spans[0].to
  const names = [...new Set(shown.map((s) => s.name))]
  return {
    total,
    parts,
    unknown: total - parts.sql - parts.view - parts.own,
    events: names.map((name) => {
      const same = shown.filter((s) => s.name === name)
      return [name, `${same.length}回`, `${same.reduce((n, s) => n + s.to - s.from, 0).toFixed(1)}ミリ秒`]
    }),
  }
}

/* Rubyの処理の調べ方 */
export const measures = [
  { value: 'time', label: '経過時間とCPU時間' },
  { value: 'objects', label: '割り当てたオブジェクト' },
  { value: 'lines', label: '実行中の行' },
] as const
export type Measure = (typeof measures)[number]['value']
export const jobs = [
  { key: 'lock', name: '行ロックを待つ' },
  { key: 'pairwise', name: '総当たりで比較する' },
  { key: 'tallied', name: '先に件数を集計する' },
] as const
export const costs = records.costs
/** 教材に載せるコードの行と、その行を実行中だったサンプルの数 */
export function sampledLines() {
  const { mine, total } = records.samples.pairwise
  const from = records.source.findIndex((l) => l.includes('#region pairwise')) + 1
  const to = records.source.findIndex((l, i) => i > from && l.includes('#endregion'))
  const counts = new Map(mine as [number, number][])
  return {
    total,
    lines: records.source.slice(from, to).map((text, i) => ({ no: from + i + 1, text, count: counts.get(from + i + 1) ?? 0 })),
  }
}

/* 計測のたびに変わる時間 */
export const pairs = [
  { value: 'same', label: '同じ処理どうし' },
  { value: 'change', label: '修正前と修正後' },
] as const
export type Pair = (typeof pairs)[number]['value']
export const sizes = [
  { value: '30', label: '30人' },
  { value: '300', label: '300人' },
] as const
export type Size = (typeof sizes)[number]['value']
export const median = (v: number[]) => percentile(v, 50)
export const pickRounds = (pair: Pair, size: Size, times: number) =>
  records.rounds[size][pair].map((all) => all.slice(0, times)) as [number[], number[]]
export const milli = (v: number) => (v < 10 ? v.toFixed(2) : v.toFixed(0)) + 'ミリ秒'
export function describeRounds(pair: Pair, size: Size, times: number) {
  const [a, b] = pickRounds(pair, size, times).map(median)
  const names = pair === 'same' ? ['A', 'B'] : ['修正前', '修正後']
  const [slow, fast] = a > b ? [a, b] : [b, a]
  const ratio = slow / fast
  const faster = a > b ? names[1] : names[0]
  const gap = ratio >= 2 ? `${faster}は${ratio.toFixed(0)}倍速い結果です` : `${faster}が${Math.round((1 - fast / slow) * 100)}%短い結果です`
  return `${times === 1 ? '1回計測した時間は' : `${times}回の中央値は`}、${names[0]}が${milli(a)}、${names[1]}が${milli(b)}です。${a === b ? '差はありません' : gap}。`
}
/** 指定した名前のスパンの長さ */
export const spanOf = (id: string, label: string) => {
  const s = pickAsk(id).spans.find((s) => labelOf(s) === label)!
  return s.to - s.from
}
