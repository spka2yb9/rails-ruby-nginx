import { useState } from 'react'
import {
  ArrowRight,
  Check,
  ChevronRight,
  CircleAlert,
  FileText,
  FolderOpen,
  Globe,
  MessageCircle,
  PanelsTopLeft,
  Plus,
  Terminal,
  Undo2,
  Users,
} from 'lucide-react'
import { Hint, Reading, Sample } from '../../components/Lesson'
import { CodeBlock } from '../../components/code'
import { Sky } from '../../components/Sky'
import { Execute, Workshop } from '../../components/Workshop'
import { useRunner } from '../../labs/useRunner'
import type { ChapterProps } from '../../desk'
import records from '../../../examples/records.json'
import bootLog from '../../../examples/boot.txt?raw'

const event = records.events[0]

export function Brief({ tab }: ChapterProps) {
  const [title, showTitle] = useState(true)
  const [date, showDate] = useState(true)
  const [reserve, showReserve] = useState(false)
  const [memo, write] = useState('')
  const choices = [
    { label: 'イベント名', value: title, toggle: showTitle },
    { label: '開催日と開始・終了時刻', value: date, toggle: showDate },
    { label: '予約ボタン', value: reserve, toggle: showReserve },
  ]
  const response = !title
    ? '何の集まりかが分かりません。案内を転送された人にも伝わるように、イベント名を載せましょう。'
    : !date
      ? '「いつ始まって、何時に帰れる？」という疑問が残ります。終了時刻まで載せましょう。'
      : reserve
        ? '予約ボタンを置くなら、押した後に誰が申し込みを受け取るかを先に決める必要があります。'
        : '参加を考えている人が、何のイベントか、何時から何時までかを確認できます。'
  return (
    <>
      <section className="surface consultation" aria-label="相談をもとに募集ページのモックを作る">
        <div className="brief-left">
          <h2 className="panel-title">
            <MessageCircle />
            主催者からの相談
          </h2>
          <div className="quote">
            <svg viewBox="0 0 44 44" width="44" height="44" aria-hidden="true">
              <circle cx="22" cy="22" r="22" fill="#ffe4bc" />
              <path d="M6 36Q20 45 38 36L36 17C35 0 9 1 9 19Z" fill="#47394a" />
              <path d="M9 40q13-19 26 0-13 8-26 0" fill="#cc6245" />
              <path d="M18 25v8q4 5 8 0v-8" fill="#efaa85" />
              <path d="M12 19q7-1 11-8 2 6 9 7v5c-1 12-19 13-20-1z" fill="#ffcca0" />
              <path
                d="M18 20v2m8-2v2m-6 4q2 2 4 0"
                fill="none"
                stroke="#402e32"
                strokeLinecap="round"
                strokeWidth="1.5"
              />
            </svg>
            <p>
              「天体観測会の参加者を募りたいんです。いつ始まって、何時に終わるのか、毎回問い合わせが来ていて……」
            </p>
          </div>
          <fieldset className="scope">
            <legend>最初の画面に何を載せますか？</legend>
            {choices.map((c) => (
              <label key={c.label}>
                <input type="checkbox" checked={c.value} onChange={(e) => c.toggle(e.target.checked)} />
                {c.label}
              </label>
            ))}
          </fieldset>
        </div>
        <div className="brief-right">
          <div className="bar">
            <h2 className="panel-title">
              <PanelsTopLeft />
              参加者が見る画面
            </h2>
            <span className="badge">モック</span>
          </div>
          <div className="page-preview">
            <Sky title={title ? event.title : ''} date={date ? event.schedule : ''} />
            {reserve && (
              <div className="sample-button">
                予約する <ArrowRight size={16} />
              </div>
            )}
          </div>
          <div className="observation" aria-live="polite">
            <Users size={19} />
            <p>{response}</p>
          </div>
        </div>
      </section>
      <Reading id="1" tab={tab}>
        <>
          <h2>最初の画面で減らせる問い合わせは何か</h2>
          <p>
            「参加者を募りたい」と聞いて、申し込みフォームを思い浮かべたかもしれません。しかし、主催者が今困っているのは、同じ問い合わせに何度も答えていることです。
          </p>
          <p>
            参加者の立場で考えてみましょう。帰りの最終バスに間に合うかどうかは、開始時刻だけでは分かりません。終了時刻も書いてあれば、参加できるかどうかを判断しやすくなります。
          </p>
          <h3>モックで認識を合わせる</h3>
          <p>
            上の「参加者が見る画面」のように、見た目だけを作った試作をモックと呼びます。「開催日と開始・終了時刻」のチェックを外してみてください。絵とイベント名だけの画面を主催者に見せると、どの問い合わせが残るかを具体的に話し合えます。
          </p>
          <p>
            主催者に「日時を見た人は、今はどうやって申し込んでいますか」と聞いたところ、「電話です。しばらくはそのままで大丈夫です」という返事でした。
          </p>
          <Hint>
            最初に作るのは、主催者が内容を確認するためのページです。一般公開や、参加者自身が予約できる機能は、受け付け方と個人情報の扱いを決めてから進めます。
          </Hint>
        </>
        <>
          <h2>どんな画面なら完成と言えるか</h2>
          <p>
            主催者と開発者が同じ画面を見て同じ判断ができるように、完成の条件を具体的に書きます。この条件を受け入れ条件と呼びます。
          </p>
          <blockquote>
            募集ページを開くと、「夜の天体観測会」と「8月21日
            19:00〜21:00」が表示される。申し込みは電話で受け付けるので、このページに予約ボタンは置かない。
          </blockquote>
          <p>
            「日時が分かりやすい」という条件だけでは、終了時刻を省いてよいかどうかが決まりません。実際に表示する文言まで決めておくと、第5章でそのままテストに使えます。
          </p>
          <label className="field">
            主催者への返信をメモする
            <textarea
              rows={3}
              value={memo}
              onChange={(e) => write(e.target.value)}
              placeholder="最初に作るもの、今回は作らないもの、その理由を書いてみましょう。"
            />
          </label>
          <p className="small">メモはこの章を開いている間だけ残ります。採点や送信はしません。</p>
        </>
      </Reading>
    </>
  )
}

const bootSteps = [
  {
    label: 'アプリを作成する',
    cmd: 'rails _8.1.2_ new night_sky \\\n  --database=mysql --minimal \\\n  --skip-bundle --skip-git',
    note: '現在のディレクトリ（フォルダ）の下に、night_sky というディレクトリが作成されます。サーバーはまだ起動していません。',
  },
  {
    label: 'ディレクトリを移動する',
    cmd: 'cd night_sky',
    note: 'cd は作業ディレクトリ（コマンドを実行する場所）を変更するコマンドです。この後のコマンドは作成したアプリのディレクトリで実行します。',
  },
  {
    label: '必要なgemをインストールする',
    cmd: 'bundle install --local',
    note: 'このアプリに必要なgemをまとめてインストールします。--local を付けると、ローカルにあるgemだけを使います。',
  },
  {
    label: 'データベースを準備する',
    cmd: 'bin/rails db:prepare',
    note: '練習用のMySQLに接続し、このアプリで使うデータベースを準備します。イベントを保存するテーブルはまだないので、第6章で作成します。',
  },
  {
    label: 'サーバーを起動する',
    cmd: 'bin/rails server -b 127.0.0.1 -p 3197',
    note: 'サーバーが起動したら、同じマシンからトップページを開きます。表示されるのはRailsに最初から用意されているウェルカムページです。',
  },
]
const files = [
  ['Gemfile', 'このアプリで使うgemの一覧です。railsと、MySQLへの接続に使うmysql2もここに書かれています。'],
  ['config/routes.rb', 'どのURLでどの処理を呼び出すかを設定するファイルです。第3章で最初に編集します。'],
  [
    'app/controllers/application_controller.rb',
    'リクエストを処理するクラス（コントローラー）に共通の処理を書くファイルです。第3章では、同じディレクトリに新しいファイルを作成します。',
  ],
  [
    'app/views/layouts/application.html.erb',
    '全ページに共通するHTMLのテンプレート（ひな型）で、レイアウトと呼びます。イベント名など、ページ固有の内容はこの中に埋め込まれます。',
  ],
  [
    'app/models/application_record.rb',
    'データベースのデータを扱うクラス（モデル）に共通の処理を書くファイルです。第7章で使います。',
  ],
  [
    'config/database.yml',
    '接続するデータベースの設定を、開発環境や本番環境などの環境ごとに書くファイルです。この教材では、パスワードを表示していません。',
  ],
  ['bin/rails', 'このアプリで rails コマンドを実行するためのファイルです。'],
]
export function Boot({ tab }: ChapterProps) {
  const [step, move] = useState(0)
  const [file, select] = useState(1)
  return (
    <>
      <Workshop
        label="アプリの作成から起動まで"
        record
        left={
          <>
            <ol className="command-steps">
              {bootSteps.map(({ label }, i) => (
                <li key={label}>
                  <button aria-pressed={i === step} onClick={() => move(i)}>
                    <span>{i + 1}</span>
                    {label}
                    <ChevronRight size={16} />
                  </button>
                </li>
              ))}
            </ol>
          </>
        }
        right={
          <>
            <h3>
              <Terminal size={17} />
              実行したコマンド
            </h3>
            <pre className="dark">{bootSteps[step].cmd}</pre>
            <p>{bootSteps[step].note}</p>
            {step === 4 ? (
              <pre className="log">{bootLog.split('\n\n')[1].trim()}</pre>
            ) : (
              <div className="folder">
                <FolderOpen size={17} />
                {step ? 'night_sky/' : '現在のディレクトリ / night_sky/'}
                {step === 0 && <small>新規作成</small>}
              </div>
            )}
            <div className="row">
              <button disabled={!step} onClick={() => move(step - 1)}>
                <Undo2 size={15} />
                戻る
              </button>
              {step < 4 ? (
                <button className="primary" onClick={() => move(step + 1)}>
                  次の手順へ
                  <ArrowRight size={16} />
                </button>
              ) : (
                <button onClick={() => move(0)}>最初から見る</button>
              )}
            </div>
          </>
        }
      />
      <Reading id="2" tab={tab}>
        <>
          <h2>自分のコードを書く前に起動を確認する</h2>
          <p>
            作成したばかりのアプリを起動し、ブラウザで画面を開けるかを確認します。ここで画面が表示されていれば、次の章で募集ページを追加して開けなかったときに、自分が変更した箇所から調べられます。
          </p>
          <h3>Ruby、Rails、gemの関係</h3>
          <p>
            Rubyはプログラミング言語です。Rubyで書いたプログラムを、配布やインストールができる形にまとめたものをgemと呼びます。RailsはWebアプリを作るための機能をまとめたフレームワークで、これもgemとしてインストールできます。
          </p>
          <p>
            上の黒い欄に表示されているのは、ターミナル（文字を入力して操作する画面）で実行したコマンドです。先頭が実行するプログラムの名前で、その後ろに処理の内容やオプションを続けます。長いコマンドは、行末に{' '}
            <code>\</code> を付けて途中で改行しています。
          </p>
          <p>
            アプリを作成するコマンドは <code>rails new</code> です。この記録では <code>rails</code> の後に{' '}
            <code>_8.1.2_</code> を付けて、使用するRailsのバージョンを指定しました。<code>new</code> に続く{' '}
            <code>night_sky</code> がアプリ名です。
          </p>
          <p>
            <code>--</code> で始まる部分はオプションです。<code>--database=mysql</code>{' '}
            でデータベースにMySQLを指定し、<code>--minimal</code> で生成する機能を最小限に絞りました。
            <code>--skip-git</code> はGit（変更履歴を管理するツール）の初期化を、<code>--skip-bundle</code>{' '}
            はgemのインストールを省略します。gemは手順3で別にインストールします。
          </p>
          <p>
            手順3の <code>bundle install</code> は <code>Gemfile</code>{' '}
            に書かれたgemをまとめてインストールするコマンドです。必要なgemはすべてローカル（作業中のPC）にあったので、
            <code>--local</code>{' '}
            を付けてダウンロードせずに実行しました。手順4ではイベントの情報を保存するデータベースを準備します。データベースは第6章で詳しく扱います。
          </p>
          <h3>起動とリクエストのログを読み分ける</h3>
          <p>
            手順5で起動するPumaは、ブラウザから「このページを表示したい」というリクエストを受け取り、Railsアプリを呼び出すサーバーです。上の実習で「サーバーを起動する」を選び、表示されたログから次の2行を探してみましょう。
          </p>
          <p>
            <code>Listening on</code> の後に表示されているのが、Pumaがリクエストを待ち受けるアドレスです。
            <code>127.0.0.1</code> は自分のマシンを表すIPアドレスで、<code>3197</code>{' '}
            はどのプログラムに接続するかを指定するポート番号です。
          </p>
          <p>
            この状態で <code>http://127.0.0.1:3197/</code> を開くと、<code>Completed 200 OK</code>{' '}
            と出力されました。<code>200 OK</code>{' '}
            は、リクエストが成功したことを表します。上のログは、実際に起動したときの記録から抜粋したものです。自分のPCでサーバーを起動しなくても、このまま読み進められます。
          </p>
          <Hint>
            ここで開いたのは開発用のウェルカムページで、募集ページはまだありません。次の章で、募集ページを開くためのURLを決めます。
          </Hint>
        </>
        <>
          <h2>生成されたファイルの役割</h2>
          <p>
            <code>rails new</code> の出力では作成したファイルの左に <code>create</code>{' '}
            と表示されます。下の一覧からファイルを選ぶと、そのファイルを何に使うかを確認できます。
          </p>
          <div className="file-list">
            {files.map(([path], i) => (
              <button key={path} aria-pressed={file === i} onClick={() => select(i)}>
                <FileText size={15} />
                <code>{path}</code>
              </button>
            ))}
          </div>
          <Hint>{files[file][1]}</Hint>
          <CodeBlock lang="txt" title="rails new の出力（抜粋）" code={bootLog.split('\n\n')[0]} />
        </>
      </Reading>
    </>
  )
}

export function Request({ tab }: ChapterProps) {
  const [index, choose] = useState(0)
  const record = records.routes[index]
  return (
    <>
      <Workshop
        label="URLのパスを1文字変えて比べる"
        record
        left={
          <>
            <h3>
              <Globe size={17} />
              ブラウザからのリクエスト
            </h3>
            <div className="request-path">
              {records.routes.map(({ path }, i) => (
                <button key={path} aria-pressed={i === index} onClick={() => choose(i)}>
                  GET {path}
                </button>
              ))}
            </div>
            <p>
              2つの違いは <code>events</code> の最後の <code>s</code> だけです。
            </p>
            <CodeBlock lang="rb" title="config/routes.rb" code={'get "/events/7", to: "notices#show"'} />
          </>
        }
        right={
          <div aria-live="polite">
            <h3>Railsの処理とレスポンス</h3>
            <div className="pathway">
              <div>
                ルートを検索する<code>{index ? '一致なし' : 'GET /events/7'}</code>
              </div>
              <div>
                {index ? '呼び出すアクションがない' : 'アクションを呼び出す'}
                <code>{index ? '未実行' : 'NoticesController#show'}</code>
              </div>
              <div>
                レスポンスを返す<span className={index ? 'bad' : 'good'}>HTTP {record.status}</span>
              </div>
            </div>
            <div className="response">
              <small>レスポンスボディ</small>
              {record.body}
            </div>
          </div>
        }
      />
      <Reading id="3" tab={tab}>
        <>
          <h2>URLを開くとどのコードが実行されるか</h2>
          <p>
            ブラウザでURLを開くと、ブラウザからサーバーへ「このページを表示したい」というリクエストが送られます。サーバーが返す結果がレスポンスです。WebではHTTPというプロトコル（通信のルール）に従ってリクエストとレスポンスをやり取りします。
          </p>
          <p>
            リクエストに付いている <code>GET</code>{' '}
            はHTTPメソッドの1つで、ページなどの情報を取得するときに使います。レスポンスには処理の結果を表す3桁のステータスコードが付きます。上の記録では{' '}
            <code>/events/7</code> に200（成功）、<code>/event/7</code> に404（見つからない）が返りました。
          </p>
          <p>
            たとえば <code>http://127.0.0.1:3197/events/7</code> のうち、<code>/events/7</code>{' '}
            の部分をパスと呼びます。パスはアプリの中のどのページかを表します。7は天体観測会のイベントIDです。
          </p>
          <h3>ルーティングの設定を読む</h3>
          <p>
            HTTPメソッドとパスから、実行する処理を決める仕組みをルーティングと呼びます。個々の設定がルートです。上の{' '}
            <code>get</code> の行もルートの1つで、<code>config/routes.rb</code> の{' '}
            <code>Rails.application.routes.draw do</code> と <code>end</code> の間に書きます。
          </p>
          <p>
            実行する処理は <code>to: "notices#show"</code> のように指定します。<code>#</code>{' '}
            の前がコントローラー、後ろがアクションの名前です。下のコードから <code>NoticesController</code> と{' '}
            <code>show</code> を探してみましょう。
          </p>
          <CodeBlock
            lang="rb"
            title="app/controllers/notices_controller.rb"
            code={`class NoticesController < ApplicationController
  def show
    render plain: "夜の天体観測会"
  end
end`}
          />
          <p>
            Rubyでは関連する処理をクラスにまとめます。コントローラーはリクエストを受け取ってレスポンスを返すクラスです。
            <code>class</code> の行にある <code>&lt; ApplicationController</code>{' '}
            は、アプリ全体で共通の処理を <code>ApplicationController</code> から継承する（引き継ぐ）という意味です。
          </p>
          <p>
            <code>def show</code> から最初の <code>end</code>{' '}
            までがメソッドです。メソッドは処理に名前を付けてまとめたものです。コントローラーのメソッドのうち、ルートから呼び出されるものをアクションと呼びます。
            <code>render plain:</code>{' '}
            で指定した文字列がレスポンスの本文（レスポンスボディ）になり、最後の <code>end</code>{' '}
            でクラスの定義が終わります。
          </p>
          <Hint>
            画面が開いたら、イベント名が表示されていることまで確認します。ステータスコードを見ただけでは、表示したい文字が含まれているかどうかは分かりません。
          </Hint>
        </>
        <>
          <h2>404の原因をログとルートから調べる</h2>
          <p>
            404はリクエストされたページやデータが見つからないことを表すステータスコードです。上の{' '}
            <code>/event/7</code> を選ぶと、一致するルートがないため <code>show</code>{' '}
            は実行されません。この場合、コントローラーで返す文言を書き直しても結果は変わりません。
          </p>
          <p>
            Railsのログには、リクエストごとに <code>Started GET "/event/7"</code>{' '}
            のような行が出力されます。まず、この行のHTTPメソッドとパスを、ルートの設定と見比べます。一致するルートがあれば、次にコントローラーまで処理が進んだかを調べます。第7章ではルートに一致してもデータが見つからず、同じ404になる例を扱います。
          </p>
          <Sample path="foundations.rb" region="text" caption="実行記録で呼び出したアクション" />
        </>
      </Reading>
    </>
  )
}

function escapeTitle(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}
export function View({ tab }: ChapterProps) {
  const [title, setTitle] = useState(event.title)
  const [code, edit] = useState('title.strip')
  const runner = useRunner()
  const value = runner.result?.version ? (runner.result.text ?? '') : event.title
  return (
    <>
      <Workshop
        label="イベント名を加工して表示する"
        mode="ブラウザで実行"
        left={
          <>
            <label className="field">
              イベント名 <code>title</code>
              <input
                value={title}
                maxLength={36}
                onChange={(e) => {
                  setTitle(e.target.value)
                  runner.finish()
                }}
              />
            </label>
            <button
              className="plain"
              onClick={() => {
                setTitle('月と星 <入門> & 観望会')
                runner.finish()
              }}
            >
              <Plus size={15} />
              記号を含む名前を試す
            </button>
            <label className="field">
              Rubyの式
              <input
                className="inline-code"
                value={code}
                onChange={(e) => {
                  edit(e.target.value)
                  runner.finish()
                }}
                maxLength={60}
                spellCheck={false}
              />
            </label>
            <Execute
              runner={runner}
              label="Rubyを実行"
              execute={() => runner.run({ lang: 'Ruby', code, name: title, title: true })}
            />
            <p className="small">
              前後の半角スペースを取り除く <code>strip</code> や、英字を大文字にする <code>upcase</code>{' '}
              を試せます。
            </p>
          </>
        }
        right={
          <div aria-live="polite">
            <h3>
              <PanelsTopLeft size={17} />
              画面のプレビュー
            </h3>
            <Sky title={value} />
            <small>
              {runner.result?.version
                ? '実行結果を埋め込んだHTML'
                : '実行前の表示です。Rubyを実行するとプレビューが変わります。'}
            </small>
            <pre className="log">{'<h1>' + escapeTitle(value) + '</h1>\n<p>' + event.schedule + '</p>'}</pre>
            {runner.result?.error && <p className="bad">{runner.result.error}</p>}
            {!runner.result?.version && runner.result?.text}
          </div>
        }
      />
      <Reading id="4" tab={tab}>
        <>
          <h2>コントローラーの値をビューで表示する</h2>
          <p>
            イベント名を見出しに、日時をその下の段落に表示しましょう。見出しや段落といったページの構造は、HTMLという言語で書きます。Railsではコントローラーで名前と日時を用意し、HTMLを組み立てるテンプレート（ビュー）に渡します。
          </p>
          <CodeBlock
            lang="rb"
            title="app/controllers/notices_controller.rb"
            code={`def show
  title = "夜の天体観測会"
  @title = title.strip
  @schedule = "8月21日 19:00〜21:00"
end`}
          />
          <p>
            引用符で囲んだ部分が文字列です。<code>=</code>{' '}
            は右側の値を左側の変数に代入する記号です。変数を使うと、値に名前を付けて後から参照できます。ここでは文字列を{' '}
            <code>title</code> という変数に代入しています。
          </p>
          <p>
            上の入力欄でイベント名の前後に半角スペースを入れ、<code>title.strip</code>{' '}
            を実行してみましょう。<code>strip</code>{' '}
            は文字列の前後にある半角スペースや改行などを取り除くメソッドです。値の後にドットとメソッド名を書くと、その値に対してメソッドを呼び出せます。コントローラーでは結果を{' '}
            <code>@title</code> に代入しています。
          </p>
          <p>
            <code>title</code> を使えるのはこのメソッドの中だけです。先頭に <code>@</code>{' '}
            が付いた変数はインスタンス変数と呼び、Railsではビューからも参照できます。前の章の{' '}
            <code>render plain:</code> を削除すると、<code>show</code>{' '}
            アクションに対応する次のビューが使われます。
          </p>
          <CodeBlock
            lang="txt"
            title="app/views/notices/show.html.erb"
            code={'<h1><%= @title %></h1>\n<p><%= @schedule %></p>'}
          />
          <p>
            ERBを使うと、HTMLの中にRubyのコードを埋め込めます。<code>{'<%= ... %>'}</code>{' '}
            と書いた位置に、式の結果が出力されます。見出しの <code>h1</code>、日時の段落 <code>p</code>{' '}
            の順に書いておくと、スクリーンリーダー（画面を読み上げるソフト）でも、何のイベントかが先に読み上げられます。
          </p>
        </>
        <>
          <h2>記号を含む名前がそのまま表示される理由</h2>
          <p>
            「記号を含む名前を試す」を押してから、Rubyを実行してください。プレビューには <code>{'<入門>'}</code>{' '}
            と表示されますが、その下のHTMLでは <code>{'&lt;入門&gt;'}</code> になっています。
          </p>
          <p>
            HTMLでは <code>{'<h1>'}</code> のように、<code>{'<'}</code> と <code>{'>'}</code>{' '}
            で囲んだタグで見出しなどの始まりを表します。入力された記号をそのまま出力すると、イベント名に含まれる{' '}
            <code>{'<b>'}</code> のような文字もタグとして解釈され、画面に表示されません。
            <code>{'<script>'}</code>{' '}
            なら、その後に書かれたJavaScriptが実行されるおそれもあります。この問題は第16章で扱います。
          </p>
          <p>
            記号がタグとして解釈されないように、文字として表示できる形へ変換する処理をエスケープと呼びます。通常の文字列は、ERBで出力するときにRailsが自動でエスケープします。
          </p>
          <CodeBlock lang="txt" title="Railsが出力した見出しのHTML" code={records.escape.body} />
          <Hint>
            上の実習で実際に実行しているのは、入力欄に書いたRubyの式です。HTMLとプレビューは、その結果をもとに教材が表示しています。次の章では、第1章で主催者と決めた名前と日時が表示されることをテストします。
          </Hint>
        </>
      </Reading>
    </>
  )
}

export function Specs({ tab }: ChapterProps) {
  const [index, select] = useState(0)
  const record = records.specs[index]
  const failed = index === 0 ? 2 : index === 1 ? 0 : -1
  return (
    <>
      <Workshop
        label="同じテストを3通りのレスポンスで比べる"
        record
        left={
          <>
            <div className="row choices">
              {['日時がない', 'URLが違う', '修正後'].map((s, i) => (
                <button key={s} aria-pressed={index === i} onClick={() => select(i)}>
                  {s}
                </button>
              ))}
            </div>
            <div className="bar response-head">
              <code>GET {record.path}</code>
              <span className={record.status === 200 ? 'good' : 'bad'}>HTTP {record.status}</span>
            </div>
            <div className="response">
              <small>レスポンスボディ</small>
              <code>{record.body}</code>
            </div>
            <p>
              {
                [
                  'イベント名だけを返していたときのレスポンスです。最初の2つは成功し、日時の確認で失敗します。',
                  'events の最後の s が抜けているため404が返り、最初の確認で失敗しました。',
                  'イベント名の見出しと日時の両方を含むページを返しました。',
                ][index]
              }
            </p>
          </>
        }
        right={
          <div aria-live="polite">
            <h3>RSpecが確認した順番</h3>
            <ol className="assertions">
              {['ステータスコードが200である', 'イベント名を含む', '開催日と時刻を含む'].map((label, i) => {
                const skip = failed >= 0 && i > failed
                return (
                  <li key={i} className={skip ? 'skipped' : i === failed ? 'bad' : 'good'}>
                    {i === failed ? <CircleAlert size={18} /> : skip ? <span>—</span> : <Check size={18} />}
                    {label}
                    <small>{skip ? '未実行' : i === failed ? '失敗' : '成功'}</small>
                  </li>
                )
              })}
            </ol>
            {record.failure ? (
              <pre className="log failure">{record.failure}</pre>
            ) : (
              <div className="good">3つの条件をすべて満たしました。</div>
            )}
          </div>
        }
      />
      <Reading id="5" tab={tab}>
        <>
          <h2>主催者と決めた条件をテストコードにする</h2>
          <p>
            第1章で合意した2つの内容が表示されるかを確認するテストを、Rubyで書きます。一度書いておけば、コードを変更するたびに同じ確認を実行できます。RSpecはRubyのテストフレームワークで、期待した値と実際の値を比較し、違っていた箇所を出力します。
          </p>
          <CodeBlock
            lang="rb"
            title="募集ページのテスト"
            code={`it "天体観測会の名前と日時を表示する" do
  http.get "/events/7"
  expect(http.response.status).to eq(200)
  expect(http.response.body).to include("夜の天体観測会")
  expect(http.response.body).to include("8月21日 19:00〜21:00")
end`}
          />
          <p>
            <code>it</code> の後には何をテストするのかを書きます。<code>do</code> と <code>end</code>{' '}
            で囲んだ部分はブロックと呼び、この中にテストの処理を書きます。ここでは <code>http</code>{' '}
            をブラウザの代わりに使います。<code>http.get</code> でアプリにリクエストを送り、
            <code>http.response</code>{' '}
            でレスポンスを参照できます。既存のRailsアプリでは、rspec-railsというgemを使い、<code>http.</code>{' '}
            を付けずに <code>get</code> や <code>response</code> と書くのが一般的です。
          </p>
          <p>
            <code>expect</code> には実際の値を渡します。<code>eq(200)</code>{' '}
            はステータスコードが200と等しいか、<code>include</code>{' '}
            はレスポンスボディに指定した文字列が含まれるかを確認します。見出しの読み上げ順や画面の見やすさは、このテストとは別に確認しましょう。
          </p>
          <Hint>
            上の実行記録ではテスト専用のアプリと空のデータベースを使いました。ローカル環境で試すときも、本番の予約データとは別のデータベースで実行します。
          </Hint>
        </>
        <>
          <h2>最初に失敗した行から調べる</h2>
          <p>
            「URLが違う」を選ぶと表示される <code>expected: 200</code> は期待した値、<code>got: 404</code>{' '}
            は実際の値です。ここで例外（処理を中断するエラー）が発生するため、残りの2行は実行されません。まず、リクエストしたパスとルートの設定を見比べます。
          </p>
          <p>
            「日時がない」ではステータスコードが200で、イベント名の確認も成功しています。この場合はコントローラーで日時を代入しているか、ビューで日時を出力しているかを調べます。修正した後は条件を変えずに同じテストをもう一度実行しましょう。
          </p>
          <Sample
            path="foundations.rb"
            region="display"
            caption="実行記録を取るのに使った3行。失敗する2つの例では、失敗メッセージの内容も別にテストしています。"
          />
          <h3>次の依頼</h3>
          <p>
            主催者から「次の週の写真教室も載せたい」と連絡がありました。イベントが増えるたびにコードを書き換えるのは大変です。次の章ではイベントごとの名前と日時をデータベースに保存します。
          </p>
        </>
      </Reading>
    </>
  )
}
