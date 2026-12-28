import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import { Hint, Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion } from '../../components/code'
import { Panel, usePanel } from '../../components/Lab'
import { Decision, Rows } from '../../components/Workshop'
import { errorName, mailData } from '../../labs/notices/mail'
import { outcomeRows, pickDomain, routeOptions, zone } from '../../labs/notices/domain'
import { stopData, stopTable } from '../../labs/notices/stops'
import { linkRows, type AddressView } from '../../labs/notices/address'
import {
  AddressLab,
  BuildLab,
  DomainLab,
  DraftLab,
  SendLab,
  StopLab,
  TraceLab,
  type BuildView,
  type DomainView,
  type DraftView,
  type SendView,
  type StopView,
  type TraceView,
} from './MailLab'
import mailer from '../../../examples/confirmation_mail/mailer.rb?raw'
import text from '../../../examples/confirmation_mail/views/reservation_mailer/confirmed.text.erb?raw'
import draft from '../../../examples/confirmation_mail/views/draft_mailer/time.text.erb?raw'
import locale from '../../../examples/confirmation_mail/ja.yml?raw'
import spec from '../../../examples/confirmation_mail/record_spec.rb?raw'
import stops from '../../../examples/mail_stops/app.rb?raw'
import stopRoutes from '../../../examples/mail_stops/record_spec.rb?raw'
import address from '../../../examples/email_change/app.rb?raw'

const { drafts } = mailData
/** 78文字を超えるヘッダーの行を、空白の位置で折り返す。 */
const fold = (line: string): string => {
  const at = line.length > 78 ? line.lastIndexOf(' ', 78) : -1
  return at < 5 ? line : `${line.slice(0, at)}\n${fold('    ' + line.slice(at + 1))}`
}
const dns = (...names: (keyof typeof zone)[]) => names.map((name) => `${name}.  TXT\n  "${zone[name]}"`).join('\n\n')

export function ConfirmationMail({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [build, setBuild] = useState<BuildView>({ parts: 'both', reader: 'html' })
  const [point, setPoint] = useState<DraftView>({ point: 'time', draft: 'before' })
  const [send, setSend] = useState<SendView>({ answer: 'accepted', errors: 'raise' })
  const [trace, setTrace] = useState<TraceView>({ fate: 'gone', depth: '1' })
  const [domain, setDomain] = useState<DomainView>({ setting: 'none', route: 'app' })
  const [stop, setStop] = useState<StopView>({ scene: 'gone', code: 'before' })
  const [change, setChange] = useState<AddressView>({ timing: 'now', password: 'silent', scene: 'typo' })
  return (
    <>
      <Panel ref={panel}>
        {tab === 0 ? (
          <BuildLab view={build} select={setBuild} />
        ) : tab === 1 ? (
          <DraftLab view={point} select={setPoint} />
        ) : tab === 2 ? (
          <SendLab view={send} select={setSend} />
        ) : tab === 3 ? (
          <TraceLab view={trace} select={setTrace} />
        ) : tab === 4 ? (
          <DomainLab view={domain} select={setDomain} />
        ) : tab === 5 ? (
          <StopLab view={stop} select={setStop} />
        ) : (
          <AddressLab view={change} select={setChange} />
        )}
      </Panel>
      <Reading id="54" tab={tab}>
        <>
          <h2>「予約できていますか」という問い合わせ</h2>
          <p>
            天体観測会に申し込んだ伊藤さんから、「完了画面を閉じてしまいました。予約できていますか」と問い合わせがありました。予約テーブルには予約番号1の行があり、ステータスは{' '}
            <code>confirmed</code> です。伊藤さんが後から自分で確認できるように、予約番号と開催日時をメールでも送ることにします。
          </p>
          <p>
            第51章では <code>Net::SMTP</code> を使い、宛先と短い文だけをSMTPサーバーに送りました。予約確認メールには差出人と件名を付け、本文に開催日時やリンクも書きます。RailsのAction Mailerを使うと、これらをまとめたメールを作成し、SMTPサーバーに送信できます。SMTPはメールを送信するときに使うプロトコルの名前です。この章でも、本人の画面から申し込んだときのメールだけを扱います。
          </p>
          <CodeBlock title="app/mailers/reservation_mailer.rb" lang="rb" code={extractRegion(mailer, 'mailer')} />
          <p>
            メールを作成するクラスをメーラーと呼びます。書き方はコントローラーに似ていて、<code>confirmed</code>{' '}
            でテンプレートに渡すインスタンス変数を設定し、<code>mail</code> に宛先と件名を渡します。差出人は <code>ApplicationMailer</code> の{' '}
            <code>default</code> で指定しました。本文はメソッドと同じ名前のテンプレートから作成します。下のテンプレートにある <code>in_time_zone</code>、<code>l</code>、<code>reservation_url</code>{' '}
            は次の節で説明します。
          </p>
          <CodeBlock title="app/views/reservation_mailer/confirmed.text.erb" lang="erb" code={text.trim()} />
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
            は第47章で作成した予約の受付処理です。予約をコミットしてから戻り値を返すので、次の行でメールを送信すれば、保存されなかった予約の確認メールを送ることはありません。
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
                '書名と期限を文章で書いたテキスト形式も用意する',
                'どちらの形式で表示しても、いつまでに何を返すかが分かります。2つの本文は同じ値から作成し、両方の内容をテストします。',
                true,
              ],
              [
                'HTML形式の表だけを用意する',
                'テキストで表示する人には、タグの混ざった本文が表示されることがあります。期限切れを色だけで示していると、色を見分けにくい人にも伝わりません。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>開催日時が「10:00 UTC」と表示された</h2>
          <p>
            最初に作成したテンプレートは日時の値をそのまま埋め込んでいました。メールの動作を試すために用意した小さなアプリには、第12章で設定した{' '}
            <code>config.time_zone</code> がありません。このアプリから送信すると、19時に始まるイベントの開催日時が10時と書かれていました。
          </p>
          <CodeBlock title="app/views/reservation_mailer/confirmed.text.erb（修正前）" lang="erb" code={draft.trim()} />
          {show('日時をそのまま埋め込む', () => setPoint({ point: 'time', draft: 'before' }))}
          <p>
            第15章で説明したように、データベースには日時をUTCで保存しています。Railsは読み込んだ日時を <code>config.time_zone</code>{' '}
            で設定したタイムゾーンに変換しますが、この設定がなければUTCのままです。<code>Tokyo</code> を設定しても、表示されるのは{' '}
            <code>{drafts.tokyo.replace('開催日時　', '')}</code> で、読みやすい書式ではありません。
          </p>
          <p>
            そこで、日本時間に変換してから、日時の書式を指定して表示します。第12章と同じように、書式は <code>ja.yml</code>{' '}
            に定義します。
          </p>
          <CodeBlock title="config/locales/ja.yml" lang="yml" code={locale.trim()} />
          {show('日本時間と曜日を表示する', () => setPoint({ point: 'time', draft: 'after' }))}
          <p>
            テンプレートの <code>in_time_zone("Tokyo")</code>{' '}
            は、日時を日本時間に変換するメソッドです。予約サービスでは <code>config.time_zone</code>{' '}
            を設定済みですが、本文に「日本時間」と書くので、設定が変わっても食い違わないように、テンプレートでも変換します。<code>l</code>{' '}
            は、第12章と同じように、日時を <code>ja.yml</code> で定義した書式の文字列に変換します。書式の <code>%a</code> は{' '}
            <code>abbr_day_names</code> の曜日に置き換わります。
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
          <p>
            送信に使うSMTPサーバーは同じファイルの <code>config.action_mailer.smtp_settings</code>{' '}
            に、ホスト名、ポート番号、ユーザー名、パスワードで指定します。指定しなければ、Railsを実行しているサーバーの25番ポートに接続します。パスワードは第17章で使ったcredentialsに保存し、このファイルには書きません。
          </p>
          <h3>複数の参加者に送るときの宛先</h3>
          <p>
            悪天候でイベントを中止するときは、予約中の全員にメールで通知します。一度に送信しようとして、宛先に全員のメールアドレスを指定しました。
          </p>
          <CodeBlock title="app/mailers/event_mailer.rb（修正前）" lang="rb" code={extractRegion(mailer, 'together')} />
          {show('全員のメールアドレスを1通の宛先に指定する', () => setPoint({ point: 'to', draft: 'before' }))}
          <p>
            メールを受信した人には、ほかの参加者のメールアドレスも見えます。第14章では名簿に表示する項目を予約番号と名前だけに絞りました。名簿にも載せていないメールアドレスを、このメールで参加者全員に公開したことになります。送信したメールは取り消せません。
          </p>
          <CodeBlock title="app/mailers/event_mailer.rb" lang="rb" code={extractRegion(mailer, 'each')} />
          {show('1人に1通ずつ作成する', () => setPoint({ point: 'to', draft: 'after' }))}
          <p>
            引数をイベントから予約に変更しました。中止した後は全員の予約が <code>cancelled</code> なので、
            <code>confirmed</code> で検索しても1件も見つかりません。呼び出す側では第39章の <code>call_off!</code>{' '}
            が返す、キャンセルした予約の配列から1件ずつ渡し、1人に1通ずつメールを作成します。途中で送信に失敗しても、誰まで送信したかを予約ごとに調べられます。
          </p>
          <h3>ブラウザでメールの表示を確認する</h3>
          <p>
            テンプレートを直すたびにメールを送信しなくても、Action Mailerのプレビューを使えば、開発環境のブラウザで表示を確認できます。次のクラスを作り、
            <code>http://localhost:3000/rails/mailers</code> を開きます。
          </p>
          <CodeBlock
            title="spec/mailers/previews/reservation_mailer_preview.rb"
            lang="rb"
            code={'class ReservationMailerPreview < ActionMailer::Preview\n  def confirmed = ReservationMailer.confirmed(Reservation.first)\nend'}
          />
          <p>
            一覧から <code>confirmed</code>{' '}
            を選ぶと、開発環境のデータベースにある予約の値で、HTML形式とテキスト形式を切り替えて表示できます。本番環境では、このURLは404になります。
          </p>
          <p>
            申し込みの画面を操作して、実際に作成されたメールを見たいときは、letter_openerというgemを使えます。
            <code>Gemfile</code> の <code>development</code> グループに追加し、
            <code>config/environments/development.rb</code> に{' '}
            <code>config.action_mailer.delivery_method = :letter_opener</code>{' '}
            と書くと、メールを送信せずにブラウザで開きます。コンテナの中で動かしていてブラウザが開かないときは、
            <code>tmp/letter_opener</code> に保存されたHTMLファイルを開いてください。
          </p>
          <h3>メールの内容をテストするRSpec</h3>
          <p>
            テストでは <code>delivery_method</code> を <code>:test</code>{' '}
            に設定します。メールはSMTPサーバーに送信されず、<code>deliveries</code>{' '}
            という配列に追加されるので、宛先や本文をテストで確認できます。
          </p>
          <CodeBlock title="spec/mailers/reservation_mailer_spec.rb" lang="rb" code={extractRegion(spec, 'spec')} />
          <p>
            <code>ticket</code> はこのテストのために作成した伊藤さんの予約です。<code>text_part</code> はテキスト形式、
            <code>html_part</code> はHTML形式の本文で、送信用にエンコードされた文字列を <code>decoded</code>{' '}
            で元に戻します。日時とリンクは両方の本文でテストしているので、片方のテンプレートだけを修正すると、このテストは失敗します。
          </p>
          <Decision
            label="前日のお知らせ"
            hint="病院で、診察の前日に送信するお知らせのメールを作成します。診察は明日の10時です。日時をどのように書きますか。"
            options={[
              [
                '8月21日（土）10:00',
                'いつ読んでも同じ日だと分かります。「明日」と書き添える場合も、日付を必ず入れます。',
                true,
              ],
              [
                '明日の10時',
                'メールが夜遅くに届き、翌朝に読まれることがあります。読んだ日を基準に考えると、日付が1日ずれます。',
                false,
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
            なので、何も出力されません。メールの送信状況を後から調べるには、予約番号と送信結果をアプリで記録します。記録するテーブルは第56章で作成します。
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
            予約は確定しているので、メールの送信結果に関係なく完了画面を表示したいところです。そのために、第55章でメールの送信をバックグラウンドジョブにします。
          </p>
          <Decision
            label="注文確認メールの送信エラー"
            hint="通販サイトで注文を保存した後、確認メールの宛先が拒否されました。注文した人の画面には何を表示しますか。"
            options={[
              [
                '「注文を受け付けました。確認メールは送信できませんでした」と表示する',
                '注文番号も表示し、メールアドレスを修正できるようにします。注文とメールの結果を分けて伝えているので、注文し直す必要がないと分かります。',
                true,
              ],
              [
                '「注文できませんでした」と表示する',
                '注文は保存されています。もう一度注文した人には、同じ商品が2つ届きます。',
                false,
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
            この節ではログレベルを <code>debug</code>、<code>raise_delivery_errors</code> を <code>true</code>{' '}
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
          <p>
            宛先のメールアドレスはSMTPサーバーのログと配信サービスにも残ります。第17章で作った保存場所の一覧に、この2つの場所となくなる時期を書き足しておきます。
          </p>
          <Decision
            label="会議の案内"
            hint="会議室の予約システムで、取引先から「案内のメールが届いていない」と連絡がありました。SMTPサーバーのログには、取引先のメールサーバーが受信したと記録されています。どう対応しますか。"
            options={[
              [
                '会議の日時を電話で伝え、迷惑メールフォルダを確認してもらう',
                '必要な日時はすぐに伝わります。案内が見つかれば、次から受信トレイに届くように、取引先でメールの設定を変えてもらえます。',
                true,
              ],
              [
                '同じ案内を再送する',
                '1通目が迷惑メールに振り分けられていれば、2通目も同じように振り分けられることがあります。取引先が気づいたときには、同じ案内が2通並んでいます。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>本物の確認メールが迷惑メールに入っていた</h2>
          <p>
            伊藤さんの問い合わせの後も「確認メールが迷惑メールフォルダに入っていた」という連絡が続きました。どのメールも、宛先のメールサーバーは受信しています。
          </p>
          <p>
            メールの差出人には、送信する側が好きなメールアドレスを書けます。別の人が <code>booking@events.example.com</code>{' '}
            を差出人にしたメールを送信することもできます。そこで、受信するメールサーバーは、差出人のドメインの持ち主が送信を認めたメールかどうかを確認します。確認できないメールは迷惑メールとして扱われたり、受信を拒否されたりします。
          </p>
          <p>
            確認に使う情報は、ドメインの持ち主がDNSに登録しておきます。第24章ではDNSを使い、ホスト名からIPアドレスを調べました。DNSには文字列を公開するTXTレコードもあり、メールを受信したサーバーはこの内容を参照します。
          </p>
          {show('何も登録していない場合を見る', () => setDomain({ setting: 'none', route: 'app' }))}
          <p>
            <code>events.example.com</code>{' '}
            には何も登録していませんでした。「なりすまし」に切り替えても、結果は変わりません。送信元のIPアドレスは違いますが、どちらが本物なのかを受信するサーバーが調べる方法はありません。
          </p>
          <h3>SPFによる送信サーバーの登録</h3>
          <p>SPFはそのドメインのメールを送信するサーバーを、DNSに登録しておく仕組みです。予約サービスのSMTPサーバーのIPアドレスを登録します。</p>
          <CodeBlock title="DNSに登録するTXTレコード（SPF）" lang="txt" code={dns('events.example.com')} />
          {show('SPFを登録した場合を見る', () => setDomain({ setting: 'spf', route: 'app' }))}
          <p>
            予約サービスから送信したメールは <code>pass</code> になりました。<code>-all</code> は登録していないサーバーから届いたメールを <code>fail</code>{' '}
            にする指定なので、なりすましは <code>fail</code> です。
          </p>
          <p>
            1つのドメインに登録できるSPFのレコードは1つだけです。社内のメールなどのレコードがすでにあれば、2つ目を足さずに、その行に <code>ip4:</code>{' '}
            や <code>include:</code> を書き加えます。2つあると確認の結果が <code>permerror</code>{' '}
            というエラーになり、社内のメールまでSPFで確認できなくなります。
          </p>
          <p>
            「転送されたメール」に切り替えると、こちらも <code>fail</code>{' '}
            になります。以前のメールアドレスに届いたメールを、新しいメールアドレスに転送している人がいるとします。受信するサーバーに接続するのは転送したサーバーなので、IPアドレスが登録した値と一致しません。
          </p>
          <h3>DKIMによるメールの署名</h3>
          <p>
            DKIMは、送信するサーバーがメールの本文と、差出人や件名などのヘッダーに署名を付ける仕組みです。署名には送信するサーバーだけが持つ秘密鍵を使い、署名を検証するための公開鍵をDNSに登録します。
          </p>
          <CodeBlock
            title="DNSに登録するTXTレコード（DKIM。公開鍵は途中まで）"
            lang="txt"
            code={dns('app._domainkey.events.example.com', 'haishin._domainkey.events.example.com')}
          />
          <p>
            <code>app</code> は予約サービスのSMTPサーバー、<code>haishin</code>{' '}
            はこの後で使う配信サービスの公開鍵です。署名はメールの一部なので、転送された後も残ります。本文が書き換えられていなければ、転送した先のサーバーでも検証に成功します。
          </p>
          <h3>DMARCによる扱いの指定</h3>
          <p>
            確認メールの送信を、外部の配信サービスに切り替えることにしました。SPFを登録しただけの状態で、配信サービスから送信します。
          </p>
          {show('配信サービスから送信した場合を見る', () => setDomain({ setting: 'spf', route: 'haishin' }))}
          <p>
            SPFの結果は <code>pass</code> です。ただし、確認したのは配信サービスのドメイン <code>mail.haishin.example</code> でした。SPFが調べるのは、SMTPの <code>MAIL FROM</code>{' '}
            で渡したメールアドレスのドメインです。伊藤さんの画面に表示される差出人のドメインとは限りません。
          </p>
          <p>
            DMARCは、SPFかDKIMで確認したドメインが差出人のドメインと一致するかを調べる仕組みです。一致しなかったメールの扱いを、ドメインの持ち主が <code>p</code> で指定します。
          </p>
          <CodeBlock title="DNSに登録するTXTレコード（DMARC）" lang="txt" code={dns('_dmarc.events.example.com')} />
          <Rows
            label="pに指定する値"
            columns={['p の値', '一致しなかったメールの扱い']}
            rows={[
              ['none', '扱いを指定しない。結果の報告だけを受け取る'],
              ['quarantine', '迷惑メールとして扱うように求める'],
              ['reject', '受信を拒否するように求める'],
            ]}
          />
          {show('署名を付けずに、拒否を指定した場合を見る', () => setDomain({ setting: 'unsigned', route: 'haishin' }))}
          <p>
            なりすましだけでなく、配信サービスから送信した本物のメールも拒否されます。DKIMの署名を付けていないため、差出人のドメインと一致するものがありません。転送されたメールも同じ理由で拒否されます。
          </p>
          <p>
            このような間違いに気づけるように、最初は <code>p=none</code> を登録します。受信したサーバーは送信元のIPアドレスごとに件数と確認の結果を集計し、<code>rua</code>{' '}
            に書いたメールアドレスへ報告します。報告を読んで、本物のメールを送信しているのに確認に失敗しているサーバーを探し、署名やDNSの登録を直します。失敗がなくなってから <code>quarantine</code>、<code>reject</code>{' '}
            の順に変更します。
          </p>
          {show('3つとも登録した場合を見る', () => setDomain({ setting: 'all', route: 'forwarded' }))}
          <p>
            転送されたメールのSPFは <code>fail</code>{' '}
            のままですが、DKIMの署名が差出人のドメインと一致したので、DMARCは <code>pass</code> になりました。受信したサーバーは確認の結果をメールのヘッダーに書き加えます。
          </p>
          <CodeBlock title="受信したメールのヘッダー（一部。長い行は折り返した）" lang="txt" code={pickDomain('all', 'forwarded').header.split('\n').map(fold).join('\n')} />
          <p>
            「迷惑メールに入る」と問い合わせを受けたら、自分宛てにも同じメールを送信し、<code>Authentication-Results</code>{' '}
            を調べてください。Gmailでは「メッセージのソースを表示」で開けます。登録した情報ごとの結果は次の表のとおりです。
          </p>
          <Rows label="登録した情報と送信元ごとの、DMARCの結果" columns={['DNSに登録した情報', ...routeOptions.map((r) => r.label)]} rows={outcomeRows} />
          <p>
            差出人のドメインを確認できても、受信トレイに入るとは限りません。迷惑メールとして報告された割合や、本文の内容も判定に使われます。
          </p>
          <Hint>
            Gmailは個人のアカウント宛てに送信するすべての人に、SPFかDKIMの設定を求めています。1日に5,000通以上を送信する場合は、SPF、DKIM、DMARCの3つが必要です（2026年12月24日に確認）。Amazon
            SESは送信するメールにDKIMの署名を付けるので、発行された公開鍵のレコードを自分のドメインのDNSに登録します。<code>MAIL FROM</code>{' '}
            のドメインはデフォルトではSESのものです。自分のドメインに変更すると、SPFでも差出人のドメインと一致します。
          </Hint>
          <Decision
            label="なりすましのメールの対策"
            hint="通販サイトのドメインを差出人にした、なりすましのメールが見つかりました。注文確認メールは自社のサーバーから、セールの案内は外部の配信サービスから送信しています。登録しているのはSPFだけです。今日、何を登録しますか。"
            options={[
              [
                'DMARCを p=reject で登録する',
                'なりすましのメールは拒否されます。配信サービスが送信するセールの案内も、差出人のドメインと一致しないので拒否されます。注文確認メールも、転送している人には届きません。',
                false,
              ],
              [
                '2つの送信元でDKIMの署名を設定し、DMARCを p=none で登録する',
                '報告を読むと、本物のメールが確認に成功しているかを調べられます。なりすましのメールはまだ拒否されないので、注文した人には公式の差出人と、確認する方法をサイトで知らせます。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>届かない宛先に送信を続け、配信サービスから警告された</h2>
          <p>
            配信サービスを使い始めて1か月後、「バウンスした割合が高くなっています」と警告が届きました。メールアドレスを変えた人や、入力を間違えた人にも、予約や変更のたびにメールを送信していたからです。
          </p>
          <p>
            存在しない宛先に何度も送信すると、迷惑メールの業者と区別できなくなります。配信サービスはこの割合が高いアカウントの送信を停止することがあります。停止されると、新しく予約した人にも確認メールが届きません。Amazon
            SESはバウンスした割合を2%未満、迷惑メールとして報告された割合を0.1%未満に保つように勧めています。第53章のように、プログラムから大量に会員登録されたときも、存在しないアドレスが使われていれば、バウンスした割合が上がります。
          </p>
          <h3>送信を止める宛先を記録する</h3>
          <p>
            配信サービスはバウンスや迷惑メールの報告があったことを、HTTPのリクエストなどで通知します。通知を受け取るURLの作り方と送信元の確認は第58章で扱うので、ここでは受け取った通知を使って送信を止める処理だけを作ります。
          </p>
          <CodeBlock title="バウンスの通知（Amazon SESの形式。一部）" lang="json" code={JSON.stringify(stopData.notice, null, 2)} />
          <CodeBlock title="db/migrate/20270610000000_create_mail_stops.rb（テーブル定義の部分）" lang="rb" code={extractRegion(stops, 'table')} />
          <p>
            <code>%i[email reason]</code> は <code>[:email, :reason]</code> と同じ配列です。宛先と理由の組み合わせにユニークインデックスを付け、同じ通知が2回届いても1行だけ保存します。
          </p>
          <CodeBlock title="app/models/delivery_notice.rb" lang="rb" code={extractRegion(stops, 'receive')} />
          <p>
            <code>receive</code> には、JSONをハッシュに変換し、第49章で使った <code>deep_symbolize_keys</code>{' '}
            でキーをシンボルにしてから渡します。<code>Permanent</code> は、宛先が存在しない場合のように、再送しても届かないエラーです。受信トレイがいっぱいの場合は <code>Transient</code>{' '}
            と通知されます。時間を置けば届くことがあるので、送信を止めません。
          </p>
          <CodeBlock title="app/models/mail_stop.rb と app/mailers/application_mailer.rb" lang="rb" code={extractRegion(stops, 'stop')} />
          <p>
            <code>before_deliver</code> に書いた処理は、メールを送信する直前に実行されます。<code>throw :abort</code>{' '}
            は送信を中止する書き方です。すべてのメーラーが継承するクラスに書いたので、画面やジョブのどこから送信しても、この確認が実行されます。<code>intersect?</code>{' '}
            は、2つの配列に同じ要素があるかを調べるメソッドです。
          </p>
          <p>
            <code>before_deliver</code> はRails 7.1で追加されました。7.0までのアプリでは、送信の直前に呼び出されるクラスを{' '}
            <code>register_interceptor</code> で登録し、<code>delivering_email</code> メソッドの中で{' '}
            <code>message.perform_deliveries = false</code> として送信を中止します。
          </p>
          {show('宛先が存在しなかった後の送信を見る', () => setStop({ scene: 'gone', code: 'after' }))}
          <p>
            送信を止めると、本人には確認メールが届かない理由が分かりません。会員が自分の予約を確認するマイページに「メールを届けられませんでした。メールアドレスを確認してください」と表示します。新しいメールアドレスは <code>mail_stops</code>{' '}
            にないので、変更した後はこれまでどおりに送信できます。
          </p>
          <h3>お知らせのメールを停止できるようにする</h3>
          <p>
            主催者から「過去の参加者に次のイベントを知らせたい」と依頼がありました。予約確認メールは予約した人に必要な連絡です。お知らせを受け取るかどうかは、本人に選んでもらいます。申し込み画面に「次のイベントのお知らせを受け取る」というチェックボックスを追加し、最初は選択していない状態にします。選択した会員と日時を保存し、お知らせはその会員だけに送ります。
          </p>
          <CodeBlock title="app/models/account.rb と app/mailers/news_mailer.rb（一部）" lang="rb" code={extractRegion(stops, 'news')} />
          <p>
            <code>generates_token_for</code>{' '}
            は会員のIDと用途を含む署名付きのトークンを作る機能です。トークンを受け取ったサーバーは署名を検証し、どの会員の手続きかを調べます。ログインしていなくても停止でき、番号を書き換えてほかの人のお知らせを止めることはできません。有効期限を指定していないので、以前に届いたメールからも停止できます。
          </p>
          <p>
            <code>generates_token_for</code> はRails 7.1で追加されました。7.0までのアプリではIDに用途を付けて署名する{' '}
            <code>signed_id</code> を使えます。
          </p>
          <p>
            <code>List-Unsubscribe</code> と <code>List-Unsubscribe-Post</code>{' '}
            は、配信を停止するURLをメールソフトに伝えるヘッダーです。対応しているメールソフトは停止のボタンを表示し、押されるとこのURLに <code>POST</code>{' '}
            を送信します。仕様では、この2つのヘッダーもDKIMの署名の対象に含めることになっています。1日に5,000通以上を送信する場合、Gmailはお知らせのメールにこの2つを付けることを求めています。
          </p>
          <h3>リンクの自動検査</h3>
          <p>最初に公開したコードでは、本文のリンクを開いただけでお知らせを停止していました。</p>
          <CodeBlock title="app/controllers/unsubscribes_controller.rb（修正前）" lang="rb" code={extractRegion(stops, 'draft')} />
          {show('リンクが自動で検査された場合を見る', () => setStop({ scene: 'scanned', code: 'before' }))}
          <p>
            会社のメールサーバーには、危険なページにつながらないかを調べるために、メールに書かれたリンクを自動で開くものがあります。本人がメールを読む前に、お知らせが停止していました。
          </p>
          <CodeBlock title="config/routes.rb（一部）" lang="rb" code={extractRegion(stopRoutes, 'routes')} />
          <CodeBlock title="app/controllers/unsubscribes_controller.rb" lang="rb" code={extractRegion(stops, 'unsubscribe')} />
          <p>
            <code>GET</code> ではボタンのある画面を表示し、<code>POST</code>{' '}
            を受け取ったときだけ停止するように修正しました。メールソフトが送信するリクエストにはCSRFトークンがないので、<code>create</code>{' '}
            だけ検証を省略し、URLのトークンで本人を確認します。
          </p>
          {show('修正したコードで、リンクが検査された場合を見る', () => setStop({ scene: 'scanned', code: 'after' }))}
          <p>前のメールで起きたことによって、次に送信するメールは次のように変わります。</p>
          <Rows label="前のメールの結果と、次の送信" columns={['前のメールで起きたこと', '予約確認メール', '次のイベントのお知らせ']} rows={stopTable} />
          <p>
            お知らせを迷惑メールとして報告されると、同じ宛先には予約確認メールも送れなくなります。停止の手続きが簡単なら、報告する代わりに停止してもらえます。お知らせの差出人には別のサブドメインを使い、件名と差出人の名前で何のメールかを分かるようにします。
          </p>
          <Hint>
            日本では特定電子メール法により、広告や宣伝のメールを送るには、原則として事前の同意が必要です。同意があったことの記録を保存し、メールには送信者の氏名や名称と、停止を申し込む方法を表示します。停止を申し込んだ人には送信できません。運用を始める前に、法務の担当者にも確認してください。なお、Gmailは迷惑メールとして報告した人をAmazon
            SESに知らせません。割合はGoogleのPostmaster Toolsで調べます。
          </Hint>
          <Decision
            label="学習塾のメール"
            hint="学習塾では授業の日程変更の連絡と夏期講習の案内を同じ差出人から保護者に送っています。案内が増えてから、迷惑メールとして報告する保護者が増えました。どのように変えますか。"
            options={[
              [
                '夏期講習の案内を送る回数を減らす',
                '新しく報告する人は減ると考えられます。すでに報告した保護者には日程変更の連絡も届いていないかもしれません。送信を止めた宛先を調べ、電話などで連絡します。',
                false,
              ],
              [
                '案内の差出人を分け、停止の手続きを付ける',
                '日程変更の連絡を受け取ったまま、案内だけを停止できます。配信サービスによっては、報告された宛先への送信がアカウント全体で止まるので、2種類のメールの止まり方を確認しておきます。',
                true,
              ],
            ]}
          />
          <p>次の節では、会員が自分でメールアドレスを変更する画面を作ります。</p>
        </>
        <>
          <h2>メールアドレスの入力を間違えるとログインできなくなる</h2>
          <p>
            メールが届かない人に「メールアドレスを確認してください」と表示することにしたので、会員が自分で変更できる画面も作ります。最初に書いたコードは、入力されたメールアドレスをすぐに保存していました。
          </p>
          <CodeBlock title="app/controllers/emails_controller.rb（修正前）" lang="rb" code={extractRegion(address, 'draft')} />
          <p>
            公開する前に、ステージングサーバーで3つの場面を試します。1つ目は入力の間違いです。伊藤さんは{' '}
            <code>ito@new.example.test</code> に変えるつもりで、<code>ito@nwe.example.test</code> と入力しました。
          </p>
          {show('入力した値をすぐに保存した場合を見る', () => setChange({ timing: 'now', password: 'silent', scene: 'typo' }))}
          <p>
            予約サービスにはメールアドレスでログインします。伊藤さんは変える前のアドレスでも、変えたつもりのアドレスでもログインできません。パスワードを再設定しようとしても、リンクは間違えた宛先に届きます。
          </p>
          <h3>届いたことを確認してから変更する</h3>
          <p>
            入力されたメールアドレスは <code>accounts</code> テーブルに追加した <code>new_email</code>{' '}
            カラムに保存します。そのアドレスに届いたリンクを本人が開いたら、<code>email</code> に移します。
          </p>
          <CodeBlock title="app/models/account.rb（追加する部分）" lang="rb" code={extractRegion(address, 'account')} />
          <p>
            <code>generates_token_for</code>{' '}
            は前の節で使った、署名付きのトークンを作る機能です。今度は1時間の期限とブロックを指定しました。ブロックの値はトークンに含まれ、リンクを開いたときの値と違えば無効になります。変更が終わると{' '}
            <code>new_email</code> は <code>NULL</code> に戻るので、同じリンクは1回しか使えません。
          </p>
          <p>
            トークンには署名が付いていますが、暗号化はされていません。リンクを受け取った人は、含まれている値を読めます。ブロックに <code>email</code>{' '}
            も書くと、伊藤さんの今のアドレスが、間違えた宛先の人に知られてしまいます。
          </p>
          <p>
            <code>normalizes</code> は第47章で使った、代入した値を整える機能です。ここでは前後の空白を取り除き、小文字にそろえます。
            <code>URI::MailTo::EMAIL_REGEXP</code>{' '}
            はRubyに用意されている、メールアドレスの形式を表す正規表現です。<code>format</code>{' '}
            のバリデーションは、値がこの形式と一致しなければエラーにします。
          </p>
          <CodeBlock title="app/controllers/new_emails_controller.rb" lang="rb" code={extractRegion(address, 'confirm')} />
          <p>
            リンクが自動で検査されても変わらないように、前の節と同じく <code>GET</code> ではボタンを表示し、
            <code>POST</code> で変更します。
          </p>
          <p>
            リンクを開いた人にはログインも求めます。間違えた宛先がほかの人のメールアドレスかもしれないからです。リンクだけで変更できると、受け取った人がボタンを押し、パスワードを再設定して伊藤さんとしてログインできるようになります。スマートフォンでメールを開いた場合など、まだログインしていなければ、第53章の{' '}
            <code>return_to</code> を使い、ログインした後にこの画面へ戻します。
          </p>
          {show('届いたことを確認する場合を見る', () => setChange({ timing: 'confirmed', password: 'silent', scene: 'typo' }))}
          <p>
            <code>email</code>{' '}
            は変わらなかったので、伊藤さんは今までどおりログインできます。変更の画面には入力した <code>new_email</code>{' '}
            を表示し、間違いに気づけるようにします。表の2行目は今のメールアドレスに送った通知で、次の場面で説明します。
          </p>
          <p>
            前の節の <code>mail_stops</code> はメールアドレスごとの記録なので、お知らせを停止した人がアドレスを変更すると、またお知らせが届きます。そこで <code>confirm_new_email!</code>{' '}
            では、前のアドレスに <code>unsubscribed</code> の行があれば、新しいアドレスの行も追加しています。
          </p>
          <h3>ログインしたままのパソコンで他人が変更する</h3>
          <p>
            2つ目は、伊藤さんが図書館の共有のパソコンでログアウトを忘れた場面です。次に使った人が自分のメールアドレスを入力しました。
          </p>
          {show('他人が操作した場合を見る', () => setChange({ timing: 'confirmed', password: 'silent', scene: 'shared' }))}
          <p>
            入力したのはその人自身のアドレスなので、リンクもその人に届きます。同じパソコンで開けば、伊藤さんとしてログインしたままなので、変更まで終わります。その後でパスワードを再設定すれば、どの端末からでもログインできます。
          </p>
          <p>そこで、新しいメールアドレスと一緒に、今のパスワードも入力してもらいます。</p>
          <CodeBlock title="app/controllers/emails_controller.rb" lang="rb" code={extractRegion(address, 'update')} />
          <p>
            <code>AccountMailer</code> には確認のリンクを送る <code>confirm_new_email</code>{' '}
            など、3種類のメールを作るメソッドを書きました。<code>if</code> で送るメールを変えている理由は、次の場面で説明します。
          </p>
          <p>
            <code>password_challenge</code> は <code>has_secure_password</code>{' '}
            を書いたモデルで使える属性です。値を入れて保存しようとすると、保存されているパスワードと一致するかをバリデーションで確認します。
            <code>nil</code>{' '}
            のときは確認しないので、項目を送信しなければ、今のパスワードを知らなくても変更できてしまいます。これを防ぐために、
            <code>with_defaults</code> で空文字を指定しています。
          </p>
          <p>
            <code>password_challenge</code> はRails 7.1で追加されました。7.0までのアプリでは{' '}
            <code>@account.authenticate(params[:current_password])</code> で確認します。
          </p>
          {show('今のパスワードを聞いた場合を見る', () => setChange({ timing: 'confirmed', password: 'asked', scene: 'shared' }))}
          <p>
            他人は今のパスワードを知らないので、変更できません。加えて、今のアドレスにも「メールアドレスの変更を受け付けました」と送ります。心当たりがなければ、本人がパスワードを再設定します。第13章で作った再設定の処理には{' '}
            <code>new_email: nil</code> を加え、確認が終わっていない変更も取り消されるようにしました。
          </p>
          <CodeBlock title="app/models/account.rb（パスワードの再設定）" lang="rb" code={extractRegion(address, 'password_reset')} />
          <Hint>
            OWASPの資料は、パスワードだけでログインするサービスなら、今のアドレスに届いたリンクも開いてもらうように勧めています。予約サービスでは、今のアドレスを使えなくなったために変更する人が多いので、通知だけにしました。今のアドレスを使えず、パスワードも忘れた人は、この画面では変更できません。問い合わせを受けたときに本人かどうかを確認する方法を、主催者と決めておきます。
          </Hint>
          <h3>登録済みのメールアドレスを入力する</h3>
          <p>
            3つ目は、伊藤さんが青木さんのアドレスを入力した場面です。
          </p>
          {show('修正前のコードで、青木さんのアドレスを入力した場合を見る', () =>
            setChange({ timing: 'now', password: 'silent', scene: 'taken' }),
          )}
          <p>
            <code>email</code>{' '}
            にはユニークインデックスがあるので、変更はできません。ただし、画面の表示から青木さんが会員だと分かります。第45章の会員登録で説明した方法と同じように、画面には確認のメールを送ったことだけを表示し、登録済みであることは青木さんへのメールで知らせます。
          </p>
          {show('修正したコードで、青木さんのアドレスを入力した場合を見る', () =>
            setChange({ timing: 'confirmed', password: 'asked', scene: 'taken' }),
          )}
          <p>
            画面の表示は、登録されていないアドレスを入力した場合と同じになりました。
          </p>
          <p>
            リンクを送った後に、別の会員が同じアドレスを登録することもあります。その場合はボタンを押したときに{' '}
            <code>RecordNotUnique</code> が発生するので、もう一度、変更を申し込んでもらいます。第45章のように <code>uniqueness</code>{' '}
            を書いた会員モデルでは、先に <code>RecordInvalid</code> が発生するので、どちらも <code>rescue</code> に書きます。
          </p>
          <p>
            この画面を使うと、他人のアドレスにも確認のメールを送れます。何度も送れないように、第17章で使った{' '}
            <code>rate_limit</code> で回数を制限します。
          </p>
          <h3>リンクが使える条件をテストする</h3>
          <p>
            公開する前に、リンクを開く人と時期を変えて、変更されるかを確認しました。自動の検査は <code>GET</code>
            、ほかはボタンを押したときの <code>POST</code> の結果です。記録に使ったアプリは、ログインしていない人をログイン画面へ移さず、第13章と同じように401を返します。
          </p>
          <Rows label="リンクを開いた条件と結果" columns={['リンクを開いた条件', 'ステータスコード', 'メールアドレス']} rows={linkRows} />
          <h3>Deviseを使っているアプリ</h3>
          <p>
            Deviseにも、届いたことを確認してから変更する機能があります。引き継いだアプリでは次の表の設定を確認します。
          </p>
          <Rows
            label="Devise 5.0でメールアドレスを変更するときの動作"
            columns={['確認すること', 'Devise 5.0の動作']}
            rows={[
              [
                '新しいアドレスに届いたことを確認するか',
                'モデルに :confirmable を加え、reconfirmable が true なら確認する。それまでは unconfirmed_email に保存する',
              ],
              ['今のパスワードを聞くか', '標準の変更画面では聞く'],
              ['今のアドレスにも知らせるか', 'send_email_changed_notification を true にすると知らせる。デフォルトは false'],
              ['リンクの期限', 'confirm_within で指定する。デフォルトは無期限'],
              ['リンクを開いた人にログインを求めるか', '求めない。開いただけで変更が終わる'],
            ]}
          />
          <p>
            第13章で調べた写真クラブの会員サイトは、<code>:confirmable</code>{' '}
            を使っていません。入力を間違えた会員はそのままログインできなくなります。<code>:confirmable</code>{' '}
            を加えるときは、先に今の会員の <code>confirmed_at</code>{' '}
            に日時を入れておきます。空のままだと、今の会員も確認が済んでいないと判定され、全員がログインできなくなるからです。
          </p>
          <Decision
            label="給与の振込口座の変更"
            hint="社員が給与の振込口座を自分で変更できる画面を作ります。このアプリは一度ログインすると2週間使えます。変更するときに何を確認しますか。"
            options={[
              [
                'ログインしているので、変更した後にメールで知らせる',
                'ログインしたままのパソコンを使えば、他人でも口座を変更できます。本人がメールに気づくのが振り込みの後なら、お金が戻らないかもしれません。',
                false,
              ],
              [
                '今のパスワードを聞き、本人に知らせてから次の給与に反映する',
                '変更する直前に、本人かどうかを確認できます。反映するまでに日数があれば、心当たりのない変更を取り消せます。第93章で扱う確認コードも候補になります。',
                true,
              ],
            ]}
          />
          <p>
            これで、会員が自分でメールアドレスを直せるようになりました。次の章では、メールの送信に時間がかかる日でも、完了画面をすぐに表示できるようにします。
          </p>
        </>
      </Reading>
    </>
  )
}
