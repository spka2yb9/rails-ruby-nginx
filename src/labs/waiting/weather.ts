import records from '../../../examples/weather/records.json'
import type { SpanRow } from '../../chapters/waiting/parts'

export const weatherData = records
export const callModes = [
  { value: 'before', label: '上限なし' },
  { value: 'limited', label: '1秒でタイムアウト' },
  { value: 'breaker', label: 'サーキットブレーカー' },
] as const
export type CallMode = (typeof callModes)[number]['value']

export function pickCall(mode: CallMode) {
  const { rows } = records.modes.find((m) => m.mode === mode)!
  const [page, booking] = [true, false].map((event) => {
    const sent = rows.filter((r) => r.event === event)
    const waits = sent.flatMap((r) => (r.got === null ? [] : r.got - r.sent))
    return { sent: sent.length, got: waits.length, longest: Math.max(...waits) }
  })
  const started = rows.flatMap((r) =>
    r.start === null ? [] : { ...r, from: r.start, to: r.end ?? records.limit },
  )
  const lanes: SpanRow[] = Array.from({ length: records.threads }, (_, i) => ({
    name: `スレッド${i + 1}`,
    spans: started
      .filter((r) => r.thread === i + 1)
      .map(({ event, from, to }) => ({
        name: event ? '募集ページ' : '申し込み',
        from,
        to,
        tone: event ? 4 : 1,
      })),
  }))
  /** 天気予報サービスに実際に接続した回数。接続した呼び出しは、どれも1秒以上待つ。10秒の時点で待っていた分も数える。 */
  const called = started.filter((r) => r.event && (r.end === null || r.to - r.from > 900)).length
  return { page, booking, lanes, called }
}
