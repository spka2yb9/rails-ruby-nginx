import { describe, expect, it } from 'vitest'
import {
  answerOptions,
  arrivalOptions,
  arrivalResult,
  caseOptions,
  changeOptions,
  charged,
  checkOptions,
  found,
  lossOptions,
  lossResult,
  noticeResult,
  orderOptions,
  orderResult,
  paymentData,
  pickArrival,
  pickLoss,
  pickOrder,
  reconcileResult,
  reconcileRows,
  senderOptions,
  specRows,
  testedOptions,
  testResult,
  timeline,
  toolOptions,
} from '../src/labs/notices/payment'

describe('第58章　決済サービスと連携する', () => {
  it('仮予約を使う順番だけは、どの状況でも予約と決済の不整合が起きない', () => {
    expect(orderOptions.map((o) => caseOptions.map((c) => orderResult(o.value, c.value).good))).toEqual([
      [true, true, false],
      [true, false, true],
      [true, true, true],
    ])
    expect(pickOrder('hold', 'declined')).toMatchObject({ seat: 'held', left: 1 })
    expect(pickOrder('seat', 'declined').left).toBe(0)
    expect(pickOrder('hold', 'race').mori).toBe('満席のエラー')
  })

  it('同じキーなら、請求は500円を超えない', () => {
    expect(lossOptions.map((l) => answerOptions.map((a) => charged(l.value, a.value)))).toEqual([
      [1000, 500, 500],
      [500, 500, 0],
      [1000, 500, 500],
    ])
    expect(lossOptions.map((l) => answerOptions.map((a) => lossResult(l.value, a.value).good))).toEqual([
      [false, true, true],
      [true, true, true],
      [false, true, false],
    ])
    expect(pickLoss('after', 'new').found).toBe('pay_2')
    expect(lossResult('after', 'new').text).toContain('1,000円')
  })

  it('署名と時刻を検証すると、正規の通知だけを受け付ける', () => {
    expect(checkOptions.map((c) => senderOptions.map((s) => noticeResult(c.value, s.value).good))).toEqual([
      [true, false, false, false],
      [true, true, true, false],
      [true, true, true, true],
    ])
    expect(paymentData.rebuilt.body).not.toBe(paymentData.rebuilt.rebuilt)
    expect(new Date(1813460520 * 1000).toISOString()).toBe('2027-06-20T03:02:00.000Z')
  })

  it('届く順番と回数が変わっても、問い合わせる方法ではミナト決済の記録と一致する', () => {
    const last = (way: 'draft' | 'webhooks') =>
      arrivalOptions.map((a) => {
        const { payment, seat, mails, seats } = pickArrival(a.value, way).steps.at(-1)!
        return [payment, seat, mails, seats]
      })
    expect(last('draft')).toEqual([
      ['refunded', 'cancelled', 1, 0],
      ['paid', 'confirmed', 2, 1],
      ['paid', 'confirmed', 1, 1],
      ['paid', 'confirmed', 1, 2],
    ])
    expect(last('webhooks')).toEqual([
      ['refunded', 'cancelled', 1, 0],
      ['paid', 'confirmed', 1, 1],
      ['refunded', 'cancelled', 0, 0],
      ['refund_pending', 'cancelled', 0, 1],
    ])
    expect(pickArrival('twice', 'webhooks').events).toHaveLength(1)
    for (const a of arrivalOptions) expect(arrivalResult(a.value).text).toMatch(/。$/)
  })

  it('逆の順序では、矢印が交わる', () => {
    const { rows, arrows } = timeline('reversed')
    expect(rows.map((r) => r.time)).toEqual(['12:00', '12:02', '12:08', '12:12'])
    expect(rows.map((r) => r.got)).toEqual(['伊藤さんが申し込んだ', '再起動中で受け取れない', 'evt_2 が届いた', 'evt_1 が届いた'])
    expect(arrows).toEqual([
      { id: 'evt_2', from: 2, to: 2 },
      { id: 'evt_1', from: 1, to: 3 },
    ])
    expect(timeline('twice').arrows.map((a) => [a.from, a.to])).toEqual([
      [1, 1],
      [2, 2],
    ])
  })

  it('不整合の原因によって、見つけられる方法が違う', () => {
    expect(changeOptions.map((c) => toolOptions.map((t) => found(c.value, t.value)))).toEqual([
      [false, false, false, true],
      [false, false, false, true],
      [false, true, true, true],
      [false, true, false, true],
      [false, false, true, true],
      [false, false, false, false],
    ])
    expect(specRows('renamed', 'contract').filter((r) => !r.passed)).toEqual([
      expect.objectContaining({ name: 'ミナト決済のテスト環境　支払いに成功すると、paid を返す', error: expect.stringContaining('succeeded') }),
    ])
    expect(reconcileRows('renamed').filter((r) => r[4] === '不一致')).toHaveLength(2)
    expect(reconcileResult('lost').text).toContain('決済は paid、予約は confirmed')
    expect(reconcileResult('refund').text).toContain('決済は refunded、予約は cancelled')
  })

  it('冪等キーを送り忘れると2回請求され、WebMockのテストではヘッダーがないことが分かる', () => {
    expect(reconcileRows('key').filter((r) => r[0] === 'payment-1　伊藤').map((r) => r.slice(3))).toEqual([
      ['pay_1　paid', '不一致'],
      ['pay_2　paid', '一致'],
    ])
    const [failed, ...others] = specRows('key', 'http').filter((r) => !r.passed)
    expect(others).toEqual([])
    expect(failed.error).toContain("'Authorization'=>'Bearer …'")
    expect(failed.error).not.toContain('Idempotency-Key')
  })

  it('決済サービスが停止した場合は、直す前のコードで2件が失敗し、直すと成功する', () => {
    expect(specRows('down', 'http').map((r) => r.error)).toEqual([null, 'Net::OpenTimeout: execution expired', 'Minato::Error: 503'])
    expect(specRows('renamed', 'http').every((r) => r.passed)).toBe(true)
    expect(reconcileRows('down').at(-1)).toEqual(['payment-1　伊藤', 'processing', 'held', '記録なし', '不一致'])
    for (const { value } of testedOptions) for (const t of toolOptions) expect(testResult(value, t.value).text).toMatch(/。$/)
  })
})
