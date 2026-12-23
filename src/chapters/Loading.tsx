import { useRef, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import type { ChapterProps } from '../desk'
import { Reading, Hint } from '../components/Lesson'
import { CodeBlock } from '../components/code'
import { Decision, Rows } from '../components/Workshop'
import { firstView, pickCase, type Change, type LoadingView } from '../labs/loading'
import { LoadingLab } from './LoadingLab'
import controller from '../../examples/runtime/lab/app/controllers/roster_controller.rb?raw'
import title from '../../examples/runtime/lab/app/models/roster_title.rb?raw'
import settings from '../../examples/runtime/lab/config/initializers/roster.rb?raw'
import env from '../../examples/runtime/lab/config/environment.rb?raw'
import development from '../../examples/runtime/lab/config/environments/development.rb?raw'
import production from '../../examples/runtime/lab/config/environments/production.rb?raw'

function excerpt(file: string) {
  return file
    .split('\n')
    .filter((line) => !line.includes('LOAD_LOG'))
    .join('\n')
    .trim()
}
const fixed = pickCase('mismatch').repair!

export function Loading({ tab }: ChapterProps) {
  const [view, move] = useState<LoadingView>(firstView)
  const lab = useRef<HTMLDivElement>(null)
  function show(change: Change, step: number, label: string) {
    return (
      <button
        onClick={() => {
          move({ change, step })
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
      <div ref={lab} className="server-panel" tabIndex={-1}>
        <LoadingLab view={view} move={move} />
      </div>
      <Reading id="28" tab={tab}>
        <>
          <h2>名簿を開く前に読み込まれるファイル</h2>
          <p>
            第27章のモデルに書いた宣言はクラスを読み込んだときに実行されました。では、クラスを定義したファイルが読み込まれるのは、Railsが起動するときでしょうか。それとも、誰かが名簿を開いたときでしょうか。
          </p>
          <p>
            この章では名簿の見出しだけを返す小さなRailsアプリを使います。見出しは「受付 /
            名簿」です。「受付」は起動時の設定から、「名簿」は見出しを返すクラスから取得します。
          </p>
          <CodeBlock title="app/controllers/roster_controller.rb" lang="rb" code={excerpt(controller)} />
          <p>
            文字列の中に書いた <code>{'#{ }'}</code> は、かっこの中の式の結果に置き換えられます。<code>show</code>{' '}
            アクションは <code>prefix</code> と <code>RosterTitle.text</code>{' '}
            をつないだ文字列を返します。<code>config.x</code>{' '}
            はアプリ独自の設定を保存する場所で、このアプリでは <code>roster_prefix</code>{' '}
            に「受付」を設定しています。
          </p>
          <h3>Railsの初期化</h3>
          <p>
            第19章ではRailsを起動するときに環境を選びました。開発用の <code>development</code> でも本番用の{' '}
            <code>production</code> でも、共通の設定の後に環境ごとの設定を読み込みます。
          </p>
          <CodeBlock title="config/environment.rb" lang="rb" code={excerpt(env)} />
          <p>
            <code>require_relative</code>{' '}
            はこのファイルからの相対パスで別のファイルを読み込みます。ここでは同じディレクトリの{' '}
            <code>application.rb</code> を読み込み、続けて <code>initialize!</code>{' '}
            を呼び出しています。アプリを動かすために設定の読み込みや準備を進める処理を、初期化と呼びます。
          </p>
          {show('model', 0, '起動時に実行された行を順番に見る')}
          <p>
            それぞれの環境の「実行した順番」を上から読んでいきましょう。行を選ぶと説明が開きます。環境ごとの設定の次に実行されるのは{' '}
            <code>config/initializers/roster.rb</code> です。<code>config/initializers</code>{' '}
            に置く、起動時の設定や準備を書いたファイルをイニシャライザと呼びます。
          </p>
          <CodeBlock title="config/initializers/roster.rb" lang="rb" code={excerpt(settings)} />
          <h3>初期化の途中で順番を記録する</h3>
          <CodeBlock
            title="config/application.rb に書いた記録用の処理"
            lang="rb"
            code={
              'config.to_prepare { LOAD_LOG << "prepare" }\nconfig.before_eager_load { LOAD_LOG << "eager" }\nconfig.after_initialize { LOAD_LOG << "ready" }'
            }
          />
          <p>
            <code>LOAD_LOG</code> は実行した順番を記録するために用意した配列です。<code>&lt;&lt;</code>{' '}
            で配列の末尾に要素を追加します。第27章で学んだブロックを次の3つのメソッドに渡すと、Railsがそれぞれのタイミングで実行します。
          </p>
          <Rows
            label="記録に使った3つのメソッド"
            columns={['メソッド', 'ブロックが実行されるタイミング']}
            rows={[
              ['to_prepare', '起動中と、コードを再読み込みするとき'],
              ['before_eager_load', '起動中に対象のファイルをまとめて読み込む直前。このアプリでは本番環境だけ'],
              ['after_initialize', '初期化が終わった後'],
            ]}
          />
          <Hint>
            この表と実習に載せたのは、記録用のコードを書いた場所だけです。Railsの初期化ではほかの処理も実行されます。また、この章では第20章のPumaを使わず、それぞれの環境で起動したRailsアプリにテストから直接リクエストを送りました。
          </Hint>
        </>
        <>
          <h2>RosterTitleのファイルが読み込まれる仕組み</h2>
          <p>
            <code>show</code> アクションは <code>RosterTitle.text</code>{' '}
            を呼び出しています。ところが、このクラスのファイルを <code>require_relative</code>{' '}
            で読み込むコードはどこにもありません。
          </p>
          <CodeBlock title="app/models/roster_title.rb" lang="rb" code={excerpt(title)} />
          <p>
            <code>RosterTitle</code>{' '}
            のように大文字で始まる名前はRubyの定数です。ここではクラスの名前として使っています。
            <code>text</code>{' '}
            は第27章で説明したクラスメソッドです。このクラスはテーブルのレコードを表さないので、
            <code>ActiveRecord::Base</code> を継承していません。
          </p>
          <h3>ファイルのパスと定数名の対応</h3>
          <p>
            Railsでは、Zeitwerkというライブラリがファイルと定数の対応を管理します。対応を決めるときに基準にするディレクトリを自動読み込みパスと呼び、
            <code>app/models</code> もその1つです。このアプリでは標準の命名規則を使います。
          </p>
          <Rows
            label="ファイルのパスと、対応する定数名"
            columns={['app/models からのパス', 'ファイルで定義する定数']}
            rows={[
              ['event.rb', 'Event'],
              ['roster_title.rb', 'RosterTitle'],
              ['reports/roster_title.rb', 'Reports::RosterTitle'],
            ]}
          />
          <p>
            ファイル名をアンダースコアで区切り、それぞれの単語の先頭を大文字にしてつなぐと定数名になります。サブディレクトリは定数を区別するための名前空間になります。最後の行は
            Reports という名前空間の中の RosterTitle を表し、<code>::</code> で区切って書きます。
          </p>
          {show('model', 0, 'roster_title.rb が読み込まれるタイミングを比べる')}
          <p>
            起動した時点で <code>app/models/roster_title.rb</code>{' '}
            を読み込んでいるのは本番環境だけです。「最初の表示へ」を押すと、今度は開発環境で <code>show</code>{' '}
            の実行が始まった後にこのファイルが読み込まれます。
          </p>
          <h3>ファイルを読み込むタイミング</h3>
          <p>
            定数が初めて使われたときに、対応するファイルを読み込む仕組みを自動読み込みと呼びます。これに対して、起動中に対象のファイルをまとめて読み込むことをeager
            loadingと呼びます。どちらもファイル名と定数名の対応は同じです。Active
            Recordで関連データをまとめて取得することもeager
            loadingと呼びますが、この章ではRubyのファイルを読み込むほうを指します。
          </p>
          <CodeBlock
            title="ファイルを読み込まずに、自動読み込みの登録を調べる"
            lang="rb"
            code={'Object.autoload?(:RosterTitle)'}
          />
          <p>
            開発環境を起動した直後にこのコードを実行すると、<code>RosterTitle</code>{' '}
            に対応するファイルのパスが返ります。読み込んだ後は <code>nil</code>{' '}
            です。自動読み込みの対象として登録されていない場合も <code>nil</code>{' '}
            になるので、実習ではファイルの先頭の行が実行されたことも記録しました。
          </p>
          <Hint>
            先に <code>RosterTitle.method(:text)</code>{' '}
            を実行すると、調べるためのコードがきっかけになってモデルのファイルが読み込まれます。最初に読み込まれるタイミングを知りたいときは、実行する順番に注意しましょう。
          </Hint>
        </>
        <>
          <h2>ファイルを変更しても表示が変わらないとき</h2>
          <p>
            受付の担当者から「当日使う名簿だと分かるようにしてほしい」と依頼がありました。モデルが返す「名簿」を「当日名簿」に変更します。アプリはまだ再起動しません。
          </p>
          {show('model', 2, 'モデルのファイルを変更した後から試す')}
          <p>
            「もう一度表示する」を押すと、開発環境は「受付 / 当日名簿」、本番環境は「受付 /
            名簿」を返します。それぞれの環境の設定ファイルで、次の2つの設定が何を決めているかを見てみましょう。
          </p>
          <CodeBlock title="config/environments/development.rb" lang="rb" code={excerpt(development)} />
          <CodeBlock title="config/environments/production.rb" lang="rb" code={excerpt(production)} />
          <p>
            <code>eager_load</code> は起動中に対象のファイルをまとめて読み込むかどうか、
            <code>enable_reloading</code>{' '}
            は起動した後にコードを再読み込みできるかどうかの設定です。環境の名前だけで判断せず、自分のアプリで両方の設定を確認してください。
          </p>
          <h3>再読み込みで作り直されるクラス</h3>
          <p>
            今回の開発環境では次のリクエストを処理する前にファイルの変更を検知します。変更があると、Railsは再読み込みの対象になっている定数をいったん削除します。その後、アクションが{' '}
            <code>RosterTitle</code> を使うときに新しいクラスが作られます。
          </p>
          <CodeBlock
            title="最初の表示で使ったクラスと比べる"
            lang="rb"
            code={
              '# 最初に表示した後、クラスを変数に代入しておく\nprevious = RosterTitle\n\n# ファイルを変更し、もう一度表示した後に比べる\nRosterTitle.equal?(previous)'
            }
          />
          <p>
            <code>equal?</code> は2つの値が同じオブジェクトかどうかを調べるメソッドです。開発環境の結果は{' '}
            <code>false</code>、本番環境の結果は <code>true</code>{' '}
            でした。イニシャライザで設定したオブジェクトなど、再読み込みされない場所に以前のクラスを保持していると、再読み込みの後も古いコードを呼び続けることがあります。
          </p>
          <h3>イニシャライザを変更する</h3>
          <p>次は、見出しの「受付」を設定しているイニシャライザを変更します。</p>
          {show('setting', 2, 'イニシャライザの「受付」を「本部」に変更する')}
          <p>
            もう一度表示するだけでは、どちらの環境も「受付」のままです。「再起動する」を押し、「実行した順番」のどの行で設定を読み込み直したかを確認しましょう。続けて「再起動後に表示する」を押すと、どちらも「本部」になります。
          </p>
          <p>
            クラスに接続先のURLを設定する場合などは、再読み込みでクラスが作り直されると設定も消えます。再読み込みのたびに設定し直すには、<code>to_prepare</code>{' '}
            のブロックの中でクラスを参照します。このブロックは起動時に複数回呼ばれることもあるので、同じ処理を繰り返しても登録が重複しないように書きます。
          </p>
          <Hint>
            この実行記録では、アプリのディレクトリにあるファイルを直接書き換えました。変更の検知にはActiveSupport::FileUpdateCheckerを使っています。第23章のようにCapistranoでデプロイするときは、シンボリックリンクを切り替えた後に、Pumaがどのバージョンのコードを実行しているかも確認します。
          </Hint>
        </>
        <>
          <h2>本番環境で起動できない原因をデプロイ前に見つける</h2>
          <p>
            ファイル名はそのままで、クラス名の末尾に <code>s</code>{' '}
            を1文字付けてしまったとします。以前から動いている本番環境で名簿を表示できていても、変更後のコードで新しいプロセスを起動できるでしょうか。
          </p>
          {show('mismatch', 3, 'クラス名を間違えた後の表示を見る')}
          <p>
            開発環境では見出しを作るときに <code>Zeitwerk::NameError</code>{' '}
            が発生します。本番環境では読み込み済みのクラスを使うので、この時点では名簿を表示できます。「再起動する」を押すとどうなるでしょうか。
          </p>
          <p>
            本番環境はモデルのファイルを読み込んだところで起動に失敗します。開発環境は起動できますが、最初に名簿を開いたときにエラーになります。どちらも、
            <code>RosterTitle</code> を定義するはずのファイルで <code>RosterTitles</code>{' '}
            を定義していることが原因です。
          </p>
          <h3>ファイル名と定数名の対応を検査する</h3>
          <CodeBlock
            title="クラス名を間違えたまま実行した結果の抜粋"
            lang="txt"
            code={'$ bin/rails zeitwerk:check\n' + pickCase('mismatch').check}
          />
          <p>
            このコマンドは対象のファイルをまとめて読み込み、ファイル名どおりの定数が定義されているかを検査します。エラーには問題のあるファイルのパスと、定義されるはずだった定数名が表示されます。実行に使った一時ディレクトリのパスは省略しました。
          </p>
          <p>
            コントローラーが使っているのは単数形の <code>RosterTitle</code> です。余分な <code>s</code>{' '}
            を削除し、もう一度検査します。検査が成功しても、見出しが正しく表示されるかどうかは別に確認します。
          </p>
          <details className="repair-result">
            <summary>クラス名を修正した後の検査結果と、本番環境の見出しを見る</summary>
            <CodeBlock
              lang="txt"
              title="修正後の実行記録"
              code={[
                '$ bin/rails zeitwerk:check',
                fixed.check,
                '',
                'GET /roster',
                'HTTP ' + fixed.first.status,
                fixed.first.body,
              ].join('\n')}
            />
            <p>
              検査が成功した後、本番環境の設定でアプリを新しく起動しました。起動中にモデルを読み込めたことと、同じURLで「受付
              / 名簿」が返ることを確認しました。
            </p>
          </details>
          <Decision
            label="デプロイする前に確認すること"
            hint="出荷一覧を作るクラスの名前を変更し、開発環境ではホーム画面だけを確認しました。デプロイする前に何を確認しますか。"
            options={[
              [
                'zeitwerk:checkを実行し、成功したらデプロイする',
                'ファイル名と定数名の対応は確認できます。ただし、出荷一覧のコードに以前のクラス名が残っていても、この検査では見つかりません。',
              ],
              [
                'zeitwerk:checkを実行し、出荷一覧も実際に開く',
                'ファイル名と定数名が対応していることと、変更した処理で注文を表示できることを、それぞれ確認できます。',
              ],
            ]}
          />
          <p>
            ここまでで、アクションが見出しを作るときに発生するエラーと、それより前の起動中に発生するエラーを区別できました。次の章ではリクエストを受け取ってから{' '}
            <code>show</code> が呼び出されるまでの処理を追います。
          </p>
        </>
      </Reading>
    </>
  )
}
