import { useState } from 'react'
import { Play } from 'lucide-react'
import { Reading, Hint } from '../components/Lesson'
import { Decision, Workshop, Rows } from '../components/Workshop'
import { CodeBlock } from '../components/code'
import { Panel, usePanel } from '../components/Lab'
import { diagnose, initial, inspectDatabase, countEvents, type Setup } from '../labs/prepare'
import type { ChapterProps } from '../desk'
import records from '../../examples/server_records.json'

const cases = [
  initial,
  { ...initial, ruby: true },
  { ...initial, ruby: true, secret: true },
  { ...initial, ruby: true, secret: true, staging: true },
]
function Command({ line }: { line: string }) {
  return (
    <>
      ${' '}
      {line.split('.').map((part, i) => (
        <span key={i}>
          {i > 0 && (
            <>
              .<wbr />
            </>
          )}
          {part}
        </span>
      ))}
    </>
  )
}
function Comparison({ setup, index }: { setup: Setup; index: number }) {
  const rows = [
    ['Ruby', '3.4.8', setup.ruby ? '3.4.8' : '3.3.0'],
    ['環境名', 'development', 'staging'],
    ['DB_PASSWORD', '設定済み', setup.secret ? '設定済み' : '未設定'],
    ['DB_NAME', 'events_dev', setup.staging ? 'events_staging' : 'events_demo'],
    ['ステージング用のテーブル', '対象外', setup.table ? '作成済み' : '未作成'],
  ]
  return (
    <>
      <h3>ローカルとサーバーの設定</h3>
      <div className="boot-compare">
        <table aria-label="ローカルとステージングサーバーの設定の比較">
          <thead>
            <tr>
              <th scope="col">項目</th>
              <th scope="col">ローカル</th>
              <th scope="col">web01</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([key, local, remote], n) => (
              <tr key={key} className={n === [0, 2, 3, 4][index] ? 'inspect' : undefined}>
                <th scope="row">{key}</th>
                <td>{local}</td>
                <td>{remote}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        チームから聞いたステージング環境の名前は <code>staging</code>、データベース名は{' '}
        <code>events_staging</code> です。
      </p>
      <details className="boot-local">
        <summary>ローカルで同じコマンドを実行した結果</summary>
        <pre>
          {'$ bundle check\n' + records.gems + '\n\n'}
          <Command line={inspectDatabase} />
          {'\n' + records.local}
        </pre>
      </details>
      <small>設定は教材用の例です。コマンドの出力は、実行した結果から確認に使う行を抜き出しています。</small>
    </>
  )
}
function Probe({
  setup,
  run,
  change,
}: {
  setup: Setup
  run: ReturnType<typeof diagnose>
  change: (setup: Setup) => void
}) {
  const current = run.lines.at(-1)!
  return (
    <div className="boot-check">
      <div role="status">
        <small>web01 での確認　{run.index === 4 ? '完了' : run.index + 1 + ' / 4'}</small>
        <h3>{run.title}</h3>
        <pre className="dark">
          <Command line={current.command} />
        </pre>
        <pre className={'log' + (current.failed ? ' failure' : '')}>{current.output}</pre>
        <p>{run.note}</p>
      </div>
      <button className={run.index === 4 ? '' : 'primary'} onClick={() => change(run.next)}>
        <Play size={15} />
        {run.label}
      </button>
      {setup.ruby && (
        <details className="env-check">
          <summary>パスワードの値を表示せずに確認する</summary>
          <pre>
            {`$ ruby -e 'puts ENV.key?("DB_PASSWORD")'\n` + (setup.secret ? records.present : records.absent)}
          </pre>
          <p>
            {setup.secret
              ? 'DB_PASSWORD は設定されています。値が正しいかは、実際に接続して確認します。'
              : 'DB_PASSWORD が設定されていません。'}
          </p>
        </details>
      )}
      {run.lines.length > 1 && (
        <details>
          <summary>ここまでに成功したコマンド</summary>
          {run.lines.slice(0, -1).map((line) => (
            <pre key={line.command}>
              <Command line={line.command} />
              {'\n' + line.output}
            </pre>
          ))}
          {setup.table && <pre>{'$ bin/rails db:prepare\n' + records.prepared}</pre>}
        </details>
      )}
    </div>
  )
}

export function Prepare({ tab }: ChapterProps) {
  const [setup, change] = useState(initial)
  const { panel, show } = usePanel()
  const run = diagnose(setup)
  const replay = (step: number, label: string) => show(label, () => change(cases[step]))
  return (
    <>
      <Panel ref={panel} shared>
        <Workshop
          record
          label="Railsが起動しない原因を調べる"
          left={<Comparison setup={setup} index={run.index} />}
          right={<Probe run={run} setup={setup} change={change} />}
        />
      </Panel>
      <Reading id="21" tab={tab}>
        <>
          <h2>サーバーのRubyのバージョンを確認する</h2>
          <p>
            第20章で調べたのは、これまで動いていた練習用のアプリのログです。このアプリは止めて、チームで変更したアプリのコードを同じ{' '}
            <code>/srv/events</code>{' '}
            に置き直しました。今度はステージング用に用意した空のデータベースにつなぎます。まずは天体観測会のデータを1件登録し、Railsから読めるようにします。
          </p>
          <p>
            コマンドは第20章と同じように、<code>deploy</code> で <code>web01</code>{' '}
            に接続して実行します。ローカルでは動いたのに、<code>web01</code> では最初の{' '}
            <code>bundle check</code> がエラーになりました。<code>bundle check</code>{' '}
            はアプリに必要なRubyとgemがそろっているかを調べるコマンドです。エラーメッセージには2つのバージョンが出ています。
            <code>web01</code> で使っているRubyが3.3.0、アプリが指定しているRubyが3.4.8です。
          </p>
          <CodeBlock lang="sh" title="web01 の /srv/events で実行する" code={'ruby -v\nbundle check'} />
          <p>
            <code>ruby -v</code>{' '}
            は使っているRubyのバージョンだけを表示します。実習の「ローカルで同じコマンドを実行した結果」を開くと、ローカルでは{' '}
            <code>bundle check</code> が成功し、Railsが設定を読み込めたことも分かります。
          </p>
          <h3>Rubyのバージョンを指定している場所</h3>
          <p>
            第2章で使った <code>bundle install</code> は、Bundlerというツールのコマンドです。Bundlerは{' '}
            <code>Gemfile</code>{' '}
            に書かれたgemの組み合わせとバージョンを管理します。このアプリでは次のファイルの2行目でRubyのバージョンも指定しています。
          </p>
          <CodeBlock
            title="Gemfile から抜粋"
            lang="rb"
            code={'source "https://rubygems.org"\nruby "3.4.8"\ngem "rails", "8.1.2"\ngem "puma", "7.2.0"'}
          />
          <p>
            この <code>Gemfile</code> はバージョンを1つに決めています。<code>rails new</code> が作る <code>Gemfile</code> には{' '}
            <code>gem "rails", "~&gt; 8.1.2"</code> と書かれています。<code>~&gt;</code>{' '}
            は、最後の数字だけが増えたバージョンも許可する指定です。この行なら、8.1.2以上で8.2.0より前のバージョンを選べます。数字を2つにして <code>~&gt; 8.1</code> と書くと、9.0より前のバージョンまで選べます。
          </p>
          <p>
            どちらの書き方でも、Bundlerが選んだgemのバージョンは <code>Gemfile.lock</code>{' '}
            に記録されます。Railsが内部で使うgemもここに含まれます。チームではこのファイルもGitで共有し、全員が同じバージョンを使います。
          </p>
          <p>
            この教材の記録を取った後、Ruby本体に重大な脆弱性が見つかりました。自分のアプリでRuby
            3.4を使うときは、修正された3.4.13以降を指定してください。第96章でRubyの脆弱性を調べる方法を扱います。
          </p>
          <p>
            <code>web01</code>{' '}
            にはどちらのバージョンのRubyもインストールしてあります。使うバージョンの切り替えにはrbenvのようなツールを使います。rbenvはアプリのディレクトリにある{' '}
            <code>.ruby-version</code> を読み、書かれているバージョンのRubyを選びます。
          </p>
          <p>
            「Ruby 3.4.8 に切り替えて再実行」を押すと <code>bundle check</code>{' '}
            が成功し、必要なgemがそろっていることを確認できます。続けて実行したRailsのコマンドは、別のエラーになりました。成功したコマンドの出力は「ここまでに成功したコマンド」で読めます。
          </p>
          {replay(0, 'Rubyのバージョンが違う状態に戻す')}
        </>
        <>
          <h2>パスワードを表示せずに環境変数を確認する</h2>
          <p>
            Railsの設定を表示しようとすると、<code>key not found: "DB_PASSWORD"</code>{' '}
            というエラーになりました。まだMySQLには接続していません。Railsが接続用のパスワードを読み込めず、設定を読む途中で終了しています。
          </p>
          <p>
            環境変数はプログラムを起動するときに外から渡す、名前の付いた値です。Rubyでは <code>ENV</code>{' '}
            で参照できます。次の設定ではデータベース名とパスワードを環境変数から読み込みます。
          </p>
          <CodeBlock
            lang="yml"
            title="config/database.yml の一部"
            code={
              'staging:\n  database: <%= ENV.fetch("DB_NAME") %>\n  password: <%= ENV.fetch("DB_PASSWORD") %>'
            }
          />
          <p>
            第4章のビューと同じように、<code>{'<%= %>'}</code>{' '}
            の中はRubyのコードです。このように名前だけを渡した <code>ENV.fetch</code>{' '}
            は、その環境変数がなければ <code>KeyError</code> という例外を発生させます。
          </p>
          <p>
            Railsはどの環境で起動しても、<code>database.yml</code>{' '}
            に書かれたRubyのコードをすべて実行します。この書き方をほかのアプリで使うと、<code>DB_PASSWORD</code>{' '}
            を設定していないローカル環境やCIでも、同じエラーで起動できません。<code>rails new</code>{' '}
            が作るファイルでは、環境変数がなくても例外にならない <code>ENV["…"]</code> を使っています。
          </p>
          <p>
            シェルで <code>export DB_NAME=events_staging</code>{' '}
            のように実行すると、その後に同じシェルから起動したプログラムに値が渡ります。ほかのシェルには渡らないので、設定されているかどうかは、Railsを起動するシェルで調べます。次のコマンドを使うと、値を表示せずに確認できます。
          </p>
          <CodeBlock
            lang="sh"
            title="web01 で、Railsを起動するのと同じシェルから実行する"
            code={`ruby -e 'puts ENV.key?("DB_PASSWORD")'`}
          />
          <p>
            <code>-e</code> は続けて書いたRubyのコードを実行するオプションです。環境変数が設定されていれば{' '}
            <code>true</code>、未設定なら <code>false</code> と表示します。値が空の文字列でも{' '}
            <code>true</code> になるので、この結果だけでは接続できるかどうかは分かりません。
          </p>
          <Hint>
            この教材では、管理者がステージング用のパスワードを安全な方法で設定したことにします。環境変数の一覧や接続用のURLには、パスワードなどの認証情報が含まれることがあります。調査メモには値を書かず、変数名と確認した結果だけを残します。
          </Hint>
          <Hint>
            ローカルでは環境変数を <code>.env</code>{' '}
            というファイルに書いておき、dotenvというgemでRailsの起動時に読み込むアプリもあります。パスワードを書くファイルなので、Gitにはコミットしません。新しく作ったRailsアプリでは、Gitに追加しないファイルを書く{' '}
            <code>.gitignore</code> に、最初から <code>/.env*</code> と書いてあります。
          </Hint>
          {replay(1, 'DB_PASSWORD がない状態に戻す')}
        </>
        <>
          <h2>書き込む前に接続先のデータベースを確認する</h2>
          <p>
            Railsは環境変数 <code>RAILS_ENV</code> で指定した環境の設定を読み込みます。このアプリでは{' '}
            <code>config/environments/staging.rb</code> を用意し、ステージング環境を <code>staging</code>{' '}
            という名前にしました。起動するときは <code>RAILS_ENV</code> に <code>staging</code> を指定します。
            <code>web01</code> では環境変数として設定してあるので、この後のコマンドには書いていません。
          </p>
          <p>
            <code>bin/rails runner</code>{' '}
            はアプリを読み込んだ状態でRubyのコードを実行するコマンドです。次の例ではRailsが選んだ環境名とデータベース名を1行ずつ表示します。
          </p>
          <CodeBlock lang="sh" title="Railsが読み込んだ設定を表示する" code={inspectDatabase} />
          <Rows
            label="表示された設定と作業予定の比較"
            columns={['項目', '表示された値', '作業予定']}
            rows={[
              ['環境名', 'staging', 'staging'],
              ['データベース名', 'events_demo', 'events_staging'],
            ]}
          />
          <p>
            環境名は合っていますが、データベース名はデモ用でした。このまま進めると、別のデータベースにテーブルを作るおそれがあります。接続先のホストとDBユーザーは確認済みで、違っていたのは{' '}
            <code>DB_NAME</code> で渡したデータベース名だけです。
          </p>
          <Hint>
            環境変数 <code>DATABASE_URL</code>{' '}
            の指定が接続先に影響するアプリもあります。別のサーバーに同じ名前のデータベースがあることも考えられるので、作業予定と比べるときは接続先のホスト名も確認します。
          </Hint>
          <details className="boot-source">
            <summary>接続設定を返すメソッドの定義元を調べる</summary>
            <p>
              第9章で使った <code>source_location</code> で、<code>connection_db_config</code>{' '}
              が定義されている場所を調べられます。ここでは <code>ActiveRecord::Base</code>{' '}
              に対して呼び出すメソッドを対象にします。
            </p>
            <CodeBlock
              title="bin/rails runner で実行するRuby"
              lang="rb"
              code={
                'method = ActiveRecord::Base.method(:connection_db_config)\npath, line = method.source_location\nputs method.owner, "#{File.basename(path)}:#{line}"'
              }
            />
            <p>
              1行目にはメソッドを定義したモジュールの名前、2行目にはファイル名と行番号を表示します。
              <code>File.basename</code> でファイル名だけを取り出し、ローカルのディレクトリ名は省いています。
            </p>
            <CodeBlock title="実行結果と、その行から3行分のコード" lang="txt" code={records.source} />
            <p>
              <code>connection_pool</code> は、データベースへの接続を管理するオブジェクトを返します。
              <code>connection_db_config</code>{' '}
              の戻り値は、そのオブジェクトが持つ接続設定です。先ほどのコマンドでは、ここから{' '}
              <code>.database</code>{' '}
              でデータベース名だけを取り出しました。設定を読めても、テーブルの内容を読めるかはまだ分かりません。
            </p>
          </details>
          <h3>空のデータベースにテーブルを作成する</h3>
          <p>
            接続先を直してから <code>Event.count</code> でイベントの件数を調べると、今度は <code>events</code>{' '}
            テーブルがないというエラーになります。第6章で学んだとおり、テーブルを作成する処理はマイグレーションに書いてあります。
            <code>bin/rails db:prepare</code>{' '}
            を実行すると、空のデータベースにテーブルを作成し、初期データも登録します。
          </p>
          <CodeBlock
            lang="sh"
            title="テーブルと初期データを用意し、イベントの件数を確認する"
            code={'bin/rails db:prepare\n' + countEvents}
          />
          <p>
            初期データは <code>db/seeds.rb</code>{' '}
            に書いてあり、イベントIDが7の天体観測会を登録します。実行した後は件数が1になります。Rails
            7.0までは、データベースがすでにあると初期データを登録しないので、続けて <code>bin/rails db:seed</code>{' '}
            を実行します。このアプリには{' '}
            <code>schema.rb</code>{' '}
            がないので、テーブルはマイグレーションを実行して作られます。実習の「ここまでに成功したコマンド」を開くと、
            <code>CreateEvents: migrated</code> という出力で確認できます。テーブルがすでにそろっていれば、
            <code>db:prepare</code> を繰り返し実行しても初期データが重複して登録されることはありません。
          </p>
          <Decision
            label="接続先が違ったとき"
            hint="図書館のアプリを、ステージングサーバーで初めて起動します。bin/rails db:prepare を実行する前に接続先を調べると、データベース名が library_production でした。どうしますか。"
            options={[
              [
                'テーブルはもうあるはずなので、そのまま実行する',
                'テーブルがあっても、未適用のマイグレーションは実行されます。確認の済んでいない変更で、本番のデータベースを書き換えてしまいます。',
                false,
              ],
              [
                '実行せずに接続先の設定を直し、もう一度データベース名を表示する',
                '書き込む前に、作業予定と同じデータベースにつながることを確認できます。本番用の設定がステージングに置かれていた理由も、管理者に伝えます。',
                true,
              ],
              [
                '本番のデータベースをバックアップしてから実行する',
                'バックアップがあっても、元に戻すまでは図書館の利用者に影響します。ステージングの作業のために、本番のデータベースに書き込む必要はありません。',
                false,
              ],
            ]}
          />
          {replay(2, '接続先のデータベースが違う状態に戻す')}
        </>
        <>
          <h2>1つ直すたびに、同じコマンドを実行し直す</h2>
          <p>
            テーブルを作成した後で、実習の「DB_PASSWORD
            だけを未設定に戻す」を押してください。テーブルは残っていますが、Railsが設定を読み込めないので、件数を調べるコマンドまで進めません。パスワードを設定し直すと、テーブルを作り直さなくても、イベントが1件あると表示されます。
          </p>
          <Rows
            label="エラーメッセージや出力から、次に調べることを決める"
            columns={['表示された内容', '次に調べること']}
            rows={[
              ['Your Ruby version', 'ruby -v の結果が Gemfile の指定と合うか'],
              ['key not found', '起動したプログラムに必要な環境変数が渡っているか'],
              ['events_demo', '設定から選ばれた接続先が作業予定と合うか'],
              ["Table … doesn't exist", '予定どおりの接続先に、必要なテーブルがあるか'],
            ]}
          />
          <p>
            確認した内容を、次に作業する人に伝えます。認証情報の値は書かず、確認した範囲と残っている作業が分かるようにします。
          </p>
          <blockquote>
            web01 のRubyを3.4.8にそろえ、DB_PASSWORD が設定されていることと接続先を確認しました。空の
            events_staging にテーブルを作成し、Event.count
            が1になるところまで確認済みです。募集ページが開くかどうかは、これから確認します。
          </blockquote>
          <p>
            件数を表示した <code>bin/rails runner</code>{' '}
            は、処理が終わるとすぐに終了します。ブラウザから届くリクエストを待ち受けるには、起動したまま動き続けるサーバーが必要です。次の章ではPumaを起動します。
          </p>
          {replay(3, 'テーブルを作成する前の状態に戻す')}
        </>
      </Reading>
    </>
  )
}
