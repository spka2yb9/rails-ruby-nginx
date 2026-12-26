import type { Beat } from '../../components/Lab'
import { extractRegion } from '../../components/code'
import roster from '../../../examples/roster_policy/scattered/reservations/roster.html.erb?raw'
import records from '../../../examples/roster_policy/records.json'

export type Person = 'owner' | 'visitor' | 'host' | 'staff' | 'other'
export type Writing = 'scattered' | 'plain'
export type Operation = 'roster' | 'update' | 'check_in'
export const people: { value: Person; label: string }[] = [
  { value: 'owner', label: '本人' },
  { value: 'visitor', label: '別の参加者' },
  { value: 'host', label: '主催者' },
  { value: 'staff', label: 'スタッフ' },
  { value: 'other', label: '別のイベントの主催者' },
]
export const policyData = records

interface Visit {
  show: { status: number; link: boolean }
  roster: { status: number; link: boolean }
  edit: number
  update: number
  name: string
  actor: number | null
}
export const pickVisit = (writing: Writing, person: Person) => records.permissions[writing][person] as Visit
/** 「名前を変更」のリンクを、どの画面で見つけられるか。 */
export function linkOf({ show, roster }: Visit) {
  if (show.link) return '予約の詳細にある'
  if (roster.link) return '名簿にある'
  return roster.status === 200 ? '名簿にない' : '画面を開けない'
}
/** 画面にリンクがないのに、リクエストを送ると変更できる。 */
export const leaks = (visit: Visit) => visit.update === 204 && !visit.show.link && !visit.roster.link

interface Handled {
  status: number
  sql: string[]
  checks: [string, boolean][]
  error: string | null
  name: string
  arrived: boolean
}
export const pickRequest = (person: Person, operation: Operation, verify: boolean) =>
  records.pundit[verify ? 'on' : 'off'][person][operation] as unknown as Handled
export const lanes = ['コントローラー', 'ポリシー', 'データベース']
export const requests: Record<Operation, string> = {
  roster: 'GET /events/7/roster',
  update: 'PATCH /reservations/1',
  check_in: 'POST /reservations/1/check_in',
}

/** スタッフが3つの形式で受け取った名簿に、メールアドレスが入っているか。 */
export const columnRows = (['hidden', 'chosen'] as const).map((way) => {
  const { html, json, csv } = records.columns[way].staff
  return [way === 'hidden' ? '画面のビュー' : 'ポリシー', ...[html, json, csv].map(({ email }) => (email ? '入っている' : '入っていない'))]
})

/** 長い条件とテーブル名の繰り返しを省く。省かないSQLは本文に載せる。 */
const short = (sql: string) =>
  sql
    .replace(/WHERE \(.*\) AND/, 'WHERE (…) AND')
    .replace(/^SELECT \w+\.\*/, 'SELECT …')
    .replace(/(events|reservations)\.id/, 'id')
    .replace(/ LIMIT 1$/, '')
const targets = {
  roster: { search: 'policy_scope(Event).find(7)', check: 'authorize @event', name: 'イベント' },
  update: { search: 'policy_scope(Reservation).find(1)', check: 'authorize ticket', name: '予約' },
  check_in: { search: 'Reservation.find(1)', check: '', name: '予約' },
}

/** 記録の順番に、コントローラー、ポリシー、データベースで実行した処理を並べる。 */
export function traceOf(operation: Operation, verify: boolean, { sql, checks, error, status, name }: Handled): Beat[] {
  const target = targets[operation]
  const found = error !== 'ActiveRecord::RecordNotFound'
  const beats: Beat[] = [
    { lane: 0, code: target.search, text: target.check ? '見てよい範囲から検索する' : 'すべての予約から検索する' },
    { lane: 2, code: short(sql[0]), text: found ? target.name + 'が見つかった' : '見つからない', state: found ? 'done' : 'refused' },
  ]
  if (!found) return [...beats, { lane: 0, code: 'head 404', text: 'RecordNotFound が発生した', state: 'refused' }]
  if (target.check) {
    const [method, allowed] = checks[0]
    beats.push(
      { lane: 0, code: target.check, text: operation + '? で判定する' },
      { lane: 1, code: method, text: String(allowed), state: allowed ? 'done' : 'refused' },
    )
    if (!allowed) return [...beats, { lane: 0, code: 'head ' + status, text: 'NotAuthorizedError が発生した', state: 'refused' }]
  }
  if (operation === 'roster') beats.push({ lane: 0, code: 'roster.html.erb', text: '名簿を表示する' })
  if (operation === 'update') beats.push({ lane: 2, code: `UPDATE … SET name = '${name}'`, text: '名前を保存した' })
  if (operation === 'check_in') beats.push({ lane: 2, code: 'UPDATE … SET arrived_at = …', text: '受付した日時を保存した' })
  if (verify) {
    const done = 'authorize を呼び出したので、何もしない'
    const text = error ? 'AuthorizationNotPerformedError が発生した' : done
    beats.push({ lane: 0, code: 'verify_authorized', text, state: error ? 'refused' : 'done' })
  }
  return [...beats, { lane: 0, code: 'HTTP ' + status, text: error ? '保存した日時は残る' : '最後まで実行した', state: error ? 'refused' : 'done' }]
}

export function summaryOf(operation: Operation, verify: boolean, person: Person) {
  const { status, name } = pickRequest(person, operation, verify)
  if (operation === 'check_in')
    return verify
      ? '500を返しますが、受付した日時は保存されています。どの人が操作しても失敗するので、書き忘れに気づけます。'
      : '検索範囲も権限も確認していないので、どの人が操作しても受付済みになります。'
  if (status === 404) return '検索の段階で見つからないので、ポリシーのメソッドは呼び出されません。'
  if (status === 403) return `予約は見つかりますが、変更は許可されません。名前は「${name}」のままです。`
  return operation === 'roster'
    ? 'イベントが見つかり、判定もtrueなので、名簿を表示しました。'
    : `予約が見つかり、判定もtrueなので、名前を「${name}」に変更しました。`
}

/** 名簿のビューのうち、「名前を変更」のリンクを表示する3行。 */
export const rosterLink = extractRegion(roster.match(/^ *<% if [\s\S]*?<% end %>$/m)![0])
/** スタッフが予約番号1を検索したときのSQL。読みやすい位置で改行する。 */
export const scopeSql = pickRequest('staff', 'update', false)
  .sql[0].replace(' WHERE (', '\nWHERE (')
  .replace(' OR reservations.event_id IN (', '\n  OR reservations.event_id IN (\n    ')
  .replace(' WHERE (events', '\n    WHERE (events')
  .replace(' OR events.id IN (', '\n      OR events.id IN (\n        ')
  .replace(' WHERE event_staffs', '\n        WHERE event_staffs')
  .replace(' AND reservations.id', '\n  AND reservations.id')
