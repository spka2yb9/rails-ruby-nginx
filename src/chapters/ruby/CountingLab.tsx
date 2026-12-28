import { ArrowRight, Binoculars, Database, ListTree, Search, Users } from 'lucide-react'
import records from '../../../examples/roster_count/records.json'
import { Bars, Lab } from '../../components/Lab'
import { Choice } from '../../components/controls'
import { StepNav, useStep } from '../../components/Steps'
import { Rows } from '../../components/Workshop'
import { blockGroups, shapeText, type Look, type Shape } from '../../labs/ruby/look'
import { describeRead, pageNames, readings, wayNames, type ReadView } from '../../labs/ruby/reading'
import { lookups, summaries, teams } from '../../labs/ruby/counting'
import { Blocks, Calls, RubyLab, useScripts } from './RubyLab'

export const useSummary = () => useScripts(summaries, 'each')
export const SummaryLab = ({ lab }: { lab: ReturnType<typeof useSummary> }) => (
  <RubyLab title="名簿を集計する" icon={ListTree} lab={lab} view={(look) => <Blocks look={look} />} />
)

export const useTeams = () => useScripts(teams, 'slice')
export const TeamsLab = ({ lab }: { lab: ReturnType<typeof useTeams> }) => (
  <RubyLab
    title="参加者を班に分ける"
    icon={Users}
    lab={lab}
    view={(look) => (
      <>
        <Teams look={look} />
        <Calls look={look} after />
      </>
    )}
  />
)

const list = (shape?: Shape) => (shape && typeof shape === 'object' && 'a' in shape ? shape : undefined)
/** 変数 teams の中身を、1人入れるごとに表示する。 */
function Teams({ look }: { look: Look }) {
  const filled = blockGroups(look.events).find((g) => g.changed.includes('teams'))
  const states = filled?.steps.map((s) => s.vars.teams) ?? []
  const [at, move] = useStep(look.events, Math.max(0, states.length - 1))
  const boxes = list(states[at] ?? look.vars.teams)?.a.map(list)
  if (!boxes?.length || boxes.some((b) => !b)) return
  const ids = boxes.map((b) => b!.id)
  const shared = new Set(ids).size < ids.length
  return (
    <div className="rb-teams">
      <h3>{filled ? `変数 teams（${at + 1}人目を入れた後）` : '変数 teams'}</h3>
      {states.length > 1 && <StepNav at={at} last={states.length - 1} move={move} />}
      <ol>
        {boxes.map((b, i) => (
          <li key={i} className={shared ? 'shared' : undefined}>
            <b>
              {i + 1}班　{b!.size}人
            </b>
            {b!.a.map((r, n) => (
              <span key={n}>
                {shapeText(r, true)}
                {typeof r === 'string' && r.includes('双眼鏡') && <Binoculars size={13} aria-label="双眼鏡" />}
              </span>
            ))}
          </li>
        ))}
      </ol>
      <p>
        {shared
          ? `teams に並んでいるのは、同じ1つの配列です。${boxes.length}つの班のどれに追加しても、すべての班に表示されます。`
          : boxes.length > 1
            ? `${boxes.length}つの班はそれぞれ別の配列です。`
            : '班は1つです。'}
      </p>
    </div>
  )
}

export const useLookups = () => useScripts(lookups, 'array')
export const LookupLab = ({ lab }: { lab: ReturnType<typeof useLookups> }) => (
  <RubyLab
    title="目的の要素を探す回数を数える"
    icon={Search}
    lab={lab}
    legend="書き方"
    even
    view={(look) => <Counts look={look} />}
  />
)

const counters = [
  ['compare', '比べた回数'],
  ['hash', 'ハッシュ値の計算'],
  ['block', 'ブロックの実行'],
] as const
/** 件数を変えて同じメソッドを実行し、処理の回数を比べる。 */
function Counts({ look }: { look: Look }) {
  const facts = look.events.filter((e) => e.t === 'fact') as unknown as Record<string, number>[]
  if (!facts.length) return
  const used = counters.filter(([key]) => facts.some((f) => f[key]))
  return (
    <>
      <Bars
        label="件数を増やしたときの処理の回数"
        unit="回"
        // 書き方を変えても長さを比べられるように、一番多い書き方の回数にそろえる。
        max={facts.some((f) => f.block) ? 500 : 254000}
        rows={facts.map((f) => ({
          label: `${f.size}件`,
          parts: [{ name: '処理の回数', value: used.reduce((n, [key]) => n + (f[key] ?? 0), 0) }],
        }))}
      />
      <Rows
        label="処理の回数の内訳"
        columns={['件数', '見つかった数', ...used.map(([, name]) => name)]}
        rows={facts.map((f) => [
          `${f.size}件`,
          `${f.found}件`,
          ...used.map(([key]) => (f[key] ?? 0).toLocaleString('ja-JP') + '回'),
        ])}
      />
    </>
  )
}

/** 集計をSQLとRubyのどちらで行うかと、画面で使う行の組み合わせ */
export function ReadLab({ view, select }: { view: ReadView; select: (v: ReadView) => void }) {
  const { sqls } = readings(view)
  return (
    <Lab
      title="集計のために読み込む量を比べる"
      icon={Database}
      badge="実行記録"
      options={
        <>
          <Choice
            label="画面に表示する内容"
            value={view.page}
            onChange={(page) => select({ ...view, page })}
            options={[
              { value: 'count', label: pageNames.count },
              { value: 'list', label: pageNames.list },
            ]}
          />
          <Choice
            label="集計の書き方"
            value={view.way}
            onChange={(way) => select({ ...view, way })}
            options={(['load', 'pluck', 'group'] as const).map((value) => ({ value, label: wayNames[value] }))}
          />
          <Choice
            label="予約の件数"
            value={String(view.size)}
            onChange={(size) => select({ ...view, size: Number(size) })}
            options={records.runs.map((r) => ({ value: String(r.size), label: r.size.toLocaleString('ja-JP') + '件' }))}
          />
        </>
      }
      result={describeRead(view)}
    >
      <ol className="sent-steps">
        {sqls.map((s) => (
          <li key={s.sql}>
            <small>
              {s.name} <ArrowRight size={12} aria-hidden /> {s.rows.toLocaleString('ja-JP')}行
            </small>
            <code>{s.sql}</code>
          </li>
        ))}
      </ol>
      <Bars
        label="MySQLから送られたデータの量"
        unit="バイト"
        max={Math.max(...(['load', 'pluck', 'group'] as const).map((way) => readings({ ...view, way }).bytes))}
        rows={(['load', 'pluck', 'group'] as const).map((way) => {
          const r = readings({ ...view, way })
          return {
            label: wayNames[way],
            parts: [{ name: 'データの量', value: r.bytes, tone: way === view.way ? 0 : 3 }],
            note: `Reservationのオブジェクト ${r.models.toLocaleString('ja-JP')}個`,
          }
        })}
      />
    </Lab>
  )
}
