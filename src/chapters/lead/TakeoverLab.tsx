import { ClipboardList, SearchCode } from 'lucide-react'
import { Choice } from '../../components/controls'
import { Console, Lab } from '../../components/Lab'
import { addDays, dateName } from '../../labs/lead/calendar'
import { commandsOf, dangers, dayOptions, plan, surveys, type Danger, type Day } from '../../labs/lead/takeover'
import { Schedule } from './parts'

/** 調査した日ごとのコマンドと出力。4日目までと5日目からを、別の節で表示する。 */
export function SurveyLab({ day, select }: { day: Day; select: (day: Day) => void }) {
  const early = Number(day) < 5
  return (
    <Lab
      title="引き継ぐアプリを調べる"
      icon={SearchCode}
      badge="実行記録"
      options={
        <Choice label="調査した日" options={dayOptions.filter((d) => (Number(d.value) < 5) === early)} value={day} onChange={select} />
      }
    >
      <h3>{surveys[day].title}</h3>
      <Console key={day} prompt={surveys[day].prompt} commands={commandsOf(day)} />
    </Lab>
  )
}

export function DangerLab({ order, set }: { order: readonly Danger[]; set: (order: readonly Danger[]) => void }) {
  const { rows, late, text } = plan(order)
  return (
    <Lab title="危険に対応する順番を決める" icon={ClipboardList} badge="シミュレーション" tone={late ? 'bad' : 'good'} result={text}>
      <p className="lab-note">
        先に対応する順に押してください。もう一度押すと外れます。選んでいない危険には、選んだものの後で、見つけた順に対応します。
      </p>
      <div className="row choices">
        {dangers.map((d) => {
          const at = order.indexOf(d.id)
          return (
            <button key={d.id} aria-pressed={at >= 0} onClick={() => set(at < 0 ? [...order, d.id] : order.filter((id) => id !== d.id))}>
              {at < 0 ? d.name : `${at + 1}　${d.name}`}
            </button>
          )
        })}
        <button disabled={!order.length} onClick={() => set([])}>
          選び直す
        </button>
      </div>
      <Schedule
        label="1人で1つずつ対応したときの期間"
        from="2027-08-02"
        to="2027-10-18"
        rows={rows.map((r) => ({
          name: r.name,
          periods: [
            {
              name: r.from === r.to ? dateName(r.from) : `${dateName(r.from)}〜${dateName(r.to)}`,
              from: r.from,
              to: addDays(r.to, 1),
              tone: r.late ? 4 : 0,
            },
            ...(r.by ? [{ name: `期限は${dateName(r.by)}`, from: r.by, to: addDays(r.by, 1), tone: 2 as const }] : []),
          ],
          note: r.note,
        }))}
      />
    </Lab>
  )
}
