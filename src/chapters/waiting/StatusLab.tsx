import { CloudSun, Gauge, KeyRound, Stethoscope, Terminal } from 'lucide-react'
import { Choice } from '../../components/controls'
import { CodeBlock, extractRegion } from '../../components/code'
import { Bars, Console, Lab } from '../../components/Lab'
import { Rows } from '../../components/Workshop'
import {
  accounts,
  caseCommands,
  cases,
  causes,
  check,
  controls,
  loads,
  moments,
  permissions,
  pickControl,
  pickLoad,
  pickPermission,
  type Account,
  type Case,
  type Cause,
  type Control,
  type Load,
  type Moment,
  type Permission,
} from '../../labs/waiting/status'
import { callModes, pickCall, weatherData, type CallMode } from '../../labs/waiting/weather'
import { Spans } from './parts'
import config from '../../../examples/status/puma.rb?raw'

const settings = extractRegion(config, 'control').split('\n')
const written: Record<Control, string[]> = { none: settings.slice(0, 2), url: [settings[2]], both: settings }

export interface FileView {
  permission: Permission
  account: Account
}
export function FileLab({ view, select }: { view: FileView; select: (v: FileView) => void }) {
  const r = pickPermission(view.permission, view.account)
  const open = view.account === 'report' && !r.refused
  return (
    <Lab
      title="stateファイルを読めるユーザーを変える"
      icon={KeyRound}
      badge="実行記録"
      options={
        <>
          <Choice
            label="state_permission"
            options={permissions}
            value={view.permission}
            onChange={(permission) => select({ ...view, permission })}
          />
          <Choice
            label="コマンドを実行するユーザー"
            options={accounts}
            value={view.account}
            onChange={(account) => select({ ...view, account })}
          />
        </>
      }
      tone={open ? 'bad' : 'good'}
      result={
        open
          ? '集計用のユーザーが本番環境のPumaを停止できます。'
          : r.refused
            ? '集計用のユーザーはstateファイルを読むことも、Pumaを停止することもできません。'
            : 'deploy ユーザーはstateファイルを読み、Pumaを停止できます。'
      }
    >
      <Console
        key={view.permission + view.account}
        prompt={view.account + '@app01$'}
        commands={r.commands}
        label="app01のターミナル"
      />
    </Lab>
  )
}

export function ControlLab({ control, select }: { control: Control; select: (v: Control) => void }) {
  const r = pickControl(control)
  return (
    <Lab
      title="pumactl でPumaの状態を取得する"
      icon={Terminal}
      badge="実行記録"
      options={
        <Choice label="config/puma.rb に書いた設定" options={controls} value={control} onChange={select} />
      }
      tone={r.readable ? 'good' : 'bad'}
      result={
        r.readable
          ? 'status も stats も使えます。'
          : 'status は「Puma is started」と表示されますが、stats の値は取得できません。'
      }
    >
      <CodeBlock title="config/puma.rb" lang="rb" code={written[control].join('\n')} />
      <Console key={control} prompt="deploy@app01$" commands={r.commands} label="app01のターミナル" />
    </Lab>
  )
}

export interface LoadView {
  load: Load
  moment: Moment
}
export function LoadLab({ view, select }: { view: LoadView; select: (v: LoadView) => void }) {
  const r = pickLoad(view.load, view.moment)
  return (
    <Lab
      title="ワーカーごとのスレッドの空きと待ち"
      icon={Gauge}
      badge="実行記録"
      options={
        <>
          <Choice
            label="同時に送るリクエスト（1件9秒）"
            options={loads}
            value={view.load}
            onChange={(load) => select({ ...view, load })}
          />
          <Choice
            label="stats を実行したタイミング"
            options={moments}
            value={view.moment}
            onChange={(moment) => select({ ...view, moment })}
          />
        </>
      }
      tone={r.waiting ? 'bad' : 'good'}
      result={
        view.moment === 'soon'
          ? `${view.load}件を処理している最中ですが、マスタープロセスが持っている値は送信前のままです。`
          : `処理中は${r.working}件、スレッドの空き待ちは${r.waiting}件です。空いているスレッドは${r.free}本です。`
      }
    >
      <Bars
        label="stats で分かる内訳"
        unit=""
        rows={r.workers.map((w, i) => ({
          label: `ワーカー${i}`,
          parts: [
            { name: '処理中', value: w.working, tone: 0 },
            { name: '空いているスレッド', value: w.pool_capacity, tone: 1 },
            { name: 'スレッドの空き待ち', value: w.backlog, tone: 4 },
          ],
        }))}
      />
      <Rows
        label="ワーカーごとの last_status"
        columns={['ワーカー', 'busy_threads', 'backlog', 'pool_capacity', 'max_threads']}
        rows={r.workers.map((w, i) => [
          `ワーカー${i}`,
          ...[w.busy_threads, w.backlog, w.pool_capacity, w.max_threads].map(String),
        ])}
      />
    </Lab>
  )
}

export interface CaseView {
  name: Case
  cause: Cause
}
export function CaseLab({ view, select }: { view: CaseView; select: (v: CaseView) => void }) {
  const r = check(view.name, view.cause)
  return (
    <Lab
      title="応答しないPumaの原因を調べる"
      icon={Stethoscope}
      badge="実行記録"
      options={
        <>
          <Choice
            label="応答しないPuma"
            options={cases}
            value={view.name}
            onChange={(name) => select({ ...view, name })}
          />
          <Choice
            label="考えた原因"
            options={causes}
            value={view.cause}
            onChange={(cause) => select({ ...view, cause })}
          />
        </>
      }
      tone={r.fits ? 'good' : 'bad'}
      result={(r.fits ? 'コマンドの結果と一致します。' : 'コマンドの結果と一致しません。') + r.why}
    >
      <Console
        key={view.name}
        prompt="deploy@app01$"
        commands={caseCommands(view.name)}
        label="app01のターミナル"
      />
    </Lab>
  )
}

const n = (v: number) => v.toLocaleString('ja-JP')
const seconds = (v: number) => (v / 1000).toFixed(1) + '秒'
export function WeatherLab({ mode, select }: { mode: CallMode; select: (v: CallMode) => void }) {
  const { page, booking, lanes, called } = pickCall(mode)
  return (
    <Lab
      title="天気予報を待つ募集ページと、申し込み"
      icon={CloudSun}
      badge="実行記録"
      options={<Choice label="天気予報の呼び出し方" options={callModes} value={mode} onChange={select} />}
      tone={mode === 'breaker' ? 'good' : 'bad'}
      result={
        booking.got < booking.sent
          ? `10秒以内にレスポンスが返った申し込みは、${booking.sent}件のうち${booking.got}件だけです。`
          : `申し込みは${booking.sent}件とも返りました。最も長く待った人は${seconds(booking.longest)}待ちました。`
      }
    >
      <Spans label="スレッド5本が処理していたリクエスト" rows={lanes} end={weatherData.limit} brief />
      <p className="spans-key">
        <i className="tone-4" />
        募集ページ
        <i className="tone-1" />
        申し込み
      </p>
      <Rows
        label="送ったリクエストの結果"
        columns={['リクエスト', '送った数', '10秒以内に返った数', 'そのうち最も長い待ち時間', '天気予報サービスの呼び出し']}
        rows={[
          ['募集ページ', `${page.sent}件`, `${page.got}件`, n(page.longest) + 'ミリ秒', `${called}回`],
          ['申し込み', `${booking.sent}件`, `${booking.got}件`, n(booking.longest) + 'ミリ秒', 'なし'],
        ]}
      />
    </Lab>
  )
}
