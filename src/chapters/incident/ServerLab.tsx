import { FileClock, Gauge, HardDrive, ListChecks, SearchCode, SquareTerminal } from 'lucide-react'
import { Choice } from '../../components/controls'
import { Console, Lab } from '../../components/Lab'
import { Rows } from '../../components/Workshop'
import { pickState, states, type State } from '../../labs/incident/load'
import {
  cases,
  causes,
  checks,
  consoleOf,
  fixes,
  fixRows,
  fixTexts,
  hosts,
  isFresh,
  readCheck,
  said,
  same,
  sceneResult,
  scenes,
  scriptRow,
  staleRows,
  steps,
  type Case,
  type Cause,
  type Fix,
  type Host,
  type Scene,
  type Step,
} from '../../labs/incident/server'
import { Verdicts } from '../waiting/parts'

export function ConsoleLab({ host, select }: { host: Host; select: (v: Host) => void }) {
  return (
    <Lab
      title="サーバーにログインして調べる"
      icon={SquareTerminal}
      badge="架空の事例"
      options={<Choice label="サーバー" options={hosts} value={host} onChange={select} />}
    >
      <Console key={host} prompt={`deploy@${host}:~$`} commands={consoleOf(host)} />
    </Lab>
  )
}

export function FixLab({ fix, select }: { fix: Fix; select: (v: Fix) => void }) {
  const { ok, rows, deleted } = fixRows(fix)
  return (
    <Lab
      title="容量不足への4つの対応を比べる"
      icon={HardDrive}
      badge="実行記録"
      options={<Choice label="対応" options={fixes} value={fix} onChange={select} />}
      tone={ok ? 'good' : 'bad'}
      result={fixTexts[fix]}
    >
      <Rows label="対応の前後" columns={['確認した時点', '/srv の使用率', '完了画面', '調査用のログ']} rows={rows} />
      {deleted.map((path) => (
        <p key={path} className="assumption">
          削除した後もPumaが開いているファイル　<code>{path}</code>
        </p>
      ))}
    </Lab>
  )
}

/** コマンドと出力を、ターミナルと同じ見た目で表示する。 */
const Screen = ({ command, output }: { command: string; output: string }) => (
  <div className="replay-console">
    <div className="screen short">
      <b>$</b> {command}
      <pre>{output}</pre>
    </div>
  </div>
)

export function LoadLab({ state, select }: { state: State; select: (v: State) => void }) {
  const r = pickState(state)
  return (
    <Lab
      title="vmstatで、何を待っているかを調べる"
      icon={Gauge}
      badge="実行記録"
      options={<Choice label="サーバーの状態" options={states} value={state} onChange={select} />}
      tone={r.ok ? 'good' : 'bad'}
      result={r.result}
    >
      <Screen command="vmstat 1 6" output={r.vmstat} />
      <Verdicts label="2行目から6行目までの平均" columns={['列', '値', '意味']} rows={r.rows} />
      <Screen command="ps -eo state,args | grep '^[RD]'" output={r.processes || '（待っているプロセスも、計算中のプロセスもありません）'} />
    </Lab>
  )
}

export interface CauseView {
  cause: Cause
  check: Cause
}
export function CauseLab({ view, select }: { view: CauseView; select: (v: CauseView) => void }) {
  const { error, checks: seen } = same[view.cause]
  const { command, output, exit } = seen[view.check]
  const { ok, text } = readCheck(view.cause, view.check)
  return (
    <Lab
      title="記録されたエラーから原因を調べる"
      icon={SearchCode}
      badge="実行記録"
      options={
        <>
          <Choice label="完了画面の500" options={causes} value={view.cause} onChange={(cause) => select({ ...view, cause })} />
          <Choice label="調べること" options={checks} value={view.check} onChange={(check) => select({ ...view, check })} />
        </>
      }
      tone={ok ? 'good' : 'bad'}
      result={text}
    >
      <p className="assumption logged">
        記録されたエラー　<code>{error}</code>
      </p>
      <Screen command={command} output={output || `（出力なし　終了ステータス ${exit}）`} />
    </Lab>
  )
}

export interface StaleView {
  kase: Case
  step: Step
}
export function StaleLab({ view, select }: { view: StaleView; select: (v: StaleView) => void }) {
  const rows = staleRows(view.kase, view.step)
  const old = rows.find(([, , ok]) => !ok)
  return (
    <Lab
      title="前の内容がどこに残っているかを調べる"
      icon={FileClock}
      badge="実行記録"
      options={
        <>
          <Choice label="起きていること" options={cases} value={view.kase} onChange={(kase) => select({ kase, step: 'none' })} />
          <Choice label="操作" options={steps} value={view.step} onChange={(step) => select({ ...view, step })} />
        </>
      }
      tone={isFresh(view.kase, view.step) ? 'good' : 'bad'}
      result={old ? `前の内容が残っている最初の場所は「${old[0]}」です。` : 'Nginxのレスポンスまで、すべて新しい内容になりました。'}
    >
      <Rows
        label="調べる場所ごとの内容"
        columns={['調べる場所', '内容', '判定']}
        rows={rows.map(([name, value, ok]) => [name, value, ok ? '新しい' : '前のまま'])}
      />
    </Lab>
  )
}

export function ScriptLab({ scene, select }: { scene: Scene; select: (v: Scene) => void }) {
  const { ok, text } = sceneResult(scene)
  const scripts = ['clear_log', 'save_log'] as const
  return (
    <Lab
      title="2つのスクリプトを同じ状況で実行する"
      icon={ListChecks}
      badge="実行記録"
      options={<Choice label="状況" options={scenes} value={scene} onChange={select} />}
      tone={ok ? 'good' : 'bad'}
      result={text}
    >
      <Rows
        label="スクリプトを実行した結果"
        columns={['スクリプト', '/srv の使用率', 'production.log', '調査用のログ', '終了ステータス']}
        rows={scripts.map((s) => [s + '.sh', ...scriptRow(scene, s)])}
      />
      {scripts.map((s) => (
        <Screen key={s} {...said(scene, s)} />
      ))}
    </Lab>
  )
}
