import { Database, ListChecks, Repeat, Send } from 'lucide-react'
import { CodeBlock } from '../../components/code'
import { Rows } from '../../components/Workshop'
import { Check, Choice } from '../../components/controls'
import { Lab } from '../../components/Lab'
import {
  breaks,
  bugs,
  cleanups,
  clocks,
  dataRows,
  describeBug,
  describeData,
  describeDouble,
  describeRun,
  doubles,
  makeCode,
  makes,
  pickDouble,
  pickLayers,
  runBoard,
  scopes,
  terminal,
  type Break,
  type Bug,
  type Cleanup,
  type Condition,
  type Double,
  type Make,
} from '../../labs/windows/flaky'
import { PatchView, SpecBoard } from './parts'

const patches: Record<string, string> = import.meta.glob('../../../examples/flaky/changes/*.diff', {
  query: '?raw',
  import: 'default',
  eager: true,
})
const patchOf = (name: string) => Object.entries(patches).find(([p]) => p.endsWith(`/${name}.diff`))?.[1]
const paths: Record<string, string> = {
  'mailboxes.rb': 'app/models/smtp_mailbox.rb',
  'booking_intake.rb': 'app/models/booking_intake.rb',
  'booking_notice.rb': 'app/models/booking_notice.rb',
  'base_controller.rb': 'app/controllers/api/v1/base_controller.rb',
  'host_reservations_controller.rb': 'app/controllers/host/reservations_controller.rb',
}

export interface DataView {
  make: Make
  cleanup: Cleanup
}
export function DataLab({ view, select }: { view: DataView; select: (v: DataView) => void }) {
  const { good, text } = describeData(view.make, view.cleanup)
  return (
    <Lab
      title="テストデータを作成し、残った行を数える"
      icon={Database}
      badge="実行記録"
      options={
        <>
          <Choice label="予約の作り方" options={makes} value={view.make} onChange={(make) => select({ ...view, make })} />
          <Choice
            label="テストが終わった後の行"
            options={cleanups}
            value={view.cleanup}
            onChange={(cleanup) => select({ ...view, cleanup })}
          />
        </>
      }
      tone={good ? 'good' : 'bad'}
      result={text}
    >
      <CodeBlock title="テストの準備" lang="rb" code={makeCode[view.make]} />
      <Rows
        label="テーブルごとのINSERTの回数と行数"
        columns={['テーブル', 'INSERT', 'テストの中から見える行', '別のコネクションから見える行', 'テストの後に残る行']}
        rows={dataRows(view.make, view.cleanup)}
      />
    </Lab>
  )
}

export interface DoubleView {
  kind: Double
  change: Break
}
export function DoubleLab({ view, select }: { view: DoubleView; select: (v: DoubleView) => void }) {
  const { passed, message, real } = pickDouble(view.kind, view.change)
  const { good, text } = describeDouble(view.kind, view.change)
  const patch = patchOf(view.change)
  return (
    <Lab
      title="SmtpMailboxを変更し、テストと実際の送信を比べる"
      icon={Send}
      badge="実行記録"
      options={
        <>
          <Choice label="テストの送信先" options={doubles} value={view.kind} onChange={(kind) => select({ ...view, kind })} />
          <Choice label="SmtpMailboxの変更" options={breaks} value={view.change} onChange={(change) => select({ ...view, change })} />
        </>
      }
      tone={good ? 'good' : 'bad'}
      result={text}
    >
      <SpecBoard
        label="テストの結果"
        groups={[{ title: 'テスト', examples: [{ name: '申し込んだ人に通知する', group: '', passed, message }] }]}
      />
      {message && <pre className="file-text">{message.split('\nDiff:')[0]}</pre>}
      <h3>本物のSmtpMailboxで送信した結果</h3>
      <pre className="file-text">{real.error ?? real.letters.join('\n')}</pre>
      {patch && <PatchView patch={patch} paths={paths} />}
    </Lab>
  )
}

export function RunLab({ view, select }: { view: Condition; select: (v: Condition) => void }) {
  const examples = runBoard(view)
  return (
    <Lab
      title="同じ4件のテストを、条件を変えて実行する"
      icon={Repeat}
      badge="実行記録"
      options={
        <>
          <Choice label="実行する範囲" options={scopes} value={view.scope} onChange={(scope) => select({ ...view, scope })} />
          <Choice label="実行した時刻" options={clocks} value={view.clock} onChange={(clock) => select({ ...view, clock })} />
          <Check label="同じデータベースで、別のテストも同時に実行する" checked={view.other} onChange={(other) => select({ ...view, other })} />
        </>
      }
      tone={examples.every((e) => e.passed) ? 'good' : 'bad'}
      result={describeRun(view)}
    >
      <SpecBoard label="4件のテストの結果" groups={[{ title: '対象の4件', examples }]} />
      <h3>ターミナルの出力</h3>
      <pre className="dark run-output" tabIndex={0}>
        {terminal(view)}
      </pre>
    </Lab>
  )
}

export interface BugView {
  bug: Bug
  added: boolean
}
export function BugLab({ view, select }: { view: BugView; select: (v: BugView) => void }) {
  const { good, text } = describeBug(view.bug, view.added)
  const patch = patchOf(view.bug)
  return (
    <Lab
      title="コードに不具合を入れ、テストが失敗するかを調べる"
      icon={ListChecks}
      badge="実行記録"
      options={
        <>
          <Choice label="入れる不具合" options={bugs} value={view.bug} onChange={(bug) => select({ ...view, bug })} />
          <Check label="履歴のテストを追加する" checked={view.added} onChange={(added) => select({ ...view, added })} />
        </>
      }
      tone={good ? 'good' : 'bad'}
      result={text}
    >
      {patch && <PatchView patch={patch} paths={paths} />}
      <SpecBoard label="レイヤーごとのテストの結果" groups={pickLayers(view.bug, view.added)} />
    </Lab>
  )
}
