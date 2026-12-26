import { describe, expect, it } from 'vitest'
import { invoiceData as data, sheetOf, tax, total, type Bill } from '../src/labs/notices/invoice'

const base: Bill = { topic: 'rounding', rounding: 'unit', pricing: 'overwritten', fix: 'rewritten' }
const seen = (bill: Partial<Bill>) => sheetOf({ ...base, ...bill })
const off = (bill: Partial<Bill>) => seen(bill).rows.flatMap((row) => row.off ?? [])

describe('第58章 請求書と消費税の記録', () => {
  it('端数を処理する回数が多いほど、消費税額が少なくなる', () => {
    expect(data.may.totals).toEqual([
      { rate: 10, amount: 27000, tax: 2454 },
      { rate: 1, amount: 13608, tax: 134 },
    ])
    expect(data.per_unit).toBe(2538)
    expect(seen({ rounding: 'unit' }).rows.at(-2)!.cells).toEqual(['合計', '', '27,000円', '2,430円', '13,608円', '108円'])
    expect(seen({ rounding: 'unit' }).text).toBe('消費税額は2,538円で、発行した請求書より50円少なくなりました。')
    expect(seen({ rounding: 'line' }).text).toBe('消費税額は2,584円で、発行した請求書より4円少なくなりました。')
    expect(seen({ rounding: 'rate' })).toMatchObject({ good: true, text: '消費税額は2,588円で、発行した請求書と同じです。' })
    expect(['unit', 'line', 'rate'].map((rounding) => off({ rounding: rounding as 'unit' }))).toEqual([[3, 5], [3, 5], []])
    expect(data.tests).toMatchObject({ fixed: { summary: '2 examples, 0 failures' }, per_line: { summary: '2 examples, 2 failures' } })
  })
  it('料金を上書きすると3月分が756円少なくなり、適用開始日で選ぶと同じになる', () => {
    expect(data.march.dated.totals).toEqual([
      { rate: 10, amount: 21000, tax: 1909 },
      { rate: 8, amount: 11340, tax: 840 },
    ])
    expect(seen({ topic: 'reissue' }).text).toBe('請求額は31,584円で、発行した請求書より756円少なくなりました。')
    expect(seen({ topic: 'reissue', pricing: 'dated' })).toMatchObject({ good: true, text: '請求額は32,340円で、発行した請求書と同じです。' })
    expect(data.boundary).toEqual([
      ['2027-03-31', 270, 8],
      ['2027-04-01', 252, 1],
      ['2029-03-31', 252, 1],
      ['2029-04-01', 270, 8],
    ])
  })
  it('発行した行を書き換えると同じ番号で金額が変わり、訂正した請求書を足すと両方が残る', () => {
    expect(off({ topic: 'fix' })).toEqual([2, 3, 4, 5, 6])
    expect(seen({ topic: 'fix' }).text).toBe('同じ番号の請求書がホテルでは40,608円、予約サービスでは39,104円になりました。')
    expect(data.fix.added.map((i) => [i.number, i.issued_on, total(i), tax(i)])).toEqual([
      ['2027-5-304-1', '2027-05-31', 40608, 2588],
      ['2027-5-304-2', '2027-06-21', 39104, 2492],
    ])
    expect(off({ topic: 'fix', fix: 'added' })).toEqual([])
    expect(data.errors.readonly!.class).toBe('ActiveRecord::ReadOnlyRecord')
    expect(data.errors.twice!.class).toBe('ActiveRecord::RecordNotUnique')
  })
})
