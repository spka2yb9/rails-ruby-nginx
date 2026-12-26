import { describe, expect, it } from 'vitest'
import {
  allowed,
  apply,
  boundaryData,
  changeRows,
  changes,
  designs,
  estimate,
  facts,
  halfRefund,
  links,
  plans,
  runLink,
  troubles,
  writeAdr,
  type Fact,
} from '../src/labs/lead/boundaries'

describe('第95章のシステム分割の比較', () => {
  it('直したファイルの数と場所が、本文と一致する', () => {
    const count = designs.map((d) => changes.map((c) => apply(d.value, c.value).files.length))
    expect(count).toEqual([
      [5, 6],
      [5, 4],
      [7, 5],
    ])
    expect(apply('module', 'log').sides).toEqual([{ side: '決済のモジュール', count: 4 }])
    expect(apply('service', 'log').sides.map((s) => s.side)).toEqual(['決済サービス'])
    expect(apply('service', 'amount').deploys).toBe(2)
    expect(changeRows[1][2]).toBe('4ファイル（決済のモジュールだけ）、デプロイ1回')
    for (const d of designs) for (const c of changes) expect(apply(d.value, c.value).examples.every((e) => e.passed)).toBe(true)
  })

  it('直し忘れとデプロイの途中では、記録したテストが失敗する', () => {
    const missed = boundaryData.changes.find((c) => c.change === 'missed')!.examples.filter((e) => !e.passed)
    expect(missed.map((e) => e.message!.split('\n')[1].trim())).toEqual(['got: {received: 1000, refund: 0}'])
    expect([halfRefund('events'), halfRefund('billing'), halfRefund('amount')]).toEqual([500, 500, 250])
    expect(boundaryData.fence.tries.map((t) => t.result)).toEqual(['NameError: private constant Billing::Payment referenced', '1', '2'])
    const { scattered, module } = boundaryData.fence.spec
    expect(scattered.message!.match(/\.rb:\d+/g)).toHaveLength(8)
    expect(module.passed).toBe(true)
  })

  it('途中で失敗したとき、食い違いが残るのは決められた組み合わせだけ', () => {
    const left = links.flatMap((l) =>
      troubles.filter((t) => !(l.value === 'one' && t.value === 'down') && !runLink(l.value, t.value).fit).map((t) => l.value + '/' + t.value),
    )
    expect(left).toEqual(['two/killed', 'http/killed', 'http/down'])
    expect(runLink('two', 'killed').rows[1].slice(1)).toEqual(['確定', '返金済み', '500円'])
    expect(runLink('http', 'down').rows[1].slice(1)).toEqual(['キャンセル済み', '支払い済み', '0円'])
    expect(runLink('http', 'down').again).toBe('Reservation::Conflict')
    expect(runLink('outbox', 'down').rows.map((r) => r[2])).toEqual(['支払い済み', '返金済み'])
    expect(runLink('one', 'killed').rows[1].slice(1)).toEqual(['確定', '支払い済み', '0円'])
    const { joined, qualified, sql, states } = boundaryData.joins
    expect(joined).toContain("payments' doesn't exist")
    expect([qualified, sql.length, states.length]).toEqual([2, 2, 2])
  })

  it('直接リクエストする構成だけが、目標の停止時間を超える', () => {
    expect(Math.floor(allowed)).toBe(201)
    expect(plans.map((p) => estimate(p.value, 60, 2).total)).toEqual([120, 240, 120, 120])
    expect(plans.map((p) => estimate(p.value, 60, 2).fit)).toEqual([true, false, true, true])
    expect(estimate('single', 60, 2).monthly).toBe((3 * 120 + 240) * 730)
    expect(estimate('clubs', 60, 5).databases).toBe(5)
  })

  it('条件が1つ欠けるとサービスには分けず、欠けた条件を見直す条件に書く', () => {
    const all: Fact[] = ['team', 'gathered', 'oncall']
    expect(writeAdr(all).split).toBe(true)
    const again = (known: Fact[]) => writeAdr(known).sections.at(-1)![1][0]
    for (const f of all) expect(writeAdr(all.filter((x) => x !== f)).split).toBe(false)
    expect(again(['gathered', 'oncall'])).toContain('担当するチームができた')
    expect(again(['team', 'oncall'])).toContain('Billingの外から')
    expect(again(['team', 'gathered'])).toContain('夜間の当番')
    expect(writeAdr(['contract']).result).toContain('写真クラブのデータベースは分けます')
    expect(facts).toHaveLength(4)
  })
})
