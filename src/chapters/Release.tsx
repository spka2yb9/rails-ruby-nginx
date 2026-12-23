import { useRef, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { Hint, Reading } from '../components/Lesson'
import { Decision, Rows } from '../components/Workshop'
import { CodeBlock } from '../components/code'
import { ReleaseLab } from './ReleaseLab'
import { assetPath, checkRelease, current } from '../labs/release'
import { publish } from '../labs/deploy'
import type { ChapterProps } from '../desk'
import tasks from '../../examples/release/deploy.rb?raw'
import record from '../../examples/release_records.json'

export function Release({ tab }: ChapterProps) {
  const [step, open] = useState(0)
  const panel = useRef<HTMLDivElement>(null)
  function replay(step: number, label: string) {
    return (
      <button
        onClick={() => {
          open(step)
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
      <div className="server-panel" tabIndex={-1} ref={panel}>
        <ReleaseLab step={step} open={open} />
      </div>
      <Reading id="23" tab={tab}>
        <>
          <h2>レビュー済みのコードをステージングサーバーで動かす</h2>
          <p>
            第17章では予約の変更をレビューしやすい単位に分けました。次は、レビューが終わったコードをステージングサーバーに置き、チーム全員で試せるようにします。最初に置くアプリのバージョンをv1と呼びます。
          </p>
          <p>
            アプリをサーバーに置き、利用できる状態にする作業をデプロイと呼びます。前の章までは起動に必要な条件を1つずつ手作業で確認しました。この章では毎回同じ手順でファイルを配置できるように、Capistranoというツールを使います。
          </p>
          <p>
            ローカルでCapistranoを実行すると、SSHで接続したサーバーでコマンドが実行されます。Capistranoが実行する処理の単位をタスクと呼びます。今回デプロイするのは、第18章で接続したステージングサーバー{' '}
            <code>web01</code> の1台だけです。
          </p>
          <CodeBlock
            title="ローカルのGemfileに追加する例"
            lang="rb"
            code={'group :development do\n  gem "capistrano", "3.20.0", require: false\nend'}
          />
          <p>
            <code>group :development</code> は、開発するときだけ使うgemをまとめる指定です。
            <code>require: false</code>{' '}
            を付けたgemは、Railsの起動時に自動では読み込まれません。Capistranoは予約アプリの中ではなく、次のようにコマンドから使います。
          </p>
          <CodeBlock
            title="ローカルでgemをインストールし、設定ファイルのひな形を作る"
            lang="sh"
            code={'bundle install\nbundle exec cap install'}
          />
          <p>
            <code>bundle exec</code>{' '}
            は第20章でPumaを起動したときにも使いました。ここではプロジェクトのGemfileで指定したCapistranoの{' '}
            <code>cap</code> コマンドを実行します。<code>cap install</code>{' '}
            を実行すると、最初の設定ファイルが作成されます。
          </p>
          <Rows
            label="Capistranoの設定ファイル"
            columns={['ファイル', '書く内容']}
            rows={[
              ['Capfile', '使うタスクや、コードを取得するプラグインを読み込む'],
              ['config/deploy.rb', 'アプリの名前やデプロイ先のディレクトリなど、すべての環境に共通する設定'],
              ['config/deploy/staging.rb', 'ステージング環境で使うサーバーと、そのロール'],
            ]}
          />
          <CodeBlock
            title="config/deploy/staging.rb の例"
            lang="rb"
            code={'server "web01", user: "deploy", roles: %w[app web db]'}
          />
          <p>
            <code>user</code> にはSSHで接続するユーザーを、<code>roles</code>{' '}
            にはサーバーのロールを指定します。ロールは、そのサーバーの用途を表す名前です。どのロールのサーバーで実行するかをタスクごとに選べます。Rubyの{' '}
            <code>%w[app web db]</code> は、3つの文字列が入った配列です。
          </p>
          <p>
            この章では <code>app</code> のサーバーでgemの確認、<code>web</code> のサーバーでCSSの準備、
            <code>db</code>{' '}
            のサーバーでデータベースの準備を実行します。今回はどのロールのサーバーも同じ <code>web01</code>{' '}
            です。ロールを割り当てても、RubyやMySQLが自動でインストールされるわけではありません。
          </p>
          <Hint>
            実習の画面には実行記録を順に表示します。記録したときはローカルのコードを一時ディレクトリにコピーし、SSHを使わずに同じマシンでCapistranoのタスクを実行しました。実際にSSHでデプロイするときは、最初に接続先とユーザーを確認します。
          </Hint>
        </>
        <>
          <h2>デプロイのたびに作るディレクトリと共有するディレクトリ</h2>
          <p>
            前の章では <code>/srv/events</code>{' '}
            の直下にGemfileがありました。この章ではディレクトリもデータベースも空に戻した状態から始め、
            <code>/srv/events</code>{' '}
            の下にバージョンごとのディレクトリを作ります。前のバージョンのファイルは上書きしません。
          </p>
          <CodeBlock
            title="config/deploy.rb の例"
            lang="rb"
            code={'set :application, "events"\nset :deploy_to, "/srv/events"\nappend :linked_dirs, "log"'}
          />
          <p>
            <code>set</code> は設定項目の値を指定するメソッドです。<code>deploy_to</code>{' '}
            にはデプロイ先のディレクトリを指定します。<code>append</code>{' '}
            は設定項目に値を追加するメソッドです。ここではアプリを更新しても使い続けるディレクトリの一覧{' '}
            <code>linked_dirs</code> に、<code>log</code> を追加しています。
          </p>
          <p>
            Gitを使う場合は、<code>repo_url</code> にリポジトリのURLを、<code>branch</code>{' '}
            にデプロイするブランチを指定します。上の例はファイルの配置に関係する設定だけの抜粋です。
          </p>
          <CodeBlock title="ローカルからデプロイ先の準備を確認する" lang="sh" code={publish + ':check'} />
          <p>
            <code>staging</code> はどの環境の設定を使うかを指定する名前です。続く <code>deploy:check</code>{' '}
            は、デプロイの準備ができているかを確認するタスクです。必要なディレクトリも作成するので、実行するとデプロイ先の状態が変わります。
          </p>
          {replay(1, 'デプロイ先の準備を確認した直後から始める')}
          <h3>releases、shared、current の使い分け</h3>
          <p>
            「初回のデプロイを始める」を押してください。ローカルで <code>{publish}</code>{' '}
            を1回実行したときの記録を、段階ごとに区切って表示します。デプロイ先では、次の3つの名前を使い分けます。
          </p>
          <Rows
            label="デプロイ先にある3つの名前"
            columns={['名前', 'この章での使い方']}
            rows={[
              ['releases', 'デプロイするたびに新しいディレクトリを作り、その中にコードを置く'],
              ['shared', 'アプリを更新しても共有して使う。この章ではログを保存する'],
              ['current', '現在選んでいるバージョンのディレクトリを指す。初回は切り替わるまで存在しない'],
            ]}
          />
          <p>
            ほかのファイルやディレクトリを指す特別なファイルをシンボリックリンクと呼びます。v1の{' '}
            <code>log</code> は <code>shared/log</code> を指すシンボリックリンクです。v1が{' '}
            <code>log/staging.log</code> に書き込んだログは、<code>shared/log/staging.log</code> に残ります。
          </p>
          <p>
            <code>releases/{record.firstDir}</code>{' '}
            の数字は、デプロイした時刻をもとに付けられた名前です。どのコードをデプロイしたかは、中にある{' '}
            <code>REVISION</code>{' '}
            で確認します。Gitを使う構成ならこのファイルにコミットのハッシュ値が入ります。この章では見分けやすいように
            v1 と v2 という値を入れました。
          </p>
        </>
        <>
          <h2>current を切り替える前にDBとCSSを準備する</h2>
          <p>
            v1のファイルを配置しました。データベースはまだ空なので、予約を保存するテーブルがありません。Nginxが返すCSSも必要です。Pumaを起動する前に、v1のディレクトリで両方を準備します。
          </p>
          {replay(2, 'v1を配置した直後から始める')}
          <CodeBlock
            title="v1のディレクトリで実行する3つのコマンド"
            lang="sh"
            code={'bundle check\nbin/rails db:prepare\nbin/rails assets:precompile'}
          />
          <p>
            最初の <code>bundle check</code>{' '}
            は必要なgemがそろっているかを調べます。今回は第19章と同じように、Rubyとgemを先に用意しておきました。gemが足りないときはデプロイを進める前に、使っているRubyとインストールされているgemを確認します。
          </p>
          <p>
            次の <code>db:prepare</code>{' '}
            で、第19章と同じ初回の準備を行います。空のMySQLにテーブルを作成し、イベント7の天体観測会と動作確認用の予約を1件ずつ登録しました。次のデプロイで同じ初期データがもう一度追加されることはありません。
          </p>
          <p>
            最後の <code>assets:precompile</code>{' '}
            は、CSSなどブラウザに渡すファイルをまとめて用意するコマンドです。このアプリではPropshaftというgemが、ファイルの内容から計算した値をファイル名に付けます。CSSの内容が変わればURLも変わるので、ブラウザに保存されている古いCSSと区別できます。
          </p>
          <CodeBlock
            title="元のCSSと、今回作成されたファイル"
            lang="txt"
            code={'app/assets/stylesheets/events.css\npublic' + assetPath}
          />
          <h3>デプロイの途中で実行するように設定する</h3>
          <p>
            Capistranoの標準のデプロイでは、この3つのコマンドは実行されません。そこで、3つをまとめたタスクを作り、デプロイの途中で実行するように設定します。あるタスクの前後に別のタスクを実行する仕組みをフックと呼びます。ここではファイルの配置が終わる{' '}
            <code>deploy:updated</code> の後に、作成したタスク <code>events:prepare</code> を実行します。
          </p>
          <CodeBlock
            title="デプロイの途中に処理を追加する設定"
            lang="rb"
            code={'after "deploy:updated", "events:prepare"'}
          />
          <details className="release-details">
            <summary>実行した events:prepare の定義を読む</summary>
            <p>
              <code>namespace</code> と <code>task</code> の名前をつなげると、タスク名の{' '}
              <code>events:prepare</code> になります。<code>on</code> には実行するサーバーを、
              <code>within</code> には作業ディレクトリを指定します。<code>release_path</code>{' '}
              は、これからデプロイするアプリのディレクトリです。<code>execute</code>{' '}
              は、そのサーバーでコマンドを実行します。
            </p>
            <CodeBlock
              title="config/deploy.rb から抜粋"
              lang="rb"
              code={tasks.slice(tasks.indexOf('namespace :events'), tasks.indexOf('# 実行中')).trim()}
            />
            <p>
              <code>primary(:db)</code> は、<code>db</code>{' '}
              ロールのサーバーから代表の1台を選ぶ指定です。サーバーが複数あっても、同じデータベースの準備を重複して実行しないようにします。
            </p>
          </details>
          <Hint>
            この時点で、データベースはすでに変更されています。デプロイが途中で失敗して <code>current</code>{' '}
            が切り替わらなかったときも、データベースに何が反映されたかを別に確認します。
          </Hint>
        </>
        <>
          <h2>current の切り替えとPumaの起動を別々に確認する</h2>
          <p>
            <code>deploy:publishing</code> の段階で、Capistranoが <code>current</code>{' '}
            のリンク先をv1に切り替えます。この章ではその後にPumaを起動するタスクを登録していません。
          </p>
          {replay(4, 'current が切り替わった直後から始める')}
          <CodeBlock
            title="web01 でリンク先とバージョンを確認する"
            lang="sh"
            code={'readlink -f ' + current + '\n' + checkRelease}
          />
          <p>
            <code>readlink -f</code>{' '}
            はシンボリックリンクをたどり、最終的な場所を絶対パスで表示します。結果の末尾がv1のディレクトリ名と一致するかを確認してください。
          </p>
          <p>
            第22章のNginxは <code>public</code> を基準にファイルを探しました。この章では{' '}
            <code>root /srv/events/current/public;</code>{' '}
            と設定したので、NginxはこのディレクトリからCSSを読み込み、200を返します。一方、同じサーバーで募集ページを開くと、転送先のPumaがまだ起動していないので502が返りました。
          </p>
          <h3>Pumaの作業ディレクトリを current に変える</h3>
          <p>
            第21章と同じ作業ディレクトリのまま起動すると、<code>Could not locate Gemfile</code>{' '}
            と表示されます。今回は <code>/srv/events</code>{' '}
            に移動できましたが、そこにGemfileがないので、Bundlerがエラーで終了しました。管理者がPumaのユニットファイルを次のように直します。
          </p>
          <CodeBlock
            title="puma.service の [Service] で変更する行"
            lang="txt"
            code={'WorkingDirectory=' + current}
          />
          <CodeBlock
            title="web01 でユニットファイルを読み込み直し、Pumaを起動する"
            lang="sh"
            code={
              'sudo systemctl daemon-reload\nsudo systemctl start puma.service\nsystemctl status puma.service --no-pager'
            }
          />
          <p>
            最後に、第22章と同じURLを開きます。このアプリは起動時に読み込んだバージョンを、
            <code>X-Events-Release</code>{' '}
            というレスポンスヘッダーに入れて返します。どのバージョンのアプリが返したレスポンスかを見分けるために、教材用に追加したヘッダーです。
          </p>
          <blockquote>
            web01 の current
            はv1を指しています。Nginx経由でイベント7の募集ページを開くと、v1から200と「天体観測会」が返りました。次は予約を保存し、完了画面を開けるかを確認します。
          </blockquote>
          <h3>主催者に連絡する前に確認すること</h3>
          <p>
            同僚から「デプロイは終わりました。CSSも200でした」と連絡がありました。募集ページを開いた人はまだいません。
          </p>
          <Decision
            label="デプロイの直後に確認すること"
            hint="CSSを返したプロセスと、募集ページのリクエストが届くまでの経路を思い出してください。次に何を確認しますか。"
            options={[
              [
                'CSSが200なので、募集ページも使えると伝える',
                'NginxはPumaが停止していてもCSSを返せます。実習の6番目で、2つのURLのレスポンスを比べてください。',
              ],
              [
                '募集ページを開き、レスポンスのバージョンとイベント名を確認する',
                '主催者と同じ経路で、デプロイしたアプリが目的の画面を返すところまで確認できます。予約の保存は次の章で試します。',
              ],
              [
                'もう一度 deploy を実行する',
                'この設定でデプロイを繰り返すと、ディレクトリがもう1つ増えます。先に、現在のリンク先とPumaの状態を確認してください。',
              ],
            ]}
          />
        </>
      </Reading>
    </>
  )
}
