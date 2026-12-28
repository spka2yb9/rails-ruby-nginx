import type { ReactNode } from 'react'
import { CodeBlock, extractRegion, Shell } from '../../components/code'
import { Decision, Rows } from '../../components/Workshop'
import { cacheRows, oldUrlData, type OldPage, type Way } from '../../labs/lead/oldUrls'
import routes from '../../../examples/old_urls/site/config/routes.rb?raw'
import controller from '../../../examples/old_urls/site/app/controllers/old_pages_controller.rb?raw'
import check from '../../../examples/old_urls/check.sh?raw'
import top from '../../../examples/old_urls/ways/top.conf?raw'

interface Props {
  show: (label: string, action?: () => void) => ReactNode
  select: (way: Way, page: OldPage) => void
}

/** 第92章の7つ目の節。前のシステムのURLを、予約サービスの同じ観察会のページへ転送する。 */
export function OldUrls({ show, select }: Props) {
  return (
    <>
      <h2>検索で見つけたページから、申し込めなかった</h2>
      <p>
        切り替えから4日たった9月17日、里山クラブの担当者から連絡がありました。「検索して予約のページを開いたのに申し込めない」という電話が3件続いたそうです。検索結果に出ているのは前のシステムの募集ページで、受付を停止したことと、予約サービスのURLだけが書いてあります。
      </p>
      {show('検索結果から、前の募集ページを開く', () => select('notice', 'coming'))}
      <p>
        切り替えの日に新しいURLを知らせた相手は、里山クラブの会員です。検索した人や、ほかのサイトのリンクから初めて来た人には届いていません。前のURLを開いた人に、予約サービスのページを表示する方法を決めます。
      </p>
      <h3>前のURLを変えられる人を確かめる</h3>
      <p>
        前の募集ページのURLは <code>https://yoyaku.satoyama.example/walk.php?no=E73</code>{' '}
        の形で、最後の値が観察会の番号です。このURLを開いた人を別のページへ移動させるには、<code>yoyaku.satoyama.example</code>{' '}
        に届いたリクエストに、自分たちのサーバーがレスポンスを返す必要があります。
      </p>
      <p>
        <code>satoyama.example</code>{' '}
        は、里山クラブが契約しているドメインでした。DNSのレコードを書き換えれば、リクエストは予約サービスのロードバランサーに届きます。このホスト名の証明書も第61章のACMで発行して追加します。前のシステムは管理画面を提供元のURLからも開けるので、里山クラブは10月31日まで名簿を見比べられます。
      </p>
      <p>
        提供元のドメインをそのまま使っていたら、自分たちではレコードを変えられません。その場合は契約が続いている間に、提供元へ転送の設定を頼みます。契約が終わった後では頼めないので、システムを移すと決めた日に、前のURLのドメインが誰のものかを調べてください。
      </p>
      <h3>同じ観察会のページに転送する</h3>
      <p>
        別のURLへ移動させるには、第9章のリダイレクトを使います。すべてのURLを予約サービスのトップページへ転送するだけなら、Nginxの設定に1行書けば済みます。
      </p>
      <CodeBlock title="yoyaku.satoyama.example のserverブロックに書く行" lang="nginx" code={extractRegion(top, 'top')} />
      {show('すべてトップページへ転送する', () => select('top', 'coming'))}
      <p>
        開いた人はほかの団体のイベントも並ぶ一覧から、見たかった観察会を探し直します。どのページに移ったかは検索エンジンにも伝わりません。Googleは、多くのURLを関係のない1つのページへ転送すると、ページがなくなった場合と同じ扱いになることがあると説明しています。
      </p>
      <p>
        前のシステムの番号と予約サービスのイベントIDの対応は、移行したときに <code>legacy_rows</code>{' '}
        に残しました。このテーブルを使って、観察会ごとに転送します。
      </p>
      <CodeBlock title="config/routes.rb（先頭に書く行）" lang="rb" code={extractRegion(routes, 'routes')} />
      <CodeBlock title="app/controllers/old_pages_controller.rb" lang="rb" code={extractRegion(controller, 'controller')} />
      <p>
        ルートの <code>constraints host:</code>{' '}
        は、前のホスト名に届いたリクエストだけをこのコントローラーに渡す指定です。<code>get "*path"</code>{' '}
        は上の2行に一致しなかったURLをすべて受け取ります。ルートは上から順に調べるので、予約サービスのルートより前に書きます。後ろに書くと、前のホスト名で <code>/</code>{' '}
        を開いたときに、転送されずに予約サービスのトップページが表示されます。<code>format: false</code> を付けると、<code>/photo.jpg</code>{' '}
        のように拡張子の付いたURLにも、HTMLの404を返せます。
      </p>
      <p>
        転送先は自分たちが保存した値だけで決まるので、第53章の確認を外す <code>allow_other_host: true</code> を付けました。移していない観察会の行は{' '}
        <code>record_id</code> が空なので、<code>missing</code>{' '}
        を呼び出して404を返します。前のURLはログインしていない人も開きます。ログインの確認を <code>ApplicationController</code>{' '}
        に書いているアプリでは、第50章と同じように <code>skip_before_action</code> で省いてください。
      </p>
      <p>
        前のホスト名はリクエストを受け付ける2つの設定にも追加します。Nginxの <code>server_name</code> になければ、第62章の{' '}
        <code>default_server</code> が404を返します。Railsの <code>config.hosts</code>{' '}
        に許可するホスト名を書いているアプリでは、第31章のとおり403になります。
      </p>
      {show('同じ観察会のページへ転送する', () => select('page', 'coming'))}
      <p>
        開いたのは同じ観察会のページで、そのまま申し込めます。「終わった観察会」も選んでください。受付が終わったことを表示し、開催日や内容は読めるままにしています。
      </p>
      {show('移していない観察会を開く', () => select('page', 'undecided'))}
      <p>
        開催日が未定だった観察会は、予約サービスに移していません。似た観察会へ転送せずに404を返し、これから開く観察会の一覧へのリンクを表示します。
      </p>
      <h3>301と302の違い</h3>
      <p>
        <code>:moved_permanently</code>{' '}
        を付けたので、ステータスコードは301です。付けなければ302になります。301は「このページは新しいURLに移った」、302は「今だけ別のURLを使う」という意味です。Googleは301の転送先を、検索結果に出すURLとして強く優先します。302では、前のURLが出続けることがあります。
      </p>
      <p>
        ブラウザの動作も違います。Chromeで前のURLを開いてトップページへ転送させ、サーバーの設定を直してから、同じURLをもう一度開きました。
      </p>
      <Rows
        label="設定を直した後に、もう一度開いた結果"
        columns={['1回目のレスポンス', 'Cache-Control', '2回目のリクエスト', '2回目に開いたページ']}
        rows={cacheRows}
      />
      <p>
        HTTPの仕様では、<code>Cache-Control</code>{' '}
        のない301はブラウザが保存しても構いません。Chromeは2回目にサーバーへ問い合わせず、間違った転送先を開きました。Railsの <code>redirect_to</code> のレスポンスには{' '}
        <code>no-cache</code> が付くので、毎回サーバーに確認します。Nginxで転送するときは302で試し、転送先が正しいと分かってから301に変えてください。
      </p>
      <h3>DNSを変える前の確認</h3>
      <p>
        観察会は78回分あります。DNSのレコードを変える前に、前のURLを1つずつ開いて転送先まで調べました。<code>curl</code> の{' '}
        <code>--connect-to</code> はURLのホスト名を変えずに、接続先のサーバーだけを変えるオプションです。
      </p>
      <CodeBlock title="前のURL78件を開くスクリプト" lang="sh" code={check.trim()} />
      <Shell title="結果" lang="txt" code={oldUrlData.check.count.trimEnd()} />
      <p>
        <code>-L</code>{' '}
        はリダイレクトをたどる指定です。1列目が件数、2列目が転送された回数、3列目が最後に届いたステータスコードを表します。77件は1回の転送で200になり、転送先のない1件だけが404でした。
      </p>
      <p>
        この確認を終えてから、里山クラブにDNSのレコードを変えてもらいます。このレコードのTTL（結果を保存しておいてよい秒数）は86400秒なので、すぐに変えると、1日の間は前のシステムを開く人が残ります。先にTTLだけを300秒に変えてもらい、1日待ってから接続先を変えました。前のシステムに届くリクエストは5分ほどでほとんどなくなります。転送先を間違えていたときも、同じ時間で元に戻せます。
      </p>
      <h3>転送を続ける期間</h3>
      <p>
        Googleは、転送を少なくとも1年は続けるように勧めています。ほかのサイトのリンクやブックマークから開く人は、その後も残ります。里山クラブとは1年後に、前のホスト名に届いたリクエストの数をロードバランサーのアクセスログで調べ、続けるかを決めることにしました。
      </p>
      <p>
        転送をやめた後も、ドメインの契約は続けます。更新をやめたドメインは、一定の期間が過ぎると誰でも取得できます。前のURLへのリンクは残っているので、里山クラブを名乗る偽の予約ページを作られるおそれがあります。
      </p>
      <Decision
        label="使わなくなったドメイン"
        hint="料理教室の予約サイトを、半年前に新しいドメインへ移しました。前のドメインの更新料は年に4,000円です。担当者から「もう使っていないので、更新をやめたい」と相談がありました。どのように答えますか。"
        options={[
          [
            '更新をやめてもらう',
            '前のURLを開いた人は新しいサイトへ移動できなくなります。期間が過ぎれば、ほかの人がそのドメインを取得し、料理教室を名乗るページを作ることもできます。',
            false,
          ],
          [
            '前のドメインに届いているリクエストを調べてから決める',
            'アクセスログを数えると、検索、ほかのサイトのリンク、ちらしのQRコードなど、どこから開かれているかの手がかりになります。開く人がいる間は転送を続け、いなくなった後も更新を続けることを勧めます。',
            true,
          ],
        ]}
      />
    </>
  )
}
