import initSqlJs from 'sql.js'
import { expect, it } from 'vitest'
import records from '../examples/event_search/records.json'
import { runSteps } from '../src/labs/sqlSteps'
import * as s from '../src/labs/models/search'

it('入力の渡し方によって、イベントが抜けたり、余分に表示されたりする', () => {
  const said = (writing: s.Writing, input: s.Input) => s.describeCondition(writing, input)[0]
  for (const input of s.inputs) expect(said('raw', input.value)).toContain('1件も表示されません')
  expect(said('present', 'kind')).toBe('期待どおりの6件が表示されます。')
  expect(said('present', 'to')).toContain('「星図を読む会」が表示されません')
  expect(said('next_day', 'to')).toContain('「夜明け前の木星を見る会」も')
  expect(said('zoned', 'to')).toBe('期待どおりの3件が表示されます。')
  expect(said('zoned', 'percent')).toContain('「90分で学ぶ秋の星座」も')
  for (const input of s.inputs) expect(s.describeCondition('escaped', input.value)[1]).toBe('good')
})

it('検索条件のSQLを、条件とかっこの深さで改行する', () => {
  expect(s.pickCondition('raw', 'to').sql.split('\n')).toEqual([
    'WHERE events.organizer_id = 4',
    "  AND (title LIKE '%%')",
    "  AND events.kind = ''",
    "  AND events.starts_at BETWEEN '2027-08-01 09:00' AND '2027-08-22 09:00'",
  ])
  // or の右を Event から始めると、主催者の条件と OR が同じかっこに入る
  const depth = (joining: s.Joining) => /\n( *)OR/.exec(s.pickGuided(joining, '三浦').sql)![1].length
  const owner = (joining: s.Joining) => s.pickGuided(joining, '三浦').sql.startsWith('WHERE (events.organizer_id = 4')
  expect([depth('everyone'), owner('everyone')]).toEqual([4, true])
  expect([depth('own'), owner('own')]).toEqual([4, false])
})

it('並び順に渡した入力は、受け付けられたり例外になったりする。決めた値から選べば同じ順になる', () => {
  expect(s.sortRows().map((r) => r[1])).toEqual([
    'その順に並べる', 'その順に並べる', 'StatementInvalid が発生', '例外は発生せず、画面の表示が0.7秒以上遅くなる', 'UnknownAttributeReference が発生',
  ])
  const { late, ...others } = records.sorts.listed
  const soon = records.events.filter((e) => !e.other).map((e) => e.id)
  expect(late.shown).toEqual([...soon].reverse())
  for (const run of Object.values(others)) expect(run).toEqual({ shown: soon, waited: false })
})

it('解説員の名前で探すと、重複、例外、別の主催者のイベントが出る書き方がある', () => {
  const said = (joining: s.Joining, word: s.Word) => s.describeGuided(joining, word)[0]
  expect(said('joined', '天体')).toBe('「夜の天体観測会」が3回表示され、「昨年の天体観測会」は表示されません。')
  expect(said('incompatible', '天体')).toContain('ArgumentError')
  expect(said('everyone', '三浦')).toContain('別の主催者が担当する「写真教室」')
  for (const word of s.words) expect(s.describeGuided('own', word.value)[1]).toBe('good')
})

it('NOT IN は NULL があると0件になり、missing はキャンセル済みの行も数える', () => {
  const marks = (target: s.Target, rest: s.Rest) =>
    s.pickMissing(target, rest).rows.map((r) => r.marks.map((m) => m.text || '-').join(' '))
  expect(marks('guides', 'left')).toEqual(['- - -', '- - -', '表示されない 表示 表示', '表示されない 表示 表示'])
  expect(marks('guides', 'none')).toEqual(['- - -', '- - -', '- - -', '表示 表示 表示'])
  expect(marks('events', 'left')).toEqual(['- - -', '表示されない 表示 表示', '表示 表示 表示'])
  expect(s.describeMissing('guides', 'left')[0]).toBe('NOT IN だけ、三浦さんと藤田さんが見つかりません。')
  expect(s.describeMissing('events', 'left')[0]).toBe('missing(:reservations) だけ、「星図を読む会」が見つかりません。')
  for (const target of s.targets) expect(s.describeMissing(target.value, 'none')[1]).toBe('good')
  expect(records.missing.plucked.found).toEqual(['三浦', '藤田'])
})

it('残席の調べ方によって、受け取る行数と、続けて使えるメソッドが変わる', () => {
  expect(s.pickVacancy('ruby', 'count')).toMatchObject({ value: 45, sql: [[expect.any(String), '60行'], [expect.stringContaining('103, …)'), '90行']] })
  expect(s.pickVacancy('ruby', 'limit(20)').error!.class).toBe('NoMethodError')
  expect(s.pickVacancy('having', 'count').sql[0][1]).toBe('エラー')
  expect(s.pickVacancy('having', 'limit(20)').value).toBe(20)
  expect(s.pickVacancy('subquery', 'count')).toMatchObject({ value: 45, sql: [[expect.any(String), '1行']] })
  expect(s.mutationRows().map((r) => r.slice(1).join(' '))).toEqual(['0件が失敗 0件が失敗', ...Array(3).fill('0件が失敗 1件が失敗')])
})

it('ブラウザのSQLiteで集計した結果が、RailsとMySQLの記録と一致する', async () => {
  const SQL = await initSqlJs()
  const run = (sql: string) => runSteps(SQL, s.reportSetup, [sql])[0]
  for (const { value, sql } of s.reportQueries) {
    const { error, tables } = run(sql)
    expect(error, value).toBeUndefined()
    expect(s.sameAsRails(sql, tables[0]), value).toBe(true)
  }
  // 本文で書き換えるように案内しているSQL
  const [daily, , , latest] = s.reportQueries.map((q) => q.sql)
  const utc = daily.replace("date(created_at, '+9 hours')", 'date(created_at)')
  expect(run(utc).tables[0].values.map((r) => r[1])).toEqual(['3', '2', '3'])
  expect(records.reports.utc.map((r) => r[1])).toEqual([3, 2, 3])
  expect(s.sameAsRails(utc, run(utc).tables[0])).toBeUndefined()
  expect(run(latest.replace('position = 1', 'position <= 2')).tables[0].values).toHaveLength(6)
})
