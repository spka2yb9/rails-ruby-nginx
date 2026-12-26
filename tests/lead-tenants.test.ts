import { describe, expect, it } from 'vitest'
import { migrationData, patternRows, rehearse } from '../src/labs/lead/migration'
import { cacheRows, cardsOf, oldUrlData, openOld, pages, type Way } from '../src/labs/lead/oldUrls'
import {
  clubs,
  grepRows,
  guards,
  lookups,
  moveEvents,
  openRoster,
  routes,
  runRoute,
  scopeRows,
  staff,
  tenantsData,
  tryGuard,
} from '../src/labs/lead/tenants'

describe('第92章の団体ごとのデータ', () => {
  it('所属する団体から検索したときだけ、同じ団体の担当者は開け、別の団体の担当者は開けない', () => {
    const status = (how: (typeof lookups)[number]['value']) => staff.map((s) => openRoster(s.value, how).status)
    expect(status('organizer')).toEqual([200, 404, 404])
    expect(status('role')).toEqual([200, 200, 200])
    expect(status('organization')).toEqual([200, 200, 404])
    expect(openRoster('photo', 'role').booked).toEqual([1, 2])
    // URLの団体のIDを書き換えた場合は、所属を調べる最初の検索で404になる。
    const other = openRoster('photo', 'other')
    expect([other.path, other.status, other.sql.length]).toEqual(['/organizations/1/events/7/roster', 404, 1])
  })

  it('4つの経路は修正前だけ、星空クラブのデータを含む', () => {
    expect(routes.map((r) => runRoute(r.value, false).crossed)).toEqual([5, 2, 2, 2])
    for (const r of routes) {
      const { lines, crossed, examples } = runRoute(r.value, true)
      expect([lines.length, crossed]).toEqual([1, 0])
      expect(lines[0].cells.at(-1)).toBe(clubs[1])
      expect(examples.length).toBe(r.tests.length)
    }
    // キャッシュから返したときは、SQLを発行していない。
    expect(runRoute('summary', false).sql).toEqual([])
  })

  it('テストとgrepの件数が、本文と一致する', () => {
    const { before, after } = tenantsData.specs
    expect([before.length, before.filter((e) => !e.passed).length]).toEqual([6, 5])
    expect(after.every((e) => e.passed)).toBe(true)
    expect(grepRows).toHaveLength(5)
    expect(tenantsData.grep.after.map((l) => l.includes('Rails.cache'))).toEqual([true])
    expect([tenantsData.lint.before.passed, tenantsData.lint.after.passed]).toEqual([false, true])
    expect(tenantsData.lint.before.message!.match(/\.rb:\d+/g)).toHaveLength(4)
  })

  it('防げない間違いは、方法ごとに違う', () => {
    const open = Object.fromEntries(guards.map((g) => [g.value, tryGuard(g.value).open]))
    expect(open).toEqual({
      where: ['団体の条件を書き忘れる', '別の団体のイベントに予約を登録する'],
      association: ['団体の条件を書き忘れる', '別の団体のイベントに予約を登録する'],
      default_scope: ['ジョブに団体を渡し忘れる', '別の団体のイベントに予約を登録する'],
      foreign_key: ['別の団体のイベントIDを指定する', '団体の条件を書き忘れる', 'ジョブに団体を渡し忘れる'],
    })
    expect(guards.map((g) => tryGuard(g.value).distinct)).toEqual([false, true, true, false])
    expect(scopeRows.map((r) => r[1].slice(0, 2))).toEqual(['3件', '0件', '例外'])
    expect(tenantsData.guards.default_scope.unscoped.result).toBe('夜の天体観測会')
    expect(tenantsData.keys.refused).toContain('Missing unique key for constraint')
    expect(tenantsData.keys.own.result).toBe('保存した')
  })

  it('割り当て方によって、間違った団体と決まらないイベントの数が変わる', () => {
    const [first, single, asked] = (['first', 'single', 'asked'] as const).map(moveEvents)
    expect([first.wrong.map((r) => r.title), first.undecided.length]).toEqual([['星空の撮り方講座'], 2])
    expect([single.wrong.length, single.undecided.length]).toEqual([0, 3])
    expect([asked.wrong.length, asked.undecided.length, asked.error]).toEqual([0, 0, null])
    expect(single.error).toContain('Invalid use of NULL value')
    const who = (plan: typeof first, title: string) => plan.rows.find((r) => r.title === title)!
    expect(who(first, '星空の撮り方講座').after).toContain('受付担当')
    expect(who(asked, '春の観望会').before).toBe('退会した主催者')
    expect(who(asked, '春の観望会').after).not.toContain('退会した主催者')
  })
})

describe('第92章の前のシステムからの移行', () => {
  const [first, second, twice] = (['first', 'second', 'twice'] as const).map(rehearse)
  const lines = (list: typeof first.reasons, kind: string, reason: RegExp) =>
    list.filter((r) => r.kind === kind && reason.test(r.reason)).reduce((n, r) => n + r.lines, 0)
  const gap = (run: typeof first, name: string) => run.rows.find((r) => r.name.startsWith(name))!.gap

  it('1回目は4か所の数が合わず、原因は3つの項目の読み取り方だった', () => {
    const { csv } = migrationData
    expect([csv.events, csv.members, csv.bookings]).toEqual([78, 412, 1248])
    expect(csv.events + csv.members + csv.bookings).toBe(1738)
    expect(first.gaps).toHaveLength(4)
    expect(gap(first, '入金額')).toBe(-390182)
    expect(first.rows[1].cells.slice(0, 2)).toEqual(['6回', '10回'])
    expect(first.wrong.map((w) => [w.item, w.before, w.after])).toEqual([
      ['開催日', '令和6年4月20日', '2027-08-20'],
      ['開催日', '未定', '2027-08-03'],
      ['入金額', '1,000円', '1円'],
      ['状態', '保留', 'confirmed'],
    ])
    expect(first.wrong.at(-1)).toMatchObject({ no: 'R1174', lines: 2 })
  })

  it('2回目は理由の分からない差がなく、移さなかった行の数が本文と一致する', () => {
    expect([second.gaps, second.wrong]).toEqual([[], []])
    const { reasons } = second
    expect(lines(reasons, '予約', /./)).toBe(62)
    expect([lines(reasons, '会員', /メールアドレスがない/), lines(reasons, '予約', /メールアドレスがない/)]).toEqual([18, 45])
    expect([lines(reasons, '会員', /名前が違う/), lines(reasons, '予約', /名前が違う/)]).toEqual([3, 8])
    expect([lines(reasons, '予約', /CSVにない/), lines(reasons, '予約', /保留/), lines(reasons, '予約', /観察会にある/)]).toEqual([5, 2, 2])
    expect(lines(reasons, '観察会', /開催日/)).toBe(1)
    // 本文の「数分で終わる」と、テスト環境の設定では短く終わること。時間は取り直すと変わる。
    expect(second.seconds).toBeLessThan(180)
    expect(first.seconds * 3).toBeLessThan(second.seconds)
    expect(Object.fromEntries(patternRows).入金額).toBe('9（762行）、9,9円（318行）、9円（168行）')
  })

  it('同じ人をまとめ、前からの会員とほかの団体のデータを変えない', () => {
    const { people, undo } = migrationData
    expect(second.rows[2].cells[1]).toBe('391人')
    expect([people.accounts, people.known, people.candidates]).toEqual([381, 2, 4])
    expect([people.mails, people.notes.past]).toEqual([0, 0])
    expect(undo.again).toEqual(undo.imported)
    expect([undo.others_kept, undo.undone.legacy_rows, undo.undone.accounts]).toEqual([true, 0, 10])
  })

  it('前もって移すと、増えた行は追加されるが、変わった行は反映されない', () => {
    expect(twice.gaps.map((r) => r.name)).toEqual(['予約（取消と保留を除く）', '予約（取消）', '入金額の合計'])
    expect(gap(twice, '予約（取消）')).toBe(-3)
    const all = (run: 'second' | 'twice') => {
      const { active, cancelled, held } = migrationData.runs[run].numbers
      return active.old + cancelled.old + held.old
    }
    expect(all('twice') - all('second')).toBe(14)
  })
})

describe('第92章の前のURLと検索結果', () => {
  const urls = (way: Way) => pages.map((p) => openOld(way, p.value))

  it('観察会ごとに転送したときだけ、同じ観察会のページを開き、移していない観察会は404になる', () => {
    expect(urls('notice').map((r) => r.hops.map((h) => h.status))).toEqual([[200], [200], [200], [200]])
    expect(new Set(urls('top').map((r) => r.hops.at(-1)!.url))).toEqual(new Set(['events.example.com/']))
    expect(urls('page').map((r) => r.hops.map((h) => h.status))).toEqual([[301, 200], [301, 200], [404], [301, 200]])
    expect(urls('page').map((r) => r.open)).toEqual([true, false, false, false])
    expect(openOld('page', 'coming').title).toBe('秋の虫の観察会（9月25日）｜里山クラブ')
  })

  it('78件のうち77件が1回の転送で開き、保存された301だけが直す前の転送先を開く', () => {
    const { check, again, ways: got } = oldUrlData
    expect([check.lines.length, check.lines.filter((l) => l.startsWith('1 200')).length]).toEqual([78, 77])
    expect(check.lines.filter((l) => l.startsWith('0 404')).map((l) => l.split(' ')[2])).toEqual(['E72'])
    expect(cacheRows.map((r) => r.slice(1))).toEqual([
      ['なし', '届かなかった', '直す前の転送先'],
      ['no-cache', '届いた', '直した後の転送先'],
      ['なし', '届いた', '直した後の転送先'],
    ])
    expect(got.page.coming[0].cache).toBe('no-cache')
    expect([again.top.status, again.checked.status, again.temporary.status]).toEqual([301, 301, 302])
  })

  it('変更後は、イベントごとに題と説明が違う', () => {
    const { titles, untitled } = oldUrlData
    expect(new Set(untitled.map((p) => p.title)).size).toBe(1)
    expect(new Set(titles.map((p) => p.title)).size).toBe(titles.length)
    expect(titles.every((p) => p.head.length === 4)).toBe(true)
    expect(cardsOf('titles')[0]).toEqual({
      url: 'events.example.com/events/84',
      title: '秋の虫の観察会（9月25日）｜里山クラブ',
      description: '9月25日に里山クラブが開くイベントです。',
      canonical: 'https://events.example.com/events/84',
      ogTitle: '秋の虫の観察会',
      image: 'https://events.example.com/images/ogp.png',
    })
    expect(cardsOf('untitled').map((c) => [c.title, c.description])).toEqual([['イベントの予約', undefined], ['イベントの予約', undefined]])
  })
})
