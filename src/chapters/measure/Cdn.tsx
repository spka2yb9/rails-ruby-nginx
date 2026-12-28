import type { ReactNode } from 'react'
import { CodeBlock, extractRegion } from '../../components/code'
import { Decision, Rows } from '../../components/Workshop'
import type { CdnView } from '../../labs/measure/cdn'
import csp from '../../../examples/cdn_assets/csp.rb?raw'
import header from '../../../examples/cdn_assets/header.conf?raw'

/** 第82章の3つ目の節。CSSや写真をCDNから返すための設定と、すべてのリクエストをCDNに通すときの注意。 */
export function Cdn({ show, open }: { show: (label: string, action: () => void) => ReactNode; open: (view: CdnView) => void }) {
  return (
    <>
      <h2>CDNに切り替えると、ページの色と写真が消えた</h2>
      <p>
        受付開始の日は、募集ページを開く人が一度に増えます。1人が開くたびに、CSS、写真、フォント、JavaScriptのリクエストも届きます。これらのファイルをCDNから返せば、Nginxに届くリクエストを減らせます。
      </p>
      <p>
        CDNにはファイルの取得元として予約アプリを設定します。CDNはまだ保存していないファイルを予約アプリから取得し、次からは保存したファイルを返します。Railsでは{' '}
        <code>config.asset_host</code> にCDNのURLを書きます。
      </p>
      <CodeBlock title="config/environments/staging.rb" lang="rb" code={'config.asset_host = "https://cdn.example.net"'} />
      <p>
        <code>stylesheet_link_tag</code> や <code>image_tag</code>{' '}
        が出力するURLが、CDNのものに変わります。ステージング環境にデプロイして募集ページを開くと、ページの色と写真が消え、残席数も表示されませんでした。
      </p>
      {show('設定を変えた直後の画面を見る', () => open({ policy: 'self', permit: 'denied' }))}
      <h3>CSPでCDNのファイルを許可する</h3>
      <p>
        開発者ツールのConsoleには、CSPの <code>default-src 'self'</code> に違反したと表示されています。第53章で設定した{' '}
        <code>:self</code>{' '}
        は予約アプリ自身のファイルだけを許可する指定です。CDNは予約アプリとホスト名が違うので、CSSも写真も止まりました。<code>default_src</code>{' '}
        にCDNのURLを加えます。
      </p>
      <CodeBlock title="config/initializers/content_security_policy.rb（変更する2行）" lang="rb" code={extractRegion(csp, 'cdn')} />
      <p>
        <code>script_src</code> にも加えたのは、nonceのない <code>{'<script>'}</code>{' '}
        で読み込むJavaScriptがあるからです。<code>javascript_importmap_tags</code>{' '}
        が出力するタグにはnonceが付くので、<code>script_src</code> を変えなくてもCSPでは止まりません。
      </p>
      {show('CSPにCDNのURLを加える', () => open({ policy: 'cdn', permit: 'denied' }))}
      <h3>CORSでフォントとJavaScriptを許可する</h3>
      <p>
        色と写真は戻りました。Consoleに残ったのはCORSのエラーです。別のホスト名から <code>type="module"</code>{' '}
        のJavaScriptとフォントを読み込むとき、ブラウザは第50章で見たCORSの許可があるかを確認します。CSPを設定していないアプリでも、この許可は必要です。
      </p>
      <p>
        第62章で見たように、<code>/assets/</code>{' '}
        のファイルはNginxが返し、Railsには届きません。rack-corsではなく、Nginxの設定で許可します。
      </p>
      <CodeBlock title="/assets/ の location に足す行" lang="nginx" code={extractRegion(header, 'header')} />
      {show('Nginxで許可する', () => open({ policy: 'cdn', permit: 'allowed' }))}
      <p>
        CDNは予約アプリが返したヘッダーも、ファイルと一緒に保存します。許可する前に取得したファイルがCDNに残っているとエラーが続くので、保存したファイルの削除をCDNに依頼します。
      </p>
      <p>
        本番環境では、CSPとNginxの設定を先にデプロイし、その後で <code>config.asset_host</code>{' '}
        を変えます。順番を逆にすると、残りの設定が終わるまで、募集ページを開いた人にも色や写真のない画面が表示されます。
      </p>
      <h3>CDNから返ったかを確認する</h3>
      <p>
        ファイルがCDNから返ったかどうかは、<code>curl -I</code> でレスポンスヘッダーを見ると分かります。AWSのCDNであるCloudFrontは{' '}
        <code>X-Cache</code> を付けます。予約アプリから取得した最初の1回は <code>Miss from cloudfront</code>
        、CDNに保存したファイルを返したときは <code>Hit from cloudfront</code> です。
      </p>
      <p>
        第25章で見たように、Railsが用意するこれらのファイル名には、内容から計算したダイジェストが入っています。内容が変わればURLも変わるので、CDNに保存された前のファイルを消す作業がいりません。
      </p>
      <p>
        主催者がActive Storageで登録した写真は、<code>config.asset_host</code>{' '}
        を設定してもCDNから返りません。写真も返すときは、Railsガイドの「Putting a CDN in Front of Active Storage」の方法で、CDNのURLを出力します。
      </p>
      <h3>HTMLもCDNに保存するとき</h3>
      <p>
        募集ページのHTMLは内容が変わってもURLが同じです。CDNに保存するなら、有効期限を短くするか、変わるたびにCDNへ削除を依頼します。CloudFrontでは、削除を依頼したパスが1か月に1,000を超えると、超えた分に料金がかかります。残席数は第50章のように別のリクエストで取得してHTMLに含めなければ、予約のたびに削除しなくて済みます。
      </p>
      <h3>ログインや申し込みもCDNを通すとき</h3>
      <p>
        アクセスの集中や攻撃に備えて、予約アプリへのリクエストをすべてCloudFrontに通すこともあります。CloudFrontはデフォルトでは、Cookieとクエリ文字列を予約アプリに渡さず、
        <code>Host</code> も取得元の名前に置き換えます。そのままではログインも申し込みもできないので、<code>/assets/</code>{' '}
        のほかのパスには次の設定を使います。表はAWSの資料をまとめたもので、この教材では実行していません。
      </p>
      <Rows
        label="ログインや申し込みも通すときのCloudFrontの設定"
        columns={['設定', '選ぶもの', '理由']}
        rows={[
          ['許可するメソッド', 'POSTやDELETEを含むすべて', 'デフォルトのGETとHEADだけでは、ログインも申し込みも拒否される'],
          ['キャッシュポリシー', 'CachingDisabled', 'レスポンスを保存しない'],
          ['オリジンリクエストポリシー', 'AllViewer', 'Cookie、クエリ文字列、Hostを、届いたとおりに予約アプリへ渡す'],
          ['CloudFrontの証明書', 'バージニア北部（us-east-1）のACMで発行する', 'ほかのリージョンで発行した証明書は指定できない'],
          [
            'ロードバランサーとの接続',
            'HTTPS',
            'CloudFrontはX-Forwarded-Protoを削除する。HTTPで接続すると、force_sslのリダイレクトが終わらない',
          ],
          [
            'Nginxの圧縮',
            'gzip_proxied any',
            'CloudFrontはViaヘッダーを付けて転送する。Viaがあると、第78章のgzipの設定だけでは圧縮しない',
          ],
          ['レスポンスを待つ時間', 'デフォルトは30秒。それより長くかかる処理があれば、最大120秒まで延ばす', '過ぎるとユーザーに504が返る'],
        ]}
      />
      <p>
        すべてのリクエストをCDNに通すと、Railsから見える接続元も変わります。ロードバランサーに接続するのはCDNのサーバーなので、第62章の設定のままでは、
        <code>request.remote_ip</code>{' '}
        がCDNのIPアドレスを返します。IPアドレスごとにレート制限をしていると、同じCDNのサーバーを通った多くの人を、1人として数えてしまいます。
      </p>
      <p>
        CloudFrontではユーザーのIPアドレスとポート番号を入れた <code>CloudFront-Viewer-Address</code>{' '}
        ヘッダーも転送するように設定できます。ただし、ロードバランサーに直接接続できる状態では、偽の値を付けたリクエストも届きます。このヘッダーを使うなら、セキュリティグループも変更し、CloudFrontからの接続だけを許可します。
      </p>
      <p>
        CloudFrontのIPアドレスはほかの会社も使っているので、これだけでは別の会社のCloudFrontを経由したリクエストも届きます。AWSの資料では、推測されない長い値を入れたヘッダーをCloudFrontに付けさせ、ロードバランサーのルールで確認する方法を案内しています。ロードバランサーをプライベートサブネットに作り直し、CloudFrontのVPCオリジンで接続すれば、インターネットからは直接接続できなくなります。
      </p>
      <p>
        DNSを変える前に、自分のPCだけで試します。PCの <code>/etc/hosts</code>{' '}
        に、CloudFrontのIPアドレスと予約アプリのホスト名を1行で書くと、そのPCのリクエストだけがCloudFrontに届きます。ログインと申し込みができたら、第92章のようにTTLを短くしてからDNSを変えます。
      </p>
      <p>
        問題が見つかったら、DNSをロードバランサーに戻します。セキュリティグループを変えるのは、もう戻さないと決めた後です。先に変えると、DNSを戻してもロードバランサーに接続できません。
      </p>
      <Decision
        label="在庫の一括更新だけが失敗する"
        hint="通販サイトのリクエストを、今朝からすべてCloudFrontに通しています。注文は届いていますが、終わるまでに40秒ほどかかる在庫の一括更新だけが504になります。セキュリティグループは、CloudFrontからの接続だけを許可するように変えた後です。どうしますか。"
        options={[
          [
            'CloudFrontが待つ時間を延ばし、一括更新はジョブに変える',
            '注文を受け付けたまま、今日の一括更新も使えるようになります。第60章のようにジョブに変えれば、更新する商品が増えても画面は待たされません。',
            true,
          ],
          [
            'DNSをロードバランサーに戻す',
            'ロードバランサーがCloudFrontからの接続しか受け付けないので、一括更新だけでなく注文もできなくなります。戻すなら、先にセキュリティグループを元の設定に変えます。',
            false,
          ],
        ]}
      />
    </>
  )
}
