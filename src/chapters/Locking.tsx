import { useState } from 'react'
import type { ChapterProps } from '../desk'
import { Hint, Reading } from '../components/Lesson'
import { CodeBlock, extractRegion } from '../components/code'
import { Decision, Rows } from '../components/Workshop'
import { Panel, usePanel } from '../components/Lab'
import { playEdits, startEditing, type CancelWay } from '../labs/locking'
import {
  CancelLab,
  ChooseLab,
  EditLab,
  OrderLab,
  ReadLab,
  VersionLab,
  type ChooseView,
  type EditView,
  type ReadView,
} from './LockingLab'
import type { VersionView } from '../labs/locking'
import cancel from '../../examples/locking/cancel.rb?raw'
import spec from '../../examples/locking/record_spec.rb?raw'

export function Locking({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [way, setWay] = useState<CancelWay>('read')
  const [edit, setEdit] = useState<EditView>({ sends: false, editing: startEditing() })
  const [read, setRead] = useState<ReadView>({ level: 'REPEATABLE READ', early: true })
  const [version, setVersion] = useState<VersionView>({ at: '1', lock: false, committed: true })
  const [choice, setChoice] = useState<ChooseView>({ scene: 'cancel', method: 'condition' })
  return (
    <>
      <Panel ref={panel}>
        {tab === 0 ? (
          <CancelLab way={way} select={setWay} />
        ) : tab === 1 ? (
          <EditLab view={edit} select={setEdit} />
        ) : tab === 2 ? (
          <ReadLab view={read} select={setRead} />
        ) : tab === 3 ? (
          <VersionLab view={version} select={setVersion} />
        ) : (
          <ChooseLab view={choice} select={setChoice} />
        )}
      </Panel>
      <Reading id="41" tab={tab}>
        <>
          <h2>1つの予約にキャンセルの履歴が2件ある</h2>
          <p>
            青木さんが自分の予約をキャンセルしたとき、電話で連絡を受けた主催者も同じ予約をキャンセルしていました。変更履歴には青木さんと主催者によるキャンセルが1件ずつ残っています。
          </p>
          <p>
            どちらの処理も予約中かどうかを確認してからキャンセルします。1人ずつ操作すれば2回目はエラーになりますが、処理が重なると両方とも成功しました。このように、同じデータを使う処理が重なり、実行される順番によって結果が変わることを競合と呼びます。
          </p>
          <CodeBlock title="app/models/reservation.rb" lang="rb" code={extractRegion(cancel, 'read')} />
          <p>
            <code>Conflict</code> は第16章で定義した例外です。
          </p>
          {show('先に読み込んだステータスで判断する', () => setWay('read'))}
          <p>
            実習の画面では、Aが青木さん、Bが主催者の処理です。Bの <code>UPDATE</code>{' '}
            は途中で待っています。MySQLは更新する行をロックするので、Aがコミットするまで、Bは同じ行を更新できません。それでもBは待った後に2件目の履歴を追加しました。ステータスを確認したのは待つ前で、待った後には確認し直していないからです。
          </p>
          <h3>更新の条件にステータスを加える</h3>
          <CodeBlock title="app/models/reservation.rb" lang="rb" code={extractRegion(cancel, 'condition')} />
          <p>
            第39章で調べた <code>update_all</code> は更新した行数を返します。「予約中ならキャンセルする」という判断を、更新と同じSQLに含めました。
          </p>
          {show('条件付きのUPDATEでキャンセルする', () => setWay('condition'))}
          <p>
            Bの <code>UPDATE</code> はAのコミットを待った後で、最新の行が条件に合うかを調べます。ステータスはすでに{' '}
            <code>cancelled</code> なので、更新した行は0件です。0件なら <code>Conflict</code>{' '}
            を発生させ、履歴を追加せずに終了します。
          </p>
          <h3>行をロックしてから読み直す</h3>
          <CodeBlock title="app/models/reservation.rb" lang="rb" code={extractRegion(cancel, 'lock')} />
          {show('ロックしてから読み直す', () => setWay('lock'))}
          <p>
            第16章の <code>change!</code> で使った <code>with_lock</code> はトランザクションを開始し、<code>FOR UPDATE</code>{' '}
            を付けた <code>SELECT</code>{' '}
            で行を読み直します。Bが読み取れるのは、Aがコミットしてロックが解放された後です。このように、先に行をロックしてほかの処理を待たせる方法を悲観的ロックと呼びます。
          </p>
          <p>
            3つの方法のどれでも、Bは待ちました。履歴が1件になったのは、待った後のステータスで判断した2つの方法だけです。
          </p>
          <Hint>
            <code>update_all</code> はコールバックを呼び出さないので、第39章で追加した通知メールは送信されず、
            <code>updated_at</code> も変わりません。バリデーションも実行されません。必要な処理は更新した行数を確認した後に書きます。
          </Hint>
          <Decision
            label="ポイントの残高"
            hint="残高が100ポイントの会員が、2つの画面でほぼ同時に80ポイントずつ使いました。残高を超えて使われるのを防げるのは、どちらの実装ですか。"
            options={[
              [
                '残高を読み取って80以上か確認し、残りの20を保存する',
                'どちらの処理も100を読み取り、20を保存します。合計160ポイント使ったのに、残高は20です。',
                false,
              ],
              [
                '「80以上なら80を引く」を1つのUPDATEで実行する',
                '後から実行された UPDATE は残高20を読み取るので、条件に合いません。更新した行が0件なら、残高が足りないことを表示します。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>昼に追加した持ち物が夕方に消えた</h2>
          <p>
            主催者は昼にスマートフォンでイベントの案内を編集し、持ち物に「上着」を追加しました。夕方になって、朝から開いたままだったパソコンの画面で集合場所を「東門」に変更したところ、持ち物から「上着」が消えました。
          </p>
          {show('2つの画面から順番に保存した場合を見る', () =>
            setEdit({ sends: false, editing: playEdits(false) }),
          )}
          <p>
            パソコンの画面には、朝に開いたときの持ち物が残っていました。集合場所だけを変更しても、フォームは両方の項目を送信します。サーバーは古い持ち物も新しい入力として受け取り、保存しました。
          </p>
          <p>
            2回の保存は数時間離れているので、保存するときに行をロックしても防げません。画面を開いてから保存するまでに、内容が更新されたかどうかを調べる必要があります。
          </p>
          <h3>画面を開いたときの lock_version を送る</h3>
          <p>
            テーブルに <code>lock_version</code>{' '}
            という整数のカラムを追加すると、Railsは行を更新するたびに値を1増やします。画面を開いたときの値をフォームの隠しフィールドに入れ、保存するときに一緒に送信します。
          </p>
          <CodeBlock
            title="app/controllers/events_controller.rb"
            lang="rb"
            code={extractRegion(cancel, 'guide')}
          />
          {show('lock_version も送信し、同じ順番で保存した場合を見る', () =>
            setEdit({ sends: true, editing: playEdits(true) }),
          )}
          <p>
            パソコンが送信した値は0ですが、保存されている値は1です。<code>UPDATE</code>{' '}
            の条件に合う行がないので、Railsは <code>ActiveRecord::StaleObjectError</code>{' '}
            という例外を発生させます。コントローラーはこの例外を処理し、ステータスコード409と最新の内容を返しました。
          </p>
          <p>
            このように、先にロックせず、保存するときにほかの更新があったかを調べる方法を楽観的ロックと呼びます。
          </p>
          <h3>カラムを追加するだけでは防げない</h3>
          <p>
            実習を「送信しない」に戻し、どちらかの内容を変更して保存してください。この場合も、発行された <code>UPDATE</code> に{' '}
            <code>lock_version</code>{' '}
            の条件が付いています。ただし、その値は保存の直前に読み取ったものです。画面を開いたときの値を送信しなければ、朝に開いた画面から届いた内容だとは分かりません。
          </p>
          <h3>409を返した後の画面</h3>
          <p>
            409を返すときは、主催者が入力した内容を消さないようにします。入力した内容と最新の内容を並べて表示し、修正してからもう一度保存してもらいます。フォームの{' '}
            <code>lock_version</code> も最新の値に変えておかないと、もう一度保存しても409になります。
          </p>
          <Decision
            label="自動でリトライしてよいか"
            hint="StaleObjectError が発生したら、最新の lock_version を読み直し、同じ入力を自動で保存する案が出ました。イベントの案内の編集に使えますか。"
            options={[
              [
                '使える。最新の lock_version なら保存できる',
                '保存はできますが、朝に読み込んだ持ち物でもう一度上書きします。「上着」が消える問題は解決しません。',
                false,
              ],
              [
                '使わない。最新の内容を表示して選んでもらう',
                '主催者は朝の内容を見て入力しています。何を残すかは、最新の内容と見比べて決めてもらいます。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>数え直しても2件のままだった</h2>
          <p>
            第40章では予約を数える前にイベントの行をロックしました。順番を逆にすると、なぜ正しく数えられないのでしょうか。Aが予約を何度か数え、その間にBが森さんの予約を1件追加する場合を調べます。
          </p>
          {show('Aが数えている間に、Bが予約を追加する', () => setRead({ level: 'REPEATABLE READ', early: true }))}
          <p>
            Bがコミットした後も、Aの通常の <code>SELECT</code> は2件を返します。<code>FOR UPDATE</code>{' '}
            を付けると3件になり、その後に通常の <code>SELECT</code> で数えると、また2件です。
          </p>
          <p>
            MySQLのデフォルトの設定では、トランザクションの中で最初に通常の <code>SELECT</code>{' '}
            を実行したときに、スナップショットが作られます。スナップショットはその時点でコミットされているデータの内容です。以後の通常の{' '}
            <code>SELECT</code>{' '}
            はこのスナップショットからデータを読み取ります。自分のトランザクションで更新した内容は、コミットする前でも読み取れます。
          </p>
          <p>
            <code>FOR UPDATE</code>{' '}
            はこれから更新する行を読み取るためのものなので、スナップショットではなく、コミット済みの最新の内容を返します。
          </p>
          {show('Bがコミットした後に、Aが数え始める', () => setRead({ level: 'REPEATABLE READ', early: false }))}
          <p>
            Aが先に <code>BEGIN</code>{' '}
            を実行していても、最初に数えたのがBのコミットの後なら3件です。スナップショットが作られるのは{' '}
            <code>BEGIN</code> のときではなく、最初に通常の <code>SELECT</code> を実行したときだと分かります。
          </p>
          <h3>分離レベルを変える</h3>
          <p>
            同時に進むほかのトランザクションの変更を、どこまで読み取るかを決める設定が、第40章で紹介した分離レベルです。実習で切り替え、Aが数えた件数を比べてください。
          </p>
          <Rows
            label="分離レベルと、通常のSELECTが読み取る内容"
            columns={['分離レベル', '通常のSELECTが読み取る内容']}
            rows={[
              ['READ UNCOMMITTED', 'コミットされていない変更も読み取る'],
              ['READ COMMITTED', 'SELECTを実行するたびに、その時点でコミットされている内容'],
              ['REPEATABLE READ', '最初の通常のSELECTの時点でコミットされていた内容。MySQLのデフォルト'],
              ['SERIALIZABLE', '読み取った行をロックし、更新しようとする処理を待たせる'],
            ]}
          />
          <p>
            <code>READ UNCOMMITTED</code>{' '}
            では、Bがロールバックするかもしれない予約まで数えます。実習にはありませんが、<code>SERIALIZABLE</code>{' '}
            でも試すと、Aが数えてからコミットするまで、Bは予約を追加できませんでした。
          </p>
          <p>
            読み取りの問題には名前が付いています。コミットされていない変更を読み取ることをダーティリード、読み直した行の値が変わることをノンリピータブルリード、同じ条件で検索し直したときに前はなかった行が見つかることをファントムリードと呼びます。
            <code>READ COMMITTED</code>{' '}
            でAが数えた件数に森さんの予約が加わったのは、ファントムリードです。MySQLの <code>REPEATABLE READ</code>{' '}
            では、通常の <code>SELECT</code> だけを使っていれば、どれも起こりません。
          </p>
          <Hint>
            PostgreSQLのデフォルトは <code>READ COMMITTED</code>{' '}
            です。同じRailsのコードでも、使うデータベースや設定によって読み取れる内容が変わります。
          </Hint>
          <h3>ロックの前に会員を読み取ると予約が4件になる</h3>
          <p>
            予約の受付処理で、トランザクションを開始した後、イベントの行をロックする前に、会員の行を読み取りました。会員と予約は別のテーブルなので、影響はなさそうに見えます。
          </p>
          <OrderLab />
          <p>
            最初に読み取る行を「会員」にすると、定員3人のイベントに予約が4件入りました。会員を読み取ったときのスナップショットが、予約を数えるときにも使われるからです。Bが予約を数えたのはロックを待った後ですが、読み取ったのは会員を読み取った時点の2件です。<code>before_action</code>{' '}
            のように、トランザクションを開始する前に会員を読み取った場合は、この問題は起こりません。
          </p>
          <p>
            イベントを先にロックすると、最初の通常の <code>SELECT</code>{' '}
            を実行するのはロックを取得した後になります。Aの予約も数えられるので、Bには満席のエラーを返せました。
          </p>
          <CodeBlock title="app/models/event.rb" lang="rb" code={extractRegion(cancel, 'first')} />
          <p>
            別のトランザクションの中からこのメソッドを呼ぶときは注意が必要です。外側で先に通常の{' '}
            <code>SELECT</code> を実行していると、そのときのスナップショットが使われます。予約の受付処理をほかの処理から呼び出すときは、ロックの前に何を読み取っているかも確認します。
          </p>
        </>
        <>
          <h2>更新前の内容を読み取れる仕組み</h2>
          <p>
            前の節では、Bがコミットした後も、Aは変更前の件数を読み取りました。テーブルの内容はもう変わっているのに、変更前の内容をどこから読み取っているのでしょうか。ここでは、予約番号2の名前を「青木
            葵」に修正し、その後でキャンセルした場合を調べます。
          </p>
          {show('キャンセルの前に読み取りを始めた場合を見る', () =>
            setVersion({ at: '1', lock: false, committed: true }),
          )}
          <p>
            テーブルにあるのは最新の行だけです。MySQLは行を更新するとき、更新前の内容に戻すための情報をundoログに記録します。undoログは <code>ROLLBACK</code>{' '}
            で変更を取り消すときにも使われます。
          </p>
          <p>
            行には最後に更新したトランザクションのIDと、undoログの位置が記録されています。通常の <code>SELECT</code>{' '}
            はこのIDを調べ、スナップショットの時点でコミットされていた変更かどうかを判定します。コミットされていなければ、undoログから1つ前の内容を作り、同じ判定を繰り返します。
          </p>
          <p>
            このように、1つの行について複数の時点の内容を読み取れるようにする仕組みをMVCC（Multi-Version Concurrency
            Control）と呼びます。ほかの処理が行をロックしていても、通常の <code>SELECT</code> は待たずに読み取れます。
          </p>
          {show('コミットされていないキャンセルを FOR UPDATE で読み取る', () =>
            setVersion({ at: '1', lock: true, committed: false }),
          )}
          <p>
            <code>FOR UPDATE</code>{' '}
            は最新の内容を読み取るので、キャンセルの処理がコミットかロールバックで終わるまで待ちます。最初に <code>SELECT</code>{' '}
            を実行したタイミングを変えても、結果は同じです。
          </p>
          <h3>トランザクションが長いとundoログが増える</h3>
          <p>
            古いスナップショットを使っているトランザクションがあると、MySQLはその内容を作るためのundoログを削除できません。集計のために何時間もトランザクションを続けると、その間に更新された行のundoログがたまります。
          </p>
          <p>
            読み取りだけのトランザクションも必要なデータを読み取ったら終了します。外部サービスへのリクエストや時間のかかる計算は、トランザクションの外で実行します。
          </p>
          <Decision
            label="残席数の表示"
            hint="募集ページに最新の残席数を表示するため、FOR UPDATE を付けて予約を数える案が出ました。どうしますか。"
            options={[
              [
                '通常の SELECT で数える',
                'ほかの処理を待たずに表示できます。表示する残席数は目安とし、申し込みを受け付けるときにイベントの行をロックして数え直します。',
                true,
              ],
              [
                'FOR UPDATE を付けて数える',
                'ページを開くだけで行をロックするので、申し込みの処理を待ったり、待たせたりします。表示した直後に残席数が変わることも防げません。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>場面に合わせて方法を選ぶ</h2>
          <p>
            同じ予約のキャンセル、イベントの案内の編集、最後の1席への申し込みでは、更新するデータも、処理が重なる時間も違います。実習で場面と方法を組み合わせ、いつ確認し直し、どの処理が待つのかを比べてください。
          </p>
          <div className="row">
            {show('最後の1席に、条件付きのUPDATEを使う', () =>
              setChoice({ scene: 'seat', method: 'condition' }),
            )}
            {show('案内の編集に、行ロックを使う', () => setChoice({ scene: 'guide', method: 'lock' }))}
          </div>
          <p>第38章で使ったユニーク制約も合わせて、競合を防ぐ方法を次の表にまとめました。</p>
          <Rows
            label="競合を防ぐ方法のまとめ"
            columns={['方法', '競合したときの結果', '向いている場面']}
            rows={[
              ['ユニーク制約', 'RecordNotUnique が発生する', '同じ組み合わせの行を2件登録させない'],
              ['条件付きのUPDATE', '更新した行が0件になる', '1つの行だけで判断できる'],
              ['行ロック（悲観的ロック）', '待った後に読み直した値で判断し、エラーを返す', 'ほかの行も調べてから更新する'],
              ['楽観的ロック', 'StaleObjectError が発生する', '画面を開いてから保存するまでに時間がある'],
            ]}
          />
          <h3>方法を決める手順</h3>
          <ol>
            <li>守る条件を1文で書く。例「予約中の人数は定員を超えない」</li>
            <li>その条件に関わる処理をすべて挙げる。例「申し込み、主催者による追加、定員の変更」</li>
            <li>どの行を読み取れば判断できるかを確認し、方法を選ぶ</li>
            <li>競合してエラーになった人に、何を表示するかを決める</li>
          </ol>
          <p>
            2で挙げた処理のうち、1つでも違う方法で実装すると条件を守れません。最後の1席では、申し込みだけでなく、主催者が参加者を追加するときと定員を変更するときにも、イベントの行をロックします。
          </p>
          <h3>RubyのMutexだけでは足りない</h3>
          <p>
            Pumaは第35章で説明したスレッドを使い、1つのプロセスの中で複数のリクエストを同時に処理できます。Rubyの{' '}
            <code>Mutex</code>{' '}
            で処理を囲むと、その処理を同時に実行できるのは、1つのプロセスの中で1つのスレッドだけになります。しかし、Pumaのプロセスを増やしたり、サーバーを2台にしたりすると、<code>Mutex</code>{' '}
            はプロセスごとに別のオブジェクトになります。別のプロセスに届いたリクエストどうしは待ちません。データベースの行はどのプロセスからも同じものを参照するので、順番の制御にはデータベースを使います。
          </p>
          <h3>SQLの実行順を固定してテストする</h3>
          <CodeBlock
            title="examples/locking/record_spec.rb（一部）"
            lang="rb"
            code={extractRegion(spec, 'race')}
          />
          <p>
            <code>Duo</code>{' '}
            は2つのコネクションがSQLを発行する順番を固定するために用意したクラスで、この教材の <code>examples/locking/duo.rb</code>{' '}
            にあります。AとBのどちらが、どのSQLを発行するかを、実行する順に並べて渡します。<code>:wait</code>{' '}
            はロックの解放を待つSQLに付けます。完了を待たずに次のSQLへ進むので、BがAのコミットを待つ状況を再現できます。<code>run</code>{' '}
            は、AとBの戻り値を配列で返します。例外が発生した場合は、その例外の名前が入ります。このテストでは、Bがエラーになることと、履歴が1件であることの両方を確認しています。
          </p>
          <Decision
            label="会議室の予約時間の重複"
            hint="同じ会議室では時間の重なる予約を受け付けません。10時から11時の予約と、10時半から11時半の予約が同時に届きました。どう防ぎますか。"
            options={[
              [
                '会議室の行をロックし、時間の重なる予約がないか確認してから追加する',
                '同じ会議室への予約を1件ずつ処理できます。予約の時刻を変更する処理でも、先に同じ行をロックします。',
                true,
              ],
              [
                '会議室と開始時刻の組み合わせをユニークにする',
                '開始時刻が違うので、両方とも保存できてしまいます。ユニーク制約で防げるのは、同じ値の組み合わせだけです。',
                false,
              ],
            ]}
          />
          <p>
            この章の例では、相手の処理がコミットすると待ちが終わりました。2つの処理が互いに相手を待つと、どちらも先に進めません。その場合の調べ方は第42章で扱います。
          </p>
        </>
      </Reading>
    </>
  )
}
