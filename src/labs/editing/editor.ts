import data from '../../../examples/event_editor/records.json'

/** 1回のリクエスト。handled は、_method を読んだ後のメソッドとパス。 */
export interface Trip {
  sent: string
  fields?: string[][]
  handled: string
  action: string
  sql: string[]
  status: number
  location?: string
  /** 発生した例外のクラスとメッセージ */
  error?: string[]
  screen?: string
}
export const editorData = data

const statuses: Record<number, string> = {
  200: '200 OK',
  303: '303 See Other',
  422: '422 Unprocessable Content',
  500: '500 Internal Server Error',
}
export const statusText = (t: Trip) => statuses[t.status] + (t.location ? '\nLocation: ' + t.location : '')
export const pathOf = (t: Trip) => t.sent.split(' ')[1]
/** 隠しフィールド _method の値。フォームに無ければ undefined */
export const methodField = (t: Trip) => t.fields?.find(([name]) => name === '_method')?.[1]
/** BEGIN と COMMIT を除いたSQL */
export const queries = (t: Trip) => t.sql.filter((q) => !/^(BEGIN|COMMIT|ROLLBACK)$/.test(q))
export const lastOf = (trips: Trip[]) => trips[trips.length - 1]

/* 主催者が行う7つの操作 */
export const operations = [
  { value: 'index', label: '一覧' },
  { value: 'show', label: '募集ページ' },
  { value: 'edit', label: '編集画面' },
  { value: 'update', label: '更新' },
  { value: 'new', label: '新規作成画面' },
  { value: 'create', label: '作成' },
  { value: 'destroy', label: '削除' },
] as const
export type Operation = (typeof operations)[number]['value']
export const pickOperation = (op: Operation): Trip[] => data.operations[op]
export const operationNote: Record<Operation, string> = {
  index: '開始日時の早い順に、2つのイベントが並んでいます。天体観測会の終了は間違った20:00のままです。',
  show: '一覧でイベント名を押し、天体観測会だけを表示しました。',
  edit: '募集ページで「編集」を押しました。入力欄には保存されている値が入っています。',
  update: '終了日時を21:00に変えて「更新する」を押しました。募集ページを開き直し、直した時刻を表示しています。',
  new: '「新規作成」を押しました。空の入力欄を表示するだけなので、SQLは発行されていません。',
  create: '秋の写真教室の値を入力して「作成する」を押しました。ID 9の行が追加されました。',
  destroy: '秋の写真教室の削除画面で「削除する」を押しました。ID 9の行を削除し、一覧へ戻りました。',
}

/* フォームの画面と入力 */
export const formScreens = [
  { value: 'new', label: '新規作成' },
  { value: 'edit', label: '編集' },
] as const
export type FormScreen = (typeof formScreens)[number]['value']
export const inputs = [
  { value: 'ok', label: '正しく入力' },
  { value: 'blank', label: 'イベント名を空にする' },
  { value: 'order', label: '終了を開始より前にする' },
] as const
export type Input = (typeof inputs)[number]['value']
export const pickForm = (screen: FormScreen, input: Input): Trip[] => data.forms[screen].runs[input]
/** フォームの開始タグと、入力欄に最初から入っていた値、送信した値。CSRFトークンとボタンは省く。 */
export function formFields(screen: FormScreen, input: Input) {
  const { html } = data.forms[screen]
  const rows = pickForm(screen, input)[0]
    .fields!.filter(([name]) => name !== 'authenticity_token' && name !== 'commit')
    .map(([name, sent]) => {
      const tag = html.find((l) => l.includes(`name="${name}"`))!
      return { name, first: tag.match(/ value="([^"]*)"/)?.[1] ?? '', sent }
    })
  return { tag: html[0], rows }
}
/** フォームのHTMLから、2つの書き方の比較に使わない行を省く。 */
export const keyLines = (html: string[]) =>
  html.filter((l) => !/<label|starts_at|ends_at/.test(l)).map((l) => (l.includes('capacity') ? '  …' : l))
export function describeForm(screen: FormScreen, input: Input) {
  const word = screen === 'new' ? 'INSERT' : 'UPDATE'
  if (input !== 'ok') return `${word} は発行されていません。入力した値とエラーを、同じ画面に表示しています。`
  return screen === 'new'
    ? 'INSERT でID 9の行を追加し、募集ページへ移動しました。'
    : '値が変わった終了日時だけを UPDATE し、募集ページへ移動しました。'
}

/** 持ち物の値が保存されなかったときのログ。長い Parameters の行は途中で改行する。 */
export const missedLog = data.item.params.log
  .join('\n')
  .replace(/ ("event"|"commit") =>/g, '\n  $1 =>')
  .replace(' "ends_at"', '\n    "ends_at"')

/* flash と flash.now */
export const outcomes = [
  { value: 'saved', label: '保存できた' },
  { value: 'failed', label: '保存できなかった' },
] as const
export type Outcome = (typeof outcomes)[number]['value']
export const flashWays = [
  { value: 'flash', label: 'flash' },
  { value: 'now', label: 'flash.now' },
] as const
export type FlashWay = (typeof flashWays)[number]['value']
export const pickFlash = (outcome: Outcome, way: FlashWay) => data.flash[outcome][way]
/** 通知が出た画面。直後の画面、次の画面の順 */
export const noticed = (outcome: Outcome, way: FlashWay) =>
  pickFlash(outcome, way).screens.map((html) => /role="(status|alert)"/.test(html))
export function describeFlash(outcome: Outcome, way: FlashWay) {
  const [now, next] = noticed(outcome, way)
  if (now && next) return 'エラーの通知が、次に開いた一覧にも残っています。'
  return now ? '通知は送信した直後の画面にだけ表示されました。' : '通知はどちらの画面にも表示されませんでした。'
}

/* ja.yml に書いた項目 */
export const localeParts = [
  { value: 'names', label: '項目名' },
  { value: 'errors', label: 'エラーメッセージ' },
  { value: 'buttons', label: 'ボタン' },
  { value: 'formats', label: '日時の書式' },
] as const
export type LocalePart = (typeof localeParts)[number]['value']
export function pickLocale(kept: Set<LocalePart>): { form: string; page: Trip } {
  const key = localeParts.slice(0, 3).map((p) => (kept.has(p.value) ? '1' : '0')).join('') as keyof typeof data.locale.forms
  const page = data.locale.pages[kept.has('formats') ? '1' : '0']
  return { form: data.locale.forms[key], page: { sent: 'GET /events/7', handled: '', action: '', sql: [], ...page } }
}
const lacking: Record<LocalePart, string> = {
  names: '項目名が英語になりました。',
  errors: 'エラーメッセージが Translation missing に変わりました。',
  buttons: 'ボタンの文字が英語になりました。',
  formats: '募集ページは例外が発生し、500になりました。',
}
export const describeLocale = (kept: Set<LocalePart>) =>
  localeParts.filter((p) => !kept.has(p.value)).map((p) => lacking[p.value]).join('') || 'どちらの画面も日本語で表示されました。'

/* イベントを消す方法 */
export const targets = [
  { value: '9', label: '予約なし' },
  { value: '7', label: '予約2件' },
] as const
export type Target = (typeof targets)[number]['value']
export const removals = [
  { value: 'none', label: 'dependent なし' },
  { value: 'destroy', label: ':destroy' },
  { value: 'restrict', label: ':restrict_with_error' },
  { value: 'call_off', label: '中止にする' },
] as const
export type Removal = (typeof removals)[number]['value']
export const pickRemoval = (way: Removal, target: Target) =>
  data.removal[way][target] as { trips: Trip[]; events: (string | number | null)[][]; reservations: (string | number)[][] }
export function describeRemoval(way: Removal, target: Target) {
  const { trips, events, reservations } = pickRemoval(way, target)
  const left = reservations.filter((r) => r[1] === Number(target)).length
  if (way === 'call_off') return '行は残したまま、中止にした日時だけを保存しました。'
  if (events.some((e) => e[0] === Number(target)))
    return trips[0].status === 500
      ? `外部キー制約のエラーで500になりました。イベントと予約${left}件は残っています。`
      : `削除せずに理由を表示しました。イベントと予約${left}件は残っています。`
  return target === '7' ? 'イベントと一緒に、参加者の予約2件も削除されました。' : 'イベントの行だけが削除されました。'
}
