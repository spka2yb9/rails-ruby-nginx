import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import { Hint, Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion, Shell } from '../../components/code'
import { Panel, usePanel } from '../../components/Lab'
import { Decision, Rows } from '../../components/Workshop'
import { containerData, containerTiming, type Place, type Start } from '../../labs/delivery/container'
import {
  BuildLab,
  ChoiceLab,
  MigrateLab,
  StateLab,
  StopLab,
  type BuildView,
  type ChoiceView,
  type StateView,
} from './ContainerLab'
import allFirst from '../../../examples/container/variants/Dockerfile.all_first?raw'
import gemsFirst from '../../../examples/container/variants/Dockerfile.gems_first?raw'
import dockerfile from '../../../examples/container/app/Dockerfile?raw'
import script from '../../../examples/container/app/bin/start?raw'
import scriptExec from '../../../examples/container/app/bin/start_exec?raw'
import scriptMigrate from '../../../examples/container/app/bin/start_migrate?raw'
import production from '../../../examples/container/app/config/environments/production.rb?raw'
import withArg from '../../../examples/container/token/Dockerfile.arg?raw'
import withSecret from '../../../examples/container/token/Dockerfile.secret?raw'

const { hello } = containerData
const stopped = containerTiming.stops.script_exec.toFixed(1)

export function Container({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [build, setBuild] = useState<BuildView>({ file: 'all_first', edit: 'view' })
  const [start, setStart] = useState<Start>('script')
  const [state, setState] = useState<StateView>({ item: 'photo', state: 'before' })
  const [place, setPlace] = useState<Place>('each')
  const [choice, setChoice] = useState<ChoiceView>({ trouble: 'server', way: 'kamal' })
  return (
    <>
      <Panel ref={panel}>
        {tab === 0 ? (
          <BuildLab view={build} select={setBuild} />
        ) : tab === 1 ? (
          <StopLab start={start} select={setStart} />
        ) : tab === 2 ? (
          <StateLab view={state} select={setState} />
        ) : tab === 3 ? (
          <MigrateLab place={place} select={setPlace} />
        ) : (
          <ChoiceLab view={choice} select={setChoice} />
        )}
      </Panel>
      <Reading id="75" tab={tab}>
        <>
          <h2>サーバーを追加するたびに、Rubyを準備する</h2>
          <p>
            app03を追加した日はRubyとgemの準備だけで半日かかりました。手順書のとおりに進めましたが、MySQLに接続するgemのmysql2をインストールできませんでした。必要なライブラリをapp01には別の作業のときに入れてあり、手順書には書いていなかったからです。
          </p>
          <p>
            会員管理のチームはアプリをコンテナで動かしています。サーバーを追加した日も、Rubyを準備する作業はありません。この章では予約アプリの一部を小さなアプリにしてコンテナで動かし、今の構成から移行するかを決めます。
          </p>
          <h3>イメージとコンテナ</h3>
          <p>Ruby 3.4.8で開発しているPCで次のコマンドを順に実行しました。</p>
          <Shell
            title="Rubyのバージョンを2通りの方法で調べる"
            lang="txt"
            code={`$ ruby -v\n${hello.host}\n$ docker run --rm ruby:3.4.13-slim ruby -v\n${hello.ruby}\n$ docker run --rm ruby:3.4.13-slim head -1 /etc/os-release\n${hello.os}`}
          />
          <p>
            2つ目のコマンドはPCに入れていないRuby 3.4.13を使いました。<code>ruby:3.4.13-slim</code>{' '}
            はRubyと、Rubyを動かすためのファイルをまとめたものです。このように、プログラムと必要なファイルをまとめたものをイメージと呼びます。名前の{' '}
            <code>slim</code> は必要最小限のファイルだけを入れた種類を表します。
          </p>
          <p>
            <code>docker run</code>{' '}
            はイメージのファイルを使ってプロセスを起動します。起動したプロセスから見えるのは、PCのファイルではなくイメージのファイルです。3つ目のコマンドは、OSの名前が書いてあるファイルの1行目を表示します。表示されたのはイメージに入っているDebianの名前でした。
          </p>
          <p>
            ネットワークとプロセスの一覧も、PCのほかのプロセスとは別になります。このように、専用の環境で動かすプロセスをコンテナと呼びます。
            <code>--rm</code> は終わったコンテナを削除する指定です。
          </p>
          <p>
            app01〜app03はEC2で借りた仮想マシンなので（第61章）、1台ごとにLinuxを起動します。コンテナはLinuxを起動しません。サーバーで動いているLinuxの中心の部分（カーネル）を使い、プロセスだけを起動します。
          </p>
          <h3>Dockerfile</h3>
          <p>イメージの作り方はDockerfileというファイルに書きます。最初に書いたのは次の内容です。</p>
          <CodeBlock title="Dockerfile（最初の案）" lang="docker" code={allFirst.trim()} />
          <p>
            <code>FROM</code> は元にするイメージです。<code>WORKDIR</code>{' '}
            で作業するディレクトリを決め、<code>RUN</code>{' '}
            でコマンドを実行します。<code>COPY . .</code>{' '}
            はDockerfileのあるディレクトリのファイルをイメージにコピーします。<code>CMD</code>{' '}
            はコンテナを起動したときに実行するコマンドです。
          </p>
          <p>
            予約アプリのRubyは3.4.8ですが、この小さなアプリでは3.4.13のイメージを使いました。新しいパッチバージョンが公開されると、古いバージョンのイメージは作り直されなくなり、Debianのライブラリの脆弱性も直らないからです。予約アプリのRubyは第96章で更新します。
          </p>
          <p>
            最初の <code>RUN</code> はmysql2などのgemをインストールするために必要なライブラリを入れています。
            <code>apt-get update</code> でDebianのライブラリの一覧を取得し、<code>apt-get install</code>{' '}
            で入れます。<code>-y</code> は確認の質問をしない指定、<code>--no-install-recommends</code>{' '}
            は必須ではないライブラリを入れない指定です。
          </p>
          <p>
            <code>&&</code> は、前のコマンドが成功したときだけ次のコマンドを実行する書き方です。行末の <code>\</code>{' '}
            は次の行に続くことを表します。
          </p>
          <p>
            手順書に書き忘れた作業は、担当者が気づいて補っていました。Dockerfileでは書いた作業だけが実行されるので、ライブラリを書き忘れると、イメージを作る途中で失敗します。app03と同じ失敗には本番のサーバーを触る前に気づけます。
          </p>
          <Shell
            title="イメージを作り、コンテナを起動する"
            code={`docker build -t events:3f9c2e1 .\ndocker run -d --name events -p 127.0.0.1:9292:9292 \\\n  --env-file /etc/events/production.env events:3f9c2e1`}
          />
          <p>
            <code>-t</code> で付けたイメージの名前のうち、<code>:</code>{' '}
            の後をタグと呼びます。ここではコミットのSHAの先頭7文字を使いました。最後の <code>.</code>{' '}
            は、Dockerfileとコピーするファイルがあるディレクトリです。
          </p>
          <p>
            <code>docker run</code> の <code>-d</code> はバックグラウンドで動かす指定、<code>--name</code>{' '}
            はコンテナに付ける名前です。<code>-p</code>{' '}
            はサーバーの中から9292番ポートに届いた接続を、コンテナの9292番に渡します。<code>--env-file</code>{' '}
            はファイルに書いた環境変数をコンテナに渡す指定です。第59章のようにシングルクォートで囲んだ値は、引用符も含めて渡されるので、引用符を外したファイルを用意します。
          </p>
          <h3>レイヤーとキャッシュ</h3>
          <p>
            画面の文言を1行だけ変えて、もう一度 <code>docker build</code>{' '}
            を実行しました。実習の最初の表示がそのときの記録です。文言を変えただけなのに、
            <code>bundle install</code> をやり直しています。
          </p>
          <p>
            Dockerは、Dockerfileの1行を実行するたびに、増えたファイルと変わったファイルをまとめて保存します。このまとまりをレイヤーと呼びます。イメージはレイヤーを順に重ねたものです。次のビルドで同じ行を実行するときは、保存してあるレイヤーを使います。これをビルドキャッシュと呼びます。
          </p>
          <p>
            <code>COPY</code>{' '}
            の行は、コピーするファイルの中身が1つでも変わると実行されます。ある行を実行すると、その下の行もすべて実行します。最初の案は{' '}
            <code>COPY . .</code> で全部のファイルをコピーしているので、文言を変えただけで、その下の{' '}
            <code>bundle install</code> まで実行されました。
          </p>
          {show('gemの一覧を先にコピーする', () => setBuild({ file: 'gems_first', edit: 'view' }))}
          <CodeBlock title="Dockerfile（変えた3行）" lang="docker" code={extractRegion(gemsFirst, 'copy')} />
          <p>
            <code>bundle install</code> に必要なのは、<code>Gemfile</code> と <code>Gemfile.lock</code>{' '}
            だけです。この2つを先にコピーすると、文言を変えても中身は前と同じなので、<code>bundle install</code>{' '}
            は実行されません。変わる回数が少ないものから順に書くと、実行する行が減ります。gemを追加した日は{' '}
            <code>Gemfile</code> をコピーする行から下をすべて実行します。
          </p>
          <h3>ビルドの道具を残さない</h3>
          <p>
            mysql2をインストールするときは、C言語で書かれた部分をコンパイルし、CPUが実行できる形に変換します。そのための道具はアプリを動かすときには使いません。イメージに残すと、サーバーに送る量が増え、脆弱性が見つかったときに調べるプログラムも増えます。
          </p>
          {show('ビルド用と実行用に分ける', () => setBuild({ file: 'two_stages', edit: 'view' }))}
          <CodeBlock
            title="Dockerfile（ビルド用と実行用に分けた案）"
            lang="docker"
            code={['base', 'build', 'final'].map((name) => extractRegion(dockerfile, name)).join('\n\n')}
          />
          <p>
            <code>FROM</code> を書くたびに、別のイメージを作り始めます。<code>AS</code>{' '}
            はそのイメージに付ける名前です。1つ目の <code>base</code>{' '}
            にはビルドと実行の両方で使うものだけを入れました。<code>ENV</code>{' '}
            は環境変数を設定する行で、gemのインストール先を <code>/gems</code>{' '}
            にしています。<code>BUNDLE_DEPLOYMENT</code> は <code>Gemfile.lock</code>{' '}
            を書き換えず、そのとおりにインストールする設定です。
          </p>
          <p>
            <code>base</code> の <code>rm -rf</code> は <code>apt-get update</code>{' '}
            で取得した一覧を削除しています。別の <code>RUN</code>{' '}
            に書くと、一覧は前のレイヤーに残り、イメージは小さくなりません。
          </p>
          <p>
            2つ目の <code>build</code> は <code>base</code>{' '}
            にコンパイルの道具を加え、gemをインストールします。サーバーで動かすのは最後の{' '}
            <code>FROM base</code> から下で作るイメージです。<code>COPY --from=build</code>{' '}
            で、インストールしたgemとアプリだけを <code>build</code>{' '}
            からコピーしました。この書き方をマルチステージビルドと呼びます。イメージは610MBから230MBになりました。
          </p>
          <p>
            文言を変えたときに実行したのは、<code>COPY . .</code>{' '}
            と、アプリをコピーする行の2つです。gemをコピーする行は、コピーするファイルが変わっていないので、前の結果を使いました。
          </p>
          <p>
            <code>COPY . .</code> でコピーしないファイルは、<code>.dockerignore</code> に書きます。予約アプリでは{' '}
            <code>.git</code>、<code>log/</code>、<code>.env*</code>、<code>config/master.key</code>{' '}
            を指定しました。秘密情報を除く理由は後の節で確認します。
          </p>
          <p>
            Rails 7.1以降の <code>rails new</code> は、ビルド用と実行用に分けたDockerfileと <code>.dockerignore</code>{' '}
            も生成します。予約アプリは第2章で <code>--minimal</code>{' '}
            を付けて作ったので、どちらもありませんでした。既存のアプリにDockerfileを追加するときは、同じバージョンのRailsで新しいアプリを別のディレクトリに作り、生成されたファイルを元に書くと、必要な行の書き忘れを減らせます。
          </p>
          <p>
            Rails 8.0以降で生成されるDockerfileは、Pumaの前でThrusterというプログラムも起動します。ThrusterはCSSやJavaScriptを圧縮します。画像も含めた静的ファイルは、一度返した内容を保存しておき、2回目からはPumaの代わりに返すので、Nginxがなくても効率よく配信できます。NginxやCDNが同じことをしていれば要りません。そのときは <code>CMD</code> の先頭の <code>./bin/thrust</code>{' '}
            を消し、リクエストの転送先をThrusterの80番からPumaの3000番のポートに変えます。
          </p>
          <h3>イメージの保存と配布</h3>
          <p>
            作ったイメージはレジストリに保存します。レジストリはイメージを保存し、ほかのマシンから取得できるようにするサービスです。AWSにはAmazon
            ECRがあります。
          </p>
          <p>
            第73章のワークフローに加えるなら、<code>main</code> にマージした後に1回だけイメージを作り、
            <code>docker push</code>{' '}
            でレジストリに送ります。ステージングと本番のサーバーは同じイメージを <code>docker pull</code>{' '}
            で取得します。サーバーごとに作り直さないので、ステージングで確認したものと同じ中身が本番で動きます。
          </p>
          <p>
            <code>latest</code>{' '}
            のように同じ名前を使い回すタグは、本番では指定しません。どのバージョンが動いているのかを名前から判断できず、前のイメージを指定して戻すこともできないからです。
          </p>
          <p>
            イメージは本番と同じ種類のCPU向けに作ります。Apple SiliconのMacで作ったイメージは、そのままではx86_64のサーバーで動きません。CIで作ると、担当者のPCの違いに影響されません。
          </p>
          <Decision
            label="ローカルでは20秒、CIでは8分"
            hint="図書館の予約アプリで、GemfileとGemfile.lockを先にコピーするように直しました。ローカルでは、文言を変えた後のビルドが20秒で終わります。GitHub Actionsでは直した後も毎回8分かかり、そのうち6分はbundle installです。どこを直しますか。"
            options={[
              [
                '前のビルドのレイヤーをCIでも使えるようにする',
                'GitHub Actionsのランナーはジョブのたびに新しいマシンです（第73章）。前のビルドのレイヤーは残っていません。レジストリかGitHub Actionsのキャッシュにレイヤーを保存し、次のビルドで取得するように設定します。保存と取得にも時間がかかるので、設定する前と後の時間を比べます。',
                true,
              ],
              [
                'DockerfileのCOPYの順番をもう一度変える',
                'ローカルではbundle installを実行していないので、順番は直っています。ビルドのたびに変わるファイルを先にコピーしていれば順番が原因ですが、その場合はローカルでも遅くなります。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>止めている間に届いたリクエストが失敗する</h2>
          <p>
            小さなアプリをコンテナで動かし、名簿を作成している途中で <code>docker stop</code>{' '}
            を実行しました。止まるまでに10秒かかり、その間に届いた別のリクエストは、名簿が届く前に接続が切れました。
          </p>
          <p>コンテナを起動したときに実行したのは次のスクリプトです。</p>
          <CodeBlock title="bin/start" lang="sh" code={script.trim()} />
          <h3>PID 1が受け取るシグナル</h3>
          <p>
            コンテナで最初に起動したプロセスは、コンテナの中でのPIDが1になります。<code>docker stop</code>{' '}
            はPID 1のプロセスに <code>SIGTERM</code> を送り、10秒たっても終わらなければ <code>SIGKILL</code>{' '}
            で強制終了します。
          </p>
          <p>
            <code>bin/start</code> で起動すると、PID 1はシェルです。シェルは <code>bundle exec puma</code>{' '}
            が終わるのを待っていて、受け取った <code>SIGTERM</code>{' '}
            をPumaには伝えません。PID 1のプロセスは、受け取ったときの処理を決めていないシグナルを無視するので、シェルも終わりません。Pumaはふだんどおり新しいリクエストを受け付け、10秒後に強制終了されました。
          </p>
          {show('execを付けてPumaを起動する', () => setStart('script_exec'))}
          <CodeBlock title="bin/start_exec" lang="sh" code={scriptExec.trim()} />
          <p>
            <code>exec</code> を付けると、シェルは子プロセスを作らず、自分自身をPumaに置き換えます。PID 1がPumaになり、
            <code>SIGTERM</code>{' '}
            が届きました。Pumaは新しい接続の受け付けをやめ、処理中の名簿を返してから終了しています。止まるまでの時間は{stopped}秒でした。
          </p>
          <p>
            第71章の手順のように、先にロードバランサーの転送先から外せば、止めている間に新しいリクエストは届きません。それでも、
            <code>exec</code>{' '}
            がなければコンテナを1つ止めるたびに10秒かかり、後で説明するSidekiqでは実行中のジョブを失います。
          </p>
          <h3>CMDの2つの書き方</h3>
          <p>起動する前の準備がなければ、スクリプトを使わず <code>CMD</code> にコマンドを書きます。</p>
          <CodeBlock
            title="Dockerfile（2つの書き方）"
            lang="docker"
            code={'CMD ["bundle", "exec", "puma", "-C", "config/puma.rb"]\nCMD bundle exec puma -C config/puma.rb'}
          />
          <p>
            1行目のように配列で書くと、Pumaを直接起動します。2行目のように文字列で書くと、<code>/bin/sh -c</code>{' '}
            を通して起動するので、PID 1はシェルになります。実習の「CMDに文字列」でも止まるまでに10秒かかりました。ふだんは配列で書きます。
          </p>
          <h3>停止を待つ時間</h3>
          <p>
            強制終了までの時間はコンテナを動かす仕組みによって違います。Kamalは自分たちのサーバーでコンテナを動かすツール、ECSはAWSがコンテナを動かすサービスです。2つの違いは最後の節で比べます。
          </p>
          <Rows
            label="強制終了までの時間"
            columns={['仕組み', '何も設定しないときの時間', '変える設定']}
            rows={[
              ['docker stop', '10秒', '--timeout'],
              ['Kamalで動かすWebのコンテナ', '10秒', 'stop_timeout'],
              ['ECS', '30秒（Fargateでは最大120秒まで延ばせる）', 'stopTimeout'],
            ]}
          />
          <p>
            Sidekiqは <code>SIGTERM</code>{' '}
            を受け取ってから最大25秒、実行中のジョブが終わるのを待ち、終わらないジョブをRedisに戻します。10秒で強制終了されると、Redisに戻す前に止まるので、第69章で確認したように、実行中のジョブを失います。コンテナが強制終了されるまでの時間は、アプリが待つ時間より長くします。Sidekiqなら30秒以上に設定します。第71章で見たように、クラスターモードのPumaもワーカーの終了を最大30秒待つため、30秒より長い時間が必要です。
          </p>
          <h3>終了コードで原因を調べる</h3>
          <p>コンテナが止まった理由は終了コードから絞り込めます。</p>
          <Shell
            title="止まったコンテナの終了コードと、メモリ不足が原因かどうかを表示する"
            code={"docker inspect -f '{{.State.ExitCode}} {{.State.OOMKilled}}' events"}
          />
          <p>
            <code>docker inspect</code> はコンテナの設定と状態を表示するコマンドです。<code>-f</code>{' '}
            を付けると、指定した項目だけを表示します。
          </p>
          <p>
            シグナルで強制終了されたプロセスの終了コードは、128にシグナルの番号を足した値です。<code>SIGKILL</code>{' '}
            は9番なので137になります。<code>docker stop</code>{' '}
            で強制終了した場合も、第65章のメモリ不足で強制終了された場合も137なので、2つ目の値も見ます。
            <code>true</code> ならメモリ不足です。ECSでは、<code>OutOfMemoryError</code> と表示されるのはコンテナの停止理由です。タスクの停止理由は <code>Essential container in task exited</code> となり、メモリ不足とは分かりません。
          </p>
          <p>
            <code>exec</code> を付けた記録の終了コードは1でした。Pumaは <code>SIGTERM</code>{' '}
            で終了したことを例外で知らせるので、処理中のリクエストをすべて返した場合も0になりません。
          </p>
          <p>
            Puma 7.2.0では処理中のリクエストを返した後も、ワーカーが終わらないことがまれにありました。この場合は{' '}
            <code>exec</code>{' '}
            を付けていても、10秒後に強制終了されて137になります。Puma 8.1.0の変更点には、ワーカーが終わらない不具合の修正が載っています。
          </p>
          <Decision
            label="4分かかる動画の変換"
            hint="動画教材のサービスでは1本の変換に4分かかります。コンテナを入れ替えるたびに、変換中の動画が途中で止まります。使っている仕組みでは停止を待つ時間を2分までしか延ばせません。どう直しますか。"
            options={[
              [
                '変換を短く分け、終わった所を記録する',
                '途中で止まっても、次のコンテナが続きから始められます。動画を分ける処理と、変換した後につなげる処理が必要です。作るまでの間は、変換が少ない時間帯にだけ入れ替えます。',
                true,
              ],
              [
                '停止を待つ時間を上限の2分にする',
                '残り2分以内の変換は最後まで終わりますが、始まったばかりの変換は止まります。1本に4分かかる間は、コンテナを入れ替えるたびに同じことが起こります。変換を2分以内に短くできたときは、この設定だけで足ります。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>コンテナを入れ替えたら、写真が消えた</h2>
          <p>
            小さなアプリにイベントの写真をアップロードし、募集ページに表示されることを確認しました。新しいバージョンのコンテナに入れ替えると、写真は404になりました。
          </p>
          <p>実習の「調べること」にはコンテナで動かして見つかった問題を4つ並べています。順に直します。</p>
          <h3>書き込んだファイル</h3>
          <p>
            コンテナで動かすときは、動いているアプリのファイルを書き換えません。新しいイメージから新しいコンテナを起動し、前のコンテナを削除します。コンテナの中で作ったファイルはそのコンテナと一緒に消えます。
            <code>storage/</code> に保存した写真も前のコンテナと一緒に消えました。
          </p>
          {show('写真をコンテナの外に保存する', () => setState({ item: 'photo', state: 'after' }))}
          <p>
            コンテナを削除しても残る保存場所をボリュームと呼びます。<code>-v</code>{' '}
            で指定すると、コンテナの中の1つのディレクトリとして使えます。
          </p>
          <Shell
            title="storage/ をボリュームに保存する"
            code={
              'docker run -d --name events -p 127.0.0.1:9292:9292 \\\n  --env-file /etc/events/production.env \\\n  -v events-photos:/app/storage events:3f9c2e1'
            }
          />
          <p>
            <code>:</code>{' '}
            の前がボリュームの名前、後がコンテナの中のディレクトリです。同じサーバーで入れ替えたコンテナでは、写真が表示されました。別のサーバーで起動したコンテナでは404です。ボリュームは、作ったサーバーのディスクにあるからです。
          </p>
          <p>
            app01〜app03のように複数のサーバーで動かすアプリでは、写真をS3に保存します。DBもアプリのコンテナの中では動かしません。アプリを入れ替えるたびに、DBまで止まるからです。
          </p>
          <h3>ログ</h3>
          <p>
            <code>docker logs</code>{' '}
            は、コンテナのプロセスが標準出力と標準エラー出力に書いた内容を表示します。アプリが{' '}
            <code>log/production.log</code>{' '}
            に出力していると何も表示されず、コンテナを入れ替えると、過去のログも消えます。
          </p>
          {show('ログを標準出力に出力する', () => setState({ item: 'logs', state: 'after' }))}
          <CodeBlock title="config/environments/production.rb（一部）" lang="rb" code={extractRegion(production, 'log')} />
          <p>
            <code>STDOUT</code> は標準出力です。Rails 8.0以降の <code>rails new</code>{' '}
            で作ったアプリは最初からこの設定になっています。<code>TaggedLogging.logger</code>{' '}
            は8.0で追加されたメソッドなので、7.2までのアプリでは{' '}
            <code>ActiveSupport::TaggedLogging.new(ActiveSupport::Logger.new(STDOUT))</code> と書きます。
          </p>
          <p>
            <code>docker logs</code>{' '}
            で読めるログもコンテナを削除すると消えます。ECSでは、AWSのログの保存サービスであるCloudWatch Logsに、標準出力を送るように設定します。
          </p>
          <h3>イメージに残る秘密情報</h3>
          <p>
            DBのパスワードのように、アプリを起動するときに使う秘密情報は、環境変数で渡します。イメージには入れません。イメージを取得できる人なら、誰でも中身を読めるからです。
          </p>
          <p>
            社外に公開していないgemを使うアプリでは、イメージを作るときにもトークンが必要です。最初の案では{' '}
            <code>ARG</code> で渡しました。
          </p>
          <CodeBlock title="Dockerfile（最初の案の一部）" lang="docker" code={extractRegion(withArg, 'token')} />
          <p>
            <code>ARG</code> は <code>docker build --build-arg</code>{' '}
            で渡した値を受け取る指定です。<code>BUNDLE_GEMS__EXAMPLE__COM</code> は、<code>gems.example.com</code>{' '}
            からgemを取得するときの認証情報を渡す環境変数で、ドメインの <code>.</code> を <code>__</code>{' '}
            に置き換えた名前になります。
          </p>
          {show('イメージに残った値を調べる', () => setState({ item: 'token', state: 'before' }))}
          <p>
            <code>docker history</code>{' '}
            はイメージのレイヤーと、レイヤーを作ったコマンドを一覧にします。その中に、渡したトークンがそのまま表示されました。
          </p>
          <p>イメージを作る間だけ使う値はシークレットとして渡します。</p>
          <CodeBlock title="Dockerfile（直した後の一部）" lang="docker" code={extractRegion(withSecret, 'token')} />
          <Shell
            title="トークンのファイルをシークレットとして渡す"
            code={'docker build --secret id=gem_token,src=gem_token.txt -t events:3f9c2e1 .'}
          />
          {show('一時的なファイルで渡したイメージを調べる', () => setState({ item: 'token', state: 'after' }))}
          <p>
            <code>--mount=type=secret</code> を付けると、その <code>RUN</code> を実行している間だけ、
            <code>/run/secrets/</code> にファイルが用意されます。<code>docker history</code>{' '}
            に表示されるのはファイルの場所だけで、ファイルはイメージに入りません。<code>src</code>{' '}
            は <code>docker build</code> を実行するマシンにあるファイル、<code>id</code> はDockerfileから参照する名前です。
          </p>
          <p>
            <code>COPY</code> したファイルを次の行の <code>RUN rm</code>{' '}
            で削除しても、イメージから取り除いたことにはなりません。<code>COPY</code>{' '}
            の行のレイヤーに残っているからです。<code>master.key</code>{' '}
            をコピーして次の行で削除したイメージを調べると、レイヤーの中にファイルの内容が残っていました。
          </p>
          <h3>起動するときに渡す秘密情報</h3>
          <p>
            コンテナを起動するときの環境変数も、設定に値をそのまま書けば、設定を表示できる人に読まれます。ECSではAWSのSecrets Managerに値を保存し、コンテナの設定を書くタスク定義には、環境変数の名前と保存先だけを書きます。
          </p>
          <CodeBlock
            title="ECSのタスク定義（一部）"
            lang="json"
            code={`"secrets": [
  {
    "name": "RAILS_MASTER_KEY",
    "valueFrom": "arn:aws:secretsmanager:ap-northeast-1:123456789012:secret:key-a1B2c3"
  }
]`}
          />
          <p>
            ECSはコンテナを起動するときに保存先から値を読み取り、環境変数に入れます。値を読める人やサービスは、IAMの権限で決めます。起動のときに読み取るのはアプリではなくECSなので、タスク実行ロールというECS用のIAMロールに権限を付けます。credentialsを使うアプリなら、復号に使う <code>RAILS_MASTER_KEY</code>{' '}
            の1つを渡せば、ほかのパスワードも読めます。引き継いだアプリでは、タスク定義の <code>environment</code>{' '}
            に、パスワードやキーの値がそのまま書かれていないかも確認します。
          </p>
          <p>
            Secrets Managerの値を変えても、動いているコンテナの環境変数は変わりません。DBのパスワードを変えたときは、新しいコンテナに入れ替えるまで前のパスワードで接続しようとします。値を変える作業とデプロイを1つの手順にまとめておきます。
          </p>
          <Hint>
            AWSには設定の値を保存するParameter Storeもあります。暗号化して保存でき、標準の種類なら追加の料金はかかりません。AWSの資料では、パスワードやAPIキーには値を自動で変更できるSecrets Managerを勧めています。EC2で動かしているアプリに値を渡す方法は、第76章で説明します。
          </Hint>
          <h3>実行ユーザーと待ち受けるアドレス</h3>
          <p>
            <code>USER</code>{' '}
            を書かなければ、コンテナのプロセスはrootで動きます。アプリの脆弱性を使って侵入されたとき、イメージに入っているプログラムまで書き換えられます。
          </p>
          {show('root以外のユーザーで動かす', () => setState({ item: 'user', state: 'after' }))}
          <p>
            <code>useradd</code> で <code>rails</code> というユーザーを作り、<code>USER rails</code>{' '}
            と書くと、<code>/usr/local/bin</code>{' '}
            への書き込みは拒否されました。アプリのファイルは <code>COPY</code> の <code>--chown</code> で所有者を{' '}
            <code>rails</code> にしているので、書き込めます。
          </p>
          <p>
            Pumaが待ち受けるアドレスも変えました。第22章では <code>127.0.0.1</code>{' '}
            で待ち受けています。コンテナの中の <code>127.0.0.1</code>{' '}
            にはそのコンテナの中からしか接続できません。コンテナの中では <code>0.0.0.0</code>{' '}
            で待ち受け、どこからの接続を許可するかは、<code>docker run</code> の <code>-p</code>{' '}
            とセキュリティグループで決めます。
          </p>
          <Decision
            label="APIキーがイメージに残っていた"
            hint="会議室予約のアプリで、外部サービスのAPIキーがイメージのレイヤーに残っていました。イメージは3か月前から社内のレジストリにあり、社員20人と、開発を委託した会社の人が取得できます。最初に何をしますか。"
            options={[
              [
                'キーが入ったイメージをレジストリから削除する',
                '新しく取得されることは防げます。すでに取得した人のPCやサーバーには残っているので、キーはまだ使えます。キーを切り替えた後に削除します。',
                false,
              ],
              [
                '新しいキーを発行し、古いキーを無効にする',
                'どこにコピーが残っていても、古いキーは使えなくなります。先に無効にすると会議室の予約が止まるので、新しいキーで動くことを確認してから無効にします。その後、外部サービスの利用履歴に、心当たりのない利用がないかを調べます。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>3つのうち2つのコンテナが起動しない</h2>
          <p>
            小さなアプリに、<code>events</code>{' '}
            テーブルへカラムを追加するマイグレーションを加えました。マイグレーションはコンテナを起動するスクリプトで毎回実行します。
          </p>
          <CodeBlock title="bin/start_migrate" lang="sh" code={scriptMigrate.trim()} />
          <p>
            <code>set -e</code>{' '}
            は、途中のコマンドが失敗したら、そこでスクリプトを終える指定です。行の多いテーブルの代わりに、マイグレーションには12秒待つ処理を加えました。app01〜app03の代わりに3つのコンテナを同時に起動すると、2つがPumaを起動する前に終わりました。
          </p>
          <h3>マイグレーションの同時実行</h3>
          <p>
            Railsは1つのDBのマイグレーションを同時に1つしか実行しません。始める前にMySQLで名前の付いたロックを取得し、取得できなければ{' '}
            <code>ActiveRecord::ConcurrentMigrationError</code>{' '}
            を発生させます。1つのコンテナがカラムを追加している間、残りの2つはロックを取得できずに終わりました。どのコンテナがロックを取得するかは起動するたびに変わります。
          </p>
          <p>
            止まったコンテナを自動で起動し直す設定なら、マイグレーションが終わった後に起動できます。それまでは失敗を繰り返すので、時間のかかるマイグレーションでは、デプロイが失敗したと判定されることがあります。
          </p>
          {show('入れ替える前に1回だけ実行する', () => setPlace('once'))}
          <Shell
            title="新しいイメージでマイグレーションだけを実行する"
            code={'docker run --rm --env-file /etc/events/production.env events:3f9c2e1 bin/rails db:migrate'}
          />
          <p>
            イメージの名前の後にコマンドを書くと、<code>CMD</code>{' '}
            の代わりに実行します。マイグレーションが成功してから起動したので、3つのコンテナはすべてリクエストを処理できました。マイグレーションが失敗したら入れ替えを始めず、前のコンテナを動かしたまま原因を調べます。
          </p>
          <p>
            ECSでもコマンドだけを変えたコンテナを1回実行し、成功してから入れ替えを始められます。<code>rails new</code>{' '}
            が生成する <code>bin/docker-entrypoint</code> は、サーバーを起動するたびに <code>db:prepare</code>{' '}
            を実行します。未実行のマイグレーションも実行されるので、複数のコンテナを同時に起動するなら、この行を外します。
          </p>
          <h3>1つのイメージから動かすコンテナ</h3>
          <p>Webとジョブとマイグレーションには同じイメージを使い、起動するコマンドだけを変えます。</p>
          <Rows
            label="役割ごとのコマンドとコンテナの数"
            columns={['役割', 'コマンド', 'コンテナの数']}
            rows={[
              ['Web', 'bundle exec puma -C config/puma.rb', '3'],
              ['ジョブ', 'bundle exec sidekiq', '1'],
              ['マイグレーション', 'bin/rails db:migrate', 'デプロイのたびに1つ。終わったら削除する'],
            ]}
          />
          <p>
            1つのコンテナにPumaとSidekiqを両方入れると、片方だけを増やせず、Sidekiqの異常でPumaまで再起動することになります。役割ごとに分けます。
          </p>
          <h3>コンテナのメモリの上限</h3>
          <p>
            1つのコンテナがサーバーのメモリを使い切ると、同じサーバーで動くほかのコンテナまで強制終了されることがあります。そこで、コンテナごとに使えるメモリの上限を決めます。<code>docker run</code>{' '}
            では <code>--memory 1g</code>、ECSではタスク定義の <code>memory</code> で指定します。
          </p>
          <p>
            上限は、第65章でワーカーの数を決めたときと同じように、混雑した時間に測ったプロセスごとのメモリの合計から決めます。CSVの出力のように、一時的に増える分も足します。ワーカーを増やしたら、上限も計算し直します。
          </p>
          <p>
            上限を超えると、コンテナの中のプロセスが強制終了されます。Pumaのワーカーが選ばれた場合は、マスタープロセスが代わりのワーカーを起動するので、コンテナは止まらず、終了コードも残りません。気づけるように、コンテナのメモリの使用量も監視します。
          </p>
          <h3>入れ替えている間の互換性</h3>
          <p>
            コンテナを1つずつ入れ替える間は、前のバージョンと新しいバージョンが同じDBを使います。第70章と同じように、カラムの追加を先にデプロイし、使わなくなったカラムは後のデプロイで削除します。新しいコンテナには、第71章の{' '}
            <code>/ready</code> が200を返してからリクエストを送ります。
          </p>
          <p>
            問題が見つかったら、前のタグのイメージからコンテナを起動します。gemをインストールし直す必要がないので、すぐに戻せます。DBの変更と、送信したメールは元に戻りません。
          </p>
          <Decision
            label="1台で動かす備品管理アプリ"
            hint="社員30人が使う備品管理アプリを1つのコンテナで動かします。デプロイは夜に行い、1分ほど止めてもかまいません。担当者は1人です。マイグレーションをどこで実行しますか。"
            depends="デプロイの手順を減らすことと、失敗しても前のコンテナを動かし続けることの、どちらを優先するかで決めます。コンテナを2つ以上に増やす予定があるなら、別のコンテナで実行します。"
            options={[
              [
                'コンテナを起動するときに、毎回実行する',
                'コンテナは1つなので、同時に実行されません。デプロイの手順が減り、実行し忘れることもありません。マイグレーションが失敗すると新しいコンテナが起動しないので、前のイメージで起動し直す手順を用意しておきます。',
                true,
              ],
              [
                '入れ替える前に、別のコンテナで1回実行する',
                '失敗しても、前のコンテナは動いたままです。コンテナを2つに増やした後も同じ手順を使えます。デプロイの手順が1つ増えるので、スクリプトにまとめて実行し忘れを防ぎます。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>減る作業と残る作業</h2>
          <p>
            小さなアプリはコンテナで動きました。予約アプリを移行するかどうかは、今困っている作業が減るかで決めます。実習で「困っていること」と「移行した後の動かし方」を選ぶと、今の作業がどう変わるかを表示します。
          </p>
          <h3>移行した後の動かし方</h3>
          <p>
            KamalはSSHで接続したサーバーに、コンテナをデプロイするツールです。イメージを作ってレジストリに送り、サーバーごとに新しいコンテナを起動し、
            <code>GET /up</code> が200を返したら転送先を切り替えます。Rails 8.0以降で <code>--minimal</code>{' '}
            を付けずに作ったアプリには、最初から設定ファイルが入っています。
          </p>
          <p>
            ECSはコンテナを動かすAWSのサービスです。使うイメージ、CPU、メモリ、環境変数は、タスク定義に書きます。タスク定義から起動した1組のコンテナをタスクと呼びます。ECSは、タスクが止まると代わりを起動し、指定した数を保ちます。Fargateを選ぶと、EC2のサーバーを用意せずにタスクを動かせます。
          </p>
          <p>
            ECSのデプロイでは新しいタスクを起動し、ロードバランサーのヘルスチェックに成功してから前のタスクを止めます。新しいタスクの起動が続けて失敗したときに、前のバージョンへ自動で戻す設定もあります。設定しなければ起動を繰り返すので、有効にしておきます。
          </p>
          <Rows
            label="3つの動かし方の比較"
            columns={['動かし方', 'アプリを動かす場所', 'サーバーのOSの更新', '選ぶ場面']}
            rows={[
              ['CapistranoとEC2', 'サーバーに直接', '自分たちで行う', 'サーバーが数台で、追加と入れ替えが少ない'],
              ['KamalとEC2', 'サーバーの中のコンテナ', '自分たちで行う', 'サーバーを残したまま、Rubyの準備をなくしたい'],
              ['ECSとFargate', 'AWSが用意する場所', 'AWSが行う', '台数を頻繁に変える。AWSの設定を管理できる人がいる'],
            ]}
          />
          <p>
            Kubernetesもコンテナを複数のサーバーに配置し、止まったコンテナを起動し直すソフトウェアです。AWSではEKSというサービスで使えます。別のクラウドでも同じ書き方で設定できますが、Kubernetes自体のバージョンを更新する作業が加わります。EKSで標準サポートを受けられる期間は、1つのバージョンにつき14か月です。社内にKubernetesを運用するチームがあり、そこにアプリを置けるなら候補になります。予約アプリの3台のためだけに、自分たちで運用を始めるのは避けます。
          </p>
          <h3>移行しても残る失敗</h3>
          <p>
            第72章のデプロイで参加者に届いたメールは、締め切りの日付が誤っていました。コンテナで動かしても、同じメールが届きます。原因は動かす場所ではなく、アプリのコードだからです。新旧のバージョンが同じDBを使う間の対応も、受付開始の直後にDBへ集中する処理も残ります。
          </p>
          {show('デプロイの失敗をECSで比べる', () => setChoice({ trouble: 'deploy', way: 'ecs' }))}
          <h3>移行で増える作業</h3>
          <p>コンテナで動かすと、次の作業が加わります。</p>
          <ul>
            <li>
              イメージに入っているDebianのライブラリに脆弱性がないかを、レジストリのスキャン機能で調べる。ECRには、イメージを送るたびに調べる設定がある
            </li>
            <li>
              脆弱性が見つかったら、新しい <code>ruby:3.4.13-slim</code>{' '}
              を取得してイメージを作り直し、デプロイする。コードを変えない月もCIで定期的に作り直す。Rubyの新しいパッチバージョンが公開されたら、<code>FROM</code> のバージョンも上げる
            </li>
            <li>
              ECSとFargateではSSHで接続してログを読めない。ログと負荷の記録はCloudWatchなどに送っておく。コンテナの中でコマンドを実行するには、ECS
              Execという機能を有効にする
            </li>
            <li>レジストリからイメージを取得する権限と、アプリがS3を使う権限を、別々のIAMロールに分ける</li>
          </ul>
          <h3>予約アプリの場合</h3>
          <p>
            7月10日に、流星群の観測会の受付が始まります。直前に動かし方を変えると、問題が起きたときに、アプリの変更と動かし方の変更のどちらが原因かを切り分けにくくなります。受付が終わるまでは今の構成で動かします。
          </p>
          <p>その後に試すなら、問題が起きたときの影響が小さい順に進めます。</p>
          <ol>
            <li>CIでイメージを作り、コンテナの中でテストを実行する</li>
            <li>ステージングサーバーをコンテナで動かす</li>
            <li>job01のジョブを1種類だけ、コンテナに移す</li>
            <li>app03をコンテナに替え、エラーとレスポンスタイムをapp01、app02と比べる</li>
          </ol>
          <p>
            どの段階でも前の構成に戻せるようにしておきます。
          </p>
          <p>
            ECSに移すときの4番目は、進め方が変わります。今のターゲットグループにはEC2のサーバーを登録していて、Fargateのタスクは同じグループに入れられません。ECS用のターゲットグループを別に作り、ロードバランサーのルールで、EC2に95、ECSに5のように重みを付けてリクエストを分けます。
          </p>
          <p>
            ECSのタスクがすべて異常になっても、ALBは自動ではEC2だけに転送しません。エラーが増えたらECSの重みを0に戻します。この操作は移す前に1回試しておきます。重みで分けている間は、同じ人のリクエストがEC2とECSの両方に届くことがあります。セッション、アセット、アップロードしたファイルは、第71章と同じように、どちらからも使える場所に置きます。
          </p>
          <p>
            すべてのリクエストをECSに移した後も、EC2のサーバーを1週間残しておけば、重みを変えるだけで元に戻せます。残している間は料金も更新の作業も2つ分かかります。消す日は移す前に決めておきます。
          </p>
          <p>
            移行を提案するときは、サーバーの追加が1年に何回あり、毎回何時間かかったかを添えます。年に1回なら、移行するより、今の構成の準備を自動化するほうが作業は少なく済みます。
          </p>
          <Decision
            label="年に2回、注文が10倍になる"
            hint="2人のチームの通販アプリをEC2の1台で動かしています。困っているのは年に2回のセールで注文が10倍になることです。デプロイは週に3回で、失敗は半年に1回です。次のセールまで2か月あります。どちらから始めますか。"
            options={[
              [
                'ECSとFargateに移行し、セールの日だけコンテナを増やす',
                'コンテナの数は日時や負荷に合わせて変えられます。ただし、1台で動いていたアプリには、アップロードしたファイル、ログ、定期実行のように、先にサーバーの外へ移すものが残っています。困っているのは年に2回だけなので、2人のチームが2か月で移すには作業が多すぎます。',
                false,
              ],
              [
                'セールの日だけ、大きいサーバーに変える',
                '構成を変えずに済み、2か月後のセールに間に合います。サーバーの大きさを変える間は止まるので、前日の夜に行います。年に2回なら、変えた日の分だけ費用が増えます。DBの処理が原因で遅くなるなら、アプリのサーバーを大きくしても解決しません。先に、前回のセールでどこが遅くなったかを調べます。',
                true,
              ],
            ]}
          />
          <p>
            コンテナで動かしても、ロードバランサー、セキュリティグループ、DBの設定は残ります。次の章ではこれらの設定をファイルに書いて管理します。
          </p>
        </>
      </Reading>
    </>
  )
}
