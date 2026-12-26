import { crc32 } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import records from '../examples/feature_flag/records.json'
import {
  audiences,
  cacheRows,
  describeAudience,
  failure,
  guestRows,
  methods,
  removalPatch,
  removalTrace,
  shownTo,
  stopBeats,
  switchTrace,
} from '../src/labs/delivery/featureFlag'
import { prose } from './ruby'

const text = prose('src/chapters/delivery/FeatureFlag.tsx')
const says = (...words: string[]) => words.forEach((w) => expect(text).toContain(w))
const everyone = Array.from({ length: 100 }, (_, i) => i + 1)
const on = [true, true, true]
const off = [false, false, false]

describe('第74章　フィーチャーフラグで公開する相手を切り替える', () => {
  it('3台の画面は、フラグなしと環境変数では1台ずつ、DBのテーブルでは同時に変わる', () => {
    const first = [true, false, false]
    const rest = [false, true, true]
    expect(switchTrace('none').fleet).toEqual([off, first, on, rest, off])
    expect(switchTrace('env').fleet).toEqual([off, off, off, first, on, rest, off])
    expect(switchTrace('table').fleet).toEqual([off, off, off, on, off])
    for (const way of ['none', 'env', 'table'] as const) expect(switchTrace(way).beats.every(Boolean)).toBe(true)
    expect(switchTrace('table').beats.at(-1)!.code).toContain('percentage = 0')
  })

  it('会員IDから計算した余りと、表示した会員が一致する', () => {
    const below = (name: string, percentage: number) => everyone.filter((id) => crc32(`${name}${id}`) % 100 < percentage)
    for (const audience of ['10', '50', '100'] as const)
      expect(shownTo('member', audience, 1)).toEqual(below('car_visit-', Number(audience)))
    expect(records.member.other).toEqual(below('seat_map-', 10))
    expect(records.member.id_only).toEqual(below('', 10))
    expect([3, 1, 2].map((id) => crc32(`car_visit-${id}`) % 100)).toEqual([2, 34, 68])
    expect(guestRows('member', '50').map((r) => r[1])).toEqual(['表示', '表示', '−'])
    says('seat_map を10%にすると11人')
    expect(records.member.other).toHaveLength(11)
    expect(records.member.other.filter((id) => shownTo('member', '10', 1).includes(id))).toEqual([45])
    says('重なったのは会員ID 45の1人だけ')
  })

  it('randは開くたびに変わり、会員IDとFlipperは5回とも同じ会員に表示する', () => {
    for (const { value } of methods) {
      expect(shownTo(value, 'hosts', 1)).toEqual([4])
      expect(shownTo(value, '100', 1)).toHaveLength(100)
    }
    for (const audience of ['10', '50', '100'] as const) {
      expect(records.rand[audience]).toHaveLength(5)
      expect(records.member[audience]).toHaveLength(1)
      expect(records.flipper[audience]).toHaveLength(1)
    }
    const ito = [1, 2, 3, 4, 5].filter((open) => shownTo('rand', '10', open).includes(1))
    expect(ito).toEqual([1, 3, 5])
    says('伊藤さんに表示されたのは、1回目、3回目、5回目だけ', '5回とも同じ10人', '5回とも同じ8人')
    expect(shownTo('member', '10', 1)).toHaveLength(10)
    expect(shownTo('flipper', '10', 1)).toHaveLength(8)
    expect(describeAudience('member', '50')).toContain('10%のときに表示した10人も、全員含まれています')
    expect(describeAudience('flipper', '50')).toContain('10%のときに表示した8人も、全員含まれています')
    // randでは、10%のときに表示した会員の一部が、50%にすると外れる
    for (const open of [1, 2, 3, 4, 5]) {
      const kept = shownTo('rand', '10', 1).filter((id) => shownTo('rand', '50', open).includes(id))
      expect(kept.length).toBeLessThan(shownTo('rand', '10', 1).length)
    }
    for (const { value: method } of methods)
      for (const { value: audience } of audiences) expect(describeAudience(method, audience)).not.toMatch(/NaN|undefined/)
  })

  it('Flipperのコマンドは、本文に書いた値を返す', () => {
    expect(records.flipper.commands.map(([, value]) => value)).toEqual([true, true, false, true])
    expect(shownTo('flipper', '10', 1)).not.toContain(3)
    says('3つ目のコマンドは false を返しました')
  })

  it('止めた後に残る表示、申し込み、ジョブ', () => {
    expect(cacheRows('before').map((r) => r.parts[0].value)).toEqual([15, 35, 55])
    expect(cacheRows('after').map((r) => r.parts[0].value)).toEqual([0, 0, 0])
    says('15秒から55秒まで違います')
    const { stop_before: before, stop_after: after } = records
    for (const { form } of [before, after]) expect(form.opened).toContain('車で来場する')
    expect([before.form.sent.status, before.form.booked]).toEqual([302, [['森', false]]])
    expect(before.form.sent.page).not.toContain('駐車場')
    expect([after.form.sent.status, after.form.booked]).toEqual([422, []])
    expect(after.form.sent.page).toContain('駐車場の案内は受け付けを停止しました')
    expect(after.form.booked_again).toEqual([['森', false]])
    expect([before.job, after.job]).toEqual([
      { queued: 1, mails: [], car_visit: true },
      { queued: 1, mails: ['駐車場のご案内（夜の天体観測会）'], car_visit: true },
    ])
    expect(stopBeats('form', 'before')).toHaveLength(4)
    expect(stopBeats('form', 'after')).toHaveLength(6)
    expect(stopBeats('job', 'before').at(-1)!.state).toBe('refused')
  })

  it('行を先に削除すると3台とも消え、コードを先に更新すると表示が続く', () => {
    expect(removalTrace('row_first').fleet).toEqual([on, off, [true, false, false], on])
    expect(removalTrace('code_first').fleet).toEqual([on, on, on, on])
    expect(removalTrace('code_first').beats.at(-1)!.code).toContain('DELETE')
    const removed = removalPatch.split('\n').filter((l) => /^-(?!-)/.test(l)).join('\n')
    expect(removed.match(/feature\?/g)).toHaveLength(2)
    expect(removalPatch).not.toContain('spec/')
  })

  it('テストの結果と、消し忘れを探すSQL', () => {
    expect(records.spec_good).toContain('2 examples, 0 failures')
    expect(records.spec_cleaned).toContain('2 examples, 0 failures')
    expect(failure(records.spec_leak)).toContain('車で来場する いいえ')
    expect(failure(records.spec_leak)).toMatch(/2 examples, 1 failure$/)
    const [message] = records.spec_limit.match(/car_visit の期限（.*/)!
    says(message)
    expect(records.member.leftovers).toEqual([['car_visit', 100]])
  })

  it('記録に、マシンのパスと実行した日時を残さない', () => {
    expect(JSON.stringify(records)).not.toMatch(/\/tmp\/|\/home\/|Finished in/)
  })
})
