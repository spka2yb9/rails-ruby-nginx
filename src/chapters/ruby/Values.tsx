import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import records from '../../../examples/period/records.json'
import event from '../../../examples/period/event.rb?raw'
import period from '../../../examples/period/period.rb?raw'
import { Hint, Reading } from '../../components/Lesson'
import { CodeBlock, Shell, extractRegion } from '../../components/code'
import { Panel, usePanel } from '../../components/Lab'
import { Decision, Rows } from '../../components/Workshop'
import type { Find } from '../../labs/ruby/finding'
import {
  DurationLab,
  EqualityLab,
  FindLab,
  FrozenLab,
  OverlapLab,
  useDurations,
  useEquality,
  useFrozen,
  useOverlaps,
} from './ValuesLab'

export function Values({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const duration = useDurations()
  const equality = useEquality()
  const overlap = useOverlaps()
  const frozen = useFrozen()
  const [find, setFind] = useState<Find>('closed')
  return (
    <>
      <Panel ref={panel}>
        {tab === 0 ? (
          <DurationLab lab={duration} />
        ) : tab === 1 ? (
          <EqualityLab lab={equality} />
        ) : tab === 2 ? (
          <OverlapLab lab={overlap} />
        ) : tab === 3 ? (
          <FrozenLab lab={frozen} />
        ) : (
          <FindLab find={find} select={setFind} />
        )}
      </Panel>
      <Reading id="34" tab={tab}>
        <>
          <h2>開催時間が「-2時間」と表示された</h2>
          <p>
            当日の名簿に開催時間を載せるため、担当者は開始時刻と終了時刻を受け取り、時間数を文字列で返すメソッド <code>duration</code> を書きました。天体観測会は19時から21時までなので、「開催時間 2時間」と表示されるはずです。実習の <code>at(19)</code> は2027年8月21日19時の時刻を返すメソッドで、この章の実習だけで使います。
          </p>
          {show('順番で渡す', () => duration.play('position'))}
          <p>
            表示されたのは「開催時間 -2時間」です。実習の「受け取った starts_at」には21:00、「受け取った ends_at」には19:00が入っています。8行目で2つの引数を逆に渡したためです。<code>duration</code> は時刻どうしを引いて秒数を求め、3600で割って時間に直しています。どちらも時刻なので、逆に渡しても計算は最後まで進み、例外は発生しません。
          </p>
          <h3>名前を付けて渡す</h3>
          <p>
            メソッドを定義するときに引数の名前の後ろにコロンを付けると、呼び出す側も <code>starts_at:</code> のように名前を付けて渡します。第16章の <code>change!</code> でも使ったキーワード引数です。
          </p>
          {show('名前を付けて渡す', () => duration.play('keyword'))}
          <p>
            終了時刻を先に書いても、同じ名前の引数に入るので2時間と表示されました。呼び出す行を読むだけで、どちらが終了時刻かも分かります。
          </p>
          <p>続けて、終了時刻を渡し忘れた場合を試します。</p>
          {show('ends_at を渡さない', () => duration.play('omitted'))}
          <p>
            <code>missing keyword: :ends_at</code> という <code>ArgumentError</code> が発生しました。例外の行番号はメソッドを定義した1行目ですが、直すのは呼び出した6行目です。<code>duration(at(19), at(21))</code> のように名前を付けずに渡した場合も <code>ArgumentError</code> になります。
          </p>
          <p>省略できる引数にしたいときは、コロンの後ろにデフォルト値を書きます。</p>
          {show('デフォルト値を付ける', () => duration.play('fallback'))}
          <p>
            <code>ends_at:</code> を省略すると、開始の7,200秒後、つまり2時間後が使われます。その代わり、渡し忘れても例外は発生しません。1時間の教室で終了時刻を渡し忘れても「2時間」と表示され、間違いに気づけなくなります。デフォルト値は、省略したときの値が誰にとっても明らかな引数にだけ付けます。
          </p>
          <h3>値が逆のまま渡される</h3>
          <p>キーワード引数で防げるのは、引数の順番の間違いだけです。</p>
          {show('値を逆にして渡す', () => duration.play('swapped'))}
          <p>
            名前は正しく書いてありますが、<code>starts_at:</code> に21時を渡したので、また「-2時間」と表示されました。時刻の前後が正しいかどうかは、2つの値を比べないと分かりません。2つの時刻はいつも一緒に使うので、1つのオブジェクトにまとめ、作るときに前後を確認することにします。
          </p>
          <h3>Struct と Data でまとめる</h3>
          <p>
            名前の付いた値をまとめるクラスはRubyの <code>Struct</code> で作れます。ここでも終了時刻を渡し忘れた場合を試します。
          </p>
          {show('Struct でまとめる', () => duration.play('struct'))}
          <p>
            <code>Struct.new(:starts_at, :ends_at)</code> は2つの値を持つクラスを作ります。そのクラスを <code>Period</code> という定数に入れたので、<code>Period.new</code> でオブジェクトを作り、<code>period.starts_at</code> で値を読み出せます。
          </p>
          <p>
            ところが、終了時刻を渡さなくても3行目では止まらず、<code>ends_at</code> は <code>nil</code> になりました。例外が発生したのは引き算をした5行目です。実際のアプリでは、オブジェクトを作る場所と計算する場所が別のファイルになることも多く、<code>nil</code> が入った場所を探すのに時間がかかります。
          </p>
          {show('Data に変える', () => duration.play('data'))}
          <p>
            <code>Data.define</code> に変えると、値が足りない3行目で <code>ArgumentError</code> が発生しました。<code>Data</code> はRuby 3.2で追加されたクラスです。すべての値を渡さないと作れず、作った後は値を変えられません。<code>Period.new(starts_at: at(19), ends_at: at(21))</code> のように名前を付けて渡すこともできます。
          </p>
          <h3>作るときに前後を確認する</h3>
          <p>
            <code>Data.define</code> にブロックを渡すと、その中で定義したメソッドが <code>Period</code> に追加されます。
          </p>
          {show('作るときに確認する', () => duration.play('checked'))}
          <p>
            <code>initialize</code> は <code>new</code> の中で呼び出されるメソッドです。終了が開始以前なら <code>raise</code> で例外を発生させ、そうでなければ <code>super</code> で <code>Data</code> の処理に進みます。<code>Data</code> の <code>new</code> は順番で渡した値にも名前を付けて <code>initialize</code> に渡します。そのため、2行目の <code>initialize</code> はキーワード引数で受け取っています。
          </p>
          <p>
            正しい順番で渡した12行目は2.0と表示され、逆に渡した13行目では「終了が開始以前です」という例外で止まりました。9行目の <code>def hours = …</code> は、1行で終わるメソッドを <code>end</code> なしで書く形です。
          </p>
          <p>
            これで、前後が逆の <code>Period</code> は作れなくなりました。<code>Period</code> を受け取るメソッドは、時刻の前後をもう一度調べる必要がありません。時間数を計算する <code>hours</code> も <code>Period</code> に入れたので、画面ごとに3600で割る計算を書かずに済みます。
          </p>
          <Rows
            label="値の渡し方の選び方"
            columns={['渡す値', '書き方']}
            rows={[
              ['1つだけ。または、順番を間違えようがない', '順番で渡す'],
              ['同じ種類の値が2つ以上ある。true や false を渡す', 'キーワード引数'],
              ['いつも一緒に渡し、組み合わせにルールがある', 'Data でまとめる'],
            ]}
          />
          <Decision
            label="棚から棚への移動"
            hint="倉庫のアプリに、商品を別の棚へ移す move(item, from, to, 3) というメソッドがあります。from と to はどちらも棚の番号です。逆に渡してしまい、別の棚の在庫を減らす不具合が起きました。どう修正しますか。"
            options={[
              [
                'メソッドの最初で、from が A で始まるかを調べる',
                '今回の間違いは見つかりますが、B-4からA-1へ戻す移動もできなくなります。棚の番号の付け方が変わると、この条件も直す必要があります。',
                false,
              ],
              [
                'move(item, from: "A-1", to: "B-4", quantity: 3) と呼び出すように、キーワード引数にする',
                '呼び出す行を読めば、どの棚からどの棚へ何個移すかが分かり、順番の間違いがなくなります。同じ棚を両方に渡した場合や、在庫が足りない場合は、メソッドの中で別に確認します。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>同じ時間帯のイベントが2つに分かれた</h2>
          <p>
            イベント一覧を時間帯ごとにまとめて表示することになりました。天体観測会も、別の会場で開催する「星座を探す会」も、19時から21時までです。ところが、<code>group_by</code> で時間帯ごとにまとめると2つに分かれました。担当者が書いた <code>Period</code> は <code>Data</code> ではなく、<code>class</code> で定義した通常のクラスでした。
          </p>
          <p>
            実習の <code>a</code> と <code>b</code> はどちらも19時から21時までの <code>Period</code> です。この2つを6つの方法で比べます。
          </p>
          {show('通常のクラスで比べる', () => equality.play('plain'))}
          <p>
            コードの2行目にある <code>attr_reader</code> はインスタンス変数を返すメソッドを定義します。<code>attr_reader :starts_at</code> と書くと、<code>def starts_at = @starts_at</code> と同じメソッドができます。
          </p>
          <p>
            6つの結果はどれも <code>a</code> と <code>b</code> を別の値として扱っています。<code>==</code> を定義していないクラスでは、<code>==</code> は第30章で使った <code>equal?</code> と同じように、同じオブジェクトかどうかを調べるからです。<code>Period.new</code> を2回呼び出すと、中の時刻が同じでも別のオブジェクトになります。
          </p>
          <h3>== を定義する</h3>
          <p>
            開始時刻と終了時刻がどちらも同じなら <code>true</code> を返すように、<code>==</code> を定義します。
          </p>
          {show('== を定義する', () => equality.play('equal'))}
          <p>
            <code>other.is_a?(Period)</code> は、比べる相手が <code>Period</code> かどうかを調べます。この行がないと、<code>a == nil</code> を実行したときに <code>nil</code> の <code>starts_at</code> を呼び出し、例外が発生します。
          </p>
          <p>
            <code>a == b</code> は <code>true</code> になりましたが、<code>uniq</code> の結果は2のままで、ハッシュのキーとしても見つかりません。第33章で調べたように、ハッシュはハッシュ値を使ってキーの場所を決めます。同じキーかどうかも <code>==</code> ではなく <code>eql?</code> で判断します。<code>uniq</code> と <code>group_by</code> も、ハッシュ値と <code>eql?</code> で値を区別します。
          </p>
          {show('eql? と hash も定義する', () => equality.play('hash'))}
          <p>
            <code>equal?</code> を除く5つの結果が、同じ値として扱うものに変わりました。<code>alias eql? ==</code> は、<code>==</code> に <code>eql?</code> という別の名前を付けます。<code>hash</code> は2つの時刻を配列に入れ、その配列のハッシュ値を返します。配列のハッシュ値は要素の値から計算されるので、時刻が同じなら同じ整数になります。
          </p>
          <p>
            <code>eql?</code> が <code>true</code> になる2つのオブジェクトは、<code>hash</code> も同じ整数を返さなければいけません。違う整数を返すと、ハッシュが別の場所を探し、あるはずのキーが見つからないからです。<code>==</code> を定義するときは、<code>eql?</code> と <code>hash</code> も一緒に定義します。
          </p>
          <h3>Data なら定義しなくてよい</h3>
          <p>
            ここまでに書いた比較のコードは <code>Data</code> を使うと不要になります。
          </p>
          {show('Data に変える', () => equality.play('data'))}
          <p>
            <code>Data</code> で作ったクラスは、持っている値がすべて同じなら <code>==</code> と <code>eql?</code> が <code>true</code> になり、<code>hash</code> も同じ整数を返します。後から値を1つ増やしても、比較のコードを直し忘れることがありません。
          </p>
          <Rows
            label="Data、Struct、通常のクラスの違い"
            columns={['比べる点', 'Data', 'Struct', '通常のクラス']}
            rows={[
              ['値が足りないとき', '例外が発生する', 'nil が入る', '書いた initialize のとおり'],
              ['作った後の変更', 'できない', 'period.ends_at = で変わる', '変更するメソッドを書けば変わる'],
              ['== と eql?', '値で比べる', '値で比べる', '自分で定義する'],
              ['使う場面', '時間帯のような値', '途中で値を変える、一時的なまとまり', '値のほかに多くの処理を持つもの'],
            ]}
          />
          <p>
            値をまとめるクラスを新しく作るときは、まず <code>Data</code> で書けるかを考えます。
          </p>
          <h3>IDで区別するもの</h3>
          <p>
            何でも値で比べればよいわけではありません。名前もメモも同じ予約が2件あっても、予約番号が違えば別の予約です。Railsのモデルの <code>==</code> は、クラスとIDが同じかどうかを調べます。
          </p>
          <Rows
            label="Railsのモデルを比べた結果"
            columns={['式', '結果']}
            rows={records.compare.map(([code, value]) => [String(code), String(value)])}
          />
          <p>
            2回読み込んだ天体観測会は別のオブジェクトですが、IDが同じなので <code>==</code> は <code>true</code> です。イベントID 24の星座を探す会は、時間帯が同じでも別のイベントとして扱われます。保存する前のモデルにはIDがないので、内容が同じでも <code>false</code> になります。
          </p>
          <p>
            <code>Period</code> のように、中の値が同じなら同じものとして扱い、作った後に変えないオブジェクトを、値オブジェクト（Value Object）と呼びます。クラスを作るときは、値で比べるものか、IDで区別するものかを先に決めます。
          </p>
          <Decision
            label="図書館の同じ本"
            hint="図書館に同じ題名の本が3冊あり、1冊ずつ蔵書番号が付いています。貸し出し中かどうかを調べる処理で、同じ本かどうかを何で判断しますか。"
            options={[
              [
                '題名と著者が同じなら、同じ本とみなす',
                '3冊のうち1冊が貸し出し中になると、棚にある残りの2冊も貸し出せなくなります。どの1冊でもよい予約の一覧をまとめるときには、題名と著者で比べる方法を使えます。',
                false,
              ],
              [
                '蔵書番号が同じなら、同じ本とみなす',
                '1冊ずつ貸し出しと返却を記録できます。題名や著者の表記を直しても、貸し出しの記録は同じ本を指したままです。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>21時に始まるイベントを登録できない</h2>
          <p>
            天体観測会の後、同じ会場で21時から22時まで「月を撮る会」を開くことになりました。主催者が登録すると、「同じ会場の時間が重なっています」というエラーになります。天体観測会は21時に終わるので、続けて使えるはずです。
          </p>
          <p>
            時間帯はRubyの範囲（Range）で表せます。<code>at(19)..at(21)</code> のように2つの値の間に点を2つ書くと、範囲のオブジェクトになります。
          </p>
          {show('.. で比べる', () => overlap.play('closed'))}
          <p>
            <code>overlap?</code> は2つの範囲に共通する値があるかを調べるメソッドで、Ruby 3.3で追加されました。<code>cover?</code> は値が範囲に入っているかを調べます。点が2つの範囲は終わりの値を含むので、21時ちょうどが両方の範囲に入り、どちらの結果も <code>true</code> になりました。
          </p>
          {show('... に変える', () => overlap.play('open'))}
          <p>
            点を3つにすると、終わりの値を含まない範囲になります。21時ちょうどは月を撮る会だけに入るので、重なりはなくなりました。
          </p>
          <p>
            前の利用が終わった時刻から次の利用を始められるものは、終わりを含まない範囲で表します。集計の期間も同じです。1日分を「0時から23時59分59秒まで」と書くと、23時59分59.5秒の記録が漏れます。「0時から翌日の0時まで（翌日の0時は含まない）」と書けば漏れません。「8月1日から8月31日まで」のように最後の日を含む日付の期間には <code>..</code> を使います。
          </p>
          <h3>重なりの判定を Period に入れる</h3>
          <p>
            範囲を使う場所ごとに点の数を選ぶと、書く人によって判定が変わります。<code>Period</code> の中に範囲を作るメソッドを1つだけ書き、判定にはそれを使います。
          </p>
          {show('Period にまとめる', () => overlap.play('period'))}
          <p>
            月を撮る会を20時30分から始めると、天体観測会と30分重なるので <code>true</code> になります。呼び出す側は <code>stars.overlap?(moon)</code> と書くだけで、終わりを含むかどうかを考えません。実習のコードの <code>at(20, 30)</code> を <code>at(21)</code> に書き換えて実行すると、<code>false</code> に変わります。
          </p>
          <h3>大小を比べる</h3>
          <p>
            次に、一番早い時間帯を <code>min</code> で取り出そうとしました。
          </p>
          {show('min を呼び出す', () => overlap.play('min'))}
          <p>
            5行目の <code>{'<=>'}</code> は左の値が小さければ-1、同じなら0、大きければ1を返す演算子です。時刻どうしは比べられますが、<code>Period</code> どうしの大小はまだ決めていないので、6行目の <code>min</code> では例外が発生しました。
          </p>
          <p>
            並べる場所が1か所だけなら、第33章で使った <code>sort_by</code> や、ブロックの戻り値が一番小さい要素を返す <code>min_by</code> で足ります。何か所でも大小を比べるときは、クラスに <code>{'<=>'}</code> を定義し、<code>Comparable</code> というモジュールを include します。<code>{'<'}</code>、<code>{'>'}</code>、<code>==</code>、<code>between?</code> などをまとめて使えるようになります。
          </p>
          {show('開始時刻だけで比べる', () => overlap.play('start'))}
          <p>
            終了時刻が違う2つの時間帯が、<code>==</code> で同じと判定されました。<code>Comparable</code> の <code>==</code> は、<code>{'<=>'}</code> が0を返せば <code>true</code> になります。第28章で調べたとおり、include したモジュールのメソッドは親クラスのメソッドより先に見つかるので、<code>Data</code> の <code>==</code> は使われなくなりました。<code>uniq</code> は <code>eql?</code> と <code>hash</code> で判断するため、同じ2つを別の値として数えています。
          </p>
          {show('終了時刻も比べる', () => overlap.play('both'))}
          <p>
            配列どうしの <code>{'<=>'}</code> は先頭の要素から順に比べ、違いが見つかった所で結果を返します。開始時刻が同じなら終了時刻を比べるので、<code>==</code> は <code>false</code>、<code>{'stars < long'}</code> は <code>true</code> になりました。<code>Comparable</code> を include するクラスでは、すべての値が同じときだけ <code>{'<=>'}</code> が0を返すようにします。
          </p>
          <Decision
            label="会議室を続けて使う"
            hint="会議室の予約で、10時から11時の後に11時から12時を登録できません。重なりの判定は a.starts_at <= b.ends_at && b.starts_at <= a.ends_at です。どう修正しますか。"
            options={[
              [
                '登録するときに、終了時刻を10時59分に変える',
                '11時からの予約は登録できますが、10時59分に始まる予約も登録できます。画面や請求に使う時刻も1分ずれるので、表示するたびに直す処理が必要になります。',
                false,
              ],
              [
                '2つの <= を < に変える',
                '終わりの時刻を含まない判定になり、11時ちょうどに入れ替われます。10時15分から10時45分のように、相手の時間帯に収まる予約も重なりとして見つかります。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>絞り込みの選択肢が増えていく</h2>
          <p>
            名簿の画面に、貸し出す物で絞り込む欄を付けました。貸し出す物は定数 <code>ITEMS</code> に入れ、後ろに「その他」を足して選択肢にします。公開した日は正しく表示されていましたが、翌日には「その他」がいくつも並んでいました。
          </p>
          {show('定数の配列に追加する', () => frozen.play('grow'))}
          <p>
            「その他」は <code>options</code> を呼び出すたびに1つずつ増えました。<code>items = ITEMS</code> は配列をコピーせず、同じ配列に別の変数名を付けるだけです。<code>{'items << "その他"'}</code> で追加した文字列は、定数の配列にも入ります。
          </p>
          <p>
            定数の配列はアプリを再起動するまで残ります。画面を表示した回数だけ選択肢が増え、再起動すると元に戻るので、開発中には気づきにくい不具合です。
          </p>
          <h3>freeze で変更を止める</h3>
          <p>
            <code>freeze</code> はオブジェクトを変更できない状態にするメソッドです。1行目の配列に付けて、同じコードを実行します。
          </p>
          {show('freeze を付ける', () => frozen.play('freeze'))}
          <p>
            1回目の呼び出しで、追加しようとした5行目に <code>FrozenError</code> が発生しました。選択肢が増える前に、変更している行が見つかります。定数に入れる配列とハッシュには、いつも <code>freeze</code> を付けておきます。
          </p>
          <p>「その他」を足す行は新しい配列を作る書き方に直します。</p>
          {show('+ で新しい配列を作る', () => frozen.play('plus'))}
          <p>
            <code>+</code> は2つの配列をつなげた新しい配列を返します。3回とも同じ選択肢になり、<code>ITEMS</code> も変わりません。
          </p>
          <h3>dup でコピーする</h3>
          <p>
            配列をいくつかの手順に分けて変えたいときは、<code>dup</code> でコピーを作り、そのコピーを変えます。ここでは「その他」を追加し、先頭の双眼鏡に「（貸出中）」と書き足します。
          </p>
          {show('dup でコピーする', () => frozen.play('dup'))}
          <p>
            <code>dup</code> で作った配列は変更できるので、「その他」を追加できました。<code>ITEMS</code> の要素は2つのままです。ところが、先頭の文字列は <code>ITEMS</code> でも「双眼鏡（貸出中）」に変わっています。<code>dup</code> がコピーするのは配列だけで、中の文字列は元の配列と同じオブジェクトです。<code>freeze</code> も配列だけを対象にするので、中の文字列は変更できます。
          </p>
          <p>
            文字列も変更できないようにするには、ファイルの1行目に <code># frozen_string_literal: true</code> と書きます。
          </p>
          {show('frozen_string_literal を付ける', () => frozen.play('comment'))}
          <p>
            文字列を変えようとした6行目で <code>FrozenError</code> が発生しました。このコメントを書いたファイルでは、<code>"双眼鏡"</code> のようにコードに直接書いた文字列がすべて変更できなくなります。<code>{'"#{name}さん"'}</code> のように値を埋め込んだ文字列は対象外です。書き足した表示が必要なら、<code>{'"#{items.first}（貸出中）"'}</code> のように新しい文字列を作ります。
          </p>
          <p>
            Ruby 3.4では、このコメントがないファイルの文字列を変えた場合も、<code>-W:deprecated</code> を付けて実行すると警告が出ます。
          </p>
          <div className="rb-wrap">
            <Shell title="コメントがないファイルを実行したときの警告" lang="txt" code={records.warning} />
          </div>
          <p>
            新しく作るファイルには最初からコメントを付けます。既存のファイルに付けるときは、先に <code>RUBYOPT=-W:deprecated bundle exec rspec</code> でテストを実行し、警告に出た行を直します。
          </p>
          <h3>一部だけ違う値を作る</h3>
          <p>
            <code>Data</code> で作ったオブジェクトも、作った後は変更できません。天体観測会を22時まで延ばした時間帯が必要なら、<code>with</code> で新しいオブジェクトを作ります。
          </p>
          {show('with で終了時刻を変える', () => frozen.play('with'))}
          <p>
            <code>with</code> は指定した値だけを入れ替えた新しい <code>Period</code> を返します。<code>longer</code> の終了は22時、元の <code>stars</code> は21時のままです。7行目の <code>stars.ends_at =</code> は、<code>Data</code> に値を変えるメソッドがないので <code>NoMethodError</code> になりました。<code>with</code> の中でも <code>initialize</code> が呼び出されるため、「引数とデータのまとまり」で書いた前後の確認も実行されます。
          </p>
          <Decision
            label="全員の注文がギフト包装になる"
            hint="通販の注文処理で、1人がギフト包装を選ぶと、その後の注文もすべてギフト包装になります。コードでは、定数のハッシュを options = DEFAULT_OPTIONS で変数に入れ、次の行で options[:gift] = true を実行しています。どう修正しますか。"
            options={[
              [
                'DEFAULT_OPTIONS に freeze を付ける',
                'ほかの注文には影響しなくなりますが、ギフト包装を選んだ注文で FrozenError が発生します。変更している行も直す必要があります。',
                false,
              ],
              [
                'options = DEFAULT_OPTIONS.merge(gift: true) に変え、定数にも freeze を付ける',
                'merge は新しいハッシュを返すので、定数は変わりません。別の場所で定数を変更するコードを書いたときも、freeze があればその行で止まります。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>同じ時間のイベントを探す</h2>
          <p>
            主催者から「駐車場の台数を見積もるため、天体観測会と時間が重なるイベントを一覧にしてほしい」と依頼されました。<code>events</code> テーブルには <code>starts_at</code> と <code>ends_at</code> のカラムがあります。まず <code>Period</code> を <code>app/models</code> に置き、イベントから <code>Period</code> を返すメソッドを追加します。
          </p>
          <CodeBlock title="app/models/period.rb" lang="rb" code={period} />
          <CodeBlock title="app/models/event.rb" lang="rb" code={extractRegion(event, 'period')} />
          <p>
            <code>Period.new(starts_at:, ends_at:)</code> は、<code>Period.new(starts_at: starts_at, ends_at: ends_at)</code> の短い書き方です。引数の名前と、渡す変数やメソッドの名前が同じときに使えます。テーブルのカラムは変更しません。<code>event.period.hours</code> で時間数を、<code>event.period.overlap?(other.period)</code> で2つのイベントの重なりを調べられます。
          </p>
          <h3>SQLで時間帯を比べる</h3>
          <p>
            イベントをすべて読み込んで <code>overlap?</code> で調べると、表示しないイベントの行まで読み込みます。件数が増える一覧では、条件をSQLに書きます。実習の <code>a</code> は天体観測会の開始時刻、<code>b</code> は終了時刻です。データベースの時刻はUTCなので、日本時間の19時はSQLで10:00になります。
          </p>
          {show('開始時刻を .. で探す', () => setFind('closed'))}
          <p>
            <code>where</code> に範囲を渡すと、<code>..</code> は <code>BETWEEN</code> になります。終わりの時刻も含むので、21時ちょうどに始まる月を撮る会が見つかりました。反対に、13時から20時まで開いている天文の写真展は抜けています。
          </p>
          {show('開始時刻を ... で探す', () => setFind('open'))}
          <p>
            <code>...</code> は <code>{'>='}</code> と <code>{'<'}</code> の条件になり、月を撮る会は外れました。写真展はまだ見つかりません。調べているのが開始時刻だけで、19時より前に始まったイベントは条件に合わないためです。
          </p>
          {show('重なりの条件で探す', () => setFind('overlap'))}
          <p>
            2つの時間帯が重なるのは、相手が「こちらの終了より前に始まり、こちらの開始より後に終わる」ときです。この2つの条件をSQLに書くと、写真展と星の絵本の会が見つかりました。同じ条件をほかの画面でも使えるように、スコープにします。
          </p>
          <CodeBlock title="app/models/event.rb" lang="rb" code={extractRegion(event, 'overlapping')} />
          <p>
            <code>Event.overlapping(event.period)</code> の結果には、天体観測会自身も含まれます。一覧に出さないときは <code>where.not(id: event.id)</code> を続けます。スコープのテストには、終了と開始が同じ時刻のイベントと、相手より先に始まって続いているイベントを必ず入れます。
          </p>
          <h3>入力の間違いとコードの間違い</h3>
          <p>
            <code>Period</code> は前後が逆だと例外を発生させます。それでも、主催者が入力する画面にはバリデーションが必要です。
          </p>
          <CodeBlock title="app/models/event.rb" lang="rb" code={extractRegion(event, 'validation')} />
          <p>
            第12章で使った <code>comparison</code> で、終了時刻が開始時刻より後かどうかを調べます。片方が空欄だと比べられないので、<code>if:</code> に書いたラムダが真になるとき、つまり両方に値があるときだけ実行します。
          </p>
          <Rows
            label="正しくない時刻を入力したとき"
            columns={['入力', 'バリデーション', 'event.period']}
            rows={records.inputs.map((r) => [r.name, `ends_at に ${r.errors[0][1]} のエラー`, r.period])}
          />
          <p>
            主催者の入力の間違いはふだんから起きるので、バリデーションで調べ、直す項目を画面に表示します。<code>Period</code> の例外は、開発者がコードで渡し間違えたときに、その行で止めるためのものです。入力画面を表示し直すときのモデルには、正しくない時刻が入っています。このモデルの <code>event.period</code> を呼び出すと、例外が発生して500エラーになります。<code>event.period</code> は保存済みのイベントを表示する画面で使います。
          </p>
          <p>
            このバリデーションがなかったころに、前後が逆のまま保存された行が残っていると、そのイベントを表示する画面も500エラーになります。既存のアプリに加えるときは、公開する前に <code>{'Event.where("ends_at <= starts_at").count'}</code> が0件であることを確かめます。
          </p>
          <h3>値オブジェクトを作る条件</h3>
          <p>
            いつも一緒に渡す値で、計算や判定が付き、2か所以上で使うなら、値オブジェクトを作ります。時間帯のほかには、金額と通貨、緯度と経度などが当てはまります。1つの画面で1回計算するだけなら、モデルのメソッドで足ります。クラスを増やすと、読む人が開くファイルも増えます。
          </p>
          <Hint>
            Railsにはカラムの組と値オブジェクトを対応させる <code>composed_of</code> もあります。<code>Event.where(period: period)</code> のように検索の条件にも渡せます。読み出すだけなら、メソッドを1つ書くほうが短く、初めて読む人にも動きが分かります。
          </Hint>
          <Decision
            label="身長と体重のクラス"
            hint="病院の受付アプリで、患者の身長と体重からBMIを計算し、1つの画面に表示します。ほかに使う予定はありません。BodySize という値オブジェクトを作りますか。"
            options={[
              [
                '先に BodySize を作っておく',
                '読む人は、BMIの計算を1つ調べるためにファイルを2つ開きます。使う場所が増えなければ、クラスを分けた分だけ読む量が増えたままになります。',
                false,
              ],
              [
                'Patient モデルに bmi メソッドを書く',
                '1つの計算なので、モデルを開けばすべて読めます。健診の記録など、別のモデルでも同じ計算が必要になったときに、値オブジェクトへ分けます。',
                true,
              ],
            ]}
          />
          <p>
            <code>Period</code> のように例外を発生させるメソッドを使うと、呼び出す側では、その例外をどこで受け取り、画面に何と表示するかを決める必要があります。写真教室の申し込みでは、席が空いているのに「満席です」と表示される不具合が見つかりました。第35章では失敗を呼び出し元に伝える方法を扱います。
          </p>
        </>
      </Reading>
    </>
  )
}
