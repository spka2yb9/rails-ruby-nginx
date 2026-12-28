import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import { Hint, Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion, Shell } from '../../components/code'
import { Panel, usePanel } from '../../components/Lab'
import { Decision, Rows } from '../../components/Workshop'
import { upgradeData, type Code, type Gemfile, type Operation, type Plan, type Ruby, type Setup, type Stage } from '../../labs/lead/upgrade'
import type { RubyVersion } from '../../labs/lead/rubyAudit'
import { pickUpdate } from '../../labs/lead/serverUpdate'
import { BadgesLab, DefaultsLab, DeprecationLab, RubyAuditLab, ServerUpdateLab, SessionLab, SupportLab, type Support, type Update } from './UpgradeLab'
import { DatabaseUpgrade } from './DatabaseUpgrade'
import { DatabaseUpgradeLab, type DatabaseView } from './DatabaseUpgradeLab'
import app from '../../../examples/upgrade/app.rb?raw'
import both from '../../../examples/upgrade/config/read_sha256.rb?raw'
import updates from '../../../examples/gem_update/records.json'
import server from '../../../examples/server_update/records.json'
import needrestart from '../../../examples/server_update/needrestart.conf?raw'
import override from '../../../examples/gem_override/override.rb?raw'
import guard from '../../../examples/gem_override/guard.rb?raw'
import reproduce from '../../../examples/gem_override/reproduce.rb?raw'
import overrides from '../../../examples/gem_override/records.json'

const dependabot = `version: 2
updates:
  - package-ecosystem: bundler
    directory: /
    schedule:
      interval: weekly
    groups:
      minor-and-patch:
        update-types: [minor, patch]
        exclude-patterns: [rails, devise, mysql2]`

const { defaults, conflict } = upgradeData
const upgrade = pickUpdate('default', 'upgraded')
const archive = defaults[3].archive[0].replace(/ (INNER JOIN|SET|WHERE) /g, '\n$1 ')
const resolved = conflict.output.slice(conflict.output.indexOf('Because'))
const printed = (version: string, code: string) => overrides.runs.find((r) => r.version === version && r.code === code)!.printed
/** 更新に付ける指定ごとに、変わるgemの数と、メジャーバージョンが変わるgemを並べる。 */
const updateRows = updates.runs.map(({ option, changed }) => [
  option || '指定なし',
  `${changed.length}個`,
  changed.filter(([, from, to]) => from.split('.')[0] !== to.split('.')[0]).map(([name]) => name).join('、') || 'なし',
])

export function Upgrade({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [support, setSupport] = useState<Support>({ topic: 'support', wait: 0, weeks: 10, version: '8.1.2', photos: false })
  const [audited, setAudited] = useState<RubyVersion>('3.4.8')
  const [update, setUpdate] = useState<Update>({ restart: 'default', moment: 'before' })
  const [[setup, code], setTest] = useState<[Setup, Code]>(['log_all', 'before'])
  const [[ruby, gemfile], setBadges] = useState<[Ruby, Gemfile]>(['3.3.0', 'before'])
  const [on, setOn] = useState<readonly Operation[]>([])
  const [[plan, stage], setSession] = useState<[Plan, Stage]>(['once', 'one'])
  const [database, setDatabase] = useState<DatabaseView>({ topic: 'check', stage: 'as_is', moment: 'before', minutes: 0 })
  const lookDatabase = (view: Partial<DatabaseView>) => setDatabase((old) => ({ ...old, ...view }))
  const look = (view: Partial<Support>) => setSupport((old) => ({ ...old, ...view }))
  return (
    <>
      <Panel ref={panel}>
        {tab === 0 ? (
          <SupportLab view={support} select={look} />
        ) : tab === 1 ? (
          <RubyAuditLab ruby={audited} select={setAudited} />
        ) : tab === 2 ? (
          <ServerUpdateLab view={update} select={setUpdate} />
        ) : tab === 3 ? (
          <DeprecationLab setup={setup} code={code} select={(a, b) => setTest([a, b])} />
        ) : tab === 4 ? (
          <BadgesLab ruby={ruby} gemfile={gemfile} select={(a, b) => setBadges([a, b])} />
        ) : tab === 5 ? (
          <DefaultsLab on={on} select={setOn} />
        ) : tab === 6 ? (
          <SessionLab plan={plan} stage={stage} select={(a, b) => setSession([a, b])} />
        ) : (
          <DatabaseUpgradeLab view={database} select={lookDatabase} />
        )}
      </Panel>
      <Reading id="96" tab={tab}>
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
              ['Rails 7.2系まで', '終了した', '終了した'],
              ['Ruby 4.1、4.0、3.4', '期限は発表されていない', '期限は発表されていない'],
              ['Ruby 3.3', '一部の修正だけ', '2027年3月31日まで（予定）'],
            ]}
          />
          <p>
            日付は2026年12月27日にRubyとRailsの公式ページで確認したものです。後から変わることがあるので、計画を立てる日に確認し直してください。実習の図では、縦の線が7月26日です。8.1系のバグ修正はすでに終わり、セキュリティ修正だけが10月10日まで続きます。
          </p>
          <p>
            7.2系までのRailsで動いているアプリでは、新しい脆弱性が見つかっても修正されたバージョンは公開されません。第91章で引き継いだ受講管理アプリのように、脆弱性の対象になるかを1件ずつ調べながら、早い時期に8系へ更新する計画を立てます。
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
            予約サービスには、ユーザーがHTMLの属性名を指定できる画面はありません。アップロードを受け付けるのも第48章で作った名簿のCSVだけで、画像を処理するライブラリのlibvipsはインストールしていません。どちらの条件にも当てはまらないので、理由を記録し、次のデプロイで更新することにしました。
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
          <h3>更新するgemの範囲を小さくする</h3>
          <p>
            Railsを8.1.4.1に更新すると、Railsが使っているほかのgemのバージョンも変わります。gemをインストールせずに <code>Gemfile.lock</code>{' '}
            だけを書き換える <code>bundle lock --update</code>{' '}
            で、{updates.total}個のgemのうちいくつが変わるかを調べました。
          </p>
          <p>
            更新の影響の大きさは、バージョンのどの数字が変わったかで見積もります。多くのgemはバージョンを「メジャー.マイナー.パッチ」の3つの数字で表します。使う側のコードを直す必要がある変更ならメジャー、使い方を変えずに機能を増やしたらマイナー、不具合を直しただけならパッチの数字を増やします。この付け方をセマンティックバージョニングと呼びます。
          </p>
          <p>
            Rails 8.1.4.1の4つ目の数字は、8.1.4に脆弱性の修正だけを加えたことを表します。一方、Railsは8.1から8.2のようなマイナーバージョンの更新でも、使い方を変えることがあります。変更の予告を調べる方法は「非推奨の警告」の節で扱います。
          </p>
          <Rows
            label="bundle lock --update に付ける指定と、バージョンが変わるgem"
            columns={['指定', '変わるgem', 'メジャーバージョンが変わるgem']}
            rows={updateRows}
          />
          <p>
            <code>rails</code>{' '}
            だけを指定しても、Railsが使うgemは条件に合う最新のバージョンまで上がります。脆弱性とは関係のないjsonやconnection_poolまで、メジャーバージョンが変わりました。<code>--conservative</code>{' '}
            も付けると、新しいRailsに必要なgemだけが変わります。Railsと同時に公開されるgemのほかには、HTMLを安全な形に直すための3つのgemだけでした。
          </p>
          <p>
            <code>bundle update</code>{' '}
            にも同じ指定を付けられます。急ぐ修正ほど変わるgemを減らすと、確認する変更も、問題が起きたときに調べる場所も少なくなります。残りのgemは毎月1回など日を決めて別のPRで更新します。
          </p>
          <h3>たまった更新を片付ける</h3>
          <p>
            更新を止めていたアプリでは、第73章のDependabotが作ったPRが、マージされないままたまっていることがあります。1件をマージするたびに残りのPRが <code>Gemfile.lock</code>{' '}
            でコンフリクトし、作り直しとCIの実行が繰り返されます。次の順番で減らします。
          </p>
          <ol>
            <li>脆弱性を直す更新を先に反映する。アプリが対象になるかは、この節の初めと同じ方法で1件ずつ調べる</li>
            <li>
              使っていないgemは更新せず、第97章の手順で <code>Gemfile</code> から消す
            </li>
            <li>マイナーとパッチの更新を1つのPRにまとめる</li>
            <li>メジャーの更新と、Rails、認証、決済、データベースへの接続に使うgemの更新は、変更履歴を読んで1つずつ反映する</li>
            <li>更新しないと決めたgemは、理由と次に見直す日を記録する</li>
          </ol>
          <p>
            Dependabotは設定ファイルの <code>groups</code> に書いた条件に合う更新を1つのPRにまとめます。
          </p>
          <CodeBlock title=".github/dependabot.yml" lang="yml" code={dependabot} />
          <p>
            メジャーの更新と、<code>exclude-patterns</code>{' '}
            に書いたgemは条件に合わないので、これまでどおり1個ずつのPRになります。バージョンを更新するPRは、デフォルトでは開いているものが5件になるとそれ以上作られません。並んでいるPRのほかにいくつ残っているかは、<code>bundle outdated</code>{' '}
            で調べます。
          </p>
          <Decision
            label="PDFを変換するgemの脆弱性"
            hint="病院の予約サイトで使っているgemに脆弱性が見つかりました。説明には「ユーザーがアップロードしたPDFを変換するアプリが対象」とあります。このサイトは診察券のPDFを作成するだけで、アップロードは受け付けていません。どう対応しますか。"
            options={[
              [
                '対象外と判断した理由を記録し、次のデプロイで更新する',
                '予約の受付を続けられます。後でPDFのアップロードを追加するときも、記録があれば、この脆弱性の修正が済んでいるかを最初に確認できます。',
                true,
              ],
              [
                'サイトを停止し、更新が終わるまで予約を受け付けない',
                '停止している間、患者は予約できず、電話の問い合わせが増えます。この脆弱性の条件に当てはまらないので、停止しても安全性は変わりません。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>bundler-auditでは見つからない脆弱性がある</h2>
          <p>
            bundler-auditが調べるのは、<code>Gemfile.lock</code>{' '}
            に書かれたgemだけです。サーバーではRuby本体と、OSに含まれるライブラリも動いています。そこに脆弱性が見つかっても、CIは失敗しません。この節ではRuby本体を、次の節ではOSのライブラリを更新します。
          </p>
          <h3>Ruby本体のバージョンも照合する</h3>
          <p>
            <code>ruby_audit</code>{' '}
            は実行しているRubyのバージョンを、公開された脆弱性の一覧と照合するgemです。チームは7月26日に初めて実行しました。
          </p>
          {show('Ruby 3.4.8を照合した結果を見る', () => setAudited('3.4.8'))}
          <p>
            11件見つかりました。このうち7件は2026年11月18日に公開されたもので、8か月以上たっています。bundler-auditの結果だけを確認していたので、誰も気づいていませんでした。
          </p>
          <h3>gemの中の処理も条件に当てはまる</h3>
          <p>
            1件ずつ説明を読み、対象になる条件を調べました。10件は予約サービスに当てはまりません。残りの1件の対象は、ISO-8859-1などの文字コードの文字列を大文字に変換するアプリです。細工された文字列を変換すると、サーバーで任意のコードを実行されるおそれがあります。ISO-8859-1は、UTF-8より前からヨーロッパで使われてきた、1文字を1バイトで表す文字コードです。
          </p>
          <p>
            予約サービスのコードを検索しても、そのような変換はありません。そこで、大文字に変換する <code>upcase</code>{' '}
            を、使っているすべてのgemのコードから検索しました。<code>bundle list --paths</code> は、gemを保存したディレクトリを一覧で返します。
          </p>
          <Shell code="grep -rn 'upcase' $(bundle list --paths) --include='*.rb'" />
          <Shell title="見つかった行の1つ" lang="txt" code="rack-3.2.4/lib/rack/method_override.rb:36:        method.to_s.upcase" />
          <p>
            Rackは、RailsがHTTPのリクエストを受け取るために使うgemです。HTMLのフォームで送れるのはGETとPOSTだけなので、Railsは変更や削除のフォームに <code>_method</code>{' '}
            という画面に表示しない項目を加え、<code>patch</code> などの値を送ります。Rackは受け取ったすべてのフォームで、この値を大文字に変換します。
          </p>
          <p>
            値の文字コードは送信する人が指定できます。変換はログインを確認する前に行われるので、細工したフォームを送るだけで、ログインしていない人も攻撃できます。対象のバージョンのRubyで動かしていれば、デフォルトの設定のままのRailsアプリも攻撃の対象になります。
          </p>
          <p>
            自分たちのコードに処理が見つからないだけでは、対象外とは判断できません。gemのコードと一緒に、Railsなどのフレームワークが対象になるという発表がないかも調べます。確認できないときは、対象になるものとして更新します。
          </p>
          <h3>更新した後に、攻撃を受けていないかを調べる</h3>
          <p>
            チームはアップグレードの計画を待たず、その日のうちにRubyを3.4.13へ更新しました。3.4.8から3.4.13のように3つ目の数字だけが増える更新は、互換性を保ったままバグと脆弱性を直したものです。<code>.ruby-version</code>{' '}
            を書き換え、CIですべてのテストを実行しました。各サーバーにも3.4.13をインストールしてから、第71章の手順で1台ずつ入れ替えました。
          </p>
          <p>更新で防げるのは、その後の攻撃だけです。脆弱性の原因と、Railsのアプリが対象になることは、2026年11月から公開されていました。更新するまでの間に、サーバーに侵入されていないかも調べました。</p>
          <ul>
            <li>Pumaが異常終了した記録。攻撃に失敗したリクエストで、プロセスが終了することがある</li>
            <li>PumaやSidekiqを動かすユーザーで起動した、見覚えのないプロセス</li>
            <li>追加や変更されたファイル、cronの設定、SSHの鍵</li>
            <li>サーバーから外部への、見覚えのない接続</li>
          </ul>
          <p>
            どれも見つかりませんでした。ただし、侵入した人は記録を消せるので、見つからないだけでは侵入されなかったとは言えません。サーバーから読み取れるパスワードやトークンは、第89章のようにすべて新しい値に入れ替えました。疑わしい記録が1つでもあったら、そのサーバーを転送先から外し、新しく作ったサーバーと入れ替えます。元のサーバーは消さずに残し、侵入された経路と、個人情報が漏れていないかを調べます。
          </p>
          <p>
            次からはCIで毎日 <code>ruby-audit check</code>{' '}
            も実行します。照合するのはこのコマンドを実行したRubyなので、CIとサーバーのバージョンをそろえておきます。
          </p>
          <p>この教材の実行記録の多くは、更新する前のRuby 3.4.8で取りました。自分のアプリでは、脆弱性が修正されたバージョンを使ってください。</p>
          <Decision
            label="YAMLを読み込むgemの脆弱性"
            hint="図書館の予約サイトで使っているgemに脆弱性が見つかりました。説明には「ユーザーから受け取ったYAMLを読み込むアプリが対象」とあります。自分たちのコードを検索しても、YAMLを読み込む処理はありませんでした。どう対応しますか。"
            options={[
              [
                '対象外と判断した理由を記録し、毎月の更新で入れる',
                '別のgemが、受け取ったファイルをこのgemで読み込んでいるかもしれません。自分たちのコードしか調べていないのに対象外と書くと、後で読んだ人も調べ直しません。',
                false,
              ],
              [
                '使っているgemのコードも検索し、分からなければ更新する',
                '別のgemを通して対象になる場合も見つかります。調べるのに半日かかるなら、先に更新してテストを実行するほうが早く直せます。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>更新したパッケージが、動いているPumaに反映されない</h2>
          <p>
            Rubyの次に、サーバーのパッケージを調べました。サーバーのOSはUbuntu 24.04です。Ubuntuではセキュリティの修正を毎日1回インストールする <code>unattended-upgrades</code>{' '}
            が、最初から動いています。通信の暗号化に使うOpenSSLというライブラリの修正も、自動でインストールされます。
          </p>
          <p>ただし、インストールしただけでは修正は反映されません。プロセスは起動したときに読み込んだライブラリを、終了するまで使い続けるからです。</p>
          {show('Pumaを再起動しない設定で更新した結果を見る', () => setUpdate({ restart: 'kept', moment: 'upgraded' }))}
          <p>
            インストールされたOpenSSLは新しくなりましたが、Pumaが使っているのは前のバージョンです。Pumaが開いているファイルに <code>(deleted)</code>{' '}
            と付いています。第86章のログと同じように、削除されたファイルを開いたまま使っています。使っているライブラリの一覧は{' '}
            <code>/proc/&lt;PumaのPID&gt;/maps</code> で確認できます。
          </p>
          {show('NginxとPumaを再起動した後の状態を見る', () => setUpdate({ restart: 'kept', moment: 'restarted' }))}
          <p>Pumaが新しいファイルを読み込み、OpenSSLの修正が反映されました。</p>
          <h3>受付中に自動で再起動すると、リクエストが失敗する</h3>
          <p>
            Ubuntu 24.04のデフォルトの設定では、前のライブラリを使っているサービスを <code>needrestart</code>{' '}
            というツールが調べ、更新の直後に再起動します。
          </p>
          {show('デフォルトの設定で更新した結果を見る', () => setUpdate({ restart: 'default', moment: 'upgraded' }))}
          <p>
            OpenSSLの修正は反映されましたが、NginxとPumaが再起動していた4秒間のリクエストが失敗しました。{upgrade.refused}件は502で、残りの{upgrade.lost - upgrade.refused}件はNginxに接続できていません。ロードバランサーの転送先から外さないまま再起動したからです。
          </p>
          <p>
            自動更新を始める時刻は <code>systemctl cat apt-daily-upgrade.timer</code> で確認できます。
          </p>
          <CodeBlock title="apt-daily-upgrade.timer（一部）" lang="systemd" code={server.timer} />
          <p>
            6時から7時までの間の、毎回ランダムに決まる時刻に始まります。基準になるのはサーバーのタイムゾーンなので、UTCなら日本時間の15時から16時です。
          </p>
          <p>そこで、Nginx、Puma、Sidekiqの3つを、自動で再起動しないように設定しました。</p>
          <CodeBlock title="/etc/needrestart/conf.d/events.conf" lang="txt" code={needrestart} />
          <p>
            パッケージは今までどおり毎日更新されます。反映するときは、第71章の手順で1台ずつ転送先から外し、NginxとPumaを再起動します。job01ではSidekiqを再起動します。
          </p>
          <p>
            再起動が必要なサービスは、<code>sudo needrestart -b</code> の出力に <code>NEEDRESTART-SVC: puma.service</code>{' '}
            のように表示されます。毎朝このコマンドを実行し、3つのどれかがあれば担当者のチャットに通知することにしました。
          </p>
          <h3>カーネルの修正は、サーバーを再起動して反映する</h3>
          <p>
            カーネルはメモリやプロセスを管理する、OSの中心のプログラムです。サーバーの起動時に読み込まれるので、修正を反映するにはサーバーを再起動します。<code>needrestart -b</code> の出力では、<code>KCUR</code>{' '}
            が動いているカーネル、<code>KEXP</code> が次に起動したときに使うカーネルです。
          </p>
          {show('サーバーを再起動した後の状態を見る', () => setUpdate({ restart: 'kept', moment: 'rebooted' }))}
          <p>
            サーバーも1台ずつ、転送先から外して再起動します。予約サービスでは毎月1回、受付の少ない日に再起動することにしました。急いで反映する必要がある脆弱性が見つかったときは、その日を待ちません。
          </p>
          <h3>対象ごとに、調べ方と反映の方法を決める</h3>
          <Rows
            label="脆弱性を調べる対象"
            columns={['対象', '調べる方法', '修正を反映する方法']}
            rows={[
              ['gem', 'CIでbundler-auditを毎日実行する', 'Gemfile.lockを更新してデプロイする'],
              ['Ruby本体', 'CIでruby_auditを毎日実行する', '各サーバーにインストールし、1台ずつ入れ替える'],
              ['Ubuntuのパッケージ', '自動更新に任せ、needrestartの出力を毎朝調べる', '使っているサービスを1台ずつ再起動する'],
              ['カーネル', '自動更新に任せ、needrestartの出力を毎朝調べる', 'サーバーを1台ずつ再起動する'],
              ['RDSのMySQL', 'AWSからの通知を読む', '指定した曜日と時間帯にAWSが更新する'],
            ]}
          />
          <p>
            自動更新の対象は、Ubuntuが配布しているパッケージです。自分でインストールしたRubyや、ほかの配布元を追加してインストールしたNginxは、設定を加えなければ更新されません。
          </p>
          <p>
            第75章のようにコンテナで動かすと、RubyやOpenSSLはイメージに含まれます。サーバーのパッケージを更新しても変わらないので、修正を含むイメージを作り直してデプロイします。
          </p>
          <p>
            RDSでは更新を行う曜日と、30分以上の時間帯をUTCで指定できます。この時間帯をメンテナンスウィンドウと呼びます。指定しなければAWSが決めるので、受付の少ない時間帯を選んでおきます。更新中は接続が切れることがあります。
          </p>
          <p>
            この時間帯に自動で反映されるのは、バグや脆弱性の修正です。MySQLの8.0から8.4のようなメジャーバージョンの更新は、標準サポートの期限が来るまで自動では行われません。自分たちで日を決めて進める方法を、この章の最後の節で調べます。
          </p>
          <h3>サポートの終わるOSを新しくする</h3>
          <p>
            自動更新で届くのは、今使っているバージョンのOSに対する修正だけです。予約サービスのUbuntu
            24.04には、2029年5月まで標準サポートがあります。引き継いだアプリのサーバーには、2027年5月までのUbuntu
            22.04や、2026年6月30日で終わったAmazon Linux 2が残っていることがあります。期限を過ぎると、OpenSSLに脆弱性が見つかっても修正は届きません。
          </p>
          <p>
            Ubuntuには、次のLTS（長期サポート版）に更新する <code>do-release-upgrade</code>{' '}
            というコマンドがあります。ただし、動いているサーバーのOSを変えるので、途中で失敗すると元に戻すのに時間がかかります。サーバーが2台以上あるなら、新しいOSのサーバーを第76章の方法で作り、1台ずつ入れ替えます。問題が起きたときは、転送先を前のサーバーに戻せます。
          </p>
          <p>入れ替える前に、OSが変わると動かなくなるものを調べます。</p>
          <Rows
            label="OSを変える前に調べること"
            columns={['調べること', '変わることの例', '対応']}
            rows={[
              [
                '定期実行',
                'Amazon Linux 2023には、cronが最初から入っていない',
                'cronをインストールするか、systemdのtimer（第59章）に書き直す',
              ],
              [
                'OSのログ',
                'Amazon Linux 2023は、rsyslogを使わずにsystemdがログを保存する',
                'journalctlで読む。ログを集めるツールの設定も変える',
              ],
              [
                'Rubyとgem',
                'C言語で書かれた部分は、前のOSのライブラリに合わせて作られている',
                '前のサーバーからコピーせず、新しいサーバーでインストールする',
              ],
              [
                '外部サービスとの接続',
                '新しいサーバーは、IPアドレスが前のサーバーと違う',
                '接続元のIPアドレスを制限しているサービスに、先に登録する',
              ],
            ]}
          />
          <p>
            最初の1台には、今と同じバージョンのアプリをデプロイします。転送先に加え、第71章と同じようにエラーとレスポンスタイムをサーバーごとに比べます。問題がなければ、残りも1台ずつ入れ替えます。
          </p>
          <p>
            定期実行を動かすサーバーは最後です。前と新しいサーバーの両方に登録すると、同じタスクが2回動きます。前のサーバーの <code>crontab</code>{' '}
            を消してから、新しいサーバーに登録してください。前のサーバーは停止して残し、月末の処理が新しいサーバーで成功した後に削除します。
          </p>
          <p>
            期限までに終わらない場合は、Ubuntu
            Proを契約すると、標準サポートが終わった後も5年間、セキュリティの修正を受け取れます。
          </p>
          <Decision
            label="出荷の伝票"
            hint="物流会社の出荷システムでは、毎朝5時から7時まで、1つのプロセスが配送の伝票を作成します。途中で止まると最初からやり直しになり、出荷が遅れます。サーバーのUbuntuは6時台に自動更新を始めます。どう設定しますか。"
            options={[
              [
                '伝票のプロセスを自動の再起動の対象から外し、作成が終わった後に再起動する',
                '修正は毎日インストールされ、伝票の作成も止まりません。再起動に失敗したまま気づかないことを防ぐため、needrestartの出力も毎日調べます。',
                true,
              ],
              [
                '自動更新を止め、半年に1回の点検の日にまとめて更新する',
                '伝票の作成は止まりませんが、公開された脆弱性が最長で半年間残ります。一度に変わるパッケージも増えるので、点検の後に問題が起きたとき、原因を調べる範囲が広がります。',
                false,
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
            警告がなくなりました。実習の差分にある <code>omission</code> は、切ったときに末尾へ付ける文字列で、<code>nil</code>{' '}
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
          <p>
            自分のアプリの古い関連付けをやめるときも、同じように使っている場所を探せます。Rails 8.1では{' '}
            <code>has_many :old_labels, deprecated: true</code>{' '}
            のように書くと、その関連付けを使った場所がログに出ます。ログに出なくなったことを確認してから、定義を削除します。
          </p>
          <h3>gemが次のRailsに対応しているかを調べる</h3>
          <p>
            Railsを更新できるかどうかは、ほかのgemにも左右されます。Rails 8.2は2026年12月27日の時点で公開されていないので、8.1に対応していない架空のgem <code>label_printer</code>{' '}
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
          <h3>gemのメソッドを書き換えたコードを探す</h3>
          <p>
            8.1に対応した <code>label_printer</code>{' '}
            1.5.0も用意し、更新しました。例外も警告も出ません。ところが、1.4.0では正しく印刷できていた時刻が「{printed('1.5.0', 'override')}」になりました。
          </p>
          <p>
            印刷用のソフトは第48章で見たCP932を使います。「〜」には同じ形の文字が2つあり、CP932にあるのは片方だけです。1.4.0のときは、アプリの次のファイルがCP932にあるほうの文字に置き換えていました。
          </p>
          <CodeBlock title="config/initializers/label_printer.rb" lang="rb" code={override} />
          <p>
            <code>line</code> は <code>label_printer</code> の中だけで使われていたメソッドです。第28章の <code>prepend</code>{' '}
            で、gemの <code>line</code>{' '}
            より先に自分たちの処理が呼ばれるようにしています。1.5.0ではgemの中のメソッドの名前が変わり、このファイルの処理は1回も呼び出されなくなりました。
          </p>
          <p>
            gemやRailsが定義したクラスの動作をアプリの側で書き換えるコードを、モンキーパッチと呼びます。更新する前に、次のコマンドで探します。
          </p>
          <Shell code={overrides.search} />
          <CodeBlock title="見つかった行" lang="txt" code={overrides.found} />
          <p>
            <code>prepend</code> か <code>class_eval</code> を使った行と、<code>class ActiveRecord::Base</code>{' '}
            のようにRailsのクラスへメソッドを書き足す行を探しています。<code>class_eval</code>{' '}
            はクラスの外からメソッドを足したり変えたりできるメソッドです。ほかのディレクトリにも書いているアプリでは、最後の <code>config lib</code> に加えます。
          </p>
          <p>見つけた行は、書いた理由をGitの履歴とPRで調べます。直し方は理由によって違います。</p>
          <Rows
            label="モンキーパッチを書いた理由と直し方"
            columns={['書いた理由', '更新するときの直し方']}
            rows={[
              ['gemの不具合を避ける', '新しいバージョンで直っていれば、更新と同じPRで削除する'],
              ['新しいRailsのメソッドを、古いRailsでも使う', '更新したRailsにあれば削除する'],
              [
                'アプリに合わせて動作を変える',
                '設定や引数など、gemが公開している方法に変える。名札の時刻は、gemに渡す前に自分のコードで文字を置き換える',
              ],
            ]}
          />
          <p>すぐに外せないモンキーパッチには、gemのバージョンが変わったら起動を止める行を足します。</p>
          <CodeBlock title="config/initializers/label_printer.rb の先頭に足す行" lang="rb" code={guard.trimEnd()} />
          <p>
            <code>Gem.loaded_specs</code> は読み込んだgemの情報を名前で取り出せるハッシュです。1.5.0に更新したPRでは、CIがアプリを起動した時点で失敗します。印刷した名札を見る前に気づけます。
          </p>
          <h3>gemの不具合を開発者に報告する</h3>
          <p>
            gemの不具合が理由なら、gemの側で直してもらえればモンキーパッチを削除できます。最初にgemのリポジトリのIssueを検索し、同じ報告や、修正済みのバージョンがないかを調べます。なければ、アプリのコードを使わずに不具合を再現するプログラムを作ります。
          </p>
          <CodeBlock title="Issueに貼り付けるプログラム" lang="rb" code={reproduce.trimEnd()} />
          <p>
            <code>bundler/inline</code> を使うと、必要なgemとバージョンを1つのファイルの中に書けます。報告を受けた人は、<code>Gemfile</code>{' '}
            を用意しなくても、このファイルを実行するだけで同じ結果を確認できます。Issueには期待する結果と実際の結果、使ったRubyのバージョン、どのような場面で困るかも書きます。予約した人の名前のような業務のデータが入っていないかを、送る前に確認してください。
          </p>
          <p>
            直し方まで分かっていれば、修正をプルリクエストで送ります。直す前は失敗し、直した後は成功するテストを一緒に入れます。脆弱性を見つけたときは、Issueに書きません。誰でも読めるので、修正の前に攻撃に使われるおそれがあるためです。リポジトリの{' '}
            <code>SECURITY.md</code> などで、公開されない報告先を調べます。
          </p>
          <p>
            修正したバージョンの公開を待てないときは、修正したコミットを <code>Gemfile</code> で指定できます。
          </p>
          <CodeBlock
            title="Gemfile"
            lang="rb"
            code={'gem "label_printer", github: "example/label_printer",\n    ref: "9c1f0d7a4be2358f6c0d1e7b2a94f35c8d61e07b"'}
          />
          <p>
            <code>github:</code> にはGitHubのリポジトリを、<code>ref:</code> にはコミットを書きます。コミットの代わりに{' '}
            <code>branch:</code>{' '}
            でブランチを指定すると、このgemを更新したときに、確認していない変更まで入ります。元のリポジトリの都合でコミットが消えることもあるので、修正を自分たちのリポジトリにもコピーしておきます。修正したバージョンが公開されたら、元の書き方に戻します。
          </p>
          <Decision
            label="240件の警告"
            hint="図書館の予約システムのログに、非推奨の警告が240件ありました。調べると、警告の種類は6つで、そのうち1つが同じメソッドから180件出ています。どこから直しますか。"
            options={[
              [
                '180件出ているメソッドを直し、その種類の警告を例外にする',
                '1か所の変更で警告が60件に減ります。残りの5種類も同じ順番で進めれば、直した書き方が後から追加されたときに、テストが失敗して気づけます。',
                true,
              ],
              [
                'ログの先頭から順番に1件ずつ直す',
                '同じ種類の直し方を何度も調べ直すことになります。直している間に、ほかの担当者が同じ書き方を追加しても、テストは成功したままです。',
                false,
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
          {show('開発環境のRuby 3.4.13で実行する', () => setBadges(['3.4.13', 'before']))}
          <p>
            <code>require "csv"</code>{' '}
            の行でLoadErrorになりました。csvはRuby 3.3までデフォルトgemで、Rubyをインストールすれば <code>Gemfile</code>{' '}
            に書かなくても読み込めました。3.4からはbundled gemに変わり、Bundlerを使うプログラムでは <code>Gemfile</code> に書く必要があります。
          </p>
          <p>
            同じように変わったgemはほかにもあります。3.4ではbase64、bigdecimal、drb、mutex_m、observer、4.0ではlogger、ostruct、benchmark、pstore、4.1ではtsortなどです。Railsが使っているものはRailsと一緒にインストールされますが、自分のコードだけが使うものは{' '}
            <code>Gemfile</code> に書きます。
          </p>
          <p>3.3.0で実行したときの出力には、この変更を知らせる警告がありました。会場では名札が印刷できていたので、誰も読んでいませんでした。</p>
          {show('Gemfileにcsvを追加して実行する', () => setBadges(['3.4.13', 'after']))}
          <p>
            名札のデータを出力できました。「Rubyのバージョン」を3.3.0に戻しても動きます。両方のバージョンで動く変更なので、Rubyを更新する前に会場のPCへ反映できます。
          </p>
          <h3>警告も例外も出ない違い</h3>
          <p>
            出力の最後の行を、2つのRubyで見比べてください。同じハッシュを <code>inspect</code> で文字列に変えた結果が、3.3.0では{' '}
            <code>{'{:name=>"伊藤", …}'}</code>、3.4.13では <code>{'{name: "伊藤", …}'}</code>{' '}
            です。ログをこの形で検索するコマンドや、文字列を比べるテストがあれば書き直します。
          </p>
          <p>こうした違いは実行しても通知されません。Rubyのリリースノートの「Compatibility issues」を読み、該当するコードを検索します。</p>
          <h3>使っているバージョンを一覧にする</h3>
          <p>アップグレードの対象に漏れがないように、Rubyを使っている環境をすべて調べました。</p>
          <Rows
            label="Rubyを使っている環境"
            columns={['環境', '調べ方', 'Ruby']}
            rows={[
              ['開発環境', '各自が ruby -v を実行する', '3.4.13'],
              ['CI', 'テストのログの最初に出力されるバージョン', '3.4.13'],
              ['app01〜app03とjob01', '起動中のPumaとSidekiqが使っているRuby', '3.4.13'],
              ['会場のPC', 'badges.rb と同じシェルで ruby -v を実行する', '3.3.0'],
            ]}
          />
          <p>
            Rubyのバージョンは <code>.ruby-version</code> というファイルに書き、<code>Gemfile</code> からはこのファイルを参照します。
          </p>
          <CodeBlock title="Gemfile" lang="rb" code={'ruby file: ".ruby-version"'} />
          <p>
            Rubyのバージョンを切り替えるrbenvなどのツールも <code>.ruby-version</code>{' '}
            を読み取るので、バージョンを書く場所が1つになります。第21章の <code>bundle check</code>{' '}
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
            を7.0にして、7.1で変わったデフォルト値のうち3つを試しました。実際の予約サービスでは第56章の <code>outbound_messages</code>{' '}
            でメールを送りますが、ここでは違いを調べるために、<code>after_commit</code> から送る次のモデルを用意しました。
          </p>
          <CodeBlock title="app/models/reservation.rb（一部）" lang="rb" code={extractRegion(app, 'reservation')} />
          <p>実習の表で、7.0の結果を先に読んでください。</p>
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
          <p>1で調べることは、設定ごとに違います。実習で試した3つでは次のとおりです。</p>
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
                '影響を受けるコードがない設定から1つずつ有効にし、月末の3日間は変更しない',
                '問題が起きたときに調べる設定は、直前に有効にした1つだけです。作業が翌月に残るので、残りの設定と担当者を一覧にしておきます。',
                true,
              ],
              [
                '12個をまとめて有効にし、月末までに終わらせる',
                '月末に金額や通知の誤りが見つかると、12個のうちどれが原因かを、申請が集中する中で調べることになります。',
                false,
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
            実習は、それぞれの設定で発行したログインのCookieを、ほかの設定で読み取った結果です。<code>app01</code>{' '}
            だけを切り替えた状態では、切り替える前にログインした伊藤さんのCookieを <code>app01</code> が読めず、<code>app01</code>{' '}
            でログインした青木さんのCookieを <code>app02</code> と <code>app03</code> が読めません。リクエストは3台に振り分けられるので、2人とも、届いたサーバーによってはログインの画面が表示されます。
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
            前の鍵で読む設定は、前の鍵で保存するサーバーがなくなってから2時間たてば削除できます。第13章で、ログインの有効期限を2時間にしたからです。
          </p>
          <p>
            <code>cookies.signed</code> で保存した値も、鍵が変わって読めなくなります。第13章で触れたDeviseの <code>remember_user_token</code>{' '}
            もその1つです。使っているアプリでは、<code>signed_cookie_salt</code> から計算した鍵を <code>rotate :signed</code>{' '}
            にも加え、Cookieの期限の14日間が過ぎるまで残します。
          </p>
          <h3>1回のデプロイで変えるものを1つにする</h3>
          <p>チームはアップグレードを次の5つに分けました。</p>
          <Rows
            label="アップグレードの順番とロールバック"
            columns={['順番', '変更すること', 'ロールバックの方法', '元に戻らないもの']}
            rows={[
              ['1', 'Rails 8.1系の最新版に更新する', '前のリリースに戻す', 'なし'],
              ['2', '非推奨の警告を直し、ほかのgemを更新する', '前のリリースに戻す', 'gemが保存したデータ'],
              ['3', 'Rubyを3.4系から4.1系に更新する', '前のリリースに戻し、前のRubyで起動し直す', 'なし。前のRubyとgemは削除しないでおく'],
              ['4', 'Railsを8.2に更新する。load_defaultsは8.1のままにする', '前のリリースに戻す', '追加したテーブルやカラム'],
              ['5', '新しいデフォルト値を1つずつ有効にする', '設定を戻してデプロイする', '新しい形式で保存したCookie、キャッシュ、ジョブ'],
            ]}
          />
          <p>
            Ruby 3.4の次に公開されたのは4.0で、その次が4.1です。使っているgemがどれも4.1に対応していたので、4.1を選びました。
          </p>
          <p>
            1を先に行うのは、脆弱性の修正を早く反映でき、変わるコードも少ないからです。Railsのガイドも、今使っている系の最新のバージョンに更新してから次へ進むことと、RubyとRailsを別々に、Rubyから更新することを勧めています。
          </p>
          <p>
            Railsの系ごとに、必要なRubyのバージョンも決まっています。8.0系と8.1系は3.2.0以上、7.2系は3.1.0以上、7.0系と7.1系は2.7.0以上です。どのバージョンまで動くかは決まっていないので、前の系のRailsを新しいRubyで動かすときは、CIで両方のRubyのテストを実行して確かめます。
          </p>
          <p>
            7.2から8.1のように2つ先のバージョンへ上げるときも、間の8.0を挟んで1つずつ更新します。Railsは、次のバージョンで動かなくなる書き方を非推奨の警告で知らせます。8.0を飛ばすと、8.1で動かなくなる書き方の警告を見ないまま更新することになります。
          </p>
          <p>
            変えるものが1つなら、エラー率が上がったときに調べる範囲が狭く、ロールバックの方法もはっきりしています。Rubyを更新するデプロイでは、第71章のように1台ずつ転送先から外し、Pumaを停止してから起動し直します。
          </p>
          <h3>更新が終わるまで両方のバージョンでテストする</h3>
          <p>
            Railsを8.2に更新できるまでには数週間かかり、その間もほかの担当者は機能を追加します。そこで、8.2で使うgemを <code>Gemfile.next</code>{' '}
            というもう1つのファイルに書きます。環境変数 <code>BUNDLE_GEMFILE</code>{' '}
            でこのファイルを指定すると、同じコードを8.2でテストできます。
          </p>
          <Shell
            title="次のバージョンのgemでテストを実行する"
            code={'BUNDLE_GEMFILE=Gemfile.next bundle install\nBUNDLE_GEMFILE=Gemfile.next bundle exec rspec'}
          />
          <p>
            CIでは今の <code>Gemfile</code> と <code>Gemfile.next</code>{' '}
            の両方でテストを実行します。8.2で動かないコードが追加されても、マージする前に分かります。
          </p>
          <Decision
            label="商品のキャッシュ"
            hint="通販サイトの4台のサーバーは、商品の情報を共有のRedisにキャッシュしています。保存する形式をJSONに変えます。前のコードは、JSONの値を読むとエラーになります。どうデプロイしますか。"
            options={[
              [
                '両方の形式を読めるコードを先に4台へデプロイし、次のデプロイで保存する形式を変える',
                'どの時点でも、4台のすべてがキャッシュを読めます。2回目のデプロイだけを1回目の状態に戻せることも、先に確認しておきます。',
                true,
              ],
              [
                '保存と読み取りを同時に変え、4台を1台ずつ更新する',
                '1台目が保存したJSONを、まだ更新していない3台が読んでエラーになります。ロールバックしても、有効期限が切れるまでJSONの値が残り、エラーが続きます。',
                false,
              ],
            ]}
          />
        </>
        <DatabaseUpgrade open={(label, view) => show(label, () => lookDatabase(view))} />
      </Reading>
    </>
  )
}
