import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import { Hint, Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion } from '../../components/code'
import { Panel, usePanel } from '../../components/Lab'
import { Decision, Rows } from '../../components/Workshop'
import {
  average,
  fold,
  keyData,
  man,
  mb,
  purgeData,
  replicaData,
  sizeOf,
  swapData,
  type KeyKind,
  type PurgeWay,
  type ShardTask,
  type SwapWay,
} from '../../labs/growth/tables'
import { compareRows, emojiData } from '../../labs/growth/charset'
import { msText, num, secText } from '../../labs/growth/words'
import { outOfRange } from '../../labs/idLimit'
import { CharsetLab, type CharsetView } from './CharsetLab'
import { KeysLab, PurgeLab, ReplicaLab, ShardLab, SwapLab, type ReplicaView } from './TablesLab'
import publicId from '../../../examples/primary_keys/public_id.rb?raw'
import databaseYml from '../../../examples/read_replica/database.yml?raw'
import replicaModel from '../../../examples/read_replica/application_record.rb?raw'
import replicaSetup from '../../../examples/read_replica/setup.rb?raw'
import replicaApp from '../../../examples/read_replica/app.rb?raw'
import eventTotals from '../../../examples/read_replica/event_totals.rb?raw'
import tableSizes from '../../../examples/partitions/table_sizes.sql?raw'
import purgeRb from '../../../examples/partitions/purge.rb?raw'
import createLogs from '../../../examples/partitions/create_search_logs.rb?raw'
import logPartitions from '../../../examples/partitions/search_log_partitions.rb?raw'
import changeReason from '../../../examples/table_swap/change_reason.rb?raw'
import usedIds from '../../../examples/id_limit/used.sql?raw'
import oldColumns from '../../../examples/emoji_name/find_columns.sql?raw'
import toUtf8mb4 from '../../../examples/emoji_name/convert.sql?raw'
import sameValues from '../../../examples/emoji_name/same_values.sql?raw'
import shardModel from '../../../examples/shards/application_record.rb?raw'

const { number, v4_text, v7 } = keyData.kinds
const { lag } = replicaData
const { ways, summary } = purgeData
const half = (purgeData.per_month * purgeData.months) / 2

export function Tables({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [key, setKey] = useState<KeyKind>('number')
  const [reading, setReading] = useState<ReplicaView>({ way: 'replica', state: 'late' })
  const [purge, setPurge] = useState<PurgeWay>('delete')
  const [swap, setSwap] = useState<SwapWay>('direct')
  const [coded, setCoded] = useState<CharsetView>({ task: 'note', charset: 'utf8mb3', text: '楽しみです🔭', way: 'direct', collation: 'utf8mb4_0900_ai_ci' })
  const [task, setTask] = useState<ShardTask>('ids')
  return (
    <>
      <Panel ref={panel}>
        {tab === 0 ? (
          <KeysLab kind={key} select={setKey} />
        ) : tab === 1 ? (
          <ReplicaLab view={reading} select={setReading} />
        ) : tab === 2 ? (
          <PurgeLab way={purge} select={setPurge} />
        ) : tab === 3 ? (
          <SwapLab way={swap} select={setSwap} />
        ) : tab === 4 ? (
          <CharsetLab view={coded} select={setCoded} />
        ) : (
          <ShardLab task={task} select={setTask} />
        )}
      </Panel>
      <Reading id="83" tab={tab}>
        <>
          <h2>予約番号をUUIDに変えたいという提案</h2>
          <p>
            予約のテーブルを見直す話し合いで最初に出たのは、主キーをUUIDに変える案です。予約の確認ページのURLは{' '}
            <code>/reservations/9812345</code>{' '}
            のように予約番号で終わります。そのため、予約がおよそ何件あるかが分かり、ほかの人の予約番号も推測できます。変えるなら、行がさらに増える前に済ませたいという提案でした。
          </p>
          <p>
            UUIDは128ビットの値で、別々のサーバーで作っても重複することはまずありません。Rubyでは{' '}
            <code>SecureRandom.uuid</code> で作り、次のような36文字で表します。
          </p>
          <CodeBlock title="SecureRandom.uuid で作った2つのUUID" lang="txt" code={keyData.examples.v4.join('\n')} />
          <p>
            実習では、IDの付け方だけが違う5つのテーブルに、同じ{man(keyData.total)}
            件の予約を追加しました。最初の表示は今と同じ連番です。
          </p>
          {show('UUIDを文字列で保存する', () => setKey('v4_text'))}
          <p>
            保存した予約の内容は同じなのに、テーブルとインデックスの合計は{sizeOf('number')}MBから{sizeOf('v4_text')}
            MBに増えました。理由は2つあります。
          </p>
          <h3>行は主キーの順に保存される</h3>
          <p>
            InnoDBは主キーのインデックスの中に、行のデータをすべて保存します。このインデックスをクラスタインデックスと呼びます。行は主キーの順に並び、16KBずつの「ページ」に分けて保存されます。MySQLがファイルを読み書きするときの単位もページです。
          </p>
          <p>
            実習の「最初の5,000件が入ったページ」の図では、縦の棒1本が1ページを、塗った高さが使っている割合を表します。連番のテーブルでは、新しい行はいつも最後のページに入ります。いっぱいになると次のページを使うので、平均で
            {average('number')}%まで使っていました。
          </p>
          <p>
            <code>SecureRandom.uuid</code>{' '}
            が作るのは、バージョン4（v4）と呼ばれる、ほぼ全体が乱数のUUIDです。新しい行は並びの途中のページに入ります。そのページに空きがなければ、MySQLはページを2つに分け、行の約半分を新しいページに移します。分けた後のページには空きが残るので、使用率は平均で
            {average('v4_text')}%でした。
          </p>
          <p>
            30万件を追加する間にMySQLが数えたページの分割は、連番の{num(number.splits)}回に対して、文字列のUUIDでは
            {num(v4_text.splits)}回です。この回数には、最後のページの次に新しいページを作った回数と、ほかのインデックスの分も含みます。
          </p>
          <h3>ほかのインデックスにも主キーが入る</h3>
          <p>
            もう1つの理由はほかのインデックスの大きさです。第80章で見たとおり、InnoDBはどのインデックスの最後にも主キーの値を加えます。主キーを8バイトの整数から36文字に変えると、イベントIDや会員IDのインデックスまで大きくなります。
          </p>
          <p>
            テーブルやインデックスが大きくなると、全部をメモリに置けなくなります。MySQLは読み書きするページを、バッファプールというメモリの領域に置きます。空きがなくなると、しばらく使っていないページから追い出し、必要になったときにファイルから読み直します。
          </p>
          <p>
            実習ではバッファプールを{mb(keyData.pool)}MBに制限しました。30万件を追加する間に読み直したページは、連番では{num(number.reads)}ページ、文字列のUUIDでは
            {num(v4_text.reads)}
            ページです。v4では行を追加するページが毎回変わるので、テーブルのほぼ全体をメモリに置けないと読み直しが増えます。本番環境のようにファイルがディスクにあれば、読み直すたびにディスクの読み取りを待ちます。
          </p>
          <h3>バッファプールを大きくする前に調べること</h3>
          <p>
            バッファプールを大きくすれば、読み直しは減ります。大きさを決めるのは <code>innodb_buffer_pool_size</code>{' '}
            という設定で、RDSでは最初からDBのメモリに合わせた値になっています。変えるときは、RDSの設定をまとめたパラメータグループを使います。その前に、ファイルから読み直した回数を表す{' '}
            <code>Innodb_buffer_pool_reads</code> を10分おきに記録し、増える時間と画面が遅い時間が重なるかを調べます。重なっていなければ、原因はほかにあります。
          </p>
          <p>
            保存を速くする方法として、<code>innodb_flush_log_at_trx_commit</code> や <code>sync_binlog</code>{' '}
            の変更が紹介されていることもあります。どちらも、コミットした変更をすぐにディスクへ書き出すかどうかの設定です。デフォルトの1ではコミットのたびに書き出します。ほかの値にすると書き出す回数は減りますが、サーバーが異常終了したときに、完了画面を表示した予約が失われることがあります。予約や支払いを保存するDBでは1のままにします。
          </p>
          <h3>時刻の順に並ぶUUID</h3>
          <p>
            UUIDのバージョン7（v7）は、先頭の48ビットに作成した時刻をミリ秒の単位で入れ、残りのほとんどを乱数にします。Ruby 3.3からは{' '}
            <code>SecureRandom.uuid_v7</code>{' '}
            で作れます。1ミリ秒ずらして作った2つを比べると、時刻を表す先頭の12桁は1だけ違い、後ろの部分は乱数なので似ていません。
          </p>
          <CodeBlock title="1ミリ秒ずらして作った2つのUUID v7" lang="txt" code={keyData.examples.v7.join('\n')} />
          {show('UUID v7をバイナリで保存する', () => setKey('v7'))}
          <p>
            新しい行が最後のページに入るので、使用率は{average('v7')}
            %になりました。文字列ではなく16バイトの <code>BINARY(16)</code>{' '}
            で保存したので、ほかのインデックスも小さくなり、合計は{sizeOf('v7')}MB、読み直したのは{num(v7.reads)}
            ページです。v4もバイナリで保存すれば、ほかのインデックスはほぼ同じ大きさになります。それでも行の追加は途中のページに分かれるので、使用率は
            {average('v4')}%にとどまりました。
          </p>
          <p>
            実習に表示した追加の時間は1回だけ測った値で、同じPCで動いていたほかの処理の影響を受けています。ここでは、大きさと読み直したページの数で比べます。
          </p>
          <h3>主キーは変えず、URLに使う値を追加する</h3>
          <p>
            このサービスでは主キーを連番のままにします。予約の主キーの型を変えると、予約を参照している変更履歴や決済のテーブルも変えることになるからです。番号を推測されても、ほかの人の予約は表示されません。第14章で、本人の予約だけを探す{' '}
            <code>@account.reservations.find(params[:id])</code>{' '}
            に変えてあります。主キーをUUIDに変えた場合も、URLを開いた人が本人かどうかは分からないので、この確認は省けません。
          </p>
          <p>予約の件数を知られたくないだけなら、URLに使う値のカラムを追加します。</p>
          <CodeBlock title="db/migrate/…_add_public_id_to_reservations.rb" lang="rb" code={extractRegion(publicId, 'migration')} />
          <CodeBlock title="app/models/reservation.rb" lang="rb" code={extractRegion(publicId, 'model')} />
          <CodeBlock title="app/controllers/reservations_controller.rb" lang="rb" code={extractRegion(publicId, 'controller')} />
          <p>
            <code>before_create</code> のブロックは予約を初めて保存する直前に実行されます。<code>to_param</code> は、
            <code>reservation_path(@reservation)</code>{' '}
            のようにURLを作るとき、IDの代わりに使う値を返すメソッドです。
          </p>
          <p>
            <code>reservations</code>{' '}
            は申し込みのたびに使うテーブルなので、どちらのマイグレーションにも第70章のようにタイムアウトとアルゴリズムを指定します。
          </p>
          <p>
            既存の予約の <code>public_id</code> は <code>NULL</code> なので、第70章のバックフィルで値を入れてから <code>to_param</code>{' '}
            を追加します。送信済みのメールには番号のURLが残っています。番号で開いた場合も、しばらくは表示できるようにしておきます。
          </p>
          <p>
            <code>to_param</code> を追加すると、キャンセルや主催者の画面のURLも変わります。先に、予約を <code>find(params[:id])</code>{' '}
            で探しているコントローラーを、すべて <code>find_by!</code>{' '}
            に直してください。残っていると404になるほか、<code>12f3…</code>{' '}
            のように数字で始まる値では、予約番号12の別の予約が見つかります。
          </p>
          <p>
            実習の「連番と公開用のUUID」では、合計が{sizeOf('public')}
            MBになりました。カラムとインデックスが1つずつ増えた分だけ大きくなりますが、イベントIDと会員IDのインデックスは元の大きさのままです。
          </p>
          <h3>UUIDを主キーにする場合</h3>
          <p>
            サーバーに保存する前にIDを決めたいときは、UUIDを主キーにします。スマートフォンで作ったデータを後から送る場合や、別々のデータベースで作った行を1つのテーブルに集める場合です。新しく作るテーブルなら、v7を{' '}
            <code>BINARY(16)</code>{' '}
            で保存します。Rails 8.1には、MySQLに保存した16バイトの値と36文字の表記を変換する型がないので、変換する処理は自分で用意します。v7を外部に公開すると、作成した時刻も知られます。
          </p>
          <Hint>
            Rails 5.0までは、主キーのデフォルトが4バイトの <code>INT</code>{' '}
            でした。番号が上限の2,147,483,647に達すると「{keyData.int_limit}
            」というエラーになり、1件も追加できなくなります。残りの番号を調べるSQLと、<code>BIGINT</code>{' '}
            に変える手順は、テーブルの入れ替えの節で説明します。
          </Hint>
          <Decision
            label="配達の記録のID"
            hint="配達員がスマートフォンで配達の記録を作り、電波の届く場所でまとめてサーバーへ送ります。通信が途中で切れると、同じ記録をもう一度送ります。記録のIDをどう決めますか。"
            options={[
              [
                'サーバーに届いたときに連番を付ける',
                'テーブルは小さく済みます。ただし、連番だけでは同じ記録が2回届いたことが分からず、2件とも保存されます。重複を防ぐには、スマートフォンで作った値を保存するカラムとユニークインデックスも必要です。',
                false,
              ],
              [
                'スマートフォンでUUID v7を作り、主キーにする',
                '送る前にIDが決まるので、2回目に届いた記録は主キーの重複で保存されません。スマートフォンの時計がずれていると、届いた順とIDの順は一致しないので、並べ替えにはサーバーで保存した時刻を使います。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>申し込んだ予約が一覧に表示されない</h2>
          <p>
            月の初めは、すべてのイベントについて前月の予約を数える処理と新しい申し込みが重なり、MySQLのサーバー <code>db01</code>{' '}
            のCPU使用率が上がります。そこで、同じデータを持つサーバー <code>db02</code>{' '}
            を追加し、読み取りに使うことにしました。変更を受け付ける <code>db01</code> をプライマリ、<code>db01</code>{' '}
            の変更を受け取って読み取りに使う <code>db02</code> をリードレプリカと呼びます。
          </p>
          <p>
            最初はGETのリクエストで実行する <code>SELECT</code> の接続先をすべて <code>db02</code>{' '}
            に変えました。すると「申し込んだのに、予約の一覧に表示されない」という問い合わせが届きました。
          </p>
          <p>
            実習は <code>db02</code> に変更を反映する処理を止め、反映が遅れた状態で伊藤さんが申し込んだ記録です。予約は{' '}
            <code>db01</code> に保存されています。伊藤さんが開いた一覧も、主催者が開いた名簿も <code>db02</code>{' '}
            から読むので、伊藤さんの予約はまだ表示されません。
          </p>
          <p>
            <code>db01</code> は、変更が <code>db02</code>{' '}
            に反映されるのを待たずにコミットを終えます。反映されるまでの遅れをレプリケーション遅延と呼びます。同じPCで動かした2台では、1件の予約が反映されるまでに{msText(lag.quiet.median)}かかりました（20回の中央値）。
          </p>
          {show('反映が追いついている場合', () => setReading({ way: 'replica', state: 'ready' }))}
          <p>
            反映が終わっていれば、同じ設定でも予約が表示されます。遅れたときだけ起きるので、開発環境で試しても気づきにくい問題です。
          </p>
          <h3>接続先を選ぶ設定</h3>
          <p>
            Railsでは <code>config/database.yml</code> に2つの接続先を書き、どちらを書き込みと読み取りに使うかをモデルに指定します。
          </p>
          <CodeBlock title="config/database.yml" lang="yml" code={extractRegion(databaseYml, 'database')} />
          <CodeBlock title="app/models/application_record.rb" lang="rb" code={extractRegion(replicaModel, 'model')} />
          <p>
            <code>primary_abstract_class</code> は <code>rails new</code> でアプリを作ったときから書かれている行です。追加した <code>connects_to</code> では、書き込みの <code>writing</code> と読み取りの <code>reading</code> に、<code>database.yml</code> に書いた接続先の名前を指定します。
          </p>
          <p>
            <code>replica: true</code> を付けると、Railsは <code>db:migrate</code>{' '}
            などのテーブルを変えるコマンドを、その接続先では実行しません。テーブルの変更も <code>db01</code> から届くからです。
            <code>events_reader</code> は <code>SELECT</code> だけを許可したMySQLのユーザーです。
          </p>
          <p>
            <code>REPLICA_PASSWORD</code> は第76章で <code>DB_PASSWORD</code>{' '}
            を登録したシークレットに加えます。開発、テスト、ステージングの環境にも同じ2つの名前で接続先を書きます。
            <code>primary_replica</code> がない環境では、モデルを読み込むときにエラーになり、第73章のCIも失敗します。
          </p>
          <p>
            <code>writing</code> と <code>reading</code> はロールと呼ばれ、何も指定しなければ <code>writing</code>{' '}
            の接続先を使います。レプリカから読む処理は <code>connected_to</code> のブロックに入れます。
          </p>
          <CodeBlock title="app/models/event_totals.rb" lang="rb" code={extractRegion(eventTotals, 'totals')} />
          <p>
            <code>all_month</code>{' '}
            はその月の初めから終わりまでの範囲を返します。前月の集計なら、反映が数秒遅れても結果は変わりません。レプリカで実行する処理をこのように1つずつ選べば、申し込んだ直後の画面には影響しません。
          </p>
          <h3>書き込んだ直後はプライマリから読む</h3>
          <p>
            多くの画面の読み取りをレプリカに移したいときは、Railsの自動の切り替えを使います。
            <code>bin/rails generate active_record:multi_db</code>{' '}
            で設定ファイルを作ります。最初はすべての行がコメントになっているので、次の3つの設定と、それを囲む{' '}
            <code>Rails.application.configure</code> のブロックから <code>#</code> を外します。
          </p>
          <CodeBlock title="config/initializers/multi_db.rb" lang="rb" code={extractRegion(replicaSetup, 'selector')} />
          {show('書き込みの後の2秒はプライマリから読む', () => setReading({ way: 'selector', state: 'late' }))}
          <p>
            GETとHEADのリクエストではレプリカを、それ以外のリクエストではプライマリを使うようになります。RailsはPOSTなどを処理した時刻をセッションに保存し、
            <code>delay</code>{' '}
            の2秒が過ぎるまでは、同じセッションのGETでもプライマリを使います。伊藤さんには、申し込んだ予約が表示されました。
          </p>
          <p>
            主催者は書き込みをしていないので、名簿は <code>db02</code>{' '}
            から読みます。伊藤さんの予約はまだ表示されません。2秒後に伊藤さんが一覧を開き直すと、表示されていた予約が消えました。反映が終わる前に、接続先が{' '}
            <code>db02</code> に戻ったからです。
          </p>
          <p>
            <code>delay</code>{' '}
            はふだんの遅れより長い時間にします。それでも、設定した時間より遅れることはあります。申し込みの結果のように必ず新しい内容を表示する画面では、読み取る処理を{' '}
            <code>connected_to(role: :writing)</code> のブロックに入れ、いつも <code>db01</code> から読みます。
          </p>
          <p>
            第71章の <code>/ready</code> もGETなので、そのままでは <code>db02</code> に接続できるかを調べ、<code>db01</code>{' '}
            が停止していても200を返します。SQLを実行する行を、同じ <code>connected_to(role: :writing)</code>{' '}
            のブロックに入れます。
          </p>
          <h3>1回の更新が大きいと遅れる</h3>
          <p>
            遅れが大きくなる原因の1つは、多くの行を1回で変えるSQLです。{man(lag.rows)}行を1回の <code>UPDATE</code>{' '}
            で更新し、その直後に予約を1件追加すると、反映されるまでに{secText(lag.once.arrived)}かかりました。
            <code>db02</code> は <code>db01</code>{' '}
            でコミットされた順に変更を反映するので、予約の反映は20万行の更新が終わるのを待ちます。1,000行ずつに分けて更新した場合は
            {msText(lag.batches.arrived)}でした。
          </p>
          <p>
            遅れを監視するには <code>db02</code> で <code>SHOW REPLICA STATUS</code> を実行し、
            <code>Seconds_Behind_Source</code> の秒数を調べます。反映する処理を止めている間、この値は0ではなく <code>NULL</code>{' '}
            でした。秒数が大きいときだけでなく、<code>NULL</code> のときにも通知します。RDS for MySQLならCloudWatchの <code>ReplicaLag</code>{' '}
            でも同じ秒数が分かり、反映が止まっている間の値は -1 です。Aurora MySQLはレプリカの仕組みが違うので、CloudWatchの{' '}
            <code>AuroraReplicaLag</code> で調べます。単位は秒ではなくミリ秒です。ほかの違いは第87章で扱います。
          </p>
          <h3>GETの中の更新がエラーになる</h3>
          <p>
            自動の切り替えを有効にすると、イベントの詳細ページが500エラーになりました。閲覧数を数えるために、GETの処理の中でDBを更新していたからです。
          </p>
          <CodeBlock title="app/controllers/events_controller.rb" lang="rb" code={extractRegion(replicaApp, 'views')} />
          <CodeBlock title="発生した例外" lang="txt" code={`${replicaData.write_in_get.error}\n${fold(replicaData.write_in_get.message, 'UPDATE', 'SET', 'WHERE')}`} />
          <p>
            Railsは、GETの処理の中でDBを更新するとエラーにします。書き込みの直後で <code>db01</code>{' '}
            から読んでいる間も同じです。閲覧数の更新はジョブに移しました。自動の切り替えを有効にする前に、ステージング環境ですべての画面を開き、ほかにもGETで更新している処理がないかを確認します。
          </p>
          <p>
            この切り替えの対象はリクエストの処理だけです。ジョブは何も書かなければプライマリを使います。集計のジョブでレプリカを使うときは、
            <code>EventTotals</code> のように <code>connected_to</code> を書きます。
          </p>
          <h3>レプリカを増やしても書き込みは減らない</h3>
          <p>
            <code>db01</code> で実行した書き込みは <code>db02</code> でもすべて実行されます。レプリカで減らせるのは{' '}
            <code>db01</code> の <code>SELECT</code> だけです。レプリカにもDBサーバー1台分の料金がかかるので、先にインデックスとキャッシュで{' '}
            <code>SELECT</code> を減らします。
          </p>
          <p>
            <code>db02</code>{' '}
            を停止すると、申し込みは保存できましたが、名簿のページは500エラーになりました。Railsはレプリカに接続できなくても、自動でプライマリに切り替えません。レプリカが故障したときや、止めて作業するときのために、
            <code>REPLICA_HOST</code> を <code>db01</code> に変え、PumaとSidekiqを停止してから起動する手順を用意しておきます。
          </p>
          <Decision
            label="夜間に遅れるレプリカ"
            hint="通販サイトでは毎晩2時に、注文の明細300万行を1回の UPDATE で更新します。その間、レプリカは5分以上遅れます。夜間も注文は入ります。どう対応しますか。"
            options={[
              [
                '1,000行ずつに分けて更新する',
                '遅れの原因がなくなり、注文した人にも、ほかの人にも新しい内容が表示されます。途中で止まったときに続きから再開できるように、どこまで更新したかを保存します。更新が終わるまでの時間は延びるので、朝までに終わるかを測っておきます。',
                true,
              ],
              [
                'delay を6分に延ばす',
                '注文した本人には、いつも新しい内容が表示されます。書き込みをした人のGETが6分間プライマリに集まるので、レプリカに移した負荷の一部が戻ります。書き込みをしていない店舗の担当者には、古い内容が表示されたままです。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>古い記録の削除が終わらない</h2>
          <p>
            バックアップに時間がかかる原因を探すため、テーブルごとの大きさを調べました。<code>information_schema.TABLES</code>{' '}
            には、行のデータとインデックスの大きさがバイト数で入っています。
          </p>
          <CodeBlock title="大きい順に5つのテーブルを調べるSQL" lang="sql" code={tableSizes.trim()} />
          <p>
            <code>DATABASE()</code> は接続しているデータベースの名前を返します。<code>TABLE_ROWS</code>{' '}
            は推定した行数なので、正確な件数は <code>COUNT(*)</code> で数えます。
          </p>
          <p>
            一番大きかったのは予約ではなく、第81章で同義語を決めるために調べた <code>search_logs</code>{' '}
            でした。検索のたびに1行増えるので、予約よりも速く増えます。検索される語は季節によって変わるので、新しい1年分だけを残すことにしました。それより古い行を1回の{' '}
            <code>DELETE</code> で削除しようとしましたが、30分たっても終わらないので中止しました。
          </p>
          <p>
            実習は行を減らして試した記録です。12か月分の{man(purgeData.total)}行のうち、古い半年分の{man(half)}
            行を削除しました。1回の <code>DELETE</code> には{secText(ways.delete.ms)}
            かかりました。データをメモリ上に置いて測った時間なので、ディスクに保存した数千万行ならさらに長くなります。<code>DELETE</code>{' '}
            は行を1つずつ読み、中止したときに元に戻せるように、削除する前の値をundoログ（第41章）に記録します。行が多いほど、中止した後に元に戻す時間も長くなります。
          </p>
          <p>
            次に、第70章のバックフィルと同じ <code>in_batches</code>{' '}
            で1,000行ずつ削除しました。<code>...Time.zone.local(2027, 1)</code>{' '}
            は、日本時間の2027年1月1日0時より前という範囲です。
          </p>
          <CodeBlock title="1,000行ずつ削除するコード" lang="rb" code={extractRegion(purgeRb, 'batches')} />
          {show('1,000行ずつ削除する', () => setPurge('batches'))}
          <p>
            合計の時間は{secText(ways.batches.ms)}
            に延びました。その代わり1,000行ごとにコミットするので、途中で止めても続きから再開でき、レプリカへの反映も遅れにくくなります。急がない削除なら、この方法を選びます。
          </p>
          <h3>行を削除してもファイルは小さくならない</h3>
          <p>
            どちらの方法でも、ファイルの大きさは変わりませんでした。空いた場所は後から追加する行に使われます。ファイルを小さくするには、
            <code>OPTIMIZE TABLE</code>{' '}
            でテーブルを作り直します。作り直す間も書き込みは受け付けますが、新しいファイルを作れるだけのディスクの空きが必要です。
          </p>
          <h3>月ごとのパーティションに分ける</h3>
          <p>
            毎月増え、古い月から削除する記録には、月ごとに分けて保存する方法があります。1つのテーブルの行をカラムの値によって分け、別々のファイルに保存したとき、分けた1つ1つをパーティションと呼びます。新しく作るテーブルなら、マイグレーションを次のように書きます。
          </p>
          <CodeBlock title="db/migrate/…_create_search_logs.rb" lang="rb" code={extractRegion(createLogs, 'migration')} />
          <CodeBlock
            title="app/models/search_log_partitions.rb（SearchLogPartitions の一部）"
            lang="rb"
            code={extractRegion(logPartitions, 'define')}
          />
          <p>
            <code>PARTITION BY RANGE COLUMNS (created_at)</code> で、分けるために使うカラムを指定します。最初のパーティション{' '}
            <code>p202607</code> には日本時間の2026年7月までの行が入ります。DBに保存した日時はUTCなので、<code>define</code>{' '}
            は日本時間の8月1日0時を <code>2026-07-31 15:00:00</code> に変換して境界にします。<code>to_fs(:db)</code>{' '}
            は日時をDBに保存するときの形の文字列にするメソッドです。
          </p>
          {show('古い半年分のパーティションを削除する', () => setPurge('drop'))}
          <p>
            <code>DROP PARTITION</code>{' '}
            は行を1つずつ読まずに、その月のファイルを削除します。同じ30万行を{msText(ways.drop.ms)}
            で削除し、ファイルも小さくなりました。元に戻せないので、必要な行が残っていないかを先に確認します。
          </p>
          <p>
            パーティションごとにファイルが分かれ、それぞれに空きができます。1か月が{man(purgeData.per_month)}
            行しかないこの記録では、分けない場合に{mb(ways.delete.before)}MBだったテーブルが、分けると{mb(ways.drop.before)}
            MBになりました。行の少ないテーブルを細かく分けると、かえって大きくなります。
          </p>
          <h3>パーティションを使えるテーブル</h3>
          <p>
            どのテーブルでも分けられるわけではありません。主キーを <code>id</code> だけにして同じテーブルを作ると、次のエラーになりました。
          </p>
          <CodeBlock title="主キーが id だけのテーブルを分けた結果" lang="txt" code={fold(purgeData.key_error, '(prefixed')} />
          <p>
            インデックスもパーティションごとに分かれます。MySQLはほかのパーティションに同じ値があるかどうかを調べないので、主キーとユニークインデックスには、分けるために使うカラムを含める必要があります。
            <code>search_logs</code> の主キーは <code>id</code> と <code>created_at</code>{' '}
            の組にしました。2つ以上のカラムの組を使う主キーを、複合主キーと呼びます。
          </p>
          <p>
            すでに行があるテーブルを分けるときは、主キーの変更と <code>PARTITION BY</code> を1つの <code>ALTER TABLE</code>{' '}
            に書きます。すべての行をコピーし終わるまで書き込みが待つので、<code>search_logs</code>{' '}
            は次の節の方法で変更しました。
          </p>
          <p>
            Rails 7.1からは複合主キーのテーブルもモデルで使えます。1件を探すときは{' '}
            <code>SearchLog.find([id, created_at])</code> のように2つの値を配列で渡します。
          </p>
          <p>外部キーのあるテーブルも分けられません。予約の変更履歴で試すと、次のエラーになりました。</p>
          <CodeBlock title="外部キーのあるテーブルを分けた結果" lang="txt" code={purgeData.foreign_key_error} />
          <p>
            検索の条件に <code>created_at</code> を書けば、MySQLは必要なパーティションだけを読みます。検索語だけで探すと、
            {purgeData.partitions.length}個のパーティションをすべて読みました。パーティションは、期間でまとめて削除し、期間を指定して読むテーブルに使います。予約と変更履歴は、外部キーを残すために分けません。
          </p>
          <h3>翌月の分を作り忘れると保存できない</h3>
          <p>2027年7月分までしかないテーブルに9月の記録を保存すると、次のエラーになりました。</p>
          <CodeBlock title="入れるパーティションがない行を追加した結果" lang="txt" code={purgeData.no_partition} />
          <p>
            次の <code>rotate</code> は、翌月と翌々月の分がなければ追加し、12か月より古い分を削除するメソッドです。残す月数は <code>KEEP</code>{' '}
            という定数に入れてあります。<code>select_values</code> はSQLの結果の最初のカラムの値を配列で返すメソッドです。
          </p>
          <CodeBlock
            title="app/models/search_log_partitions.rb（SearchLogPartitions の一部）"
            lang="rb"
            code={extractRegion(logPartitions, 'rotate')}
          />
          <p>
            第59章の定期実行で <code>SearchLogPartitions.rotate</code> を毎日呼び出せば、1回失敗しても翌日に追加されます。
            <code>lock_wait_timeout</code>{' '}
            を5秒にしたのは、第70章で見たとおり、<code>ALTER TABLE</code> が待っている間、後から来た処理も待つからです。
          </p>
          <p>
            パーティションの定義は <code>db/schema.rb</code>{' '}
            にも書かれます。CIではこのファイルからDBを作るので、書かれている最後の月が過ぎると、検索の記録を保存するテストが失敗します。テストの準備でも{' '}
            <code>rotate</code> を実行します。
          </p>
          <h3>残す期間は使い道で決める</h3>
          <p>
            前の年の同じ月と比べるために残している記録なら、必要なのは月ごとの件数だけです。件数を計算して別のテーブルに保存し、元の行を削除します。このように、計算した件数や合計を保存するテーブルをサマリーテーブルと呼びます。月ごとの件数を調べる時間は、約30万行の{' '}
            <code>search_logs</code> から数えると{msText(summary.raw_ms)}、{summary.summed}
            行のサマリーテーブルなら{msText(summary.summed_ms)}でした（どちらも5回の中央値）。
          </p>
          <p>
            契約などで元の行を残す必要があれば、CSVなどのファイルに書き出してS3に保存します。テーブルから削除する前に、書き出した件数を照合し、ファイルを読み込めることも確認します。
          </p>
          <p>
            何年分ものデータを毎回違う条件で集計したい場合は、データウェアハウスにコピーします。データウェアハウスは大量のデータの集計や分析のために作られたデータベースで、Amazon
            Redshiftなどがあります。コピーする処理と料金が増えるので、決まった集計だけなら、レプリカとサマリーテーブルを先に使います。
          </p>
          <Decision
            label="入退室の記録"
            hint="ビルの入退室の記録が毎日50万行増えます。1年を過ぎた記録は削除します。記録のテーブルには社員のテーブルを参照する外部キーがあります。古い記録をどう削除しますか。"
            depends="存在しない社員の記録をこれからもDBで防ぐことと、削除を短い時間で終えることの、どちらを優先するかで決めます。先に、50万行の削除が朝までに終わるかを測ります。"
            options={[
              [
                '外部キーを残し、毎晩1,000行ずつ削除する',
                '存在しない社員の記録が保存されるのを、これからもDBで防げます。増えるのと同じ50万行を、毎晩削除し続けることになります。朝までに終わるか、レプリカの遅れが大きくならないかを監視します。',
                true,
              ],
              [
                '外部キーを削除し、月ごとのパーティションに分ける',
                '1か月分をすぐに削除でき、ファイルも小さくなります。存在しない社員のIDが保存されるのをDBで防げなくなるので、保存する処理で調べます。社員を削除したときに記録をどう扱うかも決めておきます。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>カラムの型を変える間、申し込みが待たされた</h2>
          <p>
            主催者が予約をキャンセルするとき、参加者に伝える理由を変更履歴のテーブル <code>booking_changes</code> の{' '}
            <code>reason</code> に保存しています。255文字では足りないので、型を <code>VARCHAR(255)</code> から <code>TEXT</code>{' '}
            に変えます。
          </p>
          <p>
            第70章の表では、<code>VARCHAR</code> から <code>TEXT</code>{' '}
            への変更は、変更中の書き込みを「終わるまで待たせる」に分類していました。実習は変更履歴が{man(swapData.changes)}
            行ある状態で、0.1秒ごとに申し込みながら型を変えた記録です。横の線1本が申し込み1件で、左端が始まり、右端が終わりを表します。
          </p>
          <p>
            申し込みを受け付けると、予約と一緒に変更履歴も保存します。<code>ALTER TABLE</code>{' '}
            が履歴のテーブルを作り直している{secText(swapData.direct.to - swapData.direct.from)}
            の間は、予約もコミットできませんでした。履歴の行が増えれば、待つ時間も延びます。
          </p>
          <h3>コピーしたテーブルと入れ替える</h3>
          <p>
            申し込みを待たせずに変えるため、Percona Toolkitというツール集にある <code>pt-online-schema-change</code>{' '}
            を使います。型を変えた新しいテーブルを作り、最後に元のテーブルと入れ替えるコマンドです。
          </p>
          {show('pt-online-schema-change で変更する', () => setSwap('tool'))}
          <p>同じ変更をしている間に、申し込みが一番長く待った時間は{msText(swapData.tool.longest)}でした。</p>
          <p>
            実習にはこのコマンドのログを表示しました。空のテーブル <code>_booking_changes_new</code>{' '}
            を作って型を変え、元のテーブルから行を少しずつコピーします。コピーしている間に追加された行も新しいテーブルに保存するため、元のテーブルにはトリガーを作ります。トリガーは、行の追加、更新、削除に合わせて、MySQLが自動で実行するSQLです。
          </p>
          <p>
            コピーが終わると、<code>RENAME TABLE</code>{' '}
            で2つのテーブルの名前を同時に変え、元のテーブルとトリガーを削除します。コピーが終わるまでは、履歴を1行追加するたびに2つのテーブルに書き込むので、申し込みの多い時間帯には実行しません。
          </p>
          <h3>実行する前に調べること</h3>
          <p>
            最初は <code>--dry-run</code> を付けて実行します。空のテーブルを作って型を変えるところまでを試し、行のコピーと入れ替えはしません。
          </p>
          <CodeBlock
            title="MySQLに接続できる作業用のサーバー"
            lang="sh"
            code={
              'pt-online-schema-change \\\n  --alter "MODIFY reason TEXT" \\\n  --set-vars lock_wait_timeout=5 \\\n  --dry-run --print --no-version-check \\\n  F=/etc/pt/my.cnf,D=events_production,t=booking_changes'
            }
          />
          <p>
            <code>F</code> にはMySQLのユーザー名とパスワードを書いたファイルを指定します。<code>--print</code>{' '}
            は実行するSQLを表示する指定、<code>--no-version-check</code>{' '}
            はPerconaのサーバーに新しいバージョンを問い合わせないようにする指定です。
          </p>
          <p>
            <code>--set-vars</code>{' '}
            は第70章のメタデータロックを待つ上限を5秒にする指定です。このツールもトリガーを作るときとテーブルを入れ替えるときにこのロックを取得します。デフォルトの上限は60秒で、終わらないトランザクションが残っていると、その間は申し込みも待ちます。
          </p>
          <p>
            最後に「Dry run complete.」と表示され、出力されたテーブルとカラムの名前が合っていれば、<code>--dry-run</code> を{' '}
            <code>--execute</code> に変えて実行します。その前に、次の項目を調べます。
          </p>
          <Rows
            label="実行する前に調べること"
            columns={['調べること', '理由']}
            rows={[
              ['ディスクの空き', 'コピーが終わるまで、同じ大きさのテーブルが2つになる'],
              ['主キー', '行を少しずつコピーするために、主キーかユニークインデックスが必要'],
              [
                '接続するユーザーの権限',
                'テーブルとトリガーを作るので、アプリのユーザーの権限では足りない。RDS for MySQLでは、パラメータグループの log_bin_trust_function_creators も1にする',
              ],
              ['レプリカの遅れ', '1秒を超えて遅れると、追いつくまでコピーを止める'],
              ['ほかのテーブルからの外部キー', '付け替え方を指定しないと、何も変えずに終わる'],
            ]}
          />
          <p>
            最後の項目は予約のテーブルを変えるときに必要です。変更履歴から外部キーで参照されている予約のテーブルに実行すると、次のメッセージを表示して終わりました。
          </p>
          <CodeBlock title="付け替え方を指定しなかった結果" lang="txt" code={fold(swapData.referenced.lines.at(-1)![1], 'but there', 'Please')} />
          <p>
            <code>--alter-foreign-keys-method</code> の <code>rebuild_constraints</code>{' '}
            は、入れ替えた後に、参照しているテーブルの外部キーを作り直します。そのテーブルが大きいと、作り直す間は書き込みが待ちます。
            <code>drop_swap</code>{' '}
            は元のテーブルを削除してから新しいテーブルの名前を変えるので、短い間、テーブルがない状態になります。
          </p>
          <h3>マイグレーションの履歴をそろえる</h3>
          <p>
            このコマンドで変えた内容はRailsのマイグレーションの履歴に残りません。開発環境とCIでも同じ型になるように、マイグレーションも作ります。
          </p>
          <CodeBlock
            title="db/migrate/…_change_reason_to_text_in_booking_changes.rb"
            lang="rb"
            code={extractRegion(changeReason, 'migration')}
          />
          <p>
            本番環境では <code>pt-online-schema-change</code> で型を変えてから <code>db:migrate</code>{' '}
            を実行します。すでに <code>TEXT</code>{' '}
            なので、何も変えずに実行済みとして記録されます。先に型を変えていなければ、例外が発生して止まります。
          </p>
          <p>
            入れ替えた後のテーブルでは、外部キーの名前が <code>{swapData.keys_before[0][0]}</code> から{' '}
            <code>{swapData.keys_after[0][0]}</code>{' '}
            に変わりました。同じDBには同じ名前の外部キーを2つ作れないので、新しいテーブルでは先頭に <code>_</code>{' '}
            が付きます。本番環境と開発環境で名前が違うので、後で外部キーを削除するマイグレーションではカラムを指定します。
          </p>
          <h3>この方法を選ぶ変更</h3>
          <p>
            第70章の表で、変更中の書き込みを「受け付ける」に分類した変更は、これまでどおり <code>ALTER TABLE</code>{' '}
            で行います。書き込みを待たせる変更でも、数万行のテーブルなら短い時間で終わります。本番環境のデータを復元したDBで時間を測り、申し込みを待たせられない長さのときだけ{' '}
            <code>pt-online-schema-change</code> を使います。
          </p>
          <p>
            第81章のFULLTEXTインデックスも、<code>ALTER TABLE</code> で追加すると書き込みを待たせます。
            <code>pt-online-schema-change</code> を使って5万件のイベントに追加すると、申し込みの待ち時間は最長で
            {msText(swapData.words.longest)}でした。
          </p>
          <p>
            前の節の <code>search_logs</code> を分けるときも、主キーの変更と <code>PARTITION BY</code> を <code>--alter</code>{' '}
            に一緒に書けます。主キーを変えようとすると、このツールは値が重複する行が失われるという警告を表示して止まります。
            <code>id</code> はもともと重複しないので、<code>--no-check-alter</code> を付けて実行しました。
          </p>
          <p>
            GitHubが公開している <code>gh-ost</code>{' '}
            も、コピーしたテーブルと入れ替えるツールです。トリガーを使わず、MySQLが変更を記録しているバイナリログを読んで新しいテーブルに反映します。資料によると外部キーのあるテーブルには対応していないので、
            <code>booking_changes</code> には使えません。
          </p>
          <h3>int の id を bigint に変える</h3>
          <p>
            最初の節で触れた4バイトの <code>INT</code> の <code>id</code>{' '}
            も、型を変える間は書き込みが待たされます。上限に達してから急いで変えなくて済むように、残りの番号を調べておきます。
          </p>
          <CodeBlock title="次に使う番号と、上限に対する割合を調べるSQL" lang="sql" code={usedIds.trim()} />
          <p>
            <code>AUTO_INCREMENT</code>{' '}
            は次に使う番号です。行を削除しても、保存に失敗しても、使った番号は戻らないので、行の数よりも先に進んでいます。MySQLはこの表の値を最大で1日使い回すので、先に{' '}
            <code>SET SESSION information_schema_stats_expiry = 0</code>{' '}
            を実行してください。残りの番号を1か月に進む番号の数で割ると、上限に達する時期が分かります。
          </p>
          <p>
            <code>events</code> の <code>id</code> を変えるときは、それを参照する <code>event_id</code>{' '}
            も同じ型にします。<code>id</code>{' '}
            だけを変えるマイグレーションは、外部キー制約のエラーで失敗しました。次の順番なら成功します。
          </p>
          <ol>
            <li>参照しているカラムの外部キー制約を削除する</li>
            <li>
              参照しているカラムを <code>bigint</code> に変える
            </li>
            <li>
              <code>id</code> を <code>bigint</code> に変える
            </li>
            <li>外部キー制約を付け直す</li>
            <li>PumaとSidekiqを再起動する</li>
          </ol>
          <p>
            行の多いテーブルの型は <code>pt-online-schema-change</code> で変えます。<code>--alter</code> に書くのは、残したい指定をすべて含めた{' '}
            <code>MODIFY id BIGINT NOT NULL AUTO_INCREMENT</code> です。<code>AUTO_INCREMENT</code>{' '}
            を書き忘れると、変えた後のテーブルでは番号が付かず、保存できなくなります。
          </p>
          <p>
            再起動するまでは <code>bigint</code>{' '}
            に変えても上限を超えられません。Railsは一度調べたカラムの型を覚えていて、範囲に収まらない値をエラーにするからです。変える前から動いていたプロセスでイベントを保存すると、次の例外が発生し、
            <code>INSERT</code> もロールバックされました。
          </p>
          <CodeBlock title="再起動していないプロセスで発生した例外" lang="txt" code={outOfRange} />
          <Decision
            label="注文のテーブルの変更"
            hint="通販サイトの注文は2,000万行あり、配送メモの型を TEXT に変えます。注文は明細と配送のテーブルから外部キーで参照されています。毎週日曜日の2時から4時はサイトを止めて作業できます。どう変更しますか。"
            depends="本番環境のデータを復元したDBで、ALTER TABLE にかかる時間を測って決めます。中止して元に戻す時間も含めて2時間に収まるなら日曜日に実行し、収まらないなら pt-online-schema-change を使います。"
            options={[
              [
                '日曜日の作業時間に ALTER TABLE を実行する',
                '外部キーはそのままで、手順も少なく済みます。本番環境のデータを復元したDBで時間を測り、2時間に収まるかを確認します。途中で中止したときに元に戻す時間も含めて計画します。',
                true,
              ],
              [
                'pt-online-schema-change で、サイトを止めずに変更する',
                '作業時間に収まらない変更でも、注文を受け付けながら進められます。明細と配送の外部キーの付け替え方を決め、ディスクの空きと、コピーしている間の注文の処理時間を先に調べます。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>絵文字を入力した人だけエラーになる</h2>
          <p>
            書き込みを待たせる変更には、文字コードの変更もあります。古いRailsで作ったアプリを引き継ぐと必要になることがあります。名前や備考に絵文字を入力した人だけ500エラーになり、ログに次の例外が残ります。
          </p>
          <CodeBlock
            title="備考に「楽しみです🔭」と入力したときの例外"
            lang="txt"
            code={emojiData.before.save.emoji.class + '\n  ' + emojiData.before.save.emoji.message}
          />
          <p>
            <code>\xF0\x9F\x94\xAD</code> は🔭を表す4つのバイトです。このテーブルの文字コードでは1文字に3バイトまでしか使えません。
          </p>
          <h3>1文字に使うバイト数</h3>
          <p>
            MySQLには文字をUTF-8で保存する文字コードが2つあります。1文字に使えるのは <code>utf8mb3</code> が3バイトまで、
            <code>utf8mb4</code> が4バイトまでです。実習では入力した文字ごとのバイト数を表示しています。ひらがなは3バイト、🔭は4バイトでした。
          </p>
          {show('「𠮷野さんの紹介」と入力する', () => setCoded({ ...coded, task: 'note', charset: 'utf8mb3', text: '𠮷野さんの紹介' }))}
          <p>
            「𠮷」のような一部の漢字も4バイトを使います。この漢字を名前に使う人は、<code>utf8mb3</code>{' '}
            のテーブルでは会員登録もできません。実習の備考は書き換えられるので、自分の名前やふだん使う絵文字でも試してください。
          </p>
          {show('utf8mb4 のテーブルに保存する', () => setCoded({ ...coded, task: 'note', charset: 'utf8mb4' }))}
          <h3>古い文字コードのカラムを探す</h3>
          <p>
            Rails 5.2までの <code>rails new</code> は <code>database.yml</code> に <code>encoding: utf8</code>{' '}
            と書いていました。この設定で作ったDBのテーブルは <code>utf8mb3</code> です。残っているカラムと今の照合順序を、次のSQLで調べます。MySQL
            8.0.28までは同じ文字コードを <code>utf8</code> と表示するので、条件に両方を書いています。
          </p>
          <CodeBlock title="文字コードがutf8mb3のカラムを調べる" lang="sql" code={oldColumns} />
          <h3>文字コードを変える前に調べること</h3>
          <p>
            見つかったテーブルは <code>utf8mb4</code> に変えます。変えている間は前の節と同じように書き込みが待つので、行が多ければ <code>CONVERT TO</code> から後ろを{' '}
            <code>pt-online-schema-change</code> の <code>--alter</code> に書きます。
          </p>
          <CodeBlock title="会員のテーブルを変える" lang="sql" code={toUtf8mb4} />
          <p>その前に次の項目を調べます。</p>
          <Rows
            label="文字コードを変える前に調べること"
            columns={['調べること', '理由']}
            rows={[
              [
                <>
                  <code>database.yml</code> の <code>encoding</code>
                </>,
                <>
                  <code>utf8</code> のままだと、テーブルを変えた後も同じ例外が発生する
                </>,
              ],
              [
                'DBのデフォルトの文字コード',
                <>
                  <code>utf8mb3</code> のままだと、後で作るテーブルも <code>utf8mb3</code> になる。
                  <code>ALTER DATABASE</code> で <code>utf8mb4</code> に変える
                </>,
              ],
              ['ほかのテーブルと文字列で結合するカラム', `片方だけ変えると、結合にインデックスを使えないことがある。${emojiData.join.rows / 10_000}万行のテーブルで、読む行が${emojiData.join.same.rows}行から約${Math.round(emojiData.join.mixed.rows / 10_000)}万行に増えた`],
              [
                <>
                  <code>SHOW TABLE STATUS</code> の <code>Row_format</code> が <code>Compact</code> の古いテーブル
                </>,
                <>
                  255文字のカラムのインデックスが長さの上限を超え、変更に失敗する。行の形式を変える{' '}
                  <code>ROW_FORMAT=DYNAMIC</code> も指定する
                </>,
              ],
              [
                <>
                  <code>TEXT</code> のカラム
                </>,
                <>
                  同じ文字数を保存できるように <code>MEDIUMTEXT</code> に変わる。<code>db/schema.rb</code> も更新する
                </>,
              ],
              ['ユニークインデックスのあるカラム', '新しい照合順序で同じ値になる行があると、変更に失敗するか、行が消える'],
            ]}
          />
          <h3>照合順序が変わると消える行</h3>
          <p>
            表の最後の項目を、タグのテーブルで試します。名前にユニークインデックスがあり、「はは」と「ぱぱ」を保存しています。新しい照合順序の{' '}
            <code>utf8mb4_0900_ai_ci</code> は、第81章で見たように濁点や半濁点の違いを区別しません。
          </p>
          {show('タグのテーブルを ALTER TABLE で変える', () => setCoded({ ...coded, task: 'tags', way: 'direct', collation: 'utf8mb4_0900_ai_ci' }))}
          <p>
            <code>ALTER TABLE</code> は <code>Duplicate entry</code> というエラーになり、テーブルは何も変わりませんでした。
          </p>
          {show('同じ変更を pt-online-schema-change で行う', () => setCoded({ ...coded, task: 'tags', way: 'tool', collation: 'utf8mb4_0900_ai_ci' }))}
          <p>
            今度は成功したと表示されましたが、「ぱぱ」の行はなくなっていました。このツールは行を <code>INSERT IGNORE</code>{' '}
            でコピーし、重複した行を飛ばすからです。変える前に次のSQLを実行し、同じ値になる行がないことを確認します。
          </p>
          <CodeBlock title="新しい照合順序で同じ値になるタグを調べる" lang="sql" code={sameValues} />
          <p>同じ値になる行が見つかったら、照合順序を選び直します。次の表は2つの文字列を同じ値として扱うかを調べた結果です。</p>
          <Rows label="照合順序ごとの比べ方" columns={['照合順序', '「はは」と「ぱぱ」', '「すし」と「スシ」', '「🍣」と「🍺」', '「A」と「a」']} rows={compareRows()} />
          <p>
            今の照合順序が <code>utf8mb3_general_ci</code> なら、<code>utf8mb4_general_ci</code>{' '}
            を選ぶと、保存してある行の比べ方は変わりません。
          </p>
          {show('utf8mb4_general_ci を選んで変える', () => setCoded({ ...coded, task: 'tags', way: 'direct', collation: 'utf8mb4_general_ci' }))}
          <p>
            2行とも残りました。ただし、この照合順序では4バイトの文字がどれも同じ値になります。「🍣」というタグがあると、「🍺」というタグは追加できません。濁点も絵文字も区別したいカラムには{' '}
            <code>utf8mb4_ja_0900_as_cs</code> を、ひらがなとカタカナの違いも区別するなら、名前の最後に <code>_ks</code>{' '}
            が付いたほうを指定します。どちらも大文字と小文字を区別します。照合順序の名前を書き換えて上のSQLをもう一度実行し、そのカラムを検索する画面の結果が変わらないかも確認します。
          </p>
          <Decision
            label="名前を登録できない患者"
            hint="病院の予約アプリで、名前に「𠮷」がある患者を登録できないと、受付から連絡がありました。文字コードが utf8mb3 のテーブルは40個あり、患者のテーブルは12万行です。予約は22時から翌朝7時まで受け付けません。どのように変えますか。"
            depends="「𠮷」のある患者をいつまでに登録できるようにするかと、患者のテーブルと文字列で結合しているテーブルの数で決めます。急いでいて、結合しているテーブルが少ないなら、患者のテーブルを先に変えます。"
            options={[
              [
                '今夜、患者のテーブルだけを変える',
                '復元したデータで時間を測り、22時を過ぎてから ALTER TABLE を実行します。患者番号のように文字列で結合しているカラムがあれば、相手のテーブルも一緒に変えます。残りのテーブルをいつ変えるかも決めておきます。',
                true,
              ],
              [
                '40個を調べてから、まとめて変える',
                '結合している相手も一緒に変えられるので、片方だけが新しい文字コードになる期間がありません。それまでは4バイトの文字をバリデーションで知らせて500エラーを防ぎ、「𠮷」のある患者をどの文字で登録するかを受付と決めます。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>予約を2台のDBに分ければよいか</h2>
          <p>
            最後に出たのは、予約を2台のDBに分ける案です。天体観測会を開く団体のデータを1台目、写真教室を開く団体のデータを2台目に保存します。同じ形のテーブルを複数のDBに作り、行を分けて保存する方法をシャーディングと呼び、分けた1つ1つのDBをシャードと呼びます。
          </p>
          <p>
            レプリカと違い、1台が処理する書き込みも減ります。その代わり、1台のDBに任せていたことをアプリで行う必要があります。実習では同じ処理を、1台のDBと2台に分けたDBで実行しました。
          </p>
          <p>
            2つのイベントに1件ずつ予約すると、2台に分けた場合はどちらの予約番号も1になりました。連番はDBごとに別々に付けられるからです。予約番号だけではどちらの予約かが分からなくなります。
          </p>
          <h3>DBのルールは1台の中でしか守られない</h3>
          <p>次に、1台目に登録済みのメールアドレスで、2台目のDBにも会員登録します。</p>
          {show('同じメールアドレスで会員登録する', () => setTask('email'))}
          <p>
            2台に分けると、同じメールアドレスの会員が2人できました。ユニークインデックスが重複を調べるのは、同じDBのテーブルの中だけです。
          </p>
          {show('別の団体のイベントに予約する', () => setTask('account'))}
          <p>
            伊藤さんの会員IDは、2台目のDBでは森さんのIDでした。外部キーはそのIDの会員がいることだけを調べるので、別の人の予約として保存されてもエラーになりません。会員のように両方で使うデータは、1か所にまとめるか、すべてのDBで重複しないIDを付けます。
          </p>
          {show('イベントの変更が途中で失敗した場合', () => setTask('transfer'))}
          <p>
            天体観測会の予約をキャンセルし、写真教室に予約を追加した後で、変更履歴の保存を失敗させました。1台のDBなら、すべてロールバックされます。2台に分けるとトランザクションもDBごとに分かれるので、写真教室の予約だけが残りました。第58章で決済サービスと予約の記録を照合したように、片方だけに残った変更を見つけて直す処理が必要になります。
          </p>
          {show('全体の件数を数える', () => setTask('count'))}
          <p>
            別のDBにあるテーブルは1つのSQLで結合したり並べ替えたりできません。Rails 8.0で追加された{' '}
            <code>connected_to_all_shards</code>{' '}
            は、シャードごとにブロックを実行し、結果を配列で返します。合計はアプリで計算します。
          </p>
          <h3>Railsで接続先を分ける</h3>
          <p>
            分けた接続先は <code>connects_to</code> の <code>shards</code> に書きます。
          </p>
          <CodeBlock title="app/models/application_record.rb" lang="rb" code={extractRegion(shardModel, 'model')} />
          <p>
            <code>ActiveRecord::Base.connected_to(shard: :two, role: :writing)</code>{' '}
            のブロックの中では2台目のDBを使います。どのシャードを使うかを決める値をシャードキーと呼びます。団体ごとにIDを付けてシャードキーにすると、1つの団体の画面は1台のDBだけで表示できます。一方、複数の団体に予約した参加者のマイページでは、すべてのDBから取得します。
          </p>
          <h3>分ける前に試すこと</h3>
          <p>
            困っていることによって、先に試す方法は変わります。次の表では、元に戻しやすく、アプリの変更が少ない方法から順に並べました。
          </p>
          <Rows
            label="困っていることと、先に試す方法"
            columns={['困っていること', '先に試す方法']}
            rows={[
              ['時間のかかる SELECT がある', 'インデックス（第80章）とキャッシュ（第82章）'],
              ['集計と申し込みが重なる', '集計だけをリードレプリカで実行する'],
              ['記録のテーブルが大きい', '残す期間を決め、パーティションで削除する'],
              ['テーブルの変更で申し込みが待つ', 'コピーしたテーブルと入れ替える'],
              ['書き込みが多く、DBのCPUが足りない', 'DBサーバーの性能を上げる。検索の記録など、予約と一緒に使わないテーブルを別のDBに移す'],
              ['それでも1台では書き込みを処理できない', 'シャーディング'],
            ]}
          />
          <h3>このサービスで決めたこと</h3>
          <p>
            主キーは連番のままにします。集計だけをレプリカで実行し、検索の記録は月ごとのパーティションに分けて12か月分を残します。長い時間待たせる型の変更には{' '}
            <code>pt-online-schema-change</code> を使います。書き込みは1台で処理できているので、シャーディングは行いません。
          </p>
          <p>
            半年後にもう一度判断できるように、テーブルごとの大きさ、1秒あたりの書き込みの件数、バックアップの時間を毎月記録します。
          </p>
          <Decision
            label="チャットのメッセージ"
            hint="企業向けのチャットで、メッセージが1日に2億件増えます。DBサーバーの性能はこれ以上上げられず、書き込みが間に合わなくなってきました。会社をまたぐ会話はありません。どの値で行を分けますか。"
            options={[
              [
                'メッセージのID',
                '行と書き込みが、すべてのDBに均等に分かれます。1つの会話を表示するたびに、すべてのDBから取得して並べ替えます。DBが1台止まると、どの会社の会話にも抜けが出ます。',
                false,
              ],
              [
                '会社のID',
                '1つの会社の画面を、1台のDBだけで表示でき、会話の中の変更も1つのトランザクションで行えます。社員の多い会社があるDBに書き込みが集まるので、会社を別のDBに移す手順も用意します。',
                true,
              ],
            ]}
          />
          <p>
            予約が増え続けたときに行うことは決まりました。次に備えるのは、受付開始の直後に集まる申し込みです。Redisが停止すると、第82章のキャッシュで減らしていた計算がすべてMySQLに戻ります。キャッシュが使える状態だけを前提にサーバーの台数を決めると、このときのアクセスを処理しきれないおそれがあります。次の章では1台のサーバーで処理できるリクエスト数を測定し、受付開始に必要な台数を見積もります。
          </p>
        </>
      </Reading>
    </>
  )
}
