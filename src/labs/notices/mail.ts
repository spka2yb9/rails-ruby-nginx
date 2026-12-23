import records from '../../../examples/confirmation_mail/records.json'
import type { Beat } from '../../components/Lab'

export const mailData = records
export interface Letter {
  from: string
  to: string[]
  subject: string
  body?: string
  html?: string
}

export type Parts = 'both' | 'html'
export type Reader = 'html' | 'text' | 'source'
export const partOptions = [
  { value: 'both', label: 'HTMLとテキスト' },
  { value: 'html', label: 'HTMLだけ' },
] as const
export const readerOptions = [
  { value: 'html', label: 'HTML形式' },
  { value: 'text', label: 'テキスト形式' },
  { value: 'source', label: 'メールのソース' },
] as const

/** 教材の画面から移動しないように、メールのリンクは下線だけを残す。 */
const still = (html: string) => html.replace(/<a [^>]*>(.*?)<\/a>/g, '<u>$1</u>')
export function openMail(parts: Parts, reader: Reader): Letter & { source?: string } {
  const { from, to, subject, text, html, source } = records.views[parts]
  const head = { from, to, subject }
  if (reader === 'source') return { ...head, source }
  if (reader === 'html') return { ...head, html: still(html) }
  return { ...head, body: text ?? html }
}
export const mailResult = (parts: Parts, reader: Reader) =>
  reader === 'source'
    ? '日本語の件名と本文は、英数字と記号だけの文字列にエンコードして送信します。メールソフトがデコードして表示します。'
    : reader === 'html'
      ? '予約番号と開催日時が表の形で表示されます。'
      : parts === 'html'
        ? 'テキスト形式の本文がないので、HTMLのタグがそのまま表示されます。'
        : '表は使えませんが、予約番号と開催日時をすぐに読み取れます。'

export type Point = 'time' | 'link' | 'to'
export type Draft = 'before' | 'after'
export const pointOptions = [
  { value: 'time', label: '開催日時' },
  { value: 'link', label: 'リンク' },
  { value: 'to', label: '中止を知らせるメールの宛先' },
] as const
export const draftOptions = [
  { value: 'before', label: '修正前' },
  { value: 'after', label: '修正後' },
] as const
const { drafts } = records
export function openDraft(point: Point, draft: Draft): { letters: Letter[]; error?: string } {
  if (point === 'link' && draft === 'before') return { letters: [], error: drafts.path }
  const list = point === 'to' ? drafts.to[draft] : drafts.time[point === 'link' ? 'after' : draft]
  return { letters: list.map(({ from, to, subject, text }) => ({ from, to, subject, body: text })) }
}
export const draftResult: Record<Point, Record<Draft, string>> = {
  time: {
    before: '19時に始まるイベントを、10時開始と読み間違えるおそれがあります。',
    after: '年と曜日に加えて、日本時間であることも書かれています。',
  },
  link: {
    before: 'メールの作成中にエラーになり、1通も送信できませんでした。',
    after: 'メールのリンクから、予約の画面を直接開けます。',
  },
  to: {
    before: '3人とも、ほかの参加者のメールアドレスが見えます。',
    after: '本人のメールアドレスだけを宛先に指定したメールが、1人に1通ずつ届きます。',
  },
}

export const answerOptions = [
  { value: 'accepted', label: '受け付けた' },
  { value: 'unknown', label: '宛先を拒否した' },
  { value: 'busy', label: '一時的なエラー' },
  { value: 'closed', label: '接続できない' },
  { value: 'silent', label: 'レスポンスが返らない' },
] as const
export type Answer = (typeof answerOptions)[number]['value']
export type Errors = 'raise' | 'ignore'
export const errorOptions = [
  { value: 'raise', label: 'true（例外を発生させる）' },
  { value: 'ignore', label: 'false（エラーを無視する）' },
] as const
export const pickSend = (answer: Answer, errors: Errors) =>
  records.sends.find((s) => s.answer === answer && s.strict === (errors === 'raise'))!
/** 例外のクラス名。発生しなければ undefined */
export const errorName = (answer: Answer) => /error_class=(\S+)/.exec(pickSend(answer, 'raise').log[0])?.[1]

const said: [RegExp, string][] = [
  [/^220/, '接続を受け付けました。'],
  [/^EHLO/, 'Rails側のホスト名を送信します。'],
  [/^MAIL FROM/, '差出人を指定します。'],
  [/^RCPT TO/, '宛先を指定します。'],
  [/^DATA/, '本文の送信を始めることを通知します。'],
  [/^354/, '本文を送信するように指示しました。'],
  [/^（本文）/, '件名と本文を送信します。'],
  [/^\.$/, '本文の終わりを示します。'],
  [/queued/, 'メールを受け付けました。'],
  [/^250/, 'コマンドは成功しました。'],
  [/^4/, '一時的なエラーを返しました。'],
  [/^5/, '宛先が存在しないというエラーを返しました。'],
]
export function sendBeats(answer: Answer, errors: Errors): Beat[] {
  const { talk, status, received } = pickSend(answer, errors)
  const fail = errorName(answer)
  const lines = (talk as (string | null)[][]).map(([who, line]): Beat => {
    const lane = who === 'app' ? 0 : 1
    if (line === null) return { lane, state: 'waiting', text: `メールを${received}通受け付けましたが、レスポンスを返しません。` }
    return {
      lane,
      code: line === '（本文）' ? undefined : line,
      text: said.find(([p]) => p.test(line))![1],
      state: /^[45]/.test(line) ? 'refused' : 'done',
    }
  })
  return [
    { lane: 0, text: '予約を確定しました。続けてメールを送信します。' },
    ...(answer === 'closed' ? [{ lane: 1, text: 'SMTPサーバーが起動していないので、接続できません。', state: 'refused' as const }] : lines),
    ...(fail && errors === 'raise' ? [{ lane: 0, code: fail, text: '例外が発生しました。', state: 'refused' as const }] : []),
    { lane: 0, code: `HTTP ${status}`, text: status === 303 ? '完了画面にリダイレクトします。' : 'エラーページを返します。', state: status === 303 ? 'done' : 'refused' },
  ]
}
export function sendResult(answer: Answer, errors: Errors) {
  const { status, received, reservations } = pickSend(answer, errors)
  const screen = status === 303 ? '伊藤さんには完了画面が表示されました。' : `伊藤さんには${status}のエラーページが表示されました。予約は${reservations}件保存されています。`
  const mail = received ? '' : 'メールは受け付けられていません。'
  return { good: answer === 'accepted', text: screen + (answer === 'silent' ? 'アプリでは、メールを送信できたかどうか分かりません。' : mail) }
}

export const fateOptions = [
  { value: 'inbox', label: '受信トレイに届いた' },
  { value: 'gone', label: '宛先が存在しなかった' },
  { value: 'later', label: '1回目は一時的なエラーになった' },
  { value: 'junk', label: '迷惑メールに振り分けられた' },
] as const
export type Fate = (typeof fateOptions)[number]['value']
export const depthOptions = [
  { value: '0', label: '予約テーブル' },
  { value: '1', label: 'Railsのログ' },
  { value: '2', label: 'SMTPサーバーのログ' },
  { value: '3', label: '本人の回答' },
] as const
export type Depth = (typeof depthOptions)[number]['value']
export const pickFate = (fate: Fate) => records.deliveries.find((d) => d.fate === fate)!
const passed: Record<string, string> = {
  delivered: '宛先のメールサーバーが受信した',
  deferred: '宛先のメールサーバーが、一時的なエラーを返した',
  bounced: '宛先のメールサーバーが拒否した',
}
const reply: Record<Fate, string> = {
  inbox: '「受信トレイに届いていました」',
  gone: '「先月、メールアドレスを変えました」',
  later: '「さっき届きました」',
  junk: '「迷惑メールフォルダにありました」',
}
/** 調べたところまでの記録。まだ調べていない欄は undefined */
export function trailOf(fate: Fate, depth: Depth) {
  const d = pickFate(fate)
  const lines = [
    [`予約番号1　confirmed（${d.reservations}件）`],
    d.log,
    [d.received, ...d.history.map((h) => passed[h]), ...d.back.map((b) => '差出人へのバウンスメール　' + b.body)],
    [reply[fate]],
  ]
  return depthOptions.map((o, i) => ({ name: o.label, lines: i <= Number(depth) ? lines[i] : undefined }))
}
export function knownNow(fate: Fate, depth: Depth): { known: string; unknown: string } {
  if (depth === '0') return { known: '予約は確定しています。', unknown: 'メールを送信したかどうかは分かりません。' }
  if (depth === '1') return { known: 'SMTPサーバーがメールを受け付けました。', unknown: '宛先のメールサーバーに転送したかどうかは分かりません。' }
  const { history } = pickFate(fate)
  if (depth === '2')
    return history.includes('bounced')
      ? { known: 'メールは届いていません。', unknown: '届くメールアドレスは、本人に確認します。' }
      : {
          known: history.length > 1 ? '2回目の送信で、宛先のメールサーバーが受信しました。' : '宛先のメールサーバーが受信しました。',
          unknown: '本人がメールに気づいたかどうかは分かりません。',
        }
  return {
    known: { inbox: '本人が受信トレイで見つけました。', gone: 'メールは届いていません。新しいメールアドレスが分かりました。', later: '遅れて届いたメールに、本人が気づきました。', junk: '本人が迷惑メールフォルダで見つけました。' }[fate],
    unknown: '',
  }
}
