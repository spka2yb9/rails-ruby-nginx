import { Container as ContainerIcon, FolderOutput, Layers, Scale, Table2 } from 'lucide-react'
import { Choice } from '../../components/controls'
import { Journey, Lab } from '../../components/Lab'
import { Rows } from '../../components/Workshop'
import {
  checks,
  describeBuild,
  describeMigrate,
  describeState,
  describeStop,
  describeWork,
  edits,
  files,
  killed,
  layerRows,
  migrateBeats,
  places,
  starts,
  stateRows,
  states,
  stopBeats,
  troubles,
  ways,
  workRows,
  type CheckItem,
  type Edit,
  type File,
  type Place,
  type Start,
  type State,
  type Trouble,
  type Way,
} from '../../labs/delivery/container'
import './container.css'

export interface BuildView {
  file: File
  edit: Edit
}
export function BuildLab({ view, select }: { view: BuildView; select: (v: BuildView) => void }) {
  const { file, edit } = view
  const rows = layerRows(file, edit)
  return (
    <Lab
      title="1か所を変えて、イメージを作り直す"
      icon={Layers}
      badge="実行記録"
      options={
        <>
          <Choice label="Dockerfile" options={files} value={file} onChange={(file) => select({ ...view, file })} />
          <Choice label="前のビルドから変えたもの" options={edits} value={edit} onChange={(edit) => select({ ...view, edit })} />
        </>
      }
      tone={edit === 'view' ? (file === 'all_first' ? 'bad' : 'good') : undefined}
      result={describeBuild(file, edit)}
    >
      <ol className="layer-list" aria-label="Dockerfileの行ごとの結果">
        {rows.map(({ stage, line, cached, seconds }, i) => (
          <li key={i} className={cached ? undefined : 'ran'}>
            {stage && <b>{stage !== rows[i - 1]?.stage && stage}</b>}
            <code>{line}</code>
            <span>{cached ? '前の結果を使った' : `実行した　${seconds ? `${seconds}秒` : '1秒未満'}`}</span>
          </li>
        ))}
      </ol>
    </Lab>
  )
}

export function StopLab({ start, select }: { start: Start; select: (v: Start) => void }) {
  return (
    <Lab
      title="名簿を作成している途中で、コンテナを止める"
      icon={ContainerIcon}
      badge="実行記録"
      options={<Choice label="Pumaを起動する書き方" options={starts} value={start} onChange={select} />}
      tone={killed(start) ? 'bad' : 'good'}
      result={describeStop(start)}
    >
      <Journey
        id={start}
        names={['ブラウザ', 'Docker', 'コンテナのPID 1']}
        beats={stopBeats(start)}
        start="コンテナの中でPumaが動いています。名簿の作成には5秒かかります。"
      />
    </Lab>
  )
}

export interface StateView {
  item: CheckItem
  state: State
}
export function StateLab({ view, select }: { view: StateView; select: (v: StateView) => void }) {
  const { item, state } = view
  return (
    <Lab
      title="コンテナで動かして見つかった問題を調べる"
      icon={FolderOutput}
      badge="実行記録"
      options={
        <>
          <Choice label="調べること" options={checks} value={item} onChange={(item) => select({ ...view, item })} />
          <Choice label="状態" options={states} value={state} onChange={(state) => select({ ...view, state })} />
        </>
      }
      tone={state === 'before' ? 'bad' : 'good'}
      result={describeState(item, state)}
    >
      <Rows label="調べた手順と結果" columns={['手順', '結果']} rows={stateRows(item, state)} />
    </Lab>
  )
}

export function MigrateLab({ place, select }: { place: Place; select: (v: Place) => void }) {
  return (
    <Lab
      title="3つのコンテナを同時に起動する"
      icon={Table2}
      badge="実行記録"
      options={<Choice label="マイグレーションを実行する場所" options={places} value={place} onChange={select} />}
      tone={place === 'each' ? 'bad' : 'good'}
      result={describeMigrate(place)}
    >
      <Journey
        id={place}
        names={['手順', 'コンテナ1', 'コンテナ2', 'コンテナ3']}
        beats={migrateBeats(place)}
        start="eventsテーブルにカラムを追加するマイグレーションが、まだ実行されていません。"
      />
    </Lab>
  )
}

export interface ChoiceView {
  trouble: Trouble
  way: Way
}
export function ChoiceLab({ view, select }: { view: ChoiceView; select: (v: ChoiceView) => void }) {
  const { trouble, way } = view
  return (
    <Lab
      title="CapistranoとEC2から移行したときに変わる作業"
      icon={Scale}
      badge="架空の事例"
      options={
        <>
          <Choice label="困っていること" options={troubles} value={trouble} onChange={(trouble) => select({ ...view, trouble })} />
          <Choice label="移行した後の動かし方" options={ways} value={way} onChange={(way) => select({ ...view, way })} />
        </>
      }
      result={describeWork(trouble, way)}
    >
      <Rows
        label="移行の前と後の作業"
        columns={['作業', '今の構成', '変化', '移行した後']}
        rows={workRows(trouble, way).map((r) => [r.name, r.now, r.change, r.after])}
      />
    </Lab>
  )
}
