import { Funnel, Gauge, Scale, ServerOff, Users } from 'lucide-react'
import { Choice, Range } from '../../components/controls'
import { Bars, Lab } from '../../components/Lab'
import { Rows } from '../../components/Workshop'
import {
  count,
  describeLimit,
  describePeople,
  describePlans,
  describeRun,
  describeStop,
  detects,
  levelsOf,
  limitBars,
  limits,
  loadData,
  model,
  PRICE,
  planBars,
  planRows,
  peopleRows,
  runOf,
  runRows,
  rushes,
  scenes,
  sendings,
  serverCounts,
  simulate,
  stopBars,
  stops,
  took,
  type Detect,
  type Limit,
  type Rush,
  type Scene,
  type Sending,
  type StopTime,
} from '../../labs/measure/load'

interface Line {
  name: string
  points: number[][]
}
/** 送った時刻ごとのレスポンスタイム。選んだ条件を濃く、ほかの条件を薄く描く。 */
function Lines({ title, lines, here, seconds }: { title: string; lines: Line[]; here: string; seconds: number }) {
  const [W, H] = [640, 214]
  const highest = Math.max(...lines.flatMap((l) => l.points.map((p) => p[1])))
  const step = [1, 2, 5, 10, 20].find((n) => highest <= n * 4) ?? 30
  const top = step * Math.max(3, Math.ceil(highest / step))
  const x = (t: number) => 46 + ((W - 60) * t) / seconds
  const y = (v: number) => H - 26 - ((H - 40) * v) / top
  const chosen = lines.find((l) => l.name === here)!
  const last = chosen.points.at(-1)!
  return (
    <figure className="trend">
      <figcaption>
        {title}
        <span>
          <small>
            <i className="tone-0" />
            {here}
          </small>
          <small>
            <i className="ring" />
            目標の{model.goal}秒
          </small>
        </span>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title}。${here}の場合、${seconds}秒間の最後は${took(last[1])}`}>
        {Array.from({ length: Math.floor(top / step) + 1 }, (_, i) => i * step).map((v) => (
          <g key={v}>
            <line x1={46} x2={W - 14} y1={y(v)} y2={y(v)} />
            <text x={40} y={y(v) + 4} textAnchor="end">
              {v}秒
            </text>
          </g>
        ))}
        {[0, 1, 2, 3, 4].map((i) => (
          <text key={i} x={x((seconds * i) / 4)} y={H - 7} textAnchor={i === 4 ? 'end' : 'middle'}>
            {(seconds * i) / 4}秒後
          </text>
        ))}
        <line className="goal" x1={46} x2={W - 14} y1={y(model.goal)} y2={y(model.goal)} />
        {[...lines.filter((l) => l !== chosen), chosen].map((l) => (
          <polyline
            key={l.name}
            className={l === chosen ? undefined : 'faint'}
            points={l.points.map(([t, v]) => `${x(t)},${y(v)}`).join(' ')}
          />
        ))}
      </svg>
    </figure>
  )
}

export interface RunView {
  way: Sending
  level: string
}
export function RunLab({ view, select }: { view: RunView; select: (v: RunView) => void }) {
  const levels = levelsOf(view.way)
  const open = view.way === 'open'
  return (
    <Lab
      title="Puma 1台に申し込みを送る"
      icon={Gauge}
      badge="実行記録"
      options={
        <>
          <Choice
            label="送り方"
            options={sendings}
            value={view.way}
            onChange={(way) => select({ way, level: way === 'open' ? '50' : '40' })}
          />
          <Choice
            label={open ? '1秒に送る件数' : '同時に申し込む人数'}
            options={levels}
            value={view.level}
            onChange={(level) => select({ ...view, level })}
          />
        </>
      }
      result={describeRun(view.way, view.level)}
    >
      <Lines
        title="送った時刻とレスポンスタイム"
        lines={levels.map((l) => ({ name: l.label, points: runOf(view.way, l.value).line }))}
        here={levels.find((l) => l.value === view.level)!.label}
        seconds={open ? 8 : 4}
      />
      <Rows
        label="負荷ごとの結果"
        columns={[open ? '送った件数' : '人数', '1秒に処理した件数', 'p50', 'p95', '2秒以内の割合']}
        rows={runRows(view.way)}
      />
    </Lab>
  )
}

export interface PeopleView {
  people: number
  rush: Rush
  servers: string
}
export function PeopleLab({ view, select }: { view: PeopleView; select: (v: PeopleView) => void }) {
  const { people, rush, servers } = view
  const { spent } = simulate({ people, rush, servers: Number(servers) })
  return (
    <Lab
      title="受付開始から10分間に必要な台数"
      icon={Users}
      badge="シミュレーション"
      options={
        <>
          <Range
            label="申し込む人数"
            min={600}
            max={3000}
            step={100}
            value={people}
            onChange={(v) => select({ ...view, people: v })}
            format={(v) => count(v) + '人'}
          />
          <Choice label="届き方" options={rushes} value={rush} onChange={(v) => select({ ...view, rush: v })} />
          <Choice
            label="グラフに表示する台数"
            options={serverCounts.map((n) => ({ value: String(n), label: `${n}台` }))}
            value={servers}
            onChange={(v) => select({ ...view, servers: v })}
          />
        </>
      }
      result={describePeople(people, rush)}
    >
      <Lines
        title="受付開始から1分間のレスポンスタイム"
        lines={[{ name: `${servers}台`, points: spent.slice(0, 60).map((v, t) => [t + 1, v]) }]}
        here={`${servers}台`}
        seconds={60}
      />
      <Rows
        label="台数ごとの結果"
        columns={['台数', '2秒以内に結果を返せた割合', '最も長いレスポンスタイム', 'MySQLへの接続数']}
        rows={peopleRows(people, rush)}
      />
      <p className="assumption">
        仮定　1台は{model.threads}件を同時に処理します。1件の処理時間は、申し込みが{model.booking}秒、募集ページの表示が{model.page}
        秒です。1人が募集ページを{model.pages}回開きます。MySQLの接続数の上限は60本です。
      </p>
    </Lab>
  )
}

export interface StopView {
  when: StopTime
  detect: Detect
}
export function StopLab({ view, select }: { view: StopView; select: (v: StopView) => void }) {
  const { ok, text } = describeStop(view.when, view.detect)
  return (
    <Lab
      title="1台が停止した場合の1,200件の申し込み"
      icon={ServerOff}
      badge="シミュレーション"
      options={
        <>
          <Choice label="停止する時刻" options={stops} value={view.when} onChange={(when) => select({ ...view, when })} />
          <Choice
            label="ヘルスチェック"
            options={detects}
            value={view.detect}
            onChange={(detect) => select({ ...view, detect })}
          />
        </>
      }
      result={text}
      tone={ok ? 'good' : 'bad'}
    >
      <Bars label="用意した台数ごとの結果" unit="件" rows={stopBars(view.when, view.detect)} />
      <p className="assumption">
        仮定　半分の申し込みが最初の10秒に届きます。停止したサーバーに届いたリクエストは、転送先から外れるまでエラーになります。エラーになった人が申し込み直す分は計算に入れていません。
      </p>
    </Lab>
  )
}

export function LimitLab({ way, select }: { way: Limit; select: (v: Limit) => void }) {
  return (
    <Lab
      title="Nginxを経由して1秒に60件を送る"
      icon={Funnel}
      badge="実行記録"
      options={<Choice label="レート制限" options={limits} value={way} onChange={select} />}
      result={describeLimit(way)}
    >
      <Lines
        title="受け付けた申し込みのレスポンスタイム"
        lines={limits.map((l) => ({ name: l.label, points: loadData.limit[l.value].line }))}
        here={limits.find((l) => l.value === way)!.label}
        seconds={8}
      />
      <Bars label="480件の結果" unit="件" rows={limitBars} />
    </Lab>
  )
}

export interface PlanView {
  scene: Scene
  limit: number
}
export function PlanLab({ view, select }: { view: PlanView; select: (v: PlanView) => void }) {
  return (
    <Lab
      title="対策ごとの割合とコスト"
      icon={Scale}
      badge="シミュレーション"
      options={
        <>
          <Choice label="当日の状況" options={scenes} value={view.scene} onChange={(scene) => select({ ...view, scene })} />
          <Range
            label="1台あたりの上限"
            min={20}
            max={40}
            step={5}
            value={view.limit}
            onChange={(limit) => select({ ...view, limit })}
            format={(v) => `1秒に${v}件`}
          />
        </>
      }
      result={describePlans(view.scene, view.limit)}
    >
      <Bars label="2秒以内に結果を返せた割合" unit="%" max={100} rows={planBars(view.scene, view.limit)} />
      <Rows
        label="対策ごとの結果とコスト"
        columns={['対策', '429を返した回数', '最も長いレスポンスタイム', '追加の料金', '準備の作業']}
        rows={planRows(view.scene, view.limit)}
      />
      <p className="assumption">
        仮定　追加の料金は1台1時間{PRICE}円で、当日の10時から14時まで使います。料金と作業時間は架空の値です。429を受け取った人は{model.retry}
        秒後に申し込み直し、その分も割合の計算に含めます。Nginxのburstで待つ時間は計算に入れていません。
      </p>
    </Lab>
  )
}
