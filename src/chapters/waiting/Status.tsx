import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import { Hint, Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion, Shell } from '../../components/code'
import { usePanel } from '../../components/Lab'
import { Decision, Rows } from '../../components/Workshop'
import { statusData, type Control } from '../../labs/waiting/status'
import {
  CaseLab,
  ControlLab,
  FileLab,
  LoadLab,
  type CaseView,
  type FileView,
  type LoadView,
} from './StatusLab'
import config from '../../../examples/status/puma.rb?raw'

const { permission } = statusData

export function Status({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [file, setFile] = useState<FileView>({ permission: 'default', account: 'report' })
  const [control, setControl] = useState<Control>('none')
  const [load, setLoad] = useState<LoadView>({ load: '4', moment: 'later' })
  const [trouble, setTrouble] = useState<CaseView>({ name: 'busy', cause: 'down' })
  return (
    <>
      <div className="server-panel" ref={panel} tabIndex={-1}>
        {tab === 0 ? (
          <FileLab view={file} select={setFile} />
        ) : tab === 1 ? (
          <ControlLab control={control} select={setControl} />
        ) : tab === 2 ? (
          <LoadLab view={load} select={setLoad} />
        ) : (
          <CaseLab view={trouble} select={setTrouble} />
        )}
      </div>
      <Reading id="53" tab={tab}>
        <>
          <h2>稼働中のPumaの設定と、操作できるユーザーを確認する</h2>
          <p>
            受付を開始する前に、<code>app01</code>{' '}
            のPumaを点検します。プロセスと待ち受けの調べ方は第20章で、サービスとして動かす方法は第21章で扱いました。本番環境ではワーカーが2つあるので、マスタープロセスとワーカーを分けて確認します。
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
            に表示されるプロセスの名前を上のように書き換えます。起動オプションはこの出力に残らないので、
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
            で、上のターミナルのコマンドを順番に実行してください。
          </p>
          {show('集計用のユーザーで試す', () => setFile({ permission: 'default', account: 'report' }))}
          <p>
            stateファイルは、すべてのユーザーが読める権限で作られました。<code>report</code>{' '}
            もトークンを読めたので、本番環境のPumaを停止できます。
          </p>
          {show('0o600 を指定した場合を試す', () => setFile({ permission: 'narrow', account: 'report' }))}
          <p>
            今度は読み取りが拒否され、Pumaは動き続けています。<code>deploy</code>{' '}
            ユーザーに切り替えると、同じコマンドを使えます。
          </p>
          <Hint>
            <code>state_permission</code>{' '}
            の権限が使われるのは、ファイルを新しく作るときです。古いstateファイルが <code>rw-r--r--</code>{' '}
            で残っていると、<code>state_permission</code> を追加して起動しても権限は変わりませんでした。先に{' '}
            <code>chmod 600</code> で変更します。
          </Hint>
          <Decision
            label="監視の担当者にも値を見せたい"
            hint="図書館の予約サイトで、監視の担当者から、Pumaの stats を見たいと依頼されました。どう対応しますか。"
            options={[
              [
                'stateファイルをすべてのユーザーが読める権限にする',
                'stats の値は見られます。ただし、同じトークンで停止と再起動も指示できるので、値を見るだけの担当者にもPumaを停止する権限を渡すことになります。',
              ],
              [
                'deploy ユーザーで stats だけを実行し、結果を渡す',
                '担当者が受け取るのは値だけです。定期的に実行して監視ツールに送信すれば、担当者がサーバーにログインする必要もありません。',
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
            で必要な項目だけを取り出します。ワーカーごとの値を確認するときは、次のように実行します。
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
              ],
              [
                '気づけない場合があるので、画面を開くリクエストも送り、ステータスコードと所要時間を調べる',
                '応答しない原因が何であっても気づけます。原因を調べるときに、pumactl の値を確認します。',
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
              ],
              [
                '処理中のリクエストが何を待っているかを調べる',
                'ログの処理時間と、第52章で使ったコネクションプールとMySQLの状態を確認します。外部のAPIのレスポンスを待つ時間が長ければスレッドを増やし、同じSQLに時間がかかっていればSQLを修正します。',
              ],
            ]}
          />
        </>
        <>
          <h2>プロセスは動いているのに、画面が開かない</h2>
          <p>
            <code>app01</code>{' '}
            の募集ページが開かないと連絡がありました。同じ症状になる原因は1つではないので、上の画面にサンプルを4つ用意しました。ターミナルで「例を実行」を順番に押し、コマンドの結果と一致する原因を選んでください。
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
            サンプル2は、第51章で調べたプリロードを無効にして起動しました。この設定のマスタープロセスは、ワーカーの準備が終わる前から待ち受けを始めます。接続を受け付けるのはワーカーなので、ワーカーが起動に失敗し続けると、接続は{' '}
            <code>Recv-Q</code> に残ります。起動できない理由はログに出ています。環境変数{' '}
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
                'すぐに再起動する',
                '画面は早く開くようになります。ただし、スレッドが空かなくなった理由の記録がなくなるので、同じことが起きたときに一から調べることになります。',
              ],
              [
                'ロードバランサーから外し、記録を保存してから再起動する',
                '新しいリクエストはもう1台が処理します。残る1台のスレッドに空きがあるかを先に確認します。',
              ],
            ]}
          />
          <p>
            原因が分かって設定やコードを修正しても、稼働中のPumaはまだ前の内容を使っています。修正した内容を反映する再起動の方法は、第54章で選びます。
          </p>
        </>
      </Reading>
    </>
  )
}
