import records from '../../../examples/event_kinds/records.json'
import { lineCount, type Stat } from '../windows/trial'
import { compareRows, type Columns, type Tables } from './rows'

export const kindData = records
type Told = [text: string, tone: 'good' | 'bad']
interface Failure {
  class: string
  message: string
}
/** 行を変える操作の記録 */
interface Change {
  code: string
  before: Tables
  after: Tables
  value?: unknown
  error?: Failure
  errors?: string[]
}
export const raised = (e: Failure) => `${e.class} が発生しました`
const row = (tables: Tables, id: string) => tables.events.find((r) => r[0] === id)

/* 1つのテーブルに保存し、必須の項目を確認する */
export const guards = [
  { value: 'none', label: 'なし' },
  { value: 'model', label: 'バリデーション' },
  { value: 'check', label: 'バリデーションとCHECK制約' },
] as const
export type Guard = (typeof guards)[number]['value']
export const entries = [
  { value: 'blank', label: '参加URLを空にして登録する' },
  { value: 'good', label: '参加URLを入れて登録する' },
  { value: 'switch', label: '写真教室の種類だけを変える' },
] as const
export type Entry = (typeof entries)[number]['value']
export const pickGuard = (guard: Guard, entry: Entry) => ({
  columns: records.guards.columns as unknown as Columns,
  ...(records.guards.runs[guard][entry] as unknown as Change),
})
export function describeGuard(guard: Guard, entry: Entry): Told {
  const { error, errors, after } = pickGuard(guard, entry)
  if (error) return [`${raised(error)}。行は変わっていません。`, 'good']
  if (errors?.length) return [`保存されません。エラーは「${errors.join('、')}」です。`, 'good']
  if (entry === 'good') return ['オンライン開催を保存できました。', 'good']
  const url = row(after, entry === 'switch' ? '8' : '21')![5]
  return [`保存できましたが、join_url は${url === null ? ' NULL ' : '空文字'}です。参加する人にURLを案内できません。`, 'bad']
}

/* 種類ごとの文章を分ける */
export const ways = [
  { value: 'case', label: 'case で分ける' },
  { value: 'sti', label: '子クラスで分ける（STI）' },
] as const
export type Way = (typeof ways)[number]['value']
export const works = [
  { value: 'add', label: '出張の観測会を追加する' },
  { value: 'switch', label: '写真教室をオンラインに変える' },
  { value: 'link', label: '写真教室へのリンクを作る' },
] as const
export type Work = (typeof works)[number]['value']
type Tried = { value?: string | null; error?: Failure }
export function pickMessage(way: Way) {
  const run = records.messages[way]
  const call = (name: string) => (way === 'case' ? `${name}(event)` : `event.${name}`)
  const texts = run.texts as { join: Tried; reminder: Tried }
  return {
    texts: [
      { place: '募集ページ', call: call('how_to_join'), ...texts.join },
      { place: '前日のメール', call: call('reminder'), ...texts.reminder },
    ],
    switched: run.switched as unknown as Change & { columns: Columns },
    link: run.link as Tried,
  }
}
export function describeMessage(way: Way, work: Work): Told {
  const { texts, switched, link } = pickMessage(way)
  if (work === 'link') return link.error ? [`${raised(link.error)}。`, 'bad'] : [`リンク先は ${link.value} です。`, 'good']
  if (work === 'switch')
    return switched.errors!.length
      ? [`保存されません。エラーは${switched.errors!.map((e) => `「${e}」`).join('と')}です。`, 'good']
      : ['保存できましたが、join_url と recording_until は NULL のままです。', 'bad']
  const { error } = texts[1]
  return error
    ? [`前日のメールを作るときに、${raised(error)}。`, 'bad']
    : ['前日のメールは、案内が空欄のまま届きます。', 'bad']
}

/* 種類ごとのテーブルに分ける */
export const splits = [
  { value: 'has_one', label: 'has_one' },
  { value: 'delegated', label: 'delegated_type' },
] as const
export type Split = (typeof splits)[number]['value']
export const tasks = [
  { value: 'blank', label: '参加URLなしで保存する' },
  { value: 'list', label: '一覧を表示する' },
  { value: 'preload', label: 'includes を付けて一覧を表示する' },
  { value: 'delete', label: 'イベントを delete で削除する' },
] as const
export type Task = (typeof tasks)[number]['value']
export function pickSplit(split: Split, task: Task) {
  const { columns, runs } = records.details[split]
  // venue_details の行はどの操作でも変わらないので、実習には出さない。
  const { events, stream_details } = columns
  return {
    columns: { events, stream_details } as unknown as Columns,
    ...(runs[task] as unknown as Change & { sql: string[]; value?: [string, string][] }),
  }
}
export function describeSplit(split: Split, task: Task): Told {
  const { error, sql, value } = pickSplit(split, task)
  if (value) return [`${value.length}件の一覧に、SQLを${sql.length}回発行しました。`, sql.length > value.length ? 'bad' : 'good']
  if (error) return [`${raised(error)}。行は変わっていません。`, 'good']
  return ['イベントだけが削除され、オンライン星空案内の行が stream_details に残りました。', 'bad']
}

/* JSONカラムに保存する */
export const storages = [
  { value: 'columns', label: '種類ごとのカラム' },
  { value: 'json', label: 'JSONカラム' },
  { value: 'index', label: 'JSONカラムと生成カラム' },
] as const
export type Storage = (typeof storages)[number]['value']
export const jobs = [
  { value: 'fresh', label: '工作教室を登録する' },
  { value: 'typo', label: '項目名を打ち間違える' },
  { value: 'expired', label: '公開期限と日付を比べる' },
  { value: 'search', label: '公開中の録画を探す' },
] as const
export type Job = (typeof jobs)[number]['value']
export function pickStorage(storage: Storage, job: Job) {
  const { columns, runs } = records.storages[storage]
  const run = runs[job] as unknown as Partial<Change> & {
    code: string
    error?: Failure
    class?: string
    value?: string
    answer?: boolean
    found?: number
    read?: number
    sql?: string
  }
  return { columns: columns as unknown as Columns, ...run }
}
export function describeStorage(storage: Storage, job: Job): Told {
  const { error, class: kind, answer, found, read } = pickStorage(storage, job)
  if (error) return [`${raised(error)}。`, job === 'typo' ? 'good' : 'bad']
  if (job === 'fresh') return ['材料費と持ち物を保存できました。カラムは増やしていません。', 'good']
  if (job === 'typo') return ['綴りの違う join_ulr が保存され、参加URLは元のままです。', 'bad']
  if (job === 'expired') return [`値は ${kind} なので比べられます。結果は ${answer} です。`, 'good']
  return read! > found!
    ? [`${read!.toLocaleString()}件をすべて読み、${found}件が見つかりました。`, 'bad']
    : [`1,000件のうち${read}件を読み、${found}件が見つかりました。`, 'good']
}

/* 会場とオンラインの同時開催を追加する */
export const apps = [
  { value: 'enum', label: 'enum' },
  { value: 'sti', label: 'STI' },
  { value: 'has_one', label: 'has_one' },
  { value: 'delegated', label: 'delegated_type' },
  { value: 'json', label: 'JSONカラム' },
] as const
export type App = (typeof apps)[number]['value']
export const views = [
  { value: 'convert', label: '写真教室を同時開催に変える' },
  { value: 'diff', label: '変更したコード' },
  { value: 'wrong', label: '不正な値を保存する' },
] as const
export type View = (typeof views)[number]['value']
export const mistakes = [
  { value: 'place', label: '会場で開くのに、場所がない' },
  { value: 'url', label: 'オンラインで開くのに、参加URLがない' },
  { value: 'both', label: '同時開催なのに、参加URLがない' },
  { value: 'date', label: '録画の公開期限が「来週」' },
  { value: 'kind', label: '決めていない種類' },
  { value: 'detail', label: '種類ごとの情報が1つもない' },
] as const

/** 写真教室（イベントID 8）の行と、変わった行だけを残す。 */
function aboutPhoto({ columns, before, after }: Change & { columns: Columns }) {
  const tables = Object.entries(columns).map(([name, cols]) => {
    const key = name === 'events' ? 0 : cols.indexOf('event_id')
    const rows = compareRows(before[name], after[name]).filter((r) => r.state !== 'same' || r.cells[key]?.value === '8')
    const keep = (all: Tables) => all[name].filter((r) => rows.some((x) => x.id === r[0]))
    return { name, cols, before: keep(before), after: keep(after), moved: rows.some((r) => r.state !== 'same') }
  })
  // 行が変わったテーブルを先に並べる。
  const shown = tables.filter((t) => t.before.length || t.after.length).sort((a, b) => Number(b.moved) - Number(a.moved))
  return {
    columns: Object.fromEntries(shown.map((t) => [t.name, t.cols])) as Columns,
    before: Object.fromEntries(shown.map((t) => [t.name, t.before])) as Tables,
    after: Object.fromEntries(shown.map((t) => [t.name, t.after])) as Tables,
  }
}
export function pickChange(app: App) {
  const run = records.changes[app]
  const files = run.files as Stat[]
  const convert = run.convert as unknown as Change & { columns: Columns; shown: string; online: number[][] }
  const states = Object.keys(convert.columns).flatMap((t) => compareRows(convert.before[t], convert.after[t]).map((r) => r.state))
  const count = (state: string) => states.filter((s) => s === state).length
  const wrong = run.wrong as Record<string, Failure | 'saved' | 'none'>
  return {
    files,
    lines: lineCount(files),
    added: files.reduce((n, f) => n + f.added, 0),
    removed: files.reduce((n, f) => n + f.removed, 0),
    moved: run.moved,
    convert,
    photo: aboutPhoto(convert),
    rows: { added: count('added'), changed: count('changed'), removed: count('removed') },
    wrong: mistakes.map((m) => {
      const result = wrong[m.value]
      return { ...m, result, state: typeof result === 'string' ? result : ('refused' as const) }
    }),
  }
}
export const touched = ({ added, changed, removed }: { added: number; changed: number; removed: number }) =>
  [added && `追加${added}行`, changed && `変更${changed}行`, removed && `削除${removed}行`].filter(Boolean).join('、')
export function describeChange(app: App, view: View): [text: string, tone?: 'good' | 'bad'] {
  const { files, added, removed, rows, convert, wrong } = pickChange(app)
  if (view === 'diff') return [`${files.length}つのファイルで、${added}行を追加し、${removed}行を削除しました。`]
  if (view === 'convert') return [`写真教室の参加方法は「${convert.shown}」になりました。行の変化は、${touched(rows)}です。`, 'good']
  const possible = wrong.filter((w) => w.state !== 'none')
  const refused = possible.filter((w) => w.state === 'refused')
  return refused.length === possible.length
    ? [`起こりうる${possible.length}通りを、MySQLがすべて拒否しました。`, 'good']
    : [`起こりうる${possible.length}通りのうち、MySQLが${refused.length}通りを拒否しました。`, 'bad']
}
