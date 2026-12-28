import type { ReactNode } from 'react'
import { CodeBlock, extractRegion, Shell } from '../../components/code'
import { Decision } from '../../components/Workshop'
import { failover } from '../../labs/incident/failover'
import database from '../../../examples/failover/database.yml?raw'
import type { FailoverView } from './FailoverLab'

const stale = failover('stale', 'default')
const limited = failover('stale', 'limits')

export function Failover({
  show,
  select,
}: {
  show: (label: string, action?: () => void) => ReactNode
  select: (v: FailoverView) => void
}) {
  return (
    <>
      <h2>DBが切り替わった後も、申し込みだけが失敗し続けた</h2>
      <p>
        7月23日の訓練では、まだ起きていない障害も1つ試しました。<code>db01</code>{' '}
        のサーバーの故障です。第87章の手順では、4台のサーバーの接続先の設定を変え、PumaとSidekiqを停止して起動します。この時間を短くするために、設定には{' '}
        <code>db</code> という名前を書いておき、その名前が指すサーバーを <code>db01</code> から <code>db02</code>{' '}
        に変える方法を試しました。
      </p>
      <p>
        RDSのマルチAZ配置やAurora MySQLも、故障すると同じ方法で切り替わります。接続先の名前は変わらないので、アプリの設定を変える必要はありません。ところが訓練では、名前が{' '}
        <code>db02</code> を指すようになった後も、申し込みが500エラーになりました。
      </p>
      <p>
        実習は、この切り替えをPumaとRailsで再現した記録です。3秒後に <code>db01</code> を故障させ、6秒後に名前の指す先を{' '}
        <code>db02</code> に変えました。最初に表示しているのが、訓練で起きた状態です。
      </p>
      <h3>名前を調べるのは接続するときだけ</h3>
      <p>
        アプリは、新しく接続するときに名前からサーバーのIPアドレスを調べます。プールに入っているコネクションは、名前の指す先が変わっても、前のサーバーにつながったままです。
      </p>
      <p>
        訓練の <code>db01</code>{' '}
        は、停止してから1秒後に起動し直しました。切り替えた後に両方へ書き込まれないように、読み取り専用で起動する設定にしてあります。名前が変わるまでの2秒の間に、Pumaはこの{' '}
        <code>db01</code> に接続し直しました。募集ページを表示する <code>SELECT</code>{' '}
        は成功します。申し込みは、イベントの行をロックする <code>SELECT ... FOR UPDATE</code>{' '}
        が次のエラーになりました。読み取り専用のDBでは、保存だけでなく、行のロックもできません。
      </p>
      <CodeBlock title="Railsのログに残った例外" lang="txt" code={'ActiveRecord::StatementInvalid\n' + stale.error?.replace(' so ', '\n  so ')} />
      <p>
        Railsは接続が切れたことに気づくと、次に使うときに接続し直します。このエラーは接続が切れたことを表していないので、同じコネクションを使い続けます。Pumaを再起動すると名前から調べ直し、申し込みは{' '}
        <code>db02</code> に保存されました。
      </p>
      <p>
        Aurora
        MySQLでも、同じことが起こる場合があります。書き込みを受け付けていたサーバーは再起動し、読み取り専用のサーバーとして残ります。名前とIPアドレスの対応は、途中のDNSサーバーやアプリのサーバーにも保存されます。保存しておいてよい秒数はDNSのレコードごとに決められていて、TTL（Time
        To Live）と呼びます。Auroraの接続先の名前では5秒です。保存された情報を使って接続し直すと、読み取り専用になった前のサーバーにつながります。
      </p>
      {show('名前が変わるまで、接続できない場合を見る', () => select({ way: 'cut', setting: 'default' }))}
      <p>
        <code>db01</code>{' '}
        が停止したままなら、間違ったサーバーには接続しません。名前が変わるまでの3秒間は500エラーになりますが、その後はPumaを再起動しなくても申し込めました。
      </p>
      <h3>応答がなくなったときの待ち時間</h3>
      <p>サーバーの電源やネットワークが突然切れると、接続が切れたことはアプリに伝わりません。</p>
      {show('応答がなくなった場合を見る', () => select({ way: 'silent', setting: 'default' }))}
      <p>
        SQLの結果を待ったまま、Pumaの5本のスレッドがすべて止まりました。名前の指す先が変わった後も、レスポンスは返りません。Linuxはデータが届かない相手に送り直しを続け、デフォルトの設定では、接続を切るまでに15分ほどかかります。
      </p>
      <h3>3つの時間に上限を付ける</h3>
      <p>
        <code>database.yml</code> に次の3行を足しました。
      </p>
      <CodeBlock title="config/database.yml" lang="yml" code={extractRegion(database, 'limits')} />
      <ul>
        <li>
          <code>connect_timeout</code> は、接続できるまで待つ秒数です。デフォルトは120秒で、Rails 7.1以降はもう一度接続を試すので、合わせて240秒待ちます
        </li>
        <li>
          <code>read_timeout</code> は、第66章で見たSQLの結果を待つ秒数です。デフォルトでは上限がありません
        </li>
        <li>
          <code>max_age</code> は、コネクションを作ってから閉じるまでの秒数です。次に使うときに接続し直すので、名前も調べ直します。デフォルトでは上限がありません
        </li>
      </ul>
      <p>
        第66章では、時間のかかる集計を <code>max_execution_time</code>{' '}
        で止めました。この時間を測るのはMySQLなので、応答がなくなったときには止められません。アプリの側で待つ時間を決める{' '}
        <code>read_timeout</code> も必要です。
      </p>
      {show('上限を付けて、応答がなくなった場合を見る', () => select({ way: 'silent', setting: 'limits' }))}
      <p>
        待っていた申し込みは5秒でエラーになり、その後は <code>db02</code> に接続しました。
      </p>
      {show('上限を付けて、前のDBに接続し直した場合を見る', () => select({ way: 'stale', setting: 'limits' }))}
      <p>
        読み取り専用の <code>db01</code> につながっていたコネクションも閉じられ、{limited.recovered}
        秒からは申し込めるようになりました。
      </p>
      <p>
        秒数は、記録の時間を短くするために小さくしてあります。本番の <code>read_timeout</code>{' '}
        は、最も時間のかかるSQLより長くします。マイグレーションや集計のジョブも同じ設定を使うので、その時間も調べて決めます。<code>max_age</code>{' '}
        を300秒にすると、読み取り専用のエラーは長くて5分ほど続きます。短くするほど早く直りますが、接続し直す回数が増えます。
      </p>
      <p>
        <code>max_age</code>{' '}
        はRails 8.1で追加されました。8.0以前では、切り替わった後にPumaとSidekiqを再起動する作業を手順書に書いておきます。第66章で紹介したRDS
        Proxyを使う方法もあります。アプリはRDS Proxyに接続したままで、RDS Proxyが新しいサーバーに接続し直します。
      </p>
      <h3>申し込みが成功するまでの時間</h3>
      <p>
        DBの切り替えは、故障から3秒で終わりました。しかし、申し込みはPumaを再起動するまで失敗しています。RTOと比べるのは、参加者がもう一度申し込めるようになるまでの時間です。RDSとAuroraでは、次のコマンドで切り替えを起こせます。
      </p>
      <Shell
        title="ステージング環境のDBを切り替える。上がRDSのマルチAZ配置、下がAurora MySQL"
        code={
          'aws rds reboot-db-instance --db-instance-identifier events-staging --force-failover\naws rds failover-db-cluster --db-cluster-identifier events-staging'
        }
      />
      <p>
        切り替えにかかる時間の目安は、RDSのマルチAZ配置では60〜120秒、Auroraでは60秒未満です。申し込みを送り続けながらコマンドを実行し、最初に失敗した時刻と、最後に失敗した時刻を記録します。募集ページを開くだけの確認では、訓練で起きた障害に気づけません。監視にも、第77章で決めた申し込みの成功率を使います。
      </p>
      <p>
        本番のDBが自動で切り替わったときは、その時刻と理由をRDSのイベントで調べます。次のコマンドは7日前（10,080分前）からの記録を表示します。Auroraのクラスターでは、<code>--source-type</code>{' '}
        に <code>db-cluster</code> を指定します。残っているのは14日前までなので、必要な記録は保存しておきます。
      </p>
      <Shell
        title="DBが切り替わった時刻と理由を調べる"
        code={'aws rds describe-events --source-type db-instance \\\n  --source-identifier events-production --duration 10080'}
      />
      <Decision
        label="切り替わった後の注文エラー"
        hint="通販サイトのDBがAurora MySQLで、10分前に自動で切り替わりました。AWSの画面では正常です。商品ページは開けますが、注文は10件に3件ほどが読み取り専用のエラーになります。アプリのサーバーは10台あり、Railsは7.2です。最初に何をしますか。"
        options={[
          [
            'もう一度、DBを切り替える',
            '切り替わる間は、どのサーバーでも注文できません。正常につながっているコネクションまで切れ、同じ問題がほかのサーバーで起こることもあります。',
            false,
          ],
          [
            'DNSの情報が全部のサーバーに届くまで待つ',
            'つながったままのコネクションは、名前を調べ直しません。待っても注文のエラーは続きます。',
            false,
          ],
          [
            'エラーが出ているサーバーをログで調べ、PumaとSidekiqを再起動する',
            '接続し直すと、書き込めるサーバーにつながります。全部のサーバーを一度に再起動すると注文を受け付けられなくなるので、順番に行います。',
            true,
          ],
        ]}
      />
      <p>
        訓練で見つかった作業は、手順書に書き足しました。訓練とは別に、7月15日に届いた連絡も調べています。夜の天体観測会（イベントID
        7）の主催者から、開催レポートの「参加予定」は3人なのに、名簿には2人しか載っていないという連絡です。
      </p>
      <p>
        500は返っておらず、アラートも届いていません。開催レポートを作った担当者は別のチームに移っていて、仕様書もありません。次の章ではコードの変更履歴とテストを使い、今の動作とその理由を調べます。
      </p>
    </>
  )
}
