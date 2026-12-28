import { beforeAll, describe, expect, it } from 'vitest'
import { commandOf, logCommands, structuredLog } from '../src/labs/measure/structuredLog'
import initSqlJs, { type SqlJsStatic } from 'sql.js'
import bulkRecords from '../examples/bulk_write/records.json'
import goalRecords from '../examples/goals/records.json'
import quietLog from '../examples/quiet_log/records.json'
import { itemRows, rateOf, review, safe, today, TOTAL, totalOf, type Plan } from '../src/labs/measure/bill'
import {
  average,
  byServer,
  countLines,
  describeWatch,
  errorBudget,
  monthly,
  percentile,
  receptions,
  spend,
  waitsOf,
  watch,
  type Goal,
} from '../src/labs/measure/goals'
import { displayData, judgeDisplay, largestOf, momentsOf, openings, photos, sceneOf, type Photo } from '../src/labs/measure/display'
import {
  asks,
  breakdown,
  costs,
  describeRounds,
  labelOf,
  lockSpan,
  median,
  metrics,
  pickAsk,
  pickRounds,
  rosterAsk,
  sampledLines,
  slowBooking,
  spanData,
  spanOf,
  tookOf,
} from '../src/labs/measure/spans'
import {
  arriving,
  CONNECTION_LIMIT,
  connections,
  describePeople,
  detects,
  loadData,
  lockLimit,
  met,
  model,
  needed,
  outcomeOf,
  plans,
  PRICE,
  priceOf,
  runOf,
  rushes,
  simulate,
  stopOf,
  took,
  type Scene,
} from '../src/labs/measure/load'
import { judge, needWays, outcome, readOf, relationData, sent, sum, waysOf } from '../src/labs/measure/associations'
import cdnRecords from '../examples/cdn_assets/records.json'
import { describeCdn, permits, pickCdn, policies } from '../src/labs/measure/cdn'
import { memoryRows } from '../src/labs/measure/redis'
import { runSteps } from '../src/labs/sqlSteps'
import { digest, load, ranking } from '../src/labs/measure/digest'
import {
  conditions,
  countReads,
  describeMoving,
  eraseOf,
  exportOf,
  indexData,
  layout,
  orders,
  pageNumbers,
  pageOf,
  planKeys,
  planOf,
  planSetup,
  rowsRead,
  searches,
  searchSql,
  unusedIndex,
  usable,
  writeSets,
} from '../src/labs/measure/indexes'
import {
  cacheStoreRows,
  describeMoments,
  describeRace,
  describeRush,
  describeForm,
  describeShared,
  describeVisits,
  formOf,
  formWays,
  judgeRows,
  jobRows,
  keyWays,
  limitRows,
  momentRows,
  outages,
  pageWays,
  raceBeats,
  raceWays,
  rushOf,
  sharedPages,
  staleData,
  stateAt,
  visitsOf,
} from '../src/labs/measure/stale'
import {
  deployWays,
  describeList,
  errorLine,
  fragmentData,
  listChanges,
  listOf,
  listWays,
  turnRows,
  turnsOf,
  type ListWay,
} from '../src/labs/measure/fragments'

let SQL: SqlJsStatic
beforeAll(async () => {
  SQL = await initSqlJs()
})

describe('第77章の構造化ログ', () => {
  it('JSONの記録から数えた理由と経路が、本文の件数と一致する', () => {
    const output = (part: string) => commandOf(part).output
    expect([output('grep -c 満席'), output('handled')]).toEqual(['6', '11'])
    const counts = (part: string) => output(part).split('\n').map((l) => l.trim())
    expect(counts('| .reason')).toEqual(['1 already_booked', '4 closed', '11 full'])
    expect(counts('| .source')).toEqual(['3 api', '2 host', '6 web'])
    expect(structuredLog.statuses['409']).toBe(16)
    expect(structuredLog.masked).toEqual({ name: '[FILTERED]', event_id: 8 })
    expect(structuredLog.own).toContain('action_controller.request_completed')
    expect(Object.keys(JSON.parse(output('tail -n 1')))).toEqual(['at', 'event', 'request_id', 'event_id', 'source', 'reason'])
    expect(logCommands.every((c) => c.note)).toBe(true)
    expect(logCommands.at(-1)!.output).toMatch(/events\/6[\s\S]+in 1\dms/)
  })
})

describe('第77章のSLOとアラート', () => {
  it('画面の計算が、教材に載せたRubyのコードの結果と同じになる', () => {
    for (const { value } of receptions)
      expect(goalRecords.percents.map((p) => percentile(waitsOf(value), p))).toEqual(goalRecords.waits[value])
    for (const place of ['balancer', 'rails'] as const)
      for (const [good, key] of [['answered', 'any'], ['soon', 'soon']] as const)
        expect(countLines(place, 'booking', good).rate).toBeCloseTo(goalRecords.rates[place][key], 3)
    for (const [total, goal, count] of goalRecords.budgets) expect(errorBudget(total, String(goal) as Goal)).toBe(count)
  })

  it('平均は同じでも、長く待った人が違う', () => {
    const [stars, photo] = [waitsOf('stars'), waitsOf('photo')]
    expect([average(stars), average(photo)]).toEqual([1100, 1100])
    expect(photo.filter((ms) => ms < 500)).toHaveLength(17)
    expect([percentile(photo, 95), percentile(stars, 95)]).toEqual([4500, 1220])
    const each = byServer(photo).map((ms) => percentile(ms, 90))
    expect(average(each)).not.toBe(percentile(photo, 90))
  })

  it('集計の条件と停止した時間帯で変わる件数が、本文と同じになる', () => {
    const rates = [countLines('balancer', 'booking', 'done').rate, countLines('rails', 'all', 'answered').rate]
    expect(rates).toEqual([0.5, 15 / 16])
    expect(countLines('balancer', 'booking', 'answered').rows.filter((r) => r.verdict === 'bad').map((r) => r.status)).toEqual([500, 502, 504])
    // 504を返した後も続いた処理は、Railsのログの方が長い
    expect((['balancer', 'rails'] as const).map((p) => countLines(p, 'booking', 'done').rows.find((r) => r.status === 504)!.ms)).toEqual([60000, 63200])
    expect(spend(10000, '995', 'noon', 1)).toEqual({ allowed: 50, failed: 120, left: -80 })
    expect(spend(10000, '995', 'night', 30)).toMatchObject({ failed: 6, left: 34 })
    expect(spend(10000, '999', 'night', 30)).toMatchObject({ allowed: 10, left: -6 })
    expect(errorBudget(20000, '995')).toBe(100)
  })

  it('アラートが出る時刻と止まる時刻が、本文と同じになる', () => {
    expect(monthly).toBe(4032)
    const at = (...args: Parameters<typeof watch>) => {
      const { from, to } = watch(...args)
      return [from, to]
    }
    expect(at('short', 'minute')).toEqual([121, 122])
    expect(at('short', 'hour')).toEqual([null, null])
    expect(at('sudden', 'hour')).toEqual([142, 218])
    expect(at('sudden', 'both')).toEqual([142, 183])
    expect(at('slow', 'both')).toEqual([null, null])
    expect(describeWatch('slow', 'pair')).toContain('4時間28分後の15:28にアラートが出て、21:00になっても続いています')
    expect(watch('slow', 'both').usedAll).toBeCloseTo(0.12, 2)
    expect((0.04 * 20 * 60 * 10) / monthly).toBeCloseTo(0.12, 2)
    // エラー率7.2%が60分続くと約2%、4%なら3日半で使い切る。
    expect((14.4 * 60) / (28 * 24 * 60)).toBeCloseTo(0.02, 2)
    expect((28 * 0.005) / 0.04).toBeCloseTo(3.5)
  })
})

describe('第78章のトレースと計測', () => {
  it('子のスパンが親の中に収まり、SQLの本数がログと一致する', () => {
    for (const { spans, lines } of asks) {
      for (const s of spans.slice(1)) {
        expect(labelOf(s)).toBeTruthy()
        expect(s.from).toBeGreaterThanOrEqual(spans[s.parent!].from)
        expect(s.to).toBeLessThanOrEqual(spans[s.parent!].to)
      }
      // BEGINとCOMMITは、ログの本数に入らない。
      const sql = spans.filter((s) => s.name.startsWith('sql') && !/^(BEGIN|COMMIT)/.test(s.detail!))
      expect(lines.at(-1)).toContain(`(${sql.length} queries, 0 cached)`)
      expect(lines.join()).not.toMatch(/127\.0|password|session/i)
    }
  })

  it('遅い申し込みは行ロック、名簿はRubyの処理に時間がかかった', () => {
    expect(tookOf(slowBooking)).toBeGreaterThan(300)
    expect(spanOf(slowBooking, lockSpan) / tookOf(slowBooking)).toBeGreaterThan(0.8)
    expect(Number.parseFloat(metrics[0][2])).toBeLessThan(100)
    expect(Number.parseFloat(metrics[0][3])).toBe(Math.round(tookOf(slowBooking)))
    expect(pickAsk(rosterAsk).spans.filter((s) => s.name.startsWith('sql')).every((s) => s.to - s.from < 10)).toBe(true)
    const [views, sql] = [/Views: ([\d.]+)/, /ActiveRecord: ([\d.]+)/].map((re) => Number(pickAsk(rosterAsk).lines.at(-1)!.match(re)![1]))
    expect((tookOf(rosterAsk) - views - sql) / 1000).toBeCloseTo(0.45, 2)
    expect(breakdown('rails').unknown / breakdown('whole').unknown).toBeGreaterThan(0.9)
    expect(breakdown('own').unknown).toBeLessThan(30)
  })

  it('調べる内容ごとの説明が記録と合う', () => {
    expect(costs.lock.cpu / costs.lock.wall).toBeLessThan(0.01)
    expect(costs.pairwise.cpu / costs.pairwise.wall).toBeGreaterThan(0.9)
    for (const job of [costs.lock, costs.pairwise]) expect(job.wall / 1000).toBeCloseTo(0.4, 1)
    expect(costs.pairwise.kept).toBeLessThan(20)
    const { total, lines } = sampledLines()
    const top = lines.reduce((a, b) => (b.count > a.count ? b : a))
    expect(top.text).toContain('unicode_normalize')
    expect(top.count / total).toBeGreaterThan(0.6)
    expect(spanData.yjit).toBe(true)
  })

  it('計測回数と人数を変えた結果が本文と合う', () => {
    const [a, b] = pickRounds('same', '300', 30).map(median)
    expect(a).not.toBe(b)
    expect(Math.max(a, b) / Math.min(a, b)).toBeLessThan(1.2)
    const [before, after] = pickRounds('change', '300', 30)
    expect(Math.min(...before)).toBeGreaterThan(Math.max(...after))
    const small = median(pickRounds('change', '30', 30)[0])
    expect(small).toBeLessThan(3.5)
    expect(median(before) / small).toBeGreaterThan(80)
    for (const [n, words] of [[1, 'Aが2%'], [5, 'Aが10%'], [9, 'Bが2%'], [30, 'Aが2%']] as const)
      expect(describeRounds('same', '300', n)).toContain(words)
    expect(spanData.first[0] / spanData.first[1]).toBeGreaterThan(10)
  })
})

describe('第79章のN+1クエリ', () => {
  it('人数と表示する内容を変えたときのSQLの本数が、本文と同じになる', () => {
    expect([3, 30, 300].map((n) => sent('history', 'each', n as 3))).toEqual([7, 34, 304])
    expect([3, 30, 300].map((n) => sent('actor', 'each', n as 3))).toEqual([10, 64, 604])
    expect([3, 30, 300].map((n) => sent('actor', 'early', n as 3))).toEqual([6, 6, 6])
    expect(relationData.pages.actor['300'].log).toBe('804 queries, 200 cached')
    expect(sum(relationData.pages.history['300'].queries, 'rows')).toBe(3 + 300 + 500)
    expect(sum(relationData.fixed.self['300'].queries, 'count')).toBe(5)
  })

  it('書き方ごとの名簿と行数が、本文と同じになる', () => {
    expect(waysOf('renamed').map(({ value }) => judge('renamed', value).ok)).toEqual([false, false, false, false, true])
    expect(waysOf('all').map(({ value }) => judge('all', value).ok)).toEqual([true, true, true, false])
    expect(judge('renamed', 'includes').text).toContain('「予約」が抜けています')
    expect(judge('renamed', 'joins').text).toContain('2回表示されました')
    expect(readOf('renamed', 'preload', 3).error).toContain('Unknown column')
    expect(sum(readOf('all', 'eager_load', 300).queries, 'rows')).toBe(500)
    expect(relationData.after.map(([, n]) => n)).toEqual([2, 32, 2, 32, 2, 32])
  })

  it('必要な値の取得方法と、N+1クエリを検知した結果が、本文と同じになる', () => {
    const pick = (need: 'names' | 'counts' | 'any', key: 'models' | 'rows' | 'sent') => needWays(need).map((w) => w.value[key])
    expect(pick('names', 'models')).toEqual([300, 300, 0])
    expect(pick('counts', 'sent')).toEqual([2, 301, 1])
    expect(pick('counts', 'models')).toEqual([800, 300, 0])
    expect(pick('any', 'rows')).toEqual([200, 1, 1])
    expect(needWays('any')[2].code).toContain('exists?')
    expect(outcome('forgot', 'none').output).toContain('55 queries, 20 cached')
    expect(outcome('forgot', 'strict').failed).toBe(true)
    expect(outcome('forgot', 'rspec').output).toMatch(/expected: 10\n\s+got: 55/)
    expect(outcome('fixed', 'rspec').failed || outcome('fixed', 'strict').failed).toBe(false)
    expect(relationData.n_plus_one_only).toMatchObject({ organizer: 1, tickets: 3 })
    expect(relationData.n_plus_one_only.history).toContain('changes_log cannot be lazily loaded')
  })
})

describe('第78章のブラウザでの表示時間', () => {
  it('写真の大きさ、幅と高さ、gzip、lazy の結果が、本文と同じになる', () => {
    expect(displayData.log).toMatch(/^Completed 200 OK in [01]ms/)
    const first = (photo: Photo) => largestOf(photo, 'first')
    expect([first('original') > 15_000, first('small') < 2500, first('gzip') < first('size'), first('lazy') > first('gzip') + 100]).toEqual([true, true, true, true])
    // 写真が届くと、幅と高さのない場合だけボタンが動く。
    expect(photos.map((p) => [p.value, sceneOf(p.value, 'next').button.length])).toEqual([['original', 2], ['small', 2], ['size', 1], ['gzip', 1], ['lazy', 1]])
    expect(photos.map((p) => judgeDisplay(p.value, 'next').ok)).toEqual([false, false, true, true, true])
    // 先頭の写真に lazy を付けると、CSSを受信した後にリクエストが始まる。
    expect(sceneOf('lazy', 'first').photo.from).toBeGreaterThan(sceneOf('lazy', 'first').css.to)
    expect(sceneOf('gzip', 'first').photo.from).toBeLessThan(sceneOf('gzip', 'first').css.to)
    // gzipを有効にしても、写真の大きさは変わらない。
    expect(sceneOf('gzip', 'first').photo.sent).toBe(sceneOf('size', 'first').photo.sent)
    expect(sceneOf('gzip', 'first').css.sent * 3).toBeLessThan(sceneOf('size', 'first').css.sent)
    expect(displayData.photo.original.latitude).toBeTruthy()
    expect([displayData.photo.page.latitude, displayData.photo.variant.latitude]).toEqual([null, null])
  })
  it('画面の見本は、記録した時刻の順番に進み、最後に写真が全部表示される', () => {
    for (const { value: photo } of photos)
      for (const { value: opening } of openings) {
        const moments = momentsOf(photo, opening)
        expect(moments.map((m) => m.at)).toEqual(moments.map((m) => m.at).sort((a, b) => a - b))
        expect(moments.at(-1)).toMatchObject({ received: 1, spaced: true, shown: true })
      }
    expect(momentsOf('small', 'next').map((m) => m.spaced)).toEqual([false, false, true, true])
    expect(momentsOf('original', 'first')).toHaveLength(6)
  })
})

describe('第80章のインデックス', () => {
  it('図で範囲の絞り込みに使ったカラムが、SQLiteの実行計画と同じになる', () => {
    for (const { value: order } of orders)
      for (const { value: search } of searches) {
        const [{ tables, error }] = runSteps(SQL, planSetup(order), ['EXPLAIN QUERY PLAN ' + searchSql(search)])
        expect(error).toBeUndefined()
        const plan = String(tables[0].values[0][3])
        const columns = usable(order, search)
        expect(plan, `${order} ${search}`).toMatch(columns.length ? /^SEARCH/ : /^SCAN/)
        if (columns.length)
          expect(plan).toContain(`(${columns.map((c) => c + (c === 'source' ? '=?' : '>?')).join(' AND ')})`)
      }
  })

  it('どのインデックスでも条件に合う予約は同じで、余分に読む件数だけが違う', () => {
    for (const { value: search } of searches) {
      const hits = orders.map(({ value }) => layout(value, search).filter((r) => r.hit).map((r) => r.id).sort())
      for (const h of hits) expect(h).toEqual(hits[0])
      for (const { value } of orders) expect(layout(value, search).every((r) => r.read || !r.hit)).toBe(true)
    }
    const extra = (o: 'source' | 'time_first' | 'source_first') => layout(o, 'both').filter((r) => r.read && !r.hit).length
    expect(extra('source_first')).toBe(0)
    expect(Math.min(extra('source'), extra('time_first'))).toBeGreaterThan(0)
  })

  it('MySQLで読んだ件数が、本文の表と同じになる', () => {
    expect(planKeys.map(({ value }) => countReads(value))).toEqual([
      { index: 0, table: 100000 },
      { index: 10000, table: 10000 },
      { index: 3450, table: 3450 },
      { index: 3450, table: 300 },
      { index: 300, table: 300 },
      { index: 300, table: 0 },
    ])
    expect(planOf('source').explain.rows).toBe(18142)
    expect(planKeys.filter(({ value }) => !planOf(value).explain.Extra.includes('filesort')).map((p) => p.value)).toEqual(['created_at', 'time_first', 'source_first'])
    expect(indexData.redundant.map((r) => r[0])).toEqual(['index_reservations_on_event_id'])
  })

  it('インデックスが使われない条件の結果が、本文と同じになる', () => {
    expect(conditions.map(({ ways }) => ways.map(({ run }) => [rowsRead(run), run.returned]))).toEqual([
      [[100000, 312], [500, 500]],
      [[100000, 2], [1, 1]],
      [[100000, 1], [1, 1]],
      [[99000, 99000], [100000, 99000]],
      [[1000, 1000], [100000, 1000]],
    ])
    // 日付に変換した条件では、日本時間の0時から9時までの予約が抜ける。
    expect([unusedIndex.day.both, unusedIndex.first, unusedIndex.last.range]).toEqual([312, { date: '7月2日 9:01', range: '7月2日 0:00' }, '7月2日 23:57'])
    expect(unusedIndex.code.number.codes).toEqual(['00040200', '00040200-2'])
    expect(unusedIndex.code.number.warnings[0]).toContain('type or collation conversion')
    for (const { sql, returned, explain } of [unusedIndex.rails.column, unusedIndex.rails.placeholder]) {
      expect(sql).toMatch(/member_code = '40200'\)?$/)
      expect([returned, explain.key]).toEqual([0, 'by_member_code'])
    }
    // 予約中の99%を取得するときはインデックスを使うほうが遅く、キャンセル済みの1%では速い。
    expect(unusedIndex.confirmed.used.ms).toBeGreaterThan(unusedIndex.confirmed.without.ms)
    expect(unusedIndex.cancelled.used.ms).toBeLessThan(unusedIndex.cancelled.without.ms / 3)
    expect([unusedIndex.functional.returned, unusedIndex.functional.explain.key]).toEqual([312, 'by_created_date'])
  })

  it('ページネーションの結果が、本文と同じになる', () => {
    expect(pageNumbers.map((n) => pageOf('offset', n).read)).toEqual([20, 200, 2000, 10000])
    expect(pageNumbers.slice(1).map((n) => pageOf('cursor', n).read)).toEqual([100, 100, 100])
    expect(pageNumbers.map((n) => pageOf('time_only', n).right)).toEqual([true, false, false, false])
    expect(describeMoving('added', 'offset').text).toContain('参加者6が、1ページ目と2ページ目の両方')
    expect(describeMoving('cancelled', 'offset').text).toContain('参加者5が、どちらのページにも')
    expect([describeMoving('added', 'cursor').ok, describeMoving('cancelled', 'cursor').ok]).toEqual([true, true])
  })

  it('書き込み量、残った備考、作成したモデルの数が、本文と同じになる', () => {
    expect(writeSets.map((s) => [s.insert, s.rename, s.cancel])).toEqual([[310, 310, 110], [820, 310, 110], [1040, 530, 110], [2280, 630, 230]])
    expect([eraseOf('offset').left, eraseOf('batches').left]).toEqual([2000, 0])
    expect((['each', 'find_each', 'pluck'] as const).map((e) => [exportOf(e).queries, exportOf(e).held])).toEqual([[1, 20000], [21, 1000], [41, 0]])
  })

  it('10分間の合計で並べると、1回が一番遅いSQLとは別のSQLが1位になる', () => {
    expect(ranking('none', 'average')[0].kind).toBe('report')
    expect(ranking('none', 'total')[0].kind).toBe('seats')
    expect(digest.slow.every((row) => row.kind === 'report')).toBe(true)
    // 一番遅いSQLを直しても合計は1割も減らず、残席数を直すと3割以上減る
    expect(load('report') / load('none')).toBeGreaterThan(0.9)
    expect(load('seats') / load('none')).toBeLessThan(0.7)
    const { seats, lock } = digest.none
    expect([seats.times, seats.examined / seats.times, lock.examined / lock.times]).toEqual([12000, 300, 1])
    expect(lock.cpu / lock.total).toBeLessThan(0.02)
    expect([digest.defaults.slow_query_log, digest.defaults.long_query_time]).toEqual([0, 10])
  })

  it('空き枠をまとめて保存した結果が、本文と同じになる', () => {
    expect(bulkRecords.runs.map((r) => [r.inserts, r.commits])).toEqual([[2000, 2000], [2000, 1], [2, 2]])
    const [each, together, all] = bulkRecords.runs.map((r) => r.seconds)
    expect(each > together && together > all).toBe(true)
    expect(bulkRecords.upsert).toMatchObject({ total: 2100, added: 100, changed: 100, touched: 100 })
    expect(bulkRecords.wrong.saved).toBe(1)
  })
})

describe('第82章のキャッシュ', () => {
  it('開き直したときのステータスコード、SQL、描画が、本文と同じになる', () => {
    const second = (way: Parameters<typeof visitsOf>[0], happening: Parameters<typeof visitsOf>[1]) => visitsOf(way, happening)[1]
    expect(second('plain', 'same')).toMatchObject({ status: 304, bytes: 0, queries: 2, rendered: true })
    expect(visitsOf('plain', 'same')[0]).toMatchObject({ status: 200, bytes: 344, queries: 2 })
    expect(visitsOf('by_event', 'booked')[2]).toMatchObject({ status: 304, shown: '残り1席', actual: '満員です' })
    expect(second('by_seats', 'booked')).toMatchObject({ status: 200, shown: '満員です' })
    expect(second('by_seats', 'same')).toMatchObject({ status: 304, rendered: false })
    expect(second('for_minute', 'booked')).toMatchObject({ sent: false, shown: '残り1席' })
    expect(visitsOf('for_minute', 'booked')[2].shown).toBe('満員です')
    expect(pageWays.map((w) => describeVisits(w.value, 'booked').ok)).toEqual([true, false, true, false])
  })
  it('共有キャッシュから他人の予約が返るのは、Set-Cookieを無視した場合だけになる', () => {
    expect(sharedPages.map((p) => describeShared(p.value).ok)).toEqual([true, true, true, false])
    expect(staleData.shared.find((r) => r.key === 'private')!.control).toBe('max-age=0, private, must-revalidate')
  })
  it('フォームのあるページを共有キャッシュから返した結果が、本文と同じになる', () => {
    const got = formWays.map(({ value }) => {
      const { opened, sent } = formOf(value)
      return [value, opened[0].set_cookie, opened[1].cache, opened[1].account, sent[1].status, sent[1].account]
    })
    expect(got).toEqual([
      ['default', true, 'MISS', '青木', 201, '青木'],
      ['cookie', true, 'HIT', '伊藤', 201, '伊藤'],
      ['page', true, 'HIT', '青木', 422, null],
      ['token', false, 'HIT', '青木', 201, '青木'],
    ])
    expect(formWays.map((w) => describeForm(w.value).ok)).toEqual([true, false, false, true])
    expect(formOf('token').sent[1].requests).toEqual([['GET', '/csrf_token', 200], ['POST', '/events/7/reservations', 201]])
  })
  it('CDNのファイルは、CSPとCORSの両方を設定したときだけ、すべて読み込まれる', () => {
    const stopped = policies.flatMap(({ value: policy }) =>
      permits.map(({ value: permit }) => pickCdn({ policy, permit }).files.filter((f) => !f.loaded).map((f) => f.name)),
    )
    expect(stopped).toEqual([
      ['app.css', 'stars.svg', 'title.ttf', 'entry.js', 'count.js'],
      ['app.css', 'stars.svg', 'title.ttf', 'count.js'],
      ['title.ttf', 'entry.js'],
      [],
    ])
    expect(describeCdn({ policy: 'cdn', permit: 'allowed' }).ok).toBe(true)
    // 「CSPを設定していないアプリでも、この許可は必要です」
    const { css, image, font, module, plain } = cdnRecords.results.none_denied
    expect({ css, image, font, module, plain }).toEqual({ css: true, image: true, font: false, module: false, plain: true })
    expect(Object.values(cdnRecords.results.none_allowed).slice(0, 5)).toEqual([true, true, true, true, true])
  })
  it('有効期限だけを指定した場合に古い残席数を表示する時刻が、本文と同じになる', () => {
    expect(describeMoments('timed').text).toBe('30秒後は満員なのに、「残り1席」と表示しました。90秒後は残り1席なのに、「満員です」と表示しました。')
    expect(keyWays.map((w) => describeMoments(w.value).ok)).toEqual([false, true, true])
    expect(momentRows('versioned')[1][2]).toBe('バージョンが変わる')
    expect(momentRows('deleted')[1][2]).toBe('削除')
    expect(staleData.fragments).toEqual({ whole: ['伊藤', '伊藤'], split: ['伊藤', '青木 葵'] })
  })
  it('一覧のカードを保存する方法ごとの、描画する枚数、速さ、表示が、本文と同じになる', () => {
    const none = (way: ListWay) => listOf({ way, change: 'none' })
    expect(listWays.map((w) => none(w.value).sql)).toEqual([3, 3, 1, 1, 1])
    expect(listWays.map((w) => none(w.value).reads)).toEqual([0, 60, 1, 1, 1])
    expect(none('each').milliseconds).toBeGreaterThan(none('plain').milliseconds * 2)
    expect(none('together').milliseconds).toBeLessThan(none('plain').milliseconds)
    expect(none('whole').milliseconds).toBeLessThan(none('together').milliseconds)
    expect(listOf({ way: 'together', change: 'title' }).drawn).toEqual([7])
    expect(listOf({ way: 'final', change: 'guide' }).drawn).toHaveLength(6)
    const wrong = listWays.map((w) => listChanges.filter((c) => !describeList({ way: w.value, change: c.value }).ok).map((c) => c.value))
    expect(wrong).toEqual([[], ['guide', 'deadline'], ['guide', 'deadline'], ['guide', 'deadline'], ['deadline']])
    expect(describeList({ way: 'final', change: 'deadline' }).text).toContain('1分後には、正しい表示')
    expect(describeList({ way: 'whole', change: 'deadline' }).text).not.toContain('1分後')
  })
  it('デプロイの途中で開いた画面が、変えたものごとに本文と同じになる', () => {
    expect(turnsOf('shape').map((t) => t.status)).toEqual([200, 500, 200, 500])
    expect(errorLine('shape', 80)).toBe("ActionView::Template::Error (undefined method 'zero?' for an instance of Hash)")
    expect(deployWays.map((w) => turnsOf(w.value).every((t) => t.status === 200))).toEqual([false, true, true, true, true])
    expect(turnRows('versioned')[2][3]).toBe('残り1席（12:01現在）')
    expect(turnRows('helper').map((r) => r[3])).toEqual(Array(4).fill('7月11日 19:00'))
    expect(turnRows('noted')[1].slice(2)).toEqual(['60枚を描画して保存', '7月11日（日）19:00'])
    expect(fragmentData.objects.Records.after.error).toEqual(['ActionView::Template::Error', "missing attribute 'venue' for Event"])
    expect(fragmentData.objects.Ids.after.status).toBe(200)
  })
  it('Solid Cacheから読む時間は、残席数を数える時間と近く、名簿を作る時間より短い', () => {
    const ms = (row: string[]) => row.slice(1).map(parseFloat)
    const [redis, solid, none] = cacheStoreRows.map(ms)
    expect(redis[0]).toBeLessThan(solid[0])
    expect(Math.abs(solid[0] - none[0])).toBeLessThan(0.5)
    expect(none[1]).toBeGreaterThan(solid[1] * 2)
  })
  it('古い値が書き込まれる順序と、受付の判定が、本文と同じになる', () => {
    expect(raceWays.map((w) => describeRace(w.value).ok)).toEqual([false, false, true])
    const beats = raceBeats('after')
    expect(beats.at(-1)).toMatchObject({ lane: 0, state: 'refused', code: 'SET events/12/seats = 1' })
    expect(stateAt('after', beats.length)).toEqual({ saved: '残り1席', left: '満員' })
    expect(stateAt('after', 0)).toEqual({ saved: 'なし', left: '残り1席' })
    expect(judgeRows.map((r) => [r[2], r[4]])).toEqual([
      ['テーブル', '300件'],
      ['キャッシュ', '301件'],
      ['テーブル', '300件'],
      ['キャッシュ', '299件'],
    ])
  })
  it('20件のリクエストのうち、計算した件数と表示した残席数が、本文と同じになる', () => {
    expect(describeRush('timed')).toBe('20件のリクエストが予約を数えました。20件すべてに「残り95席」を返しました。')
    expect(describeRush('raced')).toBe('1件のリクエストが予約を数えました。残りの19件には、古い値の「残り180席」を返しました。')
    expect(describeRush('warmed')).toBe('予約を数えたリクエストはありません。20件すべてに「残り95席」を返しました。')
    expect(rushOf('raced')[0]).toEqual({ shown: 95, calculated: true })
  })
  it('Redisの状態ごとの結果が、本文と同じになる', () => {
    expect(Object.fromEntries(outages.map((o) => [o.key, [o.status, o.shown, o.seconds, o.errors.length]]))).toEqual({
      running: [200, '残り1席', 0, 0],
      stopped: [200, '残り1席', 0, 2],
      silent: [200, '残り1席', 4, 2],
      short: [200, '残り1席', 0.8, 2],
    })
    expect(limitRows).toEqual([
      ['動作中', '5件', '3件'],
      ['停止', '8件', '0件'],
    ])
    expect(jobRows[1][1]).toContain('RedisClient::CannotConnectError')
    expect(memoryRows).toEqual([
      ['allkeys-lru', '0件', 'すべて成功', '成功'],
      ['noeviction', '10件', '途中から失敗', '途中からエラー'],
    ])
  })
})

describe('第84章　負荷試験と台数の見積もり', () => {
  const at = (people: number, servers: number, rest = {}) => simulate({ people, rush: 'seconds', servers, ...rest })
  it('1秒に40件までは2秒以内に終わり、50件では待ち時間が延び続ける', () => {
    for (const level of ['20', '30']) expect(runOf('open', level).max).toBeLessThan(0.6)
    const edge = runOf('open', '40')
    expect(edge.p95).toBeGreaterThan(runOf('open', '30').p95)
    expect(edge.good).toBe(edge.sent)
    const over = runOf('open', '50')
    expect(Math.round(over.throughput / 10)).toBe(4)
    expect(over.good).toBeLessThan(over.sent)
    expect(over.line.every(([, v], i, all) => i === 0 || v > all[i - 1][1])).toBe(true)
    const waiting = runOf('closed', '40')
    expect(waiting.good).toBe(waiting.sent)
    expect(Math.abs(waiting.throughput - over.throughput)).toBeLessThanOrEqual(2)
    expect(loadData.open[40].cpu).toBeLessThan(0.5)
    // 2,400人が申し込む場合の、1秒に120件より多い。
    expect(lockLimit).toBeGreaterThan(120)
  })
  it('届く人数の合計は、届き方を変えても同じ', () => {
    for (const { value } of rushes) {
      const total = Array.from({ length: model.length }, (_, t) => arriving(1200, value, t)).reduce((n, v) => n + v, 0)
      expect(total).toBeCloseTo(1200, 6)
    }
  })
  it('本文に書いた台数と一致する', () => {
    expect(needed(1200, 'even')).toBe(1)
    expect(needed(1200, 'minute')).toBe(1)
    expect(needed(1200, 'seconds')).toBe(3)
    expect(needed(1300, 'seconds')).toBeGreaterThan(3)
    expect(needed(2400, 'seconds')).toBe(6)
    expect(connections(4)).toBeLessThanOrEqual(CONNECTION_LIMIT)
    expect(connections(5)).toBeGreaterThan(CONNECTION_LIMIT)
    expect(describePeople(2400, 'seconds')).toContain('6台必要です。ただし、MySQLの接続数が上限を超えます。')
    expect(describePeople(1200, 'seconds')).not.toContain('接続数')
    const work = arriving(1200, 'seconds', 0) * (model.booking + model.pages * model.page)
    expect(work).toBeCloseTo(33, 6)
    expect(at(1200, 3).worst).toBeCloseTo(1 + model.booking, 6)
    // 開いたままの画面が10秒ごとに残席数を問い合わせる分（1件20ミリ秒）を加えると、3台では足りない。
    const other = (1200 / 10) * 0.02
    expect(other).toBeCloseTo(2.4, 6)
    expect([met(at(1200, 3, { other })), took(at(1200, 3, { other }).worst)]).toEqual([false, '2.05秒'])
    expect(met(at(1200, 2, { cached: true }))).toBe(true)
  })
  it('1台停止したときの結果は、停止する時刻で変わる', () => {
    expect(met(stopOf('before', '60', 3))).toBe(false)
    expect(met(stopOf('before', '60', 4))).toBe(true)
    for (const { value } of detects) expect(met(stopOf('start', value, 6))).toBe(false)
    expect(met(stopOf('later', '60', 3))).toBe(false)
    expect(met(stopOf('later', '20', 3))).toBe(true)
    const o = stopOf('start', '20', 3)
    expect(o.good + o.slow + o.failed).toBeCloseTo(1200, 6)
  })
  it('レート制限を使うと、受け付けた申し込みは2秒以内に終わる', () => {
    const { plain, limited } = loadData.limit
    expect(plain.refused).toBe(0)
    expect(limited.good + limited.refused).toBe(limited.sent)
    expect(limited.good).toBeGreaterThan(plain.good)
    expect(limited.max).toBeLessThan(2)
    expect(loadData.together).toEqual({ strict: { passed: 1, refused: 9 }, limited: { passed: 10, refused: 0 } })
    expect(loadData.refusal).toEqual({ status: 429, retry_after: '30', title: 'ただいま混み合っています' })
    // 拒否された人も、申し込み直して最後には結果を受け取る。
    const o = at(2400, 3, { cached: true, limit: 30 })
    expect(o.good + o.slow).toBeCloseTo(2400, 6)
  })
  it('対策の比較は、本文の説明と一致する', () => {
    const names = (scene: Scene, limit = 30) => plans.filter((p) => met(outcomeOf(scene, p, limit))).map((p) => p.name)
    expect(names('usual')).toHaveLength(plans.length)
    expect(names('stopped')).toEqual(plans.slice(1).map((p) => p.name))
    expect(names('double')).toEqual(['3台＋キャッシュ', '4台＋キャッシュ＋制限'])
    expect(names('double', 40)).toContain('3台＋キャッシュ＋制限')
    expect(names('both')).toEqual([])
    expect(outcomeOf('both', plans[3], 30).rate).toBeGreaterThan(outcomeOf('both', plans[2], 30).rate)
    expect(met(at(1200, 2, { cached: true }))).toBe(true)
    expect(priceOf(4)).toBe(480)
    expect(730 * PRICE).toBe(87600)
  })
})

describe('請求の見直し', () => {
  const total = (plan: Partial<Plan>) => totalOf(plan)
  it('本文と責任者に渡す案に書いた金額と日数が、計算と一致する', () => {
    expect(TOTAL).toBe(830_000)
    // 分けた項目を足すと、今の請求になる。
    const sum = itemRows().reduce((n, row) => n + Number(row[2].replace(/[^0-9]/g, '')), 0)
    expect(sum).toBe(TOTAL)
    expect(Math.round(total({ cuts: safe }) / 10000)).toBe(63)
    expect(Math.round(total({ cuts: safe, contract: 'after' }) / 10000)).toBe(53)
    expect(rateOf({ cuts: safe, contract: 'after' })).toBe('36.0%')
    const plan = review({ servers: 'three', cuts: safe, contract: 'after' })
    expect(plan.rows.reduce((n, row) => n + parseFloat(row[2]), 0)).toBe(5)
  })
  it('目標に届くかどうかと、失うものの有無で色が変わる', () => {
    const tone = (plan: Partial<Plan>) => review({ ...today, ...plan }).tone
    expect(tone({ servers: 'two' })).toBe('bad')
    expect(tone({ cuts: ['trial', 'night'] })).toBeUndefined()
    expect(tone({ cuts: safe })).toBeUndefined()
    expect(tone({ cuts: safe, contract: 'now' })).toBe('good')
    expect(tone({ cuts: safe, servers: 'days' })).toBe('good')
    expect(tone({ cuts: [...safe, 'backup'], contract: 'after' })).toBe('bad')
    expect(total({ cuts: safe, contract: 'now' })).toBeGreaterThan(total({ cuts: safe, contract: 'after' }))
  })
  it('設定した後は残席数の問い合わせだけがログに出ない', () => {
    expect(quietLog.quiet.sum.seats).toEqual({ times: 12_000, lines: 0, bytes: 0 })
    for (const kind of ['page', 'booking', 'health'] as const) expect(quietLog.quiet.sum[kind].lines).toBe(quietLog.none.sum[kind].lines)
    // 例外は残るが、URLの行は残らない。
    expect(quietLog.none.broken).toContain('Started GET "/events/13/seats"')
    expect(quietLog.quiet.broken).toContain('残席数を計算できません')
    expect(quietLog.quiet.broken).not.toContain('/events/13/seats')
    // 標準の Logger では、同じ設定をしても減らない。
    expect(quietLog.plain.sum.seats.lines).toBe(quietLog.none.sum.seats.lines)
  })
})
