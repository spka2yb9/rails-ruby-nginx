import { useState } from 'react'
import { Check, Clock3, CalendarDays, ArrowRight, Minus, Plus, History, UserRound, Users } from 'lucide-react'
import { Hint, Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion } from '../../components/code'
import { Choice } from '../../components/controls'
import { Decision, Rows, Workshop, Execute } from '../../components/Workshop'
import { useRunner } from '../../labs/useRunner'
import { Panel } from '../../components/Lab'
import type { ChapterProps } from '../../desk'
import { capacity, editReservation, initialLedger, mine, participants, type Edit } from '../../labs/membership'
import data from '../../../examples/member_records.json'
import zones from '../../../examples/clock_zones/records.json'
import service from '../../../examples/member_service.rb?raw'
import statusColumn from '../../../examples/member_tables/db/migrate/20270411000000_add_status_to_reservations.rb?raw'
import historyTable from '../../../examples/member_tables/db/migrate/20270411010000_create_booking_changes.rb?raw'
import spec from '../../../examples/member_spec.rb?raw'

const positions = ['1秒前', 'ちょうど', '1秒後']
function Comparison({ active }: { active: boolean }) {
  const [code, edit] = useState('now <= closes_at')
  const runner = useRunner(active)
  const result = runner.result
  const answers = result?.decisions
  const change = (value: string) => {
    edit(value)
    runner.finish()
  }
  const mismatches = data.clock.filter((r, i) => r.open !== answers?.[i])
  return (
    <>
      <h2>&lt; と &lt;= で判定が変わる時刻</h2>
      <p>
        <code>now</code> はサーバーが判定するときの現在時刻、<code>closes_at</code>{' '}
        は変更の締め切りです。Rubyで2つの時刻を比較すると、条件を満たせば <code>true</code>、満たさなければ{' '}
        <code>false</code> が返ります。
      </p>
      <p>
        <code>&lt;</code> は「より前」を表します。<code>&lt;=</code>{' '}
        と書くと、2つの時刻が同じときも条件を満たします。締め切りの18時のように、その前後で判定が切り替わる値を境界値と呼びます。まず下の式をそのまま実行し、次に等号を外した式を実行して、境界値の前後の結果を比べましょう。
      </p>
      <div className="compare-clock">
        <label className="field">
          締め切りを判定するRubyの式
          <input
            value={code}
            disabled={runner.busy}
            maxLength={48}
            className="inline-code"
            onChange={(e) => change(e.target.value)}
            spellCheck={false}
          />
        </label>
        <div className="row">
          {['now < closes_at', 'now <= closes_at'].map((expr) => (
            <button key={expr} disabled={runner.busy} onClick={() => change(expr)}>
              <code>{expr}</code>
            </button>
          ))}
        </div>
        <Execute
          runner={runner}
          label="Rubyを実行"
          execute={() => runner.run({ lang: 'Ruby', deadline: true, code })}
        />
        <div role="status">
          <Rows
            label="Rubyの実行結果とRailsの実行記録の比較"
            columns={['日本時間', 'Rubyの結果', 'Railsの実行記録']}
            rows={data.clock.map((r, i) => [
              r.local,
              answers ? String(answers[i]) : '未実行',
              r.open ? '変更可' : '締め切り',
            ])}
          />
          {answers ? (
            <p className={mismatches.length ? 'bad' : 'good'}>
              {mismatches.length
                ? mismatches.map((r) => r.local).join('、') + ' の判定が、主催者と合意した仕様と異なります。'
                : '3時点とも、合意した仕様どおりの判定です。'}
            </p>
          ) : (
            <p className={result?.error ? 'bad' : ''}>{result?.error ?? result?.text}</p>
          )}
        </div>
      </div>
      <Hint>
        この実習ではブラウザで動くRubyを使い、2つの時刻を比較しています。実習の時計と、表の右端の列はRailsでの実行記録なので、式を変えても変わりません。
      </Hint>
      <h3>仕様の言葉から等号を決める</h3>
      <p>
        等号を付けるかどうかは、式を書く前に仕様から決めます。仕様でよく使う言葉ごとに、18時ちょうどに届いた変更をどう扱うかを表にしました。
      </p>
      <Rows
        label="仕様の言葉と、受け付ける条件"
        columns={['仕様の言葉', '18時ちょうどの変更', '受け付ける条件']}
        rows={[
          ['18時より前なら変更できる', '受け付けない', 'now < closes_at'],
          ['18時以降は変更できない', '受け付けない', 'now < closes_at'],
          ['18時以前なら変更できる', '受け付ける', 'now <= closes_at'],
          ['18時まで変更できる', '決まっていない', '主催者に確認してから決める'],
        ]}
      />
      <p>
        「まで」に18時ちょうどを含めるかどうかは、人によって受け取り方が違います。主催者に「等号を付けますか」と質問しても答えられません。「18時ちょうどに届いた変更は、印刷する名簿に載せますか」のように、その時刻の業務がどうなるかを尋ねます。
      </p>
      <h3>条件を1つのメソッドにまとめる</h3>
      <p>
        名前の変更、キャンセル、新しい申し込みでは、どれも締め切りを判定します。それぞれの場所に式を書くと、1か所だけ等号が違っていても、18時ちょうどのリクエストが届くまで気づけません。サンプルアプリではイベントのモデルに{' '}
        <code>open_for_changes?</code>{' '}
        というメソッドを作り、3つの操作のどれもがこれを呼び出しています。コードは次の節で読みます。
      </p>
      <p>
        変更できるイベントの一覧のように、SQLで絞り込むときはRubyのメソッドを呼び出せません。
        <code>where("closes_at &gt; ?", Time.current)</code> は、<code>now &lt; closes_at</code>{' '}
        の左右を入れ替えた同じ条件です。一覧に「変更できる」と表示したイベントで、変更すると締め切り後のエラーになることを防ぐため、18時ちょうどのテストをメソッドとSQLの両方に書きます。
      </p>
    </>
  )
}
const { pc, server } = zones
const morning = '19T08:00'
/** 日本時間の8月19日8時に、2通りのタイムゾーンで実行した値。 */
const clockRows = (
  [
    ['Time.now', 'now'],
    ['Time.current', 'current'],
    ['Date.today', 'today'],
    ['Date.current', 'today_in_app'],
  ] as const
).map(([code, key]) => [code, pc.moments[morning][key], server.moments[morning][key]])
export function Deadline({ tab }: ChapterProps) {
  const [index, point] = useState(1)
  const at = data.clock[index]
  return (
    <>
      <Panel shared>
        <Workshop
          label="締め切り前後の判定を比べる"
          record
          left={
            <>
              <h3>
                <CalendarDays size={18} />
                2027年8月20日 18時締め切り
              </h3>
              <div className="clock-face">
                <small>サーバーが判定する時刻 · 日本時間</small>
                <div className="clock-controls">
                  <button aria-label="1秒戻す" disabled={index === 0} onClick={() => point(index - 1)}>
                    <Minus size={18} />
                  </button>
                  <time>{at.local}</time>
                  <button aria-label="1秒進める" disabled={index === 2} onClick={() => point(index + 1)}>
                    <Plus size={18} />
                  </button>
                </div>
                <span>協定世界時（UTC）　{at.utc}</span>
              </div>
              <div className="moments">
                {positions.map((label, i) => (
                  <button key={label} aria-pressed={index === i} onClick={() => point(i)}>
                    {label}
                  </button>
                ))}
              </div>
            </>
          }
          right={
            <div className="clock-observation" aria-live="polite">
              <h3>
                <Clock3 size={18} />
                予約番号1の名前を変更
              </h3>
              <small>主催者と決めた条件</small>
              <p>日本時間の18時より前なら受け付ける。</p>
              <pre className="dark">{at.local + ' < 18:00:00   →   ' + at.open}</pre>
              <div className={'clock-status ' + (at.open ? 'good' : 'closed')}>
                {at.open ? <Check size={19} /> : <Clock3 size={19} />}
                {at.open ? '変更を受け付けました' : '変更を受け付けませんでした'}
              </div>
              <div className="outcome">
                HTTP {at.status}　追加された変更履歴　{at.writes}件
              </div>
              <p className="small">
                {index === 0
                  ? '締め切りの1秒前なので、条件を満たします。'
                  : index === 1
                    ? '18時ちょうどは「18時より前」に含まれません。'
                    : '18時ちょうどのときと同じく、予約の名前は変わりません。'}
              </p>
            </div>
          }
        />
      </Panel>
      <Reading id="15" tab={tab}>
        <>
          <h2>「前日の18時まで」を具体的な仕様にする</h2>
          <p>
            主催者は8月21日の天体観測会の名簿を、前日の18時から印刷します。青木さんが17時59分にフォームを開き、18時に名前を変更したら、変更前と変更後のどちらの名前を印刷するのでしょうか。主催者と相談し、次の仕様に決めました。
          </p>
          <blockquote>
            名簿の印刷は8月20日の18時に始めます。日本時間の18時より前にサーバーが受け付けた変更は、名簿に反映します。18時ちょうどの変更は受け付けず、元の名前で印刷します。
          </blockquote>
          <p>
            判定には、保存する直前にサーバーが取得した現在時刻を使います。ユーザーがフォームを開いた時刻や、端末の時計が示す時刻は使いません。18時より前にボタンを押しても、サーバーが判定するときに18時になっていれば変更できません。
          </p>
          <h3>日本時間とUTC</h3>
          <p>
            第12章で、イベントの開始と終了を日時型のカラムに保存しました。名前の変更の締め切りも、日時型のカラム{' '}
            <code>closes_at</code> を追加して保存します。開催日は2027年8月21日、締め切りはその前日です。
          </p>
          <p>
            UTC（協定世界時）は世界共通の基準になる時刻です。時刻がUTCから何時間ずれるかを地域ごとに定めた規則をタイムゾーンと呼びます。日本標準時（JST）はUTCより9時間進んでいるため、18時の締め切りをUTCで表すと同じ日の9時です。
          </p>
          <CodeBlock
            lang="rb"
            title="サンプルアプリでは config.time_zone に Tokyo を指定"
            code={'closes_at = Time.zone.local(2027, 8, 20, 18)\ncloses_at.utc  # 2027-08-20 09:00:00 UTC'}
          />
          <p>
            このアプリではデータベースにUTCの時刻を保存します。主催者の画面には日本時間に変換して表示し、時刻の横に「日本時間」と書きます。
          </p>
          <h3>表示言語とタイムゾーンの違い</h3>
          <p>
            日付を日本語で「8月20日」と表示するか、英語で「August 20」と表示するかは、第12章で設定した{' '}
            <code>default_locale</code>{' '}
            などの言語の設定で決まります。表示言語を変えても、どの地域の18時を締め切りとするかは変わりません。
          </p>
          <h3>締め切りを保存する方法と計算する方法</h3>
          <p>
            締め切りがいつも開催日の前日18時なら、保存せずに <code>starts_at</code>{' '}
            から計算する方法もあります。開催日を変えると締め切りも自動で変わるので、2つの日時が食い違うことはありません。
          </p>
          <p>
            今回はイベントごとに締め切りを変えられるように、カラムへ保存します。後でルールを「前日の17時」に変えても、すでに案内した18時の締め切りは変わりません。その代わり、開催日だけを直すと古い締め切りが残ります。編集画面には開催日と締め切りを並べ、締め切りが開始より後になる値は、第12章で使った{' '}
            <code>comparison</code> のバリデーションで保存できないようにします。
          </p>
        </>
        <Comparison active={tab === 1} />
        <>
          <h2>毎日同じ結果になるテストを書く</h2>
          <p>
            現在時刻をそのまま使うと、テストを実行する日によって結果が変わります。そこでRailsの{' '}
            <code>travel_to</code> を使い、ブロックの中だけ現在時刻を指定した時刻に固定します。まず、テストする{' '}
            <code>open_for_changes?</code> を読みます。
          </p>
          <CodeBlock lang="rb" title="app/models/event.rb" code={extractRegion(service, 'deadline')} />
          <p>
            <code>now = Time.current</code>{' '}
            と書いた引数は省略できます。省略すると、メソッドを呼び出すたびに <code>Time.current</code>{' '}
            を実行した値が入ります。1回の処理の中で何度も判定するときは、最初に取得した時刻を引数で渡すと、処理の途中で18時になっても判定の結果がそろいます。
          </p>
          <CodeBlock
            lang="rb"
            title="spec/models/event_spec.rb"
            code={extractRegion(spec, 'exact')}
            caption="締め切りちょうどの時刻に、予約の変更を受け付けないことをテストします。"
          />
          <p>
            境界値の直前と直後の時刻だけをテストしても、等号の有無による違いは分かりません。そこで、締め切りちょうどを含む3つの時刻で、本人として実際に変更を送信しました。
          </p>
          <Rows
            label="時刻を固定して送信したリクエストの記録"
            columns={['日本時間', 'UTC', 'ステータスコード', '追加された履歴']}
            rows={data.clock.map((r) => [r.local, r.utc, String(r.status), r.writes + '件'])}
          />
          <p>
            このアプリは締め切り以降の変更に409を返します。409は、データの現在の状態と合わないためにリクエストを処理できないことを表すステータスコードです。テストでは拒否した後に、履歴の件数と予約の名前をデータベースから読み直し、最後に受け付けた名前が残っていることまで確認しています。
          </p>
          <h3>時刻と結果の組を並べてテストする</h3>
          <p>
            <code>open_for_changes?</code>{' '}
            のように引数で時刻を渡せるメソッドなら、時刻と結果の組を配列に並べ、組の数だけテストを作れます。
          </p>
          <CodeBlock lang="rb" title="spec/models/event_spec.rb" code={extractRegion(spec, 'table')} />
          <p>
            <code>each</code> は配列の要素を1つずつ取り出し、<code>time</code> に時刻、<code>open</code>{' '}
            に結果を入れます。実行すると3件のテストになり、名前から、どの時刻で失敗したかが分かります。1件のテストの中に3つの時刻を書くと、最初に失敗した時刻で終わり、残りの結果は分かりません。
          </p>
          <p>
            <code>it</code> の外側に書いたコードはテストを始める前に実行されます。そのため、配列の中では{' '}
            <code>let</code> で用意した <code>event</code> を使えません。同じことを表の形で書けるrspec-parameterizedというgemを使うアプリもあります。
          </p>
          <p>
            ここで確認したのは、1件ずつ順番に変更したときの結果です。17時59分59秒に受け付けた変更は、18時ちょうどにはまだ保存の途中かもしれません。その時点で名簿を印刷すると、変更前の名前が載ります。仕様を決めるときは、印刷を数分遅らせて、締め切りとの間に余裕を取れるかも主催者に確認します。
          </p>
          <h3>日付を取り出すときのタイムゾーン</h3>
          <p>
            Rubyには <code>Time.now</code> と <code>Date.today</code>{' '}
            もあり、どちらもOSのタイムゾーンを使います。Railsの <code>Time.current</code> と <code>Date.current</code>{' '}
            は、<code>config.time_zone</code>{' '}
            に指定したタイムゾーンを使います。日本時間の8月19日8時に、OSのタイムゾーンが日本時間のPCと、UTCのサーバーで実行した結果を比べます。
          </p>
          <Rows
            label="日本時間の8月19日8時に実行した結果"
            columns={['コード', '日本時間のPC', 'UTCのサーバー']}
            rows={clockRows}
          />
          <p>
            UTCのサーバーの <code>Time.now</code>{' '}
            は表示が違うだけで、同じ瞬間を表します。締め切りの時刻と比べるときは、どちらを使っても結果は変わりません。違いが出るのは日付です。UTCのサーバーの{' '}
            <code>Date.today</code>{' '}
            は、日本の朝9時になるまで前の日の日付を返しました。タイムゾーンが日本時間のPCでテストしても、この間違いは見つかりません。そこで、Railsのアプリではどのサーバーでも同じ値になる{' '}
            <code>Time.current</code> と <code>Date.current</code> を使います。
          </p>
          <p>
            <code>travel_to</code> で固定されるのは、Rubyが取得する現在時刻です。SQLに <code>NOW()</code>{' '}
            と書いて試すと、返ってきたのはMySQLの実際の現在時刻でした。SQLの条件に使う時刻も、
            <code>where("closes_at &gt; ?", Time.current)</code> のようにRubyから渡します。
          </p>
          <Decision
            label="キャンセル料がかからない期限"
            hint="旅館の予約サイトで、宿泊の3日前の日付まではキャンセル料がかからないと決まりました。サーバーのタイムゾーンはUTC、Railsのタイムゾーンは東京です。checkin_on は宿泊する日付、checkin_at はその日の15時を表します。無料でキャンセルできる条件をどう書きますか。"
            options={[
              [
                'Date.today <= checkin_on - 3',
                'UTCのサーバーでは、日本の8月19日8時にも18日の日付が返り、21日に泊まる予約がまだ無料と判定されました。タイムゾーンが日本時間のPCでは仕様どおりの結果になるので、公開するまで気づかないかもしれません。',
                false,
              ],
              [
                'Time.current <= checkin_at - 72.hours',
                '8月21日に泊まる予約では、チェックインの72時間前は18日の15時です。18日の20時にキャンセルすると、日付では3日前なのに有料と判定されました。期限を時間で数える仕様なら、この式が合います。',
                false,
              ],
              [
                'Date.current <= checkin_on - 3',
                '日付から3を引くと、3日前の日付になります。日付で決めた仕様を、日付のまま比べられます。8月21日に泊まる予約なら、日本時間の18日が終わるまで無料です。旅館の担当者には「18日の23時59分までは無料、19日の0時から有料」のように、日時に直して確認します。',
                true,
              ],
            ]}
          />
        </>
      </Reading>
    </>
  )
}

const labels: Record<string, string> = { renamed: '名前を変更', cancelled: 'キャンセル', booked: '新しく予約' }
export function Changes({ tab, desk }: ChapterProps) {
  const [ledger, set] = useState(() => initialLedger(desk.names[0]))
  const ticket = mine(ledger)
  const active = participants(ledger)
  const [name, write] = useState(ticket.name)
  const [time, change] = useState<'before' | 'closed'>('before')
  const [notice, notify] = useState({
    error: false,
    message: '名前を変更しても予約番号が変わらないことを確認しましょう。',
  })
  const cancelled = ticket.status === 'cancelled'
  function act(input: Edit) {
    const { ledger: next, error, message } = editReservation(ledger, input, time === 'closed')
    set(next)
    notify({ error, message })
    if (!error) write(mine(next).name)
  }
  return (
    <>
      <Panel shared>
        <Workshop
          label="1人の予約と空席の変化を追う"
          left={
            <>
              <Choice
                label="操作する時刻"
                value={time}
                options={[
                  { value: 'before', label: '17:59:59' },
                  { value: 'closed', label: '18:00:00' },
                ]}
                onChange={(value) => {
                  change(value)
                  notify({
                    error: false,
                    message:
                      value === 'before'
                        ? '締め切りの1秒前です。'
                        : '締め切りちょうどです。変更を試してみましょう。',
                  })
                }}
              />
              <div className="ticket">
                <div className="bar">
                  <h3>
                    <UserRound size={18} />
                    本人の予約 #{ticket.id}
                  </h3>
                  <span className="tag">{cancelled ? 'キャンセル済み' : '予約中'}</span>
                </div>
                {cancelled ? (
                  <>
                    <p>{ticket.name} さんの予約はキャンセル済みです。予約のレコードは残っています。</p>
                    <div className="row">
                      <button className="primary" onClick={() => act({ action: 'rebook' })}>
                        もう一度申し込む
                        <ArrowRight size={15} />
                      </button>
                      {active.length < capacity && (
                        <button onClick={() => act({ action: 'other' })}>森さんが空席を予約</button>
                      )}
                    </div>
                  </>
                ) : (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault()
                      act({ action: 'rename', name })
                    }}
                  >
                    <label className="field">
                      名簿に載せる名前
                      <input maxLength={40} value={name} onChange={(e) => write(e.target.value)} />
                    </label>
                    <small>架空の名前を使ってください。</small>
                    <div className="row">
                      <button className="primary">名前を変更</button>
                      <button type="button" onClick={() => act({ action: 'cancel' })}>
                        予約をキャンセル
                      </button>
                    </div>
                  </form>
                )}
              </div>
              <p role="status" className={notice.error ? 'bad' : 'ticket-note'}>
                {notice.message}
              </p>
            </>
          }
          right={
            <div className="ledger" aria-live="polite">
              <div className="bar">
                <h3>
                  <Users size={18} />
                  当日の名簿
                </h3>
                <span className="tag">残り {capacity - active.length}席</span>
              </div>
              <ul className="member-list">
                {active.map((t) => (
                  <li key={t.id}>
                    <code>#{t.id}</code>
                    {t.name}
                  </li>
                ))}
              </ul>
              <h3>
                <History size={18} />
                変更履歴　{ledger.changes.length}件
              </h3>
              {!ledger.changes.length ? (
                <p>予約を操作すると、誰がどの予約をどう変更したかをここに記録します。</p>
              ) : (
                <ol className="audit-list">
                  {ledger.changes.map((item, i) => (
                    <li key={i}>
                      <code>#{item.id}</code>
                      <span>{labels[item.action]}</span>
                      <small>会員ID {item.account}</small>
                    </li>
                  ))}
                </ol>
              )}
              <small>
                この実習は本人と伊藤さんの予約が1件ずつある状態から始まります。前の章の名簿には影響しません。
              </small>
            </div>
          }
        />
      </Panel>
      <Reading id="16" tab={tab}>
        <>
          <h2>キャンセルした後に残すデータ</h2>
          <p>
            青木さんから「名前の漢字を直したい」と連絡が来ました。名前の訂正なら、予約番号1の名前だけを変更します。新しい予約を作成すると、同じ人が2席を使うことになります。
          </p>
          <p>
            では「都合が悪くなったのでキャンセルしたい」という連絡なら、どうすればよいでしょうか。まず、ほかの人が申し込めるように空席を1つ増やす必要があります。さらに、後で主催者に問い合わせが来たときに、予約番号1がどうなったのかを説明できると助かります。
          </p>
          <h3>レコードの削除とステータスの変更</h3>
          <p>
            SQLの <code>DELETE</code> はレコードを削除します。今回は削除せずに、予約が今どの段階にあるかを表す{' '}
            <code>status</code> カラムを追加します。このような値をステータスと呼びます。
          </p>
          <CodeBlock lang="rb" title="db/migrate/20270411000000_add_status_to_reservations.rb" code={statusColumn.trim()} />
          <p>
            予約中を表す <code>confirmed</code>{' '}
            をデフォルトにしたので、登録済みの予約も予約中になります。キャンセルするときは、この値を <code>UPDATE</code>{' '}
            で、キャンセル済みを表す <code>cancelled</code> に変更します。
          </p>
          <p>
            第12章では、間違えて作ったデータのうち、まだ誰も使っていないものだけを削除することにしました。予約はこれに当てはまりません。本人は予約番号を知っていて、変更履歴も予約番号1を参照しています。レコードを削除すると、問い合わせを受けても何が起きたのかを調べられません。
          </p>
          <p>
            一方で、レコードを残すと、キャンセル済みを除く条件が必要になります。名簿の検索で付け忘れるとキャンセルした人が載り、二重予約の確認で付け忘れると同じ人がもう一度申し込めません。サンプルアプリでは第14章で使った{' '}
            <code>confirmed</code> にこの条件をまとめ、名簿、空席の計算、二重予約の確認のどれも{' '}
            <code>reservations.confirmed</code>{' '}
            から検索しています。検索条件に名前を付ける書き方は第29章で説明します。キャンセルした人の名前やメモもテーブルに残るので、いつ削除するかを第17章で決めます。
          </p>
          <Rows
            label="このサービスで受け付ける操作"
            columns={['現在のステータス', '操作', '結果']}
            rows={[
              ['予約中', '名前の訂正', '予約番号と空席数は変わらない'],
              ['予約中', 'キャンセル', 'キャンセル済みになり、空席が1つ増える'],
              ['キャンセル済み', '同じ予約番号での変更', '受け付けない'],
              ['キャンセル済み', '再申し込み', '空席があれば、別の予約番号で予約する'],
            ]}
          />
          <p>
            どの操作にも前の章の締め切りを適用します。実習で時刻を18:00:00に切り替えて操作し、エラーになった後の名簿と履歴を確認してください。
          </p>
          <Decision
            label="書きかけの出品を捨てる"
            hint="フリーマーケットのアプリに、書きかけの出品を捨てるボタンを作ります。書きかけの出品を見られるのは本人だけで、コメントも購入も付きません。ボタンを押したとき、出品のレコードをどうしますか。"
            options={[
              [
                'ステータスを「破棄」に変えて残す',
                '出品を検索するすべてのSQLに、破棄したレコードを除く条件が必要になります。1か所でも書き忘れると、捨てたはずの出品が画面に表示されます。「間違えて捨てた出品を戻したい」という要望があるなら、戻せる期間を決めて残します。',
                false,
              ],
              [
                'DELETEで削除する',
                '本人のほかに見た人はなく、参照しているデータもないので、残しても使い道がありません。出品の一覧や件数を調べるSQLに、捨てたレコードを除く条件を足さずに済みます。押し間違いに備えて、削除する前に確認の画面を表示します。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>予約の変更と履歴の追加をまとめる</h2>
          <p>
            予約のレコードから分かるのは現在の内容だけです。誰がいつどの予約をどう変更したかは、履歴のテーブルに1件ずつ追加します。たとえば名前を訂正すると、予約の件数は変わらず、履歴が1件増えます。
          </p>
          <CodeBlock lang="rb" title="db/migrate/20270411010000_create_booking_changes.rb" code={historyTable.trim()} />
          <p>
            <code>actor</code> は操作した人です。後の章では、主催者も本人の予約をキャンセルできるようにします。そのときに誰が操作したかを区別できるように、予約の{' '}
            <code>account_id</code> とは別に保存します。<code>action</code>{' '}
            には操作の名前を入れます。この章で使うのは、予約したときの <code>booked</code>、名前を変えたときの{' '}
            <code>renamed</code>、キャンセルしたときの <code>cancelled</code> です。いつ操作したかは{' '}
            <code>created_at</code> に入ります。
          </p>
          <CodeBlock
            lang="rb"
            title="app/models/reservation.rb に追加する行と app/models/booking_change.rb"
            code={`class Reservation < ApplicationRecord
  class Closed < StandardError; end
  class Conflict < StandardError; end

  has_many :changes_log, class_name: "BookingChange"
end

class BookingChange < ApplicationRecord
  belongs_to :reservation
  belongs_to :actor, class_name: "Account"
end`}
          />
          <p>
            <code>reservation.changes_log</code> で、その予約の履歴を取得できます。関連付けの名前を{' '}
            <code>changes</code> にすると、<code>ArgumentError</code>{' '}
            が発生します。Railsのモデルには、まだ保存していない変更を返す <code>changes</code>{' '}
            というメソッドが初めからあり、名前が重なるからです。
          </p>
          <h3>途中で失敗したら、両方を取り消す</h3>
          <p>
            予約だけが変わって履歴が残らないと、後から操作を調べられません。そこで、一連の変更をまとめてコミットし、途中で失敗したら取り消せるようにします。このまとまりをトランザクション、変更を取り消すことをロールバックと呼びます。
          </p>
          <CodeBlock
            lang="rb"
            title="app/models/reservation.rb"
            code={extractRegion(service, 'change')}
            caption="予約をデータベースから読み直し、時刻とステータスをチェックしてから、変更と履歴の追加をまとめて実行します。"
          />
          <p>
            <code>actor:</code> のように名前の後にコロンを付けた引数をキーワード引数と呼びます。第14章の <code>update</code>{' '}
            では、<code>change!(actor: @account, action: "renamed", name: input[:name])</code>{' '}
            と名前を付けて渡しました。<code>actor</code> と <code>action</code>{' '}
            を渡し忘れると例外が発生します。<code>name: nil</code> のように値を書いた引数は省略でき、省略するとその値が入ります。キャンセルでは名前を変えないので、省略できるようにしました。メソッド名の最後の <code>!</code> は、
            <code>update!</code> と同じように、失敗すると例外が発生することを表します。
          </p>
          <p>
            <code>with_lock</code>{' '}
            はこの予約をほかの処理が同時に更新できないようにロックし、トランザクションの中でブロックを実行します。
            <code>raise</code>{' '}
            は例外を発生させて処理を中断する書き方です。締め切り後やキャンセル済みの場合は、ここで処理を中断します。
            <code>Closed</code> と <code>Conflict</code>{' '}
            はこのアプリで定義した例外のクラスで、コントローラーがどちらも409のレスポンスに変換します。
          </p>
          <p>
            <code>case</code> は値によって処理を分ける構文です。<code>action</code> が <code>when</code> の値と同じなら、
            <code>then</code> の後に書いた処理を実行します。どれとも違うときは <code>else</code>{' '}
            で例外を発生させます。<code>else</code>{' '}
            を書かないと、操作の名前を間違えて呼び出したときに、予約を変えないまま履歴を追加する行へ進みます。
          </p>
          <p>
            <code>update!</code> はレコードを更新し、<code>create!</code>{' '}
            は新しいレコードを追加します。どちらもバリデーションに失敗すると例外が発生します。例外が途中で処理されず、トランザクションのブロックの外まで伝わると、それまでの変更もロールバックされます。
          </p>
          <p>
            1つのトランザクションに入れるのは、片方だけが保存されると困る変更です。メールの送信は入れません。送ったメールはロールバックで取り消せないからです。コミットした後に送る方法は第39章で説明します。
          </p>
          <h3>履歴の追加だけを失敗させるテスト</h3>
          <p>
            テストでは操作した人を表す <code>actor</code> に、<code>Account.new</code>{' '}
            で作成したばかりのアカウントを渡します。まだ保存していないので会員IDがありません。名前の更新は成功しますが、履歴の追加には操作した人の会員IDが必要なので、データベースがエラーを返します。
          </p>
          <CodeBlock
            lang="rb"
            title="spec/models/reservation_spec.rb"
            code={extractRegion(spec, 'rollback')}
            caption="raise_error は、ブロックの中でこの例外が発生することを確認します。reload で予約をデータベースから読み直すと、名前は元のままで、履歴は0件です。"
          />
          <p>
            多くのRailsアプリでは、<code>belongs_to</code>{' '}
            の関連先がないレコードをバリデーションで検出する設定になっています。その場合は、履歴を追加するSQLを発行する前に{' '}
            <code>ActiveRecord::RecordInvalid</code>{' '}
            が発生します。どちらの例外でも、先に更新した名前はロールバックされます。
          </p>
          <Hint>
            第13章でパスワードの更新とログイン記録の削除を1つのトランザクションにまとめたのも、同じ理由です。パスワードの更新だけが成功すると、ほかの端末で予約を見られる状態が残るかもしれません。
          </Hint>
        </>
        <>
          <h2>再申し込みには新しい予約番号を発行する</h2>
          <p>
            予約番号1をキャンセルした後、青木さんがもう一度参加できることになりました。キャンセルした予約を予約中に戻すと、問い合わせを受けたときに、最初の申し込みと今回の申し込みを区別しにくくなります。青木さんに「予約番号1をキャンセルしました」と伝えた後なので、同じ番号で予約中になると本人も迷います。そこで、今回は新しい予約番号を発行します。
          </p>
          <Rows
            label="変更前から再申し込みまでの実行記録"
            columns={['操作', '名簿の予約番号', '空席', '履歴']}
            rows={data.timeline.map((s, i) => [
              ['開始時', '名前を変更', 'キャンセル', '再申し込み'][i],
              s.active.map((n) => '#' + n).join('、'),
              s.capacity - s.active.length + '席',
              s.log.length + '件',
            ])}
          />
          <CodeBlock
            lang="rb"
            title="spec/models/reservation_spec.rb"
            code={extractRegion(spec, 'cancelled')}
            caption="ticket は予約番号1の予約、owner は青木さんのアカウントです。reserve! は締め切り、二重予約、空席を確認してから予約を作成します。"
          />
          <p>
            名簿に載せるのは、ステータスが <code>confirmed</code>{' '}
            の予約だけです。予約番号1のレコードはテーブルに残っていますが、名簿には表示されません。再申し込み後の名簿には伊藤さんの予約番号2と青木さんの予約番号3が並びます。
          </p>
          <p>
            「最初に戻す」を押してから予約をキャンセルし、次に「森さんが空席を予約」を選んでください。その後で青木さんがもう一度申し込んでも、すでに満席です。キャンセルした予約番号で席を確保しておくことはできません。
          </p>
          <h3>同じ予約番号に戻してよい場合</h3>
          <p>
            再申し込みは本人の新しい判断なので、番号も新しくします。一方、間違えてキャンセルした場合は、最初の申し込みをそのまま続けたいはずです。このときは予約番号を変えずに、ステータスを予約中に戻します。
          </p>
          <p>
            戻す操作を作るときも、締め切りと空席をもう一度確認します。キャンセルしてから戻すまでの間に、ほかの人がその席を予約しているかもしれないからです。履歴の行は書き換えず、戻したことを新しい行として追加します。
          </p>
          <Decision
            label="担当者が間違えてキャンセルした予約"
            hint="ヨガ教室の予約サイトで、担当者が会員の予約を間違えてキャンセルしました。会員にはキャンセルのメールが自動で届いています。1分後に気づき、席はまだ空いています。どう直しますか。"
            options={[
              [
                '会員に連絡し、もう一度申し込んでもらう',
                '席は確保できますが、間違えたのは教室なのに会員の手間が増えます。会員が気づくまでの間に満席になることもあります。会員の都合でキャンセルした後なら、申し込み直してもらいます。',
                false,
              ],
              [
                '履歴からキャンセルの行を削除し、予約中に戻す',
                '画面はキャンセルする前と同じになりますが、届いたメールの理由を後から調べられません。担当者の操作の間違いが何回起きているかも数えられなくなります。間違えた操作も履歴に残します。',
                false,
              ],
              [
                '同じ番号を予約中に戻し、担当者が戻したことを履歴に追加する',
                '会員の申し込みは変わっていないので、予約番号も変えません。キャンセルと戻した操作の両方が履歴に残り、メールが届いた理由も説明できます。会員には予約が有効なことを連絡します。',
                true,
              ],
            ]}
          />
          <Hint>
            この章で試せるのは、1人ずつ順番に操作する場合です。最後の1席に2人が同時に申し込む場合は第40章で扱います。
          </Hint>
        </>
      </Reading>
    </>
  )
}
