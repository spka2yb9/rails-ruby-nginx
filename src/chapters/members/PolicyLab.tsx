import { KeyRound, UsersRound } from 'lucide-react'
import { Check, Choice } from '../../components/controls'
import { Journey, Lab } from '../../components/Lab'
import {
  lanes,
  leaks,
  linkOf,
  people,
  pickRequest,
  pickVisit,
  policyData,
  requests,
  summaryOf,
  traceOf,
  type Operation,
  type Person,
  type Writing,
} from '../../labs/members/policy'
import './members.css'

const writings: { value: Writing; label: string }[] = [
  { value: 'scattered', label: '条件を3か所に書く' },
  { value: 'plain', label: 'ポリシーにまとめる' },
]
const call = 'ReservationPolicy.new(@account, ticket).update?'
const { view, action, policy } = policyData.conditions.staff
const conditions: Record<Writing, [string, string, boolean][]> = {
  scattered: [
    ['名簿のリンク', '@event.organizer == @account', view],
    ['edit と update', 'ticket.account == @account || @account.manages?(ticket.event)', action],
  ],
  plain: [
    ['名簿のリンク', call, policy],
    ['edit と update', call, policy],
  ],
}

/** 判定の書き方を切り替えて、画面のリンクとサーバーのレスポンスが食い違う人を探す。 */
export function PermissionLab({ writing, select }: { writing: Writing; select: (v: Writing) => void }) {
  return (
    <Lab
      title="予約番号1の名前を変更できる人"
      icon={UsersRound}
      badge="実行記録"
      options={<Choice label="判定の書き方" options={writings} value={writing} onChange={select} />}
      tone={writing === 'scattered' ? 'bad' : 'good'}
      result={
        writing === 'scattered'
          ? 'スタッフの名簿にはリンクがないのに、編集画面が開き、変更も保存されました。'
          : 'スタッフには編集画面も変更も404を返しました。ほかの4人のレスポンスは変わっていません。'
      }
    >
      <div className="scroll">
        <table className="permission-table" aria-label="人ごとのリンクとレスポンス">
          <thead>
            <tr>
              <th>人</th>
              <th>「名前を変更」のリンク</th>
              <th>編集画面を開く</th>
              <th>変更を送信する</th>
              <th>保存された名前</th>
            </tr>
          </thead>
          <tbody>
            {people.map(({ value, label }) => {
              const visit = pickVisit(writing, value)
              return (
                <tr key={value} className={leaks(visit) ? 'leak' : undefined}>
                  <th scope="row">{label}</th>
                  <td>{linkOf(visit)}</td>
                  <td>{visit.edit}</td>
                  <td>{visit.update}</td>
                  <td>{visit.name}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
        <table className="permission-table" aria-label="スタッフの判定">
          <thead>
            <tr>
              <th>条件を書いた場所</th>
              <th>条件</th>
              <th>スタッフの結果</th>
            </tr>
          </thead>
          <tbody>
            {conditions[writing].map(([place, code, value]) => (
              <tr key={place}>
                <th scope="row">{place}</th>
                <td>
                  <code>{code}</code>
                </td>
                <td>{String(value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Lab>
  )
}

export interface PunditView {
  person: Person
  operation: Operation
  verify: boolean
}
const operations: { value: Operation; label: string }[] = [
  { value: 'roster', label: '名簿' },
  { value: 'update', label: '名前の変更' },
  { value: 'check_in', label: '受付' },
]

/** Punditを使うアプリで、リクエストがどの行まで進んだかを順番に見る。 */
export function PunditLab({ view, select }: { view: PunditView; select: (v: PunditView) => void }) {
  const { person, operation, verify } = view
  const record = pickRequest(person, operation, verify)
  return (
    <Lab
      title="リクエストがどこまで進んだかを調べる"
      icon={KeyRound}
      badge="実行記録"
      options={
        <>
          <Choice label="人" options={people.slice(0, 4)} value={person} onChange={(v) => select({ ...view, person: v })} />
          <Choice label="操作" options={operations} value={operation} onChange={(v) => select({ ...view, operation: v })} />
          <Check label="verify_authorized を付ける" checked={verify} onChange={(v) => select({ ...view, verify: v })} />
        </>
      }
    >
      <Journey
        id={person + operation + verify}
        names={lanes}
        beats={traceOf(operation, verify, record)}
        start={requests[operation] + ' を送信します。'}
      >
        {(_, end) => (
          <div role="status" className="race-result">
            <p className={record.status < 300 ? (operation === 'check_in' ? 'bad' : 'good') : undefined}>
              {end ? summaryOf(operation, verify, person) : '「次へ」を押すと、続きの処理を表示します。'}
            </p>
          </div>
        )}
      </Journey>
    </Lab>
  )
}
