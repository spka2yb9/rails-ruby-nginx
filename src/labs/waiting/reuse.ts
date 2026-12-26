import records from '../../../examples/reuse/records.json'

export const reuseData = records

export const keepalives = [
  { value: '5s', label: '5秒' },
  { value: '75s', label: '75秒（デフォルト）' },
] as const
export type Keepalive = (typeof keepalives)[number]['value']
export const gaps = [
  { value: '3', label: '3秒' },
  { value: '5', label: '5秒' },
  { value: '8', label: '8秒' },
] as const
export type Gap = (typeof gaps)[number]['value']

/** 1件目のレスポンスが返ってから2件目を送るまでに起きたことを、時刻の順に並べる。 */
export function pickReuse(timeout: Keepalive, gap: Gap) {
  const r = records.reuse.find((x) => x.timeout === timeout)!
  const row = r.rows.find((x) => x.seconds === Number(gap))!
  const checked = row.seconds - r.margin
  const sent = row.seconds + r.margin
  const closed = r.closed !== null && r.closed < sent ? r.closed : undefined
  const events = [
    { at: checked, text: `ロードバランサーが接続を確認する。${row.reused ? '開いている' : '閉じられている'}` },
    {
      at: sent,
      text: `ロードバランサーが${row.reused ? '同じ' : '新しい'}接続で2件目を送る`,
    },
  ]
  if (closed !== undefined) events.push({ at: closed, text: 'Nginxが1件目の接続を閉じる' })
  return {
    ...row,
    sent,
    closed,
    events: events.sort((a, b) => a.at - b.at),
    log: r.log
      .filter((l) => l.after === gap)
      .map((l) => `${l.connection} ${l.nth} ${l.method} /events/7 ${l.status}`),
  }
}
