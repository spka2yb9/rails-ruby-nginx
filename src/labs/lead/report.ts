import records from '../../../examples/event_report/records.json'

export const reportData = records

/** 変更履歴とほかの記録から、動作を残すかどうかを決める。lines は app/models/event_report.rb の行番号。 */
export const behaviors = [
  {
    value: 'floor',
    label: '率の切り捨て',
    lines: [22],
    commit: 2,
    log: ['5月24日の問い合わせ', '講演会の空席は1席あったが、開催レポートを見た主催者が、電話で満席と答えていた。'],
    said: '100%と出ていれば、問い合わせに満席と答えています。',
    tone: 'good',
    verdict: '残す動作です。四捨五入に戻すと、空席があるのに「定員の100%」と表示されます。',
  },
  {
    value: 'held',
    label: '仮予約の数え方',
    lines: [13, 14, 15],
    commit: 6,
    log: ['第46章で決めた仕様', '資料代の支払いを待つ間は、仮予約（held）にする。期限を過ぎた仮予約の行は削除しない。'],
    said: '参加予定は名簿と同じ人数になるはずです。',
    tone: 'bad',
    verdict: '直す不具合です。資料の部数からは仮予約を除いていますが、参加予定では直し忘れています。',
  },
  {
    value: 'eight',
    label: 'イベントID 8の条件',
    lines: [21, 22, 23],
    commit: 3,
    log: ['ほかの記録', '見つかりませんでした。'],
    said: '6月は会場が決まっておらず、定員を仮に100人で登録していました。今は実際の定員を登録しています。',
    tone: 'good',
    verdict: '理由がなくなった条件です。今回の修正には含めず、写真教室の主催者と決めてから、別の変更で削除します。',
  },
  {
    value: 'late',
    label: '締め切り後のキャンセル',
    lines: [8, 9, 10, 11, 12],
    commit: 5,
    log: ['第14章で決めた仕様', '前日の18時に変更を締め切り、名簿を印刷する。'],
    said: '印刷会社には、締め切り後にキャンセルした人の分も注文しています。',
    tone: 'good',
    verdict: '残す動作です。キャンセルした人の資料も注文済みなので、部数に含めます。',
  },
] as const
export type Behavior = (typeof behaviors)[number]['value']
export const pickBehavior = (value: Behavior) => {
  const found = behaviors.find((b) => b.value === value)!
  return { ...found, commit: { number: found.commit, ...records.commits[found.commit - 1] } }
}

/** git blameの出力のうち、選んだ行の前後だけを出す。 */
export function blameAround(lines: readonly number[], margin = 3) {
  const from = Math.max(1, lines[0] - margin)
  return records.blame
    .slice(from - 1, lines.at(-1)! + margin)
    .map((text, i) => ({ text, on: lines.includes(from + i) }))
}

export const levels = [
  { value: 'typical', label: '予約中だけ' },
  { value: 'kinds', label: '本番にある種類' },
  { value: 'edges', label: '境界値も加える' },
] as const
export type Level = (typeof levels)[number]['value']
export const pickLevel = (level: Level) => records.levels.find((l) => l.level === level)!
export const mistakes: Record<string, string> = {
  held: '仮予約の人の資料も部数に含める',
  eight: '写真教室でも率を表示する',
  round: '率を四捨五入にする',
  exact: '締め切りちょうどのキャンセルを含めない',
  today: '今日の申し込みを日本時間の日付で数える',
}
export const foundBy = (level: Level) =>
  records.mistakes.map((m) => ({ name: mistakes[m.mistake], found: m.found.includes(level) }))

/** 過去の変更にかかった時間（架空）。実装と、それ以外に分ける。 */
export const pastChanges = [
  { name: '率の切り捨て', work: 1, extra: 2, why: '四捨五入にしていた理由を調べた' },
  { name: '写真教室の率', work: 1, extra: 2, why: 'ほかのイベントの表示が変わっていないことを手作業で確認した' },
  { name: '今日の申し込み', work: 1, extra: 4, why: '条件の違うイベントの画面を、手作業で確認した' },
  { name: '締め切り後のキャンセル', work: 3, extra: 5, why: '部数の計算を間違え、もう一度修正した' },
  { name: '仮予約の人の資料', work: 1, extra: 7, why: '参加予定の修正が漏れ、今回もう一度調べている' },
]
export const extraNow = pastChanges.reduce((n, c) => n + c.extra, 0) / pastChanges.length
export const plans = [
  { name: '整理しない', cost: 0, extra: extraNow },
  { name: '条件を整理する', cost: 12, extra: 1 },
  { name: '全部書き直す', cost: 60, extra: 0.5 },
]
export const hoursOf = (plan: (typeof plans)[number], changes: number) => plan.cost + plan.extra * changes
/** 何回目の変更から、整理しない場合より合計の時間が短くなるか。 */
export const breakEven = (plan: (typeof plans)[number]) => Math.floor(plan.cost / (extraNow - plan.extra)) + 1
export const cheapest = (changes: number) => plans.reduce((a, b) => (hoursOf(b, changes) < hoursOf(a, changes) ? b : a))

export const steps = [
  { step: '1_name', title: 'キャンセルの判定をメソッドに分ける', kind: 'リファクタリング' },
  { step: '2_count', title: 'ループを外し、部数を合計で求める', kind: 'リファクタリング' },
  { step: '3_count', title: '手順2を取り消し、部数は今までどおり別に数える', kind: 'リファクタリング' },
  { step: '4_held', title: '仮予約を参加予定から除く', kind: '不具合の修正' },
  { step: '5_copies', title: '部数を合計で求める', kind: 'リファクタリング' },
  { step: '6_today', title: '今日の申し込みを日本時間の日付で数える', kind: '不具合の修正' },
] as const
export type Way = 'steps' | 'rewrite'
export const examplesOf = (step: string) => records.steps.find((s) => s.step === step)!.examples
/** RSpecの失敗メッセージから、期待した値と実際の値を取り出す。 */
export const gap = (message: string | null) => {
  const [, expected, got] = /expected: (.+)\n\s+got: (.+)/.exec(message ?? '') ?? []
  return { expected, got }
}
/** 書き直した版で失敗したテスト。直したい不具合かどうかを分ける。 */
export const meant = ['期限を過ぎた仮予約が1件', '今日の朝8時に届いた申し込みが1件']
