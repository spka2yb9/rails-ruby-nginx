import type { ReactNode } from 'react'
import { CodeBlock, extractRegion } from '../../components/code'
import { Decision, Rows } from '../../components/Workshop'
import { gemsData, plannedRows, waited, type App, type Setup } from '../../labs/rollout/deployGems'
import type { GemView } from './DeployGemsLab'
import capfile from '../../../examples/deploy_gems/capistrano/Capfile.rails?raw'
import puma from '../../../examples/deploy_gems/phased/puma.rb?raw'
import hook from '../../../examples/deploy_gems/hook.rb?raw'

interface Props {
  show: (label: string, action: () => void) => ReactNode
  select: (v: GemView) => void
}

/** 再起動のタスクを、gemが用意するものに置き換える。 */
export function DeployGems({ show, select }: Props) {
  const deploy = (label: string, setup: Setup, app: App = 'starts') => show(label, () => select({ setup, app }))
  return (
    <>
      <h2>gemのタスクに置き換えたら、数秒間の502が返った</h2>
      <p>
        Pumaを再起動するタスクと、Sidekiqに <code>TSTP</code>{' '}
        を送るタスクは、どちらも自分たちで書きました。同じ仕事をするgemもあり、Pumaにはcapistrano3-puma、Sidekiqにはcapistrano-sidekiqがよく使われます。引き継いだアプリの{' '}
        <code>config/deploy.rb</code> に再起動のタスクが見つからないときは、<code>Capfile</code>{' '}
        でこれらのgemを読み込んでいないかを確認します。
      </p>
      <CodeBlock title="Capfile（一部）" lang="rb" code={extractRegion(capfile, 'plugins')} />
      <p>
        <code>install_plugin</code> は、gemが用意したタスクとフックを登録するメソッドです。名前の最後が{' '}
        <code>Systemd</code>{' '}
        のプラグインは、PumaとSidekiqをsystemdのサービスとして操作するタスクを追加します。最初に1回だけ{' '}
        <code>puma:install</code> と <code>sidekiq:install</code>{' '}
        を実行し、サーバーにユニットファイルを作成します。
      </p>
      <p>自分たちのタスクから置き換えるときは、次の準備も必要です。</p>
      <Rows
        label="gemのタスクに置き換える前の準備"
        columns={['準備', '忘れたときに起きること']}
        rows={[
          [
            <>
              自分たちで書いた再起動のタスクと、それを呼び出す <code>after</code> の行を消す
            </>,
            'gemのタスクに加えて、前のタスクも実行される',
          ],
          [
            '第23章と第55章で作ったPumaとSidekiqのサービスを停止し、自動起動も無効にする',
            '前のPumaが同じポートを使っているので、gemのPumaが起動しない',
          ],
          [
            <>
              環境変数のファイルを <code>service_unit_env_files</code> に書く
            </>,
            'gemのユニットファイルには EnvironmentFile の行がなく、環境変数が渡らない',
          ],
          [
            <>
              Sidekiqを動かすサーバーのロールを <code>sidekiq_roles</code> に書く
            </>,
            'デフォルトは worker なので、該当するサーバーがなければ、エラーも出さずに何も実行しない',
          ],
        ]}
      />
      <CodeBlock
        title="config/deploy/staging.rb（環境変数とロール）"
        lang="rb"
        code={'set :service_unit_env_files, ["/etc/events/staging.env"]\nset :sidekiq_roles, :job'}
      />
      <p>
        環境変数のファイルは環境ごとに違うので、<code>config/deploy.rb</code>{' '}
        には書きません。書くと、本番環境のPumaにもステージング用のファイルが渡ります。
      </p>
      <p>
        gemのサービスは <code>deploy</code>{' '}
        ユーザーの権限で動きます。環境変数のファイルをこのユーザーが読めるようにしておかないと、起動に失敗して502が続きます。
      </p>
      <p>
        ステージング環境の <code>web01</code>{' '}
        で、2つのgemを使って新しいバージョンをデプロイします。その間、募集ページを0.1秒ごとに開きました。
      </p>
      {deploy('デフォルトの設定でデプロイする', 'restart')}
      <p>
        <code>puma:restart</code>{' '}
        のタスクが終わるまでの4.0秒の間、502が返りました。capistrano3-pumaのデフォルトは、第68章で最後に試した、サービスを停止してから起動する方法です。アプリの起動に時間がかかるほど、502が返る時間も長くなります。
      </p>
      {deploy('起動しないバージョンをデフォルトの設定でデプロイする', 'restart', 'fails')}
      <p>
        新しいバージョンが起動に失敗すると、前のバージョンはすでに停止しているので、502が続きます。
        <code>deploy:rollback</code>{' '}
        を実行すると、前のリリースでPumaを起動し直し、その4.0秒後に募集ページが表示されました。
      </p>
      <h3>実行されるコマンドを調べる</h3>
      <p>
        gemがどのタスクをいつ実行するかは、<code>config/deploy.rb</code> を読んでも分かりません。
        <code>--dry-run</code> を付けると、サーバーに接続せずに、実行する予定のコマンドを順番に表示します。
      </p>
      <CodeBlock title="ローカルで実行する" lang="sh" code="bundle exec cap staging deploy --dry-run" />
      <Rows label="表示された順に並べた主なタスク" columns={['タスク', '用意したgem', '実行する内容']} rows={plannedRows} />
      <p>
        自分たちで書いたタスクと違い、Sidekiqを <code>current</code>{' '}
        の切り替えより前に停止し、Pumaの再起動が終わってから起動します。その間、ジョブは実行されません。順番はgemのバージョンによって違うので、引き継いだアプリでも調べてください。
      </p>
      <p>
        <code>--dry-run</code> で省略されるのは、サーバーで実行するコマンドだけです。<code>run_locally</code>{' '}
        に書いたコマンドや、チャットに通知するRubyのコードは実際に動きます。
      </p>
      <h3>phased restartに変える</h3>
      <p>
        <code>config/deploy.rb</code> に次の1行を追加すると、Pumaを再起動するタスクが <code>puma:restart</code> から{' '}
        <code>puma:reload</code> に変わり、phased restartを指示します。
      </p>
      <CodeBlock title="config/deploy.rb" lang="rb" code="set :puma_phased_restart, true" />
      {deploy('この1行だけを追加してデプロイする', 'preload')}
      <p>
        デプロイは成功しました。ところが、募集ページは4.0秒待った後に前のバージョンを表示し、その後、502に変わりました。Pumaのログには次の行が残っています。
      </p>
      <CodeBlock title="shared/log/puma.log" lang="txt" code={gemsData.preload_log} />
      <p>
        プリロードが有効なままなので、Pumaは第68章で説明したとおりhot restartに切り替えました。
        <code>config/puma.rb</code> に <code>directory</code>{' '}
        の指定がないので、起動し直したPumaは前のリリースを読み込みます。
      </p>
      <p>
        502の原因はユニットファイルに書かれた <code>WatchdogSec=10</code>{' '}
        です。Pumaからの通知が10秒届かないと、systemdはPumaを強制終了して起動し直します。通知は5秒ごとです。再起動の間は届かず、起動した後の最初の通知も5秒後なので、起動に約4秒かかるこのアプリでは間隔が10秒を超えました。上限の秒数は{' '}
        <code>puma_systemd_watchdog_sec</code> で変えられますが、延ばしても前のバージョンが残ります。
      </p>
      <p>
        ワーカーを1つずつ入れ替えるには、第68章で説明した3行を <code>config/puma.rb</code> に追加します。
      </p>
      <CodeBlock title="config/puma.rb" lang="rb" code={extractRegion(puma, 'phased')} />
      <p>
        Pumaがこの3行を読み込むのは、停止してから起動したときです。先に3行だけをデプロイし、<code>puma:restart</code>{' '}
        でPumaを起動し直します。<code>puma_phased_restart</code>{' '}
        を有効にするのは、その次のデプロイからです。両方を同じデプロイで追加すると、1行だけを追加したときと同じ結果になりました。
      </p>
      {deploy('3行を反映した後に、次のバージョンをデプロイする', 'phased')}
      <p>
        502は返らず、3.8秒で新しいバージョンに変わりました。<code>directory</code>{' '}
        の行だけを書かずに試すと、デプロイは成功したのに、入れ替わったワーカーも前のバージョンを返しました。
      </p>
      <h3>再起動の完了を待つ</h3>
      <p>
        デプロイが終わった時点で、Pumaはまだ再起動の途中でした。<code>puma:reload</code> が実行する{' '}
        <code>systemctl reload</code>{' '}
        は再起動の完了まで待つと、gemのREADMEには書かれています。ところが、{gemsData.reloads.length}回試すと、
        {gemsData.reloads.length - waited.length}回は待たずに終わりました。
      </p>
      <p>
        「Pumaの再起動」の節で書いた <code>puma:wait</code> を、gemのタスクの後に実行するように設定します。
      </p>
      <CodeBlock title="config/deploy.rb" lang="rb" code={extractRegion(hook, 'hook')} />
      {deploy('完了を待つ設定でデプロイする', 'wait')}
      <p>
        今度は、2つのワーカーが入れ替わった後にデプロイが終わりました。待った約8秒の分だけ、Sidekiqが停止している時間も長くなります。
      </p>
      {deploy('起動しないバージョンを完了を待つ設定でデプロイする', 'wait', 'fails')}
      <p>
        新しいバージョンが起動に失敗しても、入れ替えていないワーカーが前のバージョンを返し続けます。
        <code>puma:wait</code>{' '}
        は上限の回数まで待ち、デプロイを失敗させました。待つタスクがなければ、Pumaだけが起動に失敗する変更でも、デプロイは成功と表示されます。
      </p>
      <Decision
        label="デプロイのたびに502を返す求人サイト"
        hint="引き継いだ求人サイトはcapistrano3-pumaを使っていて、デプロイのたびに数秒間、502を返します。設定に puma_phased_restart の1行を追加するプルリクエストが届きました。どう対応しますか。"
        options={[
          [
            '1行だけの変更なので、マージしてデプロイする',
            'プリロードが有効なら、phased restartではなくhot restartになります。デプロイは成功と表示されても、前のバージョンが残ることや、起動に時間がかかって強制終了されることがあります。',
            false,
          ],
          [
            'Pumaの設定も読み、ステージング環境で試してからマージする',
            'preload_app!、prune_bundler、directory の3つがそろっているかを確認できます。足りなければ、先に config/puma.rb だけをデプロイします。その後、求人ページを開き続けながらデプロイし、502が返らないことと、新しいバージョンに変わることを確かめます。',
            true,
          ],
        ]}
      />
    </>
  )
}

/** ソケットユニットで待ち受ける方法と、gemが作ったユニットファイルの扱い。 */
export function GemService({ show, select }: Props) {
  const deploy = (label: string, app: App) => show(label, () => select({ setup: 'socket', app }))
  return (
    <>
      <h2>プリロードを残したまま502を防ぐ</h2>
      <p>
        phased restartに変えると502はなくなりますが、プリロードを無効にするので、メモリの使用量が増えます。メモリに余裕がないサーバーでは、プリロードを有効にしたまま502を防ぐ方法を使います。
      </p>
      <h3>ソケットユニットで待ち受ける</h3>
      <p>
        使うのは、第68章で触れたsystemdのソケットユニットです。<code>puma_bind</code> には <code>config/puma.rb</code> の{' '}
        <code>bind</code> と同じ値を書きます。Pumaが待ち受ける場所は <code>config/puma.rb</code> で決まり、
        <code>puma_bind</code>{' '}
        はソケットユニットやNginxの設定を作るときに使われます。書かないと、第63章で調べたソケットのファイルで待ち受ける設定になります。
        <code>bind</code> と一致しないので、Pumaは自分でポートを開き、再起動中の502を防げません。
      </p>
      <CodeBlock
        title="config/deploy.rb"
        lang="rb"
        code={'set :puma_bind, "tcp://127.0.0.1:9292"\nset :puma_enable_socket_service, true'}
      />
      <CodeBlock
        title="設定を変えた後に、ローカルで1回だけ実行する"
        lang="sh"
        code="bundle exec cap staging puma:stop puma:install puma:restart_socket puma:start"
      />
      <p>
        ポートで待ち受けるのがPumaからsystemdに変わります。Pumaを停止してからソケットを作るまでの間は502が返り、その後に届いたリクエストは、Pumaの起動が終わるまで待ちます。
      </p>
      {deploy('ソケットユニットに切り替えてデプロイする', 'starts')}
      <p>
        デプロイではデフォルトの設定と同じように、Pumaを停止してから起動します。その間に届いた接続はsystemdが受け付け、起動したPumaが処理しました。最も長く待った人でも4.0秒です。
      </p>
      {deploy('起動しないバージョンをソケットユニットでデプロイする', 'fails')}
      <p>
        起動に失敗すると、接続は受け付けられても、レスポンスを返すPumaがありません。第63章で調べた{' '}
        <code>proxy_read_timeout</code> の60秒が過ぎてから、Nginxが504を返しました。
      </p>
      <h3>ユニットファイルとログの場所</h3>
      <p>
        <code>puma:install</code> が作成したユニットファイルは、<code>deploy</code> ユーザーの{' '}
        <code>~/.config/systemd/user</code> にあります。サービスの名前は <code>config/deploy.rb</code> の{' '}
        <code>application</code> と環境の名前から付けられます。第23章で <code>/etc/systemd/system</code>{' '}
        に作成したサービスとは別に管理されるので、<code>--user</code> を付けないと見つかりません。
      </p>
      <CodeBlock
        title="web01に deploy ユーザーで接続して実行する"
        lang="sh"
        code={`systemctl status events_puma_staging
# ${gemsData.status.system[0]}
systemctl --user status events_puma_staging
# Active: active (running)`}
      />
      <p>
        自分のユーザーで接続してから <code>sudo su - deploy</code> で切り替えると、<code>Failed to connect to bus</code>{' '}
        というエラーになります。systemdの接続先を示す環境変数が、切り替えたユーザーには設定されないからです。
        <code>export XDG_RUNTIME_DIR=/run/user/$(id -u)</code> を実行してから、もう一度試してください。
      </p>
      <p>
        PumaとSidekiqの出力は、<code>shared/log</code> の <code>puma.log</code>、<code>puma_error.log</code>、
        <code>sidekiq.log</code> などに書き込まれます。サービスが起動した時刻や、systemdが強制終了した理由は{' '}
        <code>journalctl --user -u events_puma_staging</code> で読めます。
      </p>
      <p>
        ユーザーのサービスは、そのユーザーの接続がすべて終わると停止します。<code>puma:install</code>{' '}
        は、接続が終わっても動き続けるように <code>sudo loginctl enable-linger</code>{' '}
        も実行します。この設定を取り消すと、Pumaも停止し、募集ページは502に変わりました。<code>deploy</code>{' '}
        ユーザーが <code>sudo</code> を使えないサーバーでは、管理者に先に実行してもらい、<code>config/deploy.rb</code> に{' '}
        <code>set :puma_enable_lingering, false</code> と書きます。
      </p>
      <p>
        <code>puma:install</code>{' '}
        をもう一度実行すると、サーバーで直接編集したユニットファイルは上書きされます。行を追加するときは、
        <code>config/deploy.rb</code> の <code>puma_service_unit_props</code> に書いてください。
      </p>
      <p>
        Rubyを更新するときも、<code>puma:restart</code>{' '}
        でPumaを起動し直します。phased restartでは、マスタープロセスが前のRubyのまま動き続けるからです。capistrano-rvmを使うアプリでは、ユニットファイルにもRubyのバージョンが書かれるので、先に{' '}
        <code>puma:install</code> をもう一度実行します。
      </p>
      <h3>古いバージョンのgemを使うアプリ</h3>
      <p>
        ここまでの結果はcapistrano3-puma 8.1.0とcapistrano-sidekiq 3.2.0のものです。<code>Gemfile.lock</code>{' '}
        のバージョンがこれより古いアプリでは、次の点が違います。
      </p>
      <div className="named-rows">
        <Rows
          label="古いバージョンのgemで違う点"
          columns={['バージョン', '違う点', '調べ方と対応']}
          rows={[
            [
              'capistrano3-puma 5.x',
              'Puma 6以上と一緒に使えない。サービスは /etc/systemd/system に作られ、名前は puma_events_staging になる。config/puma.rb ではなく、gemが作る shared/puma.rb を読み込む',
              'systemctl cat puma_events_staging で、読み込む設定ファイルを調べる',
            ],
            [
              'capistrano3-puma 6.2.0以前',
              'Pumaの再起動が、Sidekiqの起動よりも後になる',
              '--dry-run で順番を調べる',
            ],
            [
              'capistrano3-puma 7.1.0以前',
              'puma_service_unit_props に書いた行が、エラーも出ずに無視される',
              'gemのテンプレートを config/deploy/templates/puma.service.erb にコピーし、行を追加する',
            ],
            [
              'capistrano-sidekiq 3.0.0以前',
              'ロールバックではSidekiqを停止しない。TSTPを受け取ったまま残り、ジョブを実行しない',
              'deploy:rollback の後に sidekiq:restart を実行する',
            ],
          ]}
        />
      </div>
      <p>
        capistrano3-pumaを5.xから6以上に、capistrano-sidekiqを2.xから3.xに更新すると、サービスの名前が変わります。前のサービスを停止せずにデプロイすると、前のPumaが同じポートを使っているので新しいPumaは起動せず、Sidekiqは新旧の2つが動きます。更新は次の順番で行います。
      </p>
      <ol>
        <li>
          gemを更新するブランチで、サーバーの <code>shared/puma.rb</code> の内容を <code>config/puma.rb</code> に、
          <code>sidekiq_concurrency</code> などの値を <code>config/sidekiq.yml</code> に移す
        </li>
        <li>
          環境ごとの設定ファイルに <code>service_unit_env_files</code>、<code>puma_role</code>、
          <code>sidekiq_roles</code> を書く。ロールのデフォルトは <code>app</code> から、Pumaは <code>web</code>
          、Sidekiqは <code>worker</code> に変わる
        </li>
        <li>
          更新する前のブランチで <code>puma:stop</code>、<code>puma:systemd:disable</code>、<code>sidekiq:stop</code>、
          <code>sidekiq:uninstall</code> を実行する
        </li>
        <li>
          更新したブランチで <code>puma:install</code> と <code>sidekiq:install</code> を実行し、デプロイする
        </li>
      </ol>
      <p>
        手順3から新しいPumaが起動するまで502が返るので、受付のない時間に行います。capistrano3-pumaのREADMEの「Upgrading from Version 5.x to
        6.x」も読んでください。
      </p>
      <h3>アプリの条件に合わせて選ぶ</h3>
      <Rows
        label="gemのタスクで再起動する方法"
        columns={['方法', '再起動中の募集ページ', '起動に失敗した場合', '選ぶ条件']}
        rows={[
          ['デフォルト', '数秒間、502を返す', '502が続く', '数秒の停止が許される'],
          ['phased restart', '前のバージョンの後に、新しいバージョンを返す', '前のバージョンを返し続ける', 'プリロードを無効にしてもメモリが足りる'],
          ['ソケットユニット', '起動が終わるまで待つ', '60秒待ってから504を返す', 'プリロードを有効にしたまま、502を防ぎたい'],
        ]}
      />
      <p>
        すでにgemを使っているアプリでは、自分たちのタスクに書き直す必要はありません。<code>puma_phased_restart</code>、
        <code>config/puma.rb</code> の3行、完了を待つタスクの3つをそろえます。
      </p>
      <p>
        予約サービスの本番環境では自分たちで書いたタスクを使い続けます。第71章で、サーバーを1台ずつロードバランサーから外す手順を加えるからです。gemのタスクを使って同じ手順を加えるなら、
        <code>Capfile</code> に <code>install_plugin Capistrano::Puma::Systemd, load_hooks: false</code>{' '}
        と書きます。タスクだけが残り、デプロイの途中で自動的には実行されなくなるので、実行する順番を自分たちで決められます。
      </p>
      <Decision
        label="見つからないPumaのサービス"
        hint="引き継いだ求人サイトが502を返しています。サーバーに接続して systemctl status を実行すると、Pumaのサービスは「could not be found」と表示されました。journalctl にもPumaのログはありません。次に何をしますか。"
        options={[
          [
            'サービスが消えたと考え、ユニットファイルを作り直す',
            'ユーザーのサービスは --user を付けないと表示されません。すでにあるサービスとは別に2つ目のPumaを起動すると、同じポートで待ち受けられず、起動に失敗します。',
            false,
          ],
          [
            'デプロイに使うユーザーで systemctl --user を実行する',
            'サービスの状態と、ユニットファイルに書かれたログの場所が分かります。起動に失敗した理由は shared/log の puma.log に、例外の詳しい内容は puma_error.log に残っています。',
            true,
          ],
        ]}
      />
      <p>
        ここまでのデプロイでは再起動より前に <code>db:migrate</code>{' '}
        も実行しています。その時点では、前のバージョンのPumaがまだ予約を受け付けています。先にテーブルの定義が変わっても、前のバージョンは動くのでしょうか。次の章で調べます。
      </p>
    </>
  )
}
