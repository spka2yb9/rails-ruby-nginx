import { describe, expect, it } from 'vitest'
import { handOver, investigate, openEvidence, reviewData, reviewRound, situations, totals, type Item } from '../src/labs/lead/review'

const passed = (name: keyof typeof reviewData.designs) => [...reviewData.designs[name].seat, ...reviewData.designs[name].accept].map((e) => e.passed)
const needed: Item[] = ['normal', 'look', 'stop', 'manual', 'call']

describe('第76章の設計レビューと引き継ぎ', () => {
  it('仮予約を作る案は、承諾の期限とマイページの表示のテストに失敗し、修正すると成功する', () => {
    expect(passed('held')).toEqual([true, true, true, true, true, false, false])
    expect(passed('fixed').every(Boolean) && passed('seats').every(Boolean)).toBe(true)
    expect(reviewData.designs.held.accept.filter((e) => !e.passed).map((e) => e.name)).toEqual(['期限を過ぎた承諾を受け付けない', 'マイページに支払いの案内を表示しない'])
    expect(reviewData.designs.held.labels).toEqual(['8月18日18時までにお支払いください'])
    expect(reviewData.designs.seats.own).toBe('Reservation::Conflict: full')
  })

  it('案の比較に使う数が、本文の説明と一致する', () => {
    const sizes = (['held', 'fixed', 'seats'] as const).map((d) => {
      const { files, added, removed } = totals(reviewData.designs[d].files)
      return [files, added, removed, reviewData.designs[d].sql.length]
    })
    expect(sizes).toEqual([
      [1, 17, 0, 6],
      [3, 21, 2, 6],
      [4, 35, 4, 7],
    ])
    expect(openEvidence('seats', 'sql').sql.filter((s) => s.includes('waitlist_entries'))).toHaveLength(1)
    // 席を数える4か所と、scopeの定義
    expect(reviewData.counted).toHaveLength(5)
  })

  it('主張ごとに、確認できる資料が決まっている', () => {
    const found = (d: 'held' | 'seats', e: 'diff' | 'spec' | 'sql' | 'page') => openEvidence(d, e).claims.map((c) => !!c.found)
    expect(found('held', 'diff')).toEqual([true, false, false])
    expect(found('held', 'spec')[1]).toBe(true)
    expect(found('held', 'page')).toEqual([false, false, true])
    expect(found('seats', 'sql')).toEqual([false, true])
  })

  it('コメントの書き方で、残る失敗とマージの日が変わる', () => {
    const outcome = (...args: Parameters<typeof reviewRound>) => {
      const got = reviewRound(...args)
      return [got.tests.filter((t) => !t.passed).length, got.merged, got.late]
    }
    expect(outcome('none', 'open')).toEqual([2, '2027-08-09', false])
    expect(outcome('fix', 'open')).toEqual([1, '2027-08-12', true])
    expect(outcome('why', 'open')).toEqual([0, '2027-08-10', false])
    expect(outcome('why', 'must')).toEqual([0, '2027-08-12', true])
    expect(reviewData.steps.rename.seat).toEqual(reviewData.steps.both.seat)
    expect(totals(reviewData.steps.rename.files)).toEqual({ files: 3, added: 5, removed: 5 })
  })

  it('答えだけを聞いた担当Aは、2件目の予約がないことに気づかない', () => {
    expect(investigate('answer', 'second').queries[0].rows).toEqual([])
    expect(investigate('answer', 'second').good).toBe(false)
    expect(investigate('steps', 'second').queries.map((q) => q.sql)).toEqual([reviewData.inquiries.second.booking.sql])
    expect(investigate('steps', 'first').queries.map((q) => q.rows[0][0])).toEqual(['5401', '5420'])
  })

  it('引き継ぎ文の項目と実行した手順によって、対応できる状況の数が変わる', () => {
    expect(handOver(['files', 'history', 'stop'], false).can).toBe(1)
    expect(handOver(needed, false).can).toBe(4)
    expect(handOver(needed, true).can).toBe(situations.length)
    // 定員を超えたときは案内を止めてから電話するので、止める方法も必要になる
    expect(handOver(needed.filter((x) => x !== 'stop'), true).can).toBe(3)
    expect(reviewData.handover[0].error).toContain("Unknown column 'status'")
    expect(reviewData.handover[1].rows).toEqual([
      ['2', 'offered', '2027-08-18 09:00:00'],
      ['3', 'waiting', 'NULL'],
    ])
  })
})
