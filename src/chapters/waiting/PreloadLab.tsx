import { GitFork, MemoryStick, PlugZap, ServerCrash, UsersRound } from 'lucide-react'
import { CodeBlock, extractRegion } from '../../components/code'
import { Choice } from '../../components/controls'
import { Bars, Journey, Lab } from '../../components/Lab'
import { Rows } from '../../components/Workshop'
import {
  eagers,
  pickLoad,
  pickMemory,
  pickStart,
  pickViewer,
  places,
  preloads,
  scenes,
  steps,
  stores,
  type LoadPick,
  type Place,
  type Preload,
  type Scene,
  type Step,
  type Store,
} from '../../labs/waiting/preload'
import { END, pickWay, ways, type Way } from '../../labs/waiting/memory'
import config from '../../../examples/preload/puma.rb?raw'
import rackup from '../../../examples/preload/config.ru?raw'
import { Logs, Spans, Verdicts } from './parts'

export function LoadLab({ pick, select }: { pick: LoadPick; select: (v: LoadPick) => void }) {
  const r = pickLoad(pick)
  return (
    <Lab
      title="アプリを読み込むプロセスとタイミング"
      icon={GitFork}
      badge="実行記録"
      options={
        <>
          <Choice
            label="preload_app!"
            options={preloads}
            value={pick.preload}
            onChange={(preload) => select({ ...pick, preload })}
          />
          <Choice
            label="config.eager_load"
            options={eagers}
            value={pick.eager}
            onChange={(eager) => select({ ...pick, eager })}
          />
        </>
      }
      tone={r.late ? 'bad' : 'good'}
      result={`Railsとgemを${r.rails}回、Eventクラスを${r.event}回読み込みました。${r.late ? '最初のリクエストは、Eventクラスの読み込みが終わるまで待ちます。' : '最初のリクエストが届く前に、読み込みが終わっています。'}`}
    >
      <Journey
        id={pick.preload + pick.eager}
        names={['マスタープロセス', 'ワーカー0', 'ワーカー1']}
        beats={r.beats}
        start="Pumaを起動します。まだ何も読み込んでいません。"
      >
        {(_, end) =>
          end && (
            <Rows
              label="読み込んだタイミング"
              columns={['読み込んだもの', 'マスタープロセス', 'ワーカー0', 'ワーカー1']}
              rows={r.table}
            />
          )
        }
      </Journey>
    </Lab>
  )
}

export interface MemoryView {
  preload: Preload
  step: Step
}
export function MemoryLab({ view, select }: { view: MemoryView; select: (v: MemoryView) => void }) {
  const r = pickMemory(view.preload, view.step)
  const other = preloads.map((p) => ({ ...p, ...pickMemory(p.value, view.step) }))
  const max = Math.max(...other.flatMap((o) => o.processes.map((p) => p.rss)))
  return (
    <Lab
      title="3つのプロセスのメモリ使用量"
      icon={MemoryStick}
      badge="実行記録"
      options={
        <>
          <Choice
            label="preload_app!"
            options={preloads}
            value={view.preload}
            onChange={(preload) => select({ ...view, preload })}
          />
          <Choice
            label="測定したタイミング"
            options={steps}
            value={view.step}
            onChange={(step) => select({ ...view, step })}
          />
        </>
      }
      result={`RSSの合計は${r.rss}MB、PSSの合計は${r.pss}MBです。`}
    >
      <Bars
        label="RSS（共有しているメモリも、プロセスごとに全部数える）"
        unit="MB"
        max={max}
        rows={r.processes.map((p) => ({ label: p.name, parts: [{ name: 'RSS', value: p.rss, tone: 3 }] }))}
      />
      <Bars
        label="PSS（共有しているメモリを、プロセスの数で割って数える）"
        unit="MB"
        max={max}
        rows={r.processes.map((p) => ({ label: p.name, parts: [{ name: 'PSS', value: p.pss, tone: 0 }] }))}
      />
      <Rows
        label="読み込み方による違い"
        columns={['3つのプロセスの合計', ...other.map((o) => o.label)]}
        rows={[
          ['RSS', ...other.map((o) => o.rss + 'MB')],
          ['PSS', ...other.map((o) => o.pss + 'MB')],
        ]}
      />
    </Lab>
  )
}

export function StartLab({ place, select }: { place: Place; select: (v: Place) => void }) {
  const r = pickStart(place)
  return (
    <Lab
      title="接続とスレッドを用意するタイミング"
      icon={PlugZap}
      badge="実行記録"
      options={<Choice label="用意するタイミング" options={places} value={place} onChange={select} />}
      tone={r.ok ? 'good' : 'bad'}
      result={
        r.ok
          ? 'ワーカーごとに、専用の接続とスレッドがあります。'
          : 'マスタープロセスで作った接続を2つのワーカーが共有し、スレッドは引き継がれませんでした。'
      }
    >
      <CodeBlock
        title={place === 'worker' ? 'config/puma.rb' : 'config.ru（アプリを読み込んだ後）'}
        lang="rb"
        code={place === 'worker' ? extractRegion(config, 'hook') : extractRegion(rackup, 'start')}
      />
      <Verdicts label="2つのワーカーで調べた結果" columns={['用意したもの', '結果']} rows={r.rows} />
      {r.warning.length > 0 && <CodeBlock title="起動時のPumaのログ" lang="txt" code={r.warning[0]} />}
    </Lab>
  )
}

export function ShortageLab({ way, select }: { way: Way; select: (v: Way) => void }) {
  const r = pickWay(way)
  return (
    <Lab
      title="募集ページを開きながら、CSVを4回出力する"
      icon={ServerCrash}
      badge="実行記録"
      options={<Choice label="設定とコード" options={ways} value={way} onChange={select} />}
      tone={r.ok ? 'good' : 'bad'}
      result={r.result}
    >
      <Spans label={`CSVの出力を始める前後の${END}秒`} unit="秒" rows={r.rows} end={END} brief />
      <p className="spans-key">
        <i className="tone-4" />
        空きメモリが100MB未満
        <i className="tone-1" />
        動いていたワーカー
      </p>
      <Rows label="リクエストの結果" columns={['リクエスト', '1秒以内に成功', '1秒より後に成功', '失敗']} rows={r.table} />
      <Logs name="ジャーナルの抜粋（明るい行は強制終了の記録）" lines={r.logs} />
    </Lab>
  )
}

export interface ViewerView {
  store: Store
  scene: Scene
}
export function ViewerLab({ view, select }: { view: ViewerView; select: (v: ViewerView) => void }) {
  const r = pickViewer(view.store, view.scene)
  return (
    <Lab
      title="ログイン中のユーザーの名前を保存する場所"
      icon={UsersRound}
      badge="実行記録"
      options={
        <>
          <Choice
            label="保存する場所"
            options={stores}
            value={view.store}
            onChange={(store) => select({ ...view, store })}
          />
          <Choice
            label="画面の開き方"
            options={scenes}
            value={view.scene}
            onChange={(scene) => select({ ...view, scene })}
          />
        </>
      }
      tone={r.ok ? 'good' : 'bad'}
      result={
        r.ok
          ? 'どちらの画面も、開いた人に合った正しい表示になりました。'
          : '別の人の名前が画面に表示されました。'
      }
    >
      <Verdicts
        label="画面に表示された名前"
        columns={['画面を開いた人', '正しい表示', '実際の表示']}
        rows={r.rows}
      />
    </Lab>
  )
}
