import { Cpu, Dices, Layers, ScanSearch } from 'lucide-react'
import { Rows } from '../../components/Workshop'
import { Choice, Range } from '../../components/controls'
import { Bars, Lab } from '../../components/Lab'
import {
  asks,
  breakdown,
  completed,
  costs,
  depthOf,
  describeRounds,
  isRoster,
  jobs,
  kindOf,
  labelOf,
  markSpan,
  measures,
  metrics,
  milli,
  pairs,
  pickAsk,
  pickRounds,
  sampledLines,
  scopes,
  sizes,
  tookOf,
  median,
  type Measure,
  type Pair,
  type Scope,
  type Size,
} from '../../labs/measure/spans'

const tones = { whole: 0, sql: 1, own: 2, view: 3 } as const

/** 1つのリクエストのスパンを、開始した順に並べる。子のスパンはインデントする。 */
function Waterfall({ id }: { id: string }) {
  const { spans } = pickAsk(id)
  const total = spans[0].to
  return (
    <figure className="waterfall" aria-label="スパンごとの時間">
      <figcaption>
        {id} のスパン
        <small>0〜{Math.round(total)}ミリ秒</small>
      </figcaption>
      <ol>
        {spans.map((s, i) => (
          <li key={i}>
            <span style={{ paddingLeft: depthOf(spans, i) * 14 }}>{labelOf(s)}</span>
            <div aria-hidden>
              <i
                className={'tone-' + tones[kindOf(s)]}
                style={{ left: `min(calc(100% - 3px), ${(100 * s.from) / total}%)`, width: `max(3px, ${(100 * (s.to - s.from)) / total}%)` }}
              />
            </div>
            <small>{(s.to - s.from).toFixed(1)}</small>
          </li>
        ))}
      </ol>
    </figure>
  )
}

export function TraceLab({ id, select }: { id: string; select: (id: string) => void }) {
  return (
    <Lab
      title="メトリクス、ログ、トレースを順に見る"
      icon={Layers}
      badge="実行記録"
      result={`リクエスト ${id} は${isRoster(id) ? '主催者が名簿を開いたリクエスト' : '予約の申し込み'}です。${Math.round(tookOf(id))}ミリ秒かかりました。`}
    >
      <h3>メトリクス　8件のレスポンスタイムの集計</h3>
      <Rows label="画面ごとのレスポンスタイム" columns={['リクエスト', '件数', 'p50', 'p95']} rows={metrics} />
      <h3>ログ　リクエストごとのCompletedの行</h3>
      <ol className="ask-lines">
        {asks.map((a) => (
          <li key={a.id}>
            <button aria-pressed={a.id === id} onClick={() => select(a.id)}>
              <b>{a.id}</b>
              <code>{completed(a.id)}</code>
            </button>
          </li>
        ))}
      </ol>
      <h3>トレース　1つのリクエストの中の処理</h3>
      <Waterfall id={id} />
    </Lab>
  )
}

export function EventLab({ scope, select }: { scope: Scope; select: (v: Scope) => void }) {
  const { total, parts, unknown, events } = breakdown(scope)
  const round = (v: number) => Math.round(v * 10) / 10
  return (
    <Lab
      title="名簿を開くリクエストの内訳"
      icon={ScanSearch}
      badge="実行記録"
      options={<Choice label="記録する計測イベント" options={scopes} value={scope} onChange={select} />}
      result={`${Math.round(total)}ミリ秒のうち${Math.round(unknown)}ミリ秒は、何の処理に使ったのか分かりません。`}
    >
      <Bars
        label="処理時間の内訳"
        unit="ミリ秒"
        rows={[
          {
            label: '名簿を開く',
            parts: [
              { name: 'SQL', value: round(parts.sql), tone: 1 },
              { name: 'ビュー', value: round(parts.view), tone: 3 },
              { name: markSpan, value: round(parts.own), tone: 2 },
              { name: '不明', value: round(unknown), tone: 4 },
            ].filter((p) => p.value > 0) as { name: string; value: number; tone: 1 | 2 | 3 | 4 }[],
          },
        ]}
        max={round(total)}
      />
      <Rows label="受け取った計測イベント" columns={['名前', '回数', '合計時間']} rows={events} />
    </Lab>
  )
}

export function CostLab({ measure, select }: { measure: Measure; select: (v: Measure) => void }) {
  const { total, lines } = sampledLines()
  const top = Math.max(...lines.map((l) => l.count))
  const result = {
    time: `総当たりで比較する処理は、${Math.round(costs.pairwise.wall)}ミリ秒のうち${Math.round(costs.pairwise.cpu)}ミリ秒がCPU時間です。`,
    objects: `総当たりで比較する処理は${costs.pairwise.objects.toLocaleString('ja-JP')}個、先に件数を集計する処理は${costs.tallied.objects.toLocaleString('ja-JP')}個のオブジェクトを割り当てました。`,
    lines: `${total}回のサンプルのうち${top}回は、名前を正規化する行を実行中でした。`,
  }[measure]
  return (
    <Lab
      title="Rubyの処理を3つの方法で調べる"
      icon={Cpu}
      badge="実行記録"
      options={<Choice label="調べる内容" options={measures} value={measure} onChange={select} />}
      result={result}
    >
      {measure === 'time' ? (
        <Bars
          label="処理が終わるまでの時間"
          unit="ミリ秒"
          rows={jobs.map(({ key, name }) => ({
            label: name,
            parts: [
              { name: 'CPU時間', value: costs[key].cpu, tone: 0 },
              { name: '待ち時間', value: Math.round((costs[key].wall - costs[key].cpu) * 10) / 10, tone: 2 },
            ],
          }))}
        />
      ) : measure === 'objects' ? (
        <>
          <Bars
            label="割り当てたオブジェクトの数"
            unit="個"
            rows={jobs.slice(1).map(({ key, name }) => ({ label: name, parts: [{ name: '個数', value: costs[key].objects, tone: 3 }] }))}
          />
          <Rows
            label="GCの回数と残ったオブジェクト"
            columns={['処理', '処理中のGC', '処理後のGCで残ったオブジェクト']}
            rows={jobs.slice(1).map(({ key, name }) => [name, `${costs[key].gc}回`, `${costs[key].kept}個`])}
          />
        </>
      ) : (
        <ol className="sampled" aria-label="行ごとのサンプルの数">
          {lines.map((l) => (
            <li key={l.no}>
              <span>{l.no}</span>
              <code>{l.text.replace(/^ {2}/, '') || ' '}</code>
              <i style={{ width: (100 * l.count) / total + '%' }} aria-hidden />
              <b>{l.count ? l.count + '回' : ''}</b>
            </li>
          ))}
        </ol>
      )}
    </Lab>
  )
}

export interface RoundView {
  pair: Pair
  size: Size
  times: number
}
export function RoundLab({ view, select }: { view: RoundView; select: (v: RoundView) => void }) {
  const rows = pickRounds(view.pair, view.size, view.times)
  const top = Math.max(...pickRounds(view.pair, view.size, 30).flat())
  const names = view.pair === 'same' ? ['A　修正後のコード', 'B　修正後のコード'] : ['修正前', '修正後']
  const x = (v: number) => 150 + (610 * v) / top
  return (
    <Lab
      title="計測回数を変えて比べる"
      icon={Dices}
      badge="実行記録"
      options={
        <>
          <Choice label="比べる処理" options={pairs} value={view.pair} onChange={(pair) => select({ ...view, pair })} />
          <Choice label="名簿の人数" options={sizes} value={view.size} onChange={(size) => select({ ...view, size })} />
          <Range
            label="計測回数"
            min={1}
            max={30}
            value={view.times}
            onChange={(times) => select({ ...view, times })}
            format={(v) => v + '回'}
          />
        </>
      }
      result={describeRounds(view.pair, view.size, view.times)}
    >
      <figure className="strip">
        <figcaption>
          1回ごとの処理時間
          <small>縦線は中央値</small>
        </figcaption>
        <svg viewBox="0 0 800 150" role="img" aria-label={names.map((n, i) => `${n}　中央値 ${milli(median(rows[i]))}`).join('、')}>
          {rows.map((row, i) => (
            <g key={i} className={'strip-' + i}>
              <text x={0} y={44 + i * 52}>
                {names[i]}
              </text>
              <line x1={x(0)} x2={x(top)} y1={40 + i * 52} y2={40 + i * 52} />
              {row.map((v, n) => (
                <circle key={n} cx={x(v)} cy={40 + i * 52} r={6} />
              ))}
              <rect x={x(median(row)) - 1.5} y={22 + i * 52} width={3} height={36} />
            </g>
          ))}
          <text x={x(0)} y={142}>
            0
          </text>
          <text x={x(top)} y={142} textAnchor="end">
            {milli(top)}
          </text>
        </svg>
      </figure>
    </Lab>
  )
}
