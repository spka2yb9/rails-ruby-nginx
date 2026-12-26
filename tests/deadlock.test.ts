import { describe, expect, it } from 'vitest'
import { gapBeats, gapData, indexAt, modesOf, pickGap, tryRows } from '../src/labs/gapLocks'
import { countBeats, deadlockData, lockTable, moveBeats, pickCount, pickMove, pickRetry } from '../src/labs/deadlock'

describe('第42章のデッドロック', () => {
  it('元のイベントからロックするとデッドロックになり、IDの順なら2人とも予約先を変更できる', () => {
    const given = pickMove('given')
    expect(given.results).toEqual(['ok', 'ActiveRecord::Deadlocked'])
    // Aがイベント8を待った時点で、AとBは1行ずつロックを保持している。
    const waiting = given.beats.findIndex((b) => b.state === 'waiting') + 1
    expect(lockTable(given.beats, waiting)).toEqual([
      ['A', 'イベント7（排他）', 'イベント8'],
      ['B', 'イベント8（排他）', 'なし'],
    ])
    const sorted = pickMove('sorted')
    expect(sorted.results).toEqual(['ok', 'ok'])
    // IDの小さい順なら、Bは1行もロックできないうちに、最初のイベント7で待つ。
    expect(lockTable(sorted.beats, sorted.beats.findIndex((b) => b.state === 'waiting') + 1)).toEqual([
      ['A', 'イベント7（排他）、イベント8（排他）', 'なし'],
      ['B', 'なし', 'イベント7'],
    ])
    expect(sorted.rows).toEqual([
      [1, 8, '伊藤'],
      [3, 7, '森'],
    ])
    for (const beats of [moveBeats('given'), moveBeats('sorted'), countBeats('after'), countBeats('first')])
      for (const b of beats) expect(b.text).not.toMatch(/undefined|NaN/)
  })

  it('予約を追加するとAとBが共有ロックを取得し、先にロックすれば1件ずつ進む', () => {
    const { beats, results } = pickCount('after')
    expect(lockTable(beats, 4)).toEqual([
      ['A', 'イベント7（共有）', 'なし'],
      ['B', 'イベント7（共有）', 'なし'],
    ])
    expect(results[1]).toBe('ActiveRecord::Deadlocked')
    expect(pickCount('first').results).toEqual(['ok', 'ok'])
    for (const way of ['after', 'first'] as const) {
      const all = pickCount(way).beats
      expect(lockTable(all, all.length).flat()).not.toContain('イベント7（排他）')
    }
  })

  it('存在しない行をロックすると行が入る間がロックされ、同じ間に追加する2人がデッドロックになる', () => {
    expect(pickGap('missing').results).toEqual(['ok', 'ActiveRecord::Deadlocked'])
    // 2人とも0件の検索を終えた時点で、イベント7と9の行の間をAとBの両方がロックしている。
    expect(indexAt('missing', 4).map((e) => [e.event, e.account, e.kind])).toEqual([
      [7, 1, 'row'],
      [7, 3, 'row'],
      [8, undefined, 'gap'],
      [9, 2, 'row'],
    ])
    expect(indexAt('missing', 4)[2].note).toBe('AとBがロックしている')
    for (const way of ['event', 'insert'] as const) {
      const { results, beats } = pickGap(way)
      expect(results).toEqual(['ok', 'ok'])
      expect(beats.some((b) => b.state === 'waiting')).toBe(way === 'event')
      expect(indexAt(way, beats.length).filter((e) => e.kind === 'new').map((e) => e.account)).toEqual([2, 3])
      for (const b of gapBeats(way)) expect(b.text).not.toMatch(/undefined|NaN/)
    }
    expect(tryRows.map((r) => r[2])).toEqual(['追加できた', '待った', '待った', '待った', '追加できた'])
    expect([modesOf('found'), modesOf('missing'), modesOf('range')]).toEqual([['X,REC_NOT_GAP'], ['X,GAP'], ['X', 'X', 'X,GAP']])
    expect(gapData.committed.results).toEqual(['ok', 'ok'])
  })

  it('タイムアウトの上限と、タイムアウトとデッドロックの後に残る変更が、本文の説明と一致する', () => {
    expect(deadlockData.wait).toBe(50)
    expect(deadlockData.errors.map((e) => [e.error[0], e.name])).toEqual([
      ['ActiveRecord::LockWaitTimeout', '森 光'],
      ['ActiveRecord::Deadlocked', '森'],
    ])
    expect(deadlockData.waits.row.blocking_query).toBeNull()
  })

  it('リトライする範囲によって、予約の件数と通知メールの数が変わる', () => {
    const mails = (place: Parameters<typeof pickRetry>[0]) => pickRetry(place).log.filter((l) => l === 'mail').length
    expect(pickRetry('inside').rows).toEqual(['confirmed', 'confirmed'])
    expect([pickRetry('outside').rows, mails('outside')]).toEqual([['cancelled', 'confirmed'], 1])
    expect([pickRetry('mail').rows, mails('mail')]).toEqual([['cancelled', 'confirmed'], 2])
    expect([pickRetry('limit').rows, mails('limit')]).toEqual([['confirmed'], 0])
  })
})
