import { ChartNoAxesColumn, ClipboardList, GitMerge, KeyRound, ListChecks } from 'lucide-react'
import { Check, Choice } from '../../components/controls'
import { Bars, Journey, Lab } from '../../components/Lab'
import { Rows } from '../../components/Workshop'
import {
  calendar,
  changes,
  ciRows,
  describeCi,
  describeKey,
  describeOrder,
  describeRange,
  describeVersion,
  describeWay,
  events,
  factRows,
  keyBeats,
  keys,
  layouts,
  leaks,
  metricRows,
  orderBeats,
  orders,
  outputOf,
  periods,
  pickRange,
  ranges,
  topics,
  versionBeats,
  versions,
  ways,
  type Change,
  type Event,
  type Key,
  type Layout,
  type Order,
  type Range,
  type Topic,
  type Version,
  type Way,
} from '../../labs/delivery/pipeline'
import '../browser/pageScript.css'
import './pipeline.css'

export function RunbookLab({ range, select }: { range: Range; select: (v: Range) => void }) {
  return (
    <Lab
      title="デプロイの手順書と、5回の記録で抜けた行"
      icon={ClipboardList}
      badge="架空の事例"
      options={<Choice label="自動で実行する範囲" options={ranges} value={range} onChange={select} />}
      tone={range === 'none' ? 'bad' : range === 'production' ? 'good' : undefined}
      result={describeRange(range)}
    >
      <ol className="runbook" aria-label="デプロイの手順書">
        {pickRange(range).steps.map(({ no, text, auto, missed }) => (
          <li key={no} className={auto ? 'auto' : undefined}>
            <span>{no}</span>
            <span>{text}</span>
            <span>{auto ? <em>自動</em> : missed.map((m) => <em key={m}>抜け {m}</em>)}</span>
          </li>
        ))}
      </ol>
    </Lab>
  )
}

export interface CiView {
  layout: Layout
  cached: boolean
  change: Change
}
export function CiLab({ view, select }: { view: CiView; select: (v: CiView) => void }) {
  const { layout, cached, change } = view
  return (
    <Lab
      title="PRの検査をGitHub Actionsで実行する"
      icon={ListChecks}
      badge="シミュレーション"
      options={
        <>
          <Choice label="ジョブの分け方" options={layouts} value={layout} onChange={(layout) => select({ ...view, layout })} />
          <Choice label="PRの内容" options={changes} value={change} onChange={(change) => select({ ...view, change })} />
          <Check label="前回のgemを使う" checked={cached} onChange={(cached) => select({ ...view, cached })} />
        </>
      }
      tone={change === 'good' ? 'good' : 'bad'}
      result={describeCi(layout, cached, change)}
    >
      <Bars label="ジョブごとの所要時間" unit="秒" max={530} rows={ciRows(layout, cached, change)} />
      <pre className={'console-text ci-output' + (change === 'good' ? '' : ' error')} tabIndex={0} aria-label="検査の出力">
        {outputOf(change)}
      </pre>
    </Lab>
  )
}

export interface OrderView {
  topic: Topic
  version: Version
  order: Order
}
export function OrderLab({ view, select }: { view: OrderView; select: (v: OrderView) => void }) {
  const { topic, version, order } = view
  const moments = topic === 'version' ? versionBeats(version) : orderBeats(order)
  return (
    <Lab
      title="#214と#215を本番に反映する"
      icon={GitMerge}
      badge="シミュレーション"
      options={
        <>
          <Choice label="調べること" options={topics} value={topic} onChange={(topic) => select({ ...view, topic })} />
          {topic === 'version' ? (
            <Choice label="BRANCHに渡す値" options={versions} value={version} onChange={(version) => select({ ...view, version })} />
          ) : (
            <Choice label="後から承認されたデプロイ" options={orders} value={order} onChange={(order) => select({ ...view, order })} />
          )}
        </>
      }
      tone={(topic === 'version' ? version === 'commit' : order === 'wait') ? 'good' : 'bad'}
      result={topic === 'version' ? describeVersion(version) : describeOrder(order)}
    >
      <Journey
        id={topic + version + order}
        names={['#214', '#215']}
        beats={moments}
        start="本番の3台では#213が動いています。"
      >
        {(at) => (
          <ol className="fleet short" aria-label="本番のサーバー">
            {(at ? moments[at - 1].fleet : ['#213', '#213', '#213']).map((v, i) => (
              <li key={i} className={v ? undefined : 'out'}>
                <b>app0{i + 1}</b>
                <em className={{ '': 'down', '#213': 'v7', '#215': 'v8' }[v]}>{v || '転送先から外れている'}</em>
              </li>
            ))}
          </ol>
        )}
      </Journey>
    </Lab>
  )
}

export interface KeyView {
  event: Event
  key: Key
}
export function KeyLab({ view, select }: { view: KeyView; select: (v: KeyView) => void }) {
  const { event, key } = view
  return (
    <Lab
      title="PRのコードからAWSの認証情報を読み取る"
      icon={KeyRound}
      badge="シミュレーション"
      options={
        <>
          <Choice label="ジョブを始めたイベント" options={events} value={event} onChange={(event) => select({ ...view, event })} />
          <Choice label="AWSの認証情報の渡し方" options={keys} value={key} onChange={(key) => select({ ...view, key })} />
        </>
      }
      tone={leaks(event, key) || event === 'target' ? 'bad' : 'good'}
      result={describeKey(event, key)}
    >
      <Journey
        id={event + key}
        names={['PRを送った人', 'GitHub Actionsのジョブ', 'AWS']}
        beats={keyBeats(event, key)}
        start="PRを送った人はAWSの認証情報を読み取ろうとしています。"
      />
    </Lab>
  )
}

export function MetricsLab({ way, select }: { way: Way; select: (v: Way) => void }) {
  return (
    <Lab
      title="図書館の予約サイトの、自動化の前後4週間"
      icon={ChartNoAxesColumn}
      badge="架空の事例"
      options={<Choice label="記録の付け方" options={ways} value={way} onChange={select} />}
      tone={way === 'plain' ? 'good' : 'bad'}
      result={describeWay(way)}
    >
      {periods.map(({ key, name }) => (
        <div key={key} className="deploy-days">
          <b>{name}</b>
          {calendar(key, way).map(({ day, real, empty }) => (
            <i key={day} className={[real && 'real', real?.failed && 'failed', empty && 'empty'].filter(Boolean).join(' ')}>
              {real?.changes}
              {real?.failed && <span className="visually-hidden">失敗</span>}
            </i>
          ))}
        </div>
      ))}
      <p className="small">
        1マスが1日です。数字はその日に反映した変更の数、赤は失敗したデプロイ
        {way === 'padded' && '、点線は変更のないデプロイ'}です。
      </p>
      <Rows label="4つの指標" columns={['指標', '自動化の前', '自動化の後']} rows={metricRows(way)} />
      <Rows label="実際に起きたこと" columns={['実際に起きたこと', '自動化の前', '自動化の後']} rows={factRows} />
    </Lab>
  )
}
