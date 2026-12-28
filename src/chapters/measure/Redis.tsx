import type { ReactNode } from 'react'
import { CodeBlock, extractRegion, Shell } from '../../components/code'
import { Decision, Rows } from '../../components/Workshop'
import { moveData, type RedisView } from '../../labs/measure/redis'
import { cacheStoreRows } from '../../labs/measure/stale'
import memory from '../../../examples/redis_memory/records.json'
import app from '../../../examples/redis_move/app.rb?raw'
import count from '../../../examples/redis_move/count.rb?raw'

const [used, evicted] = memory.info.trim().split(/\n(?=evicted)/)
/** 一番大きい名簿のキャッシュ（MB） */
const largest = Math.round(Number(memory.memkeys.match(/rosters\S+ has (\d+)/)![1]) / 1024 ** 2)
/** 上限を調べる2つのコマンドと、その結果 */
const usage = `$ redis-cli INFO memory | grep -E 'used_memory_human|maxmemory_'
${used}
$ redis-cli INFO stats | grep evicted_keys
${evicted}`

/** 第82章の最後の節。キャッシュとジョブでRedisを分け、ジョブが残っているRedisを新しいRedisへ移す。 */
export function Redis({ show, select }: { show: (label: string, action: () => void) => ReactNode; select: (v: RedisView) => void }) {
  return (
    <>
      <h2>メモリの上限に達したら、待っていたジョブが消えた</h2>
      <p>
        キャッシュは失われても計算し直せますが、キューに追加したジョブは失われると元に戻せません。同じRedisに両方を保存し、メモリの上限に達したときの動作を調べました。<code>maxmemory-policy</code>{' '}
        は上限に達したときにどのキーを削除するかを決める設定です。
      </p>
      {show('メモリの上限に達した結果を見る', () => select('memory'))}
      <p>
        <code>allkeys-lru</code>{' '}
        は長く使われていないキーから削除します。キャッシュの保存は続けられましたが、待っていた10件のジョブも削除されました。<code>noeviction</code>{' '}
        は何も削除せず、新しい書き込みをエラーにします。ジョブは残りましたが、新しいジョブを追加できなくなりました。
      </p>
      <p>
        どちらを選んでも、キャッシュかジョブの一方に問題が起きます。Redisを2つに分け、キャッシュ用は <code>allkeys-lru</code>{' '}
        など、ジョブ用は <code>noeviction</code>{' '}
        に設定します。すでに同じRedisを使っているなら、キャッシュの接続先を新しいRedisに変えます。失われてもよい値なので、コピーは不要です。
      </p>
      <p>
        前の節の設定では、キャッシュもSidekiqも <code>REDIS_URL</code>{' '}
        のRedisに接続します。この値を書き換えるとジョブの接続先まで変わるので、キャッシュ用に <code>CACHE_REDIS_URL</code>{' '}
        という環境変数を加えます。第76章のように先に全部のサーバーへ渡してから、アクセスの少ない時間に、<code>production.rb</code> の{' '}
        <code>url:</code> をこの変数に変えてデプロイします。ただし、セッションの保存先が <code>:cache_store</code>{' '}
        のアプリ（第71章）では、接続先を変えると全員がログアウトします。接続先を変える前に、保存先を調べておきます。
      </p>
      <p>
        ジョブに使い続ける前のRedisには、それまでのキャッシュが残っています。<code>redis-cli --scan</code>{' '}
        で探してキャッシュのキーだけを削除してから、<code>noeviction</code>{' '}
        に変えます。メモリの上限に達したまま変えると、<code>OOM command not allowed</code> というエラーになり、ジョブを追加できません。
      </p>
      <h3>ElastiCacheを作るときの設定</h3>
      <p>
        AWSではEC2でRedisを動かす代わりに、ElastiCacheというサービスも使えます。故障したサーバーの交換やソフトウェアの更新をAWSに任せられます。選べる種類の1つであるValkeyは、Redis
        7.2から分かれて開発されているソフトウェアです。Valkey
        8.1に接続してみると、<code>Rails.cache</code>{' '}
        もSidekiqも、接続先のほかは設定を変えずに使えました。
      </p>
      <p>
        ElastiCacheの <code>maxmemory-policy</code> はデフォルトでは <code>volatile-lru</code>{' '}
        です。削除されるのは有効期限を付けた値だけなので、有効期限のないキャッシュが増えると、メモリが空かなくなります。設定をまとめたパラメータグループを、キャッシュ用とジョブ用に1つずつ作り、ElastiCacheを作るときに指定します。最初からあるパラメータグループの値は変えられません。
      </p>
      <p>
        ジョブ用では、クラスターモードを無効にします。クラスターモードはキーを複数のサーバーに分けて保存する設定です。この設定のRedisにSidekiqをつなぐと、ジョブを追加できても取り出せませんでした。
      </p>
      <CodeBlock title="クラスターモードのRedisにつないだSidekiqのログ" lang="txt" code={moveData.cluster.error} />
      <p>
        容量が自動で変わるElastiCache Serverlessは、クラスターモードでしか使えません。ジョブ用には、サーバーの大きさと台数を自分で選ぶ種類を使います。通信の暗号化を有効にしたときは、
        <code>REDIS_URL</code> を <code>redis://</code> ではなく <code>rediss://</code> で始めます。
      </p>
      <h3>動いているSidekiqのRedisを移す</h3>
      <p>
        EC2で動かしているジョブ用のRedisをElastiCacheに替えるときは、待っているジョブも移すことになります。ローカル環境に2つのRedisを用意し、移す方法を3つ試しました。前のRedisには、キューで待っているジョブが3件、時刻を指定したジョブが2件、リトライを待つジョブが1件入っています。
      </p>
      {show('REDIS_URLだけを変えて起動し直す', () => select('swap'))}
      <p>
        PumaとSidekiqの接続先を新しいRedisに変えると、前のRedisに入っていた6件はどれも実行されませんでした。エラーも出ません。「メールが届かない」という問い合わせが来るまで、気づかないおそれがあります。
      </p>
      {show('前のRedisにつないだSidekiqも動かす', () => select('both'))}
      <p>
        今度は6件とも実行されました。ところが、定期実行のジョブが同じ時刻に2回ずつ動いています。sidekiq-cron（第59章）は同じ時刻のジョブを1回だけ入れるための記録をRedisに保存します。Redisが2つあると、それぞれで1回ずつ入れます。第59章のように重複を防いでいない処理では、同じメールが2通届きます。
      </p>
      {show('前のSidekiqの定期実行を止める', () => select('ordered'))}
      <p>6件が実行され、定期実行も1回ずつになりました。次の順番で移します。</p>
      <ol>
        <li>前のRedisにつないでいるSidekiqを、定期実行を止める設定で起動し直す</li>
        <li>
          新しいRedisにつないだSidekiqを、第55章の <code>sidekiq-urgent</code> と同じように、別のサービスとして起動する
        </li>
        <li>
          Pumaと <code>bin/cron</code> の <code>REDIS_URL</code> を新しいRedisに変え、Pumaを停止して起動する
        </li>
        <li>前のRedisに残った件数を数え、すべて0件になったら、前のRedisにつないだSidekiqを停止する</li>
      </ol>
      <p>
        1番と2番の間は、定期実行のジョブが入りません。次の予定まで時間があるときに始めます。定期実行を止められるように、間隔を環境変数で変えられるようにしておきます。
      </p>
      <CodeBlock title="config/initializers/sidekiq_cron.rb" lang="rb" code={extractRegion(app, 'cron')} />
      <p>
        <code>cron_poll_interval</code> は予定の時刻を過ぎたかを確認する間隔です。0にすると定期実行を始めません。前のRedisにつなぐSidekiqだけ、ユニットファイルに{' '}
        <code>Environment=CRON_POLL_INTERVAL=0</code> を追加します。
      </p>
      <p>
        接続先は <code>Environment=</code> で変えられないことがあります。<code>EnvironmentFile=</code>{' '}
        のファイルにも <code>REDIS_URL</code>{' '}
        があると、ファイルの値が使われるからです。2つのSidekiqの接続先は別々のファイルに書き、<code>EnvironmentFile=</code>{' '}
        の行をユニットファイルの最後に加えて読み込みます。起動したときのログに接続先が表示されるので、確認してから3番に進みます。
      </p>
      <CodeBlock title="前のRedisに残った件数を数える（前のREDIS_URLを指定したRailsコンソール）" lang="rb" code={extractRegion(count, 'count')} />
      <p>
        結果は順に、待っているジョブ、時刻を指定したジョブ、リトライを待つジョブ、実行中のジョブの件数です。第55章の管理画面には、Pumaがつないでいる新しいRedisの件数が表示されます。前のRedisの件数はこのようにコンソールで数えます。リトライの上限に達してデッドセット（第57章）に移ったジョブは、この4つに入りません。<code>stats.dead_size</code>{' '}
        で数え、前のRedisを消す前に内容を調べます。
      </p>
      <p>
        何日も先の時刻を指定したジョブがあると、0件になるまで待てません。第55章で別のキューに移したときと同じように、前のRedisから削除できたジョブだけを新しいRedisに入れます。切り替えた後で前のRedisに戻すときも、新しいRedisのジョブを処理し終えるまで、そちらのSidekiqを止めません。
      </p>
      <h3>メモリを使っているキーを調べる</h3>
      <p>
        Redisにセッションを保存しているアプリでは、メモリの上限に達してセッションが削除されると、操作していた人が急にログアウトします。多くの人が同じ時刻にログアウトしたら、上限に達していないかを調べます。次の結果は、上限を64MBにしたRedisへキャッシュを保存し続けたときのものです。
      </p>
      <Shell lang="txt" title="メモリの使用量と、削除されたキーの数" code={usage} />
      <p>
        <code>evicted_keys</code> は上限に達したために削除されたキーの数です。Redisを起動してからの合計なので、しばらく待ってもう一度調べ、増えていれば今も削除が続いています。ElastiCacheでは、CloudWatchの{' '}
        <code>Evictions</code> と <code>DatabaseMemoryUsagePercentage</code> で同じことを調べられます。
      </p>
      <p>
        <code>INFO stats</code> には、値が見つかった回数の <code>keyspace_hits</code> と、見つからなかった回数の{' '}
        <code>keyspace_misses</code> もあります。ElastiCacheでは、見つかった割合をCloudWatchの <code>CacheHitRate</code>{' '}
        で調べられます。この割合が毎日同じ時刻に下がり、DBの負荷が上がっているなら、有効期限が同時に切れるキーや、まとめて削除する処理を探します。
      </p>
      <p>
        次に、<code>--memkeys</code> で、メモリを多く使っているキーを探します。
      </p>
      <Shell lang="txt" title="一番大きいキー（結果の一部）" code={'$ redis-cli --memkeys\n' + memory.memkeys} />
      <p>
        1つの名簿のキャッシュが約{largest}MBを使っていました。このように大きい値は保存する範囲を小さくするか、有効期限を付けて減らします。
      </p>
      <p>
        キーの一覧が必要なときは、<code>KEYS</code> ではなく <code>--scan</code>{' '}
        を使います。Redisは1つのコマンドが終わってから次のコマンドを実行するので、<code>KEYS</code>{' '}
        がすべてのキーを調べている間は、ほかの処理が待たされます。キーが100万件あるRedisで比べました。
      </p>
      <Rows
        label="キーの一覧を取得する時間と、ほかの接続が待った時間"
        columns={['コマンド', '終わるまでの時間', 'ほかの接続が待った時間（最長）']}
        rows={[
          ['redis-cli KEYS "seats/*"', `${memory.lists.keys.seconds}秒`, `${memory.lists.keys.wait_ms}ミリ秒`],
          ['redis-cli --scan --pattern "seats/*"', `${memory.lists.scan.seconds}秒`, `${memory.lists.scan.wait_ms}ミリ秒`],
        ]}
      />
      <p>
        空きを増やすために <code>FLUSHALL</code>{' '}
        を実行すると、すべてのキーが削除され、同じRedisのセッションとジョブも失われます。<code>Rails.cache.clear</code>{' '}
        も、デフォルトでは同じ接続先のキーをすべて削除します。キューにジョブを1件入れて試すと、そのジョブも消えました。キャッシュストアに{' '}
        <code>{'namespace: "cache"'}</code> を指定すると、削除されるのは <code>cache:</code>{' '}
        で始まるキーだけになります。動いているアプリに追加するとキーの名前が変わり、それまでのキャッシュは使われなくなるので、アクセスの少ない時間にデプロイします。
      </p>
      <Decision
        label="倉庫のアプリのセッション"
        hint="倉庫のアプリでは作業者のセッションと商品検索のキャッシュを同じRedisに保存しています。検索結果が増え、メモリの使用量が上限に近づいてきました。どのように対応しますか。"
        options={[
          [
            'allkeys-lru に設定し、使われていないキーから削除する',
            '検索結果だけでなく、セッションも削除されます。しばらく操作していなかった作業者は、検品の途中でもログインし直すことになります。',
            false,
          ],
          [
            'セッション用のRedisを分け、noeviction に設定する',
            '検索結果が増えても、セッションは削除されません。セッション用のRedisでも使用量を監視し、上限に達する前にメモリを増やします。',
            true,
          ],
        ]}
      />
      <h3>Redisを使わないキャッシュ</h3>
      <p>
        Rails 8で新しく作ったアプリでは、本番環境のキャッシュストアがSolid Cacheに設定されています。第56章のSolid Queueと同じように、値をデータベースのテーブルに保存します。
        <code>Rails.cache.fetch</code> などの書き方は変わりません。
      </p>
      <p>
        同じ値をRedisとSolid Cacheに保存し、1回の読み取りにかかる時間を測りました。Solid Cacheは予約と同じMySQLに保存しています。
      </p>
      <Rows
        label="1回の読み取りにかかる時間"
        columns={['読み取り方', '残席数', '約300人の名簿のHTML（100KB）']}
        rows={cacheStoreRows}
      />
      <p>
        残席数を取得する時間はMySQLで数えた場合とSolid Cacheから読み取った場合で大きく変わりません。Solid Cacheに向いているのは、HTMLや外部のAPIの結果のように、作るのに時間がかかる値です。
      </p>
      <p>
        Solid Cacheはディスクを使うので、Redisより多くの値を保存できます。Redisのサーバーを用意しなくて済む代わりに、キャッシュを読み書きするたびにSQLが実行されます。読み書きが多いアプリでは、予約の処理が遅くならないように、キャッシュ用のデータベースを分けます。保存できる量の上限に達すると、よく読み取る値かどうかに関係なく、古い値から削除されます。
      </p>
      <p>
        この予約サービスはSidekiqのためにRedisをすでに運用していて、残席数のような小さな値を速く読み取る必要があります。そのため、キャッシュの保存先はRedisのままにしました。
      </p>
      <p>
        キャッシュを使うと、同じ結果を何度も計算する処理を減らせます。それでも、予約のテーブルの行は申し込みのたびに増え続けます。次の章では1,000万件に近づいた予約のテーブルを見直すため、主キーの変更や古い記録の削除など、チームで出た5つの案を測定して比べます。
      </p>
    </>
  )
}
