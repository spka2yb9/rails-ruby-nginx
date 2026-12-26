import { ReceiptJapaneseYen } from 'lucide-react'
import type { ReactNode } from 'react'
import { Choice } from '../../components/controls'
import { Lab } from '../../components/Lab'
import { fixes, pricings, roundings, sheetOf, topics, type Bill, type Fix } from '../../labs/notices/invoice'

/** 湖畔ホテルの過去の請求書を作り直した記録。 */
export function InvoiceLab({ bill, select }: { bill: Bill; select: (v: Bill) => void }) {
  return (
    <Sheet
      title="湖畔ホテルの請求書を作り直す"
      bill={bill}
      options={
        <>
          <Choice label="調べること" options={topics} value={bill.topic} onChange={(topic) => select({ ...bill, topic })} />
          {bill.topic === 'rounding' ? (
            <Choice label="消費税額の計算" options={roundings} value={bill.rounding} onChange={(rounding) => select({ ...bill, rounding })} />
          ) : (
            <Choice label="4月1日の変更" options={pricings} value={bill.pricing} onChange={(pricing) => select({ ...bill, pricing })} />
          )}
        </>
      }
    />
  )
}

/** 発行した5月分の請求書の人数を直した記録。 */
export function FixLab({ fix, select }: { fix: Fix; select: (v: Fix) => void }) {
  return (
    <Sheet
      title="発行した請求書の人数を直す"
      bill={{ topic: 'fix', rounding: 'rate', pricing: 'dated', fix }}
      options={<Choice label="直し方" options={fixes} value={fix} onChange={select} />}
    />
  )
}

function Sheet({ title, bill, options }: { title: string; bill: Bill; options: ReactNode }) {
  const { invoice, columns, rows, good, text } = sheetOf(bill)
  return (
    <Lab title={title} icon={ReceiptJapaneseYen} badge="実行記録" options={options} tone={good ? 'good' : 'bad'} result={text}>
      {invoice && (
        <p className="bill-head">
          <b>{invoice.customer} 御中</b>
          <span>請求書の番号 {invoice.number}</span>
          <span>発行 {invoice.issuer}</span>
        </p>
      )}
      <div className="scroll">
        <table className="bill" aria-label={invoice ? '作り直した請求書' : '請求書の一覧'}>
          <thead>
            <tr>
              {columns.map((column, i) => (
                <th key={i}>{column}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, n) => (
              <tr key={n} className={row.kind}>
                {row.cells.map((cell, i) => (
                  <td key={i} className={row.off?.includes(i) ? 'off' : undefined}>
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Lab>
  )
}
