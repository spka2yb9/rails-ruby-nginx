import data from '../../examples/seats/records.json'
import queries from '../../examples/seats/queries.json'
import type { Table } from './sqlSteps'

export { data as seatData, queries as seatQueries }
export type Status = 'confirmed' | 'cancelled'
export interface Ticket {
  id: number
  event: number
  account: number
  name: string
  status: Status
}
export const events = [
  { id: 7, title: '夜の天体観測会', capacity: 3 },
  { id: 8, title: 'はじめての写真教室', capacity: 6 },
  { id: 9, title: '星図を読む会', capacity: 10 },
]
export const firstTickets: Ticket[] = [
  { id: 1, event: 7, account: 2, name: '青木 葵', status: 'cancelled' },
  { id: 2, event: 7, account: 1, name: '伊藤', status: 'confirmed' },
  { id: 3, event: 7, account: 2, name: '青木 葵', status: 'confirmed' },
  { id: 4, event: 8, account: 1, name: '伊藤', status: 'confirmed' },
]
export const toggle = (tickets: Ticket[], id: number): Ticket[] =>
  tickets.map((t) =>
    t.id === id ? { ...t, status: t.status === 'confirmed' ? 'cancelled' : 'confirmed' } : t,
  )

/** 変更履歴。伊藤さんの予約（予約番号2）だけ、申し込んだ後に名前を変更している。 */
const actions = (t: Ticket) => [
  'booked',
  ...(t.id === 2 ? ['renamed'] : []),
  ...(t.status === 'cancelled' ? ['cancelled'] : []),
]
const values = (rows: (string | number)[][]) =>
  rows.map((r) => '(' + r.map((v) => (typeof v === 'number' ? v : `'${v}'`)).join(', ') + ')').join(',\n  ')
export const seatSetup = (tickets: Ticket[]) => `
CREATE TABLE events (id INTEGER PRIMARY KEY, title TEXT NOT NULL, capacity INTEGER NOT NULL);
CREATE TABLE reservations (
  id INTEGER PRIMARY KEY, event_id INTEGER NOT NULL, account_id INTEGER NOT NULL,
  name TEXT NOT NULL, status TEXT NOT NULL
);
CREATE TABLE booking_changes (id INTEGER PRIMARY KEY, reservation_id INTEGER NOT NULL, action TEXT NOT NULL);
INSERT INTO events VALUES ${values(events.map((e) => [e.id, e.title, e.capacity]))};
INSERT INTO reservations VALUES ${values(tickets.map((t) => [t.id, t.event, t.account, t.name, t.status]))};
INSERT INTO booking_changes (reservation_id, action) VALUES ${values(tickets.flatMap((t) => actions(t).map((a) => [t.id, a])))};`

export const roster = (tickets: Ticket[]) =>
  events.map((e) => {
    const names = tickets.filter((t) => t.event === e.id && t.status === 'confirmed').map((t) => t.name)
    return { ...e, names, remaining: Math.max(0, e.capacity - names.length) }
  })

/** SQLが返した残席数を名簿と比べる。remaining カラムがない結果は比べない。 */
export function compareSeats(table: Table | undefined, tickets: Ticket[]) {
  const title = table?.columns.indexOf('title') ?? -1
  const remaining = table?.columns.indexOf('remaining') ?? -1
  if (!table || title < 0 || remaining < 0) return undefined
  return roster(tickets).flatMap((e) => {
    const row = table.values.find((v) => v[title] === e.title)
    if (!row) return [`${e.title}が結果に含まれていません。`]
    return row[remaining] === String(e.remaining)
      ? []
      : [`${e.title}の残席数は、名簿では${e.remaining}、SQLでは${row[remaining]}です。`]
  })
}

export const countWays = [
  { value: 'each', label: 'イベントごとに数える' },
  { value: 'group', label: 'まとめて集計する' },
  { value: 'where', label: 'WHEREで絞り込む' },
  { value: 'on', label: 'ONで絞り込む' },
] as const
export type CountWay = (typeof countWays)[number]['value']
export const pickCount = (name: CountWay, total: number) =>
  data.counts.find((c) => c.name === name && c.events === total)!

export type Operator = keyof typeof data.judgements
export const judgeSteps = (operator: Operator) => data.judgements[operator]
type Judged = ReturnType<typeof judgeSteps>[number]
export function describeJudge(step: Judged) {
  if (!step.who) return `名簿は${step.roster.length}人、定員は${step.capacity}人です。`
  if (step.status === null)
    return `予約済みの${step.roster.length}人は変わらず、定員だけが${step.capacity}人になりました。`
  if (step.status === 409) return `満席なので409を返し、${step.who}さんの申し込みを受け付けませんでした。`
  if (step.status === 204) return `${step.who}さんの予約をキャンセルし、1席空きました。`
  return step.roster.length > step.capacity
    ? `定員は${step.capacity}人なのに、${step.who}さんの申し込みを受け付けて${step.roster.length}人になりました。`
    : `${step.who}さんの申し込みを受け付けました。`
}
