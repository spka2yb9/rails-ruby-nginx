import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import { Hint, Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion, Shell } from '../../components/code'
import { Panel, usePanel } from '../../components/Lab'
import { Decision, Rows } from '../../components/Workshop'
import { checks, freshRows, levelRows, logRows, matrix, requestRows, resourceRows, type Fix, type Host, type Scene } from '../../labs/incident/server'
import { countOf, cpus, loadOf, mean, type State } from '../../labs/incident/load'
import { CauseLab, ConsoleLab, FixLab, LoadLab, ScriptLab, StaleLab, type CauseView, type StaleView } from './ServerLab'
import map from '../../../examples/full_disk/venue_map.rb?raw'
import clearLog from '../../../examples/full_disk/clear_log.sh?raw'
import saveLog from '../../../examples/full_disk/save_log.sh?raw'
import rotated from '../../../examples/log_rotation/records.json'
import rotation from '../../../examples/log_rotation/events?raw'

const copied = rotated.runs.find((run) => run.name === 'copytruncate')!

export function Server({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [host, setHost] = useState<Host>('app02')
  const [fix, setFix] = useState<Fix>('restart')
  const [load, setLoad] = useState<State>('idle')
  const [cause, setCause] = useState<CauseView>({ cause: 'disk', check: 'disk' })
  const [stale, setStale] = useState<StaleView>({ kase: 'current', step: 'none' })
  const [scene, setScene] = useState<Scene>('full')
  return (
    <>
      <Panel ref={panel}>
        {tab === 0 ? (
          <ConsoleLab host={host} select={setHost} />
        ) : tab === 1 ? (
          <FixLab fix={fix} select={setFix} />
        ) : tab === 2 ? (
          <LoadLab state={load} select={setLoad} />
        ) : tab === 3 ? (
          <CauseLab view={cause} select={setCause} />
        ) : tab === 4 ? (
          <StaleLab view={stale} select={setStale} />
        ) : (
          <ScriptLab scene={scene} select={setScene} />
        )}
      </Panel>
      <Reading id="86" tab={tab}>
        <>
          <h2>CPUもメモリも余っているのに、500が返る</h2>
          <p>
            12時26分、調査担当は転送先から外した <code>app02</code> にログインしました。<code>/ready</code>{' '}
            は正常なレスポンスを返しているので、Pumaは動いていて、データベースにも接続できています。失敗するのは完了画面だけで、理由はまだ分かっていません。
          </p>
          <p>
            Pumaを再起動したりファイルを削除したりすると、エラーが起きているときの状態は変わります。最初は状態を表示するだけのコマンドを使います。実習の「例を実行」を押すと、調査担当が使ったコマンドとその結果が、実行した順に表示されます。
          </p>
          <h3>CPU、メモリ、ディスクを順に調べる</h3>
          <p>
            サーバーが処理に使うCPU、メモリ、ディスクなどを、まとめてリソースと呼びます。どれか1つでも足りなくなると、ほかに余裕があっても、処理が遅くなったり失敗したりします。<code>app02</code>{' '}
            では次の5つを調べました。
          </p>
          <Rows label="app02のリソースを調べた結果" columns={['調べること', 'コマンド', 'app02の結果']} rows={resourceRows()} />
          <p>
            手がかりになったのは <code>production.log</code> です。最後の記録は11時52分でした。12時以降も <code>app02</code>{' '}
            にはリクエストが届いていたのに、Railsのログには1件も残っていません。
          </p>
          <p>
            Rubyの <code>Logger</code>{' '}
            はファイルに書き込めなくても例外を発生させず、標準エラー出力に警告を出します。systemdで動かしているPumaの標準エラー出力は、第23章で見たジャーナルに記録されます。<code>journalctl</code> で{' '}
            <code>puma.service</code> のログを表示すると、<code>No space left on device</code>{' '}
            という警告が続いていました。書き込み先のディスクに空き容量がないことを表すエラーです。
          </p>
          <p>
            ディスクごとの使用率は <code>df</code> で調べます。12時31分、<code>/srv</code>{' '}
            の使用率が100%になっていることが分かりました。<code>/</code> は別のディスクで、20GBの空きがあります。
          </p>
          <h3>正常なサーバーと比べる</h3>
          <p>
            <code>du</code> はディレクトリごとの使用量を表示するコマンドです。<code>/srv/events/shared</code> の中では、<code>log</code>{' '}
            が2.5GBで一番多く使っています。ふだんの大きさを知らなければ、これが多すぎるのかを判断できません。正常に動いている{' '}
            <code>app01</code> でも、同じコマンドを実行します。
          </p>
          {show('app01で調べる', () => setHost('app01'))}
          <p>
            もう一度「例を実行」を順に押して、<code>du</code> の結果まで進めてください。<code>app01</code> の <code>log</code>{' '}
            は1.7GBです。その次の <code>ls</code> では、日付ごとに分けたログが表示されます。<code>production.log.1</code>{' '}
            が前の日のログで、番号が大きいほど古い日のログです。ファイルの大きさを <code>app02</code> と並べます。
          </p>
          <Rows label="1日分の production.log の大きさ" columns={['ログの日付', 'app01', 'app02']} rows={logRows()} />
          <p>
            <code>app01</code> のログは1日に120MBです。<code>app02</code> では7月7日から増え、8日と9日は3倍以上になっています。
          </p>
          <p>
            7月7日の作業記録には、地図の設定を調べるため、18時40分に <code>app02</code> だけ <code>RAILS_LOG_LEVEL</code> を{' '}
            <code>debug</code> に変えたとありました。元に戻した記録はありません。
          </p>
          <p>
            <code>RAILS_LOG_LEVEL</code>{' '}
            は、どの種類のログまで出力するか（ログレベル）を決める環境変数です。本番環境ではふだん <code>info</code> にしていて、
            <code>debug</code> にすると出力が増えます。Rails 7.1から、<code>rails new</code> で作った{' '}
            <code>config/environments/production.rb</code>{' '}
            がこの値を読むようになりました。それより前に作ったアプリでは、<code>config.log_level</code> に値が直接書かれています。
          </p>
          <h3>完了画面だけが500になった理由</h3>
          <p>
            容量の小さい使い捨ての環境で予約アプリケーションを動かし、空きがあるときと、使用率が100%のときのステータスコードを比べました。
          </p>
          <Rows
            label="空き容量がある場合とない場合のステータスコード"
            columns={['リクエスト', '処理の内容', '空きあり', '使用率100%']}
            rows={requestRows()}
          />
          <p>
            予約は <code>db01</code> のMySQLに保存されるので、<code>app02</code>{' '}
            に空きがなくても申し込みは成功します。ログを書き込めないこともレスポンスには影響しません。完了画面だけは会場の地図の画像を{' '}
            <code>/srv</code> に保存していました。
          </p>
          <CodeBlock title="app/models/venue_map.rb" lang="rb" code={extractRegion(map, 'map')} />
          <p>
            <code>ActiveSupport::Cache::FileStore</code> はキャッシュをファイルに保存するRailsのクラスです。<code>fetch</code>{' '}
            は第82章と同じように、保存済みの画像があればその内容を返し、なければブロックを実行して結果を保存します。ブロックの中の{' '}
            <code>MapService.fetch</code> は、地図サービスから画像を取得するメソッドです。<code>data_url</code>{' '}
            は画像を、HTMLの中に直接書ける文字列に変換して返します。
          </p>
          <p>
            流星群の観測会の地図は、12時に完了画面が開かれるまで、どのサーバーにも保存されていませんでした。<code>app01</code> と{' '}
            <code>app03</code> は最初に表示したときに画像を保存しています。<code>app02</code>{' '}
            では空き容量がないので、完了画面を開くたびに保存に失敗し、空き容量の不足を表す例外 <code>Errno::ENOSPC</code> が発生しました。
          </p>
          <p>
            この例外も <code>production.log</code>{' '}
            には残っていません。Railsのログに何もなくても、例外が発生していないとは限りません。ジャーナルや、別のディスクにあるNginxのログも確認します。
          </p>
          <Hint>
            空き容量があるのに <code>No space left on device</code> が出るときは、<code>df -i</code>{' '}
            でinodeの使用率を調べます。inodeはファイルごとの所有者や権限などを保存するデータです。小さなファイルを大量に作ってinodeを使い切ると、新しいファイルを作れません。
          </Hint>
          <Decision
            label="CSVの出力だけが失敗する"
            hint="倉庫の在庫サイトで、CSVの出力だけが500になります。ほかの画面は正常で、CPUの使用率は5%です。最初に何をしますか。"
            options={[
              [
                'Pumaを再起動して、もう一度CSVを出力する',
                'CSVを出力できたとしても、失敗した理由は分かりません。Pumaのプロセスが入れ替わるので、失敗したときに何を開いていたかも調べられなくなります。',
                false,
              ],
              [
                'CSVを書き出すディレクトリの空き容量と権限を調べる',
                'ほかの画面との違いはファイルを作ることです。書き込み先の空き容量、inode、権限を調べると、失敗した理由を絞り込めます。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>再起動では直らず、ログを消すと調べられなくなる</h2>
          <p>
            原因は <code>/srv</code>{' '}
            の容量不足でした。空き容量を増やす方法はいくつかあります。使い捨ての環境で同じ状態を作り、4つの対応を比べました。
          </p>
          <p>
            最初に表示しているのは、Pumaを再起動した結果です。再起動しても空き容量は増えないので、完了画面は500のままです。
          </p>
          {show('ログを削除した結果を見る', () => setFix('rm'))}
          <p>
            <code>rm</code> で <code>production.log</code> を削除しても、使用率は100%から下がりませんでした。
          </p>
          <h3>削除したファイルを、Pumaが開いている</h3>
          <p>
            Linuxでファイルを削除すると、名前はすぐに消えます。ただし、そのファイルを開いているプロセスがある間は、内容がディスクに残ります。Pumaが{' '}
            <code>production.log</code> を開いたままなので、容量は空きません。<code>lsof</code>{' '}
            はプロセスが開いているファイルを一覧にするコマンドで、<code>+L1</code>{' '}
            を付けると、削除した後も開かれているファイルだけを表示します。
          </p>
          <p>
            続けてPumaを再起動すると、ファイルが閉じられて使用率が下がり、完了画面も表示できました。その代わり、ログの内容は失われています。
          </p>
          {show('ログを空にした結果を見る', () => setFix('truncate'))}
          <p>
            <code>truncate -s 0</code>{' '}
            はファイルを残したまま大きさを0にします。Pumaを再起動しなくても容量は空きますが、調査用のログは削除した場合と同じように失われます。
          </p>
          <h3>別のディスクに保存してから空にする</h3>
          <p>ログを後の調査にも使えるように、空にする前に別のディスクへコピーします。</p>
          {show('保存してから空にした結果を見る', () => setFix('copy'))}
          <p>
            完了画面が復旧し、ログも残りました。実行したのは次の3つのコマンドです。<code>cmp</code>{' '}
            は2つのファイルの内容を比べ、違いがあると終了ステータス1を返します。<code>&amp;&amp;</code>{' '}
            でつなぐと、前のコマンドが成功したときだけ次に進みます。
          </p>
          <Shell
            title="保存した内容を比べてから、元のログを空にする"
            code={
              'log=/srv/events/shared/log/production.log\ncp "$log" /var/incident/ &&\n  cmp "$log" /var/incident/production.log &&\n  truncate -s 0 "$log"'
            }
          />
          <p>
            <code>app02</code> では調査担当が12時36分から、ログが増えた7月7日以降の4つのファイル（合計1.2GB）を{' '}
            <code>/var/incident</code> へコピーしました。保存先は <code>/</code> と同じディスクで、20GBの空きがあります。12時44分に元の4つを空にすると、使用率は77%に下がりました。
          </p>
          <p>
            デバッグログには、実行したSQLが値も含めて残ります。参加者の名前も入っているので、保存先は調査する人だけが読める権限にし、削除する日も決めておきます。
          </p>
          <Hint>
            コピーしてから空にするまでの間に書き込まれた行は、どちらにも残りません。<code>app02</code>{' '}
            は転送先から外してあり、参加者のリクエストが届かないので、この方法を使えます。
          </Hint>
          <h3>ディスクを大きくする</h3>
          <p>
            消せるファイルも、移す場所もないときは、ディスクを大きくします。AWSのEC2で使うEBSというディスクは、サーバーを動かしたまま大きくできます。失敗したときに戻せるように、先にスナップショット（その時点のディスクの内容のコピー）を作り、AWSの画面で容量を増やします。
          </p>
          <p>
            容量を増やしただけでは、<code>/srv</code> の空きは増えません。ディスクを区切った範囲をパーティション、その中にファイルを保存する仕組みをファイルシステムと呼びます。サーバーの中で、この2つも順に広げます。
          </p>
          <Shell
            title="/srv のディスクを広げる（ext4の場合）"
            code={'lsblk\ndf -hT /srv\nsudo growpart /dev/nvme1n1 1\nsudo resize2fs /dev/nvme1n1p1\ndf -h /srv'}
          />
          <p>
            <code>lsblk</code> でディスクとパーティションの名前と大きさを、<code>df -hT</code>{' '}
            でファイルシステムの種類を調べ、次の2行に指定します。パーティションのないディスクでは <code>growpart</code>{' '}
            を実行せず、<code>resize2fs</code> に <code>/dev/nvme1n1</code> を指定します。種類がXFSなら、<code>resize2fs</code>{' '}
            の代わりに <code>sudo xfs_growfs -d /srv</code> を使います。
          </p>
          <p>
            <code>growpart</code> は <code>/tmp</code> にディレクトリを作るので、<code>/</code>{' '}
            に空きがないと失敗します。いっぱいになったのが <code>/</code> なら、<code>sudo apt clean</code>{' '}
            でダウンロード済みのパッケージを消すなどして、少し空けてから実行してください。
          </p>
          <p>
            大きくしたディスクは後から小さくできません。Terraformで作ったディスクなら、コードに書いた容量も同じ値に直します。直さないと、第76章で調べたドリフトが残ります。
          </p>
          <h3>ログが増えた原因を取り除く</h3>
          <p>
            空にしただけでは、ログがまた同じ速さで増えます。原因は <code>app02</code>{' '}
            だけに残っていたログレベルの変更です。2つの画面を1回ずつ開き、増えたログの量をログレベルごとに比べました。
          </p>
          <Rows label="1回のリクエストで増えるログ" columns={['リクエスト', 'info', 'debug']} rows={levelRows()} />
          <p>
            <code>debug</code> では実行したSQLとテンプレートの名前も記録されます。完了画面1回分のログは <code>info</code>{' '}
            の3倍以上です。12時46分に <code>RAILS_LOG_LEVEL</code> を <code>info</code> に戻し、Pumaを再起動しました。
          </p>
          <h3>ログを毎日分割して古い分を削除する</h3>
          <p>
            予約サービスのログは、<code>logrotate</code>{' '}
            というツールが毎日0時過ぎに日付ごとのファイルに分け、14日分を超えた古いファイルを削除しています。これをログローテーションと呼びます。残す日数を決めていても、1日の量が3倍になれば合計は増えます。この障害の後で、古いログを圧縮する2行を設定に追加しました。
          </p>
          <CodeBlock title="/etc/logrotate.d/events" lang="txt" code={rotation} />
          <Rows
            label="ログローテーションの設定"
            columns={['書き方', '意味']}
            rows={[
              ['su deploy deploy', 'ログのディレクトリを持つ deploy の権限で処理する'],
              ['daily と rotate 14', '1日に1回分け、番号の付いたファイルを14個まで残す'],
              ['copytruncate', '内容をコピーしてから、元のファイルを空にする'],
              ['compress と delaycompress', '古いログを圧縮する。前の日のログは、すぐに調べられるように圧縮しない'],
              ['missingok と notifempty', 'ログがないときと空のときは、何もしない'],
            ]}
          />
          <p>
            圧縮せずに分割してきた設定に <code>compress</code> を足すと、<code>logrotate</code>{' '}
            が番号を進めて削除するのは <code>.gz</code> の付いたファイルだけになります。すでにある{' '}
            <code>production.log.2</code> から <code>production.log.14</code>{' '}
            は、14日を過ぎても残ります。設定を足した日に <code>deploy</code> で{' '}
            <code>{'gzip production.log.{2..14}'}</code> を実行し、古いファイルも圧縮しておきます。
          </p>
          <p>
            <code>copytruncate</code> がないと、<code>logrotate</code> はファイルの名前を変えてから、空の{' '}
            <code>production.log</code> を作ります。試してみると、Pumaと同じようにファイルを開いたままのプログラムは <code>production.log.1</code>{' '}
            に書き続け、<code>production.log</code> は0バイトのままでした。削除したファイルの容量が空かなかったときと同じ理由です。
          </p>
          <p>
            <code>copytruncate</code>{' '}
            なら、Pumaを再起動しなくても、空になった <code>production.log</code>{' '}
            に続きが書き込まれます。ただし、手でコピーして空にしたときと同じように、コピーしてから空にするまでに書き込まれた行は残りません。120MBのログに1秒に約1,500行を書き続けながら分割すると、{copied.written.toLocaleString('ja-JP')}行のうち
            {copied.written - copied.kept}
            行はどちらのファイルにも残りませんでした。1行も失えない記録は第16章の変更履歴のようにテーブルに保存します。
          </p>
          <p>
            マニュアルは、<code>root</code> 以外のユーザーが管理するディレクトリでは、そのユーザーを <code>su</code>{' '}
            で指定するように勧めています。<code>su</code> の行を消して試すと、Ubuntu 24.04では <code>/etc/logrotate.conf</code>{' '}
            にある <code>su root adm</code> が使われ、分割されました。その行も消すと、<code>deploy</code>{' '}
            のグループも書き込めるディレクトリなので、<code>insecure permissions</code> というエラーになり、分割されませんでした。
          </p>
          <p>
            設定を変えたら、分割せずに処理の内容だけを表示する <code>--debug</code> で確認します。設定ファイルの所有者が{' '}
            <code>root</code> でないときや、ほかのユーザーが書き込めるときは、エラーが表示され、その設定は使われません。毎日の実行で起きたエラーはジャーナルに残ります。
          </p>
          <Shell
            title="設定を確認し、毎日の実行の結果を表示する"
            code={'sudo logrotate --debug /etc/logrotate.conf\nsudo journalctl -u logrotate.service'}
          />
          <h3>転送先に戻す前に確認する</h3>
          <p>Pumaが起動したら、次の4つを確認します。</p>
          <ul>
            <li>
              <code>df -h /srv</code> で、使用率が下がっている
            </li>
            <li>
              <code>production.log</code> に、新しいリクエストが記録されている
            </li>
            <li>ジャーナルに、書き込みの失敗を表す警告が増えていない</li>
            <li>
              <code>app02</code> のPumaに直接リクエストを送り、完了画面に200が返る
            </li>
          </ul>
          <p>
            ロードバランサーを経由して完了画面を開くと、<code>app01</code> か <code>app03</code>{' '}
            のレスポンスが返ります。<code>app02</code>{' '}
            が直ったかを調べるには、直接リクエストを送ります。調査担当は12時58分に確認を終えて指揮担当に報告し、13時5分に転送先へ戻しました。
          </p>
          <Decision
            label="集計バッチのログでディスクの使用率が上がる"
            hint="通販サイトの集計バッチが大量のログを出力し、ディスクの使用率が98%になりました。バッチはまだ動いていて、ログの内容は後で調べる予定です。どのように空き容量を増やしますか。"
            options={[
              [
                '一番大きいログを rm で削除する',
                'バッチがファイルを開いている間は、削除しても使用率が下がりません。バッチが終わって容量が空いたときには、調べるためのログもなくなっています。',
                false,
              ],
              [
                '別のディスクに保存し、内容を比べてから空にする',
                'バッチを止めずに容量を空けられ、ログも残ります。コピーしてから空にするまでに出力された行は失われるので、その時刻を記録しておきます。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>CPUは空いているのに、コマンドが終わらない</h2>
          <p>
            前の節で調査担当が4つのログをコピーし始めた12時36分から、<code>app02</code>{' '}
            の動作が遅くなりました。別の日のログから500の件数を数えるだけで{countOf('disk')}
            秒かかります。コピーする前は{countOf('idle')}秒で終わっていました。
          </p>
          <p>
            使い捨ての仮想マシンで、同じ大きさのログを1秒に10MBまでしか読めないディスクに置き、この状態を再現しました。
          </p>
          {show('4つのログをコピーしている状態を見る', () => setLoad('disk'))}
          <h3>ロードアベレージは、CPUを待つ数とは限らない</h3>
          <p>
            この章の最初の節で実行した <code>top</code> の1行目には <code>load average</code>{' '}
            が表示されていました。ロードアベレージは、CPUで計算しているか順番を待っているプロセスと、ディスクの読み書きを待っているプロセスの平均の数です。左から、直前の1分、5分、15分の値が並びます。
          </p>
          <p>
            コピーを始めて1分後の値は{loadOf('disk')[0]}
            でした。CPUは{cpus}つなので、CPUの順番を待っているように見えます。実際に待っているのはディスクです。ロードアベレージだけではどちらを待っているのかを区別できません。
          </p>
          <h3>vmstatで、何を待っているかを見分ける</h3>
          <p>
            <code>vmstat 1 6</code>{' '}
            は1秒ごとに6回、プロセス、メモリ、ディスク、CPUの状態を1行ずつ表示します。1行目は起動してからの平均なので、今の状態は2行目から読みます。
          </p>
          <Rows
            label="vmstatの値が大きいときに調べること"
            columns={['列', '起きていること', '次に調べること']}
            rows={[
              ['r', 'CPUの数より多ければ、CPUの順番を待っている', 'top で、CPUを使っているプロセスを探す'],
              ['b と wa', 'ディスクなどの読み書きが終わるのを待っている', '待っているプロセスと、読み書きしているファイルを探す'],
              ['si と so', 'メモリが足りず、スワップを使っている', 'free で、メモリの空きを調べる'],
              ['st', '仮想マシンに割り当てられるCPUの時間が足りない', 'インスタンスの種類と、CPUの使用率を調べる'],
            ]}
          />
          <p>
            コピー中は <code>b</code> が{mean('disk', 'b')}、<code>wa</code> が{mean('disk', 'wa')}%です。<code>us</code> と{' '}
            <code>sy</code> の合計は{mean('disk', 'us', 'sy')}
            %で、CPUはほとんど計算していません。CPUを増やしても、コピーもほかのコマンドも速くなりません。
          </p>
          {show('4つのプロセスが圧縮している状態を見る', () => setLoad('busy'))}
          <p>
            ログを圧縮するプロセスを4つ動かすと、ロードアベレージは{loadOf('busy')[0]}になりました。今度は <code>r</code> が
            {mean('busy', 'r')}、<code>id</code> が{mean('busy', 'id')}%なので、足りないのはCPUです。
          </p>
          <h3>読み書きを待っているプロセスを探す</h3>
          <p>
            <code>ps</code> で <code>state</code> を表示すると、プロセスごとの状態が分かります。<code>R</code>{' '}
            は計算中か順番待ち、<code>D</code> は読み書きが終わるのを待っている状態です。
          </p>
          <Shell title="計算中のプロセスと、読み書きを待っているプロセスを表示する" code={"ps -eo state,args | grep '^[RD]'"} />
          <p>
            待っていたのは4つの <code>cp</code> でした。<code>app02</code>{' '}
            は転送先から外してあったので、参加者への影響はありません。受付中のサーバーで同じようにコピーすると、ログの書き込みや、ファイルに保存したキャッシュの読み込みまで遅くなります。受付を続けながらコピーするなら、1つずつ、速さを制限します。
          </p>
          <Shell
            title="1秒に2MBまでに制限してコピーする"
            code={'rsync --bwlimit=2m /srv/events/shared/log/production.log.1 /var/incident/'}
          />
          {show('速さを制限した結果を見る', () => setLoad('limited'))}
          <p>
            コピーが終わるまでの時間は延びますが、ほかのログの500は{countOf('limited')}
            秒で数えられました。ロードアベレージも{loadOf('limited')[0]}です。
          </p>
          <h3>仮想マシンは、割り当てられた分のCPUしか使えない</h3>
          <p>
            EC2のインスタンスは仮想マシンです。<code>st</code>{' '}
            は、仮想マシンが計算しようとしたのに、物理サーバーのCPUを割り当てられずに待った時間の割合です。
          </p>
          {show('CPUの割り当てを減らした状態を見る', () => setLoad('steal'))}
          <p>
            <code>st</code> が{mean('steal', 'st')}%になり、計算に使えたのは{mean('steal', 'us', 'sy')}
            %だけでした。アプリの中だけを調べても、この原因は見つかりません。
          </p>
          <p>
            T3やT4gのように、CPUの使用率に基準が決められているインスタンスもあります。基準より少ない間はCPUクレジットがたまり、基準を超えて使うと減ります。設定が{' '}
            <code>standard</code> なら、クレジットを使い切ると基準までしか使えなくなります。<code>unlimited</code>{' '}
            ならそのまま使えますが、24時間の平均が基準を超えた分には追加料金がかかります。T3とT4gは、設定を変えなければ{' '}
            <code>unlimited</code> です。クレジットの残りはCloudWatchの <code>CPUCreditBalance</code> で確認します。
          </p>
          <Decision
            label="夜間バッチの間だけ画面が遅い"
            hint="在庫サイトで、夜間バッチの間だけ画面が遅くなります。CPUは4つあり、使用率は12%です。ロードアベレージは9、vmstat の b は8、wa は80でした。どう対応しますか。"
            options={[
              [
                '読み書きを待っているプロセスを探し、ファイルとSQLを調べる',
                'バッチがディスクから大量に読み込んでいる可能性があります。読み込む量を減らすか、少しずつ時間を空けて処理すると、その間に画面の処理もディスクを使えます。',
                true,
              ],
              [
                'CPUの多いインスタンスに変える',
                'CPUはほとんど使われていません。待っているのはディスクの読み書きなので、料金が増えても画面は速くなりません。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>同じ500でも、原因によって調べる場所が違う</h2>
          <p>
            完了画面が500になる原因は、容量不足だけとは限りません。実習では同じ完了画面を6つの原因で失敗させました。ブラウザに表示されるエラー画面はどれも同じです。記録されたエラーを読み、「調べること」を選んで、異常が見つかる項目を探してください。
          </p>
          <h3>エラーから、最初に調べる項目を決める</h3>
          <p>例外のクラス名とメッセージから、どの操作に失敗したのかが分かります。最初に調べる項目もここから決めます。</p>
          <Rows
            label="エラーと最初に調べる項目"
            columns={['記録されたエラー', '意味', '調べる項目', 'コマンド']}
            rows={[
              ['No space left on device', '空き容量かinodeがない', '空き容量', 'df'],
              ['Errno::EACCES', '権限がなく、操作を拒否された', '権限', 'ls -ld'],
              ['Errno::EMFILE', '開けるファイルの数の上限に達した', '開いているファイル', 'ls /proc/<PID>/fd'],
              ['Socket::ResolutionError', 'ホスト名からIPアドレスを取得できない', '名前解決', 'getent hosts'],
              ['Errno::ECONNREFUSED', '接続先が、そのポートで待ち受けていない', '接続', 'curl'],
              ['OpenSSL::SSL::SSLError', 'TLSの接続を始められない', '証明書', 'openssl'],
            ]}
          />
          <p>
            例1は <code>app02</code> で起きた容量不足です。例2のエラーには <code>/srv/events/shared/tmp/maps/23F</code>{' '}
            を作れなかったと書かれています。新しいファイルやディレクトリを作れるかは、それを置くディレクトリの権限で決まるので、1つ上の{' '}
            <code>maps</code> を <code>ls -ld</code> で調べます。
          </p>
          {show('例2の権限を調べる', () => setCause({ cause: 'permission', check: 'permission' }))}
          <p>
            <code>dr-xr-xr-x</code> には所有者の <code>deploy</code> が書き込むための <code>w</code>{' '}
            がありません。容量には余裕があるので、ログを消しても直りません。
          </p>
          <h3>開けるファイルの数には上限がある</h3>
          <p>
            第63章のNginxと同じように、Pumaが同時に開けるファイルの数にも上限があります。systemdで起動したプロセスの上限は、指定しなければ1,024です。DBのコネクションや外部サービスとの接続も、この数に含まれます。
          </p>
          {show('例3で開いているファイルを数える', () => setCause({ cause: 'files', check: 'files' }))}
          <p>
            <code>/proc/&lt;PID&gt;/fd</code> には開いているファイルディスクリプタが1つずつ並びます。<code>wc -l</code>{' '}
            で数えると、例3では1,021個でした。上限まで残り3つですが、1回の接続でも複数のファイルディスクリプタを使うので、途中で足りなくなり、地図サービスに接続できません。上限を上げても、ファイルや接続を閉じ忘れるコードが残っていれば、また上限に達します。再起動する前に <code>ls -l /proc/2431/fd</code>{' '}
            の結果を保存しておくと、何を開いたままだったのかを調べられます。
          </p>
          <h3>接続先は、名前解決、接続、証明書の順に調べる</h3>
          <p>
            例4から例6はどれも地図サービスに接続できない例です。<code>getent hosts</code>{' '}
            はホスト名からIPアドレスを取得します。<code>curl</code> は <code>{"-w '%{http_code}\\n'"}</code>{' '}
            を付けてステータスコードだけを表示します。レスポンスを受け取れなければ <code>000</code> です。
          </p>
          <p>
            証明書の有効期限は <code>openssl</code> で調べます。<code>s_client</code>{' '}
            でサーバーに接続して証明書を受け取り、<code>x509 -noout -enddate</code> で有効期限だけを表示します。<code>&lt;/dev/null</code>{' '}
            は接続した後に、入力を待たずに終えるための指定です。
          </p>
          <p>6つの例ですべての項目を調べた結果を、次の表にまとめました。</p>
          <Rows
            label="6つの例で、すべての項目を調べた結果"
            columns={['例と原因', ...checks.map((c) => c.label)]}
            rows={matrix().map((m) => [`${m.label}　${m.name}`, ...m.cells.map((ok) => (ok ? '正常' : '異常'))])}
          />
          {show('例4の接続を調べる', () => setCause({ cause: 'name', check: 'refused' }))}
          <p>
            例4で最初に失敗したのは名前解決です。IPアドレスが分からないので、接続と証明書の確認も失敗します。3つとも異常に見えても、直すのは間違ったホスト名だけです。最初に失敗した項目から調べます。
          </p>
          {show('例6の証明書を調べる', () => setCause({ cause: 'certificate', check: 'certificate' }))}
          <p>
            例6で問題があるのは証明書の期限だけです。「接続」も異常になったのは、<code>curl</code>{' '}
            が接続した後に証明書も確認するからです。<code>curl</code>{' '}
            が表示する番号は、名前解決の失敗が6、接続の失敗が7、証明書の確認の失敗が60なので、どこで失敗したのかを見分けられます。
          </p>
          <h3>再起動で直った例も、原因は残る</h3>
          <p>
            6つの例で原因をそのままにしてPumaを再起動すると、完了画面が200に戻ったのは例3だけでした。開いたままのファイルが閉じられたからです。閉じ忘れるコードは残っているので、数はまた増えます。再起動する前に、エラーと状態の記録を保存しておきます。
          </p>
          <Decision
            label="社員名簿のサービスに接続できない"
            hint="会議室の予約システムから、社員名簿のサービスに接続できません。getent hosts はIPアドレスを表示し、curl は (60) を表示しました。次に何を調べますか。"
            options={[
              [
                '証明書の有効期限とホスト名を調べる',
                '期限が切れていれば、証明書を更新します。証明書の確認を省くオプションを使うと接続はできますが、相手が本物の社員名簿のサービスかを確認できなくなります。',
                true,
              ],
              [
                '社員名簿のサーバーが停止していないかを調べる',
                'curl の (60) は接続した相手の証明書を確認できなかったことを表します。サーバーは接続を受け付けているので、停止しているわけではありません。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>変更したはずの内容が表示されない</h2>
          <p>
            <code>app02</code>{' '}
            を転送先に戻す前には、ほかの2台と同じ内容を返すかも確認します。設定やバージョンを変えても、前の内容がどこかに残っていることがあるからです。実習では、募集ページが古いままになる例を4つ用意しました。
          </p>
          <p>
            第72章では、締め切りがイベント当日の18時になっていたv8を、v9で前日の18時に直しました。この実習では、地図サービスのURLも{' '}
            <code>map-old.example.net</code> から <code>maps.example.net</code>{' '}
            に変えています。正しいのはv9の締め切り「8月11日18時」と、新しいURLです。実習の表にはファイルからNginxのレスポンスまでを順に並べました。最初に「前のまま」になっている場所を探します。それぞれの内容は <code>app02</code>{' '}
            で次のコマンドを実行すると分かります。
          </p>
          <Rows
            label="調べる場所とコマンド"
            columns={['調べる場所', 'コマンド']}
            rows={[
              ['current のリンク先', 'readlink /srv/events/current'],
              ['ワーカーが動いているリリース', 'readlink /proc/<ワーカーのPID>/cwd'],
              ['環境変数のファイル', 'grep MAP_ /etc/events/production.env'],
              ['Pumaのプロセスの環境変数', "tr '\\0' '\\n' < /proc/<PID>/environ | grep MAP_"],
              [
                'Pumaのレスポンス',
                "curl -i -H 'X-Forwarded-Proto: https' -H 'Host: events.example.com' http://127.0.0.1:9292/events/12",
              ],
              [
                'Nginxのレスポンス',
                "curl -i -H 'X-Forwarded-Proto: https' -H 'Host: events.example.com' http://127.0.0.1/events/12",
              ],
            ]}
          />
          <p>
            <code>/proc/&lt;PID&gt;/environ</code> の環境変数は改行ではなくNUL文字（<code>\0</code>）で区切られています。
            <code>tr</code> で改行に置き換えてから、<code>grep</code> で探します。<code>curl</code>{' '}
            に2つのヘッダーを付ける理由は、第61章でPumaに直接リクエストを送ったときと同じです。<code>config.force_ssl</code> や{' '}
            <code>config.hosts</code> を設定したアプリは、付けないリクエストにリダイレクトや403だけを返します。
          </p>
          <h3>リリースとワーカーを照合する</h3>
          <p>
            最初に表示している例1では、<code>current</code>{' '}
            がv8のディレクトリを指しています。デプロイが途中で失敗したサーバーなどで起きます。Pumaを再起動しても、読み込むのはv8のコードです。
          </p>
          {show('例2を調べる', () => setStale({ kase: 'worker', step: 'none' }))}
          <p>
            例2の <code>current</code>{' '}
            はv9に変わっています。しかし、ワーカーは起動したときにv8のコードを読み込んでいて、再起動するまで変わりません。ワーカーが動いているリリースは、<code>/proc</code>{' '}
            の下でプロセスごとの作業ディレクトリを見ると分かります。
          </p>
          <h3>Pumaに直接リクエストする</h3>
          <p>
            Pumaが返す内容は、<code>app02</code> の中で <code>127.0.0.1:9292</code>{' '}
            に直接リクエストして調べます。同じURLをNginxの80番ポートにもリクエストすると、どちらに前の内容が残っているかを見分けられます。
          </p>
          {show('例3を調べる', () => setStale({ kase: 'cache', step: 'none' }))}
          <p>
            例3のPumaはv9の締め切りを返しています。前のページを返したのはNginxのキャッシュです。このNginxには{' '}
            <code>add_header X-Cache-Status $upstream_cache_status;</code>{' '}
            と書き、キャッシュを使ったかどうかをレスポンスヘッダーに入れています。<code>HIT</code>{' '}
            は保存したページを返したこと、<code>MISS</code> は保存したページがなく、Pumaに転送したことを表します。例3は{' '}
            <code>HIT</code> でした。このときに再起動やデプロイをやり直しても、表示は変わりません。
          </p>
          <p>
            キャッシュは有効期限が過ぎると更新されます。7月10日の募集ページは1分ごとに更新する設定なので、急いで消さずに待てば済みます。受付の最中に消すと、Nginxがキャッシュから返していた分のリクエストまで、Pumaに届きます。
          </p>
          <h3>環境変数はプロセスを停止しないと変わらない</h3>
          <p>例4では地図サービスのURLをファイルに書き直した後で、phased restartを実行しました。</p>
          {show('例4を調べる', () => setStale({ kase: 'env', step: 'none' }))}
          <p>
            ファイルは新しいURLなのに、Pumaのプロセスは前のURLを使っています。systemdが <code>EnvironmentFile</code>{' '}
            を読むのは、プロセスを起動するときです。phased restartではワーカーだけが入れ替わり、新しいワーカーはマスタープロセスの環境変数を受け継ぎます。
          </p>
          {show('例4でPumaを停止して起動し直す', () => setStale({ kase: 'env', step: 'restart' }))}
          <p>
            停止して起動し直すと、新しいURLに変わりました。12時46分にログレベルを戻したときも、phased
            restartではなく、停止と起動を行っています。
          </p>
          <p>4つの例で、どの操作をすると新しい内容に変わったかを並べます。</p>
          <Rows label="新しい内容が表示された操作" columns={['例', '前の内容が残っていた理由', '新しい内容に変わった操作']} rows={freshRows()} />
          <p>
            4つの操作を次々に試して直っても、どれが必要だったのかは分かりません。次に同じことが起きたときも、全部を繰り返すことになります。
          </p>
          <Decision
            label="図書館の開館時間が前のまま表示される"
            hint="図書館のサイトで開館時間を変更し、デプロイしました。Pumaに直接リクエストすると新しい時間、Nginxを経由すると前の時間が返ります。次に何をしますか。"
            options={[
              [
                'X-Cache-Status と、キャッシュの有効期限を調べる',
                'HIT なら、Nginxが保存したページを返しています。有効期限が1分なら待ち、1日なら、そのページのキャッシュだけを削除します。',
                true,
              ],
              [
                'Pumaを停止して起動し直す',
                'Pumaはすでに新しい時間を返しているので、起動し直しても表示は変わりません。停止している間は、キャッシュにないページがエラーになります。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>ログの保存を自動化する前に、止まる条件を書く</h2>
          <p>
            ログを保存して空にする作業は手で行うと、順番やファイル名を間違えることがあります。同じ手順を繰り返すなら、スクリプトにできます。最初に作ったのは、コマンドを順番に並べただけのスクリプトでした。
          </p>
          <CodeBlock title="clear_log.sh" lang="sh" code={extractRegion(clearLog, 'script')} />
          <p>保存先に空き容量があれば、期待どおりに動きます。定期的に自動で実行すると、想定していない状況で動くこともあります。</p>
          {show('保存先の容量が足りないときに実行する', () => setScene('small'))}
          <p>
            <code>cp</code>{' '}
            に失敗しても次の行に進み、ログを空にしました。それでも「終わりました。」と表示し、終了ステータスは0です。自動で実行していると、ログが失われたことに誰も気づけません。
          </p>
          <h3>変更する前に条件を調べる</h3>
          <p>
            次のスクリプトは想定した状況のときだけログを空にします。<code>used</code> は使用率の数字だけを取り出す関数、<code>stop</code>{' '}
            は理由を表示して終了ステータス1で終わる関数です。スクリプトの後に、使っている書き方をまとめました。
          </p>
          <CodeBlock title="save_log.sh" lang="sh" code={extractRegion(saveLog, 'script')} />
          <Rows
            label="スクリプトで使っている書き方"
            columns={['書き方', '意味']}
            rows={[
              ['set -euo pipefail', 'コマンドの失敗や、定義していない変数があれば終了する'],
              ['${1:?…}', '1つ目の引数がなければ、… の文を表示して終了する'],
              ['${2:-80}', '2つ目の引数がなければ80を使う'],
              ['A || B', 'Aが失敗したときだけBを実行する'],
              ['>&2', '標準エラー出力に表示する'],
              ['(( A < B ))', '数値を比べ、AがBより小さければ成功になる'],
              ['df --output=pcent', '使用率の列だけを表示する。tail で見出しの行を除き、tr -dc 0-9 で数字だけを残す'],
              ['[[ ! -e "$copy" ]]', '同じ名前のファイルがなければ成功になる'],
              ['stat -c %s', 'ファイルの大きさをバイト数で表示する'],
              ['cmp -s -n 大きさ', '指定した大きさまでの内容を、何も表示せずに比べる。保存した後に増えた行は比べない'],
            ]}
          />
          <p>ログを空にする <code>truncate</code> より前に、4つの条件を調べています。</p>
          <Rows
            label="save_log.sh がログを空にする前に止まる条件"
            columns={['調べること', '条件に合わないまま続けた場合']}
            rows={[
              ['使用率が80%以上か', '空き容量が足りているのに、元のログを空にする'],
              ['保存先が別のディスクか', '容量が足りず保存に失敗するか、/srv の空き容量が増えない'],
              ['同じ名前のファイルがないか', '前に保存したログを上書きする'],
              ['保存できて、内容が同じか', '途中までしかないファイルを残して、元のログを空にする'],
            ]}
          />
          <p>
            保存するファイルの名前は毎回同じなので、続けて実行すると、2回目は「同じ名前のファイルがあります」と表示して中止します。定期的に実行するときは、ファイル名に日付を付け、2つ目の引数にふだんの使用率より高い値を渡します。ふだんから80%を超えているサーバーでは、デフォルトの80のままだと、実行するたびにログを空にするからです。
          </p>
          {show('ログ以外が容量を使っているときに実行する', () => setScene('other'))}
          <p>
            ログを空にした後も使用率が91%なら、容量を使っているのは別のファイルです。<code>save_log.sh</code>{' '}
            は終了ステータス1を返し、ほかのファイルは削除しません。どれを消してよいかは、人が調べて決めます。
          </p>
          <h3>スクリプトにする作業を選ぶ</h3>
          <p>
            スクリプトに向くのは、何度も同じ手順で行い、途中で止める条件をはっきり書ける作業です。毎回違う判断が必要な作業は、確認するコマンドと判断の基準を手順書に書きます。スクリプトを使い始めるときは、変更する内容を表示するだけで終わるドライラン（dry run）を先に実行し、人が内容を確認します。
          </p>
          <p>
            自動化しても、使用率が上がったことに気づかなければ、今回と同じように問い合わせで知ることになります。使用率のアラートは第90章で再発防止策を決めるときに追加します。
          </p>
          <Decision
            label="古い予約データを毎晩削除する"
            hint="会議室の予約システムで、1年より前の予約を毎晩削除するスクリプトを作ります。ふだん削除するのは1日に約200件です。どのような条件を書きますか。"
            options={[
              [
                '削除する前に件数を数え、1,000件を超えたら止める',
                'ふだんの5倍を超えると、何も削除せずに終わります。担当者は対象の一覧を見て、日付の計算と前日までの実行結果を調べられます。',
                true,
              ],
              [
                '日付の条件だけを書き、対象をすべて削除する',
                '日付の計算を間違えて全件が対象になっても、最後まで削除します。終了ステータスも0なので、翌朝まで気づけません。',
                false,
              ],
            ]}
          />
          <p>
            7月10日の予約サイトでは、13時30分に連絡担当が、500を受け取った人へ予約が完了していることをメールで伝えました。完了画面のインシデントへの対応はここで終わりです。ところが14時26分、主催者から「名簿を開いたら、参加者が全員いなくなっています」という電話がかかってきました。
          </p>
        </>
      </Reading>
    </>
  )
}
