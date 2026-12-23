import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import { Hint, Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion, Shell } from '../../components/code'
import { usePanel } from '../../components/Lab'
import { Decision, Rows } from '../../components/Workshop'
import {
  compareRows,
  eventRows,
  near,
  pauseRange,
  record,
  spentRows,
  stopAt,
  wrongResult,
  type Change,
  type Stop,
  type Way,
} from '../../labs/incident/restore'
import { minuteOf, timeOf } from '../../labs/incident/timeline'
import { GoalLab, ReopenLab, ReplicaLab, StopLab, WayLab, type GoalView, type ReopenView } from './RestoreLab'
import wrong from '../../../examples/restore_point/wrong.sql?raw'
import compare from '../../../examples/restore_point/compare.sql?raw'
import targets from '../../../examples/restore_point/targets.sql?raw'
import repair from '../../../examples/restore_point/repair.rb?raw'

const from = stopAt('dump')
const until = stopAt('before')

export function Restore({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [goal, setGoal] = useState<GoalView>({ loss: 'sql', rpo: 'short', rto: 'long' })
  const [change, setChange] = useState<Change>('book')
  const [stop, setStop] = useState<Stop>('before')
  const [way, setWay] = useState<Way>('switch')
  const [reopened, setReopened] = useState<ReopenView>({ at: minuteOf(timeOf('pause')), capacity: '300' })
  return (
    <>
      <div className="server-panel" ref={panel} tabIndex={-1}>
        {tab === 0 ? (
          <GoalLab view={goal} select={setGoal} />
        ) : tab === 1 ? (
          <ReplicaLab change={change} select={setChange} />
        ) : tab === 2 ? (
          <StopLab stop={stop} select={setStop} />
        ) : tab === 3 ? (
          <WayLab way={way} select={setWay} />
        ) : (
          <ReopenLab view={reopened} select={setReopened} />
        )}
      </div>
      <Reading id="67" tab={tab}>
        <>
          <h2>名簿から参加者が全員いなくなった</h2>
          <p>
            14時26分、流星群の観測会の主催者から「名簿を開いたら、参加者が全員いなくなっています」と電話がありました。完了画面のインシデントへの対応は13時30分に終わっています。これは別のインシデントです。
          </p>
          <p>
            6分前の14時20分に、予約の担当者が本番のデータベースで次のSQLを実行していました。家族が別々に申し込んで2件とも予約できた人たちから、片方をキャンセルしてほしいと頼まれていたためです。変更するつもりだったのは、予約番号5187と5203の2件だけでした。
          </p>
          <CodeBlock title="予約の担当者が実行したSQL" lang="sql" code={wrong.trimEnd()} />
          <CodeBlock title="mysqlコマンドに表示された結果（抜粋）" lang="txt" code={wrongResult} />
          <p>
            1行目の終わりに <code>;</code> があるので、MySQLは <code>WHERE event_id = 12</code>{' '}
            までを1つのSQLとして実行しました。条件に一致したのは321件です。もともとキャンセル済みだった21件を除く300件が、予約中からキャンセル済みに変わりました。2行目は構文エラーになりましたが、1行目の変更は元に戻りません。
          </p>
          <p>
            MySQLのデフォルトの設定では、<code>BEGIN</code>{' '}
            でトランザクションを開始しない限り、SQLを1つ実行するたびにコミットされます。第33章で使った <code>ROLLBACK</code>{' '}
            では、コミットした変更を取り消せません。
          </p>
          <p>
            14時28分、指揮担当の判断で、調査担当が流星群の観測会の受付と <code>job01</code>{' '}
            のSidekiqを止めました。予約の記録が失われたので、第65章で決めた重大度ではSEV1です。責任者を含む全員に電話し、参加者へのお知らせは20分ごとに更新することにしました。
          </p>
          <h3>失われる変更と復旧時間の目標</h3>
          <p>データを元に戻す方法はいくつかあります。どれを使うかは、次の2つの目標と比べて決めます。</p>
          <ul>
            <li>
              RPO（Recovery Point
              Objective）は、障害で失われてもよい変更の量を、時間の長さで表した目標です。RPOが5分なら、失われてもよいのは直前の5分間に保存した変更までです。
            </li>
            <li>
              RTO（Recovery Time
              Objective）は、サービスが止まってから再開するまでの時間の目標です。RTOが2時間なら、2時間以内に再開できるように準備します。
            </li>
          </ul>
          <p>
            このチームは、予約データベースのRPOを5分、RTOを2時間と決めていました。上の実習では、次の3つの方法を比べています。
          </p>
          <Rows
            label="データを戻す3つの方法"
            columns={['方法', '使うもの']}
            rows={[
              ['ダンプだけ', '毎日午前3時に、mysqldump で書き出したファイル'],
              ['ダンプとバイナリログ', 'ダンプと、その後にコミットされた変更を順番に記録したファイル'],
              ['レプリカ', 'db01の変更を受け取って同じデータを保つ、もう1台のMySQLサーバー（db02）'],
            ]}
          />
          <p>
            誤ったSQLを実行した場合に2つの目標を満たすのは、「ダンプとバイナリログ」だけです。ダンプだけでは、12時から入った予約がすべて失われます。レプリカでは、同じ300件がキャンセル済みになっていました。
          </p>
          {show('db01のディスクが故障した場合を見る', () => setGoal({ loss: 'disk', rpo: 'short', rto: 'long' }))}
          <p>
            ディスクが故障した場合は、レプリカに切り替えるほうが短い時間で再開できます。レプリカとバイナリログの仕組みは、この後の2つの節で調べます。
          </p>
          <h3>目標は障害が起きる前に決める</h3>
          <p>「起きたこと」を「誤ったSQLを実行した」に戻し、RTOを10分に変えてみます。</p>
          {show('誤ったSQLの場合に、RTOを10分にする', () => setGoal({ loss: 'sql', rpo: 'short', rto: 'short' }))}
          <p>
            10分以内に戻せる方法は、3つの中にはありません。目標を短くするほど、用意するサーバーや運用の作業が増えます。受付が何分止まると誰が困るのかを主催者と確認し、目標と準備する方法を一緒に決めます。
          </p>
          <p>
            復旧にかかる時間は、実際に復元して測ります。本番とは別のサーバーに定期的に復元すると、ダンプが読み込めないことや、手順書が古いことにも、障害が起きる前に気づけます。
          </p>
          <Decision
            label="図書館のシステムのRPOとRTO"
            hint="図書館のシステムで、RPOとRTOを決めます。貸し出しの記録が消えると、誰に貸した本かが分からなくなります。蔵書の検索が止まっても、職員が棚を探せます。どのように決めますか。"
            options={[
              [
                'どちらもRPOを5分、RTOを10分にする',
                '蔵書の検索にも、すぐに切り替えられるサーバーと、その運用が必要になります。職員が棚を探せるなら、もっと長く止まっても困らないかもしれません。',
              ],
              [
                '貸し出しの記録はRPOを5分、蔵書の検索はRTOを1日にする',
                '消えると作り直せない記録の保存を優先できます。蔵書の検索は後から復旧すればよいので、その間は貸し出しの復旧に人を集められます。',
              ],
            ]}
          />
        </>
        <>
          <h2>レプリカの予約も、同じようにキャンセル済みになった</h2>
          <p>
            <code>db02</code> には、<code>db01</code>{' '}
            と同じ予約が保存されています。そこから300件をコピーできれば、すぐに元へ戻せそうです。ところが <code>db02</code>{' '}
            を調べると、こちらでも300件がキャンセル済みになっていました。
          </p>
          <p>
            上の図は、2台のMySQLを起動し、<code>db01</code> に書き込んだ変更が <code>db02</code>{' '}
            に届くまでを記録したものです。最初は、予約を1件保存した場合を表示しています。
          </p>
          <h3>コミットされた変更を、レプリカにも適用する</h3>
          <p>
            あるデータベースサーバーの変更を別のサーバーにも適用し、同じデータを保つ仕組みをレプリケーションと呼びます。アプリが書き込む{' '}
            <code>db01</code> がプライマリ、変更を受け取る <code>db02</code> がレプリカです。MySQLの資料では、プライマリをソースと呼びます。
          </p>
          <p>
            MySQLは、コミットされた変更をバイナリログというファイルに順番に書きます。図の{' '}
            <code>
              {near.book.from}〜{near.book.to}
            </code>{' '}
            は、予約を1件保存した変更が、<code>binlog.000001</code>{' '}
            の何バイト目から何バイト目までに書かれているかを表します。レプリカは受け取ったバイナリログをリレーログというファイルに保存し、同じ順番で適用します。
          </p>
          {show('誤ったSQLがdb02に届くまでを見る', () => setChange('wrong'))}
          <p>
            デフォルトの設定では、どの行をどの値に変えたかがバイナリログに記録されます。レプリカは、その変更が業務として正しいかを判断しません。誤ったSQLで変わった300件も、そのまま{' '}
            <code>db02</code> に適用されました。
          </p>
          <Hint>
            MySQLには、受け取った変更を指定した時間だけ待ってから適用する <code>SOURCE_DELAY</code>{' '}
            という設定があります。1時間遅らせたレプリカなら、1時間以内に気づいて適用を止めると、誤ったSQLより前の状態が残っています。この教材では実行していません。
          </Hint>
          <h3>プライマリが動かないときは、レプリカに切り替える</h3>
          <p>
            レプリカは、プライマリのサーバーやディスクが故障したときに使います。レプリカで書き込みを受け付けるようにし、アプリの接続先を変更します。この切り替えをフェイルオーバーと呼びます。
          </p>
          <p>
            デフォルトの設定では、プライマリは変更がレプリカに届くのを待たずにコミットします。故障する直前にコミットされた変更は、レプリカに届いていないことがあります。
          </p>
          <p>
            切り替えた後に、接続先の変更を忘れたサーバーが1台だけ残り、<code>db01</code> も動いていたとします。<code>app01</code> は{' '}
            <code>db02</code> に、<code>app02</code> は <code>db01</code> に予約を保存しました。
          </p>
          {show('両方に書き込んだ結果を見る', () => setChange('both'))}
          <p>
            予約番号はデータベースごとに付くので、どちらも次の番号の5372を使い、違う人の予約になりました。後から1つのデータベースにまとめるには、どちらかの番号を変えなければなりません。予約番号は、完了画面のURLや予約確認メールにも使われています。
          </p>
          <p>
            これを防ぐために、切り替える前に <code>db01</code> を読み取り専用にします。
          </p>
          {show('先にdb01を読み取り専用にした結果を見る', () => setChange('guard'))}
          <p>
            <code>super_read_only</code> を <code>ON</code>{' '}
            にすると、管理者の権限を持つユーザーの書き込みもエラーになります。<code>app02</code>{' '}
            の申し込みは失敗しますが、同じ番号の予約は作られず、接続先の間違いにも気づけます。図のエラーに{' '}
            <code>--read-only</code> とあるのは、<code>super_read_only</code> を <code>ON</code> にすると <code>read_only</code> も{' '}
            <code>ON</code> になるからです。故障していて設定を変えられないときは、<code>db01</code>{' '}
            のサーバーを停止してから切り替えます。
          </p>
          <h3>切り替えた後の読み書きを確認する</h3>
          <p>アプリの接続先を変えたら、次の3つを確認します。</p>
          <ul>
            <li>
              <code>app01</code> から <code>app03</code> までと <code>job01</code> が、すべて <code>db02</code>{' '}
              に接続している。PumaとSidekiqは起動したときに接続先の設定を読み込むので、設定を変えた後に再起動する
            </li>
            <li>動作確認用のイベントに予約を1件保存し、完了画面で表示できる</li>
            <li>
              <code>db02</code> で、ダンプの作成とバイナリログの保存が動いている
            </li>
          </ul>
          <p>
            どのサーバーに接続しているかは、Railsから <code>SELECT @@hostname</code>{' '}
            を実行して調べます。RDS for
            MySQLのマルチAZ配置は、別のデータセンターに、スタンバイと呼ぶ予備のサーバーを用意する構成です。故障するとスタンバイに自動で切り替わり、同じ接続先の名前のまま新しいサーバーに接続できます。この場合も、開いていたコネクションは接続し直す必要があります。
          </p>
          <Decision
            label="元のプライマリが起動できるようになった"
            hint="通販サイトで、プライマリが故障したのでレプリカに切り替えました。1時間後に、元のプライマリが起動できるようになりました。この1時間の注文は、切り替えた先だけに保存されています。元のプライマリをどうしますか。"
            options={[
              [
                'アプリの接続先を、元のプライマリに戻す',
                '元のプライマリには1時間分の注文がありません。戻した後に入った注文には、切り替えた先にある注文と同じ番号が付くこともあります。',
              ],
              [
                '読み取り専用で起動し、切り替えた先のレプリカにする',
                '1時間分の注文を受け取り、同じデータにそろえられます。レプリカにする前に、故障の直前に入り、切り替えた先に届いていない注文がないかを調べます。',
              ],
            ]}
          />
        </>
        <>
          <h2>誤ったSQLの直前の状態を、別のサーバーに作る</h2>
          <p>
            レプリカからは戻せないので、午前3時のダンプと、その後のバイナリログを使います。14時33分、指揮担当は{' '}
            <code>restore01</code>{' '}
            という別のサーバーに復元すると決めました。第24章で見たように、ダンプにはテーブルを削除して作り直すSQLが入っています。本番の{' '}
            <code>db01</code> に読み込むと、14時20分より後に入った予約まで消えます。
          </p>
          <p>
            上の表には、<code>db01</code>{' '}
            のバイナリログに書かれた変更を順番に並べました。最初に表示しているのは、ダンプを読み込み、誤ったSQLの直前まで適用した結果です。
          </p>
          {show('最後まで適用した結果を見る', () => setStop('latest'))}
          <p>
            最後まで適用すると、誤ったSQLも適用され、本番と同じ状態になりました。必要なのは、午前3時の状態から先へ進め、誤ったSQLの直前で止めることです。このように、選んだ時点の状態に復元することを、ポイントインタイムリカバリ（PITR）と呼びます。
          </p>
          <h3>ダンプにバイナリログの位置を記録する</h3>
          <p>
            ダンプより後の変更だけを適用するには、ダンプがバイナリログのどの位置までの変更を含んでいるかを知る必要があります。
            <code>mysqldump</code> に <code>--source-data=2</code> を付けると、その位置がコメントとしてファイルに書かれます。
          </p>
          <Shell
            title="予約データベースのダンプを作る例"
            code={
              'mysqldump -h db01 -u backup -p \\\n  --default-character-set=utf8mb4 --single-transaction \\\n  --no-tablespaces --set-gtid-purged=OFF --source-data=2 \\\n  events_production > events_production.sql'
            }
          />
          <CodeBlock title="ダンプに書かれた位置" lang="sql" code={'-- ' + record.source} />
          <h3>誤ったSQLの位置を調べる</h3>
          <p>
            バイナリログに書かれた変更は、<code>SHOW BINLOG EVENTS</code>{' '}
            で一覧にできます。本番のバイナリログには大量の変更があるので、開始位置を <code>FROM</code> で、行数を <code>LIMIT</code>{' '}
            で指定して少しずつ表示します。次の表は、誤ったSQLの部分です。
          </p>
          <Rows label="誤ったSQLのトランザクション" columns={['Pos', 'Event_type', 'End_log_pos', 'Info に入っていたSQL']} rows={eventRows()} />
          <p>
            1つのトランザクションは、複数の記録に分けて書かれます。MySQLの資料では、それぞれの記録をイベントと呼びます。
            <code>Pos</code> は記録の開始位置、<code>End_log_pos</code> は次の記録が始まる位置です。行の変更は{' '}
            <code>Update_rows</code> に書かれ、件数が多いと複数に分かれます。
          </p>
          <p>
            誤ったSQLのトランザクションは <code>{until}</code> から始まり、コミットを表す <code>Xid</code>{' '}
            で終わっています。<code>{until}</code> の直前で止めれば、誤ったSQLは適用されません。
          </p>
          <Hint>
            <code>Rows_query</code> にSQLが残るのは、<code>binlog_rows_query_log_events</code> を <code>ON</code>{' '}
            にしているときだけです。デフォルトは <code>OFF</code> なので、その場合は <code>mysqlbinlog --verbose</code>{' '}
            で時刻と変更された行を表示し、誤ったSQLの位置を探します。
          </Hint>
          <h3>restore01に適用する</h3>
          <p>
            <code>restore01</code> にも <code>events_production</code>{' '}
            という名前のデータベースを作り、ダンプを読み込みます。バイナリログにはデータベースの名前も書かれていて、第24章のように別の名前にすると、名前を置き換える設定が必要になるからです。続けて{' '}
            <code>restore01</code> を <code>db01</code> のレプリカとして接続し、指定した位置で適用を止めます。
          </p>
          <CodeBlock
            title="restore01で実行するSQL"
            lang="sql"
            code={`CHANGE REPLICATION SOURCE TO SOURCE_HOST = 'db01', SOURCE_SSL = 1,
  SOURCE_LOG_FILE = 'binlog.000001', SOURCE_LOG_POS = ${from};
START REPLICA
  UNTIL SOURCE_LOG_FILE = 'binlog.000001', SOURCE_LOG_POS = ${until}
  USER = 'repl' PASSWORD = '（レプリケーション用のユーザーのパスワード）';
SHOW REPLICA STATUS\\G`}
          />
          <p>
            <code>CHANGE REPLICATION SOURCE TO</code> には、ダンプに書かれていた位置を開始位置として指定します。
            <code>SOURCE_SSL = 1</code> は、<code>db01</code> との通信を暗号化する指定です。
            <code>START REPLICA UNTIL</code> に指定するのは、誤ったSQLの開始位置です。適用が終わったかどうかは{' '}
            <code>SHOW REPLICA STATUS</code> で確認します。
          </p>
          <CodeBlock title="SHOW REPLICA STATUS の結果（抜粋）" lang="txt" code={record.status.join('\n')} />
          <p>
            <code>Replica_SQL_Running</code> が <code>No</code>{' '}
            なので、適用は止まっています。<code>Exec_Source_Log_Pos</code>{' '}
            は適用し終えた位置で、指定した位置と同じです。エラー番号を表す <code>Last_SQL_Errno</code> も0でした。14時38分にダンプの読み込みを始め、15時6分に、誤ったSQLを実行する直前の予約がそろいました。
          </p>
          <h3>mysqlbinlogとRDSで復元する方法</h3>
          <p>
            <code>db01</code> が故障していてレプリカとして接続できないときも、保存しておいたバイナリログのファイルから適用できます。
            <code>mysqlbinlog</code>{' '}
            は、バイナリログの内容をSQLに変換するコマンドです。次の例は、MySQLの公式資料の手順に今回の位置を当てはめたもので、この教材では実行していません。
          </p>
          <Shell
            title="バイナリログの指定した範囲を、restore01で実行する例"
            code={`mysqlbinlog --start-position=${from} --stop-position=${until} \\\n  binlog.000001 | mysql -h restore01 -u root -p`}
          />
          <p>
            RDS for
            MySQLでは、日時を指定すると、その時点の状態の新しいDBインスタンスが作られます。元のデータベースは変わりません。変更の記録は5分ごとに保存されるので、直近の数分は選べないことがあります。復元できる最後の日時は、
            <code>LatestRestorableTime</code> という項目で確認します。
          </p>
          <p>
            どの方法でも、復元先には参加者の名前が入ります。閲覧できる人を本番と同じ範囲にし、照合が終わった後に削除する日を決めておきます。
          </p>
          <Decision
            label="在庫のデータを復元する位置"
            hint="倉庫の在庫テーブルで、15時10分30秒に誤ったDELETEを実行しました。同じ秒に、正しい出荷の記録も2件保存されています。バイナリログをどこまで適用しますか。"
            options={[
              [
                '日時を指定して、15時10分30秒より前まで適用する',
                '同じ秒に入った出荷の記録は、DELETEより前に保存されたものも適用されません。日時の指定は、DELETEの位置を探すために使います。',
              ],
              [
                'DELETEの開始位置を調べ、その直前まで適用する',
                'DELETEより前に保存された出荷の記録は、すべて適用されます。DELETEより後の記録は、本番の在庫テーブルに残っている行と照合します。',
              ],
            ]}
          />
        </>
        <>
          <h2>復元したデータベースに切り替えると、新しい予約が失われる</h2>
          <p>
            <code>restore01</code> に、誤ったSQLの直前の予約がそろいました。アプリの接続先を <code>restore01</code>{' '}
            に変えれば、300件は予約中に戻ります。しかし、誤ったSQLを実行してから受付を止めるまでの8分間にも、申し込みとキャンセルは続いていました。
          </p>
          <p>
            上の表では、予約を種類ごとに分け、5つの戻し方の結果を比べます。最初に表示しているのは、接続先を <code>restore01</code>{' '}
            に切り替えた結果です。8分間に申し込んだ50件が失われ、天体観測会を自分でキャンセルした人の予約も予約中に戻りました。
          </p>
          <h3>復元した予約と本番の予約を比べる</h3>
          <p>
            接続先は <code>db01</code> のままにして、誤って変わった予約だけを戻すことにしました。本番の今の予約と変更履歴を{' '}
            <code>db02</code> から書き出し、<code>restore01</code> の <code>events_now</code>{' '}
            という別のデータベースに読み込みます。同じサーバーにあれば、復元した <code>events_production</code>{' '}
            と1つのSQLで比べられます。
          </p>
          <CodeBlock title="compare.sql" lang="sql" code={extractRegion(compare, 'compare')} />
          <p>このSQLでは、次の書き方を使っています。</p>
          <Rows
            label="compare.sql で使っている書き方"
            columns={['書き方', '意味']}
            rows={[
              ['events_now.reservations n', 'events_now データベースの reservations テーブル。このSQLの中では n と書く'],
              ['LEFT JOIN', '復元した側にない予約や、履歴のない予約も結果に残す。その場合、restored や actions は NULL になる'],
              ['a <=> b', 'a = b と同じ比較をする。片方が NULL のときは、NULL ではなく0を返す'],
              ['GROUP_CONCAT(action ORDER BY id)', '1件の予約に対する操作を、古い順につなげて1つの文字列にする'],
              ["'2027-07-10 05:20:00'", '日本時間の14時20分。データベースにはUTCで保存している'],
            ]}
          />
          <p>実行すると、違いのある予約が、ステータス、履歴、イベントの組み合わせごとに6行で返りました。</p>
          <Rows
            label="compare.sql の結果"
            columns={['restored', 'current_status', 'actions', 'event_id', 'total']}
            rows={compareRows()}
          />
          <p>
            1行目の300件は、直前まで予約中だったのに、変更履歴がないままキャンセル済みになっています。アプリからキャンセルすると{' '}
            <code>booking_changes</code>{' '}
            に履歴が残るので、アプリを使わずに変更されたことが分かります。2行目からは、8分間に参加者が申し込んだり、自分でキャンセルしたりした予約です。受付を続けていたほかのイベントには14時28分より後にも申し込みがありますが、この記録では省いています。
          </p>
          <h3>片方の記録だけで選ぶと、1件を間違える</h3>
          <p>
            アプリからの操作には履歴が残るので、復元しなくても、履歴のない予約を探せば300件を選べるように見えます。本番の予約と履歴だけを使って、流星群の観測会の予約を戻してみました。
          </p>
          {show('履歴だけで選んだ結果を見る', () => setWay('history'))}
          <p>
            流星群の観測会には、13時20分に電話で頼まれ、担当者がSQLでキャンセルした予約が1件ありました。この予約にも履歴がないので、一緒に予約中へ戻っています。
          </p>
          <p>次は、復元した予約とステータスが違うものを、すべて戻してみます。</p>
          {show('違いだけで選んだ結果を見る', () => setWay('different'))}
          <p>
            電話で頼まれた1件は、キャンセル済みのまま残りました。その代わり、天体観測会を14時23分に自分でキャンセルした人の予約が、予約中に戻っています。復元した時点より後の正しい操作も、違いとして見つかるからです。
          </p>
          {show('違いと履歴で選んだ結果を見る', () => setWay('targets'))}
          <p>
            復元した側では予約中、本番ではキャンセル済みで、14時20分以降の履歴がない予約を選ぶと、300件だけが戻りました。対象のイベントも流星群の観測会に限定しています。
          </p>
          <CodeBlock title="targets.sql" lang="sql" code={extractRegion(targets, 'targets')} />
          <p>
            <code>NOT EXISTS</code> は、かっこの中のSQLの結果が0件のときに成り立つ条件です。ここでは、14時20分以降の履歴がない予約だけが残ります。
          </p>
          <h3>選んだ予約だけを戻す</h3>
          <p>
            本番のデータベースを変更する処理は、Rubyで書きました。別の担当者がコードと300件の予約番号をレビューしてから、15時31分に実行しています。
          </p>
          <CodeBlock title="lib/repair.rb" lang="rb" code={extractRegion(repair, 'repair')} />
          <p>
            対象の行をロックしてから件数を数え、300件でなければ例外を発生させます。例外が発生するとトランザクションはロールバックされ、予約は1件も変わりません。戻した予約には、<code>action</code>{' '}
            が <code>corrected</code>{' '}
            の履歴を、操作した担当者の会員IDと一緒に残しました。担当者が記録を直したことを表すために、今回追加した値です。
          </p>
          <p>
            同じ処理をもう一度実行すると、「{record.repair[1]}」という例外が発生しました。1回目で予約中に戻っていて、条件に一致する予約がなくなったためです。
          </p>
          <p>
            キャンセル済みと表示された人が、8分間に申し込み直していることもあります。その人の元の予約も予約中に戻そうとすると、第32章のユニーク制約の重複エラーになり、300件の変更がすべてロールバックされます。実行する前に、300人の中に申し込み直した人がいないことも確認しました。
          </p>
          <Decision
            label="会議室の開始時刻を元に戻す"
            hint="会議室の予約システムで、誤ったSQLを実行し、30件の開始時刻を変えてしまいました。復元したデータと比べると、本番では32件の開始時刻が違います。どのように戻しますか。"
            options={[
              [
                '32件とも、復元したデータの開始時刻に戻す',
                '誤ったSQLの後に、予約した人が自分で変えた2件も前の時刻に戻ります。その人は、変更した時刻に会議室を使えません。',
              ],
              [
                '変更履歴を調べ、本人が変えた2件を除いて戻す',
                '戻す件数が、誤ったSQLで変わった30件と一致します。除いた2件は、本人が変更した時刻のまま残ります。',
              ],
            ]}
          />
        </>
        <>
          <h2>300件を戻すと、定員を超えた</h2>
          <p>
            キャンセル済みの予約は、残席数の計算に入りません。誤ったSQLを実行した後、満席だった流星群の観測会には300席の空きがあると判定され、受付を止めるまでに新しい予約が入りました。300件を戻した時点で、予約中は346件です。最初に頼まれていた重複の2件をアプリの画面からキャンセルし、344件になりました。
          </p>
          <p>
            定員は300人なので、44人超えています。上のスライダーで受付を止めた時刻を遅くすると、超える人数が増えます。
          </p>
          {show('15時20分まで受付を続けた場合を見る', () => setReopened({ at: pauseRange[1], capacity: '300' }))}
          <p>
            照合が終わる15時20分まで受付を続けた場合は、定員を298人超える計算になりました。誤ったデータをもとに新しい予約が入り続けるときは、原因や戻し方が決まっていなくても、先に受付を止めます。
          </p>
          <h3>増えた人数の扱いは、主催者が決める</h3>
          <p>
            8分間に申し込んだ人も、完了画面で予約できたことを確認しています。その予約を取り消すか、定員を増やすかは、会場の広さやスタッフの人数によって決まるので、開発チームだけでは判断できません。主催者が会場に確認し、15時45分に、定員を350人に増やすと決めました。
          </p>
          {show('14時28分に止め、定員を350人にした結果を見る', () => setReopened({ at: minuteOf(timeOf('pause')), capacity: '350' }))}
          <p>予約中の344件に対して、残りは6席です。受付を再開する前に、次の4つを確認しました。</p>
          <ul>
            <li>
              <code>db01</code> と <code>db02</code> の予約中の件数が、どちらも計算どおりの344件になっている
            </li>
            <li>募集ページに、残席数が6と表示される</li>
            <li>本番のデータベースで直接SQLを実行する作業を、全員が止めている</li>
            <li>
              通知と決済の照合が終わるまで、<code>job01</code> のSidekiqは再開しない
            </li>
          </ul>
          <h3>再開までの90分の内訳</h3>
          <p>
            15時50分に受付を再開しました。誤ったSQLを実行してから90分なので、RTOの2時間以内です。申し込みの記録は1件も失われず、RPOも満たしました。90分の内訳は次のとおりです。
          </p>
          <Rows label="受付を再開するまでの作業" columns={['作業', '時刻', 'かかった時間']} rows={spentRows()} />
          <p>
            ダンプの読み込みとバイナリログの適用にかかったのは28分で、全体の3分の1より短い時間です。残りは、気づくまでの時間と、準備、照合、判断に使いました。RTOを満たせるかを見積もるときは、復元のコマンドにかかる時間だけで計算しないようにします。
          </p>
          <p>
            参加者の予約は元に戻りました。ただし、14時20分から28分までの間、Sidekiqはキャンセル済みに変わった予約をもとに動いていました。間違ったキャンセルの通知や返金が、参加者に届いているかもしれません。第68章では、Sidekiqを再開する前に、通知と決済の記録を外部サービスの記録と照合します。
          </p>
          <Decision
            label="病院の予約を再開する時期"
            hint="病院の予約システムで、誤って削除した午後の予約30件を復元しました。その間に電話で受けた予約が8件あり、そのうち3件は、復元した予約と時刻が重なっています。Webの受付をいつ再開しますか。"
            options={[
              [
                'すぐに再開し、重なった3件は来院したときに調整する',
                '同じ時刻に2人が来院し、どちらかを長く待たせます。時刻の変更をお願いする連絡も、当日まで遅れます。',
              ],
              [
                '重なった3件の扱いを病院に決めてもらい、その後に再開する',
                'どちらの人に時刻を変えてもらうかを、病院が決めて先に連絡できます。急ぐ予約があれば、その間は電話で受け付け、空いている時刻を人が確認します。',
              ],
            ]}
          />
        </>
      </Reading>
    </>
  )
}
