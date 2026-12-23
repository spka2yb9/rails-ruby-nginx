import { describe, expect, it } from 'vitest'
import { addDays, dateName } from '../src/labs/lead/calendar'
import {
  auditOf,
  codes,
  compare,
  judge,
  operations,
  planUpgrade,
  rails81,
  runBadges,
  runTests,
  setups,
  signedIn,
  upgradeData,
  versions,
} from '../src/labs/lead/upgrade'

describe('第74章のアップグレード', () => {
  it('始める日と期間から、期限に間に合うかを計算する', () => {
    // 本文: 10週間なら8月1日までに始める。8月16日に始めると10月25日に終わる。
    const wait = [...Array(85).keys()].filter((d) => planUpgrade(d, 10).fit).at(-1)!
    expect(dateName(planUpgrade(wait, 10).from)).toBe('8月1日')
    expect(planUpgrade(6, 10)).toMatchObject({ from: '2027-08-01', to: rails81.security, spare: 0, exposed: 0, fit: true })
    expect(planUpgrade(21, 10)).toMatchObject({ from: '2027-08-16', to: '2027-10-25', exposed: 15, fit: false })
    expect(addDays('2027-12-31', 1)).toBe('2028-01-01')
  })

  it('照合した脆弱性の件数と、対象になる条件が一致する', () => {
    expect(versions.map((v) => judge(v.value, false).rows.length)).toEqual([2, 1, 0])
    expect(versions.map((v) => judge(v.value, true).hit)).toEqual([true, true, false])
    expect(judge('8.1.2', true).rows.map((r) => r[3])).toEqual(['対象にならない', '対象になる'])
    expect(auditOf('8.1.2')).toContain("Solution: update to '~> 7.2.3, >= 7.2.3.1', '~> 8.0.4, >= 8.0.4.1', '>= 8.1.2.1'")
  })

  it('警告の扱いとコードごとのテストの結果が、本文と一致する', () => {
    const failed = setups.map((s) => codes.map((c) => runTests(s.value, c.value).failed.map((e) => e.name.slice(0, 3))))
    expect(failed).toEqual([
      [[], [], [], []],
      [['名札の', '開催が'], ['開催が'], ['開催が', '座席表'], []],
      [['名札の'], [], ['座席表'], []],
    ])
    expect(codes.map((c) => runTests('log_all', c.value).examples.length)).toEqual([3, 3, 4, 3])
    expect(codes.map((c) => runTests('log_all', c.value).logged.map((w) => w.times))).toEqual([[3, 3, 1], [1], [1, 3, 3], []])
    const [before, after] = upgradeData.defaults[3].archive
    expect(before).toBe(after)
    expect(before).not.toMatch(/distinct/i)
  })

  it('csvを追加したGemfileは、どちらのRubyでも動く', () => {
    const runs = (['3.3.0', '3.4.8'] as const).map((r) => (['before', 'after'] as const).map((g) => runBadges(r, g)))
    expect(runs.map((r) => r.map((x) => x.fit))).toEqual([
      [true, true],
      [false, true],
    ])
    expect(runs[0][0].output).toContain('warning: csv was loaded')
    expect(runs.map((r) => r[1].output.split('\n').at(-1))).toEqual(['{:name=>"伊藤", :code=>"A001"}', '{name: "伊藤", code: "A001"}'])
    expect(JSON.stringify(upgradeData)).not.toMatch(/\/home\/|\/tmp\//)
  })

  it('有効にした設定に対応する操作だけが変わる', () => {
    for (let n = 0; n < 8; n++) {
      const on = operations.filter((_, i) => n & (1 << i))
      expect(compare(on).rows.filter((r) => r.changed).map((r) => r.name)).toEqual(on)
    }
    const all = compare(operations).rows
    expect(all.map((r) => [r.before.length, r.after.length])).toEqual([
      [4, 2],
      [2, 2],
      [1, 1],
    ])
    expect(all[1].after).toEqual(['参加者への受付メール', '主催者への通知'])
    const [, v71] = upgradeData.defaults
    expect(all.map((r) => r.after.join())).toEqual([v71.rename.join(), v71.callbacks.join(), v71.readonly])
  })

  it('両方の鍵で読めるようにすると、切り替え中もロールバック後もログインしたままになる', () => {
    const table = (plan: 'once' | 'twice') => (['one', 'all', 'back'] as const).map((s) => signedIn(plan, s).rows.map((r) => r.status))
    expect(table('once')).toEqual([
      [[401, 200, 200], [200, 401, 401]],
      [[401, 401, 401], [200, 200, 200]],
      [[200, 200, 200], [401, 401, 401]],
    ])
    expect(table('twice').flat(2).every((s) => s === 200)).toBe(true)
  })
})
