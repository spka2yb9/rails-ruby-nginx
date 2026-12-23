import { useRef, useState } from 'react'
import { ChevronRight, Play } from 'lucide-react'
import { Reading, Hint } from '../components/Lesson'
import { Workshop, Rows } from '../components/Workshop'
import { CodeBlock } from '../components/code'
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
  const panel = useRef<HTMLDivElement>(null)
  const run = diagnose(setup)
  function replay(step: number, label: string) {
    return (
      <button
        onClick={() => {
          change(cases[step])
          panel.current?.focus({ preventScroll: true })
          panel.current?.scrollIntoView({ block: 'start' })
        }}
      >
        {label}
        <ChevronRight size={16} />
      </button>
    )
  }
  return (
    <>
      <div className="boot-lab" tabIndex={-1} ref={panel}>
        <Workshop
          record
          label="Railsが起動しない原因を調べる"
          left={<Comparison setup={setup} index={run.index} />}
          right={<Probe run={run} setup={setup} change={change} />}
        />
      </div>
      <Reading id="19" tab={tab}>
        <>
          <h2>サーバーのRubyのバージョンを確認する</h2>
          <p>
            第18章で調べたのは、これまで動いていたアプリのログです。今度はチームで変更したアプリを、ステージング用に用意した空のデータベースにつないで試します。まずは天体観測会のデータを1件登録し、Railsから読めるようにします。
          </p>
          <p>
            ローカルでは動いたのに、web01 では最初の <code>bundle check</code>{' '}
            がエラーになりました。<code>bundle check</code>{' '}
            は、アプリに必要なRubyとgemがそろっているかを調べるコマンドです。エラーメッセージには2つのバージョンが出ています。web01
            で使っているRubyが 3.3.0、アプリが指定しているRubyが 3.4.8 です。
          </p>
          <CodeBlock lang="sh" title="アプリのある /srv/events で実行する" code={'ruby -v\nbundle check'} />
          <p>
            <code>ruby -v</code>{' '}
            は、使っているRubyのバージョンだけを表示します。上の「ローカルで同じコマンドを実行した結果」を開くと、ローカルでは{' '}
            <code>bundle check</code> が成功し、Railsが設定を読み込めたことも分かります。
          </p>
          <h3>Rubyのバージョンを指定している場所</h3>
          <p>
            gemは、Rubyのライブラリを配布するためのパッケージです。第2章で使ったBundlerはアプリに必要なgemの組み合わせとバージョンを管理するツールで、必要なgemは{' '}
            <code>Gemfile</code>{' '}
            に書きます。このアプリでは、次のファイルの2行目でRubyのバージョンも指定しています。
          </p>
          <CodeBlock
            title="Gemfile から抜粋"
            lang="rb"
            code={'source "https://rubygems.org"\nruby "3.4.8"\ngem "rails", "8.1.2"\ngem "puma", "7.2.0"'}
          />
          <p>
            Bundlerが選んだgemのバージョンは <code>Gemfile.lock</code>{' '}
            に記録されます。Railsが内部で使うgemもここに含まれます。チームではこのファイルもGitで共有します。
          </p>
          <p>
            web01 には、どちらのバージョンのRubyもインストールしてあります。「Ruby 3.4.8
            に切り替えて再実行」を押すと <code>bundle check</code>{' '}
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
            環境変数は、プログラムを起動するときに外から渡す、名前の付いた値です。Rubyでは <code>ENV</code>{' '}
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
            は、その環境変数がなければ <code>KeyError</code>{' '}
            という例外を発生させます。次のコマンドは値を表示せず、設定されているかどうかだけを調べます。環境変数はシェルごとに違うことがあるので、Railsを起動するシェルで実行します。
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
          {replay(1, 'DB_PASSWORD がない状態に戻す')}
        </>
        <>
          <h2>書き込む前に接続先のデータベースを確認する</h2>
          <p>
            Railsは環境変数 <code>RAILS_ENV</code> で指定した環境の設定を読み込みます。このアプリでは{' '}
            <code>config/environments/staging.rb</code> を用意し、ステージング環境を <code>staging</code>{' '}
            という名前にしました。起動するときは <code>RAILS_ENV</code> に <code>staging</code>{' '}
            を指定します。web01 では環境変数として設定してあるので、この後のコマンドには書いていません。
          </p>
          <p>
            <code>bin/rails runner</code>{' '}
            は、アプリを読み込んだ状態でRubyのコードを実行するコマンドです。次の例ではRailsが選んだ環境名とデータベース名を1行ずつ表示します。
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
            に書いてあり、イベントIDが7の天体観測会を登録します。実行した後は件数が1になります。テーブルがすでにそろっていれば、
            <code>db:prepare</code> を繰り返し実行しても初期データが重複して登録されることはありません。
          </p>
          {replay(2, '接続先のデータベースが違う状態に戻す')}
        </>
        <>
          <h2>1つ直すたびに、同じコマンドを実行し直す</h2>
          <p>
            テーブルを作成した後で、上の「DB_PASSWORD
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
            web01 のRubyを 3.4.8 にそろえ、DB_PASSWORD が設定されていることと接続先を確認しました。空の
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
