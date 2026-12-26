import data from '../../examples/duplicates/records.json'
import trial from '../../examples/duplicates/steps.json'
import type { StepResult } from './sqlSteps'
import { timeline, type Moment } from './timeline'

export { data as duplicateData, trial }

/* 節0: 同じ申し込みかどうかを何で判定するか */
export const submissions = [
  { form: 'A1', account: 2, name: '青木 葵', event: 7, note: '最初の申し込み', accept: true },
  { form: 'A1', account: 2, name: '青木 葵', event: 7, note: '送信ボタンを連打', accept: false },
  { form: 'B2', account: 2, name: '青木 葵', event: 7, note: '別のタブで開き直して送信', accept: false },
  { form: 'C3', account: 6, name: '青木 葵', event: 7, note: '同姓同名の別の会員', accept: true },
  { form: 'D4', account: 2, name: '青木 葵', event: 8, note: '写真教室への申し込み', accept: true },
]
export const matchers = [
  { value: 'form', label: '二重送信防止トークン' },
  { value: 'account', label: '会員ID' },
  { value: 'name', label: '名前とイベント' },
  { value: 'both', label: '会員IDとイベントID' },
] as const
export type Matcher = (typeof matchers)[number]['value']
const identity = (s: (typeof submissions)[number], by: Matcher) =>
  ({ form: s.form, account: s.account, name: s.name + s.event, both: s.account + '/' + s.event })[by]
export const receive = (by: Matcher) =>
  submissions.map((s, i) => {
    const first = submissions.findIndex((other) => identity(other, by) === identity(s, by))
    return { ...s, accepted: first === i, first: first + 1 }
  })

/* 節1: インデックスと読む行数 */
export const indexes = [
  { value: 'none', label: 'なし' },
  { value: 'event', label: '(event_id)' },
  { value: 'both', label: '(event_id, account_id)' },
] as const
export const searches = [
  { value: 'both', label: 'イベントと会員' },
  { value: 'event', label: 'イベントだけ' },
  { value: 'account', label: '会員だけ' },
] as const
export type IndexKind = (typeof indexes)[number]['value']
export type SearchKind = (typeof searches)[number]['value']
export const pickLookup = (index: IndexKind, query: SearchKind) =>
  data.lookups.find((l) => l.index === index && l.query === query)!
export function describeLookup(index: IndexKind, query: SearchKind) {
  const { read, found } = pickLookup(index, query)
  if (index === 'none') return `インデックスがないので、1万行をすべて読んで${found}行を見つけました。`
  if (read === 10000)
    return '会員IDはインデックスの先頭のカラムではありません。検索範囲を絞り込めず、1万行をすべて読みました。'
  if (read === found) return `インデックスで範囲を絞り込み、必要な${found}行だけを読みました。`
  return `イベントの${read}行まで絞り込み、その中から会員を探しました。`
}

/* 節2: 2つのリクエストが発行したSQL */
export type Guard = 'validation' | 'index'
export const pickRace = (guard: Guard, together: boolean) =>
  data.races.find((r) => r.guard === guard && r.together === together)!
export const moments = (guard: Guard, together: boolean) => timeline(pickRace(guard, together).log)
export function describeMoment({ who, sql, state }: Moment, guard: Guard, savedBefore: boolean) {
  const verb = sql.split(' ')[0]
  if (state === 'waiting') return 'インデックスに同じ組み合わせがあります。Aがコミットかロールバックするまで待ちます。'
  if (state === 'refused') return 'Aがコミットしたので、重複エラーになりました。'
  if (verb === 'BEGIN') return 'トランザクションを開始します。'
  if (verb === 'COMMIT') return `${who}の予約をコミットしました。`
  if (verb === 'ROLLBACK') return guard === 'index' ? '失敗したINSERTをロールバックします。' : 'バリデーションエラーなので保存しません。'
  if (verb === 'INSERT') return '予約を追加しました。'
  return savedBefore ? '予約が1件見つかりました。' : '同じ会員の予約は見つかりません。'
}

/* 節3: ユニークにするカラムの組み合わせ */
export const keyColumns = ['event_id', 'account_id', 'name', 'status', 'confirmed_account_id'] as const
export type KeyColumn = (typeof keyColumns)[number]
export const uniqueIndex = (columns: readonly string[]) =>
  columns.length
    ? `CREATE UNIQUE INDEX one_booking\nON reservations\n  (${columns.join(columns.length > 2 ? ',\n   ' : ', ')});`
    : ''
export const trialSetup = (columns: readonly string[]) => trial.table + ';\n' + uniqueIndex(columns)
export const trialSteps = [
  ...trial.steps.map((s) => s.sql),
  'SELECT id, event_id, account_id, name, status, confirmed_account_id FROM reservations ORDER BY id',
]
/** 想定と違う結果になった操作の番号を返す。 */
export const surprises = (results: StepResult[]) =>
  trial.steps.flatMap((s, i) => (s.expected === !results[i].error ? [] : [i + 1]))

/* 節4: 重複があるテーブルに制約を追加する */
export const repairSetup =
  trial.table +
  `;
INSERT INTO reservations (id, event_id, account_id, name, status) VALUES
  (1, 7, 2, '青木 葵', 'confirmed'),
  (2, 7, 2, '青木 葵', 'confirmed'),
  (3, 7, 1, '伊藤', 'confirmed'),
  (4, 8, 2, '青木 葵', 'confirmed');`
export const repairPresets = [
  ['ユニークインデックスを追加', uniqueIndex(['event_id', 'confirmed_account_id'])],
  [
    '重複を検索',
    "SELECT event_id, account_id,\n  COUNT(*) AS booked\nFROM reservations\nWHERE status = 'confirmed'\nGROUP BY event_id, account_id\nHAVING COUNT(*) > 1;",
  ],
  [
    '重複した予約を表示',
    "SELECT id, name, status\nFROM reservations\nWHERE event_id = 7 AND account_id = 2\nORDER BY id;",
  ],
  ['2をキャンセル', "UPDATE reservations\nSET status = 'cancelled'\nWHERE id = 2 AND status = 'confirmed';"],
  [
    'もう一度申し込む',
    "INSERT INTO reservations\n  (id, event_id, account_id, name)\nVALUES\n  (5, 7, 2, '青木 葵');",
  ],
] as const
export const repairView =
  'SELECT id, event_id, account_id, name, status FROM reservations ORDER BY id'
export const hasIndex = "SELECT COUNT(*) FROM sqlite_master WHERE type = 'index' AND name = 'one_booking'"
