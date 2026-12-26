import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import records from '../examples/security_check/records.json'
import {
  actionsOf,
  daysOf,
  describePlan,
  fetchers,
  frameRows,
  guards,
  headerRows,
  judgePlan,
  photos,
  pickFetch,
  pickPolicy,
  pickRedirect,
  pickRun,
  pickScan,
  plans,
  policies,
  reports,
  runs,
  scans,
  targets,
  warningsOf,
  workdays,
} from '../src/labs/browser/securityCheck'
import { prose } from './ruby'

const text = prose('src/chapters/browser/SecurityCheck.tsx')
const site = 'examples/security_check/site'

describe('第53章　公開前にセキュリティを点検する', () => {
  it('7件の報告を再現した結果が、本文と計画の根拠に合う', () => {
    const { reports_before: before, reports_after: after, reports_csrf: csrf } = records
    // 報告1: Cookieだけでは予約できない。CSRFトークンの検証を追加すると、案内サイトの申し込みも失敗する。
    expect([before.api, after.api, csrf.api]).toEqual([
      { cookie: 401, bearer: 201 },
      { cookie: 401, bearer: 201 },
      { cookie: 422, bearer: 422 },
    ])
    expect(before.headers['content-security-policy']).toBeNull()
    expect([before.redirect.location, after.redirect.location]).toEqual(['https://attacker.example.net/login', 'https://events.example.com/events'])
    expect([before.import.host.status, before.import.host.rows.length, after.import.host.status, after.import.other.status]).toEqual([200, 5, 404, 200])
    expect([before.guesses, after.guesses]).toEqual([{ 422: 100 }, { 422: 10, 429: 90 }])
    expect([before.numbers, after.numbers]).toEqual(Array(2).fill({ own: 200, other: 404, missing: 404 }))
    for (const words of ['写真教室の5人の名前とメールアドレス', '10回目までは422、残りの90回は429', '存在しない番号を開いても404']) expect(text).toContain(words)
  })

  it('計画の日数と、公開した後に困る報告', () => {
    expect(reports.reduce((n, r) => n + daysOf(r, 'before'), 0)).toBe(9.5)
    expect(judgePlan(plans.all)).toMatchObject({ days: 9.5, fits: false })
    const grade = judgePlan(plans.grade)
    expect([grade.days, grade.harms.map((r) => r.id)]).toEqual([4.5, ['api']])
    expect(judgePlan(plans.evidence)).toEqual({ days: 2, fits: true, harms: [] })
    expect(describePlan(plans.grade)).toContain('公開した後に困る報告は1件です（報告1）')
    // 深刻度の高い順に、5日に入るものだけを選んでいる。
    const order = ['高', '中', '低'].flatMap((g) => reports.filter((r) => r.grade === g))
    let left = workdays
    const chosen = order.filter((r) => r.days <= left && (left -= r.days) >= 0).map((r) => r.id)
    expect(chosen.sort()).toEqual(reports.filter((r) => plans.grade[r.id] === 'before').map((r) => r.id).sort())
    expect(actionsOf('photo').map((a) => a.value)).toEqual(['before', 'remove', 'after', 'never'])
    for (const words of ['見積もると9.5日', '作業は4.5日で終わります', '公開前の作業は2日になりました。残りの3日']) expect(text).toContain(words)
  })

  it('ログインした後に開くページは、確認の方法とURLで変わる', () => {
    const seen = guards.map(({ value: guard }) => targets.map(({ value: target }) => pickRedirect(guard, target).heading))
    expect(seen).toEqual([
      ['予約の詳細', '市民講座の案内サイト', '偽のログイン画面', '偽のログイン画面'],
      ['予約の詳細', 'イベントの一覧', 'イベントの一覧', '偽のログイン画面'],
      ['予約の詳細', '市民講座の案内サイト', 'イベントの一覧', 'イベントの一覧'],
    ])
    expect(targets.every(({ value }) => pickRedirect('url_from', value).kept)).toBe(true)
  })

  it('写真の取得は、確認する場所を増やすたびに、読まれる内容が減る', () => {
    const leaked = fetchers.map(({ value: fetcher }) => photos.filter(({ value: photo }) => pickFetch(fetcher, photo).leaked).map((p) => p.value))
    expect(leaked).toEqual([['metadata', 'name', 'moved'], ['name', 'moved'], ['moved'], []])
    // 公開サイトの写真は、どの書き方でも取得できる。
    expect(fetchers.map(({ value }) => pickFetch(value, 'public').received)).toEqual(Array(4).fill('（JPEGの画像）'))
    expect(pickFetch('every', 'moved').hits.map((h) => h.name)).toEqual(['攻撃者のサイト'])
    expect(pickFetch('every', 'metadata').hits).toEqual([])
    // 認証情報はダミーの値だけを記録している。
    expect(pickFetch('none', 'metadata').received.match(/（ダミー）/g)).toHaveLength(3)
  })

  it('CSPの設定ごとに、動くJavaScriptと届く報告が変わる', () => {
    const seen = policies.map(({ value }) => {
      const { names, attacked, violations } = pickPolicy(value)
      return [names.length, attacked, violations.map(([source]) => source)]
    })
    const own = ['import "application"', 'importmap']
    expect(seen).toEqual([
      [2, true, []],
      [2, true, [...own, '名前に書かれたonerror']],
      [0, false, own],
      [2, false, ['名前に書かれたonerror']],
    ])
    expect(pickPolicy('nonce').header!.value).toContain("script-src 'self' 'nonce-（毎回変わる値）'")
    expect(pickPolicy('report').header!.name).toBe('content-security-policy-report-only')
    expect(headerRows.map((r) => r[1])).toEqual(['SAMEORIGIN', 'nosniff', 'strict-origin-when-cross-origin', 'max-age=63072000; includeSubDomains'])
    expect(63072000 / 86400 / 365).toBe(2)
  })

  it('枠の中の表示は、ヘッダーとCookieの両方で決まる', () => {
    expect(frameRows.map((r) => r.slice(1))).toEqual([
      ['表示しない', '表示しない'],
      ['「夜の天体観測会」', '表示しない'],
      ['「夜の天体観測会」', '「ログイン」'],
      ['「夜の天体観測会」', '「予約を取り消しますか」'],
    ])
  })

  it('Brakemanの警告、終了ステータス、例外の理由', () => {
    const seen = scans.map(({ value }) => {
      const { status, rows } = pickScan(value)
      return [status, rows.map((r) => [r[1], r[3], r[4]])]
    })
    const login = ['redirect_to((params[:return_to] or events_path), :allow_other_host => true, :status => :see_other)', 'Weak', '本物（報告3）']
    const event = ['Event.find(params[:id])', 'Weak', '誤検知']
    expect(seen).toEqual([
      [3, [login]],
      [3, [login, event, ['RosterImport.find(params[:id])', 'Weak', '本物（報告5）']]],
      [3, [event]],
      [0, []],
    ])
    expect(records.scan_no_note.status).toBe(8)
    expect(records.scan_no_note.output).toContain('Notes required for all ignored warnings')
    const [entry] = JSON.parse(readFileSync(`${site}/config/brakeman.ignore`, 'utf8')).ignored_warnings
    expect(entry).toMatchObject({ code: 'Event.find(params[:id])', note: expect.stringContaining('公開') })
    expect(warningsOf(records.scan_before.output)[0].Confidence).toBe('Weak')
  })

  it('消したAPIキーが、Gitの履歴に残っている', () => {
    const { now, log, first, show } = records.history
    expect(now).toBe('')
    expect(log.split('\n').map((l) => l.slice(8))).toEqual(['APIキーを環境変数から読み込む', '地図サービスの呼び出しを追加'])
    expect(log).toContain(first)
    expect(show).toContain('+  API_KEY = "dummy-map-key"')
  })

  it('アクセス権の表のテストは、権限の確認の漏れと、表にないページで失敗する', () => {
    const failed = runs.map(({ value }) => {
      const { status, examples } = pickRun(value)
      return [status, examples.length, examples.filter((e) => !e.passed).map((e) => e.name)]
    })
    expect(failed).toEqual([
      [1, 9, ['/host/events/:event_id/roster_imports/:id']],
      [0, 9, []],
      [1, 9, ['表に書いていないページがない']],
    ])
    expect(pickRun('before').failure).toContain('expected: [302, 404, 200, 404]')
    expect(pickRun('before').failure).toContain('got: [302, 200, 200, 200]')
    expect(pickRun('unlisted').failure).toContain('/host/events/:event_id/photo_list')
    expect(text).toContain('別の主催者だけでなく、参加者にも200を返していました')
  })

  it('記録に、パスワード、トークン、マシンのパス、実行した日時を残さない', () => {
    const all = JSON.stringify(records)
    expect(all).not.toMatch(/\/tmp\/|\/home\/|Scan Date|Bearer |nonce-[A-Za-z0-9+/]{8}/)
    expect(records.reports_before.headers['set-cookie']).toBe('path=/; secure; httponly; samesite=lax')
    // 送信先は、記録の中で起動したサーバーの名前だけ
    const urls = [...all.matchAll(/https?:\/\/([a-z0-9.-]+)/g)].map((m) => m[1])
    expect(urls.filter((h) => !/(^|\.)example\.(com|org|net)$|^169\.254\.169\.254$/.test(h))).toEqual([])
  })
})
