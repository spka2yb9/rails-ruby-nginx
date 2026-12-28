import records from '../../../examples/idempotency/records.json'
import type { Beat } from '../../components/Lab'
import type { TrailStop } from '../../chapters/notices/parts'

export const requestData = records

export const cutPointOptions = [
  { value: 'none', label: 'レスポンスが届く' },
  { value: 'full', label: '満席のエラーが返る' },
  { value: 'closed', label: '接続できない' },
  { value: 'before', label: 'リクエストが届く前に切れる' },
  { value: 'after', label: 'レスポンスが届く前に切れる' },
  { value: 'slow', label: 'レスポンスが遅い' },
] as const
export type CutPoint = (typeof cutPointOptions)[number]['value']
export const pickCutPoint = (cut: CutPoint) => records.cuts.find((c) => c.cut === cut)!
export const told = (cut: CutPoint) => String(pickCutPoint(cut).answer[0])

export function cutBeats(cut: CutPoint): Beat[] {
  const error = (text: string): Beat => ({ lane: 0, code: told(cut), text, state: 'refused' })
  const send: Beat = { lane: 0, code: 'POST /api/v1/events/7/reservations', text: '伊藤さんの申し込みを送信しました。' }
  const booked: Beat = { lane: 2, text: '予約番号1の予約を確定し、レスポンスを返しました。' }
  switch (cut) {
    case 'none':
      return [send, { lane: 1, text: 'リクエストが届きました。' }, booked, { lane: 1, text: 'レスポンスが届きました。' }, { lane: 0, code: told(cut), text: '予約番号1を受け取りました。' }]
    case 'full':
      return [send, { lane: 1, text: 'リクエストが届きました。' }, { lane: 2, text: '満席なので、エラーを返しました。' }, { lane: 1, text: 'レスポンスが届きました。' }, error('満席で予約できなかったと分かりました。')]
    case 'closed':
      return [send, { lane: 1, text: '予約サービスに接続できません。', state: 'refused' }, error('接続を拒否されました。')]
    case 'before':
      return [send, { lane: 1, text: 'リクエストが届く前に、接続が切れました。', state: 'refused' }, error('レスポンスが届かないまま、接続が切れました。')]
    case 'after':
      return [
        send,
        { lane: 1, text: 'リクエストが届きました。' },
        booked,
        { lane: 1, text: 'レスポンスが届く前に、接続が切れました。', state: 'refused' },
        error('レスポンスが届かないまま、接続が切れました。'),
      ]
    case 'slow':
      return [
        send,
        { lane: 1, text: 'リクエストが届きました。' },
        booked,
        { lane: 1, text: 'レスポンスが届くまでに時間がかかっています。', state: 'waiting' },
        error('1秒待ってもレスポンスが届かず、タイムアウトしました。'),
      ]
  }
}
/** 案内サイトの記録だけで、予約の有無が分かるか。 */
export const knows = (cut: CutPoint) => !['EOFError', 'Net::ReadTimeout'].includes(told(cut))
export function cutPointResult(cut: CutPoint) {
  const booked = pickCutPoint(cut).reservations === 1
  if (knows(cut)) return { good: true, text: booked ? '予約は確定し、案内サイトでもそれが分かります。' : '予約はなく、案内サイトでもそれが分かります。' }
  return { good: false, text: `予約は${booked ? '確定しています' : 'ありません'}が、案内サイトでは分かりません。` }
}

export const keyOptions = [
  { value: 'none', label: 'キーを付けない' },
  { value: 'same', label: '同じキーを付ける' },
] as const
export type KeyUse = (typeof keyOptions)[number]['value']
export const sceneOptions = [
  { value: 'lost', label: 'レスポンスが届かずリトライ' },
  { value: 'cancelled', label: '本人がキャンセルした後にリトライ' },
  { value: 'twice', label: '同時に2つ届く' },
  { value: 'changed', label: '2回目に別の人の内容を送信' },
  { value: 'full', label: '満席のエラーの後、席が空いてからリトライ' },
] as const
export type Scene = (typeof sceneOptions)[number]['value']
export const pickResend = (key: KeyUse, scene: Scene) => records.resends.find((r) => r.key === (key === 'same') && r.scene === scene)!
const answerLines = ([status, body]: (string | (string | number)[])[]) => [
  String(status),
  ...(Array.isArray(body) ? [`予約番号${body[0]}　${body[1]}　${body[2]}`] : body ? [String(body)] : ['レスポンスは届いていません']),
]
export function resendStops(key: KeyUse, scene: Scene): TrailStop[] {
  const { answers, rows } = pickResend(key, scene)
  const good = resendResult(key, scene).good
  return [
    { name: scene === 'twice' ? '1つ目のレスポンス' : '1回目のレスポンス', lines: answerLines(answers[0]) },
    ...(scene === 'cancelled' ? [{ name: 'リトライするまでの間', lines: ['伊藤さんが予約をキャンセルした'] }] : []),
    ...(scene === 'full' ? [{ name: 'リトライするまでの間', lines: ['森さんが予約をキャンセルし、1席空いた'] }] : []),
    { name: scene === 'twice' ? '2つ目のレスポンス' : '2回目のレスポンス', lines: answerLines(answers[1]) },
    { name: '予約テーブル', lines: rows.map(([id, name, status]) => `予約番号${id}　${name}　${status}`), tone: good ? 'good' : 'bad' },
  ]
}
export function resendResult(key: KeyUse, scene: Scene): { good: boolean; text: string } {
  const second = pickResend(key, scene).answers[1]
  if (scene === 'full') return { good: true, text: '1回目はエラーを返しただけで予約を保存していないので、2回目に残席数を確認して受け付けました。' }
  if (scene === 'changed')
    return key === 'same'
      ? { good: true, text: '同じキーで内容が違うのでエラーを返しました。伊藤さんの予約を青木さんに返すことはありません。' }
      : { good: true, text: '別の申し込みとして、2人の予約を受け付けました。' }
  if (key === 'none')
    return scene === 'cancelled'
      ? { good: false, text: 'キャンセルしたはずの伊藤さんに、新しい予約が追加されました。' }
      : {
          good: false,
          text:
            scene === 'twice'
              ? `予約は1件ですが、2つ目には ${second[1]} のエラーが返り、1つ目と同じ申し込みかどうかは分かりません。`
              : `予約は1件ですが、${second[1]} のエラーが返り、1回目が成功していたかどうかは分かりません。`,
        }
  return scene === 'cancelled'
    ? { good: true, text: '新しい予約は追加せず、予約番号1が今はキャンセル済みであることを返しました。' }
    : { good: true, text: '予約は1件のままで、どちらにも同じ予約番号を返します。' }
}

export const paceOptions = [
  { value: 'now', label: '1秒ごと' },
  { value: 'fixed', label: '1分ごと' },
  { value: 'grow', label: 'バックオフのみ' },
  { value: 'spread', label: 'バックオフとジッター' },
] as const
export type Pace = (typeof paceOptions)[number]['value']
export const outageOptions = [
  { value: '10', label: '10秒' },
  { value: '120', label: '2分' },
  { value: '600', label: '10分' },
] as const
export type Outage = (typeof outageOptions)[number]['value']
export const JOBS = 20
export const waits = records.retry.waits
/** 何度開いても同じ図になるように、ジョブの番号と回数から計算する0以上1未満の値。 */
const scatter = (job: number, turn: number) => {
  const x = Math.sin((job + 1) * 12.9898 + (turn + 1) * 78.233) * 43758.5453
  return x - Math.floor(x)
}
/** 1件のジョブが送信する時刻（秒）。5回で終了する。サーバーが復旧していれば、その回で成功する。 */
export function attemptsOf(job: number, pace: Pace, outage: number) {
  const tries: { at: number; ok: boolean }[] = []
  let at = 0
  for (let turn = 0; turn < 5; turn++) {
    const ok = at >= outage
    tries.push({ at, ok })
    if (ok) break
    at += { now: 1, fixed: 60, grow: waits[turn], spread: waits[turn] * (1 + records.jitter * scatter(job, turn)) }[pace]
  }
  return tries
}
export function simulate(pace: Pace, outage: number) {
  const jobs = Array.from({ length: JOBS }, (_, i) => attemptsOf(i, pace, outage))
  const sent = jobs.flat().filter((t) => t.ok)
  const perSecond = new Map<number, number>()
  for (const { at } of sent) perSecond.set(Math.floor(at), (perSecond.get(Math.floor(at)) ?? 0) + 1)
  return {
    jobs,
    total: jobs.flat().length,
    sent: sent.length,
    peak: Math.max(0, ...perSecond.values()),
    last: Math.ceil(Math.max(0, ...sent.map((t) => t.at))),
  }
}
export const clock = (seconds: number) => (seconds < 60 ? `${seconds}秒` : `${Math.floor(seconds / 60)}分${seconds % 60 ? (seconds % 60) + '秒' : ''}`)
export function paceResult(pace: Pace, outage: number): { tone?: 'good' | 'bad'; text: string } {
  const { sent, peak, last } = simulate(pace, outage)
  if (!sent) return { tone: 'bad', text: '20件とも、SMTPサーバーが復旧する前に5回の上限に達しました。' }
  if (peak === JOBS) return { text: `${clock(last)}後に20件とも送信できました。同じ1秒に20件が集中しています。` }
  return { tone: 'good', text: `${clock(last)}後までに20件とも送信できました。同じ1秒に集中したのは最大${peak}件です。` }
}

export const troubleOptions = [
  { value: 'closed', label: '接続できない' },
  { value: 'after', label: '受け付けた後、レスポンスが届かない' },
  { value: 'before', label: '受け付ける前に接続が切れる' },
  { value: 'refused', label: '宛先が拒否される' },
] as const
export type Trouble = (typeof troubleOptions)[number]['value']
export const actionOptions = [
  { value: 'blind', label: 'キーを付けずに再送' },
  { value: 'keyed', label: '同じキーで再送' },
  { value: 'ask', label: '結果を問い合わせる' },
] as const
export type Action = (typeof actionOptions)[number]['value']
export const pickDelivery = (scene: Trouble, action: Action) => records.deliveries.find((d) => d.scene === scene && d.action === action)!
export function deliveryStops(scene: Trouble, action: Action): TrailStop[] {
  const { first, answer, state, provider, sent } = pickDelivery(scene, action)
  return [
    { name: '1回目の後のメッセージ', lines: [`state　${first}`] },
    { name: action === 'ask' ? '問い合わせのレスポンス' : '2回目のレスポンス', lines: answer.map(String) },
    { name: '対応した後のメッセージ', lines: [`state　${state}`, `provider_id　${provider ?? 'NULL'}`] },
    { name: '配信サービスが受け付けたメール', lines: [`${sent}通`], tone: sent > 1 ? 'bad' : sent ? 'good' : 'wait' },
  ]
}
export function deliveryResult(scene: Trouble, action: Action): { tone?: 'good' | 'bad'; text: string } {
  const { first, sent, state } = pickDelivery(scene, action)
  if (scene === 'refused')
    return {
      tone: 'bad',
      text: action === 'ask' ? '記録がないので pending に戻りました。宛先を修正しなければ、また拒否されます。' : '何度再送しても拒否されます。本人に宛先を確認します。',
    }
  if (sent > 1) return { tone: 'bad', text: '伊藤さんに、同じメールが2通届きます。' }
  if (state === 'sent')
    return {
      tone: 'good',
      text: action === 'ask' ? '再送せずに、受け付けられていたことを確認できました。' : 'メールは1通で、予約サービスの記録も sent になりました。',
    }
  return { text: `受け付けられていないと分かりました。pending ${first === state ? 'のままな' : 'に戻した'}ので、次に実行されるジョブで送信します。` }
}
