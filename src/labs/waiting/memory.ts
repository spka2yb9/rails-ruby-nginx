import records from '../../../examples/low_memory/records.json'
import type { SpanRow } from '../../chapters/waiting/parts'

/* 第65章　メモリ不足。メモリが2GBの使い捨ての仮想マシンで、CSVの出力を4回始めた記録を使う。 */
export const ways = [
  { value: 'stop', label: 'デフォルト（ワーカー4つ）' },
  { value: 'continue', label: 'OOMPolicy=continue' },
  { value: 'lines', label: '作った行から順に送信' },
  { value: 'two', label: 'ワーカーを2つにする' },
  { value: 'limit', label: 'メモリの上限を決める' },
] as const
export type Way = (typeof ways)[number]['value']
export const memoryServer = records.server
export const sceneOf = (way: Way) => records.scenes.find((s) => s.name === way)!
/** 帯の右端（秒）。最後にメモリ使用量を記録した時刻 */
export const END = Math.ceil(Math.max(...records.scenes.flatMap((s) => s.processes.map((p) => p.to))) / 5) * 5

/** 空きメモリが100MB未満だった時間 */
export function shortage(way: Way) {
  const { available, kills } = sceneOf(way)
  const spans: { from: number; to: number }[] = []
  available.forEach(([at, mb], i) => {
    if (mb >= 100) return
    const last = spans.at(-1)
    const next = available[i + 1]?.[0] ?? kills.at(-1)?.at ?? at
    if (last && last.to === at) last.to = next
    else spans.push({ from: at, to: next })
  })
  return spans
}

const lines = /killed by the OOM killer|SIGKILL|Failed with result|Scheduled restart|Started puma|booted in/
export function pickWay(way: Way) {
  const s = sceneOf(way)
  /** 強制終了の記録がないプロセスは、メモリ使用量を最後に記録した時刻まで動いていたとみなす。 */
  const endOf = ({ pid, to }: { pid: number; to: number }) =>
    s.kills.find((k) => k.pid === pid)?.at ?? s.journal.find((j) => j.text.includes(`Killing process ${pid} `))?.at ?? to
  const restarted = s.journal.find((j) => j.text.startsWith('Started puma'))?.at
  const rows: SpanRow[] = [
    {
      name: '空きが100MB未満',
      spans: shortage(way).map(({ from, to }) => ({ name: '不足', from, to, tone: 4 })),
      empty: 'なし',
    },
    ...['master', '0', '1', '2', '3'].flatMap((role) => {
      const seen = s.processes.filter((p) => p.role === role)
      if (!seen.length) return []
      return [
        {
          name: role === 'master' ? 'マスタープロセス' : 'ワーカー' + role,
          spans: seen.map((p) => ({ name: '動作中', from: p.from, to: endOf(p), tone: role === 'master' ? 0 : 1 }) as const),
        },
      ]
    }),
  ]
  const logs = [
    ...s.kills.map((k) => ({ at: k.at, text: `kernel: ${k.text.replace(/, file-rss.*/, '')}`, on: true })),
    ...s.journal.filter((j) => lines.test(j.text)).map((j) => ({ at: j.at, text: `${j.from}: ${j.text}`, on: false })),
  ]
    .sort((a, b) => a.at - b.at)
    .map((l) => ({ text: `${l.at.toFixed(1)}秒　${l.text}`, on: l.on }))
  const saved = s.exports.filter((e) => e.status === '200').length
  const { fast, late, failed, total } = s.pages
  const table = [
    [`募集ページ（${total}回）`, ...[fast, late, failed].map((n) => n + '回')],
    [`CSV（${s.exports.length}件）`, '0件', saved + '件', s.exports.length - saved + '件'],
  ]
  const result = !s.kills.length
    ? `どのプロセスも強制終了されませんでした。空きメモリは、最も少ないときで${s.lowest.toLocaleString('ja-JP')}MBです。`
    : `${s.kills.length}つのワーカーが強制終了されました。${restarted ? 'systemdはPuma全体を停止し、起動し直しました。' : 'マスタープロセスが代わりのワーカーを起動しました。'}`
  return { rows, logs, table, result, ok: !s.kills.length }
}
