import allocator from '../../../examples/allocator/records.json'
import records from '../../../examples/preload/records.json'
import type { Beat } from '../../components/Lab'

export const preloadData = records
const allocators: Record<string, string> = {
  glibc: 'デフォルト（glibc）',
  arena: 'デフォルト（MALLOC_ARENA_MAX=2）',
  jemalloc: 'jemalloc',
}
/** メモリの割り当て方ごとの、起動した後と、最後のリクエストを処理した後のRSS。 */
export const allocatorRows = allocator.runs.map((r) => [allocators[r.allocator], `${r.rss[0]}MB`, `${r.rss.at(-1)}MB`])
export const allocatorRequests = allocator.requests.at(-1)!

export const preloads = [
  { value: 'yes', label: 'マスタープロセスが読み込む' },
  { value: 'no', label: 'ワーカーが読み込む' },
] as const
export type Preload = (typeof preloads)[number]['value']
export const eagers = [
  { value: 'yes', label: 'true（起動中にまとめて）' },
  { value: 'no', label: 'false（必要になったとき）' },
] as const
export type Eager = (typeof eagers)[number]['value']
export interface LoadPick {
  preload: Preload
  eager: Eager
}
const roles = [
  ['parent', 'マスタープロセス'],
  ['worker0', 'ワーカー0'],
  ['worker1', 'ワーカー1'],
] as const
const files = [
  ['config.ru', 'Railsとgem'],
  ['event.rb', 'Eventクラス'],
] as const
export function pickLoad({ preload, eager }: LoadPick) {
  const r = records.loads.find((l) => l.preload === (preload === 'yes') && l.eager === (eager === 'yes'))!
  const has = (list: string[][], role: string, file: string) =>
    list.some((l) => l[0] === role && l[1] === file)
  const table = files.map(([file, name]) => [
    name,
    ...roles.map(([role]) =>
      has(r.boot, role, file) ? '起動時' : has(r.request, role, file) ? '最初のリクエスト時' : '',
    ),
  ])
  const read = (list: string[][], role: string) =>
    files.filter(([file]) => has(list, role, file)).map(([, name]) => name)
  const step = (list: string[][], role: string, lane: number, when: string): Beat[] => {
    const names = read(list, role)
    return names.length
      ? [
          {
            lane,
            code: names.join('、'),
            text: `${when}に読み込みました。`,
            state: when === '起動時' ? 'done' : 'waiting',
          },
        ]
      : []
  }
  const beats: Beat[] = [
    ...step(r.boot, 'parent', 0, '起動時'),
    { lane: 0, code: 'fork', text: 'プロセスを複製して、2つのワーカーを作りました。', state: 'quiet' },
    ...step(r.boot, 'worker0', 1, '起動時'),
    ...step(r.boot, 'worker1', 2, '起動時'),
    ...step(r.request, 'worker0', 1, '最初のリクエスト時'),
    ...step(r.request, 'worker1', 2, '最初のリクエスト時'),
  ]
  const times = (file: string) => [...r.boot, ...r.request].filter((l) => l[1] === file).length
  return { table, beats, rails: times('config.ru'), event: times('event.rb'), late: r.request.length > 0 }
}

export const steps = [
  { value: 'boot', label: '起動した後' },
  { value: 'read', label: '住所の一覧を読んだ後' },
  { value: 'gc', label: 'GCの後' },
  { value: 'write', label: '住所の一覧を書き換えた後' },
] as const
export type Step = (typeof steps)[number]['value']
export function pickMemory(preload: Preload, step: Step) {
  const { processes } = records.memory
    .find((m) => m.preload === (preload === 'yes'))!
    .steps.find((s) => s.step === step)!
  const sum = (key: 'rss' | 'pss') => processes.reduce((n, p) => n + p[key], 0)
  return {
    processes: processes.map((p, i) => ({ ...p, name: roles[i][1] })),
    rss: sum('rss'),
    pss: sum('pss'),
  }
}

export const places = [
  { value: 'parent', label: 'マスタープロセスがアプリを読み込むとき' },
  { value: 'worker', label: 'before_worker_boot（ワーカーの起動時）' },
] as const
export type Place = (typeof places)[number]['value']
export function pickStart(place: Place) {
  const r = records.starts.find((s) => s.place === place)!
  const alive = r.alive[0]
  return {
    ...r,
    ok: r.wrong === 0 && alive,
    rows: [
      {
        cells: ['在庫サーバーへの接続', r.wrong ? `${r.asked}件のうち${r.wrong}件で、別の品のレスポンスを受け取った` : `${r.asked}件とも、問い合わせた品のレスポンスを受け取った`],
        fit: r.wrong === 0,
      },
      {
        cells: [
          '空席数を数え直すスレッド',
          alive ? 'どちらのワーカーでも動いている' : 'どちらのワーカーでも止まっている',
        ],
        fit: alive,
      },
    ],
  }
}

export const stores = [
  { value: 'shared', label: 'クラスの変数' },
  { value: 'thread', label: 'Thread.current' },
  { value: 'current', label: 'CurrentAttributes' },
] as const
export type Store = (typeof stores)[number]['value']
export const scenes = [
  { value: 'overlap', label: '2人が同時に開く' },
  { value: 'after', label: '続けて別の人が開く' },
] as const
export type Scene = (typeof scenes)[number]['value']
const people: Record<string, string> = { ito: '伊藤さん', aoki: '青木さん', '': '表示なし' }
export function pickViewer(store: Store, scene: Scene) {
  const r = records.viewer.find((v) => v.store === store && v.scene === scene)!
  const expected = scene === 'overlap' ? ['ito', 'aoki'] : ['ito', '']
  const who =
    scene === 'overlap'
      ? ['伊藤さん（処理に0.6秒かかる）', '青木さん（0.2秒後に開く）']
      : ['伊藤さん', 'ログインしていない人']
  const rows = [r.first, r.second].map((got, i) => ({
    cells: [who[i], people[expected[i]], people[got]],
    fit: got === expected[i],
  }))
  return { rows, ok: rows.every((x) => x.fit) }
}
