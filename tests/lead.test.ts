import { describe, expect, it } from 'vitest'
import {
  behaviors,
  blameAround,
  breakEven,
  cheapest,
  examplesOf,
  extraNow,
  foundBy,
  gap,
  hoursOf,
  levels,
  meant,
  pickBehavior,
  pickLevel,
  plans,
  reportData,
  steps,
} from '../src/labs/lead/report'

describe('第71章の開催レポート', () => {
  it('調べる行と、git blameに出るコミットハッシュが、本文の説明と一致する', () => {
    for (const b of behaviors) {
      const on = blameAround(b.lines).filter((l) => l.on)
      expect(on).toHaveLength(b.lines.length)
    }
    // 率の行は、インデントを変えたコミットが表示される。切り捨てに変えたコミットは別にある。
    const [rate] = blameAround(pickBehavior('floor').lines).filter((l) => l.on)
    expect(rate.text).toMatch(/^4db913e .*floor/)
    expect(reportData.search).toBe('64fd8fe 定員に対する率の小数点以下を切り捨てる')
    expect(pickBehavior('floor').commit.hash).toBe('64fd8fe')
    expect(pickBehavior('late').commit.hash).toBe('bed3ac7')
    expect(pickBehavior('eight').commit.body).toBeNull()
  })

  it('テストに使う予約を増やすと、実行されない行と見逃す変更が減る', () => {
    expect(levels.map(({ value }) => [pickLevel(value).examples.length, pickLevel(value).missed.length])).toEqual([
      [1, 4],
      [5, 0],
      [8, 0],
    ])
    expect(levels.map(({ value }) => foundBy(value).filter((f) => !f.found).length)).toEqual([4, 2, 0])
    expect(foundBy('kinds').filter((f) => !f.found).map((f) => f.name)).toEqual([
      '締め切りちょうどのキャンセルを含めない',
      '今日の申し込みを日本時間の日付で数える',
    ])
    for (const l of reportData.levels) expect(l.examples.every((e) => e.passed)).toBe(true)
  })

  it('変更の回数によって、合計の時間が最も少ない進め方が変わる', () => {
    expect(extraNow).toBe(4)
    expect(plans.map((p) => hoursOf(p, 6))).toEqual([24, 18, 63])
    expect(plans.slice(1).map(breakEven)).toEqual([5, 18])
    expect(plans.map((p) => hoursOf(p, 4)).slice(0, 2)).toEqual([16, 16])
    expect([2, 6].map((n) => cheapest(n).name)).toEqual(['整理しない', '条件を整理する'])
  })

  it('小さな手順で失敗するのは手順2の1件だけで、一度に書き直すと6件が失敗する', () => {
    const failed = (step: string) => examplesOf(step).filter((e) => !e.passed)
    expect(steps.map((s) => failed(s.step).length)).toEqual([0, 1, 0, 0, 0, 0])
    const [copies] = failed('2_count')
    expect(copies.name).toBe('期限を過ぎた仮予約が1件')
    expect([gap(copies.message).expected, gap(copies.message).got].map((s) => /資料 \d部/.exec(s!)![0])).toEqual(['資料 2部', '資料 3部'])
    const all = failed('rewrite')
    expect(all).toHaveLength(6)
    expect(all.filter((e) => meant.includes(e.name))).toHaveLength(2)
    expect(gap(all.find((e) => e.name === meant[0])!.message).got).toContain('参加予定 2人（定員の67%）')
  })
})
