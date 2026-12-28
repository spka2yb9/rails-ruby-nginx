import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import { Hint, Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion } from '../../components/code'
import { Panel, usePanel } from '../../components/Lab'
import { Decision, Rows } from '../../components/Workshop'
import { cutPointOptions, pickCutPoint, requestData, told, waits, type CutPoint } from '../../labs/notices/idempotency'
import { CutPointLab, DeliveryLab, PaceLab, ResendLab, type DeliveryView, type PaceView, type ResendView } from './IdempotencyLab'
import controller from '../../../examples/idempotency/api_reservations_controller.rb?raw'
import delivery from '../../../examples/idempotency/delivery_service.rb?raw'
import dispatch from '../../../examples/idempotency/dispatch.rb?raw'
import requestKey from '../../../examples/idempotency/request_key.rb?raw'

const says: Record<CutPoint, string> = {
  none: '予約は確定した',
  full: '満席のため、予約はない',
  closed: 'リクエストは届いていない。予約はない',
  before: '分からない',
  after: '分からない',
  slow: '分からない',
}

export function ResendSafely({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [cut, setCut] = useState<CutPoint>('after')
  const [resend, setResend] = useState<ResendView>({ key: 'none', scene: 'lost' })
  const [pace, setPace] = useState<PaceView>({ pace: 'fixed', outage: '120' })
  const [trouble, setTrouble] = useState<DeliveryView>({ scene: 'after', action: 'blind' })
  return (
    <>
      <Panel ref={panel}>
        {tab === 0 ? (
          <CutPointLab cut={cut} select={setCut} />
        ) : tab === 1 ? (
          <ResendLab view={resend} select={setResend} />
        ) : tab === 2 ? (
          <PaceLab view={pace} select={setPace} />
        ) : (
          <DeliveryLab view={trouble} select={setTrouble} />
        )}
      </Panel>
      <Reading id="57" tab={tab}>
        <>
          <h2>「申し込めませんでした」と表示されたのに、名簿に名前があった</h2>
          <p>
            市民講座の案内サイトから申し込んだ伊藤さんに、「申し込めませんでした」という画面が表示されました。ところが、主催者の名簿には伊藤さんの予約があります。案内サイトは第49章で作成したAPIを使って、予約サービスに申し込みを送信しています。
          </p>
          {show('レスポンスが届く前に、接続が切れた場合を見る', () => setCut('after'))}
          <p>
            「最初から」を押し、「次へ」で順に進めてください。予約サービスは予約を確定し、レスポンスも返しました。しかし、レスポンスが案内サイトに届く前に、接続が切れています。案内サイトでは <code>{told('after')}</code>{' '}
            という例外が発生したので、失敗だと判断しました。
          </p>
          <h3>例外だけでは分からない予約の有無</h3>
          <p>今度は、リクエストが予約サービスに届く前に接続を切断します。</p>
          {show('リクエストが届く前に、接続が切れた場合を見る', () => setCut('before'))}
          <p>
            予約テーブルは0件ですが、案内サイトで発生した例外は同じ <code>{told('before')}</code>{' '}
            でした。リクエストを送信した側で分かるのは、レスポンスが届かないまま接続が切れたことだけです。
          </p>
          {show('レスポンスが遅く、タイムアウトした場合を見る', () => setCut('slow'))}
          <p>
            案内サイトがタイムアウトしても、予約サービスは処理を続けます。ここではタイムアウトを1秒に設定しました。<code>{told('slow')}</code>{' '}
            が発生した後も、予約は残っています。設定しなければ、Rubyの <code>Net::HTTP</code> はレスポンスを60秒待ちます。
          </p>
          <p>
            満席のエラーが返った場合と、接続できなかった場合も加えて、案内サイトの記録と予約の有無を比べます。
          </p>
          <Rows
            label="通信の状況と、残った記録"
            columns={['通信の状況', '案内サイトの記録', '予約テーブル', '案内サイトの記録から分かること']}
            rows={cutPointOptions.map(({ value, label }) => [label, told(value), `${pickCutPoint(value).reservations}件`, says[value]])}
          />
          <p>
            通信の結果には成功と失敗のほかに、「分からない」という3つ目の場合があります。案内サイトの画面にも「予約できたかどうかを確認しています。結果が出るまで、もう一度申し込まずにお待ちください」という文を追加しました。
          </p>
          <Hint>
            <code>Net::HTTP</code> は <code>GET</code> や <code>PUT</code>{' '}
            の途中で接続が切れると、自動で1回だけリトライします。<code>POST</code>{' '}
            はリトライしません。同じ内容を2回処理すると、結果が変わる可能性があるからです。
          </Hint>
          <Decision
            label="出荷依頼のタイムアウト"
            hint="通販サイトから倉庫に出荷を依頼するリクエストを送信し、タイムアウトしました。依頼のボタンを押した担当者の画面に、何と表示しますか。"
            options={[
              [
                '「倉庫で受け付けたかどうかを確認しています」',
                '担当者はもう一度押さずに待てます。どの依頼を確認するのかが分かるように、注文番号と送信した時刻を保存しておきます。',
                true,
              ],
              [
                '「依頼できませんでした。もう一度押してください」',
                '倉庫では1回目の依頼を受け付けているかもしれません。担当者がもう一度押すと、同じ商品が2回出荷されます。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>リトライしたら、「予約済み」のエラーが返った</h2>
          <p>
            結果が分からないときも、通信が復旧した後にもう一度リクエストを送信すれば、レスポンスを受け取れます。ただし、1回目が処理されていたら、予約サービスには同じ申し込みが2回届くことになります。
          </p>
          {show('1回目と同じリクエストをそのまま送信した場合を見る', () => setResend({ key: 'none', scene: 'lost' }))}
          <p>
            第38章で追加したユニーク制約によって、予約は1件のままでした。それでも、案内サイトに返ったのは <code>already_booked</code>{' '}
            です。ほかの申し込み経路で先に予約していたのか、1回目のリクエストが成功していたのかを区別できません。予約番号も分からないままです。
          </p>
          {show('予約をキャンセルした後に、リトライが届いた場合を見る', () => setResend({ key: 'none', scene: 'cancelled' }))}
          <p>
            ユニーク制約だけでは防げない場合もあります。案内サイトがリトライするまでの間に、伊藤さんは予約をキャンセルしていました。キャンセルした人は予約中ではないので、リトライを新しい申し込みとして受け付けています。画面の「1回目のレスポンス」は予約サービスが返したもので、案内サイトには届かなかったものとします。
          </p>
          <h3>Idempotency-Keyヘッダー</h3>
          <p>
            2枚の注文書に同じ注文番号が書いてあれば、受け取った人は1回の注文だと分かります。APIでも、リトライだと判定するためのキーをリクエストに付けます。よく使われるのは <code>Idempotency-Key</code>{' '}
            というHTTPヘッダーで、このキーを冪等（べきとう）キーと呼びます。
          </p>
          <CodeBlock
            title="案内サイトが送信するリクエスト（一部）"
            lang="txt"
            code={
              'POST /api/v1/events/7/reservations\nIdempotency-Key: "8e03978e-40d5-43e8-bc93-6894a57f9324"\n\n{"reservation":{"email":"ito@example.test","name":"伊藤"}}'
            }
          />
          <p>
            同じリクエストを何度処理しても、1回だけ処理したときと同じ結果になる性質を冪等性と呼びます。「ステータスをキャンセル済みにする」処理は2回実行しても結果が同じですが、「予約を1件追加する」処理は2回実行すると2件になります。そこで、冪等キーで重複を判定し、2回目には予約を追加しないようにします。
          </p>
          <h3>冪等キーを保存するテーブル</h3>
          <p>予約サービスに、冪等キーを保存するテーブルを追加しました。</p>
          <CodeBlock title="db/migrate/20270607000000_create_request_keys.rb（テーブル定義の部分）" lang="rb" code={extractRegion(requestKey, 'table')} />
          <CodeBlock title="app/models/request_key.rb" lang="rb" code={extractRegion(requestKey, 'model')} />
          <p>
            冪等キーの行を先に追加し、続けて予約を保存して、同じトランザクションでコミットします。予約を保存する処理はブロックで受け取り、
            <code>yield</code> で実行します。<code>status</code>{' '}
            は1回目に返すステータスコードで、2回目にも同じ値を返すために保存します。
          </p>
          <p>
            2回目のリクエストで同じキーの行を追加しようとすると、<code>api_client_id</code>{' '}
            とキーの組に設定したユニークインデックスによって、重複のエラーになります。そのときは保存済みの行を読み込み、1回目の予約を返します。同時に届いた場合も、MySQLが2回目の <code>INSERT</code>{' '}
            を待たせるので、1回目がコミットされてから判定できます。<code>|| raise</code>{' '}
            は第38章と同じ書き方で、キーの行が見つからなければ、元の例外を呼び出し元に伝えます。
          </p>
          <CodeBlock title="app/controllers/api/v1/reservations_controller.rb" lang="rb" code={extractRegion(controller, 'create')} />
          <p>
            <code>book</code> は予約の受付処理を呼び出すメソッド、<code>render_reservation</code>{' '}
            は予約をJSONで返すメソッドです。どちらも第49章で <code>create</code> に書いた処理を切り出したものです。
          </p>
          {show('同じキーを付けてリトライした場合を見る', () => setResend({ key: 'same', scene: 'lost' }))}
          <p>
            2回目にも予約番号1が返りました。「本人がキャンセルした後にリトライ」に切り替えると、新しい予約は追加せず、予約番号1が今はキャンセル済みであることを返します。
          </p>
          <h3>同じキーで内容が違うリクエスト</h3>
          <p>案内サイトの不具合で、伊藤さんの申し込みに使ったキーを、青木さんの申し込みにも付けてしまった場合です。</p>
          {show('同じキーで、別の人の内容を送信した場合を見る', () => setResend({ key: 'same', scene: 'changed' }))}
          <p>
            キーだけで判定すると、青木さんの申し込みに伊藤さんの予約を返してしまいます。そこで、リクエストの内容から計算したハッシュ値を <code>fingerprint</code>{' '}
            に保存し、2回目の内容と比べました。違っていれば <code>RequestKey.once</code> が <code>Reused</code>{' '}
            を発生させます。コントローラーではこの例外を <code>rescue_from</code>{' '}
            で処理し、422を返します。申し込みは受け付けません。
          </p>
          <h3>キーの生成と保存期間</h3>
          <p>
            冪等キーは案内サイトで生成します。申し込みごとに1つ生成し、送信する前に案内サイトのデータベースに保存します。リトライのたびに新しいキーを生成すると、予約サービスは別の申し込みだと判定します。
          </p>
          <p>
            キーを何日保存するかは予約サービスで決め、APIのドキュメントに書きます。保存期間を過ぎてから同じキーが届くと、新しい申し込みとして処理するからです。満席のエラーを返したときは予約を変更していないので、キーも保存していません。席が空いた後にリトライすれば、受け付けられます。
          </p>
          <Hint>
            <code>Idempotency-Key</code>{' '}
            の仕様はIETFで標準化のドラフトが作成されている段階です。先ほどのリクエストでキーを <code>"</code>{' '}
            で囲んだのは、ドラフトの書き方に合わせたためです。ドラフトでは、1回目の処理中に2回目が届いたら409を返すことを推奨しています。ここでは1回目が終わるのを待ち、同じ予約を返しました。APIごとに扱いが違うので、利用する前にドキュメントを確認します。
          </Hint>
          <Decision
            label="返却期限の延長"
            hint="図書館のアプリから、返却期限を延長するAPIを呼び出します。接続が切れたら、アプリは自動でリトライします。どちらの内容でリクエストを送信しますか。"
            options={[
              [
                '「返却期限を1週間延長する」',
                '2回処理されると2週間延びます。リトライだと判定するための冪等キーが必要です。',
                false,
              ],
              [
                '「返却期限を8月28日にする」',
                '2回処理されても、返却期限は8月28日です。ただし、リトライする前に職員が別の日に変更していたら、その変更を上書きします。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>復旧したサーバーに、20件のリトライが集中した</h2>
          <p>
            SMTPサーバーが2分間停止し、その間に20件のジョブが失敗しました。実習の画面はリトライの間隔によって結果がどう変わるかを計算したシミュレーションです。20件のジョブは同時に始まり、どれも5回で終了します。サーバーが停止している間は必ず失敗し、復旧すれば必ず送信できるものとします。
          </p>
          {show('1秒ごとにリトライした場合を見る', () => setPace({ pace: 'now', outage: '120' }))}
          <p>
            横軸は時刻で、縦に20件のジョブが並んでいます。赤い丸が左端に重なっています。4秒で5回の上限に達したので、2分後にサーバーが復旧しても、もう送信しません。間隔が短いと、短い停止にしか対応できません。
          </p>
          {show('1分ごとにリトライした場合を見る', () => setPace({ pace: 'fixed', outage: '120' }))}
          <p>
            今度は20件とも送信できました。ただし、同じ1秒に20件が集中しています。20件なら問題にならないかもしれませんが、2,000件なら、復旧したばかりのサーバーがまた停止することもあります。
          </p>
          <h3>バックオフとジッター</h3>
          <p>
            Active Jobの <code>retry_on</code>{' '}
            ではリトライのたびに間隔を延ばせます。この方法をバックオフと呼びます。1件の予約に1つのジョブを使う、第55章の{' '}
            <code>ConfirmationJob</code> で試しました。
          </p>
          <CodeBlock title="app/jobs/confirmation_job.rb" lang="rb" code={extractRegion(dispatch, 'retry')} />
          <p>
            <code>retry_on</code> にはリトライする例外、間隔、回数を指定します。<code>do</code>{' '}
            から始まるブロックは、5回とも失敗したときに実行する処理です。第55章で追加した、予約のステータスを確認する行は省略しています。
          </p>
          <p>
            <code>:polynomially_longer</code>（Rails 7.0までは <code>:exponentially_longer</code>
            ）を指定して失敗させ続けると、次のリトライまでの間隔は{waits.join('秒、')}
            秒と延びました。この実行記録では間隔に加えるランダムな時間を0にしています。デフォルトではそれぞれの間隔に、最大{requestData.jitter * 100}%のランダムな時間が加わります。この時間をジッターと呼びます。
          </p>
          {show('バックオフとジッターを使った場合を見る', () => setPace({ pace: 'spread', outage: '120' }))}
          <p>
            緑の丸が散らばり、同じ1秒に集中する件数が減りました。「バックオフのみ」に切り替えて、ジッターを加えない場合と比べてください。
          </p>
          <h3>Active JobとSidekiqのリトライ</h3>
          <p>
            上のコードで <code>do |job, error|</code>{' '}
            のブロックを書かないと、5回目の失敗で発生した例外がSidekiqにも渡されます。Sidekiqのデフォルトでは約20日にわたって25回リトライします。Active Jobの後にSidekiqのリトライが続くので、指定した5回では終わりません。どちらでリトライするかを1つに決めます。<code>Net::ReadTimeout</code>{' '}
            のように <code>retry_on</code>{' '}
            に書いていない例外も、Sidekiqに渡されてリトライされます。
          </p>
          <p>
            Sidekiqのリトライも上限に達すると、ジョブはデッドセットに移り、自動では実行されなくなります。第55章で用意した管理画面の「デッド」（英語の表示では「Dead」）で内容を確認し、原因を直した後で再実行します。デフォルトでは約6か月を過ぎたジョブと、1万件を超えた分の古いジョブは削除されます。デッドセットの件数が増えたら通知するように設定し、消える前に対応しましょう。
          </p>
          <h3>リトライする失敗と上限</h3>
          <p>同じ内容を再送すると、結果が変わる失敗と変わらない失敗があります。</p>
          <Rows
            label="失敗の種類と対応"
            columns={['失敗', '例', '対応']}
            rows={[
              ['送信先に届いていない', 'Errno::ECONNREFUSED、Net::OpenTimeout', '間隔を空けてリトライする'],
              ['一時的に受け付けられないエラー', 'HTTPの503、SMTPの451', '間隔を空けてリトライする'],
              ['内容に問題があるエラー', 'HTTPの422、SMTPの550', 'リトライせず、内容を修正する'],
              ['結果が分からない', 'Net::ReadTimeout、EOFError', '同じキーで再送するか、結果を問い合わせる'],
            ]}
          />
          <p>
            サーバーが10分間停止した場合も試してください。どの間隔でも、20件とも復旧する前に5回の上限に達します。
          </p>
          {show('サーバーが10分間停止した場合を見る', () => setPace({ pace: 'spread', outage: '600' }))}
          <p>
            もっと長い停止にも対応できるように、第56章で作った <code>DispatchMessagesJob</code>{' '}
            を次のように変更し、間隔を最長2時間まで延ばします。
          </p>
          <CodeBlock title="app/models/outbound_message.rb（一部）" lang="rb" code={extractRegion(dispatch, 'due')} />
          <CodeBlock title="app/jobs/dispatch_messages_job.rb" lang="rb" code={extractRegion(dispatch, 'dispatch')} />
          <p>
            <code>due?</code> は、前回の送信から <code>WAITS</code>{' '}
            の時間が過ぎていて、イベントが始まる前なら真になります。送信する <code>dispatch</code>{' '}
            メソッドと、<code>unknown</code> の行も対象にした理由は、次の節で説明します。
          </p>
          <p>
            送信先を停止したまま1分ごとに実行すると、1回目から{requestData.dispatch.tried.slice(1).join('分、')}
            分後に再送し、5回で終わりました。イベントが始まった後は、1回目でも送信しません。開催日時を過ぎてから予約確認メールが届いても、参加者の役には立たないからです。
          </p>
          <p>
            5回送信しても完了しないメッセージはテーブルに残ります。第56章で <code>pending</code> と <code>unknown</code>{' '}
            の行を検索したSQLに、<code>attempts &gt;= 5</code> の条件を追加して検索し、担当者が確認します。
          </p>
          <Decision
            label="500件の出荷依頼"
            hint="倉庫のシステムが1時間停止し、出荷の依頼が500件たまりました。先ほど、復旧したと連絡がありました。500件をどのように送信しますか。"
            options={[
              [
                '数件を送信して確認し、残りを少しずつ送信する',
                '受け付けられたことを確認してから件数を増やせます。すべて送信するまでの時間を見積もり、急ぎの注文を先に選びます。',
                true,
              ],
              [
                '500件をすぐに再送する',
                '復旧したばかりのシステムに、ふだんの1時間分のリクエストが一度に届きます。また停止すると、どこまで受け付けられたかを調べ直すことになります。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>送信できたか分からない通知を、再送してよいか</h2>
          <p>
            第56章では <code>unknown</code>{' '}
            の行を自動では再送しないと決めました。再送されたメールを1通にまとめる仕組みが、SMTPにはないからです。そこで、同じ冪等キーのリクエストを1回として扱う配信サービスを選び、SMTPの代わりにHTTPのAPIで送信するように変更しました。レスポンスで、受け付けたメールのIDを受け取ります。
          </p>
          <CodeBlock title="app/models/delivery_service.rb（一部）" lang="rb" code={extractRegion(delivery, 'service')} />
          <CodeBlock title="app/models/outbound_message.rb（一部）" lang="rb" code={extractRegion(delivery, 'message')} />
          <p>
            <code>Call</code> は <code>Net::HTTP</code>{' '}
            でリクエストを送信する小さなモジュールで、<code>port</code>{' '}
            は教材用に起動した配信サービスのポート番号です。今度は予約サービスが冪等キーを生成する側になりました。メッセージの <code>id</code>{' '}
            は送信する前に決まっているので、そこからキーを生成しました。同じメッセージなら、何度再送しても同じキーになります。<code>settle</code>{' '}
            はレスポンスのステータスコードに応じて <code>state</code> を更新します。第56章の <code>claim</code>{' '}
            は使っていません。2つのワーカーが同時に送信しても、同じキーなら配信サービスは1回として扱うからです。
          </p>
          <p>
            メーラーから送信しなくなったので、第54章で <code>before_deliver</code> に書いた、送信を止めた宛先の確認は実行されません。この確認は第59章で、送信できる条件に加えます。
          </p>
          {show('キーを付けずに再送した場合を見る', () => setTrouble({ scene: 'after', action: 'blind' }))}
          <p>キーを付けないと、配信サービスは別のリクエストだと判定します。伊藤さんにメールが2通届きます。</p>
          {show('同じキーで再送した場合を見る', () => setTrouble({ scene: 'after', action: 'keyed' }))}
          <p>
            今度のIDは <code>msg_2</code> ではなく <code>msg_1</code>{' '}
            です。配信サービスは1回目に受け付けたメールのIDを返し、新しいメールは受け付けていません。「受け付ける前に接続が切れる」に切り替えても1通になります。1回目が受け付けられていたかどうかを調べなくても、再送できます。前の節の <code>DispatchMessagesJob</code>{' '}
            が <code>unknown</code> の行も対象にしていたのは、このためです。
          </p>
          <h3>送信結果の問い合わせ</h3>
          <p>
            再送せずに、同じキーのメールを受け付けた記録があるかどうかを、配信サービスに問い合わせる方法もあります。上のコードの{' '}
            <code>inquire</code> がこの処理です。
          </p>
          {show('送信結果を問い合わせた場合を見る', () => setTrouble({ scene: 'after', action: 'ask' }))}
          <p>
            記録が見つかったので、メッセージを <code>sent</code> に更新しました。「受け付ける前に接続が切れる」では404が返るので、<code>pending</code>{' '}
            に戻し、次に実行されるジョブで送信します。
          </p>
          <h3>担当者が確認する場合</h3>
          <p>宛先が拒否されたときは、どの方法でも送信できません。</p>
          {show('拒否された宛先に再送した場合を見る', () => setTrouble({ scene: 'refused', action: 'keyed' }))}
          <p>
            再送しても422が返り、<code>state</code> は <code>failed</code>{' '}
            のままです。宛先を修正する必要があるので、担当者が本人に確認します。3つの対応は次の条件で選びます。
          </p>
          <Rows
            label="対応の使い分け"
            columns={['対応', '選ぶ条件', '注意点']}
            rows={[
              ['同じキーで再送する', '送信先が冪等キーに対応している', '送信先がキーを保存している期間のうちに再送する'],
              ['結果を問い合わせる', 'キーの保存期間を過ぎた、または再送する前に結果を知りたい', '処理中は記録がないことがある。保存期間の後は、宛先と時刻で検索する'],
              ['担当者が確認する', '拒否された、5回送信しても完了しない、問い合わせもできない', '予約番号、送信した回数、最後のレスポンスを伝える'],
            ]}
          />
          <h3>通知の履歴を調べ、重複を避けて再送する手順</h3>
          <p>「確認メールが届かない」と連絡を受けた担当者が使えるように、手順を書きます。配信サービスがキーを保存する期間は24時間とします。</p>
          <ol>
            <li>
              予約番号で <code>outbound_messages</code> を検索し、<code>state</code>、<code>attempts</code>、<code>provider_id</code>{' '}
              を確認する
            </li>
            <li>行がなければ、予約中で開催前であることを確認してから、メッセージを1行追加する</li>
            <li>
              <code>sent</code> なら再送せず、<code>provider_id</code> で配信サービスの記録を調べる
            </li>
            <li>
              <code>pending</code> か <code>unknown</code>{' '}
              で、1回目から24時間以内なら、同じキーで再送する
            </li>
            <li>
              24時間を過ぎていれば、配信サービスの送信履歴を宛先と時刻で検索し、記録がないことを別の人にも確認してもらってから再送する
            </li>
            <li>
              <code>failed</code> なら、電話などで本人に宛先を確認する
            </li>
            <li>調べた記録、変更した行、理由を、問い合わせの記録に残す</li>
          </ol>
          <Decision
            label="督促状の発送"
            hint="図書館は督促状の印刷と発送を、外部の会社のAPIで依頼しています。依頼の途中で接続が切れました。このAPIは冪等キーに対応しておらず、結果を問い合わせる方法もありません。どうしますか。"
            options={[
              [
                'もう一度依頼する',
                '1回目が受け付けられていれば、同じ督促状が2通届きます。1通目を見て本を返した人は、また督促されたと感じるかもしれません。',
                false,
              ],
              [
                '会社に電話し、受け付けた依頼の一覧を確認する',
                '1回目が受け付けられていたかどうかを確認してから、対応を決められます。手間がかかるので、依頼にIDを付けられるようにしてもらえないかも相談します。',
                true,
              ],
            ]}
          />
          <p>
            確認メールが2通届いても、参加者に謝れば済みます。では、参加費を2回請求してしまったらどうでしょうか。決済を扱う外部サービスとの連携は、次の章で扱います。
          </p>
        </>
      </Reading>
    </>
  )
}
