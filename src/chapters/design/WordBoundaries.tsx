import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import { Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion } from '../../components/code'
import { Panel, usePanel } from '../../components/Lab'
import { Decision, Rows } from '../../components/Workshop'
import {
  noteTotals,
  touched,
  type Accident,
  type Mishap,
  type Plan,
  type Scope,
  type Share,
  type Speaker,
  type Style,
} from '../../labs/design/wordBoundaries'
import { ScopeLab, ShareLab, StyleLab, TransferLab, WordLab } from './WordBoundariesLab'
import setup from '../../../examples/reservation_split/setup.rb?raw'
import words from '../../../examples/reservation_split/words.rb?raw'
import one from '../../../examples/reservation_split/scopes/one.rb?raw'
import seats from '../../../examples/reservation_split/scopes/seats.rb?raw'
import each from '../../../examples/reservation_split/scopes/each.rb?raw'
import limited from '../../../examples/reservation_split/scopes/limited.rb?raw'
import receivers from '../../../examples/reservation_split/notify/receivers.rb?raw'
import direct from '../../../examples/reservation_split/notify/direct.rb?raw'
import after from '../../../examples/reservation_split/notify/after.rb?raw'
import saved from '../../../examples/reservation_split/notify/saved.rb?raw'
import added from '../../../examples/reservation_split/notify/added.rb?raw'
import notify from '../../../examples/reservation_split/notify.rb?raw'
import early from '../../../examples/reservation_split/transfers/early.rb?raw'
import late from '../../../examples/reservation_split/transfers/late.rb?raw'
import transfer from '../../../examples/reservation_split/transfers/saved.rb?raw'
import handler from '../../../examples/reservation_split/notes/layered/app/commands/edit_announcement_handler.rb?raw'
import plainModel from '../../../examples/reservation_split/notes/plain/app/models/announcement.rb?raw'

/** 打ち合わせで決めた言葉 */
const glossary = `席の予約（受付）
  定員に数える申し込み。仮予約を含み、キャンセルは含まない。
  コード　Reservation.holding_seat

入金（会計）
  受け取って、まだ返していない教材費。
  コード　Payment の paid と refund_pending

参加予定（当日の運営）
  当日に来る予定の人。確定した予約だけを数える。
  コード　Reservation.confirmed`

const plain = noteTotals('plain')
const layered = noteTotals('layered')

export function WordBoundaries({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [who, setWho] = useState<Speaker>('seats')
  const [scope, setScope] = useState<Scope>('one')
  const [[share, trouble], setShare] = useState<[Share, Mishap]>(['direct', 'none'])
  const [[plan, accident], setPlan] = useState<[Plan, Accident]>(['early', 'none'])
  const [style, setStyle] = useState<Style>('plain')
  return (
    <>
      <Panel ref={panel}>
        {tab === 0 ? (
          <WordLab who={who} select={setWho} />
        ) : tab === 1 ? (
          <ScopeLab way={scope} select={setScope} />
        ) : tab === 2 ? (
          <ShareLab way={share} trouble={trouble} select={(a, b) => setShare([a, b])} />
        ) : tab === 3 ? (
          <TransferLab plan={plan} accident={accident} select={(a, b) => setPlan([a, b])} />
        ) : (
          <StyleLab style={style} select={setStyle} />
        )}
      </Panel>
      <Reading id="94" tab={tab}>
        <>
          <h2>予約の数を聞くと、3人が違う数を答えた</h2>
          <p>
            7月22日の14時、31日に開く「親子の星空教室」の打ち合わせがありました。定員は10人で、教材費は1人500円です。開発チームが「予約は何件ありますか」と質問すると、3人は次のように答えました。
          </p>
          <ul>
            <li>受付担当「9件です。残りは1席です」</li>
            <li>会計担当「6件です。3,000円を受け取っています」</li>
            <li>解説員「7人です。名札を7枚用意しました」</li>
          </ul>
          <p>
            3人とも、管理画面にある同じ申し込みの一覧を見て答えました。画面の不具合かどうかを調べるために、それぞれが何を数えたのかを聞き、同じデータを3通りの条件で数えました。
          </p>
          <CodeBlock title="3人の数え方" lang="rb" code={extractRegion(words, 'queries')} />
          <p>
            <code>holding_seat</code>{' '}
            は第58章で作った「確定した予約と期限内の仮予約」を選ぶスコープです。2つ目は決済の行を数えています。<code>where</code> に{' '}
            <code>event.reservations</code> を渡すと、予約を読み込まずに、第46章で使ったサブクエリのSQLになります。
          </p>
          <p>実習の表は、最初に受付担当の数え方で表示しています。仮予約の2件も、期限までは席を使うので数えます。</p>
          {show('会計担当の数え方を見る', () => setWho('money'))}
          <p>
            会計担当の6件には、キャンセルした1件が入っています。席はもう空いていますが、受け取った500円をまだ返していないからです。反対に、当日に現金で支払う2人は入っていません。
          </p>
          {show('解説員の数え方を見る', () => setWho('people'))}
          <p>
            解説員は、参加が決まった7人だけを数えていました。仮予約の2件は支払いの途中なので、来るかどうかがまだ決まっていません。3人の答えはどれも合っていて、数えるものが違っていました。
          </p>
          <h3>言葉が指すものを書き出す</h3>
          <p>3人が「予約」と呼んだものを、コードの名前と一緒に並べます。</p>
          <Rows
            label="「予約」が指すもの"
            columns={['話した人', '「予約」が指すもの', '数えないもの', 'コード']}
            rows={[
              ['受付担当', '席を使っている申し込み', 'キャンセル', 'Reservation.holding_seat'],
              ['会計担当', '受け取って、まだ返していない教材費', '支払いを確認中、当日払い、返金済み', 'Payment の paid と refund_pending'],
              ['解説員', '当日に来る予定の人', '仮予約、キャンセル', 'Reservation.confirmed'],
            ]}
          />
          <p>
            1つのものに、いくつも名前が付いている所もあります。会話では「申し込み」とも「予約」とも呼び、コードには <code>Reservation</code> のほかに{' '}
            <code>BookingIntake</code> や <code>booking_changes</code> があります。新しく入ったエンジニアが変更履歴を <code>reservation</code>{' '}
            で検索しても、<code>booking_changes</code> というテーブルには気づきません。
          </p>
          <h3>決めた言葉を会話とコードの両方で使う</h3>
          <p>打ち合わせで、3つの言葉を使い分けることに決めました。リポジトリの docs に、意味とコードの名前を書いておきます。</p>
          <CodeBlock title="docs/glossary.md" lang="txt" code={glossary} />
          <p>
            会話、画面、テスト、コードのどれでも、この言葉を使います。管理画面の件数も「予約 9件」から「席の予約 9件（仮予約2件を含む）」に変えます。数が合わないと言われたときは、SQLを調べる前に、どの言葉の数なのかを確認できます。
          </p>
          <p>
            このように、開発する人と業務を担当する人が一緒に決め、同じ意味で使う言葉を、ユビキタス言語と呼びます。ユビキタスは「どこでも」という意味です。
          </p>
          <p>
            今あるコードの名前はすぐには変えません。<code>booking_changes</code>{' '}
            のようなテーブルの名前を変えるには、第70章のように何回かに分けてデプロイすることになります。一覧に今の名前も書いておき、新しく作るクラスやメソッドから、決めた言葉に合わせます。
          </p>
          <h3>「予約」を1つの意味にそろえない理由</h3>
          <p>
            3人に同じ数え方をしてもらうこともできます。しかし、受付が確認したいのは空席、会計はお金、解説員は当日の人数です。1つの意味にそろえると、残りの2人は毎回計算し直すことになります。
          </p>
          <p>
            そこで、受付、会計、当日の運営のそれぞれで、言葉の意味を決めます。1つの言葉を同じ意味で使える範囲を、境界づけられたコンテキスト、または短くコンテキストと呼びます。
          </p>
          <p>
            業務の言葉とルールをもとにソフトウェアを設計する考え方を、ドメイン駆動設計（DDD）と呼びます。ユビキタス言語とコンテキストのほか、後の節で説明する集約とドメインイベントも、この考え方の用語です。ドメインはソフトウェアで扱う業務の範囲のことで、URLやメールアドレスのドメインとは意味が違います。
          </p>
          <p>
            次の節では、3つのコンテキストの値を1つの <code>Reservation</code> に保存したために起きた問題を調べます。
          </p>
          <Decision
            label="図書館の利用者数"
            options={[
              [
                '2つの数を比べて、合っているほうを表示する',
                'どちらの数も間違っていません。片方だけを表示すると、もう1人の担当者は自分で数え直すことになります。',
                false,
              ],
              [
                '「登録者数」と「先月の来館者数」に分けて表示する',
                'それぞれの担当者が必要な数を選べます。数える条件と期間も画面に書いておくと、問い合わせのたびにSQLを調べずに済みます。',
                true,
              ],
            ]}
            hint="図書館の管理画面に「利用者数」を表示します。窓口の担当者は登録している4,000人、閲覧室の担当者は先月来館した1,200人のことだと言っています。どのように表示しますか。"
          />
        </>
        <>
          <h2>領収書の宛名を必須にすると、来場を記録できなくなった</h2>
          <p>
            担当者から依頼が届くたびに、<code>reservations</code>{' '}
            にカラムを足してきました。会計担当は領収書の宛名、解説員は当日に案内する班の番号、受付担当は来場した時刻を使います。編集画面で上書きしてしまわないように、第41章の楽観的ロックで使う{' '}
            <code>lock_version</code> も足しました。
          </p>
          <CodeBlock title="reservations に足したカラム" lang="rb" code={extractRegion(setup, 'columns')} />
          <p>会計担当から「宛名のない領収書を印刷してしまった」と相談があり、支払い済みなら宛名を必須にしました。</p>
          <CodeBlock title="app/models/reservation.rb（一部）" lang="rb" code={extractRegion(one, 'model')} />
          <p>
            日付を31日に進めて、当日の操作を試します。伊藤さんは教材費を支払い済みですが、宛名はまだ入力されていません。定員10人のうち、9人の予約が確定しています。
          </p>
          {show('すべて予約の行に保存した場合を見る', () => setScope('one'))}
          <p>
            受付で伊藤さんの来場を記録しようとすると、<code>Receipt name can't be blank</code> というエラーになりました。<code>update!</code>{' '}
            は、変えていないカラムのバリデーションも実行するからです。領収書のためのルールで、受付の操作が止まりました。
          </p>
          <p>
            宛名と班を同時に変えると、宛名の変更が <code>StaleObjectError</code>{' '}
            になりました。会計担当が編集画面を開いている間に、解説員が班を変えて保存したからです。変えたカラムは違いますが、<code>lock_version</code>{' '}
            は1行に1つしかないので、行が変わったことだけでエラーになります。
          </p>
          <h3>確認する場面を限る方法を先に試す</h3>
          <p>来場を記録できないことだけが問題なら、モデルを分けずに直せます。</p>
          <CodeBlock title="app/models/reservation.rb（領収書の画面だけで確認する）" lang="rb" code={extractRegion(limited, 'rule')} />
          <p>
            <code>on:</code> に自分で決めた名前を書くと、<code>reservation.save(context: :receipt)</code>{' '}
            のように、その名前を渡して保存したときだけ確認します。試すと来場は記録でき、宛名が空欄の領収書は保存できませんでした。困ったことが1つなら、変更の小さいこの方法を選びます。
          </p>
          <p>
            予約サービスでは宛名と班の変更も競合しました。違う担当者がそれぞれの都合で変える値なので、これからも同じことが起きます。そこで、領収書と来場の記録を別のモデルに分けます。
          </p>
          <h3>領収書と来場の記録を分ける</h3>
          <p>宛名、班、来場時刻を、2つの新しいテーブルに移します。どちらも1件の予約に1行だけです。</p>
          <CodeBlock title="追加するテーブル" lang="rb" code={extractRegion(setup, 'tables')} />
          <CodeBlock title="app/models/receipt.rb、app/models/attendance.rb" lang="rb" code={extractRegion(seats, 'model')} />
          {show('席だけをイベントと一緒に保存する', () => setScope('seats'))}
          <p>
            来場を記録でき、宛名と班の変更も両方残りました。宛名を必須にする変更は同じですが、書いた場所が <code>Reservation</code> から <code>Receipt</code>{' '}
            に変わったので、確認するのは領収書を保存するときだけです。<code>lock_version</code> もテーブルごとに別になりました。
          </p>
          <h3>席まで別々に保存すると定員を超える</h3>
          <p>
            分けたほうがよいなら、席の予約も1件ずつ保存すればよいのでしょうか。イベントの行をロックせずに予約を作るコードに変え、残り1席に2人が同時に申し込みました。
          </p>
          <CodeBlock title="app/models/reservation.rb（イベントの行をロックしない場合）" lang="rb" code={extractRegion(each, 'reserve')} />
          {show('席も別々に保存する', () => setScope('each'))}
          <p>
            10席のイベントに、11件の予約が入りました。第40章と同じように、2人とも「9件」と数えてから保存したからです。「席の予約が定員を超えない」というルールを守るには、定員と予約の件数を一緒に確認し、保存が終わるまでほかの申し込みを待たせます。席の予約は今の書き方のまま、イベントの行をロックします。
          </p>
          <p>このように、ルールを守るために一緒に確認して保存するデータのまとまりを、集約と呼びます。予約サービスでは次の3つに分けました。</p>
          <Rows
            label="3つの集約"
            columns={['集約', '守るルール', '一緒に確認するデータ', '同時に変更されたとき']}
            rows={[
              ['イベントの席', '席の予約が定員を超えない', '定員と、席の予約の件数', 'イベントの行のロックで待たせる'],
              ['領収書', '宛名を空欄にしない', 'receipts の1行', 'lock_version で気づく'],
              ['来場の記録', '1件の予約に1行だけ作る', 'attendances の1行', 'ユニークインデックスと lock_version で防ぐ'],
            ]}
          />
          <p>
            集約に入るデータを、すべてRubyのオブジェクトとして読み込む必要はありません。席の予約はイベントの行をロックして <code>COUNT</code>{' '}
            を実行すれば確認できます。300人のイベントでも、300件の <code>Reservation</code> を読み込まずに済みます。
          </p>
          <h3>別の集約を一緒に書き換えない</h3>
          <p>
            <code>Receipt</code> には <code>reservation_id</code>{' '}
            だけを保存し、名前や日時を表示するときは <code>receipt.reservation</code>{' '}
            で読みます。読むのは構いません。避けるのは、片方を保存したときに、もう片方まで書き換えることです。
          </p>
          <p>
            第82章ではキャッシュのために <code>belongs_to :event, touch: true</code> を使いました。同じ <code>touch: true</code> を <code>Receipt</code> の{' '}
            <code>belongs_to :reservation</code> に付けて試すと、宛名を変えただけで予約の <code>lock_version</code> が{touched.before}から{touched.after}
            に変わりました。予約の編集画面を開いていた人が保存すると、<code>StaleObjectError</code> になります。分けたはずの2つが、また同時に変わっています。
          </p>
          <p>
            第45章の <code>accepts_nested_attributes_for</code>{' '}
            も、親と子をまとめて保存する機能です。進行表のように、同じ人が一緒に編集する値には使えます。担当の違う値をまとめると、片方のエラーでもう片方も保存できなくなります。
          </p>
          <h3>今あるカラムを移す順番</h3>
          <p>動いているサービスではカラムをすぐには消せません。第70章と同じように、何回かに分けてデプロイします。</p>
          <ol>
            <li>
              <code>receipts</code> と <code>attendances</code> を作る
            </li>
            <li>古いカラムと新しいテーブルの両方に保存する</li>
            <li>今ある予約の値を新しいテーブルにコピーし、件数と値を比べる</li>
            <li>読む場所を新しいテーブルに切り替える</li>
            <li>古いカラムへの保存を止めてから、カラムを削除する</li>
          </ol>
          <Decision
            label="アレルギーのメモ"
            options={[
              [
                'アレルギーのメモだけを別のモデルに分ける',
                'メモと来店人数を同時に変えられます。来店人数は席数の確認が必要なので、席と一緒に確認する今の処理に残します。',
                true,
              ],
              [
                'lock_version を外し、エラーが出ないようにする',
                '別のカラムの変更は両方残ります。ただし、2人が来店人数を同時に変えたときに、先に保存した変更が気づかないうちに消えます。',
                false,
              ],
            ]}
            hint="レストランの予約アプリで、厨房の担当者がアレルギーのメモを書いている間に、受付の担当者が来店人数を変えると、後から保存したほうがエラーになります。毎日のように起きています。席数を超えて予約を受けないというルールは、これからも守ります。どうしますか。"
          />
        </>
        <>
          <h2>解説員が未登録だと、支払った人の予約も確定しない</h2>
          <p>
            領収書と来場の記録を分けたので、予約が確定した後に行うことは3つになりました。領収書を作る、来場の記録を追加する、確認メールを送信予定に入れる、の3つです。
          </p>
          <CodeBlock title="確定した後に行う3つの処理" lang="rb" code={extractRegion(receivers, 'receivers')} />
          <p>
            <code>AddAttendance</code>{' '}
            は予約番号を解説員の人数で割り、その余りから班を決めます。解説員が2人なら、1班か2班です。最初は第58章で作った <code>confirm</code>{' '}
            の中から、3つを順番に呼び出しました。
          </p>
          <CodeBlock title="app/models/reservation.rb（確定の処理の中で呼ぶ）" lang="rb" code={extractRegion(direct, 'confirm')} />
          <p>ところが、親子の星空教室の解説員はまだ登録されていませんでした。その状態で、伊藤さんの「支払い済み」がミナト決済から届いた場合を試します。</p>
          {show('解説員が未登録の場合を試す', () => setShare(['direct', 'error']))}
          <p>
            0で割る計算になり、<code>ZeroDivisionError</code>{' '}
            が発生しました。3つの処理は予約の確定と同じトランザクションにあるので、確定もロールバックされます。伊藤さんは支払ったのに、仮予約のままです。1分ごとに支払いの結果を問い合わせるジョブも、同じ例外で失敗しました。予約が確定したのは、解説員を登録した後です。
          </p>
          <h3>コミットした後に呼んでも残りが分からない</h3>
          <p>班が決まらないことは、席を確定しない理由にはなりません。そこで、第39章の <code>after_commit</code> を使い、予約をコミットした後に3つを呼び出すように変えました。</p>
          <CodeBlock title="app/models/reservation.rb（コミットした後に呼ぶ）" lang="rb" code={extractRegion(after, 'after')} />
          {show('コミットした後に呼ぶ', () => setShare(['after', 'error']))}
          <p>
            予約は確定しました。しかし、来場の記録で例外が発生したので、その次の確認メールも実行されていません。解説員を登録しても、残った2つはそのままです。どの予約の、どの処理が残っているかを、どこにも保存していないからです。
          </p>
          <p>
            もう一度 <code>share</code> を呼び出すと、今度は2枚目の領収書を作ろうとして、ユニークインデックスの <code>RecordNotUnique</code>{' '}
            になりました。3つを最初からやり直すこともできません。
          </p>
          {show('コミットの直後に停止した場合を見る', () => setShare(['after', 'stop']))}
          <p>コミットした直後にプロセスが停止すると、3つともなくなります。</p>
          <h3>起きたことを予約と一緒に保存する</h3>
          <p>
            予約の確定と同じトランザクションで、「予約が確定した」ことと、それを受け取る3つの処理の名前を保存します。
          </p>
          <CodeBlock title="起きたことと、受け取る側ごとの進み具合を保存するテーブル" lang="rb" code={extractRegion(setup, 'events')} />
          <CodeBlock title="app/models/domain_event.rb" lang="rb" code={extractRegion(saved, 'event')} />
          <p>
            <code>confirm</code> の中の3つの呼び出しは <code>DomainEvent.record!</code> の1行に変わります。
          </p>
          <CodeBlock title="app/models/reservation.rb（確定の処理の最後の部分）" lang="rb" code={extractRegion(saved, 'confirm')} />
          <p>
            無料のイベントの予約は第47章の <code>BookingIntake</code>{' '}
            で確定します。こちらでも当日の来場を記録できるように、<code>RECEIVERS</code> に <code>AddAttendance</code>{' '}
            だけを並べた別の名前を追加し、<code>BookingIntake</code> からも <code>record!</code> を呼び出します。
          </p>
          <p>保存した処理は、1分ごとのジョブが1つずつ実行します。</p>
          <CodeBlock title="app/models/event_delivery.rb" lang="rb" code={extractRegion(saved, 'delivery')} />
          <CodeBlock title="app/jobs/deliver_events_job.rb" lang="rb" code={extractRegion(saved, 'job')} />
          <p>
            <code>constantize</code> は第51章で使った、文字列と同じ名前のクラスを返すメソッドです。<code>with_lock</code>{' '}
            で行をロックするので、ジョブが2つ重なっても、同じ処理は1回だけです。領収書の保存と <code>done_at</code>{' '}
            の更新は1つのトランザクションなので、途中で停止しても片方だけが残ることはありません。
          </p>
          {show('保存してジョブから呼ぶ', () => setShare(['saved', 'error']))}
          <p>
            予約はすぐに確定し、領収書と確認メールの処理も終わりました。失敗した来場の記録だけが処理待ちで残り、解説員を登録した後のジョブで追加されました。<code>Rails.error.handle</code>{' '}
            は第90章と同じく、1件で例外が発生しても次に進むための書き方です。
          </p>
          <p>
            「予約が確定した」のように、業務で起きたことのうち、ほかの担当も知る必要のあるものを、ドメインイベントと呼びます。名前は過去形にして、これから行う処理の名前と区別します。募集ページに載せる <code>Event</code>{' '}
            とは別のものです。
          </p>
          <p>
            第56章では確認メールを送信する予定を、予約と一緒に保存しました。この章ではそれを、メール以外の処理にも使えるようにしています。Solid
            Queueのジョブを予約と同じデータベースに保存しているアプリなら、確定のトランザクションの中で3つのジョブを追加しても、同じように残ります。それでも起きたことを保存しておくと、次のように、受け取る側を後から足すときに役立ちます。
          </p>
          <h3>受け取る側を後から足す</h3>
          <p>
            解説員から「参加する人が増えたら知らせてほしい」と依頼がありました。確定の処理は変えずに、受け取る側を1つ足します。
          </p>
          <CodeBlock title="受け取る側の追加" lang="rb" code={`${extractRegion(added, 'added')}\n\n# app/models/domain_event.rb\n${extractRegion(added, 'receivers')}`} />
          <p>
            <code>NotifyGuides</code> が保存するのは送信予定の行だけで、メールは第56章のジョブが送信します。<code>run</code>{' '}
            は受け取る側の処理をトランザクションの中で呼び出すので、ここから外部のAPIを呼び出すと、レスポンスが返るまで行をロックしたままになります。
          </p>
          <p>
            足した後に確定した青木さんの予約は、解説員に知らせる処理まで進みました。一方、足す前に確定した伊藤さんの予約には、この処理の行がありません。前の予約についても知らせるなら、保存しておいた「予約が確定した」の行から追加します。すべての行を対象にすると、過去の予約の数だけ解説員にメールが届くので、受付中のイベントの予約に絞ります。
          </p>
          <CodeBlock title="前に確定した予約にも、受け取る側を足す" lang="rb" code={extractRegion(notify, 'backfill')} />
          <p>
            実行した後のジョブで、伊藤さんの分も処理されました。知らせる必要がなければ、行は足さず、いつの予約から知らせるかを解説員に伝えます。
          </p>
          <h3>予約と同じトランザクションに残す処理</h3>
          <p>すべてを後から実行するわけではありません。遅れてよいかどうかで決めます。</p>
          <Rows
            label="処理ごとの呼び出し方"
            columns={['処理', '遅れるとどうなるか', '呼び出し方']}
            rows={[
              ['定員の確認と席の確定', '定員を超える', '同じトランザクション'],
              ['変更履歴の保存', '履歴のない変更ができる', '同じトランザクション'],
              ['領収書、来場の記録', '開催の前日までに終わればよい', '保存してジョブから呼ぶ'],
              ['確認メール', '数分の遅れなら問題ない', '保存してジョブから呼ぶ'],
            ]}
          />
          <p>
            同じデータベースに1行を保存するだけの処理が1つなら、直接呼び出すほうが読みやすくなります。ドメインイベントを使うと、<code>confirm</code>{' '}
            を読んでも、次に何が実行されるかが分からないからです。使うときも、受け取る側の一覧は <code>RECEIVERS</code> のように1か所にまとめます。
          </p>
          <p>
            処理待ちのまま止まった行には、画面を見ていても気づけません。<code>done_at</code>{' '}
            が空のまま10分たった行があれば、第77章のアラートでチームに知らせます。
          </p>
          <h3>CQRSとイベントソーシングを使わない理由</h3>
          <p>
            「起きたことを保存する」と提案すると、CQRSとイベントソーシングも一緒に検討されることがあります。どちらもこの章の方法より広い範囲を変える設計です。
          </p>
          <p>
            CQRSは変更に使うモデルと表示に使うモデルを分ける方法です。たとえば、予約が確定するたびに「参加人数の表」を更新し、管理画面はその表だけを読みます。表示の回数が変更の回数よりずっと多く、集計に時間がかかる画面に向いています。予約サービスの管理画面が数えるのは、1つのイベントの予約だけです。<code>COUNT</code>{' '}
            で足りるので、表の更新が遅れたときの表示を考える作業は増やしません。
          </p>
          <p>
            イベントソーシングは今の状態を保存する代わりに、起きたことをすべて保存し、順番に計算して今の状態を求める方法です。お金の出入りのように、変更の順番と理由を後から説明する記録に向いています。予約に使うと、次の作業が増えます。
          </p>
          <Rows
            label="イベントソーシングにした場合に増える作業"
            columns={['必要になる場面', '今の予約サービス', 'イベントソーシングにした場合']}
            rows={[
              ['間違えた値を直す', 'UPDATE で直し、変更履歴に残す', '前の行は変えず、訂正した行を足す'],
              ['名前やメールアドレスを消す', 'カラムの値を消す', '起きたことの行に書かず、別のテーブルに分けておく'],
              ['保存する項目を増やす', 'カラムを足す', '古い形の行も読めるコードを残す'],
              ['一覧を表示する', 'reservations を検索する', '計算した結果を別のテーブルに保存し、検索する'],
            ]}
          />
          <p>
            「誰が、いつ、何を変えたか」を調べるだけなら、今の変更履歴で足ります。この章の <code>domain_events</code>{' '}
            は受け取る側に伝えるための行です。すべて伝え終わった古い行を削除しても、予約の状態は変わりません。
          </p>
          <Decision
            label="入社の手続き"
            options={[
              [
                '「入社が決まった」ことを登録と一緒に保存し、3つを後から実行する',
                '社員証のシステムが止まっていても、登録とほかの2つは進みます。残った処理が分かるので、復旧した後に続きを実行できます。',
                true,
              ],
              [
                '3つの処理で発生した例外を、すべて無視する',
                '入社の登録はできますが、社員証が発行されていないことに誰も気づきません。入社の当日に分かることになります。',
                false,
              ],
            ]}
            hint="社員の入社を登録すると、パソコンの手配、社員証の発行、給与の登録を続けて実行します。社員証のシステムが停止している日は、入社の登録までエラーになります。どのように直しますか。"
          />
        </>
        <>
          <h2>振り替えの途中で停止すると、席が2つ残った</h2>
          <p>
            7月23日、森さんから「8月22日の太陽の観察会の予約を、前の日の夜の天体観測会に変えたい」と連絡がありました。太陽の観察会は無料で、10席が満席です。天体観測会は資料代500円が必要で、残りは1席です。
          </p>
          <p>
            第35章の振り替えでは、2つの席の変更を1つのトランザクションにまとめました。今回は途中でミナト決済に請求します。ほかの会社のサービスへの請求は、トランザクションをロールバックしても取り消されません。
          </p>
          <p>最初に、元の席をキャンセルしてから、新しい席の資料代を請求するコードを書きました。</p>
          <CodeBlock title="元の席を先にキャンセルする" lang="rb" code={extractRegion(early, 'call')} />
          <p>
            <code>Checkout.call</code>{' '}
            は仮予約を作って請求し、支払いの結果を予約に反映する第58章の処理です。カードが拒否されたら、最後の行で元のイベントに申し込み直します。
          </p>
          {show('カードが拒否された場合を見る', () => setPlan(['early', 'declined']))}
          <p>
            申し込み直す処理は <code>Reservation::Conflict</code>{' '}
            になりました。請求の結果を待っている間に、空いた席へ別の人が申し込んだからです。森さんの元の席はなくなり、天体観測会の仮予約も、15分以内に別のカードで支払わなければ期限が切れます。
          </p>
          <h3>元に戻せない処理を最後にする</h3>
          <p>順番を決めるために、それぞれの処理を、失敗した後に元へ戻せるかどうかで分けます。</p>
          <Rows
            label="元に戻せる処理と戻せない処理"
            columns={['処理', '元に戻せるか', '戻し方']}
            rows={[
              ['新しい席を仮予約する', '戻せる', '仮予約を取り消す。何もしなくても15分で期限が切れる'],
              ['資料代を請求する', 'お金は返せる', '返金する。カードの明細には、請求と返金の両方が残る'],
              ['元の席をキャンセルする', '戻せないことがある', '満席のイベントでは、別の人が申し込む'],
              ['振り替え完了のメールを送る', '戻せない', '訂正のメールを送る'],
            ]}
          />
          <p>戻しやすい処理から始め、戻せない処理はほかがすべて終わった後に行います。元の席のキャンセルを請求の後に移し、最後に振り替え完了のメールを送信予定に入れました。メールは新しい席の予約に保存します。第59章の <code>due?</code> は、キャンセルした予約のメールを送らないからです。</p>
          <CodeBlock title="元の席を最後にキャンセルする" lang="rb" code={extractRegion(late, 'call')} />
          {show('請求の直後に停止した場合を見る', () => setPlan(['late', 'stop']))}
          <p>
            カードが拒否されたときは、元の席が残るようになりました。ところが、請求の直後にアプリが停止すると、席が2つ残ります。第58章のジョブは支払いの結果を問い合わせて、天体観測会の席を確定しました。しかし、振り替えの途中だったことはどこにも保存されていないので、元の席をキャンセルする処理は実行されません。
          </p>
          <h3>どこまで進んだかを保存する</h3>
          <p>
            振り替えごとに1行を作り、進み具合を <code>step</code> に保存します。
          </p>
          <CodeBlock title="transfers テーブル" lang="rb" code={extractRegion(setup, 'transfers')} />
          <CodeBlock title="app/models/transfer.rb（始める）" lang="rb" code={extractRegion(transfer, 'call')} />
          <CodeBlock title="app/models/transfer.rb（続きを決める）" lang="rb" code={extractRegion(transfer, 'finish')} />
          <p>
            <code>call</code>{' '}
            の最初の行では、太陽の観察会のキャンセルをまだ受け付けているかを調べます。失敗するかもしれない確認は請求する前に済ませます。新しい席の仮予約と、<code>charging</code>（請求中）の行は、1つのトランザクションで保存します。<code>finish</code>{' '}
            は支払いの結果を見て、続きを決めます。支払い済みなら元の席をキャンセルして <code>done</code>（完了）に、支払いに失敗していれば仮予約を取り消して{' '}
            <code>undone</code>（取り消し済み）に変えます。元の予約も有料だった場合に備えて、その決済を <code>refund_pending</code>{' '}
            に変える行も書きました。第16章の <code>change!</code>{' '}
            でキャンセルしないのは、支払いの結果を待つ間に締め切りを過ぎると、<code>Closed</code> で止まるからです。
          </p>
          <p>
            <code>finish</code> が処理するのは、<code>charging</code>{' '}
            の行だけです。リクエストとジョブの両方から呼び出しても、2回目は何もしません。停止した場合に備えて、同じ <code>finish</code> をジョブからも呼び出します。
          </p>
          <CodeBlock title="app/jobs/finish_transfers_job.rb" lang="rb" code={extractRegion(transfer, 'job')} />
          {show('進み具合を保存した場合を見る', () => setPlan(['saved', 'stop']))}
          <p>
            再起動した後のジョブが請求中の行を見つけ、元の席のキャンセルまで進めました。次に、停止している間に仮予約の15分が過ぎ、天体観測会が満席になった場合も試します。
          </p>
          {show('停止している間に満席になった場合を見る', () => setPlan(['saved', 'lost']))}
          <p>
            支払いは済んでいますが、天体観測会の席は確保できません。今度は続きを進めずに、資料代を返金し、振り替えを取り消しました。太陽の観察会の席は残っています。
          </p>
          <p>
            コミットした変更は後からロールバックできません。返金や仮予約の取り消しのように、終わった処理を打ち消す変更を新しく保存することを、補償トランザクションと呼びます。ロールバックと違い、途中の状態はほかの人にも見えます。振り替えている間、天体観測会は満席と表示されます。
          </p>
          <p>
            処理を順番に進め、途中で失敗したら打ち消す設計は、第95章でSagaパターンという名前で扱います。決済を別のサービスに分けると、1つのトランザクションにまとめられない処理が増えるからです。
          </p>
          <h3>止まったままの振り替えを見つける</h3>
          <p>
            ミナト決済の障害が続くと、結果が分からず、請求中のまま残る行もあります。第58章のジョブは、記録が見つからない請求を15分後に <code>failed</code>{' '}
            に変えます。それより長い20分を過ぎても終わらない振り替えの件数を調べ、1件でもあればチームに知らせます。
          </p>
          <CodeBlock title="止まったままの件数" lang="rb" code={'Transfer.where(step: "charging", created_at: ..20.minutes.ago).count'} />
          <p>
            <code>..20.minutes.ago</code>{' '}
            は20分前までを表す範囲です。担当者がすぐに調べられるように、管理画面には進み具合、2つの予約番号、決済の番号を並べます。手作業で直すときも、予約や決済の行は直接書き換えません。<code>transfer.payment.inquire</code>{' '}
            で支払いの結果を反映してから、<code>finish</code> を呼び出します。
          </p>
          <Decision
            label="引っ越しの申し込み"
            options={[
              [
                '新しい家の契約が決まってから、今の家の停止を申し込む',
                '契約が断られても、今の家の電気は使えます。どちらまで申し込んだかを保存しておけば、停止の申し込みに失敗した人を見つけて、続きを実行できます。',
                true,
              ],
              [
                '今の家の停止を先に申し込む',
                '新しい家の契約が断られたときに、今の家の電気も止まります。停止を取り消せるかどうかは電力会社によって違います。',
                false,
              ],
            ]}
            hint="引っ越しの申し込みサイトで、今の家の電気の停止と、新しい家の電気の契約を、別々の会社のAPIへ申し込みます。新しい契約は審査で断られることがあります。どの順番で申し込みますか。"
          />
        </>
        <>
          <h2>お知らせの画面まで分けると、変更するファイルが増えた</h2>
          <p>
            席、領収書、来場の記録を分けた後、チームの1人が「ほかの画面も同じ書き方にそろえましょう」と提案しました。最初に試したのは、持ち物のお知らせです。主催者がイベントごとに短い文章を1つ書き、募集ページに表示します。
          </p>
          <p>Railsの標準の書き方なら、モデルは4行です。</p>
          <CodeBlock title="app/models/announcement.rb（標準の書き方）" lang="rb" code={plainModel} />
          <p>
            提案された書き方では、文字数を確認するクラス、集約、DBの読み書きを担当するクラス、操作を表すクラス、起きたことを表すクラスを作ります。次のクラスがそれらを順番に呼び出します。<code>@repository</code>{' '}
            がDBの読み書きを担当します。この書き方はリポジトリパターンと呼ばれ、Gitのリポジトリとは関係ありません。<code>@bus</code>{' '}
            は起きたことを受け取る側に渡すモジュールです。
          </p>
          <CodeBlock title="app/commands/edit_announcement_handler.rb（提案された書き方）" lang="rb" code={handler} />
          <p>どちらの書き方でも、お知らせを保存して募集ページに表示できます。違いが出たのは、募集ページに出す期間を決められるように「表示の終了日」を足したときです。</p>
          {show('集約とイベントを入れた書き方の変更を見る', () => setStyle('layered'))}
          <p>
            標準の書き方では{plain.edited}ファイルに{plain.added}行を足しました。提案された書き方では{layered.edited}ファイルに{layered.added}
            行を足しています。終了日という1つの値を、画面から保存する所まで、5つのクラスに順番に渡すためです。
          </p>
          <p>
            同じテストを実行すると、提案された書き方では1件が失敗しました。201字のお知らせを保存しようとしてエラーになると、入力した内容が編集画面から消えます。標準の書き方では、<code>form_with</code>{' '}
            が入力された値を残します。自分で層を作ると、Railsが行っていたことも自分で書くことになります。
          </p>
          <p>
            業務のルールをRailsやDBのコードから切り離す設計は、クリーンアーキテクチャやヘキサゴナルアーキテクチャという名前でも提案されます。切り離すと、RailsとDBを動かさずにルールをテストでき、DBを替えるときに直す範囲も狭くなります。採用するかどうかは名前で決めず、これから起きそうな変更を両方の書き方で1つ試し、増えるコードに見合う利点があるかで判断します。
          </p>
          <h3>分ける前に確認すること</h3>
          <p>お知らせの画面には、分けて解決する問題がありませんでした。ほかの画面を分けるときも、先に次の4つを確認します。</p>
          <Rows
            label="分ける前に確認すること"
            columns={['確認すること', '席の予約', '持ち物のお知らせ']}
            rows={[
              ['同じ言葉を、担当によって違う意味で使っているか', '使っている', 'いない'],
              ['別の担当の変更で、操作が止まったことがあるか', 'ある', 'ない。変えるのは主催者だけ'],
              ['複数の行を一緒に確認するルールがあるか', '定員', 'ない。200字までに制限するだけ'],
              ['後から実行してよい処理があるか', '領収書、来場の記録、確認メール', 'ない'],
            ]}
          />
          <p>
            1つも当てはまらなければ、標準の書き方にします。当てはまるものが後から出てきたら、その部分だけを分けます。
          </p>
          <h3>分けないほうがよい場合</h3>
          <ul>
            <li>
              同じ人がいつも一緒に変える値。イベントの開始時刻と終了時刻を別のモデルに分けると、片方だけが変わることがあります。
            </li>
            <li>作り始めたばかりの機能。仕様がまだ変わるので1つのモデルで作り、担当者の変更が競合した所から分けます。</li>
            <li>1つのトランザクションで終わる処理。後から実行すると、途中の状態と、止まった処理の監視が増えます。</li>
          </ul>
          <p>
            言葉をそろえるだけで足りることもあります。3人の数が合わなかった問題は、言葉の意味を決め、画面の表示を変えただけで直りました。モデルを分けたのは、別の担当の操作を止めていた所だけです。
          </p>
          <Decision
            label="病院の予約アプリ"
            options={[
              [
                'すべての画面を、同じ層に分けた書き方にそろえる',
                '探す場所はそろいますが、文章を編集するだけの12の画面でも、値を渡すだけのファイルが増えます。新しく入った人が読む量も増えます。',
                false,
              ],
              [
                '診察の予約だけを分け、ほかは標準の書き方にする',
                'ルールの多い予約だけを詳しく書けます。分けるかどうかを決める条件を docs に書いておくと、次の画面を作る人も同じ基準で選べます。',
                true,
              ],
            ]}
            hint="病院の予約アプリを5人で開発しています。診察の予約には、医師の予定と検査室の空きを一緒に確認するルールがあります。ほかに、休診のお知らせや院内の案内など、文章と画像を編集するだけの画面が12あります。書き方をどうしますか。"
          />
          <p>
            7月23日の夕方、写真クラブから「自分たちのデータは、ほかの団体と別のデータベースに保存してほしい」という要望が届きました。次の章ではアプリやデータベースを分けた場合に、開発と運用で何が変わるかを比べます。
          </p>
        </>
      </Reading>
    </>
  )
}
