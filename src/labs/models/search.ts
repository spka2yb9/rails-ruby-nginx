import records from '../../../examples/event_search/records.json'
import daily from '../../../examples/event_search/reports/daily.sql?raw'
import running from '../../../examples/event_search/reports/running.sql?raw'
import numbered from '../../../examples/event_search/reports/numbered.sql?raw'
import latest from '../../../examples/event_search/reports/latest.sql?raw'
import type { Table } from '../sqlSteps'

type Said = [text: string, tone: 'good' | 'bad']
interface Failure {
  class: string
  message: string
}
interface Found {
  shown: number[]
  sql: string
  error?: Failure
}
export const searchData = records as unknown as {
  events: { id: number; title: string; starts_at: string; other: boolean }[]
  assigned: Record<string, string[]>
  conditions: { wanted: Record<Input, number[]>; runs: Record<Writing, Record<Input, Found>> }
  sorts: Record<'raw' | 'listed', Record<string, { shown?: number[]; waited?: boolean; error?: Failure }>>
  guided: { wanted: Record<Word, number[]>; runs: Record<Joining, Record<Word, Found>> }
  missing: {
    guides: Record<string, { items: [string, string | null][]; ways: Record<string, { found: string[]; sql: string }> }>
    events: Record<string, { reservations: [number, string, string][]; ways: Record<string, { found: number[]; sql: string }> }>
  }
  nulls: Record<string, number | null>
  vacancies: { vacant: number; runs: Record<Vacancy, Record<Use, { value?: number; error?: Failure; sql: { sql: string; rows: number }[] }>> }
  mutations: { runs: Record<string, Record<string, { name: string; passed: boolean }[]>> }
  reports: { reservations: [number, number, string, string][] } & Record<Report | 'utc' | 'filled' | 'loose', (string | number)[][]> & { grouped: Failure }
  preload: { reservations: number; sql: { rows: number }[]; latest: { rows: number } }
}
const { events, assigned, conditions, guided, missing, vacancies, reports } = searchData
const eventOf = (id: number) => events.find((e) => e.id === id)!
const names = (ids: number[]) => ids.map((id) => eventOf(id).title).join('、')

/** 1つの行が、検索で正しく扱われたか。good がなければ、表示されないのが正しい。 */
export interface Mark {
  text: string
  good?: boolean
}
const mark = (times: number, wanted: boolean): Mark =>
  times ? { text: wanted ? '表示' : '余分に表示', good: wanted } : wanted ? { text: '表示されない', good: false } : { text: '' }

/** FROM までと並び順を省き、条件ごとに改行する。かっこの中は深さに合わせて下げる。 */
export const whereOf = (sql: string) =>
  sql
    .replace(/^SELECT .*? FROM \w+ /, '')
    .replace(/ ORDER BY \S+ ASC$/, '')
    .replace(/ (?=(?:AND [(e]|OR |FROM |INNER JOIN|WHERE ))/g, (_, at, all) => {
      const before = all.slice(0, at)
      return '\n' + '  '.repeat(1 + before.split('(').length - before.split(')').length)
    })

/* 任意の条件 */
export const writings = [
  { value: 'raw', label: '入力をそのまま渡す' },
  { value: 'present', label: '入力された条件だけ' },
  { value: 'next_day', label: '終わりを翌日に' },
  { value: 'zoned', label: '日本時間に直す' },
  { value: 'escaped', label: '記号をエスケープ' },
] as const
export const inputs = [
  { value: 'kind', label: '名前に「星」' },
  { value: 'to', label: '8月1日〜22日' },
  { value: 'percent', label: '名前に「90%」' },
] as const
export type Writing = (typeof writings)[number]['value']
export type Input = (typeof inputs)[number]['value']
export function pickCondition(writing: Writing, input: Input) {
  const { shown, sql } = conditions.runs[writing][input]
  const wanted = conditions.wanted[input]
  return {
    sql: whereOf(sql),
    rows: events
      .filter((e) => !e.other)
      .map((e) => ({
        cells: [e.title, e.starts_at.replace(/^2027-/, '').replace(/(^|-)0/g, '$1').replace(/-/g, '/')],
        marks: [mark(shown.filter((id) => id === e.id).length, wanted.includes(e.id))],
      })),
  }
}
export function describeCondition(writing: Writing, input: Input): Said {
  const { shown } = conditions.runs[writing][input]
  const wanted = conditions.wanted[input]
  if (!shown.length) return ['1件も表示されません。空の入力も検索条件になっています。', 'bad']
  const missed = wanted.filter((id) => !shown.includes(id))
  const extra = shown.filter((id) => !wanted.includes(id))
  if (missed.length) return [`「${names(missed)}」が表示されません。`, 'bad']
  if (extra.length) return [`条件に合わない「${names(extra)}」も表示されます。`, 'bad']
  return [`期待どおりの${shown.length}件が表示されます。`, 'good']
}

/** 並び順の入力ごとの結果 */
export const sortRows = () =>
  Object.entries(searchData.sorts.raw).map(([input, { error, waited }]) => [
    input,
    error ? `${error.class.split('::').at(-1)} が発生` : waited ? '例外は発生せず、画面の表示が0.7秒以上遅くなる' : 'その順に並べる',
    searchData.sorts.listed[input].error ? '例外が発生' : '開始が早い順に並べる',
  ])

/* イベント名か、解説員の名前 */
export const joinings = [
  { value: 'joined', label: 'joins と OR' },
  { value: 'incompatible', label: 'or の右に joins' },
  { value: 'everyone', label: 'or の右は Event から' },
  { value: 'own', label: '左右とも events から' },
] as const
export const words = [
  { value: '天体', label: '「天体」' },
  { value: '三浦', label: '「三浦」' },
] as const
export type Joining = (typeof joinings)[number]['value']
export type Word = (typeof words)[number]['value']
export function pickGuided(joining: Joining, word: Word) {
  const { shown, sql, error } = guided.runs[joining][word]
  const wanted = guided.wanted[word]
  return {
    error,
    sql: sql && whereOf(sql),
    rows: events
      .filter((e) => assigned[e.id] || e.title.includes('天体'))
      .map((e) => {
        const times = shown?.filter((id) => id === e.id).length ?? 0
        return {
          cells: [e.title, e.other ? '別の主催者' : '自分', assigned[e.id]?.join('、') ?? 'なし'],
          marks: error ? [{ text: '' }] : times > 1 ? [{ text: `${times}回表示`, good: false }] : [mark(times, wanted.includes(e.id))],
        }
      }),
  }
}
export function describeGuided(joining: Joining, word: Word): Said {
  const { shown, error } = guided.runs[joining][word]
  if (error) return [`${error.class} が発生し、検索できません。`, 'bad']
  const wanted = guided.wanted[word]
  const twice = [...new Set(shown.filter((id, i) => shown.indexOf(id) !== i))]
  const missed = wanted.filter((id) => !shown.includes(id))
  const extra = shown.filter((id) => !wanted.includes(id))
  if (twice.length) return [`「${names(twice)}」が${shown.length}回表示され、「${names(missed)}」は表示されません。`, 'bad']
  if (extra.length) return [`別の主催者が担当する「${names(extra)}」も表示されます。`, 'bad']
  return [`期待どおりの${shown.length}件が表示されます。`, 'good']
}

/* 関連する行がないもの */
export const targets = [
  { value: 'guides', label: '担当のない解説員' },
  { value: 'events', label: '予約中の人がいないイベント' },
] as const
export type Target = (typeof targets)[number]['value']
export type Rest = 'left' | 'none'
export const rests: Record<Target, { value: Rest; label: string }[]> = {
  guides: [
    { value: 'left', label: '受付の担当が未定' },
    { value: 'none', label: '受付は三浦さんが担当' },
  ],
  events: [
    { value: 'left', label: '星図を読む会はキャンセル済みだけ' },
    { value: 'none', label: '星図を読む会は予約なし' },
  ],
}
const cases = { guides: { left: 'undecided', none: 'decided' }, events: { left: 'cancelled', none: 'never' } }
const statusOf: Record<string, string> = { confirmed: '予約中', cancelled: 'キャンセル済み' }
/** 3つの書き方が見つけた解説員かイベントを、1行ずつ並べる。最後の書き方の結果を正しいものとする。 */
export function pickMissing(target: Target, rest: Rest) {
  const name = cases[target][rest]
  const ways =
    target === 'guides'
      ? Object.entries(missing.guides[name].ways)
      : Object.entries(missing.events[name].ways).map(
          ([code, w]) => [code, { found: w.found.map((id) => eventOf(id).title), sql: w.sql }] as const,
        )
  const wanted = ways.at(-1)![1].found
  const people = target === 'guides' ? records.guides.map((g) => g.name) : [7, 9, 21].map((id) => eventOf(id).title)
  const about = (who: string) => {
    if (target === 'guides') return missing.guides[name].items.filter(([, guide]) => guide === who).map(([title]) => title)
    return missing.events[name].reservations.filter(([id]) => eventOf(id).title === who).map(([, by, status]) => `${by}（${statusOf[status]}）`)
  }
  return {
    ways: ways.map(([code, { sql }], i) => ({
      code: code.replace(/\(SELECT .*\)(?="\))/, '(…)'),
      sql: sql.replace(/^SELECT .*? FROM \w+ /, '').replace(/ ORDER BY .*$/, ''),
      name: target === 'guides' ? ['NOT IN', 'where.missing', 'NOT EXISTS'][i] : i < 2 ? code.replace('Event.where.', '') : 'NOT EXISTS',
    })),
    /** 担当が NULL の行 */
    open: target === 'guides' ? missing.guides[name].items.filter(([, guide]) => !guide).map(([title]) => title) : [],
    rows: people.map((who) => ({
      cells: [who, about(who).join('、') || 'なし'],
      marks: ways.map(([, { found }]) => mark(Number(found.includes(who)), wanted.includes(who))),
    })),
  }
}
export function describeMissing(target: Target, rest: Rest): Said {
  const { rows, ways } = pickMissing(target, rest)
  const wrong = ways.findIndex((_, i) => rows.some((r) => r.marks[i].good === false))
  if (wrong < 0) return ['3つの書き方の結果は同じです。', 'good']
  const missed = rows.filter((r) => r.marks[wrong].good === false).map((r) => (target === 'guides' ? `${r.cells[0]}さん` : `「${r.cells[0]}」`))
  return [`${ways[wrong].name} だけ、${missed.join('と')}が見つかりません。`, 'bad']
}

/* 残席のあるイベント */
export const vacancyWays = [
  { value: 'ruby', label: 'Rubyの select' },
  { value: 'having', label: 'having' },
  { value: 'subquery', label: 'サブクエリ' },
] as const
export const uses = [
  { value: 'count', label: '件数を表示する' },
  { value: 'limit(20)', label: '20件だけ表示する' },
] as const
export type Vacancy = (typeof vacancyWays)[number]['value']
export type Use = (typeof uses)[number]['value']
export function pickVacancy(way: Vacancy, use: Use) {
  const run = vacancies.runs[way][use]
  return {
    ...run,
    sql: run.sql.map(({ sql, rows }) => [
      sql.replace(/(IN \(\d+, \d+, \d+), [\d, ]+\)/, '$1, …)').replace(/ (?=(LEFT OUTER JOIN|WHERE|GROUP BY) (?!reservations\.event))/g, '\n'),
      rows ? `${rows}行` : 'エラー',
    ]),
  }
}
export function describeVacancy(way: Vacancy, use: Use): Said {
  const { value, error } = vacancies.runs[way][use]
  const read = vacancies.runs[way][use].sql.reduce((n, s) => n + s.rows, 0)
  if (error) return [`${error.class.split('::').at(-1)} が発生しました。`, 'bad']
  if (use === 'limit(20)') return [`残席のあるイベントを${value}件取得しました。`, 'good']
  return read > 1
    ? [`${value}件と数えられましたが、MySQLから${read}行を受け取っています。`, 'bad']
    : [`${value}件と数えられました。MySQLから受け取ったのは1行です。`, 'good']
}

/** 検索条件を1つずつ削除したときに、失敗したテストの数 */
export const mutationRows = () => {
  const [few, both] = ['matches_only_spec.rb', 'event_search_spec.rb'].map((f) => searchData.mutations.runs[f])
  const failed = (list: { passed: boolean }[]) => `${list.filter((t) => !t.passed).length}件が失敗`
  return [
    ['削除しない', 'none'],
    ['種類（kind）', 'kind'],
    ['期間の終わり（to）', 'to'],
    ['残席（vacant）', 'vacant'],
  ].map(([label, key]) => [label, failed(few[key]), failed(both[key])])
}

/* ブラウザの中のSQLiteで集計する */
export const reportQueries = [
  { value: 'daily', label: '日ごとの件数', sql: daily.trim() },
  { value: 'running', label: '累計も計算', sql: running.trim() },
  { value: 'numbered', label: 'イベントごとに番号', sql: numbered.trim() },
  { value: 'latest', label: '最新の1件だけ', sql: latest.trim() },
] as const
export type Report = (typeof reportQueries)[number]['value']
export const reportSetup = `
CREATE TABLE reservations (
  id INTEGER PRIMARY KEY, event_id INTEGER NOT NULL, name TEXT NOT NULL, created_at TEXT NOT NULL
);
INSERT INTO reservations VALUES ${reports.reservations.map((r) => `(${r[0]}, ${r[1]}, '${r[2]}', '${r[3]}')`).join(', ')};`
const japan = new Intl.DateTimeFormat('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' })
export const reportRows = reports.reservations.map(([id, event, name, at]) => [
  String(id),
  String(event),
  name,
  at.slice(5, 16),
  japan.format(new Date(at.replace(' ', 'T') + 'Z')),
])
/** 用意したSQLの結果が、RailsとMySQLで実行した記録と同じか。編集したSQLなら undefined を返す。 */
export function sameAsRails(code: string, table?: Table) {
  const query = reportQueries.find((q) => q.sql === code)
  return query && JSON.stringify(table?.values) === JSON.stringify(reports[query.value].map((r) => r.map(String)))
}
