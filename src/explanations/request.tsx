import { ChapterLink, Code, Term } from '../components/content'
import { guide, primarySource, type Explanations } from './shared'

export const explanation06: Explanations = {
  sources: [guide('rails_on_rack', 'Rails on Rack'), primarySource('module Enumerable（inject）', 'Ruby Documentation', 'https://docs.ruby-lang.org/en/4.0/Enumerable.html', 'Ruby 4.0')],
  sections: {
    'rack-contract': cite => <>
      <p>
        ここまでの3つの節で、Web サーバーは HTTP の文字の並びを読み書きし、アプリケーションは要求の内容から応答の内容を作ることを見ました。
        Puma と Rails の間では、要求は Ruby のハッシュ、応答は Ruby の配列として受け渡されます。
        たとえば応答の <code>[200, {`{ "content-type" => "text/plain" }`}, ["Hello"]]</code> は3要素の配列で、1つ目がステータスコード、2つ目のハッシュがヘッダー、3つ目の <code>["Hello"]</code> が本文です。
        本文を文字列の配列にしているのは、長い本文を部分に分けて順に渡せるようにするためです。
        Puma はこの配列を受け取り、「HTTP の要求と応答」の節で見た形の文字の並びにして送ります。{cite}
      </p>
    </>,
    'server-and-app': cite => <>
      <p>
        「Web サーバーが受け持つこと」の節の小さなサーバーでは、要求を読み取る処理と、応答の内容を作る処理が1つのプログラムに入っていました。
        Puma と Rails では、この2つが別のオブジェクトに分かれています。
        Puma が Rails を呼ぶのは新たな HTTP の通信ではなく、同じ Ruby のプロセス（実行中のプログラム）の中でのメソッド呼び出しです。
        Rails が返した3要素を Puma が HTTP の応答の形に直してソケットに書き込むので、Rails はソケットを直接扱いません。{cite}
      </p>
    </>,
    middleware: cite => <>
      <p>
        「要求と応答の間に処理を挟む」の節の Announce を Rack の取り決めに合わせて書き直すと、次の Timing の形になります。
        違いは、受け取る値が Rack の env になることと、返す配列がヘッダーを含む3要素になることです。
        Timing は内側を呼ぶ前と後で時計の値を読み、その差を経過時間としてヘッダーに書き込みます。{cite}
      </p>
    </>,
    'rails-stack': cite => <>
      <p>
        「要求と応答の間に処理を挟む」の節で、A が B を、B がアプリを呼ぶと、要求は外側から、応答は内側から順に処理されることを見ました。
        Rails はこの形でミドルウェアを20個以上重ねています。重ねたミドルウェアの並びをミドルウェアスタックと呼びます。
        入るミドルウェアは環境によって変わります。Rails には開発中に使う development、テストを実行するときの test、本番で動かす production の3つの環境があり、環境ごとに設定が違います（<ChapterLink n={7} section="environments" />）。
      </p>
      <p>
        例外を HTTP のエラー応答に変えるミドルウェアは、内側の処理の呼び出しを begin と rescue（起きた例外を捕捉して処理する Ruby の構文）の間に書きます。
        このミドルウェアが捕捉できるのは、自分より内側で起きた例外だけです。
        静的ファイル（public ディレクトリにある、そのまま返すファイル）を返せたときは、内側を呼ばずにその場で応答を返すミドルウェアもあります。
        この場合、それより内側のミドルウェアはその要求を受け取りません。
        そのため、あるミドルウェアが例外を捕捉できるかどうかや、要求を受け取るかどうかは、並びの中の位置で決まります。{cite}
      </p>
    </>,
    build: cite => <>
      <p>
        A・B・アプリを組み合わせるときは、まずアプリを作り、それを B に渡し、その B を A に渡します。
        外側のオブジェクトを new するときに、内側のオブジェクトを引数として渡す必要があるからです。
        wrap.rb の <code>Announce.new("A", Announce.new("B", app))</code> でも、内側の B を先に作ってから A に渡していました。
        完成した一番外側の A だけを Web サーバーに渡せば、A.call から全体を実行できます。
        Rails でも同じで、bin/rails middleware の一覧は外側から順に並んでいますが、オブジェクトは内側から順に作ります。
      </p>
      <p>
        Ruby の <code>inject</code> は配列の要素を前から順に取り出し、前の回の結果と合わせて1つの値にまとめるメソッドです。
        <code>{'[1, 2, 3].inject(0) { |sum, x| sum + x }'}</code> は、0+1、1+2、3+3 と計算して 6 を返します。
        後で見る build はこの inject を使って、ミドルウェアを内側から1つずつ new して重ねます。
      </p>
      <p>
        Rails.application.call は、要求のたびにミドルウェアを作り直す処理ではありません。組み立て済みの一番外側のミドルウェアの call に、要求を渡す呼び出しです。
        最後のルーティングも同じ call の取り決めでつながっているので、Puma から見た呼び出し方を変えずに、間にミドルウェアを足せます。{cite}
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
        この節では、Puma が起動するときに、これらのファイルがどの順に読み込まれるかを追います。
        起動中に例外が出たときや、gem のクラスが本番環境でだけ見つからないときは、この順を知っていれば、どのファイルのどの段階で問題が起きたかを絞り込めます。
      </p>
      <p>
        本番環境では、Puma を <code>bin/rails server</code> からではなく、<code>bundle exec puma -C config/puma.rb</code> のように直接起動することがあります。
        <code>bundle exec</code> は「gem と Bundler と require」の節で見たとおり、Gemfile.lock の gem だけを使える状態でコマンドを実行します。<code>-C</code> は Puma の設定ファイルを指定するオプションです。
        <code>config.ru</code> は、Web サーバーが起動時に読み込み、どの Rack アプリケーションを動かすかを決める Ruby のファイルです（<ChapterLink n={6} section="rack-contract" />）。{cite}
      </p>
    </>,
    railtie: cite => <>
      <p>
        Rails のフレームワークや、Gemfile に追加した gem の多くは、起動時に実行したい処理を持っています。
        たとえば DB を扱う ActiveRecord は、アプリケーションが <code>config.active_record</code> に書いた設定を、ActiveRecord::Base に渡す処理を持っています。
        こうした処理をアプリケーションのコードから1つずつ呼ぶ方式にすると、gem を追加するたびに起動のコードも書き足す必要があります。
        Rails では、gem の側が Railtie というクラスを使って、自分の設定や起動時の処理を Rails に登録できます。
        アプリケーションの側は gem を Gemfile に追加するだけで、登録された処理が起動時に実行されます。{cite}
      </p>
    </>,
    initializers: cite => <>
      <p>
        <code>Rails.application.initialize!</code> は、Railtie や Engine が登録した初期化処理を、1つずつ順に実行するメソッドです。
        初期化処理は Railtie のクラス本体に <code>initializer "名前" do ... end</code> と書いて登録します。
        登録した時点ではブロックは実行されず、<code>initialize!</code> が呼ばれたときに実行されます。
      </p>
      <p>
        実行する順には決まりが必要です。
        たとえば、ログを書き出すオブジェクト（ロガー）を使う処理は、ロガーを作る処理より後に実行しなければ失敗します。
        ところが初期化処理は、Rails のフレームワークや多くの gem が、それぞれ自分のファイルで登録します。
        そのため、どのファイルの何行目に書かれているかだけでは、全体の順が決まりません。
        そこで <code>initializer</code> には <code>before:</code> や <code>after:</code> で、ほかの名前の初期化処理との前後関係を指定できます。
        Rails はすべての登録を集めた後で、この前後関係を満たす順に並べ替えてから実行します。{cite}
      </p>
    </>,
    'config-files': cite => <>
      <p>
        「環境ごとの設定」の節で見たとおり、<code>config/application.rb</code> はすべての環境に共通の設定、<code>config/environments</code> の環境名のファイルはその環境だけの設定、
        <code>config/initializers/*.rb</code> は起動時に1回実行する初期化ファイルです。
        この節では、それぞれが初期化のどの時点で読み込まれるかを見ます。
      </p>
      <p>
        config に値を書いても、その値を読む初期化処理がすでに実行し終わっていれば、書いた値は使われません。
        前の節で見たとおり、デモのアプリケーションでは、config/initializers のファイルは 136 番の初期化処理の中で読み込まれます。
        それより前に実行される初期化処理は、config/initializers に書いた値を読めません。
        そのため、設定が効くかどうかは、どのファイルに書いたかで変わります。{cite}
      </p>
    </>,
    'on-load': cite => <>
      <p>
        config/initializers のファイルが実行される時点では、ActiveRecord::Base のようなフレームワークのクラスは、まだ読み込まれていません。
        ActiveRecord::Base はコードの中で初めて参照されたときに読み込まれます。
        初期化ファイルの中で ActiveRecord::Base を参照すると、その場で読み込みが始まり、Rails が想定するより早い時点でクラスが用意されます。
        その結果、後で書いた設定がクラスに反映されないことがあります（この節の後半で実験します）。
        そこで Rails には、クラスに対する処理を先に登録しておき、そのクラスの読み込みが終わった時点で実行する仕組みがあります。{cite}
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
        「クラスの名前は定数」の節の最後で、定数がまだ無いときに、名前からファイルを探して読み込めれば require を書かずに済むと述べました。
        そのためには、定数が使われる前に「この名前が必要になったら、このファイルを読む」という対応を登録しておきます。
        Ruby に組み込まれた <code>Module#autoload</code> はこの登録を行うメソッドで、登録した時点ではファイルを実行せず、定数が初めて使われた時点で読み込みます。
      </p>
      <p>
        Zeitwerk は、起動時にオートロードパスを調べ、見つけたファイルごとに、ファイル名から求めた定数名でこの autoload を登録します（サブディレクトリの中のファイルを登録する時点は、この節の後半で見ます）。
        この登録を行うのが、ローダーの <code>setup</code> メソッドです。setup の時点では、ファイルはまだ実行されません。
        article.rb が実行されるのは、その後で Article が参照されたときです。
        この節では、まず Ruby の autoload の動きを小さなコードで確かめ、次に setup が autoload を登録する箇所を読みます。{cite}
      </p>
    </>,
    'eager-load': cite => <>
      <p>
        「本番環境は起動時にまとめて読み込む」の節で、本番環境では起動時に app/ のファイルがすべて読み込まれることを確かめました。
        この節では、その一括読み込みを Rails と Zeitwerk のどの処理が行うかを見ます。
      </p>
      <p>
        一括読み込みでも、ファイル名と定数名の対応は使われます。オートロードと同じく、ファイルを読み込んだ後に、名前から期待した定数が定義されたかを確かめるからです。
        何を読み込むかは Rails の設定（<code>config.eager_load</code> など）と、Zeitwerk が管理するディレクトリの両方で決まります。{cite}
      </p>
    </>,
    reload: cite => <>
      <p>
        「require を書かずにクラスを使う」の節で、開発環境では greeting.rb を書き換えると、次の要求から新しい内容が返ることを確かめました。
        Rails のリロードは読み込み済みのクラスの中身を書き換えるのではありません。管理している定数を取り除き、同じ名前が次に参照されたときにファイルを読み込み直します。
      </p>
      <p>
        読み込み直すと、同じ名前の新しいクラスのオブジェクトが作られ、定数 Article に入ります。
        再読み込みの前に古い Article クラスを変数などに保存しておくと、その変数は古いクラスを指し続けます。
        名前が同じであることと、Ruby のオブジェクトとして同一であることは別です。
        この節では、ファイルの変更を見つける処理と、定数を取り除く処理を読んだ後、古いクラスが残る例をデモのアプリケーションで確かめます。{cite}
      </p>
    </>,
    executor: cite => <>
      <p>
        コントローラーのアクションを書くとき、使い終わったデータベースの接続を返す処理や、前の要求で入れた値を消す処理は書きません。
        こうした処理は、Rails がアクションを呼ぶ前と後に実行しています。
        要求の前には、クエリの結果のキャッシュなどを使える状態にします。要求の後には、例外が起きた場合も含めて後片付けをして、前の要求の値が次の要求に残らないようにします。
        この前後の処理を登録しておき、アプリケーションのコードを呼ぶたびに実行する仕組みを、<Term>Executor</Term> と呼びます。
      </p>
      <p>
        「開発環境の再読み込み」の節で見た再読み込みも、アプリケーションのコードがいつ実行中かを知る必要があります。古いクラスを使って処理している途中でそのクラスを取り除くと、処理の前半と後半で別のクラスを使うことになるからです。
        そのため開発環境では、ファイル名と定数名の対応を扱うローダーに加えて、Executor が実行の始まりと終わりを記録します。
        本番環境では再読み込みをしませんが、実行の前後の処理は同じように必要なので、Executor は本番環境でも働きます。{cite}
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
        1つ目の時点で実行される routes.rb の <code>get</code> や <code>resources</code> は、Ruby のメソッドの呼び出しです。<code>Rails.application.routes</code>{' '}
        は、アプリケーションのルートをすべて持つ RouteSet のオブジェクトで、routes.rb はその <code>draw</code> メソッドにブロックを渡しています。
        draw は、ルートを登録するメソッドを持つ Mapper のオブジェクトを作ります。そして、self をその Mapper に切り替えて、instance_exec でブロックを実行します。
        そのため、ブロックの中の <code>get</code> は Mapper の get メソッドの呼び出しになります。素の Ruby で同じ形を作ると、次のようになります（<ChapterLink n={4} section="dsl" />）。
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
        「ルーティングが決めること」の節で見たとおり、1つのルートはメソッド、パスの形、呼び出すコントローラーとアクションを持ちます。Rails の中では、ルートは Journey::Route
        のオブジェクトとして保存され、要求が来るたびに routes.rb を実行し直すことはしません。この節のコードには、保存したルートすべてのパターンをまとめた状態遷移表（simulator）も出てきます。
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
        Puma は要求を受け取ると、要求の情報を env というハッシュに入れて、Rails のアプリケーションの <code>call(env)</code>{' '}
        を呼びます。アプリケーションはステータスコード、ヘッダー、本文の3つを配列にして返します。この取り決めを Rack と呼びます（<ChapterLink n={6} section="rack-contract" />）。
        Rails のアプリケーションは受け取った要求を、ミドルウェア（要求の前後に共通の処理をする部品）に外側から順に通し、最後に RouteSet の call を呼びます。この最後に呼ばれるものをエンドポイントと呼びます（
        <ChapterLink n={6} section="rails-stack" />）。
      </p>
      <p>
        この節では、RouteSet の call が受け取った要求に合うルートを、Journey::Router がどう探すかを読みます。読むコードの <code>recognize(req) do |route, parameters| ... end</code>{' '}
        は、recognize にブロックを渡し、recognize が候補のルートごとに yield でブロックを呼ぶ形です（<ChapterLink n={4} section="block-yield" />）。{cite}
      </p>
    </>,
    dispatch: cite => <>
      <p>
        ルートの <code>"articles#show"</code> は、登録のときに controller の <code>"articles"</code> と action の <code>"show"</code>{' '}
        に分けて保存されます。要求がルートに合うと、Dispatcher（ルートとコントローラーの間で受け渡しをするオブジェクト）が、controller の名前からクラスを求めます。
        文字列からクラスを求めるには constantize を使います。constantize は文字列と同じ名前の定数を探して返すメソッドで（クラスの名前も定数です）、<code>"ArticlesController".constantize</code>{' '}
        は ArticlesController のクラスを返します。名前に合う定数が無ければ、NameError（定義されていない名前を使ったときの例外）になります。
      </p>
      <p>
        development では、定数が初めて使われたときに、名前に対応するファイル（ArticlesController なら app/controllers/articles_controller.rb）を読み込みます。この仕組みをオートロードと呼びます（
        <ChapterLink n={8} section="naming" />）。ステータスコードの 404 は「求められたものが無い」、500 は「サーバーの中で誤りが起きた」ことを表します。{cite}
      </p>
    </>,
    'url-generation': cite => <>
      <p>
        「URL ヘルパーでパスを作る」の節で使った article_path は、routes.rb を実行するときに Rails が定義するメソッドです。プログラムの中で名前を決めてメソッドを定義するには{' '}
        <code>define_method</code> を使います（<ChapterLink n={5} section="define-method" />）。この節のコードは名前の無いモジュール（<code>Module.new</code>{' '}
        で作ったモジュール）にメソッドを定義し、そのモジュールをコントローラーやビューに include します。include はモジュールのメソッドをクラスのインスタンスから呼べるようにします（
        <ChapterLink n={3} section="include" />）。同じ流れを素の Ruby で書くと次のようになります。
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
        Rack のアプリケーションは <code>call(env)</code> というメソッドを持ち、ステータスコード、ヘッダー、本文の配列を返すオブジェクトです（<ChapterLink n={6} section="rack-contract" />
        ）。lambda も call で呼べるので、次の lambda は Rack のアプリケーションとして使えます。
      </p>
      <Code lang="ruby" code={`->(env) { [200, { "content-type" => "text/plain" }, ["OK"]] }`} />
      <p>
        Rails のアプリケーションの中に、別の Rack のアプリケーションを組み込むこともできます。組み込むと、gem が用意した画面などを、コントローラーを書かずにアプリケーションの URL で開けます。この節に出てくる Sidekiq は時間のかかる処理を要求とは別のプロセスで実行する gem
        で（<ChapterLink n={18} section="sidekiq" />）、管理画面を Rack のアプリケーションとして持っています。Engine はルートやコントローラーを持ち、Rails のアプリケーションに組み込める部品です（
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
        「before_action でアクションの前に処理を入れる」の節の最後で見たとおり、ArticlesController で使った params や render は、継承とモジュールを通して受け継いだメソッドです。
        <code>class ArticlesController &lt; ApplicationController</code> の <code>&lt;</code> は継承を表し、親クラスのメソッドを子クラスのインスタンスから呼べるようにします。モジュールを
        include したクラスでは、モジュールのメソッドも呼べます。<code>ancestors</code> はメソッドを探す順にクラスとモジュールを並べた配列を返します（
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
        ArticlesController に params を定義していなくても、親クラスの Base の params を呼べました。この節に出てくる ActionMailer はメールを送るための Rails の機能（
        <ChapterLink n={19} section="mailer" />）、CSRF はほかのサイトのページから利用者のブラウザーを使って勝手に送信させる攻撃です（<ChapterLink n={21} section="csrf" />）。{cite}
      </p>
    </>,
    dispatch: cite => <>
      <p>
        ルーティングの Dispatcher は、<code>ArticlesController.dispatch</code> のように、クラスに対してメソッドを呼びます（クラスメソッド）。クラスメソッドの中で <code>new</code>{' '}
        を呼んでコントローラーのインスタンスを作り、そのインスタンスの dispatch（インスタンスメソッド）がアクションを実行します。この節のコードに出てくる <code>send</code>{' '}
        は、メソッドの名前を文字列やシンボルで受け取って、そのメソッドを呼ぶメソッドです（<ChapterLink n={5} section="send" />）。アクションの名前はルートから文字列で届くので、send で呼べます。
      </p>
      <Code lang="ruby" title="send.rb と実行結果（Ruby 4.0.9）" code={`class ArticlesController
  def show = "show を実行"
end
c = ArticlesController.new
name = "show"
p c.send(name)   # => "show を実行"`} />
      <p>
        <code>def process(action, ...)</code> の <code>...</code> は、残りの引数をまとめて受け取り、次のメソッドにそのまま渡す書き方です。<code>alias send_action send</code>{' '}
        は、send に send_action という別の名前を付けます。flash は次の要求まで残しておくメッセージを入れる場所です。<code>redirect_to @article, notice: "作成しました"</code>{' '}
        と書くと、移動先の画面で <code>flash[:notice]</code> として読めます。flash の中身はセッションに保存されます。before_action（「before_action でアクションの前に処理を入れる」の節）を呼ぶのも、この節の
        process_action の連鎖です。{cite}
      </p>
    </>,
    params: cite => <>
      <p>
        「ルーティングが決めること」（<ChapterLink n={9} section="routing-role" />）と「render と redirect_to」の節で見たとおり、params には、パスの値（id）、クエリ文字列の値（preview）、フォームから送られた値（article）が入ります。
        フォームの値は要求の本文に入って届きます。記事の作成のフォームを curl で送ったとき、要求は次のようになりました。
      </p>
      <Code lang="text" title="フォームを送る要求（curl --trace-ascii の出力から、要求の行・Content-Type・本文を抜き出したもの）" code={`POST /articles HTTP/1.1
Content-Type: application/x-www-form-urlencoded

article[title]=%E3%83%AB%E3%83%BC%E3%83%86%E3%82%A3%E3%83%B3%E3%82%B0%E3%81%AE%E5%9F%BA%E6%9C%AC&commit=%E4%BD%9C%E6%88%90`} />
      <p>
        本文は <code>名前=値</code> を <code>&amp;</code> でつないだ形で、日本語は <code>%E3%83%AB</code> のような記号の並びに置き換えて送ります。Content-Type
        は本文の形式を表すヘッダーで、application/x-www-form-urlencoded はこのフォームの形式、application/json は JSON の形式です。Rails は Content-Type を見て本文を読み取り、params に入れます。
      </p>
      <p>
        この節に出てくる一括代入は、<code>Article.new(title: "…", body: "…")</code> のように、ハッシュで複数の属性をまとめてモデルに入れることです。モデルに管理者かどうかを表す admin
        という属性があるとき、params をそのまま渡すと、利用者がフォームに無い <code>article[admin]=1</code> を足して送った場合に admin も代入されます。Strong Parameters
        は、permit や expect で許可したキーだけをモデルに渡せるようにして、これを防ぎます。ステータスコードの 400 は、要求の形が正しくないという意味です。値の型の変換、モデルの検証、その利用者が操作してよいかの確認は、Strong
        Parameters とは別に行います。{cite}
      </p>
    </>,
    render: cite => <>
      <p>
        「コントローラーとアクション」の節で見たとおり、render を書かないアクションでは、アクションと同じ名前のテンプレートが使われます。この節ではその仕組みと、テンプレートが無いときの動きを見ます。
        要求の Accept ヘッダーは受け取りたいデータの種類を表します。ブラウザーがページを開くときは text/html（HTML）を求め、JavaScript から呼ぶ API では application/json（JSON）を求めることがよくあります。
      </p>
      <p>
        この節に出てくるステータスコードの 406 は、求められた種類で応答を作れないこと、204 は成功したが本文が無いことを表します。<code>head :no_content</code>{' '}
        は本文を付けずにステータスコードだけを返すメソッドです。{cite}
      </p>
    </>,
    exceptions: cite => <>
      <p>
        例外は、処理を続けられない誤りが起きたことを表す Ruby のオブジェクトです。<code>raise</code> で例外を発生させると、その後のコードは実行されず、<code>begin</code>{' '}
        の中なら、例外の種類が合う <code>rescue</code> に移ります。rescue が無ければ、呼び出し元のメソッドへ順にさかのぼります。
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
        Rails のコントローラーでは例外の種類ごとの処理を <code>rescue_from</code> で登録できます。デモのアプリケーションの ProbeController は、記事が見つからないときに Article.find
        が発生させる ActiveRecord::RecordNotFound を、not_found メソッドで処理しています。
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
        rescue_from で処理しない例外は、コントローラーの外のミドルウェアまで伝わり、エラーの画面になります。development では誤りの場所を示す詳しい画面、production では public/404.html や
        public/500.html のような、前もって用意したページが返ります。ステータスコードの 404 は見つからない、400 は要求の形が正しくない、422 は送られた内容を処理できない、500
        はサーバーの中で誤りが起きたことを表します。{cite}
      </p>
    </>,
    'cookies-session': cite => <>
      <p>
        「Cookie とセッションでログインを覚える」の節で、セッションの中身が暗号化されて _demo_session という Cookie に入ることを見ました。この節ではその Cookie
        をどこで読み書きし、どう守るかを見ます。署名は値と秘密の鍵から計算した文字列を値に付けたものです。鍵を知らない人が値を書き換えると署名と合わなくなるので、書き換えを見つけられます。暗号化は、鍵を知らない人が中身を読めないように値を変換することです。
      </p>
      <p>
        この節に出てくる secret_key_base は、アプリケーションごとの秘密の文字列で、署名と暗号化の鍵はこれから作られます（<ChapterLink n={21} section="secrets" />
        ）。ソルトは同じ secret_key_base から用途ごとに違う鍵を作るために混ぜる文字列、AES-256-GCM は暗号化の方式の名前です。{cite}
      </p>
    </>,
  },
}
