import { Calculator, ClipboardList, FileCheck2, ScanSearch, TicketCheck } from 'lucide-react'
import receipt from '../../../examples/fee/receipt/app/models/receipt.rb?raw'
import records from '../../../examples/fee/records.json'
import plainFees from '../../../examples/fee/types/lib/fees.rb?raw'
import handledFees from '../../../examples/fee/types/handled/lib/fees.rb?raw'
import form from '../../../examples/fee/types/form/lib/fee_form.rb?raw'
import convertedForm from '../../../examples/fee/types/converted/lib/fee_form.rb?raw'
import { Lab } from '../../components/Lab'
import { CodeBlock } from '../../components/code'
import { Choice } from '../../components/controls'
import { Rows } from '../../components/Workshop'
import type { Look } from '../../labs/ruby/look'
import {
  bookings,
  conditions,
  describeLint,
  describeTyping,
  dispatched,
  fees,
  kinds,
  lints,
  offenses,
  prices,
  resultText,
  typings,
  yenText,
  type Lint,
  type Typing,
} from '../../labs/ruby/rewrite'
import { PatchView } from '../windows/parts'
import { Calls, RubyLab, useScripts } from './RubyLab'

/** 種類と条件の組み合わせごとに、計算した金額を決めた金額と比べる。 */
function Prices({ look }: { look: Look }) {
  const rows = prices(look)
  const cells = rows.flatMap((r) => r.cells)
  const wrong = cells.filter((c) => !c.same).length
  if (!cells.length) return
  return (
    <div>
      <h3>計算した12通りの受講料</h3>
      <div className="scroll">
        <table className="rb-prices">
          <thead>
            <tr>
              <th>種類</th>
              {conditions.map((c) => (
                <th key={c}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.name}>
                <th scope="row">{r.name}</th>
                {r.cells.map((c, i) => (
                  <td key={i} className={c.same ? undefined : 'off'}>
                    {yenText(c.got)}
                    {!c.same && (
                      <small>
                        決めた金額
                        <br />
                        {yenText(c.plan)}
                      </small>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>{wrong ? `${wrong}通りの金額が、決めた金額と違います。` : '12通りとも、決めた金額と同じです。'}</p>
    </div>
  )
}
export const useFees = () => useScripts(fees, 'before')
export const FeeLab = ({ lab }: { lab: ReturnType<typeof useFees> }) => (
  <RubyLab title="受講料を計算する" icon={Calculator} lab={lab} even view={(look) => <Prices look={look} />} />
)

/** 同じ名前のメソッドがクラスごとにあるときは、実行されたクラスを並べる。 */
function Called({ look }: { look: Look }) {
  const rows = dispatched(look)
  // initialize が受け取る値はコードのとおりなので、表示を省く。
  if (!rows.length) return <Calls look={{ ...look, events: look.events.filter((e) => e.t !== 'return' || e.name !== 'initialize') }} />
  return (
    <div>
      <h3>実行されたメソッド</h3>
      <Rows label="実行されたメソッド" columns={['呼び出し', 'クラスとメソッド', '戻り値']} rows={rows} />
    </div>
  )
}
export const useKinds = () => useScripts(kinds, 'cases')
export const KindLab = ({ lab }: { lab: ReturnType<typeof useKinds> }) => (
  <RubyLab
    title="受付票を作る"
    icon={TicketCheck}
    lab={lab}
    legend="種類ごとの値"
    view={(look) => <Called look={look} />}
  />
)
export const useBookings = () => useScripts(bookings, 'inherit')
export const BookingLab = ({ lab }: { lab: ReturnType<typeof useBookings> }) => (
  <RubyLab
    title="予約の情報を表示する"
    icon={ClipboardList}
    lab={lab}
    legend="クラスの分け方"
    view={(look) => <Called look={look} />}
  />
)

/** ルールの名前を、語の切れ目で改行できるようにする。 */
const copName = (name: string) => name.split(/(?<=[a-z/])(?=[A-Z])/).flatMap((word, i) => (i ? [<wbr key={i} />, word] : [word]))
const states: Record<string, string> = { Correctable: '未修正', Corrected: '修正済み' }
/** RuboCopを実行した後のコード、指摘、テストの結果 */
export function LintLab({ way, select }: { way: Lint; select: (way: Lint) => void }) {
  const { output, patch, spec } = records.rubocop[way]
  const found = offenses(way)
  return (
    <Lab
      title="領収書のコードを RuboCop で調べる"
      icon={ScanSearch}
      badge="実行記録"
      options={
        <Choice
          label="操作"
          value={way}
          onChange={select}
          options={(Object.keys(lints) as Lint[]).map((value) => ({ value, label: lints[value].label }))}
        />
      }
      result={describeLint(way)}
      tone={spec.failed.length ? 'bad' : undefined}
    >
      <div className="journey rb-record">
        <div>
          {patch ? (
            <PatchView patch={patch} paths={{}} />
          ) : way === 'todo' ? (
            <CodeBlock
              title=".rubocop_todo.yml（コメントを省略）"
              lang="yml"
              code={records.rubocop.todo['.rubocop_todo.yml'].replace(/^#.*\n/gm, '').trim().replace(/\n{2,}/g, '\n\n')}
            />
          ) : (
            <CodeBlock title="app/models/receipt.rb" lang="rb" code={receipt.trimEnd()} />
          )}
        </div>
        <div className="journey-result rb-fit">
          <h3>RuboCop の結果</h3>
          <pre className="rb-log">{`$ ${lints[way].command}\n${output.trimEnd().split('\n').at(-1)}`}</pre>
          {found.length > 0 && (
            <div className="scroll">
              <table aria-label="RuboCop の指摘">
                <thead>
                  <tr>
                    <th>行</th>
                    <th>種類</th>
                    <th>ルール</th>
                    <th>状態</th>
                  </tr>
                </thead>
                <tbody>
                  {found.map((o, i) => (
                    <tr key={i}>
                      <td>{o.line}</td>
                      <td>{o.level}</td>
                      <td>{copName(o.cop)}</td>
                      <td>{states[o.state]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {spec.failed.map(([name, error, text]) => (
            <div key={name}>
              <h3>失敗したテスト</h3>
              <pre className="rb-log">{`${name}\n${error}: ${text}`}</pre>
            </div>
          ))}
        </div>
      </div>
    </Lab>
  )
}

const rubyFiles: Record<Typing, [string, string]> = {
  prototype: ['lib/fees.rb', plainFees],
  typed: ['lib/fees.rb', plainFees],
  handled: ['lib/fees.rb', handledFees],
  form: ['lib/fee_form.rb', form],
  converted: ['lib/fee_form.rb', convertedForm],
}
/** FeeTable クラスのメソッドだけを取り出す。search がなければ全体を返す。 */
function methods(code: string) {
  const at = code.indexOf('  def search')
  return at < 0 ? code.trimEnd() : code.slice(at).replace(/\nend\s*$/, '').replace(/^ {2}/gm, '')
}

/** 型の書き方ごとの、Steepの出力と、同じコードを動かした結果 */
export function TypingLab({ way, select }: { way: Typing; select: (way: Typing) => void }) {
  const { output, sig, call } = records.steep[way]
  const [file, code] = rubyFiles[way]
  const part = '（FeeTable のメソッド）'
  return (
    <Lab
      title="受講料の計算を Steep で調べる"
      icon={FileCheck2}
      badge="実行記録"
      options={
        <Choice
          label="コードと型"
          value={way}
          onChange={select}
          options={(Object.keys(typings) as Typing[]).map((value) => ({ value, label: typings[value] }))}
        />
      }
      result={describeTyping(way)}
    >
      <div className="journey rb-record">
        <div className="rb-wrap">
          <CodeBlock title={file + (code.includes('class FeeTable') ? part : '')} lang="rb" code={methods(code)} />
          <CodeBlock title={'sig/fees.rbs' + part} lang="rbs" code={methods(sig).replace(/\n\n/g, '\n')} />
        </div>
        <div className="journey-result">
          <h3>Steep の結果</h3>
          <pre className="rb-log">{`$ bundle exec steep check\n${output}`}</pre>
          <h3>動かした結果</h3>
          <pre className="rb-log">{`${call}\n${resultText(way)}`}</pre>
        </div>
      </div>
    </Lab>
  )
}
