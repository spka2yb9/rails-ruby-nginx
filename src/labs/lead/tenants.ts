import records from '../../../examples/tenants/records.json'
import type { Example } from '../windows/trial'

export const tenantsData = records

/** organizations の1行目が星空クラブ、2行目が写真クラブ。 */
export const clubs = ['星空クラブ', '写真クラブ']
const people: Record<number, string> = {
  4: '天体観測会の主催者',
  5: '写真クラブの担当者',
  6: '受付担当',
  7: '両方の担当者',
  8: '退会した主催者',
  9: '開発チーム',
}
/** 記録に使ったイベントと予約。club は organizations のID。 */
export const events = [
  { id: 7, title: '夜の天体観測会', club: 1, booked: [[1, '伊藤'], [2, '青木 葵']] },
  { id: 12, title: '流星群の観測会', club: 1, booked: [[4, '伊藤'], [5, '青木 葵'], [6, '森']] },
  { id: 8, title: '写真教室', club: 2, booked: [[3, '森']] },
] as const

export const staff = [
  { value: 'host', id: 4, club: 1, label: '天体観測会の主催者' },
  { value: 'desk', id: 6, club: 1, label: '星空クラブの受付担当' },
  { value: 'photo', id: 5, club: 2, label: '写真クラブの担当者' },
] as const
export type Staff = (typeof staff)[number]['value']
export const lookups = [
  { value: 'organizer', label: '主催者の会員IDで検索' },
  { value: 'role', label: '担当者かどうかだけを判定' },
  { value: 'organization', label: '所属する団体から検索' },
] as const
export type Lookup = (typeof lookups)[number]['value']

export function openRoster(who: Staff, how: Lookup | 'other') {
  const person = staff.find((s) => s.value === who)!
  const { path, status, sql, rows } = records.rosters.find((r) => r.who === person.id && r.how === how)!
  const own = person.club === 1
  const opened = status === 200
  return {
    person,
    path,
    status,
    sql,
    // 名簿はイベントID 7だけを開く。読み取った行を、テーブルごとに持つ。
    events: opened ? [7] : [],
    booked: rows.map(([id]) => id as number),
    fit: own === opened,
    result: own
      ? opened
        ? '200です。自分が所属する団体の名簿を表示しました。'
        : '404です。同じ団体の担当者なのに、名簿を開けません。'
      : opened
        ? `200です。別の団体のイベントに申し込んだ${rows.length}人の名前を表示しました。`
        : '404です。別の団体の名簿は表示しません。',
  }
}

export const routes = [
  { value: 'digest', label: '週に1回のメール', columns: ['イベント', '名前'], tests: ['週に1回のメール', '退会した担当者には送らない'] },
  { value: 'export', label: 'CSVの出力', columns: ['イベント', '名前'], tests: ['CSVの出力'] },
  { value: 'summary', label: '予約数の一覧', columns: ['イベント', '予約数'], tests: ['予約数の一覧のキャッシュ'] },
  { value: 'ranking', label: '人気のイベント', columns: ['イベント', '予約数'], tests: ['人気のイベント'] },
] as const
export type Route = (typeof routes)[number]['value']

export function runRoute(value: Route, fixed: boolean) {
  const route = routes.find((r) => r.value === value)!
  const { rows, sql } = records.routes.find((r) => r.route === value && r.fixed === fixed)!
  const lines = rows.map(([title, item]) => {
    const { club } = events.find((e) => e.title === title)!
    return { cells: [String(title), typeof item === 'number' ? item + '件' : String(item), clubs[club - 1]], fit: club === 2 }
  })
  const crossed = lines.filter((l) => !l.fit).length
  const examples: Example[] = (fixed ? records.specs.after : records.specs.before).filter((e) =>
    (route.tests as readonly string[]).includes(e.name),
  )
  return { route, lines, sql, crossed, examples }
}

/** モデル名で始まる検索と、キャッシュを使う行。grep -n の出力を、場所とコードに分ける。 */
export const grepRows = records.grep.before.map((l) => /^(.+:\d+): (.+)$/.exec(l)!.slice(1))

export const guards = [
  { value: 'where', label: '毎回whereを書く' },
  { value: 'association', label: '関連付けからたどる' },
  { value: 'default_scope', label: 'default_scope' },
  { value: 'foreign_key', label: '外部キー' },
] as const
export type Guard = (typeof guards)[number]['value']

type Tried = { code: string; result?: string; error?: string }
const said: Record<string, string> = {
  'ActiveRecord::RecordNotFound': '見つからない',
  ArgumentError: '例外が発生する',
  'ActiveRecord::InvalidForeignKey': 'MySQLがエラーを返す',
}
/** 同じ4つの操作を方法ごとに試し、別の団体のデータを読み書きできたかどうかを返す。 */
export function tryGuard(value: Guard) {
  const found = value === 'foreign_key' ? records.keys.guards : records.guards[value]
  const row = (name: string, { code, result, error }: Tried) => ({
    name,
    code,
    fit: Boolean(error),
    text: error ? said[error] : result === '保存した' ? '別の団体のイベントに登録した' : result!.endsWith('件') ? `全団体の${result}を数えた` : `「${result}」を返した`,
  })
  const rows = [
    row('別の団体のイベントIDを指定する', found.normal),
    row('団体の条件を書き忘れる', found.forget),
    row('ジョブに団体を渡し忘れる', found.job),
    row('別の団体のイベントに予約を登録する', found.insert),
  ]
  return { rows, open: rows.filter((r) => !r.fit).map((r) => r.name), distinct: found.lint.forget && !found.lint.normal }
}

export const scopeRows = records.scopes.map(({ code, unset }) => [
  code.replace(/^default_scope \{ (.*) \}$/, '$1'),
  unset.error ? '例外が発生する' : unset.result + (unset.result === '0件' ? '（organization_idがNULLのイベントを検索）' : '（条件が付かない）'),
])

export const plans = [
  { value: 'first', label: '先に登録された所属を使う' },
  { value: 'single', label: '所属が1つの主催者だけ' },
  { value: 'asked', label: '残りを確認して決める' },
] as const
export type Plan = (typeof plans)[number]['value']

const clubOf = (id: number | null) => (id ? clubs[id - 1] : '未定')
const answer = new Map(records.backfill.at(-1)!.events.map(([id, , , club]) => [id, club]))
export function moveEvents(value: Plan) {
  const { events: moved, before, after, error } = records.backfill.find((b) => b.rule === value)!
  const names = (ids: number[]) => ids.map((id) => people[id]).join('、') || 'いない'
  const rows = moved.map(([id, title, organizer, club]) => ({
    title: String(title),
    organizer: people[organizer as number],
    club: clubOf(club as number | null),
    before: names(before[String(id) as keyof typeof before] ?? []),
    after: names(after[String(id) as keyof typeof after] ?? []),
    undecided: !club,
    wrong: Boolean(club) && answer.get(id) !== club,
  }))
  return { rows, error, wrong: rows.filter((r) => r.wrong), undecided: rows.filter((r) => r.undecided) }
}
