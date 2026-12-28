import type { ReactNode } from 'react'
import { SearchSlash } from 'lucide-react'
import { CodeBlock, extractRegion } from '../../components/code'
import { Choice } from '../../components/controls'
import { Bars, Lab } from '../../components/Lab'
import { Hint } from '../../components/Lesson'
import { Decision, Rows } from '../../components/Workshop'
import { counts, planRecord, planRun, planText, ways, type Count, type Way } from '../../labs/measure/planChange'
import latest from '../../../examples/plan_change/latest.rb?raw'

export interface PlanChangeView {
  count: Count
  way: Way
}
const n = (v: number) => v.toLocaleString('ja-JP')
const [before, after] = [planRun('1400', 'none'), planRun('1600', 'none')]
const scan = planRecord.estimate.split('\n').find((line) => line.includes('Index scan'))!.trim().replace(' (rows=', '\n  (rows=')

export function PlanChangeLab({ view, select }: { view: PlanChangeView; select: (v: PlanChangeView) => void }) {
  const run = planRun(view.count, view.way)
  const slow = view.count === '1600' && view.way === 'none'
  return (
    <Lab
      title="講演会の予約の一覧が読む件数を比べる"
      icon={SearchSlash}
      badge="実行記録"
      options={
        <>
          <Choice label="講演会の予約" options={counts} value={view.count} onChange={(count) => select({ ...view, count })} />
          <Choice label="対策" options={ways} value={view.way} onChange={(way) => select({ ...view, way })} />
        </>
      }
      tone={slow ? 'bad' : view.way === 'none' ? undefined : 'good'}
      result={planText(view.count, view.way)}
    >
      <Bars
        label="EXPLAINの見積もりと、実際に読んだ件数"
        unit="件"
        max={after.read}
        rows={[
          { label: '見積もり', parts: [{ name: '件数', value: run.estimate, tone: 1 }] },
          { label: '実際', parts: [{ name: '件数', value: run.read, tone: 0 }] },
        ]}
      />
      <Rows
        label="実行計画と時間"
        columns={['選ばれたインデックス', '読んだ後の並べ替え', '時間']}
        rows={[[run.index, run.sorted ? 'する' : 'しない', `${run.ms}ミリ秒`]]}
      />
      <CodeBlock title="実行したSQL" lang="sql" code={run.sql} />
    </Lab>
  )
}

/** 第80章の最後の節。データが増えただけで、選ばれるインデックスが変わる。 */
export function PlanChange({ open }: { open: (label: string, view: PlanChangeView) => ReactNode }) {
  return (
    <>
      <h2>デプロイしていないのに、1つの一覧だけが遅くなった</h2>
      <p>
        7月5日の朝、運営の担当者から「12月の講演会の予約の一覧が、急に遅くなりました」と連絡がありました。前の週からデプロイはしていません。行った作業は、別の申し込みサイトで受け付けた講演会の予約200件を、受け付けた日時のまま追加したことだけです。講演会の予約は1,400件から1,600件になりました。
      </p>
      <p>この一覧は選んだイベントの予約を新しい順に20件表示します。</p>
      <CodeBlock title="app/models/reservation.rb" lang="rb" code={extractRegion(latest, 'latest')} />
      <p>
        実習は200件を追加する前と後に、同じSQLを実行した記録です。テーブルには、ほかのイベントの予約が10万件あります。最初に表示しているのは追加する前の結果です。
      </p>
      {open('200件を追加した後の結果を見る', { count: '1600', way: 'none' })}
      <p>
        SQLは同じなのに、選ばれたインデックスが <code>event_id</code> から <code>created_at</code> に変わり、読む件数が{n(before.read)}件から
        {n(after.read)}件に増えました。
      </p>
      <h3>件数が変わると、選ばれるインデックスも変わる</h3>
      <p>
        追加する前は <code>event_id</code> のインデックスで講演会の予約をすべて読み、並べ替えてから20件を返していました。
        <code>created_at</code>{' '}
        のインデックスを新しい順に読めば、並べ替えは必要ありません。講演会の予約が20件見つかった時点で終わります。
      </p>
      <p>
        MySQLは、講演会の予約がテーブル全体に同じ割合で入っていると仮定して、読む件数を見積もります。101,600件のうち1,600件なら、およそ64件に1件です。20件が見つかるまでに読むのは{n(after.estimate)}
        件ほどで、講演会の1,600件を読むより少ないと判断しました。
      </p>
      <p>
        実際には、講演会の予約はどれも12月に受け付けたものです。新しい順に読むと、7月に受け付けた予約から順に、ほかのイベントの予約を先に読むことになります。
      </p>
      <p>
        <code>EXPLAIN</code> の <code>rows</code> は見積もりなので、この違いは分かりません。<code>EXPLAIN ANALYZE</code>{' '}
        を使うと、右側の <code>actual</code> に実際の件数が表示されます。
      </p>
      <CodeBlock title="EXPLAIN ANALYZE の結果（一部）" lang="txt" code={scan} />
      <h3>先に元の速さへ戻し、その後で原因を直す</h3>
      <p>
        急ぐときは、選ばれたインデックスを使わないようにヒントで指定します。<code>NO_INDEX</code>{' '}
        はMySQL 8.0.20で追加されたヒントで、それより前のバージョンでは無視されます。
      </p>
      <CodeBlock title="app/models/reservation.rb" lang="rb" code={extractRegion(latest, 'hint')} />
      {open('ヒントを付けて実行する', { count: '1600', way: 'hint' })}
      <p>
        元の速さに戻りました。ただし、ヒントを残しておくと、データが変わって <code>created_at</code>{' '}
        のほうが速くなっても使われません。続けて <code>event_id, created_at</code>{' '}
        の複合インデックスを追加します。
      </p>
      {open('複合インデックスを追加した結果を見る', { count: '1600', way: 'index' })}
      <p>
        このインデックスには、イベントごとに予約が受け付けた順で並んでいます。講演会の予約の新しいほうから20件を読むだけで済み、並べ替えも要りません。追加した後はヒントを外します。
      </p>
      <h3>急に遅くなったときに調べること</h3>
      <p>
        デプロイしていなくても、データやほかの処理は変わります。遅くなった時刻が分かったら、次の順に調べます。
      </p>
      <Rows
        label="急に遅くなったときに調べること"
        columns={['調べること', '分かること']}
        rows={[
          ['遅くなる前に行った作業', 'インポート、まとめて行った更新や削除、MySQLの設定の変更がなかったか'],
          ['EXPLAIN ANALYZEの結果', '選ばれたインデックスと、見積もりと実際の件数の差'],
          ['同じ時刻に動いていた処理', 'ロック待ち（第42章）や、負荷の大きいほかのSQL（前の節）がなかったか'],
        ]}
      />
      <p>
        テーブルの行の10%を超える変更があると、MySQLは統計情報を自動で作り直し、選ばれるインデックスが変わることもあります。よく使う画面のSQLは、速いときの <code>key</code> と <code>rows</code>{' '}
        を記録しておくと、遅くなったときに何が変わったかを比べられます。
      </p>
      <p>
        1つのイベントや会社だけが遅いときは、そのIDと、件数の少ないIDの両方で <code>EXPLAIN ANALYZE</code>{' '}
        を実行します。選ばれたインデックスや読んだ行数が違えば、件数の偏りが原因と考えられます。件数が同じくらいの会社では速いなら、その会社だけの設定や、極端に長い値が入った行を調べます。直した後は件数の多い順に並べ、次に遅くなりそうなイベントや会社を調べます。
      </p>
      <CodeBlock title="予約の多いイベントを調べる" lang="rb" code="Reservation.group(:event_id).order(count_all: :desc).limit(10).count" />
      <Hint>
        <code>ANALYZE TABLE</code>{' '}
        で統計情報を作り直すときは、MySQLのバージョンに注意します。8.0.24より前では、そのテーブルを使う時間のかかるSQLの実行中に作り直すと、後から届いたSQLも、先のSQLが終わるまで待たされます。
      </Hint>
      <Decision
        label="検査結果の画面が遅い"
        hint="病院のシステムで、患者の検査結果を新しい順に10件表示する画面が、昨日から遅くなりました。一部の患者だけで起きています。デプロイはしておらず、昨日は別のシステムから、古い検査結果を80万件取り込みました。何から始めますか。"
        options={[
          [
            '遅い患者のSQLをEXPLAIN ANALYZEで調べる',
            '検査した日時のインデックスを新しい順に読み、その患者の結果が見つかるまで30万件を読んでいました。患者と日時の複合インデックスを追加すると、10件で済みます。',
            true,
          ],
          [
            'DBのサーバーを、CPUとメモリが2倍のものに変える',
            '30万件を読むことは変わりません。ほかの患者の画面は速いままなので、サーバーの性能が足りないとは考えにくい状況です。',
            false,
          ],
        ]}
      />
      <p>
        ここまでは、インデックスで読む行を減らせる検索を扱いました。インデックスで範囲を絞れるのは、等号や日付の範囲のように、値の順番で決まる条件です。募集ページのように、文章の途中にある語を探す検索では、別の方法が必要になります。次の章では「星」と入力しても天体観測会が見つからない検索を直し、5万件のイベントで読む行数を調べます。
      </p>
    </>
  )
}
