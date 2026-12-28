import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import { Hint, Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion, Shell } from '../../components/code'
import { Panel, usePanel } from '../../components/Lab'
import { Decision, Rows } from '../../components/Workshop'
import { statusData, type Control } from '../../labs/waiting/status'
import {
  CaseLab,
  ControlLab,
  FileLab,
  LoadLab,
  WeatherLab,
  type CaseView,
  type FileView,
  type LoadView,
} from './StatusLab'
import { pickCall, weatherData, type CallMode } from '../../labs/waiting/weather'
import config from '../../../examples/status/puma.rb?raw'
import olderPuma from '../../../examples/unix_socket/records.json'
import before from '../../../examples/weather/before.rb?raw'
import limited from '../../../examples/weather/limited.rb?raw'
import circuitBreaker from '../../../examples/weather/circuit_breaker.rb?raw'
import breaker from '../../../examples/weather/breaker.rb?raw'

const { permission } = statusData

export function Status({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [file, setFile] = useState<FileView>({ permission: 'default', account: 'report' })
  const [control, setControl] = useState<Control>('none')
  const [load, setLoad] = useState<LoadView>({ load: '4', moment: 'later' })
  const [trouble, setTrouble] = useState<CaseView>({ name: 'busy', cause: 'down' })
  const [mode, setMode] = useState<CallMode>('before')
  return (
    <>
      <Panel ref={panel}>
        {tab === 0 ? (
          <FileLab view={file} select={setFile} />
        ) : tab === 1 ? (
          <ControlLab control={control} select={setControl} />
        ) : tab === 2 ? (
          <LoadLab view={load} select={setLoad} />
        ) : tab === 3 ? (
          <CaseLab view={trouble} select={setTrouble} />
        ) : (
          <WeatherLab mode={mode} select={setMode} />
        )}
      </Panel>
      <Reading id="67" tab={tab}>
        <>
          <h2>稼働中のPumaの設定と、操作できるユーザーを確認する</h2>
          <p>
            受付を開始する前に、<code>app01</code>{' '}
            のPumaを点検します。プロセスと待ち受けの調べ方は第22章で、サービスとして動かす方法は第23章で扱いました。本番環境ではワーカーが2つあるので、マスタープロセスとワーカーを分けて確認します。
          </p>
          <Shell title="ps の出力" lang="txt" code={permission.default.ps.output} />
          <p>
            <code>ps -eo user,pid,ppid,args</code> で表示したプロセスの一覧から、<code>grep '[p]uma'</code>{' '}
            でPumaの行だけを取り出しました。<code>[p]</code> と書くのは、<code>grep</code>{' '}
            自身の行を結果に含めないためです。
          </p>
          <p>
            左からユーザー名、PID、親プロセスのPID、コマンドです。マスタープロセスの行から、Pumaのバージョン、待ち受けているIPアドレスとポート、
            <code>tag</code>{' '}
            で付けた名前が分かります。ワーカーの行に出ている2101は、マスタープロセスのPIDです。マスタープロセスの親プロセスのPIDは1で、これはPumaを起動したsystemdのPIDです。
          </p>
          <h3>起動したときの設定を調べる</h3>
          <p>
            Pumaは起動すると、<code>ps</code>{' '}
            に表示されるプロセスの名前を、実習の出力のように書き換えます。起動オプションはこの出力に残らないので、
            <code>systemctl cat puma.service</code> で <code>ExecStart</code>{' '}
            を確認します。同じ項目を複数の場所で指定した場合は、起動オプション、<code>config/puma.rb</code>、
            <code>WEB_CONCURRENCY</code> などの環境変数の順に優先されます。
          </p>
          <CodeBlock title="config/puma.rb" lang="rb" code={extractRegion(config, 'base')} />
          <p>
            <code>stdout_redirect</code> にはPumaの出力とエラーを書き込むログファイルを指定します。最後の{' '}
            <code>true</code> は既存のログを消さずに追記する指定です。
          </p>
          <h3>そもそもstateファイルとは</h3>
          <p>
            <code>pumactl</code>{' '}
            は稼働中のPumaの状態を取得し、停止や再起動を指示するコマンドです。Pumaと一緒にインストールされます。操作の対象になるPumaを知るために、Pumaが起動時に書き出したstateファイルを読み込みます。読み込むファイルは <code>-S</code>{' '}
            で指定します。
          </p>
          <CodeBlock
            title="config/puma.rb（操作を受け付ける設定）"
            lang="rb"
            code={extractRegion(config, 'control')}
          />
          <p>
            stateファイルは <code>state_path</code>{' '}
            に指定した場所に作られます。PIDのほかに、操作を受け付けるコントロールサーバーの接続先とトークンが書かれています。トークンはPumaが起動時に生成する長い文字列です。トークンのない操作は、Pumaが拒否します。コントロールサーバーの設定は次の節で扱います。
          </p>
          <p>
            まず <code>state_permission</code> を書かずに起動しました。集計用のユーザー <code>report</code>{' '}
            で、実習のターミナルのコマンドを順番に実行してください。
          </p>
          {show('集計用のユーザーで試す', () => setFile({ permission: 'default', account: 'report' }))}
          <p>
            stateファイルは、すべてのユーザーが読める権限で作られました。<code>report</code>{' '}
            もトークンを読めたので、本番環境のPumaを停止できます。
          </p>
          <p>
            そこで <code>state_permission 0o600</code> を指定します。<code>0o600</code>{' '}
            は8進数の600を表すRubyの書き方です。3つの数字は左から所有者、グループ、その他のユーザーの権限で、6は読み取りと書き込みの許可、0は許可なしを表します。
          </p>
          {show('0o600 を指定した場合を試す', () => setFile({ permission: 'narrow', account: 'report' }))}
          <p>
            今度は読み取りが拒否され、Pumaは動き続けています。<code>deploy</code>{' '}
            ユーザーに切り替えると、同じコマンドを使えます。
          </p>
          <Hint>
            <code>state_permission</code>{' '}
            の権限が使われるのは、ファイルを新しく作るときです。古いstateファイルが <code>rw-r--r--</code>{' '}
            で残っていると、<code>state_permission</code> を追加して起動しても権限は変わりませんでした。先に <code>chmod 600 /srv/events/shared/puma.state</code>{' '}
            を実行し、残っているファイルの権限を変更します。
          </Hint>
          <Decision
            label="監視の担当者にも値を見せたい"
            hint="図書館の予約サイトで、監視の担当者から、Pumaの stats を見たいと依頼されました。どう対応しますか。"
            options={[
              [
                'deploy ユーザーで stats だけを実行し、結果を渡す',
                '担当者が受け取るのは値だけです。定期的に実行して監視ツールに送信すれば、担当者がサーバーにログインする必要もありません。',
                true,
              ],
              [
                'stateファイルをすべてのユーザーが読める権限にする',
                'stats の値は見られます。ただし、同じトークンで停止と再起動も指示できるので、値を見るだけの担当者にもPumaを停止する権限を渡すことになります。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>status は使えるのに、stats が使えない</h2>
          <p>
            stateファイルの設定だけを書いて起動し、<code>pumactl</code> の <code>status</code> と{' '}
            <code>stats</code> を実行しました。
          </p>
          {show('stateファイルだけを設定した場合を見る', () => setControl('none'))}
          <p>
            <code>status</code> はPIDのプロセスがあるかを確認するだけなので使えます。<code>stats</code>{' '}
            で取得する値はPumaのメモリの中にあるので、Pumaに問い合わせる必要があります。
          </p>
          <h3>コントロールサーバーを有効にする</h3>
          <p>
            <code>activate_control_app</code>{' '}
            を書くと、Pumaはユーザーのリクエストとは別に、操作を受け付けるコントロールサーバーを起動します。接続先を{' '}
            <code>unix://</code>{' '}
            で始めると、ソケットがファイルとして作られ、同じサーバーの中からだけ接続できます。
          </p>
          {show('コントロールサーバーだけを設定した場合を見る', () => setControl('url'))}
          <p>
            stateファイルを作っていないので、<code>pumactl</code> には <code>-F</code>{' '}
            で設定ファイルを指定しました。接続はできましたが、<code>stats</code>{' '}
            はエラーになりました。トークンは設定ファイルを読み込むたびに新しく生成されます。
            <code>pumactl</code>{' '}
            が設定ファイルを読み込んだときのトークンは、稼働中のPumaのトークンと一致しません。
          </p>
          {show('stateファイルも設定した場合を見る', () => setControl('both'))}
          <p>
            stateファイルから同じトークンを読み取れたので、JSONが返ってきました。長い1行なので、JSONを扱うコマンドの{' '}
            <code>jq</code>{' '}
            で必要な項目だけを取り出します。<code>jq</code>{' '}
            が入っていないサーバーでは、先にインストールします。ワーカーごとの値を確認するときは、
            <code>/srv/events/current</code> で次のように実行します。
          </p>
          <Shell
            title="ワーカーごとの値を取り出す"
            code={
              "bundle exec pumactl -S /srv/events/shared/puma.state stats |\n  tail -n 1 | jq '.worker_status[] | {index, booted, last_status}'"
            }
          />
          <p>
            <code>pumactl</code> の出力の1行目はJSONではないので、<code>tail -n 1</code> で最後の行だけを{' '}
            <code>jq</code> に渡します。<code>.worker_status[]</code> でワーカーを1つずつ取り出し、
            <code>{'{ }'}</code> の中に表示する項目を書きます。
          </p>
          <h3>「Puma is started」で分かること</h3>
          <p>
            3つの設定のどれでも、<code>status</code>{' '}
            の表示は同じでした。確認しているのは、PIDのプロセスがあるか、コントロールサーバーに接続できるかのどちらかです。ワーカーがリクエストを処理できるかは調べていません。
          </p>
          <Decision
            label="Pumaの監視に使うコマンド"
            hint="倉庫の在庫システムで、1分ごとに pumactl status を実行し、失敗したら通知する案が出ました。画面が開かないことに気づけますか。"
            options={[
              [
                '気づけるので、この案で始める',
                'マスタープロセスが終了すれば気づけます。ワーカーのスレッドがすべて使用中のときも「Puma is started」と表示されるので、画面が開かなくても通知されません。',
                false,
              ],
              [
                '気づけない場合があるので、画面を開くリクエストも送り、ステータスコードと所要時間を調べる',
                '応答しない原因が何であっても気づけます。原因を調べるときに、pumactl の値を確認します。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>スレッドの空きと待ちを、ワーカーごとに確認する</h2>
          <p>
            ワーカーごとのスレッドとリクエストの数は、<code>stats</code> の <code>last_status</code>{' '}
            に入っています。1件に9秒かかるリクエストを同時に送り、値がどう変わるかを調べます。
          </p>
          {show('4件を送った場合を見る', () => setLoad({ load: '4', moment: 'later' }))}
          <p>両方のワーカーが2件ずつ処理し、空いているスレッドが3本ずつ残っています。</p>
          <Rows
            label="last_status の項目"
            columns={['項目', '意味']}
            rows={[
              ['max_threads', 'そのワーカーで動かせるスレッドの上限'],
              ['pool_capacity', 'すぐに処理を始められるリクエストの数'],
              ['backlog', '受け付けた後、スレッドの空きを待っているリクエストの数'],
              ['busy_threads', '処理中のリクエストの数と backlog の合計'],
            ]}
          />
          <p>
            <code>pool_capacity</code> が0のとき、次に届くリクエストはスレッドの空きを待ちます。
            <code>busy_threads</code> は待っているリクエストも数えるので、<code>max_threads</code>{' '}
            より大きくなることがあります。
          </p>
          <h3>もう一方のワーカーには空きがある</h3>
          <p>スレッドは合計10本です。同じ数の10件を送っても、すべてがすぐに処理されるとは限りません。</p>
          {show('10件を送った場合を見る', () => setLoad({ load: '10', moment: 'later' }))}
          <p>
            ワーカーへの振り分けは毎回変わります。この記録ではワーカー0に6件、ワーカー1に4件が届きました。ワーカー0のキューで待っている1件は、ワーカー1に空きがあっても移れません。スレッドの合計とリクエストの件数だけを比べても、この待ちに気づけません。
          </p>
          <p>14件を送ると、両方のワーカーで待ちが発生します。</p>
          {show('14件を送った場合を見る', () => setLoad({ load: '14', moment: 'later' }))}
          <p>10本のスレッドがすべて使用中になり、合わせて4件が空きを待っています。</p>
          <h3>送信直後の値は古い</h3>
          <p>
            14件を処理している最中でも、送信から0.5秒後に <code>stats</code>{' '}
            を実行すると、処理中も待ちも0と表示されます。
          </p>
          {show('送信から0.5秒後の値を見る', () => setLoad({ load: '14', moment: 'soon' }))}
          <p>
            ワーカーは5秒ごとに自分の状態をマスタープロセスに送ります。<code>stats</code>{' '}
            が返すのは、マスタープロセスが最後に受け取った値です。いつの値かは <code>last_checkin</code>{' '}
            の時刻で分かります。短い混雑を見逃さないように、続けて何度か実行します。
          </p>
          <Decision
            label="スレッドを増やすか"
            hint="病院の受付システムで stats を1分間に6回実行しました。毎回、2つのワーカーとも pool_capacity が0、backlog が3から5です。何から始めますか。"
            options={[
              [
                'threads を2倍にする',
                '待っているリクエストも処理が始まります。ただし、スレッドが空かない理由がDBのコネクション待ちやロック待ちなら、待つ場所が移るだけです。',
                false,
              ],
              [
                '処理中のリクエストが何を待っているかを調べる',
                'ログの処理時間と、第66章で使ったコネクションプールとMySQLの状態を確認します。外部のAPIのレスポンスを待つ時間が長ければスレッドを増やし、同じSQLに時間がかかっていればSQLを修正します。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>プロセスは動いているのに、画面が開かない</h2>
          <p>
            <code>app01</code>{' '}
            の募集ページが開かないと連絡がありました。同じ症状になる原因は1つではないので、実習にサンプルを4つ用意しました。ターミナルで「例を実行」を順番に押し、コマンドの結果と一致する原因を選んでください。
          </p>
          {show('サンプル1を調べる', () => setTrouble({ name: 'busy', cause: 'down' }))}
          <p>
            <code>systemctl</code> は <code>active</code>、<code>pumactl status</code> は「Puma is
            started」です。それでも <code>curl</code> は2秒待ってタイムアウトしました。
          </p>
          <h3>コマンドごとに、分かることが違う</h3>
          <p>
            1つのコマンドの結果が正常でも、Pumaがレスポンスを返せるとは限りません。それぞれのコマンドで分かる範囲を区別します。
          </p>
          <Rows
            label="コマンドで分かること"
            columns={['コマンド', '分かること', '分からないこと']}
            rows={[
              ['ps、systemctl', 'プロセスがあるか', '実際に待ち受けているか、応答できるか'],
              ['ss', '待ち受けているポートと、accept待ちの接続の数', '接続を受け付けた後の処理'],
              ['pumactl status', 'コントロールサーバーに接続できるか', 'ワーカーが応答できるか'],
              ['pumactl stats', 'ワーカーごとの起動、空き、待ち', '何の処理でスレッドが空かないか'],
              ['curl', 'レスポンスが返るか、何秒かかるか', '返らない理由'],
            ]}
          />
          <h3>待つ場所は2つある</h3>
          <p>
            サンプル1とサンプル2では、どちらも接続はできるのに <code>curl</code> がタイムアウトします。
            <code>ss</code> の <code>Recv-Q</code> はaccept待ちの接続の数、<code>stats</code> の{' '}
            <code>backlog</code> はスレッドの空きを待っているリクエストの数です。2つの値を比べてください。
          </p>
          {show('サンプル2を調べる', () => setTrouble({ name: 'boot', cause: 'busy' }))}
          <p>
            サンプル2は、第65章で調べたプリロードを無効にして起動しました。この設定のマスタープロセスは、ワーカーの準備が終わる前から待ち受けを始めます。接続を受け付けるのはワーカーなので、ワーカーが起動に失敗し続けると、接続は{' '}
            <code>Recv-Q</code> に残ります。起動できない理由はログに出ています。第66章の会員サービスのURLを指定する環境変数{' '}
            <code>MEMBER_SERVICE_URL</code> が見つかりませんでした。
          </p>
          <p>
            プリロードが有効なら、同じ例外はマスタープロセスで発生します。待ち受けを始める前に終了するので、<code>ps</code>{' '}
            にPumaの行は表示されません。
          </p>
          <p>
            サンプル1の <code>Recv-Q</code> は0です。Pumaは接続をすべて受け付けていて、リクエストが{' '}
            <code>backlog</code> でスレッドの空きを待っています。
          </p>
          <h3>Puma 6までは待つ場所が違う</h3>
          <p>
            ここまでの結果はPuma 7.2.0のものです。Puma 6までは、空いているスレッドがなくなると新しい接続を受け付けません。前の節と同じ14件を2つのバージョンに送り、待っている4件がどこに数えられるかを比べました。
          </p>
          <Rows
            label="14件を送ったときに、待っている4件が数えられた場所"
            columns={['Pumaのバージョン', 'ss の Recv-Q', 'stats の backlog（2つのワーカーの合計）']}
            rows={olderPuma.queue.toReversed().map((q) => [
              q.puma,
              q.ss.split('\n')[1].split(/\s+/)[1],
              String(q.workers.reduce((sum, w) => sum + w.backlog, 0)),
            ])}
          />
          <p>
            <code>pool_capacity</code>{' '}
            はどちらも0です。Puma 6までのアプリでは、<code>backlog</code>{' '}
            が0でも、待っているリクエストがないとは判断できません。<code>pool_capacity</code> が0なら、
            <code>Recv-Q</code> も確認してください。
          </p>
          <h3>原因ごとの次の作業</h3>
          <p>
            サンプル3とサンプル4は、どちらも接続に失敗します。<code>ps</code> と <code>ss</code>{' '}
            の結果を比べて区別してください。
          </p>
          {show('サンプル3を調べる', () => setTrouble({ name: 'port', cause: 'down' }))}
          <p>
            プロセスはありますが、待ち受けているのは9293番ポートです。Nginxの転送先の9292番ポートで待ち受けているプロセスはありません。
          </p>
          <Rows
            label="原因と次の作業"
            columns={['原因', '判断に使う結果', '次の作業']}
            rows={[
              ['Pumaが停止している', 'ps に行がない', 'journalctl で終了した理由を調べる'],
              ['ポートが違う', 'ss のポートが、Nginxの転送先と違う', 'Pumaの bind とNginxの設定をそろえる'],
              ['ワーカーが起動できない', 'booted が false', 'Pumaのログで最初の例外を確認する'],
              ['スレッドがすべて使用中', 'pool_capacity が0', '処理中のリクエストが待っているものを調べる'],
            ]}
          />
          <p>
            スレッドがすべて使用中のワーカーは、待っていても自動では再起動されません。リクエストを処理するスレッドとは別のスレッドが、マスタープロセスに状態を送り続けているからです。
            <code>worker_timeout</code> は、この連絡が途絶えたワーカーを再起動するまでの秒数です。
          </p>
          <h3>再起動する前に保存するもの</h3>
          <p>
            再起動すると、今の空きと待ちの値は消えます。先に <code>stats</code> と <code>ss</code>{' '}
            の出力、処理中だったリクエストのログを保存します。再起動で画面が開いても、同じリクエストが続けばまたスレッドが空かなくなります。
          </p>
          <Decision
            label="1台だけ応答しない"
            hint="会議室の予約サイトは2台で動いています。1台だけ curl がタイムアウトし、stats は pool_capacity が0、backlog が増え続けています。最初に何をしますか。"
            options={[
              [
                'ロードバランサーから外し、記録を保存してから再起動する',
                '新しいリクエストはもう1台が処理します。残る1台のスレッドに空きがあるかを先に確認します。',
                true,
              ],
              [
                'すぐに再起動する',
                '画面は早く開くようになります。ただし、スレッドが空かなくなった理由の記録がなくなるので、同じことが起きたときに一から調べることになります。',
                false,
              ],
            ]}
          />
          <p>
            スレッドがすべて使用中になる原因は、アプリの外にあることもあります。次の節で、外部サービスの遅れを例にして調べます。
          </p>
        </>
        <>
          <h2>天気予報の遅れで、申し込みまでできなくなった</h2>
          <p>
            天体観測会の参加者から、当日の天気も募集ページで確認したいという要望が届きました。そこで、外部の天気予報サービスから予報を取得して表示しました。募集ページを開くたびに、次の{' '}
            <code>fetch</code> を呼び出します。
          </p>
          <CodeBlock title="app/models/weather_forecast.rb" lang="rb" code={extractRegion(before, 'forecast')} />
          <p>
            1週間後、募集ページも申し込みの画面も開かなくなりました。<code>stats</code>{' '}
            の結果は前の節のサンプル1と同じで、<code>pool_capacity</code> が0、<code>backlog</code>{' '}
            が増え続けています。
          </p>
          <h3>スレッドが何を待っているかを調べる</h3>
          <p>
            スレッドが実行中のメソッドは、<code>pumactl thread-backtraces</code>{' '}
            で確認できます。ステージング環境で同じ状態にして実行し、1本のスレッドの結果から、通信とアプリのコードに関係する行を取り出しました。
          </p>
          <Shell
            title="1本のスレッドのバックトレース（抜粋）"
            lang="txt"
            code={weatherData.threads_doing.single[0].join('\n')}
          />
          <p>
            下から順に読むと、<code>WeatherForecast.fetch</code>{' '}
            が天気予報サービスにリクエストを送信し、レスポンスの最初の行が届くのを待っていると分かります。残りの4本も同じ行で待っていました。天気予報サービスはレスポンスを返すまでに8秒かかる状態になっていました。
          </p>
          <Hint>
            <code>thread-backtraces</code>{' '}
            で分かるのは、コマンドを受け取ったプロセスのスレッドだけです。ワーカーを使う設定ではマスタープロセスのスレッドしか表示されません。ステージング環境では{' '}
            <code>workers 0</code> にして調べました。本番環境のワーカーを調べる場合は、<code>sigdump</code>{' '}
            というgemを使う方法があります。先に組み込んでおくと、<code>kill -CONT</code>{' '}
            でシグナルを送ったワーカーが、すべてのスレッドのバックトレースをファイルに書き出します。
          </Hint>
          <p>
            スレッドが5本のPumaに、募集ページを1秒に8件、申し込みを1秒に2件の割合で6秒間送り、どのスレッドが何を処理していたかを記録しました。
          </p>
          {show('待つ時間に上限がない場合を見る', () => setMode('before'))}
          <p>
            最初の1秒で、5本のスレッドはすべて天気予報を待つ状態になりました。申し込みの処理では天気予報サービスを呼び出しませんが、空いているスレッドがなければ始まりません。1つのサービスの遅れが、それを使わない機能にまで広がりました。このような障害の広がりを、カスケード障害と呼びます。
          </p>
          <h3>待つ時間の上限を決める</h3>
          <p>
            第57章で見たように、<code>Net::HTTP</code>{' '}
            は何も指定しなければレスポンスを60秒待ちます。外部サービスを呼び出すときは、待つ時間の上限を必ず指定します。
          </p>
          <CodeBlock title="app/models/weather_forecast.rb" lang="rb" code={extractRegion(limited, 'forecast')} />
          <p>
            <code>open_timeout</code> は接続できるまで、<code>read_timeout</code>{' '}
            は次のデータが届くまでの上限の秒数です。<code>max_retries</code>{' '}
            はGETなどのリクエストに失敗したときに自動でリトライする回数で、デフォルトは1回です。
            <code>read_timeout</code> だけを1秒にして試すと、リトライでも1秒待つので、例外が発生するまでに
            {weatherData.retried[0].toFixed()}
            秒かかりました。募集ページではリトライしないように、0を指定します。
          </p>
          <p>
            <code>ERRORS</code>{' '}
            には、天気予報サービスに問題があるときに発生する例外を並べました。順に、タイムアウト、接続の拒否など、名前解決の失敗、通信の切断、TLSの接続の失敗、200番台以外のステータスコードです。
            <code>rescue *ERRORS</code> の <code>*</code>{' '}
            は配列の中身を1つずつ並べて書くのと同じ意味になります。
          </p>
          <p>
            予報がなくても申し込みはできるので、例外を受け取ったら <code>nil</code>{' '}
            を返し、募集ページには「予報を表示できません」と表示します。<code>nil</code>{' '}
            を返すだけでは予報を表示できていないことに気づけないので、本番環境では受け取った例外をログにも出力します。
          </p>
          {show('1秒でタイムアウトする場合を見る', () => setMode('limited'))}
          <p>
            申し込みは12件とも返りましたが、待ち時間は少しずつ長くなり、最も長く待った人は
            {(pickCall('limited').booking.longest / 1000).toFixed(1)}
            秒待ちました。募集ページが1秒に8件届き、1件がスレッドを1秒間使うと、同時に8本のスレッドが必要です。5本では足りないので、天気予報サービスの遅れが続く限り、待つリクエストは増えていきます。
          </p>
          <h3>失敗が続いたら、呼び出しをやめる</h3>
          <p>
            天気予報サービスの遅れが続いている間は、何度呼び出しても1秒待って失敗するだけです。失敗が続いたらしばらく呼び出しをやめ、すぐに「予報を表示できません」と表示すれば、スレッドを待たせずに済みます。この仕組みをサーキットブレーカーと呼びます。
          </p>
          <CodeBlock title="app/models/circuit_breaker.rb" lang="rb" code={extractRegion(circuitBreaker, 'breaker')} />
          <p>
            <code>call</code> は渡されたブロックを <code>yield</code> で実行し、失敗した回数を{' '}
            <code>@failures</code> に数えます。<code>limit</code> 回続けて失敗すると、次に呼び出してよい時刻を{' '}
            <code>@retry_at</code>{' '}
            に保存します。その時刻になるまではブロックを実行せず、例外 <code>Open</code> を発生させます。
          </p>
          <p>
            <code>now</code>{' '}
            が返すのは、サーバーが起動してからの秒数のように、増え続ける値です。<code>Time.now</code>{' '}
            と違って時刻合わせの影響を受けないので、経過した時間を調べる処理に使います。
          </p>
          <p>
            <code>@failures</code> と <code>@retry_at</code>{' '}
            は、複数のスレッドが同時に読み書きします。そこで、第41章で説明した <code>Mutex</code> の{' '}
            <code>synchronize</code>{' '}
            で囲み、1つずつ実行します。<code>next</code>{' '}
            の後に書いた値はブロックの戻り値になり、<code>synchronize</code>{' '}
            はその値をそのまま返します。天気予報サービスを呼び出す <code>yield</code>{' '}
            は囲みません。囲むと、呼び出しが終わるまで、ほかのスレッドも待つことになるからです。
          </p>
          <CodeBlock
            title="app/models/weather_forecast.rb（変更した部分）"
            lang="rb"
            code={extractRegion(breaker, 'forecast')}
          />
          <p>
            <code>BREAKER</code>{' '}
            は定数なので、同じプロセスのスレッドは同じサーキットブレーカーを使い、失敗した回数を一緒に数えます。サーキットブレーカーの状態は3つです。電気の回路にならった呼び方で、「クローズ」は回路が閉じて電流が流れる状態、つまり呼び出せる状態を表します。
          </p>
          <Rows
            label="サーキットブレーカーの状態"
            columns={['状態', '呼び出し', '次の状態']}
            rows={[
              ['クローズ', 'いつもどおり呼び出す', '3回続けて失敗したら、オープンにする'],
              ['オープン', '呼び出さずに、すぐに例外を発生させる', '30秒たったら、ハーフオープンにする'],
              [
                'ハーフオープン',
                '1件だけ呼び出し、復旧したかを確かめる',
                '成功したらクローズに、失敗したらオープンにする',
              ],
            ]}
          />
          {show('サーキットブレーカーを使った場合を見る', () => setMode('breaker'))}
          <p>
            天気予報サービスを呼び出したのは、最初の{pickCall('breaker').called}
            回だけです。その後は募集ページも申し込みも待たずに処理できました。3回で止まらなかったのは、3回目が失敗したとき、ほかのスレッドがすでに呼び出しを始めていたからです。
          </p>
          <p>
            このコードは失敗した回数をプロセスごとに数えます。サーバーやワーカーを増やすと、それぞれのプロセスが自分で3回失敗するまで呼び出しを続けます。Stoplightというgemを使うと、回数をRedisに保存して複数のプロセスで共有し、状態が変わったことをログに出力できます。
          </p>
          <h3>画面を表示するときに呼び出さない</h3>
          <p>
            天気予報は誰が開いても同じ内容で、1時間前に取得したものでも困りません。このようなデータは第59章の定期実行で取得してテーブルに保存し、募集ページでは保存した予報を表示します。募集ページを開いた人が外部サービスを待つことはなくなり、天気予報サービスが止まっている間も、前回の予報を表示できます。
          </p>
          <Rows
            label="外部サービスの遅れへの対策"
            columns={['対策', '向いている処理', '残る問題']}
            rows={[
              [
                'ジョブで取得して保存する',
                '全員に同じ内容を表示する。少し古くてもよい',
                '取得に失敗し続けると古い内容になるので、取得した時刻も表示する',
              ],
              [
                'タイムアウト',
                '外部サービスを呼び出すすべての処理',
                '呼び出しが多いと、短い上限でもスレッドが足りなくなる',
              ],
              [
                'サーキットブレーカー',
                'その場の結果が必要で、呼び出しが多い処理',
                '呼び出しをやめている間に、代わりに何を表示するかを決める必要がある',
              ],
            ]}
          />
          <p>
            決済のように、省略すると目的を果たせない処理では、「今は支払いを受け付けられません」と表示し、入力した内容を残します。第58章で確認したように、タイムアウトした決済は成功している場合もあります。
          </p>
          <p>
            Pumaには、1件のリクエストにかかる時間の上限を決める設定がありません。上限を付ける <code>rack-timeout</code>{' '}
            というgemはありますが、上限を過ぎると処理の途中で例外を発生させます。どの行で止まるかは選べません。第35章の <code>ensure</code>{' '}
            に書いた後片付けの途中で止まると、残りの行は実行されず、中途半端な状態が残るおそれがあります。先に、外部サービスの呼び出しにはこの節のタイムアウトを、SQLには第66章の{' '}
            <code>max_execution_time</code>{' '}
            を設定します。それでも終わらないリクエストを止める最後の手段として使います。
          </p>
          <Decision
            label="送料を取得できないとき"
            hint="通販サイトの注文画面は配送会社のAPIから送料を取得しています。APIのレスポンスに10秒かかる日があり、その間は商品ページも開かなくなります。最初に何をしますか。"
            options={[
              [
                'APIを待つ時間の上限を決め、取得できないときの表示を担当者と相談する',
                '商品ページへの影響を先に止められます。送料を後で連絡することにして注文を受け付けるのか、注文を受け付けないのかは業務の判断なので、担当者と決めます。',
                true,
              ],
              [
                'Pumaのスレッドを2倍に増やす',
                '増やしたスレッドも同じAPIを10秒待ちます。注文が続けばまた足りなくなり、DBのコネクションとメモリの使用量も増えます。',
                false,
              ],
            ]}
          />
          <p>
            原因が分かって設定やコードを修正しても、稼働中のPumaはまだ前の内容を使っています。修正した内容を反映する再起動の方法は、第68章で選びます。
          </p>
        </>
      </Reading>
    </>
  )
}
