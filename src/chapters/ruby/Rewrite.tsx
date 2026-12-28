import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import cardCode from '../../../examples/fee/kinds/card.rb?raw'
import delegateCode from '../../../examples/fee/kinds/delegate.rb?raw'
import feeSpec from '../../../examples/fee/fee_spec.rb?raw'
import rubocopConfig from '../../../examples/fee/receipt/.rubocop.yml?raw'
import records from '../../../examples/fee/records.json'
import formTypes from '../../../examples/fee/types/form/sig/fee_form.rbs?raw'
import plainFees from '../../../examples/fee/types/lib/fees.rb?raw'
import steepfile from '../../../examples/fee/types/Steepfile?raw'
import prices from '../../../examples/unit_prices/records.json'
import { Hint, Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion, Shell } from '../../components/code'
import { Panel, usePanel } from '../../components/Lab'
import { Decision, Rows } from '../../components/Workshop'
import { changed, failedFees, uselessLine, type Lint, type Typing } from '../../labs/ruby/rewrite'
import { BookingLab, FeeLab, KindLab, LintLab, TypingLab, useBookings, useFees, useKinds } from './RewriteLab'

export function Rewrite({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const fee = useFees()
  const kind = useKinds()
  const booking = useBookings()
  const [lint, setLint] = useState<Lint>('check')
  const [typing, setTyping] = useState<Typing>('prototype')
  return (
    <>
      <Panel ref={panel}>
        {tab === 0 ? (
          <FeeLab lab={fee} />
        ) : tab === 1 ? (
          <KindLab lab={kind} />
        ) : tab === 2 ? (
          <BookingLab lab={booking} />
        ) : tab === 3 ? (
          <LintLab way={lint} select={setLint} />
        ) : (
          <TypingLab way={typing} select={setTyping} />
        )}
      </Panel>
      <Reading id="36" tab={tab}>
        <>
          <h2>高校生以下を無料にしたら、学生の受講料が変わった</h2>
          <p>
            写真教室の受講料は一般が2,000円、学生が1,000円です。早期に申し込むと受講料が1割引きになり、カメラを借りる人は500円を加えます。金額は教材用の仮の値です。
          </p>
          <p>
            主催者から「高校生以下は受講料を無料にしたい」と依頼があり、条件を加えて公開しました。翌週、早期に申し込んだ学生から「900円のはずなのに、1,800円と表示される」と問い合わせがありました。
          </p>
          {show('最初のコードで計算する', () => fee.play('before'))}
          <p>
            実習の表には、3つの種類に、早期申し込みとカメラのレンタルがあるかどうかを組み合わせた12通りの金額が並んでいます。<code>fee</code> の最初の引数 <code>kind</code> には一般なら <code>"general"</code>、学生なら <code>"student"</code>、高校生以下なら <code>"child"</code> を渡します。一般と学生の8通りは決めた金額と同じです。高校生以下の条件はまだないので、どちらの <code>if</code> でも <code>else</code> に進み、一般と同じ金額になりました。
          </p>
          {show('高校生以下の条件を加える', () => fee.play('added'))}
          <p>
            高校生以下の4通りは決めた金額になりました。代わりに、早期に申し込んだ学生の2通りが違っています。種類を調べる <code>if</code> は早期の場合（3行目）と通常の場合（9行目）の2か所にあります。通常の側には <code>elsif</code> を加えましたが、早期の側では <code>"student"</code> を <code>"child"</code> に書き換えたため、学生の条件がなくなりました。
          </p>
          <p>
            条件の組み合わせごとに金額を書くと、種類や条件が増えるたびに直す場所も増えます。今の金額をテストで確認できるようにしてから、コードの形を変えます。
          </p>
          <h3>今の金額をテストに書く</h3>
          <p>条件の組み合わせと金額を表のように並べます。</p>
          <CodeBlock title="spec/models/fee_spec.rb" lang="rb" code={extractRegion(feeSpec, 'spec')} />
          <p>
            配列の1行から <code>it</code> を1つ作るので、テストは12件になります。<code>each</code> のブロックは1行に並んだ4つの値を <code>kind</code>、<code>early</code>、<code>camera</code>、<code>yen</code> の順に受け取ります。
          </p>
          <p>
            最初のコードで実行すると、高校生以下の4件だけが失敗しました。一般と学生の8件は成功したので、テストに書いた金額は今の動作と同じです。高校生以下の条件を加えたコードでは、次の2件が失敗します。
          </p>
          <Shell title="失敗したテスト" lang="txt" code={failedFees('added')} />
          <p>
            公開する前にこのテストを実行していれば、学生の金額が変わったことに気づけました。条件を加えるときは、変えてはいけない金額のテストを先に用意します。
          </p>
          <h3>無料の場合を先に返す</h3>
          <p>高校生以下の受講料は早期に申し込んでも変わりません。ほかの条件を調べる前に0を返します。</p>
          {show('早めに返す形に変える', () => fee.play('guard'))}
          <p>
            7行目で高校生以下の計算が終わるので、続く行は一般と学生のことだけを考えて読めます。このように、条件に当てはまる場合の結果をメソッドの最初で返す書き方を早期リターンやガード節と呼びます。
          </p>
          <p>
            計算の途中の値にも名前を付けました。<code>rental</code> はレンタルの料金、<code>price</code> は割引する前の受講料です。最初のコードの <code>1800</code> は2,000円の1割引きだと知っている人にしか意味が分かりません。<code>price * 9 / 10</code> と書けば、計算のしかたがコードに残ります。
          </p>
          <h3>種類と金額を表にする</h3>
          <p>種類によって違うのは金額だけで、割引とレンタルの計算は同じです。金額をハッシュにまとめます。</p>
          {show('金額を表にまとめる', () => fee.play('table'))}
          <p>
            種類を調べる <code>if</code> がなくなりました。シニアを1,500円で加えるときも、変えるのはハッシュの1行だけです。
          </p>
          <p>
            <code>fetch</code> を使っているので、表にない種類を渡すと <code>KeyError</code> が発生します。最初のコードでは種類の名前を書き間違えても <code>else</code> に進み、一般の金額になります。
          </p>
          <p>
            種類による違いが値だけなら、ふだんは表にまとめます。計算の手順まで違う場合は、次の節のようにクラスを分けます。
          </p>
          <h3>割引は整数で計算する</h3>
          <p>
            実習のコードで <code>price * 9 / 10</code> を <code>price * 0.9</code> に書き換えて実行してください。早期の金額が <code>1800.0</code> に変わります。小数を掛けた結果は小数を表す <code>Float</code> クラスの値になり、そのまま画面に出すと「1800.0円」と表示されます。RSpecの <code>eq</code> は1800と1800.0を同じ値と判定するので、テストは成功したままです。
          </p>
          <p>
            <code>Float</code> の計算にはわずかな誤差もあります。90円の3割引きは63円ですが、<code>90 * 0.7</code> は <code>62.99999999999999</code> になり、小数点以下を切り捨てると62円です。円の計算は整数の掛け算と割り算で書きます。整数どうしの割り算は小数点以下を切り捨てるので、端数を切り捨ててよいかを主催者に確認します。
          </p>
          <h3>1円未満の単価を保存する</h3>
          <p>
            写真教室で配る資料の印刷代も計算することになりました。用紙は1枚0.7円です。単価を保存するカラムの型を3通りに変え、0.7円の用紙を3件ずつ保存しました。
          </p>
          <Rows
            label="カラムの型と、保存した単価"
            columns={['マイグレーションの書き方', '読み出した単価', '0.7円で検索した結果', '3件の合計']}
            rows={prices.runs.map((r) => [
              // 引数の名前と数字の間では改行しない
              <code key={r.code}>{r.code.replace(/: (?=\d)/g, ':\u00a0')}</code>,
              r.value,
              r.class === 'Integer' ? `${r.found}件（条件も0円になる）` : `${r.found}件`,
              r.sum,
            ])}
          />
          <p>
            <code>float</code> が保存するのは0.7に近い値です。0.7円で検索しても見つからず、合計にも誤差が出ました。<code>decimal</code> は小数を正確に保存する型で、<code>precision</code> に全体の桁数、<code>scale</code> に小数点より後の桁数を指定します。どちらも書かないと、MySQLでは小数点より後が0桁になります。2行目の0.7円はエラーにならず、0円として保存されました。Railsがこの型の値を整数に変えるときに、小数点以下を切り捨てるからです。
          </p>
          <p>
            <code>scale</code> を指定した <code>decimal</code> の値は、Rubyでは <code>BigDecimal</code> として読み込まれます。小数を正確に計算するクラスなので、先ほどの3割引きも <code>90 * BigDecimal("0.7")</code> と書けば63円になります。1円未満の端数をどこで処理するかは、第58章の請求書で決めます。円だけを保存するカラムは整数のままで構いません。
          </p>
          <Decision
            label="送料の計算"
            hint="通販の送料を計算するメソッドは、会員かどうか、5,000円以上かどうか、冷蔵かどうかで if が3段に重なり、テストはありません。ここに「離島は300円を加える」という条件が増えます。最初に何をしますか。"
            options={[
              [
                '離島の条件を加え、離島の注文を画面で確認する',
                '離島の送料が正しくなったことは分かります。ほかの注文の送料が変わっていないかは確認していないので、変わっていれば、請求した後の問い合わせで気づくことになります。',
                false,
              ],
              [
                '今の送料を、条件の組み合わせごとにテストへ書く',
                '条件は3つなので、8通りをすべて書けます。その後で離島の条件を加えれば、ほかの送料が変わったときにテストが失敗します。if の重なりを整理するときにも同じテストを使えます。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>受付票の持ち物が空欄になった</h2>
          <p>
            写真教室の当日、高校生以下の参加者が生徒手帳を持ってきませんでした。年齢を確認するため、受付票の「持ち物」に書いておく予定でしたが、その欄は空欄でした。
          </p>
          {show('高校生以下の受付票を作る', () => kind.play('cases'))}
          <p>
            12行目の <code>document</code> が <code>nil</code> を返しています。<code>case</code> はどの <code>when</code> にも当てはまらないと <code>nil</code> を返すので、例外は発生せず、持ち物は空欄のまま表示されました。
          </p>
          <p>
            種類によって変わる値は、受講料のハッシュ、<code>label</code>、<code>document</code> の3か所に分かれています。高校生以下を加えたとき、<code>document</code> だけを忘れました。種類を加える前に、すでにある種類の名前で検索すると、直す場所を一覧できます。
          </p>
          <Shell title="種類ごとの値を書いた場所を探す" code={`git grep -n '"student"' app lib`} />
          <h3>種類ごとに1つにまとめる</h3>
          <p>3か所に分かれた値を種類ごとに1つのオブジェクトへまとめます。</p>
          {show('種類ごとのオブジェクトに変える', () => kind.play('table'))}
          <p>
            高校生以下の持ち物を書き忘れたので、9行目で <code>ArgumentError</code> が発生しました。<code>missing keyword: :document</code> は、必須の <code>document</code> を渡していないという意味です。<code>KINDS</code> はファイルを読み込むときに作られます。本番環境では起動するときにまとめて読み込むので、受付票を開く人が出る前に気づけます。
          </p>
          <p>
            10行目の <code>price: 0</code> の後に <code>, document: "生徒手帳"</code> を加えて実行すると、受付票に持ち物が表示されます。
          </p>
          <h3>計算の手順が違う種類を加える</h3>
          <p>
            団体の申し込みも受け付けることになりました。団体は10人まで12,000円で、早期申し込みの割引はありません。人数を掛けて割り引く個人とは、計算の手順が違います。<code>fee</code> の中に団体の <code>if</code> を加えず、手順ごとにクラスを分けます。
          </p>
          {show('団体のクラスを加える', () => kind.play('classes'))}
          <p>
            16行目は3回とも同じ <code>kind.fee(10, early: true)</code> です。実習の「実行されたメソッド」を見ると、一般と学生では <code>Personal</code>、団体では <code>Group</code> の <code>fee</code> が実行されています。このように、同じ呼び出し方で、オブジェクトのクラスごとに違う処理が実行されることをポリモーフィズムと呼びます。
          </p>
          <p>
            <code>Group</code> の <code>fee</code> は人数も早期申し込みも使いません。それでも引数をそろえておくと、呼び出す側は団体かどうかを調べずに済みます。種類を増やしても、16行目は変わりません。計算の手順ごとにオブジェクトを分け、使う側で入れ替えられるようにするこの設計は、ストラテジーパターンと呼ばれます。
          </p>
          <h3>変更する場所の数を比べる</h3>
          <p>
            受講料、名前、持ち物を3つの方法で書き、「シニア」という種類を加える変更と、「名札の色」という項目を加える変更をそれぞれ行いました。場所と行の数は <code>git diff</code> の結果から数えています。
          </p>
          <Rows
            label="変更した場所と行の数"
            columns={['書き方', '種類を1つ増やす', '項目を1つ増やす', '書き忘れたとき']}
            rows={[
              ['値ごとに case を書く', changed('more_kinds', 'cases'), changed('more_items', 'cases'), 'nil になり、空欄で表示される'],
              ['種類ごとの表にする', changed('more_kinds', 'table'), changed('more_items', 'table'), '読み込むときに例外が発生する'],
              ['種類ごとのクラスにする', changed('more_kinds', 'classes'), changed('more_items', 'classes'), '呼び出したときに例外が発生する'],
            ]}
          />
          <p>
            <code>case</code> は種類を増やすと3か所、クラスは項目を増やすと3か所を変更します。表はどちらを増やしても、変更するのは近くにある数行です。ただし、団体のような計算の手順の違いは表に書けません。
          </p>
          <p>
            値だけが違うなら表、計算の手順が違うならクラスを選びます。<code>case</code> が1か所だけで、種類もほとんど増えないなら <code>case</code> のまま残します。クラスに分けると、1か所で読めた処理が複数のクラスに分かれるからです。
          </p>
          <Decision
            label="駐車場の料金"
            hint="駐車場のアプリでは、1時間の料金と、案内する区画の名前を、普通車、バイク、大型車でそれぞれ case に分けています。来月から電気自動車が加わり、料金と区画だけが違います。どうまとめますか。"
            options={[
              [
                '料金と区画を持つ、種類ごとの表にまとめる',
                '電気自動車は表に1件加えれば始められ、区画を書き忘れると、読み込むときに例外が発生します。時間に料金を掛ける計算は今までどおり1か所に残ります。',
                true,
              ],
              [
                '種類ごとにクラスを作り、それぞれに料金を計算するメソッドを書く',
                '「電気自動車は充電した量でも料金が変わる」のように手順が違うなら、この形を選びます。今の違いは値だけなので、同じ計算を4つのクラスに書くことになります。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>種類を変えたら、カメラのレンタルが「なし」になった</h2>
          <p>
            学生として申し込んだ青木さんから「卒業したので、一般に変えてください」と連絡がありました。種類を変えて受付票を作り直すと、申し込んであったカメラのレンタルが「なし」になっていました。
          </p>
          <p>
            このアプリでは学生の予約を、<code>Booking</code> を継承した <code>StudentBooking</code> クラスで表していました。同じ変更をもう一度行い、原因を調べます。4行目では <code>name</code> と <code>camera</code> の値を2つのインスタンス変数に順に代入しています。
          </p>
          {show('継承したクラスから作り直す', () => booking.play('inherit'))}
          <p>
            Rubyのオブジェクトは作った後で別のクラスに変えられません。そこで <code>Booking</code> のオブジェクトを作り直しましたが、カメラのレンタルを渡し忘れ、「あり」が「なし」に変わりました。予約の項目が増えるほど、渡し忘れは起きやすくなります。
          </p>
          <h3>種類のオブジェクトを予約に持たせる</h3>
          <p>
            種類ごとに違う値は前の節と同じように <code>Kind</code> のオブジェクトにまとめます。予約にはそのうちの1つを持たせます。
          </p>
          {show('種類のオブジェクトだけを入れ替える', () => booking.play('delegate'))}
          <p>
            今度の予約は種類のオブジェクトを <code>kind</code> に持っています。<code>attr_accessor</code> は値を返す <code>kind</code> と値を入れ替える <code>kind=</code> の両方を定義します。種類だけを入れ替えたので、名前もレンタルも変わりません。
          </p>
          <p>
            <code>Booking</code> の <code>document</code> は <code>kind</code> の <code>document</code> を呼び出し、その戻り値を返します。このように、ほかのオブジェクトのメソッドを呼び出して処理を任せることを委譲と呼びます。後から変わることがある違いは、継承ではなく委譲で表します。
          </p>
          <h3>Railsのdelegateで定義する</h3>
          <p>Railsでは処理を任せるだけのメソッドを <code>delegate</code> でまとめて定義できます。</p>
          <CodeBlock title="app/models/booking.rb" lang="rb" code={extractRegion(delegateCode, 'booking')} />
          <Rows
            label="委譲した document を呼び出した結果"
            columns={['kind の値', '結果']}
            rows={[
              ['学生の Kind', records.delegate[0]],
              ['nil', records.delegate[1]],
              ['nil（allow_nil: true を付けた場合）', records.delegate[2]],
            ]}
          />
          <p>
            <code>kind</code> が <code>nil</code> なら <code>ActiveSupport::DelegationError</code>（Rails 7.1までは <code>Module::DelegationError</code>）が発生し、どのメソッドを呼び出そうとしたかがメッセージに出ます。<code>allow_nil: true</code> を付けると <code>nil</code> が返りますが、受付票の持ち物のように、空欄になって困る項目には付けません。
          </p>
          <p>種類ごとに保存する項目まで違うときの、テーブルとモデルの分け方は第44章で扱います。</p>
          <h3>画面に表示する処理を分ける</h3>
          <p>
            受付の画面には「青木 葵 さん（学生、カメラあり）」のように表示します。この書式を <code>Booking</code> に書くと、予約を保存する処理やCSVの出力では使わないメソッドが、モデルに増えていきます。
          </p>
          {show('表示用のクラスに分ける', () => booking.play('card'))}
          <p>
            <code>BookingCard</code> は渡された予約から、画面に表示する文字列だけを作ります。元の <code>booking</code> の名前は変わらないので、CSVに「さん」が付くことはありません。
          </p>
          <p>
            画面には元の値をそのまま表示する項目もあります。Rubyの標準ライブラリの <code>SimpleDelegator</code> を継承すると、書いていないメソッドの呼び出しは、<code>new</code> に渡したオブジェクトへ委譲されます。
          </p>
          <CodeBlock title="app/decorators/booking_card.rb" lang="rb" code={extractRegion(cardCode, 'card')} />
          <p>
            <code>kind</code> と <code>camera</code> はどちらも元の予約のメソッドです。<code>name</code> の中の <code>super</code> も元の予約の <code>name</code> を呼び出します。このように、元のオブジェクトを変えずに外側のオブジェクトで処理を加える設計を、デコレーターパターンと呼びます。
          </p>
          <h3>ヘルパーメソッドやgemを使う場合</h3>
          <p>
            文字列を1つ作るだけなら、第12章のヘルパーメソッドで足ります。ヘルパーメソッドはデフォルトの設定ではどのビューからでも呼び出せるので、増えると名前が重なりやすくなります。1種類のデータに使うメソッドが増えてきたら、クラスに分けます。
          </p>
          <p>
            既存のアプリではDraperやActiveDecoratorというgemを使っていることがあります。Draperではモデルをラップするクラスを、ActiveDecoratorではビューに渡したモデルへ自動で追加されるモジュールを書きます。HTMLもクラスと組にして使い回し、単独でテストしたいときは、ViewComponentというgemを使う方法もあります。
          </p>
          <Decision
            label="見積書の宛名"
            hint="工具のレンタルのアプリで、見積書の宛名に、会社名なら「御中」、個人名なら「様」を付けて表示します。使うのは見積書の画面だけで、メールとCSVでは元の名前を使います。どこに書きますか。"
            options={[
              [
                '顧客のモデルの name が、「御中」や「様」を付けた名前を返すように変える',
                '見積書だけでなく、メールとCSVの名前にも付きます。元の名前が必要な場所を探し、すべて直すことになります。',
                false,
              ],
              [
                'ヘルパーメソッドを1つ作り、見積書の画面で呼び出す',
                '顧客の名前は変わらず、メールとCSVはそのままです。見積書に表示する項目の処理が増えてきたら、見積書用のクラスに移します。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>領収書にカメラのレンタルが書かれていなかった</h2>
          <p>
            参加者から「カメラのレンタルも支払ったのに、領収書に書かれていない」と問い合わせがありました。領収書の文言は <code>Receipt</code> の <code>text</code> で作っています。公開する前のレビューでは誰も気づきませんでした。
          </p>
          <p>
            RuboCopはRubyのコードを読み、決めたルールに合わない行を指摘するツールです。Rails 7.2からは <code>rails new</code> で作ったアプリに初めから入っています。アプリのフォルダで <code>bin/rubocop</code> を実行します。
          </p>
          {show('RuboCop で調べる', () => setLint('check'))}
          <p>5件の指摘のうち、種類が <code>W</code> の5行目が今回の不具合です。</p>
          <div className="rb-wrap">
            <Shell title="5行目の指摘" lang="txt" code={uselessLine} />
          </div>
          <p>
            最初の行には、ファイル、行、列、指摘の種類、ルールの名前、内容が並んでいます。<code>W</code> は警告（warning）で、間違いの可能性がある書き方です。<code>C</code> は書き方の統一（convention）に関する指摘です。<code>Useless assignment to variable - rental</code> は、変数 <code>rental</code> に入れた値がどこでも使われていないという意味です。6行目の文字列に <code>rental</code> を入れ忘れていました。
          </p>
          <p>このように、コードを実行せずに読んで調べることを静的解析と呼びます。</p>
          <h3>調べるルールを設定する</h3>
          <p>ルールは <code>.rubocop.yml</code> で選びます。</p>
          <CodeBlock title=".rubocop.yml" lang="yml" code={rubocopConfig.trimEnd()} />
          <p>
            1行目は、Railsが用意したルールの一覧 <code>rubocop-rails-omakase</code> を読み込みます。この一覧はインデントや引用符のような書式のルールが中心で、使っていない変数を見つける <code>Lint/UselessAssignment</code> は有効になっていません。ここでは2つのルールを加えました。名前が <code>Lint</code> で始まるルールは、間違いの可能性がある書き方を調べます。
          </p>
          <h3>自動修正で消えた警告</h3>
          <p>
            <code>[Correctable]</code> が付いた指摘は、RuboCopがコードを書き換えて直せます。
          </p>
          {show('-a で自動修正する', () => setLint('safe'))}
          <p>
            4件が直り、警告も消えました。ところが、差分を見ると <code>rental =</code> だけが削除され、文字列は残っています。領収書にレンタルが書かれない不具合は直っていません。テストは早期申し込みの文言だけを調べているので、成功したままです。
          </p>
          <p>
            RuboCopに分かるのは、変数が使われていないことまでです。使い忘れたのか、不要な行なのかは、人がコードを読んで判断します。<code>Lint</code> の指摘は <code>-a</code> を実行する前に1件ずつ読みます。
          </p>
          {show('-A で自動修正する', () => setLint('all'))}
          <p>
            <code>-A</code> は動作が変わる可能性のある修正も行います。1行目に <code># frozen_string_literal: true</code> が加わり、第34章と同じように、<code>{'<<'}</code> で文字列を書き換える行で <code>FrozenError</code> が発生しました。テストがなければ、領収書を開いた参加者の画面で初めて気づきます。
          </p>
          <h3>指摘を直す順番</h3>
          <ol>
            <li>
              <code>bin/rubocop</code> を実行し、<code>Lint</code> の指摘を1件ずつ読む。不具合なら、失敗するテストを書いてから手で直す
            </li>
            <li>
              <code>bin/rubocop -a</code> で書式の指摘をまとめて直し、差分を読んでテストを実行する
            </li>
            <li>
              動作が変わる可能性のあるルールは、<code>bin/rubocop -A --only Style/FrozenStringLiteralComment</code> のように1つずつ直し、そのたびにテストを実行する
            </li>
          </ol>
          {show('指摘を読んで直す', () => setLint('fixed'))}
          <p>
            領収書にレンタルの文言が加わり、それを確認するテストも増えて2件になりました。<code>+=</code> は新しい文字列を作るので、変更できない文字列でも例外は発生しません。
          </p>
          <h3>既存のアプリに加える</h3>
          <p>
            長く使っているアプリでルールを増やすと、指摘が数千件になることがあります。今ある指摘を記録しておけば、新しく書いたファイルの指摘だけを表示できます。
          </p>
          {show('今の指摘を todo に記録する', () => setLint('todo'))}
          <p>
            <code>.rubocop_todo.yml</code> が作られ、<code>.rubocop.yml</code> にはこのファイルを読み込む設定が加わりました。<code>Exclude</code> に書かれたファイルでは、そのルールを調べません。<code>receipt.rb</code> の不具合は残っていますが、指摘は0件です。
          </p>
          <p>
            指摘されたファイルが15を超えるルールには、除外の代わりに <code>Enabled: false</code> が書かれ、新しいファイルも調べなくなります。ファイルの多いアプリでは <code>--no-exclude-limit</code> を付けて実行し、どのルールもファイルごとに除外します。
          </p>
          <p>
            除外はファイルごとなので、同じファイルに後から書いた間違いも指摘されません。todo は、<code>Lint</code> のルールから1つずつ項目を消し、出てきた指摘を直して減らします。
          </p>
          <p>
            <code>Style/StringLiterals</code> は、すべてのファイルが同じ引用符で書かれていたため、除外の代わりに <code>single_quotes</code> が設定されました。このままでは二重引用符で書いた新しいコードのほうが指摘されます。チームのルールと逆の設定になっていたら、その項目を消して <code>-a</code> で直します。
          </p>
          <h3>チームのルールを変える</h3>
          <p>
            ルールを増やすときは、間違いを見つける <code>Lint</code> から加えます。引用符や空白は、どちらの書き方でも動作が同じなので、Railsが用意した設定に合わせ、話し合う時間を減らします。
          </p>
          <p>
            自動修正は機能の変更とは別のPRにします。同じPRに入れると、動作を変えた数行が、書式を直した数百行に紛れて見落とされます。1か所だけルールに合わない書き方が必要なら、その行の最後に <code># rubocop:disable</code> とルールの名前、理由を書きます。
          </p>
          <p>
            Rails 8.1で作ったアプリでは、<code>config/ci.rb</code> とGitHub Actionsの設定に <code>bin/rubocop</code> が入っています。指摘が残っているPRはCIが失敗するので、レビューする人は書式ではなく動作を確認できます。
          </p>
          <Decision
            label="大量の自動修正"
            hint="5年使っている病院の予約アプリに RuboCop を入れ、bin/rubocop -A を実行すると、240ファイルが変わりました。テストは全体の4割の画面にしかありませんが、すべて成功しています。このPRをどうしますか。"
            options={[
              [
                'テストが成功したので、このままマージする',
                'テストのない6割の画面では、FrozenError のような例外が出るかどうかを確認していません。公開した後に不具合が見つかると、240ファイルの差分から原因を探すことになります。',
                false,
              ],
              [
                '元に戻し、-a で直した書式だけのPRを先に出す',
                '書式だけの差分なら、動作が変わっていないことを確認しやすくなります。残った指摘は todo に記録し、動作が変わる可能性のある修正は、ルールごとにテストを足しながら進めます。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>種類に「シニア」を選ぶと500エラーになった</h2>
          <p>
            主催者向けの見積もり画面で種類に「シニア」を選ぶと、500エラーになりました。ログには <code>undefined method 'fee' for nil</code> と出ています。受講料を計算するコードは次のとおりです。
          </p>
          <CodeBlock title="lib/fees.rb" lang="rb" code={plainFees.trimEnd()} />
          <p>
            「シニア」は <code>KINDS</code> にないので、<code>search</code> は <code>nil</code> を返します。<code>total</code> はその戻り値に対して <code>fee</code> を呼び出していました。このような間違いを動かす前に見つける方法を試します。
          </p>
          <h3>型のひな形で調べる</h3>
          <p>
            Rubyは、どのクラスの値が渡されたかを前もって調べません。値にないメソッドを呼び出した行で、初めて例外が発生します。RBSは、それぞれのメソッドが受け取る値と返す値のクラスを、Rubyのコードとは別のファイルに書く言語です。<code>bundle exec rbs prototype rb lib/fees.rb</code> を実行すると、コードからひな形を作れます。
          </p>
          <p>
            ひな形を <code>sig/fees.rbs</code> に保存し、Steepで調べます。SteepはRBSとRubyのコードを比べ、合わない所を指摘する静的解析のツールです。
          </p>
          {show('型のひな形だけで調べる', () => setTyping('prototype'))}
          <p>
            Steepは「No type error detected」と出力しましたが、動かすと <code>NoMethodError</code> が発生します。ひな形の <code>untyped</code> はクラスを決めていないという意味です。Steepは <code>untyped</code> の値の使い方を調べないので、間違いがあっても指摘しません。
          </p>
          <h3>nil になることがある戻り値</h3>
          <p>
            名前は <code>String</code>、人数は <code>Integer</code> と書き、<code>search</code> の戻り値を <code>Kind?</code> にします。最後の <code>?</code> は、<code>nil</code> を返すこともあるという意味です。
          </p>
          {show('引数と戻り値の型を書く', () => setTyping('typed'))}
          <p>
            Rubyのコードは変えていないのに、<code>search(name).fee(people)</code> の行が指摘されました。<code>(::Kind | nil)</code> は「<code>Kind</code> か <code>nil</code>」という意味です。<code>nil</code> には <code>fee</code> がないので、<code>search</code> の戻り値にそのまま <code>fee</code> を呼び出せないことを示しています。テストに「シニア」の例がなくても、この間違いは見つかります。
          </p>
          {show('nil の場合の処理を書く', () => setTyping('handled'))}
          <p>
            <code>nil</code> なら例外を発生させる行を加えると、指摘はなくなりました。Steepは、その後の行では <code>kind</code> が <code>nil</code> ではないと判断します。動かしたときのメッセージからは、どの種類が見つからなかったかも分かります。
          </p>
          <h3>文字列のまま渡された人数</h3>
          <p>
            見積もり画面では種類と人数をフォームに入力します。フォームから届く値は文字列です。第32章の検索条件はRailsが整数に変換しましたが、自分で書いたクラスに渡した値は変換されません。
          </p>
          {show('フォームの値をそのまま渡す', () => setTyping('form'))}
          <p>
            一般の3人なら6,000円のはずが、「3」が2,000個並んだ文字列になりました。<code>Kind</code> の <code>fee</code> は <code>people * price</code> を計算します。文字列に整数を掛けると、その回数だけ繰り返した文字列になるので、例外は発生しません。
          </p>
          <p>フォームの値を受け取るクラスの型は、次のように書きました。</p>
          <CodeBlock title="sig/fee_form.rbs" lang="rbs" code={formTypes.trimEnd()} />
          <p>
            <code>Hash[String, String]</code> は、キーも値も文字列のハッシュです。Steepは <code>String</code> の値を <code>Integer</code> の引数に渡していると指摘しました。
          </p>
          {show('整数に変換してから渡す', () => setTyping('converted'))}
          <p>
            第35章で使った <code>Integer</code> で変換すると、指摘がなくなり、金額も6,000円になりました。「3人」のような文字列が届いたときは、計算する前に <code>ArgumentError</code> が発生します。
          </p>
          <h3>型では見つからない間違い</h3>
          <p>
            Steepが調べるのは値のクラスです。人数がマイナスになることや、割引の計算が間違っていることは分かりません。「シニア」という種類があるかどうかも、実行したときの値で決まります。型を書いた後も、金額のテストとフォームのバリデーションは必要です。
          </p>
          <p>
            初めの設定では指摘されない <code>nil</code> もあります。ハッシュの <code>[ ]</code> はキーがなければ <code>nil</code> を返しますが、RBSの定義では値がある前提になっているため、Steepは指摘しません。
          </p>
          <h3>どこから型を書くか</h3>
          <p>
            アプリ全体に型を書くには、Railsのモデルのカラムや関連付け、使っているgemの型も必要です。gemの型は <code>rbs collection</code> というコマンドで集められますが、すべてのgemにあるわけではありません。
          </p>
          <p>
            始めるなら、お金の計算のように、間違えたときの影響が大きく、Railsの機能を使わないクラスを選びます。Steepが調べるのは、<code>Steepfile</code> の <code>check</code> に書いたフォルダだけです。
          </p>
          <CodeBlock title="Steepfile" lang="rb" code={steepfile.trimEnd()} />
          <p>
            <code>target</code> の中に <code>implicitly_returns_nil!</code> を書き加えると、ハッシュの <code>[ ]</code> が返す <code>nil</code> も調べます。フォームの例では <code>params["name"]</code> が指摘されました。キーが必ずあるはずなら <code>params.fetch("name")</code> に直します。
          </p>
          <p>
            型を書いたフォルダはCIでも <code>steep check</code> で調べます。調べないと、コードだけが変わり、型は古いまま残ります。
          </p>
          <Hint>
            第34章の <code>Data</code> を使うクラスは、<code>{'class Kind < Data.define(:name, :price)'}</code> のように継承して書きます。<code>Kind = Data.define(…)</code> と書くと、Steepは <code>Kind</code> の型を正しく判断できません。
          </Hint>
          <h3>Sorbet との違い</h3>
          <p>Rubyの型を調べるツールにはSorbetもあります。</p>
          <Rows
            label="Steep と Sorbet"
            columns={['比べる点', 'RBSとSteep', 'Sorbet']}
            rows={[
              ['型を書く場所', 'Rubyのコードとは別の .rbs ファイル', 'Rubyのコードの中の sig { … }'],
              ['実行する前', 'steep check で調べる', 'srb tc で調べる'],
              ['アプリの実行中', '調べない', '引数と戻り値を調べ、型が違えば例外を発生させる'],
            ]}
          />
          <p>
            Sorbetはアプリの実行中にも間違いに気づける代わりに、型を間違えて書くと、動いていた処理が例外で止まることがあります。すでに使っているツールがあるアプリでは、それに合わせます。新しく試すなら、アプリの動作に影響しないRBSとSteepを、1つのフォルダから始めます。
          </p>
          <Decision
            label="在庫の型"
            hint="倉庫のアプリで、在庫の引き当てを計算するクラスに、nil の呼び出しによる不具合が続いています。アプリには600個のRubyのファイルがあり、型はまだありません。どこから始めますか。"
            options={[
              [
                '在庫の引き当てのクラスだけに型を書き、CIで調べる',
                '不具合の多い場所から、nil を返すことがあるメソッドを見つけられます。型を直す手間も1つのフォルダで済むので、続けられるかどうかをチームで判断できます。',
                true,
              ],
              [
                '600ファイルすべてのひな形を rbs prototype で作る',
                '.rbs のファイルはそろいますが、中身は untyped ばかりなので、在庫の間違いは見つかりません。どのメソッドの型を書き終えたのかも分かりにくくなります。',
                false,
              ],
            ]}
          />
          <h3>第6部で書けるようになったこと</h3>
          <p>
            第6部では、配列とハッシュの集計、値を表すクラス、失敗の伝え方、条件分岐の整理を、業務のルールを例に試しました。どれも短いテストを書けば、画面を開かずに結果を確認できます。
          </p>
          <p>
            第7部では天体観測会にも定員を設け、募集ページに残席数を表示します。名簿の人数は予約中のレコードを数えれば分かりました。では、キャンセルした人がいるイベントの残席数は、どのように計算すればよいでしょうか。
          </p>
        </>
      </Reading>
    </>
  )
}
