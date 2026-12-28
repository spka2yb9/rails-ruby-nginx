import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import { Hint, Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion } from '../../components/code'
import { Panel, usePanel } from '../../components/Lab'
import { Decision, Rows } from '../../components/Workshop'
import { cutOptions, missingFixed, outboxData, pickCut, searches, storeData, type Cut, type When } from '../../labs/notices/outbox'
import { CutLab, HaltLab, SearchLab, StoreLab, TimingLab, type CutView, type HaltView, type StoreView, type TimingView } from './OutboxLab'
import after from '../../../examples/outbox/after.rb?raw'
import claimFirst from '../../../examples/outbox/claim_first.rb?raw'
import deferred from '../../../examples/outbox/deferred.rb?raw'
import inside from '../../../examples/outbox/inside.rb?raw'
import message from '../../../examples/outbox/outbound_message.rb?raw'
import saved from '../../../examples/outbox/saved.rb?raw'
import sendFirst from '../../../examples/outbox/send_first.rb?raw'

const cutRow = (when: When, cut: Cut, seen: string) => {
  const { reservations, left, mails } = pickCut(when, cut)
  const label = cutOptions.find((c) => c.value === cut)!.label
  return [when === 'inside' ? 'コミットの前' : 'コミットの後', label, `${reservations}件`, `${left}件`, `${mails}通`, seen]
}

const retry = `failed = SolidQueue::FailedExecution.last
failed.exception_class # => "${storeData.stops.find((s) => s.stop === 'fetched')!.error!.class}"
failed.retry`

export function MessageOutbox({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [timing, setTiming] = useState<TimingView>({ version: 'inside', event: 'race' })
  const [cut, setCut] = useState<CutView>({ when: 'deferred', cut: 'after_commit' })
  const [halt, setHalt] = useState<HaltView>({ way: 'send_first', halt: 'after_commit' })
  const [store, setStore] = useState<StoreView>({ store: 'mysql', cut: 'after_commit' })
  const [code, setCode] = useState<string>(searches[0].sql)
  return (
    <>
      <Panel ref={panel}>
        {tab === 0 ? (
          <TimingLab view={timing} select={setTiming} />
        ) : tab === 1 ? (
          <CutLab view={cut} select={setCut} />
        ) : tab === 2 ? (
          <HaltLab view={halt} select={setHalt} />
        ) : tab === 3 ? (
          <StoreLab view={store} select={setStore} />
        ) : (
          <SearchLab code={code} change={setCode} />
        )}
      </Panel>
      <Reading id="56" tab={tab}>
        <>
          <h2>存在しない予約のジョブが、失敗を繰り返していた</h2>
          <p>
            Sidekiqのログに <code>ActiveRecord::RecordNotFound</code>{' '}
            が何度も出力されていました。ジョブの引数にある予約番号で検索しても、その予約は見つかりません。コードを調べると、どの申し込み経路でもメールの送信を忘れないように、<code>perform_later</code>{' '}
            の行が <code>BookingIntake</code> の中に移されていました。
          </p>
          <CodeBlock title="app/models/booking_intake.rb（修正前）" lang="rb" code={extractRegion(inside, 'intake')} />
          <p>
            第47章で <code>BookingIntake</code> に書いた確認と保存は、ここでは <code>event.reserve!</code>{' '}
            の1行にまとめ、<code>source</code> の保存を省略しています。予約の保存とジョブのエンキューが、1つの <code>transaction</code>{' '}
            ブロックに入っています。両方が一緒にコミットされるように見えますが、実際にはワーカーがジョブを実行するタイミングによって結果が変わりました。
          </p>
          {show('コミットの前に、ワーカーが実行した場合を見る', () => setTiming({ version: 'inside', event: 'race' }))}
          <p>
            「最初から」を押し、「次へ」で順に進めてください。ジョブをエンキューした時点では、予約はまだコミットされていません。ワーカーは別のコネクションでMySQLから予約を読み込むので、第39章で見たように、コミットされていない行は取得できません。その結果、
            <code>RecordNotFound</code> が発生しました。
          </p>
          <p>
            時間を置いてリトライしたときには、予約がコミットされていました。第55章の <code>discard_on</code>{' '}
            を設定していたら、1回目の失敗でジョブが破棄され、メールは送信されませんでした。
          </p>
          <h3>ロールバックしても残るジョブ</h3>
          <p>
            ログで失敗を繰り返していたのは、名簿のインポートでエンキューされたジョブでした。第48章では、1行でも誤りがあれば全員の予約をロールバックする方法を試しました。この方法では、誤りのある行が見つかる前に、先に予約した人のジョブがエンキューされます。
          </p>
          {show('名簿のインポートをロールバックした場合を見る', () => setTiming({ version: 'inside', event: 'rollback' }))}
          <p>
            <code>ROLLBACK</code>{' '}
            で元に戻るのはMySQLの行だけです。Redisに追加したジョブは残り、リトライのたびに存在しない予約を検索して失敗します。メールの本文を引数で渡していたら、受け付けていない予約の確認メールが届いていました。
          </p>
          <h3>外側にある別のトランザクション</h3>
          <p>そこで、エンキューする行を予約の保存の後に移しました。</p>
          <CodeBlock title="app/models/booking_intake.rb（修正の途中）" lang="rb" code={extractRegion(after, 'intake')} />
          {show('エンキューする行を後に移し、インポートをロールバックした場合を見る', () => setTiming({ version: 'after', event: 'rollback' }))}
          <p>
            今度も、ロールバックした予約のジョブが残りました。Webからの申し込みなら、この修正でコミットの後にエンキューできます。ところが、名簿のインポートでは <code>BookingIntake.call</code>{' '}
            全体が、インポートのトランザクションの中で呼び出されます。このメソッドだけを読んでも、外側にトランザクションがあるかどうかは分かりません。
          </p>
          <h3>コミットの後にエンキューする設定</h3>
          <p>Active Jobの設定を1行追加します。</p>
          <CodeBlock title="app/jobs/application_job.rb" lang="rb" code={extractRegion(deferred, 'job')} />
          {show('設定を追加し、インポートをロールバックした場合を見る', () => setTiming({ version: 'deferred', event: 'rollback' }))}
          <p>
            <code>perform_later</code>{' '}
            をブロックの中で呼び出しても、Railsは一番外側のトランザクションがコミットされるまでエンキューしません。ロールバックされた場合は、エンキューせずに終わります。「試す状況」の残りの2つにも切り替えて、コミットの後にエンキューされることを確認してください。
          </p>
          <p>
            第55章で見た、Sidekiqのクラスの <code>perform_async</code> とメールの <code>deliver_later</code>{' '}
            には、この設定は使われません。どちらのジョブも <code>ApplicationJob</code> を継承していないからです。
            <code>config/initializers/sidekiq.rb</code> に <code>Sidekiq.transactional_push!</code>{' '}
            と書くと、どちらもコミットの後にエンキューします。Rails 7.1までのアプリでは <code>after_commit_everywhere</code>{' '}
            というgemもインストールします。
          </p>
          <Hint>
            実行記録に使ったRails 8.1.2では、この設定のデフォルトは <code>{String(outboxData.default)}</code>{' '}
            でした。デフォルトはRailsのバージョンによって違うため、アプリで{' '}
            <code>bin/rails runner "puts ApplicationJob.enqueue_after_transaction_commit"</code>{' '}
            を実行して確認します。開発中の8.2で新しく作成するアプリでは、デフォルトが <code>true</code>{' '}
            に変わります。この設定が追加されたのはRails 7.2です。7.2では <code>true</code> の代わりに <code>:always</code>{' '}
            と書きます。
          </Hint>
          <Decision
            label="出荷指示の通知"
            hint="倉庫で、在庫数を減らして出荷指示を保存し、梱包の担当者に通知するジョブをエンキューします。レビューで、エンキューする行がトランザクションの中にあることに気づきました。どのように修正しますか。"
            options={[
              [
                'コミットの後にエンキューする設定にし、ロールバックした場合のテストを追加する',
                '呼び出し元が増えても、コミットの後にエンキューされます。外側のトランザクションをロールバックし、ジョブがエンキューされないことを確認するテストも書きます。',
                true,
              ],
              [
                'エンキューする行をブロックの後に移す',
                '現在の呼び出し方なら解決します。後から、この処理を別のトランザクションの中で呼び出すコードが追加されると、同じ問題が起こります。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>予約はあるのに、メールを送信した記録がない</h2>
          <p>
            設定を修正した翌週、青木さんから「確認メールが届かない」と連絡がありました。予約は確定しています。それなのに、Sidekiqのログにこの予約のジョブは1件もありません。青木さんが申し込んだ時刻に、サーバーのメモリ不足で、Pumaが強制終了されていました。
          </p>
          {show('コミットの直後に強制終了した場合を見る', () => setCut({ when: 'deferred', cut: 'after_commit' }))}
          <p>
            赤い線はプロセスが終了した位置を示します。MySQLで <code>COMMIT</code>{' '}
            が完了してからRedisにジョブを追加するまでの、わずかな間に終了しました。残ったのは予約だけで、エンキューするはずだったジョブの情報はどこにもありません。エラーのログも出力されません。
          </p>
          <h3>コミットより先にエンキューする場合</h3>
          <p>順番を入れ替えて、コミットの前にエンキューするとどうなるでしょうか。</p>
          {show('先にエンキューし、コミットの直前に強制終了した場合を見る', () => setCut({ when: 'inside', cut: 'before_commit' }))}
          <p>
            今度はジョブだけが残りました。予約はMySQLに、ジョブはRedisに保存します。別々のサーバーに書き込むので、両方を1つのトランザクションではコミットできません。どちらを先にしても、間でプロセスが終了すると片方だけが残ります。
          </p>
          <h3>ワーカーの強制終了による通知漏れ</h3>
          <p>エンキューできたジョブも最後まで実行されるとは限りません。ワーカーを途中で終了させます。</p>
          {show('ジョブを取り出した直後に強制終了した場合を見る', () => setCut({ when: 'deferred', cut: 'fetched' }))}
          <p>
            オープンソース版のSidekiqがジョブを取り出すと、Redisのキューからそのジョブが削除されます。処理の途中で <code>KILL</code>{' '}
            シグナルを受け取ってワーカーが終了したので、メモリ上にあったジョブも失われました。ワーカーを再起動しても、メールは送信されません。
          </p>
          <p>
            <code>KILL</code> はプロセスを強制終了するシグナルで、<code>kill -9</code>{' '}
            というコマンドで送信できます。受け取ったプロセスはジョブをキューに戻すような終了処理を実行できません。メモリが足りなくなったときに、Linuxがプロセスに送信することもあります。
          </p>
          <h3>ワーカーの停止による通知の重複</h3>
          <p>
            デプロイでワーカーを再起動するときは、<code>TERM</code>{' '}
            シグナルを送信して終了を指示します。Sidekiqは新しいジョブの取り出しをやめ、実行中のジョブが終わるのを待ちます。待つ時間の上限はデフォルトで25秒です。それでも終わらないジョブはキューに戻し、次に起動したワーカーが実行します。
          </p>
          {show('SMTPサーバーが受け付けた直後に停止した場合を見る', () => setCut({ when: 'deferred', cut: 'replied' }))}
          <p>
            SMTPサーバーは1通目を受け付けていましたが、レスポンスを返す前に、Sidekiqが待つ時間の上限に達しました。実行記録ではこの時間を4秒に短縮しています。キューに戻したジョブは最初から実行されるので、同じメールをもう1通送信しました。
          </p>
          <p>プロセスが終了した位置ごとに、残ったデータをまとめます。</p>
          <Rows
            label="プロセスが終了した位置と、残ったデータ"
            columns={['エンキューのタイミング', '終了した位置', '予約', '残ったジョブ', 'メール', '結果']}
            rows={[
              cutRow('inside', 'before_commit', '存在しない予約のジョブが残る'),
              cutRow('deferred', 'after_commit', '通知が漏れる'),
              cutRow('deferred', 'fetched', '通知が漏れる'),
              cutRow('deferred', 'replied', '通知が重複する'),
            ]}
          />
          <p>
            通知が漏れたのは、メールを送信する必要があるという記録がどこにも残っていないときでした。重複したのは、送信したことを記録する前に停止し、もう一度実行したときです。
          </p>
          <Decision
            label="ワーカーの停止方法"
            hint="図書館の予約システムで、デプロイのたびに kill -9 でワーカーを停止しています。すぐに停止するので、デプロイは早く終わります。どうしますか。"
            options={[
              [
                '早く終わるので、このまま続ける',
                'デプロイしたときに実行していたジョブは、毎回失われます。記録も残らないため、「予約した本が届いたというメールが来ない」と言われるまで気づけません。',
                false,
              ],
              [
                'TERMシグナルを送信し、実行中のジョブが終わるのを待つ',
                'デプロイは少し長くなりますが、実行中のジョブは最後まで実行されるか、キューに戻ります。戻ったジョブは最初から実行されるので、2回実行されても問題が起きないように実装しておきます。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>送信するメールの情報を、予約と一緒に保存する</h2>
          <p>
            予約をコミットした時点で、「予約番号2の確認メールを送信する。まだ送信していない」という内容の行がMySQLに残っていれば、後から通知漏れに気づけます。予約と同じMySQLに保存するなら、1つのトランザクションでコミットできます。そのために <code>outbound_messages</code>{' '}
            テーブルを作成しました。以降、このテーブルの行をメッセージと呼びます。
          </p>
          <CodeBlock title="db/migrate/20270601000000_create_outbound_messages.rb（テーブル定義の部分）" lang="rb" code={extractRegion(message, 'table')} />
          <CodeBlock title="app/models/booking_intake.rb" lang="rb" code={extractRegion(saved, 'intake')} />
          <p>
            予約からメッセージを追加できるように、<code>Reservation</code> に <code>has_many :outbound_messages</code>{' '}
            も書きました。<code>state</code> は送信の状態、<code>attempts</code> は送信を試みた回数です。<code>provider_id</code>{' '}
            は第57章で使います。予約番号と種類（<code>kind</code>
            ）の組にユニークインデックスを設定したので、同じ予約に同じ種類のメッセージは2行保存できません。このように、送信するメッセージを業務データと同じトランザクションで保存し、別の処理で後から送信する設計をアウトボックスパターンと呼びます。
          </p>
          <p>
            第51章では通知の処理を <code>BookingIntake</code>{' '}
            に書かないと決めました。ここで保存するのは、確認メールを送信する必要があるという記録だけです。文面は <code>ReservationMailer</code>{' '}
            に書いたままなので、変更しても受付処理を修正する必要はありません。上のコードでは省略していますが、案内サイトが通知するAPIからの申し込みでは、
            <code>source</code> を確認してメッセージを保存しないようにします。
          </p>
          <h3>未送信のメッセージの送信</h3>
          <p>
            送信するのは <code>DispatchMessagesJob</code> です。未送信の行をテーブルから検索し、順に送信します。
          </p>
          <CodeBlock title="app/jobs/dispatch_messages_job.rb（送信してから記録する）" lang="rb" code={extractRegion(sendFirst, 'job')} />
          <p>
            このジョブは、決めた時刻や間隔でコマンドを実行するcronなどを使って、1分ごとにエンキューします。ある回のジョブが失われても、次の回のジョブが同じ行を見つけて送信します。定期実行の設定は第59章で扱います。第55章で{' '}
            <code>ConfirmationJob</code> に書いた、予約のステータスの確認も、ここでは省略しました。第59章で、送信する条件に加えます。
          </p>
          {show('コミットの直後に強制終了した場合を見る', () => setHalt({ way: 'send_first', halt: 'after_commit' }))}
          <p>
            プロセスが終了したとき、送信したメールは0通ですが、<code>pending</code>{' '}
            の行が残っていました。ワーカーを再起動すると、この行を読み込んでメールを送信しています。前の節で漏れた通知が、今度は届きました。
          </p>
          <h3>送信してから記録する場合の重複</h3>
          <p>通知漏れは防げましたが、重複はどうでしょうか。</p>
          {show('メールを送信した直後に強制終了した場合を見る', () => setHalt({ way: 'send_first', halt: 'after_deliver' }))}
          <p>
            SMTPサーバーはメールを受け付けましたが、テーブルは <code>pending</code>{' '}
            のままでした。次に起動したワーカーは未送信と判断し、2通目を送信します。「2つのワーカーが同時に実行」に切り替えても2通になります。どちらのワーカーも送信する前に同じ行を読み込んだからです。
          </p>
          <h3>記録してから送信する方法</h3>
          <p>送信と記録の順番を入れ替えます。</p>
          <CodeBlock title="app/models/outbound_message.rb（一部）" lang="rb" code={extractRegion(claimFirst, 'claim')} />
          <CodeBlock title="app/jobs/dispatch_messages_job.rb（記録してから送信する）" lang="rb" code={extractRegion(claimFirst, 'job')} />
          <p>
            <code>claim</code> は <code>pending</code> の行を <code>unknown</code> に更新し、<code>attempts</code>{' '}
            を1増やします。<code>update_all</code>{' '}
            は更新した行数を返すので、1行を更新できたワーカーだけがメールを送信します。第41章の条件付きのUPDATEと同じ書き方です。
          </p>
          {show('2つのワーカーが同時に実行した場合を見る', () => setHalt({ way: 'claim_first', halt: 'together' }))}
          <p>送信したメールは1通だけでした。では、送信の直前と直後に強制終了します。</p>
          {show('記録した後、送信の直前に強制終了した場合を見る', () => setHalt({ way: 'claim_first', halt: 'before_deliver' }))}
          <p>
            「メールを送信した直後に終了」にも切り替えてください。どちらの場合もテーブルには <code>unknown</code>{' '}
            が残りますが、片方は送信しておらず、もう片方は送信しています。Railsの記録だけでは区別できないため、自動では再送しません。
          </p>
          <p>
            <code>state</code> の値は次の4つになりました。<code>failed</code>{' '}
            は第57章で配信サービスのエラーを処理するときに設定します。
          </p>
          <Rows
            label="メッセージの状態"
            columns={['state', '意味', '次の対応']}
            rows={[
              ['pending', 'まだ送信を始めていない', '定期実行のジョブが送信する'],
              ['sent', 'SMTPサーバーが受け付けた', '何もしない'],
              ['unknown', '送信を始めたが、結果を確認していない', 'SMTPサーバーのログと照合する'],
              ['failed', '拒否され、再送しても受け付けられない', '宛先を修正するか、別の方法で連絡する'],
            ]}
          />
          <p>
            メールの送信とMySQLへの記録も、1つのトランザクションにはまとめられません。間でプロセスが終了したときに、通知が重複するか、確認の作業が残るかのどちらかを選びます。予約確認メールは、2通届いても参加者はあまり困りません。料金の請求なら、確認してから進めます。結果が分からない通知の調べ方も学ぶため、この後は、記録してから送信するコードを使います。
          </p>
          <Decision
            label="発注書のメール"
            hint="倉庫から取引先に、発注書をメールで送信します。同じ発注書が2通届くと、取引先は2回の注文だと判断します。送信と記録を、どちらの順番で実行しますか。"
            options={[
              [
                '記録してから送信する',
                '途中で終了しても、2通目を自動で送ることはありません。発注書は unknown のまま残り、担当者が取引先に届いたかどうかを確認するまで、発注は進みません。毎日 unknown を確認する人も決めておきます。',
                true,
              ],
              [
                '送信してから記録する',
                '送信した直後にプロセスが終了すると、次の実行で2通目を送信します。2通届いても1回の注文として扱ってもらうには、発注番号を記載し、取引先と取り決めておく必要があります。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>ジョブもMySQLに保存すれば、通知は漏れないのか</h2>
          <p>
            アウトボックスパターンの変更をレビューに出すと、「ジョブをMySQLに保存すれば、<code>outbound_messages</code>{' '}
            は要らないのではありませんか」と質問されました。
          </p>
          <p>
            ジョブをデータベースのテーブルに保存するソフトウェアに、Solid Queueがあります。Rails 8で新しく作成するアプリでは、本番環境のデフォルトです。以前からあるDelayed Jobというgemも、ジョブをテーブルに保存します。Active Jobから使うので、ジョブのクラスを書き換える必要はなく、エンキューする先の設定だけを変えます。
          </p>
          <CodeBlock title="config/environments/production.rb" lang="rb" code="config.active_job.queue_adapter = :solid_queue" />
          <p>
            予約と同じデータベースに保存するように設定し、最初の節で追加した <code>enqueue_after_transaction_commit</code>{' '}
            の行を外します。最初の節の <code>BookingIntake</code> で1件予約すると、次のSQLが実行されました。
          </p>
          <CodeBlock title="予約とエンキューのSQL（一部）" lang="sql" code={storeData.enqueued.join('\n')} />
          <p>
            予約とジョブが1つのトランザクションに入りました。Redisに保存する場合は、エンキューの順番をどちらにしても、片方だけが残る位置がありました。どちらもMySQLに保存すれば、両方がコミットされるか、両方がロールバックされるかのどちらかです。
          </p>
          {show('MySQLに保存し、コミットの直後に強制終了した場合を見る', () => setStore({ store: 'mysql', cut: 'after_commit' }))}
          <p>
            ワーカーを起動すると、残っていたジョブがメールを送信しました。Solid Queueのワーカーは <code>bin/jobs</code>{' '}
            で起動します。保存先を「Redis（Sidekiq）」に切り替えると、同じ位置で通知が漏れます。
          </p>
          <h3>実行中に強制終了したジョブ</h3>
          <p>Solid Queueのワーカーはデフォルトでは0.1秒ごとに次のSQLを実行し、実行を待つジョブを探します。</p>
          <CodeBlock title="ワーカーがジョブを探すSQL" lang="sql" code={storeData.fetch.replace(/ (FROM|WHERE|ORDER BY|LIMIT|FOR UPDATE)/g, '\n$1')} />
          <p>
            <code>SKIP LOCKED</code>{' '}
            は、ほかのワーカーがロックしている行を待たずに飛ばす指定です。ワーカーを増やしても、それぞれが別のジョブを取り出せます。取り出したジョブは終わるまで <code>solid_queue_claimed_executions</code>{' '}
            テーブルに記録されます。
          </p>
          {show('MySQLに保存し、ジョブを取り出した直後に強制終了した場合を見る', () => setStore({ store: 'mysql', cut: 'fetched' }))}
          <p>
            ワーカーと一緒に失われたRedisのジョブと違い、失敗したジョブとして残りました。ただし、自動では再実行されません。ジョブがメモリを使いすぎてプロセスが終了していた場合、再実行すると次のワーカーも終了してしまうからです。担当者が原因を調べ、必要なら再実行します。
          </p>
          <CodeBlock title="失敗したジョブを調べ、再実行する（Railsコンソール）" lang="rb" code={retry} />
          <p>
            例外が発生したジョブも、失敗したジョブとして残ります。Sidekiqは時間を置いて自動でリトライしますが、Solid Queueにこの機能はありません。リトライする例外と回数は、第57章で使う <code>retry_on</code>{' '}
            でジョブのクラスに書きます。
          </p>
          <h3>送信の状態の記録</h3>
          {show('MySQLに保存し、SMTPサーバーが受け付けた直後に停止した場合を見る', () => setStore({ store: 'mysql', cut: 'replied' }))}
          <p>
            停止を指示してから{storeData.shutdown_timeout}秒たっても終わらないジョブは、実行を待つジョブに戻ります。次に起動したワーカーが最初から実行し、同じメールを2通送信しました。ジョブをMySQLに保存しても、メールの送信とは1つのトランザクションにまとめられません。
          </p>
          <p>
            ジョブのテーブルから分かるのは、ジョブが終わったかどうかです。<code>outbound_messages</code>{' '}
            には「送信を始めたが、結果を確認していない」という状態もあり、SMTPサーバーのログと照合する対象を選べます。質問には「エンキュー漏れはなくせます。送信した結果を照合するために、<code>outbound_messages</code>{' '}
            は残します」と答えました。
          </p>
          <h3>保存先の比較</h3>
          <Rows
            label="ジョブの保存先による違い"
            columns={['比べる点', 'Redis（Sidekiq）', 'MySQL（Solid Queue）']}
            rows={[
              ['予約と同じトランザクション', '入れられない', '同じデータベースに保存すれば入る'],
              ['実行中に強制終了したジョブ', '失われる（オープンソース版）', '失敗したジョブとして残る'],
              ['例外が発生したジョブ', '自動でリトライする', 'retry_on に書いた場合だけリトライする'],
              ['追加で運用するサーバー', 'Redis', 'なし'],
              ['1件のジョブで増えるMySQLへの書き込み', 'なし', `${storeData.writes.enqueue.length + storeData.writes.perform.length}回`],
            ]}
          />
          <p>
            SidekiqとRedisを問題なく運用しているサービスなら、急いで変更する理由はありません。MySQLへの書き込みがすでに多いサービスでは、ジョブの分だけ負荷が増えます。新しく作る小さなサービスなら、運用するサーバーを増やさずに済むことが利点です。
          </p>
          <Hint>
            Solid Queueのデフォルトの設定では、ジョブを予約とは別のデータベースに保存します。その場合は1つのトランザクションに入らないので、コミットの後にエンキューする設定に戻します。同じデータベースに保存することを前提にしたコードは、後から保存先を分けると通知が漏れるようになります。前提を設計の記録に残してください。
          </Hint>
          <Decision
            label="備品の申請システム"
            hint="社内の備品を申請するシステムを、Rails 8で新しく作ります。サーバーは1台で、データはMySQLに保存します。承認の依頼などを通知するジョブは、1日に200件ほどです。ジョブの保存先をどちらにしますか。"
            options={[
              [
                'MySQL（Solid Queue）にする',
                '1日200件なら、MySQLへの書き込みはほとんど増えません。バックアップの対象も増えずに済みます。失敗したジョブを毎日確認する人と、リトライする例外を決めておきます。',
                true,
              ],
              [
                'Redis（Sidekiq）にする',
                '1日200件のジョブのために、Redisの更新、監視、データの保存方法も決めることになります。ほかのサービスですでにSidekiqを使っているなら、監視や障害対応の手順をそのまま使えるので、選ぶ理由になります。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>これまでの予約から、通知漏れを探す</h2>
          <p>
            <code>outbound_messages</code>{' '}
            テーブルを作成したので、問い合わせが来る前に通知漏れを探せます。実習のSQLはブラウザの中のSQLiteで実際に実行されます。テーブルのデータは教材用で、現在の日時は2027年6月3日12時とします。
          </p>
          <h3>メッセージのない予約</h3>
          <p>
            まず、予約だけがあり、メッセージのない行を検索します。<code>LEFT JOIN</code>{' '}
            では結合する相手のない行も結果に残り、相手のカラムは <code>NULL</code> になります。その行だけを <code>WHERE</code>{' '}
            で選びます。
          </p>
          {show('メッセージのない予約を検索するSQLを表示する', () => setCode(searches[0].sql))}
          <p>
            「SQLを実行」を押すと、予約番号3と5が表示されます。予約番号3はキャンセル済みなので、今から「予約を受け付けました」と通知する必要はありません。
          </p>
          {show('予約中だけに絞り込むSQLを表示する', () => setCode(missingFixed))}
          <p>
            もう一度「SQLを実行」を押すと、残るのは予約番号5だけです。この予約は、担当者がRailsコンソールから <code>event.reserve!</code>{' '}
            を直接呼び出して追加していました。<code>BookingIntake</code>{' '}
            を使わなければ、メッセージは保存されません。テーブルを用意しても、別の経路で予約を追加すると通知は漏れます。Railsでは第46章の <code>where.missing</code> で同じ予約を検索できます。
          </p>
          <CodeBlock title="Railsでの書き方" lang="rb" code="Reservation.confirmed.where.missing(:outbound_messages)" />
          <p>
            業務のアプリでは、APIからの予約を <code>where.not(source: "api")</code>{' '}
            で除きます。案内サイトが通知するので、メッセージを保存していないからです。
          </p>
          <h3>送信されないまま残っているメッセージ</h3>
          <p>
            次に、作成してから1時間たっても <code>pending</code> の行を検索します。SQLiteの <code>datetime</code>{' '}
            は2番目の引数に <code>'-1 hour'</code> を渡すと、1時間前の日時を返します。
          </p>
          {show('1時間以上送信されていないメッセージを検索するSQLを表示する', () => setCode(searches[1].sql))}
          <p>
            「SQLを実行」を押すと、前日の14時5分に作成した、IDが3のメッセージが見つかります。IDが4のメッセージは2分前に作成したばかりなので、表示されません。この例では、1分ごとに実行されるはずのジョブが、前日の14時から停止していました。メッセージは残っているので、ジョブを再開すれば古い順に送信されます。
          </p>
          <h3>送信結果が不明なメッセージ</h3>
          <p>
            <code>unknown</code> は、送信を始めた後の結果が分からない行です。
          </p>
          {show('送信結果が不明なメッセージを検索するSQLを表示する', () => setCode(searches[2].sql))}
          <p>
            「SQLを実行」を押すと、青木さんの行が表示されます。第54章の手順で、SMTPサーバーのログに同じ宛先と時刻のメールがあるかを調べます。受け付けた記録があれば <code>sent</code>{' '}
            に、なければ <code>pending</code> に変更します。変更した人と理由も記録します。
          </p>
          <p>「状態ごとの件数」も実行してみてください。毎朝この件数を確認すれば、送信が停止していることや、結果の確認が残っていることに気づけます。</p>
          <Decision
            label="過去の予約"
            hint="outbound_messages テーブルを作成する前の予約が3,000件あります。先ほどのSQLを本番環境で実行すると、すべて「メッセージのない予約」として表示されました。どうしますか。"
            options={[
              [
                '3,000件すべてにメッセージを追加する',
                '終了したイベントの参加者にも「予約を受け付けました」というメールが届きます。1分ごとのジョブがまとめて送信するので、停止する時間もほとんどありません。',
                false,
              ],
              [
                '開催前で予約中の行に絞り、テーブルを作成した日より後だけを調べる',
                '本当に通知が漏れた予約だけが残ります。追加する前に、件数と宛先の一部を別の人に確認してもらい、1件送信してから残りを追加します。',
                true,
              ],
            ]}
          />
          <p>
            漏れた通知を見つけて再送できるようになりました。ただし、<code>unknown</code>{' '}
            の行を再送すると、2通目になるかもしれません。再送しても重複させない方法は次の章で調べます。
          </p>
        </>
      </Reading>
    </>
  )
}
