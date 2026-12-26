import records from '../../../examples/redis_move/records.json'
import stale from '../../../examples/stale_seats/records.json'

export const moveData = records

/** 1つ目はメモリの上限に達したとき、残りは、ジョブが残っているRedisから新しいRedisへ移す3つの方法 */
export const redisViews = [
  { value: 'memory', label: 'メモリの上限' },
  { value: 'swap', label: 'REDIS_URLだけを変える' },
  { value: 'both', label: '前のSidekiqも動かす' },
  { value: 'ordered', label: '前のSidekiqの定期実行を止める' },
] as const
export type RedisView = (typeof redisViews)[number]['value']

export const memoryRows = (['allkeys-lru', 'noeviction'] as const).map((policy) => {
  const { jobs, kept, refused } = stale.evictions[policy]
  return [policy, `${jobs}件`, kept ? 'すべて成功' : '途中から失敗', refused ? '途中からエラー' : '成功']
})

const kinds = { waiting: '待っていたジョブ', scheduled: '時刻を指定したジョブ', retry: 'リトライを待っていたジョブ' } as const
export function moveRows(way: Exclude<RedisView, 'memory'>) {
  const { left, executed, cron } = records.ways[way]
  return [
    ...(Object.keys(kinds) as (keyof typeof kinds)[]).map((kind) => ({
      cells: [kinds[kind], `${records.loaded[kind]}件`, `${left[kind]}件`, executed[kind] ? `${executed[kind]}件を実行` : '実行されない'],
      fit: left[kind] === 0,
    })),
    { cells: ['切り替えた後に追加したジョブ', '1件', '0件', `${executed.new}件を実行`], fit: executed.new === 1 },
    { cells: ['定期実行（1つの時刻ごと）', '―', '―', `${cron[0]}回実行`], fit: cron[0] === 1 },
  ]
}
export const describeRedis: Record<RedisView, string> = {
  memory: '長く使われていないキーから削除する設定では、待っていた10件のジョブが失われました。',
  swap: '前のRedisに入っていた6件は、どれも実行されません。',
  both: '6件は実行されましたが、定期実行が同じ時刻に2回ずつ動きました。',
  ordered: '6件が実行され、定期実行も1回ずつです。',
}
