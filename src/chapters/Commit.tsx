import { useRef, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import type { ChapterProps } from '../desk'
import { Hint, Reading } from '../components/Lesson'
import { CodeBlock, extractRegion } from '../components/code'
import { Decision, Rows } from '../components/Workshop'
import { commitData } from '../labs/commit'
import { tidy } from '../labs/timeline'
import {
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

const savepoint = commitData.nested.find((n) => n.requires_new)!.sql.map(tidy).join('\n')

export function Commit({ tab }: ChapterProps) {
  const lab = useRef<HTMLDivElement>(null)
  const [stop, setStop] = useState<StopView>({ kind: 'loose', blank: true })
  const [scope, setScope] = useState<ScopeView>({ scope: 'each', blank: 2 })
  const [timing, setTiming] = useState<NoticeView>({ timing: 'saving', result: 'blank' })
  function show(label: string, action?: () => void) {
    return (
      <button
        onClick={() => {
          action?.()
          lab.current?.focus({ preventScroll: true })
          lab.current?.scrollIntoView({ block: 'start' })
        }}
      >
        {label}
        <ChevronRight size={16} />
      </button>
    )
  }
  return (
    <>
      <div className="server-panel" ref={lab} tabIndex={-1}>
        {tab === 0 ? (
          <StopLab view={stop} select={setStop} />
        ) : tab === 1 ? (
          <TxLab />
        ) : tab === 2 ? (
          <ScopeLab view={scope} select={setScope} />
        ) : (
          <NoticeLab view={timing} select={setTiming} />
        )}
      </div>
      <Reading id="33" tab={tab}>
        <>
          <h2>理由のないキャンセルが残った</h2>
          <p>
            参加者から電話で連絡を受けたときに、主催者が代わりに予約をキャンセルできる機能を追加しました。予約のステータスを更新し、キャンセルの理由を変更履歴に保存します。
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
            が実行されています。<code>COMMIT</code>{' '}
            はそれまでの変更を確定するSQLです。これを実行することをコミットと呼びます。
          </p>
          <h3>保存するたびにコミットしていた</h3>
          <p>
            Railsの <code>update!</code> や <code>create!</code> を単独で呼ぶと、それぞれが <code>BEGIN</code> から{' '}
            <code>COMMIT</code>{' '}
            までを発行します。この間の変更は、まとめて確定するか、まとめて取り消すかのどちらかです。第15章で使ったトランザクションは、この単位のことです。SQLでは{' '}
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
            の後の変更を取り消すSQLです。これを実行することをロールバックと呼びます。どこで中断しても、残るのは「キャンセル前の予約」か「キャンセルした予約と理由」のどちらかになります。
          </p>
          <Hint>
            アプリケーションとデータベースの接続をコネクションと呼びます。「このコネクションで読み取れる行」は、変更中のトランザクション自身が読み取った内容です。コミットするまで、ほかのコネクションでは通常、変更前の内容が読み取られます。詳しくは第35章で調べます。
          </Hint>
          <Decision
            label="在庫数と出荷履歴の更新"
            hint="商品を出荷するときに、在庫数を1減らし、出荷履歴を1件追加します。どのようにコミットしますか。"
            options={[
              [
                '在庫数を減らしたら、先にコミットする',
                '出荷履歴の保存に失敗すると、在庫数だけが減ります。数が合わない原因を後から調べることになります。',
              ],
              [
                '在庫数と出荷履歴を、1つのトランザクションで更新する',
                'どちらかに失敗すれば、在庫数も元に戻ります。在庫数が減っていれば、必ず出荷履歴もあります。',
              ],
            ]}
          />
        </>
        <>
          <h2>SQLを1つずつ実行してコミットとロールバックを試す</h2>
          <p>
            トランザクションはデータベースの機能なので、Railsを使わなくても試せます。上の画面のボタンを押すと、入力欄にSQLが入ります。次の順にボタンを選び、そのたびに「SQLを実行」を押してください。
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
            Railsの <code>transaction</code> は、ブロックの外に例外が伝わると <code>ROLLBACK</code>{' '}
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
            で確認し、保存されていなければ <code>ActiveRecord::Rollback</code>{' '}
            を発生させます。これはトランザクションをロールバックするための例外です。<code>ROLLBACK</code>{' '}
            を発行した後にRailsの内部で処理されるので、呼び出し元には伝わりません。失敗したことを画面に表示するには、別の方法で結果を返す必要があります。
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
                'ログに出力しているので、このままでよい',
                '例外がブロックの外に伝わらないので、Railsは COMMIT を発行します。失敗するまでの変更がコミットされてしまいます。',
              ],
              [
                '例外をブロックの外に伝える',
                'ログに出力した後で raise を呼ぶか、rescue をブロックの外側に移します。どちらの場合も ROLLBACK が発行されます。',
              ],
            ]}
          />
        </>
        <>
          <h2>イベントを中止して全員の予約をキャンセルする</h2>
          <p>
            悪天候のため、イベントを中止することになりました。イベントに中止した日時を保存し、予約中の3人を1人ずつキャンセルします。
            <code>cancel_by_host!</code>{' '}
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
                '1万人分をまとめてコミットする',
                '6,999人分もロールバックされ、最初からやり直しになります。実行中は更新した行のロックも増え続けます。',
              ],
              [
                '1人分のポイントと履歴を、まとめてコミットする',
                '原因を修正した後、履歴がない会員から再開できます。どのキャンペーンの付与かも履歴に保存し、二重に付与しないようにします。',
              ],
            ]}
          />
        </>
        <>
          <h2>キャンセルの通知メールをいつ送るか</h2>
          <p>
            主催者が予約をキャンセルしたら、本人にメールで通知することにしました。第29章ではコントローラーのコールバックを使いました。モデルにもコールバックがあり、保存や更新に合わせて呼び出すメソッドを登録できます。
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
          <h3>コミットの後にも失敗は起こる</h3>
          <p>コミットの後に送る実装でも、メールサーバーに接続できないことがあります。</p>
          {show('COMMITの後に、メールサーバーに接続できない場合を見る', () =>
            setTiming({ timing: 'committed', result: 'down' }),
          )}
          <p>
            予約のキャンセルはコミットされましたが、メールは届きません。例外は呼び出し元に伝わるので、そのままでは、キャンセルに成功したのにエラー画面が表示されます。
          </p>
          <p>
            メールの送信はデータベースのトランザクションでは取り消せません。キャンセルを先にコミットし、送信に失敗したら後から再送できるようにします。その方法は第43章と第44章で扱います。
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
          <p>
            これで、1つの処理が途中で失敗しても、予約と変更履歴が食い違わないようになりました。次の章では、2人の処理が重なる場合を調べます。
          </p>
          <Decision
            label="倉庫への出荷依頼"
            hint="注文を保存したら、倉庫のシステムに出荷依頼を送信します。送信した依頼は取り消せません。いつ送信しますか。"
            options={[
              [
                '注文を保存するトランザクションの中',
                '送信した後に注文の保存がロールバックされると、注文がないのに商品が出荷されます。倉庫のシステムからのレスポンスを待つ間、行ロックも解放されません。',
              ],
              [
                '注文をコミットした後',
                'コミットした注文だけを依頼できます。送信に失敗することもあるので、未送信の注文を検索して再送する仕組みも用意します。',
              ],
            ]}
          />
        </>
      </Reading>
    </>
  )
}
