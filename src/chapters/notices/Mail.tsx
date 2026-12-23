import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import { Hint, Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion } from '../../components/code'
import { usePanel } from '../../components/Lab'
import { Decision, Rows } from '../../components/Workshop'
import { errorName, mailData } from '../../labs/notices/mail'
import { BuildLab, DraftLab, SendLab, TraceLab, type BuildView, type DraftView, type SendView, type TraceView } from './MailLab'
import mailer from '../../../examples/confirmation_mail/mailer.rb?raw'
import text from '../../../examples/confirmation_mail/views/reservation_mailer/confirmed.text.erb?raw'
import draft from '../../../examples/confirmation_mail/views/draft_mailer/time.text.erb?raw'
import locale from '../../../examples/confirmation_mail/ja.yml?raw'
import spec from '../../../examples/confirmation_mail/record_spec.rb?raw'

const { drafts } = mailData

export function ConfirmationMail({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [build, setBuild] = useState<BuildView>({ parts: 'both', reader: 'html' })
  const [point, setPoint] = useState<DraftView>({ point: 'time', draft: 'before' })
  const [send, setSend] = useState<SendView>({ answer: 'accepted', errors: 'raise' })
  const [trace, setTrace] = useState<TraceView>({ fate: 'gone', depth: '1' })
  return (
    <>
      <div className="server-panel" ref={panel} tabIndex={-1}>
        {tab === 0 ? (
          <BuildLab view={build} select={setBuild} />
        ) : tab === 1 ? (
          <DraftLab view={point} select={setPoint} />
        ) : tab === 2 ? (
          <SendLab view={send} select={setSend} />
        ) : (
          <TraceLab view={trace} select={setTrace} />
        )}
      </div>
      <Reading id="42" tab={tab}>
        <>
          <h2>「予約できていますか」という問い合わせ</h2>
          <p>
            天体観測会に申し込んだ伊藤さんから、「完了画面を閉じてしまいました。予約できていますか」と問い合わせがありました。予約テーブルには予約番号1の行があり、ステータスは{' '}
            <code>confirmed</code> です。伊藤さんが後から自分で確認できるように、予約番号と開催日時をメールでも送ることにします。
          </p>
          <p>
            メールは差出人、宛先、件名、本文をまとめたデータです。アプリはメールを作成し、配信を担当するSMTPサーバーに送信します。SMTPはメールを送信するときに使うプロトコルです。RailsではAction Mailerを使って、メールを作成し、SMTPサーバーに送信します。
          </p>
          <CodeBlock title="app/mailers/reservation_mailer.rb" lang="rb" code={extractRegion(mailer, 'mailer')} />
          <p>
            メールを作成するクラスをメーラーと呼びます。書き方はコントローラーに似ていて、<code>confirmed</code>{' '}
            でテンプレートに渡すインスタンス変数を設定し、<code>mail</code> に宛先と件名を渡します。差出人は <code>ApplicationMailer</code> の{' '}
            <code>default</code> で指定しました。本文はメソッドと同じ名前のテンプレートから作成します。下のテンプレートにある <code>in_time_zone</code>、<code>l</code>、<code>reservation_url</code>{' '}
            は次の節で説明します。
          </p>
          <CodeBlock title="app/views/reservation_mailer/confirmed.text.erb" lang="txt" code={text.trim()} />
          <h3>HTML形式とテキスト形式</h3>
          <p>
            メールの本文には表やリンクを使えるHTML形式と、文字だけのテキスト形式があります。<code>confirmed.html.erb</code> と{' '}
            <code>confirmed.text.erb</code>{' '}
            の両方を用意すると、Action Mailerは2つの本文を含むマルチパートメールを1通作成します。どちらの本文が表示されるかは、受信した側のメールソフトで決まります。
          </p>
          <p>まず、HTMLのテンプレートだけを用意した場合を見ます。</p>
          {show('HTML形式だけのメールを、テキストで表示する', () => setBuild({ parts: 'html', reader: 'text' }))}
          <p>
            予約番号が <code>&lt;td&gt;</code>{' '}
            などのタグに囲まれて表示されました。メールソフトがタグを取り除いて表示する場合もありますが、どのように表示されるかを送信する側では決められません。
          </p>
          {show('マルチパートメールを、テキストで表示する', () => setBuild({ parts: 'both', reader: 'text' }))}
          <p>
            今度はテキスト形式の本文が表示されます。日時の書き方を変えるときは、2つのテンプレートを一緒に修正してください。片方を忘れると、どちらの形式で表示するかによって、日時の書き方が変わります。
          </p>
          <h3>メールの作成と送信の違い</h3>
          <p>
            コントローラーでは予約を保存した後で <code>deliver_now</code> を呼び出します。
          </p>
          <CodeBlock title="app/controllers/reservations_controller.rb" lang="rb" code={extractRegion(mailer, 'create')} />
          <p>
            <code>BookingIntake.call</code>{' '}
            は第37章で作成した予約の受付処理です。予約をコミットしてから戻り値を返すので、次の行でメールを送信すれば、保存されなかった予約の確認メールを送ることはありません。
          </p>
          <p>
            <code>ReservationMailer.confirmed(reservation)</code>{' '}
            を呼び出しただけでは、SMTPサーバーが受け付けたメールは{mailData.built.before}通でした。<code>deliver_now</code>{' '}
            まで呼び出すと{mailData.built.after}通になりました。<code>deliver_now</code>{' '}
            はその場でSMTPサーバーに接続し、送信が終わるまで次の行に進みません。
          </p>
          <Decision
            label="返却期限のお知らせ"
            hint="図書館で、返却期限を通知するメールを作成します。書名と期限を、色分けした表で見せる案が出ました。本文はどの形式で用意しますか。"
            options={[
              [
                'HTML形式の表だけを用意する',
                'テキストで表示する人には、タグの混ざった本文が表示されることがあります。期限切れを色だけで示していると、色を見分けにくい人にも伝わりません。',
              ],
              [
                '書名と期限を文章で書いたテキスト形式も用意する',
                'どちらの形式で表示しても、いつまでに何を返すかが分かります。2つの本文は同じ値から作成し、両方の内容をテストします。',
              ],
            ]}
          />
        </>
        <>
          <h2>開催日時が「10:00 UTC」と表示された</h2>
          <p>
            最初に作成したテンプレートは日時の値をそのまま埋め込んでいました。<code>config.time_zone</code>{' '}
            を設定していない状態で試しに送信すると、19時に始まるイベントの開催日時が10時と書かれていました。
          </p>
          <CodeBlock title="app/views/reservation_mailer/confirmed.text.erb（修正前）" lang="txt" code={draft.trim()} />
          {show('日時をそのまま埋め込む', () => setPoint({ point: 'time', draft: 'before' }))}
          <p>
            第14章で説明したように、データベースには日時をUTCで保存しています。Railsは読み込んだ日時を <code>config.time_zone</code>{' '}
            で設定したタイムゾーンに変換しますが、この設定がなければUTCのままです。第14章のように <code>Tokyo</code> を設定していても、表示されるのは{' '}
            <code>{drafts.tokyo.replace('開催日時　', '')}</code> で、読みやすい書式ではありません。
          </p>
          <p>
            そこで、日本時間に変換してから、日時の書式を指定して表示します。書式は言語ごとの設定ファイルに定義します。
            <code>config.i18n.default_locale</code> に <code>:ja</code> を設定すると、次の <code>ja.yml</code> の書式が使われます。
          </p>
          <CodeBlock title="config/locales/ja.yml" lang="yml" code={locale.trim()} />
          {show('日本時間と曜日を表示する', () => setPoint({ point: 'time', draft: 'after' }))}
          <p>
            テンプレートの <code>in_time_zone("Tokyo")</code> は、日時を日本時間に変換するメソッドです。<code>l</code> は第14章の{' '}
            <code>I18n.l</code> と同じで、日時を <code>ja.yml</code> で定義した書式の文字列に変換します。書式の <code>%a</code> は{' '}
            <code>abbr_day_names</code> の曜日に置き換わります。<code>%-m</code> にある <code>-</code>{' '}
            は、先頭の0を省く指定です。
          </p>
          <p>
            メールは転送されたり、何日も後に読み返されたりします。年、曜日、「日本時間」まで書いておけば、メールだけを読んでも開催日時を取り違えません。
          </p>
          <h3>リンクに必要なホスト名</h3>
          <p>
            Webページのリンクは <code>/reservations/1</code>{' '}
            のようなパスだけでも機能します。ブラウザが表示中のページのホスト名を補うからです。メールには基準になるページがないので、ホスト名は補われません。
          </p>
          {show('リンクをパスだけで書く', () => setPoint({ point: 'link', draft: 'before' }))}
          <p>
            メールのテンプレートでは、末尾が <code>_path</code> のヘルパーを使えませんでした。ホスト名を含むURLを生成する{' '}
            <code>reservation_url</code> に変更し、使用するホスト名を設定します。
          </p>
          <CodeBlock
            title="config/environments/production.rb"
            lang="rb"
            code={'config.action_mailer.default_url_options = {\n  host: "events.example.com", protocol: "https"\n}'}
          />
          <p>
            この設定がないと、<code>reservation_url</code> も <code>Missing host to link to!</code>{' '}
            というエラーになります。コントローラーは受信したリクエストからホスト名を取得できますが、メーラーはリクエストを参照できません。
          </p>
          <h3>複数の参加者に送るときの宛先</h3>
          <p>
            悪天候でイベントを中止するときは、予約中の全員にメールで通知します。一度に送信しようとして、宛先に全員のメールアドレスを指定しました。
          </p>
          <CodeBlock title="app/mailers/event_mailer.rb（修正前）" lang="rb" code={extractRegion(mailer, 'together')} />
          {show('全員のメールアドレスを1通の宛先に指定する', () => setPoint({ point: 'to', draft: 'before' }))}
          <p>
            メールを受信した人には、ほかの参加者のメールアドレスも見えます。第13章では名簿に表示する項目を予約番号と名前だけに絞りました。名簿にも載せていないメールアドレスを、このメールで参加者全員に公開したことになります。送信したメールは取り消せません。
          </p>
          <CodeBlock title="app/mailers/event_mailer.rb" lang="rb" code={extractRegion(mailer, 'each')} />
          {show('1人に1通ずつ作成する', () => setPoint({ point: 'to', draft: 'after' }))}
          <p>
            引数をイベントから予約に変更しました。呼び出す側では、<code>confirmed</code>{' '}
            の予約を1件ずつ渡し、1人に1通ずつメールを作成します。途中で送信に失敗しても、誰まで送信したかを予約ごとに調べられます。
          </p>
          <h3>メールの内容をテストするRSpec</h3>
          <p>
            テストでは <code>delivery_method</code> を <code>:test</code>{' '}
            に設定します。メールはSMTPサーバーに送信されず、<code>deliveries</code>{' '}
            という配列に追加されるので、宛先や本文をテストで確認できます。
          </p>
          <CodeBlock title="spec/mailers/reservation_mailer_spec.rb" lang="rb" code={extractRegion(spec, 'spec')} />
          <p>
            <code>ticket</code> は、このテストのために作成した伊藤さんの予約です。<code>text_part</code> はテキスト形式、
            <code>html_part</code> はHTML形式の本文で、送信用にエンコードされた文字列を <code>decoded</code>{' '}
            で元に戻します。日時とリンクは両方の本文でテストしているので、片方のテンプレートだけを修正すると、このテストは失敗します。
          </p>
          <Decision
            label="前日のお知らせ"
            hint="病院で、診察の前日に送信するお知らせのメールを作成します。診察は明日の10時です。日時をどのように書きますか。"
            options={[
              [
                '明日の10時',
                'メールが夜遅くに届き、翌朝に読まれることがあります。読んだ日を基準に考えると、日付が1日ずれます。',
              ],
              [
                '8月21日（土）10:00',
                'いつ読んでも同じ日だと分かります。「明日」と書き添える場合も、日付を必ず入れます。',
              ],
            ]}
          />
        </>
        <>
          <h2>メールの送信に失敗し、申し込んだ人に500が返った</h2>
          <p>
            確認メールの送信を追加した後、申し込みのボタンを押した伊藤さんに500のエラーページが表示されました。Railsのログには、メールを送信したときの例外が記録されています。何が起きたのかを、RailsとSMTPサーバーの通信から調べます。
          </p>
          <p>
            SMTPでは、Railsがコマンドを送信するたびに、SMTPサーバーが3桁のステータスコードを返します。最初の桁を見ると、次に何をすればよいかが分かります。
          </p>
          <Rows
            label="SMTPのステータスコード"
            columns={['最初の桁', '意味', '例']}
            rows={[
              ['2', '成功', '250 OK'],
              ['3', '続きのデータを待っている', '354 End data with .'],
              ['4', '一時的なエラー。後で再送すれば、受け付けられることがある', '451 Try again later'],
              ['5', '恒久的なエラー。同じ内容を再送しても受け付けられない', '550 No such user'],
            ]}
          />
          <p>まず、SMTPサーバーがメールを受け付けた場合の通信を見ます。</p>
          {show('SMTPサーバーがメールを受け付けた場合を見る', () => setSend({ answer: 'accepted', errors: 'raise' }))}
          <p>
            「最初から」を押し、「次へ」で1ステップずつ進めてください。Railsは差出人、宛先、本文の順に送信しています。本文の終わりを示す <code>.</code>{' '}
            に250が返ると、SMTPサーバーがメールを受け付けたことになります。受け付けたSMTPサーバーはメールを宛先に配信するか、配信できなかったことを差出人に通知する責任を負います。
          </p>
          <h3>宛先が拒否された場合</h3>
          <p>SMTPサーバーが宛先を拒否した場合も試します。</p>
          {show('宛先が拒否された場合を見る', () => setSend({ answer: 'unknown', errors: 'raise' }))}
          <p>
            ステータスコード550が返り、Railsでは <code>{errorName('unknown')}</code>{' '}
            という例外が発生しました。550の後の <code>5.1.1</code>{' '}
            は理由を詳しく分類した番号で、宛先のメールアドレスが存在しないことを表します。伊藤さんにはエラーページが表示されましたが、予約テーブルには予約が1件保存されています。もう一度申し込むと、今度は予約済みのエラーになります。
          </p>
          <h3>送信エラーを無視する設定</h3>
          <p>
            <code>raise_delivery_errors</code> を <code>false</code>{' '}
            に設定すると、送信に失敗しても例外が発生しません。新しく作成したRailsアプリの開発環境では、この値が <code>false</code> です。
          </p>
          {show('送信エラーを無視する設定に変える', () => setSend({ answer: 'unknown', errors: 'ignore' }))}
          <p>
            完了画面が表示されました。ところが、宛先が拒否されたのに、ログには <code>Delivered mail</code>{' '}
            と出力されています。Railsは、送信の処理が例外を発生させずに終わると、この行を出力します。送信エラーを無視する設定では拒否されたメールでも同じ行になるので、失敗に気づけません。
          </p>
          <Hint>
            この行が出力されるのは、ログレベルが <code>debug</code>{' '}
            のときだけです。Railsの本番環境のデフォルトは <code>info</code>{' '}
            なので、何も出力されません。メールの送信状況を後から調べるには、予約番号と送信結果をアプリで記録します。記録するテーブルは第44章で作成します。
          </Hint>
          <h3>レスポンスが返らない場合</h3>
          <p>SMTPサーバーがレスポンスを返す前に、通信が途切れることもあります。</p>
          {show('最後のレスポンスが返らない場合を見る', () => setSend({ answer: 'silent', errors: 'raise' }))}
          <p>
            SMTPサーバーはメールを受け付けましたが、250を返しませんでした。Railsは設定された時間だけ待ち、<code>{errorName('silent')}</code>{' '}
            を発生させます。メールを受け付けた記録が残っているのはSMTPサーバーだけです。Rails側の例外を見ても、メールを送信できたかどうかは分かりません。
          </p>
          <p>
            「一時的なエラー」と「接続できない」も試してください。発生した例外を見ると、SMTPサーバーがメールを受け付けたかどうかと、次にすることを判断できます。
          </p>
          <Rows
            label="例外ごとの送信結果と対応"
            columns={['例外', 'SMTPサーバーが受け付けたか', '対応']}
            rows={[
              [errorName('unknown')!, '受け付けていない', '理由を調べる。宛先の誤りなら本人に確認する'],
              [errorName('busy')!, '受け付けていない', '時間を置いて再送する'],
              [errorName('closed')!, '受け付けていない', 'SMTPサーバーの状態と接続先の設定を調べる'],
              [errorName('silent')!, '分からない', 'SMTPサーバーのログを調べる'],
            ]}
          />
          <p>
            予約は確定しているので、メールの送信結果に関係なく完了画面を表示したいところです。そのために、第43章でメールの送信をバックグラウンドジョブにします。
          </p>
          <Decision
            label="注文確認メールの送信エラー"
            hint="通販サイトで注文を保存した後、確認メールの宛先が拒否されました。注文した人の画面には何を表示しますか。"
            options={[
              [
                '「注文できませんでした」と表示する',
                '注文は保存されています。もう一度注文した人には、同じ商品が2つ届きます。',
              ],
              [
                '「注文を受け付けました。確認メールは送信できませんでした」と表示する',
                '注文番号も表示し、メールアドレスを修正できるようにします。注文とメールの結果を分けて伝えているので、注文し直す必要がないと分かります。',
              ],
            ]}
          />
        </>
        <>
          <h2>「送信しました」と答えたのに、届いていなかった</h2>
          <p>
            別の日に、伊藤さんから「メールが届いていません」と問い合わせがありました。Railsのログには <code>Delivered mail</code>{' '}
            と出力されていたので、担当者は「送信しました」と答えました。ところが、伊藤さんにはまだメールが届いていません。
          </p>
          <p>
            この節では、ログレベルを <code>debug</code>、<code>raise_delivery_errors</code> を <code>true</code>{' '}
            に設定しています。<code>Delivered mail</code> と出力されていれば、SMTPサーバーはメールを受け付けています。
          </p>
          <p>アプリが送信したメールは、本人に直接届くわけではなく、いくつかのサーバーを経由します。</p>
          <ol>
            <li>RailsがSMTPサーバーにメールを送信する</li>
            <li>SMTPサーバーが、宛先のメールサーバーにメールを転送する</li>
            <li>宛先のメールサーバーが、受信トレイか迷惑メールフォルダにメールを入れる</li>
            <li>本人がメールを開く</li>
          </ol>
          <p>記録を順番に調べて、どこまで届いたかを確認します。</p>
          {show('Railsのログまで調べる', () => setTrace({ fate: 'gone', depth: '1' }))}
          <p>
            「SMTPサーバーが受け付けた後の結果」を順番に切り替えてください。4つのどれを選んでも、Railsのログは同じです。Railsのログに残るのは上の一覧の1、つまりSMTPサーバーへの送信の結果だけだからです。
          </p>
          <h3>バウンスメール</h3>
          <p>次に、SMTPサーバーのログを調べます。</p>
          {show('SMTPサーバーのログまで調べる', () => setTrace({ fate: 'gone', depth: '2' }))}
          <p>
            宛先のメールサーバーは「ユーザーが存在しない」というエラーを返していました。伊藤さんに確認すると、先月メールアドレスを変えたという回答がありました。
          </p>
          <p>
            SMTPサーバーはすでにメールを受け付けた後なので、このエラーをRailsに返すことはできません。代わりに、配信できなかったことを通知するメールを、差出人のメールアドレスに送信します。この通知をバウンスメールと呼びます。
          </p>
          <p>
            この例の差出人は <code>booking@events.example.com</code>{' '}
            です。このアドレスに届くメールを誰も読んでいなければ、参加者に届いていないことに気づけません。差出人のメールアドレスを決めるときは、バウンスメールを誰が確認するかも決めておきます。
          </p>
          <h3>ログでは区別できない場合</h3>
          <p>宛先のメールサーバーが受信しても、本人がメールに気づくとは限りません。</p>
          {show('迷惑メールに振り分けられた場合を調べる', () => setTrace({ fate: 'junk', depth: '2' }))}
          <p>
            「受信トレイに届いた」に切り替えて比べてください。SMTPサーバーのログは同じです。宛先のメールサーバーがどのフォルダに入れたかは、送信する側のログには残りません。ここから先は本人に確認します。
          </p>
          <p>記録ごとに、分かることと、まだ分からないことをまとめます。</p>
          <Rows
            label="調べた記録と、分かること"
            columns={['調べた記録', '分かること', 'まだ分からないこと']}
            rows={[
              ['予約テーブル', '予約は確定している', 'メールを送信したか'],
              ['Railsのログ', 'SMTPサーバーがメールを受け付けた', '宛先のメールサーバーに転送したか'],
              ['SMTPサーバーのログ', '宛先のメールサーバーが受信した、または拒否した', '本人がメールに気づいたか'],
              ['本人の回答', 'メールを読めた、または見つからない', '見つからない場合に、どこで届かなくなったか'],
            ]}
          />
          <p>
            まず、伊藤さんに「予約は確定しています。予約番号は1です」と伝えます。次に、メールについて調べて分かったことを説明します。宛先のメールサーバーがエラーを返していれば、今使っているメールアドレスを確認します。受信していれば、迷惑メールフォルダを調べてもらいます。メールが届いていなくても予約が有効だと分かれば、慌てて申し込み直す必要はありません。
          </p>
          <Hint>
            メールには1通ごとに <code>Message-ID</code>{' '}
            という識別子が付きます。SMTPサーバーのログにも同じ値が残っていれば、時刻や宛先で検索するより正確に、1通のメールを追跡できます。ただし、Amazon
            SESのように、この値を自分で付け直す配信サービスもあります。その場合は、配信サービスが返したIDを記録しておきます。
          </Hint>
          <Decision
            label="会議の案内"
            hint="会議室の予約システムで、取引先から「案内のメールが届いていない」と連絡がありました。SMTPサーバーのログには、取引先のメールサーバーが受信したと記録されています。どう対応しますか。"
            options={[
              [
                '同じ案内を再送する',
                '1通目が迷惑メールに振り分けられていれば、2通目も同じように振り分けられることがあります。取引先が気づいたときには、同じ案内が2通並んでいます。',
              ],
              [
                '会議の日時を電話で伝え、迷惑メールフォルダを確認してもらう',
                '必要な日時はすぐに伝わります。案内が見つかれば、次から受信トレイに届くように、取引先でメールの設定を変えてもらえます。',
              ],
            ]}
          />
        </>
      </Reading>
    </>
  )
}
