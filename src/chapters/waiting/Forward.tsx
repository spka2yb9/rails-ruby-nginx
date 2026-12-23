import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import { Hint, Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion, Shell } from '../../components/code'
import { usePanel } from '../../components/Lab'
import { Decision, Rows } from '../../components/Workshop'
import { reloadErrors, reloadStep, type Edit, type Pick } from '../../labs/waiting/forward'
import { HeaderLab, LocationLab, PassLab, ReloadLab, type HeaderView, type PassView } from './ForwardLab'
import conf from '../../../examples/forward/location.conf?raw'
import upstream from '../../../examples/forward/upstream.conf?raw'
import trust from '../../../examples/forward/app01/trust.conf?raw'

/** 確認用のヘッダーは本文で別に説明する。公開するファイルの場所は、本番環境のパスで表示する。 */
const site = (region: string) =>
  extractRegion(conf, region)
    .replace(/^ *add_header.*\n/gm, '')
    .replaceAll('root public', 'root /srv/events/current/public')
const keep = site('keep')
const before = site('events').replace(keep.replace(/^/gm, '    ') + '\n', '')

export function Forward({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [pick, setPick] = useState<Pick>({
    url: '/events/12/photo.png',
    host: 'events.example.com',
    keep: 'no',
  })
  const [pass, setPass] = useState<PassView>({ view: 'path', rewrite: '1', pool: 'both' })
  const [header, setHeader] = useState<HeaderView>({ setting: 'same', way: 'usual' })
  const [edit, setEdit] = useState<Edit>('right')
  return (
    <>
      <div className="server-panel" ref={panel} tabIndex={-1}>
        {tab === 0 ? (
          <LocationLab pick={pick} select={setPick} />
        ) : tab === 1 ? (
          <PassLab view={pass} select={setPass} />
        ) : tab === 2 ? (
          <HeaderLab view={header} select={setHeader} />
        ) : (
          <ReloadLab edit={edit} select={setEdit} />
        )}
      </div>
      <Reading id="48" tab={tab}>
        <>
          <h2>募集ページは開くのに、写真だけが404になる</h2>
          <p>
            流星群の観測会の募集ページに会場の写真を追加しました。ページの文章は表示されますが、写真の{' '}
            <code>/events/12/photo.png</code>{' '}
            は404になります。写真はRailsが返すはずなのに、Railsのログにはリクエストの行がありません。
          </p>
          <p>
            第47章で見たように、ログに行がないことも手がかりになります。このリクエストはPumaに転送されず、Nginxが404を返しています。
          </p>
          <CodeBlock title="/etc/nginx/conf.d/events.conf" lang="txt" code={before} />
          <p>
            最初の <code>/up</code>{' '}
            は、Railsが用意しているヘルスチェック用のパスです。先週、画像とCSSをNginxから直接返すために、下から2番目の{' '}
            <code>location</code>{' '}
            を追加しました。パスの末尾が <code>.png</code> なら、どのディレクトリのパスでも一致します。
          </p>
          {show('写真のリクエストに一致する location を調べる', () =>
            setPick({ url: '/events/12/photo.png', host: 'events.example.com', keep: 'no' }),
          )}
          <h3>locationを選ぶ順番</h3>
          <p>
            第22章では、パスの先頭が一致する <code>location</code>{' '}
            のうち、一致する部分が長いほうが選ばれました。ほかの書き方も使うと、次の順番で決まります。
          </p>
          <ol>
            <li>
              <code>=</code> が付いていて、パス全体が一致するものがあれば、それを使う
            </li>
            <li>パスの先頭が一致するもの（前方一致）のうち、最も長く一致するものを候補にする</li>
            <li>
              候補に <code>^~</code> が付いていれば、それを使う
            </li>
            <li>
              <code>~</code> か <code>~*</code>{' '}
              の付いた正規表現を、書いた順に調べる。一致するものがあれば、候補より優先して使う
            </li>
            <li>どの正規表現にも一致しなければ、候補を使う</li>
          </ol>
          <p>
            正規表現は文字列のパターンを表す書き方です。<code>\.(png|css|js)$</code> は「末尾が
            .png、.css、.js のどれか」を表します。<code>~*</code>{' '}
            を付けると、大文字と小文字を区別せずに調べます。写真のリクエストでは、候補の <code>/</code>{' '}
            よりこちらが優先されました。Nginxは <code>public/events/12/photo.png</code>{' '}
            を探し、見つからないので404を返しています。
          </p>
          <h3>イベントのパスは常にPumaに転送する</h3>
          <p>
            <code>/events/</code> で始まるパスは末尾が <code>.png</code>{' '}
            でもRailsが処理します。正規表現より先に選ばれるように、<code>^~</code> を付けた{' '}
            <code>location</code> を追加します。
          </p>
          <CodeBlock title="/etc/nginx/conf.d/events.conf（追加した部分）" lang="txt" code={keep} />
          {show('^~ を付けた location を追加して開く', () =>
            setPick({ url: '/events/12/photo.png', host: 'events.example.com', keep: 'yes' }),
          )}
          <p>
            <code>/events/</code> で始まるパスは正規表現を調べずにPumaに転送されるようになりました。
            <code>/assets/app.css</code> の扱いが変わっていないことも、上の画面で確認してください。
          </p>
          <Hint>
            選ばれた <code>location</code> をレスポンスから確認できるように、実行記録を取るときだけ{' '}
            <code>add_header X-Location</code>{' '}
            で名前を返しています。本番環境では調査の間だけ使うか、アクセスログに出力します。設定の構成をユーザーに見せないためです。
          </Hint>
          <h3>先にserverが選ばれる</h3>
          <p>
            Nginxは <code>location</code> を調べる前に、リクエストのホスト名から <code>server</code>{' '}
            を1つ選びます。
          </p>
          {show('以前のホスト名で開く', () =>
            setPick({ url: '/events/12', host: 'old.example.com', keep: 'yes' }),
          )}
          <p>
            <code>old.example.com</code> に一致する <code>server_name</code> はありません。このときは{' '}
            <code>listen</code> に <code>default_server</code> を付けた <code>server</code> が使われます。
          </p>
          <CodeBlock
            title="/etc/nginx/conf.d/default.conf"
            lang="txt"
            code={extractRegion(conf, 'default')}
          />
          <p>
            <code>server_name</code> の <code>_</code> はどのホスト名とも一致しない名前としてよく使われます。
            <code>return 404</code> はPumaに転送せずに404を返す指定で、後ろの文字列がレスポンスの本文になります。
          </p>
          <p>
            <code>default_server</code> の指定がなければ、同じポートで待ち受ける <code>server</code>{' '}
            のうち最初に書いたものが使われます。想定していないホスト名のリクエストが別のアプリに届くこともあるので、受け付けないホスト名にエラーを返す設定を別に書いておきます。
          </p>
          <Decision
            label="病院の予約サイトの添付ファイル"
            hint="病院の予約サイトでは診断書のPDFを、Railsが権限を確認してから返しています。「PDFはNginxから返すほうが速い」という提案が出ました。末尾が .pdf の location を追加しますか。"
            options={[
              [
                '追加して、PDFの保存先を public に移す',
                'Nginxは、ファイルがあればそのまま返します。Railsの権限チェックを通らないので、URLを知っている人は誰でも診断書を開けます。',
              ],
              [
                '診断書のパスは、これまでどおりPumaに転送する',
                '第13章のように、閲覧する権限があるかをRailsが確認します。速度が必要になったら、Railsが許可した後にNginxがファイルを返す方法を調べます。',
              ],
            ]}
          />
        </>
        <>
          <h2>proxy_passの末尾に / を足したら、APIが404になった</h2>
          <p>
            第39章で作った外部向けのAPIだけ、設定を分けることになりました。<code>location /api/</code>{' '}
            を追加したところ、案内サイトからのリクエストがすべて404になりました。
          </p>
          {show('末尾に / を付けた場合を見る', () => setPass({ view: 'path', rewrite: '1', pool: 'both' }))}
          <p>
            Railsが受け取ったパスから <code>/api</code> がなくなっています。<code>proxy_pass</code>{' '}
            のアドレスの後ろにパスを書くと、リクエストのパスのうち <code>location</code>{' '}
            に一致した部分が、そのパスに置き換わります。ここで書いたパスは <code>/</code> の1文字です。
          </p>
          <Rows
            label="proxy_pass の書き方と転送されるパス"
            columns={['書き方', '転送されるパス']}
            rows={[
              ['proxy_pass http://puma;', 'パスを書いていないので、リクエストのパスのまま'],
              ['proxy_pass http://puma/;', 'location に一致した部分を / に置き換えたパス'],
              ['proxy_pass http://puma/api/;', 'location に一致した部分を /api/ に置き換えたパス'],
            ]}
          />
          {show('アドレスだけを書いた場合を見る', () =>
            setPass({ view: 'path', rewrite: '0', pool: 'both' }),
          )}
          <p>
            Railsのルートが <code>/api/</code> から始まるなら、<code>proxy_pass</code> にはパスを書きません。
            <code>location /api</code> と <code>http://puma/</code> を組み合わせると、先頭の <code>/</code>{' '}
            が2つ並ぶことも確認してください。
          </p>
          <h3>転送先に名前を付ける</h3>
          <p>
            ここで使った <code>puma</code> は <code>upstream</code> で付けた名前です。その中に{' '}
            <code>server</code> を並べると、1つの名前で複数の転送先を指定できます。
          </p>
          <CodeBlock title="転送先を2つ書いた例" lang="txt" code={extractRegion(upstream, 'upstream')} />
          {show('6件のリクエストの転送先を見る', () => setPass({ view: 'turn', rewrite: '1', pool: 'both' }))}
          <p>
            特に指定しなければ、上から順番に1件ずつ振り分けます。今回の本番環境ではロードバランサーがサーバーを選ぶので、各サーバーのNginxは同じサーバーのPumaだけに転送します。
          </p>
          <h3>一方のPumaが停止している場合</h3>
          <p>
            2台のうち <code>10.0.1.12</code> のPumaを停止し、同じようにリクエストを6件送ります。
          </p>
          {show('1台を停止して6件送る', () => setPass({ view: 'turn', rewrite: '1', pool: 'one' }))}
          <p>
            2件目は接続に失敗し、Nginxがもう一方のPumaに再送しました。ユーザーには200が返っています。その後しばらくは失敗した転送先を選びません。デフォルトの設定では、1回失敗すると10秒間は転送先から外します。
          </p>
          <p>
            ユーザーへのレスポンスだけを監視していると、転送先が1台減ったことに気づけません。ログの{' '}
            <code>upstream</code> と <code>upstream_status</code>{' '}
            に値が2つ並んでいれば、Nginxがリクエストを再送しています。
          </p>
          <Hint>
            予約の申し込みのような <code>POST</code>{' '}
            のリクエストは、転送先に送り始めた後で失敗した場合、デフォルトの設定では別の転送先に再送しません。最初の転送先が予約を保存していると、二重予約になるためです。
            <code>proxy_next_upstream</code> に <code>non_idempotent</code>{' '}
            を付けると再送するので、第45章の対策をしていない処理には使いません。
          </Hint>
          <Decision
            label="転送先の設定を見直す"
            hint="app01のNginxに、app02のPumaも転送先として書く案が出ました。app01のPumaが停止してもレスポンスを返せる、という理由です。どうしますか。"
            options={[
              [
                'app02のPumaも転送先に書く',
                'app01のPumaが停止しても、ユーザーにはレスポンスが返ります。ただし、ロードバランサーからはapp01が正常に見え、停止したことに気づきにくくなります。app01からapp02への接続も新しく許可します。',
              ],
              [
                'app01のPumaだけを書き、ロードバランサーのヘルスチェックに任せる',
                'app01のPumaが停止すると、ロードバランサーのヘルスチェックが失敗し、app01が転送先から外れます。どのサーバーが処理したかも、ログから調べやすくなります。',
              ],
            ]}
          />
        </>
        <>
          <h2>予約の完了画面が http:// で開いてしまう</h2>
          <p>
            第22章の設定をそのまま <code>app01</code>{' '}
            で使ったところ、予約を申し込んだ後に開く完了画面のURLが、<code>http://</code>{' '}
            から始まるようになりました。
          </p>
          {show('第22章と同じ設定で申し込む', () => setHeader({ setting: 'same', way: 'usual' }))}
          <p>
            Railsはリクエストのホスト名とプロトコルから、完了画面のURLを組み立てます。第22章ではNginxがHTTPSのリクエストを受け付けていたので、
            <code>$scheme</code> の値は <code>https</code>{' '}
            でした。今はロードバランサーがHTTPSのリクエストを受け付け、NginxにはHTTPで転送します。そのため、Nginxの{' '}
            <code>$scheme</code> は <code>http</code> になります。
          </p>
          <p>
            ロードバランサーは元のプロトコルを <code>X-Forwarded-Proto</code>{' '}
            ヘッダーに入れて転送してきます。その値をNginxが <code>http</code>{' '}
            で上書きしていました。この行を削除すると、届いた値がそのままPumaに転送されます。
          </p>
          <h3>ヘッダーを何も設定しないと、ホスト名が変わる</h3>
          <p>
            では、<code>proxy_set_header</code> を2行とも削除するとどうなるでしょうか。
          </p>
          {show('proxy_set_header を2行とも削除する', () => setHeader({ setting: 'none', way: 'usual' }))}
          <p>
            プロトコルは正しくなりました。一方、<code>Host</code> の行がないと、Nginxは転送先の名前を{' '}
            <code>Host</code> ヘッダーに入れます。Railsが受け取ったホスト名は <code>puma</code>{' '}
            です。ユーザーのブラウザは <code>https://puma/</code> を開こうとして失敗します。
          </p>
          <h3>ユーザーのIPアドレスを記録する</h3>
          <p>
            第39章ではIPアドレスごとにリクエストを数えるレート制限を試しました。ところが、ロードバランサーを経由すると、Nginxに接続してくるのは常にロードバランサーです。Nginxのログに出力される接続元も、どのユーザーのリクエストでも{' '}
            <code>10.0.0.20</code> になります。
          </p>
          <p>
            元のIPアドレスは <code>X-Forwarded-For</code>{' '}
            ヘッダーに入っています。ALBはリクエストを転送するときに、自分に接続してきた相手のIPアドレスをこのヘッダーの末尾に追加します。Nginxは、設定しなければ追加しません。
          </p>
          <CodeBlock title="/etc/nginx/conf.d/events.conf（一部）" lang="txt" code={trust.trim()} />
          {show('ロードバランサーだけを信頼する', () => setHeader({ setting: 'trust', way: 'usual' }))}
          <p>
            <code>set_real_ip_from</code>{' '}
            にはこのヘッダーを信頼してよい接続元のIPアドレスを書きます。ここではロードバランサーを置いたパブリックサブネットの範囲を指定しました。<code>10.0.0.0/24</code>{' '}
            は、10.0.0.0から10.0.0.255までを表します。その範囲からリクエストが届いたときだけ、
            <code>real_ip_header</code> に書いたヘッダーの末尾のIPアドレスを、接続元として扱います。
          </p>
          <p>
            Pumaに転送するヘッダーには <code>$proxy_add_x_forwarded_for</code> を指定しました。届いた{' '}
            <code>X-Forwarded-For</code>{' '}
            の末尾に、接続元のIPアドレスを追加した値です。接続元はユーザーのIPアドレスに置き換わっているので、Railsに届いたヘッダーには同じIPアドレスが2つ並びます。
          </p>
          <h3>X-Forwarded-Forはユーザーも付けられる</h3>
          <p>
            <code>X-Forwarded-For</code> は普通のHTTPヘッダーなので、ユーザーが自分で付けて送れます。
            <code>198.51.100.7</code> という偽のIPアドレスを付けて試します。
          </p>
          {show('偽のIPアドレスを付けて、ロードバランサー経由で送る', () =>
            setHeader({ setting: 'trust', way: 'fake' }),
          )}
          <p>
            ロードバランサーは偽のIPアドレスの後ろに、実際に接続してきたIPアドレスを追加します。Railsの{' '}
            <code>request.remote_ip</code>{' '}
            は末尾から順番に調べ、プライベートIPアドレスを除いて最初に見つかったものを使うので、正しいIPアドレスを返しました。先頭の値を使うコードを自分で書くと、偽のIPアドレスを接続元として扱います。
          </p>
          {show('すべての接続元を信頼する設定で、app01に直接送る', () =>
            setHeader({ setting: 'anyone', way: 'direct' }),
          )}
          <p>
            今度はロードバランサーを経由せずに、<code>app01</code>{' '}
            に直接送りました。すべての接続元を信頼する設定ではNginxもRailsも偽のIPアドレスを接続元として扱いました。リクエストのたびに値を変えれば、IPアドレスごとのレート制限を回避できます。
          </p>
          <p>
            信頼する接続元を制限した設定に戻すと、同じ送り方でも本当のIPアドレスが記録されます。第47章のセキュリティグループで、
            <code>app01</code>{' '}
            への直接の接続を遮断することも必要です。一方の設定を間違えても、もう一方で防げます。
          </p>
          <Decision
            label="通販サイトの不正な注文"
            hint="通販サイトの担当者が、注文データに保存された接続元のIPアドレスをもとに、不正な注文を調べています。どの注文も10.0.0.20でした。何を直しますか。"
            options={[
              [
                '10.0.0.20からの注文を拒否する',
                'これはロードバランサーのIPアドレスです。拒否すると、すべてのユーザーが注文できなくなります。',
              ],
              [
                '信頼する接続元を設定し、これから届く注文のIPアドレスを記録する',
                '以後はユーザーのIPアドレスが記録されます。過去の注文は時刻とURLを手がかりに、ロードバランサーのアクセスログと照合します。',
              ],
            ]}
          />
        </>
        <>
          <h2>設定を直したのに、レスポンスが変わらない</h2>
          <p>
            <code>app01</code>{' '}
            で、動作確認を終えたv2のPumaを9293番ポートで起動しました。Nginxの転送先を9292番ポートから9293番ポートに変更します。設定ファイルを直してブラウザで開いても、レスポンスを返したのは旧バージョンのv1でした。
          </p>
          {show('正しく直した場合の手順を見る', () => setEdit('right'))}
          <p>
            「最初から」を押し、「次へ」で1ステップずつ進めてください。右の列の <code>X-Events-Release</code>{' '}
            は、第23章で使った、アプリのバージョンを示すヘッダーです。Nginxが設定ファイルを読み込むのは、起動したときと、読み込み直すように指示されたときです。第21章のsystemdと同じように、ファイルを保存しただけでは稼働中のNginxに反映されません。
          </p>
          <h3>チェックしてからリロードする</h3>
          <p>設定ファイルを保存した後に、次の2つのコマンドを順番に実行します。</p>
          <Shell code={'sudo nginx -t\nsudo nginx -s reload'} title="app01で実行する" />
          <p>
            <code>nginx -t</code>{' '}
            は設定ファイルの構文をチェックし、設定に書いたファイルを開けるかを確認します。稼働中のNginxには影響しません。
            <code>nginx -s reload</code>{' '}
            は設定を読み込み直すコマンドです。この操作をリロードと呼びます。リロードすると、新しい設定を読み込んだワーカーが起動します。ワーカーはNginxでリクエストを処理するプロセスです。
          </p>
          <p>
            この例ではリロードする前に、時間のかかるリクエストを1件送っておきました。古いワーカーは新しい接続を受け付けず、このリクエストだけを最後まで処理してから終了します。処理中のリクエストを中断せずに、設定を切り替えられます。
          </p>
          <p>
            次の出力は、リロードした直後のワーカーの一覧です。行の先頭の数字がPIDで、<code>2101</code>{' '}
            が終了を始めた古いワーカー、<code>2102</code> が新しいワーカーです。
          </p>
          <Shell
            title="リロードした直後のワーカー"
            lang="txt"
            code={reloadStep('right', 'ps', 1).out.join('\n')}
          />
          <h3>チェックに通っても、転送先が正しいとは限らない</h3>
          <p>次はどのプログラムも待ち受けていないポートを書いた場合です。</p>
          {show('ポート番号を9294と間違えた場合を見る', () => setEdit('port'))}
          <p>
            <code>nginx -t</code> は「syntax is ok」と「test is
            successful」を表示しました。ところが、リロードすると502になります。転送先のポートで待ち受けているプログラムがあるかまでは、
            <code>nginx -t</code> では調べません。
          </p>
          <Shell
            title="/var/log/nginx/error.log"
            lang="txt"
            code={reloadErrors('port')
              .at(-1)!
              .replace(/, client.*upstream: /, ',\n  … upstream: ')
              .replace(/, host.*/, '')}
          />
          <p>
            <code>nginx -t</code> で分かることと、実際にリクエストを送らないと分からないことを分けておきます。
          </p>
          <Rows
            label="設定を確認する方法"
            columns={['確認すること', '方法']}
            rows={[
              ['構文が正しいか', 'nginx -t'],
              [
                'どのファイルの、どの値が使われるか',
                'nginx -T（読み込む設定ファイルの内容をすべて表示する）',
              ],
              [
                '意図した転送先に届くか',
                'リロードした後に、curlでレスポンスのバージョンとステータスコードを確認する',
              ],
              [
                'ユーザーにも正しく表示されるか',
                'ロードバランサーのURLで開き、アクセスログの転送先を確認する',
              ],
            ]}
          />
          <h3>nginx -t がエラーになる場合</h3>
          <p>
            構文の間違いと、転送先の名前の間違いは、<code>nginx -t</code> で見つかります。
          </p>
          {show('セミコロンを忘れた場合を見る', () => setEdit('colon'))}
          <p>
            エラーには <code>events.conf:3</code> とあります。3行目の <code>{'}'}</code>{' '}
            まで読んだところで構文エラーになったという意味で、直すのは1つ前の行です。リロードも失敗し、Nginxは前の設定のままレスポンスを返しています。
          </p>
          <p>
            このとき、200が返っているからといって安心できません。サーバーを再起動すると、Nginxは間違った設定では起動できず、すべてのリクエストを受け付けられなくなります。
            <code>nginx -t</code> がエラーになったら、その場で直すか元のファイルに戻します。
          </p>
          <Hint>
            <code>nginx -T</code>{' '}
            の出力には設定に書いた社内のIPアドレスや認証情報が含まれることがあります。チームに共有する前に、必要な行だけを抜き出します。
          </Hint>
          <Decision
            label="2台の設定を変更する順番"
            hint="app01とapp02の両方で、転送先を変更します。nginx -t は2台とも成功しました。どのように進めますか。"
            options={[
              [
                '2台を同時にリロードする',
                'nginx -t で見つからない間違いがあれば、2台とも502になります。ユーザーのリクエストを1件も処理できません。',
              ],
              [
                'app01をリロードしてレスポンスとログを確認し、次にapp02を変更する',
                '間違いがあっても、app02が前の設定で受け付けています。レスポンスのバージョンと、アクセスログの転送先を確認してから2台目に進みます。',
              ],
            ]}
          />
          <p>
            リクエストが意図した転送先に届くようになりました。次の章では転送した後に遅くなる場合と、Nginxが502や504を返す場合を調べます。
          </p>
        </>
      </Reading>
    </>
  )
}
