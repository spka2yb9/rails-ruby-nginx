import type { ReactNode } from 'react'
import type { Section } from '../content/types'

/** 表の1行：この章の例での内容と、根拠になる節へのリンク（ChapterLink） */
type Row = { text: ReactNode; basis: ReactNode }
/** 原則の章の「効果・代償と代替手段」。lead は表の前に置く判断の要点（2〜3文） */
export type PrincipleJudgment = { lead: ReactNode; benefit: Row; cost: Row; alternative: Row; criterion: Row }

export function principleSection(arg: PrincipleJudgment): Section {
  const rows = [['効果', arg.benefit], ['代償', arg.cost], ['代替手段', arg.alternative], ['判断基準', arg.criterion]] as const
  return {
    id: 'tradeoffs',
    title: '効果・代償と代替手段',
    body: (
      <>
        <p>{arg.lead}</p>
        <div className="table-wrap"><table>
          <thead><tr><th scope="col">観点</th><th scope="col">この章の例</th><th scope="col">根拠の節</th></tr></thead>
          <tbody>
            {rows.map(([label, { text, basis }]) => (
              <tr key={label}><th scope="row">{label}</th><td>{text}</td><td>{basis}</td></tr>
            ))}
          </tbody>
        </table></div>
      </>
    ),
  }
}
