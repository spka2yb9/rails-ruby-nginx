import { FileSearch, KeyRound, Route as RouteIcon, ShieldCheck, Timer } from 'lucide-react'
import { CodeBlock } from '../../components/code'
import { Check, Choice } from '../../components/controls'
import { Bars, Lab } from '../../components/Lab'
import { StepNav, useStep } from '../../components/Steps'
import { Rows } from '../../components/Workshop'
import {
  appRules,
  asks,
  dbRules,
  grants,
  HEIGHT,
  hops,
  judge,
  logsAt,
  measures,
  passing,
  pickTime,
  places,
  reach,
  segments,
  servers,
  statements,
  subnets,
  tracePick,
  visits,
  type Ask,
  type Gate,
  type Grant,
  type Hop,
  type Measure,
  type Passing,
  type Place,
  type ServerState,
  type Visit,
} from '../../labs/waiting/route'
import { Logs, Verdicts } from './parts'

const middle = (p: Place) => ({ x: places[p].x + places[p].w / 2, y: places[p].y + HEIGHT / 2 })
/** レスポンスは、リクエストの経路を逆にたどって返す。 */
const trail = ({ from, to }: Hop): Place[] => {
  if (to !== 'browser') return [from, to]
  const n = from.at(-1)
  return from.startsWith('puma') ? [from, ('nginx' + n) as Place, 'lb', to] : [from, 'lb', to]
}
const wires: [Place, Place][] = [
  ['browser', 'dns'],
  ['browser', 'lb'],
  ['lb', 'nginx1'],
  ['lb', 'nginx2'],
  ['nginx1', 'puma1'],
  ['nginx2', 'puma2'],
  ['puma1', 'db'],
  ['puma2', 'db'],
  ['puma1', 'redis'],
  ['puma2', 'redis'],
  ['job', 'redis'],
  ['job', 'db'],
]
const line = (list: Place[]) =>
  list
    .map(middle)
    .map((p, i) => (i ? 'L' : 'M') + p.x + ' ' + p.y)
    .join(' ')

function RouteMap({ list, at }: { list: Hop[]; at: number }) {
  const now = list[at - 1]
  const passed = list.slice(0, Math.max(0, at - 1)).filter((h) => !h.failed && h.to !== 'browser')
  const seen = new Set<Place>([
    'browser',
    ...list
      .slice(0, at)
      .filter((h) => !h.failed)
      .flatMap((h) => trail(h)),
  ])
  return (
    <svg
      className="route-map"
      viewBox="0 0 722 312"
      role="img"
      aria-label="本番環境の構成例と、今のステップでリクエストが通る区間"
    >
      <defs>
        <marker
          id="route-arrow"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="5"
          markerHeight="5"
          orient="auto"
        >
          <path d="M0 0 10 5 0 10z" />
        </marker>
      </defs>
      {[
        ['app01', 14],
        ['app02', 186],
      ].map(([name, y]) => (
        <g key={name} className="route-host">
          <rect x={326} y={Number(y)} width={222} height={82} rx={9} />
          <text x={340} y={Number(y) + 76}>
            {name}
          </text>
        </g>
      ))}
      {wires.map((w) => (
        <path key={w.join()} className="wire" d={line(w)} />
      ))}
      {passed.map((h, i) => (
        <path key={i} className="wire passed" d={line(trail(h))} />
      ))}
      {now && <path className={'wire now' + (now.failed ? ' failed' : '')} d={line(trail(now))} />}
      {(Object.keys(places) as Place[]).map((k) => {
        const p = places[k]
        const here = now && (now.to === k || now.from === k)
        return (
          <g key={k} className={'route-node' + (seen.has(k) ? ' seen' : '') + (here ? ' here' : '')}>
            <rect x={p.x} y={p.y} width={p.w} height={HEIGHT} rx={8} />
            <text x={p.x + p.w / 2} y={p.y + 20} textAnchor="middle">
              {p.label}
            </text>
            <text x={p.x + p.w / 2} y={p.y + 36} textAnchor="middle" className="sub">
              {p.sub}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

export interface RouteView {
  visit: Visit
  app01: ServerState
}
export function RouteLab({ view, select }: { view: RouteView; select: (v: RouteView) => void }) {
  const list = hops(view.visit, view.app01)
  const [at, move] = useStep(view.visit + view.app01, list.length)
  const now = list[at - 1]
  const name = (p: Place) =>
    places[p].label +
    (p.endsWith('1') && !p.startsWith('redis') ? '（app01）' : p.endsWith('2') ? '（app02）' : '')
  return (
    <Lab
      title="リクエストの経路"
      icon={RouteIcon}
      badge="シミュレーション"
      options={
        <>
          <Choice
            label="ユーザーの操作"
            options={visits}
            value={view.visit}
            onChange={(visit) => select({ ...view, visit })}
          />
          <Choice
            label="app01の状態"
            options={servers}
            value={view.app01}
            onChange={(app01) => select({ ...view, app01 })}
          />
        </>
      }
    >
      <StepNav at={at} last={list.length} move={move} />
      <RouteMap list={list} at={at} />
      <p className="route-now" role="status">
        {now ? (
          <>
            <b>
              {at}　{name(now.from)}　→　{name(now.to)}
            </b>
            <span>{now.text}</span>
          </>
        ) : (
          <span>まだリクエストを送っていません。「次へ」で1ステップずつ進めます。</span>
        )}
      </p>
      <Rows
        label="ここまでに出力されたログ"
        columns={['出力した場所', 'ログの種類と内容']}
        rows={logsAt(list, at)}
        empty="まだログはありません"
      />
    </Lab>
  )
}

export function GateLab({ gate, select }: { gate: Gate; select: (v: Gate) => void }) {
  const rows = reach(gate)
  const missing = rows.filter((r) => r.need && !r.ok).length
  const extra = rows.filter((r) => !r.need && r.ok).length
  return (
    <Lab
      title="接続を許可する範囲"
      icon={ShieldCheck}
      badge="シミュレーション"
      options={
        <>
          <Choice
            label="app01の80番ポートを許可する接続元"
            options={appRules}
            value={gate.app}
            onChange={(app) => select({ ...gate, app })}
          />
          <Choice
            label="db01の3306番ポートを許可する接続元"
            options={dbRules}
            value={gate.db}
            onChange={(db) => select({ ...gate, db })}
          />
          <Choice
            label="app01とdb01のサブネット"
            options={subnets}
            value={gate.net}
            onChange={(net) => select({ ...gate, net })}
          />
        </>
      }
      tone={missing || extra ? 'bad' : 'good'}
      result={
        missing || extra
          ? [
              missing && `必要な接続のうち${missing}つが遮断されます。`,
              extra && `不要な接続が${extra}つ許可されています。`,
            ]
              .filter(Boolean)
              .join('')
          : '必要な接続だけが許可されています。'
      }
    >
      <Verdicts
        label="接続ごとの結果"
        columns={['接続', '予約の受付に必要か', '結果', '理由']}
        rows={rows.map((r) => ({
          cells: [
            `${r.from} → ${r.to}　${r.port}番`,
            r.need ? '必要' : '不要',
            <span key="result" style={{ whiteSpace: 'nowrap' }}>
              {r.ok ? '接続できる' : '接続できない'}
            </span>,
            r.why,
          ],
          fit: r.ok === r.need,
        }))}
      />
    </Lab>
  )
}

export interface GrantView {
  grant: Grant
  deny: boolean
}
export function GrantLab({ view, select }: { view: GrantView; select: (v: GrantView) => void }) {
  const list = statements(view.grant, view.deny)
  const rows = judge(list)
  const missing = rows.filter((r) => r.need && !r.ok)
  const extra = rows.filter((r) => !r.need && r.ok)
  return (
    <Lab
      title="IAMでアプリに許可する操作"
      icon={KeyRound}
      badge="シミュレーション"
      options={
        <>
          <Choice
            label="許可する操作"
            options={grants}
            value={view.grant}
            onChange={(grant) => select({ ...view, grant })}
          />
          <Check
            label="DBの削除を拒否するステートメントも書く"
            checked={view.deny}
            onChange={(deny) => select({ ...view, deny })}
          />
        </>
      }
      tone={missing.length || extra.length ? 'bad' : 'good'}
      result={
        missing.length || extra.length
          ? [
              missing.length && `「${missing.map((m) => m.name).join('」「')}」ができません。`,
              extra.length && `アプリに不要な操作が${extra.length}つ許可されています。`,
            ]
              .filter(Boolean)
              .join('')
          : 'アプリに必要な操作だけが許可されています。'
      }
    >
      <CodeBlock
        title="アプリのサーバーに割り当てたIAMロールのポリシー"
        lang="json"
        code={JSON.stringify({ Version: '2012-10-17', Statement: list }, null, 2).replace(
          /\[\s+("[^\]]+")\s+\]/g,
          (_, v: string) => '[' + v.replace(/\s+/g, ' ') + ']',
        )}
      />
      <Verdicts
        label="操作ごとの結果"
        columns={['操作', 'アプリに必要か', '結果', '理由']}
        rows={rows.map((r) => ({
          cells: [
            <>
              {r.name}
              <code>{r.action}</code>
            </>,
            r.need ? '必要' : '不要',
            r.ok ? 'できる' : 'できない',
            r.why,
          ],
          fit: r.ok === r.need,
        }))}
      />
    </Lab>
  )
}

export interface TraceView {
  ask: Ask
  mode: Passing
}
export function TraceLab({ view, select }: { view: TraceView; select: (v: TraceView) => void }) {
  const { id, railsId, logs } = tracePick(view.ask, view.mode)
  const found = logs.slice(1).filter((l) => l.lines.some((x) => x.on)).length
  return (
    <Lab
      title="リクエストIDでログを検索する"
      icon={FileSearch}
      badge="実行記録"
      options={
        <>
          <Choice
            label="調べるリクエスト"
            options={asks}
            value={view.ask}
            onChange={(ask) => select({ ...view, ask })}
          />
          <Choice
            label="NginxのリクエストID"
            options={passing}
            value={view.mode}
            onChange={(mode) => select({ ...view, mode })}
          />
        </>
      }
      tone={view.ask === 'asset' ? undefined : view.mode === 'pass' ? 'good' : 'bad'}
      result={
        view.ask === 'asset'
          ? 'Nginxがファイルを返したので、RailsとMySQLのログに、このリクエストの行はありません。'
          : view.mode === 'pass'
            ? `${id} で検索すると、Nginx、Rails、MySQLの${found}つのログで同じリクエストの行が見つかります。レスポンスヘッダーにも同じIDが入ります。`
            : `Railsは別のリクエストID ${railsId} を作成しました。Nginxの ${id} で検索しても、Railsのログの行は見つかりません。`
      }
    >
      <p className="log-key">
        検索するリクエストID　<code>{id}</code>
      </p>
      {logs.map((l) => (
        <Logs key={l.name} name={l.name} lines={l.lines} />
      ))}
    </Lab>
  )
}

export function TimeLab({ name, select }: { name: Measure; select: (v: Measure) => void }) {
  const t = pickTime(name)
  const parts = segments(name)
  const longest = parts.reduce((a, b) => (b.value > a.value ? b : a))
  return (
    <Lab
      title="curlで区間ごとの時間を測る"
      icon={Timer}
      badge="実行記録"
      options={<Choice label="測る対象" options={measures} value={name} onChange={select} />}
      result={`最も長い区間は「${longest.name}」の${longest.value.toLocaleString('ja-JP')}ミリ秒です。`}
    >
      <Bars
        label="開始から受信が終わるまで"
        unit="ms"
        rows={parts.map((p) => ({ label: p.name, parts: [p] }))}
        max={Math.round(t.total)}
      />
      <Rows
        label="curlが表示した値"
        columns={['curlの項目', '開始からの時間', 'この時点で終わったこと']}
        rows={[
          [
            'time_connect',
            t.connect + ' ms',
            t.connect ? 'TCPの接続が完了した' : 'このリクエストでは行わなかった',
          ],
          [
            'time_appconnect',
            t.tls + ' ms',
            t.tls ? 'TLSハンドシェイクが完了した' : 'このリクエストでは行わなかった',
          ],
          ['time_starttransfer', t.first + ' ms', 'レスポンスの最初の1バイトが届いた'],
          ['time_total', t.total + ' ms', 'レスポンスをすべて受信した'],
        ]}
      />
    </Lab>
  )
}
