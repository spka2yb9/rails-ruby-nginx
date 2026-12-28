import records from '../../../examples/roster_import/records.json'

export const rosterData = records

/* 名簿のCSVの読み方 */
export const sheets = [
  { value: 'plain', label: 'メールアドレスと名前だけ' },
  { value: 'quoted', label: '名前にコンマを含む' },
  { value: 'bom', label: '先頭にBOMがある' },
  { value: 'cp932', label: 'CP932で保存した' },
] as const
export type Sheet = (typeof sheets)[number]['value']
export const ways = [
  { value: 'split', label: 'コンマで分割する' },
  { value: 'csv', label: 'CSVライブラリで読む' },
  { value: 'text', label: '文字コードをそろえてから読む' },
] as const
export type Way = (typeof ways)[number]['value']
export const sheetNotes: Record<Sheet, string> = {
  plain: 'UTF-8で保存されています。',
  quoted: 'UTF-8で保存されています。コンマを含む名前は " で囲まれています。',
  bom: 'UTF-8で保存されています。email の前にBOMというデータがありますが、画面には表示されません。',
  cp932: 'CP932で保存されています。下の表示は読めるようにUTF-8に変換したものです。',
}
export const pickReading = (sheet: Sheet, way: Way) => records.readings.find((r) => r.file === sheet && r.way === way)!
const cell = (v: string | null | undefined) => v ?? 'nil'
export function readingRows(sheet: Sheet, way: Way) {
  const { rows } = pickReading(sheet, way)
  return (rows ?? []).map((r) => [cell(r[0]), r.length > 1 ? cell(r[1]) : 'nil', r.slice(2).join('、') || 'なし'])
}
export function describeReading(sheet: Sheet, way: Way) {
  const { rows, error } = pickReading(sheet, way)
  if (error) return { good: false, text: `読み取りに失敗しました。${error}` }
  if (JSON.stringify(rows) === JSON.stringify(pickReading(sheet, 'text').rows))
    return { good: true, text: '2人分のメールアドレスと名前を読み取れました。' }
  return {
    good: false,
    text: rows!.some((r) => r[0] === null)
      ? 'email の列が見つからず、メールアドレスが nil になりました。'
      : '名前が途中で切れ、余分な列ができました。',
  }
}

/* 添付ファイルを開ける人 */
export const urls = [
  { value: 'own', label: '権限を確認するURL' },
  { value: 'standard', label: 'Active StorageのURL' },
  { value: 'off', label: 'Active StorageのURLを作らない' },
] as const
export type Url = (typeof urls)[number]['value']
const people: [string, string][] = [
  ['host', '写真教室の主催者'],
  ['other', '天体観測会の主催者'],
  ['guest', '参加者の森さん'],
  ['nobody', 'ログインしていない人'],
]
export const pickDownloads = (url: Url) =>
  people.map(([who, name]) => ({
    name,
    ...records.downloads.find((d) => d.who === who && d.url === (url === 'own' ? 'own' : 'standard') && d.draw === (url !== 'off'))!,
  }))

/* アップロードされたファイルのバリデーション */
export const arrivals = [
  { value: 'good', label: '正しいCSV' },
  { value: 'big', label: '大きなCSV' },
  { value: 'image', label: '画像' },
  { value: 'book', label: 'Excelのブック' },
  { value: 'header', label: '列名が違うCSV' },
  { value: 'excel_type', label: 'Content-Typeが違うCSV' },
] as const
export type Arrival = (typeof arrivals)[number]['value']
export const pickCheck = (file: Arrival) => records.checks.find((c) => c.file === file)!
export const sizeOf = (bytes: number) => (bytes < 1024 * 1024 ? bytes.toLocaleString('ja-JP') + 'バイト' : (bytes / 1024 / 1024).toFixed(1) + 'MB')

/* 登録する範囲 */
export interface Line {
  line: number
  email: string
  name: string
  state: string
  reason: string | null
}
export const reasons: Record<string, string> = {
  no_account: 'このメールアドレスの会員がいません',
  blank_name: '名前がありません',
  already_booked: 'すでに予約があります',
  full: '満席です',
}
export const lineState = (r: Line) =>
  r.state === 'booked' ? '登録済み' : r.state === 'pending' ? '未登録' : 'エラー　' + reasons[r.reason!]
export const lineRows = (rows: Line[]) => rows.map((r) => [String(r.line), r.email.split('@')[0], r.name || '（空）', lineState(r)])

export const modes = [
  { value: 'each', label: '1行ずつコミットする' },
  { value: 'all', label: '1行でもエラーなら全体をロールバックする' },
] as const
export type Mode = (typeof modes)[number]['value']
export const cases = [
  { value: 'wrong', label: '2行に誤りがある' },
  { value: 'short', label: '1席足りない' },
  { value: 'taken', label: '本人が先に申し込んでいる' },
  { value: 'clean', label: '誤りがない' },
] as const
export type Case = (typeof cases)[number]['value']
export const pickImport = (way: Mode, scene: Case) => records.imports.find((i) => i.way === way && i.scene === scene)!

/** インポートが終わった後、主催者に表示する文。 */
export function report(rows: Line[]) {
  const count = (state: string) => rows.filter((r) => r.state === state).length
  const refused = rows.filter((r) => r.state === 'refused')
  const reason = (particle: string) => refused.map((r) => `${r.line}行目${particle}「${reasons[r.reason!]}」`).join('、')
  if (refused.length && !count('booked')) return reason('が') + `のため、${rows.length}行とも登録していません。`
  const head = `${rows.length}行のうち${count('booked')}行を登録しました。`
  if (!refused.length) return count('pending') ? head + `${count('pending')}行はまだ登録していません。` : `${rows.length}行とも登録しました。`
  return head + reason('は') + 'のため登録できませんでした。'
}

/* もう一度インポートする */
export const retries = [
  { value: 'roster', label: '同じファイルを送る' },
  { value: 'fixed', label: '修正した名簿を全員分送る' },
  { value: 'rest', label: '修正した2行だけを送る' },
  { value: 'resume', label: '途中で止まったインポートを再開する' },
] as const
export type Retry = (typeof retries)[number]['value']
export const pickRetry = (way: Mode, file: Retry) => records.again.find((i) => i.way === way && i.file === file)!
export const missing = (booked: string[]) => ['伊藤', '青木 葵', '森', '高橋', '小林'].filter((n) => !booked.includes(n))
