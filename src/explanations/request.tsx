import { ChapterLink, Code, Term } from '../components/content'
import { guide, primarySource, type Explanations } from './shared'

export const explanation06: Explanations = {
  sources: [guide('rails_on_rack', 'Rails on Rack'), primarySource('module Enumerable（inject）', 'Ruby Documentation', 'https://docs.ruby-lang.org/en/4.0/Enumerable.html', 'Ruby 4.0')],
  sections: {
    'rack-contract': cite => <>
      <p>
        Puma と Rails の間では、要求は Ruby のハッシュ、応答は Ruby の配列として受け渡されます。
        たとえば <code>[200, {`{ "content-type" => "text/plain" }`}, ["Hello"]]</code> は、ステータスコード・ヘッダー・本文の3要素です。
        本文が文字列の配列なのは、長い本文を部分に分けて渡せるようにするためです。{cite}
      </p>
    </>,
    'server-and-app': cite => <>
      <p>
        「Web サーバーが受け持つこと」の節の小さなサーバーでは、要求の読み取りと応答の作成が1つのプログラムに入っていました。
        Puma と Rails では別のオブジェクトに分かれ、Puma が Rails を呼ぶのは同じ Ruby のプロセス（実行中のプログラム）内のメソッド呼び出しです。
        Rails はソケットを直接扱わず、Puma が3要素を HTTP の応答に直して書き込みます。{cite}
      </p>
    </>,
    middleware: cite => <>
      <p>
        「要求と応答の間に処理を挟む」の節の Announce を Rack の取り決めに合わせると、次の Timing になります。
        受け取る値が env になり、返す配列がヘッダーを含む3要素になる点が違います。
        内側のアプリケーションを呼ぶ直前に開始時刻を記録します。呼び出しが戻ったら再び時刻を取得し、その差から処理にかかった時間を計算します。計算した時間はレスポンスヘッダーに追加します。{cite}
      </p>
    </>,
    'rails-stack': cite => <>
      <p>
        要求は外側から、応答は内側から処理されます。
        Rails はこの形でミドルウェアを20個以上重ねており、その並びをミドルウェアスタックと呼びます。
        入るミドルウェアは development・test・production の3つの環境ごとの設定で変わります（<ChapterLink n={7} section="environments" />）。
      </p>
      <p>
        例外を HTTP のエラー応答に変えるミドルウェアは、内側の呼び出しを begin と rescue（起きた例外を捕捉して処理する Ruby の構文）の間に書きます。捕捉できるのは、自分より内側の例外だけです。
        静的ファイル（public ディレクトリにある、そのまま返すファイル）を返せたときは、内側を呼ばずにその場で応答を返すミドルウェアもあり、それより内側は要求を受け取りません。
        例外を捕捉できる範囲も要求を受け取る範囲も、並びの中の位置で決まります。{cite}
      </p>
    </>,
    build: cite => <>
      <p>
        A・B・アプリを組み合わせるときは、内側から順に作ります。
        外側を new するときに内側を引数として渡す必要があるからです。
        wrap.rb の <code>Announce.new("A", Announce.new("B", app))</code> も同じで、完成した一番外側の A を Web サーバーに渡せば A.call から全体を実行できます。
        Rails の一覧は外側から順ですが、オブジェクトは内側から作ります。
      </p>
      <p>
        Ruby の <code>inject</code> は配列の要素を前から順に取り出し、前の回の結果と合わせて1つの値にまとめるメソッドです。
        <code>{'[1, 2, 3].inject(0) { |sum, x| sum + x }'}</code> は、0+1、1+2、3+3 と計算して 6 を返します。
        後で見る build はこの inject を使って、ミドルウェアを内側から1つずつ new して重ねます。
      </p>
      <p>
        Rails.application.call は、組み立て済みの一番外側のミドルウェアの call に要求を渡すだけで、毎回作り直しません。
        ルーティングも同じ call の取り決めでつながるので、Puma から見た呼び出し方を変えずにミドルウェアを足せます。{cite}
      </p>
    </>,
  },
}

export const explanation07: Explanations = {
  sources: [guide('initialization', 'The Rails Initialization Process'), guide('configuring', 'Configuring Rails Applications')],
  sections: {
    'boot-files': cite => <>
      <p>
        「bin/rails server を実行したときに起きること」の節で見た3つの段階は、それぞれ決まったファイルで行われます。
        config/boot.rb が Bundler を準備し、config/application.rb が gem を読み込み、config/environment.rb が <code>Rails.application.initialize!</code> を呼びます。
        この節では、Puma の起動時にこれらのファイルがどの順に読まれるかを追います。起動中の例外や、本番でだけ gem のクラスが見つからないときは、この順で問題の段階を絞れます。
      </p>
      <p>
        本番環境では、Puma を <code>bin/rails server</code> からではなく、<code>bundle exec puma -C config/puma.rb</code> のように直接起動することがあります。
        <code>bundle exec</code> は「gem と Bundler と require」の節で見たとおり、Gemfile.lock の gem だけを使える状態でコマンドを実行します。<code>-C</code> は Puma の設定ファイルを指定するオプションです。
        <code>config.ru</code> は、Web サーバーが起動時に読み込み、どの Rack アプリケーションを動かすかを決める Ruby のファイルです（<ChapterLink n={6} section="rack-contract" />）。{cite}
      </p>
    </>,
    railtie: cite => <>
      <p>
        Rails のフレームワークや gem の多くは、起動時に実行したい処理を持っています。
        たとえば ActiveRecord は、<code>config.active_record</code> の設定を ActiveRecord::Base に渡します。
        アプリケーションから1つずつ呼ぶ方式だと gem を足すたびに起動コードも必要になるため、gem 側が Railtie で設定や起動時の処理を登録します。{cite}
      </p>
    </>,
    initializers: cite => <>
      <p>
        <code>Rails.application.initialize!</code> は、Railtie や Engine が登録した初期化処理を順に実行します。
        初期化処理は Railtie のクラス本体に <code>initializer "名前" do ... end</code> と登録し、登録時には実行されず <code>initialize!</code> で実行されます。
      </p>
      <p>
        実行順には決まりが必要です。
        たとえば、ログを書き出すオブジェクト（ロガー）を使う処理は、ロガーを作る処理より後でなければ失敗します。
        初期化処理は各フレームワークや gem が自分のファイルで登録するため、書かれた場所だけでは順が決まりません。
        そこで <code>before:</code> や <code>after:</code> で前後関係を指定し、Rails がすべての登録を集めてから並べ替えて実行します。{cite}
      </p>
    </>,
    'config-files': cite => <>
      <p>
        <code>config/application.rb</code> は全環境共通、<code>config/environments</code> の環境名のファイルはその環境だけ、<code>config/initializers/*.rb</code> は起動時に1回実行する初期化ファイルです。
        それぞれが初期化のどの時点で読まれるかを見ます。
      </p>
      <p>
        config に値を書いても、その値を読む初期化処理がすでに終わっていれば使われません。
        デモでは config/initializers のファイルは 136 番で読み込まれるため、それより前の初期化処理はその値を読めません。
        設定が効くかは、どのファイルに書いたかで変わります。{cite}
      </p>
    </>,
    'on-load': cite => <>
      <p>
        config/initializers が実行される時点では、ActiveRecord::Base のようなフレームワークのクラスはまだ読み込まれていません。
        ActiveRecord::Base は最初に参照されたときに読み込まれます。
        初期化ファイルで参照すると、Rails が想定するより早くクラスが用意され、後で書いた設定が反映されないことがあります（この節の後半で実験します）。
        そこで Rails には、クラスへの処理を先に登録し、読み込みが終わった時点で実行する仕組みがあります。{cite}
      </p>
    </>,
  },
}

export const explanation08: Explanations = {
  sources: [guide('autoloading_and_reloading_constants', 'Autoloading and Reloading Constants')],
  sections: {
    naming: cite => <>
      <p>
        「require を書かずにクラスを使う」の節では、Greeting を参照したときに Rails が app/models/greeting.rb を読み込みました。
        Rails がファイルを見つけられるのは、クラスの名前とファイルの置き場所が、次のように決まった形で対応しているからです。
      </p>
      <Code lang="text" title="ファイルの置き場所と定義する名前" code={`app/models/article.rb
  → Article

app/models/article_comment.rb
  → ArticleComment

app/controllers/admin/articles_controller.rb
  → Admin::ArticlesController`} />
      <p>
        ファイル名は小文字の単語を _ でつなぎ、定数名はそれぞれの単語の先頭を大文字にしてつなぎます。
        admin ディレクトリは名前空間の Admin になり、その中のファイルは <code>Admin::ArticlesController</code> のように Admin の中の定数を定義します（「クラスの名前は定数」の節）。
        この対応があるので、Article を使うファイルごとに require を書かずに済みます。{cite}
      </p>
    </>,
    autoload: cite => <>
      <p>
        定数が無いときに名前からファイルを読み込むには、使われる前に「この名前が必要になったらこのファイルを読む」と登録します。
        Ruby に組み込まれた <code>Module#autoload</code> がその登録を行い、登録時には実行せず、定数が初めて使われた時点で読み込みます。
      </p>
      <p>
        Zeitwerk は起動時にオートロードパスを調べ、ファイル名から求めた定数名で autoload を登録します（サブディレクトリは後半）。
        登録するのがローダーの <code>setup</code> で、この時点ではファイルは実行されず、Article の参照時に article.rb が実行されます。{cite}
      </p>
    </>,
    'eager-load': cite => <>
      <p>
        本番環境では起動時に app/ のファイルがすべて読み込まれます。その一括読み込みをどの処理が行うかを見ます。
      </p>
      <p>
        一括読み込みでも、読み込んだ後に期待した定数が定義されたかを確かめるため、ファイル名と定数名の対応を使います。
        何を読むかは <code>config.eager_load</code> などと Zeitwerk の管理ディレクトリで決まります。{cite}
      </p>
    </>,
    reload: cite => <>
      <p>
        開発環境では greeting.rb を書き換えると次の要求から新しい内容が返ります。
        Rails のリロードはクラスの中身を書き換えず、管理している定数を取り除き、次に同じ名前が参照されたときにファイルを読み込み直します。
      </p>
      <p>
        読み込み直すと新しいクラスが作られて定数 Article に入ります。
        再読み込み前に古いクラスを変数に保存しておくと、その変数は古いクラスを指し続けます。
        名前が同じでもオブジェクトとしては別です。{cite}
      </p>
    </>,
    executor: cite => <>
      <p>
        コントローラーのアクションでは、データベース接続の返却や前の要求の値の消去は書きません。Rails がアクションの前後に実行します。
        前にはクエリキャッシュなどを使える状態にし、後には例外時も含めて後片付けをして、前の要求の値が次に残らないようにします。
        この前後の処理を登録し、コードを呼ぶたびに実行する仕組みが <Term>Executor</Term> です。
      </p>
      <p>
        再読み込みも、コードがいつ実行中かを知る必要があります。処理の途中でクラスを取り除くと、前半と後半で別のクラスを使うことになるからです。
        開発環境ではローダーに加えて Executor が実行の始まりと終わりを記録します。
        本番環境でも前後の処理は必要なので、Executor は働きます。{cite}
      </p>
    </>,
  },
}

export const explanation09: Explanations = {
  sources: [guide('routing', 'Rails Routing from the Outside In')],
  sections: {
    dsl: cite => <>
      <p>
        この節から「Rack アプリのマウントと制約」の節までは、ここまで使ってきたルーティングの機能を、Rails のソースで追います。ルートを書く順番で選ばれるアクションが変わる理由や、No route matches
        のエラーが出る場所は、このソースから説明できます。ルーティングの処理は、行う時点で次の3つに分かれます。
      </p>
      <ol>
        <li>前もって1回：routes.rb を実行して、ルートの一覧を作る（この節と「Journey::Route が持つ情報」の節）。</li>
        <li>要求が届くたび：ルートの一覧から要求に合うルートを探し、コントローラーを呼ぶ（「リクエストの認識」「ルートの順序」「コントローラーへの受け渡し」の節）。</li>
        <li>URL ヘルパーを呼ぶたび：ルートの名前からパスを作る（「URL ヘルパーの定義」の節）。</li>
      </ol>
      <p>
        routes.rb の <code>get</code> や <code>resources</code> は Ruby のメソッド呼び出しです。<code>Rails.application.routes</code> は RouteSet のオブジェクトで、routes.rb はその <code>draw</code> にブロックを渡します。
        draw は Mapper を作り、self をそれに切り替えて <code>instance_exec</code> でブロックを実行するので、ブロックの中の <code>get</code> は Mapper のメソッド呼び出しになります。素の Ruby で同じ形を作ると次のようになります（<ChapterLink n={4} section="dsl" />）。
      </p>
      <Code lang="ruby" title="instance_exec.rb と実行結果（Ruby 4.0.9）" code={`class Recorder
  def initialize = @routes = []
  attr_reader :routes
  def get(path, to:) = @routes << "GET #{path} → #{to}"
end

r = Recorder.new
r.instance_exec do
  get "/articles", to: "articles#index"
  get "/articles/:id", to: "articles#show"
end
puts r.routes
# GET /articles → articles#index
# GET /articles/:id → articles#show`} />
      <p>
        <code>def get(path, to:) = ...</code> は、本体が1つの式だけのメソッドを1行で定義する書き方です。<code>instance_exec</code> のブロックの中では self が r
        になるので、ブロックの中の <code>get</code> は r の get メソッドを呼びます。最後の2行の出力は、ブロックに書いた2行が <code>@routes</code> に記録されたことを示します。
      </p>
      <p>
        この節で読む resources のソースには、collection と member という語が出てきます。どちらも resources が作るルートの分け方です。collection は記事の全体を対象にするルート（<code>/articles</code>{' '}
        の index と create）、member は1件の記事を対象にするルート（<code>/articles/:id</code> の show・update・destroy）です。
      </p>
      <p>
        また、scope と namespace は、複数のルートのパスやコントローラーの名前の前に、同じものをまとめて付け足す書き方です。たとえば <code>namespace :admin</code> のブロックの中に書いた{' '}
        <code>resources :articles</code> は、/admin/articles というパスと Admin::ArticlesController を使います。{cite}
      </p>
    </>,
    route: cite => <>
      <p>
        「ルーティングが決めること」の節で見たとおり、1つのルートはメソッド、パスの形、呼び出すコントローラーとアクションを持ちます。Rails では Journey::Route
        として保存され、要求のたびに routes.rb を実行し直すことはありません。この節には、全ルートのパターンをまとめた状態遷移表（simulator）も出てきます。
      </p>
      <p>
        状態遷移表は入力を先頭から1つずつ読み、読んだ値に応じて次の状態へ進む規則を表にしたものです。/articles、/articles/new、/articles/:id の3つのルートなら、パスを /
        で区切った部分を順に読み、次のように進みます。
      </p>
      <Code lang="text" title="3つのルートをまとめた状態遷移（説明のために簡単にした例）" code={`状態0 ──"articles"──→ 状態1（ここで読み終われば /articles）
状態1 ──"new"────────→ 状態2（ここで読み終われば /articles/new と /articles/:id）
状態1 ──それ以外─────→ 状態3（ここで読み終われば /articles/:id）`} />
      <p>
        パスを1回読み終えたときの状態から、合う可能性のあるルートがまとめて分かります。ルートを1つずつ試す方法では、ルートが増えるほど試す回数が増えます。状態遷移表を使う方法では、ルートの数が増えても、読む回数はパスの長さで決まります。{cite}
      </p>
    </>,
    recognize: cite => <>
      <p>
        Puma は要求を env というハッシュに入れて Rails の <code>call(env)</code> を呼び、Rails はステータスコード・ヘッダー・本文の配列を返します（<ChapterLink n={6} section="rack-contract" />）。
        要求はミドルウェアを外側から順に通り、最後に RouteSet の call が呼ばれます。この最後の呼び出し先をエンドポイントと呼びます（<ChapterLink n={6} section="rails-stack" />）。
      </p>
      <p>
        この節では、RouteSet の call が受け取った要求に合うルートを、Journey::Router がどう探すかを読みます。読むコードの <code>recognize(req) do |route, parameters| ... end</code>{' '}
        は、recognize にブロックを渡し、recognize が候補のルートごとに yield でブロックを呼ぶ形です（<ChapterLink n={4} section="block-yield" />）。{cite}
      </p>
    </>,
    dispatch: cite => <>
      <p>
        ルートの <code>"articles#show"</code> は、登録時に controller の <code>"articles"</code> と action の <code>"show"</code>{' '}
        に分けて保存されます。要求が合うと、Dispatcher（ルートとコントローラーの受け渡しをするオブジェクト）が controller の名前からクラスを求めます。
        文字列からクラスを求めるのが constantize で、クラス名も定数なので <code>"ArticlesController".constantize</code> は ArticlesController を返します。合う定数が無ければ NameError になります。
      </p>
      <p>
        development では、定数が初めて使われたときに、名前に対応するファイル（ArticlesController なら app/controllers/articles_controller.rb）を読み込みます。この仕組みをオートロードと呼びます（
        <ChapterLink n={8} section="naming" />）。ステータスコードの 404 は「求められたものが無い」、500 は「サーバーの中で誤りが起きた」ことを表します。{cite}
      </p>
    </>,
    'url-generation': cite => <>
      <p>
        「URL ヘルパーでパスを作る」の節の article_path は、routes.rb を実行するときに Rails が定義します。名前を決めてメソッドを定義するには <code>define_method</code> を使います（<ChapterLink n={5} section="define-method" />）。
        この節のコードは名前の無いモジュール（<code>Module.new</code>）にメソッドを定義し、コントローラーやビューに include します（<ChapterLink n={3} section="include" />）。同じ流れを素の Ruby で書くと次のとおりです。
      </p>
      <Code lang="ruby" title="helpers_module.rb と実行結果（Ruby 4.0.9）" code={`helpers = Module.new
helpers.define_method(:article_path) { |id| "/articles/#{id}" }
p helpers                     # => #<Module:0x00007f134cb7dc00>

class View
end
View.include(helpers)
p View.new.article_path(1)    # => "/articles/1"`} />
      <p>
        <code>#&lt;Module:0x…&gt;</code> は、名前の無いモジュールを表示したものです。ヘルパーが返すのは文字列で、リンク先のアクションをその場で実行するわけではありません。利用者がリンクを開くと新しい要求が届き、もう一度ルーティングが行われます。{cite}
      </p>
    </>,
    mount: cite => <>
      <p>
        Rack のアプリケーションは <code>call(env)</code> を持ち、ステータスコード・ヘッダー・本文の配列を返します（<ChapterLink n={6} section="rack-contract" />
        ）。lambda も call で呼べるので、次の lambda は Rack アプリケーションとして使えます。
      </p>
      <Code lang="ruby" code={`->(env) { [200, { "content-type" => "text/plain" }, ["OK"]] }`} />
      <p>
        Rails のアプリケーションの中に別の Rack アプリケーションを組み込むと、gem が用意した画面などをコントローラーなしで URL から開けます。Sidekiq は時間のかかる処理を要求とは別のプロセスで実行する gem
        で（<ChapterLink n={18} section="sidekiq" />）、管理画面を Rack アプリケーションとして持ちます。Engine はルートやコントローラーを持ち、Rails に組み込める部品です（
        <ChapterLink n={7} section="railtie" />）。
      </p>
      <p>
        env の SCRIPT_NAME と PATH_INFO は、要求のパスを2つに分けて持つ値です。SCRIPT_NAME はアプリケーションが組み込まれた位置までのパス、PATH_INFO はそこから後ろのパスです。Rack::MockRequest
        はテスト用のクラスで、ネットワークを使わずに Rack のアプリケーションへ要求を送れます。{cite}
      </p>
    </>,
  },
}

export const explanation10: Explanations = {
  sources: [guide('action_controller_overview', 'Action Controller Overview'), guide('layouts_and_rendering', 'Layouts and Rendering in Rails')],
  sections: {
    hierarchy: cite => <>
      <p>
        「before_action でアクションの前に処理を入れる」の節で見たとおり、ArticlesController の params や render は継承とモジュールを通して受け継いだメソッドです。
        <code>class ArticlesController &lt; ApplicationController</code> の <code>&lt;</code> は継承を表し、親クラスのメソッドを子のインスタンスから呼べます。include したモジュールのメソッドも同様です。
        <code>ancestors</code> はメソッドを探す順にクラスとモジュールを並べた配列を返します（
        <ChapterLink n={2} section="rails-ancestors" />、<ChapterLink n={3} section="include" />）。素の Ruby で確かめます。
      </p>
      <Code lang="ruby" title="ancestors.rb と実行結果（Ruby 4.0.9）" code={`module Greeting
  def hello = "こんにちは"
end

class Base
  include Greeting
  def params = { id: "1" }
end

class ArticlesController < Base
  def show = "show で params[:id] = #{params[:id]}"
end

p ArticlesController.ancestors.take(3)  # => [ArticlesController, Base, Greeting]
c = ArticlesController.new
p c.show                                # => "show で params[:id] = 1"
p c.hello                               # => "こんにちは"`} />
      <p>
        ArticlesController に params を定義しなくても、親クラス Base の params を呼べました。この節に出てくる ActionMailer はメールを送るための Rails の機能（
        <ChapterLink n={19} section="mailer" />）、CSRF はほかのサイトのページから利用者のブラウザーを使って勝手に送信させる攻撃です（<ChapterLink n={21} section="csrf" />）。{cite}
      </p>
    </>,
    dispatch: cite => <>
      <p>
        ルーティングの Dispatcher は <code>ArticlesController.dispatch</code> のようにクラスメソッドを呼び、その中で <code>new</code> して作ったインスタンスの dispatch（インスタンスメソッド）がアクションを実行します。<code>send</code>{' '}
        はメソッド名を文字列やシンボルで受け取って呼ぶメソッドで（<ChapterLink n={5} section="send" />）、アクション名はルートから文字列で届くため send で呼べます。
      </p>
      <Code lang="ruby" title="send.rb と実行結果（Ruby 4.0.9）" code={`class ArticlesController
  def show = "show を実行"
end
c = ArticlesController.new
name = "show"
p c.send(name)   # => "show を実行"`} />
      <p>
        <code>def process(action, ...)</code> の <code>...</code> は残りの引数をまとめて次のメソッドに渡す書き方です。<code>alias send_action send</code> は send に別名を付けます。flash は次の要求まで残すメッセージの置き場所で、<code>redirect_to @article, notice: "作成しました"</code>{' '}
        は移動先で <code>flash[:notice]</code> として読めます。中身はセッションに保存され、before_action を呼ぶのもこの節の process_action の連鎖です。{cite}
      </p>
    </>,
    params: cite => <>
      <p>
        「ルーティングが決めること」（<ChapterLink n={9} section="routing-role" />）と「render と redirect_to」の節で見たとおり、params にはパスの値（id）、クエリ文字列の値（preview）、フォームの値（article）が入ります。
        フォームの値は要求の本文で届くため、記事の作成フォームを curl で送ると次の要求になりました。
      </p>
      <Code lang="text" title="フォームを送る要求（curl --trace-ascii の出力から、要求の行・Content-Type・本文を抜き出したもの）" code={`POST /articles HTTP/1.1
Content-Type: application/x-www-form-urlencoded

article[title]=%E3%83%AB%E3%83%BC%E3%83%86%E3%82%A3%E3%83%B3%E3%82%B0%E3%81%AE%E5%9F%BA%E6%9C%AC&commit=%E4%BD%9C%E6%88%90`} />
      <p>
        本文は <code>名前=値</code> を <code>&amp;</code> でつなぎ、日本語は <code>%E3%83%AB</code> のような記号に置き換えます。Content-Type
        は本文の形式で、application/x-www-form-urlencoded はフォーム、application/json は JSON です。Rails は Content-Type を見て本文を読み、params に入れます。
      </p>
      <p>
        一括代入は <code>Article.new(title: "…", body: "…")</code> のようにハッシュで複数属性をモデルに入れることです。モデルに admin 属性があるとき params をそのまま渡すと、利用者が <code>article[admin]=1</code>{' '}
        を足した場合に admin も代入されます。Strong Parameters は permit や expect で許可したキーだけを渡してこれを防ぎます。400 は要求の形が正しくない意味です。型の変換、モデルの検証、権限の確認は別に行います。{cite}
      </p>
    </>,
    render: cite => <>
      <p>
        「コントローラーとアクション」の節で見たとおり、render を書かないアクションではアクション名のテンプレートが使われます。この節ではその仕組みと、テンプレートが無いときの動きを見ます。
        Accept ヘッダーは受け取りたいデータの種類を表し、ブラウザーは text/html（HTML）、JavaScript から呼ぶ API は application/json（JSON）をよく求めます。
      </p>
      <p>
        この節に出てくるステータスコードの 406 は、求められた種類で応答を作れないこと、204 は成功したが本文が無いことを表します。<code>head :no_content</code>{' '}
        は本文を付けずにステータスコードだけを返すメソッドです。{cite}
      </p>
    </>,
    exceptions: cite => <>
      <p>
        例外は、処理を続けられない誤りを表す Ruby のオブジェクトです。<code>raise</code> するとその後のコードは実行されず、<code>begin</code> の中なら種類の合う <code>rescue</code> に移り、rescue が無ければ呼び出し元へ順にさかのぼります。
      </p>
      <Code lang="ruby" title="rescue.rb と実行結果（Ruby 4.0.9）" code={`def find_article(id)
  raise ArgumentError, "記事 #{id} はありません" if id > 3
  "記事#{id}"
end

begin
  puts find_article(1)
  puts find_article(9)
  puts "ここは実行されない"
rescue ArgumentError => e
  puts "rescue した: #{e.class}: #{e.message}"
end
# 記事1
# rescue した: ArgumentError: 記事 9 はありません`} />
      <p>
        Rails のコントローラーでは例外の種類ごとの処理を <code>rescue_from</code> で登録できます。デモの ProbeController は、Article.find が発生させる ActiveRecord::RecordNotFound を not_found で処理しています。
      </p>
      <Code lang="ruby" title="app/controllers/probe_controller.rb（一部）" code={`class ProbeController < ApplicationController
  rescue_from ActiveRecord::RecordNotFound, with: :not_found

  def find_rescued
    Article.find(999_999)
  end

  private
    def not_found
      render plain: "見つかりません（rescue_from）", status: :not_found
    end
end`} />
      <p>
        rescue_from で処理しない例外はコントローラーの外のミドルウェアまで伝わり、エラー画面になります。development では誤りの場所を示す詳しい画面、production では public/404.html や
        public/500.html のような用意済みのページが返ります。404 は見つからない、400 は要求の形が正しくない、422 は内容を処理できない、500 はサーバー内の誤りを表します。{cite}
      </p>
    </>,
    'cookies-session': cite => <>
      <p>
        「Cookie とセッションでログインを覚える」の節で、セッションの中身が暗号化されて _demo_session という Cookie に入ることを見ました。この節ではその Cookie
        をどこで読み書きし、どう守るかを見ます。署名は値と秘密の鍵から計算した文字列を値に付けたもので、鍵を知らない人が書き換えると合わなくなるため検出できます。暗号化は、鍵を知らない人が中身を読めないように値を変換することです。
      </p>
      <p>
        この節に出てくる secret_key_base は、アプリケーションごとの秘密の文字列で、署名と暗号化の鍵はこれから作られます（<ChapterLink n={21} section="secrets" />
        ）。ソルトは同じ secret_key_base から用途ごとに違う鍵を作るために混ぜる文字列、AES-256-GCM は暗号化の方式の名前です。{cite}
      </p>
    </>,
  },
}
