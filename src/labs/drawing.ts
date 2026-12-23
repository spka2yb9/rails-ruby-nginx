import data from '../../examples/drawing/records.json'

export { data as drawingData }
export const counts = [
  { value: 'none', label: '表示しない' },
  { value: 'size', label: 'size' },
  { value: 'count', label: 'count' },
  { value: 'length', label: 'length' },
] as const
export const places = [
  { value: 'before', label: '一覧の前' },
  { value: 'after', label: '一覧の後' },
] as const
export type Count = (typeof counts)[number]['value']
export type Place = (typeof places)[number]['value']
export type PageView = { count: Count; place: Place; early: boolean }
export const firstPage: PageView = { count: 'none', place: 'before', early: false }

interface Moment {
  at: string
  file?: string
  line?: number
  code?: string
  name?: string
  sql?: string
  rows?: number
  count?: number
}
export interface Step {
  file: string
  line: number
  code: string
  name?: string
  /** この行の処理中に発行したSQL */
  sql: string[]
}

export function pickPage({ count, place, early }: PageView) {
  const found = data.pages.find(
    (p) => p.count === count && p.early === early && (count === 'none' || p.place === place),
  )
  if (!found) throw Error('名簿の記録が見つかりません。')
  return found
}

/** 実行記録を1行ずつの処理にまとめ、SQLを発行元の行に対応付ける。 */
export function stepsFor(view: PageView) {
  const steps: Step[] = []
  for (const event of pickPage(view).events as Moment[]) {
    if (event.at === 'line')
      steps.push({ file: event.file!, line: event.line!, code: event.code!, name: event.name, sql: [] })
    if (event.at === 'sql') steps.at(-1)!.sql.push(event.sql!)
  }
  return steps
}
export const sqlTotal = (view: PageView) => stepsFor(view).reduce((sum, s) => sum + s.sql.length, 0)
export const fileNames: Record<string, string> = {
  controller: 'app/controllers/roster_controller.rb',
  view: 'app/views/roster/show.html.erb',
  partial: 'app/views/roster/_reservation.html.erb',
}

export function describe(step: Step | undefined) {
  if (!step) return 'まだ show を呼び出していません。'
  const counting = step.code.includes('予約は')
  if (step.file === 'controller') {
    if (step.line === 5)
      return '主催者が担当するイベントを検索します。このSQLは reservations テーブルを使わないので、本数に含めていません。'
    return step.sql.length
      ? 'load を呼び出したので、コントローラーの中で予約を読み込みました。'
      : '検索条件を組み立てました。予約を取得するSQLはまだ発行されていません。'
  }
  if (step.file === 'partial')
    return `${step.name}さんの行を表示しました。読み込み済みの値を使うので、SQLは発行されません。`
  if (counting) {
    if (!step.sql.length) return '読み込み済みの予約を数えたので、SQLは発行されません。'
    return step.sql[0].includes('COUNT')
      ? '件数だけを取得するSQLが発行されました。予約のレコードはここでは読み込んでいません。'
      : '予約をすべて読み込んでから、Rubyで数えました。この後の一覧にも同じ予約を使います。'
  }
  if (step.code.includes('render'))
    return step.sql.length
      ? '一覧を表示するために予約を読み込みました。検索条件を書いたコントローラーではなく、ビューのこの行でSQLが発行されています。'
      : '読み込み済みの予約を使って一覧を表示します。ここではSQLは発行されません。'
  return '見出しを表示しました。予約の検索とは関係ありません。'
}

export function verdict(view: PageView) {
  const total = sqlTotal(view)
  if (view.count === 'none')
    return view.early
      ? 'SQLは1本です。load を呼び出したので、ビューの処理が始まる前に予約を読み込みました。'
      : 'SQLは1本です。予約が必要になる一覧の行で発行されました。'
  if (total === 2)
    return view.count === 'count' && (view.early || view.place === 'after')
      ? 'SQLは2本です。count は、読み込み済みの予約があっても件数をデータベースに問い合わせます。'
      : 'SQLは2本です。件数を取得した後で、一覧に使う予約を読み込みました。'
  return view.count === 'length' && view.place === 'before' && !view.early
    ? 'SQLは1本です。length が予約を読み込み、一覧でも同じ結果を使いました。'
    : 'SQLは1本です。読み込んだ予約を、人数にも一覧にも使いました。'
}

export function castMeaning(input: string) {
  return (
    {
      '"7"': '文字列の "7" を、id カラムの型に合わせて整数の7に変換しました。',
      '"007"': '整数に変換すると、先頭の0はなくなります。"7" と同じ検索になります。',
      '"7x"': '先頭の数字だけを使い、後ろの x は無視しました。入力ミスに気づかないまま、IDが7のイベントが見つかります。',
      '"past"': '数字で始まらない文字列は、NULLとの比較になりました。= NULL に一致するレコードはないので、0件です。',
      '""': '空文字列もNULLとの比較になりました。結果は0件です。',
      nil: 'nil を渡すと IS NULL になります。値がNULLのレコードを検索する条件です。id カラムはNULLにならないので、0件です。',
      '7': '初めから整数なので、変換せずに使います。',
    } as Record<string, string>
  )[input]
}

export type TemplateView = { own: boolean; parent: boolean; format: 'html' | 'json' }
export function pickTemplate(view: TemplateView) {
  const found = data.templates.find(
    (t) => t.own === view.own && t.parent === view.parent && t.format === view.format,
  )
  if (!found) throw Error('ビューの記録が見つかりません。')
  return found
}
export function templateMeaning(view: TemplateView) {
  const { chosen, status } = pickTemplate(view)
  if (chosen === 'roster/show.html.erb')
    return view.parent
      ? 'ビューが2つあるときは、RosterController の名前に対応する app/views/roster を先に探します。'
      : 'RosterController の名前に対応する app/views/roster で見つかりました。'
  if (chosen)
    return 'app/views/roster にはないので、親クラスの MemberController に対応する app/views/member で見つかりました。'
  if (status === 204)
    return 'どの形式のビューもありません。画面を開くリクエストではないので、Railsはレスポンスボディのない204を返しました。例外は発生していません。'
  return view.format === 'json'
    ? 'HTMLのビューはありますが、JSONのビューがありません。リクエストの形式に合うビューがないので、406を返しました。'
    : 'ビューがどこにもありません。ブラウザで画面を開くリクエストなので、406を返しました。'
}
