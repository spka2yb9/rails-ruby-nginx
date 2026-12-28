import { useState } from 'react'
import { Hint, Reading } from '../components/Lesson'
import { Decision, Rows } from '../components/Workshop'
import { CodeBlock } from '../components/code'
import { Panel, usePanel } from '../components/Lab'
import type { ChapterProps } from '../desk'
import { failed, frames, initialQuery, repaired, requestFor } from '../labs/investigation'
import { RequestLab, SmallLookup, start, type Position, type Stop } from './ReproduceLab'
import records from '../../examples/investigation/records.json'
import controller from '../../examples/investigation/roster_controller.rb?raw'
import roster from '../../examples/investigation/roster.rb?raw'
import spec from '../../examples/investigation/lookup_spec.rb?raw'

const [before, after] = roster.trim().split('\n\n')
const action = controller.slice(controller.indexOf('  def show'), controller.indexOf('  private')).trimEnd()
const message = 'GET ' + failed.path

export function Reproduce({ tab }: ChapterProps) {
  const [position, move] = useState<Position>(start)
  const { panel, show } = usePanel()
  const inspect = (stop: Stop, label: string, fixed = false, number: '2' | '2x' = '2') =>
    show(label, () => move({ query: { ...initialQuery, number, version: fixed ? 'after' : 'before' }, stop }))
  return (
    <>
      <Panel ref={panel} shared>
        <RequestLab position={position} move={move} />
      </Panel>
      <Reading id="27" tab={tab}>
        <>
          <h2>問い合わせと同じ操作を試す</h2>
          <p>
            第26章では、予約が保存されているのに完了画面が開かない問題を調べました。今度はステージングサーバーで名簿の番号検索を試した主催者から、次の問い合わせが届きました。
          </p>
          <blockquote>
            天体観測会の名簿に伊藤さんの名前があります。受付で試しに予約番号の2を入力したら、エラーになりました。予約が消えたのでしょうか。
          </blockquote>
          <p>
            まず、誰がどの画面をどの順番で開いたかを確認します。調査に使う名簿は、第16章で青木さんが申し込み直した直後と同じ状態です。1番の予約はキャンセル済みなので、当日参加するのは2番の伊藤さんと3番の青木さんです。
          </p>
          <h3>条件を1つずつ変える</h3>
          <p>
            実習の画面には、最初に名簿の一覧が表示されています。「主催者」と「修正前」はそのままにして「2番」を選びましょう。次に「3番」を試します。条件をそろえて同じ現象を起こすことを、再現するといいます。
          </p>
          {inspect('response', '主催者が2番を検索したときの記録を開く')}
          <Rows
            label="主催者とコードを変えずに試した結果"
            columns={['操作', 'リクエスト', 'ステータスコード']}
            rows={(['list', '2', '3'] as const).map((number) => {
              const req = requestFor({ ...initialQuery, number })
              return [
                number === 'list' ? '一覧を開く' : number + '番で検索',
                'GET ' + req.path,
                String(req.status),
              ]
            })}
          />
          <p>
            URLの <code>?</code> に続く <code>number=2</code>{' '}
            はクエリパラメータです。検索欄に入力した番号をこのパラメータでサーバーに渡します。2番でも3番でも500になりました。一覧を開いたときとの違いは番号を付けたことです。
          </p>
          <Decision
            label="この段階で確認できた事実"
            hint="この3つの結果から、チームに事実として報告できるのはどれでしょう。"
            options={[
              [
                '一覧は開けた。番号に2か3を指定すると500になった',
                '実際の操作と結果を報告できています。次に、一覧の表示と番号検索で、処理がどこで分かれるかを調べます。',
                true,
              ],
              [
                'ステージングサーバーの設定に誤りがある',
                '可能性の1つですが、第26章と同じ原因かどうかは、まだ確認できていません。',
                false,
              ],
              [
                '伊藤さんの予約が消えた',
                '同じ主催者で一覧を開くと、伊藤さんが表示されます。レコードが消えたと判断できる根拠はまだありません。',
                false,
              ],
            ]}
          />
          <Hint>
            同僚は「ローカルでは動いた」と言っていますが、試したのはRubyのメソッドに整数の2を渡す操作でした。主催者が開いたURLと同じ条件かどうかは、「変数の値と型」の節で比べます。
          </Hint>
        </>
        <>
          <h2>例外が発生した場所を調べる</h2>
          <p>
            番号で検索すると、第26章の完了画面と同じ500が返りました。500は、Rubyの処理中に例外が発生し、先に進めなくなったときなどに返ります。今回はどの例外が発生したのでしょうか。
          </p>
          {inspect('response', '2番の検索で発生した例外を見る')}
          <CodeBlock
            lang="txt"
            title="2番を検索したリクエストと、発生した例外"
            code={message + '\n' + failed.error + '\n' + frames(failed)}
          />
          <p>
            最後の3行がバックトレースです。例外が発生した場所から、メソッドの呼び出し元を順にさかのぼった記録で、各行にメソッド名、ファイル名、行番号が並びます。実際のログでは{' '}
            <code>{"roster.rb:4:in 'Hash#fetch'"}</code>{' '}
            のように、ファイル名と行番号が先に出力されます。ここでは読み比べやすいように並べ替えました。
            <code>Roster#find_name</code> はRosterのインスタンスが持つ <code>find_name</code>{' '}
            メソッドを表す書き方です。メソッド名の前にクラス名が付くのはRuby 3.4からで、3.3までのログには{' '}
            <code>{"in `fetch'"}</code> のようにメソッド名だけが出力されます。
          </p>
          <h3>メソッドが呼び出された順番</h3>
          <p>
            この処理では、予約番号をキー、名前を値にしたハッシュ（<code>Hash</code>
            ）から名前を取り出しています。<code>fetch</code> は第21章の <code>ENV.fetch</code>{' '}
            と同じように、指定したキーに対応する値を返します。
          </p>
          <p>バックトレースを下の行から読むと、メソッドが呼び出された順番が分かります。</p>
          <ol>
            <li>
              <code>RosterController#show</code> が名簿の行と検索する番号を <code>find_name</code>{' '}
              に渡しました。
            </li>
            <li>
              <code>Roster#find_name</code> がその番号をキーにして <code>fetch</code> を呼び出しました。
            </li>
            <li>
              <code>Hash#fetch</code> が指定されたキーを見つけられず、<code>KeyError</code> が発生しました。
            </li>
          </ol>
          <CodeBlock title="roster.rb（修正前）" lang="rb" code={before} />
          <p>
            同じファイルの4行目が2回出てくるのは、<code>find_name</code> がこの行で <code>fetch</code>{' '}
            を呼び出しているからです。バックトレースだけでは、キーが見つからなかった理由までは分かりません。実際にどんな値を渡したのかを調べましょう。
          </p>
          <details className="investigate-more">
            <summary>呼び出し元のshowアクションを読む</summary>
            <CodeBlock lang="rb" code={action} title="roster_controller.rb（showアクション）" />
            <p>
              最初に、第14章と同じ方法で、主催者が担当するイベントの中からIDが7のイベントを取得します。
              <code>confirmed</code> は予約中のレコードに絞り込む条件です。<code>order(:id)</code>{' '}
              で並べ替え、<code>pluck(:id, :name)</code> で予約番号と名前を取り出します。
            </p>
            <p>
              番号が指定されていなければ、<code>return</code>{' '}
              で一覧を返して処理を終えます。番号が指定されたときだけ <code>directory.find_name</code>{' '}
              まで進みます。修正前のコードでは、<code>directory</code> は <code>Roster.new</code> を返します。
            </p>
          </details>
          <Hint>
            実習の実行記録を作るときは、Rubyの実行中の動きを調べられるTracePointを使いました。選んだ行を実行する直前の変数の値を取り出し、説明を付けています。ふだんのRailsのログに、変数の値がすべて出力されるわけではありません。実習では架空の名前だけを使います。
          </Hint>
        </>
        <>
          <h2>整数の2と文字列の"2"の違い</h2>
          <p>
            主催者が修正前の名簿で2番を検索した記録を開き、「取得した名簿を見る」を選びます。<code>rows</code>{' '}
            に <code>[2, "伊藤"]</code>{' '}
            があれば、DBから名前を取得できています。次に「番号で名前を検索する」を選んでください。
          </p>
          {inspect('rows', '名簿を取得した直後の値を見る')}
          <CodeBlock
            lang="rb"
            title="予約番号と名前の組をハッシュに変換する"
            code={
              'rows = [[2, "伊藤"], [3, "青木 葵"]]\nindex = rows.to_h\n# => {2 => "伊藤", 3 => "青木 葵"}'
            }
          />
          <p>
            <code>to_h</code>{' '}
            で、予約番号と名前の組をハッシュに変換します。番号がキー、対応する名前が値になります。キーの一覧は{' '}
            <code>index.keys</code>、最初のキーは <code>index.keys.first</code>、最後のキーは{' '}
            <code>index.keys.last</code> で取り出せます。
          </p>
          <h3>fetchを呼ぶ直前の値と型</h3>
          <p>
            Rubyの値がどのクラスのオブジェクトかは <code>.class</code>{' '}
            で分かります。この章ではこのクラスを型と呼びます。
            <code>"2"</code> の型は文字列の <code>String</code>、<code>2</code> の型は整数の{' '}
            <code>Integer</code> です。ハッシュではこの2つが別のキーになります。
          </p>
          {inspect('index', 'fetchを呼ぶ直前の値を比べる')}
          <p>
            URLの <code>number=2</code> から受け取った <code>params[:number]</code>{' '}
            は文字列ですが、名簿のキーは整数です。この違いだけで同じ例外が発生するかを、名簿を1人分に減らして試しましょう。
          </p>
          <SmallLookup active={tab === 2} />
          <p>
            整数の <code>2</code>{' '}
            を渡すと「伊藤」が返ります。同僚がローカルで試したのはこの条件だったので、エラーになりませんでした。
          </p>
          <h3>開発環境でデバッガーを使う</h3>
          <p>
            デバッガーは実行中のプログラムを一時停止し、変数の値などを調べるツールです。Rails 7.0以降の{' '}
            <code>rails new</code> で作ったアプリでは、開発環境とテスト環境で <code>debug</code>{' '}
            gemを使えます。調べたい行の直前に <code>binding.break</code>{' '}
            と書くと、そこで処理が止まります。Rails 6.1までの <code>rails new</code> では代わりに{' '}
            <code>byebug</code> gemが入り、<code>byebug</code> と書いて処理を止めます。pry-byebugというgemを使うアプリで書くのは{' '}
            <code>binding.pry</code> です。
          </p>
          <CodeBlock
            lang="rb"
            title="ローカル環境のコードに、一時的に binding.break を入れる"
            code={'index = rows.to_h\nbinding.break\nindex.fetch(number)'}
          />
          <p>
            この状態で番号を検索すると、<code>bin/rails server</code> を実行しているターミナルに{' '}
            <code>(rdbg)</code> と表示されます。その後に続けて、調べたい式を入力します。
          </p>
          <CodeBlock
            lang="txt"
            title="デバッガーで値と型を確認した結果"
            code={
              '(rdbg) p number\n=> "2"\n(rdbg) p number.class\n=> String\n(rdbg) p index.keys\n=> [2, 3]\n(rdbg) p index.keys.first.class\n=> Integer'
            }
          />
          <p>
            <code>p</code> は、後に書いた式の値を表示します。<code>bt</code> はバックトレースを表示し、
            <code>continue</code>{' '}
            は処理を再開します。停止している間はリクエストのレスポンスが返らないので、自分だけが使う環境で試してください。調べ終えたら{' '}
            <code>binding.break</code> の行を削除します。
          </p>
        </>
        <>
          <h2>再現テストを書いて修正する</h2>
          <p>
            名簿が1件だけでも、番号を文字列で渡すと同じ <code>KeyError</code>{' '}
            が発生しました。再現に必要な条件だけを残したこの例を、第5章のRSpecでテストにします。
          </p>
          <CodeBlock title="lookup_spec.rb" lang="rb" code={spec} />
          <p>
            <code>条件 ? A : B</code> は三項演算子で、条件を満たせばA、満たさなければBになります。環境変数{' '}
            <code>LOOKUP</code> が <code>before</code> のときは修正前の <code>Roster</code>
            、それ以外は修正後の <code>FixedRoster</code> をテストします。
            <code>LOOKUP=before bundle exec rspec lookup_spec.rb</code>{' '}
            のようにコマンドの前に書くと、その1回の実行だけに環境変数を渡せます。修正後のコードを試すときは{' '}
            <code>LOOKUP=after</code> にします。
          </p>
          <p>
            <code>described_class</code> は <code>RSpec.describe</code>{' '}
            に渡したクラスを指します。どちらのクラスでもテストの条件は同じで、文字列の <code>"2"</code>{' '}
            を渡して「伊藤」が返るかを確認します。
          </p>
          <CodeBlock title="roster.rb（修正後）" lang="rb" code={after} />
          <p>
            今回はハッシュを作るときに <code>id.to_s</code> で予約番号を文字列に変換します。
            <code>|id, name|</code> に入るのは予約番号と名前の1組で、ブロックが返す{' '}
            <code>[id.to_s, name]</code> がハッシュのキーと値になります。
            <code>{'fetch(number) { nil }'}</code> はキーがないときに例外を発生させず、<code>nil</code>{' '}
            を返します。
          </p>
          <p>
            予約には名前が必須なので、<code>nil</code> は名前が見つからなかったことを表します。呼び出し元は{' '}
            <code>name.nil?</code>{' '}
            のときに404を返すので、キャンセル済みの1番や別のイベントの4番を検索しても、参加者の名前は表示されません。
          </p>
          <Rows
            label="修正前後のテストと検索の結果"
            columns={['コード', 'RSpecの結果', '主催者が2番を検索した結果']}
            rows={[
              ['修正前', records.tests[0], 'HTTP ' + failed.status],
              ['修正後', records.tests[1], 'HTTP ' + repaired.status + '　伊藤'],
            ]}
          />
          {inspect('index', '修正後のキーと番号の型を見る', true)}
          <p>
            テストが通ったら、問い合わせと同じURLでもう一度確認します。実習では予約番号を変えたり「別の主催者」を選んだりして、表示してはいけない名前が出ていないかも確認できます。
          </p>
          <h3>入力された番号を整数に変換してもよいか</h3>
          <p>
            文字列を整数に変換する <code>to_i</code> を使えば、<code>"2"</code>{' '}
            は整数の2になります。では、受付で <code>2x</code>{' '}
            と打ち間違えたら、誰の名前が表示されるでしょうか。
          </p>
          <CodeBlock
            title="入力を整数に変換してから検索した場合"
            lang="rb"
            code={'index = { 2 => "伊藤" }\n"2x".to_i  # => 2\nindex.fetch("2x".to_i)  # => "伊藤"'}
          />
          <p>
            <code>to_i</code> は先頭から数字として読める部分だけを整数にするので、末尾の <code>x</code>{' '}
            を無視します。今回は入力された値をそのまま使い、名簿の番号のほうを文字列に変換しました。「2x」で伊藤さんが表示されないことを確認してください。
          </p>
          {inspect('response', '修正後のコードで「2x」を検索する', true, '2x')}
          <h3>調査結果をチームに報告する</h3>
          <p>
            「ステージングサーバーの設定が原因かもしれない」のように、まだ確認していない予想を仮説と呼びます。今回はローカル環境でも、文字列を渡すと同じ例外が発生しました。報告には再現できた条件と、修正後に同じ操作を試した結果を書きます。
          </p>
          <blockquote>
            主催者の一覧には2番と3番が表示され、番号で検索したときだけ500になりました。URLから受け取った番号は文字列、名簿のキーは整数でした。キーを文字列に変換すると、同じURLで伊藤さんが表示されました。キャンセル済みの1番と、別の主催者からの検索は404になります。
          </blockquote>
          <p>
            次の章では <code>rows</code> を取得した <code>pluck</code>{' '}
            を調べます。Railsには同じ名前のメソッドがいくつもあります。実際に呼び出されたのがどのメソッドかを、どうやって調べればよいでしょうか。
          </p>
        </>
      </Reading>
    </>
  )
}
