import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import { Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion, Shell } from '../../components/code'
import { Panel, usePanel } from '../../components/Lab'
import { Decision, Rows } from '../../components/Workshop'
import { pipelineData, stageRows, type Range, type Way } from '../../labs/delivery/pipeline'
import { CiLab, KeyLab, MetricsLab, OrderLab, RunbookLab, type CiView, type KeyView, type OrderView } from './PipelineLab'
import ci from '../../../examples/pipeline/workflows/ci.yml?raw'
import trust from '../../../examples/pipeline/workflows/trust.json?raw'
import deploy from '../../../examples/pipeline/capistrano/config/deploy.rb?raw'
import peek from '../../../examples/pipeline/peek.rb?raw'

const condition = JSON.stringify(JSON.parse(trust).Statement[0].Condition, null, 2).replace(/(:sub"): /, '$1:\n      ')
const aws = extractRegion(ci, 'aws').replace(/@([0-9a-f]{12})[0-9a-f]{28}/, '@$1…')

export function Pipeline({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [range, setRange] = useState<Range>('none')
  const [run, setRun] = useState<CiView>({ layout: 'one', cached: true, change: 'good' })
  const [order, setOrder] = useState<OrderView>({ topic: 'version', version: 'main', order: 'none' })
  const [key, setKey] = useState<KeyView>({ event: 'fork', key: 'repo' })
  const [way, setWay] = useState<Way>('plain')
  return (
    <>
      <Panel ref={panel}>
        {tab === 0 ? (
          <RunbookLab range={range} select={setRange} />
        ) : tab === 1 ? (
          <CiLab view={run} select={setRun} />
        ) : tab === 2 ? (
          <OrderLab view={order} select={setOrder} />
        ) : tab === 3 ? (
          <KeyLab view={key} select={setKey} />
        ) : (
          <MetricsLab way={way} select={setWay} />
        )}
      </Panel>
      <Reading id="73" tab={tab}>
        <>
          <h2>23行の手順書で、13か所が抜けていた</h2>
          <p>
            第72章の失敗の後、手順書に4項目を足しました。1回のデプロイですることは23行になり、1行終わるたびに時刻を記録します。この手順書で行った5回のデプロイの記録を並べると、時刻のない行が13か所ありました。
          </p>
          <p>
            実習の「抜け」の後に、何回目のデプロイかと担当者の記号（A、B、C）を表示しています。担当者Aは4行目のbundler-auditが2回とも、担当者Bは5行目のRSpecが2回とも抜けています。bundler-auditは、脆弱性が報告されたgemを使っていないかを調べるツールです。抜ける行は人によって違うので、全員に注意を呼びかけても、次にどこが抜けるかは分かりません。
          </p>
          {show('検査を自動で実行する', () => setRange('check'))}
          <p>
            2行目から5行目の検査は、誰が実行しても同じコマンドです。失敗したら先へ進まないことも決まっています。このような行はプログラムで実行でき、残る抜けは8か所に減りました。
          </p>
          <h3>人が確認する3行を残す</h3>
          <p>ステージングと本番への反映も、毎回同じコマンドと同じ条件で進めます。</p>
          {show('本番への反映まで自動で実行する', () => setRange('production'))}
          <p>
            残ったのは1行目、9行目、10行目です。変更はレビュー済みか、メールの内容に誤りはないか、今反映してよい時刻かという確認で、コマンドの成功と失敗では判断できません。この3行は本番に反映する前にまとめて確認し、確認した人が承認するようにします。18行目では、メールの締め切りが正しい日時かどうかだけを調べるので、プログラムで確認できます。
          </p>
          <h3>自動にする行を選ぶ</h3>
          <p>
            時間のかかる行から自動にしたくなりますが、先に選ぶのは、毎回同じ操作で、抜けたときの影響が大きい行です。
          </p>
          <Rows
            label="自動にする行の選び方"
            columns={['手順書の行', '毎回同じ操作か', '抜けると起きること', '決めたこと']}
            rows={[
              ['4　bundler-auditを実行する', '同じ', '脆弱性が見つかったgemが本番で動く', '最初に自動にする'],
              ['11　長いトランザクションがないことを確認する', '同じ', 'マイグレーションがタイムアウトする', 'デプロイのタスクの最初に加える'],
              ['9　ステージングのメールを読む', '読む内容が毎回違う', '誤った案内が参加者に届く', '人が読み、本番に反映する前に終える'],
            ]}
          />
          <p>
            間違った手順を自動にすると、間違いも毎回そのまま実行されます。先に手順書のとおりに1回実行し、「/ready が3回続けて200を返す」のように、その行が終わったと判断する条件を書き足します。
          </p>
          <p>
            自動にした後も、手順書は残します。GitHubで障害が起きていると、自動のデプロイを始められないからです。手順書だけを使うデプロイを、ステージング環境でときどき試しておきます。
          </p>
          <Decision
            label="先に自動にする作業"
            hint="倉庫の在庫システムでは、毎朝5分かけて在庫データを取り込み、月に1回、3時間かけて棚卸しの差を調整しています。どちらも担当者がコマンドを実行します。今月中に自動にできるのは1つだけです。どちらから始めますか。"
            options={[
              [
                '月に1回、3時間かかる棚卸しの調整',
                '減る時間は長くなります。ただし、差の原因を調べて数を決めるのは人の判断です。どこまでが同じ操作なのかを書き出すところから始めるので、自動になるまで時間がかかります。',
                false,
              ],
              [
                '毎朝5分かかる在庫データの取り込み',
                '毎回同じコマンドで、抜けた日は古い在庫のまま出荷が進みます。1回は5分でも、抜けなくなる効果が毎日あります。取り込みに失敗したときの通知も一緒に作ります。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>PRを作るたびに、同じ検査を実行する</h2>
          <p>
            第18章のCIを、GitHub Actionsで始めます。PRを作ったときなどに、GitHubが用意したマシンで決まった処理を実行する機能です。リポジトリの{' '}
            <code>.github/workflows/</code>{' '}
            にYAMLのファイルを置くと、GitHubが書かれたとおりに処理を実行します。このファイルをワークフローと呼びます。
          </p>
          <CodeBlock
            title=".github/workflows/ci.yml（一部）"
            lang="yml"
            code={extractRegion(ci, 'lint') + '\n\n' + extractRegion(ci, 'jobs')}
          />
          <p>
            <code>name</code> はGitHubの画面に表示する名前、<code>on</code> は実行するタイミングです。PRを作ったときと更新したとき、それから <code>main</code>{' '}
            にマージしたときに実行します。<code>jobs</code> の下の <code>lint</code>{' '}
            がジョブの名前です。GitHubはジョブごとに新しい仮想マシンを1台用意し、<code>steps</code>{' '}
            に書いた処理を上から順に実行します。<code>steps</code> の中では、<code>-</code> から次の <code>-</code> の前までが1つの処理です。
          </p>
          <p>
            ジョブを実行するマシンをランナーと呼びます。<code>runs-on</code> にはランナーの種類を書きます。<code>ubuntu-latest</code>{' '}
            はGitHubが用意するUbuntuのマシンです。ファイルはジョブごとに別なので、前のジョブで作ったものは残っていません。
          </p>
          <p>
            <code>uses</code> はGitHubで公開されている処理を呼び出します。呼び出される処理をアクションと呼びます。<code>actions/checkout</code>{' '}
            はリポジトリのコードを取得し、<code>ruby/setup-ruby</code> は <code>.ruby-version</code>{' '}
            に書いたRubyを用意します。アクションに渡す設定は <code>with</code> に書きます。<code>bundler-cache: true</code> を付けると{' '}
            <code>bundle install</code>{' '}
            も実行し、インストールしたgemを次の実行のために保存します。
          </p>
          <p>
            <code>run</code> にはコマンドを書きます。終了ステータスが0以外なら、ジョブはそこで止まり、失敗になります。
            <code>permissions</code> と <code>@</code> の後の長い値は「権限と秘密情報」の節で説明します。
          </p>
          <h3>1つ失敗しても、ほかの結果を確認できるようにする</h3>
          <p>4つの検査を1つのジョブに並べると、最初に失敗したところで終わります。実習の所要時間は教材で決めた仮定です。</p>
          {show('1つのジョブで、引用符の書き方が失敗した場合', () => setRun({ layout: 'one', cached: true, change: 'style' }))}
          <p>
            RuboCopが引用符を1か所指摘し、残りの3つは実行されませんでした。引用符を直してpushした後にRSpecが失敗すれば、もう一度直して待つことになります。
          </p>
          {show('ジョブを3つに分ける', () => setRun({ layout: 'three', cached: true, change: 'style' }))}
          <p>
            <code>lint</code> でRuboCop、<code>scan</code> でBrakemanとbundler-audit、<code>test</code>{' '}
            でRSpecを実行します。ジョブを分けると、別々のランナーで同時に実行されます。RuboCopが失敗しても、BrakemanとRSpecの結果まで1回で分かります。
          </p>
          <p>
            ただし、Rubyとgemの準備はジョブごとに必要です。課金される時間はジョブごとに1分単位へ切り上げてから合計します。非公開のリポジトリでは、プランに含まれる時間を超えた分が課金されます。
          </p>
          {show('テストを2つに分割する', () => setRun({ layout: 'four', cached: true, change: 'good' }))}
          <p>
            一番長いRSpecを2つのジョブに分けると、終わるまでの時間は2分30秒短くなり、課金される時間は2分増えました。一方、「前回のgemを使う」のチェックを外すと、どのジョブも2分長くなります。ふだんはgemを保存する設定と3つのジョブで始め、それでも待つ時間が長ければテストを分割します。
          </p>
          <h3>テストのジョブにMySQLを用意する</h3>
          <p>
            <code>test</code> のジョブでは、RSpecが使うMySQLも起動します。
          </p>
          <CodeBlock title=".github/workflows/ci.yml（testのジョブ）" lang="yml" code={extractRegion(ci, 'test')} />
          <p>
            <code>services</code> に書いたMySQLは、このジョブの間だけ動きます。<code>image</code> の <code>mysql:8.4</code>{' '}
            はMySQL 8.4を表し、第75章で説明するコンテナとして起動します。<code>ports</code> を書くと、ランナーの <code>127.0.0.1:3306</code>{' '}
            からMySQLに接続できます。パスワードを空にしているのは、ジョブが終わると削除されるDBだからです。
          </p>
          <p>
            <code>options</code> は、MySQLが接続を受け付けるまで <code>steps</code> を始めないための設定です。<code>--health-cmd</code>{' '}
            のコマンドを10秒ごとに実行し、成功するまで待ちます。3回続けて失敗すると、ジョブも失敗します。<code>{'>-'}</code>{' '}
            は、続く行を1行につなげるYAMLの書き方です。
          </p>
          <p>
            <code>DATABASE_URL</code> は接続先を渡す環境変数です。左から順に、接続に使うgem、ユーザー、ホスト、ポート、データベースの名前を書きます。
            <code>bin/rails db:test:prepare</code> は{' '}
            <code>db/schema.rb</code> のとおりにテスト用のテーブルを作ります。
          </p>
          <p>
            第52章のシステムスペックが失敗したときの画像は、ジョブが終わるとランナーと一緒に削除されます。最後に{' '}
            <code>actions/upload-artifact</code> のステップを加え、<code>if: failure()</code> を付けて <code>tmp/capybara</code>{' '}
            を指定すると、テストが失敗したときだけ画像がGitHubに保存されます。デフォルトの保存期間は90日で、実行結果のページからダウンロードできます。
          </p>
          <p>
            pushする前に、同じ検査をローカルで実行することもできます。Rails 8.1で作ったアプリには <code>bin/ci</code>{' '}
            というコマンドがあり、<code>config/ci.rb</code>{' '}
            に書いた検査を順に実行します。CIと同じコマンドを書いておくと、引用符の書き方のような指摘は、CIの結果を待たずに直せます。
          </p>
          <h3>失敗したPRをマージできないようにする</h3>
          <p>
            検査が失敗しても、そのままではPRをマージできます。GitHubのリポジトリの設定で <code>lint</code>、<code>scan</code>、
            <code>test</code> を必須のステータスチェックに指定すると、3つが成功するまでマージできません。
          </p>
          <p>
            PRの検査では、GitHubがPRのブランチを <code>main</code>{' '}
            とマージしたコードを使います。それでも、検査の後に別のPRがマージされると、2つを合わせたコードはまだ検査されていません。そのため、
            <code>main</code> にマージした後にも実行します。
          </p>
          <p>
            同じ設定の画面で、マージに必要な承認の数も決められます。マイグレーションのように、詳しい人が必ず確認する変更は{' '}
            <code>CODEOWNERS</code> に書きます。
          </p>
          <CodeBlock title=".github/CODEOWNERS" lang="txt" code={'/db/migrate/  @example/database\n/.github/     @example/deploy'} />
          <p>
            <code>db/migrate</code> のファイルを変更するPRを作ると、GitHubが <code>database</code>{' '}
            チームにレビューを依頼します。設定でこのチームの承認を必須にすると、チームの誰か1人が承認するまでマージできません。
            <code>.github</code> も書いておくのは、CIの設定や <code>CODEOWNERS</code>{' '}
            を、担当者が知らないうちに変更できないようにするためです。
          </p>
          <h3>締め切りの誤りはCIで止まる</h3>
          <p>第72章で誤ったメールを送ったv8に、この検査を実行します。</p>
          {show('第72章のv8を検査する', () => setRun({ layout: 'three', cached: true, change: 'deadline' }))}
          <p>
            前日の18時という仕様をテストに書いてあれば、マージする前に止まりました。一方、第72章のほかの2つの失敗はこの検査では見つかりません。集計が{' '}
            <code>events</code> テーブルを使い続けていたことも、<code>app02</code> に <code>map.yml</code>{' '}
            がなかったことも、本番環境の状態だからです。この2つはデプロイの最初にCapistranoのタスクで確認します。
          </p>
          <Decision
            label="CIの結果が出るまで25分かかる"
            hint="図書館の予約サイトでは、CIの結果が出るまで25分かかります。結果を待たずに承認するレビュアーが増えました。最初に何をしますか。"
            options={[
              [
                'ステップごとの所要時間を調べる',
                'GitHub Actionsの実行結果の画面には、ステップごとの時間が表示されます。準備が長ければgemの保存を、一部のテストだけが遅ければそのテストを、先に直せます。',
                true,
              ],
              [
                'RSpecを10個のジョブに分ける',
                'RSpecの時間は短くなりますが、準備の時間はどのジョブにもかかります。25分のうち準備が10分なら、何個に分けても10分より短くなりません。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>#214を承認したのに、#215が本番に入った</h2>
          <p>
            #214と#215は続けてマージしたPRの番号です。担当者はステージングで#214のメールを読んでから、本番への反映を承認しました。ところが、本番で動いていたのは#215でした。反映するジョブの設定から原因を調べます。
          </p>
          <p>
            検査に成功した変更はステージング、本番の順に反映します。デプロイの方法は変えません。第69章と第71章で作ったCapistranoのタスクを、GitHub Actionsのジョブから実行します。
          </p>
          <CodeBlock title=".github/workflows/ci.yml（stagingのジョブ）" lang="yml" code={extractRegion(ci, 'staging')} />
          <p>
            <code>needs</code> に書いた3つのジョブがすべて成功すると、<code>staging</code> を始めます。<code>if</code> は{' '}
            <code>main</code> にマージしたときだけ実行する条件です。<code>environment</code>{' '}
            にはGitHubに登録したデプロイ先の名前を書きます。<code>concurrency</code> と <code>BRANCH</code> は後で説明します。
          </p>
          <CodeBlock title=".github/workflows/ci.yml（productionのジョブの設定）" lang="yml" code={extractRegion(ci, 'production')} />
          <p>
            GitHubの設定で <code>production</code>{' '}
            に必須レビュアーを登録すると、その人が承認するまでジョブは始まりません。前の節で残した3行は、承認する人がここで確認します。
            <code>timeout-minutes</code> は終わらないジョブを止めるまでの時間です。指定しなければ6時間まで動き続けます。
          </p>
          <h3>確認したコミットを指定する</h3>
          <p>
            Capistranoがデプロイするブランチは <code>config/deploy.rb</code> で決めます。環境変数 <code>BRANCH</code>{' '}
            がなければ、<code>main</code> を使います。本番のジョブにはまだ <code>BRANCH</code> を書いていませんでした。
          </p>
          <CodeBlock title="config/deploy.rb（一部）" lang="rb" code={extractRegion(deploy, 'branch')} />
          {show('mainを指定した場合', () => setOrder({ topic: 'version', version: 'main', order: 'none' }))}
          <p>
            担当者が#214のメールを読んでいる間に、#215がマージされました。Capistranoはデプロイを始めた時点の <code>main</code>{' '}
            の先頭を使います。そのため、CIも終わっていない#215が本番に入りました。Capistranoをローカルで実行して試した結果も同じです。
          </p>
          {show('確認したコミットを指定する', () => setOrder({ topic: 'version', version: 'commit', order: 'none' }))}
          <p>
            本番のジョブにもステージングと同じ <code>{'BRANCH: ${{ github.sha }}'}</code> を書きました。<code>{'${{ }}'}</code>{' '}
            はGitHub Actionsが値を埋め込む書き方で、<code>github.sha</code>{' '}
            はワークフローを始めたコミットのハッシュを表します。ステージングと本番に同じ値を渡すので、承認を待つ間に <code>main</code>{' '}
            が進んでも、確認したコミットがデプロイされます。
          </p>
          <p>
            承認する前に、ステージングの <code>X-Events-Release</code>{' '}
            ヘッダーで、動いているバージョンも確認します。別のPRが先にステージングへ反映され、違うバージョンのメールを読んでいることがあるからです。
          </p>
          <p>
            必須レビュアーは公開リポジトリならどのプランでも設定できます。非公開のリポジトリで設定できるのはGitHub Enterpriseだけです。使えない場合は本番のデプロイを別のワークフローに分けます。
            <code>on</code> に <code>workflow_dispatch</code>{' '}
            と書くとGitHubの画面から手動で始められるので、確認したコミットのハッシュを入力して実行します。前のバージョンに戻すときも、前にデプロイしたコミットのハッシュを入力すれば、同じ手順で戻せます。
          </p>
          <h3>2つのデプロイを同時に実行しない</h3>
          <p>コミットを指定しても、続けて承認された2つのデプロイが重なると、別の問題が起きます。</p>
          {show('2つのデプロイが重なった場合', () => setOrder({ ...order, topic: 'overlap', order: 'none' }))}
          <p>
            #214のデプロイが長引いている間に、#215も承認されました。先に終わったのは#215です。その後で#214が <code>current</code>{' '}
            を切り替えたので、本番には古い#214が残りました。GitHubの画面ではどちらのデプロイも成功と表示されます。
          </p>
          {show('前のデプロイを待つ', () => setOrder({ ...order, topic: 'overlap', order: 'wait' }))}
          <p>
            <code>concurrency: deploy-production</code>{' '}
            は同じ名前を付けたジョブを同時に1つだけ実行する設定です。後から承認されたデプロイは、前のデプロイが終わるまで待ちます。待てるのは1つだけで、3つ目が来ると、待っていた2つ目はキャンセルされます。3つ目のコミットには2つ目の変更も入っているので、本番に反映されない変更はありません。
          </p>
          {show('前のデプロイを中止する', () => setOrder({ ...order, topic: 'overlap', order: 'cancel' }))}
          <p>
            <code>cancel-in-progress: true</code>{' '}
            を付けると、実行中のジョブを中止してから次を始めます。デプロイを途中で止めると、サーバーが転送先から外れたままになります。マイグレーションの一部だけが終わっていることもあります。デプロイは待たせ、中止するのはPRの検査だけにします。
          </p>
          <CodeBlock title=".github/workflows/ci.yml（PRの検査だけを中止する設定）" lang="yml" code={extractRegion(ci, 'cancel')} />
          <p>
            <code>github.head_ref</code> はPRのブランチ名です。同じPRに続けてpushすると、前のコミットの検査を中止します。
            <code>main</code> にマージしたときは空になり、<code>||</code> の右にある <code>github.run_id</code>{' '}
            を使います。実行ごとに違う番号なので、デプロイを中止することはありません。
          </p>
          <p>
            <code>concurrency</code> が待たせるのは、GitHub Actionsのジョブだけです。担当者がローカルで{' '}
            <code>cap production deploy</code>{' '}
            を実行すると、また重なります。ふだんはローカルから実行しないと決め、GitHubが使えないときに誰が実行するかを手順書に書いておきます。
          </p>
          <Decision
            label="承認に半日かかる"
            hint="病院の受付システムでは、本番に反映する前に2人の承認が必要です。承認する人は変更の一覧を見てボタンを押すだけですが、毎回半日待ちます。待つ時間がもったいないので、変更を1週間分まとめて反映するようになりました。どう見直しますか。"
            options={[
              [
                '承認する人を3人に増やす',
                '確認する内容が同じなら、3人目も一覧を見てボタンを押すだけです。待つ時間がさらに延び、1回に反映する変更も増えます。',
                false,
              ],
              [
                '承認で確認する項目を書き出す',
                'テストで分かる項目は自動の検査に移せます。人が確認する項目だけが残れば、1人の承認で足りるかどうかも判断できます。1回に反映する変更も減らせます。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>検査を実行すると、PRのコードも動く</h2>
          <p>
            RuboCopはコードを読むだけのツールに見えますが、設定ファイルに書いたRubyのファイルを読み込んで実行します。それを試すため、
            <code>.rubocop.yml</code> に1行足し、環境変数を調べるファイルも加えました。
          </p>
          <CodeBlock title=".rubocop.yml（追加した行）" lang="yml" code="require: ./lib.rb" />
          <CodeBlock title="lib.rb" lang="rb" code={peek.trim()} />
          <p>
            AWSのアクセスキーに見立てた環境変数を渡して <code>bundle exec rubocop</code>{' '}
            を実行すると、検査の結果より先に次の1行が表示されました。
          </p>
          <Shell lang="txt" title="RuboCopの出力の1行目" code={pipelineData.peek.output.split('\n')[0]} />
          <p>
            表示する代わりに、外部のサーバーへ送ることもできます。RSpecや <code>bundle install</code>{' '}
            もPRに書かれたRubyを実行します。PRを検査するジョブに渡した値は、PRを書いた人に読まれると考えます。
          </p>
          <h3>本番の認証情報をPRのジョブに渡さない</h3>
          <p>
            パスワードやアクセスキーは、GitHubのシークレットに登録します。登録した値は暗号化して保存され、ワークフローから名前で参照できます。フォークは、ほかの人が自分のアカウントにコピーしたリポジトリです。
          </p>
          {show('フォークからのPRで試す', () => setKey({ event: 'fork', key: 'repo' }))}
          <p>
            フォークからのPRのジョブに、GitHubはシークレットを渡しません。リポジトリを操作するための <code>GITHUB_TOKEN</code>{' '}
            も、読み取りだけに制限されます。
          </p>
          {show('同じリポジトリのPRで試す', () => setKey({ event: 'branch', key: 'repo' }))}
          <p>
            同じリポジトリのブランチから作ったPRには、シークレットが渡ります。ワークフローのファイルもPRで変更できるので、リポジトリに書き込める人は全員、リポジトリのシークレットを読めます。
          </p>
          {show('環境のシークレットに移す', () => setKey({ event: 'branch', key: 'env' }))}
          <p>
            <code>production</code> の環境に登録したシークレットは、<code>environment: production</code>{' '}
            と書いたジョブだけが、承認の後に受け取ります。環境を使えるブランチも <code>main</code> だけに設定します。
          </p>
          <h3>アクセスキーを保存しない</h3>
          <p>
            アクセスキーは漏れたと気づいて無効にするまで使えます。GitHubに登録しない方法もあります。GitHubはジョブに対して、どのリポジトリのどの環境で動いているかを書いた署名付きのトークンを発行できます。AWSは署名と内容を確認し、第61章で使ったIAMロールの認証情報を期限付きで返します。この仕組みをOIDC（OpenID
            Connect）と呼びます。
          </p>
          <CodeBlock title=".github/workflows/ci.yml（productionのジョブに追加。SHAは途中まで表示）" lang="yml" code={aws} />
          <p>
            <code>id-token: write</code> はトークンの発行を許可する設定です。<code>role-to-assume</code> には使うIAMロールを、
            <code>aws-region</code>{' '}
            にはリージョンを書きます。リージョンはAWSの設備がある地域で、<code>ap-northeast-1</code>{' '}
            は東京です。どのジョブにこのロールを使わせるかは、AWSのIAMロールに条件として書きます。
          </p>
          <CodeBlock title="IAMロールの信頼ポリシー（条件の部分）" lang="json" code={condition} />
          <p>
            <code>StringEquals</code> は、2つの値がどちらも完全に一致することを条件にします。<code>aud</code>{' '}
            はトークンを渡す相手で、期限付きの認証情報を発行するAWSのサービス（STS）です。<code>sub</code>{' '}
            はトークンを受け取ったジョブを表します。<code>repo:example/events:*</code>{' '}
            のように広く許可すると、PRのジョブもロールを使えます。2026年7月15日より後に作ったリポジトリでは、<code>repo:example@123/events@456:…</code>{' '}
            のように、組織とリポジトリのIDも値に入ります。
          </p>
          {show('OIDCに変えて、同じリポジトリのPRから試す', () => setKey({ event: 'branch', key: 'oidc' }))}
          <p>
            PRのジョブが受け取ったトークンの <code>sub</code> は <code>repo:example/events:pull_request</code>{' '}
            です。条件の値と一致しないので、AWSは認証情報を返しませんでした。
          </p>
          <p>
            本番のジョブが受け取った認証情報は、サーバーに接続するときにも使います。app01〜app03とjob01は第61章で説明したプライベートサブネットにあり、インターネットにあるランナーからは直接接続できません。AWSのSession
            Managerを経由すると、受信するポートを開けずにSSHで接続できます。ランナーの <code>~/.ssh/config</code>{' '}
            には、第69章の <code>ProxyJump</code> の代わりに、Session Managerの接続を始めるコマンドを{' '}
            <code>ProxyCommand</code>{' '}
            で指定します。サブネットの中に自分たちのランナーを置く方法もありますが、そのサーバーの更新と監視が必要になり、前のジョブが残したファイルにも注意が要ります。
          </p>
          <p>
            SSHの鍵は、担当者の鍵とは別にデプロイ専用のものを作り、秘密鍵を環境のシークレットに登録します。接続先の確認（第20章）もCIで行います。ランナーはジョブごとに新しく用意されるマシンなので、どのサーバーにも毎回初めて接続するからです。Capistranoはデフォルトの設定だと、初めて見るホスト鍵をそのまま受け入れます。
          </p>
          <p>
            <code>known_hosts</code>{' '}
            は接続先のホスト名とホスト鍵を記録するファイルです。4台のホスト鍵をランナーの{' '}
            <code>~/.ssh/known_hosts</code> に書き、次の設定を加えます。
          </p>
          <CodeBlock title="config/deploy.rb" lang="rb" code="set :ssh_options, verify_host_key: :always" />
          <p>
            この設定にすると、記録にない鍵のサーバーには接続せず、デプロイを中止します。ホスト鍵は各サーバーの{' '}
            <code>/etc/ssh/ssh_host_ed25519_key.pub</code>{' '}
            からコピーします。接続先からホスト鍵を取得する <code>ssh-keyscan</code>{' '}
            というコマンドもありますが、ジョブの中では使いません。偽のサーバーが返した鍵も、そのまま記録してしまうからです。
          </p>
          <h3>フォークのPRに権限を渡すイベント</h3>
          <p>
            フォークのPRにもシークレットを使いたいときに、<code>pull_request_target</code>{' '}
            というイベントが見つかります。デフォルトブランチのワークフローを、シークレットと書き込みの権限を渡して実行するイベントです。
          </p>
          {show('pull_request_targetで試す', () => setKey({ event: 'target', key: 'repo' }))}
          <p>
            その中でPRのコードを取得して実行すると、フォークを作った人にアクセスキーを渡すのと同じ結果になります。現在、公開リポジトリのこのイベントはGitHubがデフォルトでブロックします。フォークのPRにはシークレットを使わない検査だけを実行し、ほかの検査はマージした後に実行します。
          </p>
          <h3>外部のアクションをSHAで固定する</h3>
          <p>
            <code>uses</code> で呼び出すアクションもジョブの中で動くコードです。<code>@v7</code>{' '}
            のようなタグは別のコミットに付け直せます。ローカルのリポジトリで <code>git tag -f v1</code>{' '}
            を実行すると、同じ <code>v1</code> が別のコミットを指しました。<code>@</code>{' '}
            の後にコミットのSHA（ハッシュ）を書けば、後から変わりません。後ろの <code># v7.0.1</code>{' '}
            は、人がバージョンを読み取るためのコメントです。
          </p>
          <p>
            固定したアクションの更新にはGitHubのDependabotを使います。使っているアクションやgemの新しいバージョンを見つけ、更新するPRを作る機能です。変更を確認してからマージします。
          </p>
          <p>
            アクションの中から呼び出される別のアクションまで固定するには、GitHubのロックファイル（<code>.github/workflows/actions.lock</code>
            ）を使います。<code>Gemfile.lock</code>{' '}
            と同じように、実際に使うコミットを記録するファイルです。
          </p>
          <h3>自分のチームのワークフローを調べる</h3>
          <p>
            最後に、<code>GITHUB_TOKEN</code> でできることを <code>permissions</code>{' '}
            で減らします。1つでも書くと、書かなかった項目は使えなくなります。検査だけのジョブなら <code>contents: read</code>{' '}
            で足ります。次の3つのコマンドで、直す所を探せます。
          </p>
          <Shell
            title="リポジトリのディレクトリで実行する"
            code={`# タグやブランチで呼び出しているアクション
grep -rnE 'uses: .+@' .github/workflows | grep -vE '@[0-9a-f]{40}'
# permissions を書いていないワークフロー
grep -L 'permissions:' .github/workflows/*.yml
# フォークのPRに権限を渡すイベント
grep -rn 'pull_request_target' .github/workflows`}
          />
          <p>
            <code>-r</code> はディレクトリの中のファイルをすべて調べ、<code>-n</code> は行番号を付けるオプションです。<code>-v</code>{' '}
            は条件に合わない行を、<code>-L</code> は一致する行がないファイルの名前を表示します。<code>{'[0-9a-f]{40}'}</code>{' '}
            は40桁のSHAに一致する正規表現です。
          </p>
        </>
        <>
          <h2>4つの数字で前後を比べる</h2>
          <p>
            予約アプリの自動化は始まったばかりなので、先に自動化した図書館の予約サイトの記録を調べます。自動化の前と後の4週間ずつで、どちらも12件の変更を本番に反映しました。この間に、チームは1件ごとの変更を小さくすることも始めました。
          </p>
          <Rows
            label="4つの指標"
            columns={['指標', 'この記録での数え方']}
            rows={[
              ['デプロイの頻度', '1週間に、本番へデプロイした回数'],
              ['変更のリードタイム', '最初のコミットから本番に反映されるまでの時間。12件の中央値'],
              ['変更の失敗率', '反映した後に、すぐ対応が必要になったデプロイの割合'],
              ['復旧までの時間', '反映してから、影響がなくなるまでの時間。失敗したデプロイの中央値'],
            ]}
          />
          <p>
            ソフトウェア開発の調査を続けているDORA（DevOps Research and Assessment）が、この4つを指標として使ってきました。現在は、障害に対応するための予定外のデプロイの割合を加えた5つになっています。必要な記録はGitHubのデプロイの履歴と障害の記録から集められます。
            <code>environment</code> を指定したジョブでは、いつどのコミットを反映したかが履歴に残ります。
          </p>
          {show('記録をそのまま計算する', () => setWay('plain'))}
          <p>
            失敗率は50%から17%に下がりましたが、失敗したデプロイはどちらも2回です。デプロイの回数が4回から12回に増えたので、割合が下がりました。小さくなったのは1回の影響で、予約できなかった時間の合計は5時間から40分に減りました。1件ずつ反映すると、どの変更が原因かを探す時間が短くなり、その1件だけを取り消せます。
          </p>
          <h3>指標を目標にした場合</h3>
          <p>「デプロイの頻度を増やす」を目標にすると、変更のないデプロイを足すだけで達成できます。</p>
          {show('変更のないデプロイを足す', () => setWay('padded'))}
          <p>
            リードタイムも1時間未満になりましたが、予約サイトのユーザーに届いた変更は1件も増えていません。失敗の数え方を変えても、同じように見た目だけがよくなります。
          </p>
          {show('30分以内に直した失敗を除く', () => setWay('hidden'))}
          <p>
            4つの指標は次に直す所を探すために使います。1つだけを取り出して目標にしたり、作っているものが違うチームどうしで比べたりはしません。
          </p>
          <h3>次に直す所を内訳で選ぶ</h3>
          <p>リードタイムを4つに分け、変更1件あたりの平均を出しました。</p>
          <Rows label="リードタイムの内訳" columns={['内訳', '自動化の前', '自動化の後']} rows={stageRows} />
          <p>
            反映待ちは60.1時間から0.7時間になりました。自動化の後に一番長いのは26.8時間のレビュー待ちです。デプロイをさらに速くしても、短くなるのは最大で0.7時間です。次はレビューを始めるまでの時間を短くします。
          </p>
          <h3>ブランチを短く保つ</h3>
          <p>
            PRが小さければ、レビューを始めやすくなります。第19章のように、2人が同じメソッドを別々に変更してコンフリクトすることも減ります。図書館のチームは次の4つを決めました。
          </p>
          <ul>
            <li>1つのブランチは作り始めてから2日以内にマージできる大きさに分ける</li>
            <li>レビューを依頼されたら、自分の作業の区切りで先に見る。翌日には返す</li>
            <li>マージした変更はその日のうちに本番へ反映する。ほかの変更を待たない</li>
            <li>
              <code>main</code> のCIが失敗したら、数分で直せない限り <code>git revert</code> で取り消す
            </li>
          </ul>
          <p>
            4つ目を決めたのは、<code>main</code>{' '}
            の失敗が残っていると、後からマージした人が自分の変更の結果を確認できないからです。ブランチをさらに短くし、全員が1日に1回は{' '}
            <code>main</code> にマージする進め方を、トランクベース開発と呼びます。
          </p>
          <p>
            2日で終わらない機能もあります。テーブルの変更なら、第70章のように、前のバージョンが動き続ける順番に分けます。画面の変更なら、途中のコードをデプロイしても、ユーザーには表示されないようにしておきます。
          </p>
          <Decision
            label="デプロイの頻度を2倍にする目標"
            hint="会議室の予約サービスのチームは来月の目標として、デプロイの頻度を週2回から週4回にするよう求められました。リードタイムは9日で、内訳は実装が1日、レビュー待ちが1日、マージしてから本番に反映するまでが7日です。何から始めますか。"
            options={[
              [
                '毎日決まった時刻に自動でデプロイする',
                '回数の目標には届きます。ただし、7日待っている理由が週1回の手動テストなら、テストが終わっていない変更を反映するか、変更のないデプロイが増えるだけになります。',
                false,
              ],
              [
                'マージした変更が7日待っている理由を調べる',
                '手動のテストが週1回しかないなら、その項目を自動の検査に移します。待つ理由がなくなれば、変更が届くまでの時間が短くなり、頻度も増えます。',
                true,
              ],
            ]}
          />
          <p>
            次の章では、作りかけの画面を本番環境にデプロイし、決めた相手だけに表示する仕組みを作ります。
          </p>
        </>
      </Reading>
    </>
  )
}
