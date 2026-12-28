import { Boxes, ListTree, ScanEye, TableProperties } from 'lucide-react'
import { CodeBlock } from '../../components/code'
import { Choice } from '../../components/controls'
import { Bars, Lab } from '../../components/Lab'
import { Rows } from '../../components/Workshop'
import {
  actions,
  earlies,
  finders,
  judge,
  needWays,
  needs,
  outcome,
  pageOf,
  people,
  queryName,
  readOf,
  scales,
  scopes,
  sent,
  shorten,
  shows,
  sum,
  units,
  versions,
  wayCode,
  waysOf,
  type Early,
  type Finder,
  type Need,
  type People,
  type Scale,
  type Scope,
  type Show,
  type Version,
  type Way,
} from '../../labs/measure/associations'

export interface PageView {
  show: Show
  early: Early
  count: People
}
export function PageLab({ view, select }: { view: PageView; select: (v: PageView) => void }) {
  const { queries, log } = pageOf(view.show, view.early, view.count)
  const total = sent(view.show, view.early, view.count)
  return (
    <Lab
      title="名簿を開いて、SQLの本数を数える"
      icon={ListTree}
      badge="実行記録"
      options={
        <>
          <Choice label="名簿に表示する内容" options={shows} value={view.show} onChange={(show) => select({ ...view, show })} />
          <Choice label="関連データの読み込み" options={earlies} value={view.early} onChange={(early) => select({ ...view, early })} />
          <Choice
            label="イベントの人数"
            options={people.map((n) => ({ value: String(n), label: n + '人' }))}
            value={String(view.count)}
            onChange={(count) => select({ ...view, count: Number(count) as People })}
          />
        </>
      }
      result={`${view.count}人の名簿を1回開くと、MySQLで${total}本のSQLが実行されました。ログには ${log} と出力されています。`}
    >
      <Bars
        label="名簿を1回開いたときに実行されるSQL"
        unit="本"
        rows={people.map((n) => ({ label: n + '人', parts: [{ name: 'SQL', value: sent(view.show, view.early, n), tone: n === view.count ? 0 : 1 }] }))}
      />
      <Rows
        label="実行されたSQLの内訳"
        columns={['SQLの内容', '実行した本数', 'クエリキャッシュ', '取得した行']}
        rows={queries.map((q) => [queryName(q.sql), `${q.count}本`, `${q.cached ?? 0}回`, `${q.rows}行`])}
      />
    </Lab>
  )
}

export interface WayView {
  scope: Scope
  way: Way
}
export function WayLab({ view, select }: { view: WayView; select: (v: WayView) => void }) {
  const small = readOf(view.scope, view.way, 3)
  const large = readOf(view.scope, view.way, 300)
  const { ok, text } = judge(view.scope, view.way)
  return (
    <Lab
      title="書き方ごとに、名簿とSQLを比べる"
      icon={TableProperties}
      badge="実行記録"
      options={
        <>
          <Choice
            label="名簿に表示する人"
            options={scopes}
            value={view.scope}
            onChange={(scope) => select({ scope, way: scope === 'all' && view.way === 'apart' ? 'includes' : view.way })}
          />
          <Choice label="書き方" options={waysOf(view.scope)} value={view.way} onChange={(way) => select({ ...view, way })} />
        </>
      }
      result={text}
      tone={ok ? 'good' : 'bad'}
    >
      <CodeBlock title="app/controllers/rosters_controller.rb" lang="rb" code={wayCode(view.scope, view.way)} />
      <h3>3人のイベントの名簿</h3>
      <Rows
        label="3人のイベントの名簿"
        columns={['名前', '表示された変更履歴']}
        rows={(small.tickets ?? []).map(([name, log]) => [name, log.map((a) => actions[a]).join('、')])}
        empty={small.error ?? ''}
      />
      <h3>300人のイベントで実行されたSQL</h3>
      <Rows
        label="300人のイベントで実行されたSQL"
        columns={['SQL', '本数', '取得した行']}
        rows={large.queries.map((q) => [shorten(q.sql), `${q.count}本`, `${q.rows.toLocaleString('ja-JP')}行`])}
      />
      {!large.error && (
        <p className="assumption">
          300人のイベントでは{sum(large.queries, 'rows').toLocaleString('ja-JP')}行、{large.bytes!.toLocaleString('ja-JP')}バイトのデータを受信しました。
        </p>
      )}
    </Lab>
  )
}

export interface NeedView {
  need: Need
  scale: Scale
}
export function NeedLab({ view, select }: { view: NeedView; select: (v: NeedView) => void }) {
  const ways = needWays(view.need)
  const values = ways.map((w) => w.value[view.scale])
  const [most, least] = [Math.max(...values), Math.min(...values)]
  const top = ways.filter((w) => w.value[view.scale] === most).map((w) => `「${w.name}」`)
  const n = (v: number) => v.toLocaleString('ja-JP') + units[view.scale]
  return (
    <Lab
      title="300人のイベントから、必要な値だけを取得する"
      icon={Boxes}
      badge="実行記録"
      options={
        <>
          <Choice label="必要な値" options={needs} value={view.need} onChange={(need) => select({ ...view, need })} />
          <Choice label="比べる値" options={scales} value={view.scale} onChange={(scale) => select({ ...view, scale })} />
        </>
      }
      result={
        new Set(values).size === 1
          ? `3つの書き方とも${n(least)}で、差はありません。`
          : `最も多いのは${top.join('と')}の${n(most)}、最も少ない書き方は${n(least)}でした。求めた結果はどれも同じです。`
      }
    >
      <Bars
        label={scales.find((s) => s.value === view.scale)!.label}
        unit={units[view.scale]}
        rows={ways.map((w) => ({ label: w.name, parts: [{ name: '値', value: w.value[view.scale] }] }))}
      />
      <ul className="need-codes">
        {ways.map((w) => (
          <li key={w.name}>
            <span>{w.name}</span>
            <code>{w.code}</code>
          </li>
        ))}
      </ul>
    </Lab>
  )
}

export interface CheckView {
  version: Version
  finder: Finder
}
export function CheckLab({ view, select }: { view: CheckView; select: (v: CheckView) => void }) {
  const { output, failed, text } = outcome(view.version, view.finder)
  return (
    <Lab
      title="30人の名簿でN+1クエリを検知する"
      icon={ScanEye}
      badge="実行記録"
      options={
        <>
          <Choice label="名簿のコード" options={versions} value={view.version} onChange={(version) => select({ ...view, version })} />
          <Choice label="確認方法" options={finders} value={view.finder} onChange={(finder) => select({ ...view, finder })} />
        </>
      }
      result={text}
      tone={view.version === 'forgot' && !failed ? 'bad' : 'good'}
    >
      <CodeBlock title="実行結果" lang="txt" code={output} />
    </Lab>
  )
}
