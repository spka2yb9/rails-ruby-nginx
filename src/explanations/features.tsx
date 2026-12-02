import { ChapterLink, Code, Term } from '../components/content'
import { guide, primarySource, type Explanations } from './shared'

export const explanation16: Explanations = {
  sources: [
    primarySource('class Object（instance_variables・instance_variable_get・instance_variable_set）', 'Ruby Documentation', 'https://docs.ruby-lang.org/en/4.0/Object.html', 'Ruby 4.0'),
    primarySource('class Module（module_eval・include・ancestors）', 'Ruby Documentation', 'https://docs.ruby-lang.org/en/4.0/Module.html', 'Ruby 4.0'),
    guide('form_helpers', 'Action View Form Helpers'),
    primarySource('Cross-site scripting (XSS)', 'MDN Web Docs', 'https://developer.mozilla.org/en-US/docs/Web/Security/Attacks/XSS'),
  ],
  sections: {
    flow: cite => <>
      <p>
        <code>@</code> で始まる変数（インスタンス変数）は、本来はそのオブジェクトの中でしか使えません。
        テンプレートを実行するのはコントローラーとは別のオブジェクト（この章ではビューのインスタンスと呼びます）なので、Rails は描画のたびに、コントローラーのインスタンス変数の名前と値をビューのインスタンスに設定し直します。
      </p>
      <p>
        このコピーには、名前でインスタンス変数を扱う <code>instance_variables</code>（一覧）・<code>instance_variable_get</code>（読み出し）・<code>instance_variable_set</code>（設定）を使います。
      </p>
      <Code lang="ruby" title="インスタンス変数を名前で読み書きする（Ruby 4.0.9 で実行）" code={`class ArticlesController
  def show
    @article = "記事1"
    @count = 8
  end
end

controller = ArticlesController.new
controller.show
controller.instance_variables               # => [:@article, :@count]
controller.instance_variable_get(:@article) # => "記事1"

view = Object.new
view.instance_variable_set(:@article, controller.instance_variable_get(:@article))
view.instance_variable_get(:@article)       # => "記事1"`} />
      <p>
        <code>render_to_body</code>・<code>view_context</code>・<code>view_assigns</code> は、Rails がこのコピーと描画を行う内部のメソッドで、アプリケーションのコードから直接呼ぶことはありません。{cite}
      </p>
    </>,
    lookup: () => <>
      <p>
        同じ show アクションでも、/articles/1 には HTML を、/articles/1.json には JSON を返したい場合があります。
        クライアントは Accept ヘッダーで受け取りたい形式を伝えます（<ChapterLink n={6} section="http-message" />）。
        Rails は要求の形式（format）・言語（locale）・派生（variant。スマートフォン用など、同じ形式の別の版）を条件に、テンプレートのファイルを選びます。
        <code>show.html+phone.erb</code> は、アクション show・形式 html・派生 phone・ERB という情報を名前に含みます。
      </p>
      <p>
        ファイル名を分けるために、Rails は正規表現（文字列の形を表す書き方）を使います。
        <code>{'(?<名前>…)'}</code> で囲んだ部分は、合った文字列から名前で取り出せます。
        簡単にした例です。
      </p>
      <Code lang="ruby" title="名前付きの部分で文字列を分ける（Ruby 4.0.9 で実行）" code={`pattern = /\\A(?<action>.*?)\\.(?<format>html|text)(?:\\+(?<variant>phone))?\\.(?<handler>erb)\\z/

m = "show.html+phone.erb".match(pattern)
m[:action]  # => "show"
m[:format]  # => "html"
m[:variant] # => "phone"
m[:handler] # => "erb"

"show.text.erb".match(pattern)[:variant] # => nil（派生の部分が無い）`} />
      <p>
        <code>\A</code> は先頭、<code>\z</code> は末尾、<code>.*?</code> は任意の文字の並び、<code>(?:…)?</code> は省略できる部分です。
        テンプレートが見つからないときは、ファイル名のどの部分が探索の条件と合っていないかを確かめます。
      </p>
    </>,
    compile: cite => <>
      <p>
        Rails はテンプレートを描画のたびに読み直すのではなく、最初の描画のときに「HTML の文字列を足す」「式の結果を足す」を順に行う Ruby のメソッドに変換します。
        この変換をコンパイルと呼びます。
      </p>
      <p>
        Ruby では文字列に書いたコードから、実行中にメソッドを定義できます。<code>module_eval</code> は渡した文字列を Ruby のコードとしてそのクラスの中で実行するメソッドです。
      </p>
      <Code lang="ruby" title="文字列からメソッドを定義する（Ruby 4.0.9 で実行）" code={`klass = Class.new
source = 'def greet(name) = "こんにちは、#{name}さん"'
klass.module_eval(source)

klass.instance_methods(false) # => [:greet]
klass.new.greet("Rails")      # => "こんにちは、Railsさん"`} />
      <p>
        ERB から作ったコードの文字列も、Rails は同じ方法でメソッドにします。
        定義したメソッドを使い回しても、呼ぶたびに渡す値が違えば出力は変わります。
        コンパイルを1回で済ませることと、描画した HTML を保存するキャッシュ（<ChapterLink n={22} section="fragment" />）とは別です。{cite}
      </p>
    </>,
    'layout-partial': () => <>
      <p>
        レイアウトの yield の位置にテンプレートの出力が入り、<code>render @articles</code> が記事の数だけパーシャルを描画する順番と、パーシャルに渡るローカル変数の決まり方を、Rails のコードで確かめます。
      </p>
      <p>
        <code>render @articles</code> の @articles は、<code>Article.order(:id).limit(3)</code> が返した ActiveRecord::Relation です。
        Relation は SQL の条件を持ったオブジェクトで、each などで中身が必要になったときに初めて SQL を実行します（<ChapterLink n={12} section="lazy" />）。
        そのため、index.html.erb の描画が始まった後に SELECT が出ます。
        <code>to_partial_path</code> は、モデルのオブジェクトが自分を描画するパーシャルのパスを返すメソッドで、Article なら <code>"articles/article"</code> を返します。
      </p>
    </>,
    helpers: cite => <>
      <p>
        ヘルパーはモジュールに書いたメソッドです。モジュールはメソッドをまとめたもので、クラスに include すると、そのクラスのインスタンスからモジュールのメソッドを呼べます。
        <code>ancestors</code> はメソッドを探す順にクラスとモジュールを並べた配列を返します（<ChapterLink n={3} section="include" />）。
      </p>
      <Code lang="ruby" title="モジュールを include する（Ruby 4.0.9 で実行）" code={`module Greeting
  def hello = "こんにちは"
end

class View
  include Greeting
end

View.new.hello          # => "こんにちは"
View.ancestors.first(3) # => [View, Greeting, Object]`} />
      <p>
        ビューのクラスは、テンプレートを実行するオブジェクトのクラスです（<ChapterLink n={16} section="flow" />）。
        Rails はビューのクラスに app/helpers のモジュールや、URL を作るヘルパーのモジュールを include します。
        祖先の一覧はこの仕組みで並び、<code>Class.new</code> が作る名前の無いクラスは <code>{'#<Class:0x…>'}</code> と表示されます。{cite}
      </p>
    </>,
    form: cite => <>
      <p>
        HTML のフォームは action 属性に送信先の URL を、method 属性に HTTP のメソッドを書きます。
        入力欄の name 属性の値は「name=入力した値」として送られ、name が <code>article[title]</code> なら params では <code>params[:article][:title]</code> で取り出せます（<ChapterLink n={10} section="params" />）。
      </p>
      <p>
        応答のステータスコードは要求の結果を表す3桁の数字です（<ChapterLink n={94} section="status" />）。この節には 200（成功）、302（リダイレクト。移動先は Location ヘッダー）、422（送られた内容を処理できなかった）が出てきます。
      </p>
      <p>
        form_with はモデルのオブジェクトからフォームの HTML を作るヘルパーです。保存前の記事なら送信先を /articles に、保存済みなら /articles/記事の id にし、入力欄の name を <code>article[title]</code> の形にします。
        ヘルパーが作る name、ルーティングが選ぶアクション、params の形、モデルに渡す属性が順につながって、1つの保存処理になります。{cite}
      </p>
    </>,
    escape: cite => <>
      <p>
        <code>{'<%= %>'}</code> はエスケープして出力します。しなければ、コメントの本文に <code>{'<script>alert(1)</script>'}</code> と投稿されたとき、閲覧者のブラウザーで投稿者の JavaScript が実行されます。
        これが XSS（クロスサイトスクリプティング）です。エスケープしていれば、文字として表示されるだけです。
      </p>
      <p>
        一方で、<code>link_to</code> が作る <code>{'<a>'}</code> タグのように、ヘルパーが組み立てた HTML はタグとして出力する必要があります。
        Rails はエスケープしなくてよい文字列に印を付け、<code>html_safe?</code> でその印を調べます。SafeBuffer は印の付いた文字列のクラスです。{cite}
      </p>
    </>,
    assets: () => <>
      <p>
        ファイル名のダイジェストの作り方と、開発環境と本番環境でのファイルの返し方を扱います。
      </p>
      <p>
        ダイジェストの計算には SHA1 というハッシュ関数を使います。ハッシュ関数はどんな長さのデータからも決まった長さの値を計算する関数で、同じ内容からは同じ値が、少しでも違う内容からはまったく違う値が出ます。
      </p>
      <Code lang="ruby" title="内容が1語違うときの SHA1 の先頭8文字（Ruby 4.0.9 で実行）" code={`require "digest"
Digest::SHA1.hexdigest("body { color: red; }")[0, 8]  # => "9c507b84"
Digest::SHA1.hexdigest("body { color: blue; }")[0, 8] # => "a1d2ece7"`} />
      <p>
        <code>red</code> を <code>blue</code> に変えるだけで、先頭8文字はまったく違う値になりました。ファイル名にこの値を付けておけば、内容を変えたファイルは別の名前になります。
      </p>
    </>,
  },
}

export const explanation18: Explanations = {
  sources: [
    primarySource('Sidekiq — The Basics', 'Sidekiq', 'https://github.com/sidekiq/sidekiq/wiki/The-Basics'),
    primarySource('module JSON', 'Ruby Documentation', 'https://docs.ruby-lang.org/en/4.0/JSON.html', 'Ruby 4.0'),
    primarySource('Redis sorted sets', 'Redis', 'https://redis.io/docs/latest/develop/data-types/sorted-sets/', 'Redis 8'),
  ],
  sections: {
    overview: cite => <>
      <p>
        perform_later はジョブを Redis のキューに入れてすぐに戻り、別のプロセスの Sidekiq が取り出して perform を実行します。
      </p>
      <p>
        Rails と Sidekiq はメモリーが別なので、Ruby のオブジェクトはそのまま渡せません。
        ジョブは JSON（文字列・数値・配列・Hash などを決まった形式の文字列で表す書き方）にして Redis に入れます。{cite}
      </p>
    </>,
    serialize: cite => <>
      <p>
        JSON で表せるのは、文字列・数値・true と false・null・配列・Hash（キーは文字列）だけです。Ruby の Symbol や Time のような値を JSON にして読み戻すと、別の型になります。
      </p>
      <Code lang="ruby" title="JSON にして読み戻す（Ruby 4.0.9 で実行）" code={`require "json"
data = { note: "メモ", tags: [:urgent], at: Time.utc(2026, 11, 16, 9, 0) }
json = JSON.generate(data)
# => {"note":"メモ","tags":["urgent"],"at":"2026-11-16 09:00:00 UTC"}
JSON.parse(json)
# => {"note" => "メモ", "tags" => ["urgent"], "at" => "2026-11-16 09:00:00 UTC"}`} />

      <p>
        値を保存・転送できる形に変えることをシリアライズ、元に戻すことをデシリアライズと呼びます。
        ActiveJob は、Symbol や Time や記事のオブジェクトを実行する側で元の型に戻せるように、シリアライズするときに型の情報を書き足します。{cite}
      </p>
    </>,
    sidekiq: cite => <>
      <p>
        perform_later が Redis のどのキーに何を入れ、Sidekiq がどう取り出して perform を呼ぶかを確かめます。
      </p>
      <p>
        Redis は値をキー（名前）ごとに保存します。<code>queue:default</code>・<code>schedule</code>・<code>retry</code> は Sidekiq が使うキーです。
        値の種類には、前の節で使ったリストのほかに、値ごとにスコアという数値を持ち、スコアの小さい順に並ぶ ZSET（ソート済みセット）があります。
      </p>
      <Code lang="text" title="ZSET に入れて、スコアで取り出す（redis-cli。Redis 8.10.3）" code={`$ redis-cli ZADD demo18:at 1794813000 jobB 1794812800 jobA 1794813200 jobC
(integer) 3
$ redis-cli ZRANGE demo18:at 0 -1 WITHSCORES     # スコアの小さい順に並ぶ
1) "jobA"
2) "1794812800"
3) "jobB"
4) "1794813000"
5) "jobC"
6) "1794813200"
$ redis-cli ZRANGEBYSCORE demo18:at -inf 1794812900   # スコアが 1794812900 以下のもの
1) "jobA"`} />
      <p>
        スコアに実行する時刻を入れておけば、「今の時刻以下のもの」を取り出すだけで、実行の時刻が来たジョブがわかります。
        時刻は UNIX 時刻（1970年1月1日 0時（UTC）からの秒数）で表します。1794812800 は 2026年11月16日 7時6分40秒（UTC）です。{cite}
      </p>
    </>,
    retry: () => <>
      <p>
        例外が起きたジョブを、時間をおいてもう一度実行することを再試行と呼びます。外部のサービスが一時的に応答しなかっただけなら、数秒後にやり直せば成功することがあります。
        一方で、記事が削除されたために起きた例外は、何度やり直しても成功しません。再試行を使い切っても成功しなかったジョブは、原因を調べられるように Dead という置き場所に残します。
      </p>
      <p>
        再試行は Sidekiq と ActiveJob の両方にあり、両方を使ったときに何が起きるかを確かめます。
      </p>
    </>,
    transaction: () => <>
      <p>
        トランザクションは複数の SQL を、全部を確定する（COMMIT）か全部を取り消す（ROLLBACK）かのどちらかにする仕組みです（<ChapterLink n={38} section="transaction" />）。
        記事を作るトランザクションの中で、その記事を読むジョブを perform_later で投入すると、次の2つの問題が起きることがあります。
      </p>
      <ul>
        <li>
          COMMIT の前にジョブが実行されると、記事が見つかりません。このデモの MySQL の設定では、COMMIT する前の変更は、その変更を行った接続からは読めますが、別の接続からは読めません。Sidekiq は別の接続を使うので、COMMIT の前に記事を探しても見つかりません。
        </li>
        <li>
          ROLLBACK しても、投入したジョブは取り消されません。Redis へのジョブの投入は、データベースのトランザクションとは別の処理だからです。記事が存在しないまま、ジョブだけが残ることになります。
        </li>
      </ul>
    </>,
    idempotency: () => <>
      <p>
        同じ操作を何回行っても1回行ったときと結果が同じになる性質を冪等（べきとう）と呼びます。
        記事の status を "published" にする更新は2回でも結果は同じですが、送信回数の列に1を足す更新は2増え、メール送信は2通届きます。
        ジョブが2回実行されることがあるなら、後の2つには2回目を防ぐ工夫が要ります。
      </p>
      <p>
        この節の TERM と SIGKILL は、OS がプロセスに送る停止の合図（シグナル）です。TERM は後始末をしてから終わるよう求め、SIGKILL はその場で強制的に終わらせます（シグナルは<ChapterLink n={23} section="cluster" />）。
      </p>
    </>,
  },
}

export const explanation19: Explanations = {
  sources: [guide('action_mailer_basics', 'Action Mailer Basics'), guide('active_storage_overview', 'Active Storage Overview')],
  sections: {
    mailer: cite => <>
      <p>
        メーラーのクラスは ApplicationMailer を継承し、親に定義したメソッドを子でも使えます。
        コントローラーも <code>ArticlesController &lt; ApplicationController &lt; ActionController::Base</code> と親をたどれます（<ChapterLink n={10} section="hierarchy" />）。{cite}
      </p>
    </>,
    deliver: cite => <>
      <p>
        <code>deliver_now</code> は SMTP サーバーに渡し終えるまで戻らないため、Web の要求の中で呼ぶとその間利用者が待ちます。
        <code>deliver_later</code> はメールを送る処理をジョブにして後で実行させます。
        ジョブは引数と一緒に Redis などのキュー（実行を待つジョブを順に並べておく場所）に入り、Sidekiq などの別のプロセスが取り出して実行します（<ChapterLink n={18} section="queue-worker" />）。
      </p>
      <p>
        ジョブは JSON にしてキューに入れるので、Article のオブジェクトはそのままでは入りません。
        ActiveJob は ActiveRecord のオブジェクトを GlobalID という文字列に変えて保存し、実行するときにその文字列からデータベースの行を読み直します（<ChapterLink n={18} section="serialize" />）。
      </p>
      <Code lang="ruby" title="GlobalID の例（bin/rails runner で実行）" code={`gid = Article.find(1).to_global_id.to_s
puts "to_global_id: #{gid}"
a = GlobalID::Locator.locate(gid)
puts "locate: #{a.class} id=#{a.id} title=#{a.title}"
# => to_global_id: gid://demo/Article/1
# => locate: Article id=1 title=変更後のタイトル`} />
      <p>
        記事1は <code>gid://demo/Article/1</code> になり、<code>GlobalID::Locator.locate</code> で読み直せました。
        文字列はアプリケーション名（demo）・モデルの名前・id だけなので、タイトルなどは読み直した時点のデータベースの値です。{cite}
      </p>
    </>,
    tables: cite => <>
      <p>
        ActiveStorage はファイルの中身をストレージのサービスに、どのファイルがどの記事のものかをデータベースに記録します。
        active_storage_blobs の1行（blob）はファイル1つの情報（保存先での名前、元のファイル名、種類、大きさなど）を、active_storage_attachments の1行（attachment）は、どのレコードにどの blob が付いているかを表します。
      </p>
      <p>
        テーブルはマイグレーション（テーブルを作ったり変えたりする手順を書いた Ruby のファイル）を実行して作ります（<ChapterLink n={11} section="migration" />）。
        モデルの <code>has_one_attached</code> は関連（あるレコードから関係するレコードをたどれる定義）を定義します（<ChapterLink n={13} section="basics" />）。
        添付したときの BEGIN から COMMIT までは1つのトランザクションで、COMMIT の後に実行する <code>after_create_commit</code> が解析のジョブを投入します（<ChapterLink n={14} section="after-commit" />）。{cite}
      </p>
    </>,
    serving: cite => <>
      <p>
        ビューに添付画像の URL を書いても、画像の中身は HTML に含まれません。
        ブラウザーは HTML を読んだ後、<code>img</code> タグの URL へ別の要求を送ります。
        ActiveStorage が出す URL は Rails の URL で、Rails が要求を受け取ってから画像の返し方を決めます。
      </p>
      <p>
        リダイレクトは 302 と、移動先の URL を入れた location ヘッダーで、ブラウザーに別の URL を要求し直させます。
        署名付きの ID の「署名」は、値が書き換えられていないことを確かめる文字列です（<ChapterLink n={21} section="secrets" />）。{cite}
      </p>
    </>,
    'direct-upload': cite => <>
      <p>
        前の節の方法では、ファイルの中身がいったん Rails に届き、Rails が保存先へ送ります。
        大きなファイルでは、送り終えるまで要求を処理している Puma のスレッドがふさがり、Nginx の本文サイズの上限を超えるファイルは Rails まで届きません（<ChapterLink n={24} section="body-size" />）。
        直接アップロードは、ブラウザーの JavaScript が保存先（S3 など）へファイルを直接送り、記事のフォームを Rails に送る操作と分けます。PUT は指定した URL の場所にデータを置く HTTP のメソッドです。
      </p>
      <p>
        ブラウザーが最初に Rails に送る要求には、ファイル名や大きさと一緒に checksum（中身から計算した短い文字列）が入ります。
        中身が少しでも違えばほぼ確実に別の値になるので、受け取った側で同じ計算をして、ファイルが途中で壊れていないかを確かめられます。
      </p>
      <Code lang="ruby" title="ファイルの中身の checksum（Ruby 4.0.9 で実行）" code={`require "digest"
data = File.binread("photo.png")
puts Digest::MD5.base64digest(data)   # => MS9xedQxVkemMP9iRzm9RQ==
data.setbyte(100, data.getbyte(100) ^ 1) # 100バイト目を1ビットだけ変える
puts Digest::MD5.base64digest(data)   # => 8PX+MJaqDskOIzeHNUffAw==`} />
      <p>
        MD5 はこのような短い値を計算する方法の1つで、Base64 はバイト列を英数字と記号で表す形式です。
        デモの cover.png の blob の checksum（It6Gda/qwhqLa3B3Vbi/Ow==）も、保存されたファイルの MD5 を Base64 で表した値と一致しました。{cite}
      </p>
    </>,
    variants: cite => <>
      <p>
        記事の一覧に表紙を小さく並べるとき、元の大きな画像をそのまま送るとデータが必要以上に多くなります。
        表示用に縮小した画像を別に作り、ActiveStorage ではこれをバリアント（variant）と呼びます。
        デモの 800×600 の画像を 100×100 に収まるよう縮小すると 100×75 になり、画素の数は64分の1です。
        元の blob はそのまま残し、縮小した画像は別の blob として保存します。
        指定はモデルに書きますが、実際に変換するのは既定ではその画像が初めて要求されたときです。
      </p>
      <p>
        初回の取得では画像の読み込みと加工の時間がかかり、2回目からは変換済みの結果を使えます。
        加工は libvips や ImageMagick が行い、サーバーにそれらが入っていないと変換できません。{cite}
      </p>
    </>,
  },
}

export const explanation20: Explanations = {
  sources: [primarySource('Equality matchers', 'RSpec', 'https://rspec.info/features/3-13/rspec-expectations/built-in-matchers/equality/', 'RSpec 3.13'), guide('testing', 'Testing Rails Applications')],
  sections: {
    dsl: cite => <>
      <p>
        <code>describe</code>・<code>it</code>・<code>let</code> は Ruby のメソッドで、<code>do … end</code> や波かっこのブロックを受け取れます（<ChapterLink n={4} section="block-yield" />）。
        RSpec はファイルを読むときに <code>describe</code> のブロックでグループを読み、<code>it</code> が各例のブロックを登録します。登録した例は実行時に動きます。
        この書き方を DSL（特定の用途に合わせた書き方）と呼びます。
      </p>
      <p>
        <code>let</code> は、例の中で使う値を取り出すメソッドを定義し、最初に呼んだときに値を作り、同じ例の2回目以降はその値を返します。計算結果を保存して繰り返し使うことを<Term>メモ化</Term>と呼びます。
        次の例では、<code>@article</code> が未設定のときに文字列を作り、2回目は再利用します。
      </p>
      <Code lang="ruby" title="メモ化の例（Ruby 4.0.9 で実行）" code={`class Example
  def article
    @article ||= begin
      puts "記事を作る"
      "記事"
    end
  end
end

e = Example.new
puts e.article
puts e.article
puts Example.new.article
# => 記事を作る / 記事 / 記事 / 記事を作る / 記事`} />
      <p>
        同じインスタンス <code>e</code> では「記事を作る」の表示は1回で、新しいインスタンスではもう一度表示されます。<code>let</code> も例ごとに値を作るため、別の例には引き継がれません。{cite}
      </p>
    </>,
    types: cite => <>
      <p>
        空のタイトルを検出できるか、保存に失敗したときに入力画面を返すか、画面上のボタンが動くかは、同じ記事の機能でも調べる範囲が違います。
        RSpec では、モデルを直接呼ぶ model spec、Rails に要求を渡す request spec、画面の操作を調べる system spec を使い分けます。
      </p>
      <p>
        Puma などが要求を受け取り、Rack の規約に沿って <code>call(env)</code> で Rails に渡します。
        Rails に届いた要求は Cookie などを扱うミドルウェアを通り、ルーティングが URL と HTTP メソッドを調べてコントローラーのアクションに渡します（<ChapterLink n={6} section="middleware" />）。{cite}
      </p>
    </>,
    transaction: cite => <>
      <p>
        RSpec は例が終わるとデータベースの変更を取り消し、次の例を同じ条件で始めます。
        ここで使うトランザクションは、<code>BEGIN</code> からの変更を <code>COMMIT</code> で確定し、<code>ROLLBACK</code> で取り消せます（<ChapterLink n={38} section="transaction" />）。
        次の実行結果では、記事の件数が <code>INSERT</code> の後で1件に増え、<code>ROLLBACK</code> の後で0件に戻ります。
      </p>
      <Code lang="ruby" title="RAILS_ENV=test bin/rails runner で実行（SQL のログを表示）" code={`puts "記事の数: #{Article.count}"
ActiveRecord::Base.transaction do
  Article.create!(title: "取り消す記事")
  puts "トランザクションの中: #{Article.count}"
  raise ActiveRecord::Rollback
end
puts "ROLLBACK の後: #{Article.count}"`} />
      <Code lang="text" title="出力（INSERT の列を省略）" code={`記事の数: 0
  TRANSACTION (0.3ms)  BEGIN
  Article Create (0.9ms)  INSERT INTO \`articles\` (\`title\`, …) VALUES ('取り消す記事', …)
トランザクションの中: 1
  TRANSACTION (5.0ms)  ROLLBACK
ROLLBACK の後: 0`} />
      <p>
        SAVEPOINT はトランザクションの途中に付ける印で、ROLLBACK TO SAVEPOINT でその印まで戻せます（<ChapterLink n={15} section="nested" />）。
        after_commit は COMMIT の後に自動で呼ばれるコールバックです（<ChapterLink n={14} section="after-commit" />）。
        接続は Rails と MySQL の間の通信路で、ActiveRecord は接続プールから1本ずつスレッドに貸し出します（<ChapterLink n={15} section="pool" />）。{cite}
      </p>
    </>,
    data: cite => <>
      <p>
        複数のテストが同じ著者を使うなら、テスト用のデータを名前付きで並べた<Term en="fixtures">フィクスチャー</Term>を YAML に書けます。
        各例で異なる記事や著者が必要なら、FactoryBot でファクトリー（データの作り方）を Ruby で定義し、例の中で <code>create</code> を呼びます。次のコードでは、著者を用意する定義を比べます。
      </p>
      <Code lang="yaml" title="spec/fixtures/authors.yml（デモ）" code={`alice:
  name: Alice
  email: alice@example.com
bob:
  name: Bob
  email: bob@example.com`} />
      <Code lang="ruby" title="spec/factories/authors.rb（デモ）" code={`FactoryBot.define do
  factory :author do
    sequence(:name) { |n| "著者#{n}" }
    sequence(:email) { |n| "author#{n}@example.com" }
  end

  factory :article do
    title { "FactoryBot の記事" }
    author
  end
end`} />
      <p>
        fixtures の alice は authors テーブルの1行になり、例の中では <code>authors(:alice)</code> で読めます。
        ファクトリーの <code>sequence</code> は作るたびに番号を変えた値を作り、article のファクトリーの <code>author</code> の行は、記事を作るときに著者も作ることを表します。{cite}
      </p>
    </>,
    'jobs-mail': cite => <>
      <p>
        記事を公開したときに通知メールを送る処理をジョブとして登録する場合、テストでは、正しいジョブが登録されるかと、そのジョブが狙いどおりのメールを作るかを分けて確かめます。
        ジョブはキューに入り、Sidekiq などが取り出して実行します（<ChapterLink n={18} section="overview" />）。
      </p>
      <p>
        <code>deliver_later</code> の直後にジョブの登録を確かめ（<ChapterLink n={19} section="deliver" />）、続けてジョブを実行して通知メールが作られたことを確かめます。<code>delivery_method = :test</code> では、作ったメールが <code>ActionMailer::Base.deliveries</code> の配列に入ります。{cite}
      </p>
    </>,
  },
}

export const explanation21: Explanations = {
  sources: [guide('security', 'Securing Rails Applications')],
  sections: {
    overview: cite => <>
      <p>
        Rails の要求は、Cookie やセッションを扱うミドルウェア、ルーティング、コントローラー、モデルの SQL、ビューの HTML の順に処理されます（<ChapterLink n={6} section="middleware" />）。
        CSRF は要求の受け付け、一括代入はモデルへの値の受け渡し、SQL インジェクションは SQL の生成、XSS はビューでの HTML 生成の段階で起きます。{cite}
      </p>
    </>,
    csrf: cite => <>
      <p>
        別のサイトから送らせた要求にも Cookie が付く場合があるので、Cookie だけでは利用者が自分で操作したかを判断できません。
        CSRF のトークンはこのサイトのページにだけ埋め込み、フォームの隠しフィールド（画面に表示されず一緒に送られる <code>input type="hidden"</code>）とページの先頭の meta タグに入れます。
        別のサイトはこのサイトのページの中身を読めないので、正しいトークンを送れません。
        オリジンは「通信方式・ホスト名・ポート番号」の組で、Origin ヘッダーには要求を送ったページのオリジンがブラウザーによって入ります。
      </p>
      <p>
        この節のコードの XOR は2つのバイト列をビットごとに比べ、違えば1、同じなら0にした新しいバイト列を作る計算で、同じ値で2回 XOR すると元に戻ります。
        Base64 はバイト列を英数字と記号だけで表す形式です。
      </p>
      <Code lang="ruby" title="XOR と Base64（Ruby 4.0.9 で実行）" code={`require "base64"
require "securerandom"

token = "SECRET-TOKEN".b                          # サーバーが覚えている値
pad   = SecureRandom.random_bytes(token.bytesize) # 毎回作るランダムな値
xor = ->(a, b) { a.bytes.zip(b.bytes).map { |x, y| x ^ y }.pack("C*") }

masked = xor.(pad, token)
puts "Base64 にした値: #{Base64.strict_encode64(pad + masked)}"
puts "パッドでもう一度 XOR: #{xor.(pad, masked)}"
# 1回目 => Base64 にした値: LuHNNcn7GoeWooYtfaSOZ4yvN9PZ6cNj / パッドでもう一度 XOR: SECRET-TOKEN
# 2回目 => Base64 にした値: zJOu4FuNPCMhf8Tqn9btsh7ZEXduNIGk / パッドでもう一度 XOR: SECRET-TOKEN`} />
      <p>
        実行するたびに出力は変わりますが、パッドで XOR し直すとどちらも同じ SECRET-TOKEN に戻りました。Rails のトークンも同じ方法で、表示のたびに違う値を出力します。
        HTTPS は通信を暗号化した HTTP、422 は要求の内容を処理できなかったことを表すステータスコードです。{cite}
      </p>
    </>,
    xss: cite => <>
      <p>
        <code>javascript:</code> で始まる URL は、リンクを押すとその後ろの JavaScript をページの中で実行させます。<code>{'<a href="javascript:alert(1)">'}</code> を押すと alert が動きます。
      </p>
      <p>
        JSON はデータを文字列で表す形式で、<code>{'<script>'}</code> タグの中にデータを埋め込むときにも使います。
        CSP（Content-Security-Policy）は、ページで実行してよいスクリプトの出どころをブラウザーに伝える応答ヘッダーです。nonce は応答ごとに作るランダムな値で、CSP に書いた nonce と同じ値の属性を持つ script タグだけが実行されます。{cite}
      </p>
    </>,
    sqli: cite => <>
      <p>
        プレースホルダーは SQL の中の <code>?</code> の位置に値を入れる書き方で、Rails は値を SQL の文字列として正しく書ける形に変換（クォート）してから入れます。
      </p>
      <Code lang="ruby" title="プレースホルダーで作られる SQL（bin/rails runner で実行）" code={`puts Article.where("title = ?", "Rails入門").to_sql
puts Article.where("title = ?", "it's").to_sql
# => SELECT \`articles\`.* FROM \`articles\` WHERE (title = 'Rails入門')
# => SELECT \`articles\`.* FROM \`articles\` WHERE (title = 'it\\'s')`} />
      <p>
        値は <code>'</code> で囲まれ、値の中の <code>'</code> は <code>\'</code> に変えられて、文字列の終わりとは解釈されません。
        LIKE は文字列の一部が一致する行を探す条件で、<code>%</code> は0文字以上、<code>_</code> は任意の1文字を表します。<code>title LIKE '%Rails%'</code> は Rails を含むタイトルに当てはまります。
        <code>order</code> に渡すのは値ではなく列の名前なので、プレースホルダーでは渡せません。{cite}
      </p>
    </>,
    secrets: cite => <>
      <p>
        署名は、値が書き換えられていないかを確かめるために値に付ける文字列で、秘密の鍵から計算します。暗号化は、鍵が無ければ中身を読めないように値を変換することです。
      </p>
      <Code lang="text" title="bin/rails runner で、署名と暗号化を試した結果" code={`署名付きの値: InVzZXJfaWQ9NDIi--d4404caa7c690c747725a8c9a5b904fbddff0ef1
-- の前を Base64 で戻す: "user_id=42"
そのまま検証: "user_id=42"
中身を書き換えて検証: nil
暗号化した値: GRtZYzKXqKQkZROw--SmMmuaE3nDxLZsbV--XYjOKP3TZLL+YeFlZn2u/Q==
復号: "user_id=42"`} />
      <p>
        署名付きの値は、<code>--</code> の前を Base64 で戻すと中身（user_id=42）が読めますが、書き換えると署名が合わず検証結果は nil になります。暗号化した値は鍵が無ければ読めません。
        署名付きの Cookie は中身を読まれてもよい値に、暗号化した Cookie は中身を隠したい値に使います。
        PBKDF2 は1つの秘密の値と用途ごとの文字列（ソルト）から用途ごとに別の鍵を作る計算方法です。
        credentials は外部のサービスのパスワードなどを暗号化して config/credentials.yml.enc に保存する仕組みです。{cite}
      </p>
    </>,
    'host-ssl-csp': cite => <>
      <p>
        Host ヘッダーは要求の宛先のホスト名を入れるヘッダーで、送る側が書き換えられます。<code>curl http://127.0.0.1:3300/up</code> は <code>Host: 127.0.0.1:3300</code> を送ります。
        HTTPS は通信を暗号化した HTTP で、途中の経路で中身を読まれたり書き換えられたりするのを防ぎます。301 は「この URL は別の URL に移った」ことを表すリダイレクトです。
      </p>
      <p>
        HSTS（Strict-Transport-Security ヘッダー）は、指定した期間は HTTPS だけで接続することをブラウザーに覚えさせるヘッダーです。Cookie の secure 属性は、その Cookie を HTTPS の要求にだけ付けます。
        ロードバランサー（複数のサーバーの前に置いて要求を振り分けるサーバー）が HTTPS を解いて後ろに HTTP で転送する構成では（<ChapterLink n={25} section="tls-proto" />）、X-Forwarded-Proto は元の要求が http か https かを後ろのサーバーに伝えるヘッダーです。{cite}
      </p>
    </>,
    tools: cite => <>
      <p>
        ソース解析ツールは、アプリケーションを動かさずに、コードの書き方から危険な箇所を探します。文字列を埋め込んだ SQL や <code>raw</code> の出力など、この章の書き方を見つけられます。{cite}
      </p>
    </>,
  },
}

export const explanation22: Explanations = {
  sources: [guide('caching_with_rails', 'Caching with Rails: An Overview'), guide('debugging_rails_applications', 'Debugging Rails Applications — Logging'), primarySource('ActiveSupport::Notifications', 'Ruby on Rails API', 'https://api.rubyonrails.org/v8.0/classes/ActiveSupport/Notifications.html', 'Rails 8.0'), primarySource('module GC', 'Ruby Documentation', 'https://docs.ruby-lang.org/en/4.0/GC.html', 'Ruby 4.0')],
  sections: {
    breakdown: cite => <>
      <p>
        測り始める位置と終わる位置が違えば、同じ要求でも時間は一致しません。
        Rails は SQL や描画のたびに、処理の名前と開始・終了時刻を記録したイベントを発行し、ログはこれを受けて書かれます。
        描画のイベントの時間には途中の SQL の時間も含まれるため、すべての数字を単純に足せるわけではありません。{cite}
      </p>
    </>,
    notifications: cite => <>
      <p>
        処理の時間を測るには、開始・終了の時刻と、処理を区別する名前が必要です。
        すべての処理にログを書く代わりに、処理をする側はイベントを出すだけにし、時間を測ってログに書く側が受け取れます。
        イベントを受け取る登録を購読、イベントに添えるデータ（SQL の文字列やテンプレートのパスなど）をペイロードと呼びます。
        SQL を実行する側とログや集計の側を分けたので、同じイベントをログ・Server-Timing・監視サービスが別々に受け取れます。{cite}
      </p>
    </>,
    'db-memory': cite => <>
      <p>
        Ruby は文字列やレコードを作るたびにメモリーを使います。不要になったオブジェクトのメモリーを回収して再利用する処理を GC（ガベージコレクション）と呼び、Ruby が自動で実行します。
        オブジェクトを多く作るほど、GC は多く動きます。
      </p>
      <Code lang="ruby" title="文字列を100万個作ったときの GC（Ruby 4.0.9 で実行）" code={`before = GC.count
1_000_000.times { |i| "記事#{i}" } # 文字列を100万個作り、すぐに使わなくなる
puts "GC が動いた回数: #{GC.count - before} 回"
puts "GC にかかった時間の合計: #{GC.stat(:time)} ms"
# => GC が動いた回数: 307 回
# => GC にかかった時間の合計: 76 ms`} />
      <p>
        EXPLAIN は MySQL が SQL をどう実行するか（どの索引を使うか）を表示する命令（<ChapterLink n={37} section="explain-rails" />）、索引は列の値から行をすばやく探すためにデータベースが持つ表です（<ChapterLink n={37} section="what-is-index" />）。
        ロックは、ある行を同時に1つの処理だけが書き換えられるようにし、ほかの処理はロックが外れるまで待つ仕組みです（<ChapterLink n={38} section="lock" />）。
        YJIT は Ruby の JIT コンパイラーで、実行中によく実行されるコードを CPU が直接実行できる命令に変換します。{cite}
      </p>
    </>,
    'http-cache': cite => <>
      <p>
        HTTP キャッシュは、ブラウザーなどが受け取った応答を保存して次の要求で使い回す仕組みです。
        保存した応答をいつまで使えるか、使う前に変更の有無を確かめるかを、要求と応答のヘッダーで伝えます。
      </p>
      <p>
        ETag は応答の内容を区別する値、Last-Modified は内容を最後に変更した日時です。
        ブラウザーが前回の ETag を If-None-Match で送り、内容が変わっていなければ、サーバーは本文の無い 304（Not Modified）を返します。ブラウザーは保存した本文を使うので送る量は減りますが、サーバーが変更の有無を判断する処理は行われます。{cite}
      </p>
    </>,
    fragment: cite => <>
      <p>
        フラグメントキャッシュは、ページの一部を描画した HTML を保存して使い回す仕組みです。
        記事のタイトルの HTML を保存しておけば、次の表示では描画を省けます。
      </p>
      <p>
        保存した結果は元のデータが変わっても自動では変わりません。
        キーにレコードの id や更新日時を入れておき、記事が更新されたら別の値として作り直します。
        権限や言語で表示が違う部分は、同じキーで保存すると別の利用者に同じ HTML が出るので、キーに含めるかキャッシュする範囲から外します。{cite}
      </p>
    </>,
    'rails-cache': cite => <>
      <p>
        保存先（キャッシュストア）を比べます。
        Redis と Memcached はデータをメモリーに置く、データベースとは別のサーバーのプログラムです。
        プロセスのメモリーに保存する MemoryStore の値は、そのプロセスの中にしかありません。Redis などに保存すると、複数のプロセスやサーバーから同じ値を読めます。
        TTL は Redis が値を消すまでの残り時間で、<code>expires_in</code> の値が使われます。{cite}
      </p>
    </>,
  },
}
