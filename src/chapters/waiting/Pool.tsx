import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import { Hint, Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion, Shell } from '../../components/code'
import { usePanel } from '../../components/Lab'
import { Decision, Rows } from '../../components/Workshop'
import { pickMany, poolData, statRow, type Plan, type Style } from '../../labs/waiting/pool'
import { ClueLab, LoanLab, ManyLab, PlanLab, type ClueView, type ManyView } from './PoolLab'
import app from '../../../examples/pool/config.ru?raw'
import database from '../../../examples/pool/database.yml?raw'

const start: Plan = { hosts: 2, workers: 2, threads: 5, pool: 5, busy: 30, limit: '60' }
const { total, refused } = poolData

export function Pool({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [style, setStyle] = useState<Style>('each')
  const [many, setMany] = useState<ManyView>({ pool: '2', limit: '1', style: 'within' })
  const [clue, setClue] = useState<ClueView>({ sample: 'pool', guess: 'sql' })
  const [plan, setPlan] = useState<Plan>(start)
  return (
    <>
      <div className="server-panel" ref={panel} tabIndex={-1}>
        {tab === 0 ? (
          <LoanLab style={style} select={setStyle} />
        ) : tab === 1 ? (
          <ManyLab view={many} select={setMany} />
        ) : tab === 2 ? (
          <ClueLab view={clue} select={setClue} />
        ) : (
          <PlanLab plan={plan} select={setPlan} />
        )}
      </div>
      <Reading id="52" tab={tab}>
        <>
          <h2>Railsの処理が始まっても、まだ待つことがある</h2>
          <p>
            第50章ではリクエストがPumaのスレッドの空きを待つ様子を調べました。スレッドに割り当てられてRailsの処理が始まっても、次に待つ場所があります。SQLを実行するにはMySQLとのコネクションが必要で、その数にも上限があるからです。
          </p>
          <h3>そもそもコネクションプールとは</h3>
          <p>
            第33章で説明したとおり、コネクションはRailsとMySQLの接続です。SQLと実行結果は、このコネクションでやり取りします。新しく作るときはMySQLに接続し、ユーザー名とパスワードの認証を受けます。SQLを実行するたびに作り直すと時間がかかるので、Railsは作ったコネクションを保持しておき、必要なスレッドに貸し出します。この仕組みをコネクションプールと呼びます。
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
            予約を保存する前に、会員サービスに名前を問い合わせる処理で調べます。会員サービスのレスポンスが届くまでに0.6秒かかります。検索、問い合わせ、保存を順番に書いた場合から見てみましょう。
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
            で取得したコネクションは、リクエストの終わりに第51章のExecutorが返却します。それまではSQLを実行していない間も占有したままです。ブロックの中でだけコネクションを使う{' '}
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
              ],
              [
                '注文をコミットした後に、ジョブで番号を取得する',
                'コネクションを占有するのは、注文を保存するときと番号を保存するときの短い時間だけになります。送り状の番号がまだない注文をどう表示するかも決めておきます。',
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
            columns={['', '上限 size', '使用中 busy', '空き idle', '待ち waiting']}
            rows={[
              ['スレッドを起動する前', ...statRow(poolData.stats.idle)],
              ['スレッドを起動した後', ...statRow(poolData.stats.leak)],
            ]}
          />
          <p>
            アプリを再起動するまで、リクエストの処理に使えるコネクションは3本だけです。ここでも{' '}
            <code>with_connection</code> を使い、数え終わったら返却します。
          </p>
          <Decision
            label="コネクションを取得できない例外が続く"
            hint="会議室の予約アプリで、夕方だけ ConnectionTimeoutError が発生します。threads は5、max_connections も5です。何から調べますか。"
            options={[
              [
                'checkout_timeout を30秒にする',
                '例外は減りますが、待つ人のスレッドが最長で30秒間使えなくなります。画面を開けない人が増えることがあります。',
              ],
              [
                '自分で起動したスレッドと、コネクションを長く占有する処理を探す',
                '数が合っているのに足りないなら、リクエストの処理のほかにもコネクションを占有している処理があります。リクエストがない時間の busy を見れば、返却されていないコネクションの数が分かります。',
              ],
            ]}
          />
        </>
        <>
          <h2>1秒以上かかった申し込みが4件ある</h2>
          <p>
            どれも同じ申し込みで、いつもは0.1秒もかかりません。ユーザーから見れば4件とも「遅い」だけですが、待っていたものは違います。上の画面でサンプルを選び、ログの内容と一致する原因を探してください。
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
            <code>waiting</code> と合わせて判断します。
          </p>
          <p>
            この表を使って、サンプル3が何を待っていたかを上の画面で調べてください。続けてサンプル2も見ます。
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
            コネクションプールの状態を持っているのはRailsのプロセスなので、Railsのコードでログに出力します。
          </p>
          <CodeBlock
            title="コネクションプールの状態をログに出力する"
            lang="rb"
            code={'Rails.logger.info(ActiveRecord::Base.connection_pool.stat)'}
          />
          <p>
            MySQLでは次の2つを実行します。<code>SHOW FULL PROCESSLIST</code> は第36章で使った{' '}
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
            待っている最中に実行しないと、該当する行が表示されません。遅くなった時刻を記録しておき、同じ条件でもう一度確認します。
          </p>
          <Decision
            label="検索画面が遅い"
            hint="倉庫の検索画面を開くのに2秒かかります。Completed は2,010ミリ秒、ActiveRecord は1,960ミリ秒、waiting は0で、LOCK WAIT もありません。何から調べますか。"
            options={[
              [
                'max_connections を増やす',
                'コネクションを待っているスレッドはありません。増やすと同じ検索を同時に実行できる数が増え、MySQLの負荷が高くなります。',
              ],
              [
                '実行中のSQLを取得し、読み取る行数を確認する',
                '時間のほとんどがSQLの実行です。読み取る行が多ければ、検索条件に合うインデックスがあるかを調べます。',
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
          <Decision
            label="ジョブを速く終わらせる"
            hint="図書館で夜に送信している返却のお知らせが、朝までに終わりません。Sidekiqの concurrency を5から25に増やす案が出ました。先に何を確認しますか。"
            options={[
              [
                'ジョブのサーバーのCPUに空きがあるか',
                '空きがあっても、コネクションプールが5本のままなら20本のスレッドがコネクションを待ちます。コネクションの数も合わせて確認します。',
              ],
              [
                'コネクションの合計と、1件のジョブが何を待っているか',
                '合計がMySQLの上限に収まるなら、コネクションプールも25本にします。メールの配信サービスのレスポンスを待つ時間が長ければ、その間はコネクションを返却しておく書き方にします。',
              ],
            ]}
          />
          <p>
            コネクションの状態はRailsとMySQLで確認できました。Pumaのスレッドの空きと待っている件数は、第53章でコマンドを使って調べます。
          </p>
        </>
      </Reading>
    </>
  )
}
