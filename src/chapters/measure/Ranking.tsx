import type { ReactNode } from 'react'
import { CodeBlock, extractRegion } from '../../components/code'
import { Decision, Rows } from '../../components/Workshop'
import { digest, load, ms, seconds, statement } from '../../labs/measure/digest'
import summary from '../../../examples/statement_digest/summary.sql?raw'
import type { DigestView } from './DigestLab'

const { seats, lock, report } = digest.none
const total = (fix: DigestView['fix']) => load(fix).toFixed(1) + '秒'

/** 第80章「直すSQLの選び方」。直すSQLを、データベース全体の合計から選ぶ。 */
export function Ranking({ open }: { open: (label: string, view: DigestView) => ReactNode }) {
  return (
    <>
      <h2>一番遅いSQLを直しても、MySQLの負荷はほとんど減らなかった</h2>
      <p>
        7月10日は、ふだんより多くの人が募集ページを開きます。余裕があるかを確認すると、平日の昼はMySQLのCPU使用率が高くなっていました。実行時間が基準を超えたSQLを記録するスロークエリログ（第61章）に残っていたのは、直近7日の変更履歴を種類ごとに数える、運営の担当者向けのレポートだけです。そこで{' '}
        <code>created_at, action</code> のインデックスを追加し、1回{ms(report.average)}ミリ秒を{ms(statement('report', 'report').average)}
        ミリ秒に短縮しました。ところが、昼のCPU使用率はほとんど変わりません。
      </p>
      <p>
        ここまでの節では、遅い画面が先に分かっていて、その画面が発行するSQLを直しました。今度はデータベース全体で実行されるSQLの中から、直すものを選びます。実習は昼の10分間に実行される5種類のSQLを、同じ回数だけMySQLで実行した記録です。最初は、1回の平均が長い順に並んでいます。
      </p>
      {open('10分間の合計が長い順に並べ替える', { sort: 'total', fix: 'none' })}
      <p>
        1位が残席数のSQLに変わりました。1回は{ms(seats.average)}ミリ秒ですが、募集ページを開いている200人が10秒ごとに問い合わせるので、10分間に{seats.times.toLocaleString('ja-JP')}回実行されます。合計は{seconds(seats.total)}秒です。変更履歴の集計は1回が長くても、{report.times}回しか実行されないので、合計は{seconds(report.total)}秒でした。
      </p>
      {open('変更履歴の集計だけにインデックスを追加する', { sort: 'total', fix: 'report' })}
      <p>
        5種類の合計は{total('none')}から{total('report')}にしか減りません。残席数を先に直すと、結果が変わります。
      </p>
      {open('残席数だけにインデックスを追加する', { sort: 'total', fix: 'seats' })}
      <p>
        <code>event_id, status</code> のインデックスを追加すると、5種類の合計が{total('seats')}まで減りました。1回で短くなったのは{ms(seats.average - statement('seats', 'seats').average)}ミリ秒でも、{seats.times.toLocaleString('ja-JP')}回分になるからです。
      </p>
      <h3>実行した回数と時間をMySQLで調べる</h3>
      <p>
        MySQLは実行したSQLの回数や時間を種類ごとに合計し、<code>performance_schema</code> に記録しています。<code>event_id = 101</code> と{' '}
        <code>event_id = 102</code> のように値だけが違うSQLは、同じ種類として数えます。MySQLに用意されている <code>sys.statement_analysis</code>{' '}
        をSELECTすると、合計の長い順に表示されます。
      </p>
      <CodeBlock title="合計の長いSQLを4種類調べる" lang="sql" code={extractRegion(summary, 'analysis')} />
      <Rows
        label="sys.statement_analysis の結果"
        columns={['query', 'exec_count', 'total_latency', 'avg_latency', 'rows_examined_avg']}
        rows={digest.view.map((row) => [row.query, String(row.exec_count), row.total_latency, row.avg_latency, String(row.rows_examined_avg)])}
      />
      <p>
        <code>?</code> は値が書いてあった場所を表します。<code>exec_count</code> が回数、<code>total_latency</code> が合計、<code>avg_latency</code> が平均、
        <code>rows_examined_avg</code> が1回に読んだ行の平均です。<code>us</code> はマイクロ秒で、1,000マイクロ秒が1ミリ秒に当たります。同じ10分間を3回実行し、実習ではSQLごとに中央の値を、この表では3回目の値を載せたので、合計は少し違います。
      </p>
      <p>
        RDSではCloudWatchのDatabase Insightsを使うと、負荷の大きいSQLを種類ごとにグラフで確認できます。SQLごとの値を集めるには、<code>performance_schema</code>{' '}
        を有効にしておきます。
      </p>
      <h3>合計が長い原因を調べ、直し方を選ぶ</h3>
      <p>合計が長いSQLを見つけたら、平均、回数、読んだ行を見て原因を絞ります。</p>
      <Rows
        label="集計の値から考える原因と直し方"
        columns={['集計の値', '考えられる原因', '直し方']}
        rows={[
          ['読んだ行が、返した行よりずっと多い', '条件に合うインデックスがない', '実行計画を調べ、インデックスを追加する'],
          ['平均は短いのに、回数が多い', 'N+1クエリや、同じ計算の繰り返し', '関連付けをまとめて読み込む（第79章）。結果をキャッシュする（第82章）'],
          ['平均は長いのに、読んだ行が少ない', 'ほかの処理が保持しているロックを待っている', 'ロックを保持する時間を短くする（第42章）'],
          ['返した行が多い', '使わない行やカラムまで取得している', 'ページに分け、使うカラムだけを取得する'],
        ]}
      />
      <p>
        残席数は1行の結果を返すために{Math.round(seats.examined / seats.times)}行を読んでいたので、インデックスで1回の時間を短くできました。回数は{seats.times.toLocaleString('ja-JP')}
        回のままです。
      </p>
      <p>
        予約の確定は1行しか読まないのに、平均{ms(lock.average)}
        ミリ秒かかっています。同じイベントの確定が重なり、先の処理がコミットするまで行のロックを待ったからです。CPUを使った時間は合計{seconds(lock.total)}秒のうち{seconds(lock.cpu)}
        秒でした。実行時間の合計には待ち時間も含まれるので、このSQLを速くしてもCPU使用率はほとんど下がりません。申し込んだ人を待たせていることが問題なら、別に直します。
      </p>
      <h3>スロークエリログに記録する基準を決める</h3>
      <p>
        スロークエリログの基準は0.1秒に設定していました。残席数のSQLは1回が{ms(seats.average)}
        ミリ秒なので、何回実行されても1行も残りません。1回が遅いSQLを見つけるにはスロークエリログ、全体の負荷を減らすには種類ごとの合計と、目的によって使い分けます。
      </p>
      <p>
        MySQLのデフォルトでは記録が無効で、基準も10秒です。基準は画面の目標から決めます。2秒以内に表示したい画面なら、0.5秒か1秒から始めます。0秒にするとすべてのSQLを書き込むので、ログが増え、MySQLの負荷も上がります。1日分のログを見て、多すぎれば基準を上げ、何も残らなければ下げます。RDSではパラメータグループという設定の一覧で{' '}
        <code>slow_query_log</code> を1にし、<code>long_query_time</code> に秒数を書きます。
      </p>
      <h3>直す前と後を、同じ条件で比べる</h3>
      <p>
        <code>performance_schema</code>{' '}
        の値はMySQLを起動してからの合計です。一度見るだけでは、先月に直したSQLが上位に残っていることもあります。同じSELECTを10分空けて2回実行し、増えた分を比べます。直す前と後では、曜日と時間帯をそろえます。
      </p>
      <p>
        値を0に戻すこともできますが、同じ値を使っている監視ツールのグラフが乱れるので、本番環境では差を計算します。直した後はMySQLのCPU使用率と画面のレスポンスタイムも前後で比べ、効果がなければインデックスを削除します。使わないインデックスを残すと、書き込みのたびに更新されるからです。
      </p>
      <Decision
        label="最初に調べるSQL"
        hint="通販サイトのデータベースで、昼の1時間に実行されたSQLを集計しました。売上ランキングは平均1.2秒で12回、カテゴリー名の取得は平均0.3ミリ秒で60万回、在庫の更新は平均0.4秒で100回です。在庫の更新が読んだのは1行でした。CPU使用率を下げるには、どれから調べますか。"
        options={[
          [
            '在庫の更新',
            '合計は40秒ですが、1行を読むのに0.4秒かかっているので、ほとんどはロックを待つ時間だと考えられます。直してもCPU使用率は下がりません。注文した人を待たせているなら、トランザクションを短くできないかを調べます。',
            false,
          ],
          [
            '売上ランキング',
            '1回は一番長いものの、1時間の合計は14.4秒です。カテゴリー名の取得は180秒かかっています。ランキングの画面が遅くて困っている人がいるなら、別に直します。',
            false,
          ],
          [
            'カテゴリー名の取得',
            '合計は180秒で一番長く、1回は短いので、待ち時間も含まれていないと考えられます。60万回も実行している画面を探します。カテゴリー名はほとんど変わらないので、結果をキャッシュすれば回数を減らせます。',
            true,
          ],
        ]}
      />
      <p>
        残席数のSQLの回数を減らす方法は、第82章で扱います。次の節では、デプロイしていないのに、1つの画面だけが急に遅くなった原因を調べます。
      </p>
    </>
  )
}
