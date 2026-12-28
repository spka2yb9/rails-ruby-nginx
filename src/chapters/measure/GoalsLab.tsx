import { BellRing, ChartColumn, ListChecks, WalletMinimal } from 'lucide-react'
import { Rows } from '../../components/Workshop'
import { Choice, Range } from '../../components/controls'
import { Bars, Lab } from '../../components/Lab'
import {
  alertModel,
  alreadyFailed,
  arriving,
  average,
  clock,
  countLines,
  describeWatch,
  goalChoices,
  goods,
  hours,
  percent,
  percentile,
  places,
  rankOf,
  receptions,
  rules,
  scenes,
  sceneOf,
  seconds,
  sorted,
  spend,
  targets,
  verdictNames,
  waitsOf,
  watch,
  type Goal,
  type Good,
  type Hour,
  type Place,
  type Reception,
  type Rule,
  type Scene,
  type Target,
} from '../../labs/measure/goals'

export interface WaitView {
  reception: Reception
  order: 'arrived' | 'short'
  at: number
}
export function WaitLab({ view, select }: { view: WaitView; select: (v: WaitView) => void }) {
  const arrived = waitsOf(view.reception)
  const short = view.order === 'short'
  const shown = short ? sorted(arrived) : arrived
  const rank = rankOf(shown.length, view.at)
  const value = percentile(arrived, view.at)
  const here = short ? rank - 1 : arrived.indexOf(value)
  const top = Math.max(...waitsOf('photo'))
  return (
    <Lab
      title="申し込み20件のレスポンスタイム"
      icon={ChartColumn}
      badge="架空の事例"
      options={
        <>
          <Choice
            label="イベント"
            options={receptions}
            value={view.reception}
            onChange={(reception) => select({ ...view, reception })}
          />
          <Choice
            label="並び順"
            options={[
              { value: 'arrived', label: '届いた順' },
              { value: 'short', label: '短い順' },
            ]}
            value={view.order}
            onChange={(order) => select({ ...view, order })}
          />
          <Range
            label="パーセンタイル"
            min={5}
            max={100}
            step={5}
            value={view.at}
            onChange={(at) => select({ ...view, at })}
            format={(v) => `p${v}`}
          />
        </>
      }
      result={`平均は${seconds(average(arrived))}です。p${view.at}は短いほうから${rank}件目の${seconds(value)}で、これより時間がかかった申し込みは${arrived.filter((v) => v > value).length}件です。`}
    >
      <figure className="columns">
        <figcaption>レスポンスタイム（秒、{short ? '短い順' : '届いた順'}。0.1秒単位に丸めて表示）</figcaption>
        <ol>
          {shown.map((ms, i) => (
            <li key={i} className={i === here ? 'here' : ms > value ? 'over' : undefined}>
              <small>{(ms / 1000).toFixed(1)}</small>
              <i style={{ height: Math.max(3, (150 * ms) / top) }} />
              <span>{i + 1}</span>
            </li>
          ))}
        </ol>
      </figure>
    </Lab>
  )
}

export interface CountView {
  place: Place
  target: Target
  good: Good
}
const names: Record<string, string> = {
  '/up': 'ヘルスチェック',
  '/events/7': '募集ページ',
  '/events/7/reservations': '予約の申し込み',
}
export function CountLab({ view, select }: { view: CountView; select: (v: CountView) => void }) {
  const { rows, total, fine, rate } = countLines(view.place, view.target, view.good)
  return (
    <Lab
      title="ログから成功率を計算する"
      icon={ListChecks}
      badge="架空の事例"
      options={
        <>
          <Choice
            label="集計するログ"
            options={places}
            value={view.place}
            onChange={(place) => select({ ...view, place })}
          />
          <Choice
            label="分母にするリクエスト"
            options={targets}
            value={view.target}
            onChange={(target) => select({ ...view, target })}
          />
          <Choice
            label="成功に数える条件"
            options={goods}
            value={view.good}
            onChange={(good) => select({ ...view, good })}
          />
        </>
      }
      result={`${total}件のうち${fine}件が成功で、成功率は${percent(rate)}です。`}
    >
      <div className="scroll">
        <table className="count-lines" aria-label="アクセスログ">
          <thead>
            <tr>
              {['リクエスト', '内容', 'ステータスコード', 'レスポンスタイム', '判定'].map((c) => (
                <th key={c}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className={'line-' + r.verdict}>
                <td>
                  <code>
                    {r.method} {r.path}
                  </code>
                </td>
                <td>{names[r.path]}</td>
                <td>{r.shown ?? 'ログなし'}</td>
                <td>{r.shown === null ? '' : `${r.ms.toLocaleString('ja-JP')}ミリ秒`}</td>
                <td>{verdictNames[r.verdict]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Lab>
  )
}

export interface SpendView {
  total: number
  goal: Goal
  hour: Hour
  minutes: number
}
export function SpendLab({ view, select }: { view: SpendView; select: (v: SpendView) => void }) {
  const { allowed, failed, left } = spend(view.total, view.goal, view.hour, view.minutes)
  const goal = goalChoices.find((g) => g.value === view.goal)!.label
  return (
    <Lab
      title="エラーバジェットと停止時間"
      icon={WalletMinimal}
      badge="シミュレーション"
      options={
        <>
          <Range
            label="28日間の申し込み"
            min={2000}
            max={20000}
            step={1000}
            value={view.total}
            onChange={(total) => select({ ...view, total })}
            format={(v) => v.toLocaleString('ja-JP') + '件'}
          />
          <Choice
            label="成功率のSLO"
            options={goalChoices}
            value={view.goal}
            onChange={(goal) => select({ ...view, goal })}
          />
          <Choice
            label="停止した時間帯"
            options={hours}
            value={view.hour}
            onChange={(hour) => select({ ...view, hour })}
          />
          <Range
            label="停止時間"
            min={0}
            max={30}
            value={view.minutes}
            onChange={(minutes) => select({ ...view, minutes })}
            format={(v) => v + '分'}
          />
        </>
      }
      tone={left < 0 ? 'bad' : 'good'}
      result={
        left < 0
          ? `SLOが${goal}なら、エラーバジェットは${allowed}件です。失敗が${-left}件多く、SLOを守れません。`
          : `SLOが${goal}なら、エラーバジェットは${allowed}件です。残りは${left}件です。`
      }
    >
      <Bars
        label="28日間のエラーバジェットと失敗"
        unit="件"
        rows={[
          { label: 'エラーバジェット', parts: [{ name: '許容できる失敗', value: allowed, tone: 1 }] },
          {
            label: '失敗した申し込み',
            parts: [
              { name: '停止前の失敗', value: alreadyFailed, tone: 2 },
              { name: '停止中の失敗', value: failed, tone: 4 },
            ],
          },
        ]}
      />
      <p className="assumption">
        仮定　申し込みは12時台に1分間で{arriving.noon}件、夜中に5分間で1件届き、停止中はすべて失敗します。停止する前に、すでに{alreadyFailed}
        件が失敗しています。
      </p>
    </Lab>
  )
}

export interface AlertView {
  scene: Scene
  rule: Rule
}
const W = 800
const H = 190
/** エラー率の変化と、アラートが続いた時間 */
function AlertChart({ view }: { view: AlertView }) {
  const { rates, on, from, to } = watch(view.scene, view.rule)
  const top = 0.45
  const x = (m: number) => 46 + ((W - 56) * m) / alertModel.minutes
  const y = (r: number) => H - 26 - ((H - 46) * r) / top
  const line = rates.map((r, m) => `${x(m)},${y(r)} ${x(m + 1)},${y(r)}`).join(' ')
  const bands: [number, number][] = []
  on.forEach((v, m) => {
    if (!v) return
    const last = bands.at(-1)
    if (last && last[1] === m) last[1] = m + 1
    else bands.push([m, m + 1])
  })
  return (
    <figure className="trend">
      <figcaption>
        1分ごとのエラー率とアラート
        <span>
          <small>
            <i className="tone-0" />
            エラー率
          </small>
          <small>
            <i className="ring" />
            アラート発生中
          </small>
        </span>
      </figcaption>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`エラー率は${clock(alertModel.start)}に上がった。${from === null ? 'アラートは出ていない' : `アラートは${clock(from)}から${to === null ? '最後まで' : clock(to) + 'まで'}続いた`}`}
      >
        {bands.map(([a, b]) => (
          <rect key={a} className="ring" x={x(a)} width={Math.max(3, x(b) - x(a))} y={20} height={H - 46} />
        ))}
        {[0, 0.2, 0.4].map((r) => (
          <g key={r}>
            <line x1={46} x2={W - 10} y1={y(r)} y2={y(r)} />
            <text x={40} y={y(r) + 4} textAnchor="end">
              {r * 100}%
            </text>
          </g>
        ))}
        {[0, 2, 4, 6, 8, 10, 12].map((h) => (
          <text key={h} x={x(h * 60)} y={H - 8} textAnchor={h === 12 ? 'end' : 'middle'}>
            {9 + h}時
          </text>
        ))}
        <polyline points={line} />
      </svg>
    </figure>
  )
}
export function AlertLab({ view, select }: { view: AlertView; select: (v: AlertView) => void }) {
  const { rate, from, to } = sceneOf(view.scene)
  return (
    <Lab
      title="アラートの条件を変える"
      icon={BellRing}
      badge="シミュレーション"
      options={
        <>
          <Choice
            label="エラーの増え方"
            options={scenes}
            value={view.scene}
            onChange={(scene) => select({ ...view, scene })}
          />
          <Choice
            label="エラー率を集計する時間"
            options={rules}
            value={view.rule}
            onChange={(rule) => select({ ...view, rule })}
          />
        </>
      }
      result={describeWatch(view.scene, view.rule)}
    >
      <AlertChart view={view} />
      <Rows
        label="アラートの条件"
        columns={['集計する時間', 'アラートを出すエラー率']}
        rows={{
          minute: [['直近1分', '5%以上']],
          hour: [['直近60分', '7.2%以上']],
          both: [['直近60分と直近5分', 'どちらも7.2%以上']],
          pair: [
            ['直近60分と直近5分', 'どちらも7.2%以上'],
            ['直近6時間と直近30分', 'どちらも3%以上'],
          ],
        }[view.rule]}
      />
      <p className="assumption">
        仮定　リクエストは1分間に{alertModel.perMinute}件ずつ届きます。エラー率は{clock(from)}から
        {to === alertModel.minutes ? '最後まで' : `${clock(to)}まで`}
        {percent(rate, 0)}、ほかの時間は{percent(alertModel.usual)}です。成功率のSLOは28日間で{percent(alertModel.goal)}です。
      </p>
    </Lab>
  )
}
