import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import { Hint, Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion } from '../../components/code'
import { Panel, usePanel } from '../../components/Lab'
import { Decision, Rows } from '../../components/Workshop'
import type { DuesView } from '../../labs/notices/dues'
import type { Bill, Fix } from '../../labs/notices/invoice'
import type { PdfView } from '../../labs/notices/pdf'
import { changeOptions, found, paymentData, toolOptions, type Arrival, type Checked } from '../../labs/notices/payment'
import { Dues } from './Dues'
import { DuesLab } from './DuesLab'
import { Correction, Invoicing } from './Invoice'
import { FixLab, InvoiceLab } from './InvoiceLab'
import { InvoicePdf } from './InvoicePdf'
import { InvoicePdfLab } from './InvoicePdfLab'
import {
  ArrivalLab,
  LossLab,
  NoticeLab,
  OrderLab,
  ReconcileLab,
  TestLab,
  type LossView,
  type NoticeView,
  type OrderView,
  type TestView,
} from './PaymentLab'
import checkout from '../../../examples/payment/checkout.rb?raw'
import checkoutSpec from '../../../examples/payment/checkout_spec.rb?raw'
import contract from '../../../examples/payment/contract_spec.rb?raw'
import forgotten from '../../../examples/payment/forgotten.rb?raw'
import minato from '../../../examples/payment/minato.rb?raw'
import payment from '../../../examples/payment/payment.rb?raw'
import stub from '../../../examples/payment/stub_minato.rb?raw'
import tables from '../../../examples/payment/tables.rb?raw'
import unavailable from '../../../examples/payment/unavailable.rb?raw'
import webmock from '../../../examples/payment/webmock_spec.rb?raw'
import webhooks from '../../../examples/payment/webhooks.rb?raw'

const notice = JSON.stringify(paymentData.signatures[0].body).replace(',"data":', ',\n "data":')

export function PaymentService({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [order, setOrder] = useState<OrderView>({ way: 'charge', scene: 'race' })
  const [loss, setLoss] = useState<LossView>({ scene: 'after', action: 'new' })
  const [sent, setSent] = useState<NoticeView>({ checks: 'none', scene: 'forged' })
  const [arrival, setArrival] = useState<Arrival>('reversed')
  const [checked, setChecked] = useState<Checked>('lost')
  const [tested, setTested] = useState<TestView>({ scene: 'key', tool: 'stub' })
  const [bill, setBill] = useState<Bill>({ topic: 'rounding', rounding: 'unit', pricing: 'overwritten', fix: 'rewritten' })
  const [fix, setFix] = useState<Fix>('rewritten')
  const [pdf, setPdf] = useState<PdfView>({ topic: 'font', font: 'none', note: 'html' })
  const [dues, setDues] = useState<DuesView>({ scene: 'paid', limit: 'strict' })
  return (
    <>
      <Panel ref={panel}>
        {tab === 0 ? (
          <OrderLab view={order} select={setOrder} />
        ) : tab === 1 ? (
          <LossLab view={loss} select={setLoss} />
        ) : tab === 2 ? (
          <NoticeLab view={sent} select={setSent} />
        ) : tab === 3 ? (
          <ArrivalLab scene={arrival} select={setArrival} />
        ) : tab === 4 ? (
          <ReconcileLab scene={checked} select={setChecked} />
        ) : tab === 5 ? (
          <TestLab view={tested} select={setTested} />
        ) : tab === 6 ? (
          <InvoiceLab bill={bill} select={setBill} />
        ) : tab === 7 ? (
          <FixLab fix={fix} select={setFix} />
        ) : tab === 8 ? (
          <InvoicePdfLab view={pdf} select={setPdf} />
        ) : (
          <DuesLab dues={dues} select={setDues} />
        )}
      </Panel>
      <Reading id="58" tab={tab}>
        <>
          <h2>500円を支払ったのに、満席のエラーになった</h2>
          <p>
            夜の天体観測会の資料代500円を、申し込みのときにカードで支払ってもらうことにしました。カードへの請求には、外部の決済サービス「ミナト決済」を使います。ミナト決済は、この教材のために用意した架空のサービスです。公開した翌日、伊藤さんから「500円を払ったのに、満席で申し込めなかった」と連絡がありました。
          </p>
          {show('先に請求してから予約を確定した場合を見る', () => setOrder({ way: 'charge', scene: 'race' }))}
          <p>
            最初に公開したコードでは、500円を請求してから予約を保存していました。請求している間に森さんが最後の席を予約したので、伊藤さんには支払いの記録だけが残りました。
          </p>
          <h3>予約を先に確定する場合</h3>
          <p>順番を入れ替えて予約を先に確定すれば、支払ったのに予約できない人は出ません。この順番で、カードが拒否された場合を試します。</p>
          {show('予約を確定した後、カードが拒否された場合を見る', () => setOrder({ way: 'seat', scene: 'declined' }))}
          <p>
            決済は <code>failed</code>{' '}
            なのに、予約は確定しています。支払っていない人の予約が残るので、20分たっても残席数は0です。主催者が気づいてキャンセルするまで、ほかの人は申し込めません。
          </p>
          <h3>期限付きの仮予約</h3>
          <p>
            請求が終わるまでイベントの行をロックすると、第42章で調べたように、ほかの申し込みがすべて待たされます。そこで、席を期限付きで確保してロックを解放し、その後で請求することにしました。席を期限付きで確保した状態を仮予約と呼びます。
          </p>
          <CodeBlock title="db/migrate/20270614000000_create_payments.rb（テーブル定義の部分）" lang="rb" code={extractRegion(tables, 'table')} />
          <CodeBlock title="app/models/event.rb と app/models/reservation.rb（どちらも一部）" lang="rb" code={extractRegion(checkout, 'hold')} />
          <p>
            確定した予約と期限内の仮予約の合計で、満席かどうかを判定します。<code>held_until: Time.current..</code>{' '}
            は、期限が現在以降の行だけを選ぶ条件です。期限を過ぎた仮予約は数えないので、行を削除しなくても席が空きます。席を数えるコードは第47章の{' '}
            <code>BookingIntake</code> や、第42章の予約先の変更にもあります。<code>grep -rn "confirmed.count" app</code>{' '}
            で探し、どれも <code>holding_seat</code>{' '}
            で数えるように修正してください。直し忘れた経路では、支払いを待っている席にも予約が入り、定員を超えます。第46章の{' '}
            <code>vacant</code> のように、SQLで <code>status = 'confirmed'</code> と書いた条件も直します。
          </p>
          <p>
            <code>hold!</code> は <code>BookingIntake</code> を通りません。第47章の <code>event.paused?</code> のように{' '}
            <code>BookingIntake</code> に書いた受付の条件は、<code>hold!</code>{' '}
            にも書いてください。忘れると、受付を停止したイベントでも500円を請求します。反対に、資料代のあるイベントの申し込みを{' '}
            <code>BookingIntake</code>{' '}
            で受け付けると、支払わなくても予約が確定します。本人の画面からは呼び出さず、代理入力、CSV、APIの申し込みは、資料代をいつ受け取るかを主催者と決めます。
          </p>
          <p>
            ステータスを日本語に変えるコードにも <code>held</code> を加えます。第17章の <code>PersonalDataFile</code>{' '}
            は、<code>STATUSES</code> にないステータスの予約があると <code>KeyError</code> になります。
          </p>
          <CodeBlock title="app/models/checkout.rb" lang="rb" code={extractRegion(checkout, 'checkout')} />
          <p>
            仮予約と <code>payments</code>{' '}
            の行は請求する前にコミットします。途中でプロセスが停止しても、どの予約の請求だったのかを後から調べられます。<code>payment.charge(card)</code>{' '}
            は500円を請求し、結果を決済と予約に反映するメソッドです。コードは次の節に載せます。<code>card</code>{' '}
            はミナト決済の入力フォームが発行した、1回だけ使えるトークンです。カード番号そのものは予約サービスに届きません。このフォームはミナト決済のドメインから読み込むので、第53章のCSPの{' '}
            <code>script_src</code> と <code>frame_src</code> にそのドメインを加えます。加えないとフォームが表示されず、支払えません。
          </p>
          <p>
            カード情報を保存、処理、送信する事業者にはPCI
            DSSという国際的なセキュリティ基準が適用されます。番号が予約サービスのサーバーを通らなければ、対応が必要な項目を大きく減らせます。それでも、基準に従っていることの毎年の確認と、支払い画面に読み込むJavaScriptの管理は、予約サービスの側でも必要です。
          </p>
          {show('仮予約してから請求した場合を見る', () => setOrder({ way: 'hold', scene: 'race' }))}
          <p>
            請求している間に申し込んだ森さんは、満席のエラーになりました。「カードが拒否された」に切り替えると、伊藤さんの予約は <code>held</code>{' '}
            のままです。15分の期限を過ぎた後には、残席数が1に戻っています。
          </p>
          <h3>予約と決済のステータスの組み合わせ</h3>
          <p>
            予約だけが変わることも、決済だけが変わることもあります。2つのステータスを別のカラムに保存し、主な組み合わせごとに次の対応を決めました。
          </p>
          <Rows
            label="予約と決済のステータスの組み合わせ"
            columns={['予約', '決済', '次の対応']}
            rows={[
              ['held（期限内）', 'processing', '処理中なので、結果を待つ'],
              ['held（期限内）', 'failed', 'payments に行を追加し、別のカードで支払ってもらう。処理中か結果不明の決済があれば追加しない'],
              ['held', 'unknown', '結果が分からないので、ミナト決済に問い合わせる'],
              ['confirmed', 'paid', '完了'],
              ['cancelled', 'refund_pending', '返金する'],
              ['cancelled', 'refunded', '完了'],
            ]}
          />
          <Decision
            label="在庫が残り1点の商品"
            hint="通販の商品が残り1点になりました。支払い画面に進んだ人の分を、ほかの人に売らないように確保しますか。"
            depends="支払った人に返金することと、買わない人が画面を開いている間に売れないことの、どちらを減らしたいかで決めます。同じ商品を同時に買う人が多いなら、確保します。"
            options={[
              [
                '15分間確保する',
                '支払った人に品切れだと伝えることは減ります。画面を開いたまま買わない人がいると、その間はほかの人に売れません。期限の長さと、1人が確保できる数を決めます。',
                true,
              ],
              [
                '確保せず、支払いに成功した人から順に売る',
                '在庫は早く売れます。同時に2人が支払えば1人には返金するので、返金の処理と連絡の文面を先に用意します。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>レスポンスが届かなかった500円を、もう一度請求してよいか</h2>
          <p>
            請求のレスポンスが届く前に、接続が切れました。第57章と同じように、発生した例外だけでは請求されたかどうかが分かりません。
          </p>
          {show('新しいキーでもう一度請求した場合を見る', () => setLoss({ scene: 'after', action: 'new' }))}
          <p>
            請求するたびに新しい <code>Idempotency-Key</code>{' '}
            を生成すると、ミナト決済は別の請求だと判定します。伊藤さんへの請求は合計1,000円になりました。予約サービスに保存されるIDは2回目の <code>pay_2</code>{' '}
            だけなので、予約サービスの画面を見ても二重請求に気づけません。
          </p>
          <CodeBlock title="app/models/minato.rb" lang="rb" code={extractRegion(minato, 'client')} />
          <CodeBlock title="app/models/payment.rb（一部）" lang="rb" code={extractRegion(payment, 'charge')} />
          <p>
            <code>Call</code>{' '}
            は第57章で使った、HTTPリクエストを送信するモジュールです。<code>port</code>{' '}
            は教材用に起動したミナト決済のポート番号です。APIキーは、第17章で暗号化の鍵を保存した <code>credentials</code>{' '}
            から読み取ります。
          </p>
          <p>
            <code>class &lt;&lt; self</code> の中に定義したメソッドは、<code>Minato.charge</code>{' '}
            のようにモジュールから直接呼び出せます。<code>to_query</code> はハッシュを <code>reference=payment-1</code>{' '}
            のようなクエリ文字列に変換します。<code>apply</code>{' '}
            はミナト決済から受け取った結果を決済と予約に反映するメソッドで、「Webhookの重複と順序」の節に載せます。
          </p>
          <p>
            冪等キーは請求する前に <code>payments</code>{' '}
            に保存しておき、リトライするときにも使います。レスポンスが届かなければ、決済を <code>unknown</code> に更新します。<code>processing</code>{' '}
            の行だけを更新するのは、レスポンスを待つ間に別の処理が結果を書き込んでいるかもしれないからです。
          </p>
          {show('同じキーでもう一度請求した場合を見る', () => setLoss({ scene: 'after', action: 'same' }))}
          <p>
            1回目と同じ <code>pay_1</code>{' '}
            が返り、請求は500円のままです。「請求する前に接続が切れる」に切り替えても500円になります。
          </p>
          <p>
            <code>unknown</code>{' '}
            の間、伊藤さんの画面には「お支払いの結果を確認しています」と表示します。別のカードで支払うボタンは表示しません。1回目が成功していれば、2回支払うことになるからです。
          </p>
          <h3>問い合わせの結果が0件の場合</h3>
          <p>伊藤さんが画面を閉じた後は、もう一度請求せずに、決済の状態をミナト決済に問い合わせるだけにしたい場合もあります。</p>
          {show('処理が遅いときに問い合わせた場合を見る', () => setLoss({ scene: 'slow', action: 'ask' }))}
          <p>
            タイムアウトした直後に問い合わせると、請求の記録は0件でした。この結果をもとに決済を <code>failed</code>{' '}
            に更新しましたが、ミナト決済は1回目の処理を続けていて、その後に500円を請求しています。
          </p>
          <CodeBlock title="app/models/payment.rb（一部）" lang="rb" code={extractRegion(payment, 'inquire')} />
          <p>
            そこで、記録が0件でも <code>unknown</code> のまま残すように修正しました。第57章のメッセージと同じように、1分ごとに実行するジョブで問い合わせを繰り返します。<code>failed</code>{' '}
            に更新するのは、15分たっても0件だったときです。
          </p>
          <p>
            ミナト決済のドキュメントには、受け付けた請求の処理は10分以内に終わると書いてあります。15分はこの時間をもとに決めました。処理が終わるまでの時間が分からない場合は、先に決済サービスの提供元に確認してください。
          </p>
          <Decision
            label="支払いの結果が分からない注文"
            hint="通販の注文が3時間たっても支払いの結果待ちです。購入者は今日中の発送を希望しています。どうしますか。"
            options={[
              [
                '先に発送する',
                '購入者の希望に間に合います。ただし、支払われていなければ、商品を送った後で代金を請求しなければなりません。先に発送してよい金額の上限を決めておく必要があります。',
                false,
              ],
              [
                '発送を止め、注文番号で決済サービスに問い合わせる',
                '支払いを確認してから発送できます。今日の発送に間に合わないかもしれないので、購入者に状況を伝えます。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>支払いの結果をWebhookで受け取る</h2>
          <p>
            支払いの途中で、カード会社が本人確認を求めることがあります。その場合、請求のレスポンスで返るステータスは <code>processing</code>{' '}
            です。伊藤さんが本人確認を終えるまで、支払いの結果は決まりません。
          </p>
          <p>
            そこで、予約サービスにリクエストを受け取るURLを作り、結果が決まったらミナト決済から送信してもらいます。このように、外部サービス側の変化を通知するために送信されるHTTPリクエストをWebhookと呼びます。
          </p>
          <CodeBlock
            title="ミナト決済から届くリクエスト（署名は省略）"
            lang="txt"
            code={`POST /webhooks/minato\nwebhook-id: evt_1\nwebhook-timestamp: 1813460520\nwebhook-signature: v1,…\n\n${notice}`}
          />
          <p>
            <code>webhook-id</code> は通知ごとに付くIDです。<code>webhook-timestamp</code>{' '}
            は送信した時刻で、1970年1月1日0時（UTC）からの秒数で表します。<code>webhook-signature</code>{' '}
            は送信元を確認するための署名で、この後で説明します。
          </p>
          <p>
            本文の <code>reference</code> は請求するときに予約サービスから渡したIDです。レスポンスが届かず <code>pay_1</code>{' '}
            を保存できなかったときも、どの決済の通知かが分かります。
          </p>
          <h3>なりすましの通知</h3>
          <p>
            通知を受け取るURLを知っていれば、誰でもリクエストを送信できます。伊藤さんのカードが拒否された後に、ミナト決済になりすましたリクエストが届いたとします。
          </p>
          {show('署名のない偽の通知が届いた場合を見る', () => setSent({ checks: 'none', scene: 'forged' }))}
          <p>
            本文に <code>paid</code> と書いてあるだけで、決済は支払い済みになり、予約も確定しました。
          </p>
          <h3>署名の検証</h3>
          <p>
            なりすましを防ぐために、ミナト決済と予約サービスは、第三者に知られてはいけない文字列（シークレット）を事前に共有しています。ミナト決済は本文とシークレットから計算した値を署名として一緒に送信します。予約サービスも同じ計算をして、届いた署名と比べます。一致すれば、送信元はシークレットを知っている相手であり、本文も途中で改ざんされていないと分かります。
          </p>
          <CodeBlock title="app/controllers/concerns/webhooks/minato_signature.rb" lang="rb" code={extractRegion(webhooks, 'signature')} />
          <p>
            計算にはHMAC-SHA256という方式を使いました。シークレットもAPIキーと同じように、<code>credentials</code>{' '}
            に保存しています。
          </p>
          {show('本文を改ざんした通知が届いた場合を見る', () => setSent({ checks: 'signature', scene: 'altered' }))}
          <p>
            カードが拒否されたことを伝える正規の通知の本文を、<code>paid</code>{' '}
            に書き換えました。計算した署名と一致しないので、<code>before_action</code> で呼び出す <code>verify</code>{' '}
            が401を返しています。
          </p>
          <p>
            計算には、受け取ったままの本文を返す <code>request.raw_post</code>{' '}
            を使います。JSONとしてパースしてから文字列に戻すと、空白の有無などが変わり、正規の通知の署名も一致しなくなります。
          </p>
          <p>
            <code>==</code>{' '}
            で比べると、文字が違う所で比較が終わるので、処理時間がわずかに変わります。その差から正しい署名を推測するタイミング攻撃を防ぐために、<code>secure_compare</code>{' '}
            を使いました。
          </p>
          <h3>リプレイ攻撃</h3>
          <p>通信の記録が漏れると、正規のリクエストをそのまま再送されるおそれもあります。この攻撃をリプレイ攻撃と呼びます。</p>
          {show('1時間前の通知を、署名だけで検証した場合を見る', () => setSent({ checks: 'signature', scene: 'old' }))}
          <p>
            1時間前の通知は正規のものなので、署名も一致しました。その後で返金したのに、決済は <code>paid</code> に戻っています。
          </p>
          {show('時刻も検証した場合を見る', () => setSent({ checks: 'both', scene: 'old' }))}
          <p>
            今度は、送信した時刻が現在から5分を超えて離れているので、401を返しました。署名の計算には時刻も含めているので、リクエストの時刻だけを書き換えても署名が一致しません。
          </p>
          <p>
            ミナト決済が通知を再送するときは、時刻と署名を付け直します。正規の通知は、何分後に再送されても受け付けられます。一方、第三者が5分以内に同じリクエストを再送した場合は、時刻を検証しても防げません。同じ通知が2回届いても結果が変わらないようにする方法は、次の節で説明します。
          </p>
          <Hint>
            署名の形式はStandard Webhooksという公開仕様に合わせました。シークレットの先頭の <code>whsec_</code> と、署名の先頭の <code>v1</code>{' '}
            もこの仕様で決められています。<code>whsec_</code>{' '}
            の後はBase64でエンコードされた文字列なので、計算する前に <code>Base64.decode64</code>{' '}
            で元に戻します。シークレットを切り替える期間は、新旧2つの署名が並んで届くことがあるので、どちらかと一致すれば受け付けます。ヘッダーの名前や計算の方法は、サービスごとに違います。
          </Hint>
          <Decision
            label="配送会社からの通知"
            hint="倉庫のシステムは配送会社から「配達済み」の通知をWebhookで受け取ります。通知用のURLには推測しにくい長い文字列を入れました。署名も検証しますか。"
            options={[
              [
                '署名も検証する',
                'URLを知られただけでは記録を変更されません。シークレットの保存場所と、漏れたときに切り替える手順を決めます。',
                true,
              ],
              [
                'URLを知られなければよいので、検証しない',
                'プロキシのログや、問い合わせに添付した設定画面にもURLは残ります。それを見た人なら、届いていない荷物を配達済みにできます。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>返金した後に、支払い完了の通知が届いた</h2>
          <p>
            伊藤さんから電話でキャンセルの連絡があり、担当者がミナト決済の管理画面から500円を返金しました。ところが、翌日の名簿には伊藤さんの予約が残っています。
          </p>
          {show('通知が逆の順序で届いた場合を見る', () => setArrival('reversed'))}
          <p>
            実習の画面では、下に進むほど時刻が新しくなります。青い線は1件の通知を表し、左端が発生した時刻、右端が届いた時刻です。12:02の支払い完了の通知は、予約サービスが再起動中だったため受け取れませんでした。10分後に再送されるまでの間に、返金完了の通知が先に届いています。
          </p>
          <CodeBlock title="app/controllers/webhooks/minato_controller.rb（修正前。届いた順に上書きする）" lang="rb" code={extractRegion(webhooks, 'overwrite')} />
          <p>通知に書かれたステータスをそのまま保存したので、後から届いた古い通知が新しいステータスを上書きしました。</p>
          {show('同じ通知が2回届いた場合を見る', () => setArrival('twice'))}
          <p>
            予約サービスが処理を終えても、レスポンスが届かなければ、ミナト決済は失敗と判断して同じ通知を再送します。修正前のコードは2回とも同じ処理をして、確認メールを2通送信しました。
          </p>
          <h3>通知の記録と最新の状態の取得</h3>
          <p>そこで、通知は決済に変化があったことを知るためだけに使うように修正しました。</p>
          <CodeBlock title="db/migrate/20270615000000_create_payment_events.rb（テーブル定義の部分）" lang="rb" code={extractRegion(tables, 'events')} />
          <CodeBlock title="app/controllers/webhooks/minato_controller.rb" lang="rb" code={extractRegion(webhooks, 'receive')} />
          <CodeBlock title="app/jobs/sync_payment_job.rb" lang="rb" code={extractRegion(webhooks, 'sync')} />
          <p>
            通知の本文にあるステータスは使わず、ジョブがミナト決済に問い合わせて、最新のステータスを反映します。古い支払い完了の通知が後から届いても、問い合わせの結果は <code>refunded</code>{' '}
            です。
          </p>
          <p>
            <code>provider_event_id</code>{' '}
            にはユニークインデックスを設定しました。同じ通知が2回届いても、第38章で説明した <code>create_or_find_by!</code>{' '}
            が1回目の行を返すので、行は増えません。1回目は行を保存した直後にプロセスが停止したかもしれないので、2回目にも問い合わせのジョブをエンキューします。問い合わせと反映を2回実行しても、結果は変わりません。
          </p>
          <p>
            問い合わせが終わる前に200を返すのは、レスポンスが遅いとミナト決済がタイムアウトし、同じ通知を再送するからです。
          </p>
          <h3>カード会社による本人認証（3Dセキュア）</h3>
          <p>
            カードを使っている人が持ち主かどうかを、カード会社が支払いの途中で確認することがあります。3Dセキュアと呼ばれる仕組みです。日本では業界のガイドラインで、ネット通販などでカードの支払いを受ける会社は原則として導入することになっています。
          </p>
          <p>
            確認が必要だと判断されると、決済サービスはカード会社の画面のURLを返します。伊藤さんの画面をそのURLに移し、スマートフォンに届いたワンタイムパスワードなどを入力してもらいます。入力が終わるまで支払いは完了せず、ミナト決済のステータスは <code>processing</code>{' '}
            のままです。Stripeでは、この状態を <code>requires_action</code> と呼びます。
          </p>
          <p>
            入力を終えた後、予約サービスの画面に戻る前にブラウザを閉じる人もいます。画面に戻ったかどうかでは判断せず、これまでと同じように通知と問い合わせで完了を確かめてください。
          </p>
          <h3>仮予約の期限を過ぎた支払い</h3>
          <p>伊藤さんがワンタイムパスワードを入力するのに時間がかかり、仮予約の期限を過ぎてから支払いが完了した場合を試します。</p>
          {show('仮予約の期限を過ぎて届いた場合を見る', () => setArrival('late'))}
          <p>
            12:16に森さんが最後の席を予約しました。12:20に伊藤さんの支払い完了の通知が届くと、修正前のコードは伊藤さんの予約も確定し、定員1人に対して予約が2件になりました。
          </p>
          <CodeBlock title="app/models/reservation.rb（一部）" lang="rb" code={extractRegion(checkout, 'confirm')} />
          <CodeBlock title="app/models/payment.rb（一部）" lang="rb" code={extractRegion(payment, 'apply')} />
          <p>
            <code>confirm</code>{' '}
            が予約を確定するのは、仮予約の期限内か、期限を過ぎても空席があるときです。確定するときは、変更履歴と確認メールのメッセージも同じトランザクションで保存します。確定できなければ <code>false</code> を返し、決済は <code>refund_pending</code>{' '}
            になります。支払ったのに予約できなかった人は、このステータスで検索できます。コードの <code>next</code>{' '}
            は続く値を戻り値にしてブロックを終える書き方です。
          </p>
          <p>
            <code>apply</code>{' '}
            では、決済の行をロックする前に予約を読み込みます。<code>includes(:event)</code>{' '}
            は、イベントも一緒に読み込む指定です。ロックした後に読み込むと、そこでスナップショットが作られ、<code>confirm</code>{' '}
            がイベントの行のロックを待つ間にコミットされた予約を数えられません。森さんの申し込みと重なれば伊藤さんの予約も確定し、定員1人に対して予約が2件になります。第41章で、イベントより先に会員を読み取ったときと同じ問題です。
          </p>
          <p>
            <code>refunded</code>{' '}
            の分岐では、予約をキャンセルしても変更履歴を保存していません。通知からは、返金した担当者が誰かは分からないからです。通知が届いた日時は{' '}
            <code>payment_events</code> に残るので、担当者はミナト決済の管理画面の記録で調べます。
          </p>
          <Hint>
            問い合わせた結果を使えば、偽の通知が届いても決済のステータスは変わりません。それでも署名を検証するのは、偽のリクエストが届くたびに、テーブルの行とミナト決済への問い合わせが増えるのを防ぐためです。
          </Hint>
          <Decision
            label="検査結果の通知"
            hint="病院の受付システムは外部の検査会社からWebhookで通知を受け取ります。通知には検査の結果が入っていて、後から訂正が届くこともあります。結果をどのように保存しますか。"
            options={[
              [
                '通知に入っている値を保存する',
                '結果をすぐに表示できます。ただし、訂正の通知が先に届くと、後から届いた古い値で上書きするおそれがあります。防ぐには、何回目の訂正かを示す番号が通知に必要です。番号を比べて、古い値を無視します。',
                false,
              ],
              [
                '通知を受け取ったら、最新の結果を問い合わせる',
                '通知の順序が逆になっても、最新の値を保存できます。検査会社のシステムが停止している間は表示できないので、結果を取得中であることを画面に表示します。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>返金を完了し、決済の不整合を見つける</h2>
          <p>
            予約をキャンセルした人と、支払ったのに予約できなかった人に500円を返金します。キャンセルと同じトランザクションで決済を <code>refund_pending</code>{' '}
            に更新し、ミナト決済への返金のリクエストはジョブで送信します。
          </p>
          <CodeBlock title="app/models/reservation.rb（一部）" lang="rb" code={extractRegion(payment, 'cancel')} />
          <p>
            第39章の <code>cancel_by_host!</code> にも、<code>payments</code>{' '}
            を更新する同じ行を追加してください。主催者が代わりにキャンセルした人と、イベントの中止でキャンセルした人にも返金するためです。忘れると、どちらのサービスの記録も{' '}
            <code>paid</code> のままなので、この後で作る照合でも見つかりません。
          </p>
          <p>
            中止したときに支払いの途中だった仮予約は、第39章の <code>call_off!</code> ではキャンセルされず、支払いが終わると{' '}
            <code>confirm</code> で確定します。<code>confirm</code> の <code>seat</code> を求める行の次に{' '}
            <code>seat = false if event.called_off_at?</code> を加え、確定せずに返金するようにしてください。
          </p>
          <CodeBlock title="app/jobs/refund_payments_job.rb" lang="rb" code={extractRegion(payment, 'refund')} />
          <p>
            返金のリクエストには <code>payments</code>{' '}
            のIDから生成した冪等キーを付けました。レスポンスが届かずにリトライしても、ミナト決済がこのキーを保存している間は、500円が返金されるのは1回です。<code>find_each</code>{' '}
            は条件に合う行を一定の件数ずつ読み込み、1行ずつ処理するメソッドです。
          </p>
          <p>
            担当者がミナト決済の管理画面から先に返金していた場合などは、返金のリクエストがエラーになります。1件のエラーで残りの返金が止まらないように、<code>rescue</code>{' '}
            で処理してログに出力します。同じ予約番号が続けて出力されたら、担当者がミナト決済の記録を調べます。
          </p>
          <h3>カードの持ち主が支払いを取り消す場合</h3>
          <p>
            カードの持ち主が「この支払いに覚えがない」などとカード会社に申し立て、支払いが取り消されることもあります。これをチャージバックと呼びます。返金は予約サービスが決めて始めますが、チャージバックはカード会社の手続きで進み、予約サービスにはWebhookで通知が届きます。たとえば決済サービスのStripeは、申し立てがあるとすぐに、支払いを受け取った会社の残高からその金額を引きます。
          </p>
          <p>
            このとき返金のジョブも500円を返すと、カードの持ち主には合わせて1,000円が戻るおそれがあります。申し立て中の返金を受け付けない決済サービスもありますが、予約サービスでも防ぐことにしました。<code>apply</code>{' '}
            に、申し立て中を表す <code>disputed</code> の分岐を追加します。
          </p>
          <CodeBlock title="app/models/payment.rb（apply に追加する行）" lang="rb" code={'when "disputed" then self.state = "disputed"'} />
          <p>
            申し立ての通知が届くと、返金を待っていた決済も <code>disputed</code> に変わります。返金のジョブが選ぶのは <code>refund_pending</code>{' '}
            の決済だけです。キャンセルの処理が <code>refund_pending</code> に更新するのも <code>paid</code>{' '}
            の決済だけなので、申し立て中の決済は返金されません。
          </p>
          <p>
            支払いに問題がなければ、申し込んだ日時、確認メール、当日の受付の記録を証拠として提出します。提出の期限は申し立てから7日から21日後が一般的で、過ぎると引かれた金額は戻りません。通知が届いたら、すぐ担当者に知らせてください。
          </p>
          <p>
            3Dセキュアで本人と確認できた支払いなら、「覚えがない」という申し立ての損失は通常、カード会社が負担します。対象にならない支払いもあるので、証拠にする記録は同じように残してください。
          </p>
          <h3>盗まれたカード番号を試す申し込み</h3>
          <p>
            支払いの画面は、盗まれたカード番号がまだ使えるかを調べるためにも使われます。プログラムが、盗んだ番号や規則に沿って作った番号で少額の支払いを次々に送り、成功した番号をほかの店で使う手口です。カードテスティングと呼び、日本ではクレジットマスターとも呼びます。
          </p>
          <p>
            資料代は500円でも、影響はそれだけでは済みません。成功した支払いは、持ち主が気づくとチャージバックになります。拒否された支払いが増えると、カード会社からの評価が下がり、本物の参加者の支払いまで拒否されやすくなります。
          </p>
          <p>
            <code>failed</code>{' '}
            の件数を10分ごとに数え、ふだんより急に増えたら通知するようにします。支払いの前にログインを求め、第17章のレート制限で会員ごとに試せる回数を決めてください。会員登録もプログラムから送られるので、第53章のCAPTCHAと組み合わせます。決済サービスに不正な支払いを検知する機能があれば、それも有効にします。
          </p>
          <h3>決済サービスとの照合</h3>
          <p>
            通知が届かず、問い合わせのジョブも停止していた場合は、2つのサービスの記録が一致しないまま残ります。そこで、毎朝、前日の決済をミナト決済の一覧と1件ずつ比べることにしました。この作業を照合と呼びます。
          </p>
          <CodeBlock title="app/models/reconciliation.rb" lang="rb" code={extractRegion(payment, 'reconcile')} />
          <p>
            第33章で使った <code>index_by</code> で、<code>reference</code>{' '}
            をキーにしたハッシュを作ります。配列の <code>pluck</code> は、各要素から <code>reference</code>{' '}
            の値だけを取り出します。<code>except</code>{' '}
            は指定したキーを除いたハッシュを返すので、<code>alone</code>{' '}
            にはミナト決済の一覧にない決済だけが残ります。
          </p>
          <p>
            2つのサービスの決済を <code>reference</code>{' '}
            で組にし、片方にしかないものも含めて、IDかステータスが一致しない組を返します。ただし、予約サービスで <code>failed</code>{' '}
            の決済は請求されていないので、ミナト決済に記録がなくても一致していると見なします。
          </p>
          {show('通知が届かなかった決済を照合した場合を見る', () => setChecked('lost'))}
          <p>
            伊藤さんの決済は、ミナト決済では <code>paid</code>、予約サービスでは <code>processing</code>{' '}
            でした。もう一度問い合わせると、決済も予約も更新され、2つの記録が一致しました。「返金する前にジョブが停止した」に切り替えると、<code>refund_pending</code>{' '}
            のまま残っている行が見つかります。
          </p>
          <h3>予約サービスに記録がない請求</h3>
          <p>
            「タイムアウト後の請求」の節では、リトライするときに同じ冪等キーを送信することにしました。コードを変更したときに、このキーを送り忘れた場合も試します。
          </p>
          {show('冪等キーを送り忘れた決済を照合した場合を見る', () => setChecked('key'))}
          <p>
            1回目の請求のレスポンスが届かず、もう一度請求したので、ミナト決済には <code>payment-1</code>{' '}
            の請求が2件あります。予約サービスに保存されたIDは2回目の <code>pay_2</code> だけです。残った <code>pay_1</code>{' '}
            は問い合わせのジョブを何度実行しても解決しません。担当者がミナト決済の管理画面で500円を返金します。
          </p>
          <p>
            2つのサービスで日付の区切りが違うこともあるので、日付が変わる前後の請求は翌日にもう一度照合してください。
          </p>
          <p>
            照合で見つかるのは、伊藤さんに1,000円を請求した翌朝です。次の節では冪等キーを送り忘れたコードを、デプロイする前のテストで見つけます。
          </p>
          <Decision
            label="返金済みの注文"
            hint="通販サイトの照合で、決済サービスでは返金済み、通販サイトでは支払い済みの注文が1件見つかりました。注文は出荷待ちです。どのように修正しますか。"
            options={[
              [
                '決済の行を、SQLで refunded に更新する',
                '照合の結果は一致します。ただし、注文は出荷待ちのままなので、返金した商品を発送するかもしれません。変更した理由も残りません。',
                false,
              ],
              [
                'ふだんの問い合わせの処理を、もう一度実行する',
                '決済と一緒に、注文のキャンセルも処理されます。通知が届かなかった原因を調べ、ほかにも同じ状態の注文がないかを検索します。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>冪等キーを送り忘れても、テストは成功した</h2>
          <p>予約サービスのテストでは第52章と同じように、ミナト決済の代わりにスタブを使っています。</p>
          <CodeBlock title="spec/support/stub_minato.rb" lang="rb" code={extractRegion(stub, 'stub')} />
          <CodeBlock title="spec/models/checkout_spec.rb（一部）" lang="rb" code={extractRegion(checkoutSpec, 'example')} />
          <p>
            <code>stub_const</code>{' '}
            はテストを実行している間だけ定数の値を置き換えます。予約サービスのコードにある <code>Minato</code> はどれも <code>StubMinato</code>{' '}
            のインスタンスを指すようになります。
          </p>
          <p>
            コードを変更したときに、<code>charge</code> から <code>send_json</code> に渡す冪等キーを書き忘れたとします。
          </p>
          <CodeBlock title="app/models/minato.rb（書き忘れたコード）" lang="rb" code={extractRegion(forgotten, 'charge')} />
          {show('スタブを使うテストの結果を見る', () => setTested({ scene: 'key', tool: 'stub' }))}
          <p>
            テストは2件とも成功しました。<code>Minato</code> をすべて置き換えたので、<code>send_json</code>{' '}
            は一度も実行されません。このコードをデプロイすると、前の節の二重請求が起こります。
          </p>
          <h3>HTTPのレスポンスを置き換えるテスト</h3>
          <p>
            <code>Minato</code>{' '}
            のコードも実行して確認するために、HTTPリクエストを送信する処理だけを置き換えます。WebMockは、<code>Net::HTTP</code>{' '}
            などが送信しようとしたリクエストを受け取り、登録しておいたレスポンスを返すgemです。
          </p>
          <CodeBlock title="spec/models/payment_spec.rb" lang="rb" code={extractRegion(webmock, 'example')} />
          <p>
            <code>stub_request</code> にはHTTPメソッドとURLを渡します。<code>with</code>{' '}
            に条件を書くと、ヘッダーや本文も一致したリクエストにだけ、登録したレスポンスを返します。<code>to_return_json</code>{' '}
            はJSONを返し、<code>to_timeout</code> は接続できずにタイムアウトしたときの例外を発生させます。
          </p>
          {show('WebMockを使うテストの結果を見る', () => setTested({ scene: 'key', tool: 'http' }))}
          <p>
            1件目が失敗しました。エラーメッセージには送信しようとしたリクエストのURL、本文、ヘッダーが並んでいます。ヘッダーに <code>Idempotency-Key</code>{' '}
            がないので、登録したリクエストと一致しませんでした。
          </p>
          <p>
            <code>webmock/rspec</code>{' '}
            を読み込むと、登録していないリクエストはすべてエラーになり、外部には送信されません。設定を間違えたときに、テストから本物の決済サービスに請求してしまう事故も防げます。
          </p>
          <p>
            第52章の画面のテストも一緒に実行するアプリでは、<code>require "webmock/rspec"</code> の次の行に{' '}
            <code>WebMock.disable_net_connect!(allow_localhost: true)</code>{' '}
            と書きます。書かないと、画面のテストが手元で起動したサーバーに接続するリクエストまでエラーになります。
          </p>
          <h3>接続できない場合と、503が返った場合</h3>
          <p>
            2件目と3件目では、決済サービスが停止した場合の動作を確認します。ミナト決済のテスト環境を使っても、停止した状態を好きなときに作ることはできません。「タイムアウト後の請求」の節で作ったコードに対して、この2件も実行します。
          </p>
          {show('決済サービスが停止した場合の結果を見る', () => setTested({ scene: 'down', tool: 'http' }))}
          <p>
            2件とも失敗しました。<code>charge</code> の <code>rescue</code> に書いた例外は、<code>Net::ReadTimeout</code> と <code>EOFError</code>{' '}
            だけです。接続のタイムアウトで発生する <code>Net::OpenTimeout</code> と、503を受け取ったときの <code>Minato::Error</code>{' '}
            は処理していません。伊藤さんにはエラー画面が表示され、決済は <code>processing</code> のまま残ります。
          </p>
          <CodeBlock title="app/models/minato.rb（send_json の一部）" lang="rb" code={extractRegion(unavailable, 'errors')} />
          <CodeBlock title="app/models/payment.rb（一部）" lang="rb" code={extractRegion(unavailable, 'charge')} />
          <p>
            このように修正すると、3件とも成功しました。<code>Unavailable</code> は <code>Error</code> を継承して追加したクラスです。<code>Timeout::Error</code> は <code>Net::OpenTimeout</code>{' '}
            と <code>Net::ReadTimeout</code> の、<code>SystemCallError</code> は接続を拒否されたときの <code>Errno::ECONNREFUSED</code>{' '}
            などの親クラスです。<code>SocketError</code> はホスト名からIPアドレスを調べられないとき、<code>OpenSSL::SSL::SSLError</code>{' '}
            は証明書に問題があるときなどに発生します。
          </p>
          <p>
            500番台のステータスコードはサーバー側で処理に失敗したことを表します。ミナト決済が請求した後に失敗した可能性もあるので、レスポンスが届かなかったときと同じように <code>unknown</code>{' '}
            に更新し、後で問い合わせます。400番台はリクエストの内容やAPIキーに問題があることを表します。同じリクエストを送り直しても成功しないので、例外を処理せずにエラーとして通知し、コードや設定を直します。400番台でも、リクエストが多すぎることを表す429だけは、時間を置いてリトライします。
          </p>
          <h3>スタブでは検出できない変更</h3>
          <p>
            次に、支払いに成功した決済のステータスを、ミナト決済が <code>paid</code> から <code>succeeded</code> に変更したとします。
          </p>
          {show('ステータスの名前が変わった場合の結果を見る', () => setTested({ scene: 'renamed', tool: 'http' }))}
          <p>
            テストは成功したままです。スタブもWebMockも、予約サービスの開発者が決めた <code>paid</code>{' '}
            を返し続けます。「毎日の照合」に切り替えると、支払った2人の決済が <code>unknown</code> になっています。
          </p>
          <p>
            スタブと決済サービスの両方に同じテストを実行し、アプリで使う項目が同じかを確認する手法を契約テストと呼びます。決済サービスには、実際には請求されないテスト環境を使います。
          </p>
          <CodeBlock title="spec/contracts/minato_spec.rb" lang="rb" code={extractRegion(contract, 'contract')} />
          <p>
            <code>shared_examples</code> にまとめたテストは、<code>it_behaves_like</code>{' '}
            を書いたグループごとに実行されます。ここでは、同じ3件をスタブとテスト環境の両方で実行します。<code>card_ok</code> と <code>card_declined</code>{' '}
            は、支払いの成功と拒否を試すために決めた、テスト用のトークンです。
          </p>
          <p>
            テストではなく <code>let</code> や <code>before</code> の準備だけを共有したいときは、
            <code>shared_context</code> にまとめ、使うグループに <code>include_context</code>{' '}
            と書きます。値がどこで決まるかを追いにくくなるので、同じ準備を多くのファイルで使う場合に限ります。
          </p>
          {show('契約テストの結果を見る', () => setTested({ scene: 'renamed', tool: 'contract' }))}
          <p>
            失敗したのは、ミナト決済のテスト環境に対する1件だけです。ミナト決済は本番環境より先にテスト環境を変更するので、契約テストを毎日1回実行しておけば、本番環境が変わる前に気づけます。失敗したら決済サービスの提供元に変更の予定を確認し、スタブとコードを修正してください。
          </p>
          <p>
            「手数料の項目が追加された」に切り替えると、どのテストも成功します。アプリで使う項目だけを確認しているので、影響のない変更では失敗しません。
          </p>
          <p>
            契約テストは、ミナト決済のテスト環境が停止していると失敗します。レスポンスを待つ時間もかかるので、プルリクエストごとのCIではスタブとWebMockを使うテストだけを実行します。
          </p>
          <p>状況ごとに、どの方法なら問題が見つかるかをまとめます。</p>
          <Rows
            label="確認する方法ごとに見つかる問題"
            columns={['状況', ...toolOptions.map((t) => t.label)]}
            rows={changeOptions.map((c) => [c.label, ...toolOptions.map((t) => (found(c.value, t.value) ? '見つかる' : '見つからない'))])}
          />
          <p>
            毎日の照合なら、手数料の項目を除くどの状況も見つかります。ただし、見つかるのは参加者の予約や請求に問題が起きた後です。デプロイする前に見つけるために、テストも残します。
          </p>
          <Hint>
            実際のレスポンスを一度記録し、次からは記録したレスポンスを返すVCRというgemもあります。項目の多いレスポンスを手で書き写さずに済みますが、決済サービスの変更に気づけないのはWebMockと同じです。記録したファイルにAPIキーや個人情報が残らないように、保存する前に置き換える設定も必要です。
          </Hint>
          <Decision
            label="配送会社のAPIのテスト"
            hint="通販サイトは配送会社のAPIに届け先と荷物の大きさを送り、返ってきた送料を注文の金額に加えています。注文の金額を計算するコードのテストで、このAPIをどのように置き換えますか。"
            options={[
              [
                '送料を計算するクラスを、いつも600円を返すスタブに置き換える',
                '注文の金額を計算するコードを、短い時間で確認できます。配送会社に送信する内容は確認できないので、送料を計算するクラスのテストを、WebMockを使って別に書きます。',
                true,
              ],
              [
                '配送会社のAPIのレスポンスを、WebMockで置き換える',
                '送信する内容から金額の計算まで、まとめて確認できます。ただし、注文のテストを書くたびにレスポンスの登録が必要になり、APIの項目が変わると、すべてのテストを直すことになります。',
                false,
              ],
            ]}
          />
          <p>ここまでは、参加者がカードで支払う場合を扱いました。次の節では請求書で支払う会社に対応します。</p>
        </>
        <Invoicing show={show} select={(next) => setBill((now) => ({ ...now, ...next }))} />
        <Correction show={show} select={setFix} />
        <InvoicePdf show={show} select={setPdf} />
        <Dues show={show} select={setDues} />
      </Reading>
    </>
  )
}
