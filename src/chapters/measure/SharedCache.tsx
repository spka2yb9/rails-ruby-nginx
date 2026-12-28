import type { ReactNode } from 'react'
import { CodeBlock, extractRegion } from '../../components/code'
import { Decision } from '../../components/Workshop'
import type { FormWay, SharedPage } from '../../labs/measure/stale'
import pages from '../../../examples/stale_seats/pages.rb?raw'
import nginx from '../../../examples/stale_seats/shared.nginx.conf?raw'
import events from '../../../examples/shared_form/ways/token/app/controllers/events_controller.rb?raw'
import tokens from '../../../examples/shared_form/ways/token/app/controllers/csrf_tokens_controller.rb?raw'
import entry from '../../../examples/shared_form/ways/token/app/javascript/entry.js?raw'

/** 第82章の2つ目の節。複数の人が使うキャッシュに、保存してよいページと保存してはいけない内容。 */
export function SharedCache({
  show,
  open,
  send,
}: {
  show: (label: string, action: () => void) => ReactNode
  open: (page: SharedPage) => void
  send: (form: FormWay) => void
}) {
  return (
    <>
      <h2>青木さんの画面に、伊藤さんの予約が表示された</h2>
      <p>
        ブラウザに保存したページを使えるのは、そのブラウザで開き直した人だけです。NginxやCDN（ユーザーに近い場所のサーバーからレスポンスを返すサービス）に保存すると、複数の人に同じ内容を返せます。このように複数の人で使うキャッシュを、共有キャッシュと呼びます。
      </p>
      <p>
        共有キャッシュに保存してよいかどうかも、<code>Cache-Control</code> で指定します。<code>private</code>{' '}
        はブラウザだけに保存を許可する指定、<code>public</code> は共有キャッシュにも許可する指定です。
      </p>
      <CodeBlock title="app/controllers/events_controller.rb" lang="rb" code={extractRegion(pages, 'shared')} />
      {show('募集ページを共有キャッシュに保存する', () => open('open'))}
      <p>
        募集ページは全員に同じ内容を返すので、伊藤さんに返したレスポンスを、青木 葵さんにもそのまま返せます。有効期限内なら、2人目以降のリクエストをRailsが処理する必要はありません。
      </p>
      <p>本人の予約を表示するページにも同じ指定をすると、どうなるでしょうか。</p>
      {show('自分の予約を共有キャッシュに保存する', () => open('ignored'))}
      <p>
        青木さんの画面に、伊藤さんの予約が表示されました。Nginxはキャッシュを有効にしても、デフォルトでは <code>Set-Cookie</code>{' '}
        が付いたレスポンスを保存しません。「自分の予約（public）」に切り替えると、2人のリクエストをどちらもRailsが処理したことが分かります。青木さんの画面に伊藤さんの予約が表示されたのは、次の設定でこの判定を無効にしたからです。
      </p>
      <CodeBlock title="Nginxの設定（個人のページには使わない）" lang="nginx" code={extractRegion(nginx, 'ignore')} />
      <p>
        Nginxの判定だけに頼らず、個人の情報を含むページには <code>public</code>{' '}
        を指定しないようにします。何も指定しなければ、Railsが <code>max-age=0, private, must-revalidate</code> を付けます。
      </p>
      <h3>共有キャッシュだけに有効期限を付ける</h3>
      <p>
        <code>expires_in 1.minute, public: true</code>{' '}
        では、共有キャッシュのほかにブラウザも1分間保存します。Nginxは保存してから何秒たったかをブラウザに伝えません。1分近く前のページが届いても、ブラウザはそこからさらに1分使うので、残席数は最大で2分古くなります。共有キャッシュだけに保存させるには{' '}
        <code>expires_in 0, public: true, "s-maxage": 60</code> と書きます。<code>s-maxage</code>{' '}
        は共有キャッシュだけが使う有効期限です。
      </p>
      <h3>フォームのあるページを保存する</h3>
      <p>
        第50章の募集ページには、申し込みのフォームがあります。<code>csrf_meta_tags</code> や <code>form_with</code>{' '}
        がCSRFトークンを出力すると、Railsはセッションを使うので、レスポンスに <code>Set-Cookie</code>{' '}
        を付けます。伊藤さん、青木さんの順にログインしてこのページを開き、2人とも申し込みました。
      </p>
      {show('第50章のページをそのまま使う', () => send('default'))}
      <p>
        <code>public</code> を指定しても、Nginxは <code>Set-Cookie</code>{' '}
        の付いたレスポンスを保存しませんでした。そこで、さきほどの <code>proxy_ignore_headers</code> を書いて保存させます。
      </p>
      {show('Set-Cookieの付いたページを保存させる', () => send('cookie'))}
      <p>
        青木さんにも伊藤さんの <code>Set-Cookie</code>{' '}
        が届きました。青木さんのブラウザはセッションのCookieを伊藤さんのものに置き換えるので、サーバーは青木さんを伊藤さんと判定し、申し込みも伊藤さんの予約として保存します。CloudFrontも、CookieをRailsに転送する設定では、
        <code>Set-Cookie</code> をレスポンスと一緒に保存し、キャッシュから返すたびに送ります。
      </p>
      <p>
        保存する内容から <code>Set-Cookie</code> だけを除いても、まだ問題が残ります。
      </p>
      {show('Set-Cookieを除いて保存させる', () => send('page'))}
      <p>
        青木さんのログインは変わりません。しかし、保存されたHTMLには伊藤さんのCSRFトークンが入っています。青木さんのセッションとは対応しないので、申し込みは422になりました。
      </p>
      <h3>人によって違う内容をHTMLに入れない</h3>
      <p>
        共有キャッシュから返すページのHTMLには、人によって違う内容を出力しません。このページだけ別のレイアウトを使い、そこには{' '}
        <code>csrf_meta_tags</code> を書かないようにします。<code>form_with</code> には{' '}
        <code>authenticity_token: false</code> を指定します。会員の名前や <code>flash</code> のメッセージも表示しません。
      </p>
      <CodeBlock title="app/controllers/events_controller.rb" lang="rb" code={extractRegion(events, 'show')} />
      <p>
        <code>request.session_options[:skip] = true</code>{' '}
        は、このレスポンスではセッションを保存せず、セッションのCookieも送らない指定です。<code>cookies</code>{' '}
        で別のCookieを設定する処理があれば、このページでは実行しないようにします。トークンは申し込む直前に別のリクエストで取得します。
      </p>
      <CodeBlock title="app/controllers/csrf_tokens_controller.rb" lang="rb" code={extractRegion(tokens, 'tokens')} />
      <CodeBlock title="app/javascript/entry.js（予約を送信する前）" lang="js" code={extractRegion(entry, 'token')} />
      {show('トークンを申し込む直前に取得する', () => send('token'))}
      <p>
        青木さんは保存済みのページを開き、自分の予約として申し込めました。トークンのレスポンスには <code>no_store</code>{' '}
        を指定したので、どのキャッシュにも保存されません。第50章で見たように、許可していないオリジンのJavaScriptはこのレスポンスを読めないので、ほかのサイトにトークンは渡りません。
      </p>
      <p>
        ただし、JavaScriptが動かないブラウザからは申し込めなくなります。JavaScriptがなくても申し込めるようにするなら、フォームを別のページに移し、そのページは共有キャッシュに保存しないようにします。
      </p>
      <Decision
        label="病院の待ち人数と受付番号"
        hint="病院の受付サイトに、全員に同じ内容を返す「現在の待ち人数」と、本人だけが見る「自分の受付番号」のページがあります。アクセスが多いので、共有キャッシュを使います。どのように指定しますか。"
        options={[
          [
            '待ち人数のページだけに public と30秒の s-maxage を指定する',
            '待ち人数は最大30秒古くなりますが、受付番号がほかの患者に表示されることはありません。何秒まで古くてよいかは受付の担当者と決めます。',
            true,
          ],
          [
            '2つのページの両方に public を指定する',
            '共有キャッシュの設定によっては、ある患者の受付番号が次に開いた患者の画面に表示されます。',
            false,
          ],
        ]}
      />
    </>
  )
}
