import { Gauge, KeyRound, Stethoscope, Terminal } from 'lucide-react'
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
          ? '集計用のユーザーが、本番環境のPumaを停止できます。'
          : r.refused
            ? '集計用のユーザーは、stateファイルを読むことも、Pumaを停止することもできません。'
            : 'deploy ユーザーは、stateファイルを読み、Pumaを停止できます。'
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
        columns={['', 'busy_threads', 'backlog', 'pool_capacity', 'max_threads']}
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
