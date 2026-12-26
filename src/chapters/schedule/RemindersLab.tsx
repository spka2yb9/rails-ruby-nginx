import { BellRing, CalendarClock, RotateCcw, Server, SquareTerminal, Timer } from 'lucide-react'
import { CodeBlock } from '../../components/code'
import { Choice } from '../../components/controls'
import { Journey, Lab } from '../../components/Lab'
import {
  checks,
  commands,
  counts,
  cronResult,
  engines,
  orders,
  pickCron,
  pickPlan,
  pickRerun,
  pickScene,
  pickServers,
  pickTask,
  places,
  planResult,
  plans,
  records,
  rerunResult,
  reruns,
  sceneResult,
  scenes,
  serverBeats,
  serverResult,
  stops,
  surroundings,
  taskResult,
  ways,
  writings,
  type Command,
  type Count,
  type Engine,
  type Order,
  type Place,
  type Plan,
  type Recording,
  type Rerun,
  type Scene,
  type Stop,
  type Way,
  type Writing,
} from '../../labs/schedule/reminders'
import { Mails, Screen } from './parts'
import './reminders.css'

export interface TaskView {
  writing: Writing
  order: Order
}
export function TaskLab({ view, select }: { view: TaskView; select: (v: TaskView) => void }) {
  const { code, command, output, status } = pickTask(view.writing, view.order)
  const result = taskResult(view.writing, view.order)
  return (
    <Lab
      title="Rakeタスクの書き方を変えて実行する"
      icon={SquareTerminal}
      badge="実行記録"
      options={
        <>
          <Choice label="タスクのコード" options={writings} value={view.writing} onChange={(writing) => select({ ...view, writing })} />
          <Choice label="実行するコマンド" options={orders} value={view.order} onChange={(order) => select({ ...view, order })} />
        </>
      }
      tone={result.good ? 'good' : 'bad'}
      result={result.text}
    >
      <div className="http-pair sch-code">
        <section>
          <CodeBlock title="lib/tasks/reminders.rake" lang="rb" code={code} />
        </section>
        <section>
          <Screen command={command} output={output} status={status} tall />
        </section>
      </div>
    </Lab>
  )
}

export interface CronView {
  place: Place
  command: Command
}
export function CronLab({ view, select }: { view: CronView; select: (v: CronView) => void }) {
  const { command, output, status } = pickCron(view.place, view.command)
  const result = cronResult(view.place, view.command)
  return (
    <Lab
      title="同じコマンドを、ターミナルとcronで実行する"
      icon={Timer}
      badge="実行記録"
      options={
        <>
          <Choice label="実行する場所" options={places} value={view.place} onChange={(place) => select({ ...view, place })} />
          <Choice label="コマンドの書き方" options={commands} value={view.command} onChange={(command) => select({ ...view, command })} />
        </>
      }
      tone={result.good ? 'good' : 'bad'}
      result={result.text}
    >
      <div className="http-pair">
        <section>
          <h3>コマンドを始めるときの環境</h3>
          <dl className="sch-env">
            {surroundings(view.place).map(([name, value]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section>
          <h3>コマンドと出力</h3>
          <Screen command={command} output={output} status={status} tall />
        </section>
      </div>
    </Lab>
  )
}

export interface ServersView {
  way: Way
  count: Count
}
export function ServersLab({ view, select }: { view: ServersView; select: (v: ServersView) => void }) {
  const { received } = pickServers(view.way, view.count)
  const result = serverResult(view.way, view.count)
  return (
    <Lab
      title="19時のタスクを、2台のサーバーで実行する"
      icon={Server}
      badge="実行記録"
      options={
        <>
          <Choice label="タスクの処理" options={ways} value={view.way} onChange={(way) => select({ ...view, way })} />
          <Choice label="crontabを置いたサーバー" options={counts} value={view.count} onChange={(count) => select({ ...view, count })} />
        </>
      }
      tone={result.good ? 'good' : 'bad'}
      result={result.text}
    >
      <Journey
        id={view.way + view.count}
        names={['app01', 'app02', 'job01']}
        beats={serverBeats(view.way, view.count)}
        start="19時になり、cronがタスクを始めます。"
      >
        {(_, end) => (
          <p className="sch-received" aria-label="届いたメール">
            <span>届いたメール</span>
            {end
              ? received.map(([name, count]) => (
                  <span key={name}>
                    {name}さん <Mails count={count} fair />
                  </span>
                ))
              : '最後まで進めると表示します'}
          </p>
        )}
      </Journey>
    </Lab>
  )
}

export interface RerunView {
  way: Recording
  rerun: Rerun
}
export function RerunLab({ view, select }: { view: RerunView; select: (v: RerunView) => void }) {
  const { command, output, people } = pickRerun(view.way, view.rerun)
  const result = rerunResult(view.way, view.rerun)
  return (
    <Lab
      title="途中で強制終了したタスクを、もう一度実行する"
      icon={RotateCcw}
      badge="実行記録"
      options={
        <>
          <Choice label="タスクの書き方" options={records} value={view.way} onChange={(way) => select({ ...view, way })} />
          <Choice label="再実行の方法" options={reruns} value={view.rerun} onChange={(rerun) => select({ ...view, rerun })} />
        </>
      }
      tone={result.good ? 'good' : 'bad'}
      result={result.text}
    >
      <Screen command={command} output={output} />
      <table className="sch-table" aria-label="届いたメール">
        <thead>
          <tr>
            <th>参加者</th>
            <th>イベントの日</th>
            <th>19:00の実行の後</th>
            <th>再実行の後</th>
          </tr>
        </thead>
        <tbody>
          {people.map((p) => (
            <tr key={p.name}>
              <td>{p.name}さん</td>
              <td>{p.event}</td>
              <td>
                <Mails count={p.before} />
              </td>
              <td>
                <Mails count={p.after} fair={p.event === '8月21日'} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Lab>
  )
}

export function MissedLab({ scene, select }: { scene: Scene; select: (v: Scene) => void }) {
  const { status, output, health, noticed, details } = pickScene(scene)
  const result = sceneResult(scene)
  return (
    <Lab
      title="19時の実行で問題が起きたとき、何時に気づくか"
      icon={BellRing}
      badge="実行記録"
      options={<Choice label="19時の実行で起きたこと" options={scenes} value={scene} onChange={select} />}
      tone={result.good ? 'good' : 'bad'}
      result={result.text}
    >
      <div className="http-pair sch-pair">
        <section>
          <h3>19:00の実行</h3>
          <Screen command="bin/cron reminders:prepare" output={output || '（出力なし）'} status={status} />
        </section>
        <section>
          <h3>19:16に監視が受け取ったレスポンス</h3>
          <Screen command="GET /health/tasks" output={health} />
        </section>
      </div>
      <table className="sch-table" aria-label="確認の方法と、気づいた時刻">
        <thead>
          <tr>
            <th>確認の方法</th>
            <th>気づいた時刻</th>
            <th>確認した内容</th>
          </tr>
        </thead>
        <tbody>
          {checks.map((name, i) => (
            <tr key={name}>
              <td>{name}</td>
              <td className={/\d/.test(noticed[i]) ? 'good' : scene === 'ok' ? undefined : 'bad'}>
                {scene === 'ok' ? '異常なし' : noticed[i]}
              </td>
              <td>{details[i]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Lab>
  )
}

export interface PlanView {
  engine: Engine
  plan: Plan
  stop: Stop
}
const kinds = [
  ['once', '1回実行された'],
  ['twice', '2回実行された'],
  ['none', '実行されなかった'],
  ['stopped', '2台とも停止していた時間'],
]
export function PlanLab({ view, select }: { view: PlanView; select: (v: PlanView) => void }) {
  const { halt, marks } = pickPlan(view.engine, view.plan, view.stop)
  const result = planResult(view.engine, view.plan, view.stop)
  return (
    <Lab
      title="予定の時刻に停止していたとき、実行されるか"
      icon={CalendarClock}
      badge="実行記録"
      options={
        <>
          <Choice label="実行する仕組み" options={engines} value={view.engine} onChange={(engine) => select({ ...view, engine })} />
          <Choice label="予定" options={plans} value={view.plan} onChange={(plan) => select({ ...view, plan })} />
          <Choice label="18:59:50に起きたこと" options={stops} value={view.stop} onChange={(stop) => select({ ...view, stop })} />
        </>
      }
      tone={result.good ? 'good' : 'bad'}
      result={result.text}
    >
      <figure className="sch-line" aria-label="19時台に実行された回数">
        <figcaption>
          {kinds.map(([kind, label]) => (
            <span key={kind}>
              <i className={kind} />
              {label}
            </span>
          ))}
        </figcaption>
        <div className="sch-axis">
          {halt && <span className="halt" style={{ left: halt.left + '%', width: halt.width + '%' }} />}
          {marks.map((m) => (
            <span key={m.time} className="mark" style={{ left: m.left + '%' }}>
              <b className={m.count > 1 ? 'twice' : m.count ? 'once' : 'none'}>{m.count}回</b>
              {m.time}
            </span>
          ))}
        </div>
      </figure>
      <p>
        {view.stop === 'running'
          ? '2台のサーバーで動かしています。'
          : `2台とも${view.stop === 'short' ? '18:59:50から19:00:30まで' : '18:59:50から19:05:00まで'}停止し、その後に起動しました。`}
      </p>
    </Lab>
  )
}
