import records from '../../../examples/legacy_import/records.json'

export const migrationData = records

export const runs = [
  { value: 'first', label: '1回目のリハーサル' },
  { value: 'second', label: '2回目のリハーサル' },
  { value: 'twice', label: '前もって移し、当日に追加' },
] as const
export type Run = (typeof runs)[number]['value']

export const views = [
  { value: 'numbers', label: '数の比較' },
  { value: 'wrong', label: '値が違った行' },
  { value: 'reasons', label: '移さなかった行' },
] as const
export type View = (typeof views)[number]['value']

type Name = keyof typeof records.runs.first.numbers
const names: [Name, string, string][] = [
  ['events', '観察会', '回'],
  ['upcoming', 'これから開く観察会', '回'],
  ['members', '会員', '人'],
  ['active', '予約（取消と保留を除く）', '件'],
  ['cancelled', '予約（取消）', '件'],
  ['held', '予約（保留）', '件'],
  ['paid', '入金額の合計', '円'],
]
const count = (n: number, unit: string) => n.toLocaleString('ja-JP') + unit

const items: Record<string, string> = { day: '開催日', undecided: '開催日', paid: '入金額', status: '状態' }
const kinds: Record<string, string> = { event: '観察会', member: '会員', booking: '予約' }

export function rehearse(run: Run) {
  const { numbers, wrong, reasons, seconds } = records.runs[run]
  const rows = names.map(([name, label, unit]) => {
    const { old, moved, refused, gap } = numbers[name]
    return {
      name: label,
      cells: [count(old, unit), count(moved, unit), count(refused, unit), gap ? count(Math.abs(gap), unit) + (gap > 0 ? '多い' : '少ない') : 'なし'],
      gap,
    }
  })
  return {
    rows,
    gaps: rows.filter((r) => r.gap),
    wrong: Object.entries(wrong).map(([key, { count: lines, sample }]) => ({
      item: items[key],
      no: String(sample[0]),
      before: String(sample[1]),
      after: key === 'paid' ? count(Number(sample[2]), '円') : String(sample[2]),
      lines,
    })),
    reasons: reasons.map((r) => ({ kind: kinds[r.kind], reason: r.reason, lines: r.count, sample: r.sample })),
    seconds,
  }
}

/** 数字を9に置き換えた書き方と、その行数。 */
export const patternRows = Object.entries(records.patterns).map(([item, found]) => [
  item,
  Object.entries(found)
    .map(([pattern, lines]) => `${pattern}（${count(lines, '行')}）`)
    .join('、'),
])
