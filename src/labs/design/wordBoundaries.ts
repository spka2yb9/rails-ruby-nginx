import records from '../../../examples/reservation_split/records.json'

// ---- 第0節 言葉の意味 ----
export const speakers = [
  { value: 'seats', label: '受付担当' },
  { value: 'money', label: '会計担当' },
  { value: 'people', label: '解説員' },
] as const
export type Speaker = (typeof speakers)[number]['value']
const bookingWords: Record<string, string> = { confirmed: '確定', held: '仮予約', cancelled: 'キャンセル' }
const paymentWords: Record<string, string> = {
  paid: '支払い済み',
  processing: '支払いを確認中',
  refund_pending: '返金待ち',
  refunded: '返金済み',
}
const { counted } = records.words
export const amount = counted.money.amount
export const countOf = (who: Speaker) => counted[who].count
/** 11件の申し込み。counted は、選んだ人が数えた行。 */
export const applications = (who: Speaker) =>
  records.words.rows.map((r) => ({
    id: r.id,
    name: r.name,
    booking: bookingWords[r.status],
    payment: r.payment ? paymentWords[r.payment] : '当日払い',
    counted: counted[who].ids.includes(r.id),
  }))
const answers: Record<Speaker, string> = {
  seats: '仮予約の2件も席を使うので、受付担当は9件と数えます。残りは1席です。',
  money: 'キャンセルした1件も、まだ返金していないので、会計担当は6件、3,000円と数えます。',
  people: '仮予約の2件は参加が決まっていないので、解説員は7人と数えます。',
}
export const describeCount = (who: Speaker) => answers[who]

// ---- 第1節 一緒に変更する範囲 ----
export const scopes = [
  { value: 'one', label: 'すべて予約の行に' },
  { value: 'seats', label: '席だけをイベントと一緒に' },
  { value: 'each', label: 'すべて別々に' },
] as const
export type Scope = (typeof scopes)[number]['value']
/** 1つの枠は、一緒に確認して保存するデータ */
export const groupsOf: Record<Scope, string[][]> = {
  one: [['イベントの定員', '席', '領収書の宛名', '班', '来場時刻']],
  seats: [['イベントの定員', '席'], ['領収書の宛名'], ['班', '来場時刻']],
  each: [['イベントの定員'], ['席'], ['領収書の宛名'], ['班', '来場時刻']],
}
const operations = {
  arrive: '受付で伊藤さんの来場を記録する',
  overlap: '会計担当が宛名を、解説員が班を、同時に変える',
  last_seat: '残り1席に2人が同時に申し込む',
} as const
type Operation = keyof typeof operations
export const scopeRun = (way: Scope, operation: Operation) =>
  records.scopes.runs.find((r) => r.way === way && r.operation === operation)!
export function tryScope(way: Scope) {
  return (Object.keys(operations) as Operation[]).map((operation) => {
    const { results, seats, arrived, receipt_name, team } = scopeRun(way, operation)
    const outcome = {
      arrive: arrived ? `${arrived}の来場を記録した` : '宛名が空欄なので保存できない',
      overlap: results.accountant === 'ok' ? `宛名は「${receipt_name}」、班は${team}班になった` : '班だけが変わり、宛名はエラーになった',
      last_seat: seats > 10 ? `2人とも予約し、10席に${seats}件入った` : '1人が予約し、もう1人には満席と表示した',
    }[operation]
    return { operation, name: operations[operation], outcome, fit: results.accountant !== 'ActiveRecord::StaleObjectError' && !results.desk?.includes('Invalid') && seats <= 10 }
  })
}
const scopeWords: Record<Scope, string> = {
  one: '領収書の宛名と関係のない操作まで保存できませんでした。',
  seats: '3つの操作がすべて成功し、定員も守れました。',
  each: '席を1件ずつ保存すると、定員を超えて予約が入りました。',
}
export const describeScope = (way: Scope) => scopeWords[way]
export const { limited, touched } = records.scopes

// ---- 第2節 ドメインイベント ----
export const shares = [
  { value: 'direct', label: '確定の処理の中で呼ぶ' },
  { value: 'after', label: 'コミットした後に呼ぶ' },
  { value: 'saved', label: '保存してジョブから呼ぶ' },
] as const
export type Share = (typeof shares)[number]['value']
export const mishaps = [
  { value: 'none', label: '問題なし' },
  { value: 'error', label: '解説員が未登録' },
  { value: 'stop', label: 'コミット直後に停止' },
] as const
export type Mishap = (typeof mishaps)[number]['value']
/** 1つの枠は、1つのトランザクション */
export const transactionsOf: Record<Share, string[][]> = {
  direct: [['予約の確定', '領収書', '来場の記録', '確認メール']],
  after: [['予約の確定'], ['領収書'], ['来場の記録'], ['確認メール']],
  saved: [['予約の確定', '3つの処理の予定'], ['領収書'], ['来場の記録'], ['確認メール']],
}
const receivers = [
  ['receipt', 'IssueReceipt', '作成した'],
  ['attendance', 'AddAttendance', '追加した'],
  ['mail', 'SendConfirmation', '送信予定に入れた'],
] as const
export function runShare(way: Share, trouble: Mishap) {
  const { steps } = records.notify.runs.find((r) => r.way === way && r.trouble === trouble)!
  const when = ['支払いの結果が届いた直後', '1分後のジョブの後', '解説員を登録した後のジョブの後']
  return steps.slice(0, trouble === 'error' ? 3 : 2).map((step, i) => {
    const parts = receivers.map(([key, name, done]) => (step[key] ? done : (step.waiting as string[]).includes(name) ? '処理待ち' : 'ない'))
    return {
      when: when[i],
      booking: bookingWords[step.reservation],
      parts,
      fit: step.reservation === 'confirmed' && !parts.includes('ない'),
    }
  })
}
const shareWords: Record<Share, Record<Mishap, string>> = {
  direct: {
    none: '予約の確定と3つの処理を1つのトランザクションで保存しました。',
    error: '解説員を登録するまで、支払った伊藤さんの予約が確定しませんでした。',
    stop: 'コミットした後の停止なので、4つとも保存されています。',
  },
  after: {
    none: '予約を確定した後に、3つの処理が順番に終わりました。',
    error: '解説員を登録しても、来場の記録と確認メールは実行されません。',
    stop: '予約だけが確定し、3つの処理はどれも実行されません。',
  },
  saved: {
    none: '予約と一緒に保存した3つの処理を、ジョブが実行しました。',
    error: '失敗した来場の記録だけが残り、解説員を登録した後のジョブで終わりました。',
    stop: '処理の予定が残っていたので、次のジョブで3つとも終わりました。',
  },
}
export const describeShare = (way: Share, trouble: Mishap) => shareWords[way][trouble]
export const { added, repeated } = records.notify

// ---- 第3節 途中で失敗した振り替え ----
export const plans = [
  { value: 'early', label: '元の席を先にキャンセル' },
  { value: 'late', label: '元の席を最後にキャンセル' },
  { value: 'saved', label: '最後にキャンセルし、進み具合を保存' },
] as const
export type Plan = (typeof plans)[number]['value']
export const accidents = [
  { value: 'none', label: '問題なし' },
  { value: 'declined', label: 'カードの拒否' },
  { value: 'stop', label: '請求の直後に停止' },
  { value: 'lost', label: '20分停止し、その間に満席' },
] as const
export type Accident = (typeof accidents)[number]['value']
/** 枠は1つのトランザクション。外部のAPIへの請求は、どの枠にも入らない。 */
export const orderOf: Record<Plan, { parts: string[]; outside?: boolean }[]> = {
  early: [
    { parts: ['元の席をキャンセル'] },
    { parts: ['新しい席を仮予約'] },
    { parts: ['資料代を請求'], outside: true },
    { parts: ['新しい席を確定'] },
  ],
  late: [
    { parts: ['新しい席を仮予約'] },
    { parts: ['資料代を請求'], outside: true },
    { parts: ['新しい席を確定'] },
    { parts: ['元の席をキャンセル'] },
  ],
  saved: [
    { parts: ['新しい席を仮予約', '「請求中」と保存'] },
    { parts: ['資料代を請求'], outside: true },
    { parts: ['新しい席を確定'] },
    { parts: ['元の席をキャンセル', '「完了」と保存'] },
  ],
}
const seatWords: Record<string, string> = { confirmed: '確定', held: '仮予約', cancelled: 'キャンセル' }
const stepWords: Record<string, string> = { charging: '請求中', done: '完了', undone: '取り消し済み' }
/** 予約サービスが結果を知らない請求は、ミナト決済の状態を括弧で添える。 */
const feeOf = (payment: string | null, charged: string | null) =>
  payment === 'processing' ? '請求済み（結果を未確認）' : ({ paid: '請求済み', failed: '拒否された', refunded: '返金済み' } as Record<string, string>)[charged ?? ''] ?? '―'
export function runTransfer(plan: Plan, accident: Accident) {
  const { steps } = records.transfers.find((r) => r.way === plan && r.trouble === accident)!
  return steps.map((step, i) => ({
    when: i ? 'ジョブを実行した後' : accident === 'stop' || accident === 'lost' ? '停止した直後' : '振り替えの直後',
    from: seatWords[step.from],
    to: step.to ? seatWords[step.to] : '―',
    fee: feeOf(step.payment, step.charged),
    step: step.step ? stepWords[step.step] : '保存していない',
    /** 確定した席が1つだけで、請求もその席と合っている */
    fit:
      (step.from === 'confirmed') !== (step.to === 'confirmed') &&
      (step.to === 'confirmed' ? step.charged === 'paid' : step.charged !== 'paid' || step.step === 'charging'),
  }))
}
const planWords: Record<Plan, Record<Accident, string>> = {
  early: {
    none: '天体観測会の席に移りました。',
    declined: '元の席には別の人が申し込んでいて、戻せませんでした。天体観測会の仮予約も、15分で期限が切れます。',
    stop: 'ジョブが請求の結果を調べ、天体観測会の席が確定しました。',
    lost: '資料代は返金しましたが、元の席もなくなりました。',
  },
  late: {
    none: '天体観測会の席に移りました。',
    declined: '元の席は残りました。天体観測会の仮予約は、15分で期限が切れます。',
    stop: '天体観測会の席が確定した後も、元の席が残りました。',
    lost: '資料代を返金し、元の席が残りました。',
  },
  saved: {
    none: '天体観測会の席に移り、進み具合も完了になりました。',
    declined: '天体観測会の仮予約を取り消し、元の席を残しました。',
    stop: 'ジョブが「請求中」の行を見つけて、元の席のキャンセルまで進めました。',
    lost: '天体観測会の席を確保できないので返金し、元の席を残しました。',
  },
}
export const describePlan = (plan: Plan, accident: Accident) => planWords[plan][accident]

// ---- 第4節 分けないほうがよい場合 ----
export const styles = [
  { value: 'plain', label: 'Railsの標準の書き方' },
  { value: 'layered', label: '集約とイベントを入れた書き方' },
] as const
export type Style = (typeof styles)[number]['value']
export function noteFiles(style: Style) {
  const { files, change } = records.notes[style]
  const names = [...new Set([...files, ...change].map((f) => f.file))].sort()
  return names.map((file) => {
    const edit = change.find((c) => c.file === file)
    return { file, lines: files.find((f) => f.file === file)?.lines ?? 0, added: edit?.added ?? 0, removed: edit?.removed ?? 0 }
  })
}
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0)
export function noteTotals(style: Style) {
  const rows = noteFiles(style)
  const edited = rows.filter((r) => r.added || r.removed)
  return {
    files: rows.filter((r) => r.lines).length,
    lines: sum(rows.map((r) => r.lines)),
    edited: edited.length,
    added: sum(edited.map((r) => r.added)),
    removed: sum(edited.map((r) => r.removed)),
  }
}
/** 同じテストのうち、失敗したものの名前 */
export const failedNotes = (style: Style) => records.notes[style].examples.filter((e) => !e.passed).map((e) => e.name)
export function describeStyle(style: Style) {
  const { files, lines, edited } = noteTotals(style)
  return `${files}ファイル${lines}行で作り、終了日を足すために${edited}ファイルを直しました。`
}
