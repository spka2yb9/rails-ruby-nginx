import { useState } from 'react'
import { Hint, Reading } from '../components/Lesson'
import { Decision, Rows } from '../components/Workshop'
import { CodeBlock } from '../components/code'
import { Panel, usePanel } from '../components/Lab'
import { commands, unitFile, type ServicePoint } from '../labs/serviceGuide'
import { VisitTerminal } from './VisitTerminal'
import type { ChapterProps } from '../desk'
import recipe from '../../examples/puma.service?raw'

export function Service({ tab }: ChapterProps) {
  const [start, setStart] = useState<{ point?: ServicePoint; revision: number }>({ revision: 0 })
  const { panel, show } = usePanel()
  const replay = (point: ServicePoint, label: string) => (
    <div className="service-replay">
      {show(label, () => setStart({ point, revision: start.revision + 1 }))}
      <small>ターミナルを、この節を始めるときの状態に戻します。</small>
    </div>
  )
  return (
    <>
      <Panel ref={panel} shared>
        <VisitTerminal key={start.revision} mode="service" checkpoint={start.point} />
      </Panel>
      <Reading id="23" tab={tab}>
        <>
          <h2>ターミナルを閉じてもPumaを動かし続ける</h2>
          <p>
            第22章ではターミナルAでPumaを起動し、ターミナルBから募集ページを開きました。この起動方法ではターミナルAを閉じるとPumaも終了します。明日もチームで動作確認を続ける予定なので、担当者がログアウトした後もほかの人が募集ページを開けるようにします。
          </p>
          <p>
            systemdはサービスの起動や停止を管理するLinuxの仕組みです。ここでいうサービスとは、Pumaのようにバックグラウンドで動かし続けるプログラムのことです。Pumaをsystemdに登録すると、サービス名を指定して起動や停止を指示できます。
          </p>
          <p>
            管理者がPumaの起動方法を書いた設定ファイルを用意しました。手動で起動したときと同じ設定にしたはずですが、最初の起動に失敗しています。
          </p>
          <h3>ユニットファイルを読む</h3>
          <p>
            systemdが管理する対象をユニット、その設定を書いたファイルをユニットファイルと呼びます。名前が{' '}
            <code>.service</code> で終わるユニットはサービスを表します。実習で「例を実行」を押すと、
            <code>puma.service</code> のユニットファイルが表示されます。
          </p>
          <CodeBlock title="ユニットファイルの場所と内容を表示する" lang="sh" code={commands.cat} />
          <p>
            <code>systemctl</code> はサービスの状態を調べたり、起動や停止を指示したりするコマンドです。
            <code>systemctl cat</code> と実行すると、保存されているユニットファイルを読めます。
          </p>
          <CodeBlock
            title={unitFile + '（起動に失敗したときの内容）'}
            lang="systemd"
            code={recipe.trim().replace('/srv/events', '/srv/event')}
          />
          <Rows
            label="ユニットファイルの3つのセクション"
            columns={['セクション', 'この例で指定していること']}
            rows={[
              ['[Unit]', 'ユニットの説明。Description は状態を表示したときの見出しになる'],
              ['[Service]', '実行するユーザー、作業ディレクトリ、起動コマンド、終了したときの動作'],
              [
                '[Install]',
                '自動起動を有効にしたときに、どのターゲット（ユニットのグループ）と一緒に起動するか',
              ],
            ]}
          />
          <p>
            第22章で使った起動コマンドは <code>ExecStart</code> に書いてあります。先頭の{' '}
            <code>/usr/bin/env</code> は環境変数 <code>PATH</code>{' '}
            に書かれたディレクトリを順に調べ、見つかった <code>bundle</code>{' '}
            を実行します。ステージング用のRubyとBundlerが見つかるように、管理者が準備してあります。
          </p>
          <Hint>
            <code>systemctl enable</code> を実行すると、サーバーの起動時にサービスも起動するようになります。
            <code>systemctl start</code> はサービスをその場で起動します。今回はまず <code>start</code>{' '}
            で起動し、期待どおりに動くかを確認します。
          </Hint>
        </>
        <>
          <h2>手動で起動したときとの違いを調べる</h2>
          <p>
            systemdでは起動を指示するユーザーとは別に、プログラムを実行するユーザーを指定できます。ユニットファイルの{' '}
            <code>User=deploy</code> はPumaを <code>deploy</code> で実行する設定です。作業ディレクトリは{' '}
            <code>WorkingDirectory</code> で指定します。
          </p>
          <p>
            第21章で確認した環境変数は <code>EnvironmentFile</code>{' '}
            に指定したファイルから渡します。自分のターミナルで設定した環境変数は、systemdが起動するサービスには引き継がれません。ファイルには{' '}
            <code>RAILS_ENV=staging</code>{' '}
            のように、名前と値を1行に1つずつ書きます。ステージング用の値を書いたファイルは管理者が用意してあります。
          </p>
          <h3>どこまで起動できたかを調べる</h3>
          <p>まずサービスの状態を表示し、続けてsystemdが記録したログを読みます。</p>
          {replay('status', 'サービスの状態を調べる所から始める')}
          <CodeBlock
            title="サービスの状態と、直近のログを順に表示する"
            lang="sh"
            code={commands.status + '\n' + commands.journal}
          />
          <p>
            <code>systemctl status</code> の <code>Loaded</code> はユニットファイルを読み込めたか、
            <code>Active</code> は現在どの状態かを表します。今回は <code>loaded</code> と <code>failed</code>{' '}
            が同時に出ています。ユニットファイルを読み込めても、サービスを起動できるとは限りません。
          </p>
          <p>
            ジャーナルはsystemdやサービスのログを記録する仕組みです。ログは <code>journalctl</code> で表示し、
            <code>-u</code> でサービスを、<code>-n 6</code> で直近の6行を指定します。
            <code>--no-pager</code> を付けると、<code>less</code>{' '}
            のような1画面ずつの表示に切り替わらず、結果がそのまま出力されます。実際のサーバーでログが表示されないときは、ジャーナルを読む権限を付けてもらえないか管理者に相談します。
          </p>
          <p>
            出力から <code>status=200/CHDIR</code>{' '}
            を探してください。この200は第22章で見たHTTPのステータスコードとは別のもので、systemdが作業ディレクトリに移動できなかったことを表す終了コードです。Pumaのコマンドを実行する前に失敗したので、Railsのログには今回の失敗が記録されていません。
          </p>
          <CodeBlock
            title="設定にあるディレクトリと、手動で起動したディレクトリを比べる"
            lang="sh"
            code={commands.paths}
          />
          <p>
            第20章で使った <code>ls -ld</code> で2つのディレクトリを調べると、
            <code>/srv/event</code> は見つかりません。第22章で使ったのは、末尾に s が付く{' '}
            <code>/srv/events</code> でした。
          </p>
          <Hint>
            <code>CHDIR</code>{' '}
            と出ていても、原因がパスの間違いとは限りません。ディレクトリが存在するときは、途中のディレクトリも含めて、
            <code>deploy</code> にアクセスする権限（<code>x</code>）があるかを確認します。
          </Hint>
        </>
        <>
          <h2>ユニットファイルを直して起動する</h2>
          <p>
            起動に失敗した原因は、<code>WorkingDirectory</code> に書かれた <code>/srv/event</code>{' '}
            です。ファイルを直し、systemdに読み込み直させてからPumaを起動します。
          </p>
          {replay('fix', 'ユニットファイルを直す所から始める')}
          <p>
            「作業ディレクトリを直して保存」を押すと、管理者がユニットファイルの1行を直した状態になります。実習の図で{' '}
            <code>/srv/events</code>{' '}
            に変わったのは、左の「保存したファイル」だけです。中央の「systemdが読み込んだ設定」には前に読み込んだ{' '}
            <code>/srv/event</code> が残っています。この時点で起動しても、同じ理由で失敗します。
          </p>
          <CodeBlock
            title="変更したユニットファイルを読み込み直す"
            lang="sh"
            code={[commands.current, commands.directory, commands.reload, commands.directory].join('\n')}
          />
          <p>
            <code>systemctl show</code> はsystemdが持っている設定や状態を項目ごとに表示します。<code>-p</code>{' '}
            には項目名を指定します。<code>NeedDaemonReload=yes</code>{' '}
            はユニットファイルの変更をまだ読み込んでいないという意味です。<code>-p WorkingDirectory</code>{' '}
            を指定すると、図の中央と同じ値をコマンドでも確認できます。
          </p>
          <p>
            <code>systemctl daemon-reload</code>{' '}
            を実行すると、systemdがユニットファイルを読み込み直し、図の中央も <code>/srv/events</code>{' '}
            に変わります。Pumaはまだ起動していません。
          </p>
          <Hint>
            <code>sudo</code> は許可されたコマンドを別のユーザーの権限で実行するときに使います。この教材では{' '}
            <code>deploy</code>{' '}
            が管理者の権限でサービスを操作できる設定を再現しています。パスワードの入力は必要ありません。
          </Hint>
          <CodeBlock
            title="サービスを起動し、状態とレスポンスを確認する"
            lang="sh"
            code={[commands.start, commands.status, commands.curl].join('\n')}
          />
          <p>
            <code>Type=exec</code> のサービスでは、<code>ExecStart</code>{' '}
            のコマンドを実行できた時点でsystemdが起動に成功したと判断します。ここで実行されるのは先頭の{' '}
            <code>/usr/bin/env</code>{' '}
            です。Railsがリクエストを処理できるかどうかは、募集ページにリクエストを送って確認します。
          </p>
          <h3>サービスを停止する</h3>
          <p>
            第22章ではPIDを調べて自分でTERMシグナルを送りました。今回はサービス名を指定して{' '}
            <code>systemctl stop</code> を実行すると、systemdがPumaにシグナルを送ります。
            <code>KillSignal=SIGTERM</code> は停止するときに送るシグナルの設定です。
          </p>
          <CodeBlock
            title="サービスを停止してログを確認する"
            lang="sh"
            code={commands.stop + '\n' + commands.journal}
          />
          <p>
            ログの <code>Gracefully stopping</code>{' '}
            は、Pumaが処理中のリクエストの完了を待っている段階です。その後の <code>Stopped</code>{' '}
            はsystemdが停止を確認したことを表します。
          </p>
          <p>
            行の途中に出る <code>systemd[1]</code> や <code>env[1402]</code>{' '}
            は、ログを出力したプログラムの名前とPIDです。<code>ExecStart</code> の先頭が{' '}
            <code>/usr/bin/env</code> なので、Pumaが出力したログには <code>env</code> という名前が付きます。
          </p>
        </>
        <>
          <h2>停止を指示した場合と異常終了した場合を比べる</h2>
          <p>
            動作確認の途中でPumaが異常終了すると、担当者が気づくまで募集ページを開けません。そこで、異常終了したときは3秒待って自動で再起動するように設定します。
          </p>
          {replay('retry', '自動再起動を設定する所から始める')}
          <CodeBlock
            title="変更後の [Service] から抜粋"
            lang="systemd"
            code={'Restart=on-failure\nRestartSec=3s'}
          />
          <p>
            <code>Restart=on-failure</code> は失敗して終了したときだけ再起動する指定で、
            <code>RestartSec=3s</code>{' '}
            は再起動するまでの待ち時間です。「異常終了時の自動再起動を設定」を押すと、管理者が{' '}
            <code>Restart=no</code> を <code>Restart=on-failure</code>{' '}
            に変えた状態になります。ユニットファイルを読み込み直し、設定が変わったことを確認してからPumaを起動します。
          </p>
          <CodeBlock
            title="systemdが読み込んだ設定を確認してから起動する"
            lang="sh"
            code={[commands.reload, commands.policy, commands.start].join('\n')}
          />
          <p>
            PIDを確認して「異常終了を再現」を押してください。Pumaが終了コード1で終了し、仮想Linuxの時計が3秒進みます。Pumaが再起動したら、PIDを再起動前と比べてください。
          </p>
          <CodeBlock
            title="終了コード、再起動した回数、現在のレスポンスを確認する"
            lang="sh"
            code={[commands.journal, commands.count, commands.curl].join('\n')}
          />
          <Rows
            label="異常終了した後に表示される内容"
            columns={['表示された内容', '分かること']}
            rows={[
              ['status=1/FAILURE', '実行中だったプロセスが、失敗を表す終了コード1で終了した'],
              ['Scheduled restart job', 'systemdが再起動の処理を始めた'],
              ['NRestarts=1', '自動で再起動した回数は1回'],
              ['HTTP/1.1 200 OK', 'イベント7の募集ページへのリクエストが成功した'],
            ]}
          />
          <p>
            同じ設定のまま <code>systemctl stop</code> で停止すると、今度は <code>inactive (dead)</code>{' '}
            のままになります。<code>Restart=on-failure</code>{' '}
            を設定していても、管理者が停止を指示したサービスは自動で再起動しません。
          </p>
          <Hint>
            自動で再起動しても、異常終了した原因が解決したとは限りません。短い時間に起動した回数が上限に達すると、systemdは再起動をやめます。デフォルトの上限は10秒間に5回です。この章の設定では3秒待ってから再起動するので、異常終了が続いても上限には達しません。復旧した時刻と、その直前のログを残しておきます。
          </Hint>
          <blockquote>
            web01
            のPumaが終了コード1で異常終了し、自動で再起動しました。再起動後はイベント7の募集ページが200とイベント名を返しています。終了した原因を調べるため、直前のアプリのログを確認します。
          </blockquote>
          <Decision
            label="自動再起動が続くとき"
            hint="通販のサーバーで、Pumaが1日に数回、異常終了しています。Restart=on-failure の設定で毎回3秒後に再起動し、客からの問い合わせはありません。どうしますか。"
            options={[
              [
                '自動再起動の設定は残し、終了した時刻の直前のログを調べる',
                'journalctl とアプリのログから、毎回の終了に共通するリクエストや処理を探します。',
                true,
              ],
              [
                '自動で復旧しているので、様子を見る',
                '終了した瞬間に処理していた注文は失敗し、再起動するまでの間も画面を開けません。問い合わせをせずに購入をやめた客がいるかもしれません。',
                false,
              ],
              [
                'Restart=no に変更し、止まったら担当者が起動する',
                '担当者が気づいて起動するまで、客は買い物ができなくなります。自動再起動の設定は残します。',
                false,
              ],
            ]}
          />
        </>
      </Reading>
    </>
  )
}
