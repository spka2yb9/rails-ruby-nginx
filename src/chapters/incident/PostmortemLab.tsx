import { BellRing, Dices, FilePen, Hourglass, Rewind } from 'lucide-react'
import { Choice, Range } from '../../components/controls'
import { Bars, Lab } from '../../components/Lab'
import { Rows } from '../../components/Workshop'
import {
  alertAt,
  changedAt,
  cutColumns,
  cutRows,
  cuts,
  dateOf,
  events,
  fullAt,
  incidents,
  luckyOf,
  often,
  plansOf,
  quiets,
  replay,
  reviewRows,
  span,
  styles,
  troubles,
  usageOf,
  type Cut,
  type Event,
  type Often,
  type Quiet,
  type Style,
  type Trouble,
} from '../../labs/incident/postmortem'

export function CutLab({ cut, select }: { cut: Cut; select: (v: Cut) => void }) {
  return (
    <Lab
      title="3つのインシデントの長さを比べる"
      icon={Hourglass}
      badge="架空の事例"
      options={<Choice label="表示する時間" options={cuts} value={cut} onChange={select} />}
      result={
        cut === 'all'
          ? 'いちばん長いのは認証情報のインシデントです。どの作業に時間がかかったかは、まだ分かりません。'
          : '完了画面と認証情報は気づくまでの時間が長く、予約データは気づいた後の作業時間が長くなっています。'
      }
    >
      {cut === 'all' ? (
        <Bars
          label="影響が始まってから終わるまで"
          unit="分"
          rows={incidents.map((i) => ({ label: i.name, parts: [{ name: '合計', value: i.all, tone: 2 }], note: i.all > 120 ? span(i.all) : undefined }))}
        />
      ) : (
        <figure className="bars" aria-label="合計の時間に占める、気づくまでの時間の割合">
          <figcaption>
            合計の時間を100%としたときの内訳
            <span>
              <small>
                <i className="tone-4" />
                気づくまで（右の数値）
              </small>
              <small>
                <i className="tone-0" />
                気づいた後
              </small>
            </span>
          </figcaption>
          {incidents.map((i) => (
            <div key={i.name} className="bars-row">
              <span>{i.name}</span>
              <div className="bars-track" aria-hidden>
                <i className="tone-4" style={{ width: i.share + '%' }} />
                <i className="tone-0" style={{ width: 100 - i.share + '%' }} />
              </div>
              <span>{i.share.toFixed(i.share > 99 ? 1 : 0)}%</span>
            </div>
          ))}
        </figure>
      )}
      <Rows label="インシデントごとの時刻" columns={cutColumns[cut]} rows={cutRows(cut)} />
    </Lab>
  )
}

export interface ReviewView {
  event: Event
  style: Style
}
export function ReviewLab({ view, select }: { view: ReviewView; select: (v: ReviewView) => void }) {
  return (
    <Lab
      title="原因の書き方を変え、再発防止策を比べる"
      icon={FilePen}
      badge="架空の事例"
      options={
        <>
          <Choice label="インシデント" options={events} value={view.event} onChange={(event) => select({ ...view, event })} />
          <Choice label="原因に書くこと" options={styles} value={view.style} onChange={(style) => select({ ...view, style })} />
        </>
      }
      tone={view.style === 'person' ? 'bad' : 'good'}
      result={
        view.style === 'person'
          ? '別の人が作業すると、同じことが起きるおそれがあります。'
          : '作業する人が替わっても、影響が出る前に気づくか、被害を減らせます。'
      }
    >
      <div className="sorts">
        <Rows label="ポストモーテムの一部" columns={['項目', '内容']} rows={reviewRows(view.event, view.style)} />
      </div>
    </Lab>
  )
}

export interface ReplayView {
  trouble: Trouble
  plan: string
}
export function ReplayLab({ view, select }: { view: ReplayView; select: (v: ReplayView) => void }) {
  const { assume, columns, rows, bars, text } = replay(view.trouble, view.plan)
  return (
    <Lab
      title="7月10日の障害に、改善策を1つ加える"
      icon={Rewind}
      badge="シミュレーション"
      options={
        <>
          <Choice
            label="インシデント"
            options={troubles}
            value={view.trouble}
            onChange={(trouble) => select({ trouble, plan: plansOf(trouble)[0].value })}
          />
          <Choice label="加える改善策" options={plansOf(view.trouble)} value={view.plan} onChange={(plan) => select({ ...view, plan })} />
        </>
      }
      result={text}
    >
      <Bars label="影響が始まってから終わるまで" unit="分" rows={bars} />
      <Rows label="実際の対応と、改善策を加えた場合" columns={columns} rows={rows} />
      <p className="assumption">仮定　{assume}</p>
    </Lab>
  )
}

const W = 800
const H = 220
const [low, high] = [80, 100]
/** 7月7日から10日までの /srv の使用率と、しきい値を超えた時刻 */
function UsageChart({ limit }: { limit: number }) {
  const { ok, first, rows } = alertAt(limit)
  const x = (m: number) => 44 + ((W - 100) * m) / fullAt
  const y = (p: number) => 12 + ((H - 40) * (high - p)) / (high - low)
  const line = (host: 'app01' | 'app02') =>
    usageOf(host)
      .map(([m, p]) => `${x(m).toFixed(1)},${y(p).toFixed(1)}`)
      .join(' ')
  const marked = ok || rows[0][1] === '超えない'
  return (
    <figure className="trend usage">
      <figcaption>
        /srv の使用率
        <span>
          <small>
            <i className="limit" />
            しきい値（{limit}%）
          </small>
        </span>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={rows.map(([host, time]) => `${host} ${time}`).join('、')}>
        {[80, 85, 90, 95, 100].map((p) => (
          <g key={p}>
            <line x1={44} x2={x(fullAt)} y1={y(p)} y2={y(p)} />
            <text x={38} y={y(p) + 4} textAnchor="end">
              {p}%
            </text>
          </g>
        ))}
        {[0, 1, 2, 3].map((d) => (
          <g key={d}>
            <line x1={x(d * 1440)} x2={x(d * 1440)} y1={y(high)} y2={y(low)} />
            <text x={x(d * 1440 + 360 + (d < 3 ? 360 : 0))} y={H - 8} textAnchor="middle">
              7月{7 + d}日
            </text>
          </g>
        ))}
        <text x={x(changedAt) + 6} y={y(81)}>
          18時40分にapp02の設定を変更
        </text>
        <line className="faint" x1={x(changedAt)} x2={x(changedAt)} y1={y(84)} y2={y(low)} />
        <polyline className="calm" points={line('app01')} />
        <polyline points={line('app02')} />
        <line className="goal" x1={44} x2={x(fullAt)} y1={y(limit)} y2={y(limit)} />
        {marked && (
          <>
            <circle cx={x(first)} cy={y(limit)} r={5} />
            <text className="at" x={x(first) - 10} y={y(limit) - 8} textAnchor="end">
              {dateOf(first)}
            </text>
          </>
        )}
        <text x={x(fullAt) + 7} y={y(high) + 5}>
          app02
        </text>
        <text x={x(fullAt) + 7} y={y(85) + 5}>
          app01
        </text>
      </svg>
    </figure>
  )
}
export function UsageLab({ limit, select }: { limit: number; select: (v: number) => void }) {
  const { ok, rows, text } = alertAt(limit)
  return (
    <Lab
      title="使用率のアラートが届く時刻を調べる"
      icon={BellRing}
      badge="シミュレーション"
      options={<Range label="アラートのしきい値" min={80} max={99} value={limit} onChange={select} format={(v) => v + '%'} />}
      tone={ok ? 'good' : 'bad'}
      result={text}
    >
      <UsageChart limit={limit} />
      <Rows label="しきい値を超える時刻" columns={['サーバー', 'しきい値を超える時刻', '空きがなくなるまで']} rows={rows} />
      <p className="assumption">仮定　1日の中では、ログが同じ速さで増えます。ログ以外のファイルの大きさは変わりません。アラートはしきい値を超えた時刻に届きます。</p>
    </Lab>
  )
}

export interface LuckView {
  interval: Often
  months: Quiet
}
export function LuckLab({ view, select }: { view: LuckView; select: (v: LuckView) => void }) {
  const lucky = luckyOf(view.interval, view.months)
  const label = quiets.find((q) => q.value === view.months)!.label
  return (
    <Lab
      title="何も直さなくても、障害が起きない割合"
      icon={Dices}
      badge="シミュレーション"
      options={
        <>
          <Choice label="直す前の頻度" options={often} value={view.interval} onChange={(interval) => select({ ...view, interval })} />
          <Choice label="待つ期間" options={quiets} value={view.months} onChange={(months) => select({ ...view, months })} />
        </>
      }
      result={`何も直さなかった100チームのうち、${label}の間に1回も起きないのは${lucky}チームです。`}
    >
      <p className="assumption">
        仮定　どの日も同じ確率で障害が起きます。マス1つが1チームで、青いマスは、待つ間に1回も起きなかったチームです。
      </p>
      <div className="crowd teams" role="img" aria-label={`100チームのうち、1回も起きないのは${lucky}チーム`}>
        {Array.from({ length: 100 }, (_, i) => (
          <i key={i} className={i < lucky ? 'still' : undefined} />
        ))}
      </div>
    </Lab>
  )
}
