import { Archive, Copy, ListPlus, Table2, Trash2 } from 'lucide-react'
import { CodeBlock } from '../../components/code'
import { Lab } from '../../components/Lab'
import { Choice } from '../../components/controls'
import { SqlList } from '../lead/parts'
import { Verdicts } from '../waiting/parts'
import { RowChanges, SqlRows } from './parts'
import {
  associations,
  busy,
  created,
  dependents,
  describeDesign,
  describeEdit,
  describeKeeping,
  describeOverlap,
  describeRemoval,
  designs,
  edits,
  foreignKeys,
  keepings,
  names,
  operations,
  pickDesign,
  pickEdit,
  pickKeeping,
  pickOverlap,
  pickRemoval,
  removers,
  requests,
  screens,
  writings,
  type Association,
  type Dependent,
  type Design,
  type Edit,
  type ForeignKey,
  type Keeping,
  type Operation,
  type Remover,
  type Request,
  type Screen,
  type Writing,
} from '../../labs/models/assignments'

export interface DesignView {
  design: Design
  request: Request
}
export function DesignLab({ view, select }: { view: DesignView; select: (v: DesignView) => void }) {
  const run = pickDesign(view.design, view.request)
  return (
    <Lab
      title="解説員を保存する場所を変える"
      icon={Table2}
      badge="実行記録"
      options={
        <>
          <Choice label="保存する場所" options={designs} value={view.design} onChange={(design) => select({ ...view, design })} />
          <Choice label="主催者の依頼" options={requests} value={view.request} onChange={(request) => select({ ...view, request })} />
        </>
      }
      tone={run.pages.every((p) => p.fit) ? 'good' : 'bad'}
      result={describeDesign(view.design, view.request)}
    >
      <CodeBlock title="実行したコード（event は天体観測会、photo は写真教室）" lang="rb" code={run.code} />
      <RowChanges side columns={run.columns} before={run.before} after={run.after} />
      <Verdicts
        label="募集ページに表示される解説員"
        columns={['イベント', '依頼された解説員', '募集ページに表示される解説員']}
        rows={run.pages.map((p) => ({ cells: [p.title, names(p.wanted), names(p.shown)], fit: p.fit }))}
      />
    </Lab>
  )
}

export interface EditView {
  edit: Edit
  writing: Writing
}
export function EditLab({ view, select }: { view: EditView; select: (v: EditView) => void }) {
  const run = pickEdit(view.edit, view.writing)
  const [text, tone] = describeEdit(view.edit, view.writing)
  return (
    <Lab
      title="編集画面から解説員を変える"
      icon={ListPlus}
      badge="実行記録"
      options={
        <>
          <Choice label="主催者の操作" options={edits} value={view.edit} onChange={(edit) => select({ ...view, edit })} />
          <Choice label="保存の書き方" options={writings} value={view.writing} onChange={(writing) => select({ ...view, writing })} />
        </>
      }
      tone={tone}
      result={text}
    >
      <SqlRows
        id={view.edit + view.writing}
        code={run.code}
        columns={run.columns}
        start={run.start}
        steps={run.steps}
        note="SELECT文と、カラムの前のテーブル名は省略しています。"
      >
        <p className="lab-note">解説員のIDは、1が西川さん、2が岡田さん、3が三浦さん、4が藤田さんです。</p>
      </SqlRows>
    </Lab>
  )
}

export interface RemovalView {
  dependent: Dependent
  key: ForeignKey
  method: Remover
}
export function RemovalLab({ view, select }: { view: RemovalView; select: (v: RemovalView) => void }) {
  const run = pickRemoval(view.key, view.dependent, view.method)
  const [text, tone] = describeRemoval(view.key, view.dependent, view.method)
  return (
    <Lab
      title="イベントID 10の下書きを削除する"
      icon={Trash2}
      badge="実行記録"
      options={
        <>
          <Choice label="has_many の dependent" options={dependents} value={view.dependent} onChange={(dependent) => select({ ...view, dependent })} />
          <Choice label="event_id の外部キー制約" options={foreignKeys} value={view.key} onChange={(key) => select({ ...view, key })} />
          <Choice label="削除するメソッド" options={removers} value={view.method} onChange={(method) => select({ ...view, method })} />
        </>
      }
      tone={tone}
      result={text}
    >
      <SqlRows
        id={view.dependent + view.key + view.method}
        code={`event = Event.find(10)\nevent.${view.method}`}
        columns={run.columns}
        start={run.start}
        steps={run.steps}
        note="event を読むSELECT文と、カラムの前のテーブル名は省略しています。"
      />
    </Lab>
  )
}

export interface OverlapView {
  association: Association
  operation: Operation
}
export function OverlapLab({ view, select }: { view: OverlapView; select: (v: OverlapView) => void }) {
  const { association, operation } = view
  const run = pickOverlap(association, operation)
  const [text, tone] = describeOverlap(association, operation)
  return (
    <Lab
      title="割り当てから見たイベントを調べる"
      icon={Copy}
      badge="実行記録"
      options={
        <>
          <Choice label="has_many のオプション" options={associations} value={association} onChange={(v) => select({ ...view, association: v })} />
          <Choice label="操作" options={operations} value={operation} onChange={(v) => select({ ...view, operation: v })} />
        </>
      }
      tone={tone}
      result={text}
    >
      <CodeBlock title="app/models/event.rb（一部）" lang="rb" code={run.declaration} />
      <CodeBlock title="実行したコード" lang="rb" code={run.code} />
      {operation === 'list' ? (
        <SqlList sql={run.sql} mark={/FROM events/} />
      ) : operation === 'move' ? (
        <div className={run.same ? 'event-objects one' : 'event-objects'}>
          <section>
            <h3>
              <code>event</code>
              {run.same && (
                <>
                  {' と '}
                  <code>assignment.event</code>
                </>
              )}
            </h3>
            <p>{run.same ? '同じオブジェクト' : '日程を変更したオブジェクト'}</p>
            <b>{run.move.event} 開始</b>
          </section>
          {!run.same && (
            <section className="other">
              <h3>
                <code>assignment.event</code>
              </h3>
              <p>読み直した別のオブジェクト</p>
              <b>{run.move.other} 開始</b>
            </section>
          )}
          <section className="fixed">
            <h3>{busy.title}</h3>
            <p>三浦さんの別の担当</p>
            <b>
              {busy.from}〜{busy.to.split(' ')[1]}
            </b>
          </section>
        </div>
      ) : (
        <div className={run.same ? 'event-objects one' : 'event-objects'}>
          <section>
            <h3>
              <code>event</code>
            </h3>
            <p>まだ保存していない「{created}」</p>
          </section>
          <section className={run.same ? undefined : 'other'}>
            <h3>
              <code>assignment.event</code>
            </h3>
            <p>{run.same ? `同じ「${created}」のオブジェクト` : 'nil'}</p>
          </section>
        </div>
      )}
    </Lab>
  )
}

export interface KeepingView {
  keeping: Keeping
  screen: Screen
}
export function KeepingLab({ view, select }: { view: KeepingView; select: (v: KeepingView) => void }) {
  const run = pickKeeping(view.keeping, view.screen)
  const [text, tone] = describeKeeping(view.keeping, view.screen)
  return (
    <Lab
      title="石川さんが活動を終えた後の画面"
      icon={Archive}
      badge="実行記録"
      options={
        <>
          <Choice label="残し方" options={keepings} value={view.keeping} onChange={(keeping) => select({ ...view, keeping })} />
          <Choice label="開く画面" options={screens} value={view.screen} onChange={(screen) => select({ ...view, screen })} />
        </>
      }
      tone={tone}
      result={text}
    >
      <RowChanges side columns={run.columns} before={run.before} after={run.after} />
      <div className="screen-run">
        <CodeBlock title="画面で実行したコード" lang="rb" code={run.code} />
        <SqlList sql={run.sql} mark={/deleted_at|retired_on/} />
        <p className="lab-note">
          戻り値　<code>{JSON.stringify(run.value)}</code>
        </p>
        {view.screen === 'again' && (
          <p className="lab-note">テーブルの行は登録する前のものです。SQLは SELECT 文だけを表示しています。</p>
        )}
      </div>
    </Lab>
  )
}
