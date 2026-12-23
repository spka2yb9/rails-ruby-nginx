import { describe, expect, it } from 'vitest'
import {
  JOBS,
  actionOptions,
  cutBeats,
  cutPointOptions,
  cutPointResult,
  deliveryResult,
  keyOptions,
  knows,
  outageOptions,
  paceOptions,
  paceResult,
  pickCutPoint,
  pickDelivery,
  pickResend,
  requestData,
  resendResult,
  resendStops,
  sceneOptions,
  simulate,
  told,
  troubleOptions,
  waits,
} from '../src/labs/notices/idempotency'

describe('第45章　リトライによる二重処理を防ぐ', () => {
  it('同じ例外でも、予約がある場合とない場合がある', () => {
    expect(told('before')).toBe(told('after'))
    expect([pickCutPoint('before').reservations, pickCutPoint('after').reservations]).toEqual([0, 1])
    expect(cutPointOptions.filter((c) => !knows(c.value)).map((c) => c.value)).toEqual(['before', 'after', 'slow'])
    for (const { value } of cutPointOptions) {
      const beats = cutBeats(value)
      const { reservations } = pickCutPoint(value)
      expect(beats.some((b) => b.lane === 2 && String(b.text).includes('確定'))).toBe(reservations === 1)
      expect(beats.at(-1)).toMatchObject({ lane: 0, code: told(value) })
      expect(cutPointResult(value).good).toBe(knows(value))
    }
  })

  it('同じキーなら、2回届いても予約は1件のままになる', () => {
    const table = keyOptions.map((k) =>
      sceneOptions.map((s) => [pickResend(k.value, s.value).rows.length, pickResend(k.value, s.value).answers[1][0], resendResult(k.value, s.value).good]),
    )
    expect(table).toEqual([
      [[1, 'HTTP 409', false], [2, 'HTTP 201', false], [1, 'HTTP 409', false], [2, 'HTTP 201', true], [1, 'HTTP 201', true]],
      [[1, 'HTTP 201', true], [1, 'HTTP 201', true], [1, 'HTTP 201', true], [1, 'HTTP 422', true], [1, 'HTTP 201', true]],
    ])
    expect(resendStops('same', 'cancelled').at(-2)!.lines).toEqual(['HTTP 201', '予約番号1　伊藤　cancelled'])
    expect(resendStops('none', 'lost')[0].lines).toEqual(['EOFError', 'レスポンスは届いていません'])
    expect(resendResult('none', 'lost').text).toContain('already_booked')
  })

  it('リトライの間隔と停止時間によって、送信できる件数と集中する件数が変わる', () => {
    const table = paceOptions.map((p) => outageOptions.map((o) => simulate(p.value, Number(o.value)).sent))
    expect(table).toEqual([
      [0, 0, 0],
      [JOBS, JOBS, 0],
      [JOBS, JOBS, 0],
      [JOBS, JOBS, 0],
    ])
    expect(simulate('fixed', 120).peak).toBe(JOBS)
    expect(simulate('grow', 120).peak).toBe(JOBS)
    expect(simulate('spread', 120).peak).toBeLessThan(5)
    expect(simulate('spread', 10).peak).toBeLessThan(JOBS)
    expect(waits).toEqual([3, 18, 83, 258])
    expect(requestData.jitter).toBe(0.15)
    expect(requestData.dispatch).toEqual({ tried: [0, 1, 6, 36, 156], state: 'pending', attempts: 5 })
    expect(paceResult('now', 120).tone).toBe('bad')
    // 本文の「25回、約20日」
    const sidekiq = Array.from({ length: 25 }, (_, n) => n ** 4 + 15).reduce((a, b) => a + b)
    expect(Math.round(sidekiq / 86400)).toBe(20)
  })

  it('同じキーでの再送と問い合わせでは、メールが2通にならない', () => {
    const table = troubleOptions.map((t) => actionOptions.map((a) => [pickDelivery(t.value, a.value).state, pickDelivery(t.value, a.value).sent]))
    expect(table).toEqual([
      [['sent', 1], ['sent', 1], ['pending', 0]],
      [['sent', 2], ['sent', 1], ['sent', 1]],
      [['sent', 1], ['sent', 1], ['pending', 0]],
      [['failed', 0], ['failed', 0], ['pending', 0]],
    ])
    for (const t of troubleOptions) for (const a of actionOptions) expect(deliveryResult(t.value, a.value).text).toMatch(/。$/)
    expect(pickDelivery('after', 'keyed').provider).toBe('msg_1')
  })
})
