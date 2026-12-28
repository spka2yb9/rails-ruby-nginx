import { useEffect, useRef } from 'react'
import { Check, CircleAlert, GitBranch, GitCompareArrows, History, SearchCode, Undo2, Upload } from 'lucide-react'
import { Choice } from '../../components/controls'
import { Lab } from '../../components/Lab'
import { StepNav } from '../../components/Steps'
import {
  changes,
  errors,
  fixes,
  focus,
  graphAt,
  huntAt,
  ids,
  latest,
  notes,
  outputOf,
  people,
  places,
  pushes,
  reason,
  sides,
  speaker,
  starts,
  stepsOf,
  tally,
  titleOf,
  undos,
  works,
  type Area,
  type Conflict,
  type Dot,
  type Fix,
  type Mark,
  type OnError,
  type Push,
  type SceneName,
  type Start,
  type Undo,
  type Who,
  type Work,
} from '../../labs/git/merge'
import './merge.css'

/** 実習の状態。at は、実行したコマンドの数。 */
export interface View<S extends SceneName> {
  scene: S
  at: number
}
/** 条件を選んだときに表示するステップ */
export const open = <S extends SceneName>(scene: S): View<S> => ({
  scene,
  at: focus[scene] ?? stepsOf(scene).length - 1,
})
interface Props<S extends SceneName> {
  view: View<S>
  select: (view: View<S>) => void
}

const ROW = 38
const LANE = 16
const place = (d: Dot, row: number) => ({ x: 13 + d.lane * LANE, y: ROW * row + ROW / 2 })
/** 子のコミットから親のコミットへの矢印。親が右にあれば先に、左にあれば最後に、斜めに進む。 */
function arrow(list: Dot[], child: number, parent: number) {
  const [a, b] = [place(list[child], child), place(list[parent], parent)]
  const bend = a.x === b.x ? undefined : a.x < b.x ? { x: b.x, y: a.y + ROW } : { x: a.x, y: b.y - ROW }
  const from = bend && bend.y !== b.y ? bend : a
  const long = Math.hypot(b.x - from.x, b.y - from.y)
  const [x, y] = [(b.x - from.x) / long, (b.y - from.y) / long]
  const [tipX, tipY] = [b.x - x * 9, b.y - y * 9]
  const line = [a, ...(from === a ? [] : [from]), { x: tipX - x * 5, y: tipY - y * 5 }]
  return {
    line: line.map((p, i) => `${i ? 'L' : 'M'}${p.x} ${p.y}`).join(''),
    tip: `M${tipX} ${tipY}L${tipX - x * 8 - y * 4} ${tipY - y * 8 + x * 4}L${tipX - x * 8 + y * 4} ${tipY - y * 8 - x * 4}z`,
  }
}
const height = (scene: SceneName, who: Who) =>
  Math.max(...stepsOf(scene).map((_, i) => graphAt(scene, who, i).dots.length)) * ROW

/** リポジトリのコミットとブランチを、git log --graph と同じ順に並べる。 */
function CommitMap({
  scene,
  at,
  who,
  title = 'コミットとブランチ',
  legend = [],
  narrow = false,
  minHeight = height(scene, who),
}: View<SceneName> & {
  who: Who
  title?: string
  /** 丸の色の説明に載せる人 */
  legend?: ('deadline' | 'roster')[]
  /** 3つ並べるときは「HEAD → 」を省き、今のブランチは色だけで示す。 */
  narrow?: boolean
  /** ステップを進めても、下の表示の位置が変わらないようにする。 */
  minHeight?: number
}) {
  const { dots, older } = graphAt(scene, who, at)
  const { fresh, moved } = at ? changes(graphAt(scene, who, at - 1).dots, dots) : { fresh: [], moved: [] }
  return (
    <figure className="commit-map" aria-label={title}>
      <figcaption>
        {title}
        {legend.map((by) => (
          <small key={by}>
            <i data-by={by} />
            {people[by]}
          </small>
        ))}
      </figcaption>
      <div style={{ minHeight }}>
        <svg width={20 + LANE * Math.max(...dots.map((d) => d.lane))} height={dots.length * ROW} aria-hidden>
          {dots.flatMap((d, i) =>
            d.parents.map((p) => {
              const to = dots.findIndex((x) => x.id === p)
              if (to < 0) return null
              const { line, tip } = arrow(dots, i, to)
              return (
                <g key={d.id + p} data-lost={d.lost}>
                  <path fill="none" d={line} />
                  <path d={tip} />
                </g>
              )
            }),
          )}
          {dots.map((d, i) => {
            const { x, y } = place(d, i)
            return (
              <g key={d.id} data-by={d.by} data-lost={d.lost}>
                {fresh.includes(d.id) && <circle data-fresh cx={x} cy={y} r={12} />}
                <circle cx={x} cy={y} r={7} />
              </g>
            )
          })}
        </svg>
        <ol>
          {dots.map((d) => (
            <li key={d.id} data-lost={d.lost}>
              <span>{d.title}</span>
              <span>
                <code>{d.id}</code>
                {d.refs.map((r) => (
                  <b
                    key={r}
                    data-kind={r.startsWith('HEAD') ? 'head' : r.startsWith('origin/') ? 'remote' : 'branch'}
                    data-moved={moved.includes(`${d.id} ${r}`)}
                  >
                    {narrow ? r.replace('HEAD → ', '') : r}
                  </b>
                ))}
                {d.lost && <small>ブランチからたどれない</small>}
              </span>
            </li>
          ))}
        </ol>
      </div>
      {older > 0 && <small>これより前の{older}つのコミットは省略</small>}
    </figure>
  )
}

/** 実行したコマンドと出力。最後に実行したコマンドが見える位置までスクロールする。 */
function Terminal({ scene, at, named, height = 232 }: View<SceneName> & { named?: boolean; height?: number }) {
  const screen = useRef<HTMLDivElement>(null)
  const steps = stepsOf(scene).slice(1, at + 1)
  useEffect(() => {
    const el = screen.current!
    el.scrollTop = ((el.lastElementChild as HTMLElement | null)?.offsetTop ?? 0) - 10
  }, [scene, at])
  return (
    <div className="replay-console commit-terminal">
      <div className="screen" style={{ height }} ref={screen} tabIndex={0} role="log" aria-label="コマンドと出力">
        {steps.map((f, i) => (
          <div key={i}>
            {f.cmd && (
              <>
                <b>{named && speaker(f) + ' '}$</b> {f.cmd}
              </>
            )}
            {f.edited && <i># {f.edited} を編集</i>}
            {f.out && <pre>{outputOf(f)}</pre>}
          </div>
        ))}
        {!steps.length && <b>$</b>}
      </div>
    </div>
  )
}

function Step<S extends SceneName>({ view: { scene, at }, select, named }: Props<S> & { named?: boolean }) {
  const steps = stepsOf(scene)
  const now = steps[at]
  return (
    <div className="commit-step">
      <StepNav at={at} last={steps.length - 1} move={(to) => select({ scene, at: to })} />
      <b>
        {at > 0 && `${at}　${named ? speaker(now) + '　' : ''}`}
        {titleOf(now)}
      </b>
      <p role="status">{notes[scene][at]}</p>
    </div>
  )
}

export function BranchLab({ view, select }: Props<Start>) {
  return (
    <Lab
      title="ブランチを作り、マージする"
      icon={GitBranch}
      badge="実行記録"
      options={
        <Choice
          label="mainの状態とマージの方法"
          options={starts}
          value={view.scene}
          onChange={(s) => select(open(s))}
        />
      }
    >
      <Step view={view} select={select} />
      <div className="commit-pair">
        <CommitMap {...view} who="deadline" />
        <Terminal {...view} />
      </div>
    </Lab>
  )
}

const owners: Record<string, string> = { mine: '自分', theirs: 'main' }
function FileLines({ path, lines, renamed }: { path: string; lines: string[]; renamed: boolean }) {
  return (
    <figure className="commit-file">
      <figcaption>
        <code>{path}</code>
      </figcaption>
      <pre className="dark code-lines" tabIndex={0}>
        <code>
          {sides(lines).map(({ text, side }, i) => (
            <span
              key={i}
              data-side={side}
              className={
                renamed && text.includes('accepting_changes?')
                  ? 'on'
                  : renamed && text.includes('open_for_changes?')
                    ? 'missed'
                    : undefined
              }
            >
              {text}
              {owners[side] && <small>{owners[side]}</small>}
            </span>
          ))}
        </code>
      </pre>
    </figure>
  )
}

/** RSpecを実行する前は、テストの名前だけを並べる。 */
function Tests({ scene, at }: View<SceneName>) {
  const done = latest(scene, at, 'tests')
  return (
    <div className="spec-board commit-specs" role="group" aria-label="RSpecの結果">
      <section>
        <h3>RSpecの結果　{done ? tally(done) : 'まだ実行していない'}</h3>
        <ul>
          {(done ?? stepsOf(scene).find((f) => f.tests)!.tests!).map((t) => (
            <li key={t.name} className={done && (t.passed ? 'passed' : 'failed')}>
              {done && (t.passed ? <Check size={16} /> : <CircleAlert size={16} />)}
              <span>
                {t.name}
                {done && !t.passed && <small>{reason(t)}</small>}
              </span>
              <b>{done && (t.passed ? '成功' : '失敗')}</b>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}

export function ConflictLab({ view, select }: Props<Conflict>) {
  const { scene, at } = view
  const renamed = scene === 'renamed'
  return (
    <Lab
      title="2人の変更をマージする"
      icon={GitCompareArrows}
      badge="実行記録"
      options={
        <div className="commit-options">
          <Choice
            label="2人が変更した場所"
            options={places}
            value={renamed ? 'files' : 'line'}
            onChange={(v) => select(open(v === 'files' ? 'renamed' : 'ours'))}
          />
          {!renamed && (
            <Choice
              label="コンフリクトの直し方"
              options={fixes}
              value={scene as Fix}
              onChange={(s) => select(open(s))}
            />
          )}
        </div>
      }
    >
      <Step view={view} select={select} />
      <div className="commit-pair">
        <div>
          {latest(scene, at, 'files')!.map((f) => (
            <FileLines key={f.path} {...f} renamed={renamed} />
          ))}
        </div>
        <Tests {...view} />
        <CommitMap {...view} who={renamed ? 'deadline' : 'roster'} legend={['deadline', 'roster']} />
        <Terminal {...view} height={204} />
      </div>
    </Lab>
  )
}

export function HistoryLab({ view, select }: Props<Work>) {
  return (
    <Lab
      title="ブランチの履歴を変える"
      icon={History}
      badge="実行記録"
      options={<Choice label="行う作業" options={works} value={view.scene} onChange={(s) => select(open(s))} />}
    >
      <Step view={view} select={select} />
      <div className="commit-pair">
        <CommitMap {...view} who="deadline" legend={['deadline', 'roster']} />
        <Terminal {...view} />
      </div>
    </Lab>
  )
}

export function PushLab({ view, select }: Props<Push>) {
  const minHeight = Math.max(...(['deadline', 'shared', 'roster'] as const).map((who) => height(view.scene, who)))
  return (
    <Lab
      title="書き換えたブランチをpushする"
      icon={Upload}
      badge="実行記録"
      options={
        <Choice label="拒否された後のpush" options={pushes} value={view.scene} onChange={(s) => select(open(s))} />
      }
    >
      <Step view={view} select={select} named />
      <div className="commit-repos">
        <div className="commit-trio">
          <CommitMap {...view} who="deadline" title="ローカル" legend={['deadline']} narrow minHeight={minHeight} />
          <CommitMap {...view} who="shared" title={people.shared} narrow minHeight={minHeight} />
          <CommitMap {...view} who="roster" title="ローカル" legend={['roster']} narrow minHeight={minHeight} />
          <Terminal {...view} named height={142} />
        </div>
      </div>
    </Lab>
  )
}

const areas: [Area, string][] = [
  ['head', 'HEADのコミット'],
  ['index', 'ステージングエリア'],
  ['file', 'ファイル'],
]
export function UndoLab({ view, select }: Props<Undo>) {
  const { scene, at } = view
  const now = latest(scene, at, 'areas')
  const before = at ? latest(scene, at - 1, 'areas') : now
  return (
    <Lab
      title="コミットを取り消す"
      icon={Undo2}
      badge="実行記録"
      options={
        <Choice label="実行するコマンド" options={undos} value={scene} onChange={(s) => select(open(s))} />
      }
    >
      <Step view={view} select={select} />
      {now && (
        <table className="commit-areas" aria-label="名簿の見出しの各行が、どこに入っているか">
          <thead>
            <tr>
              <th>_heading.html.erb の行</th>
              {areas.map(([key, name]) => (
                <th key={key}>{name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {stepsOf(scene)[0].areas!.file.map((line) => (
              <tr key={line}>
                <td>
                  <code>{line}</code>
                </td>
                {areas.map(([key]) => {
                  const has = now[key].includes(line)
                  return (
                    <td key={key} data-has={has} data-moved={has !== before![key].includes(line)}>
                      {has ? 'ある' : 'ない'}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="commit-pair">
        <CommitMap
          {...view}
          who={scene === 'revert' ? 'deadline' : 'roster'}
          legend={['deadline', 'roster']}
        />
        <Terminal {...view} height={scene === 'revert' ? 232 : 142} />
      </div>
    </Lab>
  )
}

const markNames: Record<Mark, string> = {
  good: '正常',
  bad: '壊れている',
  skip: 'スキップ',
  left: '候補',
  cleared: '',
}
export function BisectLab({ view, select }: Props<OnError>) {
  const { scene, at } = view
  const hunt = huntAt(scene, at)
  const found = hunt?.suspects.length === 1 ? hunt.suspects[0] : undefined
  return (
    <Lab
      title="原因のコミットを探す"
      icon={SearchCode}
      badge="実行記録"
      options={
        <Choice
          label="読み込めないコミットの扱い"
          options={errors}
          value={scene}
          onChange={(s) => select(open(s))}
        />
      }
      tone={found ? (found === ids.cause ? 'good' : 'bad') : undefined}
      result={
        found === ids.cause
          ? '名簿の並び順を変えたコミットが見つかりました。'
          : found
            ? '原因として表示されたのは、かっこを閉じ忘れたコミットです。並び順を変えたコミットではありません。'
            : hunt
              ? `原因の候補は、一番下の「壊れている」から一番上の「正常」の手前までの${hunt.suspects.length}つです。`
              : ''
      }
    >
      <Step view={view} select={select} />
      <div className="commit-pair">
        <ol className="commit-hunt" aria-label="main のコミットと、テストの判定">
          {graphAt(scene, 'roster', 0).dots.map((d, i) => (
            <li
              key={d.id}
              data-mark={hunt?.marks[i]}
              aria-current={stepsOf(scene)[at].tested === d.id ? 'step' : undefined}
            >
              <code>{d.id}</code>
              <span>{d.title}</span>
              <b>{hunt && markNames[hunt.marks[i]]}</b>
            </li>
          ))}
        </ol>
        <Terminal {...view} height={262} />
      </div>
    </Lab>
  )
}
