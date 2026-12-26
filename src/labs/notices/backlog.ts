import data from '../../../examples/job_backlog/records.json'
import type { BarRow } from '../../components/Lab'

export const backlogData = data
export const pickCase = (key: string) => data.cases.find((c) => c.key === key)!
/** 1件の秒数とスレッドの数から求めた、記録と同じ件数が終わるまでの秒数 */
export const planned = Math.round((data.people * pickCase('same').elapsed!) / 5)

const ways: Record<string, string> = {
  same: '同じキュー、スレッド5本',
  threads: '同じキュー、スレッド10本',
  limited: '同じキュー、スレッド10本、上限は1秒に30通',
  split: 'お知らせを bulk に分ける',
  batch: '1件で120人に送るジョブを bulk に分ける',
  apart: '同じジョブを、別のプロセスで処理する',
}
export const backlogRows = (keys: string[]) =>
  keys.map((key) => {
    const { confirmed, news, rejected } = pickCase(key)
    return [ways[key], `${confirmed.at(-1)}秒後`, `${news.last}秒後`, rejected ? `${rejected}回` : 'なし']
  })

export const caps = [
  { value: 'none', label: 'なし' },
  { value: '14', label: '1秒に14通' },
] as const
export const queues = [
  { value: 'same', label: 'お知らせと同じキュー' },
  { value: 'own', label: '先に処理する別のキュー' },
] as const
export interface Pile {
  /** たまっているお知らせの件数 */
  stack: number
  threads: number
  /** 1件にかかる秒数 */
  seconds: number
  /** 1秒に新しく追加される件数 */
  arriving: number
  cap: (typeof caps)[number]['value']
  queue: (typeof queues)[number]['value']
}
export const firstPile: Pile = { stack: 60_000, threads: 5, seconds: 0.25, arriving: 0, cap: 'none', queue: 'same' }

const round = (n: number) => Math.round(n * 10) / 10
export const count = (n: number) => Math.round(n).toLocaleString('ja-JP')
export function length(seconds: number) {
  if (seconds < 60) return `${Math.round(seconds)}秒`
  const minutes = Math.round(seconds / 60)
  return minutes < 60 ? `${minutes}分` : `${Math.floor(minutes / 60)}時間` + (minutes % 60 ? `${minutes % 60}分` : '')
}

export function drain({ stack, threads, seconds, arriving, cap, queue }: Pile) {
  const able = round(threads / seconds)
  const limit = cap === 'none' ? Infinity : Number(cap)
  const sent = Math.min(able, limit)
  const falling = round(sent - arriving)
  const empty = falling > 0 ? stack / falling : undefined
  // 確認メールより先に取り出されるのは、申し込む前に追加されたジョブだけ。
  const wait = queue === 'own' ? seconds : stack / sent
  const span = empty ?? 3600
  return {
    able,
    sent,
    falling,
    empty,
    wait,
    refused: round(able - sent),
    left: [0, 1, 2, 3, 4].map((n) => {
      const at = (span * n) / 4
      return { at, stack: Math.max(0, stack - falling * at) }
    }),
  }
}

export const rateBars = (pile: Pile): BarRow[] => {
  const { able } = drain(pile)
  return [
    { label: 'スレッドが処理できる数', parts: [{ name: '件数', value: able }] },
    ...(pile.cap === 'none' ? [] : [{ label: '配信サービスの上限', parts: [{ name: '件数', value: Number(pile.cap), tone: 2 as const }] }]),
    { label: '新しく追加される数', parts: [{ name: '件数', value: pile.arriving, tone: 4 }] },
  ]
}
export const stackBars = (pile: Pile): BarRow[] =>
  drain(pile).left.map(({ at, stack }) => ({ label: at ? length(at) + '後' : '今', parts: [{ name: '件数', value: Math.round(stack), tone: 0 }] }))

export function drainResult(pile: Pile) {
  const { falling, empty, wait, refused } = drain(pile)
  const speed =
    empty === undefined
      ? falling
        ? `1秒に${-falling}件ずつ増えるので、空になりません。`
        : '処理した分だけ追加されるので、件数が減りません。'
      : `1秒に${falling}件ずつ減り、${length(empty)}で空になります。`
  const mail =
    pile.queue === 'own' ? `今申し込んだ人の確認メールは、実行中の1件が終わればすぐに送信されます。` : `今申し込んだ人の確認メールは、${length(wait)}後に送信されます。`
  return { good: pile.queue === 'own' || wait <= 300, text: speed + mail + (refused > 0 ? `1秒に${refused}通は配信サービスに拒否されます。` : '') }
}
