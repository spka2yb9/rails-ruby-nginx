import data from '../../../examples/monthly_fee/records.json'
import type { SpanRow } from '../../chapters/waiting/parts'

export const duesData = data
export const scenes = [
  { value: 'paid', label: '1日に支払えた' },
  { value: 'recovered', label: '失敗し、3日後に支払えた' },
  { value: 'failed', label: '支払えないまま' },
  { value: 'cancelled', label: '10日に解約した' },
] as const
export const limits = [
  { value: 'strict', label: 'すぐに止める' },
  { value: 'grace', label: '決めた期限まで待つ' },
] as const
export type DuesScene = (typeof scenes)[number]['value']
export type DuesLimit = (typeof limits)[number]['value']
export interface DuesView {
  scene: DuesScene
  limit: DuesLimit
}

const GRACE = 7 * 24
/** 8月1日0時からの時間数を、日時の表示に変える。 */
const when = (hour: number) => (hour === data.hours ? '9月1日 0時' : `8月${Math.floor(hour / 24) + 1}日 ${hour % 24}時`)
const words: Record<string, string> = { paid: '8月分の請求に成功した', cancelled: '解約を受け付けた' }

/** 1か月のできごとと、その直後に申し込めるかを、日時の順に並べる。 */
export function duesRows({ scene, limit }: DuesView) {
  const { events, usable, after } = data.scenes[scene][limit]
  const open = (hour: number) => (hour === data.hours ? after : usable.some(([from, to]) => from <= hour && hour < to))
  let tries = 0
  const happened = events.map(({ hour, kind }) => ({ hour, text: words[kind] ?? `${++tries}回目の請求に失敗した` }))
  if (scene === 'failed' && limit === 'grace') happened.push({ hour: GRACE, text: '7日の猶予が終わった' })
  if (scene !== 'failed') happened.push({ hour: data.hours, text: '8月分の期間が終わった' })
  return [{ hour: 0, text: '7月分の期間が終わった' }, ...happened].map(({ hour, text }) => ({
    cells: [when(hour), text, open(hour) ? '申し込める' : '申し込めない'],
    fit: open(hour),
  }))
}

const days = ([from, to]: number[]) => ({ from: from / 24, to: to / 24 })
export function duesSpans({ scene, limit }: DuesView): SpanRow[] {
  const { events, usable } = data.scenes[scene][limit]
  const paid = events.some(({ kind }) => kind === 'paid') ? [[0, data.hours]] : []
  return [
    { name: '8月分の支払い', spans: paid.map((span) => ({ name: '支払い済み', ...days(span), tone: 0 as const })), empty: '支払われていない' },
    { name: '申し込める期間', spans: usable.map((span) => ({ name: '申し込める', ...days(span), tone: 1 as const })), empty: 'なし' },
  ]
}

export function duesResult({ scene, limit }: DuesView) {
  const texts: Record<DuesScene, Record<DuesLimit, string>> = {
    paid: {
      strict: '毎月支払っている会員も、1日の0時から請求が終わる10時まで申し込めません。',
      grace: '請求を待つ間も続けて申し込めます。',
    },
    recovered: {
      strict: 'カードを登録し直して支払いが終わるまでの3日間、申し込めません。',
      grace: '7日以内に支払えたので、申し込めない時間はありませんでした。',
    },
    failed: {
      strict: '7月分の期間が終わると同時に、申し込めなくなりました。カードを登録し直す時間がありません。',
      grace: '7日の猶予が終わった8月8日の0時に、申し込めなくなりました。',
    },
    cancelled: {
      strict: '8月分を支払っているのに、解約した後の3週間は申し込めません。',
      grace: '解約した後も、支払い済みの8月の終わりまで申し込めます。',
    },
  }
  return { good: limit === 'grace', text: texts[scene][limit] }
}
