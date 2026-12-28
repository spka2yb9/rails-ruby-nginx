import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import records from '../../../examples/roster_count/records.json'
import ways from '../../../examples/roster_count/ways.rb?raw'
import { Hint, Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion } from '../../components/code'
import { Panel, usePanel } from '../../components/Lab'
import { Decision, Rows } from '../../components/Workshop'
import type { ReadView } from '../../labs/ruby/reading'
import { LookupLab, ReadLab, SummaryLab, TeamsLab, useLookups, useSummary, useTeams } from './CountingLab'

const body = (name: string) => extractRegion(ways, name).replace(/^def self\.\w+\(reservations\) = /, '')

export function Counting({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const summary = useSummary()
  const teams = useTeams()
  const lookups = useLookups()
  const [read, setRead] = useState<ReadView>({ page: 'count', way: 'load', size: 5000 })
  return (
    <>
      <Panel ref={panel}>
        {tab === 0 ? (
          <SummaryLab lab={summary} />
        ) : tab === 1 ? (
          <TeamsLab lab={teams} />
        ) : tab === 2 ? (
          <LookupLab lab={lookups} />
        ) : (
          <ReadLab view={read} select={setRead} />
        )}
      </Panel>
      <Reading id="33" tab={tab}>
        <>
          <h2>双眼鏡を借りる人数を数える</h2>
          <p>
            天体観測会で当日の受付を担当する人から、「参加者を3つの班に分け、双眼鏡を借りる人数も班ごとに出してほしい」と依頼されました。予約はすでに読み込んで配列 <code>roster</code> に入っているので、開発チームの担当者はRubyで集計することにしました。この章では参加者を10人に増やした練習用の名簿を使います。
          </p>
          <p>
            <code>roster</code> には予約のオブジェクトが10個入っていて、モデルと同じように <code>name</code> と <code>note</code> を呼び出せます。<code>note</code> は参加者が申し込むときに自由に書いたメモです。まず、第11章で使った <code>each</code> で人数を数えます。
          </p>
          {show('each と変数で数える', () => summary.play('each'))}
          <p>
            <code>count += 1</code> は <code>count = count + 1</code> を短く書いたもので、後ろの <code>if</code> の条件に合うときだけ実行されます。実習の表には、ブロックが受け取った予約、ブロックの戻り値、その後の <code>count</code> の値が1人ずつ並んでいます。森さんのメモは空欄（<code>nil</code>）なので、<code>count</code> は増えていません。
          </p>
          <p>
            <code>each</code> はブロックの戻り値を使わずに、次の要素へ進みます。そのため、数えた結果を残す変数をブロックの外に用意し、先に0を代入しておく必要があります。
          </p>
          <h3>ブロックの戻り値を使うメソッド</h3>
          <p>条件に合う要素を数えるだけなら、配列の <code>count</code> にブロックを渡します。</p>
          {show('count で数える', () => summary.play('count'))}
          <p>
            結果は同じ4人です。今度のブロックは1人ごとに <code>true</code> か <code>false</code> を返し、<code>count</code> が <code>true</code> の回数を数えました。外側の変数と足し算が不要になり、書き間違える場所も減ります。
          </p>
          <p>
            要素を1つずつブロックに渡すメソッドはほかにもあります。メソッドごとに違うのは、ブロックの戻り値の使い方です。
          </p>
          <Rows
            label="ブロックの戻り値の使い方"
            columns={['メソッド', 'ブロックの戻り値の使い方', 'メソッド全体の戻り値']}
            rows={[
              ['each', '使わない', '元の配列'],
              ['count', '真になった回数を数える', '回数'],
              ['select', '真になった要素だけを残す', '新しい配列'],
              ['map', '戻り値を順番に並べる', '新しい配列'],
              ['sum', '戻り値を足し合わせる', '合計'],
            ]}
          />
          <p>
            Rubyでは <code>nil</code> と <code>false</code> だけを偽、それ以外の値をすべて真として扱います。次は <code>select</code> と <code>map</code> を組み合わせて、借りる人の名前を並べます。
          </p>
          {show('借りる人の名前を取り出す', () => summary.play('select'))}
          <p>
            1行目の <code>select</code> が条件に合う4人を残し、4行目の <code>map</code> が4人を名前に変えました。最後の行の <code>map(&amp;:name)</code> は <code>name</code> を呼び出すだけのブロックを短く書いたもので、<code>{'{ |r| r.name }'}</code> と書いた場合と同じ結果になります。
          </p>
          <Hint>
            1行で書くブロックには波かっこ、複数行のブロックには <code>do</code> と <code>end</code> を使うのが一般的です。ただし <code>p roster.count do |r|</code> と続けて書くと、ブロックは <code>count</code> ではなく <code>p</code> に渡され、全員の人数の10が表示されます。いったん変数に代入するか、波かっこを使ってください。
          </Hint>
          <h3>メモごとに数える</h3>
          <p>
            三脚を借りたい人もいます。借りる物が増えるたびに <code>count</code> を1行ずつ追加しなくても済むように、メモごとの人数を1つのハッシュにまとめます。
          </p>
          {show('空のハッシュに足していく', () => summary.play('missing'))}
          <p>
            1人目で <code>NoMethodError</code> が発生しました。<code>+=</code> は今の値を読み出してから足します。空のハッシュから読み出した値は <code>nil</code> なので、<code>+</code> を呼び出せません。
          </p>
          {show('Hash.new(0) に変える', () => summary.play('zero'))}
          <p>
            <code>Hash.new(0)</code> はキーがないときに <code>nil</code> の代わりに0を返すハッシュを作ります。今度は最後まで進み、空欄を含む4種類のメモの人数が出ました。
          </p>
          <p>
            この結果から、数え漏れも見つかります。佐藤さんのメモは「双眼鏡」だけなので、「双眼鏡を借りたい」と比べる条件には合いませんでした。双眼鏡が必要なのは4人ではなく5人です。自由に入力できる値で条件を書くときは、先にこのように集計し、実際にどんな値が入っているかを確認します。
          </p>
          <h3>tally と group_by</h3>
          <p>
            Rubyには、値ごとの個数を数える <code>tally</code> というメソッドもあります。
          </p>
          {show('tally で数える', () => summary.play('tally'))}
          <p>
            <code>map</code> でメモだけの配列を作り、<code>tally</code> で数えました。<code>Hash.new(0)</code> を使ったときと同じハッシュが返っています。個数ではなく、同じメモの予約そのものをまとめたいときは <code>group_by</code> を使います。
          </p>
          {show('group_by で名前をまとめる', () => summary.play('group'))}
          <p>
            <code>group_by</code> はブロックの戻り値をキーにして、同じ戻り値になった要素を配列にまとめます。2行目の <code>transform_values</code> はハッシュのキーを変えず、値だけをブロックの戻り値に置き換えるメソッドです。ここでは予約の配列を名前の配列に変えました。
          </p>
          <h3>途中に条件を入れて集計する</h3>
          <p>空欄のメモを除きたい場合のように、数える途中に処理を入れることもあります。</p>
          {show('each_with_object で数える', () => summary.play('object'))}
          <p>
            <code>each_with_object</code> は引数で受け取ったオブジェクトを、毎回ブロックの2つ目の引数に渡します。実習では <code>Hash.new(0)</code> を渡したので、ブロックの中の <code>h</code> は10人とも同じハッシュです。最後まで進むと、そのオブジェクトを返します。<code>next</code> はその人の処理をそこで終え、次の人に進む命令です。<code>each</code> と変数を使う書き方に似ていますが、外側に変数を用意しなくても、集計した結果をそのまま <code>counts</code> に代入できます。
          </p>
          <p>ふだんは欲しい結果に合うメソッドがあるかを先に探します。</p>
          <Rows
            label="欲しい結果とメソッド"
            columns={['欲しい結果', '使うメソッド']}
            rows={[
              ['条件に合う要素の数', 'count'],
              ['条件に合う要素', 'select（除くときは reject）'],
              ['値を変えた配列', 'map'],
              ['値ごとの個数', 'tally'],
              ['値ごとの要素', 'group_by'],
              ['合うメソッドがない形の集計', 'each_with_object'],
              ['結果は不要で、表示や送信だけを行う', 'each'],
            ]}
          />
          <p>
            <code>each</code> と変数で書いた集計も、結果は正しく出ます。ただし、読む人は変数の最初の値と足し算の条件を追わないと、何を数えているかが分かりません。<code>count</code> や <code>tally</code> なら、メソッドの名前を見た時点で分かります。逆に、戻り値を使わない処理に <code>map</code> を使うと、読む人は使われていない戻り値を探すことになります。
          </p>
          <Decision
            label="商品ごとの個数を集計する"
            hint="通販の倉庫で、今日の注文 orders から、用意する個数を商品ごとに出します。1件の注文には、商品名の item と個数の quantity が入っています。どのように集計しますか。"
            options={[
              [
                'orders.group_by(&:item).transform_values { |list| list.sum(&:quantity) }',
                '商品ごとに注文をまとめてから個数を足すので、コップは5個になります。数えたいものが要素の件数か、要素が持つ値の合計かを、書く前に確認します。',
                true,
              ],
              [
                'orders.map(&:item).tally',
                'コップの注文が2件あり、個数が3個と2個だった場合、結果は2になります。数えたのは注文の件数なので、用意する5個とは合いません。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>3つの班に分けたはずが4班になった</h2>
          <p>
            次に、10人を3つの班に分けます。配列を決まった数ずつに区切る <code>each_slice</code> というメソッドがあるので、担当者は <code>each_slice(3)</code> と書きました。
          </p>
          {show('each_slice(3) で分ける', () => teams.play('slice'))}
          <p>
            できたのは4班で、最後の班には1人しかいません。<code>each_slice</code> の引数は班の数ではなく、1つの班に入れる人数です。参加者が9人なら3班になるので、9人の名簿で試していると、この間違いには気づきません。
          </p>
          <p>班の数が決まっているときは、空の班を3つ用意し、参加者を順番に入れます。</p>
          {show('順番に入れる', () => teams.play('turn'))}
          <p>
            <code>{'Array.new(3) { [] }'}</code> はブロックを3回実行し、それぞれの戻り値を並べた配列を作ります。<code>each_with_index</code> は要素と一緒に、0から始まる番号をブロックに渡します。<code>%</code> は割り算の余りを求める演算子なので、<code>i % 3</code> は0、1、2、0、1、2と繰り返します。その番号の班に、<code>{'<<'}</code> で1人を追加しています。実習の「最初から」を押して「次へ」で進めると、1人ずつ班に入る様子を確認できます。
          </p>
          <p>
            名簿の順番を保ったまま3つに分けたいときは、Railsが配列に追加している <code>in_groups(3, false)</code> を使えます。10人なら、先頭から4人、3人、3人に分かれます。2つ目の引数の <code>false</code> は、人数の少ない班に <code>nil</code> を足さないという指定です。
          </p>
          <h3>どの班にも同じ10人がいる</h3>
          <p>
            先ほどのコードの1行目を、<code>Array.new(3, [])</code> と短く書いたらどうなるでしょうか。
          </p>
          {show('Array.new(3, []) に変える', () => teams.play('shared'))}
          <p>
            どの班にも10人全員が入りました。この書き方では <code>[]</code> を1回だけ作り、同じ配列を3か所に並べます。1班に追加した人は2班と3班にも表示されます。第30章で使った <code>equal?</code> で <code>teams[0].equal?(teams[1])</code> を調べると、<code>true</code> になります。ブロックを渡す書き方では班ごとに新しい配列を作るので、この問題は起きません。
          </p>
          <p>
            前の節の <code>Hash.new(0)</code> も同じ0を使い回していますが、問題は起きませんでした。<code>counts[r.note] += 1</code> は計算してできた別の整数をハッシュに入れ直すからです。<code>{'teams[i % 3] << r'}</code> は配列を入れ直さず、すでに入っている配列に1人を追加します。その配列をほかの場所でも使っていれば、そこにも追加した人が現れます。
          </p>
          <Hint>
            <code>Hash.new([])</code> に <code>{'<<'}</code> で追加するコードも、1つの配列を全部のキーで共有します。値ごとに配列へまとめたいときは <code>group_by</code> を使ってください。
          </Hint>
          <h3>双眼鏡を借りる人を先に分ける</h3>
          <p>
            順番に入れるだけだと、双眼鏡を借りる人が1つの班に集まることもあります。そこで、先に借りる人を3つの班へ順番に入れ、続けて残りの人を入れます。
          </p>
          {show('partition で2つに分ける', () => teams.play('split'))}
          <p>
            <code>partition</code> は、ブロックの戻り値が真になった要素と、それ以外の要素を、2つの配列に分けて返します。<code>borrow, others =</code> と書くと、1つ目の配列を <code>borrow</code> に、2つ目を <code>others</code> に代入できます。<code>borrow + others</code> は、2つの配列をつなげた新しい配列です。双眼鏡を借りる5人は2人、2人、1人に分かれました。
          </p>
          <p>
            メモが <code>nil</code> の人もいるので、<code>to_s</code> で空の文字列に変えてから、<code>include?</code> で「双眼鏡」という文字を含むかを調べています。この条件では「双眼鏡は不要です」というメモも借りる人に数えます。確実に数えるには、第17章で触れたように、自由に入力するメモの代わりに選択肢を用意します。
          </p>
          <h3>名簿の人数が減った</h3>
          <p>名簿の先頭から4人を1班とし、先に案内することになりました。担当者は1班を取り出す処理をメソッドに分けました。</p>
          {show('shift で1班を取り出す', () => teams.play('shift'))}
          <p>
            1班の4人は取り出せましたが、参加者の人数が10人から6人に変わりました。<code>shift</code> は配列の先頭から要素を取り除き、取り除いた要素を返すメソッドです。<code>first_team</code> が受け取った <code>list</code> は呼び出し元の <code>roster</code> と同じ配列なので、<code>roster</code> からも4人がいなくなりました。
          </p>
          <p>
            このように、呼び出したオブジェクトの中身を変えるメソッドを破壊的メソッドと呼びます。<code>first</code> は元の配列を変えず、先頭の要素を新しい配列に入れて返します。
          </p>
          {show('first に変える', () => teams.play('first'))}
          <p>名簿は10人のままです。よく使うメソッドを、元の配列を変えるかどうかで分けると次のようになります。</p>
          <Rows
            label="配列を変えるメソッドと変えないメソッド"
            columns={['すること', '元の配列を変える', '新しい配列を返す']}
            rows={[
              ['先頭から取り出す', 'shift(4)', 'first(4)'],
              ['追加する', '<<、push、concat', '+'],
              ['条件に合う要素を除く', 'reject!、delete_if', 'reject'],
              ['重複を除く', 'uniq!', 'uniq'],
              ['並べ替える', 'sort!、sort_by!', 'sort、sort_by'],
            ]}
          />
          <p>
            名前の最後に <code>!</code> が付くメソッドには破壊的なものが多いのですが、<code>shift</code> や <code>{'<<'}</code> のように付かないものもあります。また、Railsの <code>save!</code> の <code>!</code> は、失敗したときに例外を発生させるという意味です。名前だけで判断せず、初めて使うメソッドはリファレンスで確認してください。
          </p>
          <h3>重複がないときだけ失敗する</h3>
          <p>同じ人が2回載っている名簿から、重複を除いて人数を数えます。</p>
          {show('uniq! で重複を除く', () => teams.play('uniq'))}
          <p>
            重複があった1回目は2人と表示され、重複のない2回目で <code>NoMethodError</code> が発生しました。<code>uniq!</code> は、取り除いた要素があれば元の配列を返し、1つもなければ <code>nil</code> を返します。名簿に重複がある日は動き、ない日だけ失敗します。戻り値を続けて使うときは、必ず配列を返す <code>uniq</code> を選びます。
          </p>
          <p>
            ふだんは新しい配列を返すメソッドを使い、引数で受け取った配列は変えないようにします。実習のコードで <code>teams</code> の中の配列に <code>{'<<'}</code> で追加しているのは、その場で作った配列で、ほかの処理からはまだ使われていないからです。数十万件の配列を扱い、コピーに使うメモリが問題になったときは破壊的メソッドも検討しますが、その場合も自分のメソッドの中で作った配列だけを変えます。
          </p>
          <h3>名前の順に並べる</h3>
          <p>班の名簿を読みやすくするため、参加者を名前の順に並べます。</p>
          {show('sort_by で並べ替える', () => teams.play('sort'))}
          <p>
            <code>sort_by</code> はブロックの戻り値を比べて並べ替えます。先頭は中村さんで、青木さんは9番目です。漢字は文字コードの順に並ぶので、五十音順にはなりません。五十音順に並べるには、ふりがなを保存するカラムを用意し、その値で並べ替えます。
          </p>
          <Decision
            label="返却が遅れている本の一覧"
            hint="図書館のアプリに、返却が遅れている本の配列を受け取り、期限の古い順に3冊を返すメソッドがあります。中では books.sort_by!(&:due_on).first(3) と書かれています。レビューでどう伝えますか。"
            options={[
              [
                '結果は正しいので、このままでよいと伝える',
                '返す3冊は正しい内容です。ただし、呼び出し元の books も期限の順に並び替わります。同じ画面の下に棚の順で一覧を表示していると、そちらの順番も変わります。',
                false,
              ],
              [
                'sort_by! を sort_by に変えるように伝える',
                '並べ替えた新しい配列から3冊を取り出すので、呼び出し元の books の順番は変わりません。このメソッドを使っても、ほかの表示に影響しなくなります。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>前回の参加者を探す</h2>
          <p>
            受付の担当者から、「前回も参加した人が分かるようにしてほしい」と追加の依頼がありました。前回の参加者の会員IDを並べた配列 <code>past</code> があるので、今回の名簿の会員IDが含まれているかを1人ずつ調べます。
          </p>
          {show('配列の include? で探す', () => lookups.play('array'))}
          <p>
            実習では会員IDの代わりに、比べた回数を数えられるオブジェクトを使っています。今回の参加者と前回の参加者を10件、100件、500件ずつ用意し、同じメソッドを実行しました。100件では7,261回、500件では180,861回比べています。件数は5倍なのに、回数は約25倍です。
          </p>
          <p>
            配列の <code>include?</code> は先頭から1つずつ、見つかるまで比べます。前回参加していない人は最後まで比べても見つかりません。これを今回の人数だけ繰り返すので、回数は件数の2乗に近い割合で増えます。
          </p>
          <p>
            件数が増えたときに処理の回数がどのように増えるかを、計算量と呼びます。件数を <code>n</code> とすると、この探し方の計算量は <code>O(n²)</code> と書き、「オーダーnの2乗」と読みます。件数が10倍になれば、回数はおよそ100倍になるという意味です。
          </p>
          <h3>Setに入れてから探す</h3>
          <p>前回の会員IDを、先に <code>to_set</code> でSetに変えてから探します。</p>
          {show('Set に変える', () => lookups.play('set'))}
          <p>
            Setは同じ値を重複して持たない集まりです。500件でも、比べた回数は166回に減りました。その代わりに、ハッシュ値を1,005回計算しています。
          </p>
          <p>
            ハッシュ値は値をもとに計算した整数です。SetとHashは、要素を置く場所をこの整数で決めます。探すときも同じ計算をして、その場所にある要素とだけ比べるので、先頭から順番に調べる必要がありません。計算の回数は、前回の会員IDをSetに入れるときと今回の会員IDを探すときを合わせて、件数の約2倍です。件数が10倍になれば、回数も約10倍になります。計算量が表すのは増え方だけなので、「2倍」は書かずに <code>O(n)</code> とします。
          </p>
          <p>
            会員IDが含まれるかどうかだけでなく、会員IDから予約を取り出したいときは、Hashを使います。Railsでは <code>roster.index_by(&amp;:account_id)</code> と書くと、会員IDをキー、予約を値にしたハッシュを作れます。
          </p>
          <h3>Setを作る場所</h3>
          <p>同じ <code>to_set</code> でも、繰り返しの中に書くと結果が変わります。</p>
          {show('繰り返しの中で to_set を呼び出す', () => lookups.play('inside'))}
          <p>
            500件で、ハッシュ値を253,000回計算しました。1人を調べるたびに、前回の500人からSetを作り直しているからです。Setは繰り返しの前に1回だけ作ります。
          </p>
          <p>
            10件の名簿なら、配列のままでも比べる回数は76回です。この件数で書き換えても、速さの違いは分かりません。繰り返しの中に <code>include?</code> や <code>find</code> があり、両方の件数が数百件を超える可能性があるときに、SetかHashへ変えます。レビューでは <code>each</code> や <code>map</code> のブロックの中で、別の配列を探していないかを確認します。
          </p>
          <h3>必要な件数で止める</h3>
          <p>
            次に、双眼鏡の貸し出しの案内を試しに送る相手を、過去の参加記録 <code>visits</code> から2人だけ選びます。
          </p>
          {show('select の後に first(2) を呼び出す', () => lookups.play('eager'))}
          <p>
            500件のときは、ブロックを500回実行しています。<code>select</code> がすべての要素を調べて新しい配列を作り、その後で <code>first(2)</code> が先頭の2件を取り出すからです。
          </p>
          {show('lazy を付ける', () => lookups.play('lazy'))}
          <p>
            <code>lazy</code> を付けると、要素を1つずつ <code>select</code> から <code>first</code> まで進め、2件そろったところで止まります。500件でも、ブロックの実行は8回で済みました。1件だけ必要なときは、条件に合う最初の要素で止まる <code>find</code> を使います。
          </p>
          <p>
            <code>lazy</code> を使うのは、1件の処理に時間がかかるときや、大きなファイルを1行ずつ読むときです。メモリにある数百件の配列を簡単な条件で調べるだけなら、付けなくてもかまいません。探す対象がDBの行なら、すべて読み込んでからRubyで止めるのではなく、<code>limit(2)</code> を付けたSQLで必要な行だけを読みます。
          </p>
          <Decision
            label="返却された本の貸し出し記録"
            hint="図書館で、返却された500冊のバーコードから貸し出し記録を探し、1件ずつ返却日を保存します。貸し出し記録は読み込み済みで、配列 loans に入っています。繰り返しの前に何を用意しますか。"
            options={[
              [
                'バーコードをキー、貸し出し記録を値にしたHash',
                'バーコードから貸し出し記録を直接取り出せます。loans.index_by(&:barcode) を繰り返しの前に1回だけ実行し、500冊の処理で使います。',
                true,
              ],
              [
                'loans のバーコードを入れたSet',
                '貸し出し中の本かどうかは分かりますが、Setには貸し出し記録そのものが入っていません。返却日を保存するには、もう一度 loans を探すことになります。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>人数を出すだけの画面で5,000件を読み込む</h2>
          <p>
            主催者の画面にもメモごとの人数を表示することになりました。担当者は予約を読み込んで <code>tally</code> で数えるコードを書きました。件数を増やした練習用のデータで、MySQLから受け取る量を調べます。
          </p>
          {show('予約を読み込んで tally で数える', () => setRead({ page: 'count', way: 'load', size: 5000 }))}
          <p>
            画面に出すのは4種類のメモの人数だけです。そのために5,000件の予約を読み込み、<code>Reservation</code> のオブジェクトを5,000個作りました。
          </p>
          {show('SQLの group と count で数える', () => setRead({ page: 'count', way: 'group', size: 5000 }))}
          <CodeBlock title="SQLで数える" lang="rb" code={body('group')} />
          <p>
            <code>group(:note).count</code> は、メモが同じ行をまとめて件数を数えるSQLを発行し、結果をハッシュで返します。数えるのはMySQLなので、受け取るのは集計が終わった4行だけです。「予約の件数」を10件に変えても、データの量はほとんど変わりません。
          </p>
          <p>
            「pluck と tally」は、その中間の方法です。第28章で調べた <code>pluck</code> は指定したカラムの値だけを配列で返します。受け取る行は5,000行のままですが、メモのカラムだけなので量は約3分の1になり、<code>Reservation</code> のオブジェクトも作りません。
          </p>
          <CodeBlock title="メモだけを読み込んで数える" lang="rb" code={body('pluck')} />
          <h3>名簿も表示する画面</h3>
          <p>同じ画面に名簿も表示する場合は、結果が変わります。</p>
          {show('名簿を表示する画面で、SQLで数える', () => setRead({ page: 'list', way: 'group', size: 300 }))}
          <p>
            名簿を表示するために、300件の予約はすでに読み込んでいます。その後で <code>group(:note).count</code> を呼び出すと、同じ予約を数えるSQLがもう1回発行されます。
          </p>
          {show('読み込んだ名簿を tally で数える', () => setRead({ page: 'list', way: 'load', size: 300 }))}
          <p>読み込んだ配列を数えるだけなので、追加のSQLはありません。どちらで集計するかは同じ行をほかの用途でも使うかどうかで決めます。</p>
          <Rows
            label="集計の方法の選び方"
            columns={['状況', '選ぶ方法']}
            rows={[
              ['集計した結果だけを使う', 'SQLで集計する（group と count、sum）'],
              ['同じ行を、画面の表示にも使う', '読み込んだ配列をRubyで集計する'],
              ['条件をSQLで書きにくい', '必要なカラムだけを pluck で読み、Rubyで集計する'],
            ]}
          />
          <p>
            今のコードがどの方法で動いているかは、開発環境のログで確認できます。<code>Reservation Load</code> は予約をオブジェクトとして読み込んだSQL、<code>Reservation Count</code> は件数を数えたSQL、<code>Reservation Pluck</code> はカラムの値だけを読んだSQLです。人数しか表示しない画面に <code>Reservation Load</code> があれば、SQLでの集計に変えられないかを検討します。
          </p>
          <h3>SQLに変えると種類の数が変わった</h3>
          <p>
            Rubyの集計をSQLに書き換えるときは、結果が同じになるかも確認します。表記の違う3つのメモを保存し、2つの方法で数えました。
          </p>
          <Rows
            label="SQLとRubyの集計の違い"
            columns={['数え方', '結果']}
            rows={[
              ['Rubyの tally', records.collation.load.map(([k, n]) => `「${k}」${n}件`).join('、')],
              ['SQLの group と count', records.collation.group.map(([k, n]) => `「${k}」${n}件`).join('、')],
            ]}
          />
          <p>
            最後のメモは、末尾に空白が入っています。Rubyは3つを別の値として数え、MySQLは「カメラ」と「かめら」を同じ値にまとめました。
          </p>
          <p>
            文字列の比べ方や並べ方を決める設定を、照合順序と呼びます。MySQL 8.4のデフォルトの <code>{records.collation.name}</code> は、ひらがなとカタカナ、大文字と小文字を区別しません。Rubyの <code>==</code> は1文字でも違えば別の値と判定します。書き換える前に、本番に近いデータで両方の結果を比べてください。
          </p>
          <p>
            第17章のように <code>encrypts :note</code> を付けたカラムは、SQLではまとめられません。同じメモでも暗号文が1件ずつ違うので、<code>group(:note).count</code> は例外を発生させずに、どのメモも1件と数えます。このカラムは <code>pluck(:note).tally</code> で数えます。
          </p>
          <Decision
            label="在庫の合計"
            hint="倉庫の在庫一覧は1ページに100件ずつ表示します。画面の上に、全商品の在庫数の合計も表示することになりました。このページの100件は読み込み済みです。合計をどのように計算しますか。"
            options={[
              [
                '読み込み済みの100件を、Rubyの sum で合計する',
                '追加のSQLは発行しませんが、合計に入るのは表示中の100件だけです。2ページ目を開くと、違う合計が表示されます。',
                false,
              ],
              [
                '全商品を対象に、SQLの SUM で合計する',
                'SQLは1回増えますが、返ってくるのは合計の1行だけです。どのページでも、全商品の合計を表示できます。読み込み済みの行が集計したい行のすべてかどうかを、先に確認します。',
                true,
              ],
            ]}
          />
          <h3>次に扱うこと</h3>
          <p>
            班ごとの名簿と、双眼鏡を借りる人数を渡せるようになりました。続けて、イベントの開催時間も名簿に載せたところ、「開催時間 -2時間」と表示されました。第34章では値の渡し間違いを防ぐクラスの作り方を扱います。
          </p>
        </>
      </Reading>
    </>
  )
}
