import { Check, CircleAlert, Columns3, SquareTerminal } from 'lucide-react'
import { Console, Lab } from '../../components/Lab'
import { Choice } from '../../components/controls'
import { Workshop } from '../../components/Workshop'
import {
  appCodes,
  consoleResults,
  examples,
  repaired,
  repairs,
  specCommands,
  specRun,
  type AppCode,
  type Repair,
  type SpecCommand,
} from '../../labs/start'
import './start.css'

export interface SpecView {
  code: AppCode
  command: SpecCommand
}

export function SpecRunLab({ view, select }: { view: SpecView; select: (v: SpecView) => void }) {
  const run = specRun(view.code, view.command)
  return (
    <Workshop
      label="同じspecファイルを3通りのコマンドで実行する"
      record
      left={
        <div className="spec-run">
          <Choice
            label="アプリのコード"
            options={appCodes}
            value={view.code}
            onChange={(code) => select({ ...view, code })}
          />
          <Choice
            label="実行するテスト"
            options={specCommands}
            value={view.command}
            onChange={(command) => select({ ...view, command })}
          />
          <ol className="assertions" aria-label="テストの結果">
            {examples.map(({ title, line }, i) => {
              const result = run.results[i]
              return (
                <li key={line} className={{ pass: 'good', fail: 'bad', skip: 'skipped' }[result]}>
                  {result === 'pass' ? <Check size={18} /> : result === 'fail' ? <CircleAlert size={18} /> : <span>—</span>}
                  {line}行目　{title}
                  <small>{{ pass: '成功', fail: '失敗', skip: '未実行' }[result]}</small>
                </li>
              )
            })}
          </ol>
        </div>
      }
      right={
        <div aria-live="polite">
          <h3>
            <SquareTerminal size={17} />
            ターミナルの出力
          </h3>
          <pre className="log">{'$ ' + run.command + '\n' + run.output.trim()}</pre>
        </div>
      }
    />
  )
}

const repairNote: Record<Repair, [text: string, tone: 'good' | 'bad']> = {
  edit: ['適用済みの2台では何も実行されず、間違えた capasity のまま残りました。', 'bad'],
  rollback: ['自分のPCは直りましたが、適用済みだった同僚のPCには capasity が残りました。', 'bad'],
  add: ['3台とも、同じコマンドを実行するだけで capacity になりました。', 'good'],
}

export function RepairLab({ way, select }: { way: Repair; select: (v: Repair) => void }) {
  const [text, tone] = repairNote[way]
  return (
    <Lab
      title="打ち間違えたカラム名を直す"
      icon={Columns3}
      badge="実行記録"
      options={<Choice label="直し方" options={repairs} value={way} onChange={select} />}
      result={text}
      tone={tone}
    >
      <div className="scroll">
        <table className="repairs" aria-label="直した後のeventsテーブル">
          <thead>
            <tr>
              <th>データベース</th>
              <th>実行したコマンドと変更の内容</th>
              <th>定員のカラム名</th>
            </tr>
          </thead>
          <tbody>
            {repaired(way).map((p) => (
              <tr key={p.value}>
                <th scope="row">
                  {p.label}
                  <small>{p.before}</small>
                </th>
                <td>
                  {p.logs.map(({ command, changes }) => (
                    <pre key={command}>{'$ ' + [command, ...(changes.length ? changes : ['（出力なし）'])].join('\n')}</pre>
                  ))}
                </td>
                <td className={p.column === 'capacity' ? 'good' : 'bad'}>
                  <code>{p.column}</code>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Lab>
  )
}

const notes: Record<string, string> = {
  'Event.count': '=> の後が、入力した式の戻り値です。eventsテーブルには2件のイベントがあります。',
  'Event.find(8)': '主キーが8の行を取得し、Eventクラスのオブジェクトを返しました。',
  'Event.find(8).title': '取得したイベントから、名前だけを取り出しました。',
  'Event.find(99)': 'IDが99の行はないので、例外が発生しました。値は返らないので、=> の行もありません。',
  'Event.find_by(title: "星空写真教室")': '主キー以外のカラムで検索し、条件に合う1件を返しました。',
  'Event.find_by(title: "音楽会")': '条件に合う行がなくても例外は発生せず、nil が返りました。',
  'Event.find_by(title: "音楽会").title': '検索が返した nil に対して title を呼び出したので、エラーになりました。',
  'Event.where(title: "星空写真教室")':
    '条件に合うイベントを、1件でも [ ] で囲んだ集まりとして返します。コンソールに表示するのは10件までなので、SQLに LIMIT 11 が付いています。',
  'Event.where(title: "音楽会")': '条件に合う行がなければ、空の集まりが返ります。nil とは違います。',
  'Event.where(title: "星空写真教室").title': 'title は1件のイベントに対して呼び出すメソッドです。集まりに対しては呼び出せません。',
  'Event.where(title: "星空写真教室").first.title': 'first で最初の1件を取り出してから、名前を参照しました。',
}
export const consoleCommands = Object.entries(consoleResults).map(([cmd, output]) => ({ cmd, output, note: notes[cmd] }))

export function ConsoleLab() {
  return (
    <Lab title="Railsコンソールで検索を試す" icon={SquareTerminal} badge="実行記録">
      <Console prompt="night-sky(dev)>" commands={consoleCommands} label="Railsコンソール" noun="式" />
    </Lab>
  )
}
