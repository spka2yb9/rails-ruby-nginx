import broken from '../../../examples/connection_errors/records.json'
import records from '../../../examples/pool/records.json'
import type { SpanRow } from '../../chapters/waiting/parts'

export const poolData = records

export const connectionErrors = broken
export const troubles = [
  { value: 'refused', label: 'MySQLが停止している' },
  { value: 'no_answer', label: '何も返ってこない' },
  { value: 'unknown_host', label: 'ホスト名が違う' },
  { value: 'password', label: 'パスワードが違う' },
  { value: 'cut_outside', label: 'リクエストの途中で切れた' },
  { value: 'cut_inside', label: 'トランザクションの途中で切れた' },
  { value: 'idle_inside', label: 'wait_timeout を超えた' },
] as const
export type Trouble = (typeof troubles)[number]['value']

interface Loan {
  ask: number
  lent?: number
  back?: number
}
const held = (loans: Loan[]) => loans.reduce((n, l) => n + (l.back ?? 0) - (l.lent ?? 0), 0)

export const styles = [
  { value: 'each', label: 'トランザクションにまとめない' },
  { value: 'within', label: 'トランザクションにまとめる' },
  { value: 'connection', label: 'connection' },
  { value: 'block', label: 'with_connection' },
] as const
export type Style = (typeof styles)[number]['value']
export function pickStyle(style: Style) {
  const r = records.styles[style]
  const loans = r.loans as Loan[]
  // SQLとSQLの間で最も長く空いた時間を、会員サービスのレスポンスを待っていた時間とみなす。
  const gaps = r.sqls.slice(1).map((s, i) => ({ from: r.sqls[i].to, to: s.from }))
  const ask = gaps.reduce((a, b) => (b.to - b.from > a.to - a.from ? b : a))
  const rows: SpanRow[] = [
    { name: 'リクエスト', spans: [{ name: '全体', from: 0, to: r.total, tone: 3 }] },
    { name: '会員サービス', spans: [{ name: 'レスポンス待ち', from: ask.from, to: ask.to, tone: 2 }] },
    {
      name: 'コネクション',
      spans: loans.map((l) => ({ name: '占有', from: l.lent!, to: l.back!, tone: 0 })),
    },
  ]
  return { rows, total: r.total, held: held(loans) }
}

export const pools = [
  { value: '2', label: '2本' },
  { value: '5', label: '5本' },
] as const
export type Pool = (typeof pools)[number]['value']
export const limits = [
  { value: '1', label: '1秒' },
  { value: '5', label: '5秒' },
] as const
export type Limit = (typeof limits)[number]['value']
export const manyStyles = styles.slice(0, 2) as unknown as readonly [(typeof styles)[0], (typeof styles)[1]]
export type ManyStyle = (typeof manyStyles)[number]['value']
export function pickMany(pool: Pool, limit: Limit, style: ManyStyle) {
  // コネクションの上限が5本なら誰も待たないので、タイムアウトの秒数が違っても同じ記録を使う。
  const r = records.many.find(
    (m) => m.pool === Number(pool) && m.style === style && (pool === '5' || m.limit === Number(limit)),
  )!
  const people = r.rows.map((row) => {
    const loans = row.loans as Loan[]
    return { ...row, loans, wait: Math.max(...loans.map((l) => (l.lent ?? row.got) - l.ask)) }
  })
  const rows = people.map((p, i): SpanRow => ({
    name: `${i + 1}人目　${p.status}`,
    spans: p.loans.flatMap((l) => [
      { name: 'コネクション待ち', from: l.ask, to: l.lent ?? p.got, tone: 4 as const },
      ...(l.lent === undefined ? [] : [{ name: '占有', from: l.lent, to: l.back!, tone: 0 as const }]),
    ]),
  }))
  return {
    rows,
    stat: r.stat,
    error: r.errors[0]?.replace(/:$/, ''),
    failed: people.filter((p) => p.status === 500).length,
    // 0.1秒以上待った人だけを数える。
    waited: people.filter((p) => p.wait >= 100).length,
    longest: Math.max(...people.map((p) => p.wait)),
    end: Math.ceil(Math.max(...people.map((p) => p.got)) / 100) * 100,
  }
}
/** pool.stat のうち、本文で読む項目 */
export const statRow = (s: { size: number; busy: number; idle: number; waiting: number }) =>
  [s.size, s.busy, s.idle, s.waiting].map(String)

export const samples = [
  { value: 'pool', label: 'サンプル1' },
  { value: 'sql', label: 'サンプル2' },
  { value: 'thread', label: 'サンプル3' },
  { value: 'lock', label: 'サンプル4' },
] as const
export type Sample = (typeof samples)[number]['value']
export const guesses = [
  { value: 'thread', label: 'Pumaのスレッド' },
  { value: 'pool', label: 'DBのコネクション' },
  { value: 'sql', label: 'SQLの結果' },
  { value: 'lock', label: '行のロック' },
] as const
export type Guess = (typeof guesses)[number]['value']
const count = (n: number) => Math.round(n).toLocaleString('ja-JP')
export function clues(name: Sample) {
  const c = records.causes[name]
  const running = c.list.filter((l) => l.Command === 'Query')
  return {
    user: c.user,
    took: c.took,
    db: c.db,
    waiting: c.stat.waiting,
    locked: c.locks.length > 0,
    rails: c.completed,
    stat: `size: ${c.stat.size}, busy: ${c.stat.busy}, idle: ${c.stat.idle}, waiting: ${c.stat.waiting}`,
    list: running.map((l) => l.Info!),
    locks: c.locks.map((l) => `${l.trx_state}　${l.trx_query}`),
  }
}
/** 選んだ原因が実行記録と一致するか。記録の値だけで判定する。 */
export function check(name: Sample, guess: Guess): { fits: boolean; why: string } {
  const c = clues(name)
  const before = c.user - c.took
  if (guess === 'thread')
    return before > 500
      ? {
          fits: true,
          why: `ユーザーは${count(c.user)}ミリ秒待ちましたが、Railsの処理は${count(c.took)}ミリ秒です。Railsの処理が始まる前に待っていました。`,
        }
      : {
          fits: false,
          why: `Railsの処理だけで${count(c.took)}ミリ秒かかりました。スレッドに割り当てられた後に待っていました。`,
        }
  if (guess === 'pool')
    return c.waiting
      ? {
          fits: true,
          why: `コネクションを待っているスレッドが${c.waiting}本あります。Railsの処理は長いのに、ActiveRecordは${count(c.db)}ミリ秒です。`,
        }
      : { fits: false, why: 'waiting が0なので、コネクションを待っているスレッドはありません。' }
  if (guess === 'lock')
    return c.locked
      ? {
          fits: true,
          why: 'MySQLに LOCK WAIT のトランザクションがあります。ほかの処理が同じ行をロックしています。',
        }
      : { fits: false, why: 'LOCK WAIT のトランザクションはありません。' }
  if (c.locked)
    return {
      fits: false,
      why: 'SQLの実行は長く続いていますが、LOCK WAIT があります。検索に時間がかかっているのではなく、行のロックを待っています。',
    }
  return c.db > 500
    ? { fits: true, why: `ActiveRecordが${count(c.db)}ミリ秒です。MySQLでは、同じSQLが実行中のままです。` }
    : { fits: false, why: `ActiveRecordは${count(c.db)}ミリ秒なので、SQLの実行に時間はかかっていません。` }
}

export interface Plan {
  hosts: number
  workers: number
  threads: number
  pool: number
  busy: number
  limit: '60' | '151'
}
export const dbLimits = [
  { value: '60', label: '60本' },
  { value: '151', label: '151本' },
] as const
export const JOB = 5
export const SPARE = 10
/** どのリクエストも開始から終了までコネクションを占有し、各ワーカーに均等に振り分けられるときの数 */
export function estimate(p: Plan) {
  const processes = p.hosts * p.workers
  const running = Math.min(p.busy, processes * p.threads)
  const using = Array.from({ length: processes }, (_, i) =>
    Math.min(Math.ceil((running - i) / processes), p.pool),
  ).reduce((a, b) => a + b, 0)
  const web = processes * Math.min(p.threads, p.pool)
  return {
    processes,
    using,
    forPool: running - using,
    forThread: p.busy - running,
    web,
    total: web + JOB + SPARE,
    over: web + JOB + SPARE > Number(p.limit),
  }
}
