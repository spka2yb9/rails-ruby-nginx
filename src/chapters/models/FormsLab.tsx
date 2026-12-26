import { FormInput, GitCompareArrows, ListChecks, ShieldCheck, UserPlus } from 'lucide-react'
import { CodeBlock, extractRegion } from '../../components/code'
import { Lab } from '../../components/Lab'
import { Choice } from '../../components/controls'
import { brief } from '../../labs/models/rows'
import { Verdicts } from '../waiting/parts'
import { RowChanges, SqlRows } from './parts'
import {
  changes,
  checks,
  describeCheck,
  describePermit,
  describePlace,
  describeSave,
  describeSignup,
  edits,
  inputs,
  ownColumns,
  permits,
  pickCheck,
  pickPermit,
  pickSave,
  pickSignup,
  pickSpecs,
  places,
  savings,
  shown,
  signupColumns,
  situations,
  ways,
  type Change,
  type Check,
  type Edit,
  type Input,
  type Permit,
  type Place,
  type Saving,
  type Situation,
  type Way,
} from '../../labs/models/forms'
import nested from '../../../examples/event_forms/signup/nested/way.rb?raw'
import steps from '../../../examples/event_forms/signup/steps/way.rb?raw'
import form from '../../../examples/event_forms/signup/form/way.rb?raw'

export interface SaveView {
  saving: Saving
  input: Input
}
export function SaveLab({ view, select }: { view: SaveView; select: (v: SaveView) => void }) {
  const run = pickSave(view.saving, view.input)
  const [text, tone] = describeSave(view.saving, view.input)
  return (
    <Lab
      title="3行の開始時刻を10分遅らせて送信する"
      icon={FormInput}
      badge="実行記録"
      options={
        <>
          <Choice label="保存の書き方" options={savings} value={view.saving} onChange={(saving) => select({ ...view, saving })} />
          <Choice label="送信した内容" options={inputs} value={view.input} onChange={(input) => select({ ...view, input })} />
        </>
      }
      tone={tone}
      result={text}
    >
      <div className="sent-saved">
        <section className="sent-screen" aria-label="送信した後の画面">
          <h3>
            送信した後の画面<small>{run.status}</small>
          </h3>
          {run.screen ? (
            <>
              {run.screen.errors.map((e) => (
                <p key={e}>{e}</p>
              ))}
              {run.screen.rows.map((row, i) => (
                <div key={i}>
                  <span>{row.starts_at}</span>
                  <span>{row.title || <i>（空）</i>}</span>
                  {row.errors.map((e) => (
                    <p key={e}>{e}</p>
                  ))}
                </div>
              ))}
            </>
          ) : (
            <small>募集ページへ移動しました。</small>
          )}
        </section>
        <RowChanges columns={ownColumns} before={run.before} after={run.after} />
      </div>
      <ol className="transactions" aria-label="発行されたトランザクション">
        {run.transactions.map((t, i) => (
          <li key={i} className={t.end === 'ROLLBACK' ? 'undone' : undefined}>
            {['BEGIN', ...t.sql.map((s) => brief(s).replace(/^UPDATE schedule_items SET .* WHERE /, 'UPDATE ')), t.end].map((s) => (
              <code key={s}>{s}</code>
            ))}
          </li>
        ))}
      </ol>
      <p className="lab-note">破線の枠が1つのトランザクションです。SELECT文と、UPDATE文の内容は省略しています。</p>
    </Lab>
  )
}

export interface PermitView {
  permit: Permit
  edit: Edit
}
export function PermitLab({ view, select }: { view: PermitView; select: (v: PermitView) => void }) {
  const run = pickPermit(view.permit, view.edit)
  const [text, tone] = describePermit(view.permit, view.edit)
  return (
    <Lab
      title="許可する項目を変えて、進行表を更新する"
      icon={ShieldCheck}
      badge="実行記録"
      options={
        <>
          <Choice label="許可する項目" options={permits} value={view.permit} onChange={(permit) => select({ ...view, permit })} />
          <Choice label="送信した内容" options={edits} value={view.edit} onChange={(edit) => select({ ...view, edit })} />
        </>
      }
      tone={tone}
      result={text}
    >
      <div className="run-view">
        <CodeBlock title="コントローラーの params.expect（一部）" lang="rb" code={run.list} />
        <div className="sent-saved">
          <div className="row-changes sent-values">
            <section>
              <h3>送信した値</h3>
              <div className="scroll">
                <table aria-label="送信した値">
                  <thead>
                    <tr>
                      {run.sent.columns.map((c) => (
                        <th key={c.name}>{c.name}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {run.sent.rows.map((row, i) => (
                      <tr key={i}>
                        {row.map((value, at) => {
                          const { name, kept } = run.sent.columns[at]
                          const text = name === 'starts_at' ? value.slice(11) : value
                          return <td key={name}>{kept || !text ? text : <del>{text}</del>}</td>
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
          <RowChanges columns={run.columns} before={run.before} after={run.after} />
        </div>
      </div>
      <p className="lab-note">取り消し線の値は、許可されていないため取り除かれました。画面の最後にある、新しい行のための空の入力欄は省いています。</p>
    </Lab>
  )
}

export interface CheckView {
  check: Check
  change: Change
}
export function CheckLab({ view, select }: { view: CheckView; select: (v: CheckView) => void }) {
  const run = pickCheck(view.check, view.change)
  const [text, tone] = describeCheck(view.check, view.change)
  return (
    <Lab
      title="同じ時刻の行がないかを確認する"
      icon={GitCompareArrows}
      badge="実行記録"
      options={
        <>
          <Choice label="確認する場所" options={checks} value={view.check} onChange={(check) => select({ ...view, check })} />
          <Choice label="送信した内容" options={changes} value={view.change} onChange={(change) => select({ ...view, change })} />
        </>
      }
      tone={tone}
      result={text}
    >
      <SqlRows
        id={view.check + view.change}
        columns={ownColumns}
        start={run.start}
        steps={run.steps}
        note="行を読み込むSELECT文と、カラムの前のテーブル名は省略し、日時は日本時間に直しています。"
      >
        {!!run.errors.length && (
          <ul className="row-errors" aria-label="行に付いたエラー">
            {run.errors.map((r) => (
              <li key={r.title}>
                <b>{r.title}</b>
                {r.errors.join('、')}
              </li>
            ))}
          </ul>
        )}
      </SqlRows>
    </Lab>
  )
}

export interface SignupView {
  way: Way
  situation: Situation
}
export function SignupLab({ view, select }: { view: SignupView; select: (v: SignupView) => void }) {
  const [text, tone] = describeSignup(view.way, view.situation)
  return (
    <Lab
      title="高橋さんが、会員登録と申し込みを1つの画面から送信する"
      icon={UserPlus}
      badge="実行記録"
      options={
        <>
          <Choice label="保存の書き方" options={ways} value={view.way} onChange={(way) => select({ ...view, way })} />
          <Choice label="状況" options={situations} value={view.situation} onChange={(situation) => select({ ...view, situation })} />
        </>
      }
      tone={tone}
      result={text}
    >
      <div className="signup-stages">
        {pickSignup(view.way, view.situation).map((stage) => (
          <section key={stage.label}>
            <h3>{stage.label}</h3>
            {stage.screens.map((s, i) => (
              <p key={i} className={s.status === 303 ? 'moved' : 'refused'}>
                {stage.screens.length > 1 && <span>{i + 1}つ目</span>}
                <b>{s.status}</b>
                {shown(s)}
              </p>
            ))}
            <RowChanges changed columns={signupColumns} before={stage.before} after={stage.after} />
          </section>
        ))}
      </div>
      <p className="lab-note">変わった行だけを表示しています。見出しの行数は、テーブル全体の行数です。</p>
    </Lab>
  )
}

const code: Record<Place, string> = { nested, steps, form }
export function PlaceLab({ view, select }: { view: Place; select: (v: Place) => void }) {
  const [text, tone] = describePlace(view)
  return (
    <Lab
      title="同じ5つのテストを実行する"
      icon={ListChecks}
      badge="実行記録"
      options={<Choice label="保存処理を書く場所" options={places} value={view} onChange={select} />}
      tone={tone}
      result={text}
    >
      <div className="run-view">
        <CodeBlock title="テストから呼び出すメソッド。戻り値はエラーの配列" lang="rb" code={extractRegion(code[view], 'way')} />
        <Verdicts
          label="テストの結果"
          columns={['テスト', '結果']}
          rows={pickSpecs(view).map((e) => ({ cells: [e.name, e.result], fit: e.passed }))}
        />
      </div>
    </Lab>
  )
}
