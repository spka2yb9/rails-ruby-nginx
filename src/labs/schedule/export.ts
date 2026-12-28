import type { Beat } from '../../components/Lab'
import cost from '../../../examples/booking_export/cost.json'
import records from '../../../examples/booking_export/records.json'

export const exportData = records
export const costData = cost
/** 出力する予約の件数と、1回に保存する件数 */
const TOTAL = 100_000
const PART = 10_000
export const comma = (n: number) => n.toLocaleString('ja-JP')

interface Result {
  /** 省くと、よい・悪いの色を付けない */
  good?: boolean
  text: string
}

/* CSVの出力 */
export const writers = [
  { value: 'joined', label: 'コンマでつなぐ' },
  { value: 'generated', label: 'CSV.generate_line' },
] as const
export type Writer = (typeof writers)[number]['value']
type Fields = (string | null)[]
interface Line {
  cells: { text: string; wrong: boolean }[]
  error?: string
}
const original = new Map<string | null, Fields>(records.small.generated.read.map(({ fields }) => [fields[0], fields]))
/** ファイルの中身と、1行ずつ読み直した値。元の値と違うセルに wrong を付ける。 */
export function pickSmall(writer: Writer): { text: string; columns: string[]; lines: Line[] } {
  const { text, read } = records.small[writer]
  const [head, ...rest] = read as { fields?: Fields; error?: string }[]
  return {
    text,
    columns: head.fields!.map(String),
    lines: rest.map(({ fields = [], error }) => ({
      cells: fields.map((value, i) => ({ text: value ?? '', wrong: original.get(fields[0])?.[i] !== value })),
      error,
    })),
  }
}
export const smallResult = (writer: Writer): Result =>
  pickSmall(writer).lines.some((l) => l.error || l.cells.some((c) => c.wrong))
    ? { good: false, text: '予約番号2は列がずれ、3はエラーになり、4は2行に分かれました。' }
    : { good: true, text: '4件とも、元の値のまま読み直せました。' }

/* 表計算ソフトでの表示 */
export const marks = [
  { value: 'without', label: '付けない' },
  { value: 'with', label: '付ける' },
] as const
export type Mark = (typeof marks)[number]['value']
export const guards = [
  { value: 'plain', label: 'そのまま' },
  { value: 'safe', label: 'タブを付ける' },
] as const
export type Guard = (typeof guards)[number]['value']
export const opens = [
  { value: 'click', label: 'ダブルクリック' },
  { value: 'import', label: 'テキストとして取り込む' },
] as const
export type Open = (typeof opens)[number]['value']
export interface Cell {
  text: string
  kind: 'text' | 'number' | 'link'
}
/** ダブルクリックで開いたときのセルの表示。Microsoftの資料にある変換だけを再現する。 */
export function cellOf(value: string): Cell {
  const link = /^=HYPERLINK\(.*,"(.*)"\)$/.exec(value)
  if (link) return { text: link[1], kind: 'link' }
  const date = /^(\d+)-(\d+)$/.exec(value)
  if (date) return { text: `${date[1]}月${date[2]}日`, kind: 'number' }
  if (!/^[+-]?\d+$/.test(value)) return { text: value, kind: 'text' }
  const number = Number(value)
  // 12桁以上の数は、指数の形で表示する。
  return { text: number < 1e11 ? String(number) : number.toExponential(5).replace('e', 'E'), kind: 'number' }
}
/** UTF-8のバイト列を、CP932として読んだときの文字 */
const garble = (text: string) => new TextDecoder('shift_jis').decode(new TextEncoder().encode(text))
export function pickSheet(mark: Mark, guard: Guard, open: Open) {
  const garbled = mark === 'without' && open === 'click'
  const label = (text: string): Cell => ({ text: garbled ? garble(text) : text, kind: 'text' })
  return {
    garbled,
    head: ['予約番号', '名前', '備考'].map(label),
    rows: records.cells[guard].map(({ text, value, same }) => {
      const [id, , , name] = text.replaceAll('"', '').split(',')
      const shown = open === 'click' ? cellOf(value) : { text: value, kind: 'text' as const }
      return { id, name: label(name), note: shown.kind === 'text' ? label(shown.text) : garbled && shown.kind === 'link' ? { ...shown, text: garble(shown.text) } : shown, value, same }
    }),
  }
}
export function sheetResult(mark: Mark, guard: Guard, open: Open): Result {
  const { garbled, rows } = pickSheet(mark, guard, open)
  if (garbled) return { good: false, text: '日本語が文字化けしています。' }
  const changed = rows.filter((r) => !r.same).length
  if (open === 'import')
    return changed
      ? { text: `見た目は元の値と同じですが、${changed}件の先頭にタブが入っています。` }
      : { good: true, text: '4件とも、元の値のまま表示されました。' }
  return changed
    ? { text: '数式は文字列として表示されました。先頭の0と日付は変わったままです。' }
    : { good: false, text: '3件の値が変わりました。4件目は、開くと名前を外部に送信するリンクです。' }
}

/* メモリと待ち時間 */
export const sizes = [1_000, 10_000, TOTAL].map((n) => ({ value: String(n), label: `${comma(n)}件` }))
const methods = { all: 'each', batches: 'find_each', stream: 'send_stream' } as const
export type Method = keyof typeof methods
export const pickCost = (size: string) =>
  (Object.keys(methods) as Method[]).map((way) => ({
    name: methods[way],
    ...cost.rows.find((r) => r.way === way && r.count === Number(size))!,
  }))
const round = (n: number) => Math.round(n * 100) / 100
export const timeRows = (size: string) =>
  pickCost(size).map(({ name, first, last }) => ({
    label: name,
    parts: [
      { name: '最初の1行が届くまで', value: first, tone: 2 as const },
      { name: '最後の行が届くまで', value: round(last - first), tone: 0 as const },
    ],
  }))
export const memoryRows = (size: string) =>
  pickCost(size).map(({ name, before, peak }) => ({
    label: name,
    parts: [
      { name: 'ダウンロードの前', value: before, tone: 0 as const },
      { name: '増えた分の最大値', value: peak - before, tone: 2 as const },
    ],
  }))
const longest = Math.max(...pickCost(String(TOTAL)).map((r) => r.last))
const largest = Math.max(...pickCost(String(TOTAL)).map((r) => r.peak))
/** 件数を変えても、棒の長さを同じ尺度で比べる。 */
export const scales = { time: longest, memory: largest }
export function costResult(size: string): Result {
  const [all, , stream] = pickCost(size)
  const gap = all.peak - stream.peak
  return {
    text: `最初の1行が届くまで、eachは${all.first}秒、send_streamは${stream.first}秒です。${gap ? `メモリの差は${gap}MBでした。` : 'メモリの最大値は同じでした。'}`,
  }
}
export const brokenRows = (Object.keys(methods) as Method[]).map((way) => {
  const { status, lines, exit } = records.broken[way]
  return [methods[way], String(status), lines ? `${comma(lines)}行（列名を含む）` : 'なし', String(exit)]
})

/* ジョブでの作成 */
export const outcomes = [
  { value: 'finished', label: '最後まで動く' },
  { value: 'failed', label: '例外が3回続く' },
  { value: 'killed', label: '強制終了される' },
  { value: 'resumed', label: '強制終了の後、タスクが再開する' },
] as const
export type Outcome = (typeof outcomes)[number]['value']
interface State {
  state: string
  written: number
  queued: number
  mails: number
  screen: string
}
const { asked, finished, failed } = records.job
const running = records.resume.scratch_KILL.stopped
const resumed = records.resume.scratch_KILL.finished
const steps: Record<Outcome, [Beat, State][]> = {
  finished: [
    [{ lane: 2, code: "state: 'finished'", text: 'ファイルをS3に保存し、メールを送る' }, finished],
  ],
  failed: [
    [{ lane: 2, code: "state: 'failed'", text: '保存先に書き込めない。1分おきのリトライも2回失敗する', state: 'refused' }, failed],
  ],
  killed: [
    [{ lane: 2, code: 'KILL', text: 'Sidekiqが強制終了される', state: 'refused' }, running],
    [{ lane: 0, text: '10分後に開いても、表示は変わらない', state: 'quiet' }, running],
  ],
  resumed: [
    [{ lane: 2, code: 'KILL', text: 'Sidekiqが強制終了される', state: 'refused' }, running],
    [{ lane: 2, code: 'booking_exports:resume', text: '10分間変わらない依頼を見つけ、もう一度エンキューする' }, { ...running, queued: 1 }],
    [{ lane: 2, code: "state: 'finished'", text: '最初から作り直し、ファイルをS3に保存する' }, resumed],
  ],
}
export function pickJob(outcome: Outcome) {
  const all: [Beat, State][] = [
    [{ lane: 1, code: 'BookingExport.request!', text: '依頼を保存し、ジョブをエンキューする' }, asked],
    [{ lane: 2, code: 'written: 40000', text: '4万件まで書き、件数を保存する' }, { ...running, queued: 0 }],
    ...steps[outcome],
  ]
  return { beats: all.map(([beat]) => beat), states: all.map(([, state]) => state) }
}
/** 記録した画面の文字から、見出しとリンクを除く。 */
export const screenText = (screen: string) => screen.replace(/^予約のCSV /, '').replace(/ ダウンロード$/, '')
export function jobResult(outcome: Outcome): Result {
  const { state, written } = pickJob(outcome).states.at(-1)!
  if (state === 'finished') return { good: true, text: 'ファイルが完成し、メールで通知しました。' }
  if (state === 'failed') return { good: false, text: '作成に失敗したことが、画面とデータベースに残りました。' }
  return { good: false, text: `「作成しています」のまま、${comma(written)}件から進みません。キューにもジョブがありません。` }
}

/* 途中からの再開 */
export const makes = [
  { value: 'scratch', label: '最初から作り直す' },
  { value: 'parts', label: '続きから作る' },
] as const
export type Make = (typeof makes)[number]['value']
export const halts = [
  { value: 'TERM', label: 'デプロイ（TERM）' },
  { value: 'KILL', label: '強制終了（KILL）' },
] as const
export type Halt = (typeof halts)[number]['value']
export type Block = 'kept' | 'lost' | 'none'
export function pickResume(make: Make, halt: Halt) {
  const { stopped, requeued, finished: end, file } = records.resume[`${make}_${halt}`]
  const blocks = (of: (n: number) => Block) => Array.from({ length: TOTAL / PART }, (_, i) => of(i))
  const done = stopped.read / PART
  return {
    first: blocks((i) => (i < stopped.parts ? 'kept' : i < done ? 'lost' : 'none')),
    second: blocks((i) => (i < stopped.parts ? 'none' : 'kept')),
    trigger: stopped.queued ? 'Sidekiqがジョブをキューに戻した' : requeued ? '定期実行のタスクが、10分後にエンキューした' : 'なし',
    read: end.read,
    extra: end.read - TOTAL,
    file,
  }
}
export function resumeResult(make: Make, halt: Halt): Result {
  const { read, extra } = pickResume(make, halt)
  return extra === 4 * PART
    ? { good: false, text: `${comma(read)}件を読みました。止まる前の${comma(extra)}件をやり直しています。` }
    : { good: true, text: `${comma(read)}件を読みました。${extra ? `やり直したのは${comma(extra)}件です。` : 'やり直した件数は0件です。'}` }
}

/* ダウンロードの権限 */
export const deliveries = [
  { value: 'mail', label: 'メールに7日間有効なURLを書く' },
  { value: 'page', label: '画面のボタンで権限を確認する' },
] as const
export type Delivery = (typeof deliveries)[number]['value']
export const openers = [
  { value: 'host', label: '担当の主催者' },
  { value: 'nobody', label: '転送された人' },
  { value: 'left', label: '担当を外れた主催者' },
  { value: 'late', label: '8日後の主催者' },
] as const
export type Opener = (typeof openers)[number]['value']
export const pickAccess = (delivery: Delivery, opener: Opener) => records.access[delivery][opener]
const refusals: Record<Opener, string> = {
  host: '',
  nobody: 'ログインしていないので、エラーを返す',
  left: '今は担当していないので、エラーを返す',
  late: 'ファイルを削除したので、エラーを返す',
}
export function accessBeats(delivery: Delivery, opener: Opener): Beat[] {
  const { status } = pickAccess(delivery, opener)
  const ok = status === 200
  if (delivery === 'mail')
    return [
      { lane: 0, code: 'GET /…/reservations.csv', text: 'メールに書かれたURLを開く' },
      { lane: 1, text: 'リクエストが届かないので、何も確認しない', state: 'quiet' },
      {
        lane: 2,
        code: `HTTP ${status}`,
        text: ok ? '署名と期限が正しいので、CSVを返す' : '期限が切れているので、エラーを返す',
        state: ok ? 'done' : 'refused',
      },
    ]
  const press: Beat = { lane: 0, code: 'GET /host/booking_exports/…/file', text: '画面の「ダウンロード」を押す' }
  if (!ok) return [press, { lane: 1, code: `HTTP ${status}`, text: refusals[opener], state: 'refused' }]
  return [
    press,
    { lane: 1, code: 'HTTP 302', text: 'ログインと今の担当を確認し、1分間有効なURLへリダイレクトする' },
    { lane: 2, code: `HTTP ${status}`, text: '署名と期限が正しいので、CSVを返す' },
  ]
}
export function accessResult(delivery: Delivery, opener: Opener): Result {
  const { csv } = pickAccess(delivery, opener)
  const who = openers.find((o) => o.value === opener)!.label
  if (opener === 'host') return { good: true, text: '担当の主催者がCSVをダウンロードできました。' }
  if (csv) return { good: false, text: `${who}も、CSVをダウンロードできました。` }
  return opener === 'late'
    ? { text: `${delivery === 'mail' ? 'URLの期限が切れた' : 'ファイルを削除した'}ので、ダウンロードできません。` }
    : { good: true, text: `${who}は、CSVをダウンロードできません。` }
}
