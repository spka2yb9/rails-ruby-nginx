import { describe, expect, it } from 'vitest'
import { lessons } from '../src/book'
import { approve, domains, domainsData, guard, guardAll, inspections, order, plan, traits } from '../src/labs/lead/domains'

const ways = ['like_booking', 'adapted'] as const
const orders = ['last', 'cross', 'again', 'twice', 'count'] as const
const requests = ['race', 'edited', 'later', 'overdue'] as const
const guards = ['none', 'lock', 'version'] as const
const { stock, approval, checks, overlap } = domainsData

describe('第104章の在庫と承認', () => {
  it('予約サービスと同じ方法で販売できるのは、残り1個に注文が2件届いた場合だけ', () => {
    expect(ways.map((way) => orders.map((scene) => order(way, scene).good))).toEqual([
      [true, false, false, false, false],
      [true, true, true, true, true],
    ])
    const said = (way: string, scene: string) => stock.find((s) => s.way === way && s.scene === scene)!.said
    expect(said('like_booking', 'cross')).toEqual(['ok', 'ActiveRecord::Deadlocked'])
    expect(said('like_booking', 'again')).toEqual(['ok', 'ActiveRecord::RecordNotUnique'])
    // 本文の「在庫は4個残っている」と、数えた2個、入荷待ちになった3件目
    expect(order('like_booking', 'again').products[1]).toEqual(['ヘッドライト', '5個', '1個', '4個'])
    expect(order('like_booking', 'count').products[1]).toEqual(['ヘッドライト', '3個', '3個', '0個'])
    expect(order('adapted', 'count').orders.map((o) => o[3])).toEqual(['引き当て済み', '引き当て済み', '入荷待ち'])
    // 2回目のリクエストは、待った後で重複エラーになり、同じキーの注文を検索する
    const second = stock.find((s) => s.way === 'adapted' && s.scene === 'twice')!.beats.filter((b) => b.who === 'B')
    expect(second.map((b) => b.state)).toEqual(['done', 'waiting', 'refused', 'done', 'done'])
    expect(second.at(-1)!.sql).toContain("orders.account_id = 1 AND orders.request_key = 'k1'")
    // ほかの会員が同じキーを送信したら、先の注文を返さず、別の注文として受け付ける
    expect(stock.find((s) => s.way === 'adapted' && s.scene === 'other')!.orders.map((o) => o.account)).toEqual([1, 2])
  })

  it('引き当て済みの個数が注文の合計と違えば、成功と判定しない', () => {
    const [plate] = stock.find((s) => s.way === 'adapted' && s.scene === 'last')!.products
    plate.allocated = 0
    expect(order('adapted', 'last').good).toBe(false)
    plate.allocated = 1
    expect(order('adapted', 'last').good).toBe(true)
  })

  it('予約サービスと同じ方法では、承認した人が見ていない金額を支払う', () => {
    expect(ways.map((way) => requests.map((scene) => approve(way, scene).good))).toEqual([
      [true, false, false, false],
      [true, true, true, true],
    ])
    expect(approve('like_booking', 'edited').rows).toEqual([['12,000円', '48,000円', '48,000円']])
    expect(approve('like_booking', 'later').rows).toEqual([['12,000円', '12,000円', '48,000円']])
    expect(approve('like_booking', 'overdue').rows).toEqual([['誰も開いていない', 'なし', '12,000円']])
    expect(approve('adapted', 'edited').rows).toEqual([['12,000円', 'なし', 'まだ支払っていない']])
    // 承認された後で金額を変えた後の状態
    expect(ways.map((way) => approve(way, 'later').stops[3].lines[1])).toEqual(['状態は承認済みのまま', '状態は承認待ち'])
    // 本文の時刻
    expect(approve('like_booking', 'edited').stops.map((s) => s.lines[0])).toEqual(['9月6日9時', '9月6日10時', '9月6日10時5分', '9月6日10時10分', '9月6日15時'])
    // 期限切れの処理は、続けて2回実行しても、同時に2つ動いても、代理承認者（会員ID 3）への連絡を1件だけ登録する
    expect(approval.filter((a) => a.reminders.length).map((a) => [a.way, a.scene, a.reminders])).toEqual([['adapted', 'overdue', [3]]])
    expect(overlap).toEqual({ said: ['ok', 'ok'], reminders: [3] })
  })

  it('3つの業務のすべてに合う方法はない', () => {
    expect(guards.map((way) => domains.map((d) => guard(d, way).fit))).toEqual([
      [false, false, false],
      [true, true, false],
      [true, false, true],
    ])
    expect(guardAll('none').rows[0].cells[2]).toBe('予約は4件。2人とも予約できた')
    // 結果の文の「残りが4個ある」
    const version = domainsData.guards.find((g) => g.domain === 'stock' && g.way === 'version')!.left
    expect(version.on_hand! - version.allocated!).toBe(4)
  })

  it('条件に反している行だけが、確認のSQLで見つかる', () => {
    expect(checks.limit.rows).toEqual([['7', '3', '4']])
    expect(checks.stock.rows).toEqual([
      ['2', '5', '1', '2'],
      ['3', '2', '3', '3'],
    ])
    // 申請ID 1は、画面で見た金額が記録に残っていないので見つからない
    expect(checks.approval.rows).toEqual([
      ['2', '48000'],
      ['3', '12000'],
    ])
    expect(checks.outside.rows).toEqual([['pending', '1', '2027-08-16 09:00:00']])
    expect(checks.deadline.rows[0][0]).toBe('1')
    const { output } = checks.race
    expect([output.filter((l) => l.includes('with_lock')).length, output.length]).toEqual([3, 6])
  })

  it('読み直す節がすべて実在し、図の説明に欠けた値がない', () => {
    for (const to of traits.flatMap((t) => inspections[t].links)) {
      const [id, tab] = to.split('/')
      expect(lessons.find((l) => l.id === id)?.sections[Number(tab)], to).toBeTruthy()
    }
    const texts = [
      ...ways.flatMap((way) => [...orders.flatMap((scene) => order(way, scene).beats.map((b) => b.text)), ...requests.flatMap((scene) => approve(way, scene).stops.flatMap((s) => [s.name, ...s.lines]))]),
      ...guards.flatMap((way) => domains.flatMap((d) => guard(d, way).beats.map((b) => b.text))),
    ]
    expect(texts.filter((t) => !t || /undefined|NaN|null/.test(t))).toEqual([])
    expect(plan([]).picked).toEqual([])
    expect(plan(['limit']).result).toBe('調べることは「上限を超えた行を数える」の1つです。')
    expect(plan(['schema', 'limit']).result).toBe('調べることは2つです。「上限を超えた行を数える」から始めます。')
  })
})
