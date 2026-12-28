import { useState } from 'react'
import { Hint, Reading } from '../components/Lesson'
import { Decision, Rows } from '../components/Workshop'
import { CodeBlock } from '../components/code'
import { Panel, usePanel } from '../components/Lab'
import type { ChapterProps } from '../desk'
import { ProxyLab, type Scene } from './ProxyLab'
import config from '../../examples/events.nginx.conf?raw'
import log from '../../examples/proxy_records.json'
import renewal from '../../examples/certificate_renewal/records.json'

const server = config.slice(config.indexOf('    server {'), config.lastIndexOf('\n}')).replace(/^    /gm, '')
const curl =
  "curl -i --noproxy '*' --cacert cert.pem \\\n  --resolve events.test:8443:127.0.0.1 \\\n  https://events.test:8443/events/7"

const limits = (step: keyof typeof renewal.steps) =>
  renewal.steps[step].map((end) =>
    new Date(end).toLocaleDateString('ja-JP', { timeZone: 'UTC', month: 'long', day: 'numeric' }),
  )
const reports = [
  [
    '転送先が404を返した。次に、注文IDと閲覧権限を調べる',
    'ログから分かる範囲だけを報告しています。次に、時刻とパスが同じログを転送先のアプリで探し、誰のどの注文を検索したかを確認します。',
    true,
  ],
  [
    '注文43はキャンセルされた',
    'キャンセルされたかどうかは、このログからは判断できません。注文があっても、本人以外に見せないために404を返す場合があります。',
    false,
  ],
  [
    'Nginxが納品書のファイルを見つけられなかった',
    'このログでは upstream に転送先が出ています。古い案内のログでは「-」でした。2つの違いを比べてください。',
    false,
  ],
] as const

function ReportExercise() {
  return (
    <div className="proxy-exercise">
      <h3>別の業務で試す　通販サイトの納品書</h3>
      <p>
        購入者から「注文履歴で納品書を開けない」と連絡がありました。このサイトでも、NginxがPumaにリクエストを転送しています。アクセスログには次の1行が残っていました。
      </p>
      <CodeBlock
        title="通販サイトのアクセスログ（練習用）"
        lang="txt"
        code="GET /orders/43/invoice 404 upstream=127.0.0.1:9292 upstream_status=404"
      />
      <Decision
        label="チームへの報告"
        options={reports}
        hint="第14章で、ほかの人の予約を開こうとしたときに返ったステータスコードを思い出してください。このログだけを見て、今の時点でチームに報告できるのはどれですか。"
      />
    </div>
  )
}

export function Proxy({ tab }: ChapterProps) {
  const [scene, select] = useState<Scene>({ target: 'event', condition: 'normal' })
  const { panel, show } = usePanel()
  const replay = (label: string, condition: Scene['condition'], target: Scene['target'] = 'event') =>
    show(label, () => select({ target, condition }))
  return (
    <>
      <Panel ref={panel} shared>
        <ProxyLab scene={scene} select={select} />
      </Panel>
      <Reading id="24" tab={tab}>
        <>
          <h2>主催者がNginx経由で募集ページを開く</h2>
          <p>
            前の章まではステージングサーバーの中で <code>curl</code>{' '}
            を実行し、Pumaに直接リクエストを送っていました。そのときのURLを主催者に伝えても、募集ページは開けません。
            <code>127.0.0.1</code>{' '}
            は自分自身を指すIPアドレスなので、主催者のブラウザは主催者のパソコンに接続しようとします。
          </p>
          <p>
            そこで、主催者からのリクエストをNginx（エンジンエックス）というWebサーバーで受け付け、同じマシンで動いているPumaに転送します。このように、ブラウザなどからのリクエストを別のサーバーに転送し、受け取ったレスポンスを返すサーバーをリバースプロキシと呼びます。
          </p>
          <p>
            この章ではNginxとPumaを1台のマシンで動かした結果を使います。主催者のブラウザの代わりに{' '}
            <code>curl</code> で次のURLを開きました。このURLは教材専用です。
          </p>
          <CodeBlock
            lang="txt"
            title="Nginxを経由して開く募集ページのURL"
            code="https://events.test:8443/events/7"
          />
          <Rows
            label="URLの各部分の意味"
            columns={['URLの部分', '指定していること']}
            rows={[
              ['https', '暗号化した通信で、HTTPのリクエストとレスポンスを送受信する'],
              ['events.test', '接続先のサーバーの名前。ホスト名と呼ぶ'],
              ['8443', 'この章のNginxが待ち受けるポート番号。HTTPSで省略すると443番になる'],
              ['/events/7', '開くページを表すパス。第3章でRailsに登録したものと同じ'],
            ]}
          />
          <h3>ホスト名からIPアドレスを調べて接続する</h3>
          <p>
            URLを開くと、最初にホスト名から接続先のIPアドレスを調べます。この処理を名前解決と呼びます。ふだんの名前解決ではホスト名に対応するIPアドレスをネットワーク経由で調べるDNSという仕組みなどを使います。この章では{' '}
            <code>curl</code> のオプションで、<code>events.test</code> のIPアドレスを <code>127.0.0.1</code>{' '}
            と指定しました。IPアドレスが分かったら、その8443番ポートにTCPで接続します。
          </p>
          {replay('名前解決に失敗する場合を試す', 'dns')}
          <p>
            名前解決に失敗すると接続先が分からないので、TCPの接続には進みません。続けて、実習で「8443番ポートの待ち受けを停止」を選んでください。こちらもページは開けませんが、接続先のIPアドレスまでは分かっています。
          </p>
          <Hint>
            エラーに出ている (6) と (7) は <code>curl</code>{' '}
            の終了ステータスです。HTTPのレスポンスを受け取る前に失敗しているので、404や502のようなステータスコードはまだありません。
          </Hint>
        </>
        <>
          <h2>証明書で接続先のサーバーを確認する</h2>
          <p>
            8443番ポートに接続しても、すぐにHTTPのリクエストを送るわけではありません。HTTPSでは先にTLSという仕組みを使い、接続先のサーバーを確認して、通信を暗号化する準備をします。
          </p>
          <p>
            このとき、Nginxはサーバー証明書を送ります。サーバー証明書はサーバーのホスト名や有効期限などが書かれた電子的な証明書です。
            <code>curl</code>{' '}
            が検証するのは、証明書を信頼できるか、有効期限内か、URLのホスト名と一致するかといった点です。
          </p>
          {replay('証明書のホスト名が違う場合を試す', 'certificate')}
          <p>
            今回の証明書に書かれているホスト名は <code>events.test</code> です。<code>other.test</code>{' '}
            でも同じIPアドレスに接続するように指定しましたが、証明書にこのホスト名はありません。
            <code>curl</code> は証明書を検証できず、終了ステータス60で終了しました。エラーの後半の{' '}
            <code>target hostname</code> に続く名前と、URLのホスト名を比べてください。
          </p>
          <h3>ホスト名を変えずに接続先だけを指定する</h3>
          <p>
            この章で募集ページを開いたコマンドは次のとおりです。URLのホスト名は <code>events.test</code>{' '}
            のままで、接続先のIPアドレスはオプションで指定しています。
          </p>
          <CodeBlock lang="sh" title="イベント7の募集ページを開いたときのコマンド" code={curl} />
          <p>
            長いコマンドなので、途中で改行しています。行末の <code>\</code>{' '}
            は、コマンドが次の行に続くことを表します。<code>-i</code>{' '}
            は第22章でも使った、レスポンスのステータスコードやヘッダーも表示するオプションです。
          </p>
          <Rows
            label="この章で指定したcurlのオプション"
            columns={['オプション', '指定した理由']}
            rows={[
              [
                "--noproxy '*'",
                '環境変数などでプロキシサーバー（外部への接続を中継するサーバー）が設定されていても、経由せずに直接接続する',
              ],
              ['--cacert cert.pem', '教材用に作った証明書を、信頼する証明書として使う'],
              ['--resolve', '名前解決の結果を、ホスト名、ポート番号、IPアドレスの順に書いて指定する'],
            ]}
          />
          <p>
            接続先が自分のマシンでも、証明書と照合するのはURLに書いた <code>events.test</code>{' '}
            です。実習を「通常の設定」に戻し、HTTPのレスポンスが返ることを確認してください。
          </p>
          <Hint>
            終了ステータス60は証明書を検証できなかったことを表します。ホスト名の不一致はその一例です。検証を無効にすると接続先を確認できなくなるので、エラーの続きに書かれた理由を読みます。
          </Hint>
          <h3>証明書の期限と更新</h3>
          <p>
            サーバー証明書には有効期限があります。期限が切れると、NginxもPumaも動いているのに、ブラウザには警告が表示され、主催者は募集ページを開けません。
          </p>
          {replay('有効期限の切れた証明書で試す', 'expired')}
          <p>
            公開するサイトの証明書は、認証局という組織が発行します。認証局の1つであるLet&apos;s
            Encryptの証明書は、90日で期限が切れます。これから発行する分は、2027年2月10日から64日、2028年2月16日から45日に短くなる予定です。ほかの認証局が発行できる期間も最長200日で、2027年3月15日からは100日、2029年3月15日からは47日になります。
          </p>
          <p>
            手作業では更新を忘れやすいので、<code>certbot</code>{' '}
            のようなツールをサーバーで毎日実行し、期限が近づいたら自動で更新します。「60日ごとに更新する」のように間隔を固定した設定は、期限が45日になると間に合いません。
          </p>
          <p>
            証明書のファイルを新しくしても、Nginxが送る証明書はすぐには変わりません。Nginxがファイルを読み込むのは、起動したときと、設定を読み込み直したときだけです。期限まで20日の証明書を90日のものに置き換えると、有効期限は次のように変わりました。
          </p>
          <Rows
            label="証明書のファイルを置き換えた後の有効期限"
            columns={['操作', '証明書のファイル', 'Nginxが送った証明書']}
            rows={[
              ['置き換える前', ...limits('before')],
              ['ファイルを置き換えた後', ...limits('replaced')],
              ['Nginxの設定を読み込み直した後', ...limits('reloaded')],
            ]}
          />
          <p>
            <code>certbot renew --deploy-hook &apos;systemctl reload nginx&apos;</code>{' '}
            と書くと、証明書を更新できたときだけ、Nginxの設定も読み込み直します。更新できたことは、ファイルではなく、サーバーが送った証明書で確認します。
          </p>
          <CodeBlock
            lang="sh"
            title="サーバーが送った証明書の有効期限を調べる"
            code={
              'openssl s_client -connect events.test:8443 -servername events.test </dev/null \\\n  | openssl x509 -noout -enddate'
            }
          />
          <p>
            前半の <code>s_client</code> はTLSで接続し、サーバーが送った証明書を出力します。
            <code>&lt;/dev/null</code> は空の入力を渡す書き方で、証明書を受け取ると接続を終えます。後半の{' '}
            <code>x509</code> は受け取った証明書から有効期限だけを取り出します。
          </p>
          <p>
            この確認を毎日実行し、残りが14日を切ったら通知するようにしておくと、自動更新に失敗していても、期限が切れる前に対応できます。
          </p>
          <p>
            通知が届いたら、サーバーで <code>sudo certbot renew --dry-run</code>{' '}
            を実行し、失敗した理由を調べます。<code>--dry-run</code>{' '}
            はテスト用の認証局で更新を試すオプションで、使っている証明書は変わりません。Let&apos;s
            Encryptが80番ポートに接続して、そのドメインのサーバーかどうかを確かめる設定なら、ファイアウォールで80番ポートを閉じると更新に失敗します。テストに成功したら更新の方法には問題がないので、毎日の実行が止まっていないかを調べます。
          </p>
          <Decision
            label="更新したはずの証明書の期限切れ"
            hint="勤怠アプリでは先週、証明書を自動で更新したという通知が届いていました。今朝、ブラウザに証明書の期限切れの警告が表示されています。最初に何をしますか。"
            options={[
              [
                '証明書のファイルと、Nginxが送る証明書の期限を比べる',
                'ファイルだけが新しければ、Nginxの設定を読み込み直すと警告は消えます。その後、更新したときに読み込み直す設定が抜けていないかを調べます。ファイルも古ければ、更新のログを調べます。',
                true,
              ],
              [
                'もう一度、証明書を発行する',
                '新しいファイルは先週の更新で保存されている可能性があります。発行し直しても、Nginxが読み込み直さなければ、警告は消えません。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>パスによってNginxの処理が変わる</h2>
          <p>
            受付時刻を知らせる短い案内を、サーバーにファイルとして置きました。誰が開いても内容が同じなので、Nginxがファイルを読み込んで返します。このように、サーバーに置いた内容をそのまま返すファイルを静的ファイルと呼びます。
          </p>
          {replay('受付の案内を開く', 'normal', 'asset')}
          <p>
            続けて「イベント7の募集ページ」を選んでください。ステータスコードはどちらも200です。募集ページを開いたときはNginxがPumaにリクエストを転送し、Railsがデータベースからイベントの名前を取得しています。
          </p>
          <p>
            この処理の違いはNginxの設定ファイルで決まります。<code>web01</code> のようなサーバーでは{' '}
            <code>/etc/nginx/conf.d/</code>{' '}
            に置いたファイルに書きます。変更した設定を確認してから反映する手順は第62章で扱います。
          </p>
          <CodeBlock lang="nginx" title="Nginxの設定ファイルから server の部分を抜粋" code={server} />
          <p>
            <code>server</code> の中ではリクエストを受け付けるアドレスとポートを <code>listen</code>{' '}
            に、ホスト名を <code>server_name</code> に書きます。<code>ssl</code>{' '}
            はTLSの接続を受け付ける指定です。続く2行で、サーバー証明書のファイルと、証明書に対応する秘密鍵のファイルを指定します。秘密鍵はサーバー側で保管します。TLSにはバージョンがあり、設定を変えなければ、Nginxは1.2と1.3だけを受け付けます。1.0と1.1は安全でないので使いません。
          </p>
          <h3>location を選ぶルール</h3>
          <p>
            <code>location</code> はパスごとに処理を指定する設定です。この例の2つの <code>location</code>{' '}
            はパスの先頭が一致するかどうかで選ばれます。両方に一致するときは、一致する部分が長いほうが選ばれます。
          </p>
          <Rows
            label="パスと選ばれる location"
            columns={['パス', '選ばれる location', '処理']}
            rows={[
              ['/assets/guide.txt', '/assets/', 'public/assets/guide.txt を返す'],
              ['/events/7', '/', 'http://127.0.0.1:9292/events/7 に転送する'],
            ]}
          />
          <p>
            <code>root</code> にはファイルを探すときの基準になるディレクトリを指定します。この例では{' '}
            <code>public</code>{' '}
            の後ろにURLのパスをつなげたファイルを探します。ファイルがなければNginxが404を返し、もう一方の{' '}
            <code>location</code> には進みません。
          </p>
          <p>
            <code>proxy_pass</code>{' '}
            にはリクエストの転送先を指定します。この例ではポート番号の後ろにパスを書いていないので、
            <code>/events/7</code> がそのままPumaに渡ります。
          </p>
          <p>
            この例ではNginxとPumaの間の通信にHTTPを使います。最後の2行は転送するリクエストのヘッダーの設定です。
            <code>$host</code> と <code>$scheme</code>{' '}
            はNginxの変数で、元のリクエストのホスト名と、HTTPSで接続されたことを表す <code>https</code>{' '}
            が入ります。Railsはリダイレクト先などのURLを組み立てるときにこの2つの値を使います。
          </p>
          <Hint>
            この設定ではNginxもPumaも <code>127.0.0.1</code>{' '}
            で待ち受けるので、同じマシンの中からしか接続できません。実際に公開するときは、外部からの接続を受け付けるアドレスや証明書を環境に合わせて用意します。ステージング環境を開ける人を限る設定は、第92章で扱います。
          </Hint>
        </>
        <>
          <h2>404を返したのがNginxかRailsかを調べる</h2>
          <p>
            主催者から「古い案内とイベント8の募集ページが両方とも404になる」と連絡がありました。どちらを調べるときも、最初にNginxのアクセスログを確認します。この章の設定ではリクエスト1件につき、次の形式のログが1行出力されます。
          </p>
          <CodeBlock
            title="1行目が古い案内、2行目がイベント8の募集ページ"
            lang="txt"
            code={log.missing.access + '\n' + log.absent.access}
          />
          <p>
            左から順に、HTTPメソッド、パス、ブラウザに返したステータスコードが並びます。その後に、Nginxの転送先を表す{' '}
            <code>upstream</code> と、転送の結果を表す <code>upstream_status</code>{' '}
            が続きます。この2項目はログの書式を設定して追加しました。
          </p>
          {replay('古い案内の404を調べる', 'normal', 'missing')}
          <p>
            古い案内の行は <code>upstream=-</code> なので、Pumaには転送していません。エラーの内容を記録する{' '}
            <code>error.log</code> には、Nginxが探したファイルと <code>No such file or directory</code>{' '}
            が出力されています。まず、サーバーに置いたファイルの名前と、案内に書いたURLのパスを比べます。
          </p>
          <p>
            一方、イベント8の行では9292番ポートに転送し、404が返っています。Pumaに直接リクエストを送っても「このイベントはありません」と返ります。ここまで分かれば、Railsが受け取ったイベントIDと、データベースに登録されているイベントを調べられます。
          </p>
          <h3>募集ページが502になった原因を調べる</h3>
          <p>
            今度はNginxの転送先のポート番号だけを変えます。Nginxが転送先に接続できないとき、ブラウザにはどのステータスコードが返るでしょうか。
          </p>
          {replay('転送先を9293番ポートに変えて試す', 'forward')}
          <p>
            <code>502 Bad Gateway</code>{' '}
            は、Nginxが転送先から正常なレスポンスを受け取れなかったことを表します。アクセスログにも{' '}
            <code>upstream_status=502</code>{' '}
            と出力されますが、これだけではRailsが502を返したとは判断できません。
          </p>
          <CodeBlock title="Nginxのエラーログから抜粋" lang="txt" code={log.connectError} />
          <p>
            <code>Connection refused</code>{' '}
            は接続を拒否されたという意味です。「Pumaに直接リクエストを送る」を押して第22章と同じ9292番ポートに送ると、200とイベント名が返ります。2つのポート番号を比べてから、転送先を元に戻してください。
          </p>
          <blockquote>
            イベント7の募集ページで502が返った原因は、Nginxの転送先が9293番ポートに設定されていたことです。Pumaが待ち受けている9292番ポートでは200が返ったので、転送先を9292番ポートに直しました。現在はNginx経由でも「天体観測会」と表示されます。
          </blockquote>
          <Hint>
            この章のログはリクエストを1件ずつ送って記録したものです。実際の調査では対象のサーバー、時刻、パス、リクエストIDをそろえて比べます。ログが見つからないときは、ログを出力する条件や出力先も確認します。
          </Hint>
          <ReportExercise />
        </>
      </Reading>
    </>
  )
}
