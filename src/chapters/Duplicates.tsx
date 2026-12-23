import { useRef, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import type { ChapterProps } from '../desk'
import { Hint, Reading } from '../components/Lesson'
import { CodeBlock, extractRegion } from '../components/code'
import { Decision, Rows } from '../components/Workshop'
import {
  duplicateData,
  pickRace,
  uniqueIndex,
  type KeyColumn,
  type Matcher,
} from '../labs/duplicates'
import {
  IndexLab,
  RaceLab,
  ReceiptLab,
  RepairLab,
  UniqueLab,
  type LookupView,
  type RaceView,
} from './DuplicatesLab'
import booking from '../../examples/duplicates/booking.rb?raw'
import validation from '../../examples/duplicates/validation.rb?raw'
import migrations from '../../examples/duplicates/migrations.rb?raw'
import spec from '../../examples/duplicates/record_spec.rb?raw'

const lines = (sql: string) => sql.replace(/ (?=FROM|WHERE|AND|LIMIT)/g, '\n')
const checkSql = pickRace('validation', false).log.find((e) => e.sql.startsWith('SELECT'))!.sql

export function Duplicates({ tab }: ChapterProps) {
  const lab = useRef<HTMLDivElement>(null)
  const [by, setBy] = useState<Matcher>('form')
  const [lookup, setLookup] = useState<LookupView>({ index: 'none', query: 'both' })
  const [race, setRace] = useState<RaceView>({ guard: 'validation', together: false })
  const [columns, setColumns] = useState<KeyColumn[]>(['event_id', 'account_id'])
  function show(label: string, action?: () => void) {
    return (
      <button
        onClick={() => {
          action?.()
          lab.current?.focus({ preventScroll: true })
          lab.current?.scrollIntoView({ block: 'start' })
        }}
      >
        {label}
        <ChevronRight size={16} />
      </button>
    )
  }
  return (
    <>
      <div className="server-panel" ref={lab} tabIndex={-1}>
        {tab === 0 ? (
          <ReceiptLab by={by} select={setBy} />
        ) : tab === 1 ? (
          <IndexLab view={lookup} select={setLookup} />
        ) : tab === 2 ? (
          <RaceLab view={race} select={setRace} />
        ) : tab === 3 ? (
          <UniqueLab columns={columns} select={setColumns} />
        ) : (
          <RepairLab />
        )}
      </div>
      <Reading id="32" tab={tab}>
        <>
          <h2>同じ人の申し込みを、何で判定するか</h2>
          <p>
            名簿に青木 葵さんの予約が2件ありました。ログを確認すると、同じ会員から申し込みのリクエストが2回続けて届いています。通信が遅く、送信ボタンをもう一度押したようです。
          </p>
          <p>
            予約番号（<code>reservations.id</code>
            ）では重複を見つけられません。レコードを保存するたびに新しいIDが振られるからです。判定に使えそうな値は、ほかにもあります。
          </p>
          <Rows
            label="判定に使えそうな値"
            columns={['値', 'いつ決まるか', '同じ値になる場合']}
            rows={[
              ['二重送信防止トークン', 'フォームを開いたとき', '開いたフォームを続けて送信した場合'],
              ['会員ID', '会員登録したとき', '同じ会員が送ったすべてのリクエスト'],
              ['予約番号', '予約を保存したとき', 'ない'],
            ]}
          />
          <p>
            二重送信防止トークンは、フォームを開くたびに発行するランダムな値です。フォームの隠しフィールドに入れておき、リクエストと一緒に送ります。
          </p>
          <h3>主催者のルールに合わせる</h3>
          <p>
            主催者に確認したルールは「1人の会員が1つのイベントに持てる予約は1件まで。写真教室など、別のイベントには申し込める」でした。2回目の申し込みはエラーにせず、すでにある予約の画面を表示します。
          </p>
          {show('トークンで判定する', () => setBy('form'))}
          <p>
            続けて送信した2件目は防げましたが、別のタブでフォームを開き直した3件目は登録されてしまいます。トークンが変わったからです。会員IDだけで判定すると、今度は写真教室への申し込みまで重複と見なされます。
          </p>
          {show('会員IDとイベントIDで判定する', () => setBy('both'))}
          <p>
            会員IDとイベントIDの組み合わせで判定すると、5件ともルールどおりになりました。名前は同姓同名の人がいて、後から変更もできるので、会員の識別には使えません。
          </p>
          <Hint>
            送信後にボタンを無効にすれば、連打による重複は減ります。ただし、別のタブからの送信や通信の再送は防げません。画面側の対策に加えて、サーバー側でもチェックします。
          </Hint>
          <Decision
            label="同じ商品をもう一度注文できる通販"
            hint="通販では、同じ会員が同じ商品を翌日にもう一度買うことがあります。送信ボタンの連打による重複だけを防ぐには、何で判定しますか。"
            options={[
              [
                '会員IDと商品IDの組み合わせ',
                '翌日の注文まで重複と見なされます。イベントの予約とはルールが違うので、同じ判定方法は使えません。',
              ],
              [
                'フォームを開くたびに発行する二重送信防止トークン',
                '同じフォームから届いた2回目だけを防げます。翌日の注文は別のフォームから送られるので、登録できます。',
              ],
            ]}
          />
        </>
        <>
          <h2>会員IDとイベントIDで高速に検索する</h2>
          <p>
            申し込みのたびに、同じ会員が同じイベントを予約済みかどうかを検索します。予約が1万件に増えたとき、データベースは何行を読むのでしょうか。100件のイベントに100人ずつ予約が入ったテーブルで調べました。
          </p>
          {show('インデックスのないテーブルを検索する', () => setLookup({ index: 'none', query: 'both' }))}
          <p>
            必要なのは1行だけなのに、1万行をすべて読んでいます。目的の行がどこにあるか分からないからです。そこでインデックスを作成します。
          </p>
          <p>
            インデックスは、指定したカラムの値を並べ替えて保存し、元の行をすぐに探せるようにしたデータです。本の巻末にある索引で、五十音順に並んだ言葉からページ番号を調べるのと似ています。次の表は、イベントIDと会員IDの2つのカラムに張ったインデックスの一部です。
          </p>
          <Rows
            label="(event_id, account_id) のインデックスに並ぶ値（一部）"
            columns={['event_id', 'account_id', '元の行']}
            rows={[
              ['7', '41', 'イベント7、会員41の予約'],
              ['7', '42', 'イベント7、会員42の予約'],
              ['7', '43', 'イベント7、会員43の予約'],
              ['8', '1', 'イベント8、会員1の予約'],
            ]}
          />
          {show('2つのカラムのインデックスで検索する', () => setLookup({ index: 'both', query: 'both' }))}
          <p>
            このインデックスはまずイベントIDの順に並び、同じイベントの中では会員IDの順に並んでいます。インデックスを使うと、読んだのは目的の1行だけになりました。
          </p>
          <h3>カラムの順番で、使える検索が変わる</h3>
          <p>
            同じインデックスは、イベントだけを指定した検索にも使えます。イベント7の行がまとまって並んでいるからです。「検索条件」を「イベントだけ」に変えると、100行を読んで100行が見つかります。
          </p>
          {show('会員だけを指定して検索する', () => setLookup({ index: 'both', query: 'account' }))}
          <p>
            会員だけを指定すると、また1万行を読みます。会員42の予約はイベントごとに離れた場所にあり、まとめて読めないからです。複数のカラムに張ったインデックス（複合インデックス）は、先頭のカラムから順に条件がそろっているときに検索範囲を絞り込めます。
          </p>
          <h3>同じ組み合わせの重複を許さない</h3>
          <p>
            インデックスには、同じ値の組み合わせを2つ以上登録させない設定があります。これがユニークインデックスです。テーブルにかかる制約として見るときは、ユニーク制約と呼びます。
          </p>
          <CodeBlock
            title="イベントIDと会員IDにユニークインデックスを張るSQL"
            lang="sql"
            code={uniqueIndex(['event_id', 'account_id'])}
          />
          <p>
            行を追加するとき、データベースはインデックスに同じ組み合わせがないかを確認し、あればエラーを返します。Railsの画面から登録しても、コンソールやSQLで直接追加しても、同じようにチェックされます。
          </p>
          <Hint>
            インデックスは、行を追加したり更新したりするたびに書き換えられます。使わないインデックスを増やすと、書き込みが遅くなります。検索に合わせたインデックスの設計は第62章で扱います。
          </Hint>
        </>
        <>
          <h2>バリデーションを書いても、予約が2件登録された</h2>
          <p>
            Railsには、同じ値のレコードがないかを保存前に確認する <code>uniqueness</code>{' '}
            バリデーションがあります。最初は次のように書きました。
          </p>
          <CodeBlock
            title="app/models/reservation.rb"
            lang="rb"
            code={extractRegion(validation, 'validation')}
          />
          <p>
            この <code>scope</code>{' '}
            は重複を調べる範囲を指定するオプションで、第27章で定義したスコープとは別のものです。ここでは同じイベントの中だけを対象にし、さらに{' '}
            <code>conditions</code>{' '}
            で予約中のレコードに絞っています。保存しようとすると、まず次のSQLで検索します。<code>SELECT 1 … LIMIT 1</code>{' '}
            は、条件に合う行があるかどうかだけを調べる書き方です。
          </p>
          <CodeBlock title="バリデーションが発行したSQL" lang="sql" code={lines(checkSql)} />
          {show('1つ目の処理が終わってから、2つ目が届く', () =>
            setRace({ guard: 'validation', together: false }),
          )}
          <p>
            Aの予約がコミットされた後なら、Bのバリデーションで1件見つかり、422を返します。連打の2回目が少し遅れて届いた場合は、これで防げます。
          </p>
          <h3>どちらの検索でも「予約なし」になった</h3>
          <p>同じ実装のまま、2つのリクエストをほぼ同時に送りました。</p>
          {show('ほぼ同時に届いた場合を見る', () => setRace({ guard: 'validation', together: true }))}
          <p>
            「最初から」を押して1行ずつ進めてください。Aが予約を追加する前に、Bも同じ検索を終えています。どちらもバリデーションを通過し、2件とも保存されました。バリデーションが見ているのは検索した時点のテーブルです。検索してから保存するまでの間に、別のリクエストが割り込むことは防げません。
          </p>
          <h3>保存するときにデータベースでもチェックする</h3>
          <p>
            予約中のイベントIDと会員IDの組み合わせに、ユニークインデックスを張りました。どのカラムに張ったかは次の節で説明します。申し込みの処理は次のように書き換えます。
          </p>
          <CodeBlock title="app/models/event.rb" lang="rb" code={extractRegion(booking, 'book')} />
          <CodeBlock
            title="app/controllers/bookings_controller.rb"
            lang="rb"
            code={extractRegion(booking, 'create')}
          />
          <p>
            <code>book!</code> は、まず同じ会員の予約中のレコードを検索します。見つかればそのレコードを返し、見つからなければ <code>||</code>{' '}
            の右側の <code>create!</code> で保存します。この実装でも、2つのリクエストをほぼ同時に送りました。
          </p>
          {show('ユニークインデックスがある状態で、ほぼ同時に申し込む', () =>
            setRace({ guard: 'index', together: true }),
          )}
          <p>
            Bの <code>INSERT</code>{' '}
            は、Aの処理が終わるまで待ちました。Aがコミットすると、同じ組み合わせがすでにあるため、Bの <code>INSERT</code>{' '}
            は重複エラーになります。もしAがロールバックしていれば、Bの予約が保存されます。
          </p>
          <p>
            MySQLが重複エラーを返すと、Railsでは <code>ActiveRecord::RecordNotUnique</code>{' '}
            という例外が発生します。ここですでにある予約を検索し直し、AとBの両方を{' '}
            <code>/reservations/1</code>{' '}
            にリダイレクトしました。同じ人が2回送信しても、どちらの画面にも予約番号1が表示されます。
          </p>
          <Hint>
            最後の <code>|| raise</code>{' '}
            は、予約が見つからなければ例外をそのまま再送出する書き方です。別のカラムの重複など、想定していない原因で失敗したときに、元の例外を呼び出し元に伝えるために付けています。
          </Hint>
          <h3>先にINSERTし、重複していたら検索する</h3>
          <p>
            Railsの <code>create_or_find_by!</code>{' '}
            は、まず <code>INSERT</code>{' '}
            を試し、重複エラーになったら既存のレコードを検索します。ユニーク制約があることを前提にしたメソッドです。2回目以降の申し込みでも毎回 <code>INSERT</code>{' '}
            を試すので、失敗した分だけIDに欠番が出ることがあります。実際に試すと、2回目の呼び出しがすでにある予約を返した後、次の人の予約番号が1つ飛びました。
          </p>
          <Hint>
            別のトランザクションの中で <code>book!</code>{' '}
            を呼ぶときは注意が必要です。第34章で扱うMySQLのデフォルトの設定では、同じトランザクションの通常の検索は、最初に読んだ時点のデータを返します。実際に試しても、重複エラーの後に検索し直すと予約は見つからず、
            <code>lock</code> を付けて最新のデータを読むと見つかりました。
          </Hint>
          <Decision
            label="uniqueness バリデーションがあれば十分か"
            hint="クーポンの利用を1人1回に制限します。同僚は「uniqueness を書いたので大丈夫です」と言っています。何を確認しますか。"
            options={[
              [
                '同じ会員で2回続けて使い、2回目がエラーになるか',
                '1回目が終わった後の動作は確認できます。同時に届いたときに2回使えてしまう問題は見つかりません。',
              ],
              [
                '同じ条件のユニーク制約がデータベースにあるか',
                '制約があれば、同時に届いても2件目は保存されません。例外が発生した後の画面も合わせて確認します。',
              ],
            ]}
          />
        </>
        <>
          <h2>キャンセルした人がもう一度申し込めない</h2>
          <p>
            第15章では、キャンセルした予約のレコードを残したまま、新しい予約番号で申し込み直せるようにしました。イベントIDと会員IDにそのままユニークインデックスを張ると、この仕様を満たせません。
          </p>
          {show('イベントIDと会員IDをユニークにする', () => setColumns(['event_id', 'account_id']))}
          <p>
            「9回の操作を試す」を押してください。重複した申し込みは防げますが、キャンセル後の申し込み直しもエラーになります。キャンセル済みのレコードにも、同じイベントIDと会員IDが入っているからです。
          </p>
          <h3>statusも加えればよいか</h3>
          <p>
            キャンセル済みと予約中を区別するために、<code>status</code> も加えてみます。
          </p>
          {show('statusもユニークの対象に加える', () => setColumns(['event_id', 'account_id', 'status']))}
          <p>
            1回目の申し込み直しは成功しました。ところが、その予約をもう一度キャンセルしようとするとエラーになります。イベント7、会員2、<code>cancelled</code>{' '}
            の組み合わせがすでに1件あるからです。キャンセルは何度でもできるようにし、予約中だけを1件に制限する必要があります。
          </p>
          <h3>予約中のときだけ値が入るカラムを使う</h3>
          <p>
            MySQLのユニークインデックスでは、<code>NULL</code>{' '}
            を含む行はいくつあっても重複になりません。<code>NULL</code>{' '}
            どうしは等しいと見なされないからです。この性質を利用して、予約中のときだけ会員IDが入るカラムを追加します。
          </p>
          <CodeBlock
            title="confirmed_account_id を追加するマイグレーション"
            lang="rb"
            code={extractRegion(migrations, 'column')}
          />
          <p>
            <code>CASE WHEN … THEN … END</code> は、条件を満たすときに <code>THEN</code>{' '}
            の後の値を返し、満たさなければ <code>NULL</code>{' '}
            を返すSQLの式です。このように、ほかのカラムから値を計算するカラムを生成カラム（generated column）と呼びます。
            <code>:virtual</code> は生成カラムを追加するときに指定する型です。<code>stored: true</code>{' '}
            を付けなければ、値は行に保存されず、読み取るときに計算されます。
          </p>
          <Rows
            label="statusと生成カラムの値"
            columns={['account_id', 'status', 'confirmed_account_id']}
            rows={[
              ['2', 'confirmed', '2'],
              ['2', 'cancelled', 'NULL'],
              ['6', 'confirmed', '6'],
            ]}
          />
          {show('イベントIDと生成カラムをユニークにする', () =>
            setColumns(['event_id', 'confirmed_account_id']),
          )}
          <p>
            9回とも想定どおりになりました。生成カラムの値は <code>status</code>{' '}
            から自動で計算されるので、キャンセルの処理を変更する必要はありません。前の節で張ったユニークインデックスも、この2つのカラムが対象です。
          </p>
          <Hint>
            PostgreSQLとSQLiteには、条件に合う行だけを対象にする部分インデックスがあります。Railsでは{' '}
            <code>add_index</code> に <code>where: "status = 'confirmed'"</code>{' '}
            を渡します。MySQLにはこの機能がないので、生成カラムを使いました。
          </Hint>
          <p>
            <code>name</code>{' '}
            も加えて試してみましょう。名前を「青木」に変えて送った申し込みが登録されてしまいます。カラムを増やすほど、重複と判定される範囲は狭くなります。対象のカラムは「何が同じなら2件目をエラーにするのか」から決めます。
          </p>
          <Decision
            label="会議室の利用申請"
            hint="1人の社員が同じ日に出せる会議室の申請は1件までです。却下された申請は残し、再申請できるようにします。何をユニークにしますか。"
            options={[
              [
                '社員ID、日付、ステータス',
                '同じ日に2回却下されると、2回目の却下を保存できません。予約のキャンセルと同じ問題が起きます。',
              ],
              [
                '日付と、有効な申請のときだけ社員IDが入るカラム',
                '却下した申請は NULL になるので、何件でも残せます。申請中と承認済みのどちらも有効とするかは、先に決めておきます。',
              ],
            ]}
          />
        </>
        <>
          <h2>重複があるテーブルにはユニークインデックスを張れない</h2>
          <p>
            最初に連絡を受けた青木さんの予約は、まだ2件とも残っています。この状態でユニークインデックスを追加すると、どうなるでしょうか。
          </p>
          {show('重複があるテーブルに、ユニークインデックスを追加する')}
          <p>
            データベースは既存の行も条件を満たすか確認します。同じ組み合わせが2件あるので、インデックスを作成できませんでした。先に重複を探し、予約中のレコードが1件になるように修正します。
          </p>
          <h3>重複を検索して、残す予約を決める</h3>
          <p>
            「重複を検索」で使う <code>HAVING</code>{' '}
            は、集計した結果を絞り込む条件です。<code>WHERE</code>{' '}
            で予約中のレコードに絞り、イベントと会員でグループ化してから、2件以上あるグループだけを残します。
          </p>
          <p>
            イベント7と会員2の組み合わせが見つかりました。「重複した予約を表示」を実行すると、予約番号は1と2です。どちらを残すかは、番号の順だけでは決められません。片方だけ名前を修正していたり、片方の番号を本人に案内していたりするからです。変更履歴と送信済みのメールを確認し、主催者と相談して1を残すことにしました。
          </p>
          <p>
            2は削除せず、「2をキャンセル」で <code>cancelled</code>{' '}
            に変えます。続けてユニークインデックスを追加し、「もう一度申し込む」がエラーになることも確認してください。
          </p>
          <h3>マイグレーションを2つに分ける</h3>
          <CodeBlock
            title="ユニークインデックスを追加するマイグレーション"
            lang="rb"
            code={extractRegion(migrations, 'index')}
          />
          <p>
            生成カラムを追加するマイグレーションとは、ファイルを分けました。MySQLでは、マイグレーションが途中で失敗しても、実行済みのテーブル変更はロールバックされません。次の表は、重複を残したまま、2つの変更を1つのマイグレーションにまとめて実行した記録です。
          </p>
          <Rows
            label="2つの変更をまとめて失敗した記録"
            columns={['実行', 'MySQLのエラー']}
            rows={[
              ['1回目', duplicateData.repair.combined.message.replace('Mysql2::Error: ', '')],
              ['2回目', duplicateData.repair.again.message.replace('Mysql2::Error: ', '')],
            ]}
          />
          <p>
            1回目は、生成カラムを追加した後、ユニークインデックスの追加で失敗しました。再実行すると、今度は生成カラムがすでに存在するというエラーで止まります。分けておけば、失敗したインデックスの追加だけをやり直せます。
          </p>
          <h3>本番環境で適用する順番</h3>
          <p>
            本番環境では申し込みを受け付けたまま制約を追加するので、次の順番で作業します。
          </p>
          <Rows
            label="ユニーク制約を追加する順番"
            columns={['順番', '作業', '理由']}
            rows={[
              ['1', '生成カラムを追加する', 'インデックスに使うカラムを先に用意する'],
              ['2', '重複エラーのときに既存の予約を表示するコードをデプロイする', '制約を追加した直後に500を返さないようにする'],
              ['3', '重複しているデータを修正する', 'インデックスを張れる状態にする'],
              ['4', 'ユニークインデックスを追加する', 'ここから2件目が登録されなくなる'],
            ]}
          />
          <p>
            3と4の間に新しい重複が発生すると、4は失敗します。その場合は3に戻り、増えた分を修正します。4が失敗しても、保存済みの予約には影響しません。
          </p>
          <h3>同時リクエストのRSpecを書く</h3>
          <CodeBlock
            title="examples/duplicates/record_spec.rb（一部）"
            lang="rb"
            code={extractRegion(spec, 'race')}
          />
          <p>
            <code>compete</code>{' '}
            は、2つのリクエストがどちらも検索を終えるまで待ち、それから <code>INSERT</code>{' '}
            に進ませるテスト用のメソッドです。実行順を制御せずに2つ送るだけでは、たまたま一方が先に終わり、問題があってもテストが通ることがあります。このテストでは、リダイレクト先が同じことと、予約中が1件であることの両方を確認しています。
          </p>
          <p>
            これで、同じ人の二重予約を防げるようになりました。別々の2人が最後の1席に申し込む場合は、会員IDが違うので、このユニーク制約では防げません。第34章では、イベントの行をロックして1人ずつ処理する方法を試します。
          </p>
        </>
      </Reading>
    </>
  )
}
