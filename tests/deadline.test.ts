import { describe, expect, it } from 'vitest'
import zones from '../examples/clock_zones/records.json'

const { pc, server } = zones
const conditions = ['Date.current <= checkin_on - 3', 'Date.today <= checkin_on - 3', 'Time.current <= checkin_at - 72.hours'] as const

describe('第15章 タイムゾーンと現在時刻の記録', () => {
  it('Date.todayだけが、UTCのサーバーで日本の朝9時まで前の日の日付を返す', () => {
    const morning = server.moments['19T08:00']
    expect(morning).toMatchObject({ now: '2027-08-18 23:00 +0000', current: '2027-08-19 08:00 +0900', today: '2027-08-18', today_in_app: '2027-08-19' })
    expect(server.moments['19T09:00'].today).toBe('2027-08-19')
    for (const [moment, row] of Object.entries(pc.moments)) {
      expect(row.today).toBe(row.today_in_app)
      expect(row).toMatchObject({ current: server.moments[moment as keyof typeof server.moments].current, today_in_app: server.moments[moment as keyof typeof server.moments].today_in_app })
    }
  })
  it('旅館の問いの返答に書いた判定が、記録と一致する', () => {
    const free = (place: typeof pc, moment: keyof typeof pc.moments) => conditions.map((code) => place.moments[moment].free[code])
    expect(free(server, '18T14:00')).toEqual([true, true, true])
    expect(free(server, '18T20:00')).toEqual([true, true, false])
    expect(free(server, '19T08:00')).toEqual([false, true, false])
    expect(free(pc, '19T08:00')).toEqual([false, false, false])
  })
  it('travel_toで固定した時刻は、MySQLのNOW()には使われない', () => {
    for (const place of [pc, server]) expect(place.frozen).toEqual({ ruby: true, mysql: false })
  })
})
