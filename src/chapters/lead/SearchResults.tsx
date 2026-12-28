import type { ReactNode } from 'react'
import { CodeBlock, extractRegion, Shell } from '../../components/code'
import { Hint } from '../../components/Lesson'
import { Decision, Rows } from '../../components/Workshop'
import { oldUrlData } from '../../labs/lead/oldUrls'
import type { CardView } from './SearchResultsLab'
import page from '../../../examples/old_urls/site/app/views/events/show.html.erb?raw'
import closed from '../../../examples/closed_staging/nginx.conf?raw'

interface Props {
  show: (label: string, action?: () => void) => ReactNode
  select: (view: CardView) => void
}

/** 第92章の最後の節。検索結果とチャットに表示される題を決め、検索結果に出さないページを分ける。 */
export function SearchResults({ show, select }: Props) {
  return (
    <>
      <h2>題が同じ募集ページを、検索結果で見分けられなかった</h2>
      <p>
        転送を始めると、検索結果のURLは数週間以上かけて予約サービスのものに変わります。どのページが検索結果に出るようになったかは、GoogleのSearch
        Consoleで調べられます。
      </p>
      <p>
        検索結果のURLが変わる前に、直しておくことがもう1つあります。どのイベントの募集ページも、題が「
        {oldUrlData.untitled[0].title}」になっていました。
      </p>
      {show('題を付ける前の検索結果を見る', () => select({ head: 'untitled', place: 'search' }))}
      <p>
        9月25日の観察会と、6月に終わった観察会の題が同じです。どちらを開けば申し込めるか、検索した人には分かりません。実習ではHTMLに書いた値をそのまま並べています。実際の検索結果では、検索エンジンがページの本文などから題や説明を選ぶこともあります。
      </p>
      <h3>イベントごとに題と説明を付ける</h3>
      <p>題と説明は、募集ページのビューの先頭で決めます。</p>
      <CodeBlock title="app/views/events/show.html.erb（先頭の部分）" lang="erb" code={page.split('<h1>')[0].trimEnd()} />
      <p>
        <code>content_for</code> はビューで作った内容に名前を付けてレイアウトに渡すメソッドです。第12章のレイアウトに{' '}
        <code>{'<%= content_for(:title) || "イベントの予約" %>'}</code> と <code>{'<%= yield :head %>'}</code>{' '}
        を書いておくと、その場所に入ります。meta-tagsというgemを使うアプリでは、同じ値を <code>set_meta_tags</code> に渡し、レイアウトの{' '}
        <code>display_meta_tags</code> で出力します。
      </p>
      {show('題を付けた後の検索結果を見る', () => select({ head: 'titles', place: 'search' }))}
      <p>
        観察会の名前、日付、主催する団体が題に入り、2つを見分けられるようになりました。検索エンジンは <code>title</code>{' '}
        を検索結果の見出しに、<code>description</code> を説明の文に使うことがあります。
      </p>
      <p>
        <code>canonical</code> は、同じページが複数のURLで開けるときに、代表のURLを伝える指定です。<code>/events/84?from=mail</code>{' '}
        のように後ろに値が付いたURLで開かれても、代表は <code>/events/84</code> だと分かります。
      </p>
      <h3>チャットやSNSに表示される題と画像</h3>
      <p>募集ページのURLは、参加した人がチャットやSNSで友人に送ることもあります。</p>
      {show('チャットに送ったときの表示を見る', () => select({ head: 'titles', place: 'chat' }))}
      <p>
        ここに表示される題と画像には、<code>og:</code>{' '}
        で始まる値が使われます。この形式をOGP（Open Graph Protocol）と呼びます。画像は <code>https://</code>{' '}
        から始まるURLで書きます。表示のしかたはサービスによって違うので、公開する前に、使われるサービスでURLを送って確かめます。
      </p>
      <Hint>
        検索結果に出したいページのURLを一覧にして、検索エンジンに渡すファイルもあります。サイトマップと呼び、sitemap_generatorというgemなどで作ります。Googleは、500ページくらいまでのサイトで、どのページもトップページからリンクをたどって開けるなら、なくてもよいと説明しています。
      </Hint>
      <h3>検索結果に出さないページ</h3>
      <p>
        検索結果に出てはいけないページもあります。インターネットから開けるステージング環境は、どこかに書かれたURLから検索エンジンに見つかることがあります。試験用の募集ページから申し込んだ人の予約は、本番環境には届きません。
      </p>
      <p>
        最初に、開ける人を限ります。社内のIPアドレスが決まっていれば、ロードバランサーのセキュリティグループで、そのアドレスからの接続だけを許可してください。決済サービスのWebhookや、第82章のCDNがファイルを取得するリクエストも受け取るなら、送信元のアドレスを調べて加えます。社内のアドレスが決まっていなければ、NginxでBasic認証を使います。Basic認証は、ブラウザがユーザー名とパスワードを尋ねる、HTTPの仕様で決められた認証です。
      </p>
      <CodeBlock title="ステージング環境のNginxの設定（一部）" lang="nginx" code={extractRegion(closed, 'basic')} />
      <p>
        <code>auth_basic_user_file</code> に指定したファイルには、<code>team:</code>{' '}
        に続けてパスワードのハッシュ値を書きます。ハッシュ値を作るコマンドは次のとおりです。パスワードは本番環境で使っているものとは別にします。
      </p>
      <Shell title="パスワードのハッシュ値を作る" code="openssl passwd -6" />
      <p>この設定で6種類のリクエストを送ると、ブラウザ以外から届くリクエストも401になりました。</p>
      <Rows
        label="Basic認証を設定した後に401になるリクエスト"
        columns={['リクエスト', '対応']}
        rows={[
          [
            'ロードバランサーのヘルスチェック',
            '/up だけ auth_basic off にする。401のままだと、サーバーが転送先から外される',
          ],
          ['決済サービスからのWebhook', '受け取るパスだけ auth_basic off にする。送信元は第58章の署名で確認する'],
          [
            'トークンを付けたAPIのリクエスト',
            '/api/ を auth_basic off にする。どちらの認証も Authorization ヘッダーを使うので、両方は送れない',
          ],
          [
            '第82章のCDNがファイルを取得するリクエスト',
            '/assets/ を auth_basic off にする。401のままだと、CSSと写真が表示されない',
          ],
        ]}
      />
      <h3>検索結果に出さないように頼む</h3>
      <p>
        開ける人を限れないときは、Nginxの <code>server</code> に次の行を書きます。
      </p>
      <CodeBlock title="ステージング環境のNginxの設定" lang="nginx" code="add_header X-Robots-Tag noindex always;" />
      <p>
        <code>noindex</code> はこのページを検索結果に出さないように頼む指定です。ほかの <code>add_header</code> を書いた{' '}
        <code>location</code> では <code>server</code> の行が使われないので、そこにも同じ行を書きます。
      </p>
      <p>
        <code>public/robots.txt</code> に <code>Disallow: /</code>{' '}
        と書くだけでは足りません。検索エンジンがページを読みに来なくなり、<code>noindex</code>{' '}
        も伝わらないので、ほかのサイトにリンクがあるとURLが検索結果に出ることがあります。
      </p>
      <p>
        反対に、この設定が本番環境に入ると、募集ページが検索結果から消えます。デプロイした後に <code>curl -I</code>{' '}
        で、本番環境のレスポンスに付いていないことを確認してください。
      </p>
      <Decision
        label="検索から来る人が減ったレシピサイト"
        hint="レシピサイトのサーバーを新しく作り直してから2週間、検索から来る人が減り続けています。サイトの内容とURLは変えていません。Nginxの設定はステージング環境と同じテンプレートから作りました。最初に何をしますか。"
        options={[
          [
            '本番環境のレスポンスに noindex が付いていないかを調べる',
            'curl -I でヘッダーを、HTMLで robots という名前の meta タグを調べます。付いていれば外し、Search Consoleでページの状態を確認します。検索結果に戻るまで時間がかかるので、デプロイした後の確認にもこの手順を加えます。',
            true,
          ],
          [
            'サイトマップを作り、検索エンジンにURLを知らせる',
            'ページに noindex が付いていれば、URLを知らせても検索結果には出ません。検索エンジンが読んだレスポンスを、先に調べます。',
            false,
          ],
        ]}
      />
      <p>
        里山クラブから相談が届いた7月20日には、写真クラブからも「クラブで使っているアカウントでログインしたい。退会した人は、すぐに使えなくしてほしい」という依頼が届いていました。次の章では、外部の会員サービスに本人の確認を任せるログインを作ります。
      </p>
    </>
  )
}
