import records from '../../../examples/feature_flag/records.json'
import type { BarRow, Beat } from '../../components/Lab'

export const flagData = records

/* 公開の切り替え方。3つのPumaを順に更新し、手順ごとに申し込み画面を開いた */
export const switches = [
  { value: 'none', label: 'フラグなし' },
  { value: 'env', label: '環境変数' },
  { value: 'table', label: 'DBのテーブル' },
] as const
export type Switch = (typeof switches)[number]['value']
type Move = Pick<Beat, 'lane' | 'text' | 'code'>
const update = (percentage: number) => `UPDATE features SET percentage = ${percentage} WHERE name = 'car_visit'`
const moves: Record<Switch, Record<string, Move>> = {
  none: {
    deploy_first: { lane: 0, text: '新しいバージョンに、app01を更新した' },
    deploy_rest: { lane: 0, text: 'app02とapp03を更新した' },
    back_first: { lane: 1, text: '表示をやめるため、app01を前のバージョンに戻した' },
    back_rest: { lane: 1, text: 'app02とapp03を前のバージョンに戻した' },
  },
  env: {
    deploy_first: { lane: 0, text: '新しいバージョンに、app01を更新した' },
    deploy_rest: { lane: 0, text: 'app02とapp03を更新した' },
    open_first: { lane: 1, code: 'FEATURE_CAR_VISIT=on', text: '設定を変え、app01を再起動した' },
    open_rest: { lane: 1, code: 'FEATURE_CAR_VISIT=on', text: '設定を変え、app02とapp03を再起動した' },
    close_first: { lane: 1, code: 'FEATURE_CAR_VISIT=off', text: '設定を戻し、app01を再起動した' },
    close_rest: { lane: 1, code: 'FEATURE_CAR_VISIT=off', text: '設定を戻し、app02とapp03を再起動した' },
  },
  table: {
    deploy_first: { lane: 0, text: '新しいバージョンに、app01を更新した' },
    deploy_rest: { lane: 0, text: 'app02とapp03を更新した' },
    open: { lane: 1, code: update(100), text: '1行を更新した。再起動はしていない' },
    close: { lane: 1, code: update(0), text: '1行を更新した。再起動はしていない' },
  },
}
/** 手順と、その直後に各サーバーの画面へチェックボックスが出たか。fleet の先頭は、始める前の状態 */
const trace = (steps: { step: string; fields: boolean[] }[], move: Record<string, Move>) => ({
  beats: steps.slice(1).map(({ step }): Beat => move[step]),
  fleet: steps.map((s) => s.fields),
})
export const switchTrace = (way: Switch) => trace(records[way], moves[way])
export const describeSwitch: Record<Switch, string> = {
  none: '更新したサーバーから順に表示されました。やめるときも、前のバージョンに戻すデプロイが必要です。',
  env: 'デプロイしただけでは表示されません。公開と停止のたびに再起動が必要で、その間はサーバーによって画面が違います。',
  table: '1行を更新すると、3台とも次のリクエストから変わりました。デプロイも再起動もしていません。',
}

/* 公開する相手。会員100人が5回ずつ画面を開いた */
export const methods = [
  { value: 'rand', label: 'rand' },
  { value: 'member', label: '会員IDから計算' },
  { value: 'flipper', label: 'Flipper' },
] as const
export const audiences = [
  { value: 'hosts', label: '主催者だけ' },
  { value: '10', label: '10%' },
  { value: '50', label: '50%' },
  { value: '100', label: '全員' },
] as const
export type Method = (typeof methods)[number]['value']
export type Audience = (typeof audiences)[number]['value']
export const guests = [
  { id: 3, name: '森さん' },
  { id: 1, name: '伊藤さん' },
  { id: 2, name: '青木さん' },
]
/** 画面を開いた回（1〜5）ごとに、チェックボックスを表示した会員のID */
export function shownTo(method: Method, audience: Audience, open: number): number[] {
  if (audience === 'hosts') return records[method].hosts
  const opens = records[method][audience]
  return opens[open - 1] ?? opens[0]
}
const everyOpen = [1, 2, 3, 4, 5]
export const guestRows = (method: Method, audience: Audience) =>
  guests.map(({ id, name }) => [
    `${name}（会員ID ${id}）`,
    ...everyOpen.map((open) => (shownTo(method, audience, open).includes(id) ? '表示' : '−')),
  ])
export function describeAudience(method: Method, audience: Audience) {
  const opens = everyOpen.map((open) => shownTo(method, audience, open))
  if (audience === 'hosts') return `主催者（会員ID ${opens[0][0]}）の${opens[0].length}人だけに表示しました。3つの決め方で結果は同じです。`
  if (audience === '100') return '5回とも、100人全員に表示しました。3つの決め方で結果は同じです。'
  const always = opens[0].filter((id) => opens.every((o) => o.includes(id))).length
  if (method === 'rand') return `表示した人数は${opens.map((o) => `${o.length}人`).join('、')}と変わり、5回とも表示した会員は${always}人でした。`
  const first = shownTo(method, '10', 1)
  const kept = first.every((id) => opens[0].includes(id))
  return `5回とも同じ${always}人に表示しました。${audience === '50' && kept ? `10%のときに表示した${first.length}人も、全員含まれています。` : ''}`
}

/* 公開を止めた後の3つの場面 */
export const scenes = [
  { value: 'cache', label: 'フラグのキャッシュ' },
  { value: 'form', label: '開いたままの画面' },
  { value: 'job', label: '待っているジョブ' },
] as const
export const codes = [
  { value: 'before', label: '直す前' },
  { value: 'after', label: '直した後' },
] as const
export type Scene = (typeof scenes)[number]['value']
export type Code = (typeof codes)[number]['value']
const result = (code: Code) => records[`stop_${code}`]
/** 3台が値を読み取ったのは、止める45秒前、25秒前、5秒前 */
export const cacheRows = (code: Code): BarRow[] =>
  Object.entries(result(code).cache).map(([name, value], i) => ({
    label: name,
    parts: [{ name: '表示していた時間', value, tone: 4 }],
    note: code === 'before' ? `止める${45 - i * 20}秒前に読み取った値を使い続けた` : 'リクエストのたびに読み取った',
  }))
const stopped: Beat = { lane: 0, code: update(0), text: '公開を止めた' }
const booked = (page: string) => page.match(/予約番号\d+/)![0]
export function stopBeats(scene: Exclude<Scene, 'cache'>, code: Code): Beat[] {
  if (scene === 'form') {
    const { sent } = result(code).form
    const start: Beat[] = [
      { lane: 1, text: '申し込み画面を開いた。「車で来場する」が表示されている' },
      stopped,
      { lane: 1, text: 'チェックを入れて「申し込む」を押した' },
    ]
    if (code === 'before')
      return [...start, { lane: 2, code: `${sent.status} Found`, text: `${booked(sent.page)}で予約を保存した。チェックは保存していない`, state: 'refused' }]
    const { again } = records.stop_after.form
    return [
      ...start,
      { lane: 2, code: `${sent.status} Unprocessable Content`, text: '予約は保存せず、「駐車場の案内は受け付けを停止しました」と表示した' },
      { lane: 1, text: 'チェックボックスのない画面から、もう一度申し込んだ' },
      { lane: 2, code: `${again.status} Found`, text: `${booked(again.page)}で予約を保存した` },
    ]
  }
  const { mails } = result(code).job
  return [
    { lane: 1, text: 'チェックを入れて申し込んだ。完了画面に「駐車場の地図をメールで送ります」と表示された' },
    { lane: 2, code: 'ParkingGuideJob', text: 'キューに入り、順番を待っている' },
    stopped,
    mails.length
      ? { lane: 2, code: 'ParkingGuideJob', text: `「${mails[0]}」を送信した` }
      : { lane: 2, code: 'ParkingGuideJob', text: 'フラグがオフなので、メールを送らずに終わった', state: 'refused' },
  ]
}
export function describeStop(scene: Scene, code: Code) {
  const before = code === 'before'
  if (scene === 'cache')
    return before
      ? `止めた後も、app03は${records.stop_before.cache.app03}秒間表示していました。その間は、開くサーバーによって画面が違います。`
      : '3台とも、止めた直後のリクエストから表示しなくなりました。'
  if (scene === 'form')
    return before
      ? '予約のcar_visitはfalseです。チェックを外したことは、画面のどこにも表示していません。'
      : '案内を受け付けていないことを伝え、森さんが選び直してから予約を保存しました。'
  return before
    ? '完了画面に「地図をメールで送ります」と表示したのに、送ったメールは0通です。'
    : '止める前に申し込んだ森さんには、完了画面のとおりに地図を送りました。'
}

/* 全員に公開した後、フラグを削除する順番 */
export const orders = [
  { value: 'row_first', label: '行を先に削除' },
  { value: 'code_first', label: 'コードを先に更新' },
] as const
export type Order = (typeof orders)[number]['value']
const removal: Record<string, Move> = {
  delete: { lane: 1, code: "DELETE FROM features WHERE name = 'car_visit'", text: '行を削除した' },
  deploy_first: { lane: 0, text: 'フラグを確認しないバージョンに、app01を更新した' },
  deploy_rest: { lane: 0, text: 'app02とapp03を更新した' },
}
export const removalTrace = (order: Order) => trace(records[order], removal)
export const describeOrder: Record<Order, string> = {
  row_first: '行を削除してから更新が終わるまで、チェックボックスが表示されないサーバーがありました。',
  code_first: '更新の途中も、行を削除した後も、3台ともチェックボックスを表示していました。',
}

/** フラグを削除する差分のうち、コントローラーと申し込み画面の部分 */
export const removalPatch = records.cleanup
  .split(/^(?=diff --git)/m)
  .filter((part) => part.includes('b/app/'))
  .join('')

/** RSpecの出力から、失敗の説明の部分だけを取り出す */
export const failure = (output: string) =>
  output.slice(output.indexOf('Failures:'), output.indexOf('Failed examples:')).trimEnd()
