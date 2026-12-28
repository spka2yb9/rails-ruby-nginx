import { DoorOpen, GitCompareArrows, MapPin, PhoneCall } from 'lucide-react'
import { Rows } from '../../components/Workshop'
import { Choice } from '../../components/controls'
import { Journey, Lab } from '../../components/Lab'
import { PatchView, SpecBoard } from './parts'
import {
  boards,
  callBeats,
  callers,
  callLanes,
  describeTrial,
  designs,
  intakePaths,
  pauseSpots,
  pickCall,
  pickPause,
  pickPlace,
  pickTrial,
  places,
  requests,
  rules,
  scenes,
  stillOpen,
  type Caller,
  type Design,
  type PauseSpot,
  type Place,
  type Request,
  type Rule,
  type Scene,
} from '../../labs/windows/intake'

const patches = import.meta.glob<string>('/examples/intake/changes/*.diff', { query: '?raw', import: 'default', eager: true })
const patchOf = (name: string) => patches[`/examples/intake/changes/${name}.diff`]

export function PauseLab({ spot, select }: { spot: PauseSpot; select: (v: PauseSpot) => void }) {
  const open = stillOpen(spot)
  return (
    <Lab
      title="受付停止の条件を追加する"
      icon={DoorOpen}
      badge="実行記録"
      options={<Choice label="条件を追加した場所" options={pauseSpots} value={spot} onChange={select} />}
      tone={open.length ? 'bad' : 'good'}
      result={
        open.length
          ? `受付を停止しても、${open.length === 3 ? '3つの申し込み経路のどれでも' : open.join('と') + 'では'}予約を登録できました。`
          : '受付を停止すると、3つの申し込み経路のどれからも申し込めなくなりました。'
      }
    >
      {spot === 'none' ? <p>コードはまだ変更していません。</p> : <PatchView patch={patchOf(spot)} paths={intakePaths} />}
      <SpecBoard label="申し込み経路ごとのRSpecの結果" groups={boards(pickPause(spot).examples)} />
    </Lab>
  )
}

export interface CallView {
  from: Caller
  scene: Scene
}
export function CallLab({ view, select }: { view: CallView; select: (v: CallView) => void }) {
  const { saved } = pickCall(view.from, view.scene)
  return (
    <Lab
      title="予約の受付処理を呼び出す"
      icon={PhoneCall}
      badge="実行記録"
      options={
        <>
          <Choice label="呼び出し元" options={callers} value={view.from} onChange={(from) => select({ ...view, from })} />
          <Choice label="イベントの状態と入力" options={scenes} value={view.scene} onChange={(scene) => select({ ...view, scene })} />
        </>
      }
      result={
        saved
          ? `予約番号${saved.id}の予約が登録されました。申し込み経路は ${saved.source}、履歴に記録された人は${saved.actor[0] === 3 ? '森さん' : '主催者'}です。`
          : '予約も履歴も追加されていません。'
      }
    >
      <Journey
        id={view.from + view.scene}
        names={callLanes}
        beats={callBeats(view.from, view.scene)}
        start="まだ何も送信していません。森さんは天体観測会（イベントID 7）を予約していません。"
      />
    </Lab>
  )
}

export interface TrialView {
  request: Request
  design: Design
}
export function TrialLab({ view, select }: { view: TrialView; select: (v: TrialView) => void }) {
  const { patch, files, examples } = pickTrial(view.request, view.design)
  return (
    <Lab
      title="同じ仕様変更を2つの設計で比べる"
      icon={GitCompareArrows}
      badge="実行記録"
      options={
        <>
          <Choice label="仕様変更" options={requests} value={view.request} onChange={(request) => select({ ...view, request })} />
          <Choice label="受付処理の書き方" options={designs} value={view.design} onChange={(design) => select({ ...view, design })} />
        </>
      }
      result={describeTrial(view.request, view.design)}
    >
      <PatchView patch={patchOf(patch)} paths={intakePaths} />
      <Rows
        label="変更したファイル"
        columns={['ファイル', '追加した行', '削除した行']}
        rows={files.map((f) => [intakePaths[f.file], String(f.added), String(f.removed)])}
      />
      <SpecBoard label="申し込み経路ごとのRSpecの結果" groups={boards(examples)} />
    </Lab>
  )
}

export interface PlaceView {
  rule: Rule
  place: Place
}
export function PlaceLab({ view, select }: { view: PlaceView; select: (v: PlaceView) => void }) {
  const results = pickPlace(view.rule, view.place)
  const off = results.filter((r) => !r.fits).length
  return (
    <Lab
      title="ルールを書く場所を変える"
      icon={MapPin}
      badge="実行記録"
      options={
        <>
          <Choice label="ルール" options={rules} value={view.rule} onChange={(rule) => select({ ...view, rule })} />
          <Choice label="書く場所" options={places} value={view.place} onChange={(place) => select({ ...view, place })} />
        </>
      }
      tone={off ? 'bad' : 'good'}
      result={off ? `4つの操作のうち${off}つが、期待と違う結果になりました。` : '4つの操作とも、期待どおりの結果になりました。'}
    >
      <Rows
        label="操作ごとの結果"
        columns={['操作', '保存', '履歴に記録された人', '期待した結果か']}
        rows={results.map((r) => [r.name, r.saved ? '保存された' : 'エラー', r.log, r.fits ? '期待どおり' : '期待と違う'])}
      />
    </Lab>
  )
}
