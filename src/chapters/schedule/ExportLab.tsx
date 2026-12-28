import { FileDown, Gauge, History, KeyRound, ListChecks, Table2 } from 'lucide-react'
import { Choice } from '../../components/controls'
import { Bars, Journey, Lab } from '../../components/Lab'
import { Rows } from '../../components/Workshop'
import {
  accessBeats,
  accessResult,
  comma,
  costResult,
  deliveries,
  guards,
  halts,
  jobResult,
  makes,
  marks,
  memoryRows,
  openers,
  opens,
  outcomes,
  pickJob,
  pickResume,
  pickSheet,
  pickSmall,
  resumeResult,
  scales,
  screenText,
  sheetResult,
  sizes,
  smallResult,
  timeRows,
  writers,
  type Block,
  type Cell,
  type Delivery,
  type Guard,
  type Halt,
  type Make,
  type Mark,
  type Open,
  type Opener,
  type Outcome,
  type Writer,
} from '../../labs/schedule/export'
import './export.css'

const tone = (good?: boolean) => (good === undefined ? undefined : good ? 'good' : 'bad')

export function WriterLab({ writer, select }: { writer: Writer; select: (v: Writer) => void }) {
  const { text, columns, lines } = pickSmall(writer)
  const result = smallResult(writer)
  const extra = lines.some((l) => l.cells.length > columns.length)
  return (
    <Lab
      title="書き出した4件を、1行ずつ読み直す"
      icon={Table2}
      badge="実行記録"
      options={<Choice label="1行の作り方" options={writers} value={writer} onChange={select} />}
      tone={tone(result.good)}
      result={result.text}
    >
      <h3>ファイルの中身</h3>
      <pre className="file-text">{text}</pre>
      <h3>読み直した値</h3>
      <div className="scroll">
        <table className="exp-read" aria-label="読み直した値">
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c}>{c}</th>
              ))}
              {extra && <th>7列目</th>}
            </tr>
          </thead>
          <tbody>
            {lines.map(({ cells, error }, i) => (
              <tr key={i}>
                {error ? (
                  <td colSpan={7} className="wrong">
                    読み取りエラー　<code>{error}</code>
                  </td>
                ) : (
                  Array.from({ length: columns.length + (extra ? 1 : 0) }, (_, n) => (
                    <td key={n} className={cells[n]?.wrong ? 'wrong' : undefined}>
                      {cells[n]?.text}
                    </td>
                  ))
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Lab>
  )
}

export interface SheetView {
  mark: Mark
  guard: Guard
  open: Open
}
const letters = ['A', 'D', 'F']
const SheetCell = ({ cell }: { cell: Cell }) => <td className={cell.kind}>{cell.text}</td>
export function SheetLab({ view, select }: { view: SheetView; select: (v: SheetView) => void }) {
  const { head, rows } = pickSheet(view.mark, view.guard, view.open)
  const result = sheetResult(view.mark, view.guard, view.open)
  return (
    <Lab
      title="同じ値が、表計算ソフトでどのように表示されるか"
      icon={ListChecks}
      badge="シミュレーション"
      options={
        <>
          <Choice label="先頭のBOM" options={marks} value={view.mark} onChange={(mark) => select({ ...view, mark })} />
          <Choice label="数式になる値" options={guards} value={view.guard} onChange={(guard) => select({ ...view, guard })} />
          <Choice label="開き方" options={opens} value={view.open} onChange={(open) => select({ ...view, open })} />
        </>
      }
      tone={tone(result.good)}
      result={result.text}
    >
      <div className="http-pair">
        <section>
          <h3>表計算ソフトの画面</h3>
          <table className="exp-sheet" aria-label="表計算ソフトの画面">
            <thead>
              <tr>
                <td />
                {letters.map((l) => (
                  <th key={l}>{l}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                <th>1</th>
                {head.map((cell, i) => (
                  <SheetCell key={i} cell={cell} />
                ))}
              </tr>
              {rows.map((r, i) => (
                <tr key={r.id}>
                  <th>{i + 2}</th>
                  <SheetCell cell={{ text: r.id, kind: 'number' }} />
                  <SheetCell cell={r.name} />
                  <SheetCell cell={r.note} />
                </tr>
              ))}
            </tbody>
          </table>
          <small>B、C、E列は省いています。</small>
        </section>
        <section>
          <h3>Rubyで読み直した備考</h3>
          <ol className="exp-values">
            {rows.map((r) => (
              <li key={r.id}>
                <code>
                  {r.value.startsWith('\t') && <mark>タブ</mark>}
                  {r.value.trimStart()}
                </code>
                <small className={r.same ? 'good' : 'bad'}>{r.same ? '元の値と同じ' : '元の値と違う'}</small>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </Lab>
  )
}

export function CostLab({ size, select }: { size: string; select: (v: string) => void }) {
  return (
    <Lab
      title="件数を増やして、時間とメモリを比べる"
      icon={Gauge}
      badge="実行記録"
      options={<Choice label="ダウンロードする件数" options={sizes} value={size} onChange={select} />}
      result={costResult(size).text}
    >
      <div className="exp-bars">
        <Bars label="ダウンロードを始めてからの時間" rows={timeRows(size)} unit="秒" max={scales.time} />
        <Bars label="Pumaが使ったメモリの最大値（RSS）" rows={memoryRows(size)} unit="MB" max={scales.memory} />
      </div>
    </Lab>
  )
}

export function JobLab({ outcome, select }: { outcome: Outcome; select: (v: Outcome) => void }) {
  const { beats, states } = pickJob(outcome)
  const result = jobResult(outcome)
  return (
    <Lab
      title="ジョブに起きたことを、主催者の画面で見る"
      icon={FileDown}
      badge="実行記録"
      options={<Choice label="ジョブに起きたこと" options={outcomes} value={outcome} onChange={select} />}
      tone={tone(result.good)}
      result={result.text}
    >
      <Journey id={outcome} names={['主催者', 'app01', 'job01']} beats={beats} start="主催者が「CSVを作成」を押します。">
        {(at) => {
          const now = at ? states[at - 1] : undefined
          return (
            <div className="http-pair exp-now">
              <section>
                <h3>主催者の画面</h3>
                <div className={now?.state === 'failed' ? 'site-screen broken' : 'site-screen'}>
                  <p>{now ? screenText(now.screen) : '昨年度の予約をCSVにします。'}</p>
                  {(!now || now.state === 'finished') && <button disabled>{now ? 'ダウンロード' : 'CSVを作成'}</button>}
                </div>
              </section>
              <section>
                <h3>依頼の状態</h3>
                <Rows
                  label="依頼の状態"
                  columns={['state', 'written', 'キュー', 'メール']}
                  rows={now ? [[now.state, String(now.written), `${now.queued}件`, `${now.mails}通`]] : []}
                />
              </section>
            </div>
          )
        }}
      </Journey>
    </Lab>
  )
}

export interface ResumeView {
  make: Make
  halt: Halt
}
const blockNames: [Block, string][] = [
  ['kept', '完成したファイルに使った1万件'],
  ['lost', '書いたが使わなかった1万件'],
]
const Blocks = ({ label, blocks }: { label: string; blocks: Block[] }) => (
  <div className="exp-blocks">
    <span>{label}</span>
    <ol>
      {blocks.map((b, i) => (
        <li key={i} className={b}>
          <span className="visually-hidden">{b === 'none' ? '書いていない' : b === 'lost' ? '書いたが使わなかった' : '使った'}</span>
        </li>
      ))}
    </ol>
  </div>
)
export function ResumeLab({ view, select }: { view: ResumeView; select: (v: ResumeView) => void }) {
  const { first, second, trigger, read, file } = pickResume(view.make, view.halt)
  const result = resumeResult(view.make, view.halt)
  return (
    <Lab
      title="4万件を書いたところで止めて、もう一度実行する"
      icon={History}
      badge="実行記録"
      options={
        <>
          <Choice label="2回目の始め方" options={makes} value={view.make} onChange={(make) => select({ ...view, make })} />
          <Choice label="1回目の止まり方" options={halts} value={view.halt} onChange={(halt) => select({ ...view, halt })} />
        </>
      }
      tone={tone(result.good)}
      result={result.text}
    >
      <figure className="exp-runs" aria-label="1回目と2回目に書いた範囲">
        <figcaption>
          {blockNames.map(([kind, name]) => (
            <span key={kind}>
              <i className={kind} />
              {name}
            </span>
          ))}
        </figcaption>
        <Blocks label="1回目" blocks={first} />
        <Blocks label="2回目" blocks={second} />
      </figure>
      <dl className="facts">
        {[
          ['2回目のきっかけ', trigger],
          ['読んだ予約', `${comma(read)}件`],
          ['完成したファイル', `${comma(file.rows)}件（重複${file.repeated}件、抜け${file.missing}件）`],
          ['使われなかったファイル', `${file.unused}個`],
        ].map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </Lab>
  )
}

export interface AccessView {
  delivery: Delivery
  opener: Opener
}
export function AccessLab({ view, select }: { view: AccessView; select: (v: AccessView) => void }) {
  const result = accessResult(view.delivery, view.opener)
  return (
    <Lab
      title="ファイルの渡し方と、開く人を変える"
      icon={KeyRound}
      badge="実行記録"
      options={
        <>
          <Choice label="ファイルの渡し方" options={deliveries} value={view.delivery} onChange={(delivery) => select({ ...view, delivery })} />
          <Choice label="開く人" options={openers} value={view.opener} onChange={(opener) => select({ ...view, opener })} />
        </>
      }
      tone={tone(result.good)}
      result={result.text}
    >
      <Journey
        id={view.delivery + view.opener}
        names={['開く人', 'app01', 'ストレージ']}
        beats={accessBeats(view.delivery, view.opener)}
        start={
          view.delivery === 'page' && view.opener === 'late'
            ? '依頼から7日を過ぎたので、CSVのファイルは削除してあります。'
            : 'CSVのファイルはストレージに保存してあります。'
        }
      />
    </Lab>
  )
}
