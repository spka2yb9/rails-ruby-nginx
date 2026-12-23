import { describe, expect, it } from 'vitest'
import {
  clubs,
  grepRows,
  guards,
  lookups,
  moveEvents,
  openRoster,
  routes,
  runRoute,
  scopeRows,
  staff,
  tenantsData,
  tryGuard,
} from '../src/labs/lead/tenants'

describe('第72章の団体ごとのデータ', () => {
  it('所属する団体から検索したときだけ、同じ団体の担当者は開け、別の団体の担当者は開けない', () => {
    const status = (how: (typeof lookups)[number]['value']) => staff.map((s) => openRoster(s.value, how).status)
    expect(status('organizer')).toEqual([200, 404, 404])
    expect(status('role')).toEqual([200, 200, 200])
    expect(status('organization')).toEqual([200, 200, 404])
    expect(openRoster('photo', 'role').booked).toEqual([1, 2])
    // URLの団体のIDを書き換えた場合は、所属を調べる最初の検索で404になる。
    const other = openRoster('photo', 'other')
    expect([other.path, other.status, other.sql.length]).toEqual(['/organizations/1/events/7/roster', 404, 1])
  })

  it('4つの経路は修正前だけ、星空クラブのデータを含む', () => {
    expect(routes.map((r) => runRoute(r.value, false).crossed)).toEqual([5, 2, 2, 2])
    for (const r of routes) {
      const { lines, crossed, examples } = runRoute(r.value, true)
      expect([lines.length, crossed]).toEqual([1, 0])
      expect(lines[0].cells.at(-1)).toBe(clubs[1])
      expect(examples.length).toBe(r.tests.length)
    }
    // キャッシュから返したときは、SQLを発行していない。
    expect(runRoute('summary', false).sql).toEqual([])
  })

  it('テストとgrepの件数が、本文と一致する', () => {
    const { before, after } = tenantsData.specs
    expect([before.length, before.filter((e) => !e.passed).length]).toEqual([6, 5])
    expect(after.every((e) => e.passed)).toBe(true)
    expect(grepRows).toHaveLength(5)
    expect(tenantsData.grep.after.map((l) => l.includes('Rails.cache'))).toEqual([true])
    expect([tenantsData.lint.before.passed, tenantsData.lint.after.passed]).toEqual([false, true])
    expect(tenantsData.lint.before.message!.match(/\.rb:\d+/g)).toHaveLength(4)
  })

  it('防げない間違いは、方法ごとに違う', () => {
    const open = Object.fromEntries(guards.map((g) => [g.value, tryGuard(g.value).open]))
    expect(open).toEqual({
      where: ['団体の条件を書き忘れる', '別の団体のイベントに予約を登録する'],
      association: ['団体の条件を書き忘れる', '別の団体のイベントに予約を登録する'],
      default_scope: ['ジョブに団体を渡し忘れる', '別の団体のイベントに予約を登録する'],
      foreign_key: ['別の団体のイベントIDを指定する', '団体の条件を書き忘れる', 'ジョブに団体を渡し忘れる'],
    })
    expect(guards.map((g) => tryGuard(g.value).distinct)).toEqual([false, true, true, false])
    expect(scopeRows.map((r) => r[1].slice(0, 2))).toEqual(['3件', '0件', '例外'])
    expect(tenantsData.guards.default_scope.unscoped.result).toBe('夜の天体観測会')
    expect(tenantsData.keys.refused).toContain('Missing unique key for constraint')
    expect(tenantsData.keys.own.result).toBe('保存した')
  })

  it('割り当て方によって、間違った団体と決まらないイベントの数が変わる', () => {
    const [first, single, asked] = (['first', 'single', 'asked'] as const).map(moveEvents)
    expect([first.wrong.map((r) => r.title), first.undecided.length]).toEqual([['星空の撮り方講座'], 2])
    expect([single.wrong.length, single.undecided.length]).toEqual([0, 3])
    expect([asked.wrong.length, asked.undecided.length, asked.error]).toEqual([0, 0, null])
    expect(single.error).toContain('Invalid use of NULL value')
    const who = (plan: typeof first, title: string) => plan.rows.find((r) => r.title === title)!
    expect(who(first, '星空の撮り方講座').after).toContain('受付担当')
    expect(who(asked, '春の観望会').before).toBe('退会した主催者')
    expect(who(asked, '春の観望会').after).not.toContain('退会した主催者')
  })
})
