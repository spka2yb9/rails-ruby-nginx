import { describe, expect, it } from 'vitest'
import {
  capacity,
  editReservation,
  initialLedger,
  mine,
  participants,
  revoke,
  signedOut,
  switchLogin,
  type Devices,
  type Ledger,
} from '../src/labs/membership'
import data from '../examples/member_records.json'
import history from '../examples/review_history/records.json'
import entries from '../examples/records.json'

describe('第3部の実習とRailsの実行記録', () => {
  it('ログアウトは片方の端末だけを、パスワード再設定は本人のすべての端末を無効にする', () => {
    const a = switchLogin(signedOut, 'phone')
    const both = switchLogin(a, 'computer')
    const b = switchLogin(both, 'phone')
    const reset = revoke(switchLogin(b, 'phone'))
    const snapshot = (d: Devices) => ({
      a: d.phone === 'active' ? 200 : 401,
      b: d.computer === 'active' ? 200 : 401,
      active: Object.values(d).filter((v) => v === 'active').length,
    })
    expect([signedOut, a, both, b, reset].map(snapshot)).toEqual(data.devices)
    expect(reset).toEqual({ phone: 'revoked', computer: 'revoked' })
    expect(revoke(a)).toEqual({ phone: 'revoked', computer: 'none' })
    expect(switchLogin(reset, 'phone')).toEqual({ phone: 'active', computer: 'revoked' })
    expect(data.csrf).toBe(422)
  })
  it('2つのdelete_allの定義場所と発行されたSQLが対応している', () => {
    expect(data.logout_sources.map(([owner]) => owner)).toEqual([
      'ActiveRecord::Associations::CollectionProxy',
      'ActiveRecord::Relation',
    ])
    expect(data.logout_sql[0]).toMatch(/^UPDATE logins SET .*account_id = NULL WHERE .*account_id = 101$/)
    expect(data.logout_sql[1]).toMatch(/^DELETE FROM logins WHERE .*account_id = 101$/)
  })
  it('名簿を閲覧できる主催者にも、予約の詳細の閲覧と名前の変更は許可しない', () => {
    expect(data.access).toEqual([
      { role: 'owner', status: [200, 404, 204], writes: 1 },
      { role: 'visitor', status: [404, 404, 404], writes: 0 },
      { role: 'host', status: [404, 200, 404], writes: 0 },
      { role: 'other', status: [404, 404, 404], writes: 0 },
      { role: 'guest', status: [401, 401, 401], writes: 0 },
    ])
  })
  it('UTCと日本時間の記録が同じ時刻を表し、締め切りより前の変更だけを受け付ける', () => {
    expect(data.clock.map((row) => row.seconds)).toEqual([-1, 0, 1])
    const closing = Date.parse('2027-08-20T18:00:00+09:00')
    for (const row of data.clock) {
      const instant = Date.parse('2027-08-20T' + row.utc + 'Z')
      expect(Date.parse('2027-08-20T' + row.local + '+09:00')).toBe(instant)
      expect(instant).toBe(closing + row.seconds * 1000)
      expect(row.open).toBe(instant < closing)
      expect(row.status).toBe(row.open ? 204 : 409)
      expect(row.writes).toBe(row.open ? 1 : 0)
    }
  })
  it('名前の変更から再申し込みまでの名簿、予約番号、ステータス、履歴が実行記録と一致する', () => {
    const start = initialLedger()
    const renamed = editReservation(start, { action: 'rename', name: '青木' }, false).ledger
    const cancelled = editReservation(renamed, { action: 'cancel' }, false).ledger
    const rebooked = editReservation(cancelled, { action: 'rebook' }, false).ledger
    function snapshot(ledger: Ledger) {
      return {
        active: participants(ledger).map((t) => t.id),
        capacity,
        rows: ledger.tickets.map((t) => [t.id, t.status]),
        log: ledger.changes.map((c) => [c.id, c.action, c.account]),
      }
    }
    expect(capacity).toEqual(entries.events[0].capacity)
    expect([start, renamed, cancelled, rebooked].map(snapshot)).toEqual(data.timeline)
    expect(mine(start).name).toBe('青木 葵')
    expect(mine(rebooked).name).toBe('青木')
    expect(mine(rebooked).id).not.toBe(mine(cancelled).id)
    expect(JSON.stringify(rebooked.changes)).not.toContain('青木')
  })
  it('締め切り後、名前が空欄、キャンセル済み、満席のときは予約も履歴も変わらない', () => {
    const start = initialLedger('星野 あかり')
    const cancelled = editReservation(start, { action: 'cancel' }, false).ledger
    const booked = editReservation(cancelled, { action: 'other' }, false).ledger
    expect(participants(booked).map((t) => t.name)).toEqual(['伊藤', '森'])
    for (const ledger of [start, cancelled, booked]) {
      for (const action of ['rename', 'cancel', 'rebook', 'other'] as const) {
        expect(editReservation(ledger, { action, name: '更新' }, true)).toMatchObject({ error: true, ledger })
      }
    }
    expect(editReservation(start, { action: 'rename', name: '　' }, false).ledger).toBe(start)
    expect(editReservation(start, { action: 'rebook' }, false).ledger).toBe(start)
    expect(editReservation(cancelled, { action: 'cancel' }, false).ledger).toBe(cancelled)
    expect(editReservation(cancelled, { action: 'rename', name: '更新' }, false).ledger).toBe(cancelled)
    expect(editReservation(booked, { action: 'rebook' }, false).ledger).toBe(booked)
    expect(mine(start).name).toBe('星野 あかり')
  })
  it('実行記録に個人情報やセッションの値が含まれず、レート制限の後に再び受け付ける', () => {
    expect(data.privacy.masked).toEqual({
      reservation: { name: '[FILTERED]', note: '[FILTERED]' },
      event_id: 7,
    })
    expect(JSON.stringify(data)).not.toMatch(
      /青木|双眼鏡|password_digest|authenticity_token|@example|_booking=/i,
    )
    expect(data.privacy.limits).toEqual([200, 200, 429, 200])
  })
  it('変更した条件に対応するテストだけが失敗し、修正後は両方とも成功する', () => {
    const [time, roster, fixed] = data.review
    expect(data.review.map((v) => v.variant)).toEqual(['inclusive', 'unfiltered', 'fixed'])
    expect(time.deadline.failure).toContain('got: true')
    expect(time.roster.failure).toBeNull()
    expect(roster.deadline.failure).toBeNull()
    expect(roster.roster.failure).toContain('got: [1, 2]')
    expect(fixed.deadline).toEqual({ expected: false, actual: false, failure: null })
    expect(fixed.roster).toEqual({ expected: [2], actual: [2], failure: null })
  })
  it('第18章の本文で説明したGitの出力が、記録と一致する', () => {
    const lines = history.log.out.split('\n')
    expect(lines).toHaveLength(3)
    expect(lines[0]).toContain('(HEAD -> main)')
    const [hash, title] = lines[1].split(' ')
    expect(title).toBe('前日の18時に予約の変更を締め切る')
    expect(history.show.cmd).toBe(`git show ${hash} -- app/models/event.rb`)
    expect(history.show.out).toContain('18時ちょうどの変更も受け付けると')
    expect(history.show.out).toContain('\n@@ -1,8 +1,13 @@\n')
    expect(history.show.out).toContain('\n+    now < closes_at\n')
    const calls = history.grep.out.split('\n').filter((line) => /unless/.test(line))
    expect(calls.map((line) => line.split(':')[0])).toEqual(['app/models/event.rb', 'app/models/reservation.rb'])
    expect(JSON.stringify(history)).not.toMatch(/\/home\/|\/tmp\//)
  })
})
