import { Fragment, type ReactNode } from 'react'
import { CodeBlock, extractRegion } from '../../components/code'
import { Decision, Rows } from '../../components/Workshop'
import { secretsData, type Moment } from '../../labs/delivery/secrets'
import script from '../../../examples/server_secrets/events-secrets?raw'
import service from '../../../examples/server_secrets/secrets.conf?raw'
import hash from '../../../examples/server_secrets/hash.sh?raw'
import store from '../../../examples/server_secrets/parameter_store.sh?raw'

const { seconds } = secretsData

/** 第76章の6つ目の節。パスワードとAPIキーをSecrets Managerに保存し、Pumaを起動する直前に取り出す。 */
export function Secrets({ show, select }: { show: (label: string, action: () => void) => ReactNode; select: (v: Moment) => void }) {
  return (
    <>
      <h2>パスワードを変えたら、app02だけがDBに接続できなくなった</h2>
      <p>
        石井さんの鍵を消した後も、1つ残っているものがありました。本番環境のDBのパスワードです。
        <code>/etc/events/production.env</code> に書いてあり、<code>deploy</code>{' '}
        で接続できる人は全員が読めました。鍵を消しても、知られたパスワードは使えるままです。
      </p>
      <p>
        そこで、DBのパスワードを変えることにしました。MySQLに新しいパスワードを追加し、全部のサーバーのファイルを書き直してから、前のパスワードを使えなくします。しばらくすると、app02に届いたリクエストだけが500になりました。app02のファイルを書き直し忘れていて、Pumaが前のパスワードで接続しようとしていたからです。
      </p>
      <p>
        直した後で調べると、同じファイルのコピーが、作った人のPCとチャットの昔のメッセージにも残っていました。
      </p>
      <h3>値を保存する場所を決める</h3>
      <p>
        サーバーごとのファイルに書くと、値を変えるたびに全部のサーバーを直すことになります。保存する場所を3つ比べました。
      </p>
      <Rows
        label="パスワードやAPIキーを保存する場所"
        columns={['保存する場所', '値を変えるときの作業', '読める人']}
        rows={[
          [
            'サーバーごとのファイル',
            '全部のサーバーで書き直し、Pumaを停止して起動する',
            'サーバーに deploy で接続できる人',
          ],
          [
            'Railsのcredentials',
            '暗号化したファイルを1つ書き直し、デプロイする',
            '復号する鍵を持つ人。前の値も、Gitの履歴から読める',
          ],
          [
            'AWSのSecrets Manager',
            'AWSで1か所を書き直し、全部のサーバーでPumaを停止して起動する',
            'IAMで許可した人とサーバー。読んだ記録がCloudTrailに残る',
          ],
        ]}
      />
      <p>
        ミナト決済のAPIキーは、第58章からcredentialsに保存しています。1つのファイルを直してデプロイすれば、どのサーバーでも新しい値になるので、このまま使います。Secrets
        Managerに移すのは、DBのパスワードと、credentialsを復号する鍵の2つです。DBのパスワードは、バックアップのようにRailsを使わないコマンドでも必要になります。復号する鍵は、credentialsの中には保存できません。
      </p>
      <p>
        Secrets
        Managerでは、値を保存する単位をシークレットと呼びます。Terraformのコードで <code>events/production</code>{' '}
        という名前のシークレットを作り、値は管理画面からJSONで登録しました。
      </p>
      <CodeBlock
        title="events/production に登録した値（値は省略）"
        lang="json"
        code={'{ "DB_PASSWORD": "…", "RAILS_MASTER_KEY": "…" }'}
      />
      <p>
        値までコードに書くと、Gitの履歴とstateに残ります。ターミナルのコマンドで登録すると、シェルの履歴に残ることがあります。<code>RAILS_ENV</code>{' '}
        や地図サービスのURLのように、知られても困らない値は <code>production.env</code>{' '}
        に残し、Nginxの設定と同じようにリポジトリから配布します。
      </p>
      <h3>Pumaを起動する直前に取り出す</h3>
      <p>
        値を取り出して、<code>EnvironmentFile</code> で読める形に変えるスクリプトを、各サーバーに置きました。使うコマンドのAWS CLIと <code>jq</code> も入れておきます。
      </p>
      <CodeBlock title="/usr/local/bin/events-secrets" lang="sh" code={script.trim()} />
      <Rows
        label="スクリプトの書き方と働き"
        columns={['書き方', '働き']}
        rows={[
          [<code key="c">set -euo pipefail</code>, '途中のコマンドが1つでも失敗したら、そこで終える'],
          [<code key="c">umask 027</code>, '作るファイルを、所有者とグループのほかは読めないようにする'],
          [<code key="c">install -d</code>, 'ディレクトリを作り、権限とグループを決める'],
          [<code key="c">--cli-connect-timeout 5</code>, '1回の接続を5秒であきらめる'],
          [
            <code key="c">jq</code>,
            <Fragment key="d">
              JSONを <code>DB_PASSWORD='…'</code> という行に変える。<code>\u0027</code> は一重引用符を表す
            </Fragment>,
          ],
          [
            <code key="c">chgrp deploy</code>,
            <Fragment key="d">
              deployグループが読めるようにする。<code>bin/cron</code> もこのファイルを読む
            </Fragment>,
          ],
          [<code key="c">mv</code>, '全部の行を書き終えてから、前のファイルと置き換える'],
        ]}
      />
      <p>
        値を一重引用符で囲むと、<code>$</code> や <code>#</code>{' '}
        を含むパスワードも、systemdとシェルが同じ値として読みます。一重引用符そのものを含む値は書けないので、エラーにして止めます。最後に置き換えるので、途中で失敗しても前のファイルは残ります。
      </p>
      <p>
        <code>/run</code> はメモリの上にあるディレクトリです。サーバーを停止すると消えるので、AMIやディスクのバックアップに値が残りません。その代わり、サーバーを起動するたびに取り出します。Pumaのサービスに、次の設定を追加しました。
      </p>
      <CodeBlock title="/etc/systemd/system/puma.service.d/secrets.conf" lang="systemd" code={service.trim()} />
      <p>
        <code>ExecStartPre</code> は <code>ExecStart</code> の前に実行するコマンドです。先頭の <code>+</code> は、
        <code>User=deploy</code> を指定したサービスでもrootの権限で実行する指定です。<code>-</code>{' '}
        は失敗しても次へ進む指定です。2つ目の <code>test -s</code>{' '}
        は、ファイルがないか空のときに失敗します。こちらには <code>-</code>{' '}
        を付けていないので、失敗するとPumaを起動しません。<code>EnvironmentFile</code> の <code>-</code>{' '}
        は、ファイルがなくてもエラーにしない指定です。最初に起動するときは、まだファイルがありません。
      </p>
      <p>
        第69章のgemが作ったサービスのように <code>systemctl --user</code> で操作するものは、<code>+</code> を付けても{' '}
        <code>deploy</code> の権限で実行されます。<code>/run/events</code> を作れないので、代わりに{' '}
        <code>/run/user/&lt;UID&gt;/</code> の下に保存します。
      </p>
      <p>
        サーバーがSecrets Managerから読む権限は、第61章のIAMロールで与えます。許可するのは、このシークレットの{' '}
        <code>secretsmanager:GetSecretValue</code>{' '}
        だけです。Sidekiqのサービスにも同じ設定を追加し、第59章の <code>bin/cron</code> には{' '}
        <code>. /run/events/secrets.env</code> の行を足します。
      </p>
      <h3>値を変えた後に必要な操作</h3>
      <p>
        実習では、Secrets Manager、サーバーのファイル、Pumaのプロセスの3か所にあるDBのパスワードを調べました。最初は3か所とも前の値です。
      </p>
      {show('Secrets Managerの値を変える', () => select('changed'))}
      <p>サーバーのファイルもPumaも前の値のままです。スクリプトが動くのは、Pumaを起動するときだけだからです。</p>
      {show('phased restartを実行する', () => select('phased'))}
      <p>
        phased
        restartでは、マスタープロセスが動き続けます。<code>ExecStartPre</code>{' '}
        は実行されず、新しいワーカーはマスタープロセスの環境変数を受け継ぎます。
      </p>
      {show('停止して起動する', () => select('restarted'))}
      <p>停止して起動すると、3か所とも新しい値になりました。DBのパスワードは次の順番で変えます。</p>
      <ol>
        <li>MySQLに新しいパスワードを追加し、前のパスワードも使えるままにする（第89章）</li>
        <li>Secrets Managerの値を、新しいパスワードに変える</li>
        <li>app01〜app03を1台ずつ転送先から外してPumaを停止して起動し、job01のSidekiqも停止して起動する</li>
        <li>すべてのサーバーが新しい値を使っているかを確認する</li>
        <li>前のパスワードを使えなくする</li>
      </ol>
      <p>確認するときは値を画面に表示せずに、値から計算したハッシュを比べます。</p>
      <CodeBlock title="Pumaが使っている値のハッシュを調べる" lang="sh" code={extractRegion(hash, 'hash')} />
      <p>
        <code>/proc/&lt;PID&gt;/environ</code>{' '}
        には、プロセスを起動したときの環境変数が入っています。値を変える前に1回、起動し直した後にサーバーごとに1回実行します。12文字が前と変わり、3台とも同じなら、どのPumaも新しい値を使っています。
        <code>puma.service</code> を <code>sidekiq.service</code> に変えれば、Sidekiqも同じように調べられます。
      </p>
      <p>
        新しい変数を加えるときも、先に2番と3番の操作で全部のサーバーに渡し、その後で、変数を使うコードをデプロイします。先にデプロイすると、phased
        restartで起動した新しいワーカーには変数がありません。<code>ENV.fetch</code> で読むコードなら起動に失敗し、
        <code>ENV["…"]</code> で読むコードなら <code>nil</code> のまま動きます。
      </p>
      <h3>取り出せなかったとき</h3>
      <p>
        NATゲートウェイの障害やIAMロールの設定の間違いで、値を取り出せないこともあります。Secrets
        Managerに接続できない状態にして、2つの場面を記録しました。
      </p>
      {show('接続できないまま停止して起動する', () => select('offline'))}
      <p>
        取り出すのをあきらめるまでに時間がかかり、起動には{Math.round(seconds.offline)}
        秒かかりました。その後、残っていたファイルの前の値で起動しています。前のパスワードも使える間なら、受付は続きます。ただし、
        <code>systemctl restart</code>{' '}
        は成功して終わるので、4番の確認を省くと、このサーバーだけが前の値のまま残ります。
      </p>
      <p>
        接続を待つ時間をスクリプトに書かないと、AWS CLIは1回に60秒待ちます。systemdは、デフォルトでは{Math.round(seconds.unlimited)}
        秒たっても起動しないサービスを失敗にします。指定を消して同じ操作を試すと、前のファイルがあってもPumaは起動しませんでした。
      </p>
      {show('接続できないまま新しいサーバーを起動する', () => select('blocked'))}
      <p>
        新しいサーバーには前のファイルがないので、Pumaは起動しませんでした。第23章の <code>Restart=on-failure</code>{' '}
        により、失敗するたびに3秒待ってからやり直します。接続できるようにすると、次のやり直しで値を取り出して起動しました。Pumaが起動するまではヘルスチェックに失敗するので、このサーバーにリクエストは届きません。
      </p>
      <h3>今のファイルから移す</h3>
      <p>
        全部のサーバーを同時に切り替えると、間違えたときに受付が止まります。app03だけで試してから、残りのサーバーに進みます。
      </p>
      <ol>
        <li>
          今の <code>production.env</code> にあるパスワードとキー、第25章で共有した <code>config/master.key</code> の値を、Secrets
          Managerに登録する
        </li>
        <li>
          app01〜app03とjob01でスクリプトを実行し、作ったファイルに変数の名前がそろっているかを <code>cut -d= -f1</code>{' '}
          で調べる
        </li>
        <li>
          <code>bin/cron</code>、デプロイで実行する <code>bin/rails</code>{' '}
          のコマンド、コンソールを開くときのシェルも、新しいファイルを読むようにする。ファイルのないサーバーでは失敗するので、2番より先に行わない
        </li>
        <li>app03を転送先から外し、サービスの設定を追加してからPumaを停止して起動し、申し込めることを確認する</li>
        <li>app01とapp02のPuma、job01のSidekiqの順に切り替え、メールの送信を確認する</li>
        <li>
          4台の <code>production.env</code> からパスワードとキーの行を消し、PCやチャットに残ったコピーも消す。
          <code>config/master.key</code> は、<code>linked_files</code> の行を <code>config/deploy/staging.rb</code>{' '}
          に移してデプロイした後に、4台から消す
        </li>
        <li>
          コピーを読んだ人がいるかもしれないので、credentialsの中の値も含めて、すべて新しく発行し直す
        </li>
      </ol>
      <p>
        値を書き直す場所はこれで1か所になりました。ただし、<code>deploy</code>{' '}
        で接続できる人は、Pumaが使う値を今も読めます。誰かがチームを離れた日には、鍵を消すだけでなく、値も変えます。
      </p>
      <p>
        値を第75章のParameter
        Storeに保存しているアプリでは、スクリプトの <code>aws secretsmanager</code>{' '}
        で始まる3行を次の5行に置き換えます。IAMロールで許可する操作は <code>ssm:GetParametersByPath</code> に変えます。
      </p>
      <CodeBlock title="Parameter Storeから取り出す場合" lang="sh" code={extractRegion(store, 'fetch')} />
      <Decision
        label="18時に使えなくなるAPIキー"
        hint="クリニックの予約アプリで、SMSを送るサービスのAPIキーを変えています。前のキーは今日の18時に使えなくなります。15時にSecrets Managerの値を変えました。Pumaは4台のサーバーで動いています。次に何をしますか。"
        options={[
          [
            '4台でphased restartを実行する',
            '受付を止めずにワーカーを入れ替えられますが、マスタープロセスが持っている前のキーを使い続けます。18時を過ぎると、SMSを送れなくなります。',
            false,
          ],
          [
            '1台ずつ転送先から外し、停止して起動する',
            '起動する前に、新しいキーを取り出します。SMSを送るジョブを動かすSidekiqも、停止して起動します。4台のハッシュを比べ、テスト用の番号に1通送ってから18時を迎えます。',
            true,
          ],
        ]}
      />
    </>
  )
}
