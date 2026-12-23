import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import { Hint, Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion, Shell } from '../../components/code'
import { usePanel } from '../../components/Lab'
import { Decision, Rows } from '../../components/Workshop'
import { upgradeData, type Code, type Gemfile, type Operation, type Plan, type Ruby, type Setup, type Stage } from '../../labs/lead/upgrade'
import { BadgesLab, DefaultsLab, DeprecationLab, SessionLab, SupportLab, type Support } from './UpgradeLab'
import app from '../../../examples/upgrade/app.rb?raw'
import both from '../../../examples/upgrade/config/read_sha256.rb?raw'

const { defaults, conflict } = upgradeData
const archive = defaults[3].archive[0].replace(/ (INNER JOIN|SET|WHERE) /g, '\n$1 ')
const resolved = conflict.output.slice(conflict.output.indexOf('Because'))

export function Upgrade({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [support, setSupport] = useState<Support>({ topic: 'support', wait: 0, weeks: 10, version: '8.1.2', photos: false })
  const [[setup, code], setTest] = useState<[Setup, Code]>(['log_all', 'before'])
  const [[ruby, gemfile], setBadges] = useState<[Ruby, Gemfile]>(['3.3.0', 'before'])
  const [on, setOn] = useState<readonly Operation[]>([])
  const [[plan, stage], setSession] = useState<[Plan, Stage]>(['once', 'one'])
  const look = (view: Partial<Support>) => setSupport((old) => ({ ...old, ...view }))
  return (
    <>
      <div className="server-panel" ref={panel} tabIndex={-1}>
        {tab === 0 ? (
          <SupportLab view={support} select={look} />
        ) : tab === 1 ? (
          <DeprecationLab setup={setup} code={code} select={(a, b) => setTest([a, b])} />
        ) : tab === 2 ? (
          <BadgesLab ruby={ruby} gemfile={gemfile} select={(a, b) => setBadges([a, b])} />
        ) : tab === 3 ? (
          <DefaultsLab on={on} select={setOn} />
        ) : (
          <SessionLab plan={plan} stage={stage} select={(a, b) => setSession([a, b])} />
        )}
      </div>
      <Reading id="74" tab={tab}>
        <>
          <h2>Rails 8.1のセキュリティ修正は2027年10月10日で終わる</h2>
          <p>
            7月26日、開発チームは予約サービスで使っているRuby 3.4.8とRails 8.1.2のサポート期限を調べました。サポート期限は、修正されたバージョンが公開される期間の最後の日です。
          </p>
          <p>
            Railsでは、8.1.2や8.1.4.1のように最初の2つの数字が同じバージョンをまとめて8.1系と呼びます。原則として、公開から1年間はバグ修正、2年間はセキュリティ修正が公開されます。次のバージョンが1年以内に公開されなければ、期間は延長されます。
          </p>
          <Rows
            label="RubyとRailsのサポート期限"
            columns={['バージョン', 'バグ修正', 'セキュリティ修正']}
            rows={[
              ['Rails 8.1系', '2027年7月1日まで', '2027年10月10日まで'],
              ['Rails 8.0系', '2027年1月31日まで', '2027年1月31日まで'],
              ['Ruby 3.4', '期限は発表されていない', '期限は発表されていない'],
              ['Ruby 3.3', '一部の修正だけ', '2027年3月31日まで（予定）'],
            ]}
          />
          <p>
            日付は2026年12月22日にRubyとRailsの公式ページで確認したものです。後から変わることがあるので、計画を立てる日に確認し直してください。上の図では、縦の線が7月26日です。8.1系のバグ修正はすでに終わり、セキュリティ修正だけが10月10日まで続きます。
          </p>
          <h3>期限から逆算して始める日を決める</h3>
          <p>
            期限を過ぎてもアプリは動き続けます。ただし、その後に脆弱性が見つかっても、そのバージョンの修正は公開されません。チームは、gemの確認、テストの修正、段階的なデプロイに合わせて10週間かかると見積もりました。
          </p>
          {show('8月16日に始めた場合を見る', () => look({ topic: 'support', wait: 21, weeks: 10 }))}
          <p>
            終わるのは10月25日なので、修正が公開されない期間に入ります。「アップグレードを始める日」を動かして、10月10日までに終わるのは何日までに始めた場合かを調べてください。見積もりの期間を延ばすと、始める日は早くなります。
          </p>
          <h3>脆弱性の対象になる条件を読む</h3>
          <p>
            サポート期間中でも、修正されたバージョンに更新しなければ脆弱性は残ります。bundler-auditは、<code>Gemfile.lock</code>{' '}
            に書かれたgemのバージョンを、公開された脆弱性の一覧と照合するgemです。
          </p>
          {show('Rails 8.1.2を照合した結果を見る', () => look({ topic: 'audit', version: '8.1.2', photos: false }))}
          <p>
            2件見つかりました。<code>Solution</code> は修正されたバージョン、<code>URL</code>{' '}
            は詳しい説明のページです。急いで更新するかどうかは、説明のページで、どのようなアプリが対象になるかを読んで決めます。
          </p>
          <p>
            予約サービスには、ユーザーがHTMLの属性名を指定できる画面はありません。アップロードを受け付けるのも第38章で作った名簿のCSVだけで、画像を処理するライブラリのlibvipsはインストールしていません。どちらの条件にも当てはまらないので、理由を記録し、次のデプロイで更新することにしました。
          </p>
          {show('写真のアップロードを受け付ける場合と比べる', () => look({ topic: 'audit', version: '8.1.2', photos: true }))}
          <p>
            CVE-2026-66066は、細工した画像をアップロードした人が、サーバーのファイルを読み取れるおそれのある脆弱性です。環境変数に保存した認証情報まで読み取られると、サーバーでコードを実行されるおそれもあります。条件に当てはまるなら、次のデプロイを待たずに更新します。すぐに更新できないときは、説明のページに書いてある回避策を先に行います。
          </p>
          <p>
            対象外と判断した脆弱性も、修正されたバージョンへ更新します。後からイベントの写真を扱う機能を追加した人が、過去の判定までやり直すとは限らないからです。「Gemfile.lockのRails」を8.1.4.1に切り替えると、2件とも見つからなくなります。
          </p>
          <Hint>
            本番のアプリでは <code>bundle-audit check --update</code>{' '}
            と実行し、一覧を最新にしてから照合します。新しい脆弱性はコードを変更しない日にも公開されるので、CIで毎日実行します。
          </Hint>
          <Decision
            label="PDFを変換するgemの脆弱性"
            hint="病院の予約サイトで使っているgemに脆弱性が見つかりました。説明には「ユーザーがアップロードしたPDFを変換するアプリが対象」とあります。このサイトは診察券のPDFを作成するだけで、アップロードは受け付けていません。どう対応しますか。"
            options={[
              [
                'サイトを停止し、更新が終わるまで予約を受け付けない',
                '停止している間、患者は予約できず、電話の問い合わせが増えます。この脆弱性の条件に当てはまらないので、停止しても安全性は変わりません。',
              ],
              [
                '対象外と判断した理由を記録し、次のデプロイで更新する',
                '予約の受付を続けられます。後でPDFのアップロードを追加するときも、記録があれば、この脆弱性の修正が済んでいるかを最初に確認できます。',
              ],
            ]}
          />
        </>
        <>
          <h2>すべて成功したテストのログに警告が残っていた</h2>
          <p>
            Rails 8.1.2で当日の受付のテストを実行すると、3件とも成功しました。ところが、ログには <code>DEPRECATION WARNING</code>{' '}
            で始まる警告が書かれています。非推奨（deprecated）の機能を使っていることを知らせる警告です。非推奨の機能は、今は動いても、将来のバージョンで削除されるかエラーになります。
          </p>
          <p>警告には、使えなくなるバージョンと、呼び出したコードの場所が書いてあります。3種類の警告が出ていましたが、直すコードは次の2か所でした。</p>
          <p>
            名札を印刷する <code>LabelsController</code> は <code>mb_chars.limit(30)</code>{' '}
            を使い、日本語の名前を文字の途中で切らずに30バイト以内にしていました。同じ処理は <code>truncate_bytes</code>{' '}
            で書けます。
          </p>
          <p>
            <code>ArchiveEventsJob</code>{' '}
            は、開催が終わったイベントを過去の一覧に移すジョブです。予約のテーブルを結合するとイベントが何行にも増えるので、重複を除くつもりで <code>distinct</code>{' '}
            を付けていました。8月30日0時に実行した場合に発行されるSQLを調べると、<code>distinct</code>{' '}
            があってもなくても次のとおりでした。時刻はUTCです。
          </p>
          <CodeBlock title="ArchiveEventsJobが発行したSQL" lang="sql" code={archive} />
          <p>
            <code>distinct</code> は初めから無視されていたので、削除しても動作は変わりません。
          </p>
          {show('2か所とも直したコードで実行する', () => setTest(['log_all', 'done']))}
          <p>
            警告がなくなりました。上の差分にある <code>omission</code> は、切ったときに末尾へ付ける文字列で、<code>nil</code>{' '}
            を渡すと何も付けません。どちらも8.1.2で動く書き方なので、Railsを更新する前に、この変更だけを先にデプロイできます。
          </p>
          <h3>直した警告だけを例外にする</h3>
          <p>実際のアプリでは、すべての警告を1回では直しきれません。名札だけを直した後に、ほかの担当者が座席表の画面を追加しました。</p>
          {show('座席表を追加したコードで実行する', () => setTest(['log_all', 'seat_map']))}
          <p>
            座席表のコードは、名札で使うのをやめた <code>mb_chars</code>{' '}
            を使っています。それでもテストは4件とも成功するので、ログを読まなければ気づけません。そこで、警告の代わりに例外を発生させる設定を試します。
          </p>
          {show('すべての警告を例外にする', () => setTest(['raise_all', 'seat_map']))}
          <p>
            座席表だけでなく、まだ直していない <code>ArchiveEventsJob</code>{' '}
            のテストも失敗しました。警告が何十か所もあるアプリでは、全部を直し終えるまでCIが失敗し続けます。次は、直し終えた種類の警告だけを例外にします。
          </p>
          {show('直した警告だけを例外にする', () => setTest(['raise_fixed', 'seat_map']))}
          <p>
            失敗したのは座席表のテストだけです。<code>disallowed_deprecation_warnings</code>{' '}
            に書いた正規表現に一致する警告は <code>disallowed_deprecation</code> の設定に従い、残りの警告はログに書かれます。1種類直すたびにこのリストへ追加し、すべて直し終えたら、すべての警告を例外にします。
          </p>
          <p>
            新しく作成したRailsアプリの <code>production.rb</code> には <code>report_deprecations = false</code>{' '}
            という設定があり、本番環境では警告が出力されません。テストで実行していない処理の警告を探すには、ステージング環境で警告をログに書く設定にし、主な画面とジョブを動かします。
          </p>
          <h3>gemが次のRailsに対応しているかを調べる</h3>
          <p>
            Railsを更新できるかどうかは、ほかのgemにも左右されます。Rails 8.2は2026年12月22日の時点で公開されていないので、8.1に対応していない架空のgem <code>label_printer</code>{' '}
            をローカルに用意し、Rails 8.1.2と一緒に使おうとしました。
          </p>
          <CodeBlock title="bundle lock の出力（一部）" lang="txt" code={resolved} />
          <p>
            <code>label_printer</code> は8.1より前の <code>activesupport</code> を必要とし、Rails 8.1.2は{' '}
            <code>activesupport</code> 8.1.2を必要とします。両方を満たす組み合わせがないので、Bundlerはバージョンを決められません。
          </p>
          <p>
            <code>bundle outdated</code>{' '}
            を実行すると、新しいバージョンがあるgemが一覧になります。今のRailsと次のRailsの両方に対応したバージョンがあれば、Railsより先に更新してデプロイします。対応する予定のないgemは、別のgemに替えるか、使っている機能を自分で書く作業を見積もりに加えます。
          </p>
          <Decision
            label="240件の警告"
            hint="図書館の予約システムのログに、非推奨の警告が240件ありました。調べると、警告の種類は6つで、そのうち1つが同じメソッドから180件出ています。どこから直しますか。"
            options={[
              [
                'ログの先頭から順番に1件ずつ直す',
                '同じ種類の直し方を何度も調べ直すことになります。直している間に、ほかの担当者が同じ書き方を追加しても、テストは成功したままです。',
              ],
              [
                '180件出ているメソッドを直し、その種類の警告を例外にする',
                '1か所の変更で警告が60件に減ります。残りの5種類も同じ順番で進めれば、直した書き方が後から追加されたときに、テストが失敗して気づけます。',
              ],
            ]}
          />
        </>
        <>
          <h2>会場のPCで動くスクリプトが開発環境では動かなかった</h2>
          <p>
            名札の印刷では、会場のノートPCで動かすスクリプト <code>badges.rb</code>{' '}
            も使います。名前と受付番号をCSVに変えて印刷用のソフトに渡し、最後に確認用として1人目のデータを表示します。このPCのRubyは3.3.0で、サポート期限の3月31日を過ぎていました。アップグレードに備えて、同じスクリプトを開発環境で実行します。
          </p>
          {show('開発環境のRuby 3.4.8で実行する', () => setBadges(['3.4.8', 'before']))}
          <p>
            <code>require "csv"</code>{' '}
            の行でLoadErrorになりました。csvはRuby 3.3までデフォルトgemで、Rubyをインストールすれば <code>Gemfile</code>{' '}
            に書かなくても読み込めました。3.4からはbundled gemに変わり、Bundlerを使うプログラムでは <code>Gemfile</code> に書く必要があります。
          </p>
          <p>3.3.0で実行したときの出力には、この変更を知らせる警告がありました。会場では名札が印刷できていたので、誰も読んでいませんでした。</p>
          {show('Gemfileにcsvを追加して実行する', () => setBadges(['3.4.8', 'after']))}
          <p>
            名札のデータを出力できました。「Rubyのバージョン」を3.3.0に戻しても動きます。両方のバージョンで動く変更なので、Rubyを更新する前に会場のPCへ反映できます。
          </p>
          <h3>警告も例外も出ない違い</h3>
          <p>
            出力の最後の行を、2つのRubyで見比べてください。同じハッシュを <code>inspect</code> で文字列に変えた結果が、3.3.0では{' '}
            <code>{'{:name=>"伊藤", …}'}</code>、3.4.8では <code>{'{name: "伊藤", …}'}</code>{' '}
            です。ログをこの形で検索するコマンドや、文字列を比べるテストがあれば書き直します。
          </p>
          <p>こうした違いは実行しても通知されません。Rubyのリリースノートの「Compatibility issues」を読み、該当するコードを検索します。</p>
          <h3>使っているバージョンを一覧にする</h3>
          <p>アップグレードの対象に漏れがないように、Rubyを使っている環境をすべて調べました。</p>
          <Rows
            label="Rubyを使っている環境"
            columns={['環境', '調べ方', 'Ruby']}
            rows={[
              ['開発環境', '各自が ruby -v を実行する', '3.4.8'],
              ['CI', 'テストのログの最初に出力されるバージョン', '3.4.8'],
              ['app01〜app03とjob01', '起動中のPumaとSidekiqが使っているRuby', '3.4.8'],
              ['会場のPC', 'badges.rb と同じシェルで ruby -v を実行する', '3.3.0'],
            ]}
          />
          <p>
            Rubyのバージョンは <code>.ruby-version</code> というファイルに書き、<code>Gemfile</code> からはこのファイルを参照します。
          </p>
          <CodeBlock title="Gemfile" lang="rb" code={'ruby file: ".ruby-version"'} />
          <p>
            Rubyのバージョンを切り替えるrbenvなどのツールも <code>.ruby-version</code>{' '}
            を読み取るので、バージョンを書く場所が1つになります。第19章の <code>bundle check</code>{' '}
            と同じように、違うバージョンのRubyで実行するとBundlerがエラーを返します。
          </p>
          <h3>CIで2つのバージョンをテストする</h3>
          <p>
            アップグレードの作業中は、CIで今のバージョンと次のバージョンの両方を使い、同じテストを実行します。初めは次のバージョンで失敗してもマージできるようにし、失敗の件数を減らします。すべて成功したら、両方の成功をマージの条件にします。
          </p>
          <p>この設定があれば、作業の途中で追加されたコードが次のバージョンで動かないことも、その日のうちに分かります。</p>
        </>
        <>
          <h2>Railsを更新しても前の動作のまま残る設定がある</h2>
          <p>
            <code>config/application.rb</code> には <code>config.load_defaults 8.1</code>{' '}
            という行があります。Railsの設定のデフォルト値を、どのバージョンに合わせるかを決める行です。<code>Gemfile</code>{' '}
            のRailsを8.2にしても、この行が8.1のままなら、デフォルト値は8.1と同じです。gemの更新と、動作が変わる設定の変更を分けて進められます。
          </p>
          <p>
            この教材を作った時点で8.2は公開されていないので、Rails 8.1.2のまま <code>load_defaults</code>{' '}
            を7.0にして、7.1で変わったデフォルト値のうち3つを試しました。実際の予約サービスでは第44章の <code>outbound_messages</code>{' '}
            でメールを送りますが、ここでは違いを調べるために、<code>after_commit</code> から送る次のモデルを用意しました。
          </p>
          <CodeBlock title="app/models/reservation.rb（一部）" lang="rb" code={extractRegion(app, 'reservation')} />
          <p>上の表で、7.0の結果を先に読んでください。</p>
          {show('3つとも有効にする', () => setOn(['rename', 'callbacks', 'readonly']))}
          <p>
            3つの操作の結果がすべて変わりました。名前の変更では、親のイベントと会員があるかを調べるSELECTがなくなっています。外部キーを変更しない更新では、
            <code>belongs_to</code> の必須チェックを省くようになったからです。
          </p>
          <p>
            2つの <code>after_commit</code> は、書いた順番と逆に実行されていたのが、書いた順番に変わりました。<code>attr_readonly</code>{' '}
            は、作成した後に変更できないカラムを指定するメソッドです。7.0では別の値を代入しても無視されるだけでしたが、例外が発生するようになりました。
          </p>
          <p>この状態でテストが失敗すると、どの設定が原因かを調べる作業から始めることになります。</p>
          {show('after_commitの順番だけを有効にする', () => setOn(['callbacks']))}
          <p>
            変わった操作は1つだけになりました。受付メールの処理が、今まで先に実行されていた主催者への通知の結果を使っていなければ、この設定を有効にできます。
          </p>
          <h3>新しいデフォルト値を1つずつ有効にする</h3>
          <p>
            <code>Gemfile</code> のRailsを更新した後に、次のコマンドを実行します。
          </p>
          <Shell title="ローカルで設定ファイルを更新する" code="bin/rails app:update" />
          <p>
            <code>config/initializers/new_framework_defaults_8_2.rb</code>{' '}
            のような名前のファイルが作成され、新しいデフォルト値がコメントとして並びます。コメントを外した行だけが有効になるので、次の順番で進めます。
          </p>
          <ol>
            <li>コメントの説明を読み、影響を受けるコードを検索する</li>
            <li>1つだけコメントを外し、テストを実行する</li>
            <li>デプロイし、エラー率とログを確認する</li>
            <li>すべて有効にしたら、このファイルを削除して <code>load_defaults</code> の値を変える</li>
          </ol>
          <p>1で調べることは、設定ごとに違います。上の3つでは次のとおりです。</p>
          <Rows
            label="設定ごとに調べること"
            columns={['設定', '検索するコード', '確認すること']}
            rows={[
              ['belongs_toの必須チェック', '親のレコードを削除する処理', '親のないレコードの更新が、エラーになることを前提にしていないか'],
              ['after_commitの順番', 'after_commitが2つ以上あるモデル', '今の順番で実行されることを前提にしていないか'],
              ['attr_readonlyへの代入', 'attr_readonly', 'フォームやCSVが、そのカラムの値を渡していないか'],
            ]}
          />
          <Decision
            label="月末の経費精算"
            hint="社内の経費精算アプリのRailsを更新しました。まだ有効にしていない新しいデフォルト値が12個あります。テストは少なく、申請は月末の3日間に集中します。今日は25日です。どう進めますか。"
            options={[
              [
                '12個をまとめて有効にし、月末までに終わらせる',
                '月末に金額や通知の誤りが見つかると、12個のうちどれが原因かを、申請が集中する中で調べることになります。',
              ],
              [
                '影響を受けるコードがない設定から1つずつ有効にし、月末の3日間は変更しない',
                '問題が起きたときに調べる設定は、直前に有効にした1つだけです。作業が翌月に残るので、残りの設定と担当者を一覧にしておきます。',
              ],
            ]}
          />
        </>
        <>
          <h2>1台目を切り替えたらログインの画面が表示された</h2>
          <p>
            設定の中には、保存するデータの形式を変えるものがあります。Rails 7.0で変わった、Cookieを暗号化する鍵の設定を例に、切り替える手順を調べます。
          </p>
          <p>
            Railsは、<code>credentials</code> などに保存した <code>secret_key_base</code>{' '}
            というシークレットから、この鍵を計算します。7.0では、計算に使うハッシュ化の方式がSHA-1からSHA-256に変わりました。<code>secret_key_base</code>{' '}
            が同じでも、方式が違うと別の鍵になります。
          </p>
          <p>
            上の実習は、それぞれの設定で発行したログインのCookieを、ほかの設定で読み取った結果です。<code>app01</code>{' '}
            だけを切り替えた状態では、伊藤さんのCookieを <code>app01</code> が読めず、青木さんのCookieを <code>app02</code> と <code>app03</code>{' '}
            が読めません。リクエストは3台に振り分けられるので、2人とも、届いたサーバーによってはログインの画面が表示されます。
          </p>
          {show('3台とも切り替えた状態を見る', () => setSession(['once', 'all']))}
          <p>
            切り替える前にログインした人は、全員がログインし直すことになります。問い合わせが増えたので、ロールバックしたとします。
          </p>
          {show('ロールバックした状態を見る', () => setSession(['once', 'back']))}
          <p>
            今度は、切り替えた後にログインした青木さんのCookieを読めません。サーバーの設定は戻っても、ブラウザに保存されたCookieは戻らないからです。
          </p>
          <h3>両方の鍵で読めるようにしてから切り替える</h3>
          <p>そこで、デプロイを2回に分けます。1回目は前の鍵で保存したまま、新しい鍵でも読めるようにします。</p>
          <CodeBlock title="config/application.rb（一部）" lang="rb" code={both} />
          <p>
            <code>KeyGenerator</code> は <code>secret_key_base</code> から鍵を計算するクラスです。<code>iterations</code>{' '}
            などの値は、RailsがCookieの鍵を計算するときと同じにします。違う値にすると別の鍵になり、Cookieを読めません。<code>cookies_rotations</code>{' '}
            に加えた鍵は、読み取りだけに使われます。3台に反映し終えたら、2回目のデプロイで新しいデフォルト値を有効にします。新しい鍵で保存するようになるので、今度は前の鍵を読み取り用に加えます。
          </p>
          {show('2回に分けた場合のapp01だけを切り替えた状態を見る', () => setSession(['twice', 'one']))}
          <p>
            2人とも、どのサーバーでもログインしたままです。「いつの状態か」を「ロールバックした」に変えても、結果は変わりません。
          </p>
          <p>
            前の鍵で読む設定は、前の鍵で保存するサーバーがなくなってから2時間たてば削除できます。第12章で、ログインの有効期限を2時間にしたからです。
          </p>
          <h3>1回のデプロイで変えるものを1つにする</h3>
          <p>チームはアップグレードを次の5つに分けました。</p>
          <Rows
            label="アップグレードの順番とロールバック"
            columns={['順番', '変更すること', 'ロールバックの方法', '元に戻らないもの']}
            rows={[
              ['1', 'Rails 8.1系の最新のバージョンに更新する', '前のリリースに戻す', 'なし'],
              ['2', '非推奨の警告を直し、ほかのgemを更新する', '前のリリースに戻す', 'gemが保存したデータ'],
              ['3', 'Rubyを更新する', '前のリリースに戻し、前のRubyで起動し直す', 'なし。前のRubyとgemは削除しないでおく'],
              ['4', 'Railsを8.2に更新する。load_defaultsは8.1のままにする', '前のリリースに戻す', '追加したテーブルやカラム'],
              ['5', '新しいデフォルト値を1つずつ有効にする', '設定を戻してデプロイする', '新しい形式で保存したCookie、キャッシュ、ジョブ'],
            ]}
          />
          <p>
            1を先に行うのは、脆弱性の修正を早く反映でき、変わるコードも少ないからです。Railsのガイドも、今使っている系の最新のバージョンに更新してから次へ進むことと、RubyとRailsを別々に、Rubyから更新することをすすめています。
          </p>
          <p>
            変えるものが1つなら、エラー率が上がったときに調べる範囲が狭く、ロールバックの方法もはっきりしています。Rubyを更新するデプロイでは、第57章のように1台ずつ転送先から外し、Pumaを停止してから起動し直します。
          </p>
          <Decision
            label="商品のキャッシュ"
            hint="通販サイトの4台のサーバーは、商品の情報を共有のRedisにキャッシュしています。保存する形式をJSONに変えます。前のコードは、JSONの値を読むとエラーになります。どうデプロイしますか。"
            options={[
              [
                '保存と読み取りを同時に変え、4台を1台ずつ更新する',
                '1台目が保存したJSONを、まだ更新していない3台が読んでエラーになります。ロールバックしても、有効期限が切れるまでJSONの値が残り、エラーが続きます。',
              ],
              [
                '両方の形式を読めるコードを先に4台へデプロイし、次のデプロイで保存する形式を変える',
                'どの時点でも、4台のすべてがキャッシュを読めます。2回目のデプロイだけを1回目の状態に戻せることも、先に確認しておきます。',
              ],
            ]}
          />
          <p>
            10週間の作業を10月10日までに終えるには、8月1日までに始めることになります。ところが7月28日、天体観測会の主催者から依頼が届きました。「キャンセルが出ても席が空いたままになるので、待っている人に参加してもらいたい」という内容です。次の章では、この依頼をタスクに分け、アップグレードと一緒に進める計画を立てます。
          </p>
        </>
      </Reading>
    </>
  )
}
