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
  nativeRows,
  kindOptions,
  payload,
  pickAnswer,
  pickChange,
  specResult,
  speedOptions,
  webData,
  webVisits,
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
  pickStore,
  pickTiming,
  searchSetup,
  searches,
  storeData,
  storeOptions,
  storeResult,
  timingBeats,
  timingResult,
  versionOptions,
  wayOptions,
  whenOptions,
} from '../src/labs/notices/outbox'
import { domainResult, domainRows, outcomeRows, routeOptions, settingOptions } from '../src/labs/notices/domain'
import {
  addressData,
  addressResult,
  addressScenes,
  askOptions,
  linkRows,
  pickAddress,
  timingOptions,
} from '../src/labs/notices/address'
import { codeOptions, sceneOptions, stopData, stopResult, stopRows, stopTable } from '../src/labs/notices/stops'
import { runSteps } from '../src/labs/sqlSteps'

describe('第54章　予約確認メールを送信する', () => {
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

  it('3つとも登録したときだけ、本物のメールを確認でき、なりすましだけが拒否される', () => {
    expect(outcomeRows).toEqual([
      ['なし', '受信側の基準で判断', '受信側の基準で判断', '受信側の基準で判断', '受信側の基準で判断'],
      ['SPF', '受信側の基準で判断', '受信側の基準で判断', '受信側の基準で判断', '受信側の基準で判断'],
      ['SPFとDMARC', '確認できる', '拒否される', '拒否される', '拒否される'],
      ['SPF、DKIM、DMARC', '確認できる', '確認できる', '確認できる', '拒否される'],
    ])
    for (const s of settingOptions)
      for (const r of routeOptions) {
        expect(domainRows(s.value, r.value).flat().join()).not.toMatch(/undefined/)
        expect(domainResult(s.value, r.value).text).toBeTruthy()
      }
    expect(settingOptions.map((s) => domainResult(s.value, 'forged').good)).toEqual([false, true, true, true])
    expect(settingOptions.map((s) => domainResult(s.value, 'haishin').good)).toEqual([false, false, false, true])
  })

  it('修正後は、一時的なエラーやリンクの自動検査では送信を止めない', () => {
    expect(stopTable).toEqual([
      ['宛先が存在しない', '送信しない', '送信しない'],
      ['受信トレイがいっぱい', '送信する', '送信する'],
      ['迷惑メールとして報告された', '送信しない', '送信しない'],
      ['本人がお知らせを停止した', '送信する', '送信しない'],
      ['リンクが自動で検査された', '送信する', '送信する'],
    ])
    expect(sceneOptions.map((s) => stopRows(s.value, 'before').map((row) => row[1] === '送信する'))).toEqual([
      [true, true],
      [true, true],
      [true, true],
      [true, false],
      [true, false],
    ])
    for (const s of sceneOptions) for (const c of codeOptions) expect(stopResult(s.value, c.value).text).toBeTruthy()
    expect(stopData.headers['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click')
  })

  it('メールアドレスの変更で3つの場面のどれでも困らないのは、届いたことを確認し、今のパスワードも聞く場合だけ', () => {
    const old = 'ito@example.test'
    const safe = timingOptions.flatMap((t) =>
      askOptions.filter((p) =>
        addressScenes.every((s) => addressResult({ timing: t.value, password: p.value, scene: s.value }).good),
      ).map((p) => [t.value, p.value]),
    )
    expect(safe).toEqual([['confirmed', 'asked']])
    for (const { value: timing } of timingOptions)
      for (const { value: password } of askOptions)
        for (const { value: scene } of addressScenes) {
          const view = { timing, password, scene }
          const { account, login, message, mails } = pickAddress(view)
          expect(login).toBe(account.email === old)
          // 登録済みのアドレスでは変更されないが、画面の表示で会員だと分かるかが違う。
          expect(addressResult(view).good).toBe(scene === 'taken' ? !message.includes('登録済み') : login)
          if (mails.length) expect(mails[1]).toEqual([old, 'メールアドレスの変更を受け付けました'])
        }
    expect(linkRows.filter((r) => r[2] === '変更された').map((r) => r[1])).toEqual(['302'])
    expect(linkRows.map((r) => r[1])).toEqual(['302', '200', '404', '404', '404', '404', '401', '404'])
    expect(addressData.meanwhile.email).toBe(old)
  })
})

describe('第55章　メール送信をバックグラウンドジョブにする', () => {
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

  it('ルートで確認しなければ、ログインしていない人でもSidekiqの管理画面を開いてジョブを削除できる', () => {
    expect(webVisits).toEqual([
      ['ログインしていない人', '200 開ける', '404 開けない'],
      ['参加者の伊藤さん', '200 開ける', '404 開けない'],
      ['運営の担当者', '200 開ける', '200 開ける'],
    ])
    expect(webData.left).toEqual({ open: 0, guarded: 3 })
    expect(webData.waiting).toMatch(/^3件/)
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

  it('Sidekiqのクラスのジョブには、JSONで表せる値だけを渡せる', () => {
    expect(nativeRows).toEqual([
      ['予約番号', '渡せる', '渡せる', '1'],
      ['予約のオブジェクト', '渡せる', 'エラー', '"#<Reservation:0x…>"'],
      ['シンボル', '渡せる', 'エラー', '"web"'],
      ['日付', '渡せる', 'エラー', '"2027-08-21"'],
      ['キーがシンボルのハッシュ', '渡せる', 'エラー', '{"source": "web"}'],
      ['キーが文字列のハッシュ', '渡せる', '渡せる', '{"source": "web"}'],
    ])
    expect(jobData.native.job).toMatchObject({ queue: 'mailers', retry: 5, args: [1] })
    // 第56章。transactional_push! を設定すると、ロールバックしたジョブは残らず、コミットの後に1件入る。
    expect(jobData.native.rollback).toEqual({ default: 1, transactional_push: 0, inside: 0, committed: 1 })
  })

  it('本文に書いた番号のテストだけが失敗する', () => {
    const failed = Object.fromEntries(brokenOptions.map((b) => [b.value, specResult(b.value).text.match(/\d(?=番)/g) ?? []]))
    expect(failed).toEqual({ none: [], forgotten: ['1', '2'], named: ['1', '2', '3'], unchecked: ['3'], refused: ['4'] })
  })
})

describe('第56章　保存後に通知が漏れる原因を調べる', () => {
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

  it('ジョブを予約と同じMySQLに保存すると漏れはなくなるが、重複は残る', () => {
    const table = storeOptions.map((s) =>
      cutOptions.map((c) => {
        const { reservations, left, failed, mails } = pickStore(s.value, c.value)
        const done = cutSteps(s.value === 'mysql' ? 'mysql' : 'deferred', c.value).filter((x) => x.done).length
        return [done, reservations, left, failed, mails, storeResult(s.value, c.value).good]
      }),
    )
    expect(table).toEqual([
      [[1, 0, 0, 0, 0, true], [2, 1, 0, 0, 0, false], [4, 1, 0, 0, 0, false], [5, 1, 1, 0, 2, false]],
      [[2, 0, 0, 0, 0, true], [3, 1, 1, 0, 1, true], [4, 1, 0, 1, 0, false], [5, 1, 1, 0, 2, false]],
    ])
    expect(storeData.enqueued.map((q) => q.replace(' …', ''))).toEqual([
      'BEGIN',
      'INSERT INTO reservations',
      'INSERT INTO solid_queue_jobs',
      'INSERT INTO solid_queue_ready_executions',
      'COMMIT',
    ])
    expect(storeData.fetch).toMatch(/FROM solid_queue_ready_executions WHERE .* FOR UPDATE SKIP LOCKED$/)
    expect(storeData.writes.enqueue.length + storeData.writes.perform.length).toBe(6)
    expect(storeData.retried.mails).toBe(1)
    expect(storeData.refused).toMatchObject({ jobs: { failed: 1 }, scheduled: 0 })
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
