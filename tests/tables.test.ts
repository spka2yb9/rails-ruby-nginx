import { expect, it } from 'vitest'
import practice from '../src/chapters/practice/E14.tsx?raw'
import { peak } from '../src/chapters/practice/e14.task'
import * as t from '../src/labs/growth/tables'
import { prose } from './ruby'

const text = prose('src/chapters/growth/Tables.tsx')
const { kinds, fill } = t.keyData

it('UUIDの主キーはテーブルを大きくし、v7なら連番と同じようにページを使う', () => {
  expect(t.sizeOf('v4_text') / t.sizeOf('number')).toBeGreaterThan(2)
  for (const kind of ['public', 'v4', 'v7'] as const) {
    expect(t.sizeOf(kind)).toBeGreaterThan(t.sizeOf('number'))
    expect(t.sizeOf(kind)).toBeLessThan(t.sizeOf('v4_text'))
  }
  expect(t.average('v7')).toBeGreaterThan(85)
  expect(t.average('number')).toBeGreaterThan(85)
  for (const kind of ['v4_text', 'v4'] as const) expect(t.average(kind)).toBeLessThan(75)
  // 連番と公開用のUUIDでは、ほかのインデックスの大きさは変わらない
  expect(kinds.public.pages.by_event).toBe(kinds.number.pages.by_event)
  expect(kinds.v4_text.pages.by_event).toBeGreaterThan(2 * kinds.number.pages.by_event)
  expect(kinds.v4_text.splits).toBeGreaterThan(1.5 * kinds.number.splits)
  // 読み直すページが増えるのは、バッファプールより大きくなった文字列のUUID
  expect(kinds.v4_text.reads).toBeGreaterThan(10 * Math.max(kinds.v4.reads, kinds.v7.reads, kinds.number.reads))
  expect([t.keyData.total, t.mb(t.keyData.pool)]).toEqual([300_000, 64])
  for (const { value } of t.keyKinds) expect(fill[value].length).toBeGreaterThan(20)
  expect(t.describeKey('number')[1]).toBe('good')
  expect(t.describeKey('v4_text')[1]).toBe('bad')
})

it('1ミリ秒ずらして作ったUUID v7は、先頭の12桁が1だけ違う', () => {
  const [a, b] = t.keyData.examples.v7.map((uuid) => uuid.replaceAll('-', ''))
  expect(parseInt(b.slice(0, 12), 16) - parseInt(a.slice(0, 12), 16)).toBe(1)
  expect(a[12]).toBe('7')
  expect(t.keyData.examples.v4[0][14]).toBe('4')
  expect(t.keyData.int_limit).toContain('2147483647')
})

it('反映が遅れると、プライマリから読む人だけに予約が表示される', () => {
  const seen = (way: t.Reading, state: t.ReplicaState) => {
    const { own, roster, later } = t.replicaData.settings[way][state]
    return [own, roster, later].map((s) => `${s.database} ${s.shown}`)
  }
  expect(seen('replica', 'late')).toEqual(['db02 false', 'db02 false', 'db02 false'])
  expect(seen('selector', 'late')).toEqual(['db01 true', 'db02 false', 'db02 false'])
  expect(seen('replica', 'ready')).toEqual(['db02 true', 'db02 true', 'db02 true'])
  expect(seen('selector', 'ready')).toEqual(['db01 true', 'db02 true', 'db02 true'])
  expect(t.describeReplica('selector', 'late')[0]).toBe('主催者、2秒後の伊藤さんには、保存した予約が表示されません。')
  expect(t.replicaData.settings.replica.late.status).toMatchObject({ Replica_SQL_Running: 'No', Seconds_Behind_Source: 'NULL' })
  for (const { value: way } of t.readings)
    for (const { value: state } of t.replicaStates) {
      expect(t.replicaData.settings[way][state].created).toBe('db01')
      expect(t.replicaData.settings[way][state].recovered.shown).toBe(true)
      expect(t.replicaBeats(way, state)).toHaveLength(5)
    }
})

it('GETの中の更新は、書き込みの直後でもエラーになる', () => {
  const { write_in_get, write_after_post, down, lag } = t.replicaData
  for (const refused of [write_in_get, write_after_post])
    expect(refused).toMatchObject({ status: 500, error: 'ActiveRecord::ReadOnlyError' })
  expect(down.get.status).toBe(500)
  expect(down.post).toEqual({ status: 201, database: 'db01' })
  expect(lag.rows).toBe(200_000)
  expect(lag.once.arrived).toBeGreaterThan(3 * lag.batches.arrived)
  expect(lag.quiet.median).toBeLessThan(100)
})

it('DELETEではファイルが小さくならず、DROP PARTITIONではすぐに小さくなる', () => {
  const { ways, partitions, plans } = t.purgeData
  expect([t.leftOf('delete'), t.leftOf('batches')]).toEqual([100, 100])
  expect(t.leftOf('drop')).toBeLessThan(60)
  expect(ways.drop.before).toBeGreaterThan(1.5 * ways.delete.before)
  expect(t.purgeSql('delete')).toBe("DELETE FROM search_logs\nWHERE created_at < '2026-12-31 15:00:00'")
  expect(t.purgeSql('batches')).toContain('AND id IN (1, 2, 3, …)')
  expect(ways.batches.times).toBe(300)
  expect(t.purgeSql('drop')).toBe(
    'ALTER TABLE search_logs\nDROP PARTITION\n  p202607, p202608, p202609,\n  p202610, p202611, p202612',
  )
  expect(ways.batches.ms).toBeGreaterThan(ways.delete.ms)
  expect(ways.drop.ms).toBeLessThan(ways.delete.ms / 3)
  expect(partitions).toHaveLength(13)
  expect(partitions[0].slice(0, 2)).toEqual(['p202607', "'2026-07-31 15:00:00'"])
  expect(partitions.at(-1)![0]).toBe('p202707')
  expect(plans.month.partitions).toBe('p202706')
  for (const plan of [plans.id, plans.words]) expect(plan.partitions!.split(',')).toHaveLength(13)
  expect(t.purgeData.composite.primary_key).toEqual(['id', 'created_at'])
  expect(t.purgeData.rotated.added).toHaveLength(2)
  expect(t.purgeData.schema).toContain('PARTITION p202707')
  expect(t.purgeData.summary.raw_ms).toBeGreaterThan(5 * t.purgeData.summary.summed_ms)
  // 本文の「約30万行」
  expect(Math.round(t.purgeData.summary.rows / 10_000)).toBe(30)
  expect(text).toContain('2027年7月分までしかないテーブル')
})

it('直接の変更では申し込みが待ち、入れ替えでは待たない', () => {
  const { direct, tool, words } = t.swapData
  expect(direct.longest).toBeGreaterThan(0.9 * (direct.to - direct.from))
  expect(direct.slow).toBeGreaterThan(10)
  for (const run of [tool, words]) {
    expect(run.slow).toBe(0)
    expect(run.failed).toBe(0)
  }
  expect(tool.longest).toBeLessThan(300)
  expect(t.swapSteps().map((s) => s[0])).toEqual([...t.swapSteps().map((s) => s[0])].sort((a, b) => parseFloat(a) - parseFloat(b)))
  expect(t.swapSteps()).toHaveLength(7)
  expect(t.swapData.keys_after.map((k) => k[0])).toEqual(t.swapData.keys_before.map((k) => '_' + k[0]))
  expect(t.swapData.referenced.status).not.toBe(0)
  expect(t.swapData.no_privilege.lines.at(-1)![1]).toContain('Access denied')
  expect(t.swapData.migration_error).toContain('先に pt-online-schema-change で変更してください')
})

it('2台に分けると、番号、重複、会員、トランザクションが1台の中だけになる', () => {
  const { ids, email, account, transfer, count } = t.shardData
  expect(ids).toEqual({ single: [1, 2], sharded: [1, 1] })
  expect(email).toEqual({ single: 'ActiveRecord::RecordNotUnique', sharded: '成功' })
  expect(account).toEqual({ single: '伊藤', sharded: '森' })
  expect(transfer.single).toMatchObject({ ticket: 'confirmed', added: 0 })
  expect(transfer.sharded).toMatchObject({ ticket: 'confirmed', added: 1 })
  expect(transfer.sharded.error).toBe(transfer.single.error)
  expect(count.each).toHaveLength(2)
  for (const { value } of t.shardTasks) expect(t.shardRows(value)).toHaveLength(2)
})

it('演習e14の解答例に書いた数は、渡した資料から計算した値と同じ', () => {
  const answer = prose('src/chapters/practice/E14.tsx')
  const read = (pattern: RegExp) => peak.match(pattern)!.slice(1).map(Number)
  const [orders, orderSeconds] = read(/注文　+1秒に *(\d+)件。Railsの処理は1件([\d.]+)秒/)
  const [menus, menuSeconds] = read(/メニューの表示　1秒に(\d+)件。Railsの処理は1件([\d.]+)秒/)
  const [threads, yen] = read(/スレッドは1台(\d+)本、料金は1台1時間(\d+)円/)
  const [limit, sidekiq, work] = read(/上限は(\d+)本。アプリは1台10本、Sidekiqは(\d+)本、\s+作業用に(\d+)本/)
  const [total, allowed, left] = read(/(\d+),000件。SLOは成功率99\.5%以上で、許容できる失敗は(\d+)件。残りは(\d+)件/)
  const now = orders * orderSeconds + menus * menuSeconds
  const others = sidekiq + work
  expect(answer).toContain(`合計${now.toFixed(1)}本です。サーバー2台の${2 * threads}本`)
  expect(answer).toContain(`来月は3倍の${(3 * now).toFixed(1)}本`)
  // 1台が停止しても足りる台数は、3台ではなく4台
  expect(2 * threads).toBeLessThan(3 * now)
  expect(3 * threads).toBeGreaterThan(3 * now)
  expect(6 * threads + others).toBeGreaterThan(limit)
  expect(practice).toContain(`'${6 * threads + others}本で、上限の${limit}本を超える'`)
  expect(answer).toContain(`4台なら${4 * threads + others}本で収まります`)
  expect(answer).toContain(`${(2 * 730 * yen).toLocaleString('ja-JP')}円かかります`)
  expect(practice).toContain(`'${(3 * orders * orderSeconds).toFixed(1)}本'`)
  expect(answer).toContain(`追加の料金は${yen * 1.5 * 5}円（${yen}円 × 1.5時間 × 5日）`)
  expect(total * 1000 * 0.005).toBeCloseTo(allowed)
  expect(left / allowed).toBeLessThan(0.25)
})
