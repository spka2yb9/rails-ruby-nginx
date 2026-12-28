import { useState } from 'react'
import type { ChapterProps } from '../desk'
import { Hint, Reading } from '../components/Lesson'
import { CodeBlock, extractRegion, Shell } from '../components/code'
import { Decision, Rows } from '../components/Workshop'
import { Panel, usePanel } from '../components/Lab'
import { commitData, type Trail } from '../labs/commit'
import { tidy } from '../labs/timeline'
import {
  HistoryLab,
  NoticeLab,
  ScopeLab,
  StopLab,
  TxLab,
  WaysLab,
  type NoticeView,
  type ScopeView,
  type StopView,
} from './CommitLab'
import loose from '../../examples/commit/loose.rb?raw'
import together from '../../examples/commit/together.rb?raw'
import event from '../../examples/commit/event.rb?raw'
import notice from '../../examples/commit/notice.rb?raw'
import spec from '../../examples/commit/record_spec.rb?raw'
import club from '../../examples/paper_trail/setup.rb?raw'
import clubWays from '../../examples/paper_trail/ways.rb?raw'

const savepoint = commitData.nested.find((n) => n.requires_new)!.sql.map(tidy).join('\n')

export function Commit({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [stop, setStop] = useState<StopView>({ kind: 'loose', blank: true })
  const [scope, setScope] = useState<ScopeView>({ scope: 'each', blank: 2 })
  const [timing, setTiming] = useState<NoticeView>({ timing: 'saving', result: 'blank' })
  const [trail, setTrail] = useState<Trail>('screen')
  return (
    <>
      <Panel ref={panel}>
        {tab === 0 ? (
          <StopLab view={stop} select={setStop} />
        ) : tab === 1 ? (
          <TxLab />
        ) : tab === 2 ? (
          <ScopeLab view={scope} select={setScope} />
        ) : tab === 3 ? (
          <NoticeLab view={timing} select={setTiming} />
        ) : (
          <HistoryLab way={trail} select={setTrail} />
        )}
      </Panel>
      <Reading id="39" tab={tab}>
        <>
          <h2>理由のないキャンセルが残った</h2>
          <p>
            参加者から電話で連絡を受けたときに、主催者が代わりに予約をキャンセルできる機能を追加しました。予約のステータスを更新し、変更履歴に追加した <code>reason</code>{' '}
            カラムに、キャンセルの理由を保存します。
          </p>
          <p>
            ところが、名簿から森さんが消えているのに、変更履歴には何も記録されていません。ログを確認すると、理由を空欄のまま送信したリクエストがエラーになっていました。
          </p>
          <CodeBlock title="app/models/reservation.rb" lang="rb" code={extractRegion(loose, 'cancel')} />
          <p>
            先に予約のステータスを更新し、続けて変更履歴を追加しています。主催者がキャンセルした場合は、変更履歴の理由を必須にしています。
          </p>
          <CodeBlock title="app/models/booking_change.rb" lang="rb" code={extractRegion(event, 'reason')} />
          {show('理由を空欄にした場合を見る', () => setStop({ kind: 'loose', blank: true }))}
          <p>
            変更履歴の保存はバリデーションエラーになり、<code>INSERT</code>{' '}
            は発行されませんでした。しかし、その前に予約の <code>UPDATE</code> と <code>COMMIT</code>{' '}
            が実行されています。第9章で見たように、<code>COMMIT</code> はそれまでの変更を確定するSQLです。
          </p>
          <h3>保存するたびにコミットしていた</h3>
          <p>
            Railsの <code>update!</code> や <code>create!</code> を単独で呼ぶと、それぞれが <code>BEGIN</code> から{' '}
            <code>COMMIT</code>{' '}
            までを発行します。この間の変更は、まとめて確定するか、まとめて取り消すかのどちらかです。第16章で使ったトランザクションは、この単位のことです。SQLでは{' '}
            <code>BEGIN</code> で開始します。今のコードでは、予約と変更履歴が別々のトランザクションになっています。
          </p>
          {show('理由を入力した場合を見る', () => setStop({ kind: 'loose', blank: false }))}
          <p>
            今度は両方とも保存されます。では「最初から」を押し、「次へ」でSQLを1つずつ進めてください。1つ目の{' '}
            <code>COMMIT</code>{' '}
            の後で処理が中断すると、理由のないキャンセルが残ります。サーバーが停止したり、データベースとの接続が切れたりしても同じことが起こるので、バリデーションを修正するだけでは防げません。
          </p>
          <h3>予約と変更履歴を1つのトランザクションにまとめる</h3>
          <CodeBlock title="app/models/reservation.rb" lang="rb" code={extractRegion(together, 'cancel')} />
          {show('1つのトランザクションで、理由を空欄にした場合を見る', () =>
            setStop({ kind: 'together', blank: true }),
          )}
          <p>
            <code>COMMIT</code> の代わりに <code>ROLLBACK</code> が発行されました。<code>ROLLBACK</code> は{' '}
            <code>BEGIN</code>{' '}
            の後の変更を取り消すSQLで、第16章で説明したロールバックに使われます。どこで中断しても、残るのは「キャンセル前の予約」か「キャンセルした予約と理由」のどちらかになります。
          </p>
          <p>
            SQLを見比べやすいように、このコードでは第16章の <code>change!</code> にあった <code>with_lock</code>{' '}
            とステータスの確認を省いています。業務のコードには両方を書きます。書かないと、本人のキャンセルと重なったときに変更履歴が2件になります。
          </p>
          <Hint>
            アプリケーションとデータベースの接続をコネクションと呼びます。「このコネクションで読み取れる行」は、変更中のトランザクション自身が読み取った内容です。コミットするまで、ほかのコネクションでは通常、変更前の内容が読み取られます。詳しくは第41章で調べます。
          </Hint>
          <Decision
            label="在庫数と出荷履歴の更新"
            hint="商品を出荷するときに、在庫数を1減らし、出荷履歴を1件追加します。どのようにコミットしますか。"
            options={[
              [
                '在庫数と出荷履歴を、1つのトランザクションで更新する',
                'どちらかに失敗すれば、在庫数も元に戻ります。在庫数が減っていれば、必ず出荷履歴もあります。',
                true,
              ],
              [
                '在庫数を減らしたら、先にコミットする',
                '出荷履歴の保存に失敗すると、在庫数だけが減ります。数が合わない原因を後から調べることになります。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>SQLを1つずつ実行してコミットとロールバックを試す</h2>
          <p>
            トランザクションはデータベースの機能なので、Railsを使わなくても試せます。実習のボタンを押すと、入力欄にSQLが入ります。次の順にボタンを選び、そのたびに「SQLを実行」を押してください。
          </p>
          <ol>
            <li>BEGIN</li>
            <li>ステータスを更新</li>
            <li>理由がNULLの履歴を追加</li>
          </ol>
          <p>
            3番目のSQLは <code>reason</code> カラムに <code>NULL</code>{' '}
            を保存しようとしてエラーになります。それでも、「このコネクションで読み取れる行」の森さんは{' '}
            <code>cancelled</code> のままです。エラーになったのは3番目のSQLだけで、トランザクションは続いています。
          </p>
          <p>
            ここで <code>COMMIT</code>{' '}
            を実行すると、理由のないキャンセルがコミットされます。確認したら「テーブルを元に戻す」を押し、同じ3つのSQLの後に{' '}
            <code>ROLLBACK</code>{' '}
            を実行してください。SQLが失敗しても、それより前の変更は自動では取り消されません。取り消すには{' '}
            <code>ROLLBACK</code> が必要です。
          </p>
          <p>
            先に <code>COMMIT</code> を実行すると、その後の <code>ROLLBACK</code>{' '}
            では元に戻せません。コミットした変更を戻すには、元の値に更新するSQLを新しく実行します。
          </p>
          <h3>Railsがロールバックする条件</h3>
          <p>
            第35章で調べたように、Railsの <code>transaction</code> は、ブロックの外に例外が伝わると <code>ROLLBACK</code>{' '}
            を発行し、伝わらなければ <code>COMMIT</code>{' '}
            を発行します。理由が空の変更履歴を追加する処理を、4通りの書き方で試しました。コードの{' '}
            <code>change</code> には、理由を空にした変更履歴の内容が入っています。<code>:invalid</code>{' '}
            は、保存できなかったことを呼び出し元に伝える戻り値です。
          </p>
          <WaysLab />
          <p>
            「内側でrescueする」では、<code>rescue</code>{' '}
            がブロックの中にあります。例外がブロックの外に伝わらないので、Railsは変更をコミットしました。
          </p>
          <p>
            <code>create</code>{' '}
            はバリデーションエラーになっても例外を発生させません。保存されていないオブジェクトを返すだけなので、やはりコミットされます。トランザクションの中では{' '}
            <code>create!</code> や <code>update!</code> を使うか、戻り値を確認してロールバックします。
          </p>
          <p>
            「Rollbackを発生させる」では、オブジェクトがまだ保存されていないかを <code>new_record?</code>{' '}
            で確認し、保存されていなければ、第35章で使った <code>ActiveRecord::Rollback</code>{' '}
            を発生させます。この例外は呼び出し元に伝わらないので、失敗したことを画面に表示するには、別の方法で結果を返す必要があります。
          </p>
          <h3>Rubyのオブジェクトの値は元に戻らない</h3>
          <p>
            4通りのどの書き方でも、最後の <code>ticket.status</code> は <code>cancelled</code> です。
            <code>ROLLBACK</code>{' '}
            で元に戻るのは、データベースの行だけです。同じオブジェクトを使い続ける前に、<code>ticket.reload</code>{' '}
            でレコードを読み込み直します。
          </p>
          <Hint>
            データベースによって動作が違う点もあります。<code>BEGIN</code>{' '}
            を2回続けて実行すると、SQLiteでは2回目がエラーになりますが、MySQLでは1回目からの変更がコミットされてしまいます。コミットした後の{' '}
            <code>ROLLBACK</code>{' '}
            も、SQLiteではエラーになり、MySQLでは何も変えずに成功します。PostgreSQLでは、トランザクションの途中でSQLが失敗すると、ロールバックするまで次のSQLもエラーになります。
          </Hint>
          <Decision
            label="トランザクションの中の rescue"
            hint="コードレビューで、transaction のブロックの中に「rescue => e」と「logger.error(e)」を見つけました。どう修正しますか。"
            options={[
              [
                '例外をブロックの外に伝える',
                'ログに出力した後で raise を呼ぶか、rescue をブロックの外側に移します。どちらの場合も ROLLBACK が発行されます。',
                true,
              ],
              [
                'ログに出力しているので、このままでよい',
                '例外がブロックの外に伝わらないので、Railsは COMMIT を発行します。失敗するまでの変更がコミットされてしまいます。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>イベントを中止して全員の予約をキャンセルする</h2>
          <p>
            悪天候のため、イベントを中止することになりました。第12章で追加した <code>called_off_at</code>{' '}
            に中止した日時を保存し、予約中の3人を1人ずつキャンセルします。<code>cancel_by_host!</code>{' '}
            はこの章の最初の節で修正したので、1人分の予約と変更履歴は必ずそろって更新されます。
          </p>
          <CodeBlock title="app/models/event.rb" lang="rb" code={extractRegion(event, 'each')} />
          <p>
            ところが、予約番号2の予約は名前が空でした。名前を必須にする前に保存されたレコードです。バリデーションは更新するときにも実行されるので、キャンセルに失敗します。
          </p>
          {show('1人ずつコミットし、予約番号2で失敗した場合を見る', () =>
            setScope({ scope: 'each', blank: 2 }),
          )}
          <p>
            イベントは中止になり、予約番号1もキャンセルされました。しかし、予約番号2と3は予約中のままです。中止したイベントに、参加するつもりの人が2人残っています。
          </p>
          <p>
            「名前を修正して再実行する」を押すと、残った2人もキャンセルされます。この処理は予約中のレコードだけを対象にするので、続きから再開できます。
          </p>
          <h3>全員分を1つのトランザクションにまとめる</h3>
          <CodeBlock title="app/models/event.rb" lang="rb" code={extractRegion(event, 'whole')} />
          {show('全員分をまとめ、予約番号2で失敗した場合を見る', () =>
            setScope({ scope: 'whole', blank: 2 }),
          )}
          <p>
            イベントの中止も、予約番号1のキャンセルも元に戻りました。「発行されたSQL」の枠は1つだけで、開始したトランザクションも1つです。
            <code>cancel_by_host!</code> の中にも <code>transaction</code>{' '}
            がありますが、すでに始まっているトランザクションの一部として実行されます。内側のブロックが終わっても、コミットはされません。
          </p>
          <p>
            この処理でキャンセルするのは、実行したときに予約中だったレコードだけです。中止した後に届く申し込みも断れるように、第15章の{' '}
            <code>open_for_changes?</code> の条件を <code>{'called_off_at.nil? && now < closes_at'}</code>{' '}
            に変更します。
          </p>
          <h3>内側だけをロールバックする</h3>
          <p>
            外側のブロックで予約番号1を、内側のブロックで予約番号3をキャンセルし、内側で{' '}
            <code>ActiveRecord::Rollback</code>{' '}
            を発生させました。内側の <code>transaction</code> の書き方によって、残る変更が変わります。
          </p>
          <Rows
            label="内側のブロックでロールバックした結果"
            columns={['内側の書き方', '予約番号1', '予約番号3']}
            rows={commitData.nested.map((n) => [
              n.requires_new ? 'transaction(requires_new: true)' : 'transaction',
              ...n.rows.filter(([id]) => id !== 2).map(([, status]) => String(status)),
            ])}
          />
          <p>
            引数のない <code>transaction</code>{' '}
            では予約番号3の変更もコミットされました。内側のブロックが例外を処理するので、外側には失敗が伝わらないからです。
            <code>requires_new: true</code> を付けると、次のSQLが発行されます。
          </p>
          <CodeBlock title="requires_new: true を付けたときのSQL" lang="sql" code={savepoint} />
          <p>
            <code>SAVEPOINT</code> はトランザクションの途中にセーブポイントを設定するSQLです。
            <code>ROLLBACK TO SAVEPOINT</code>{' '}
            を実行すると、セーブポイントより後の変更だけを取り消せます。
          </p>
          <h3>トランザクションの範囲の決め方</h3>
          <p>
            複数の変更を1つのトランザクションにまとめるか、分けてコミットするかは、次の3つを確認して決めます。
          </p>
          <Rows
            label="トランザクションの範囲を決めるときに確認すること"
            columns={['確認すること', '範囲の決め方']}
            rows={[
              ['片方の変更だけが残ると、データの整合性が崩れるか', '崩れるなら、必ず1つのトランザクションにまとめる'],
              ['失敗したところから再開できるか', '再開できるなら、分けてコミットできる'],
              ['更新する行がどれだけあるか', '多いなら分ける。更新した行のロックは、コミットするまで解放されない'],
            ]}
          />
          <p>
            予約と変更履歴は、必ず1つのトランザクションで更新します。イベントの中止は、参加者が数十人なら全員分をまとめても短い時間で終わります。中止したイベントに予約が残る時間もなくせるので、ここでは全員分をまとめました。
          </p>
          <Decision
            label="1万人へのポイント付与"
            hint="会員1万人に100ポイントずつ付与する処理が、7,000人目で失敗しました。どの単位でコミットするように実装しておきますか。"
            options={[
              [
                '1人分のポイントと履歴を、まとめてコミットする',
                '原因を修正した後、履歴がない会員から再開できます。どのキャンペーンの付与かも履歴に保存し、二重に付与しないようにします。',
                true,
              ],
              [
                '1万人分をまとめてコミットする',
                '6,999人分もロールバックされ、最初からやり直しになります。実行中は更新した行のロックも増え続けます。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>キャンセルの通知メールをいつ送るか</h2>
          <p>
            主催者が予約をキャンセルしたら、本人にメールで通知することにしました。第31章ではコントローラーのコールバックを使いました。モデルにもコールバックがあり、保存や更新に合わせて呼び出すメソッドを登録できます。
          </p>
          <CodeBlock title="app/models/reservation.rb" lang="rb" code={extractRegion(notice, 'saving')} />
          <CodeBlock title="コールバックで呼び出すメソッド" lang="rb" code={extractRegion(notice, 'tell')} />
          <p>
            <code>saved_change_to_status?</code> は、今回の保存で <code>status</code> が変わったときに{' '}
            <code>true</code> を返します。<code>Notice.cancelled</code>{' '}
            は、本人にメールを送るために用意したメソッドです。
          </p>
          {show('UPDATEの直後に送り、履歴の保存に失敗した場合を見る', () =>
            setTiming({ timing: 'saving', result: 'blank' }),
          )}
          <p>
            メールを送った後で、変更履歴の保存に失敗しました。予約は元に戻りましたが、送ったメールは取り消せません。予約はまだ有効なのに、森さんには「キャンセルしました」と通知しています。
          </p>
          <p>
            <code>after_update</code> で登録したメソッドは、<code>UPDATE</code> の後、<code>COMMIT</code>{' '}
            の前に呼び出されます。「メールサーバーに接続できない」も試してください。今度はメールを送れなかっただけで、予約のキャンセルまで元に戻ります。
          </p>
          <h3>コミットの後に送る</h3>
          <CodeBlock title="app/models/reservation.rb" lang="rb" code={extractRegion(notice, 'committed')} />
          {show('COMMITの後に送り、履歴の保存に失敗した場合を見る', () =>
            setTiming({ timing: 'committed', result: 'blank' }),
          )}
          <p>
            変更履歴の保存に失敗したので、メールは送信されません。「外側の処理で失敗」でも同じです。イベントの中止のように別のトランザクションの中から呼び出したときは、一番外側の{' '}
            <code>COMMIT</code> が終わるまで、コールバックは呼び出されません。
          </p>
          <p>
            <code>saved_change_to_status?</code>{' '}
            で分かるのは、最後の保存での変更だけです。キャンセルした後、同じトランザクションの中でその予約をもう一度{' '}
            <code>update!</code> すると、メールは送信されません。変更は1回の <code>update!</code> にまとめます。
          </p>
          <Rows
            label="コールバックが呼び出されるタイミング"
            columns={['コールバック', '呼び出されるタイミング', '例外が発生した場合']}
            rows={[
              ['before_save', 'INSERTやUPDATEを発行する前', '保存されない'],
              ['after_save、after_update', 'SQLを発行した後、COMMITの前', '保存もロールバックされる'],
              ['after_commit、after_update_commit', 'COMMITの後', '保存した内容は残る'],
              ['after_rollback', 'ROLLBACKの後', '変更はすでに取り消されている'],
            ]}
          />
          <p>
            <code>after_save</code> の中で、条件を付けずに同じ予約を <code>update!</code> すると、保存するたびに{' '}
            <code>after_save</code> がもう一度呼び出されます。終わらないので、
            <code>SystemStackError</code>（stack level too deep）という例外が発生します。同じ行の値を整えるなら、
            <code>before_save</code> の中で代入します。
          </p>
          <h3>コミットの後にも失敗は起こる</h3>
          <p>コミットの後に送る実装でも、メールサーバーに接続できないことがあります。</p>
          {show('COMMITの後に、メールサーバーに接続できない場合を見る', () =>
            setTiming({ timing: 'committed', result: 'down' }),
          )}
          <p>
            予約のキャンセルはコミットされましたが、メールは届きません。例外は呼び出し元に伝わるので、そのままでは、キャンセルに成功したのにエラー画面が表示されます。
          </p>
          <p>
            メールの送信はデータベースのトランザクションでは取り消せません。キャンセルを先にコミットし、送信に失敗したら後から再送できるようにします。その方法は第55章と第56章で扱います。
          </p>
          <h3>ロールバックをRSpecでテストする</h3>
          <CodeBlock
            title="examples/commit/record_spec.rb（一部）"
            lang="rb"
            code={extractRegion(spec, 'rollback')}
          />
          <p>
            例外が発生したことだけをテストしても、理由のないキャンセルが残る問題は見つかりません。
            <code>reload</code>{' '}
            でレコードを読み込み直し、予約と変更履歴の両方が変わっていないことを確認します。
          </p>
          <Decision
            label="倉庫への出荷依頼"
            hint="注文を保存したら、倉庫のシステムに出荷依頼を送信します。送信した依頼は取り消せません。いつ送信しますか。"
            options={[
              [
                '注文を保存するトランザクションの中',
                '送信した後に注文の保存がロールバックされると、注文がないのに商品が出荷されます。倉庫のシステムからのレスポンスを待つ間、行ロックも解放されません。',
                false,
              ],
              [
                '注文をコミットした後',
                'コミットした注文だけを依頼できます。送信に失敗することもあるので、未送信の注文を検索して再送する仕組みも用意します。',
                true,
              ],
            ]}
          />
          <p>
            これで、1つの処理が途中で失敗しても、予約と変更履歴が食い違わないようになりました。次の節では、gemが変更履歴を保存しているアプリを調べます。
          </p>
        </>
        <>
          <h2>履歴にない取り消しを調べる</h2>
          <p>
            写真クラブの会員サイトで、小林さんの予約が取り消されていました。小林さんは取り消していないそうです。誰が取り消したのかを変更履歴で調べます。
          </p>
          <p>
            ところが、このアプリには変更履歴を追加するコードが見つかりません。Gemfileには{' '}
            <code>paper_trail</code>{' '}
            がありました。レコードを変更したときに、その内容を自動で保存するgemです。予約のモデルには{' '}
            <code>has_paper_trail</code> と書かれています。
          </p>
          <CodeBlock title="app/models/reservation.rb（会員サイト）" lang="rb" code={extractRegion(club, 'model')} />
          <p>
            この行で、前の節と同じようにモデルのコールバックが登録されます。コールバックは、予約を作成、更新、削除するたびに{' '}
            <code>versions</code> テーブルに1行追加します。
          </p>
          {show('画面から取り消した場合を見る', () => setTrail('screen'))}
          <p>
            <code>versions</code> の行は予約の <code>UPDATE</code>{' '}
            と同じトランザクションで追加されました。この章で書いた変更履歴と同じように、後の処理が失敗すると、予約の変更と一緒にロールバックされます。
          </p>
          <Rows
            label="versions の主なカラム"
            columns={['カラム', '保存される値']}
            rows={[
              ['item_type、item_id', '変更したレコードのモデル名とID'],
              ['event', '変更の種類。create、update、destroy など'],
              ['whodunnit', '変更した人。ログイン中の会員のIDなど'],
              ['object', '変更する前の、すべてのカラムの値。作成したときは NULL'],
              ['object_changes', '変更したカラムの、変更する前と後の値。このカラムがないアプリもある'],
            ]}
          />
          <p>
            1件の予約の履歴は <code>ticket.versions</code> で古い順に取得できます。<code>object</code>{' '}
            に入るのは変更する前の値です。取り消したときの行でも、<code>status</code> は{' '}
            <code>confirmed</code> になります。
          </p>
          <p>
            削除したレコードは <code>object</code> の値から作り直せます。<code>reify</code>{' '}
            はその値を入れたオブジェクトを返すメソッドです。
          </p>
          <CodeBlock title="削除した予約を、同じIDで保存する" lang="rb" code={extractRegion(clubWays, 'reify')} />
          <p>
            作り直されるのはこの予約だけです。一緒に削除した関連先のレコードは、関連先のモデルにも{' '}
            <code>has_paper_trail</code> があれば、同じ方法で1件ずつ戻せます。
          </p>
          <Hint>
            <code>object</code>{' '}
            の値は、第12章のロケールファイルと同じYAMLの形式で保存されます。YAMLから作れるオブジェクトのクラスは、安全のために制限されています。
            <code>reify</code> で <code>Psych::DisallowedClass</code> が発生したら、メッセージにあるクラスを{' '}
            <code>config.active_record.yaml_column_permitted_classes</code> に追加します。
          </Hint>
          <h3>変更した人が空欄になる理由</h3>
          <p>
            <code>whodunnit</code>{' '}
            は「誰がしたのか」という意味の英語です。値はコントローラーの次の行で決まります。
          </p>
          <CodeBlock
            title="app/controllers/application_controller.rb（会員サイト、一部）"
            lang="rb"
            code={extractRegion(club, 'who')}
          />
          <p>
            <code>before_action</code> に登録したメソッドが、リクエストのたびに <code>current_user</code>{' '}
            のIDを設定します。Railsコンソールで変更すると、このメソッドは呼び出されません。
          </p>
          {show('コンソールから取り消した場合を見る', () => setTrail('console'))}
          <p>
            <code>whodunnit</code> は <code>NULL</code>{' '}
            になりました。決まった時刻に動く処理など、リクエストを受け取らずに実行する処理でも同じです。こうした処理では{' '}
            <code>PaperTrail.request</code> で名前を指定します。
          </p>
          {show('コンソールで名前を指定した場合を見る', () => setTrail('named'))}
          <p>
            <code>whodunnit</code>{' '}
            に「田中」と保存されました。コンソールで作業した人の名前や、決まった時刻に動く処理の名前を指定しておけば、空欄になりません。
          </p>
          <h3>履歴に残らない変更</h3>
          <p>
            小林さんの予約の <code>versions</code>{' '}
            には申し込んだときの行しかありませんでした。コンソールで取り消したのなら、<code>whodunnit</code>{' '}
            が空欄の行が残るはずです。予約の <code>updated_at</code> も申し込んだ日時のままでした。
          </p>
          {show('update_allで取り消した場合を見る', () => setTrail('all'))}
          <p>
            小林さんの予約と同じ状態になりました。<code>update_all</code> は条件に合うすべての行を1つの{' '}
            <code>UPDATE</code>{' '}
            で更新するメソッドです。1件ずつモデルのオブジェクトを作らないので、コールバックは呼び出されません。
            <code>versions</code> の行は追加されず、<code>updated_at</code> も変わりません。
          </p>
          <p>コールバックを呼び出さない書き方は、ほかにもあります。</p>
          <Rows
            label="コールバックを呼び出さない書き方"
            columns={['書き方', '動作']}
            rows={[
              ['update_column、update_columns', '1件のレコードのカラムを更新する'],
              ['increment!、decrement!', '1件のレコードの数値を増やす、または減らす'],
              ['update_all', '条件に合う行をまとめて更新する'],
              ['delete', '1件のレコードを削除する'],
              ['delete_all', '条件に合う行をまとめて削除する'],
              ['insert_all、upsert_all', '複数の行をまとめて追加する。upsert_all は、同じキーの行があれば更新する'],
              ['直接実行したSQL', 'mysqlコマンドなどで変更する。Railsのコードは実行されない'],
            ]}
          />
          <p>これらの書き方をコードから検索しました。</p>
          <Shell code={String.raw`git grep -nE '(update|delete|insert|upsert)_all|update_column|crement!|\.delete' app lib`} />
          <p>見つかったのは、参加費の支払い期限を過ぎた予約を毎日午前2時に取り消す処理でした。</p>
          <CodeBlock title="支払い期限を過ぎた予約を取り消す" lang="rb" code={extractRegion(clubWays, 'expire')} />
          <p>
            <code>..Date.yesterday</code>{' '}
            は昨日までの日付を表す範囲です。小林さんは期限の6月10日に参加費を振り込んでいました。事務局が入金を登録したのは翌日の昼です。その日の午前2時には{' '}
            <code>paid_on</code> がまだ <code>NULL</code> だったので、予約が取り消されました。
          </p>
          <p>
            小林さんの予約を元に戻し、期限から3日たっても入金が登録されていない予約だけを取り消すように条件を変えます。履歴も残すために、1件ずつ{' '}
            <code>update!</code> で更新し、<code>whodunnit</code>{' '}
            には処理の名前を指定します。件数が多く、まとめて更新する必要がある場合は、取り消した予約の番号を同じトランザクションの中で別のテーブルに保存する方法もあります。
          </p>
          <h3>gemの履歴と自分で書く履歴の違い</h3>
          <Rows
            label="gemの履歴と自分で書く履歴の違い"
            columns={['比べること', 'PaperTrail', '予約サービスの booking_changes']}
            rows={[
              [
                '保存される変更',
                'コールバックを呼び出す、すべての変更',
                '履歴を追加するコードを書いた操作だけ',
              ],
              ['変更した理由', 'カラムを追加して値を渡さない限り、残らない', 'reason に保存し、必須にもできる'],
              ['保存される値', '変更する前の、すべてのカラムの値', '操作を調べるために選んだ値だけ'],
            ]}
          />
          <p>
            PaperTrailを使うと、操作が増えてもコードを書き足さずに履歴が残ります。ただし、分かるのは値が変わったことだけで、理由は残りません。会員サイトの{' '}
            <code>versions</code>{' '}
            はそのまま使います。予約の取り消しについては後から理由を聞かれるので、理由を保存するテーブルも追加することにしました。
          </p>
          <p>
            どちらの方法でも、履歴を残し始める前の変更は後から作れません。「過去の分も画面で見たい」と頼まれたら、いつからの履歴を見せられるかを先に伝えます。
          </p>
          <p>
            <code>versions</code> には、名前や備考の値も更新するたびに保存されます。残したくないカラムは{' '}
            <code>has_paper_trail skip: [:note]</code>{' '}
            のように指定します。第17章のように個人情報を消すときは、<code>versions</code>{' '}
            に残っている値も消します。
          </p>
          <p>
            同じ目的のgemに <code>audited</code> があります。モデルに <code>audited</code> と書くと、
            <code>audits</code> テーブルに履歴が保存されます。こちらもコールバックを使うので、
            <code>update_all</code> で変更すると履歴は残りません。
          </p>
          <Decision
            label="履歴のない在庫数の変更"
            hint="在庫数が昨日より20個減っていました。このアプリは在庫の変更を audited で保存していますが、昨日から今日までの履歴はありません。どうしますか。"
            options={[
              [
                'コールバックを呼び出さずに、在庫数を変える処理を探す',
                'decrement! を使うコードや、まとめて更新する処理、直接実行したSQLが候補です。どの処理が何のために減らしたかを確認してから、在庫数を直すかを決めます。',
                true,
              ],
              [
                '履歴がないので、在庫数を20個増やして元に戻す',
                '実際に20個出荷していたら、在庫数が合わなくなります。原因の処理が残っていれば、また履歴のないまま変わります。',
                false,
              ],
            ]}
          />
          <p>次の章では、2人の処理が重なる場合を調べます。</p>
        </>
      </Reading>
    </>
  )
}
