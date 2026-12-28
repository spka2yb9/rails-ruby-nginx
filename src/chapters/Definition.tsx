import { useState } from 'react'
import { Hint, Reading } from '../components/Lesson'
import { Decision, Rows } from '../components/Workshop'
import { CodeBlock } from '../components/code'
import { Panel, usePanel } from '../components/Lab'
import type { ChapterProps } from '../desk'
import { DefinitionLab } from './DefinitionLab'
import { titleExample, baseTitle } from '../labs/investigateRuby'
import records from '../../examples/investigation/records.json'

const settingsCode = `class Settings
  def initialize(values)
    @values = values
  end

  def method_missing(name, *args)
    @values.key?(name) ? @values[name] : super
  end

  def respond_to_missing?(name, include_private = false)
    @values.key?(name) || super
  end
end

settings = Settings.new({capacity: 30})
settings.capacity         # => 30
m = settings.method(:capacity)
m.owner                   # => Settings
m.source_location         # => nil`

function Pluck() {
  const [mode, change] = useState(0)
  const target = records.pluck[mode]
  const code =
    'query = event.reservations.confirmed.order(:id)\nreceiver = query' +
    (target.mode === 'loaded' ? '.load' : target.mode === 'array' ? '.to_a' : '') +
    '\nm = receiver.method(:pluck)\np receiver.class\np m.owner\np m.source_location\nreceiver.pluck(:id, :name)'
  return (
    <div className="pluck-compare">
      <div role="group" aria-label="pluckのレシーバー" className="row">
        <button aria-pressed={mode === 0} onClick={() => change(0)}>
          Relationのまま呼ぶ
        </button>
        <button aria-pressed={mode === 1} onClick={() => change(1)}>
          to_a で配列にしてから呼ぶ
        </button>
        <button aria-pressed={mode === 2} onClick={() => change(2)}>
          load で読み込んでから呼ぶ
        </button>
      </div>
      <CodeBlock lang="rb" title="イベント7の予約で pluck の定義元を調べる" code={code} />
      <div aria-live="polite">
        <Rows
          label="pluckを呼ぶ直前に調べた結果"
          columns={['式', '結果']}
          rows={[
            ['receiver.class', target.receiver],
            ['m.owner', target.owner],
            ['m.source_location', target.gem + '/lib/' + target.file + ':' + target.line],
          ]}
        />
        <div className="pluck-route">
          <span>呼び出された pluck の順番</span>
          {target.calls.map((owner) => owner + '#pluck').join(' → ')}
        </div>
        <Rows
          label="pluckの中で実行された行の抜粋"
          columns={['行番号', target.file]}
          rows={[[String(target.line), target.code], ...target.branches.map((pair) => pair.map(String))]}
        />
        <div className="pluck-timing">
          {[target.before, target.during].map((queries, i) => (
            <div key={i} className={queries.length ? 'queried' : ''}>
              <h3>{i ? 'pluck の実行中' : 'pluck を呼ぶ前'}</h3>
              {queries.length ? (
                <pre>
                  {queries[0]
                    .replaceAll(' FROM ', '\nFROM ')
                    .replaceAll(' WHERE ', '\nWHERE ')
                    .replaceAll(' AND ', '\n  AND ')
                    .replaceAll(' ORDER BY ', '\nORDER BY ')}
                </pre>
              ) : (
                <span>予約を検索するSQLなし</span>
              )}
            </div>
          ))}
        </div>
        <Rows
          label="pluckの戻り値"
          columns={['予約番号', '名前']}
          rows={target.rows.map((r) => r.map(String))}
        />
        <p>
          {target.mode === 'array'
            ? '先に to_a ですべてのカラムを読み込みました。147行目では、配列に入った予約から予約番号と名前を順に取り出しています。pluck の実行中に追加のSQLは発行されていません。'
            : target.mode === 'loaded'
              ? '先に load ですべてのカラムを読み込みました。304行目の条件を満たしたので、305行目で、読み込み済みの配列に対して pluck を呼び出しています。'
              : 'まだ予約を読み込んでいないので、304行目の条件を満たしません。320行目で必要なカラムを指定し、予約番号と名前だけを取得するSQLを発行しました。'}
        </p>
      </div>
    </div>
  )
}

export function Definition({ tab }: ChapterProps) {
  const [example, change] = useState({ ...titleExample, revision: 0 })
  const { panel, show } = usePanel()
  const preset = (label: string, mixin = '', code = baseTitle) =>
    show(label, () => change({ mixin, code, revision: example.revision + 1 }))
  return (
    <>
      <Panel ref={panel} shared>
        <DefinitionLab key={example.revision} initial={example} />
      </Panel>
      <Reading id="28" tab={tab}>
        <>
          <h2>どちらのtitleメソッドが呼ばれるか</h2>
          <p>
            第27章で調べた <code>find_name</code>{' '}
            は自分たちで書いたメソッドでした。Railsのコードを検索すると、同じ名前のメソッドが別々のファイルで見つかることがあります。Rubyはその中からどうやって1つを選ぶのでしょうか。
          </p>
          <p>
            名簿の見出しを作るコードで試します。この章の <code>Roster</code>{' '}
            は見出しを作る実習用のクラスで、第27章の番号検索とは別のプログラムです。
          </p>
          {preset('親クラスと子クラスだけのコードを開く')}
          <h3>レシーバー</h3>
          <CodeBlock lang="rb" title="実習の最後の2行" code={'page = Roster.new\npage.title'} />
          <p>
            第7章で説明したように、クラスから作ったオブジェクトをインスタンスと呼びます。ここでは{' '}
            <code>Roster.new</code> で作ったインスタンスを <code>page</code> に代入しました。
            <code>page.title</code> のようにメソッドを呼び出すとき、呼び出す対象のオブジェクト（ここでは{' '}
            <code>page</code>）をレシーバーと呼びます。
          </p>
          <p>
            <code>class Roster &lt; Page</code>{' '}
            はPageを親クラスにして、子クラスのRosterを定義する書き方です。親クラスのメソッドを子クラスでも使えるようにするこの仕組みを継承と呼びます。
          </p>
          <h3>superで親クラスのメソッドを呼び出す</h3>
          <p>
            「継承だけ」を選んだまま「Rubyを実行」を押してください。最初に見つかるのはRosterの{' '}
            <code>title</code> です。その中で <code>super</code>{' '}
            を実行すると、Rubyは今の定義の次から同じ名前のメソッドを探します。この例ではPageの{' '}
            <code>title</code> が見つかります。
          </p>
          <p>
            Pageの <code>title</code> が返した「名簿」に、Rosterの <code>title</code>{' '}
            が「（受付用）」を付けて返します。メソッドはRoster、Pageの順に呼び出され、戻り値はPage、Rosterの順に返ります。
          </p>
          <Hint>
            メソッドの中の <code>self</code> はレシーバーを指します。Pageの <code>title</code>{' '}
            を実行している間も、レシーバーは最初に作ったRosterのインスタンスのままです。実行結果の「self
            のクラス」を2行とも見てみましょう。
          </Hint>
          <p>
            次に「super を外す」を選んでもう一度実行してください。Pageにも <code>title</code>{' '}
            がありますが、呼び出しはどこで終わるでしょうか。
          </p>
        </>
        <>
          <h2>人数を付けるモジュールを組み込む</h2>
          <p>
            見出しに人数も付けてほしいと頼まれました。名簿と受付票の両方で使えるように、人数を付ける処理をモジュールにまとめます。モジュールはメソッドなどをまとめ、クラスに組み込めるようにするRubyの仕組みです。
          </p>
          <CodeBlock
            title="見出しに人数を付けるCountモジュール"
            lang="rb"
            code={'module Count\n  def title\n    super + "（2人）"\n  end\nend'}
          />
          <p>
            メソッドを探す順番に集中できるように、人数は2人に固定しました。モジュールをクラスに組み込んでメソッドを使えるようにするには、
            <code>include</code> か <code>prepend</code> を使います。
          </p>
          {preset('include Count から試す', 'include Count')}
          <p>
            最初に「Rubyを実行」を押し、次に「prepend
            Count」に変えてもう一度実行しましょう。Rubyがクラスやモジュールを順番に調べ、呼び出すメソッドを見つけることをメソッド探索と呼びます。RosterとCountのどちらを先に調べるかに注目してください。
          </p>
          <Rows
            label="titleを探す順番と見出し"
            columns={['組み込み方', 'メソッド探索の順番', '完成した見出し']}
            rows={[
              ['include Count', 'Roster → Count → Page', '名簿（2人）（受付用）'],
              ['prepend Count', 'Count → Roster → Page', '名簿（受付用）（2人）'],
            ]}
          />
          <p>
            Countが入る位置は、<code>include</code> ではRosterの後、<code>prepend</code>{' '}
            ではRosterの前です。どちらも先に呼ばれたメソッドが <code>super</code>{' '}
            の戻り値を待ち、最後に文字を付けます。
          </p>
          <h3>superを呼ばないメソッド</h3>
          <p>
            今度はRosterの <code>title</code> から <code>super</code>{' '}
            を外し、「当日名簿」をそのまま返すようにします。
          </p>
          {preset('Rosterの super を外して試す', 'include Count', '"当日名簿"')}
          <p>
            <code>include</code> ではRosterの <code>title</code> だけで呼び出しが終わります。
            <code>prepend</code>{' '}
            に変えると、先に呼ばれたCountがRosterの戻り値を受け取り、人数を付けます。どちらもPageの{' '}
            <code>title</code> は呼ばれません。
          </p>
          <p>
            クラス自身、組み込んだモジュール、親クラスをメソッド探索の順番に並べたものを継承チェーンと呼び、
            <code>Roster.ancestors</code> で確認できます。ただし、継承チェーンには <code>title</code>{' '}
            を定義していないクラスも含まれます。実習の「titleを探す順番」に並ぶのは、実際に <code>title</code>{' '}
            を定義しているものだけです。
          </p>
        </>
        <>
          <h2>メソッドが定義されたファイルと行を調べる</h2>
          <p>
            メソッドの定義元を調べるには、呼び出す直前で処理を止めると便利です。第27章で使ったデバッガーで{' '}
            <code>page.title</code> の直前に止め、次の式を順に実行します。
          </p>
          {preset('prepend Count のコードを開く', 'prepend Count')}
          <CodeBlock
            lang="rb"
            title="titleの定義元を調べる式"
            code={'m = page.method(:title)\nm.owner\nm.source_location\nm.super_method.owner'}
          />
          <p>
            <code>page.method(:title)</code> は <code>page.title</code>{' '}
            で呼び出されるメソッドを表すMethodオブジェクトを返します。この時点では見出しを作る処理は実行されません。
          </p>
          <Rows
            label="メソッドを調べるときに使う式"
            columns={['式', '分かること', 'この例の結果']}
            rows={[
              ['m.owner', '最初に呼ばれるメソッドを定義したクラスやモジュール', 'Count'],
              ['m.source_location', 'メソッドを定義したファイル名と行番号', '実習のコードの8行目'],
              ['m.super_method.owner', '次のメソッドを定義したクラスやモジュール', 'Roster'],
            ]}
          />
          <p>
            「Rubyを実行」を押した後、結果のCountとRosterを順に選んでみましょう。実習のコードで、対応する{' '}
            <code>def title</code>{' '}
            の行が強調表示されます。実習では文字列にしたコードを実行しているので、画面には行番号だけを表示します。
          </p>
          <p>
            次の定義がなければ、<code>super_method</code> は <code>nil</code> を返します。
            <code>nil</code> に続けて <code>owner</code> を呼ぶことはできません。メソッドの中で{' '}
            <code>super</code> を使っていなくても、次の定義があれば <code>super_method</code> で調べられます。
          </p>
          <h3>source_locationがnilになるメソッド</h3>
          <CodeBlock
            title="第27章で使ったfetchをRuby 3.4.8で調べた結果"
            lang="rb"
            code={
              'm = {2 => "伊藤"}.method(:fetch)\nm.owner            # => Hash\nm.source_location  # => nil'
            }
          />
          <p>
            Ruby 3.4.8の <code>Hash#fetch</code>{' '}
            はCで実装されているので、Rubyのファイル名と行番号は分かりません。第27章のバックトレースにあった4行目は、アプリが{' '}
            <code>fetch</code> を呼び出した行です。メソッドが定義された場所ではありません。
          </p>
          <h3>defの行がないメソッド</h3>
          <p>
            コードを検索しても <code>def</code>{' '}
            の行が見つからないのに、呼び出せるメソッドもあります。その1つが、設定の値を名前で読めるようにした次のようなクラスです。
          </p>
          <CodeBlock title="method_missingで値を返すクラス" lang="rb" code={settingsCode} />
          <p>
            <code>initialize</code> は <code>Settings.new</code>{' '}
            の中で呼び出されるメソッドで、渡されたハッシュを <code>@values</code> に代入します。
            <code>*args</code> の <code>*</code> は、渡された引数を1つの配列にまとめて受け取る書き方です。
          </p>
          <p>
            Rubyは、呼び出されたメソッドが見つからないと <code>method_missing</code>{' '}
            を呼び出します。このクラスは、受け取った名前がハッシュのキーにあれば値を返し、なければ{' '}
            <code>super</code> でいつもの <code>NoMethodError</code> を発生させます。
          </p>
          <p>
            この場合も <code>source_location</code> は <code>nil</code> ですが、<code>owner</code> から{' '}
            <code>Settings</code> だと分かります。そのクラスのファイルを開き、<code>method_missing</code>{' '}
            を探してください。<code>respond_to_missing?</code>{' '}
            は、その名前のメソッドを呼び出せるかをRubyに答えるメソッドです。定義していないクラスでは{' '}
            <code>method(:capacity)</code> が <code>NameError</code> になります。
          </p>
          <p>
            次の章では実行中に <code>define_method</code>{' '}
            で定義されるメソッドも読みます。このように、実行中にメソッドを定義したり、呼び出された名前を <code>method_missing</code>{' '}
            で受け取ったりする書き方を、メタプログラミングと呼びます。<code>def</code>{' '}
            で検索しても定義が見つからないので、自分たちのコードではふつうのメソッドで書けない場合に限って使います。
          </p>
        </>
        <>
          <h2>名簿で使ったpluckの実装を読む</h2>
          <p>
            第27章では <code>event.reservations.confirmed.order(:id)</code> に続けて{' '}
            <code>pluck(:id, :name)</code> を呼び出しました。次のコードの <code>query</code>{' '}
            は検索条件と並び順を保持するRelationというオブジェクトです。関連付けから作ったRelationなので、クラス名は{' '}
            <code>ActiveRecord::AssociationRelation</code>{' '}
            と表示されます。Relationは第32章で詳しく説明します。
          </p>
          <p>
            比較のために、<code>to_a</code> で予約を配列にしてから <code>pluck</code> を呼ぶ場合と、
            <code>load</code> で予約を読み込んでから同じRelationの <code>pluck</code>{' '}
            を呼ぶ場合も実行しました。まず「Relationのまま呼ぶ」と「to_a
            で配列にしてから呼ぶ」を比べましょう。レシーバーを変えると、定義元とSQLはどう変わるでしょうか。
          </p>
          <p>
            下の表には条件分岐の前後で実行された行を抜粋しました。定義の行にある <code>*column_names</code> と{' '}
            <code>*keys</code> は、前の節の <code>*args</code>{' '}
            と同じように引数をまとめて受け取ります。ここでは <code>[:id, :name]</code> が入ります。
          </p>
          <Pluck />
          <h3>ローカル環境で実装を読む</h3>
          <p>
            まずRailsコンソールで <code>Rails.version</code>{' '}
            を実行し、アプリが使っているRailsのバージョンを確認します。この章の実行記録はRails {records.rails}
            のものです。検索で見つけた記事と行番号が違うときは、自分のアプリで調べた <code>source_location</code>{' '}
            のファイルを開きます。
          </p>
          <CodeBlock
            lang="rb"
            title="メソッドを定義した行をファイルから読み込む"
            code={'file, line = m.source_location\nputs File.readlines(file)[line - 1] if file'}
          />
          <p>
            行番号は1から始まり、配列の添字は0から始まるので、1を引いています。定義が見つかったら、今回の条件でどの行が実行されるかを追います。
          </p>
          <p>
            ここで3つ目の「load で読み込んでから呼ぶ」を試しましょう。<code>query.load</code>{' '}
            は予約を読み込み、<code>query</code> 自身を返します。1つ目と同じように、最初は{' '}
            <code>ActiveRecord::Calculations#pluck</code> が呼ばれます。
          </p>
          <p>
            304行目の <code>loaded?</code> は予約を読み込み済みかどうか、<code>all_attributes?</code>{' '}
            は指定したカラムがすべてモデルの属性かどうかを調べます。今回は <code>&amp;&amp;</code>{' '}
            でつないだ条件を両方とも満たすので、305行目で読み込み済みの配列に対して <code>pluck</code>{' '}
            を呼び出します。
          </p>
          <p>
            配列に対して呼ばれた <code>Enumerable#pluck</code> は、RailsのActive
            Supportが追加したメソッドです。<code>keys.many?</code>{' '}
            は項目を2つ以上指定したかを調べる条件です。当てはまるときの <code>map</code>{' '}
            を読むと、配列に入った予約から値を順に取り出し、新しい配列にまとめていることが分かります。
          </p>
          <Hint>
            ここに表示しているのは、イベントを取得した後に <code>reservations</code>{' '}
            テーブルに対して発行されたSQLだけです。読みやすいように、カラム名などを囲むバッククォートを省き、改行を加えました。SQLはどの呼び方でも1本です。どの時点で、どのカラムを読み込んだかにも注目してください。
          </Hint>
          <h3>出荷一覧のSQLを調べる</h3>
          <p>
            通販サイトの出荷一覧で、<code>orders.pluck(:id)</code> を呼び出す直前に処理を止めました。
            <code>orders.class</code> は <code>Array</code>、<code>orders.method(:pluck).owner</code> は{' '}
            <code>Enumerable</code> です。ログには注文のすべてのカラムを読み込むSQLが出力されています。
          </p>
          <Decision
            label="注文のすべてのカラムを読み込んだ場所を探す"
            hint="すべてのカラムを読み込むSQLが、pluck を呼び出す前と後のどちらで発行されたかを考えてください。次に何をしますか。"
            options={[
              [
                'Active Recordの pluck がすべてのカラムを指定したと報告する',
                'この呼び出しで使われるのは Enumerable#pluck です。すべてのカラムを読み込むSQLは、この行より前に発行されています。',
                false,
              ],
              [
                'orders が配列になった場所と、その直前のSQLを調べる',
                'orders を配列にした場所をバックトレースからたどります。必要なカラムだけを取得できるかは、その場所と一覧で使う項目を確認してから判断します。',
                true,
              ],
            ]}
          />
        </>
      </Reading>
    </>
  )
}
