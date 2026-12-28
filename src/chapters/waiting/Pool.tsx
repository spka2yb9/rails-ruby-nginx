import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import { Hint, Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion, Shell } from '../../components/code'
import { Panel, usePanel } from '../../components/Lab'
import { Decision, Rows } from '../../components/Workshop'
import {
  connectionErrors,
  pickMany,
  poolData,
  statRow,
  type Plan,
  type Style,
  type Trouble,
} from '../../labs/waiting/pool'
import { ClueLab, LoanLab, ManyLab, PlanLab, TroubleLab, type ClueView, type ManyView } from './PoolLab'
import app from '../../../examples/pool/config.ru?raw'
import database from '../../../examples/pool/database.yml?raw'
import limits from '../../../examples/query_limit/records.json'
import countSql from '../../../examples/connection_limit/count.sql?raw'
import full from '../../../examples/connection_limit/records.json'

const start: Plan = { hosts: 2, workers: 2, threads: 5, pool: 5, busy: 30, limit: '60' }
const { total, refused } = poolData

export function Pool({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [style, setStyle] = useState<Style>('each')
  const [many, setMany] = useState<ManyView>({ pool: '2', limit: '1', style: 'within' })
  const [clue, setClue] = useState<ClueView>({ sample: 'pool', guess: 'sql' })
  const [plan, setPlan] = useState<Plan>(start)
  const [trouble, setTrouble] = useState<Trouble>('refused')
  return (
    <>
      <Panel ref={panel}>
        {tab === 0 ? (
          <LoanLab style={style} select={setStyle} />
        ) : tab === 1 ? (
          <ManyLab view={many} select={setMany} />
        ) : tab === 2 ? (
          <ClueLab view={clue} select={setClue} />
        ) : tab === 3 ? (
          <PlanLab plan={plan} select={setPlan} />
        ) : (
          <TroubleLab trouble={trouble} select={setTrouble} />
        )}
      </Panel>
      <Reading id="66" tab={tab}>
        <>
          <h2>Railsの処理が始まっても、まだ待つことがある</h2>
          <p>
            第64章ではリクエストがPumaのスレッドの空きを待つ様子を調べました。スレッドに割り当てられてRailsの処理が始まっても、次に待つ場所があります。SQLを実行するにはMySQLとのコネクションが必要で、その数にも上限があるからです。
          </p>
          <h3>そもそもコネクションプールとは</h3>
          <p>
            第39章で説明したとおり、コネクションはRailsとMySQLの接続です。SQLと実行結果は、このコネクションでやり取りします。新しく作るときはMySQLに接続し、ユーザー名とパスワードの認証を受けます。SQLを実行するたびに作り直すと時間がかかるので、Railsは作ったコネクションを保持しておき、必要なスレッドに貸し出します。この仕組みをコネクションプールと呼びます。
          </p>
          <CodeBlock title="config/database.yml" lang="yml" code={extractRegion(database, 'pool')} />
          <p>
            <code>max_connections</code>{' '}
            は、1つのプロセスが持てるコネクションの上限です。すべて貸し出し中のときに空くのを待つ秒数は{' '}
            <code>checkout_timeout</code>{' '}
            で指定します。どちらも環境変数が設定されていなければ5になります。コネクションプールはプロセスごとに1つあるので、ワーカー0のコネクションが余っていてもワーカー1は使えません。
          </p>
          <Hint>
            Rails 8.0までの設定名は <code>pool</code> でした。8.1でも <code>pool</code>{' '}
            と書けば、同じ上限として扱われます。
          </Hint>
          <h3>コードの書き方で、コネクションを占有する時間が変わる</h3>
          <p>
            スレッドはSQLを実行するときにコネクションを取得し、使い終わるとプールに返却します。取得してから返却するまでは、ほかのスレッドがそのコネクションを使えません。
          </p>
          <p>
            イベントを検索し、会員の名前を取得してから、予約を保存する処理で調べます。会員の名前は別のサーバーで動く会員サービスというシステムのAPIから取得し、レスポンスが届くまでに0.6秒かかります。3つの処理を順番に書いた場合から見てみましょう。
          </p>
          {show('トランザクションにまとめない場合を見る', () => setStyle('each'))}
          <p>
            検索が終わるとすぐにコネクションを返却し、保存するときに取得し直しました。画面に「占有」が3つあるのは、保存するときの取得と返却が2回に分かれたためです。レスポンスを待つ0.6秒の間は、ほかのスレッドがこのコネクションを使えます。
          </p>
          <p>同じ3つの処理を1つのトランザクションにまとめると、占有する時間が変わります。</p>
          {show('トランザクションにまとめた場合を見る', () => setStyle('within'))}
          <p>
            <code>BEGIN</code> から <code>COMMIT</code>{' '}
            までのSQLは同じコネクションで実行する必要があります。レスポンスを待つ間はSQLを実行していませんが、コネクションを返却できません。
          </p>
          <h3>リクエストの終わりまで返却されない書き方</h3>
          <p>
            短いSQLを直接実行するために、<code>Event.connection</code> と書いたコードを見かけます。次の例では{' '}
            <code>select_value</code>{' '}
            でSQLを実行し、結果から値を1つ取り出しています。トランザクションを使っていなくても、コネクションを占有する時間が長くなる書き方です。
          </p>
          {show('connection を使った場合を見る', () => setStyle('connection'))}
          <p>
            <code>connection</code>{' '}
            で取得したコネクションは、リクエストの終わりに第65章のExecutorが返却します。それまではSQLを実行していない間も占有したままです。ブロックの中でだけコネクションを使う{' '}
            <code>with_connection</code> に書き換えます。
          </p>
          {show('with_connection に書き換えた場合を見る', () => setStyle('block'))}
          <p>ブロックが終わった時点で、コネクションがプールに返却されました。</p>
          <Hint>
            <code>connection</code> の新しい名前は <code>lease_connection</code>{' '}
            です。検索のたびにコネクションを返却するようになったのは、Rails 7.2からです。Rails
            7.1までのアプリは <code>Event.find</code>{' '}
            を1回呼び出すだけで、リクエストの終わりまでコネクションを占有します。
          </Hint>
          <Decision
            label="配送業者への問い合わせ"
            hint="通販サイトで注文を確定するとき、トランザクションの中で配送業者のAPIを呼び出し、送り状の番号を保存しています。APIは遅いと3秒かかります。どう修正しますか。"
            options={[
              [
                'max_connections を2倍にする',
                '同時に使えるコネクションは増えます。ただし、1件が3秒占有することは変わらず、注文の行ロックも3秒続きます。',
                false,
              ],
              [
                '注文をコミットした後に、ジョブで番号を取得する',
                'コネクションを占有するのは、注文を保存するときと番号を保存するときの短い時間だけになります。送り状の番号がまだない注文をどう表示するかも決めておきます。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>申し込んだ5人のうち、1人だけ500エラーになった</h2>
          <p>
            スレッドが5本のワーカーに、5人の申し込みが続けて届きました。スレッドは全員に足りていますが、コネクションの上限を2本にしています。1件の申し込みがコネクションを占有する時間は約0.6秒です。
          </p>
          {show('上限2本、タイムアウト1秒の場合を見る', () =>
            setMany({ pool: '2', limit: '1', style: 'within' }),
          )}
          <p>
            先に取得した2人が返却するまで、残りの3人は待ちました。最後の1人は2回目の返却を待つ間に1秒を過ぎ、
            <code>ActiveRecord::ConnectionTimeoutError</code>{' '}
            という例外が発生しました。プールのコネクションがすべて使用中で、時間内に取得できなかったことを表します。
          </p>
          <h3>タイムアウトまでの秒数を延ばす</h3>
          <p>
            500エラーをなくすために、<code>checkout_timeout</code> を5秒に延ばします。
          </p>
          {show('タイムアウトを5秒にした場合を見る', () =>
            setMany({ pool: '2', limit: '5', style: 'within' }),
          )}
          <p>
            例外は発生しなくなりましたが、最後の1人は
            {(pickMany('2', '5', 'within').longest / 1000).toFixed(1)}
            秒待ちました。その間、この人のリクエストを処理するスレッドも使用中のままです。申し込みが続くと、今度はPumaのスレッドの空きを待つ人が増えます。
          </p>
          <h3>上限をスレッドの数に合わせる</h3>
          <p>
            1件のリクエストが使うコネクションは、ふつう1本です。上限をスレッドの数と同じにすると、スレッドに割り当てられたリクエストは待たずにコネクションを取得できます。
          </p>
          {show('上限を5本にした場合を見る', () => setMany({ pool: '5', limit: '5', style: 'within' }))}
          <p>
            待つ人がいなくなりました。Railsが生成する <code>config/puma.rb</code> と{' '}
            <code>config/database.yml</code> は、どちらも環境変数 <code>RAILS_MAX_THREADS</code>{' '}
            を参照します。スレッドの数を直接書き換えたときは、コネクションの上限も合わせて変更します。
          </p>
          <h3>上限を増やさず、早く返却する</h3>
          <p>
            上限が2本のまま、会員サービスへの問い合わせをトランザクションの外に出した場合も見てみましょう。
          </p>
          {show('上限2本で、トランザクションにまとめない場合を見る', () =>
            setMany({ pool: '2', limit: '5', style: 'each' }),
          )}
          <p>占有する時間が短いので、2本のコネクションを5人で使い回せました。</p>
          <h3>返却されないコネクション</h3>
          <p>
            リクエストが1件もないのに、コネクションが足りなくなることもあります。残席数を数えるスレッドを自分で起動した例で調べます。
          </p>
          <CodeBlock title="自分で起動したスレッド" lang="rb" code={extractRegion(app, 'leak')} />
          <p>
            このスレッドは残席数を数えた後も <code>loop</code>{' '}
            の中で停止を繰り返し、終了しません。処理がExecutorでラップされていないので、コネクションを自動で返却する処理もありません。スレッドを2本起動し、その前後で{' '}
            <code>ActiveRecord::Base.connection_pool.stat</code>{' '}
            の値を比べました。どちらの時点でも、処理中のリクエストはありません。
          </p>
          <Rows
            label="リクエストがないときのコネクションプール"
            columns={['時点', '上限 size', '使用中 busy', '空き idle', '待ち waiting']}
            rows={[
              ['スレッドを起動する前', ...statRow(poolData.stats.idle)],
              ['スレッドを起動した後', ...statRow(poolData.stats.leak)],
            ]}
          />
          <p>
            アプリを再起動するまで、リクエストの処理に使えるコネクションは3本だけです。ここでも{' '}
            <code>with_connection</code> を使い、数え終わったら返却します。
          </p>
          <h3>Redisの接続もプールで分け合う</h3>
          <p>
            アプリのコードから、<code>redis</code> というgemでRedisを直接使うこともあります。
            <code>Redis.new</code>{' '}
            で作ったオブジェクトが使う接続は1本だけです。複数のスレッドで共有すると、ほかのスレッドのコマンドが終わるまで待ちます。Active Recordのようなコネクションプールは付いていないので、
            <code>connection_pool</code> というgemで決まった本数の接続を用意し、使う間だけ貸し出します。次の例では、募集ページが開かれた回数をRedisで数えます。<code>incr</code>{' '}
            は値を1増やすコマンドです。
          </p>
          <CodeBlock
            title="config/initializers/redis.rb と、使う側のコード"
            lang="rb"
            code={'REDIS = ConnectionPool.new(size: 5, timeout: 1) { Redis.new(url: ENV["REDIS_URL"]) }\n\nREDIS.with { |redis| redis.incr("events:7:views") }'}
          />
          <p>
            <code>size</code> は接続の本数で、Pumaのスレッドの数に合わせます。<code>timeout</code>{' '}
            は接続が空くまで待つ秒数です。forkした後の作り直しはこのgemが行うので、第65章のフックに書く必要はありません。Sidekiqと、Rails 7.1以降の{' '}
            <code>redis_cache_store</code>（キャッシュをRedisに保存する設定）は、このgemでプールを作っています。接続を自分で作って使い回すコードがあれば、同じように書けているかを確認します。
          </p>
          <Decision
            label="コネクションを取得できない例外が続く"
            hint="会議室の予約アプリで、夕方だけ ConnectionTimeoutError が発生します。threads は5、max_connections も5です。何から調べますか。"
            options={[
              [
                'checkout_timeout を30秒にする',
                '例外は減りますが、待つ人のスレッドが最長で30秒間使えなくなります。画面を開けない人が増えることがあります。',
                false,
              ],
              [
                '自分で起動したスレッドと、コネクションを長く占有する処理を探す',
                '数が合っているのに足りないなら、リクエストの処理のほかにもコネクションを占有している処理があります。リクエストがない時間の busy を見れば、返却されていないコネクションの数が分かります。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>1秒以上かかった申し込みが4件ある</h2>
          <p>
            どれも同じ申し込みで、いつもは0.1秒もかかりません。ユーザーから見れば4件とも「遅い」だけですが、待っていたものは違います。実習でサンプルを選び、ログの内容と一致する原因を探してください。
          </p>
          {show('サンプル1を調べる', () => setClue({ sample: 'pool', guess: 'sql' }))}
          <p>
            Railsの処理は1秒を超えています。DBが遅いと考えたくなりますが、<code>ActiveRecord</code>{' '}
            の時間は短いままです。この時間に含まれるのは、SQLを実行してから結果が届くまでです。コネクションを取得するまでの時間は含まれません。
          </p>
          <p>
            後ろの <code>2 queries</code> は、<code>BEGIN</code> と <code>COMMIT</code>{' '}
            を除いたSQLの数です。<code>0 cached</code>{' '}
            は、そのうちMySQLで実行せずに、キャッシュした結果を使った数です。
          </p>
          <h3>4つの数値を順番に確認する</h3>
          <p>
            ユーザーの待ち時間、<code>Completed</code>、<code>ActiveRecord</code>、<code>waiting</code>{' '}
            の順に見ると、待った場所を絞り込めます。
          </p>
          <Rows
            label="待っているものと数値の特徴"
            columns={['待っているもの', '数値の特徴', '次に調べること']}
            rows={[
              [
                'Pumaのスレッド',
                'ユーザーの待ち時間だけが長く、Completed は短い',
                '同時に届いた件数、時間のかかる処理',
              ],
              [
                'DBのコネクション',
                'Completed は長く、ActiveRecord は短い。waiting が1以上',
                '長く占有した処理、上限の設定',
              ],
              ['SQLの結果', 'ActiveRecord が長い。同じSQLが実行中のまま', '読み取る行数とインデックス'],
              ['行のロック', 'ActiveRecord が長い。LOCK WAIT がある', '同じ行を先にロックした処理'],
            ]}
          />
          <p>
            <code>Completed</code> が長く <code>ActiveRecord</code>{' '}
            が短いというだけでは、コネクションを待ったとは判断できません。会員サービスのような外部への問い合わせでも、同じ数値になるからです。
            <code>waiting</code> と合わせて判断します。Pumaのスレッドを待った時間は、第64章でログに出力した{' '}
            <code>Queued for</code> の値でも分かります。
          </p>
          <p>
            この表を使って、サンプル3が何を待っていたかを実習で調べてください。続けてサンプル2も見ます。
          </p>
          {show('サンプル2を調べる', () => setClue({ sample: 'sql', guess: 'sql' }))}
          <p>
            <code>ActiveRecord</code>{' '}
            が長いので、待っていたのはMySQLが返す結果です。時間のかかる集計の代わりに <code>SLEEP(1.2)</code>{' '}
            を加えたサンプルです。
          </p>
          <p>
            サンプル4も <code>ActiveRecord</code> が長くなります。この時間だけではサンプル2と区別できません。
          </p>
          {show('サンプル4を調べる', () => setClue({ sample: 'lock', guess: 'sql' }))}
          <p>
            実行中なのは、主キーで1行を読む短いSQLです。別の処理が同じイベントの行をロックしていたので、その処理が終わるまで進めませんでした。ここでコネクションの上限を増やすと、同じ行を待つ処理が増えるだけです。
          </p>
          <h3>本番環境で同じ情報を集める</h3>
          <p>
            コネクションプールの状態を持っているのは、リクエストを処理しているPumaのワーカーです。Railsコンソールで実行すると、コンソールのプロセスの値が返ります。第64章で{' '}
            <code>ApplicationController</code> に書いた <code>before_action</code>{' '}
            の中に次の行を足し、リクエストごとにログに出力します。
          </p>
          <CodeBlock
            title="コネクションプールの状態をログに出力する"
            lang="rb"
            code={'logger.info(ActiveRecord::Base.connection_pool.stat)'}
          />
          <p>
            MySQLでは次の2つを実行します。<code>SHOW FULL PROCESSLIST</code> は第42章で使った{' '}
            <code>SHOW PROCESSLIST</code> と同じ一覧を、SQLを省略せずに表示します。<code>innodb_trx</code>{' '}
            は実行中のトランザクションの一覧です。その中から、ロックを待っているものを取り出します。
          </p>
          <CodeBlock
            title="実行中のSQLとロック待ちを調べる"
            lang="sql"
            code={
              "SHOW FULL PROCESSLIST;\nSELECT trx_state, trx_query FROM information_schema.innodb_trx\nWHERE trx_state = 'LOCK WAIT';"
            }
          />
          <p>
            待っている最中に実行しないと、該当する行が表示されません。どのコネクションがロックを取得しているかは、第42章で使った{' '}
            <code>sys.innodb_lock_waits</code> で分かります。遅くなった時刻を記録しておき、同じ条件でもう一度確認します。
          </p>
          <h3>SQLの実行時間に上限を付ける</h3>
          <p>
            サンプル2のように時間のかかる集計が何本も重なると、結果を待つ間はスレッドとコネクションが使用中になり、申し込みまで待たされます。集計を速くするまでの間も影響が広がらないように、
            <code>SELECT</code> の実行時間に上限を付けておきます。
          </p>
          <CodeBlock title="config/database.yml（本番環境の設定に足す）" lang="yml" code={'variables:\n  max_execution_time: 5000'} />
          <p>
            <code>max_execution_time</code>{' '}
            は上限をミリ秒で指定するMySQLの設定です。デフォルトは0で、上限はありません。<code>variables</code>{' '}
            に書くと、第42章で見たとおり、アプリのコネクションだけに設定されます。上限を1秒にして、約2億回の比較が必要な集計を実行すると、
            {limits.limit.seconds}秒で次の例外が発生しました。
          </p>
          <CodeBlock title="上限を過ぎた集計の結果" lang="txt" code={`${limits.limit.error.name}\n${limits.limit.error.message}`} />
          <p>
            集計の画面は500エラーになりますが、MySQLの中の処理も止まり、コネクションはすぐに返却されます。この上限はSidekiqのジョブや定期実行の{' '}
            <code>SELECT</code>{' '}
            にも適用されるので、設定する前に、5秒を超えるものがないかをスロークエリログで調べてください。月末の集計のように長くかかってもよいSQLには、別の上限を指定します。
          </p>
          <CodeBlock
            title="このSQLだけ上限を60秒にする"
            lang="rb"
            code={'Reservation.group(:event_id).optimizer_hints("MAX_EXECUTION_TIME(60000)").count'}
          />
          <p>
            この上限は <code>INSERT</code>、<code>UPDATE</code>、<code>DELETE</code>{' '}
            には適用されません。大量の行を更新する処理は、第70章で扱うように、1,000件ずつに分けて短く終わらせます。
          </p>
          <p>
            <code>database.yml</code> には <code>read_timeout</code>{' '}
            も書けます。こちらはMySQLからの結果をアプリが待つ秒数の上限です。1秒にして同じ集計を実行すると、1秒で{' '}
            <code>{limits.read_timeout.error.name}</code> が発生しました。ところが2秒後に <code>SHOW FULL PROCESSLIST</code>{' '}
            で調べると、集計はまだ実行中でした。アプリが待つのをやめても、MySQLの負荷は減りません。
          </p>
          <Decision
            label="検索画面が遅い"
            hint="倉庫の検索画面を開くのに2秒かかります。Completed は2,010ミリ秒、ActiveRecord は1,960ミリ秒、waiting は0で、LOCK WAIT もありません。何から調べますか。"
            options={[
              [
                'max_connections を増やす',
                'コネクションを待っているスレッドはありません。増やすと同じ検索を同時に実行できる数が増え、MySQLの負荷が高くなります。',
                false,
              ],
              [
                '実行中のSQLを取得し、読み取る行数を確認する',
                '時間のほとんどがSQLの実行です。読み取る行が多ければ、検索条件に合うインデックスがあるかを調べます。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>サーバーを増やしたら、MySQLに接続できなくなった</h2>
          <p>
            ワーカー2、スレッド5で動かした1台のPumaに、30件の申し込みを続けて送りました。送る前に
            {total.before}
            本だったコネクションは、送った後に{total.after}
            本になりました。使い終わったコネクションもプールに残るので、最大で2ワーカー × 5本まで増えます。
          </p>
          <p>
            このアプリを動かすサーバーを増やすと、同じ計算でコネクションも増えます。MySQLにも受け付けるコネクションの上限があり、上限を超えたコネクションは拒否されます。上限を6本に下げて20件を送ると、
            {refused.failed}
            件が500エラーになりました。
          </p>
          <Shell title="Railsのログ" lang="txt" code={refused.errors[0]} />
          <h3>プールの空き待ちと、MySQLの接続拒否を区別する</h3>
          <p>
            コネクションプールに空きがなければ、リクエストは空くまで待ちます。MySQLの上限に達していれば、待たずに失敗します。先に確認するのは、MySQLに接続するコネクションの合計が上限に収まるかどうかです。
          </p>
          {show('本番環境の構成で計算する', () => setPlan(start))}
          <p>
            <code>app01</code> と <code>app02</code> で20本、<code>job01</code>{' '}
            で5本です。担当者が開くRailsコンソール、マイグレーション、監視に使う分として10本を確保し、合計は35本です。30件が同時に届くと、10件はスレッドの空きを待ちます。
          </p>
          <h3>スレッドだけを増やす</h3>
          <p>
            待つ人を減らすため、<code>threads</code> を10本にしました。<code>max_connections</code>{' '}
            は5本のままです。
          </p>
          {show('threads を10本にする', () => setPlan({ ...start, threads: 10 }))}
          <p>
            同時に使えるコネクションの数は変わりません。待つ場所がPumaのスレッドからDBのコネクションに移りました。
          </p>
          <p>
            コネクションの上限も10本に増やすと、合計は55本です。MySQLの上限の60本に収まりますが、サーバーを1台増やすだけで超えます。
          </p>
          {show('両方を10本にし、3台で動かす', () => setPlan({ ...start, hosts: 3, threads: 10, pool: 10 }))}
          <p>
            デプロイの間に新旧のプロセスが同時に動く構成なら、その分も加えます。コネクションを増やす前に、1件が占有する時間を短くできないかを調べます。
          </p>
          <h3>ジョブの分も数える</h3>
          <p>
            Sidekiqは <code>concurrency</code>{' '}
            の数だけスレッドを動かし、それぞれのスレッドがDBを使います。デフォルトは5で、環境変数{' '}
            <code>RAILS_MAX_THREADS</code> があればその値になります。<code>concurrency</code>{' '}
            だけを増やすと、ジョブが <code>ConnectionTimeoutError</code> で失敗することがあります。
          </p>
          <p>MySQLの上限と、起動してからのコネクションの最大数は次のSQLで分かります。</p>
          <CodeBlock
            title="コネクションの上限と、起動してからの最大数"
            lang="sql"
            code={
              "SHOW GLOBAL VARIABLES LIKE 'max_connections';\nSHOW GLOBAL STATUS LIKE 'Max_used_connections';"
            }
          />
          <Hint>
            MySQLのデフォルトは151本です。RDS for
            MySQLではDBインスタンスのメモリから計算した値が使われ、小さい <code>db.t3.micro</code>{' '}
            では約60本です。大きいDBインスタンスに変えると上限も増えます。
          </Hint>
          <h3>上限に達したMySQLを調べる</h3>
          <p>
            ログに <code>Too many connections</code>{' '}
            が出たら、どのサーバーが何本使っているかを数えます。ほかのユーザーのコネクションも表示するには、<code>PROCESS</code>{' '}
            という権限が必要です。
          </p>
          <p>
            <code>app01</code> と <code>app02</code> の <code>threads</code> と <code>max_connections</code>{' '}
            を10本にした後、<code>job01</code> の <code>concurrency</code> と <code>max_connections</code>{' '}
            も20に増やすと、3台だけで60本です。この状態を3台から20本ずつ接続して再現しました。
          </p>
          <CodeBlock
            title="接続元ごとにコネクションを数えるSQL"
            lang="sql"
            code={countSql.trim()}
            caption="information_schema.processlist は、今後のMySQLで廃止される予定です。performance_schema を有効にしていれば、performance_schema.processlist に書き換えても、アプリの本数は同じでした。"
          />
          <Rows
            label="上限に達したときのコネクション"
            columns={['接続したユーザー', '接続元', '本数']}
            rows={full.full
              .filter((row) => row.user === 'app')
              .map((row, i) => [row.user, `${row.server}（${['app01', 'app02', 'job01'][i]}）`, `${row.connections}本`])}
          />
          <p>
            このSQLを実行するにも、MySQLに接続する必要があります。担当者のユーザーで接続すると、
            <code>{full.refused}</code>{' '}
            というエラーになりました。計算に加えた10本を、MySQLが担当者のために空けておくわけではないからです。上の表は{' '}
            <code>root</code> で接続して取得しました。MySQLは <code>CONNECTION_ADMIN</code>{' '}
            という権限を持つユーザーの接続だけ、上限より1本多く受け付けます。RDS for
            MySQLの管理用ユーザーはこの権限を持っていません。
          </p>
          <p>
            接続できなければ、直前に何を増やしたかを確認し、そのプロセスを止めて空きを作ります。この例では、
            <code>job01</code>{' '}
            のSidekiqを止めると、担当者も接続できるようになりました。止めている間のジョブはRedisに残り、再び起動すると処理されます。
            <code>concurrency</code> と <code>max_connections</code> を元の値に戻してから起動してください。
          </p>
          <p>
            毎時0分のように決まった時刻だけ足りなくなるなら、同じ時刻に始まる定期実行を数分ずつずらします。
          </p>
          <p>
            MySQLの上限を増やす方法もありますが、コネクションごとにメモリを使うので、先にDBの空きメモリを確認します。上限に達する前に気づけるように、CloudWatchの{' '}
            <code>DatabaseConnections</code> が上限の8割を超えたら通知する設定も加えておきます。
          </p>
          <h3>コネクションを共有するサービスを使う</h3>
          <p>
            サーバーやジョブの台数が多く、コネクションの合計を上限に収められないときは、RailsとMySQLの間にRDS
            Proxyのようなサービスを置く方法もあります。RDS
            ProxyはRailsからのコネクションを何本も受け付け、トランザクションが終わるたびに、MySQLとのコネクションを別のリクエストに使い回します。
          </p>
          <p>
            <code>database.yml</code> の <code>variables</code>{' '}
            に書いた設定によっては、使い回せなくなります。前の節の <code>max_execution_time</code> や、第42章の{' '}
            <code>innodb_lock_wait_timeout</code>{' '}
            を書くと、Railsは接続するたびに <code>SET</code>{' '}
            で値を変更します。RDS
            Proxyはこれらの値を変えたコネクションに、MySQLとのコネクションを1本ずつ固定します。Railsが接続を閉じるまで、ほかのコネクションには使い回しません。RDS
            Proxyを使うときは、同じ <code>SET</code> の文をRDS Proxyの「初期化クエリ」に書き、<code>variables</code>{' '}
            からは消します。
          </p>
          <p>
            サービスの料金もかかるので、先に、1件が占有する時間を短くできないかを調べます。
          </p>
          <Decision
            label="ジョブを速く終わらせる"
            hint="図書館で夜に送信している返却のお知らせが、朝までに終わりません。Sidekiqの concurrency を5から25に増やす案が出ました。先に何を確認しますか。"
            options={[
              [
                'ジョブのサーバーのCPUに空きがあるか',
                '空きがあっても、コネクションプールが5本のままなら20本のスレッドがコネクションを待ちます。コネクションの数も合わせて確認します。',
                false,
              ],
              [
                'コネクションの合計と、1件のジョブが何を待っているか',
                '合計がMySQLの上限に収まるなら、コネクションプールも25本にします。メールの配信サービスのレスポンスを待つ時間が長ければ、その間はコネクションを返却しておく書き方にします。',
                true,
              ],
            ]}
          />
          <p>
            ここまでは、コネクションの数が足りないときの調べ方です。次の節では、足りているのに接続できない場合と、使っている途中で接続が切れた場合を調べます。
          </p>
        </>
        <>
          <h2>コネクションが足りていても、接続できないことがある</h2>
          <p>
            MySQLが停止していても、接続先のホスト名を間違えていても、Railsのログには同じ{' '}
            <code>There is an issue connecting with your hostname</code>{' '}
            という文が出ます。原因を表しているのは、その後の <code>Caused by</code>{' '}
            の行です。第35章で見たように、この行には元の例外が出ます。元の例外を発生させたのは、RailsがMySQLとの接続に使うmysql2というgemです。
          </p>
          {show('MySQLが停止している場合を見る', () => setTrouble('refused'))}
          <p>
            括弧の中の111はLinuxのエラー番号で、<code>Connection refused</code>{' '}
            を表します。接続先のサーバーには届きましたが、指定したポートで待ち受けているプログラムがありません。接続を拒否されたことはすぐに分かるので、例外も{connectionErrors.refused.seconds}
            秒で発生しました。MySQLが起動しているかと、ポート番号が合っているかを調べます。
          </p>
          <h3>何も返ってこない場合</h3>
          <p>
            第61章で見たように、セキュリティグループが遮断した接続では、エラーも返ってきません。このときの番号は110で、
            <code>Connection timed out</code> を表します。
          </p>
          {show('何も返ってこない場合を見る', () => setTrouble('no_answer'))}
          <p>
            例外が発生するまでに{Math.round(connectionErrors.no_answer.seconds)}
            秒かかりました。<code>database.yml</code> に <code>connect_timeout</code>{' '}
            を書いていなければ、mysql2は120秒待ちます。Rails 7.1以降は接続をもう一度試すので、待つ時間が2倍になります。
          </p>
          <p>
            その間、リクエストを処理しているPumaのスレッドも空きません。スレッドがすべて埋まると、MySQLを使わない画面も開けなくなります。第63章で見たように、Nginxは60秒で待つのをやめるので、画面には500ではなく504が返ります。Railsのログに例外が出るのは、それから3分後です。
          </p>
          <p>
            <code>database.yml</code> に <code>connect_timeout: 5</code> と書くと、
            {Math.round(connectionErrors.no_answer_5.seconds)}
            秒で例外が発生しました。同じVPCの中なら、接続にはふだん1秒もかかりません。5秒待っても接続できなければ、それ以上待っても見込みは低いと判断した値です。
          </p>
          <h3>使っている途中で接続が切れた場合</h3>
          <p>
            接続できた後でも、MySQLが再起動したり、担当者が <code>KILL</code>{' '}
            を実行したりすると、プールにあるコネクションは切れます。前のリクエストから時間がたっていれば、Railsは最初のSQLを実行する前に接続を確認し、切れていれば接続し直します。リクエストの途中で切れたときは、次に実行する処理によって結果が変わります。
          </p>
          {show('リクエストの途中で切れた場合を見る', () => setTrouble('cut_outside'))}
          <p>
            <code>Event.count</code>{' '}
            は接続し直して成功し、コネクションの番号も変わりました。検索なら、もう一度実行してもデータが変わらないからです。<code>create!</code>{' '}
            が成功したのは、最初に実行するのがトランザクションの開始だからです。
          </p>
          <p>
            <code>update_all</code>{' '}
            は例外になりました。接続が切れる前に更新が終わっていたかどうかを、Railsは判断できません。<code>find_by_sql</code>{' '}
            のように文字列で書いたSQLも、検索だけをするSQLかどうかを判断できないので、例外になります。この動作はRailsのバージョンによって違います。
          </p>
          <Rows
            label="リクエストの途中で切れた後に、続けて実行した結果"
            columns={['Railsのバージョン', 'Event.count などの検索', 'create! などの保存', 'update_all や文字列で書いたSQL']}
            rows={[
              ['7.2以降', '成功', '成功', '例外'],
              ['7.1', '例外', '成功', '例外'],
              ['7.0まで', '例外', '例外', '例外'],
            ]}
          />
          <p>
            例外になった処理は、ジョブならSidekiqのリトライで、画面からの操作ならユーザーがもう一度送信したときに、最初からやり直します。
          </p>
          {show('トランザクションの途中で切れた場合を見る', () => setTrouble('cut_inside'))}
          <p>
            トランザクションの途中で切れると、検索でも例外になります。接続が切れた時点で、MySQLはそこまでの変更をすべてロールバックしています。続きのSQLだけを新しいコネクションで実行すると後半の変更だけが保存されるので、Railsは接続し直しません。
          </p>
          <h3>SQLを実行しない時間が長い場合</h3>
          <p>
            MySQLは、SQLが届かない時間が <code>wait_timeout</code>{' '}
            を超えたときにも接続を切ります。デフォルトは{connectionErrors.wait_timeout.toLocaleString('ja-JP')}
            秒（8時間）です。夜の間にアクセスがなくて切れても、朝の最初のリクエストでは接続を確認してから使うので、エラーになりません。
          </p>
          <p>
            トランザクションの途中で超えると、例外になります。この記録では <code>wait_timeout</code>{' '}
            を1秒に縮めました。
          </p>
          {show('トランザクションの途中で超えた場合を見る', () => setTrouble('idle_inside'))}
          <p>
            トランザクションの中で外部サービスのレスポンスなどを待っていないかを調べ、待つ処理を外に出します。
          </p>
          <h3>ログの文から次に調べることを決める</h3>
          <p>
            <code>Caused by</code> の行に出る文と、次に調べることは、次のように対応しています。
          </p>
          <Rows
            label="MySQLとの接続で出るエラーの文"
            columns={['ログの文', '起きていること', '次に調べること']}
            rows={[
              ["Can't connect to MySQL server on '…' (111)", '接続を拒否された', 'MySQLが起動しているか。ポート番号が合っているか'],
              ["Can't connect to MySQL server on '…' (110)", '何も返ってこなかった', 'セキュリティグループと経路（第61章）'],
              ["Unknown MySQL server host '…'", 'ホスト名からIPアドレスを調べられない', 'database.yml の host とDNS'],
              [
                "Access denied for user '…'",
                'ユーザー名かパスワードが違う。または、接続元のサーバーを許可していない',
                '環境変数などに設定した値と、MySQLのユーザーに許可した接続元',
              ],
              [
                'Lost connection to MySQL server during query',
                'SQLの実行中かトランザクションの途中で、接続が切れた',
                'MySQLが再起動していないか。誰かが KILL を実行していないか',
              ],
              [
                'The client was disconnected by the server because of inactivity',
                'トランザクションの途中で、SQLを実行しない時間が wait_timeout を超えた',
                'トランザクションの中で、外部サービスなどを待っていないか',
              ],
            ]}
          />
          <p>
            Rails 7.2のログでは、元の例外が <code>Causes:</code>{' '}
            の次の行に出ます。7.1までのログには出ません。アプリのサーバーで、Pumaと同じ環境変数を設定して{' '}
            <code>bin/rails db:version</code>{' '}
            を実行すると、エラーの <code>Caused by:</code>{' '}
            の後でMySQLの文を確認できます。接続できれば、適用済みのマイグレーションのバージョンが表示されるだけで、DBは変更されません。
          </p>
          <p>
            MySQL 8.0.23までは <code>wait_timeout</code> を超えて切れたときにも{' '}
            <code>MySQL server has gone away</code> か <code>Lost connection</code>{' '}
            と表示されていました。文だけでは再起動と区別できないので、MySQLのエラーログで再起動した時刻も調べます。
          </p>
          <Decision
            label="1台だけ検索できない"
            hint="図書館の検索アプリのサーバーを1台増やしました。新しいサーバーでは検索が終わらず、ログには Can't connect to MySQL server on '10.0.2.10:3306' (110) と出ています。前からあるサーバーでは検索できます。どうしますか。"
            options={[
              [
                'DBのセキュリティグループが、新しいサーバーからの接続を許可しているかを調べる',
                '110は何も返ってこなかったことを表します。新しいサーバーだけで起きているので、このサーバーからの通信が許可されていない可能性があります。',
                true,
              ],
              [
                'MySQLを再起動する',
                '前からあるサーバーでは検索できているので、MySQLは動いています。再起動すると、そのサーバーの接続も切れます。',
                false,
              ],
            ]}
          />
          <p>
            コネクションの状態はRailsとMySQLで確認できました。Pumaのスレッドの空きと待っている件数は、第67章でコマンドを使って調べます。
          </p>
        </>
      </Reading>
    </>
  )
}
