import { ReceiptJapaneseYen } from 'lucide-react'
import { Check, Choice } from '../../components/controls'
import { Bars, Lab } from '../../components/Lab'
import { Rows } from '../../components/Workshop'
import { contracts, cuts, review, serverPlans, type Plan } from '../../labs/measure/bill'

export function BillLab({ plan, select }: { plan: Plan; select: (plan: Plan) => void }) {
  const { bars, rows, result, tone } = review(plan)
  return (
    <Lab
      title="1か月の請求を見直す"
      icon={ReceiptJapaneseYen}
      badge="シミュレーション"
      options={
        <>
          <Choice label="アプリのサーバー" options={serverPlans} value={plan.servers} onChange={(servers) => select({ ...plan, servers })} />
          <fieldset className="ctl ctl-choice ctl-checks">
            <legend>ほかの対策</legend>
            {cuts.map(({ id, label }) => (
              <Check
                key={id}
                label={label}
                checked={plan.cuts.includes(id)}
                onChange={(on) => select({ ...plan, cuts: on ? [...plan.cuts, id] : plan.cuts.filter((cut) => cut !== id) })}
              />
            ))}
          </fieldset>
          <Choice label="1年間の割引" options={contracts} value={plan.contract} onChange={(contract) => select({ ...plan, contract })} />
        </>
      }
      tone={tone}
      result={result}
    >
      <Bars label="1か月の請求" unit="円" rows={bars} />
      {rows.length > 0 && <Rows label="選んだ対策" columns={['対策', '1か月に減る額', '作業', '失うもの']} rows={rows} />}
      <p className="assumption">
        料金と作業時間は架空の値です。1か月は730時間、受付が始まる日は1か月に2日、割引はいつも動かすサーバーとDBが2割引きになると仮定しています。
      </p>
    </Lab>
  )
}
