import initSqlJs from 'sql.js'
import { describe, expect, it } from 'vitest'
import {
  answerOptions,
  depthOptions,
  draftResult,
  errorName,
  fateOptions,
  knownNow,
  mailData,
  mailResult,
  openDraft,
  openMail,
  pickFate,
  pickSend,
  sendBeats,
  sendResult,
  trailOf,
} from '../src/labs/notices/mail'
import {
  answerBeats,
  answerResult,
  argumentsOf,
  brokenOptions,
  changeOptions,
  changeResult,
  countBeats,
  countResult,
  countSteps,
  jobData,
  kindOptions,
  payload,
  pickAnswer,
  pickChange,
  specResult,
  speedOptions,
  whereOptions,
} from '../src/labs/notices/jobs'
import {
  cutOptions,
  cutResult,
  cutSteps,
  eventOptions,
  haltOptions,
  haltResult,
  haltStops,
  missingFixed,
  outboxData,
  pickCut,
  pickHalt,
  pickTiming,
  searchSetup,
  searches,
  timingBeats,
  timingResult,
  versionOptions,
  wayOptions,
  whenOptions,
} from '../src/labs/notices/outbox'
import { runSteps } from '../src/labs/sqlSteps'

describe('第42章　予約確認メールを送信する', () => {
  it('HTML形式だけのメールをテキストで表示するとタグが混ざり、両方の形式があれば本文だけになる', () => {
    expect(openMail('html', 'text').body).toContain('<td>1</td>')
    expect(openMail('both', 'text').body).not.toContain('<')
    expect(openMail('both', 'html').html).not.toContain('href')
    expect(openMail('both', 'source').source).toContain('multipart/alternative')
    expect(mailResult('html', 'text')).toContain('タグ')
    expect(mailData.built).toEqual({ before: 0, after: 1 })
  })

  it('日時、リンク、宛先の修正前後の説明が、実行記録と一致する', () => {
    expect(openDraft('time', 'before').letters[0].body).toContain('10:00:00 UTC')
    expect(openDraft('time', 'after').letters[0].body).toContain('（土）19:00（日本時間）')
    expect(new Date('2027-08-21T00:00:00Z').getUTCDay()).toBe(6)
    expect(openDraft('link', 'before').error).toContain("undefined method 'reservation_path'")
    expect(openDraft('link', 'after').letters[0].body).toContain('https://events.example.com/reservations/1')
    expect(openDraft('to', 'before').letters.map((l) => l.to.length)).toEqual([3])
    expect(openDraft('to', 'after').letters.map((l) => l.to.length)).toEqual([1, 1, 1])
    expect(draftResult.to.before).toContain('3人とも')
    expect(mailData.drafts.missing).toContain('Missing host to link to!')
  })

  it('宛先が拒否されても予約は残り、エラーを無視する設定ではログに失敗が出力されない', () => {
    for (const { value } of answerOptions) {
      const strict = pickSend(value, 'raise')
      const loose = pickSend(value, 'ignore')
      expect([strict.reservations, loose.reservations]).toEqual([1, 1])
      expect(strict.status).toBe(value === 'accepted' ? 303 : 500)
      expect(loose.status).toBe(303)
      expect(loose.log[0]).toMatch(/^Delivered mail/)
      expect(strict.received).toBe(['accepted', 'silent'].includes(value) ? 1 : 0)
      for (const errors of ['raise', 'ignore'] as const) {
        for (const b of sendBeats(value, errors)) expect(String(b.text)).not.toMatch(/undefined|NaN/)
        expect(sendResult(value, errors).text).not.toMatch(/undefined/)
      }
    }
    expect(mailData.quiet).toBe('')
    expect(answerOptions.slice(1).map((o) => errorName(o.value))).toEqual([
      'Net::SMTPFatalError',
      'Net::SMTPServerBusy',
      'Errno::ECONNREFUSED',
      'Net::ReadTimeout',
    ])
  })

  it('Railsのログだけでは、4つの結果を区別できない', () => {
    expect(new Set(fateOptions.map((f) => pickFate(f.value).log.join())).size).toBe(1)
    expect(knownNow('inbox', '2')).toEqual(knownNow('junk', '2'))
    expect(trailOf('inbox', '2')).toEqual(trailOf('junk', '2'))
    expect(knownNow('gone', '2').known).toBe('メールは届いていません。')
    expect(pickFate('gone').target).toBe(0)
    for (const f of fateOptions)
      for (const d of depthOptions) expect(trailOf(f.value, d.value).filter((s) => s.lines)).toHaveLength(Number(d.value) + 1)
  })
})

describe('第43章　メール送信をバックグラウンドジョブにする', () => {
  it('ジョブで送信すると、SMTPサーバーの状態に関係なく完了画面がすぐに返る', () => {
    for (const { value } of speedOptions) expect(pickAnswer('later', value)).toMatchObject({ status: 303, seconds: 0, reservations: 1 })
    expect(pickAnswer('now', 'slow')).toMatchObject({ status: 303, seconds: 3 })
    expect(pickAnswer('later', 'slow')).toMatchObject({ at_response: 0, received: 1 })
    expect(pickAnswer('now', 'closed')).toMatchObject({ status: 500, retries: [] })
    expect(pickAnswer('later', 'closed').retries).toEqual([{ error: 'Errno::ECONNREFUSED', count: 0 }])
    for (const w of whereOptions)
      for (const s of speedOptions) {
        for (const b of answerBeats(w.value, s.value)) expect(String(b.text)).not.toMatch(/undefined|NaN/)
        expect(answerResult(w.value, s.value).good).toBe(w.value === 'later' || s.value === 'fast')
      }
  })

  it('ワーカーが停止していた間のジョブは残り、起動時に指定したキューのジョブだけが減る', () => {
    expect(countSteps('stopped').map((c) => [c.reservations, c.queued, c.received])).toEqual([[0, 0, 0], [1, 1, 0], [2, 2, 0], [3, 3, 0]])
    expect(countSteps('default').at(-1)).toMatchObject({ queued: 3, received: 0 })
    expect(countSteps('both').at(-1)).toMatchObject({ queued: 0, received: 3 })
    for (const v of ['stopped', 'default', 'both'] as const) {
      expect(countBeats(v)).toHaveLength(countSteps(v).length - 1)
      expect(countResult(v).good).toBe(v === 'both')
    }
    expect(jobData.length).toBe('(integer) 3')
    expect(JSON.parse(payload).args[0].arguments).toEqual([1])
    expect(jobData.log.map((l) => l.split(': ').at(-1))).toEqual(['start', 'done'])
  })

  it('ジョブに渡した引数と実行前の変更によって、送信する内容が変わる', () => {
    const table = kindOptions.map((k) => changeOptions.map((c) => pickChange(k.value, c.value).mails[0] ?? pickChange(k.value, c.value).error))
    expect(table).toEqual([
      ['伊藤 様', '伊藤 様', '伊藤 様', '伊藤 様'],
      ['伊藤 様', '伊藤 光 様', '伊藤 様', 'ActiveRecord::RecordNotFound'],
      ['伊藤 様', '伊藤 光 様', null, 'ActiveRecord::RecordNotFound'],
    ])
    expect(kindOptions.map((k) => changeOptions.map((c) => changeResult(k.value, c.value).good))).toEqual([
      [true, false, false, false],
      [true, true, false, false],
      [true, true, true, false],
    ])
    expect(pickChange('object', 'renamed').mails).toEqual(['伊藤 光 様'])
    expect(pickChange('object', 'deleted').error).toBe('ActiveJob::DeserializationError')
    expect(argumentsOf('object')).toBe('{"_aj_globalid": "gid://member-app/Reservation/1"}')
  })

  it('本文に書いた番号のテストだけが失敗する', () => {
    const failed = Object.fromEntries(brokenOptions.map((b) => [b.value, specResult(b.value).text.match(/\d(?=番)/g) ?? []]))
    expect(failed).toEqual({ none: [], forgotten: ['1', '2'], named: ['1', '2', '3'], unchecked: ['3'], refused: ['4'] })
  })
})

describe('第44章　保存後に通知が漏れる原因を調べる', () => {
  it('コミットの後にエンキューする設定だけが、3つの場合のどれでも予約とジョブが一致する', () => {
    const good = versionOptions.map((v) => eventOptions.map((e) => timingResult(v.value, e.value).good))
    expect(good).toEqual([
      [true, false, false],
      [true, true, false],
      [true, true, true],
    ])
    expect(pickTiming('inside', 'race')).toMatchObject({ error: 'ActiveRecord::RecordNotFound', mails: 1 })
    expect(pickTiming('after', 'rollback')).toMatchObject({ reservations: 0, queued: 1, mails: 0 })
    for (const v of versionOptions)
      for (const e of eventOptions)
        for (const b of timingBeats(v.value, e.value)) expect(b?.text).toMatch(/。$/)
    expect(outboxData.default).toBe(false)
  })

  it('プロセスが終了した位置ごとの記録と、完了した処理の表示が一致する', () => {
    const table = whenOptions.map((w) =>
      cutOptions.map((c) => {
        const { reservations, left, mails } = pickCut(w.value, c.value)
        const steps = cutSteps(w.value, c.value)
        const done = (name: string) => steps.find((s) => s.name === name)!.done
        expect(done('予約をコミットする')).toBe(reservations === 1)
        expect(done('SMTPサーバーがメールを受け付ける')).toBe(mails === 2)
        expect(steps.filter((s) => s.cut)).toHaveLength(1)
        return [reservations, left, mails, cutResult(w.value, c.value).good]
      }),
    )
    expect(table).toEqual([
      [[0, 1, 0, false], [1, 1, 1, true], [1, 0, 0, false], [1, 1, 2, false]],
      [[0, 0, 0, true], [1, 0, 0, false], [1, 0, 0, false], [1, 1, 2, false]],
    ])
  })

  it('メッセージを保存しても、送信と記録の順番によって重複か確認の作業が残る', () => {
    const table = wayOptions.map((w) => haltOptions.map((h) => [pickHalt(w.value, h.value).finished.mails, haltResult(w.value, h.value).good]))
    expect(table).toEqual([
      [[0, true], [1, true], [1, true], [2, false], [2, false]],
      [[0, true], [1, true], [0, false], [1, false], [1, true]],
    ])
    expect(haltStops('claim_first', 'before_deliver')[2].lines![0]).toBe(haltStops('claim_first', 'after_deliver')[2].lines![0])
    expect(haltStops('send_first', 'after_commit')[1].lines).toEqual(['state　pending', 'attempts　0', '受け付けたメール　0通'])
  })

  it('用意したSQLで、本文に書いた番号の行が見つかる', async () => {
    const SQL = await initSqlJs()
    const ids = runSteps(SQL, searchSetup, [...searches.map((s) => s.sql), missingFixed]).map((s) => {
      expect(s.error).toBeUndefined()
      return s.tables[0].values.map((r) => r[0])
    })
    expect(ids).toEqual([['3', '5'], ['3'], ['2'], ['pending', 'sent', 'unknown'], ['5']])
    expect(outboxData.missing).toContain('LEFT OUTER JOIN outbound_messages')
    expect(outboxData.missing).toContain('outbound_messages.id IS NULL')
  })
})
