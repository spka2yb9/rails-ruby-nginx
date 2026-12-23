import { useState } from 'react'
import { Check, Clock3, CalendarDays, ArrowRight, Minus, Plus, History, UserRound, Users } from 'lucide-react'
import { Hint, Reading, Sample } from '../../components/Lesson'
import { CodeBlock } from '../../components/code'
import { Choice } from '../../components/controls'
import { Rows, Workshop, Execute } from '../../components/Workshop'
import { useRunner } from '../../labs/useRunner'
import type { ChapterProps } from '../../desk'
import { capacity, editReservation, initialLedger, mine, participants, type Edit } from '../../labs/membership'
import data from '../../../examples/member_records.json'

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
        この実習ではブラウザで動くRubyを使い、2つの時刻を比較しています。上の時計と表の右端の列はRailsでの実行記録なので、式を変えても変わりません。
      </Hint>
    </>
  )
}
export function Deadline({ tab }: ChapterProps) {
  const [index, point] = useState(1)
  const at = data.clock[index]
  return (
    <>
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
      <Reading id="14" tab={tab}>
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
            第6章では日時を表示用の文字列として保存したので、時刻の前後を比較できません。そこで、年も含めて締め切りを保存する日時型のカラム{' '}
            <code>closes_at</code> を追加します。開催日は2027年8月21日、締め切りはその前日です。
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
            日付を日本語で「8月20日」と表示するか、英語で「August 20」と表示するかは言語の設定で決まります。Railsの{' '}
            <code>I18n.l</code>{' '}
            を使うと、言語ごとに用意した書式で表示できます。表示言語を変えても、どの地域の18時を締め切りとするかは変わりません。
          </p>
        </>
        <Comparison active={tab === 1} />
        <>
          <h2>毎日同じ結果になるテストを書く</h2>
          <p>
            現在時刻をそのまま使うと、テストを実行する日によって結果が変わります。そこでRailsの{' '}
            <code>travel_to</code> を使い、ブロックの中だけ現在時刻を指定した時刻に固定します。
          </p>
          <Sample
            path="member_service.rb"
            region="deadline"
            caption="Event モデルの抜粋です。引数を省略すると、Time.current で取得した現在時刻を使います。"
          />
          <Sample
            path="member_spec.rb"
            region="exact"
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
          <Hint>
            ここで確認したのは、1件ずつ順番に変更したときの結果です。印刷する名簿を確定するには、締め切り前に判定が終わり、まだ保存中の変更をどう扱うかも決める必要があります。
          </Hint>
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
      <Reading id="15" tab={tab}>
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
            SQLの <code>DELETE</code> はレコードを削除します。今回は <code>UPDATE</code> で{' '}
            <code>status</code> カラムの値を、予約中を表す <code>confirmed</code>{' '}
            からキャンセル済みを表す <code>cancelled</code>{' '}
            に変更します。このように、データが今どの段階にあるかを表す値をステータスと呼びます。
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
            どの操作にも前の章の締め切りを適用します。上の実習で時刻を18:00:00に切り替えて操作し、エラーになった後の名簿と履歴を確認してください。
          </p>
        </>
        <>
          <h2>予約の変更と履歴の追加をまとめる</h2>
          <p>
            予約のレコードから分かるのは現在の内容だけです。履歴のテーブルには、誰がいつどの予約をどう変更したかを1件ずつ追加します。たとえば名前を訂正すると、予約の件数は変わらず、履歴が1件増えます。
          </p>
          <p>
            予約だけが変わって履歴が残らないと、後から操作を調べられません。そこで、一連の変更をまとめてコミットし、途中で失敗したら取り消せるようにします。このまとまりをトランザクション、変更を取り消すことをロールバックと呼びます。
          </p>
          <Sample
            path="member_service.rb"
            region="change"
            caption="予約をデータベースから読み直し、時刻とステータスをチェックしてから、変更と履歴の追加をまとめて実行します。"
          />
          <p>
            <code>with_lock</code>{' '}
            はこの予約をほかの処理が同時に更新できないようにロックし、トランザクションの中でブロックを実行します。
            <code>raise</code>{' '}
            は例外を発生させて処理を中断する書き方です。締め切り後やキャンセル済みの場合は、ここで処理を中断します。
            <code>Closed</code> と <code>Conflict</code>{' '}
            はこのアプリで定義した例外のクラスで、コントローラーがどちらも409のレスポンスに変換します。
          </p>
          <p>
            <code>case</code> は値によって処理を分ける構文です。ここでは操作ごとに変更するカラムを選んでいます。
            <code>update!</code> はレコードを更新し、<code>create!</code>{' '}
            は新しいレコードを追加します。どちらもバリデーションに失敗すると例外が発生します。例外が途中で処理されず、トランザクションのブロックの外まで伝わると、それまでの変更もロールバックされます。
          </p>
          <h3>履歴の追加だけを失敗させるテスト</h3>
          <p>
            テストでは操作した人を表す <code>actor</code> に、<code>Account.new</code>{' '}
            で作成したばかりのアカウントを渡します。まだ保存していないので会員IDがありません。名前の更新は成功しますが、履歴の追加には操作した人の会員IDが必要なので、データベースがエラーを返します。
          </p>
          <Sample
            path="member_spec.rb"
            region="rollback"
            caption="reload で予約をデータベースから読み直すと、名前は元のままで、履歴は0件です。"
          />
          <p>
            多くのRailsアプリでは、<code>belongs_to</code>{' '}
            の関連先がないレコードをバリデーションで検出する設定になっています。その場合は、履歴を追加するSQLを発行する前に{' '}
            <code>ActiveRecord::RecordInvalid</code>{' '}
            が発生します。どちらの例外でも、先に更新した名前はロールバックされます。
          </p>
          <Hint>
            第12章でパスワードの更新とログイン記録の削除を1つのトランザクションにまとめたのも、同じ理由です。パスワードの更新だけが成功すると、ほかの端末で予約を見られる状態が残るかもしれません。
          </Hint>
        </>
        <>
          <h2>再申し込みには新しい予約番号を発行する</h2>
          <p>
            予約番号1をキャンセルした後、青木さんがもう一度参加できることになりました。キャンセルした予約を予約中に戻すと、問い合わせを受けたときに、最初の申し込みと今回の申し込みを区別しにくくなります。そこで、今回は新しい予約番号を発行します。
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
          <Sample
            path="member_spec.rb"
            region="cancelled"
            caption="ticket は予約番号1の予約、owner は青木さんのアカウントです。reserve! は締め切り、二重予約、空席を確認してから予約を作成します。"
          />
          <p>
            名簿に載せるのは、ステータスが <code>confirmed</code>{' '}
            の予約だけです。予約番号1のレコードはテーブルに残っていますが、名簿には表示されません。再申し込み後の名簿には伊藤さんの予約番号2と青木さんの予約番号3が並びます。
          </p>
          <p>
            「最初に戻す」を押してから予約をキャンセルし、次に「森さんが空席を予約」を選んでください。その後で青木さんがもう一度申し込んでも、すでに満席です。キャンセルした予約番号で席を確保しておくことはできません。
          </p>
          <Hint>
            この章で試せるのは、1人ずつ順番に操作する場合です。最後の1席に2人が同時に申し込む場合は第34章で扱います。
          </Hint>
        </>
      </Reading>
    </>
  )
}
