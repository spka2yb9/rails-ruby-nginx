import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { clubData, exchange, guards, guardResults, lookup, requestTables, victims, type Guard } from '../src/labs/members/clubSite'

const names = (guard: Guard, test: (v: ReturnType<typeof victims>[number]) => boolean) =>
  victims(guard)
    .filter(test)
    .map(({ name }) => name)

it('第13章 攻撃と対策の組み合わせの記録が、本文と実習のまとめと合っている', () => {
  const table = Object.fromEntries(
    guards.map(({ value }) => [
      value,
      {
        guess: names(value, ({ guess }) => guess.result === 'in'),
        list: names(value, ({ list }) => list?.result === 'in'),
        refused: names(value, ({ refused }) => refused),
        shutOut: names(value, ({ owner }) => owner === 'locked'),
        mailed: names(value, ({ guess, list }) => [guess.result, list?.result].includes('mailed')),
      },
    ]),
  )
  const none: string[] = []
  expect(table).toEqual({
    now: { guess: ['伊藤', '佐藤'], list: ['青木', '伊藤', '小林'], refused: none, shutOut: none, mailed: none },
    lock: { guess: none, list: ['青木', '伊藤', '小林'], refused: none, shutOut: ['青木', '伊藤', '小林', '佐藤', '田中'], mailed: none },
    length: { guess: none, list: ['青木', '小林'], refused: ['伊藤', '佐藤'], shutOut: none, mailed: none },
    leaked: { guess: none, list: ['小林'], refused: ['青木', '伊藤', '佐藤'], shutOut: none, mailed: none },
    login: { guess: none, list: ['小林'], refused: none, shutOut: none, mailed: ['青木', '伊藤', '佐藤'] },
  })
  expect(clubData.attacks.lock.lock).toEqual({ maximum: 5, hours: 1 })
  expect(Object.keys(guardResults)).toEqual(expect.arrayContaining(guards.map(({ value }) => value)))
})

it('第13章 送ったのはSHA-1の先頭5文字だけで、照合できないときも登録と通知が本文のとおりになる', () => {
  const { digest, path, near, host } = clubData.attacks.leaked.lookups.ilovephotography
  expect([host, path]).toEqual(['api.pwnedpasswords.com', '/range/' + digest.slice(0, 5)])
  expect(digest).toMatch(/^[0-9A-F]{40}$/)
  expect(near[1]).toBe(digest.slice(5) + ':' + lookup.count)
  expect(lookup).toEqual({ lines: 1948, count: 1473 })
  expect(exchange.split('\n').length).toBe(10)
  expect(clubData.attacks.leaked.lookups['asagiri-kogen-0815'].count).toBe(0)
  expect(clubData.attacks.leaked.silent).toEqual({ status: 303, seconds: 1, saved: true })
  expect(clubData.attacks.login.notice).toMatchObject({ path: '/users/sign_in', flash: { alert: '届いたメールから、パスワードを変更してください' } })
  // 40文字のパスワードのうち、画面に出すコードと実行したコードは同じファイルを使う。
  expect(readFileSync('examples/club_site/club/sessions_controller.rb', 'utf8')).toContain('flash.clear')
})

it('第13章 設定を変える前と後の記録が、本文と合っている', () => {
  expect(requestTables.timeout.rows.map((row) => row.slice(1))).toEqual([
    ['予約の一覧', '予約の一覧'],
    ['予約の一覧', 'ログイン画面'],
    ['予約の一覧', '予約の一覧'],
  ])
  expect(requestTables.landing.rows.map((row) => row.slice(1))).toEqual([
    ['/', '/reservations', '/reservations'],
    ['/reservations/1', '/reservations', '/reservations/1'],
  ])
  expect(requestTables.name.rows.map((row) => row.slice(1))).toEqual([
    ['NULL', '森 光'],
    ['Unpermitted parameter: :name', '警告なし'],
  ])
})
