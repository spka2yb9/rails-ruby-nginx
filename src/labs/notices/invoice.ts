import data from '../../../examples/invoices/records.json'
import { yen, type Result } from './payment'

/** 第58章「請求書と消費税」と「請求書の訂正と保存」の記録。 */
export const invoiceData = data
type Invoice = typeof data.may

export const topics = [
  { value: 'rounding', label: '5月分の消費税額' },
  { value: 'reissue', label: '3月分の作り直し' },
] as const
export type Topic = (typeof topics)[number]['value'] | 'fix'
export const roundings = [
  { value: 'unit', label: '1つずつ計算' },
  { value: 'line', label: '行ごとに計算' },
  { value: 'rate', label: '税率ごとに1回' },
] as const
export type Rounding = (typeof roundings)[number]['value']
export const pricings = [
  { value: 'overwritten', label: '料金を上書き' },
  { value: 'dated', label: '適用開始日の違う行を追加' },
] as const
export type Pricing = (typeof pricings)[number]['value']
export const fixes = [
  { value: 'rewritten', label: '発行した行を変更' },
  { value: 'added', label: '訂正した請求書を追加' },
] as const
export type Fix = (typeof fixes)[number]['value']
export interface Bill {
  topic: Topic
  rounding: Rounding
  pricing: Pricing
  fix: Fix
}

export interface Row {
  cells: string[]
  /** 発行した請求書と違う列 */
  off?: number[]
  kind?: 'sum' | 'sent'
}
export interface Sheet extends Result {
  invoice?: Invoice
  columns: string[]
  rows: Row[]
}

const day = (date: string) => `${+date.slice(5, 7)}月${+date.slice(8)}日`
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0)
export const total = (invoice: Invoice) => sum(invoice.totals.map((t) => t.amount))
export const tax = (invoice: Invoice) => sum(invoice.totals.map((t) => t.tax))
const differ = (ours: string[], sent: string[], from: number) => ours.flatMap((cell, i) => (i >= from && cell !== sent[i] ? i : []))

/** 開いた日ごとの金額と、発行した請求書の金額を並べる。taxes は行ごとの消費税額。税率ごとに計算する場合は渡さず、行の消費税額を空欄にする。 */
function compare(invoice: Invoice, sent: Invoice, taxes?: number[]) {
  const [handout, cookie] = invoice.lines
  const totals = (i: Invoice) => i.totals.flatMap((t) => [yen(t.amount), yen(t.tax)])
  const ours = taxes
    ? invoice.totals.flatMap((t, n) => [yen(t.amount), yen(sum(taxes.filter((_, i) => i % 2 === n)))])
    : totals(invoice)
  const [bottom, theirs] = [['合計', '', ...ours], ['発行した請求書', '', ...totals(sent)]]
  return {
    invoice,
    columns: [
      '開いた日',
      '数',
      `資料 ${yen(handout.unit_price)}（${handout.tax_rate}%）`,
      '消費税額',
      `クッキー ${yen(cookie.unit_price)}（${cookie.tax_rate}%）＊`,
      '消費税額',
    ],
    rows: [
      ...invoice.lines.flatMap((line, i): Row[] =>
        i % 2
          ? []
          : [{ cells: [day(line.used_on), String(line.quantity), ...[i, i + 1].flatMap((n) => [yen(invoice.lines[n].amount), taxes ? yen(taxes[n]) : ''])] }],
      ),
      { cells: bottom, off: differ(bottom, theirs, 2), kind: 'sum' },
      { cells: theirs, kind: 'sent' },
    ] as Row[],
  }
}

export function sheetOf({ topic, rounding, pricing, fix }: Bill): Sheet {
  if (topic === 'rounding') {
    const taxes = rounding === 'rate' ? undefined : data.taxes.map((t) => t[rounding])
    const ours = taxes ? sum(taxes) : tax(data.may)
    const gap = tax(data.may) - ours
    return {
      ...compare(data.may, data.may, taxes),
      good: !gap,
      text: `消費税額は${yen(ours)}で、` + (gap ? `発行した請求書より${yen(gap)}少なくなりました。` : '発行した請求書と同じです。'),
    }
  }
  if (topic === 'reissue') {
    const [ours, sent] = [data.march[pricing], data.march.dated]
    const gap = total(sent) - total(ours)
    return {
      ...compare(ours, sent),
      good: !gap,
      text: `請求額は${yen(total(ours))}で、` + (gap ? `発行した請求書より${yen(gap)}少なくなりました。` : '発行した請求書と同じです。'),
    }
  }
  const cells = (name: string, i: Invoice) => [
    `${name} ${i.number}`,
    day(i.issued_on),
    String(i.lines.find((l) => l.used_on === '2027-05-15')!.quantity),
    ...i.totals.map((t) => yen(t.amount)),
    yen(tax(i)),
    yen(total(i)),
  ]
  const [sent, first] = [cells('ホテルに届いた', data.may), cells('予約サービスの', data.fix[fix][0])]
  return {
    columns: ['請求書の番号', '発行日', '5月15日の数', '資料', 'クッキー＊', '消費税額', '請求額'],
    rows: [
      { cells: sent, kind: 'sent' },
      { cells: first, off: differ(first, sent, 1) },
      ...(fix === 'added' ? [{ cells: cells('予約サービスの', data.fix.added[1]) }] : []),
    ],
    good: fix === 'added',
    text:
      fix === 'added'
        ? `最初の請求書は${yen(total(data.fix.added[0]))}のまま残り、訂正した請求書は${yen(total(data.fix.added[1]))}です。`
        : `同じ番号の請求書がホテルでは${yen(total(data.may))}、予約サービスでは${yen(total(data.fix.rewritten[0]))}になりました。`,
  }
}
