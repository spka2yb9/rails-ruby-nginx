import { useState } from 'react'
import { History, Monitor, PencilLine, RotateCcw, Scale, Smartphone, Timer, UserX } from 'lucide-react'
import { Rows } from '../components/Workshop'
import { Choice } from '../components/controls'
import { DuoSteps, StepNav, useStep } from '../components/Steps'
import {
  cancelMoments,
  cancelWays,
  choices,
  describeCancel,
  describeOrder,
  describeRead,
  levels,
  methods,
  openings,
  orderMoments,
  pickCancel,
  pickOrder,
  pickRead,
  readVersion,
  reopen,
  saveGuide,
  scenes,
  startEditing,
  tried,
  typeGuide,
  versions,
  type CancelWay,
  type Editing,
  type Level,
  type Method,
  type Order,
  type Scene,
  type Screen,
  type VersionView,
} from '../labs/locking'

export function CancelLab({ way, select }: { way: CancelWay; select: (v: CancelWay) => void }) {
  const steps = cancelMoments(way)
  const { changes, results } = pickCancel(way)
  const [at, move] = useStep(way, steps.length)
  return (
    <section className="surface request-lab" aria-label="同じ予約を2人がキャンセルする">
      <div className="panel-head bar">
        <h2 className="panel-title">
          <UserX />
          同じ予約を2人がキャンセルする
        </h2>
        <span className="badge record">Railsの実行記録</span>
      </div>
      <div className="draw-options">
        <Choice label="予約中かどうかの確認方法" options={cancelWays} value={way} onChange={select} />
      </div>
      <div className="race-body">
        <StepNav at={at} last={steps.length} move={move} />
        <DuoSteps
          names={['青木さん', '主催者']}
          moments={steps}
          at={at}
          start="まだSQLを実行していません。2人とも、予約番号2をキャンセルしようとしています。"
          describe={(m) => describeCancel(m, way)}
        />
        <div role="status" className="race-result">
          {at === steps.length && (
            <p className={changes.length > 1 ? 'bad' : 'good'}>
              キャンセルの履歴は{changes.length}件です。
              {results[1] === 'ok'
                ? '1つの予約を、2人ともキャンセルしたことになっています。'
                : 'Bにはキャンセル済みであることを表示できます。'}
            </p>
          )}
        </div>
      </div>
    </section>
  )
}

const screens = [
  { key: 'phone', name: 'スマートフォン', Icon: Smartphone },
  { key: 'pc', name: 'パソコン', Icon: Monitor },
] as const
const fields = [
  { key: 'meeting_place', name: '集合場所' },
  { key: 'belongings', name: '持ち物' },
] as const
export interface EditView {
  sends: boolean
  editing: Editing
}
export function EditLab({ view, select }: { view: EditView; select: (v: EditView) => void }) {
  const { sends, editing } = view
  const { row, forms, log } = editing
  const change = (editing: Editing) => select({ sends, editing })
  const result = (screen: Screen) => {
    const last = log.findLast((l) => l.screen === screen)
    // 最新の内容を開き直した画面には、前の結果を表示しない。
    if (!last || (last.status === 409 && forms[screen] === row)) return ''
    return last.status === 409
      ? '409　ほかの画面で先に保存されていたため、保存できませんでした。入力した内容は残しています。'
      : '303　保存し、最新の内容を表示しました。'
  }
  return (
    <section className="surface request-lab" aria-label="2つの画面でイベントの案内を編集する">
      <div className="panel-head bar">
        <h2 className="panel-title">
          <PencilLine />
          2つの画面でイベントの案内を編集する
        </h2>
        <span className="badge">シミュレーション</span>
      </div>
      <div className="draw-options">
        <Choice
          label="画面を開いたときの lock_version（切り替えると最初に戻ります）"
          options={[
            { value: 'none', label: '送信しない' },
            { value: 'send', label: '保存するときに送信する' },
          ]}
          value={sends ? 'send' : 'none'}
          onChange={(value) => select({ sends: value === 'send', editing: startEditing() })}
        />
        <button disabled={!log.length} onClick={() => change(startEditing())}>
          <RotateCcw size={14} />
          最初から
        </button>
      </div>
      <div className="edit-screens">
        {screens.map(({ key, name, Icon }) => (
          <div key={key} role="group" aria-label={name}>
            <div className="bar">
              <h3>
                <Icon size={16} />
                {name}
              </h3>
              <small>開いたときの lock_version {forms[key].lock_version}</small>
            </div>
            {fields.map((f) => (
              <label key={f.key} className="field">
                {f.name}
                <input
                  value={forms[key][f.key]}
                  maxLength={40}
                  onChange={(e) => change(typeGuide(editing, key, f.key, e.target.value))}
                />
              </label>
            ))}
            <div className="row">
              <button className="primary" onClick={() => change(saveGuide(editing, key, sends))}>
                保存する
              </button>
              <button disabled={forms[key] === row} onClick={() => change(reopen(editing, key))}>
                最新の内容を開き直す
              </button>
            </div>
            <p role="status" className={result(key).startsWith('409') ? 'bad' : ''}>
              {result(key)}
            </p>
          </div>
        ))}
      </div>
      <div className="edit-saved">
        <Rows
          label="保存されている案内"
          columns={['meeting_place', 'belongings', 'lock_version']}
          rows={[[row.meeting_place, row.belongings, String(row.lock_version)]]}
        />
        <h3>保存するときに発行されたSQL</h3>
        {log.length ? (
          <ol className="sent-steps">
            {log.map((l, i) => (
              <li key={i} className={l.status === 409 ? 'refused' : 'saved'}>
                <code>{l.sql}</code>
                <small>
                  {screens.find((s) => s.key === l.screen)!.name + 'から保存'}
                  {l.status === 409 ? '　更新した行は0件' : l.sql.startsWith('UPDATE') ? '　更新した行は1件' : ''}
                </small>
              </li>
            ))}
          </ol>
        ) : (
          <p>どちらかの画面で内容を変更し、「保存する」を押してください。</p>
        )}
      </div>
    </section>
  )
}

export interface ReadView {
  level: Level
  early: boolean
}
export function ReadLab({ view, select }: { view: ReadView; select: (v: ReadView) => void }) {
  const { steps } = pickRead(view.level, view.early)
  const [at, move] = useStep(view, steps.length)
  return (
    <section className="surface request-lab" aria-label="分離レベルと、最初に数えるタイミングを変える">
      <div className="panel-head bar">
        <h2 className="panel-title">
          <Timer />
          予約を数えている間に、1件追加される
        </h2>
        <span className="badge record">MySQLの実行記録</span>
      </div>
      <div className="draw-options">
        <Choice
          label="Aの分離レベル"
          options={levels}
          value={view.level}
          onChange={(level) => select({ ...view, level })}
        />
        <Choice
          label="Aが最初に数えるタイミング"
          options={[
            { value: 'before', label: 'Bが追加する前' },
            { value: 'after', label: 'Bがコミットした後' },
          ]}
          value={view.early ? 'before' : 'after'}
          onChange={(value) => select({ ...view, early: value === 'before' })}
        />
      </div>
      <div className="race-body">
        <StepNav at={at} last={steps.length} move={move} />
        <DuoSteps
          names={['予約を数える', '森さんの予約を追加する']}
          moments={steps.map((s) => ({ who: s.who, sql: s.sql, state: 'done' as const }))}
          at={at}
          start="イベント7の予約は2件です。まだSQLを実行していません。"
          describe={(_, i) => describeRead(view.level, view.early, i)}
        />
      </div>
    </section>
  )
}

export function OrderLab() {
  const [order, select] = useState<Order>('early')
  const steps = orderMoments(order)
  const { booked } = pickOrder(order)
  const [at, move] = useStep(order, steps.length)
  return (
    <section className="surface request-lab ways-lab" aria-label="ロックの前に会員を読み取る">
      <div className="draw-options">
        <Choice
          label="受付処理で最初に読み取る行"
          options={[
            { value: 'early', label: '会員' },
            { value: 'first', label: 'イベント（ロックする）' },
          ]}
          value={order}
          onChange={select}
        />
      </div>
      <div className="race-body">
        <StepNav at={at} last={steps.length} move={move} />
        <DuoSteps
          names={['高橋さんの申し込み', '森さんの申し込み']}
          moments={steps}
          at={at}
          start="定員3人のイベントに、予約が2件あります。"
          describe={(m) => describeOrder(m, order)}
        />
        <div role="status" className="race-result">
          {at === steps.length && (
            <p className={booked > 3 ? 'bad' : 'good'}>定員3人に対して、予約は{booked}件です。</p>
          )}
        </div>
      </div>
    </section>
  )
}

export function VersionLab({ view, select }: { view: VersionView; select: (v: VersionView) => void }) {
  const { index, waited } = readVersion(view)
  return (
    <section className="surface request-lab" aria-label="更新前の行を読み取る">
      <div className="panel-head bar">
        <h2 className="panel-title">
          <History />
          予約番号2の、どの内容が読み取られるか
        </h2>
        <span className="badge">シミュレーション</span>
      </div>
      <div className="draw-options">
        <Choice
          label="最初にSELECTを実行したタイミング"
          options={openings}
          value={view.at}
          onChange={(at) => select({ ...view, at })}
        />
        <Choice
          label="キャンセルの処理"
          options={[
            { value: 'done', label: 'コミット済み' },
            { value: 'open', label: '未コミット' },
          ]}
          value={view.committed ? 'done' : 'open'}
          onChange={(value) => select({ ...view, committed: value === 'done' })}
        />
        <Choice
          label="読み取り方"
          options={[
            { value: 'plain', label: '通常のSELECT' },
            { value: 'lock', label: 'FOR UPDATE' },
          ]}
          value={view.lock ? 'lock' : 'plain'}
          onChange={(value) => select({ ...view, lock: value === 'lock' })}
        />
      </div>
      <div className="race-body">
        <ol className="row-versions">
          {versions.map((v, i) => (
            <li key={v.by} aria-current={i === index || undefined} className={i < index ? 'skipped' : ''}>
              <small>
                {i === 0 ? 'テーブルにある行' : 'undoログから作った、更新前の内容'}
                {i === 0 && !view.committed && '（未コミット）'}
              </small>
              <b>{v.name}</b>
              <code>{v.status}</code>
              <span>{v.by}で保存した内容</span>
              {i === index && <strong>この内容を読み取る</strong>}
            </li>
          ))}
        </ol>
        <p role="status">
          {waited && 'キャンセルの処理がコミットするのを待ってから、'}
          {view.lock
            ? `${waited ? '' : '最初のSELECTのタイミングに関係なく、'}コミット済みの最新の内容を読み取ります。`
            : index === 0
              ? '最初のSELECTの時点でコミットされていたので、テーブルにある行をそのまま読み取ります。'
              : `新しいほうから${index}つ分の変更は最初のSELECTの時点でコミットされていませんでした。その前の内容を、待たずに読み取ります。`}
        </p>
      </div>
    </section>
  )
}

export interface ChooseView {
  scene: Scene
  method: Method
}
export function ChooseLab({ view, select }: { view: ChooseView; select: (v: ChooseView) => void }) {
  const { fit, again, wait, note } = choices[view.scene][view.method]
  const record = tried(view.scene, view.method)
  return (
    <section className="surface request-lab" aria-label="場面ごとに方法を比べる">
      <div className="panel-head bar">
        <h2 className="panel-title">
          <Scale />
          場面ごとに方法を比べる
        </h2>
        <span className="badge">比較</span>
      </div>
      <div className="draw-options">
        <Choice
          label="場面"
          options={scenes}
          value={view.scene}
          onChange={(scene) => select({ ...view, scene })}
        />
        <Choice
          label="方法"
          options={methods}
          value={view.method}
          onChange={(method) => select({ ...view, method })}
        />
      </div>
      <div className="race-body choose-result" role="status">
        <dl className="facts">
          <div>
            <dt>この場面に向いているか</dt>
            <dd>
              <b>{fit}</b>
            </dd>
          </div>
          <div>
            <dt>確認し直すタイミング</dt>
            <dd>{again}</dd>
          </div>
          <div>
            <dt>ロックを待つ処理</dt>
            <dd>{wait}</dd>
          </div>
        </dl>
        <p>{note}</p>
        {record && <p className="small">{record}</p>}
      </div>
    </section>
  )
}
