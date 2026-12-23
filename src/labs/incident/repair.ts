import record from '../../../examples/repair_records/records.json'
import type { BarRow } from '../../components/Lab'
import { booking, callers } from './timeline'

export { record }
const pick = <T extends string>(values: readonly (readonly [T, string])[]) => values.map(([value, label]) => ({ value, label }))
export const list = (ids: (number | string)[]) => ids.join('、')
/** key が同じ行を1つの配列にまとめる。 */
function group<T>(rows: T[], key: (row: T) => string) {
  const found = new Map<string, T[]>()
  for (const row of rows) found.set(key(row), [...(found.get(key(row)) ?? []), row])
  return [...found]
}

/* 記録の分類 */
export type Audit = keyof typeof record.audits
export const audits = pick<Audit>([
  ['messages', '通知'],
  ['payments', '決済'],
  ['pairs', '予約と決済の組み合わせ'],
  ['twice', '同じ会員の支払い'],
])
const sorts: Record<string, string> = {
  sent: '完了',
  paid: '完了',
  refunded: '完了',
  pending: '滞留',
  refund_pending: '滞留',
  unknown: '結果不明',
  failed: '失敗',
  // 予約と決済の組み合わせ。第46章で決めた対応の表にないものを、食い違いとする。
  'held unknown': '結果不明',
  'confirmed paid': '完了',
  'cancelled refunded': '完了',
  'cancelled refund_pending': '滞留',
  'confirmed refund_pending': '食い違い',
  'confirmed refunded': '食い違い',
  'cancelled paid': '食い違い',
}
type Counted = Record<string, string | number>
export function auditResult(audit: Audit) {
  const found: Counted[] = record.audits[audit]
  const sortOf = (r: Counted) => (audit === 'twice' ? '重複' : sorts[[r.status, r.state].filter(Boolean).join(' ')])
  const sum = (sort?: string) => found.filter((r) => !sort || sortOf(r) === sort).reduce((n, r) => n + Number(r.total), 0)
  const left = ['滞留', '結果不明', '失敗', '食い違い'].filter((s) => sum(s)).map((s) => `${s}が${sum(s)}件`)
  return {
    columns: [...Object.keys(found[0]), '分類'],
    rows: found.map((r) => [...Object.values(r).map(String), sortOf(r)]),
    text:
      audit === 'twice'
        ? `会員IDが${found[0].account_id}の人に、支払いの記録が2件あります。`
        : `${sum()}件のうち、${left.join('、')}あります。`,
  }
}

/* 外部サービスとの照合 */
export const caseOf = (id: number) => record.cases.find((c) => c.id === id)!
export type Kind = 'mail' | 'charge' | 'waiting' | 'settled'
export const kinds = pick<Kind>([
  ['mail', '結果不明の通知'],
  ['charge', '結果不明の決済'],
  ['waiting', '返金待ちの決済'],
  ['settled', '2つのサービスで一致する決済'],
])
export const idsOf: Record<Kind, number[]> = {
  mail: [5364, 5367],
  charge: [5373, 5374, 5376],
  waiting: [callers.ito, 5187],
  settled: [callers.aoki, 5167],
}
export const kindOf = (id: number) => kinds.find((k) => idsOf[k.value].includes(id))!.value
const statusNames: Record<string, string> = { confirmed: '確定', held: '仮予約（期限切れ）', cancelled: 'キャンセル済み' }
/** 予約番号ごとの、注目する記録と次に行うこと */
const reads: Record<number, { odd: string[]; text: string }> = {
  5364: { odd: ['通知'], text: '配信サービスはメールを受け付けています。通知を sent に変えれば完了です。' },
  5367: { odd: ['通知', '配信サービス'], text: '配信サービスに記録がありません。メールをもう一度送信します。' },
  5373: { odd: ['決済'], text: '500円の支払いは終わっています。もう一度請求せずに、予約を確定します。' },
  5374: { odd: ['決済'], text: '500円の支払いは終わっています。ただし、同じ会員が予約番号5378でも支払っています。' },
  5376: { odd: ['決済', 'ミナト決済'], text: '請求の記録がありません。申し込みから15分を過ぎているので、決済を failed に変えます。' },
  [callers.ito]: { odd: ['予約', '決済'], text: '予約は確定しています。返金すると、参加する予定の人の予約がキャンセルされます。' },
  5187: { odd: [], text: '本人の依頼でキャンセルした予約です。500円を返金します。' },
  [callers.aoki]: { odd: ['予約', '決済'], text: '2つのサービスの決済は一致していますが、予約は確定しています。500円を誤って返金しました。' },
  5167: { odd: ['予約', '決済'], text: '2つのサービスの決済は一致していますが、予約はキャンセル済みです。500円の返金が漏れています。' },
}
export function trace(id: number) {
  const { status, message, mail, payment, charge, events } = caseOf(id)
  const { odd, text } = reads[id]
  const spot = (name: string, value: string, note: string) => ({ name, value, note, odd: odd.includes(name) })
  const received = events.map(([, at]) => `、${at}にWebhookを受信`).join('')
  const refunded = payment.state === 'refunded' ? `、${payment.changed}に返金` : ''
  return {
    text,
    spots: [
      spot('予約', status, statusNames[status]),
      message ? spot('通知', message.state, message.provider_id ?? '配信サービスのIDはない') : spot('通知', 'なし', '予約が確定すると保存する'),
      mail ? spot('配信サービス', mail, 'メールを受け付けた') : spot('配信サービス', '記録なし', message ? 'メールを受け付けていない' : 'まだ送信していない'),
      spot('決済', payment.state, (payment.provider_id ?? 'ミナト決済のIDはない') + received + refunded),
      charge ? spot('ミナト決済', charge.status, charge.id) : spot('ミナト決済', '記録なし', '請求していない'),
    ],
  }
}
/** 第46章の照合で見つかった決済を、ステータスの組み合わせごとにまとめる。 */
export const reconciledRows = () =>
  group(record.reconciled, ([, ours, theirs]) => `${ours} ${theirs ?? '記録なし'}`).map(([key, pairs]) => [
    ...key.split(' '),
    `${pairs.length}件`,
    list(pairs.map(([id]) => id!)),
  ])

/* 再実行の範囲 */
export type Resend = 'new' | 'same' | 'unfinished' | 'history'
export const resends = pick<Resend>([
  ['new', '全件を新しいキーで'],
  ['same', '全件を同じキーで'],
  ['unfinished', '未完了だけを同じキーで'],
  ['history', '送信履歴を調べてから'],
])
export type Day = '10' | '12'
export const days = pick<Day>([
  ['10', '7月10日 16時10分'],
  ['12', '7月12日 10時'],
])
export const messages = record.audits.messages.reduce((n, r) => n + r.total, 0)
export function resendResult(way: Resend, day: Day) {
  const r = record.resends.find((x) => x.way === way && x.time === Number(day))!
  const bar = (label: string, twice: number, none: number): BarRow => {
    const parts: BarRow['parts'] = [
      { name: '1通届いた', value: messages - twice - none, tone: 0 },
      { name: '2通届いた', value: twice, tone: 4 },
      { name: '届いていない', value: none, tone: 2 },
    ]
    return { label, parts, note: parts.map((p) => `${p.name} ${p.value}人`).join('、') }
  }
  return {
    ok: !r.twice,
    bars: [bar('再送する前', 0, messages - record.delivered), bar('再送した後', r.twice, r.missing + r.failed)],
    text:
      (r.twice ? `${r.twice}人にメールが2通届きました。` : 'メールが2通届いた人はいません。') +
      `届いていないのは、宛先がエラーになった${r.failed}人です。`,
  }
}
/** 支払いの結果が分からない3人に、2つの方法を実行した結果 */
export const unknownRows = () =>
  record.unknowns.map(({ id, again, inquire }) => {
    const say = (r: typeof again | typeof inquire) =>
      (r.refused ? (r === again ? '申し込みはエラー。' : '予約を確定できずにエラー。') : '') +
      (r.confirmed ? `予約は${r.confirmed}件、` : '予約はなく、') +
      (r.charges ? `支払いは${(r.charges * booking.fee).toLocaleString('ja-JP')}円` : '支払いもない')
    return [String(id), say(again), say(inquire)]
  })

/* 補正 */
export type Fix = 'asis' | 'paid' | 'inquire' | 'matched'
export const fixes = pick<Fix>([
  ['asis', '何もしない'],
  ['paid', '返金待ちをすべて paid に変える'],
  ['inquire', '照合で見つかった決済を問い合わせ直す'],
  ['matched', '補正する'],
])
export function restart(fix: Fix) {
  const { refunded, owed, unknown, confirmed } = record.restarts.find((r) => r.way === fix)!
  const row = (text: string, ids: (number | string)[]) => [text, `${ids.length}人`, list(ids) || '―']
  const left = [
    refunded.length && `${refunded.length}人に誤って返金し、予約もキャンセルしました。`,
    owed.length && `${owed.length}人に返金していません。`,
    unknown.length && `${unknown.length}人の支払いの結果が分からないままです。`,
  ].filter(Boolean)
  return {
    ok: !left.length,
    rows: [
      row('参加する予定なのに、返金してキャンセルした', refunded),
      row('返金するはずが、まだ返金していない', owed),
      row('支払いの結果が分からないまま', unknown),
    ],
    text: (left.join('') || '3つの項目は、どれも0人です。') + `流星群の観測会の予約中は${confirmed}件です。`,
  }
}
/** 補正の記録。変更と理由が同じものを1行にまとめる。この記録では、決済のIDは予約番号から5000を引いた値になる。 */
export const correctionRows = () =>
  group(record.corrections, ([, , , from, to, reason]) => [from, to, reason].join()).map(([, same]) => {
    const [type, , , from, to, reason, evidence] = same[0]
    const payment = type === 'Payment'
    const ids = same.map(([, id]) => Number(id) + (payment ? 5000 : 0))
    return [`${payment ? '決済' : '予約'}（${list(ids)}）`, `${from} → ${to}`, String(reason), evidence + (same.length > 1 ? ' など' : '')]
  })
/** 再開する前と後の件数 */
export const afterRows = () => {
  const count = (rows: { state: string; total: number }[], state: string) => rows.filter((r) => r.state === state).reduce((n, r) => n + r.total, 0)
  const { audits: before, after } = record
  const row = (text: string, from: number, to: number) => [text, `${from}件`, `${to}件`]
  const both = (text: string, key: 'messages' | 'payments', state: string) => row(text, count(before[key], state), count(after.audits[key], state))
  const refunded = (rows: typeof before.pairs) => rows.find((r) => r.status === 'confirmed' && r.state === 'refunded')?.total ?? 0
  return [
    both('未送信の通知（pending）', 'messages', 'pending'),
    both('結果不明の通知（unknown）', 'messages', 'unknown'),
    both('宛先がエラーになった通知（failed）', 'messages', 'failed'),
    both('返金待ちの決済（refund_pending）', 'payments', 'refund_pending'),
    both('結果不明の決済（unknown）', 'payments', 'unknown'),
    row('ミナト決済と一致しない決済', record.reconciled.length, after.reconciled),
    row('予約は confirmed、決済は refunded', refunded(before.pairs), refunded(after.audits.pairs)),
  ]
}

/* 参加者への説明 */
export type Person = 'refund' | 'back' | 'double' | 'none' | 'late'
export const people = pick<Person>([
  ['refund', '誤って返金した人'],
  ['back', '予約が戻った人'],
  ['double', '2回支払った人'],
  ['none', '支払えなかった人'],
  ['late', '返金が遅れた人'],
])
export type Letter = 'same' | 'back' | 'own'
export const letters = pick<Letter>([
  ['same', '全員に同じ文'],
  ['back', '予約が戻った人への文'],
  ['own', '相手に合わせた文'],
])
interface Answers {
  seat: string
  money: string
  todo: string
}
export const topics: Answers = { seat: '予約はどうなったか', money: '500円はどうなったか', todo: '何をすればよいか' }
const wrongPage = '7月10日の14時20分から15時31分まで、開発チームの作業の誤りにより、ご予約が「キャンセル済み」と表示されていました。'
const noResult = (time: string) => `7月10日の${time}のお申し込みについて、お支払いの結果を確認できない状態が続いていました。`
/** facts は実際の状態、lines はメールに書く文 */
export const recipients: Record<Person, { id: number; what: string; facts: Answers; lines: Answers }> = {
  refund: {
    id: callers.aoki,
    what: wrongPage,
    facts: { seat: '有効', money: '返金済み。払い直さなくてよい', todo: 'なし' },
    lines: {
      seat: `予約番号${callers.aoki}のご予約は有効です。`,
      money: 'この間に、資料代の500円を誤って返金しました。主催者と相談し、あらためてお支払いいただかないことにしました。',
      todo: 'お手続きは必要ありません。',
    },
  },
  back: {
    id: callers.mori,
    what: wrongPage,
    facts: { seat: '有効', money: '支払い済み', todo: 'なし' },
    lines: {
      seat: `予約番号${callers.mori}のご予約は有効です。`,
      money: '資料代の500円は、お支払い済みのままです。',
      todo: 'お手続きは必要ありません。',
    },
  },
  double: {
    id: 5374,
    what: noResult('15時51分'),
    facts: { seat: '予約番号5378だけが有効', money: '2回分のうち、1回分を返金した', todo: 'なし' },
    lines: {
      seat: '16時7分にお申し込みいただいた、予約番号5378のご予約が有効です。',
      money: '500円を2回お支払いいただいていたため、予約番号5374の500円を17時30分に返金しました。',
      todo: 'お手続きは必要ありません。',
    },
  },
  none: {
    id: 5376,
    what: noResult('15時54分'),
    facts: { seat: '確定していない', money: '支払っていない', todo: '参加するなら、申し込み直す' },
    lines: {
      seat: '予約番号5376のご予約は確定していません。',
      money: '500円のお支払いも行われていません。',
      todo: '参加を希望される場合は、もう一度お申し込みください。18時の時点で、残りは1席です。',
    },
  },
  late: {
    id: 5167,
    what: '7月10日の13時20分にお電話で承ったキャンセルについて、返金の処理が漏れていました。',
    facts: { seat: 'キャンセル済み', money: '返金済み', todo: 'なし' },
    lines: {
      seat: '予約番号5167のご予約は、キャンセル済みです。',
      money: '資料代の500円は、17時30分に返金しました。',
      todo: 'お手続きは必要ありません。',
    },
  },
}
const keys = Object.keys(topics) as (keyof Answers)[]
export function mail(person: Person, letter: Letter) {
  const { id, facts, lines, what } = recipients[person]
  const model = letter === 'own' ? { facts, lines, what } : recipients.back
  const rows = keys.map((key) => {
    const got = letter === 'same' ? '書かれていない' : model.facts[key] === facts[key] ? '伝わる' : '事実と違う'
    return [topics[key], facts[key], got]
  })
  const count = (got: string) => rows.filter((r) => r[2] === got).length
  return {
    ok: count('伝わる') === rows.length,
    rows,
    body:
      letter === 'same'
        ? ['7月10日の14時20分ごろから、予約サービスに不具合が発生していました。現在は復旧しています。']
        : [model.what, ...keys.map((key) => model.lines[key].replace(String(recipients.back.id), String(id)))],
    text: [
      ['伝わる', '伝わります'],
      ['書かれていない', '書かれていません'],
      ['事実と違う', '事実と違います'],
    ]
      .filter(([got]) => count(got))
      .map(([got, say]) => `${count(got)}つ${count(got) === rows.length ? 'とも' : 'は'}${say}。`)
      .join(''),
  }
}
/** 誤ったSQLで変わった300件のうち、依頼どおりにキャンセルした2件と、誤って返金した2件を除く。 */
export const refundedByMistake = [callers.aoki, 5118]
export const recipientRows = () => {
  const restored = booking.capacity - 2 - refundedByMistake.length
  return [
    ['誤ってキャンセル済みと表示された人', `${restored}人`, '有効', '支払い済み', 'なし'],
    [`誤って返金した人（${list(refundedByMistake)}）`, '2人', '有効', '返金済み。払い直さなくてよい', 'なし'],
    ['返金が遅れた人（5167、5187、5203、5338）', '4人', 'キャンセル済み', '返金済み', 'なし'],
    ['支払いの結果を待っていた人（5373）', '1人', '有効', '支払い済み', 'なし'],
    ['2回支払った人（5374、5378）', '1人', '5378だけが有効', '1回分を返金', 'なし'],
    ['支払えなかった人（5376）', '1人', '確定していない', '支払っていない', '参加するなら、申し込み直す'],
    ['宛先がエラーになった人（5329、5350）', '2人', '有効', '支払い済み', '正しい宛先を伝える'],
  ]
}
