import records from '../../../examples/page_script/records.json'
import type { Stat } from '../windows/trial'

export const scriptData = records

/** 開発者ツールのConsoleに出た文。HTTPのエラーを伝える行は、ステータスコードを別に表示するので除く。 */
const consoleOf = (lines: string[]) => lines.filter((l) => !l.startsWith('Failed to load resource')).join('\n')

/* JavaScriptの読み込み方 */
export const ways = [
  { value: 'plain', label: 'headに通常のscript' },
  { value: 'module', label: 'type="module"' },
  { value: 'unpinned', label: 'importmap（pinなし）' },
  { value: 'importmap', label: 'importmap（pinあり）' },
] as const
export type Way = (typeof ways)[number]['value']
export const pickLoad = (way: Way) => {
  const { head, files, console, before, after } = records.loading.ways[way]
  return {
    head: head.join('\n'),
    files: files.filter((f) => f.type === 'Script').map((f) => [f.path, String(f.status)]),
    console: consoleOf(console),
    before,
    after,
  }
}
export const pinRows = Object.entries(records.pins_before.imports).map(([name, before]) => {
  const after = (records.pins_after.imports as Record<string, string>)[name]
  return [name + '.js', before, after === before ? '変わらない' : after]
})

/* 申し込みを送る */
export const codes = [
  { value: 'v1', label: '最初のコード' },
  { value: 'v2', label: 'トークンを追加' },
  { value: 'final', label: '結果も確認' },
] as const
export type Code = (typeof codes)[number]['value']
export const states = [
  { value: 'active', label: 'ログイン中' },
  { value: 'expired', label: 'ログインの期限切れ' },
  { value: 'full', label: '満席' },
] as const
export type State = (typeof states)[number]['value']
const sent = { v1: records.sending_v1, v2: records.sending_v2, final: records.sending_final }
export function pickSend(code: Code, state: State) {
  const { arrived, received, message, console, names } = sent[code][state]
  const ok = received.status >= 200 && received.status < 300
  const booked = names.some((n) => n.name === '青木 葵')
  return {
    arrived: arrived.map((r) => [`${r.method} ${r.path}`, r.cookie ? 'あり' : 'なし', r.csrf ? 'あり' : 'なし', String(r.status)]),
    received: `response.status  ${received.status}\nresponse.ok      ${ok}\nContent-Type     ${received.mime}`,
    message,
    console: consoleOf(console),
    booked,
    /** 画面の表示と、予約の有無が合っているか */
    honest: message.includes('受け付けました') === booked && message !== '',
  }
}
export function describeSend(code: Code, state: State) {
  const { message, booked } = pickSend(code, state)
  const fact = booked ? '青木さんの予約は登録されました。' : '青木さんの予約は登録されていません。'
  return `${fact}画面には${message ? `「${message}」と表示されました。` : '何も表示されませんでした。'}`
}

/* 名前を表示する */
export const writers = [
  { value: 'html', label: 'innerHTML' },
  { value: 'text', label: 'textContent' },
] as const
export type Writer = (typeof writers)[number]['value']
export const guests = [
  { value: 'plain', label: '青木 葵' },
  { value: 'script', label: '<script>を含む' },
  { value: 'image', label: '<img>を含む' },
] as const
export type Guest = (typeof guests)[number]['value']
export function pickName(writer: Writer, guest: Guest) {
  const { name, html, text, title } = (writer === 'html' ? records.names_html : records.names_text)[guest]
  return { name, html, text, title, ran: title !== '予約の名簿' }
}

/* 別のオリジンから呼び出す */
export const asks = [
  { value: 'read', label: '残席数のGET' },
  { value: 'write', label: '申し込みのPOST' },
] as const
export type Ask = (typeof asks)[number]['value']
export const policies = [
  { value: 'none', label: '設定なし' },
  { value: 'read', label: '残席数のGETだけ' },
  { value: 'write', label: 'APIのPOSTも許可' },
] as const
export type Policy = (typeof policies)[number]['value']
const crossed = { none: records.cross_none, read: records.cross_read, write: records.cross_write }
interface Arrival {
  method: string
  path: string
  status: number
  origin: string
  bearer: boolean
  ask_method?: string
  ask_headers?: string
}
export const pickCross = (ask: Ask, policy: Policy) => {
  const { arrived, headers, text, console } = crossed[policy][ask]
  return {
    arrived: arrived as Arrival[],
    headers: headers as Record<string, Record<string, string>>,
    text,
    console: consoleOf(console),
  }
}
/** Chromeと予約アプリの間のやり取りと、レスポンスを受け取ったChromeの判断 */
export function exchanges(ask: Ask, policy: Policy) {
  const { arrived, headers } = pickCross(ask, policy)
  return arrived.map((r) => {
    const allowed = ['origin', 'methods', 'headers']
      .map((key) => ['access-control-allow-' + key, headers[r.method]?.['access-control-allow-' + key]])
      .filter(([, value]) => value)
    const asking = r.method === 'OPTIONS'
    return {
      request: [
        `${r.method} ${r.path}`,
        `Origin: ${r.origin}`,
        ...(asking ? [`Access-Control-Request-Method: ${r.ask_method}`, `Access-Control-Request-Headers: ${r.ask_headers}`] : []),
        ...(r.bearer ? ['Authorization: Bearer （トークン）'] : []),
      ],
      response: [String(r.status), ...(allowed.length ? allowed.map(([name, value]) => `${name}: ${value}`) : ['（許可のヘッダーなし）'])],
      allowed: allowed.length > 0,
      verdict: asking
        ? allowed.length
          ? 'POSTを送る'
          : 'POSTを送らない'
        : allowed.length
          ? 'JavaScriptに渡す'
          : 'JavaScriptに渡さない',
    }
  })
}
export function describeCross(ask: Ask, policy: Policy) {
  const { arrived, text } = pickCross(ask, policy)
  if (text) return `案内サイトの画面に「${text}」と表示されました。`
  return arrived.at(-1)!.method === 'GET'
    ? '予約アプリは200を返しましたが、案内サイトのJavaScriptは残席数を読めませんでした。'
    : '予約アプリに届いたのはOPTIONSだけです。POSTは届かず、予約も登録されていません。'
}

/* 更新の受け取り方 */
export const channels = [
  { value: 'poll', label: 'ポーリング' },
  { value: 'stream', label: 'SSE' },
  { value: 'cable', label: 'WebSocket' },
] as const
export type Channel = (typeof channels)[number]['value']
export const crowds = [
  { value: '0', label: '0人' },
  { value: '1', label: '1人' },
  { value: '2', label: '2人' },
  { value: 'closed', label: '1人が閉じた後' },
] as const
export type Crowd = (typeof crowds)[number]['value']
export const threads = 2
export function pickSlots(channel: Channel, crowd: Crowd) {
  const { rows, closed } = records.updates[channel]
  const { free, waited } = crowd === 'closed' ? closed : rows[Number(crowd)]
  const viewers = crowd === 'closed' ? 1 : Number(crowd)
  return { viewers, free, waited }
}
export function describeSlots(channel: Channel, crowd: Crowd) {
  const { waited } = pickSlots(channel, crowd)
  return waited === null
    ? '次の人が募集ページを開いても、3秒の間に何も返りませんでした。'
    : `次の人が募集ページを開くと、${waited}ミリ秒で返りました。`
}

/* 3つの作り方 */
export const styles = [
  { value: 'html', label: 'HTMLだけ' },
  { value: 'script', label: '残席数はJavaScript' },
  { value: 'spa', label: 'SPA' },
] as const
export type Style = (typeof styles)[number]['value']
export const wishes = [
  { value: 'place', label: '集合場所を表示' },
  { value: 'full', label: '満席でフォームを閉じる' },
] as const
export type Wish = (typeof wishes)[number]['value']
export const linesOf = (style: Style, wish: Wish): Stat[] => records[`${style}_${wish}_lines`]
export const pickFull = (style: Style) => records[`${style}_full`] as { opened: { form: boolean; notice: boolean; message?: string }; reloaded: { form: boolean; notice: boolean } }
export const pickBase = (style: Style) => records[`${style}_place`] as { html: boolean; received: { path: string; type: string }[]; plain: { text: string; message?: string }; missing: { text: string; failed: number } }
const scripts = import.meta.glob<string>('/examples/page_script/ways/{script,spa}/app/javascript/*.js', {
  query: '?raw',
  import: 'default',
  eager: true,
})
export const styleRows = styles.map(({ value, label }) => {
  const { html, received, plain } = pickBase(value)
  const lines = Object.entries(scripts)
    .filter(([path]) => path.includes(`/ways/${value}/`))
    .reduce((n, [, code]) => n + code.trimEnd().split('\n').length, 0)
  const count = (type: string) => received.filter((r) => r.type === type).length
  return [
    label,
    `${lines}行`,
    html ? 'HTML' : `HTML、JavaScript ${count('Script')}件、JSON ${count('Fetch')}件`,
    plain.message === '受け付けました' ? '表示も申し込みもできる' : '何も表示されない',
  ]
})
export function describeWish(style: Style, wish: Wish) {
  const files = linesOf(style, wish)
  const added = files.reduce((n, f) => n + f.added, 0)
  const removed = files.reduce((n, f) => n + f.removed, 0)
  const size = `${files.length}つのファイルで、${added}行を追加${removed ? `し、${removed}行を削除` : ''}しました。`
  if (wish === 'place') return `${size}募集ページに集合場所が表示されました。`
  const { opened } = pickFull(style)
  return opened.form
    ? `${size}開いたままの画面にはフォームが残り、申し込みを送ると「${opened.message}」と表示されました。`
    : `${size}開いたままの画面でも、次の更新でフォームが閉じました。`
}
