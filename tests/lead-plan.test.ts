import { describe, expect, it } from 'vitest'
import { dateName } from '../src/labs/lead/calendar'
import {
  compareProposals,
  events,
  finishDates,
  judgeDate,
  letterFor,
  percent,
  planned,
  planRelease,
  replan,
  spent,
  spikeData,
  upgradeEnd,
  usualOnly,
  workdays,
  type Plan,
} from '../src/labs/lead/plan'

const base: Plan = { event: 'night', scope: 'auto', first: 'offer', extra: false, before: 5 }
const plan = (view: Partial<Plan>) => planRelease({ ...base, ...view })
const shares = (view: Partial<Plan>) => Object.values(plan(view).shares).map((s) => percent(s))

describe('第98章のタスクの分割', () => {
  it('主催者の答えに合う案が、聞いた順に減る', () => {
    expect([[], ['reach'], ['reach', 'order'], ['reach', 'order', 'reply', 'work']].map((q) => compareProposals(q as never[]).left)).toEqual([5, 4, 3, 1])
  })

  it('作業日は土日と祝日を除き、期限までの日数が一致する', () => {
    expect(workdays.slice(8, 12)).toEqual(['2027-08-10', '2027-08-12', '2027-08-13', '2027-08-16'])
    expect(Object.values(events).map((e) => e.limit)).toEqual([5, 12, 32])
  })

  it('試作の記録では、4か所とも案内中の席を数えていない', () => {
    expect(spikeData.examples.map((e) => e.passed)).toEqual([false, false, false, false])
    expect(spikeData.places).toHaveLength(5)
    expect(spikeData.places.filter((p) => !p.includes('scope'))).toHaveLength(4)
    expect(spikeData.steps.map((s) => s.result)).toEqual(['confirmed', 'Reservation::Conflict: full'])
  })

  it('試作した作業によって、間に合う確率が変わる', () => {
    expect(['none', 'mail', 'offer'].map((s) => percent(finishDates(s as never).share))).toEqual(['43%', '43%', '83%'])
    const usual = usualOnly('none')
    expect([usual.days, dateName(usual.date), percent(usual.share)]).toEqual([11, '8月13日', '26%'])
    // 本文の手計算。順番に進める4つの作業について、3つの日数の平均を合計する。
    const inOrder = finishDates('none').rows.filter((t) => ['spec', 'offer', 'expire', 'release'].includes(t.id))
    const mean = inOrder.reduce((n, t) => n + (t.days[0] + t.days[1] + t.days[2]) / 3, 0)
    expect([mean.toFixed(1), dateName(workdays[Math.ceil(mean) - 1])]).toEqual(['12.7', '8月17日'])
    for (const s of ['none', 'mail', 'offer'] as const) {
      const { bars, half, most } = finishDates(s)
      expect(bars.reduce((n, b) => n + b.share, 0)).toBeCloseTo(1)
      // 結果の文に出る2つの日付は、図の割合を日ごとに足して、初めて50%と85%を超える日と一致する。
      const over = (p: number) => bars.find((_, i) => bars.slice(0, i + 1).reduce((n, b) => n + b.share, 0) > p)!.date
      expect([half, most]).toEqual([over(0.5), over(0.85)])
    }
  })

  it('順番、人数、切り替える日、開催日の結果が、本文の数値と一致する', () => {
    expect(shares({ first: 'form' })).toEqual(['21%', '1%未満', '79%'])
    expect(shares({})).toEqual(['83%', '1%未満', '17%'])
    expect(shares({ extra: true })).toEqual(shares({}))
    const end = upgradeEnd('2027-08-02', events.night.deadline)
    expect([dateName(end.end), end.exposed]).toEqual(['10月18日', 8])
    expect([5, 1, 7].map((before) => [dateName(judgeDate('night', before)), ...shares({ scope: 'switch', before })])).toEqual([
      ['8月6日', '73%', '19%', '7%'],
      ['8月13日', '83%', '1%未満', '17%'],
      ['8月4日', '3%', '97%', '1%未満'],
    ])
    expect(shares({ event: 'meteor', scope: 'list' })[1]).toBe('4%')
    expect(shares({ event: 'moon' })[0]).toBe('99%以上')
  })

  it('8月4日の見直しの確率と、主催者へのメールが一致する', () => {
    expect([planned, spent]).toEqual([5, 6])
    expect(percent(replan('feeling', 'keep').share)).toBe('98%')
    expect((['keep', 'extra', 'split', 'list'] as const).map((a) => percent(replan('record', a).share))).toEqual(['7%', '7%', '87%', '99%以上'])
    expect(replan('record', 'extra').result).toContain('10月15日')
    expect(letterFor('record', 'split').body).toContain('見込みは87%')
    expect(letterFor('feeling', 'split').body).not.toContain('決めていただきたいこと')
  })
})
