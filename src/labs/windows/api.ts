import records from '../../../examples/public_api/records.json'

export const apiData = records

/* 同じ申し込みを画面とAPIから送る */
export const scenes = [
  { value: 'open', label: '空席がある' },
  { value: 'full', label: '満席' },
  { value: 'blank', label: '名前が空' },
  { value: 'again', label: 'もう一度送る' },
] as const
export type Scene = (typeof scenes)[number]['value']
export const pickAnswer = (scene: Scene, from: 'web' | 'api') => records.answers.find((a) => a.scene === scene && a.from === from)!
export const requestOf = (scene: Scene, from: 'web' | 'api') => {
  const name = scene === 'blank' ? '' : '森'
  return from === 'web'
    ? `POST /events/7/reservations\nCookie: （セッション）\nContent-Type: application/x-www-form-urlencoded\n\nauthenticity_token=（CSRFトークン）\nreservation[name]=${name}`
    : `POST /api/v1/events/7/reservations\nAuthorization: Bearer （トークン）\nContent-Type: application/json\n\n${JSON.stringify({ reservation: { email: 'mori@example.test', name } }, null, 2)}`
}
export function answerText(scene: Scene, from: 'web' | 'api') {
  const { status, reason, headers, body } = pickAnswer(scene, from)
  return [`${status} ${reason}`, ...headers.map(([k, v]) => `${k}: ${v}`), '', body.trim() || '（本文は空）'].join('\n')
}

/* トークンとイベントの組み合わせ */
export const tokens = [
  { value: 'fresh', label: '現在のトークン' },
  { value: 'none', label: 'トークンなし' },
  { value: 'wrong', label: '1文字違うトークン' },
  { value: 'old', label: '再発行する前のトークン' },
] as const
export type Token = (typeof tokens)[number]['value']
export const events = [
  { value: '7', label: '天体観測会（イベントID 7）' },
  { value: '8', label: '写真教室（イベントID 8）' },
] as const
export type EventId = (typeof events)[number]['value']
export const pickAccess = (kind: Token, event: EventId) => records.access.find((a) => a.kind === kind && String(a.event) === event)!
/** ステータスコードから、どこまで処理が進んだかを組み立てる。 */
export function accessSteps(kind: Token, event: EventId): string[][] {
  const { status, added } = pickAccess(kind, event)
  return [
    ['トークンで案内サイトを検索する', status === 401 ? '見つからない' : '市民講座の案内サイトが見つかった'],
    ['担当のイベントから検索する', status === 401 ? '実行していない' : status === 404 ? '担当のイベントにない' : `イベントID ${event}が見つかった`],
    ['予約の受付処理を呼び出す', added ? '森さんの予約を登録した' : '実行していない'],
  ]
}

/* レート制限 */
export const limits = [
  { value: 'address', label: 'IPアドレスごと' },
  { value: 'client', label: '案内サイトごと' },
] as const
export type Limit = (typeof limits)[number]['value']
export const pickLimit = (by: Limit) => records.limits.find((l) => l.by === by)!
const sites: Record<string, string> = { A: '市民講座の案内サイト', B: '学校の案内サイト' }
export const limitRows = (by: Limit) =>
  pickLimit(by).calls.map((c, i) => [`${i + 1}回目`, sites[c.who], c.address, String(c.status), c.wait ? c.wait + '秒' : ''])
export function describeLimit(by: Limit) {
  const stopped = pickLimit(by).calls.filter((c) => c.status === 429)
  if (!stopped.length) return 'どのリクエストも受け付けました。'
  return stopped.map((c) => `${pickLimit(by).calls.indexOf(c) + 1}回目に届いた${sites[c.who]}のリクエストに429を返しました。`).join('')
}

/* レスポンスの変更 */
export const changes = [
  { value: 'none', label: '変更しない' },
  { value: 'add', label: '項目を追加する' },
  { value: 'rename', label: '項目の名前を変える' },
  { value: 'type', label: 'idを文字列にする' },
  { value: 'wording', label: '説明の文を変える' },
  { value: 'newcode', label: 'エラーコードを増やす' },
] as const
export type Change = (typeof changes)[number]['value']
export const readers = [
  { value: 'by_code', label: '使う項目だけを読む' },
  { value: 'by_text', label: '全体が同じ形だと決めて読む' },
] as const
export type Reader = (typeof readers)[number]['value']
interface Shown {
  text?: string
  error?: string
}
export const pickChange = (change: Change) => records.changes.find((c) => c.change === change)!
export const shownBy = (change: Change, reader: Reader) => pickChange(change)[reader] as Shown[]
/** 案内サイトの画面に問題が出た場面。 */
export function broken(change: Change, reader: Reader) {
  return ['予約できたとき', 'エラーになったとき'].filter((_, i) => {
    const s = shownBy(change, reader)[i]
    return !!s.error || s.text === '予約番号 '
  })
}
