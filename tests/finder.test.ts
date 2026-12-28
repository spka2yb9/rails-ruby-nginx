import { describe, expect, it } from 'vitest'
import codes from '../src/search-code.json'
import bodies from '../src/search.json'
import { collect, excerpt, find } from '../src/finder'

const sections = collect(bodies, codes)
const paths = (text: string) => find(text, sections).hits.map((s) => s.lesson.id + '/' + s.j)

describe('検索', () => {
  it('エラーメッセージをそのまま貼り付けても、説明する節が上から3件に入る', () => {
    for (const [text, path] of [
      ["NoMethodError (undefined method 'title' for nil)", '7/2'],
      ["undefined local variable or method 'title' for an instance of #<Class:0x00007f1c>", '4/0'],
      ["ActiveRecord::RecordNotUnique (Mysql2::Error: Duplicate entry '7-12' for key 'reservations.index_reservations_on_event_id')", '38/2'],
      ["ActiveRecord::NotNullViolation: Mysql2::Error: Column 'name' cannot be null", '6/1'],
      ['Mysql2::Error::TimeoutError: Lock wait timeout exceeded; try restarting transaction', '42/3'],
      ['Mysql2::Error::ConnectionError: Lost connection to MySQL server during query', '66/4'],
      ["Mysql2::Error::ConnectionError (Can't connect to MySQL server on '10.0.2.10:3306' (110))", '66/4'],
      ['2027/07/06 10:00:12 [error] 912#912: *3 no live upstreams while connecting to upstream, client: 10.0.1.5', '62/1'],
      ['git@github.com: Permission denied (publickey). fatal: Could not read from remote repository.', '25/1'],
      ['SSHKit::Runner::ExecuteError: Exception while executing as deploy@10.0.1.11: bin/rails exit status: 1', '72/0'],
      ["error: failed to push some refs to 'origin'", '19/3'],
    ])
      expect(paths(text).slice(0, 3), text).toContain(path)
  })

  it('すべての語を含む節があれば、題に語がある節から並べ、近いものは混ぜない', () => {
    const { hits, near } = find('デッドロック', sections)
    expect(near).toBe(false)
    expect(hits[0].lesson.id).toBe('42')
    expect(hits.every(({ all }) => all.includes('デッドロック'))).toBe(true)
  })

  it('題と違う言い方でも、症状と依頼が見つかる', () => {
    for (const [text, title] of [
      ['画面が真っ白になる', '500エラーが出る、申し込みだけ失敗する'],
      ['予約したのにメールが届きません', '予約はあるのにメールが届かない'],
      ['ユーザーごとに見える項目を変えたい', '役割によって、見える項目や操作を変えてほしい'],
      ['ローカルでは通るのにCIで落ちる', 'テストが時々失敗する'],
      ['Mysql2::Error::ConnectionError: Lost connection to MySQL server during query', 'MySQLに接続できない、接続が途中で切れる'],
    ])
      expect(find(text, sections).asked[0]?.title, text).toBe(title)
  })

  it('抜き書きは、文の初めが近ければそこから、遠ければ単語の初めから始める', () => {
    const from = (body: string) => excerpt({ ...sections[0], body }, ['接続'])
    expect(from('Nginxの設定です。先週、使っていない接続を早く閉じるようにした。')).toBe('先週、使っていない接続を早く閉じるようにした。…')
    expect(from('NginxとPumaとMySQLの設定を順に見てから、keepalive_timeout を短くして接続を早く閉じるようにした。')).toBe(
      '…keepalive_timeout を短くして接続を早く閉じるようにした。…',
    )
  })

  it('近いものを表示するときは、別の語の一部に一致する短い英単語に印を付けない', () => {
    const { near, words } = find("Can't connect to MySQL server on '10.0.9.99:3306' (111)", sections)
    expect(near).toBe(true)
    expect(words).toContain('connect')
    expect(words).not.toContain('to')
  })

  it('知らない語だけなら何も返さず、空なら症状と依頼をすべて返す', () => {
    expect(find('qwxzv', sections)).toMatchObject({ asked: [], hits: [] })
    expect(find('  ', sections).asked.length).toBeGreaterThan(90)
  })
})
