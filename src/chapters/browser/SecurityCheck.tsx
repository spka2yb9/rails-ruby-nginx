import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import { Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion, Shell } from '../../components/code'
import { Panel, usePanel } from '../../components/Lab'
import { Decision, Rows } from '../../components/Workshop'
import { checkData, frameRows, headerRows, plans, type Policy, type Run, type Scan } from '../../labs/browser/securityCheck'
import { AccessLab, MoveLab, PlanLab, PolicyLab, ScanLab, type MoveView, type PlanView } from './SecurityCheckLab'
import base from '../../../examples/security_check/site/app/controllers/application_controller.rb?raw'
import logins from '../../../examples/security_check/site/app/controllers/logins_controller.rb?raw'
import imports from '../../../examples/security_check/site/app/controllers/host/roster_imports_controller.rb?raw'
import hosts from '../../../examples/security_check/site/config/initializers/redirect_hosts.rb?raw'
import fetcher from '../../../examples/security_check/site/app/models/photo_fetcher.rb?raw'
import csp from '../../../examples/security_check/site/config/initializers/content_security_policy.rb?raw'
import cspReports from '../../../examples/security_check/site/app/controllers/csp_reports_controller.rb?raw'
import partner from '../../../examples/security_check/frames/partner/app/controllers/events_controller.rb?raw'
import ignore from '../../../examples/security_check/site/config/brakeman.ignore?raw'
import accessSpec from '../../../examples/security_check/site/spec/requests/access_spec.rb?raw'
import helpers from '../../../examples/security_check/site/spec/support/access_helpers.rb?raw'
import secrets from '../../../examples/secret_scan/records.json'
import scanCommand from '../../../examples/secret_scan/scan.sh?raw'
import regexp from '../../../examples/slow_regexp/records.json'
import slowRegexp from '../../../examples/slow_regexp/record.rb?raw'
import bots from '../../../examples/signup_bots/records.json'
import captcha from '../../../examples/signup_bots/captcha.rb?raw'
import signups from '../../../examples/signup_bots/signups_controller.rb?raw'

/** 直さないと決めた報告の記録 */
const decided = `報告1　APIがCSRFトークンを確認していない
対応　　　　直さない
決めた人　　APIを作った担当者と、開発チームの責任者
再現　　　　主催者のブラウザから、CookieだけでPOSTすると401。予約は登録されない。
理由　　　　APIはCookieを使わず、案内サイトのサーバーが付けるトークンで相手を確認する。
　　　　　　CSRFトークンの検証を追加すると、案内サイトの申し込みがすべて422になる。
見直す条件　ブラウザでログインした人が、このAPIを直接呼び出す画面を作るとき。`

/** 主催者に送る説明 */
const notice = `点検で7件の指摘がありました。

・4件は公開の前に対応します。ほかの主催者の名簿が見える問題も含みます。
　写真の登録は公開から外します。文章だけで募集できます。
・1件は公開した後に進めます。画面に紛れ込んだプログラムを止める設定です。
　2週間は記録だけを取り、画面が止まらないことを確かめてから有効にします。
・2件は変更しません。試した結果、被害が起きないと分かりました。

公開した後に、知らない名前の予約や、見覚えのない画面に気づいたら、
すぐに連絡してください。申し込みの受付を止めて調べます。`

const firstWarning = checkData.scan_before.output
  .slice(checkData.scan_before.output.indexOf('Confidence:'))
  .trim()
  .replace(', :allow_other_host', ',\n      :allow_other_host')
const ignored = JSON.stringify(
  JSON.parse(ignore).ignored_warnings.map(({ fingerprint, file, code, note }: Record<string, string>) => ({
    fingerprint: fingerprint.slice(0, 12) + '…',
    file,
    code,
    note,
  })),
  null,
  2,
)
const { log, first, show: leaked } = checkData.history

export function SecurityCheck({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [plan, setPlan] = useState<PlanView>({ report: 'api', plan: plans.all })
  const [move, setMove] = useState<MoveView>({ topic: 'login', guard: 'allow', target: 'path', fetcher: 'none', photo: 'public' })
  const [policy, setPolicy] = useState<Policy>('none')
  const [scan, setScan] = useState<Scan>('before')
  const [run, setRun] = useState<Run>('before')
  return (
    <>
      <Panel ref={panel}>
        {tab === 0 ? (
          <PlanLab view={plan} select={setPlan} />
        ) : tab === 1 ? (
          <MoveLab view={move} select={setMove} />
        ) : tab === 2 ? (
          <PolicyLab policy={policy} select={setPolicy} />
        ) : tab === 3 ? (
          <ScanLab scan={scan} select={setScan} />
        ) : (
          <AccessLab run={run} select={setRun} />
        )}
      </Panel>
      <Reading id="53" tab={tab}>
        <>
          <h2>公開の5営業日前に届いた7件の報告</h2>
          <p>
            名簿のインポート、案内サイトから申し込むAPI、残席数の更新、イベントの写真の登録を5営業日後に公開します。写真の登録は、主催者が入力したURLから予約アプリのサーバーが写真を取得し、募集ページに表示する機能です。
          </p>
          <p>
            公開の前に、外部の会社にステージングサーバーの脆弱性診断を依頼していました。攻撃に使われる問題（脆弱性）がないかを、専門の会社がリクエストを送って調べる作業です。今日届いた報告は7件で、それぞれに問題の内容と深刻度が書かれています。
          </p>
          <p>
            すべてを直す時間を見積もると9.5日でした。公開までには終わりません。日数はこの教材で決めた見積もりです。まず、深刻度の高い報告から順に、5日に入るだけ直す計画を立てました。
          </p>
          {show('深刻度の順に直す計画を見る', () => setPlan({ report: 'api', plan: plans.grade }))}
          <p>
            作業は4.5日で終わりますが、報告1を直すと、案内サイトからの申し込みがすべて422で失敗します。点検した会社が見たのは画面とレスポンスで、APIをこの作りにした理由までは知りません。報告書の深刻度は、CVSSという共通の方法で計算した点数のこともあります。点数が表すのは問題そのものの深刻さで、自分たちのサービスで起きる被害の大きさではありません。深刻度だけでは決めずに、1件ずつ自分たちで再現します。
          </p>
          <h3>報告を再現して影響と条件を調べる</h3>
          <p>
            報告と同じリクエストを、ローカルかステージングサーバーに送ります。データが変わったり、サーバーが止まったりするおそれがあるので、本番環境では試しません。再現できたら、次の3つを書き出します。
          </p>
          <ul>
            <li>影響: 誰の、どの情報を読まれるか。何を変更されるか</li>
            <li>条件: 誰が実行できるか。ログインや、被害を受ける人の操作が必要か</li>
            <li>手間: 直すのに何日かかるか。直すまでの間、その機能を止められるか</li>
          </ul>
          {show('報告5を調べる', () => setPlan({ ...plan, report: 'import' }))}
          <p>
            天体観測会の主催者が写真教室のインポート結果のURLを開くと、写真教室の5人の名前とメールアドレスを読めました。主催者のアカウントがあれば、URLの番号を変えるだけで読めます。被害を受ける人の操作も要りません。0.5日で直せるので、最初に直します。
          </p>
          <CodeBlock title="app/controllers/host/roster_imports_controller.rb" lang="rb" code={extractRegion(imports, 'show')} />
          <p>
            直す前は <code>RosterImport.find(params[:id])</code>{' '}
            と書いていて、すべての主催者のインポートを検索していました。第14章と同じように、ログイン中の主催者が担当するイベントから順に検索します。
          </p>
          <h3>公開から外す機能と公開した後に直す問題</h3>
          <p>
            報告4の写真の登録では、主催者がURLを入力するだけで、サーバーの認証情報を読めました。読める仕組みは次の節で調べます。直すには2日かかります。今回のイベントは写真がなくても募集できるので、写真の登録を公開から外します。入力欄とルートを外す作業は0.5日です。
          </p>
          <p>報告3は0.5日で直せます。報告6のログインには第17章のレート制限を付けます。これも0.5日です。</p>
          <CodeBlock title="app/controllers/logins_controller.rb（一部）" lang="rb" code={extractRegion(logins, 'limit')} />
          <p>
            直した後に間違ったパスワードを100回送ると、10回目までは422、残りの90回は429になりました。
            <code>by</code>{' '}
            を省くと、接続元のIPアドレスごとに数えます。IPアドレスを変えながら1人のパスワードを試す相手も止めるには、メールアドレスごとの上限を加えます。
          </p>
          <p>
            漏れたメールアドレスとパスワードの組を1人に1回ずつ試す攻撃（第13章）は、IPアドレスも変えられると、どちらの上限にも当たりません。ログインに失敗した件数を10分ごとに数え、ふだんより急に増えたら通知します。増えている間は、この章の最後の節で試すCAPTCHAをログインの画面にも付けます。
          </p>
          <p>
            報告2のCSPは名前などに書かれたJavaScriptを、ブラウザに止めさせるヘッダーです。このヘッダーがないだけでは被害は起きません。有効にすると自分たちのJavaScriptも止まることがあり、確認に3日かかるので、公開した後に進めます。
          </p>
          <h3>直さない理由を書く</h3>
          <p>
            報告1ではログイン中の主催者のブラウザから、CookieだけでPOSTしても401が返りました。CSRFはブラウザが自動で送るCookieを悪用する攻撃です。第49章で作ったAPIはCookieを使わず、案内サイトのサーバーが付けるトークンで相手を確認するので、この攻撃は成り立ちません。
          </p>
          <p>
            報告7では、ほかの人の予約番号を開いても、存在しない番号を開いても404でした。番号を推測されても、その予約があるかどうかさえ分かりません。報告1と報告7は直さないと決めました。
          </p>
          <p>
            再現した結果と、直さないと決めた理由を記録します。理由がないと、次の点検で同じ報告が届いたときに最初から調べ直すことになります。
          </p>
          <CodeBlock title="点検の記録（報告1）" lang="txt" code={decided} />
          {show('再現した結果で決めた計画を見る', () => setPlan({ report: 'import', plan: plans.evidence }))}
          <p>
            公開前の作業は2日になりました。残りの3日を、直した内容の再点検と公開の準備に使えます。
          </p>
          <p>
            すでに本番環境で動いている機能への報告なら、公開日を待たずに直してデプロイします。報告と同じ操作をした人がいないかも、アクセスログで調べます。見つかれば、情報が漏れたインシデントとして第89章の順番で対応します。
          </p>
        </>
        <>
          <h2>本物のログイン画面から偽の画面へ移される</h2>
          <p>
            ログインしていない人が予約の詳細を開くと、ログイン画面へリダイレクトします。ログインした後に元のページを開けるように、そのパスを <code>return_to</code>{' '}
            というパラメータで渡しています。<code>request.fullpath</code> は開こうとしたパスを、<code>?</code>{' '}
            の後ろも含めて返すメソッドです。フォームの送信先は、ログインした後にGETで開くと404になることがあるので渡しません。第50章で足したJSONの分岐は、次のコードでは省略しています。
          </p>
          <CodeBlock title="app/controllers/application_controller.rb（一部）" lang="rb" code={extractRegion(base, 'require')} />
          <p>
            Rails 7.0以降のデフォルト設定では、<code>redirect_to</code>{' '}
            に別のホストのURLを渡すと例外が発生します。市民講座の案内サイトから来た人を元のページに戻すため、ログインの処理では{' '}
            <code>allow_other_host: true</code> を付けて、この確認を外していました。
          </p>
          {show('外部のURLを付けてログインする', () => setMove({ ...move, topic: 'login', guard: 'allow', target: 'outside' }))}
          <p>
            <code>https://events.example.com/login?return_to=…</code>{' '}
            というリンクは誰でも作れます。開いた人に見えるのは本物のホスト名と本物のログイン画面です。パスワードを入力した後に、よく似た画面で「もう一度入力してください」と求められたら、入力する人もいるでしょう。このように、外部のURLへのリダイレクトを誰でも指定できる問題を、オープンリダイレクトと呼びます。
          </p>
          <p>
            先頭が <code>/</code> のときだけ使うという確認では足りません。ブラウザは <code>//attacker.example.net/login</code>{' '}
            を、同じ <code>https</code> で別のホストを開くURLとして扱うからです。
          </p>
          {show('//で始まるURLを試す', () => setMove({ ...move, topic: 'login', guard: 'prefix', target: 'slashes' }))}
          <p>
            先頭の1文字は <code>/</code> なので確認を通り、偽のログイン画面が開きました。URLの形を自分で判定する代わりに、Railsの <code>url_from</code>{' '}
            を使います。予約アプリ自身のパスやURL、許可したホストのURLならそのまま返し、それ以外は <code>nil</code>{' '}
            を返すメソッドです。<code>nil</code> のときはイベントの一覧を開きます。許可するホストは <code>allowed_redirect_hosts</code>{' '}
            に書きます。これはRails 8.1で追加された設定です。8.0までの <code>url_from</code>{' '}
            が認めるのは予約アプリ自身のURLだけなので、許可したホストかどうかを確認するコードを自分で書きます。
          </p>
          <CodeBlock title="app/controllers/logins_controller.rb（一部）" lang="rb" code={extractRegion(logins, 'move')} />
          <CodeBlock title="config/initializers/redirect_hosts.rb" lang="rb" code={hosts.trim()} />
          <p>
            実習の「確認の方法」を「url_from」に切り替えて、4つのURLを順に試してください。「予約アプリのページ」と「案内サイト」ではそのページが、「外部のサイト」と「//で始まるURL」ではイベントの一覧が開きます。
          </p>
          <h3>サーバーから社内の情報を読まれる</h3>
          <p>
            報告4の機能では、主催者が入力したURLから、予約アプリのサーバーが写真を取得します。接続するのは主催者のパソコンではなくサーバーなので、インターネットからは開けない社内の管理画面も読まれます。
          </p>
          <p>
            クラウドサービスのAWSで動くサーバーには、注意するアドレスがもう1つあります。サーバーの中から{' '}
            <code>169.254.169.254</code>{' '}
            に接続すると、そのサーバーがAWSを操作するときに使う認証情報を取得できます。このように、外部の人が選んだ相手へサーバーから接続させる攻撃を、SSRF（サーバーサイドリクエストフォージェリ）と呼びます。
          </p>
          {show('文字列を確認して取得する', () => setMove({ ...move, topic: 'photo', fetcher: 'text', photo: 'name' }))}
          <p>
            <code>10.</code> や <code>169.254.</code>{' '}
            で始まるURLを拒否しても、社内のIPアドレスを指すホスト名は通りました。ホスト名からIPアドレスを調べて確認しても、その相手が社内のURLへリダイレクトすれば読まれます。実習で「IPアドレス」と「リダイレクトするURL」を選んで確かめてください。
          </p>
          <h3>接続するたびにIPアドレスを確認する</h3>
          <p>次のコードでは接続する直前にIPアドレスを確認し、リダイレクトされた先でも同じ確認を繰り返します。</p>
          <CodeBlock title="app/models/photo_fetcher.rb（IPアドレスの確認）" lang="rb" code={extractRegion(fetcher, 'address')} />
          <p>
            <code>%w[ ]</code> は空白で区切った文字列の配列を作る書き方です。<code>IPAddr</code> はIPアドレスの範囲を表すクラスです。
            <code>10.0.0.0/8</code> は先頭の8ビットが同じ範囲、つまり <code>10.</code>{' '}
            で始まるすべてのIPアドレスを指します。
          </p>
          <p>
            <code>Addrinfo.getaddrinfo</code> はホスト名からIPアドレスを調べるメソッドで、
            <code>:INET</code> はIPv4を使う指定です。<code>none?</code> はどの範囲にも入っていないときに <code>true</code>{' '}
            を返します。
          </p>
          <CodeBlock
            title="app/models/photo_fetcher.rb（取得とリダイレクト）"
            lang="rb"
            code={extractRegion(fetcher, 'call') + '\n\n' + extractRegion(fetcher, 'get')}
          />
          <p>
            <code>Net::HTTP</code> はリダイレクトを自動でたどらないので、移動先のURLで <code>call</code>{' '}
            をもう一度呼び出します。<code>hops</code> はたどる回数の上限です。<code>ipaddr</code>{' '}
            には確認したIPアドレスを渡します。渡さないと接続するときにIPアドレスをもう一度調べるので、確認した後に別のIPアドレスへ変えられるおそれがあります。
          </p>
          {show('移動先も確認する', () => setMove({ ...move, topic: 'photo', fetcher: 'every', photo: 'moved' }))}
          <p>
            接続した相手は攻撃者のサイトだけになりました。リダイレクトされた先が <code>169.254.169.254</code>{' '}
            だったので、接続する前に取得をやめています。
          </p>
          <p>
            AWSのサーバーでは、先にトークンを受け取った相手にだけ認証情報を返す設定（IMDSv2）も使います。アプリの確認に漏れがあっても、URLを渡されただけでは読まれません。
          </p>
          <p>
            取得したファイルの種類とサイズを調べる処理は、このほかに必要です。写真なら、第48章の名簿のように、主催者にファイルをアップロードしてもらう方法があります。サーバーから外部へ接続しないので、SSRFの確認も要りません。公開した後に、写真の登録をアップロードで作り直すことにしました。
          </p>
          <Decision
            label="IPアドレスを確認する時期"
            options={[
              [
                '通知を送るたび',
                '接続する直前に確認し、確認したIPアドレスに接続します。登録のときの確認は入力の間違いを知らせるために使えます。',
                true,
              ],
              [
                '登録するときに1回',
                '登録した後でも、ホスト名が指すIPアドレスは変えられます。登録のときは外部のサーバーを指し、通知を送るときには社内のサーバーを指しているかもしれません。',
                false,
              ],
            ]}
            hint="相手のサーバーへ通知を送る機能では、URLを受け取るしかありません。申し込みがあるたびに、案内サイトが登録したURLへ通知します。登録されたURLのIPアドレスを、いつ確認しますか。"
          />
        </>
        <>
          <h2>Railsがデフォルトで付けるヘッダー</h2>
          <p>
            報告2は「レスポンスにCSPのヘッダーがない」という指摘でした。直す前に、今付いているヘッダーを開発者ツールの「Network」で確認します。募集ページのレスポンスに付いていたヘッダーのうち、セキュリティに関わる主なものは次の4つでした。
          </p>
          <Rows label="募集ページのヘッダー" columns={['ヘッダー', '値', '防ぐこと']} rows={headerRows} />
          <p>
            最初の3つはRailsがデフォルトで付けます。4つ目のヘッダーはHSTSと呼ばれ、<code>config.force_ssl = true</code>{' '}
            を設定すると付きます。受け取ったブラウザは2年間（63,072,000秒）、<code>http://</code>{' '}
            のURLを開くときもHTTPSで接続します。
          </p>
          <p>
            HSTSのヘッダーを返さなくなっても、期限まではHTTPSでしか接続できません。<code>includeSubDomains</code>{' '}
            があるとサブドメインも対象になるので、HTTPでしか開けないサブドメインが残っていないかを、設定する前に調べます。取り消すときは期限を0にしたヘッダーを、HTTPSで返します。
          </p>
          <h3>許可していないJavaScriptを止める</h3>
          <p>
            第50章では名簿の名前を表示するコードを、<code>innerHTML</code> から <code>textContent</code>{' '}
            に直しました。直し忘れた画面が残っていると、名前に書かれたJavaScriptが主催者の画面で実行されます。CSP（Content Security
            Policy）は、実行してよいJavaScriptや表示してよい画像の取得先を、ブラウザに伝えるヘッダーです。エスケープを忘れたときの被害を減らすために使います。
          </p>
          <CodeBlock title="config/initializers/content_security_policy.rb（configureの中）" lang="rb" code={extractRegion(csp, 'policy')} />
          <p>
            <code>script_src</code> はJavaScript、<code>default_src</code>{' '}
            は画像やスタイルシートなど、個別に書いていない種類の設定です。<code>:self</code>{' '}
            は予約アプリ自身のファイルだけを許可します。<code>object_src</code> と <code>base_uri</code>{' '}
            では、使っていないプラグインの埋め込みと、相対URLの基準を外部に変えるタグを止めます。<code>report_uri</code>{' '}
            は、許可していないものを見つけたブラウザが報告を送るパスです。<code>frame_ancestors</code>{' '}
            はこの節の最後で説明します。
          </p>
          {show('この設定を有効にする', () => setPolicy('strict'))}
          <p>
            名前に書かれたJavaScriptは止まりましたが、名簿の名前も表示されなくなりました。第50章のimportmapはHTMLに直接書いた <code>{'<script>'}</code>{' '}
            です。<code>:self</code> で許可されるのはファイルだけなので、importmapも止まりました。
          </p>
          <h3>止めずに報告だけを受け取る</h3>
          <p>
            公開しているサイトでいきなり有効にすると、同じように画面が使えなくなることがあります。先に <code>config.content_security_policy_report_only = true</code>{' '}
            を設定し、止めずに報告だけを受け取ります。
          </p>
          <CodeBlock title="app/controllers/csp_reports_controller.rb" lang="rb" code={extractRegion(cspReports, 'create')} />
          <p>
            ブラウザは報告をJSONのPOSTで送ります。このパスには誰でも送れるので、ログには必要な4つの項目だけを残します。コントローラーは{' '}
            <code>ActionController::API</code> を継承し、CSRFトークンを求めません。
          </p>
          {show('報告だけを受け取る', () => setPolicy('report'))}
          <p>
            届いた3件のうち、2件は自分たちのJavaScriptです。これを許可するため、レスポンスごとに新しく作った値を、ヘッダーと{' '}
            <code>{'<script>'}</code> の両方に書きます。この値をnonce（ノンス）と呼びます。
          </p>
          <CodeBlock title="config/initializers/content_security_policy.rb（続き）" lang="rb" code={extractRegion(csp, 'nonce')} />
          {show('nonceを付けて有効にする', () => setPolicy('nonce'))}
          <p>
            <code>javascript_importmap_tags</code>{' '}
            が出力するタグにはnonceが付くので、名簿が表示されました。名前に書かれたJavaScriptにはnonceがないので止まります。Railsはヘッダーのnonceを{' '}
            <code>script_src</code> の行に付けるため、この行を省くと自分たちのJavaScriptも止まります。
          </p>
          <p>
            公開した後は、まずこの設定で報告だけを2週間受け取ります。自分たちの画面からの報告がなくなってから有効にします。
          </p>
          <h3>別のサイトの枠の中に表示させない</h3>
          <p>
            別のサイトが、透明にした予約アプリの画面をボタンの上に重ねると、見ている人は気づかずに予約アプリのボタンを押します。この攻撃をクリックジャッキングと呼びます。
            <code>X-Frame-Options</code> は、別のサイトが枠（<code>{'<iframe>'}</code>）の中に予約アプリの画面を表示することを防ぎます。
          </p>
          <p>
            市民講座から、募集ページを案内サイトの中に表示したいと相談が来ました。すべてのページのヘッダーを消さずに、募集ページだけを許可します。
          </p>
          <CodeBlock title="app/controllers/events_controller.rb（一部）" lang="rb" code={extractRegion(partner, 'frame')} />
          <p>
            <code>frame_ancestors</code>{' '}
            はこの画面を枠の中に表示してよいサイトを指定するCSPの項目です。対応しているブラウザはX-Frame-Optionsよりもこちらを優先します。報告だけを受け取っている間は使われないので、CSPを有効にするまでは表示されません。青木さんが予約アプリにログインしているChromeで、案内サイトの枠の中に2つの画面を開くと、次の表の結果になりました。
          </p>
          <Rows label="枠の中に表示された画面" columns={['設定', '募集ページ', '予約の取り消しを確認する画面']} rows={frameRows} />
          <p>
            全ページでヘッダーを削除しても、取り消しの画面の代わりにログイン画面が表示されました。第17章で見た <code>same_site</code>{' '}
            のデフォルトは <code>Lax</code>{' '}
            です。この値のCookieは別のサイトの枠の中に表示した画面では送られません。<code>None</code>{' '}
            に変えると、ログインした状態の画面が表示され、クリックジャッキングが成り立ちます。
          </p>
        </>
        <>
          <h2>コードを実行せずに危険な書き方を探す</h2>
          <p>
            点検の会社が見つけた問題の一部は、自分たちでも見つけられます。Brakemanは第36章のRuboCopと同じ静的解析のツールで、Railsのコードを実行せずに読み、危険な書き方を警告します。Rails
            7.2以降の <code>rails new</code> で作ったアプリには最初から入っていますが、予約アプリは第2章で <code>--minimal</code>{' '}
            を付けて作ったので、自分で追加します。
          </p>
          <CodeBlock title="Gemfile（一部）" lang="rb" code={`group :development, :test do\n  gem "brakeman", require: false\nend`} />
          <Shell title="ローカルのアプリのディレクトリ" code={`bundle install\nbundle binstubs brakeman\nbin/brakeman --no-pager -q`} />
          <p>
            <code>bundle binstubs brakeman</code> は <code>bin/brakeman</code> を作るコマンドです。<code>--no-pager</code>{' '}
            は結果を最後まで続けて表示し、<code>-q</code> は途中の経過を省くオプションです。報告が届いた時点のコードでは、次の警告が1件出ました。
          </p>
          <CodeBlock title="Brakemanの出力（警告の部分。Codeの途中で改行）" lang="txt" code={firstWarning} />
          <p>
            <code>Confidence</code> は本当に問題である確度で、High、Medium、Weakの3段階です。
            <code>Code</code>、<code>File</code>、<code>Line</code>{' '}
            から場所が分かります。この警告は一番低いWeakですが、報告3で再現した問題のコードを指していました。確度が低くても、値がどこから来たのかを読んで判断します。
          </p>
          {show('検査を1つ追加する', () => setScan('scope'))}
          <p>
            <code>-E</code> はデフォルトでは実行しない検査を追加するオプションです。<code>UnscopedFind</code>{' '}
            はログイン中の人のデータに絞らずに検索しているコードを探します。報告5の <code>RosterImport.find</code>{' '}
            と、募集ページの <code>Event.find</code>{' '}
            が見つかりました。募集ページは誰でも見てよいので、こちらは誤検知です。
          </p>
          <h3>誤検知の理由を残す</h3>
          <p>
            警告が1件でもあると、Brakemanは終了ステータス3で終わります。誤検知を残したままCIで実行すると毎回失敗し、新しい警告にも気づきにくくなります。そこで、誤検知だと確かめた警告を、理由と一緒に例外として記録します。
          </p>
          <p>
            <code>bin/brakeman -I -E UnscopedFind</code>{' '}
            を実行すると、警告を1件ずつ確認しながら、例外にするかを選べます。<code>n</code>{' '}
            を選ぶと理由も入力でき、結果は <code>config/brakeman.ignore</code> に保存されます。
          </p>
          <CodeBlock title="config/brakeman.ignore（主な項目）" lang="json" code={ignored} />
          <p>
            <code>fingerprint</code>{' '}
            は、警告の種類、コード、ファイル名などから作った値です。行番号は含まないので、コードの位置がずれても例外のまま扱われます。同じファイルに出た別の警告は例外にならずに表示されます。
          </p>
          <p>
            CIでは <code>--ensure-ignore-notes</code>{' '}
            も付けます。理由のない例外が1件でもあれば、終了ステータス8で失敗します。
          </p>
          {show('例外を記録して検査する', () => setScan('ignored'))}
          <p>
            報告3と報告5を直し、募集ページの警告を例外に記録した後の結果です。警告がなくなり、終了ステータスは0に変わりました。
          </p>
          <h3>警告に出ない問題もある</h3>
          <p>
            7件のうち、Brakemanで見つかったのは報告3と報告5だけです。写真の取得、ログインの試行回数、CSPの設定は警告に出ませんでした。警告が0件になっても、安全だと確認できたわけではありません。コードの形から分かる間違いを毎回探すために使い、権限や回数の上限はテストで確認します。
          </p>
          <h3>入力によって処理が終わらなくなる正規表現</h3>
          <p>
            正規表現の照合にかかる時間も警告には出ません。検索欄で <code>&quot;moon&quot; star</code>{' '}
            のように引用符で囲んだ語も受け付けることにし、入力を次の正規表現で確認したとします。
          </p>
          <CodeBlock title="検索の文字列を確認する正規表現" lang="rb" code={extractRegion(slowRegexp, 'slow')} />
          <Rows
            label="正規表現の部分ごとの意味"
            columns={['書き方', '意味']}
            rows={[
              ['\\A と \\z', '文字列の先頭と末尾'],
              [`(["']?)`, '" か \' が1文字、またはなし。2番目の括弧'],
              ['\\w+', '英数字か _ が1文字以上'],
              ['\\2', '2番目の括弧に一致したものと同じ文字列'],
              ['\\s?', '空白が1文字、またはなし'],
              ['( … )*', '括弧の中を0回以上繰り返す'],
            ]}
          />
          <p>
            <code>{'\\2'}</code>{' '}
            のように、前の括弧に一致した内容を参照する書き方を後方参照と呼びます。語を閉じる引用符が、開いた引用符と同じかを確認するために使いました。
          </p>
          <p>
            引用符も空白もなくてよいので、<code>aaa</code> は1つの語としても、<code>a</code> と <code>aa</code>{' '}
            の2つの語としても一致します。<code>a</code> を並べた最後に <code>!</code>{' '}
            を付けると、どう区切っても一致しません。一致しないと判定するまでに区切り方をすべて試すので、文字数が4文字増えるたびに時間は約15倍になりました。
          </p>
          <Rows
            label="一致しないと判定するまでの時間"
            columns={['a の数', '時間']}
            rows={regexp.slow.map((r) => [`${r.length}文字`, `${r.seconds.toFixed(3)}秒`])}
          />
          <p>
            このような文字列を送信して、サーバーのCPUを使い続けさせる攻撃をReDoSと呼びます。Ruby 3.2からは、多くの正規表現の時間が文字数に比例するようになりました。後方参照を使うものなどは対象外です。<code>Regexp.linear_time?(QUOTED)</code>{' '}
            は <code>{String(regexp.linear[0])}</code> を返します。引用符の種類ごとに書き分けると <code>{String(regexp.linear[1])}</code>{' '}
            に変わり、{regexp.fast.length.toLocaleString('ja-JP')}文字でも{regexp.fast.seconds.toFixed(3)}秒で終わりました。
          </p>
          <CodeBlock title="後方参照を使わずに書き直した正規表現" lang="rb" code={extractRegion(slowRegexp, 'fast')} />
          <p>
            <code>|</code> で区切ると、どれか1つに一致すればよいという意味になります。<code>(?: )</code>{' '}
            は、<code>{'\\2'}</code> のように後から参照しない括弧です。
          </p>
          <p>
            <code>config/application.rb</code> の <code>load_defaults</code>{' '}
            は、設定のデフォルト値をどのバージョンのRailsに合わせるかを決める行です。この値が <code>8.0</code>{' '}
            以上なら、1回の照合に1秒以上かかると <code>Regexp::TimeoutError</code>{' '}
            が発生します。同じ文字列を何度も送信されれば1秒ずつCPUを使うので、入力できる文字数の上限も決めておきます。
          </p>
          <h3>消した後もGitの履歴に残る秘密情報</h3>
          <p>
            公開の前には、リポジトリに秘密情報が残っていないかも調べます。予約アプリには地図サービスのAPIキーを、コードに直接書いた時期がありました。翌日に環境変数へ移したので、今のファイルを検索しても見つかりません。
          </p>
          <Shell title="今のファイルとGitの履歴を検索する" code={`git grep -n dummy-map-key\ngit log --oneline -S dummy-map-key`} />
          <CodeBlock title="2つ目のコマンドの出力" lang="txt" code={log} />
          <p>
            <code>-S</code> は、指定した文字列が増えたり減ったりしたコミットを探すオプションです。追加したコミットと消したコミットが見つかりました。リポジトリを取得した人なら誰でも、
            <code>git show {first}</code> を実行してキーを読めます。
          </p>
          <CodeBlock title={`git show ${first} の出力（一部）`} lang="txt" code={leaked.slice(leaked.indexOf('+class'))} />
          <p>
            見つけたら、地図サービスの管理画面で新しいキーを発行し、アプリの設定を切り替えてから古いキーを無効にします。誰でも読めるリポジトリだったときは、先に無効にします。履歴からキーを消しても、すでにリポジトリを取得した人のPCには残ります。
          </p>
          <p>
            <code>git log -S</code> で探せるのは、文字列が分かっているキーだけです。ほかにも残っていないかを調べるために、よく使われるサービスのキーの形式を登録した検査ツールを実行します。
          </p>
          <Shell title="Betterleaksで、Gitの履歴をすべて検査する" code={extractRegion(scanCommand, 'scan')} />
          <p>
            <code>docker run</code>{' '}
            は検査ツールをPCにインストールせずに実行するために使いました。Dockerの使い方は第75章で説明します。<code>-v</code>{' '}
            は今のディレクトリをツールから読み取れるようにするオプションです。
          </p>
          <p>
            Betterleaksは、広く使われてきたGitleaksの作者が後継として開発しているツールです。<code>--redact</code>{' '}
            は見つけたキーを伏せて表示するオプションです。付けないと、検査の記録を読める人にもキーが知られます。<code>--include=merges</code>{' '}
            は、マージのコミットで書き加えた内容も調べるオプションです。付けずに試すと、コンフリクトを直すときに書いたキーは見つかりませんでした。
          </p>
          <p>
            Google
            CloudのAPIキーと同じ形式のキーを、書いてから消したリポジトリで試しました。
          </p>
          <CodeBlock title="Betterleaksの出力（主な部分）" lang="txt" code={secrets.known.output} />
          <p>
            消した後のキーも見つかり、終了ステータスは{secrets.known.status}になりました。一方、上の <code>dummy-map-key</code>{' '}
            は見つかりません。決まった形式がなく、キーだと判定できないからです。検査の結果が0件でも、パスワードなどを書いた覚えのあるコミットは自分で探します。
          </p>
          <p>
            GitHub ActionsなどのCIで毎回実行するときは、履歴をすべて取得する設定にします。<code>actions/checkout</code>{' '}
            は、デフォルトでは最後のコミットだけを取得します。同じリポジトリの最後のコミットだけを検査すると、消したキーは見つかりませんでした。<code>fetch-depth: 0</code>{' '}
            を指定すると、すべてのコミットを取得します。
          </p>
          <p>
            CIで見つかったときには、キーはもうpushされています。pushする前に止めるには、GitHubのプッシュ保護を使います。知られている形式のキーを含むpushを拒否する機能で、誰でも読めるリポジトリへのpushでは最初から有効です。非公開のリポジトリで使うには、GitHub
            Secret Protectionという有料の機能が必要です。
          </p>
          <p>BrakemanをCIで毎回実行する方法は第73章で、使っているgemの脆弱性を調べる方法は第96章で説明します。</p>
        </>
        <>
          <h2>報告に書かれていない機能も調べる</h2>
          <p>
            点検した会社は渡されたアカウントで開ける画面を、決まった日数で調べました。報告がない機能は、安全だと確認されたのか、調べる時間がなかったのかを区別できません。そこで、機能を作った人が自分たちで危険を洗い出します。この作業を脅威モデリングと呼びます。
          </p>
          <p>
            機能ごとに、守るデータと、外から決められる値を書きます。次に、その値を悪意のある人が選んだら何が起きるかを「もし〜だったら」という文にし、防げることを確認する方法を決めます。
          </p>
          <Rows
            label="機能ごとの脅威"
            columns={['機能', '守るデータ', '外から決められる値', 'もし〜だったら', '確認する方法']}
            rows={[
              ['インポートの結果', '参加者の名前とメールアドレス', 'URLのイベントIDとインポートのID', '担当していない主催者が番号を変えたら', 'アクセス権のテスト'],
              ['予約の取り消し', '参加者の予約', 'URLの予約番号', '別の参加者が番号を変えたら', 'アクセス権のテスト'],
              ['申し込みのAPI', '定員、案内サイトのトークン', 'トークン、イベントID、名前', '漏れたトークンで大量に申し込まれたら', '上限のテストと、トークンを無効にする練習'],
              ['ログインした後の移動', '参加者のパスワード', 'return_to', '外部のサイトのURLだったら', 'リダイレクト先のテスト'],
              ['会員登録', '定員、確認メールの届きやすさ', 'メールアドレス、送る回数', '他人のメールアドレスで大量に登録されたら', 'プログラムから大量に送るテスト'],
            ]}
          />
          <h3>アクセス権を表に書いてテストする</h3>
          <p>
            報告5では1つの画面で権限の確認を忘れていました。ほかの画面でも忘れていないかを調べるため、GETで開くページをすべて表に書き、4人分のステータスコードを決めます。
          </p>
          <CodeBlock title="spec/requests/access_spec.rb（表）" lang="rb" code={extractRegion(accessSpec, 'table')} />
          <CodeBlock title="spec/requests/access_spec.rb（テスト）" lang="rb" code={extractRegion(accessSpec, 'spec')} />
          <p>
            表の1行がテスト1件になります。<code>type: :request</code> はリクエストを送るテストだと指定する書き方です。
            <code>statuses</code> と <code>app_paths</code> は次のファイルに書いたメソッドです。<code>rails_helper.rb</code>{' '}
            でこのファイルを読み込み、第52章と同じように <code>config.include</code> を書くと、テストの中で呼び出せます。
          </p>
          <CodeBlock title="spec/support/access_helpers.rb" lang="rb" code={extractRegion(helpers, 'helpers')} />
          <p>
            <code>open_session</code>{' '}
            はテストの中でブラウザの代わりになるセッションを作るメソッドです。Cookieをセッションごとに分けて保存するので、4人のログインは混ざりません。セッションの <code>get</code>{' '}
            はステータスコードを返します。<code>PASSWORD</code> はテストデータのアカウントを作ったときのパスワードです。名前が <code>nil</code>{' '}
            ならログインせずに返します。
          </p>
          <p>
            テストデータのIDはすべて1にしてあります。<code>gsub(/:\w+/, "1")</code> はパスの <code>:id</code> や{' '}
            <code>:event_id</code> を1に置き換える処理です。
          </p>
          <p>
            <code>app_paths</code> はルーティングから、GETで開くパスをすべて取り出します。Railsはパスの末尾に{' '}
            <code>(.:format)</code> を付けて管理しているので、<code>delete_suffix</code>{' '}
            で取り除きます。表にないパスが1つでもあれば、最後のテストが失敗します。
          </p>
          {show('報告が届いたコードで実行する', () => setRun('before'))}
          <p>
            インポートの結果だけが失敗しました。<code>expected</code> が表に書いた値、<code>got</code>{' '}
            が実際のステータスコードです。4つの値はログインなし、参加者、担当の主催者、別の主催者の順に並んでいます。別の主催者だけでなく、参加者にも200を返していました。報告書に書かれていたのは、別の主催者の場合だけです。
          </p>
          {show('ページを1つ追加して実行する', () => setRun('unlisted'))}
          <p>
            アクセス権を決めずに写真の一覧を追加すると、表に書いていないページとして失敗します。担当者は誰に見せるページなのかを決めて、表に1行追加します。
          </p>
          <p>
            この表で確認できるのは、GETで開くページだけです。予約の取り消しのようにデータを変えるリクエストは、第14章と同じように、拒否した後にデータが変わっていないことまで確認します。
          </p>
          <h3>プログラムで大量に送られる会員登録</h3>
          <p>
            表の最後の行は、第45章で作った会員登録と申し込みの画面です。ログインしていない人が使う画面なので、プログラムもHTMLからCSRFトークンを取り出して登録を送れます。他人のメールアドレスで大量に登録されると、心当たりのない人に確認メールが届き、イベントの定員も埋まります。
          </p>
          <p>プログラムから登録を{bots.times}件送り、対策ごとに登録された件数を数えました。</p>
          <Rows
            label={`${bots.times}件の送信で登録された件数`}
            columns={['対策', '送り方', '登録された件数']}
            rows={[
              ['なし', '1つのIPアドレスから送る', `${bots.none.accounts}件`],
              ['IPアドレスごとに1分に5件まで', '1つのIPアドレスから送る', `${bots.limit.accounts}件`],
              ['IPアドレスごとに1分に5件まで', '1件ごとにIPアドレスを変える', `${bots.limit_spread.accounts}件`],
              ['上の制限とCAPTCHA', '1件ごとにIPアドレスを変える', `${bots.captcha_spread.accounts}件`],
            ]}
          />
          <p>
            第17章のレート制限で減らせるのは、同じ接続元からの送信だけです。IPアドレスを変えながら送られると、どのIPアドレスも上限を超えません。
          </p>
          <p>
            そこで、人が操作しているかを判定するCAPTCHAを加えました。CloudflareのTurnstileでは、画面に置いた部品が判定し、結果を表すトークンをフォームと一緒に送ります。画面に置くだけでは、プログラムからの送信は止まりません。受け取ったトークンをコントローラーからTurnstileに問い合わせ、有効なときだけ保存します。
          </p>
          <CodeBlock title="app/models/captcha.rb" lang="rb" code={extractRegion(captcha, 'captcha')} />
          <CodeBlock title="app/controllers/signups_controller.rb（追加する部分）" lang="rb" code={extractRegion(signups, 'guard')} />
          <p>
            トークンのない{bots.times}件はどれも422になりました。Cloudflareはテスト用に、必ず有効と返す鍵と必ず無効と返す鍵を公開しています。この2つでも試し、有効なら登録され、無効なら422になることを確かめました。
          </p>
          <p>
            Turnstileに接続できないときは、{bots.silent.seconds}秒であきらめて登録を受け付けます。その間は自動の送信も登録されますが、本物の参加者が1人も登録できなくなるよりよいと判断しました。<code>captcha:</code>{' '}
            のログが増えたら原因を調べます。
          </p>
          <p>
            秘密鍵を間違えて設定すると、本物の参加者のトークンも無効と判定され、全員が422になります。原因が分かるように、レスポンスの <code>error-codes</code> に入っている理由もログに出力しました。
            <code>invalid-input-secret</code> が出ていれば、秘密鍵を設定し直します。
          </p>
          <p>
            前に設定したCSPの <code>script-src</code> と <code>frame-src</code>{' '}
            には、部品を配信するドメインを加えます。画像の文字を読み取らせるCAPTCHAは、画面を読み上げるソフトを使う人が登録できないおそれがあるので選びませんでした。
          </p>
          <h3>残った危険を主催者に説明する</h3>
          <p>
            公開するかどうかを決めるのは主催者です。直していないことも伝え、何が起きるおそれがあるか、いつ対応するか、それまで何に気をつけるかを、専門用語を使わずに書きます。
          </p>
          <CodeBlock title="主催者への説明" lang="txt" code={notice} />
          <p>
            公開すると、申し込んだ人への通知も始まります。ここまで参加者に送ったのは短い文だけでした。次の章では件名と本文のある予約確認メールを作り、SMTPサーバーのレスポンスによって、予約と送信の結果がどう変わるかを調べます。
          </p>
        </>
      </Reading>
    </>
  )
}
