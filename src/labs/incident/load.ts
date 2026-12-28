import records from '../../../examples/server_load/records.json'

/* 第86章 CPUとディスクの待ち。CPUが2つの使い捨ての仮想マシンで取った記録を使う。 */
export const states = [
  { value: 'idle', label: 'コピーする前' },
  { value: 'disk', label: '4つのログを同時にコピー' },
  { value: 'limited', label: '速さを制限してコピー' },
  { value: 'busy', label: '4つのプロセスが圧縮' },
  { value: 'steal', label: 'CPUの割り当てを減らして圧縮' },
] as const
export type State = (typeof states)[number]['value']
export const cpus = records.server.cpu

const sceneOf = (state: State) => records.scenes.find((s) => s.name === state)!
type Column = keyof (typeof records.scenes)[number]['rows'][number]
/** 1行目（起動してからの平均）を除いた5回の平均 */
export const mean = (state: State, ...columns: Column[]) => {
  const { rows } = sceneOf(state)
  return Math.round(rows.reduce((a, r) => a + columns.reduce((b, c) => b + r[c], 0), 0) / rows.length)
}
export const loadOf = (state: State) => sceneOf(state).load
/** 別の日のログから500を数え終わるまでの秒数。測っていない状態では null */
export const countOf = (state: State) => sceneOf(state).count

const results: Record<State, string> = {
  idle: '待っているプロセスはありません。',
  disk: 'CPUではなく、ディスクの読み書きを待っています。',
  limited: 'ディスクには、ほかの処理が使う余裕が残っています。',
  busy: 'CPUの順番を待つプロセスがあります。',
  steal: '割り当てられたCPUの時間が足りません。',
}
export function pickState(state: State) {
  const { vmstat, processes } = sceneOf(state)
  const [r, b, used, idle, wait, stolen] = [
    mean(state, 'r'),
    mean(state, 'b'),
    mean(state, 'us', 'sy'),
    mean(state, 'id'),
    mean(state, 'wa'),
    mean(state, 'st'),
  ]
  const rows = [
    { cells: ['r', `${r}`, 'CPUで計算しているか、順番を待っているプロセス'], fit: r <= cpus },
    { cells: ['b', `${b}`, 'ディスクの読み書きなどを待っているプロセス'], fit: b === 0 },
    { cells: ['us と sy', `${used}%`, 'CPUが計算していた時間'], fit: used < 90 },
    { cells: ['id', `${idle}%`, 'CPUが何もしていなかった時間'], fit: true },
    { cells: ['wa', `${wait}%`, 'CPUは空いていて、読み書きを待っていた時間'], fit: wait < 20 },
    { cells: ['st', `${stolen}%`, 'ほかの仮想マシンなどにCPUを使われた時間'], fit: stolen < 10 },
  ]
  // steal のロードアベレージには、直前に動かしていた4つのプロセスの分が残っているので表示しない。
  const load = state === 'steal' ? `計算に使えたのは${used}%だけです。` : `${cpus}つのCPUに対し、直前の1分のロードアベレージは${loadOf(state)[0]}です。`
  return {
    vmstat: vmstat.join('\n'),
    processes: processes.join('\n'),
    rows,
    ok: rows.every((x) => x.fit),
    result: load + results[state],
  }
}
