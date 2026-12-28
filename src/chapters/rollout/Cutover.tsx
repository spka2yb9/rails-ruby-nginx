import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import { Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion } from '../../components/code'
import { Panel, usePanel } from '../../components/Lab'
import { Decision, Rows } from '../../components/Workshop'
import {
  cutoverData,
  dirsData,
  type Ending,
  type Keep,
  type Signal,
} from '../../labs/rollout/cutover'
import { AssetLab, KeepLab, LogLab, RestartLab, SignalLab, type AssetView, type LogView } from './CutoverLab'
import { DeployGems, GemService } from './DeployGems'
import { DeployGemsLab, type GemView } from './DeployGemsLab'
import deploy from '../../../examples/rollout/capistrano/config/deploy.rb?raw'
import production from '../../../examples/rollout/capistrano/config/deploy/production.rb?raw'
import assets from '../../../examples/release_dirs/record.rb?raw'
import announce from '../../../examples/rollout/app/app/jobs/announce_job.rb?raw'
import announceAll from '../../../examples/rollout/app/app/jobs/announce_all_job.rb?raw'
import announceOne from '../../../examples/rollout/app/app/jobs/announce_one_job.rb?raw'

const stepNames: Record<string, string> = {
  before: '再起動の前',
  'first-stopped': '1つ目のワーカーを起動中',
  'second-stopped': '2つ目のワーカーを起動中',
  done: '再起動の完了後',
}
const codes = (list: number[]) => list.join('、')

export function Cutover({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [log, setLog] = useState<LogView>({ stage: 'create', host: 'all' })
  const [asset, setAsset] = useState<AssetView>({ way: 'separate', moment: 'linked' })
  const [ending, setEnding] = useState<Ending>('notice')
  const [signal, setSignal] = useState<Signal>('term')
  const [keep, setKeep] = useState<Keep>('3')
  const [gems, setGems] = useState<GemView>({ setup: 'restart', app: 'starts' })
  const [service, setService] = useState<GemView>({ setup: 'socket', app: 'starts' })
  return (
    <>
      <Panel ref={panel}>
        {tab === 0 ? (
          <LogLab view={log} select={setLog} />
        ) : tab === 1 ? (
          <AssetLab view={asset} select={setAsset} />
        ) : tab === 2 ? (
          <RestartLab ending={ending} select={setEnding} />
        ) : tab === 3 ? (
          <SignalLab way={signal} select={setSignal} />
        ) : tab === 4 ? (
          <KeepLab keep={keep} select={setKeep} />
        ) : tab === 5 ? (
          <DeployGemsLab view={gems} select={setGems} />
        ) : (
          <DeployGemsLab view={service} select={setService} />
        )}
      </Panel>
      <Reading id="69" tab={tab}>
        <>
          <h2>1回のコマンドで3台にデプロイする</h2>
          <p>
            第68章ではステージング環境の1台に新しいバージョンを配置し、Pumaの再起動コマンドを手動で実行しました。本番環境のサーバーは3台です。app01とapp02が画面を返し、job01がジョブを実行します。担当者がローカルで{' '}
            <code>bundle exec cap production deploy</code>{' '}
            を1回実行すると、Capistranoが3台にSSHで接続し、決められた順番でタスクを実行します。
          </p>
          <p>
            3台は第61章のプライベートサブネットにあり、インターネットから直接は接続できません。踏み台サーバーを経由するように、ローカルの{' '}
            <code>~/.ssh/config</code> に <code>ProxyJump</code> の行を書きます。<code>ssh</code>{' '}
            コマンドだけでなく、Capistranoもこの設定を使います。
          </p>
          {show('リリースを作成するログを見る', () => setLog({ stage: 'create', host: 'all' }))}
          <p>
            実習のログでは、1つの枠がサーバーで実行した1つのコマンドを表します。青いラベルはそのコマンドを実行したサーバーです。ローカルで動いているのはCapistranoだけで、デプロイ先のコマンドは{' '}
            <code>deploy</code> ユーザーで実行されます。<code>REVISION</code>{' '}
            に書き込むコミットのハッシュは、見分けやすいように <code>v3</code> と表示しています。
          </p>
          <h3>サーバーにロールを割り当てる</h3>
          <CodeBlock title="config/deploy/production.rb" lang="rb" code={production.trim()} />
          <p>
            <code>roles</code>{' '}
            に書いたロールは、タスクを実行するサーバーをまとめて指定するための名前です。<code>db</code>{' '}
            ロールはMySQLが動くサーバーではなく、マイグレーションを実行するサーバーに付けます。2台で同時にマイグレーションを実行しないように、1台だけに割り当てました。
          </p>
          {show('マイグレーションとプリコンパイルのログを見る', () => setLog({ stage: 'prepare', host: 'all' }))}
          <p>
            <code>db:migrate</code> はapp01だけ、CSSやJavaScriptなどのアセットを用意する{' '}
            <code>assets:precompile</code> はapp01とapp02で実行されました。サーバーをjob01に切り替えると、gemを確認する <code>bundle check</code>{' '}
            だけが残ります。
          </p>
          <h3>標準のタスクに独自のタスクを追加する</h3>
          <p>
            Capistranoが標準で実行するのは、リリースの作成、共有ディレクトリへのシンボリックリンクの作成、<code>current</code>{' '}
            の切り替え、古いリリースの削除までです。gemのインストール、マイグレーション、アセットのプリコンパイル、PumaとSidekiqの再起動は、プラグインか独自のタスクで追加します。
          </p>
          <CodeBlock title="config/deploy.rb" lang="rb" code={extractRegion(deploy, 'prepare')} />
          <p>
            最後の行は第25章で使ったフックで、<code>deploy:updated</code> が終わったら{' '}
            <code>events:prepare</code>{' '}
            も実行します。どの標準のタスクの後に追加するかによって、実行するときのサーバーの状態が変わります。
          </p>
          <Rows
            label="フックを追加する場所"
            columns={['標準のタスク', 'この時点の状態', 'この後に実行するタスク']}
            rows={[
              ['deploy:updated', '新しいリリースを作成した。current は前のまま', 'gemの確認、マイグレーション、プリコンパイル'],
              ['deploy:published', 'current が新しいリリースを指した', 'PumaとSidekiqの再起動'],
              ['deploy:finished', '古いリリースを削除し、デプロイの記録を残した', 'チームへの通知'],
            ]}
          />
          <p>
            Pumaの再起動を <code>deploy:updated</code>{' '}
            の後に移して試すと、デプロイは成功したのに、Pumaは前のリリースをもう一度読み込みました。新しく起動したワーカーは、その時点で{' '}
            <code>current</code> が指しているディレクトリからコードを読み込むからです。
          </p>
          <Decision
            label="設定ファイルを確認するタスク"
            hint="病院の受付アプリの新しいバージョンは、共有ディレクトリに設定ファイルがないと起動しません。ファイルがなければデプロイを中断するタスクを、どこに追加しますか。"
            options={[
              [
                'deploy:published の後',
                '中断した時点で、3台の current はすでに新しいリリースを指しています。何らかの理由でPumaが再起動すると、設定ファイルが足りないバージョンを読み込みます。',
                false,
              ],
              [
                'deploy:check の後',
                'リリースを作成する前に中断するので、サーバーの状態は変わりません。共有ディレクトリに置くファイルの名前を linked_files に書いておけば、Capistranoが標準のタスクで同じ確認をします。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>画面は表示されるのに、デザインが崩れた</h2>
          <p>
            デプロイの途中に「募集ページの見た目がおかしい」という連絡が届きました。募集ページのステータスコードは200です。Nginxのアクセスログを見ると、CSSのリクエストだけが404でした。
          </p>
          {show('current だけを切り替えた時点を見る', () => setAsset({ way: 'separate', moment: 'linked' }))}
          <p>
            本番環境向けにプリコンパイルしたCSSのファイル名には、内容から計算したダイジェストという文字列が付きます。v2とv3では内容が違うので、ファイル名も違います。画面を返したPumaはまだv2なので、HTMLにはv2のCSSのファイル名が書かれています。
          </p>
          <CodeBlock title="Nginxの設定（一部）" lang="nginx" code={extractRegion(assets, 'server')} />
          <p>
            CSSはPumaを経由せず、Nginxが <code>current</code> の中から直接返します。<code>current</code>{' '}
            を切り替えると、Nginxは次のリクエストからv3のリリースの中を探しますが、そこにv2のCSSはありません。
          </p>
          {show('Pumaも再起動した時点を見る', () => setAsset({ way: 'separate', moment: 'done' }))}
          <p>
            再起動が終わると、今開いた画面は正しく表示されるようになりました。デプロイ前に開いた画面がリクエストするCSSは、まだ404のままです。開いたままの画面が後から画像やJavaScriptをリクエストした場合も、同じように404になります。
          </p>
          <h3>新旧のアセットを両方とも残す</h3>
          <p>
            プリコンパイルしたファイルの置き場所を、リリースの外にある共有ディレクトリに変更します。各リリースの{' '}
            <code>public/assets</code> は共有ディレクトリへのシンボリックリンクになります。
          </p>
          <CodeBlock title="config/deploy.rb" lang="rb" code={extractRegion(deploy, 'linked')} />
          {show('共有ディレクトリに置いた場合を見る', () => setAsset({ way: 'shared', moment: 'linked' }))}
          <p>
            <code>assets:precompile</code>{' '}
            はv3のファイルを追加し、v2のファイルは削除しません。どの時点でも、2つの画面がそれぞれのCSSを取得できました。マイグレーションやプリコンパイルのタスクを追加するgemのcapistrano-rails
            1.7.0は、この設定を自動で追加します。
          </p>
          <p>
            古いファイルは増え続けるので、<code>assets:clean</code> で削除します。
            <code>bin/rails "assets:clean[5]"</code>{' '}
            と実行すると、最新のファイルのほかに、古いファイルを新しい順に5つずつ残します。前のバージョンの画面を開いたままの人がどれくらいの期間いるかを考えて、残す数を決めてください。
          </p>
          <Decision
            label="CSSのファイル名を固定する案"
            hint="図書館の検索画面で同じ問題が発生しました。ファイル名からダイジェストを外せば、新旧のファイル名が同じになって404を防げる、という案が出ています。どう対応しますか。"
            options={[
              [
                'ダイジェストを付けたまま、新旧のファイルを残す',
                '古い画面には古いCSS、新しい画面には新しいCSSが使われます。どのバージョンの画面がどのファイルをリクエストしたかも、Nginxのアクセスログで分かります。',
                true,
              ],
              [
                'ファイル名を固定する',
                '404は発生しなくなります。その代わり、ブラウザがキャッシュした古いCSSを、新しい画面に使うことがあります。デザインが崩れても、サーバーのログには残りません。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>デプロイは成功したのに、前のバージョンが表示された</h2>
          <p>
            デプロイは成功し、担当者は「直りました」と連絡しました。ところが、直後に募集ページを開いた人には前のバージョンが表示されました。Pumaを再起動するタスクは次のとおりです。
          </p>
          <CodeBlock title="config/deploy.rb" lang="rb" code={extractRegion(deploy, 'restart')} />
          <p>
            <code>in: :sequence</code>{' '}
            は、サーバーを1台ずつ順番に処理する指定です。指定しなければ、すべてのサーバーで並行して実行します。
            <code>shared_path</code> は共有ディレクトリのパスです。
          </p>
          {show('再起動の完了を待たないデプロイを試す', () => setEnding('notice'))}
          <p>
            <code>pumactl</code> はPumaに再起動を指示すると、完了を待たずに終了します。
            <code>sent success</code>{' '}
            は、指示が届いたという意味です。Capistranoはコマンドが成功したので次に進み、デプロイを終了しました。そのとき、app01のPumaはまだ1つ目のワーカーを起動している途中でした。
          </p>
          <h3>再起動の完了を判定する条件</h3>
          <p>再起動の間、Pumaの状態と募集ページのレスポンスを続けて記録しました。</p>
          <Rows
            label="再起動中のapp01"
            columns={['時点', 'current', '起動済みのワーカー', '古いワーカー', 'レスポンスを返したバージョン']}
            rows={cutoverData.steps.map((s) => [
              stepNames[s.at],
              s.current,
              `${s.booted} / ${s.workers.length}`,
              String(s.old),
              s.answers.join('、'),
            ])}
          />
          <p>
            2つ目のワーカーを起動している間は、古いワーカーが0でも、起動済みのワーカーは1つです。レスポンスはv3に変わっていますが、同時に処理できるリクエスト数はふだんの半分です。1つの値だけを見て、再起動が完了したと判断しないでください。
          </p>
          <CodeBlock title="config/deploy.rb" lang="rb" code={extractRegion(deploy, 'wait')} />
          <p>
            <code>capture</code> は、サーバーで実行したコマンドの出力を受け取るメソッドです。<code>REVISION</code>{' '}
            は、Capistranoがデプロイしたコミットのハッシュを書き込むファイルです。このアプリは起動時にその値を読み込み、レスポンスヘッダーに入れています。
            <code>curl</code> の <code>-I</code> は、ヘッダーだけを取得するオプションです。
            <code>Host</code> と <code>X-Forwarded-Proto</code>{' '}
            も付けて、ロードバランサーを経由したリクエストと同じ形にします。第31章の <code>config.hosts</code> や第53章の{' '}
            <code>config.force_ssl</code>{' '}
            を設定したアプリは、付けないリクエストに403やリダイレクトを返し、そのレスポンスにはバージョンが入っていません。
          </p>
          <p>
            起動済みのワーカー数、古いワーカー数、レスポンスを返したバージョンの3つの条件がそろうまで、1秒ごとに確認します。
            <code>fetch(:puma_checks, 30)</code> は、<code>puma_checks</code>{' '}
            が設定されていなければ30を返すので、30回が上限です。
          </p>
          {show('再起動の完了を待つデプロイを試す', () => setEnding('wait'))}
          <p>今度は、最後のワーカーが起動した後にデプロイが終わりました。</p>
          <h3>上限の回数を超えたら失敗にする</h3>
          <p>新しいバージョンが起動しない場合は、いつまで待っても条件がそろいません。</p>
          {show('起動しないバージョンをデプロイする', () => setEnding('timeout'))}
          <p>
            上限の回数を超えたので例外を発生させ、デプロイを失敗させました。後に続くSidekiqの再起動は実行されていません。しかし{' '}
            <code>current</code>{' '}
            は新しいバージョンを指したままで、app02にも再起動の指示が届いています。デプロイが失敗しても、サーバーは元の状態に戻りません。残った状態を調べる方法とロールバックの手順は、第72章で扱います。
          </p>
          <Decision
            label="デプロイを完了とする条件"
            hint="会議室の予約アプリでは、Pumaの再起動を指示した後、ヘルスチェックのURLが200を返せばデプロイを終了します。この条件で足りるでしょうか。"
            options={[
              [
                '200が返れば終了してよい',
                '古いワーカーも200を返します。新しいバージョンが1つも起動していなくても、デプロイは成功で終わります。',
                false,
              ],
              [
                'レスポンスを返したバージョンと、起動済みのワーカー数も確認する',
                '前のバージョンが返したレスポンスや、起動の途中を見分けられます。レスポンスヘッダーなど、外部から確認できる場所にバージョンを出力しておきます。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>1人だけに案内メールが2通届いた</h2>
          <p>
            Pumaの次はjob01のSidekiqを再起動します。あるデプロイの後、青木さんから「集合時刻の案内メールが2通来た」と連絡がありました。伊藤さんと森さんには1通ずつ届いています。
          </p>
          <CodeBlock title="app/jobs/announce_job.rb" lang="rb" code={extractRegion(announce, 'perform')} />
          <p>
            <code>Announcement.deliver</code> は1人にメールを送るメソッドです。1つのジョブの中で、3人に順番に送信しています。青木さんに送信した直後に、デプロイのタスクがSidekiqに終了を指示する{' '}
            <code>TERM</code> シグナルを送りました。使ったのは <code>pkill -f</code> で、PIDの代わりに、
            <code>ps</code> に表示されるコマンドの文字列で対象のプロセスを探します。
          </p>
          {show('TERMを送り、タイムアウトする場合を見る', () => setSignal('term'))}
          <p>
            Sidekiqは <code>TERM</code>{' '}
            を受け取ると、新しいジョブの取得をやめ、実行中のジョブが終わるのを設定した秒数だけ待ちます。間に合わないジョブは中断してRedisに戻します。次に起動したSidekiqは戻されたジョブを最初から実行し、青木さんにもう一度送信しました。
          </p>
          <p>
            待つ秒数は <code>-t</code>{' '}
            オプションで指定し、デフォルトは25秒です。この実行記録では5秒に短縮しました。
          </p>
          <p>
            本番環境では、停止したSidekiqをサーバーのsystemdが起動し直します。<code>TERM</code>{' '}
            を受け取ったSidekiqは正常に終了するので、第23章の <code>Restart=on-failure</code>{' '}
            では起動し直しません。第55章のユニットファイルには、正常に終了した場合も起動し直す{' '}
            <code>Restart=always</code> を書きました。
          </p>
          <h3>先に新しいジョブの取得だけを止める</h3>
          <p>
            <code>TSTP</code>{' '}
            シグナルを受け取ったSidekiqは実行中のジョブを続け、新しいジョブを取得しません。デプロイの最初に送っておくと、デプロイの作業が進む間に実行中のジョブが終わります。送るタスクは、最初に実行される標準のタスク{' '}
            <code>deploy:starting</code> の後に追加します。
          </p>
          {show('TSTPを先に送る場合を見る', () => setSignal('tstp'))}
          <p>
            後からキューに入った青木さん宛ての別のジョブは、キューに残り、再起動後のv3が実行しました。青木さんの欄にv2とv3が並ぶのは、2つのジョブが1通ずつ送信したためです。
          </p>
          <p>
            <code>TSTP</code>{' '}
            だけではSidekiqは終了せず、ジョブの取得を再開させるシグナルもありません。デプロイが途中で失敗したら、Sidekiqを再起動するまでジョブがキューにたまり続けます。失敗したときに実行される{' '}
            <code>deploy:failed</code> の後にも、Sidekiqを再起動するタスクを追加しておきます。
          </p>
          <h3>途中で止まってもよい大きさにジョブを分割する</h3>
          <p>
            それでも、設定した秒数を超える長いジョブは途中で中断されます。そこで、1人分ずつのジョブに分割してみます。
            <code>perform_all_later</code>{' '}
            は、複数のジョブをまとめてエンキューするメソッドです。Rails 7.1で追加されたので、7.0までのアプリでは{' '}
            <code>perform_later</code> を1件ずつ呼び出します。
          </p>
          <CodeBlock title="app/jobs/announce_all_job.rb" lang="rb" code={extractRegion(announceAll, 'split')} />
          <CodeBlock title="app/jobs/announce_one_job.rb" lang="rb" code={extractRegion(announceOne, 'one')} />
          <p>
            エンキューしてから送信するまでの間にキャンセルされた予約には送信しないように、第55章と同じ確認を最初に入れています。
          </p>
          {show('1人分ずつのジョブで試す', () => setSignal('split'))}
          <p>
            青木さんの分は終わっているので、Redisに戻ったのは処理中だった伊藤さんの分だけです。森さんの分は、まだキューから取り出していませんでした。ただし、送信した直後に止まれば、その1人には2通届きます。第57章の{' '}
            <code>Idempotency-Key</code> を付け、同じメールを2回送信しないようにしておきます。
          </p>
          <p>
            2つのシグナルの違いを、プロセスを強制終了する <code>KILL</code> も加えてまとめます。
          </p>
          <Rows
            label="Sidekiqに送るシグナル"
            columns={['シグナル', '新しいジョブ', '実行中のジョブ', '使う場面']}
            rows={[
              ['TSTP', '取得しない', '終わるまで続ける', 'デプロイの最初'],
              ['TERM', '取得しない', '設定した秒数まで待ち、残りはRedisに戻す', 'デプロイの最後'],
              ['KILL', '取得しない', 'その場で停止し、失われる', '使わない'],
            ]}
          />
          {show('KILLで停止する場合を見る', () => setSignal('kill'))}
          <p>
            <code>KILL</code>{' '}
            を受け取ったプロセスはその場で停止し、終了処理を実行しません。オープンソース版のSidekiqがジョブを取得すると、そのジョブはRedisから削除されます。Redisに戻す前に停止したので、残りの2人に送るジョブはどこにも残りませんでした。
          </p>
          <Decision
            label="20分かかる集計ジョブ"
            hint="通販の売り上げを1か月分まとめて集計するジョブに、20分かかります。デプロイのたびに途中で中断され、最初からやり直しています。どう改善しますか。"
            options={[
              [
                '1日分ずつのジョブに分割する',
                '1つのジョブが短くなり、設定した秒数の中で終わりやすくなります。中断されても、やり直すのは1日分だけです。集計が終わった日を1行ずつ保存し、その月の日数と同じ行数になったら、次の処理を始めます。2つのジョブが同時に数えることもあるので、次の処理は第57章のように1回だけ実行します。',
                true,
              ],
              [
                '待つ秒数を20分に延ばす',
                '途中では中断されません。その代わり、Sidekiqの再起動が最大20分遅れ、その間に届いたジョブはキューで待ちます。サーバーが急に停止した場合は、やはり最初からやり直しです。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>翌日、1つの画面だけが開けなくなった</h2>
          <p>
            デプロイの翌日、app02で「持ち物の案内」だけが開けなくなりました。募集ページは開けます。app02のPumaは前回のデプロイで再起動が完了せず、1つ前のバージョンで動き続けていました。
          </p>
          {show('最新のリリースだけを残す', () => setKeep('1'))}
          <p>
            Capistranoはデプロイの最後に、古いリリースのディレクトリを削除します。残す数は <code>keep_releases</code>{' '}
            で指定し、デフォルトは5です。1にすると、app02のPumaが使用中のリリースも削除されました。その後に2つの画面を開くと、次のステータスコードが返りました。
          </p>
          <Rows
            label="リリースを削除した後のステータスコード"
            columns={['画面', 'app02（削除したバージョンで動作中）', 'app01（最新のバージョンで動作中）']}
            rows={dirsData.after.map((a) => [
              a.path === '/events/7' ? '募集ページ（削除する前に開いた）' : '持ち物の案内（まだ開いていない）',
              codes(a.app02),
              codes(a.app01),
            ])}
          />
          <p>
            Pumaは読み込んだコードをメモリに保持しているので、開いたことのある画面はそのまま返せました。まだ開いていない画面のテンプレートは、リクエストが届いてから読み込みます。ファイルはすでに削除されているので、第32章でビューのファイルがなかったときと同じように、Railsは406を返しました。
          </p>
          <h3>使用中のプロセスがないことを確認する</h3>
          <p>
            Capistranoは使用中のリリースかどうかを確認せずに削除します。プロセスがどのリリースで動いているかは、作業ディレクトリから分かります。
          </p>
          <CodeBlock
            title="app02で実行する"
            lang="sh"
            code={`readlink /proc/$(pgrep -o -f '^puma: cluster worker 0')/cwd
# /srv/events/${dirsData.cleanup.at(-1)!.app02}`}
          />
          <p>
            <code>/proc/PID/cwd</code>{' '}
            は、そのプロセスの作業ディレクトリを指すシンボリックリンクです。PIDの部分に書いた <code>$( )</code>{' '}
            は、中のコマンドの出力に置き換わります。<code>pgrep -f</code> は <code>pkill -f</code>{' '}
            と同じ方法で探したプロセスのPIDを表示し、<code>-o</code> は最も早く起動した1つだけに絞ります。
          </p>
          <p>
            出力の末尾の <code>(deleted)</code>{' '}
            は、そのディレクトリがすでに削除されていることを示します。前の節の長いジョブを実行しているSidekiqも、古いリリースを使い続けます。
          </p>
          {show('リリースを2つ残す', () => setKeep('2'))}
          <p>
            すべてのサーバーでPumaとSidekiqの再起動が完了するまでは、古いリリースを削除しないようにします。Pumaの再起動を待つタスクが失敗すると、デプロイはそこで終わるので、古いリリースの削除も実行されません。
          </p>
          <h3>ロールバックできる数を残す</h3>
          <p>
            残したリリースはロールバックで戻す先にもなります。1つしかなければ、<code>deploy:rollback</code>{' '}
            は戻す先がなく失敗します。さかのぼってロールバックしたい期間のデプロイの回数より多く残し、その分のディスクの空き容量があるかを確認しておきます。
          </p>
          <Decision
            label="1日に10回デプロイするアプリ"
            hint="倉庫のアプリは1日に10回ほどデプロイします。残すリリースの数は5です。昨日のバージョンにロールバックする手順を考えています。残す数を変えますか。"
            options={[
              [
                '残す数は5のままにする',
                '1日に10回デプロイするので、残っている5つは今日のリリースだけです。昨日のコミットを指定してデプロイし直すことになり、リリースを作成する時間もかかります。',
                false,
              ],
              [
                '20まで増やす',
                'current のリンクを、すぐに昨日のリリースに戻せます。ディスクの空き容量と、昨日のバージョンが今のテーブルで動くかどうかは、別に確認します。',
                true,
              ],
            ]}
          />
        </>
        <DeployGems show={show} select={setGems} />
        <GemService show={show} select={setService} />
      </Reading>
    </>
  )
}
