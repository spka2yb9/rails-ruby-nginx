import records from '../../../examples/guide_assignments/records.json'
import type { Columns, SqlStep, Tables } from './rows'

export const assignmentData = records

/* 解説員を保存する場所 */
export const designs = [
  { value: 'one', label: 'events に guide_id' },
  { value: 'three', label: 'events に3つのカラム' },
  { value: 'back', label: 'guides に event_id' },
  { value: 'join', label: '中間テーブル' },
] as const
export type Design = (typeof designs)[number]['value']
export const requests = [
  { value: 'three', label: '天体観測会を3人が担当する' },
  { value: 'both', label: '三浦さんが写真教室も担当する' },
  { value: 'fourth', label: '天体観測会に4人目を加える' },
] as const
export type Request = (typeof requests)[number]['value']

const trio = ['西川', '岡田', '三浦']
const wanted: Record<Request, string[][]> = {
  three: [trio, []],
  both: [trio, ['三浦']],
  fourth: [[...trio, '藤田'], []],
}
export const names = (list: string[]) => list.join('、') || 'なし'
export function pickDesign(design: Design, request: Request) {
  const { tables, requests: runs } = records.designs[design]
  const run = runs[request] as unknown as {
    code: string
    before: Tables
    after: Tables
    pages: string[][]
    error?: { class: string; message: string }
  }
  const pages = ['夜の天体観測会', '写真教室'].map((title, i) => ({
    title,
    shown: run.pages[i],
    wanted: wanted[request][i],
    fit: names(run.pages[i]) === names(wanted[request][i]),
  }))
  return { columns: tables as unknown as Columns, ...run, pages }
}
export function describeDesign(design: Design, request: Request) {
  const { pages, error } = pickDesign(design, request)
  if (error) return `${error.class} が発生しました。4人目を保存するカラムがありません。`
  const wrong = pages.find((p) => !p.fit)
  return wrong
    ? `${wrong.title}の依頼は「${names(wrong.wanted)}」ですが、表示されたのは「${names(wrong.shown)}」です。`
    : 'どちらのイベントにも、依頼どおりの解説員が表示されました。'
}

/* 編集画面からの保存 */
export const edits = [
  { value: 'blank', label: 'イベント名は空で、三浦さんを藤田さんに替える' },
  { value: 'add', label: '藤田さんを追加する' },
  { value: 'swap', label: '三浦さんを藤田さんに替える' },
] as const
export type Edit = (typeof edits)[number]['value']
export const writings = [
  { value: 'ids', label: '代入してから save' },
  { value: 'update', label: 'update に渡す' },
  { value: 'rows', label: 'guide_assignments を変更する' },
] as const
export type Writing = (typeof writings)[number]['value']

const isSelect = (s: SqlStep) => s.sql.startsWith('SELECT')
export function pickEdit(edit: Edit, writing: Writing) {
  const run = records.edits.runs[edit][writing] as unknown as {
    code: string
    value?: boolean
    error?: { class: string }
    start: Tables
    steps: SqlStep[]
    page: string[]
  }
  const steps = run.steps.filter((s) => !isSelect(s))
  const last = run.steps.findLast((s) => s.rows)?.rows ?? run.start
  return {
    ...run,
    columns: records.edits.tables as unknown as Columns,
    steps,
    saved: run.error === undefined && run.value !== false,
    moved: JSON.stringify(last.guide_assignments) !== JSON.stringify(run.start.guide_assignments),
  }
}
export function describeEdit(edit: Edit, writing: Writing): [text: string, tone: 'good' | 'bad'] {
  const { error, saved, moved, page } = pickEdit(edit, writing)
  if (!saved) {
    const answer = error ? `${error.class} が発生し` : '保存は false を返し'
    return moved
      ? [`${answer}ましたが、解説員は${names(page)}に変わりました。`, 'bad']
      : [`${answer}、解説員も元のままです。`, 'good']
  }
  return page.at(-1) === '藤田'
    ? [`保存できました。募集ページには、${names(page)}の順に表示されます。`, 'good']
    : [`保存できましたが、募集ページでは藤田さんが先頭になりました（${names(page)}）。`, 'bad']
}

/* イベントを削除したときに残る行 */
export const dependents = [
  { value: 'none', label: 'なし' },
  { value: 'destroy', label: ':destroy' },
  { value: 'delete_all', label: ':delete_all' },
  { value: 'nullify', label: ':nullify' },
  { value: 'restrict', label: ':restrict_with_error' },
] as const
export type Dependent = (typeof dependents)[number]['value']
export const foreignKeys = [
  { value: 'restrict', label: 'あり' },
  { value: 'cascade', label: 'on_delete: :cascade' },
  { value: 'none', label: 'なし' },
] as const
export type ForeignKey = (typeof foreignKeys)[number]['value']
export const removers = [
  { value: 'destroy', label: 'event.destroy' },
  { value: 'delete', label: 'event.delete' },
] as const
export type Remover = (typeof removers)[number]['value']
export function pickRemoval(key: ForeignKey, dependent: Dependent, method: Remover) {
  const run = records.removals.runs[key][dependent][method] as unknown as {
    result: 'deleted' | 'refused' | 'error'
    error?: { class: string; message: string }
    errors?: string[]
    start: Tables
    steps: SqlStep[]
  }
  const last = run.steps.findLast((s) => s.rows)?.rows ?? run.start
  return {
    ...run,
    columns: records.removals.tables as unknown as Columns,
    left: last.guide_assignments.filter((r) => r[1] === '10').length,
    notices: last.guide_notices.length,
  }
}
export function describeRemoval(key: ForeignKey, dependent: Dependent, method: Remover): [text: string, tone?: 'good' | 'bad'] {
  const { result, error, left, notices } = pickRemoval(key, dependent, method)
  if (result === 'error') return [`${error!.class} が発生し、イベントも担当の行も残りました。`, 'bad']
  if (result === 'refused') return ['destroy が false を返し、イベントも担当の行も残りました。']
  if (left) return [`イベントだけが削除され、存在しないイベントを指す担当の行が${left}件残りました。`, 'bad']
  return notices
    ? [`イベントと担当の行を削除し、解説員への連絡を${notices}件作りました。`, 'good']
    : ['イベントと担当の行を削除しましたが、解説員への連絡は作られませんでした。', 'bad']
}

/* 同じイベントを指すオブジェクト */
export const associations = [
  { value: 'plain', label: '指定なし' },
  { value: 'key', label: 'foreign_key' },
  { value: 'inverse', label: 'foreign_key と inverse_of' },
] as const
export type Association = (typeof associations)[number]['value']
export const operations = [
  { value: 'move', label: '日程を変更する' },
  { value: 'list', label: '担当の一覧を表示する' },
  { value: 'create', label: '解説員を付けて新規作成する' },
] as const
export type Operation = (typeof operations)[number]['value']
export const { busy } = records.overlaps
export const created = records.overlaps.codes.create.match(/title: "(.+?)"/)?.[1]
export function pickOverlap(association: Association, operation: Operation) {
  const way = records.overlaps.ways[association]
  const run = way[operation] as { value?: boolean | string[]; error?: { class: string; message: string }; sql: string[] }
  return {
    declaration: way.code,
    code: records.overlaps.codes[operation].trimEnd().replace('**DETAILS', '…'),
    move: way.move,
    same: way.move.same,
    ...run,
  }
}
export function describeOverlap(association: Association, operation: Operation): [text: string, tone: 'good' | 'bad'] {
  const { value, error, same, sql, move } = pickOverlap(association, operation)
  if (operation === 'list')
    return [`3人分の一覧を表示するために、SQLを${sql.length}回発行しました。`, sql.length > 1 ? 'bad' : 'good']
  if (operation === 'move')
    return value
      ? [`保存できましたが、三浦さんの担当が「${busy.title}」と重なりました。`, 'bad']
      : [`保存されません。エラーは「${move.errors[0]}」です。`, 'good']
  return error || !same
    ? [`${error!.class} が発生しました。割り当ての event が nil です。`, 'bad']
    : ['イベントと割り当てを保存できました。', 'good']
}

/* 活動を終えた解説員の残し方 */
export const keepings = [
  { value: 'removed', label: '行を削除する' },
  { value: 'hidden', label: 'deleted_at と default_scope' },
  { value: 'retired', label: 'retired_on とスコープ' },
] as const
export type Keeping = (typeof keepings)[number]['value']
export const screens = [
  { value: 'past', label: '昨年のイベントの画面' },
  { value: 'pick', label: '解説員を選ぶ画面' },
  { value: 'again', label: 'もう一度登録する画面' },
] as const
export type Screen = (typeof screens)[number]['value']
export function pickKeeping(keeping: Keeping, screen: Screen) {
  const way = records.retiring[keeping]
  return {
    columns: way.tables as unknown as Columns,
    before: way.before as unknown as Tables,
    after: way.after as unknown as Tables,
    found: way.found,
    ...(way[screen] as { code: string; value: string[]; sql: string[] }),
  }
}
export function describeKeeping(keeping: Keeping, screen: Screen): [text: string, tone: 'good' | 'bad'] {
  const { value, found } = pickKeeping(keeping, screen)
  if (screen === 'past')
    return value.includes('石川')
      ? [`昨年の画面には、${names(value)}が表示されます。`, 'good']
      : [`昨年は2人が担当しましたが、画面に表示されるのは${names(value)}さんだけです。`, 'bad']
  if (screen === 'pick') return [`選べる解説員は${names(value)}です。石川さんは表示されません。`, 'good']
  if (!value.length) return ['新しいIDの石川さんを登録できました。昨年の担当とはつながっていません。', 'bad']
  return found
    ? ['登録済みのエラーになりました。Guide.find_by で検索すると、石川さんが見つかります。', 'good']
    : ['登録済みのエラーになりました。ところが、Guide.find_by で検索しても見つかりません。', 'bad']
}
