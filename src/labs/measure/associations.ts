import records from '../../../examples/associations/records.json'
import source from '../../../examples/associations/readers.rb?raw'
import { extractRegion } from '../../components/code'

export const relationData = records
export interface Query {
  sql: string
  count: number
  cached?: number
  rows: number
}
const names: [RegExp, string][] = [
  [/FROM logins/, 'ログイン情報の検索'],
  [/FROM events/, 'イベントの検索'],
  [/FROM accounts WHERE accounts.id IN/, '操作した人をまとめて取得'],
  [/FROM accounts/, '会員を1人ずつ検索'],
  [/FROM booking_changes .*IN \(/, '変更履歴をまとめて取得'],
  [/FROM booking_changes/, '予約1件分の変更履歴を取得'],
  [/FROM reservations/, '予約の一覧を取得'],
]
export const queryName = (sql: string) => names.find(([re]) => re.test(sql))![1]
export const shorten = (sql: string) => sql.replace(/SELECT reservations\.id AS t0_r0.* FROM reservations/, 'SELECT reservations.id AS t0_r0, … FROM reservations')
export const sum = (queries: Query[], key: 'count' | 'rows') => queries.reduce((n, q) => n + q[key], 0)

/* 人数と、画面に表示する内容 */
export const people = [3, 30, 300] as const
export type People = (typeof people)[number]
export const shows = [
  { value: 'name', label: '名前だけ' },
  { value: 'history', label: '変更履歴も' },
  { value: 'actor', label: '操作した人も' },
] as const
export type Show = (typeof shows)[number]['value']
export type Early = 'each' | 'early'
export const earlies = [
  { value: 'each', label: '必要になるたびに読み込む' },
  { value: 'early', label: 'まとめて読み込む' },
] as const
export function pageOf(show: Show, early: Early, count: People) {
  const pages = early === 'early' && show !== 'name' ? records.fixed[show] : records.pages[show]
  return pages[String(count) as '300'] as { log: string; queries: Query[] }
}
export const sent = (show: Show, early: Early, count: People) => sum(pageOf(show, early, count).queries, 'count')

/* eager loadingの書き方 */
export type Scope = 'all' | 'renamed'
export const scopes = [
  { value: 'all', label: '全員' },
  { value: 'renamed', label: '名前を変更した人だけ' },
] as const
export type Way = 'includes' | 'preload' | 'eager_load' | 'joins' | 'apart'
export const waysOf = (scope: Scope) =>
  [
    { value: 'includes', label: 'includes' },
    { value: 'preload', label: 'preload' },
    { value: 'eager_load', label: 'eager_load' },
    { value: 'joins', label: 'joins' },
    ...(scope === 'renamed' ? [{ value: 'apart', label: 'サブクエリ' } as const] : []),
  ] as { value: Way; label: string }[]
interface Read {
  models: number
  bytes?: number
  error?: string
  queries: Query[]
  tickets?: [string, string[]][]
}
export const readOf = (scope: Scope, way: Way, count: 3 | 300) =>
  (records.ways[scope] as unknown as Record<Way, Record<string, Read>>)[way][count]
export const codeOf = (region: string) => extractRegion(source, region)
export const wayCode = (scope: Scope, way: Way) =>
  codeOf(way) + (scope === 'renamed' && way !== 'apart' ? '\n  .where(booking_changes: {action: "renamed"})' : '')
export const actions: Record<string, string> = { booked: '予約', renamed: '名前の変更' }
const right = records.ways.all.includes['3'].tickets as unknown as [string, string[]][]
/** 名簿として正しいか。同じ人の重複と、変更履歴の抜けを調べる。 */
export function judge(scope: Scope, way: Way): { ok: boolean; text: string } {
  const read = readOf(scope, way, 3)
  if (read.error) return { ok: false, text: 'エラーになり、名簿を表示できませんでした。' }
  const tickets = read.tickets!
  const [name] = tickets[0]
  const times = tickets.filter(([n]) => n === name).length
  const lacking = right.find(([n]) => n === name)![1].length - tickets[0][1].length
  if (times > 1) return { ok: false, text: `${name}さんが${times}回表示されました。変更履歴も、予約の行ごとに取得しています。` }
  if (lacking) return { ok: false, text: `エラーは出ませんが、${name}さんの変更履歴から「予約」が抜けています。` }
  return { ok: true, text: `名簿は正しく表示されました。300人のイベントでは${sum(readOf(scope, way, 300).queries, 'count')}本のSQLが実行されます。` }
}

/* 必要な値だけを取得する */
export const needs = [
  { value: 'names', label: '名札に印刷する名前' },
  { value: 'counts', label: '1人ごとの変更履歴の件数' },
  { value: 'any', label: '名前を変更した人がいるか' },
] as const
export type Need = (typeof needs)[number]['value']
export const scales = [
  { value: 'bytes', label: '受信したデータ量' },
  { value: 'rows', label: '取得した行' },
  { value: 'models', label: '作成したモデル' },
  { value: 'sent', label: 'SQLの本数' },
] as const
export type Scale = (typeof scales)[number]['value']
export const units: Record<Scale, string> = { bytes: 'バイト', rows: '行', models: '個', sent: '本' }
const wayNames: Record<string, string> = {
  names_load: 'すべてのカラムを取得',
  names_select: 'selectでカラムを指定',
  names_pluck: 'pluckで値だけを取得',
  counts_load: '変更履歴を読み込んで数える',
  counts_each: '1人ずつcount',
  counts_group: 'groupで集計',
  any_load: '該当する行を取得',
  any_count: 'countで数える',
  any_exists: 'exists?で調べる',
}
export const needWays = (need: Need) =>
  Object.entries(records.needs[need]).map(([way, r]) => {
    const { models, bytes, queries } = r as unknown as { models: number; bytes: number; queries: Query[] }
    return {
      name: wayNames[`${need}_${way}`],
      code: codeOf(`${need}_${way}`),
      value: { bytes, models, rows: sum(queries, 'rows'), sent: sum(queries, 'count') } as Record<Scale, number>,
    }
  })

/* N+1クエリを検知する方法 */
export const versions = [
  { value: 'before', label: '変更履歴まで' },
  { value: 'forgot', label: '操作した人を追加' },
  { value: 'fixed', label: 'includesも修正' },
] as const
export type Version = (typeof versions)[number]['value']
export const finders = [
  { value: 'none', label: '画面を開く' },
  { value: 'strict', label: 'strict_loading' },
  { value: 'rspec', label: '本数を比べるRSpec' },
] as const
export type Finder = (typeof finders)[number]['value']
export function outcome(version: Version, finder: Finder) {
  const check = records.checks[version]
  const lines =
    finder === 'rspec'
      ? check.rspec
      : [
          `HTTP ${check[finder].status}`,
          'error' in check[finder] && check[finder].error ? String(check[finder].error).replace(/\. The /, '.\n  The ') : `Completed 200 OK … (${check[finder].log})`,
        ]
  const failed = finder === 'rspec' ? !/ 0 failures/.test(lines.at(-1)!) : check[finder].status !== 200
  const text = failed
    ? 'N+1クエリを検知できました。'
    : version === 'forgot'
      ? '画面は正しく表示されます。SQLが増えたことは、ログの本数を見ないと分かりません。'
      : '表示にも、SQLの本数にも問題はありません。'
  return { output: lines.join('\n'), failed, text }
}
