import { describe, expect, it } from 'vitest'
import data from '../examples/personal_data/records.json'
import { again, error, failure, fileOf, historyOf, logged, placesOf, restored, sameWord, summaryOf } from '../src/labs/members/requests'

const left = (way: Parameters<typeof placesOf>[0]) => placesOf(way).flatMap((row, i) => (row.left ? i : []))

describe('第17章 名前が残る場所と、開示と削除の依頼の記録', () => {
  it('予約番号12の行を消しても5か所に残り、会員の行も消すと変更履歴までなくなる', () => {
    expect(error!.class).toBe('ActiveRecord::InvalidForeignKey')
    expect(left('before')).toEqual([0, 1, 2, 3, 4, 5])
    expect(left('row')).toEqual([0, 1, 3, 4, 5])
    expect(left('account')).toEqual([3, 4, 5])
    expect(['row', 'account', 'list'].map((way) => historyOf(way as 'row'))).toEqual([2, 0, 4])
    expect(summaryOf('places', 'row', 'raw')).toBe('5か所に残っています。変更履歴は4件のうち2件を読めます。')
  })
  it('決めたとおりに処理すると名前だけがなくなり、復元した後も、もう一度処理すれば同じになる', () => {
    expect(left('list')).toEqual([3, 4, 5])
    expect(placesOf('list').slice(0, 3).map((row) => row.value)).toEqual(['deleted-107@example.invalid', '削除済み', '削除済み'])
    expect(restored).toEqual(data.before.columns)
    expect(restored).toHaveLength(4)
    expect(again).toEqual(data.ways.list.columns)
    expect(sameWord!.class).toBe('ActiveRecord::RecordNotUnique')
  })
  it('パラメータの行では名前が隠れ、アプリが出力した行には残る', () => {
    expect(data.parameters).toContain('"name" => "[FILTERED]", "note" => "[FILTERED]"')
    expect(data.ways.row.log).toEqual([8, 12].map((id) => `予約を受け付けました 予約番号=${id} 名前=佐々木 遥`))
  })
  it('見つかった行には林さんの予約と主催者の会員IDがあり、項目を選ぶと、確認が必要なのは予約番号8のメモだけになる', () => {
    expect(fileOf('raw').filter((row) => !row.fit).map((row) => row.item)).toEqual(['会員', '予約番号8', '予約番号9', '変更履歴'])
    expect(fileOf('raw').at(-1)).toMatchObject({ value: 'actor_id 107、103', check: '103は主催者の会員ID' })
    expect(fileOf('chosen').filter((row) => !row.fit).map((row) => row.item)).toEqual(['予約番号8'])
    expect(JSON.stringify(data.files.chosen)).not.toMatch(/password|\$2a|103|佐々木さんと同じ班/)
  })
  it('開発環境へコピーする前に名前とメールアドレスだけを変えると林さんのメモに残り、メモも消すと1か所もなくなる', () => {
    expect(data.copy.names).toEqual(['reservations 9 note'])
    expect(data.copy.stopped).toBe('events では実行できません')
    expect(data.copy.untouched).toEqual(data.before.columns)
    expect(data.copy.all).toEqual([])
    expect(data.copy.accounts.every(([id, email]) => email === `member-${id}@example.invalid`)).toBe(true)
    expect(data.copy).toMatchObject({ logins: 0, login_ok: true })
  })
  it('ログのテストは名前を書いた行を見つけて失敗し、予約番号だけを書くように直すと成功する', () => {
    expect(logged).toBe('予約を受け付けました 予約番号=13 名前=佐々木 遥')
    expect(data.log_test.written.summary).toBe('1 example, 1 failure')
    expect(data.log_test.fixed).toEqual({ logged: [], summary: '1 example, 0 failures' })
  })
  it('一覧にないカラムを追加すると、テストがそのカラムの名前を表示して失敗する', () => {
    expect(failure.at(-1)).toMatch(/to include "reservations\.phone"$/)
  })
})
