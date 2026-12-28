import { Activity, Gauge, HeartPulse, Hourglass, Server } from 'lucide-react'
import { Choice, Range } from '../../components/controls'
import { Bars, Journey, Lab } from '../../components/Lab'
import { StepNav, useStep } from '../../components/Steps'
import { Rows } from '../../components/Workshop'
import {
  asked,
  batches,
  codeText,
  failures,
  fleets,
  flows,
  health,
  healthResult,
  loadBars,
  loadRows,
  minutes,
  names,
  needed,
  percent,
  pickStop,
  rates,
  rollings,
  seconds,
  simulate,
  stagesOf,
  stageText,
  states,
  stopBeats,
  stops,
  unseen,
  urls,
  type Flow,
  type HealthState,
  type HealthUrl,
  type Load,
  type Rate,
  type Rolling,
  type Stop,
} from '../../labs/rollout/fleet'

const plain = <T extends string>(list: readonly T[], unit: string) => list.map((value) => ({ value, label: value + unit }))

export function LoadLab({ load, select }: { load: Load; select: (v: Load) => void }) {
  const { worst, ok } = simulate(load)
  return (
    <Lab
      title="サーバーを外している間のレスポンスタイム"
      icon={Gauge}
      badge="シミュレーション"
      options={
        <>
          <Choice label="サーバーの台数" options={plain(fleets, '台')} value={load.servers} onChange={(servers) => select({ ...load, servers })} />
          <Choice label="一度に外す台数" options={plain(batches, '台')} value={load.batch} onChange={(batch) => select({ ...load, batch })} />
          <Range
            label="1秒に届くリクエスト"
            min={20}
            max={160}
            step={10}
            value={load.arrive}
            onChange={(arrive) => select({ ...load, arrive })}
            format={(n) => `${n}件`}
          />
        </>
      }
      tone={ok ? 'good' : 'bad'}
      result={
        ok
          ? '更新中も、レスポンスタイムは目標の1秒以内です。'
          : Number.isFinite(worst)
            ? `レスポンスタイムは最大${seconds(worst)}で、目標の1秒を超えます。`
            : 'すべてのサーバーを外したので、リクエストを受け付けられません。'
      }
    >
      <Bars label="届くリクエスト数と、処理できるリクエスト数" unit="件" max={160} rows={loadBars(load)} />
      <Rows
        label="更新の段階とレスポンスタイム"
        columns={['段階', '残り', '1秒に処理できる件数', '処理待ち', 'レスポンスタイム']}
        rows={loadRows(load)}
      />
    </Lab>
  )
}

export function RollingLab({ way, select }: { way: Rolling; select: (v: Rolling) => void }) {
  const stages = stagesOf(way)
  const [at, move] = useStep(way, stages.length - 1)
  const stage = stages[at]
  const passed = stages.slice(0, at + 1)
  const failed = passed.reduce((n, s) => n + failures(s), 0)
  return (
    <Lab
      title="3台を順番に更新する"
      icon={Server}
      badge="実行記録"
      options={<Choice label="更新の手順" options={rollings} value={way} onChange={select} />}
      tone={failed ? 'bad' : 'good'}
      result={`${stageText(stage)}ここまでに送った${passed.reduce((n, s) => n + asked(s), 0)}件のリクエストのうち、エラーは${failed}件です。`}
    >
      <StepNav at={at} last={stages.length - 1} move={move} />
      <ol className="fleet" aria-label="3台のサーバー">
        {names.map((name) => {
          const { pool, version } = stage.servers[name]
          const got = stage.answers.filter((a) => a.server === name)
          return (
            <li key={name} className={(pool ? 'in' : 'out') + (name === stage.server ? ' now' : '')}>
              <b>{name}</b>
              <span>{pool ? '転送先' : '転送先から外した'}</span>
              <em className={version ?? 'down'}>{version ? `Puma ${version}` : 'Puma 停止中'}</em>
              <div>
                {got.map((a) => (
                  <span key={a.code} className={a.code >= 500 ? 'bad' : ''}>
                    {a.code}　{a.count}件
                  </span>
                ))}
                {!got.length && <span className="none">リクエストなし</span>}
              </div>
            </li>
          )
        })}
      </ol>
      <p className="small">各段階で、募集ページへのリクエストをロードバランサーに{asked(stage)}件送りました。</p>
    </Lab>
  )
}

export interface HealthView {
  state: HealthState
  url: HealthUrl
}
export function HealthLab({ view, select }: { view: HealthView; select: (v: HealthView) => void }) {
  const { ok, text } = healthResult(view.state, view.url)
  return (
    <Lab
      title="ヘルスチェックのURLと判定"
      icon={HeartPulse}
      badge="実行記録"
      options={
        <>
          <Choice label="サーバーの状態" options={states} value={view.state} onChange={(state) => select({ ...view, state })} />
          <Choice label="ヘルスチェックのURL" options={urls} value={view.url} onChange={(url) => select({ ...view, url })} />
        </>
      }
      tone={ok ? 'good' : 'bad'}
      result={text}
    >
      <Rows
        label="サーバーごとのヘルスチェック"
        columns={['サーバー', `${view.url} のレスポンス`, '判定', '募集ページのレスポンス']}
        rows={health(view.state, view.url).rows.map((r) => [r.name, codeText(r.check), r.passed ? '正常' : '異常', codeText(r.page)])}
      />
    </Lab>
  )
}

export function StopLab({ way, select }: { way: Stop; select: (v: Stop) => void }) {
  const { rows } = pickStop(way)
  const beats = stopBeats(way)
  return (
    <Lab
      title="申し込みの処理中にPumaを停止する"
      icon={Hourglass}
      badge="実行記録"
      options={<Choice label="停止の手順" options={stops} value={way} onChange={select} />}
      tone={way === 'drain' ? 'good' : 'bad'}
      result={
        {
          drain: '森さんのリクエストも、ほかの人のリクエストも、エラーになりませんでした。',
          term: '森さんの申し込みは完了しましたが、ほかの人のリクエストの一部がエラーになりました。',
          kill: '森さんの画面はエラーになりましたが、予約は保存されています。',
        }[way]
      }
    >
      <Journey
        id={way}
        names={['森さんのブラウザ', 'ロードバランサー', 'app01のPuma']}
        beats={beats}
        start="ロードバランサーは3台のサーバーに順番にリクエストを転送しています。"
      >
        {(at, end) => (
          <Rows
            label="森さんの予約"
            columns={['森さんの画面', '保存された森さんの予約']}
            rows={[[end ? (way === 'kill' ? 'エラー' : '予約番号を表示') : at ? 'レスポンス待ち' : '申し込む前', at > 1 ? `${rows}件` : '0件']]}
          />
        )}
      </Journey>
    </Lab>
  )
}

export interface CanaryView {
  rate: Rate
  flow: Flow
  seen: number
}
export function CanaryLab({ view, select }: { view: CanaryView; select: (v: CanaryView) => void }) {
  const missed = unseen(view.rate, view.seen)
  const enough = missed <= 5
  return (
    <Lab
      title="1台目で何件確認すれば、エラーに気づけるか"
      icon={Activity}
      badge="シミュレーション"
      options={
        <>
          <Choice label="新しいバージョンのエラー率" options={rates} value={view.rate} onChange={(rate) => select({ ...view, rate })} />
          <Choice label="1台目に届くリクエスト" options={flows} value={view.flow} onChange={(flow) => select({ ...view, flow })} />
          <Range
            label="確認したリクエスト"
            min={50}
            max={4000}
            step={50}
            value={view.seen}
            onChange={(seen) => select({ ...view, seen })}
            format={(n) => `${n.toLocaleString('ja-JP')}件`}
          />
        </>
      }
      tone={enough ? 'good' : 'bad'}
      result={
        enough
          ? `このエラー率なら、${missed < 0.5 ? 'ほぼ確実に' : `${percent(100 - missed)}の確率で`}1件以上のエラーが見つかります。`
          : `エラーになるバージョンなのに、${percent(missed)}の確率で1件もエラーが出ません。`
      }
    >
      <Bars
        label={`${view.seen.toLocaleString('ja-JP')}件を確認して、1件もエラーが出ない確率`}
        unit="%"
        max={100}
        rows={rates.map((r) => ({
          label: `エラー率 ${r.label}`,
          parts: [{ name: '確率', value: Math.round(unseen(r.value, view.seen)), tone: r.value === view.rate ? 0 : 3 }],
        }))}
      />
      <Rows
        label="見逃す確率を5%以下にするために必要な件数"
        columns={['エラー率', '見逃す確率を5%以下にする件数', 'この件数が届くまでの時間']}
        rows={rates.map((r) => [r.label, `${needed(r.value).toLocaleString('ja-JP')}件`, minutes(needed(r.value), view.flow)])}
      />
    </Lab>
  )
}
