import checked from '../../../examples/api_schema/records.json'
import fetched from '../../../examples/graph_api/records.json'

export const specData = checked
export const graphData = fetched

/* レスポンスと仕様書の照合 */
export const appChanges = [
  { value: 'none', label: '変更しない' },
  { value: 'rename', label: 'idの名前を変える' },
  { value: 'type', label: 'idを文字列にする' },
  { value: 'newcode', label: 'pausedを追加する' },
  { value: 'add', label: 'sourceを追加する' },
] as const
export type AppChange = (typeof appChanges)[number]['value']
export const checkWays = [
  { value: 'status', label: 'ステータスコードだけ' },
  { value: 'schema', label: '仕様書と照合' },
] as const
export type CheckWay = (typeof checkWays)[number]['value']
export const pickRun = (change: AppChange, check: CheckWay) => checked.runs.find((r) => r.change === change && r.check === check)!.results
/** 変更した内容が入っているレスポンス。paused は、受付を停止しているときのテストで返る。 */
export const changedBody = (change: AppChange) => pickRun(change, 'status')[change === 'newcode' ? 2 : 0]
export function describeRun(change: AppChange, check: CheckWay) {
  if (pickRun(change, check).some((r) => r.error)) return 'テストが1件失敗し、仕様書と違うレスポンスを見つけました。'
  return `3件のテストがすべて成功しました。${change === 'none' ? '' : '仕様書と違うレスポンスを返していることには気づけません。'}`
}

/* 1つの画面に必要なデータの取得 */
export const fetchWays = [
  { value: 'resources', label: 'イベントと予約を別々に取得' },
  { value: 'screen', label: '画面専用のURL' },
  { value: 'graphql', label: 'GraphQL' },
  { value: 'batched', label: 'GraphQL（予約をまとめて検索）' },
] as const
export type FetchWay = (typeof fetchWays)[number]['value']
export const pickFetch = (way: FetchWay) => fetched.fetches.find((f) => f.way === way)!
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0)
export const describeFetch = (way: FetchWay) => {
  const { requests, sql } = pickFetch(way)
  return `リクエストは${requests.length}回、受け取ったデータは合計${sum(requests.map((r) => r.bytes))}バイト、発行したSQLは${sql.length}本です。`
}
/** SQLからバッククォートと、カラム名の前のテーブル名を取り除く。 */
export const shortSql = (sql: string) => sql.replaceAll('`', '').replace(/\b(?:events|reservations)\./g, '')
export const pickQuery = (kind: 'ok' | 'typo' | 'deep') => fetched.queries.find((q) => q.kind === kind)!
