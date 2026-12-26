import { describe, expect, it } from 'vitest'
import { measure, ownBooking, playSeat, recover, report, rollOut, runOverlap, span, timeName, waitlistData, type Days } from '../src/labs/lead/waitlist'

const mail = (order: 'keep' | 'before' | 'after') => waitlistData.outage.mails[order]

describe('第102章のキャンセル待ち', () => {
  it('待っている人がいる間は受け付けない条件だけが、3つの場面のすべてで正しい順番になる', () => {
    const good = (['merged', 'until_moved', 'waiting'] as const).map((rule) => (['expired', 'held', 'alone'] as const).map((scene) => playSeat(rule, scene).good))
    expect(good).toEqual([
      [false, false, true],
      [true, false, false],
      [true, true, true],
    ])
    // 本文の「期限が過ぎた5分後」「残席1」と、18時20分のボタン
    expect(playSeat('merged', 'expired').rows.slice(1, 3)).toEqual([
      ['8月18日18時5分', 'キャンセル待ちに登録していない参加者が、募集ページから申し込む', '1席', '予約番号2が確定した'],
      ['8月18日18時20分', '受付担当が「次の人に案内する」ボタンを押す', '0席', '空席がないので、誰にも案内できない'],
    ])
  })

  it('案内中の青木さんが先に予約した場合、修正したコードは予約を増やさない', () => {
    expect(ownBooking('merged')).toEqual(['予約番号3が確定する', 'RecordNotUnique のエラーになる', '0席'])
    expect(ownBooking('fixed')).toEqual(['offered のエラーになる', '予約番号3が確定する', '1席'])
    const paid = waitlistData.own.find((o) => o.code === 'fixed' && o.scene === 'paid')!
    expect(paid.steps.at(-1)).toMatchObject({ who: '青木', act: 'accept', result: false, offered: ['森'] })
    expect(paid.reservations.filter((r) => r.name === '青木 葵')).toHaveLength(1)
  })

  it('イベントの行をロックしたときだけ、3つの重なりのすべてで定員を守り、エラーにならない', () => {
    const good = (['none', 'entry', 'event'] as const).map((lock) => (['next', 'booking', 'cancels'] as const).map((overlap) => runOverlap(overlap, lock).good))
    expect(good).toEqual([
      [false, false, false],
      [false, false, true],
      [true, true, true],
    ])
    expect(waitlistData.overlaps.find((o) => o.lock === 'entry' && o.overlap === 'next')!.results).toEqual(['ActiveRecord::Deadlocked', 'ok'])
    const waited = waitlistData.overlaps.find((o) => o.overlap === 'waited')!
    expect(waited.entries.map((e) => e.state)).toEqual(['expired', 'offered'])
    expect(waited.reservations.filter((r) => r.status === 'confirmed')).toEqual([])
    // 図の最初の説明。別の人の申し込みと重ねる場合だけ、森さんは登録していない
    for (const { overlap, entries } of waitlistData.overlaps) expect(entries).toHaveLength(overlap === 'booking' ? 1 : 2)
    // 先に始めた処理は、イベントの行のロックを待たない
    for (const { lock, beats } of waitlistData.overlaps) if (lock === 'event') expect(new Set(beats.filter((b) => b.state === 'waiting').map((b) => b.who))).toEqual(new Set(['B']))
  })

  it('有効にしなければ、バージョンが混ざっていても動作は変わらない', () => {
    const versions = ['old', 'new'] as const
    const good = (enabled: boolean) => versions.flatMap((web) => versions.map((job) => rollOut(enabled, web, job).good))
    expect(good(false)).toEqual([true, true, true, true])
    expect(good(true)).toEqual([false, false, false, true])
    expect(rollOut(false, 'new', 'new').result).not.toContain('混ざって')
    expect(rollOut(true, 'old', 'new').booked).toBe(2)
    expect(waitlistData.rollout.filter((r) => r.enabled && r.job === 'old').every((r) => r.sent.startsWith('NoMethodError') && r.messages.every((m) => m.state === 'pending'))).toBe(true)
  })

  it('案内メールは5回とも送信できず、送信し直したメールの期限はシミュレーションと一致する', () => {
    expect(waitlistData.outage.tries.map((t) => timeName(t).split('日')[1])).toEqual(['18時', '18時1分', '18時6分', '18時36分', '20時36分'])
    expect(waitlistData.outage.left.map((m) => m.state)).toEqual(['pending', 'sent'])
    for (const order of ['keep', 'before', 'after'] as const) {
      const got = recover(15, order)
      expect(got.letter.body).toBe(mail(order).mail.text)
      expect(got.saved).toBe(mail(order).until)
    }
    expect((['keep', 'before'] as const).map((order) => [span(recover(15, order).aoki), span(recover(15, order).mori)])).toEqual([
      ['33時間', '47時間40分'],
      ['48時間', '23時間40分'],
    ])
    // ボタンを押すのは毎日18時20分。期限が8月19日18時20分を過ぎると、次は締め切りの後になる。
    expect([24, 25].map((sentAt) => span(recover(sentAt, 'before').mori))).toEqual(['23時間40分', '0分'])
    expect(recover(25, 'before').result).toContain('締め切りまでに案内できません')
  })

  it('強制終了した位置によって残る状態が、本文の表と一致する', () => {
    const left = waitlistData.stops.map(({ stopped, resumed }) => [stopped.reservations[0].status, stopped.entries[0].state, stopped.messages.length, resumed.entries[0].state, resumed.messages.map((m) => m.state).join()])
    expect(left).toEqual([
      ['cancelled', 'waiting', 0, 'offered', 'sent'],
      ['confirmed', 'waiting', 0, 'waiting', ''],
      ['cancelled', 'offered', 1, 'offered', 'sent'],
    ])
  })

  it('返事の期限と案内の方法による席の数と時間が、本文とメールの説明と一致する', () => {
    const settings: [Days, boolean][] = [
      [2, false],
      [2, true],
      [1, false],
      [1, true],
    ]
    expect(settings.map((s) => measure(...s)).map((m) => [m.total, m.booked, span(m.idle), m.presses, m.late.map((o) => span(o.late! / 60)).join()])).toEqual([
      [3, 2, '20分', 1, ''],
      [3, 2, '10分', 0, ''],
      [3, 1, '34時間', 1, '39時間40分'],
      [3, 3, '40分', 0, '39時間40分'],
    ])
    // 本文の「メールで案内した4人のうち2人」
    expect(measure(2, false).rows.map((r) => r[3].endsWith('に承諾'))).toEqual([false, true, true, false])
    // 1日で自動の場合に予約した3人のうち、6番目と7番目の人は8月に案内しておらず、返事の時間を仮定している
    expect(measure(1, true).seats.flatMap((s) => s.offers.filter((o) => o.got).map((o) => o.who))).toEqual([3, 6, 7])
    expect(report.body).toContain('空いた3席のうち、2席に予約が入りました')
    expect(report.body).toContain('1日なら3席とも予約が入りました')
    expect(report.body).toContain('39時間40分')
  })

  it('記録に、実行したマシンのパスを残さない', () => {
    expect(JSON.stringify(waitlistData)).not.toMatch(/\/home\/|\/tmp\/|127\.0\.0\.1/)
  })
})
