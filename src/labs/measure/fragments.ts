import records from '../../../examples/fragment_cache/records.json'

export const fragmentData = records

/* 60件のイベントの一覧 */
export const listWays = [
  { value: 'plain', label: '保存しない' },
  { value: 'each', label: '1枚ずつ読み取る' },
  { value: 'together', label: 'まとめて読み取る' },
  { value: 'whole', label: '一覧も保存する' },
  { value: 'final', label: '更新漏れを防ぐ' },
] as const
export type ListWay = (typeof listWays)[number]['value']
export const listChanges = [
  { value: 'none', label: 'なし' },
  { value: 'title', label: 'イベントの題' },
  { value: 'guide', label: '解説員の名前' },
  { value: 'deadline', label: '締め切りを過ぎた' },
] as const
export type ListChange = (typeof listChanges)[number]['value']
export interface ListView {
  way: ListWay
  change: ListChange
}
interface Seen {
  sql: number
  reads: number
  drawn: number[]
  milliseconds: number
  shown: string
  actual: string
  later: string[]
}
export const listOf = ({ way, change }: ListView) => records.lists[way][change] as Seen
export const ms = (way: ListWay, change: ListChange = 'none') => `${listOf({ way, change }).milliseconds}ミリ秒`
export const listRow = (view: ListView) => {
  const { sql, reads, drawn, milliseconds } = listOf(view)
  return [`${sql}本`, `${reads}回`, `${drawn.length}枚`, `${milliseconds}ミリ秒`]
}
const places: Record<Exclude<ListChange, 'none'>, string> = {
  title: 'イベント7の題',
  guide: 'イベント3の解説員',
  deadline: 'イベント1の受付',
}
export const shownRow = ({ way, change }: ListView) => {
  const { shown, actual } = listOf({ way, change })
  return change === 'none' ? undefined : [places[change], shown, actual]
}
export function describeList(view: ListView): { ok: boolean; text: string } {
  const { reads, drawn, shown, actual, later } = listOf(view)
  if (shown !== actual)
    return {
      ok: false,
      text:
        `「${actual}」と表示するはずのカードに、「${shown}」と表示しました。` +
        (later.length === 1 ? '一覧の有効期限が切れた1分後には、正しい表示に変わりました。' : ''),
    }
  const cards = drawn.length ? `${drawn.length}枚のカードを描画しました。` : 'カードは1枚も描画していません。'
  const read = reads > 1 && view.way === 'each' ? 'カード1枚ごとに、Redisから読み取っています。' : ''
  return { ok: true, text: cards + read + (view.change === 'none' ? '' : '変更した内容を、正しく表示しました。') }
}

/* 新旧のバージョンが同じキャッシュを使う */
export const deployWays = [
  { value: 'shape', label: '残席数の値の形' },
  { value: 'versioned', label: '値の形とキー' },
  { value: 'template', label: 'カードのビュー' },
  { value: 'helper', label: '日時のヘルパー' },
  { value: 'noted', label: 'ヘルパーとビュー' },
] as const
export type DeployWay = (typeof deployWays)[number]['value']
interface Turn {
  at: number
  server: string
  status: number
  error: string[] | null
  drawn: number
  sql: number
  shown: string[] | null
}
export const turnsOf = (way: DeployWay) => records.versions[way] as Turn[]
const cards = (way: DeployWay) => way !== 'shape' && way !== 'versioned'
/** 変更後のapp01が、変更前のHTMLを表示した。 */
const old = (way: DeployWay, t: Turn) => way === 'helper' && t.server === 'app01'
export const turnRows = (way: DeployWay) =>
  turnsOf(way).map((t) => [
    `${t.at}秒`,
    `${t.server}（変更${t.server === 'app01' ? '後' : '前'}）`,
    cards(way)
      ? t.drawn
        ? `${t.drawn}枚を描画して保存`
        : '保存済みのHTMLを使用'
      : t.sql > 1
        ? '予約を数えて保存'
        : '保存済みの値を使用',
    t.status === 200 ? (cards(way) ? t.shown![1].replace(/　解説員 [^　]*/, '') : t.shown![0]) : `${t.status}（エラー画面）`,
  ])
export const deployResults: Record<DeployWay, { ok: boolean; text: string }> = {
  shape: { ok: false, text: '相手のバージョンが保存した値を読み取ると、どちらのサーバーも500を返しました。' },
  versioned: { ok: true, text: 'キーが違うので、どちらのサーバーも、自分のバージョンが保存した値だけを読み取りました。' },
  template: { ok: true, text: 'ビューが違うとキーも変わります。app01は60枚を描画し直し、どちらのサーバーも自分のバージョンのカードを表示しました。' },
  helper: { ok: false, text: 'app01は、変更前に保存されたHTMLを使いました。曜日を足したのに、表示されていません。' },
  noted: { ok: true, text: 'ビューも変えるとキーが変わるので、app01は曜日の付いた日時を表示しました。' },
}
export const turnMarks = (way: DeployWay) => turnsOf(way).map((t) => (t.status === 200 && !old(way, t) ? 'good' : 'bad'))
/** ログに出力されるエラーの行 */
export const errorLine = (way: DeployWay, at: number) => turnsOf(way).find((t) => t.at === at)!.error!.join(' (') + ')'
