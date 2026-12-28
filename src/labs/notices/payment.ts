import records from '../../../examples/payment/records.json'
import type { TrailStop } from '../../chapters/notices/parts'

export const paymentData = records
export interface Result {
  good: boolean
  text: string
}

export const orderOptions = [
  { value: 'charge', label: '請求してから予約を確定する' },
  { value: 'seat', label: '予約を確定してから請求する' },
  { value: 'hold', label: '仮予約してから請求する' },
] as const
export type Order = (typeof orderOptions)[number]['value']
export const caseOptions = [
  { value: 'paid', label: '支払いに成功した' },
  { value: 'declined', label: 'カードが拒否された' },
  { value: 'race', label: '支払いの途中で、森さんも申し込んだ' },
] as const
export type Case = (typeof caseOptions)[number]['value']
export const pickOrder = (way: Order, scene: Case) => records.orders.find((o) => o.way === way && o.scene === scene)!
export function orderStops(way: Order, scene: Case): TrailStop[] {
  const { seat, money, mori, left } = pickOrder(way, scene)
  const tone = orderResult(way, scene).good ? 'good' : 'bad'
  return [
    { name: '伊藤さんの予約', lines: [seat ?? '予約なし'], tone },
    { name: '伊藤さんの決済', lines: [`500円　${money}`], tone },
    ...(mori ? [{ name: '森さんの申し込み', lines: [mori] }] : []),
    { name: '20分後の残席数', lines: [`${left}席`] },
  ]
}
export function orderResult(way: Order, scene: Case): Result {
  const { seat, money } = pickOrder(way, scene)
  if (money === 'paid') return seat === 'confirmed' ? { good: true, text: '伊藤さんは支払いに成功し、予約も確定しました。' } : { good: false, text: '伊藤さんは500円を支払ったのに、予約がありません。' }
  if (seat === 'confirmed') return { good: false, text: '支払われていないのに、予約が確定しています。' }
  return seat === 'held'
    ? { good: true, text: '席を15分間だけ確保しました。その間に支払われなければ、ほかの人が申し込めます。' }
    : { good: true, text: '支払いに失敗し、予約も確定していません。' }
}

export const lossOptions = [
  { value: 'after', label: '請求した後、レスポンスが届かない' },
  { value: 'before', label: '請求する前に接続が切れる' },
  { value: 'slow', label: '処理が遅く、タイムアウトする' },
] as const
export type Loss = (typeof lossOptions)[number]['value']
export const answerOptions = [
  { value: 'new', label: '新しいキーでもう一度請求する' },
  { value: 'same', label: '同じキーでもう一度請求する' },
  { value: 'ask', label: '結果を問い合わせ、記録がなければ failed にする' },
] as const
export type Answer = (typeof answerOptions)[number]['value']
export const pickLoss = (scene: Loss, action: Answer) => records.lost.find((l) => l.scene === scene && l.action === action)!
export const charged = (scene: Loss, action: Answer) => pickLoss(scene, action).charges.reduce((sum, c) => sum + Number(c[1]), 0)
export const yen = (n: number) => `${n.toLocaleString('ja-JP')}円`
export function lossStops(scene: Loss, action: Answer): TrailStop[] {
  const { first, found, state, seat, charges } = pickLoss(scene, action)
  return [
    { name: '1回目の請求の後', lines: [`state　${first}`] },
    { name: action === 'ask' ? '問い合わせのレスポンス' : '2回目の請求のレスポンス', lines: [found ? `${found}　paid` : '記録は0件'] },
    { name: '予約サービスの記録', lines: [`決済　${state}`, `予約　${seat}`] },
    {
      name: 'ミナト決済の記録',
      lines: charges.length ? [...charges.map(([id, amount]) => `${id}　${amount}円`), `合計　${yen(charged(scene, action))}`] : ['請求なし'],
      tone: lossResult(scene, action).good ? 'good' : 'bad',
    },
  ]
}
export function lossResult(scene: Loss, action: Answer): Result {
  const total = charged(scene, action)
  const { state } = pickLoss(scene, action)
  if (total > 500) return { good: false, text: `${scene === 'slow' ? '2回目の請求の後に1回目の請求も処理され、' : ''}伊藤さんに${yen(total)}を請求しています。` }
  if (state === 'paid') return { good: true, text: '請求は1回で、予約サービスの記録も支払い済みになりました。' }
  return total
    ? { good: false, text: '予約サービスの決済は failed ですが、問い合わせた後に500円が請求されました。' }
    : { good: true, text: '請求されていないことを確認し、予約サービスの決済を failed にしました。' }
}

export const checkOptions = [
  { value: 'none', label: '検証しない' },
  { value: 'signature', label: '署名だけ' },
  { value: 'both', label: '署名と時刻' },
] as const
export type Checks = (typeof checkOptions)[number]['value']
export const senderOptions = [
  { value: 'genuine', label: '正規の通知' },
  { value: 'forged', label: '署名のない偽の通知' },
  { value: 'altered', label: '本文を改ざんした通知' },
  { value: 'old', label: '1時間前の正規の通知を再送' },
] as const
export type Sender = (typeof senderOptions)[number]['value']
export const pickNotice = (checks: Checks, scene: Sender) => records.signatures.find((s) => s.checks === checks && s.scene === scene)!
const both = ([payment, seat]: string[]) => [`決済　${payment}`, `予約　${seat}`]
export function noticeStops(checks: Checks, scene: Sender): TrailStop[] {
  const { before, answer, after, signed, age } = pickNotice(checks, scene)
  return [
    { name: '届く前の記録', lines: both(before) },
    {
      name: '届いたリクエスト',
      lines: [
        '本文　"status":"paid"',
        signed ? '署名　' + (scene === 'altered' ? '本文と合わない' : '本文と合う') : '署名　なし',
        age === null ? '時刻　なし' : `時刻　${age ? age + '分前' : '現在'}`,
      ],
    },
    { name: '予約サービスのレスポンス', lines: [answer] },
    { name: '届いた後の記録', lines: both(after), tone: noticeResult(checks, scene).good ? 'good' : 'bad' },
  ]
}
export function noticeResult(checks: Checks, scene: Sender): Result {
  const { answer, after } = pickNotice(checks, scene)
  if (scene === 'genuine') return { good: answer === 'HTTP 200', text: '正規の通知を受け取り、予約を確定しました。' }
  if (answer !== 'HTTP 200') return { good: true, text: '401を返し、記録は変わりませんでした。' }
  return {
    good: false,
    text: `${scene === 'old' ? '返金した後なのに' : '支払われていないのに'}、決済が ${after[0]} に変わり、予約も確定しました。`,
  }
}

export const arrivalOptions = [
  { value: 'order', label: '発生した順に届く' },
  { value: 'twice', label: '同じ通知が2回届く' },
  { value: 'reversed', label: '逆の順序で届く' },
  { value: 'late', label: '仮予約の期限を過ぎて届く' },
] as const
export type Arrival = (typeof arrivalOptions)[number]['value']
type Way = 'draft' | 'webhooks'
export const pickArrival = (scene: Arrival, way: Way) => records.arrivals.find((a) => a.scene === scene && a.way === way)!
export const oclock = (minute: number) => `12:${String(minute).padStart(2, '0')}`
const kinds: Record<string, string> = { 'payment.paid': '支払い完了', 'payment.refunded': '返金完了' }
export interface Row {
  time: string
  /** ミナト決済側で発生したこと */
  theirs: string
  /** 予約サービスが受け取った通知 */
  got: string
  draft?: string[]
  kept?: string[]
}
export interface Arrow {
  id: string
  from: number
  to: number
}
/** 発生した時刻と届いた時刻を1行ずつに並べ、通知ごとの矢印を付ける。 */
export function timeline(scene: Arrival): { rows: Row[]; arrows: Arrow[] } {
  const [draft, kept] = [pickArrival(scene, 'draft').steps, pickArrival(scene, 'webhooks').steps]
  const minutes = [...new Set(draft.flatMap((s) => [s.minute, s.occurred ?? s.minute]))].sort((a, b) => a - b)
  const seen = (s: (typeof draft)[number]) => [`決済　${s.payment}`, `予約　${s.seat}`, `確認メール　${s.mails}通`, ...(scene === 'late' ? [`確定した予約　${s.seats}件`] : [])]
  const rows = minutes.map((minute): Row => {
    const i = draft.findIndex((s) => s.minute === minute)
    const born = draft.find((s) => s.occurred === minute)
    const again = draft.some((s) => s.minute === minute && s.occurred !== undefined && s.occurred < minute)
    return {
      time: oclock(minute),
      theirs: born ? `${kinds[born.kind!]}（${born.id}）` : again ? `${draft[i].id} を再送した` : minute ? '' : '本人確認を待っている',
      got: minute === 0 ? '伊藤さんが申し込んだ' : i < 0 ? '再起動中で受け取れない' : draft[i].id ? `${draft[i].id} が届いた` : '森さんが最後の席を予約した',
      ...(i < 0 ? {} : { draft: seen(draft[i]), kept: seen(kept[i]) }),
    }
  })
  const row = (minute: number) => minutes.indexOf(minute)
  const arrows = draft.filter((s) => s.id).map((s) => ({ id: s.id!, from: row(s.occurred!), to: row(s.minute) }))
  return { rows, arrows }
}
export function arrivalResult(scene: Arrival): Result {
  const end = pickArrival(scene, 'draft').steps.at(-1)!
  switch (scene) {
    case 'order':
      return { good: true, text: 'どちらの方法でも返金が反映され、席も空きました。' }
    case 'twice':
      return { good: false, text: `届いた順に上書きすると、確認メールを${end.mails}通送信します。記録して問い合わせると1通です。` }
    case 'reversed':
      return { good: false, text: `届いた順に上書きすると、返金した後に ${end.payment} に戻り、予約も確定します。記録して問い合わせると refunded のままです。` }
    case 'late':
      return { good: false, text: `届いた順に上書きすると、定員1人に対して予約が${end.seats}件確定します。記録して問い合わせると、伊藤さんの予約は確定せず、決済は返金待ちの refund_pending になります。` }
  }
}

/** 「返金と照合」の節で試す状況と、「決済のテスト」の節で試す状況。 */
export const checkedOptions = [
  { value: 'lost', label: '通知が届かなかった' },
  { value: 'refund', label: '返金する前にジョブが停止した' },
  { value: 'key', label: '冪等キーを送り忘れた' },
] as const
export const testedOptions = [
  { value: 'key', label: '冪等キーを送り忘れた' },
  { value: 'down', label: '決済サービスが停止した' },
  { value: 'renamed', label: 'paid が succeeded に変わった' },
  { value: 'added', label: '手数料の項目が追加された' },
] as const
export type Checked = (typeof checkedOptions)[number]['value']
export type Tested = (typeof testedOptions)[number]['value']
type Change = Checked | Tested
export const changeOptions: { value: Change; label: string }[] = [...checkedOptions.slice(0, 2), ...testedOptions]
export const toolOptions = [
  { value: 'stub', label: 'スタブを使うテスト' },
  { value: 'http', label: 'WebMockを使うテスト' },
  { value: 'contract', label: '契約テスト' },
  { value: 'reconcile', label: '毎日の照合' },
] as const
export type Tool = (typeof toolOptions)[number]['value']
export const pickChange = (scene: Change) => records.changes.find((c) => c.scene === scene)!
export const specRows = (scene: Change, tool: Exclude<Tool, 'reconcile'>) =>
  pickChange(scene).tests[tool].map((t) => ({ ...t, name: t.name.replace(/^(Checkout|Payment) /, '').replace(' behaves like ミナト決済のレスポンス ', '　') }))
/** ミナト決済の一覧を1行ずつ予約サービスの決済と並べ、一覧にない決済を最後に加える。 */
export function reconcileRows(scene: Change) {
  const { ours, theirs, differences } = pickChange(scene)
  const row = (reference: string, id: string, their: string) => {
    const our = ours.find((o) => o.reference === reference)!
    return [`${reference}　${our.name}`, our.state, our.seat, their, (differences as string[]).includes(id) ? '不一致' : '一致']
  }
  return [
    ...theirs.map((t) => row(t.reference, t.id, `${t.id}　${t.status}`)),
    ...ours.filter((o) => !theirs.some((t) => t.reference === o.reference)).map((o) => row(o.reference, o.reference, '記録なし')),
  ]
}
export const found = (scene: Change, tool: Tool) =>
  tool === 'reconcile' ? pickChange(scene).differences.length > 0 : pickChange(scene).tests[tool].some((t) => !t.passed)
interface Outcome {
  tone?: 'good' | 'bad'
  text: string
}
export function reconcileResult(scene: Change): Outcome {
  const { differences, after } = pickChange(scene)
  const { state, seat } = after.ours
  const count = `${differences.length}件の不一致が見つかりました。`
  switch (scene) {
    case 'added':
      return { text: '不一致はありません。追加された項目は使っていないので、予約にも決済にも影響しません。' }
    case 'key':
      return { tone: 'bad', text: `${count}予約サービスにIDのない ${differences[0]} は、もう一度問い合わせても残ります。担当者が500円を返金します。` }
    case 'renamed':
      return { tone: 'bad', text: `${count}もう一度問い合わせても、コードを修正するまで ${state} のままです。` }
    default:
      return { tone: 'good', text: `${count}${scene === 'refund' ? '返金のジョブをもう一度実行する' : 'もう一度問い合わせる'}と、決済は ${state}、予約は ${seat} になりました。` }
  }
}
const notes: Record<Tested, Record<Exclude<Tool, 'reconcile'>, string>> = {
  key: {
    stub: 'Minato をすべて置き換えているので、冪等キーを送り忘れても気づけません。',
    http: '送信しようとしたヘッダーに、Idempotency-Key がありません。',
    contract: '同じキーを渡したのに、別の請求になりました。',
  },
  down: {
    stub: 'スタブは必ずレスポンスを返すので、停止した場合の動作は確認できません。',
    http: '結果が分からないときの処理が抜けているので、決済は processing のまま残ります。',
    contract: 'テスト環境が動いている間は、停止した場合の動作を確認できません。',
  },
  renamed: {
    stub: 'スタブは今も paid を返すので、ミナト決済の変更に気づけません。',
    http: '登録したレスポンスも paid のままなので、ミナト決済の変更に気づけません。',
    contract: 'テスト環境のレスポンスがスタブのレスポンスと違います。',
  },
  added: { stub: '', http: '', contract: '' },
}
export function testResult(scene: Tested, tool: Tool): Outcome {
  if (tool === 'reconcile') return reconcileResult(scene)
  const tests = pickChange(scene).tests[tool]
  const failed = tests.filter((t) => !t.passed).length
  if (scene === 'added') return { text: `${tests.length}件とも成功しました。使わない項目が追加されても、コードを修正する必要はありません。` }
  return { tone: failed ? 'good' : 'bad', text: `${failed ? `${tests.length}件のうち${failed}件が失敗しました。` : `${tests.length}件とも成功しました。`}${notes[scene][tool]}` }
}
