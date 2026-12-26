import { CalendarRange, CalendarSearch, Clock3, Equal, Lock } from 'lucide-react'
import records from '../../../examples/period/records.json'
import { Lab } from '../../components/Lab'
import { Choice } from '../../components/controls'
import { Rows } from '../../components/Workshop'
import { describeFind, findNames, search, type Find } from '../../labs/ruby/finding'
import { returns, shapeText, type Look, type Shape } from '../../labs/ruby/look'
import { durations, equality, frozen, overlaps } from '../../labs/ruby/values'
import { Calls, Contents, RubyLab, useScripts } from './RubyLab'

export const useDurations = () => useScripts(durations, 'position')
export const DurationLab = ({ lab }: { lab: ReturnType<typeof useDurations> }) => (
  <RubyLab
    title="開始時刻と終了時刻を渡す"
    icon={Clock3}
    lab={lab}
    legend="渡し方"
    view={(look) => (
      <>
        <Calls look={look} />
        <Contents look={look} />
      </>
    )}
  />
)

const asked: Record<string, string> = {
  'a == b': '同じ値か',
  'a.equal?(b)': '同じオブジェクトか',
  'a.eql?(b)': 'ハッシュのキーとして同じか',
  'a.hash == b.hash': 'ハッシュ値が同じか',
  '[a, b].uniq.size': '重複を除いた数',
  '{ a => "受付1" }[b]': 'a をキーにした値を、b で探した結果',
}
export const useEquality = () => useScripts(equality, 'plain')
export const EqualityLab = ({ lab }: { lab: ReturnType<typeof useEquality> }) => (
  <RubyLab
    title="同じ時刻の Period を比べる"
    icon={Equal}
    lab={lab}
    legend="Period の作り方"
    even
    view={(look) => {
      const facts = look.events.filter((e) => e.t === 'fact') as unknown as { code: string; value: string }[]
      return (
        facts.length > 0 && (
          <div className="rb-asked">
            <Rows
              label="a と b を比べた結果"
              columns={['式', '調べること', '結果']}
              rows={facts.map((f) => [f.code, asked[f.code], f.value])}
            />
          </div>
        )
      )
    }}
  />
)

const clock = (hour: number) => `${Math.floor(hour)}:${String(Math.round((hour % 1) * 60)).padStart(2, '0')}`
interface Band {
  label: string
  from: number
  to: number
  /** 範囲の終わりを含むか。分からないときは書かない。 */
  end?: 'closed' | 'open'
  tone?: 'hit' | 'miss'
}
/** 時間帯を1本ずつの帯にして、同じ時間軸に並べる。window は、縦に色を付ける時間帯。 */
function Bands({ rows, window }: { rows: Band[]; window?: { from: number; to: number } }) {
  const first = Math.floor(Math.min(...rows.map((r) => r.from))) - 1
  const last = Math.ceil(Math.max(...rows.map((r) => r.to))) + 1
  const at = (hour: number) => `${((hour - first) / (last - first)) * 100}%`
  const width = (r: { from: number; to: number }) => `${((r.to - r.from) / (last - first)) * 100}%`
  const step = last - first > 9 ? 2 : 1
  // 右端の時刻は、文字が図の外に出るので書かない。
  const hours = Array.from({ length: Math.ceil((last - first) / step) }, (_, i) => first + i * step)
  return (
    <div className={window ? 'rb-bands rb-day' : 'rb-bands'}>
      <div className="hours" aria-hidden>
        {hours.map((h) => (
          <span key={h} style={{ left: at(h) }}>
            {h}時
          </span>
        ))}
      </div>
      <ol>
        {rows.map((r) => (
          <li key={r.label}>
            <b>
              {r.label}
              <small>
                {clock(r.from)}〜{clock(r.to)}
              </small>
            </b>
            <div>
              {window && <i className="window" style={{ left: at(window.from), width: width(window) }} />}
              <span className={`band ${r.tone ?? ''} ${r.end ?? ''}`} style={{ left: at(r.from), width: width(r) }} />
            </div>
          </li>
        ))}
      </ol>
    </div>
  )
}

/** 変数に入っている範囲か Period を、時間帯として取り出す。 */
function bandOf(label: string, shape: Shape): Band[] {
  if (typeof shape !== 'object') return []
  const [from, to] = ('r' in shape ? shape.r : 'c' in shape ? shape.h.map(([, v]) => v) : []).map((v) => {
    const [hour, minute] = shapeText(v).split(':').map(Number)
    return hour + minute / 60
  })
  if (!(from < to)) return []
  return [{ label, from, to, end: 'r' in shape ? (shape.open ? 'open' : 'closed') : undefined }]
}
export const useOverlaps = () => useScripts(overlaps, 'closed')
export const OverlapLab = ({ lab }: { lab: ReturnType<typeof useOverlaps> }) => (
  <RubyLab
    title="2つの時間帯を比べる"
    icon={CalendarRange}
    lab={lab}
    legend="比べ方"
    view={(look) => {
      const rows = Object.entries(look.vars).flatMap(([name, shape]) => bandOf(name, shape))
      return (
        rows.length > 0 && (
          <div>
            <h3>変数に入っている時間帯</h3>
            <Bands rows={rows} />
            {rows.some((r) => r.end) && (
              <p className="rb-ends">
                <span className="closed" /> 終わりを含む　<span className="open" /> 終わりを含まない
              </p>
            )}
          </div>
        )
      )
    }}
  />
)

export const useFrozen = () => useScripts(frozen, 'grow')
export const FrozenLab = ({ lab }: { lab: ReturnType<typeof useFrozen> }) => (
  <RubyLab
    title="絞り込みの選択肢を作る"
    icon={Lock}
    lab={lab}
    view={(look) => (
      <>
        <Returned look={look} />
        <Contents look={look} />
      </>
    )}
  />
)
/** options が返した配列が、定数 ITEMS と同じ配列かどうかを、呼び出しごとに並べる。 */
function Returned({ look }: { look: Look }) {
  const calls = returns(look.events).filter((c) => c.name === 'options')
  const items = look.events.find((e) => e.t === 'fact')?.items as { id: number } | undefined
  if (!items || !calls.length) return
  return (
    <div>
      <h3>options が返した配列</h3>
      <Rows
        label="options が返した配列"
        columns={['呼び出し', '要素の数', 'ITEMS と同じ配列か']}
        rows={calls.map(({ value }, i) =>
          value && typeof value === 'object' && 'a' in value
            ? [`${i + 1}回目`, `${value.size}個`, value.id === items.id ? '同じ配列' : '別の配列']
            : [`${i + 1}回目`, shapeText(value), ''],
        )}
      />
    </div>
  )
}

/** 天体観測会と時間が重なるイベントを、3つの条件で探す。 */
export function FindLab({ find, select }: { find: Find; select: (find: Find) => void }) {
  const { code, sql, ids } = records.finds[find]
  return (
    <Lab
      title="天体観測会と時間が重なるイベントを探す"
      icon={CalendarSearch}
      badge="実行記録"
      options={
        <Choice
          label="検索の条件"
          value={find}
          onChange={select}
          options={(Object.keys(findNames) as Find[]).map((value) => ({ value, label: findNames[value] }))}
        />
      }
      result={describeFind(find)}
    >
      <ol className="sent-steps">
        <li>
          <small>{code}</small>
          <code>{sql}</code>
        </li>
      </ol>
      <Bands
        window={search}
        rows={records.events.map((e) => ({
          label: e.title,
          from: e.from,
          to: e.to,
          tone: ids.includes(e.id) ? 'hit' : 'miss',
        }))}
      />
      <p className="rb-ends">
        <span className="window" /> 天体観測会の時間帯　<span className="hit" /> 見つかったイベント　<span className="miss" />{' '}
        見つからなかったイベント
      </p>
    </Lab>
  )
}
