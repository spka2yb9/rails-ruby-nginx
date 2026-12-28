import { Panel } from '../components/Lab'
import { useState } from 'react'
import { ArrowRight, Undo2, Users, ListOrdered, Armchair, LockKeyhole } from 'lucide-react'
import { Hint, Reading, Replay } from '../components/Lesson'
import { Choice } from '../components/controls'
import { Decision } from '../components/Workshop'
import { CodeBlock } from '../components/code'
import { action, advance, actors, startRace, suggested, type Actor } from '../labs/race'

const labels = {
  ready: 'まだ空席を確認していません',
  checked: '確認した時点では残り1席',
  saved: '予約が確定しました',
  waiting: 'ロックの解放を待っています',
  full: '満席で予約できません',
}
export function LastSeat({ tab }: { tab: number }) {
  const [lock, setLock] = useState(false)
  const [history, setHistory] = useState([startRace()])
  const state = history.at(-1)!
  const next = suggested(state)
  function step(actor: Actor) {
    setHistory([...history, advance(state, actor, lock)])
  }
  const count = state.saved.length + 1
  return (
    <>
      <Panel shared>
        <section className="surface">
          <div className="bar panel-head">
            <h2 className="panel-title">
              <Users />
              夜の天体観測会
            </h2>
            <span className="badge">シミュレーション</span>
          </div>
          <div className="duo">
            <div>
              <Choice
                label="空席を確認する方法（切り替えると最初に戻ります）"
                value={lock ? 'on' : 'off'}
                options={[
                  { value: 'off', label: 'ロックなし' },
                  { value: 'on', label: '行ロックあり' },
                ]}
                onChange={(value) => {
                  setLock(value === 'on')
                  setHistory([startRace()])
                }}
              />
              <div className="players">
                {actors.map((actor, i) => (
                  <div key={actor}>
                    <h3>
                      <span>{i ? 'B' : 'A'}</span>
                      {actor}さん {state.owner === actor && <LockKeyhole size={17} aria-label="ロック中" />}
                    </h3>
                    <p>
                      {state.states[actor] === 'waiting' && !state.owner
                        ? 'ロックが解放されました'
                        : labels[state.states[actor]]}
                    </p>
                    <button
                      disabled={!action(state, actor)}
                      onClick={() => step(actor)}
                      aria-label={actor + 'さん ' + (action(state, actor) ?? '停止中')}
                    >
                      {action(state, actor) ?? (state.states[actor] === 'waiting' ? '待機中' : '終了')}
                    </button>
                  </div>
                ))}
              </div>
              <div className="row">
                <button onClick={() => setHistory(history.slice(0, -1))} disabled={history.length === 1}>
                  <Undo2 size={16} />
                  1つ前に戻る
                </button>
                <button className="primary" onClick={() => (next ? step(next) : setHistory([startRace()]))}>
                  {next ? '次へ　' + next + 'さん' : 'もう一度試す'}
                  <ArrowRight size={16} />
                </button>
              </div>
              <p className="small">
                「次へ」を押すと、処理が1つずつ進みます。順番を変えるときは、それぞれの名前の下にあるボタンを押してください。
              </p>
            </div>
            <div aria-live="polite">
              <div className="bar">
                <h3>
                  <Armchair size={18} />
                  予約 {count}件 / 定員 2人
                </h3>
                <span className={count > 2 ? 'bad' : 'good'}>
                  {count > 2 ? '1人超過' : count === 2 ? '満席' : '残り1席'}
                </span>
              </div>
              <div className="seats">
                {['青木', ...state.saved, ...(count === 1 ? ['空席'] : [])].map((name, i) => (
                  <span key={name} className={i === 2 ? 'over' : name === '空席' ? 'vacant' : ''}>
                    <Armchair />
                    {name === '空席' ? name : name + 'さん'}
                  </span>
                ))}
              </div>
              <h3>
                <ListOrdered size={18} />
                処理の順番
              </h3>
              {state.log.length ? (
                <ol className="history">
                  {state.log.map((entry, i) => (
                    <li key={i}>{entry}</li>
                  ))}
                </ol>
              ) : (
                <p>2人とも、まだ空席を確認していません。</p>
              )}
              {!next && (
                <Hint>
                  {count > 2
                    ? '2人とも、予約が1件だったときの確認結果をもとに保存しました。「行ロックあり」に切り替え、同じ順番で進めてみましょう。'
                    : 'コミットされた2件の予約を数えたので、もう1人は満席と判定されました。'}
                </Hint>
              )}
            </div>
          </div>
        </section>
      </Panel>
      <Reading id="40" tab={tab}>
        <>
          <h2>空席を確認したのに、なぜ定員を超えたのか</h2>
          <p>
            第38章ではユニーク制約を使い、同じ会員が同じイベントを二重に予約できないようにしました。この章で扱うのは、伊藤さんと森さんの別々の申し込みです。会員IDが違うのでユニーク制約では防げず、最後の1席に2人とも予約できてしまうおそれがあります。
          </p>
          <h3>空席を確認するタイミングを変える</h3>
          <p>
            この例では、順番を追いやすいように定員を2人に減らし、青木さんが予約済みの状態から始めます。Railsは2本のコネクションを使い、2人の申し込みを別々に処理します。伊藤さんの処理が空席を確認し、続けて森さんの処理も確認すると、どちらの結果も残り1席です。その後に1人ずつ保存しても、先に出した「残り1席」という判定は変わりません。
          </p>
          <p>
            まず「ロックなし」のまま「次へ」を4回押し、予約が3件になることを確認してください。「1つ前に戻る」を3回押すと、森さんが空席を確認する直前に戻ります。今度は伊藤さんの「予約を保存する」を先に押してから、森さんの「空席を確認する」を押してください。森さんの処理が数える予約の件数は、どう変わるでしょうか。
          </p>
          <Hint>
            「行ロックあり」に切り替えると、先に確認した人の処理が終わるまで、もう1人の処理は同じイベントの行をロックしようとしたところで待ちます。
          </Hint>
        </>
        <>
          <h2>同じイベントの申し込みだけを1件ずつ処理する</h2>
          <p>
            空席の確認から予約の保存までを、1つのトランザクションにまとめます。ただし、第39章のように失敗したときの変更をロールバックできても、2人の処理が重なることは防げません。そこで、トランザクションの最初で必ず同じイベントの行をロックします。
          </p>
          <CodeBlock
            title="申し込みを受け付ける処理"
            lang="rb"
            code={`Event.transaction do
  event = Event.lock.find(7)
  if event.reservations.count < event.capacity
    event.reservations.create!(name: name)
  else
    :full
  end
end`}
          />
          <p>
            <code>Event.lock.find(7)</code> が発行する <code>SELECT</code> には <code>FOR UPDATE</code>{' '}
            が付き、読み取った行をロックします。このロックはトランザクションをコミットするかロールバックすると解放されます。森さんの処理が同じ行のロックを取得できるのは、伊藤さんの処理が終わった後です。そこで初めて、森さんの処理が予約を数えます。満席なら、予約を追加せずに <code>:full</code> を返します。
          </p>
          <Hint>
            この章の <code>reservations</code> テーブルには <code>status</code>{' '}
            カラムがありません。第37章のようにキャンセルした予約を残すテーブルでは、<code>confirmed</code>{' '}
            の行だけを数えます。
          </Hint>
          <h3>ロックを取得する前に数えてはいけない理由</h3>
          <p>
            同時に進むほかのトランザクションの変更を、どこまで読み取るかを決める設定を分離レベルと呼びます。この章の実行記録ではMySQLのデフォルトの設定である{' '}
            <code>REPEATABLE READ</code>{' '}
            を使いました。この設定では、1つのトランザクションの中で実行する通常の <code>SELECT</code>{' '}
            は、どれも最初の通常の <code>SELECT</code>{' '}
            を実行した時点のデータを読み取ります。通常の <code>SELECT</code> とは、<code>FOR UPDATE</code>{' '}
            などを付けない <code>SELECT</code> のことです。
          </p>
          <p>
            そのため、ロックを取得する前に通常の <code>SELECT</code>{' '}
            を実行していると、ロックを取得してから数え直しても、古い件数が返ることがあります。詳しい仕組みは次の章で調べます。
          </p>
          <Hint>
            この方法を使うなら、どの経路の申し込みでも、予約を数える前に同じイベントの行をロックします。主催者用の管理画面だけがロックを取得せずに予約を追加できると、定員を超えるおそれがあります。
          </Hint>
          <Decision
            label="定員を守る処理"
            hint="スポーツジムのレッスンで、定員20人のところに21人が予約できてしまいました。最後の1席に2人が同時に申し込んでいます。どう直しますか。"
            options={[
              [
                '予約のテーブル全体をロックし、空席を数えて保存する',
                '定員は守れますが、別のレッスンに申し込んだ人まで待たせます。ロックする範囲は結果に影響する申し込みだけに絞ります。',
                false,
              ],
              [
                '空席の確認と予約の保存を、1つのトランザクションにまとめる',
                'まとめても、2人の処理は同時に進みます。2人とも残り1席と判定し、2件の予約が保存されることは変わりません。',
                false,
              ],
              [
                'トランザクションの最初でレッスンの行をロックし、空席を数えて保存する',
                '同じレッスンの申し込みは1件ずつ処理されるので、2人目は1人目の予約が保存された後に数えます。別のレッスンの申し込みは待たせません。',
                true,
              ],
            ]}
          />
        </>
        {tab === 2 && (
          <>
            <Replay race />
            <p>
              処理の重なりに対処する方法は、イベントの行のロックだけではありません。次の章では、本人と主催者が同じ予約を同時にキャンセルした例から始めて、場面に合う方法を選びます。
            </p>
          </>
        )}
      </Reading>
    </>
  )
}
