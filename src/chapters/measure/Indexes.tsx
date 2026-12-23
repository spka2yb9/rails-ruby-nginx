import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import { Hint, Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion } from '../../components/code'
import { usePanel } from '../../components/Lab'
import { Decision, Rows } from '../../components/Workshop'
import {
  ChoreLab,
  OrderLab,
  PagerLab,
  PlanLab,
  WriteLab,
  type ChoreView,
  type OrderView,
  type PagerView,
  type PlanView,
} from './IndexesLab'
import { countReads, indexData, pageOf, planKeys, planOf, writeSets, type Work } from '../../labs/measure/indexes'
import imported from '../../../examples/indexes/imported.rb?raw'
import migration from '../../../examples/indexes/migration.rb?raw'

const n = (v: number) => v.toLocaleString('ja-JP')
const source = planOf('source')
const [base, one, cover, four] = writeSets
const [[old, , wide]] = indexData.redundant

export function Indexes({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [order, setOrder] = useState<OrderView>({ order: 'source', search: 'both' })
  const [plan, setPlan] = useState<PlanView>({ index: 'source', tool: 'explain' })
  const [pager, setPager] = useState<PagerView>({ look: 'reads', pager: 'offset', page: 1, moving: 'added' })
  const [work, setWork] = useState<Work>('insert')
  const [chore, setChore] = useState<ChoreView>({ chore: 'erase', eraser: 'offset', exporter: 'each' })
  return (
    <>
      <div className="server-panel" ref={panel} tabIndex={-1}>
        {tab === 0 ? (
          <OrderLab view={order} select={setOrder} />
        ) : tab === 1 ? (
          <PlanLab view={plan} select={setPlan} />
        ) : tab === 2 ? (
          <PagerLab view={pager} select={setPager} />
        ) : tab === 3 ? (
          <WriteLab work={work} select={setWork} />
        ) : (
          <ChoreLab view={chore} select={setChore} />
        )}
      </div>
      <Reading id="62" tab={tab}>
        <>
          <h2>インデックスを使っていても、余分な予約を読んでいた</h2>
          <p>
            運営の担当者はCSVからインポートした予約を毎日確認しています。直近7日の300件を表示するだけなのに、画面が開くまでに時間がかかります。実行されるSQLは1本です。予約のテーブルには10万件のレコードがあり、申し込み経路を表す{' '}
            <code>source</code> カラムにはインデックスも張ってあります。
          </p>
          <p>
            第32章で見たように、インデックスは指定したカラムの値を並べ替えて保存したデータです。並んでいる1件分のデータをエントリと呼びます。上の図は <code>source</code>{' '}
            のインデックスを20件に減らして表したものです。<code>csv</code>{' '}
            のエントリはまとまって並んでいるので、ほかの申し込み経路の予約は読まずに済みます。
          </p>
          <p>
            図の日付は比べやすいように書き加えたもので、このインデックスには含まれていません。直近7日の予約かどうかをインデックスだけでは判定できないので、<code>csv</code>{' '}
            の予約をすべて読んでから選んでいます。
          </p>
          <h3>2つのカラムの順序を変える</h3>
          <p>日付もインデックスに含めます。カラムの順序が違う2つのインデックスを比べてください。</p>
          {show('created_at, source の順にする', () => setOrder({ order: 'time_first', search: 'both' }))}
          <p>
            日付を先にすると、直近7日の予約がまとまって並びます。<code>source</code>{' '}
            は同じ日付の中だけで並んでいるので、7日分の <code>csv</code>{' '}
            のエントリは離れた場所にあります。読む範囲を絞り込めたのは日付だけでした。
          </p>
          {show('source, created_at の順にする', () => setOrder({ order: 'source_first', search: 'both' }))}
          <p>
            <code>source</code> を先にすると、<code>csv</code>{' '}
            のエントリがまとまり、その中で日付の順に並びます。余分に読んだエントリはありません。
          </p>
          <p>
            複合インデックスでは等号で比べるカラムを前に置き、「以上」「以下」のように範囲を指定するカラムをその後ろに置きます。範囲を指定したカラムより後ろのカラムは、読む範囲の絞り込みに使えないからです。値の種類が多いカラムを先に置くという目安もありますが、この検索では種類の多い日付を先にすると、余分に読むことになりました。
          </p>
          <h3>SQLiteの実行計画を調べる</h3>
          <p>
            データベースはSQLごとに、どのインデックスを使ってどの順番で読むかを決めます。この手順を実行計画と呼びます。上の「SQLiteの実行計画を調べる」を押すと、ブラウザの中で実際にインデックスを作成し、実行計画を表示します。
          </p>
          <p>
            <code>SEARCH</code> はインデックスで範囲を絞り込んで読むこと、<code>SCAN</code>{' '}
            はすべてを順番に読むことを表します。かっこの中に表示されるのは、範囲の絞り込みに使ったカラムです。2つの順序で、かっこの中のカラムの数が違うことを確認してください。
          </p>
          <h3>1つのインデックスを複数の検索に使う</h3>
          <p>
            「検索条件」を「CSVだけ」に変えても、<code>source, created_at</code>{' '}
            のインデックスが使えます。先頭のカラムが同じなので、<code>source</code>{' '}
            だけのインデックスは不要になります。一方、「直近7日だけ」の検索では範囲を絞り込めません。この検索もよく実行するなら、<code>created_at</code>{' '}
            から始まるインデックスを別に作成するかどうかを検討します。
          </p>
          <Decision
            label="診療科と日時で検索するインデックス"
            hint="病院の予約システムで、「内科」の「来週」の予約を日時の順に表示します。どちらのインデックスを作成しますか。"
            options={[
              [
                '(予約日時, 診療科)',
                '来週の予約はまとまって並びますが、すべての診療科が混ざっています。診療科が20あり、予約数が同じくらいなら、内科の約20倍のエントリを読むことになります。',
              ],
              [
                '(診療科, 予約日時)',
                '内科の予約が日時の順に並ぶので、来週の分だけを続けて読めます。読んだ順番がそのまま表示する順番になり、並べ替えも必要ありません。',
              ],
            ]}
          />
        </>
        <>
          <h2>見積もりは{n(source.explain.rows)}件、実際に読んだのは{n(countReads('source').index)}件</h2>
          <p>
            同じ検索を、MySQLに登録した10万件の予約で調べます。画面で使う検索は次のとおりです。日時の新しい順に並べ、日時が同じ予約はIDの大きい順に並べます。
          </p>
          <CodeBlock title="app/models/reservation.rb" lang="rb" code={extractRegion(imported, 'search')} />
          <p>
            SQLの前に <code>EXPLAIN</code>{' '}
            を付けると、MySQLは検索を実行せずに実行計画だけを返します。上の表は <code>source</code>{' '}
            だけのインデックスを張った状態の結果です。<code>key</code> は使用するインデックスの名前、<code>rows</code>{' '}
            は読む行数の見積もりです。見積もりはインデックスの一部や統計情報から計算されます。
          </p>
          <p>
            <code>Using filesort</code>{' '}
            は読んだ後に並べ替えるという意味です。名前にfileとありますが、件数が少なければメモリの中で処理されます。
          </p>
          <h3>EXPLAIN ANALYZEで実際の件数を調べる</h3>
          <p>
            <code>EXPLAIN ANALYZE</code> は検索を実際に実行し、処理ごとの行数と時間を返します。
          </p>
          {show('EXPLAIN ANALYZEの結果を見る', () => setPlan({ index: 'source', tool: 'analyze' }))}
          <p>
            インデントの深い行から順に処理されます。一番深い行ではインデックスを使って予約を読んでいます。見積もりは{n(source.explain.rows)}
            件でしたが、<code>actual rows</code> を見ると、実際に読んだのは{n(countReads('source').index)}件でした。その上の行にある{' '}
            <code>06-25 15:00</code> は、日本時間の6月26日0時をUTCで表した値です。
          </p>
          <p>
            <code>EXPLAIN ANALYZE</code>{' '}
            は検索を実際に実行するので、重いSQLを本番環境で調べるなら、アクセスの少ない時間帯を選ぶか、本番と同じデータを持つ別のデータベースサーバー（レプリカ）で実行します。
          </p>
          <h3>インデックスごとに読んだ件数を比べる</h3>
          <p>カラムの順序が違う2つのインデックスも、MySQLで試しました。</p>
          {show('created_at, source のインデックスに変更する', () => setPlan({ index: 'time_first', tool: 'explain' }))}
          <p>
            直近7日のエントリはほかの申し込み経路も含めて{n(countReads('time_first').index)}件ありました。<code>source</code>{' '}
            の値もインデックスに含まれているので、CSV以外の予約はインデックスの中で除外されます。テーブルの行を読んだのは300件だけです。<code>Extra</code> の <code>Using index condition</code>{' '}
            が、この動作を表しています。日時の順に並んだインデックスを末尾から読むと新しい順になるので、並べ替えも不要になりました。
          </p>
          <p>
            このインデックスでは、<code>EXPLAIN ANALYZE</code> の <code>actual rows</code>{' '}
            も300件です。インデックスの中で除外したエントリは、この値に含まれません。グラフの{n(countReads('time_first').index)}
            件は、InnoDB（MySQLの標準のストレージエンジン）がインデックスの中で条件を判定した回数から求めました。
          </p>
          {show('source, created_at のインデックスに変更する', () => setPlan({ index: 'source_first', tool: 'explain' }))}
          <p>
            インデックスのエントリも300件だけになりました。CSVの予約の中で日時の順に並んでいるので、ここでも並べ替えは不要です。日時が同じ予約もIDの順に並んでいるのは、InnoDBがインデックスの最後に主キーを自動で追加するからです。
          </p>
          <Rows
            label="インデックスごとに読んだ件数"
            columns={['インデックスのカラム', 'インデックスのエントリ', 'テーブルの行', '並べ替え']}
            rows={planKeys.map(({ value, label }) => {
              const { index, table } = countReads(value)
              return [label, `${n(index)}件`, `${n(table)}行`, planOf(value).explain.Extra.includes('filesort') ? 'あり' : 'なし']
            })}
          />
          <h3>テーブルの行を読まないインデックス</h3>
          <p>
            表の一番下は画面に表示する <code>name</code>{' '}
            も含めたインデックスです。必要な値がすべてインデックスに含まれているので、MySQLはテーブルの行を読まずに結果を返しています。このようなインデックスをカバリングインデックスと呼びます。
          </p>
          <p>
            その代わり、並べ替えが必要になりました。IDより前に <code>name</code>{' '}
            が入ったことで、日時が同じ予約が名前の順に並ぶようになったからです。テーブルから300行を読むコストは小さいので、この画面では{' '}
            <code>source, created_at</code> のインデックスを選びます。大量の行を集計する検索なら、テーブルの行を読まない効果は大きくなります。
          </p>
          <Hint>
            Railsでは <code>Reservation.imported_since(7.days.ago).explain(:analyze)</code>{' '}
            と書いて調べられます。データの件数は本番環境に近づけておいてください。開発環境のテーブルに数十件しかないと、MySQLはインデックスを使わずにすべての行を読むことがあります。
          </Hint>
          <Decision
            label="インデックスを追加しても遅い検索"
            hint="図書館の貸出記録の検索に、インデックスを追加しました。EXPLAINのkeyには新しいインデックスの名前が表示されますが、まだ遅いままです。次に何をしますか。"
            options={[
              [
                'インデックスは使われているので、MySQLのサーバーのスペックを上げる',
                'インデックスを使っていても、何万件も読んでから数件だけを返しているかもしれません。スペックを上げても、余分に読む件数は変わりません。',
              ],
              [
                'EXPLAIN ANALYZEで、読んだ件数と検索結果の件数を比べる',
                '読んだ件数だけが多ければ、カラムの順序か、インデックスに含まれていない条件を見直します。2つの件数が近ければ、取得する件数そのものを減らせないかを検討します。',
              ],
            ]}
          />
        </>
        <>
          <h2>500ページ目を開くと、1万件のエントリを読んだ</h2>
          <p>
            担当者から「先週より前にインポートした予約も見たい」と依頼されました。CSVの予約は全部で1万件あるので、20件ずつのページに分けて表示します。インデックスは前の節で選んだ{' '}
            <code>source, created_at</code> です。
          </p>
          {show('500ページ目を開く', () => setPager({ look: 'reads', pager: 'offset', page: 500, moving: 'added' }))}
          <p>
            500ページ目では、<code>offset</code>{' '}
            に渡す値が9,980になります。先頭から9,980件を読み飛ばす指定ですが、MySQLは読み飛ばす分のエントリも読んで数えています。そのため、後ろのページほど読む件数が増えます。
          </p>
          <h3>前のページの最後の予約から続きを取得する</h3>
          <p>
            <code>OFFSET</code>{' '}
            を使わずに、前のページの最後に表示した予約の日時とIDを保持しておき、その続きを検索する方法もあります。一覧をどこまで取得したかを表すこの値を、カーソルと呼びます。
          </p>
          <CodeBlock title="app/models/reservation.rb" lang="rb" code={extractRegion(imported, 'cursor')} />
          <p>
            <code>older_than</code> は、渡した予約より日時が前か、日時が同じでIDが小さい予約を検索します。
          </p>
          {show('カーソルを使って500ページ目を開く', () => setPager({ look: 'reads', pager: 'cursor', page: 500, moving: 'added' }))}
          <p>
            読んだエントリは{pageOf('cursor', 500).read}
            件になりました。10ページ目でも100ページ目でも同じです。前回の日時をインデックスから検索し、そこから読み始めるので、前のページまでに表示した件数には影響されません。表示する20件より多いのは、日時が同じ予約が100件あり、その先頭からIDを比べているためです。
          </p>
          <h3>カーソルに重複しないカラムを含める</h3>
          <p>IDを使わず、最後の日時より前という条件だけにすると、結果が変わりました。</p>
          {show('日時だけのカーソルで10ページ目を開く', () => setPager({ look: 'reads', pager: 'time_only', page: 10, moving: 'added' }))}
          <p>
            1回のインポートで登録された100件は、すべて同じ日時になっています。9ページ目の最後に表示したのは、そのうちの80件目でした。そこで「この日時より前」を検索したので、日時が同じ残りの20件が表示されませんでした。並べ替えの最後には、IDのように値が重複しないカラムを必ず加えます。
          </p>
          <h3>ページを見ている間に予約が変わる</h3>
          <p>ユーザーが1ページ目を見ている間に、新しい予約が追加されることもあります。8件の予約を3件ずつ表示して試しました。</p>
          {show('途中で予約が1件追加された場合', () => setPager({ look: 'moving', pager: 'offset', page: 1, moving: 'added' }))}
          <p>
            先頭に1件追加されたので、全体が1件ずつ後ろにずれました。<code>OFFSET 3</code>{' '}
            で取得した2ページ目には、参加者6がもう一度表示されています。「予約が1件キャンセルされる」に変えると、今度は参加者5がどちらのページにも表示されません。カーソルを使うと、どちらの場合も重複や抜けはありませんでした。
          </p>
          <h3>画面に合わせて方法を選ぶ</h3>
          <p>
            カーソルは「次へ」だけでページを進める一覧やAPIに向いています。37ページ目へ直接移動することはできません。ページ番号を選ぶ画面で数十ページまでなら、多くの場合は <code>OFFSET</code>{' '}
            でも困りません。日付で絞り込めるようにすると、後ろのページを開く回数も減らせます。
          </p>
          <Hint>
            同じ条件を <code>(created_at, id) &lt; (?, ?)</code> と短く書くと、MySQLは日時の範囲を絞り込まず、500ページ目で
            {n(pageOf('offset', 500).read)}件を読みました。上のコードで先に <code>created_at</code> の範囲を指定しているのは、そのためです。
          </Hint>
          <Decision
            label="注文履歴の「さらに表示」"
            hint="通販サイトの注文履歴では「さらに表示」を押すと、次の20件が下に追加されます。同じ注文が2回表示されるという問い合わせがありました。どう修正しますか。"
            options={[
              [
                '画面側で、同じ注文番号の2件目を非表示にする',
                '重複した注文は非表示にできます。注文がキャンセルされたときに抜ける1件には気づけず、後ろへ進むほど読む件数が増えることも変わりません。',
              ],
              [
                '最後に表示した注文の日時とIDを送り、その続きを返す',
                '途中で注文が増えても減っても、続きの位置が決まります。日時が同じ注文もIDで区別できます。',
              ],
            ]}
          />
        </>
        <>
          <h2>インデックスを4つ追加すると、書き込み量が約7倍になった</h2>
          <p>
            検索ごとにインデックスを作成すれば、どの画面も速くなるように思えます。その代わり、予約を1件追加するたびに、すべてのインデックスにもエントリを追加することになります。1,000件の予約を追加したときに、MySQLがredoログに書き込んだ量を比べました。
          </p>
          <p>
            redoログは、MySQLが異常終了したときに、コミット済みの変更を再起動後に復元するための記録です。インデックスを追加する前は約{base.insert}
            KB、4つ追加した後は約{n(four.insert)}KBでした。
          </p>
          <h3>更新するカラムによって書き込み量が変わる</h3>
          <p>名前を変更したときの書き込み量を見ると、インデックスの数だけでは決まらないことが分かります。</p>
          {show('名前を変更する場合を比べる', () => setWork('rename'))}
          <p>
            <code>source, created_at</code> のインデックスを追加しても、名前を変更したときの書き込み量は約{one.rename}
            KBのままでした。インデックスに名前が含まれていないからです。<code>name</code> も含めたインデックスでは約{cover.rename}
            KBに増えました。「実行計画の読み方」の節でカバリングインデックスを選ばなかったのは、このコストも考えたためです。「1,000件をキャンセル」では <code>status</code>{' '}
            を含むインデックスを追加した場合だけ書き込み量が増えます。
          </p>
          <h3>重複したインデックスを探す</h3>
          <p>
            予約をイベントごとに新しい順で表示するため、<code>event_id, created_at</code>{' '}
            のインデックスを追加したとします。先頭のカラムが同じなので、前からある <code>event_id</code>{' '}
            だけのインデックスと役割が重複しました。このようなインデックスは、MySQLに用意されている{' '}
            <code>sys.schema_redundant_indexes</code> をSELECTすると調べられます。
          </p>
          <Rows
            label="sys.schema_redundant_indexes の結果"
            columns={['削除できる可能性があるインデックス', 'カラム', '代わりに使えるインデックス', 'カラム']}
            rows={indexData.redundant.map((r) => r.map((v) => v.replace(',', ', ')))}
          />
          <p>
            <code>{old}</code>{' '}
            は外部キーを設定するために必要だったインデックスです。<code>event_id</code>{' '}
            から始まるインデックスがほかになければ、MySQLは削除を拒否します。<code>{wide}</code>{' '}
            があれば削除できました。
          </p>
          <h3>削除する前にインデックスを無効にする</h3>
          <p>
            結果に出ていても、すぐには削除しません。インデックスを作成し直すには時間がかかるからです。先に、検索で使わない設定に変更します。次の <code>disable_index</code> は、インデックスを残したまま、検索には使わないようにするメソッドです。
          </p>
          <CodeBlock title="db/migrate/…_hide_event_index_on_reservations.rb" lang="rb" code={extractRegion(migration, 'hide')} />
          <p>
            無効にすると、イベントごとの検索は <code>{indexData.hidden.after}</code>{' '}
            を使うようになりました。無効にしたインデックスも更新され続けるので、問題があれば、作成し直さずに元に戻せます。月末の集計など、たまにしか実行されない処理への影響も確認してから削除します。
          </p>
          <h3>インデックスを追加するマイグレーション</h3>
          <p>
            CSVの予約を検索するために選んだ <code>source, created_at</code> のインデックスは次のマイグレーションで追加します。
          </p>
          <CodeBlock title="db/migrate/…_add_imported_index_to_reservations.rb" lang="rb" code={extractRegion(migration, 'add')} />
          <p>
            <code>algorithm: :inplace</code>{' '}
            を指定しておくと、テーブル全体をコピーする方法しか使えない場合はエラーになり、処理が始まりません。第56章で見たように、長いトランザクションが実行中だと、インデックスの追加も待たされます。待ち時間の上限も設定しておいてください。
          </p>
          <Decision
            label="月に1回の集計のためのインデックス"
            hint="倉庫の入出庫のテーブルには、1日に50万件が追加されます。月に1回の集計に10分かかるので、インデックスを追加してほしいと依頼されました。どうしますか。"
            options={[
              [
                '集計のSQLに合うインデックスを、すぐに追加する',
                '集計は速くなります。その代わり、毎日50万件を書き込むたびに、月に1回しか使わないインデックスも更新し続けることになります。',
              ],
              [
                '10分かかると困るのかを確認し、別のサーバーや時間帯で集計する方法も比べる',
                '夜間に実行すれば困らないなら、インデックスは必要ありません。急ぐ集計なら、レプリカで実行する方法や、日ごとの合計を保存する方法と、書き込みのコストを比べます。',
              ],
            ]}
          />
        </>
        <>
          <h2>処理は終わったのに、2,000件の備考が残っていた</h2>
          <p>
            昨年度に終了したイベントの予約から、備考を削除することになりました。対象は4,000件です。一度にすべてを読み込まないように、1,000件ずつ取得して備考を削除し、次の1,000件に進むコードを書きました。コードの <code>finished</code>{' '}
            は、昨年度に終了したイベントの予約です。例外は発生しませんでしたが、備考が半分残っています。
          </p>
          <p>
            1回目に予約番号1から1,000までの備考を削除すると、その予約は「備考がある」という条件に合わなくなります。残った3,000件の先頭は予約番号1,001です。そこから1,000件を読み飛ばしたので、2回目は予約番号2,001から始まりました。処理によって条件に合う行が変わる検索を <code>OFFSET</code>{' '}
            で進めると、読み飛ばされる行ができます。
          </p>
          {show('in_batchesで備考を削除する', () => setChore({ chore: 'erase', eraser: 'batches', exporter: 'each' }))}
          <p>
            <code>in_batches</code>{' '}
            は前の回の最後のIDより大きい予約を検索します。ページネーションで使ったカーソルと同じ方法です。備考を削除した予約が条件に合わなくなっても、次に始まるIDは変わりません。1,000件ごとにコミットする理由は、第56章で扱いました。
          </p>
          <h3>大量の行を一度に読み込まない</h3>
          <p>続いて、終了したイベントの予約2万件の予約番号と名前を、CSVファイルに出力します。コードの <code>csv</code> が出力先のファイルです。</p>
          {show('eachで出力する', () => setChore({ chore: 'export', eraser: 'batches', exporter: 'each' }))}
          <p>
            <code>each</code>{' '}
            は2万件をすべて取得し、2万個のモデルを作成してから、最初の1件を出力します。<code>find_each</code>{' '}
            に変えると、1,000件ずつ取得して処理します。SQLは21本に増えましたが、1回に作成するモデルは1,000個で済みました。
          </p>
          <p>
            予約番号と名前だけなら、<code>in_batches</code> と <code>pluck</code>{' '}
            を組み合わせると、モデルも作成しません。1回ごとに、IDを取得するSQLと値を取得するSQLを実行するので、SQLは{indexData.exports.pluck.queries}本になりました。
          </p>
          <h3>並び順はcursorとorderで指定する</h3>
          <p>
            新しい順に出力しようとして <code>order(created_at: :desc)</code> を付けても、<code>find_each</code>{' '}
            はIDの小さい予約から処理しました。ログには次の警告が出力されます。
          </p>
          <CodeBlock title="log/production.log" lang="txt" code={indexData.order.message} />
          <p>
            <code>find_each</code>{' '}
            はIDをカーソルとして使うので、指定した並び順は使われません。順番を指定する必要があれば、警告のとおり <code>cursor: [:created_at, :id]</code>{' '}
            と <code>order: :desc</code> を渡します。ここでも日時にIDを加えるのは、値の組み合わせが重複しないようにするためです。
          </p>
          <Hint>
            長い処理は途中で止まることがあります。備考を削除する処理はもう一度実行すれば、残りだけを削除します。CSVへの出力を途中から再開するには、最後に出力したIDを記録しておき、その次のIDを <code>start:</code>{' '}
            に渡してください。
          </Hint>
          <Decision
            label="CSVに出力している間に入る注文"
            hint="通販サイトの当月の注文を、バッチ処理でCSVに出力します。出力に5分かかり、その間も注文が入ります。画面に表示した合計金額と、CSVに出力した行の合計金額が一致しません。どうしますか。"
            options={[
              [
                '出力が終わってから、画面の合計金額を計算し直す',
                '計算し直している間にも注文が入ります。差は小さくなっても、一致しないことがあります。',
              ],
              [
                '開始するときに最後の注文IDを決め、合計の計算も出力もそこまでにする',
                '後から入った注文はどちらにも含まれません。途中で金額が変わる注文もあるなら、確定済みの注文だけを対象にするなど、変わらない値で比べます。',
              ],
            ]}
          />
          <p>
            予約の検索で読むのは、必要な行だけになりました。募集ページには、まだ見直すところがあります。何千人もの人がページを開くたびに、同じ残席数を計算しているからです。次の章では計算した結果をキャッシュに保存し、古い残席数が表示される原因も調べます。
          </p>
        </>
      </Reading>
    </>
  )
}
