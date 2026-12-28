import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import { Hint, Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion, Shell } from '../../components/code'
import { Panel, usePanel } from '../../components/Lab'
import { Decision, Rows } from '../../components/Workshop'
import {
  columnsData,
  ddlError,
  ddlRows,
  shown,
  stuck,
  type LockWay,
  type Plan,
  type Way,
} from '../../labs/rollout/columns'
import { CheckLab, FillLab, MatchLab, PhaseLab, QueueLab, type MatchView } from './ColumnsLab'
import v4 from '../../../examples/columns/versions/v4.rb?raw'
import v6 from '../../../examples/columns/versions/v6.rb?raw'
import migrations from '../../../examples/columns/migrations.rb?raw'
import backfill from '../../../examples/columns/backfill.rb?raw'
import blocker from '../../../examples/stuck_ddl/blocker.sql?raw'

const { half, left, restore } = columnsData
const message = (text: string) => text.split('　')[1]
const kinds = ['v3', 'v4', 'v5', 'v6']

export function Columns({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [match, setMatch] = useState<MatchView>({ version: 'v3', table: 'item' })
  const [plan, setPlan] = useState<Plan>('steps')
  const [way, setWay] = useState<Way>('once')
  const [lock, setLock] = useState<LockWay>('wait')
  return (
    <>
      <Panel ref={panel}>
        {tab === 0 ? (
          <CheckLab />
        ) : tab === 1 ? (
          <MatchLab view={match} select={setMatch} />
        ) : tab === 2 ? (
          <PhaseLab plan={plan} select={setPlan} />
        ) : tab === 3 ? (
          <FillLab way={way} select={setWay} />
        ) : (
          <QueueLab way={lock} select={setLock} />
        )}
      </Panel>
      <Reading id="70" tab={tab}>
        <>
          <h2>自由記述の欄を選択式に変更する</h2>
          <p>
            天体観測会の申し込みフォームには、第10章で追加したメモ欄があります。借りたい物などを自由に入力する欄で、入力した内容は{' '}
            <code>note</code>{' '}
            カラムに保存します。第17章で決めたとおり、メモは受付の名簿に載せず、貸し出し担当が使う名簿だけに表示しています。担当者はこの名簿を読んで双眼鏡の数を数えていますが、書き方がばらばらで、用意する数を間違えました。
          </p>
          <p>
            そこで、選択した値を保存する <code>loan_item</code> カラムに置き換えます。双眼鏡を借りる人は{' '}
            <code>binoculars</code> という値、借りない人は <code>NULL</code>{' '}
            にします。テーブルを変更している間も予約は届くので、先に今の状態を調べておきます。
          </p>
          <p>
            実習のターミナルで「例を実行」を押し、4つの結果を順番に読んでください。3つ目と4つ目の結果は、最後の節で扱うロック待ちに関係します。
          </p>
          <p>
            第17章ではメモを暗号化しましたが、この章の記録はSQLの結果を読めるように平文のまま保存したテーブルで取りました。暗号化したメモは同じ内容でも別々の暗号文になるので、2つ目のSQLでは数えられません。その場合は{' '}
            <code>Reservation.pluck(:note).tally</code> のように、復号した値をRubyで数えます。
          </p>
          <h3>自動で変換できない値を見つける</h3>
          <p>
            2つ目の結果には「双眼鏡は不要です」という値もあります。「双眼鏡」を含む行をすべて変換すると、不要と書いた41人の分まで用意することになります。「車いすを使います」と書いた12人の連絡は、選択肢にありません。
          </p>
          <p>
            変換してよい値を1つずつ決め、残りは一覧にして主催者に渡します。<code>note</code>{' '}
            を削除すると読めなくなるので、連絡事項をどこに移すかもその前に決めます。
          </p>
          <CodeBlock title="lib/loan_item_backfill.rb（一部）" lang="rb" code={extractRegion(backfill, 'words')} />
          <h3>バックアップから復元できることを確認する</h3>
          <p>
            カラムを削除すると、デプロイをロールバックしても値は元に戻りません。第26章と同じ方法で作成したバックアップを別のDBに復元し、元のテーブルと比較しました。行数はどちらも
            {restore.rows[1].toLocaleString('ja-JP')}で、<code>CHECKSUM TABLE</code>{' '}
            がテーブルの内容から計算した値（チェックサム）も
            {restore.same ? '同じ' : '違うもの'}です。この記録では比べ終わるまで予約を受け付けていません。本番環境ではその間も予約が増えるので、復元したDBにある最後の予約番号までの行数を比べます。
          </p>
          <p>
            復元したDBはリハーサルにも使います。本番環境と同じ行数のテーブルで変更を試すと、かかる時間と、使える変更方法が分かります。この章の最後の節に載せた変更の種類ごとの結果は、このDBで調べたものです。
          </p>
          <Hint>
            本番環境をバックアップの時点に戻すと、その後に受け付けた予約が失われます。バックアップを使わなくても1つ前のバージョンにロールバックできるように、変更を分けて進めます。
          </Hint>
          <Decision
            label="返却希望日の変換"
            hint="図書館で、返却の希望を自由に入力する欄を、日付型のカラムに置き換えます。「来週の金曜」と入力した行が30件ありました。この30件はどうしますか。"
            options={[
              [
                'デプロイする日を基準にして、日付に変換する',
                '入力した日は行ごとに違うので、違う日付になる行が出ます。元の値と見比べない限り、間違いに気づけません。',
                false,
              ],
              [
                '30件は NULL のままにし、一覧を担当者に渡す',
                '日付だと分かる行だけを自動で変換します。残りの件数が決まっているので、確認が終わったかどうかも分かります。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>テーブルを変更した直後から、申し込みが失敗した</h2>
          <p>
            ステージング環境で、<code>note</code> を削除して <code>loan_item</code>{' '}
            を追加するマイグレーションを実行しました。すると、動いていたv3の申し込みが500エラーになりました。
          </p>
          {show('v3が動いている間にカラムを置き換える', () => setMatch({ version: 'v3', table: 'item' }))}
          <p>
            <code>Unknown column</code>{' '}
            は、SQLに書いたカラムがテーブルにないというMySQLのエラーです。名簿の表示も失敗しました。v3のコードは{' '}
            <code>note</code> を使うので、再起動しても直りません。
          </p>
          <p>
            第69章のデプロイでは <code>db:migrate</code> の後に <code>current</code>{' '}
            を切り替えました。その間、前のバージョンのPumaは変更後のテーブルを使います。では、<code>loan_item</code>{' '}
            だけを読み書きするv6に先に切り替えるとどうなるでしょうか。今度は、v6が変更前のテーブルを使うことになります。
          </p>
          {show('変更前のテーブルをv6で使う', () => setMatch({ version: 'v6', table: 'note' }))}
          <p>
            v6でも、申し込みと名簿の表示が両方とも失敗しました。順番を入れ替えるだけでは解決しません。実習で選べるv4とv5は、この節の後半で説明します。
          </p>
          <h3>Railsは起動時のカラムをキャッシュする</h3>
          <p>
            本番環境のRailsはモデルを最初に使うときにテーブルのカラムを調べ、起動している間はその結果をキャッシュして使い続けます。申し込みで発行する{' '}
            <code>INSERT</code>{' '}
            には、キャッシュしたカラムがすべて並びます。
          </p>
          {show('v3が動いている間にカラムを追加する', () => setMatch({ version: 'v3', table: 'both' }))}
          <p>
            v3がキャッシュしたカラムに、後から追加した <code>loan_item</code> はありません。<code>INSERT</code>{' '}
            に含まれないので、MySQLは <code>NULL</code> を保存し、申し込みを受け付けました。
          </p>
          {show('NOT NULL のカラムを追加する', () => setMatch({ version: 'v3', table: 'must' }))}
          <p>
            追加するカラムを <code>NOT NULL</code>{' '}
            にすると、値のない申し込みにMySQLがエラーを返します。カラムは <code>NULL</code>{' '}
            を許可して追加し、<code>NOT NULL</code>{' '}
            に変更するのは、値を渡さないバージョンがなくなってからにします。
          </p>
          <h3>使わなくなったカラムをRailsに無視させる</h3>
          <p>
            v6のコードは <code>note</code>{' '}
            を読み書きしません。それでも、カラムを削除する前にもう1つ設定が必要です。その設定がないv6で試してください。
          </p>
          {show('設定がないv6でカラムを削除する', () => setMatch({ version: 'v6plain', table: 'item' }))}
          <p>
            コードに <code>note</code> がなくても、Railsはキャッシュしたカラムとして <code>INSERT</code>{' '}
            に含めます。再起動すると成功するので、ローカルのテストではこの失敗に気づけません。
          </p>
          <CodeBlock title="app/models/reservation.rb（v6）" lang="rb" code={extractRegion(v6, 'v6')} />
          <p>
            <code>ignored_columns</code>{' '}
            に書いたカラムは、Railsがキャッシュせず、SQLにも含めません。この設定を含むバージョンがすべてのサーバーに行き渡ってから、カラムを削除します。
          </p>
          <p>
            <code>apply</code> は申し込みフォームの値を予約に設定するメソッド、<code>loan</code>{' '}
            は名簿に表示する値を返すメソッドです。<code>LOANS</code> は <code>binoculars</code>{' '}
            を「双眼鏡」に変換するハッシュです。
          </p>
          <h3>別のバージョンが保存した予約を読み込む</h3>
          <p>
            間に挟むv4は両方のカラムに書き込み、<code>note</code>{' '}
            を読み込みます。v5は両方に書き込んだまま、読み込むカラムだけを <code>loan_item</code> に変更します。
          </p>
          <CodeBlock title="app/models/reservation.rb（v4）" lang="rb" code={extractRegion(v4, 'v4')} />
          <p>
            v4は予約の内容を変更したときにも <code>note</code>{' '}
            を書き換えます。「車いすを使います」のような変換しないメモは消えてしまうので、v4をデプロイする前に一覧を書き出しておきます。
          </p>
          <p>両方のカラムがあるテーブルに、双眼鏡を借りる予約を各バージョンで保存し、ほかのバージョンの名簿に表示しました。</p>
          <Rows
            label="予約を保存したバージョンと、名簿の表示"
            columns={['予約を保存したバージョン', ...kinds.map((k) => `${k}の名簿`)]}
            rows={kinds.map((w) => [w, ...kinds.map((r) => shown(w, r))])}
          />
          <p>
            エラーが出なくても、内容が抜ける組み合わせがあります。v5は、v3が保存した予約の <code>loan_item</code> が{' '}
            <code>NULL</code> なので「借りない人」として扱います。v6の予約をv4が読み込んだ場合も同じです。
          </p>
          <Decision
            label="カラム名の変更"
            hint="通販の注文テーブルで、address を shipping_address に変更します。マイグレーションに rename_column を1行書く案が出ました。どの方法で変更しますか。"
            options={[
              [
                'rename_column で変更する',
                'カラム名が変わった瞬間から、動いている前のバージョンは address を参照できません。再起動が終わるまで、注文を受け付けられなくなります。',
                false,
              ],
              [
                '新しいカラムを追加し、両方に書き込むバージョンを間に挟む',
                '手順は増えますが、前のバージョンも次のバージョンも動きます。既存の注文の住所をコピーする作業と、address を削除するデプロイが後に残ります。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>同時に動いてよい組み合わせだけを並べる</h2>
          <p>
            デプロイの間は、前のバージョンと次のバージョンが同時に動きます。前の節の結果から、申し込みを受け付けられ、名簿の内容も抜けない組み合わせだけを選び、順番に並べました。
          </p>
          {show('6段階に分ける', () => setPlan('steps'))}
          <p>
            「最初から」を押し、1段階ずつ進めてください。緑の帯はテーブルにあるカラム、青の帯は動いているバージョンです。段階3のバックフィルは、追加したカラムに既存の行の値を入れる作業です。このように、カラムの追加、バックフィル、読み込むカラムの切り替え、カラムの削除を別々に行う進め方を、expand
            and contractパターンと呼びます。
          </p>
          <h3>バックフィルを飛ばすと、エラーが出ないまま間違える</h3>
          <p>v4からすぐにv5へ進む場合と比べます。</p>
          {show('バックフィルを飛ばす', () => setPlan('skip'))}
          <p>
            申し込みも名簿も200を返すので、エラーの件数を監視していても気づけません。この名簿のとおりに準備すると、当日の双眼鏡が足りなくなります。次へ進む前に、
            <code>note</code> から数えた人数と <code>loan_item</code> から数えた人数を比較します。
          </p>
          <h3>どこまでロールバックできるか</h3>
          <p>
            v5で不具合が見つかったら、v4にロールバックできます。v5も <code>note</code>{' '}
            に書き込んでいるので、v4の名簿に抜けはありません。v6へ進んだ後に戻せるのは、1つ前のv5までです。v6が受け付けた予約の{' '}
            <code>note</code> は <code>NULL</code> なので、v4では読み取れません。
          </p>
          <p>
            <code>note</code>{' '}
            を削除した後は、v5にもロールバックできません。カラムをもう一度追加しても、値は <code>NULL</code>{' '}
            です。段階5と6の間は、貸し出し担当が8月21日の天体観測会で名簿を使い終わるまで日を空けます。
          </p>
          <h3>次へ進む条件を手順書に書く</h3>
          <p>作業する人が変わっても同じ判断ができるように、手順書には動いてよいバージョンと、次へ進む条件を書きます。</p>
          <Rows
            label="段階ごとのバージョンと、次へ進む条件"
            columns={['段階', '動いてよいバージョン', '次へ進む条件']}
            rows={[
              ['1　loan_item を追加する', 'v3', '申し込みを受け付け続けている。変換しない行の一覧を書き出した'],
              ['2　両方に書き込む', 'v3、v4', 'すべてのPumaとSidekiqがv4になった'],
              ['3　バックフィルする', 'v4', '2つのカラムから数えた人数が一致し、変換しない行の一覧を渡した'],
              ['4　loan_item を読み込む', 'v4、v5', 'すべてのPumaとSidekiqがv5になった'],
              ['5　note を使わない', 'v5、v6', 'すべてv6になり、集計など別の処理も note を参照せず、復元を確認したバックアップがある'],
              ['6　note を削除する', 'v6', '最後の段階。申し込みと名簿の表示を確認して終わる'],
            ]}
          />
          {show('1回で置き換える場合と比べる', () => setPlan('once'))}
          <p>
            1回のデプロイで置き換えると、同時に動くバージョンとテーブルが必ずどこかで合わなくなります。受付を止めてよい時間があるなら、止めて1回で変更する方法も選べます。ユーザーへの案内と、時間内に終わらないときのロールバックの手順を先に決めてください。
          </p>
          <Decision
            label="カラムを削除する時期"
            hint="倉庫の在庫テーブルでも、段階5までデプロイが終わりました。来週、月に1回だけ実行する棚卸しの集計があります。古いカラムをいつ削除しますか。"
            options={[
              [
                '来週の集計が終わるまで待つ',
                '古いカラムが残っていて困ることは、ほとんどありません。月1回の処理が新しいカラムで動くことを、実際に確認してから削除できます。',
                true,
              ],
              [
                '今日のうちにカラムを削除する',
                '集計が古いカラムを参照していれば、来週はじめて失敗します。そのときには値も消えていて、バックアップから取り出すことになります。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>関係のない予約の更新まで待たせた</h2>
          <p>
            v4がすべてのサーバーに行き渡りました。次は、v3が受け付けた予約の <code>loan_item</code>{' '}
            に値を入れるバックフィルです。
          </p>
          <CodeBlock title="1回で更新する" lang="rb" code={extractRegion(backfill, 'once')} />
          {show('1回でまとめて更新する', () => setWay('once'))}
          <p>
            森さんは双眼鏡を借りていません。名前の漢字を修正しただけなのに、バックフィルのコミットを待ちました。更新した行は8,000件ですが、ロックは2万件のテーブルのほぼ全体にかかっています。画面の「約20,100行」は、MySQLが返した概数です。
          </p>
          <p>
            <code>note</code>{' '}
            にはインデックスがないので、MySQLはテーブルの行を先頭から読み、条件に合うかを調べました。第41章で扱ったトランザクション分離レベルがデフォルトの{' '}
            <code>REPEATABLE READ</code>{' '}
            なら、条件に合わなかった行のロックもコミットするまで残ります。
          </p>
          <h3>1,000件ずつコミットする</h3>
          <CodeBlock title="lib/loan_item_backfill.rb（一部）" lang="rb" code={extractRegion(backfill, 'batches')} />
          {show('1,000件ずつ更新する', () => setWay('batches'))}
          <p>
            <code>in_batches</code>{' '}
            は対象の予約のIDを1,000件ずつ取得します。1回の更新はIDで行を指定するので、ロックも約1,000行で済み、すぐにコミットされます。間に{' '}
            <code>sleep</code> を入れるのは、その間に届いた申し込みをMySQLが処理できるようにするためです。
          </p>
          <p>
            3回目で中断してから、同じ処理をもう一度実行しました。条件に <code>loan_item: nil</code>{' '}
            があるので、更新済みの行は対象になりません。途中で中断してよいことが分かっていれば、レスポンスが遅くなったときに迷わず止められます。
          </p>
          <h3>更新するSQLの中で判定する</h3>
          <p>同じ1,000件ずつでも、予約を読み込んでからRubyで判定すると、別の問題が起こります。</p>
          <CodeBlock title="読み込んでから更新する" lang="rb" code={extractRegion(backfill, 'read')} />
          {show('読み込んでから更新する', () => setWay('read'))}
          <p>
            バックフィルが青木さんの予約を読み込んだ後、更新する前に、青木さんは貸し出しを取り消しました。バックフィルは先に読み込んだ内容で判定したので、取り消したはずの貸し出しが元に戻りました。
          </p>
          <p>
            <code>in_batches</code> の <code>update_all</code> は、<code>note</code> の条件も <code>UPDATE</code>{' '}
            に含めて発行します。同じ順番で試すと、MySQLは更新する時点の <code>note</code>{' '}
            を見て、青木さんの行を更新しませんでした。
          </p>
          <p>
            第17章のようにメモを暗号化していると、<code>UPDATE</code>{' '}
            の条件に「双眼鏡」と書いても、どの行にも一致しません。そのときは予約を1件ずつ <code>with_lock</code>{' '}
            でロックし、読み直したメモで判定してから更新します。ロックを取得した後に読み直すので、取り消しを上書きしません。
          </p>
          <Hint>
            バックフィルは <code>db:migrate</code>{' '}
            に含めず、デプロイとは別に実行します。マイグレーションに含めると、終わるまでデプロイが先へ進みません。終わったら、残りの件数と、変換しなかった行の内訳を記録します。
          </Hint>
          <Decision
            label="300万件の注文"
            hint="通販の注文300万件で、合計金額のカラムに値を入れます。アクセスの少ない夜間に1回で更新する案が出ました。どのように更新しますか。"
            options={[
              [
                '夜間に1回で更新する',
                'コミットするまで、更新中の注文は変更できません。朝までに終わらずに中断すると、そこまでの変更をMySQLがロールバックするので、止めるのにも時間がかかります。',
                false,
              ],
              [
                '1,000件ずつ、昼間も続ける',
                'sleep が0.1秒なら、3,000回分の sleep だけで5分です。レスポンスタイムを見ながら速度を調整でき、中断しても更新済みの分は残ります。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>すぐ終わるはずのテーブル変更が、受付を止めた</h2>
          <p>
            復元したDBでは、カラムの追加はすぐに終わりました。ところが本番環境で実行すると、募集ページも申し込みもレスポンスを返さなくなりました。主催者の集計がまだ続いていたからです。
          </p>
          {show('集計が続いている間にテーブルを変更する', () => setLock('wait'))}
          <p>
            トランザクションの中でテーブルを一度でも使うと、終わるまで、ほかのコネクションはそのテーブルの定義を変更できません。この仕組みをメタデータロックと呼びます。行ロックとは別のもので、通常の{' '}
            <code>SELECT</code> でも取得されます。図の <code>Waiting for table metadata lock</code>{' '}
            は、このロックが解放されるのを待っている状態です。
          </p>
          <p>
            <code>ALTER TABLE</code> は集計が終わるのを待ちました。後から届いた <code>SELECT</code>{' '}
            も、先に待っている <code>ALTER TABLE</code>{' '}
            の後ろに並びます。集計と募集ページだけなら同時に進めますが、間に <code>ALTER TABLE</code>{' '}
            が入ったので、募集ページも申し込みも待つことになりました。
          </p>
          <h3>ロック待ちのタイムアウトを短くする</h3>
          <p>
            最初の節のターミナルで見たとおり、<code>lock_wait_timeout</code>{' '}
            のデフォルトは1年です。第42章の <code>innodb_lock_wait_timeout</code>{' '}
            は行ロックを待つ時間の上限なので、メタデータロックの待ちには使われません。そこで、マイグレーションの中で{' '}
            <code>lock_wait_timeout</code> を5秒に変更します。<code>SET SESSION</code>{' '}
            で変更した値が使われるのは、マイグレーションを実行するコネクションだけです。
          </p>
          <p>
            <code>execute</code> でSQLを直接書くと、Railsは取り消す方法を決められません。そこで <code>change</code>{' '}
            の代わりに、適用するときの処理を <code>up</code>、取り消すときの処理を <code>down</code> に書きます。実行するSQLは第46章と同じようにヒアドキュメントで書きました。
          </p>
          <CodeBlock title="db/migrate/…_add_loan_item_to_reservations.rb" lang="rb" code={extractRegion(migrations, 'add')} />
          {show('5秒でタイムアウトさせる', () => setLock('limit'))}
          <p>
            5秒で <code>ALTER TABLE</code>{' '}
            がタイムアウトしたので、待っていたリクエストは処理されました。例外が発生したデプロイは <code>db:migrate</code>{' '}
            で止まり、v3が受付を続けます。集計が終わるのを待つか、止めてよいかを主催者に確認してから、もう一度実行します。
          </p>
          <h3>止まったマイグレーションを中止する</h3>
          <p>
            上限を付け忘れたマイグレーションで受付が止まったときは、ターミナルで Ctrl+C を押しても直りません。同じ変更を別のプロセスのRailsで実行し、待っている途中で Ctrl+C と同じシグナルを送りました。Railsのプロセスは終わりましたが、MySQLの中では{' '}
            <code>ALTER TABLE</code>{' '}
            が待ち続け、募集ページも待ったままです。その後で集計が終わると、<code>ALTER TABLE</code>{' '}
            が実行されてカラムが追加されました。Railsには完了したマイグレーションとして記録されないので、次の <code>db:migrate</code>{' '}
            は同じカラムを追加しようとしてエラーになります。
          </p>
          <p>
            止めるときは、MySQLに接続して <code>ALTER TABLE</code> のコネクションを切断します。待っているコネクションは <code>SHOW FULL PROCESSLIST</code>{' '}
            で調べます。
          </p>
          <Rows
            label="SHOW FULL PROCESSLIST の結果（一部）"
            columns={['Id', 'Command', 'State', 'Info']}
            rows={stuck.interrupt.before.map((c) => [c.id, c.command, c.state || '（空）', c.info ? <code>{c.info.replaceAll('`', '')}</code> : 'NULL'])}
          />
          <p>
            <code>KILL 58</code> を実行すると、待っていた募集ページはすぐに表示されました。カラムは追加されていません。RDSとAuroraでは、<code>KILL</code>{' '}
            の代わりに <code>CALL mysql.rds_kill(58);</code> を使います。
          </p>
          <p>
            <code>ALTER TABLE</code> を待たせていたのは41ですが、<code>Sleep</code>{' '}
            なので、この一覧では分かりません。58を切断する前に、次のSQLで調べておきます。
          </p>
          <CodeBlock title="ALTER TABLE を待たせているコネクションを調べる" lang="sql" code={blocker} />
          <p>
            <code>blocking_pid</code> は41でした。第42章の <code>sys.innodb_lock_waits</code>{' '}
            は行ロックの待ちだけを表示するので、この待ちは見つかりません。MySQLの <code>performance_schema</code>{' '}
            を無効にしていると、このSQLの結果も空になります。その場合は最初の節と同じ <code>innodb_trx</code>{' '}
            で、開始が最も早いトランザクションを探します。
          </p>
          <h3>変更中も書き込めるか</h3>
          <p>
            ロックを取得した後の処理は変更の種類によって違います。復元したDBで、使えるアルゴリズムのうち、読み書きへの影響が最も小さいものを調べました。
          </p>
          <Rows label="変更の種類と、使えたアルゴリズム" columns={['変更', '使えたアルゴリズム', '変更中の書き込み']} rows={ddlRows()} />
          <p>
            <code>INSTANT</code> はテーブルの定義だけを変更します。<code>INPLACE</code> と <code>LOCK=NONE</code>{' '}
            の組み合わせは、変更中も読み書きを受け付けます。<code>COPY</code>{' '}
            は別のテーブルに全行をコピーし、その間の書き込みを待たせます。テーブルの定義を変更するSQLをDDLと呼び、読み書きを受け付けながら変更することをオンラインDDLと呼びます。
          </p>
          <p>
            <code>NULL</code>{' '}
            を許可するかどうかの変更は読み書きを受け付けますが、テーブルの全行を作り直します。行数が多いほど時間がかかり、元のテーブルと同じくらいのディスクの空きも必要です。
            <code>NOT NULL</code> に変更するときは、<code>NULL</code> の行が1つでも残っていると「{message(left)}
            」というエラーになるので、先にバックフィルで値を入れます。
          </p>
          <p>
            アルゴリズムを指定しないと、MySQLが使えるものを選びます。<code>COPY</code>{' '}
            が選ばれても、実行前に警告は出ません。指定しておけば、使えないときはテーブルを変更せずにエラーになります。
          </p>
          <Shell lang="txt" title="INPLACEを指定して型を変更した結果" code={ddlError('type', 'ALGORITHM=INPLACE, LOCK=NONE').replaceAll('. ', '.\n')} />
          <p>
            <code>INSTANT</code> でも、定義を変更するときにはメタデータロックが必要です。アルゴリズムとタイムアウトは、両方とも指定します。
          </p>
          <h3>1つのマイグレーションには変更を1つだけ書く</h3>
          <CodeBlock title="2つの変更をまとめた例" lang="rb" code={extractRegion(migrations, 'two')} />
          <p>
            インデックスのカラム名を間違えているので、2つ目が失敗します。MySQLの <code>ALTER TABLE</code>{' '}
            はトランザクションでロールバックできません。1つ目のカラムは{half.column ? '残りました' : '残りませんでした'}
            。Railsは完了したマイグレーションだけを記録します。そのため、カラム名を修正してもう一度実行しても、今度は1つ目で「
            {message(half.again)}」というエラーになります。
          </p>
          <h3>注意が必要な変更を自動で見つける</h3>
          <p>
            この章で調べた注意点を、マイグレーションを書くたびに全員が思い出せるとは限りません。gemの{' '}
            <code>strong_migrations</code> を追加しておくと、カラムの削除や名前の変更、<code>COPY</code>{' '}
            を指定した変更などは実行する前にエラーになり、安全な手順が表示されます。この章のように <code>execute</code>{' '}
            で書いたSQLは、内容を調べられないのですべてエラーになります。内容を確認した変更は <code>safety_assured</code>{' '}
            のブロックに入れると実行できます。
          </p>
          <p>
            このgemはテーブルの行数や、実行中の長いトランザクションまでは調べません。エラーが出なくても、復元したDBで試す手順は省かないでください。
          </p>
          <h3>中止する条件を先に決める</h3>
          <p>作業を始めてから迷わないように、確認する値と中止する条件を手順書に書きます。次の数字は一例です。</p>
          <Rows
            label="中止する条件の例"
            columns={['確認する値', '中止する条件', '中止した後の対応']}
            rows={[
              ['ALTER TABLE のロック待ち', '5秒を超えた', '長いトランザクションを調べる'],
              ['申し込みのレスポンスタイム', '1秒を超えるリクエストが1分続いた', 'バックフィルを止め、sleep を長くする'],
              ['2つのカラムから数えた人数', '1件でも違う', 'v5へ進まず、違う行を調べる'],
            ]}
          />
          <Decision
            label="診察の予約テーブルにインデックスを追加する"
            hint="病院の予約テーブルにインデックスを追加します。診察の時間中も予約が入ります。マイグレーションに add_index とだけ書けばよいでしょうか。"
            options={[
              [
                'add_index だけを書く',
                'MySQLが選んだアルゴリズムで実行されます。インデックスの追加なら書き込みを止めずに済むことが多いものの、使えない条件があっても事前に分かりません。長いトランザクションがあれば、上限の1年まで待とうとします。',
                false,
              ],
              [
                'アルゴリズムとタイムアウトを指定し、復元したDBで先に試す',
                '書き込みを止めるアルゴリズムしか使えなければ、エラーで分かります。かかる時間も分かるので、実行する時間帯を選べます。',
                true,
              ],
            ]}
          />
        </>
      </Reading>
    </>
  )
}
