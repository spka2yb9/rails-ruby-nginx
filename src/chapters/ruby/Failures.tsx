import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import records from '../../../examples/outcomes/records.json'
import { Hint, Reading } from '../../components/Lesson'
import { Shell } from '../../components/code'
import { Panel, usePanel } from '../../components/Lab'
import { Decision, Rows } from '../../components/Workshop'
import { ways, type Way } from '../../labs/ruby/failures'
import {
  CleanupLab,
  OutcomeLab,
  RescueLab,
  ResultLab,
  TransferLab,
  useCleanups,
  useOutcomes,
  useRescues,
  useResults,
} from './FailuresLab'

const search = "git grep -nE 'rescue( *$| *=>| nil| StandardError| Exception)' app lib"

export function Failures({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const outcome = useOutcomes()
  const rescue = useRescues()
  const cleanup = useCleanups()
  const [way, setWay] = useState<Way>('with_false')
  const result = useResults()
  return (
    <>
      <Panel ref={panel}>
        {tab === 0 ? (
          <OutcomeLab lab={outcome} />
        ) : tab === 1 ? (
          <RescueLab lab={rescue} />
        ) : tab === 2 ? (
          <CleanupLab lab={cleanup} />
        ) : tab === 3 ? (
          <TransferLab way={way} select={setWay} />
        ) : (
          <ResultLab lab={result} />
        )}
      </Panel>
      <Reading id="35" tab={tab}>
        <>
          <h2>名前が空でも「満席です」と表示された</h2>
          <p>
            写真教室の申し込みを登録するメソッド <code>reserve</code> は、登録できれば <code>true</code>、できなければ <code>false</code> を返します。画面の処理は <code>false</code> が返ると「満席です」と表示します。公開した後、名前を入力せずに送信した人から「空席があるはずなのに、満席と表示される」と問い合わせがありました。
          </p>
          {show('false を返す', () => outcome.play('false'))}
          <p>
            空席は2つあるのに、表示されたのは「満席です」でした。<code>reserve</code> は、名前が空なら2行目で、空席がなければ3行目で <code>false</code> を返します。<code>zero?</code> は数が0なら <code>true</code> を返すメソッドです。どちらも同じ <code>false</code> なので、呼び出し元には失敗したことしか伝わりません。
          </p>
          <h3>戻り値を使わなかったとき</h3>
          <p>次は呼び出し元が戻り値を使っていない場合です。空席は0にしました。</p>
          {show('戻り値を使わない', () => outcome.play('ignored'))}
          <p>
            10行目の <code>reserve</code> は <code>false</code> を返しましたが、その値はどこにも使われていません。Rubyはエラーも警告も出さずに次の行へ進みます。名簿には伊藤さんしかいないのに、青木さんには「申し込みました」と表示されました。Railsの <code>ticket.save</code> も、戻り値を <code>if</code> で調べずに次の行へ進むと、同じことが起きます。
          </p>
          <h3>nil を返したとき</h3>
          <p>当日の名札を作る処理で、会員IDから名前を探します。会員IDが3の会員はいません。</p>
          {show('nil を返す', () => outcome.play('nil'))}
          <p>
            例外が発生したのは、名前に「さん」を付ける4行目です。<code>nil</code> を返したのは3行目ですが、例外が示す行番号には出てきません。例外の前に「名札を作ります」が出力されているので、処理は途中まで進んでいます。第34章の <code>Struct</code> と同じように、<code>nil</code> が入った行と、例外が発生した行が離れています。
          </p>
          {show('fetch で探す', () => outcome.play('fetch'))}
          <p>
            第27章で使った <code>fetch</code> に変えると、3行目で <code>KeyError</code> が発生しました。名札を作り始める前に止まり、見つからなかった会員IDの3もメッセージに出ています。
          </p>
          <p>
            入力されたメールアドレスから会員を探すときのように、見つからないことがふつうにある検索では <code>nil</code> を返し、呼び出した側が <code>if</code> で分けます。必ずあるはずのものを探すときは、<code>fetch</code> や <code>find</code> のように、見つからなければ例外が発生するメソッドを選びます。
          </p>
          <h3>例外を発生させる</h3>
          <p>
            <code>reserve</code> も、受け付けられないときは例外を発生させるように変えます。
          </p>
          {show('例外を発生させる', () => outcome.play('raise'))}
          <p>
            <code>raise</code> に文字列だけを渡すと、<code>RuntimeError</code> という例外が発生します。5行目で処理が中断し、「申し込みました」は表示されませんでした。<code>false</code> と違い、呼び出し元が何も書かなければ、処理はそこで止まります。
          </p>
          <p>
            Railsのメソッドにも、失敗を戻り値で伝えるものと、例外で伝えるものがあります。存在しない予約番号99の検索と、名前を空にした予約の保存を実行しました。
          </p>
          <Rows label="Railsのメソッドが失敗したとき" columns={['コード', '結果']} rows={records.methods} />
          <p>
            保存するメソッドのうち、名前の最後に <code>!</code> が付くものは、失敗すると例外が発生します。<code>create</code> が返すのは <code>false</code> ではなく、保存されていないオブジェクトです。<code>if</code> の条件ではオブジェクトは真になるので、<code>if Reservation.create(…)</code> と書くと、保存に失敗しても成功の処理へ進みます。
          </p>
          <Rows
            label="失敗の伝え方の選び方"
            columns={['失敗の種類', '伝え方', '例']}
            rows={[
              ['見つからないことがふつうにある', 'nil を返す', 'find_by、ハッシュの [ ]'],
              ['入力を直してもらえば済む', 'false を返し、画面に直す所を表示する', 'save、update'],
              ['起きないはずの失敗。続けると困る失敗', '例外を発生させる', 'save!、find、fetch'],
            ]}
          />
          <Decision
            label="在庫の引き当て"
            hint="倉庫のアプリで、出荷する商品の在庫を引き当てる allocate(item, 5) は、在庫が足りないと false を返します。夜間の出荷処理ではこの戻り値を使っていなかったため、在庫のない注文が「出荷済み」になりました。どう修正しますか。"
            options={[
              [
                '出荷処理で、戻り値を if で確認する',
                '今回の不具合は直りますが、次に allocate を使う人が戻り値を見落とすことは防げません。false を返す形を選ぶのは、在庫が足りないことがふつうにあり、すぐ後で別の倉庫を探すような処理のときです。',
                false,
              ],
              [
                '在庫が足りないと例外が発生するように、allocate を変える',
                'この後に別の処理から呼び出しても、失敗したまま先へ進むことはなくなります。残りの注文の処理を続けるなら、出荷処理の側で例外を受け取り、在庫が足りなかった注文を記録します。allocate を if の条件に使っている所があれば、一緒に直します。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>席が空いているのに「満席です」と表示された</h2>
          <p>
            満席なら例外を発生させ、画面の処理でその例外を受け取って「満席です」と表示するように直しました。例外のクラスは第16章と同じ名前の <code>Conflict</code> です。ところが公開すると、空席があるのに、申し込んだ人全員に「満席です」と表示されました。ログにも、エラーは1件も残っていません。
          </p>
          <p>
            実習のコードの1行目では <code>StandardError</code> を継承した例外のクラス <code>Conflict</code> を定義しています。追加するメソッドがないので、<code>;</code> で区切って <code>end</code> まで1行で書きました。<code>begin</code> から <code>rescue</code> までの行を実行している間に例外が発生すると、残りの行を実行せず、<code>rescue</code> の下の行へ進みます。
          </p>
          {show('rescue => e で受け取る', () => rescue.play('broad'))}
          <p>
            実習の「起きたこと」を見ると、5行目で <code>NoMethodError</code> が発生しています。前後の空白を取り除く <code>strip</code> を <code>strp</code> と書き間違えたためです。空席はあるので、<code>Conflict</code> は発生していません。
          </p>
          <p>
            10行目の <code>rescue</code> には、受け取る例外のクラスが書かれていません。そのため <code>NoMethodError</code> も受け取り、「満席です」と表示しました。<code>{'=> e'}</code> は受け取った例外を変数 <code>e</code> に入れる書き方です。このコードは <code>e</code> を使っていないので、書き間違いがあったことは画面にもログにも残りません。
          </p>
          {show('rescue Conflict に変える', () => rescue.play('narrow'))}
          <p>
            受け取る例外を <code>Conflict</code> だけにすると、<code>NoMethodError</code> で処理が止まりました。Railsのアプリなら500エラーになり、例外のクラス、メッセージ、発生した行がログに残ります。申し込んだ人にはエラー画面が表示されますが、全員に「満席です」と表示し続けるよりも早く原因を見つけられます。
          </p>
          <h3>rescue が受け取る範囲</h3>
          <p>
            <code>rescue</code> は書いたクラスの例外と、そのクラスを継承した例外を受け取ります。3つの例外について、継承しているクラスを並べます。<code>error.ancestors - Object.ancestors</code> は、第28章で使った <code>ancestors</code> の結果から、どのオブジェクトにも共通するクラスとモジュールを除く式です。
          </p>
          {show('例外クラスの継承を調べる', () => rescue.play('ancestors'))}
          <p>
            <code>Conflict</code> にも、書き間違いで発生する <code>NoMethodError</code> にも <code>StandardError</code> が入っています。クラスを書かない <code>rescue</code> は <code>StandardError</code> を受け取るので、この2つを区別できません。
          </p>
          <p>
            <code>Interrupt</code> は実行中のプログラムを Ctrl + C で止めるときに発生する例外です。<code>StandardError</code> を継承していないので、クラスを書かない <code>rescue</code> では受け取りません。<code>rescue Exception</code> と書くと、このような終了の指示まで受け取り、プログラムを止められなくなることがあります。自分で定義する例外は <code>StandardError</code> を継承し、<code>rescue</code> には対処の方法が決まっている例外のクラスだけを書きます。
          </p>
          <h3>広すぎる rescue を探す</h3>
          <p>既存のアプリでは次のコマンドで候補を一覧できます。</p>
          <Shell title="受け取る範囲が広い rescue を探す" code={search} />
          <p>
            見つかった行ごとに、どの例外を想定しているのか、受け取った後に何をしているのかを調べます。想定している例外が分かれば、そのクラスに絞ります。分からないときは、先に例外のクラスとメッセージをログに残すようにし、本番で何が発生しているかを調べてから絞ります。
          </p>
          <p>
            1件の失敗で全体を止めたくない夜間の処理のように、<code>StandardError</code> を受け取ってよい場所もあります。その場合は、例外のクラス、メッセージ、発生した行、対象のIDをログに残します。
          </p>
          <h3>例外に理由を渡す</h3>
          <p>
            第16章の <code>Conflict</code> は満席の場合にも、すでに予約している場合にも発生しました。画面の文言を分けるには、例外に理由を持たせます。例外もオブジェクトなので、作るときに値を渡せます。
          </p>
          {show('理由を持つ例外を発生させる', () => rescue.play('reason'))}
          <p>
            11行目の <code>raise Conflict, :already_booked</code> は、<code>Conflict.new(:already_booked)</code> で作った例外を発生させます。<code>initialize</code> では理由を <code>@reason</code> に入れ、例外のメッセージを <code>super</code> に渡しました。受け取った側は <code>e.reason</code> で画面の文言を選んでいます。<code>fetch</code> を使ったので、文言を用意していない理由が渡されると <code>KeyError</code> が発生し、用意し忘れに気づけます。
          </p>
          <p>
            例外のメッセージ <code>e.message</code> は、開発者がログで読むものです。画面にそのまま表示すると、テーブルやカラムの名前が参加者に見えることがあります。画面に表示する文言はこのコードの <code>TEXTS</code> のように別に用意します。
          </p>
          <h3>元の例外を残す</h3>
          <p>
            写真教室の会場からは席数が文字列で届きます。整数に変換できなかったとき、会場から届いたデータの問題だと分かるように、発生した <code>ArgumentError</code> を <code>VenueError</code> に変えます。
          </p>
          {show('別の例外に変える', () => rescue.play('cause'))}
          <p>
            4行目の <code>Integer</code> は文字列を整数に変換するメソッドです。変換できない文字があると <code>ArgumentError</code> が発生します。メソッドの中のどの行で発生した例外も受け取るなら、5行目のように <code>begin</code> を書かずに <code>rescue</code> を書けます。
          </p>
          <p>
            <code>rescue</code> の中で別の例外を発生させると、Rubyは受け取っていた例外を、新しい例外の <code>cause</code> に入れます。<code>e.cause</code> から、元の例外が <code>ArgumentError</code> で、届いた値が「３席」だったことが分かります。新しい例外を受け取る処理がなければ、Railsのログには「Caused by:」に続けて元の例外も出力されます。Rails 7.2では「Causes:」の次の行に出ます。Rails 7.1までは、新しい例外しか出力されません。
          </p>
          <h3>回数を決めてやり直す</h3>
          <p>
            メールの送信のように、接続の失敗が一時的に起きる処理は、もう一度実行すると成功することがあります。<code>retry</code> は <code>begin</code> の最初に戻って実行し直します。
          </p>
          {show('retry で3回まで実行する', () => rescue.play('retry'))}
          <p>
            3回目も接続できなかったので、<code>retry</code> には進まず、10行目の <code>raise</code> を実行しました。引数のない <code>raise</code> は受け取った例外をもう一度発生させます。回数の上限がないと、接続先が止まっている間ずっと繰り返します。最後の <code>raise</code> を忘れると、送信できていないのに、成功したときと同じように先へ進みます。やり直す範囲と間隔は第42章で扱います。
          </p>
          <Decision
            label="会議室の空き状況"
            hint="会議室の予約アプリで空き状況のAPIを呼び出すメソッドは、どの例外も rescue => e で受け取り、空の配列を返しています。APIの設定を間違えた日に、全員の画面に「空いている会議室はありません」と表示されました。どう修正しますか。"
            options={[
              [
                'rescue => e のまま、e.message をログに出力する',
                'ログを開けば原因は分かります。ただし、画面には「空いている会議室はありません」と表示されたままなので、誰かが問い合わせるまで、ログを調べるきっかけがありません。',
                false,
              ],
              [
                '接続の失敗とタイムアウトだけを受け取り、「空き状況を取得できません」と表示する',
                '会議室が空いていないのか、空き状況を取得できないのかを、画面で区別できます。設定の間違いのような、想定していない例外は受け取らないので、公開した直後にエラーとログで気づけます。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>名簿の作成に失敗した後、別の人の画面が英語になった</h2>
          <p>
            海外からの参加者のために、主催者が英語の名簿を作れるようにしました。表示する言語を英語に変えて名簿を作り、最後に日本語へ戻します。ある日、名簿の作成がエラーになった後で、別の参加者から「イベント名が英語で表示される」と連絡がありました。
          </p>
          <p>
            実習の <code>Site</code> は表示する言語とイベント名を持つモジュールで、この実習だけで使います。<code>Site.locale = :en</code> で英語に変わり、<code>Site.title</code> はその言語でイベント名を返します。
          </p>
          {show('最後の行で日本語に戻す', () => cleanup.play('leak'))}
          <p>
            4行目の <code>upcase</code> は文字列を大文字に変えるメソッドです。名前が <code>nil</code> の人がいたので、この行で例外が発生しました。例外が発生すると、メソッドの残りの行は実行されません。日本語に戻す5行目も飛ばされ、最後の行のイベント名は英語で表示されました。
          </p>
          <p>
            Railsでは表示する言語を <code>I18n.locale = :en</code> で変え、この値はスレッドごとに保存されます。スレッドはPumaの中でリクエストを処理する実行の単位です。同じスレッドが次の人のリクエストも処理するので、日本語に戻さずに終わると、次の人の画面も英語になります。
          </p>
          <h3>ensure で必ず戻す</h3>
          <p>
            日本語に戻す行を、<code>ensure</code> の後に移します。
          </p>
          {show('ensure で日本語に戻す', () => cleanup.play('ensure'))}
          <p>
            <code>ensure</code> の後に書いた行は、例外が発生してもしなくても実行されます。「起きたこと」では、4行目で例外が発生した後、7行目で日本語に戻し、それから呼び出し元の <code>rescue</code> が例外を受け取っています。<code>ensure</code> は例外を受け取らないので、失敗したことは呼び出し元に伝わります。
          </p>
          <h3>変えて戻すまでを1つのメソッドにする</h3>
          <p>
            英語の確認メールと受付票も作ることになりました。それぞれのメソッドに <code>ensure</code> を書く方法では、書き忘れるメソッドが出てきます。言語を変えて戻すまでを1つのメソッドにまとめ、その間に実行する処理をブロックで受け取ります。
          </p>
          {show('ブロックを受け取る', () => cleanup.play('yield'))}
          <p>
            <code>yield</code> はメソッドに渡されたブロックを実行します。9行目のブロックは4行目の <code>yield</code> で実行され、このときの言語は英語です。ブロックの戻り値「Star Party」は、そのまま <code>with_locale</code> の戻り値になりました。10行目では日本語に戻っています。
          </p>
          <p>
            呼び出す側は英語で実行したい処理だけをブロックに書きます。戻す行を書き忘れることはありません。Railsの <code>{'I18n.with_locale(:en) { … }'}</code> も、タイムゾーンを一時的に変える <code>Time.use_zone</code> も同じ作りです。Rubyの <code>File.open</code> も、ブロックを渡すと最後にファイルを閉じます。
          </p>
          <h3>実行される順番</h3>
          <p>
            <code>return</code> でメソッドを抜けるときも、<code>ensure</code> の後の行は実行されます。
          </p>
          {show('return と ensure の順番を調べる', () => cleanup.play('order'))}
          <p>
            1回目は4行目の <code>return</code> に進みましたが、「成功」が表示されたのは「記録しました」の後です。2回目は <code>rescue</code> の中の <code>return</code> に進み、こちらも「記録しました」の後で「失敗」が表示されました。
          </p>
          <p>
            <code>ensure</code> の後に <code>return</code> を書くと、発生していた例外がそこでなくなり、呼び出し元に失敗が伝わりません。<code>ensure</code> には元に戻す処理や閉じる処理だけを書きます。
          </p>
          <Decision
            label="棚卸しの間の出荷"
            hint="倉庫のアプリでは、棚卸しの集計を始める前に出荷を止め、集計が終わった後に再開しています。集計の途中で例外が発生した日に、出荷が止まったままになりました。どう修正しますか。"
            depends="集計が在庫の数を書き換えるかどうかで決めます。読み取るだけなら必ず再開し、書き換えるなら担当者が確認するまで止めておきます。"
            options={[
              [
                '出荷を止めて再開するメソッドを作り、ensure で必ず再開する',
                '集計に失敗しても、出荷はすぐに再開します。集計が在庫の数を読み取るだけで、書き換えない処理なら、この方法を選べます。',
                true,
              ],
              [
                '失敗したら止めたままにして、担当者に通知する',
                '在庫の数を書き換えている途中で失敗したなら、正しくない数のまま出荷することを防げます。担当者が確認するまで出荷は遅れるので、通知の送信先と、再開する手順を決めておきます。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>振り替えできなかったのに、元の予約がキャンセルされた</h2>
          <p>
            天体観測会の予約を、写真教室の予約に振り替えられるようにしました。元の予約をキャンセルし、写真教室の予約を作成します。片方だけが残らないように、2つの変更を1つのトランザクションにまとめました。
          </p>
          <p>
            写真教室が満席の日に、青木さんが振り替えようとしました。画面には「振り替えできませんでした」と表示されたのに、天体観測会の名簿からも青木さんが消えています。
          </p>
          <p>
            実習はこのときの処理をMySQLで実行した記録です。コードを短くするため、第16章のロックと変更履歴は省いています。<code>event.full?</code> は、予約中の件数が定員以上なら <code>true</code> を返します。
          </p>
          {show('false を返す', () => setWay('with_false'))}
          <p>
            <code>return false</code> でブロックを抜けると、Railsは <code>COMMIT</code> を発行しました。<code>transaction</code> がロールバックするのは、ブロックの外に例外が伝わったときです。戻り値が <code>false</code> でも、その前に実行した <code>UPDATE</code> はコミットされます。
          </p>
          <p>
            <code>return</code> で抜けたときの動作は、Railsのバージョンによっても違います。Rails 7.0ではロールバックし、7.1では設定で選べるようになり、8.1ではコミットします。トランザクションの中で変更した後に <code>return</code> で抜ける書き方は使わないようにします。
          </p>
          <h3>例外でロールバックする</h3>
          <p>
            <code>ActiveRecord::Rollback</code> はトランザクションをロールバックするためにRailsが用意している例外です。
          </p>
          {show('Rollback を発生させる', () => setWay('with_rollback'))}
          <p>
            <code>ROLLBACK</code> が発行され、元の予約は <code>confirmed</code> のままです。この例外は <code>transaction</code> が受け取るので、呼び出し元には伝わりません。呼び出し元が受け取ったのは <code>nil</code> で、満席だったのか、別の理由なのかは分かりません。
          </p>
          {show('Conflict を発生させる', () => setWay('with_error'))}
          <p>
            <code>Conflict</code> を発生させると、<code>ROLLBACK</code> の後、同じ例外が呼び出し元まで伝わりました。画面の処理は <code>rescue</code> で <code>Conflict</code> を受け取り、「写真教室は満席です」と表示しています。
          </p>
          <Rows
            label="ブロックの抜け方と、呼び出し元が受け取るもの"
            columns={['満席だったとき', '最後に発行されたSQL', '呼び出し元が受け取ったもの']}
            rows={(['with_false', 'with_rollback', 'with_error'] as const).map((w) => [
              ways[w],
              records.transfers[w].sql.at(-1)!,
              records.transfers[w].value,
            ])}
          />
          <p>
            変更の途中で失敗が見つかったら、ふだんはこのアプリで定義した例外を発生させます。<code>ActiveRecord::Rollback</code> を使うのは、CSVの取り込みを試しに実行し、登録できる件数だけを表示するときなどです。変更を残さないことが目的なので、呼び出し元に失敗を伝える必要がありません。
          </p>
          <h3>変更する前に確認する</h3>
          <p>満席かどうかは元の予約をキャンセルする前に確認できます。</p>
          {show('先に満席かを確認する', () => setWay('check_first'))}
          <p>
            <code>UPDATE</code> を発行する前に例外が発生したので、ロールバックで戻す変更もありません。確認できることは、変更するより前に確認します。その後の <code>create!</code> が別の理由で失敗することはあるので、トランザクションは外しません。同時に申し込みがあっても定員を守る方法は、第7部で扱います。
          </p>
          <Decision
            label="図書館の返却"
            hint="図書館のアプリに、本の返却を記録し、次に予約している人へ受け取りの案内を作る処理があります。2つを1つのトランザクションにまとめ、次に予約している人がいなければ return false で終わります。この行をどうしますか。"
            options={[
              [
                'raise ActiveRecord::Rollback に変える',
                '返却の記録までロールバックされ、返した本が貸し出し中のままになります。次に予約している人がいないことは、失敗ではありません。',
                false,
              ],
              [
                '案内を作る部分だけを if で分け、いつも最後まで進むようにする',
                '予約している人がいてもいなくても、返却の記録がコミットされます。false を返さないので、呼び出し元が返却の失敗と間違えることもありません。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>締め切り後なのに「すでに予約しています」と表示された</h2>
          <p>
            満席や二重予約は、申し込みを受け付けていればふつうに起きる失敗です。例外のほかに、成功なら予約番号を、失敗なら理由を持つオブジェクトを返して伝える方法もあります。このような戻り値を結果オブジェクトと呼びます。
          </p>
          <p>
            実習のコードでは、第34章の <code>Data</code> を使って <code>Booked</code> と <code>Refused</code> の2つのクラスを定義しています。
          </p>
          {show('成功した結果を分ける', () => result.play('booked'))}
          <p>
            <code>reserve</code> が返した <code>Booked</code> のオブジェクトが、変数 <code>result</code> に入っています。<code>case</code> と <code>in</code> は、値のクラスと中身を調べて処理を分ける書き方で、パターンマッチと呼びます。14行目の <code>in Booked(number:)</code> は、値が <code>Booked</code> のオブジェクトなら、中の <code>number</code> を同じ名前の変数に入れて、次の行へ進みます。
          </p>
          {show('満席の結果を分ける', () => result.play('full'))}
          <p>
            16行目の <code>in Refused(reason: :full)</code> に進むのは、<code>Refused</code> のオブジェクトで、理由が <code>:full</code> のときだけです。<code>false</code> を返したときと違い、理由ごとに画面の文言を分けられます。
          </p>
          <h3>理由を1つ増やす</h3>
          <p>
            締め切り後の申し込みに <code>Refused.new(:closed)</code> を返す行を、<code>reserve</code> に加えました。画面の処理が <code>if</code> と <code>else</code> で書いてあった場合を先に試します。<code>elsif</code> には前の条件に合わなかったときに調べる条件を書きます。
          </p>
          {show('if で締め切り後の結果を分ける', () => result.play('if'))}
          <p>
            「すでに予約しています」と表示されました。この <code>else</code> は、満席でなければ二重予約だという前提で書いたものです。後から加えた <code>:closed</code> も同じ <code>else</code> に進みます。
          </p>
          {show('in で締め切り後の結果を分ける', () => result.play('in'))}
          <p>
            どの <code>in</code> にも合わないと、<code>NoMatchingPatternError</code> が発生します。メッセージには合わなかった <code>Refused</code> の中身も出ています。締め切り後の申し込みをテストに書けば、画面の文言を用意し忘れたことに、公開する前に気づけます。<code>case</code> と <code>when</code> で書いた場合は、どれにも合わなくても例外は発生せず、<code>nil</code> が返ります。
          </p>
          <p>
            実習のコードの19行目の後に <code>in Refused(reason: :closed)</code> と、「締め切りました」を出力する <code>puts</code> の行を加えて実行してみてください。ここで代わりに <code>else</code> を加えると、次に理由が増えたとき、また間違ったメッセージが表示されます。
          </p>
          <h3>例外との使い分け</h3>
          <Rows
            label="例外と結果オブジェクトの違い"
            columns={['比べる点', '例外', '結果オブジェクト']}
            rows={[
              ['伝わる先', 'rescue で受け取る所まで、間のメソッドを抜けて伝わる', '直接呼び出した所だけに伝わる'],
              ['呼び出し元が見落としたとき', '処理が止まり、ログに残る', 'そのまま次の行へ進む'],
              ['トランザクションの中で使ったとき', 'ロールバックされる', '途中の変更がコミットされる'],
              ['使う場面', '続けられない失敗。いくつものメソッドの奥で見つかる失敗', '呼び出した直後に、結果ごとの表示や処理へ分けるとき'],
            ]}
          />
          <p>
            第16章では <code>Closed</code> と <code>Conflict</code> を例外として定義しました。モデルのトランザクションの中で見つかる失敗なので、途中の変更をロールバックし、コントローラーまで伝える必要があります。申し込み、名前の変更、キャンセルのどれで発生しても、第31章の <code>rescue_from</code> を使えば、1か所で409のレスポンスに変換できます。
          </p>
          <p>
            モデルから失敗を伝えるときは、ふだんは例外を使います。1件ずつの結果を集めて一覧にする処理では、結果オブジェクトを選びます。例外を発生させるモデルはそのままにして、結果を集める側で例外を受け取り、結果オブジェクトに変えることもできます。
          </p>
          <Hint>
            結果オブジェクトを作るgemもありますが、<code>Data</code> で2つか3つのクラスを定義すれば足ります。同じアプリの中で、似た処理が例外を使ったり結果オブジェクトを使ったりすると、呼び出す側は毎回メソッドの中を読むことになります。どちらで伝えるかを、チームで決めておきます。
          </Hint>
          <Decision
            label="100冊の返却"
            hint="図書館で、返却された100冊のバーコードを続けて読み取り、1冊ずつ返却を記録します。読み取れない本や、貸し出していない本が混ざることがあります。最後に、本ごとの結果を一覧で表示します。失敗をどう伝えますか。"
            options={[
              [
                '例外を発生させ、最初の失敗で止める',
                '30冊目が読み取れないと、残りの70冊は記録されません。担当者は、どこまで記録されたかを調べてからやり直します。この形を選ぶのは、全部がそろわないと意味がない処理のときです。',
                false,
              ],
              [
                '1冊ごとに結果オブジェクトを返し、配列に集める',
                '99冊の返却を記録し、残りの1冊も理由と一緒に一覧へ出せます。本ごとにトランザクションを分けておけば、1冊の失敗で、ほかの本の記録がロールバックされることもありません。データベースに接続できないときは、例外のまま全体を止めます。',
                true,
              ],
            ]}
          />
          <p>
            申し込みを受け付けた後は、受講料を計算します。写真教室の受講料に「高校生以下は無料」という条件を加えたところ、学生の早期申し込みの金額まで変わりました。第36章では、条件分岐の増えたコードを、動作を変えずに書き直す方法を扱います。
          </p>
        </>
      </Reading>
    </>
  )
}
