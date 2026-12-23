import records from '../../../examples/threads/records.json'
import type { Beat } from '../../components/Lab'
import type { SpanRow } from '../../chapters/waiting/parts'

export const threadsData = records
type Row = (typeof records.queues)[number]['rows'][number]

const { before, during, after, later, log } = records.workers
export const processes = { before, after }
export const victim = before[1][0]
export const reborn = after.at(-1)![0]
const answers = (pids: string[]) => pids.join('、') + ' が処理しました。'
export const crashBeats: (Beat & { list: string[][] })[] = [
  { lane: 0, code: 'ps -eo pid,ppid,args', text: 'Pumaのプロセスが3つあります。', list: before },
  {
    lane: 0,
    code: `kill -KILL ${victim}`,
    text: 'ワーカー0を強制終了しました。',
    state: 'refused',
    list: before.filter((p) => p[0] !== victim),
  },
  { lane: 2, code: '3件のリクエスト', text: answers(during), list: before.filter((p) => p[0] !== victim) },
  {
    lane: 1,
    code: log[0].replace(/ in .*/, ''),
    text: 'マスタープロセスが終了を検知し、代わりのワーカーを起動しました。',
    list: after,
  },
  { lane: 2, code: '続けて3件のリクエスト', text: answers(later), list: after },
]

export const queueShapes = [
  { value: '1x1', label: '1 × 1本' },
  { value: '1x5', label: '1 × 5本' },
  { value: '2x5', label: '2 × 5本' },
] as const
export type QueueShape = (typeof queueShapes)[number]['value']
export const counts = [
  { value: '4', label: '4件' },
  { value: '12', label: '12件' },
  { value: '24', label: '24件' },
] as const
export type Count = (typeof counts)[number]['value']
export const size = (shape: string) => shape.split('x').map(Number) as [processes: number, threads: number]
/** プロセスとスレッドごとに、処理したリクエストを帯で表示する。 */
const lanes = (rows: Row[], shape: string): SpanRow[] => {
  const [processes, threads] = size(shape)
  return Array.from({ length: processes * threads }, (_, i) => {
    const [worker, thread] = [Math.floor(i / threads), (i % threads) + 1]
    return {
      name: `プロセス${worker + 1}の${thread}本目`,
      spans: rows
        .filter((r) => r.worker === worker && r.thread === thread)
        .map((r) => ({ name: r.id + '件目', from: r.start, to: r.end, tone: 0 as const })),
      empty: '使われていません',
    }
  })
}
export function pickQueue(shape: QueueShape, n: Count) {
  const { rows } = records.queues.find((q) => q.shape === shape && q.n === Number(n))!
  const last = Math.max(...rows.map((r) => r.got))
  return {
    rows,
    lanes: lanes(rows, shape),
    last,
    longest: Math.max(...rows.map((r) => r.start - r.sent)),
    share: Array.from({ length: size(shape)[0] }, (_, w) => rows.filter((r) => r.worker === w).length),
  }
}
export const tally = (rows: Row[], now: number) => ({
  running: rows.filter((r) => r.start <= now && now < r.end).length,
  waiting: rows.filter((r) => now < r.start).length,
  done: rows.filter((r) => r.end <= now).length,
})

export const kinds = [
  { value: 'wait', label: 'I/O待ち' },
  { value: 'calc', label: '計算を続ける' },
  { value: 'both', label: '半分ずつ' },
] as const
export type Kind = (typeof kinds)[number]['value']
export const kindShapes = [
  { value: '1x1', label: '1 × 1本' },
  { value: '1x4', label: '1 × 4本' },
  { value: '2x2', label: '2 × 2本' },
  { value: '4x1', label: '4 × 1本' },
] as const
export type KindShape = (typeof kindShapes)[number]['value']
export function pickKind(shape: string, kind: Kind) {
  const { rows } = records.kinds.find((k) => k.shape === shape && k.kind === kind)!
  return {
    total: Math.max(...rows.map((r) => r.got)),
    rows: rows.map((r): SpanRow => ({
      name: `${r.id}件目　プロセス${r.worker + 1}`,
      spans: [
        { name: '待ち', from: r.sent, to: Math.max(r.start, r.sent), tone: 3 as const },
        { name: '処理', from: r.start, to: r.end, tone: 0 as const },
      ],
    })),
  }
}

export const queueModes = [
  { value: 'true', label: 'Reactor（デフォルト）' },
  { value: 'false', label: 'リクエストを処理するスレッド' },
] as const
export type QueueMode = (typeof queueModes)[number]['value']
export function pickSlow(mode: QueueMode) {
  const [slow, other] = records.slow.find((s) => String(s.queue) === mode)!.rows
  const rows: SpanRow[] = [
    {
      name: '送信が遅い人',
      spans: [{ name: '本文を送信中', from: slow.sent, to: slow.whole, tone: 2 }],
    },
    {
      name: 'Pumaのスレッド',
      spans: mode === 'false' ? [{ name: '本文の残りを待つ', from: slow.sent, to: slow.start, tone: 4 }] : [],
      empty: 'ほとんど空いています',
    },
    { name: '募集ページを開く人', spans: [{ name: '待ち時間', from: other.sent, to: other.got, tone: 1 }] },
  ]
  return { rows, wait: other.got - other.sent }
}
