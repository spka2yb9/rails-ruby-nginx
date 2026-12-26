import data from '../../../examples/failover/records.json'
import type { Span, SpanRow } from '../../chapters/waiting/parts'

export const ways = [
  { value: 'stale', label: '前のDBに接続し直す' },
  { value: 'cut', label: '接続が切れる' },
  { value: 'silent', label: '応答がなくなる' },
] as const
export type Way = (typeof ways)[number]['value']

export const settings = [
  { value: 'default', label: 'デフォルト' },
  { value: 'limits', label: '上限を付ける' },
] as const
export type Setting = (typeof settings)[number]['value']

interface Stretch {
  from: number
  to: number
  count: number
  longest: number
  status: number | null
  server?: string
  error?: string
  message?: string
}
const { failed, switched, last } = data
export const times = { failed, switched, last }

/** 名前が指すDBに、新しく接続した場合の結果 */
const targets: Record<Way, Span[]> = {
  stale: [
    { name: '停止', from: failed, to: failed + 1, tone: 5 },
    { name: 'db01（読み取り専用）', from: failed + 1, to: switched, tone: 2 },
  ],
  cut: [{ name: '停止', from: failed, to: switched, tone: 5 }],
  silent: [{ name: '応答なし', from: failed, to: switched, tone: 5 }],
}
const spanOf = (s: Stretch): Span => ({
  name:
    s.status === null
      ? '返らない'
      : (s.longest >= 1 ? `最長${s.longest}秒待って` : '') + (s.status < 400 ? s.server + 'で成功' : s.status),
  from: s.from,
  to: s.to,
  tone: s.status === null ? 5 : s.status >= 400 ? 4 : s.server === 'db01' ? 3 : 1,
})

export function failover(way: Way, setting: Setting) {
  const run = data.runs[way][setting]
  const booking: Stretch[] = run.booking
  const page: Stretch[] = run.page
  const rows: SpanRow[] = [
    {
      name: '名前が指すDB',
      spans: [
        { name: 'db01', from: 0, to: failed, tone: 3 },
        ...targets[way],
        { name: 'db02', from: switched, to: last, tone: 1 },
      ],
    },
    { name: '申し込み', spans: booking.map(spanOf) },
    { name: '募集ページ', spans: page.map(spanOf) },
  ]
  const bad = booking.filter((s) => s.status === null || s.status >= 400)
  /** db02 で最初に申し込みが成功した時刻 */
  const recovered = booking.find((s) => s.server === 'db02')?.from
  return {
    rows,
    failures: bad.reduce((n, s) => n + s.count, 0),
    longest: Math.max(...booking.map((s) => s.longest)),
    recovered,
    restarted: run.restarted,
    error: bad.at(-1)?.message,
  }
}
export const noteOf = (way: Way, setting: Setting) => {
  const { recovered, longest } = failover(way, setting)
  const open = setting === 'limits'
  return {
    stale: open
      ? `前のDBとのコネクションが閉じられ、${recovered}秒から db02 で申し込めるようになりました。`
      : '名前が db02 に変わった後も、申し込みは失敗し続けます。募集ページは表示できます。',
    cut: `名前が変わった後は、Pumaを再起動しなくても db02 で申し込めます。`,
    silent: open
      ? `${longest}秒でエラーになり、その後は db02 に接続しました。`
      : `名前が変わっても、${longest}秒待ってもレスポンスは返りません。`,
  }[way]
}
