import type { Chapter } from '../content/types'
import { ChapterLink, Code, Figure, Term } from '../components/content'

const GH = 'https://github.com/rails/rails/blob/v8.1.4.1'

const chapter: Chapter = {
  number: 119,
  part: 8,
  title: '拡張と依存：OCP・DIP・Composition over Inheritance・Explicit over Implicit',
  summary:
    '支払い方法の追加、倉庫 SDK の更新、通知の組み合わせ、注文モデルの隠れた処理という4つの場面を通して、拡張点をどこに置き、依存をどちらへ向け、暗黙をどこまで表に出すかを扱います。OCP・DIP・Composition over Inheritance・Explicit over Implicit の定義と判断基準を確かめ、Rails の代表例と当てはめすぎの注意をまとめます。',
  goals: [
    'OCP・DIP・Composition over Inheritance・Explicit over Implicit の定義を、それぞれの由来とともに説明できる',
    'OCP で、種類が増える見込みと違いの出る場所から、拡張点を置くかどうかを判断できる',
    'DIP で、依存先の変更を誰が決めるかと差し替える必要の大きさから、取り決めを挟む場所を判断できる',
    'Composition over Inheritance で、違いの軸の数と組み合わせを決める時点から、継承・include・コンポジションを選べる',
    'Explicit over Implicit で、規約による暗黙と隠れた副作用を区別し、呼び出し側に書く処理を選べる',
    '4つの原則が同じ変更に対してどこで助けになり、どのような費用を求めるかを比べられる',
  ],
  prerequisites: [56, 59, 117, 118],
  sections: [
    {
      id: 'intro',
      title: '拡張と依存を、4つの原則で切り分ける',
      body: (
        <>
          <p>
            この章では、変更に強いコードを作るための4つの原則をまとめて扱います。開放閉鎖の原則（OCP）は、既存のコードを書き換えずに振る舞いを足せるようにします。依存性逆転の原則（DIP）は、上位の方針が下位の詳細ではなく抽象に依存するようにします。Composition over Inheritance は、継承の階層ではなく部品の組み合わせで振る舞いを作ります。Explicit over Implicit は、呼び出し側から見えない処理を減らします。
          </p>
          <p>
            4つは別々の話に見えますが、どれも「どこが変わりやすいか」を見極め、変わりやすい部分と変わりにくい部分の間に境界を置くための原則です。OCP は境界をどこに置くかを決め、DIP は境界を越える依存の向きを決めます。Composition over Inheritance は境界の内側を部品として組み立てる方法を決め、Explicit over Implicit は境界を越える処理を呼び出し側から読めるようにします。
          </p>
          <p>
            この章では、4つの場面を順に見ます。EC サイトの支払い方法を足す場面、倉庫会社の SDK を更新する場面、通知の送り方と緊急かどうかを組み合わせる場面、注文モデルの絞り込みと通知を直す場面です。どれも、最初は動いているコードに小さな変更を加えたときに問題が表に出ます。問題の形は違いますが、変更の影響がどこまで広がるかという同じ問いに行き着きます。
          </p>
          <p>
            原則は、当てはめれば当てはめるほどよいものではありません。拡張点を作ればクラスとテストが増え、取り決めを挟めば変換のコードが増え、部品に分ければ組み立てを読む必要が生まれ、暗黙をなくせば呼び出し側の記述が増えます。各節の最後に、当てはめすぎた例と、そこから導ける判断の目安を示します。最後の節では、4つの費用を並べて、どの原則をどの場面で優先するかを整理します。
          </p>
          <Figure title="4つの原則が決める境界" caption="どれも変更の影響を小さくするが、費用のかかる場所が違う。">
            <div className="table-wrap">
              <table>
                <thead><tr><th scope="col">原則</th><th scope="col">決めること</th><th scope="col">変更の例</th><th scope="col">主な費用</th></tr></thead>
                <tbody>
                  <tr><th scope="row">OCP</th><td>拡張点をどこに置くか</td><td>支払い方法の追加</td><td>種類ごとのクラスとテスト</td></tr>
                  <tr><th scope="row">DIP</th><td>依存の向き</td><td>倉庫 SDK の更新</td><td>取り決め・Adapter・Fake</td></tr>
                  <tr><th scope="row">Composition</th><td>継承か組み合わせか</td><td>通知の種類の追加</td><td>部品と組み立てのコード</td></tr>
                  <tr><th scope="row">Explicit</th><td>暗黙を表に出すか</td><td>default_scope やコールバック</td><td>呼び出し側の記述</td></tr>
                </tbody>
              </table>
            </div>
          </Figure>
        </>
      ),
    },
    {
      id: 'ocp',
      title: 'OCP：拡張に対して開き、変更に対して閉じる',
      body: (
        <>
          <h3>定義</h3>
          <p>
            <Term en="Open-Closed Principle、OCP">開放閉鎖の原則</Term>は、既存のコードへの変更を抑えながら、振る舞いを拡張できるようにする原則です。「拡張に対して開いている」は、新しい要求に合わせて振る舞いを足せることを、「変更に対して閉じている」は、そのために既存のコードを書き換えなくてよいことを指します。
          </p>
          <p>
            この原則を最初に示したのは Bertrand Meyer で、1988年の著書『Object-Oriented Software Construction』に書かれています。Robert C. Martin は1996年の記事で、Meyer の言葉を言い換えて「ソフトウェアの要素は、拡張に対して開いていて、変更に対して閉じているべきだ」と書きました。Martin は2014年の記事でも、要点を「システムを書き換えずに、システムの振る舞いを拡張できるべきだ」とまとめています。
          </p>
          <p>
            Martin は同じ1996年の記事で、意味のあるプログラムを100%閉じることはできないとも書いています。図形を描く順序を変える要求は、図形を足すことに対して閉じたコードにも影響します。そのため、閉じる対象は起こりやすい変更の方向に絞る必要があります。これを戦略的な閉鎖と呼びます。この章の支払い方法の例では、「支払い方法が増える」という方向だけを閉じます。
          </p>
          <h3>判断基準</h3>
          <p>拡張点を置くかどうかは、次の3つで判断します。</p>
          <ul>
            <li>その種類は、これまでに何度も足されてきたか。次に足す依頼が予定されているか。</li>
            <li>種類による違いは、複数のファイルやテンプレートに書かれているか、1つのメソッドの中だけか。</li>
            <li>種類を足し忘れたとき、誤った結果のまま進むか、例外やテストですぐに気づけるか。</li>
          </ul>
          <p>
            増える見込みが高く、違いが複数の場所に出るなら、種類ごとのクラスと一覧を作ります。増える見込みが高くても、違いが手数料だけのように1か所なら、Hash の一覧1つで足ります。増える見込みが低いなら case 文のままにし、else では例外を投げて足し忘れに気づけるようにします。どちらも低いなら、case 文や if のままで構いません。
          </p>
          <h3>Rails の代表例</h3>
          <p>
            支払い方法の違いを4つの case 文に書いたコードでは、銀行振込を足すときに Order・ヘルパー・メールのテンプレートを書き換え、メールの案内だけを直し忘れても else に入ってカードの文面が送られました。支払い方法ごとのクラスと、id で選ぶ一覧に直すと、足すときに変える既存のコードは一覧の1行だけになります。
          </p>
          <Code
            lang="ruby"
            title="app/models/payment_method/bank_transfer.rb（新しいファイル）と app/models/payment_method.rb の変えた1行"
            code={`
class PaymentMethod::BankTransfer
  def id = "bank_transfer"
  def label = "銀行振込"
  def fee(_order) = 0
  def due_at(order) = (order.ordered_at + 7.days).end_of_day
end

# app/models/payment_method.rb
  ALL = [Card.new, Konbini.new, PayLater.new, BankTransfer.new].index_by(&:id).freeze
`}
          />
          <p>
            一覧をたどってすべての支払い方法に同じテストを実行する契約のテストを書いておくと、部分テンプレートの作り忘れは ActionView::Template::Error として見つかります。支払い方法の違いは、Card・Konbini・PayLater・BankTransfer の各クラスの中だけに閉じます。Order やヘルパーは一覧から選んで取り決めのメソッドを呼ぶだけになり、新しい支払い方法の名前を書く必要がありません。
          </p>
          <p>
            似た実装として、種類ごとの処理をクラスに分けて選ぶ Strategy / Policy があります（<ChapterLink n={41} />）。OCP はその形を作る理由を説明する原則で、実装のパターンそのものではありません。
          </p>
          <h3>当てはめすぎの注意</h3>
          <p>
            拡張点を作ること自体が目的になると、費用だけが増えます。サブクラスを作るだけで一覧に加わる自動登録の仕組みは、Rails の自動読み込みと組み合わさると、開発環境の起動直後には一覧が空になり、クラスを参照した分だけが一覧に入りました。production 以外では eager_load が既定で無効で、テストでも環境変数 CI の有無によって結果が変わります。一覧の1行を書く手間を省いた代わりに、どの支払い方法が使えるかがコードのどこにも書かれていない状態になりました。
          </p>
          <p>
            使わない拡張点も同じです。支払いの前後に呼ぶメソッドや返金できるかを返すメソッドを先に用意しても、今の支払い方法はどれも使いません。読む人は、どこから呼ばれるのか、上書きする必要があるのかを確かめることになります。合計の式や送料無料の判定のように、将来の別の計算方法を想定して差し替え可能にしても、起きていない変更に対して閉じるだけで、読む量が増えます。KISS（<ChapterLink n={57} />）と YAGNI（<ChapterLink n={58} />）の判断も合わせて行います。
          </p>
          <p>
            閉じている範囲も限定的です。支払い方法が増えることには閉じていますが、すべての支払い方法に分割払いの回数を持たせるような依頼では、取り決めにメソッドが加わり、すべてのクラスと使う側を書き換えます。OCP はすべての変更に対する万能の閉鎖ではありません。
          </p>
        </>
      ),
    },
    {
      id: 'dip',
      title: 'DIP：依存の向きを抽象へ逆転させる',
      body: (
        <>
          <h3>定義</h3>
          <p>
            <Term en="Dependency Inversion Principle">依存性逆転の原則</Term>（DIP）は、上位の方針を具体的な実装に直接依存させず、適切な抽象に依存させる原則です。Martin は1996年の記事で、次の2つの文にまとめました。
          </p>
          <ol>
            <li>上位のモジュールは下位のモジュールに依存してはならない。どちらも抽象に依存すべきである。</li>
            <li>抽象は詳細に依存してはならない。詳細が抽象に依存すべきである。</li>
          </ol>
          <p>
            ここでいう上位のモジュールは、アプリが何をするかを決めるコードです。下位のモジュールは、それをどう実現するかの具体的な実装です。抽象は、上位が下位に求めることだけを決めた取り決めで、Ruby では「このメソッドに応答し、この値を返す」という約束と、その約束で使う値と例外のクラスで表します。依存するとは、あるコードが別のコードの名前を書いていて、相手が変わると自分も直す必要がある関係です。
          </p>
          <p>
            「逆転」するのは依存の向きで、呼び出しの向きは変わりません。従来の構造では、上位が下位を呼び、上位が下位に依存します。DIP に沿った構造でも、処理の呼び出しは上位から下位へ向かいますが、コードが名前を書く依存の矢印は、下位から上位の抽象へ向きます。取り決めを上位の側に置き、上位の言葉で書くことが、この向きを作る条件です。取り決めを SDK の側に置くと、SDK を替えるときに取り決めも替わり、上位は結局 SDK の変更の影響を受けます。
          </p>
          <p>
            DIP とよく混同されるものに、依存先を外から渡す Dependency Injection（DI）があります（<ChapterLink n={40} />）。DI は依存先の受け取り方の手法で、DIP は依存先の形を決める原則です。SDK のクライアントを引数で受け取るだけでは、SDK のメソッド名や例外のクラスを上位が書いていれば、SDK の更新で上位は壊れます。
          </p>
          <h3>判断基準</h3>
          <p>取り決めを挟むかどうかは、依存先を次の4つの観点で見て判断します。</p>
          <ul>
            <li>その依存先の変更を決めるのは、外部の会社か、自分たちや Rails か。外部の SDK や API は、こちらの都合と関係なく変わります。</li>
            <li>実装が複数あるか、替える予定があるか。</li>
            <li>テストで通信・課金・送信を避けたいか。</li>
            <li>業務の規則を書いたコードが、その依存先を直接使っているか。</li>
          </ul>
          <p>
            変更を外部の会社が決め、差し替える必要も大きいなら、上位の側に取り決めを置き、SDK を呼ぶコードを Adapter に集めます（<ChapterLink n={42} />）。1社だけで替える予定もない外部サービスなら、まず SDK を呼ぶコードを1つのクラスに集めるところまでにします。それだけでも、SDK の更新で直す範囲は1つのクラスに収まります。Rails がすでに取り決めを持っている Active Job などは、自分で取り決めを書き足しません。Active Record・現在時刻・ログのように、自分たちや Rails が変更を決め、実装が1つしかないものには、そのまま依存します。
          </p>
          <h3>Rails の代表例</h3>
          <p>
            Active Job は、ジョブをどのキューのシステムに入れるかを、設定の名前で選びます。ジョブのクラスは perform_later を呼ぶだけで、キューの実装を書きません。Active Job が上位の取り決めを持ち、Sidekiq などの下位の実装がその取り決めを満たします。Rails 自身が、DIP に沿った構造を用意している例です。
          </p>
          <Code
            lang="ruby"
            title="activejob-8.1.4.1/lib/active_job/queue_adapters/abstract_adapter.rb"
            href={`${GH}/activejob/lib/active_job/queue_adapters/abstract_adapter.rb#L5-L23`}
            code={`
    # = Active Job Abstract Adapter
    #
    # Active Job supports multiple job queue systems. ActiveJob::QueueAdapters::AbstractAdapter
    # forms the abstraction layer which makes this possible.
    class AbstractAdapter
      attr_accessor :stopping

      def enqueue(job)
        raise NotImplementedError
      end

      def enqueue_at(job, timestamp)
        raise NotImplementedError
      end
      # …（省略）
`}
          />
          <p>
            AbstractAdapter は、enqueue と enqueue_at を求める抽象の層です。設定に :sidekiq のような名前を書くと、Rails は対応するアダプターを探して作ります。Sidekiq の gem 8.1.7 は、自分で ActiveJob::QueueAdapters::SidekiqAdapter を定義し、AbstractAdapter を親にして enqueue と enqueue_at を実装しています。下位の詳細が上位の取り決めに合わせる形です。
          </p>
          <p>
            この章の倉庫の例でも、注文の確定という上位の規則が SDK のメソッド名・引数の名前・例外のクラスを直接書いていたため、SDK 2.0 への更新で6つのファイルを直すことになりました。注文の側に Inventory という取り決めを置き、SDK を呼ぶ SokoLinkWarehouse を Adapter にすると、直すのは Adapter とそのテストの2つになります。店の規則は SDK の更新から切り離されます。
          </p>
          <h3>当てはめすぎの注意</h3>
          <p>
            DIP に慣れると、すべての依存先に取り決めを挟みたくなります。倉庫に加えて Active Record・現在時刻・ログにも取り決めを挟み、注文を OrderEntity に詰め替える形にすると、テストは通っても、ギフト包装の列を1つ使うだけで OrderEntity・Repository・ConfirmOrder・テストの4つのファイルを直すことになりました。OrderEntity に gift_wrap がないため、ConfirmOrder は NoMethodError で失敗します。Active Record も Time.current も Rails.logger も、このアプリで別の実装に替える予定がありません。
          </p>
          <p>
            取り決めを挟む効果が大きいのは、変更を外部の会社が決め、実装を差し替える必要があり、業務の規則がその依存先を直接使う場合です。1社だけの外部サービスなら、まず SDK を呼ぶコードを1つのクラスに集めます。取り決め・Adapter・組み立てる場所・Fake・共通のテストをそろえるのは、2社目が来たときや、テストで困ったときでも間に合います。YAGNI（<ChapterLink n={58} />）との釣り合いを考えます。
          </p>
        </>
      ),
    },
    {
      id: 'composition',
      title: 'Composition over Inheritance：部品を組み合わせる',
      body: (
        <>
          <h3>定義</h3>
          <p>
            Composition over Inheritance は、継承よりコンポジションを優先し、機能を組み合わせることで柔軟に振る舞いを作る原則です。<Term en="inheritance">継承</Term>は、サブクラスが親クラスのメソッドとデータを引き継ぎ、必要なメソッドだけを上書きする仕組みです。<Term en="composition">コンポジション</Term>は、オブジェクトがほかのオブジェクトを持ち、仕事の一部をそのオブジェクトに任せる作り方です。任せることを<Term en="delegation">委譲</Term>と呼びます。
          </p>
          <p>
            この原則は、Erich Gamma・Richard Helm・Ralph Johnson・John Vlissides の4人（GoF）が1994年に出版した『Design Patterns』の第1章にある原則の1つです。原文は「Favor object composition over class inheritance.」で、同じ章の「Program to an interface, not an implementation.」と並べて挙げられています。Gamma は2005年のインタビューで、継承は振る舞いを変える便利な方法だが壊れやすく、サブクラスは親クラスと強く結びつくと述べています。コンポジションでは小さなオブジェクトを渡して持ち、大きなオブジェクトはそれを呼ぶだけになるので、設定によって振る舞いを変えられます。
          </p>
          <p>
            継承では、組み合わせはクラスを書いた時点で決まります。コンポジションでは、どの部品を持たせるかを実行時に決められます。Ruby のクラスは親を1つしか持てないため、2つ目の違いを継承で表そうとすると、処理を写すか、組み合わせごとにサブクラスを作ることになります。兄弟のクラスにある上書きは継承では引き継げません。
          </p>
          <h3>判断基準</h3>
          <p>継承・モジュールの include・コンポジションのどれを選ぶかは、次の3つで判断します。</p>
          <ul>
            <li>違いの軸はいくつあり、それらを組み合わせるか。組み合わせるならコンポジションが候補になります。</li>
            <li>組み合わせはクラスを書く時点で決まるか、設定やデータから実行時に選ぶか。</li>
            <li>フレームワークが継承を前提にしているか。Rails の基底クラスは継承で使うのが前提です。</li>
          </ul>
          <p>
            違いが1つの軸だけで、組み合わせがなく、サブクラスが親の約束を守れるなら、継承で足ります。Rails の ApplicationRecord・ApplicationController・ApplicationJob・ApplicationMailer は、Rails が呼ぶメソッドの名前と順番を決めているので、継承が合っています。モジュールの include は、状態を持たない小さな処理を複数のクラスに同じように足し、そのクラスが常に使う場合に向きます。2つ以上の違いを組み合わせ、設定やデータから実行時に選び、テストで部品を差し替えたいなら、コンポジションを選びます。
          </p>
          <h3>Rails の代表例</h3>
          <p>
            通知の送り方をメール・Slack・緊急の組み合わせごとにサブクラスで作ると、送り方が2つでも6つのクラスが必要でした。送り方を deliver(alert) に応える部品のクラスにし、緊急かどうかを通知の内容の値に持たせると、Notifier は送り方の一覧を持ち、同じ内容をそれぞれに渡すだけになります。
          </p>
          <Code
            lang="ruby"
            title="app/notifiers/notifier.rb（直した後）"
            code={`
# 送り方（チャンネル）の一覧を持ち、同じ内容をそれぞれに渡す
class Notifier
  CHANNELS = {
    "email" => EmailChannel,
    "slack" => SlackChannel,
    "sms" => SmsChannel,
  }.freeze

  def self.build(names)
    new(names.map { |name| CHANNELS.fetch(name).new })
  end

  def initialize(channels)
    @channels = channels
  end

  def deliver(alert)
    @channels.each { |channel| channel.deliver(alert) }
  end
end
`}
          />
          <p>
            送り方を1つ足すときは、送り方のクラスを作り、CHANNELS に1行足すだけです。SMS を足す変更は2つのクラスと1行で済み、継承の階層を続けていれば必要だった8つのクラスは要らなくなりました。緊急の Slack を #ops-urgent にする処理も SlackChannel の中の1か所だけになり、どの組み合わせでも同じ部品を使うので、組み合わせによって扱いが変わることはありません。
          </p>
          <p>
            部品を差し替えられることは、テストでも役に立ちます。Notifier のテストでは、EmailChannel と SlackChannel の偽物を2つ渡し、同じ通知がそれぞれに渡ることを確かめられます。メールも Slack も実際には送りません。送り方のクラスのテストは、それぞれ1つのクラスだけを対象に書けます。Strategy パターン（<ChapterLink n={41} />）や Dependency Injection（<ChapterLink n={40} />）は、この原則を具体的な形にしたものです。
          </p>
          <h3>当てはめすぎの注意</h3>
          <p>
            部品に分けると1つのクラスは小さく読みやすくなりますが、全体の動きは組み立てるコードを読まなければわかりません。緊急にする処理と送信の記録まで部品にし、部品の中に部品を入れられるようにすると、入れ子の順番によって結果が変わります。記録を先にすると、記録の時点ではまだ緊急になっておらず、記録に【緊急】が残りません。「記録は緊急にした後で行う」という決まりは、どの部品にも書かれていません。
          </p>
          <p>
            どの組み合わせでも同じ処理は、部品にせず、値や1つのクラスの中に書きます。この章の例では、緊急かどうかを OpsAlert の値として最初から決めているので、組み立ての順番に決まりがありません。部品にするのは、入れ替えたり組み合わせたりする必要がある処理だけです。
          </p>
          <p>
            反対に、継承をすべて避けるのも行きすぎです。Rails のメーラー・コントローラー・ジョブ・モデルは、Rails が用意した基底クラスを継承し、決められたメソッドを書くと Rails がそれを呼びます。ここで独自の仕組みを作ると、既定の送信元・レイアウト・deliver_later のような機能を自分で作り直すことになります。違いが1つの軸だけで、両方を同時に使わないなら、STI のサブクラスで表せます。Gamma も、コンポジションは継承を使わないことではなく、大きなクラスの継承を避けて小さなインターフェースを実装することだと述べています。
          </p>
        </>
      ),
    },
    {
      id: 'explicit',
      title: 'Explicit over Implicit：隠れた処理を呼び出し側に出す',
      body: (
        <>
          <h3>定義</h3>
          <p>
            <Term en="Explicit over Implicit">暗黙より明示</Term>は、暗黙的な動作より明示的な記述を優先し、隠れた依存関係や副作用を減らす原則です。明示的な記述とは、呼び出し側のコードを読めば、どの行が対象になり、何が保存され、外に何が送られるかがわかる書き方です。隠れた依存関係とは、コードが使っているのに引数や呼び出しに現れないもので、メソッドの中で読む環境変数、現在時刻、Current.user などがあります。隠れた副作用とは、呼び出し側に書いていないのに起きる処理で、default_scope が加える条件や、保存のたびに走るコールバックのメールがこれに当たります。
          </p>
          <p>
            「Explicit is better than implicit.」は、Python の設計の考え方を短い文にまとめた The Zen of Python の2行目です。The Zen of Python は Tim Peters が書いた19の文で、2004年8月に PEP 20 として登録されました。同じ文には「Errors should never pass silently.」や「In the face of ambiguity, refuse the temptation to guess.」も並んでいます。条件が加わったことを誰にも知らせずに結果だけを返す処理は、この考え方に反します。
          </p>
          <p>
            ただし Ruby と Rails は、Python と比べて暗黙を多く使う考え方をとっています。Rails の Convention over Configuration は、テーブル名や外部キーの名前をコードに書かずに規約で決めます。Explicit over Implicit を「暗黙をすべてなくす」と読むと、Rails の規約まで捨てることになります。この章では、呼び出し側の結果を変える処理を、その呼び出しを書く人が読める場所に置く、と読み替えます。
          </p>
          <h3>判断基準</h3>
          <p>
            宣言に置くか、呼び出し側に書くかは、「その処理を飛ばしたい呼び出し元があるか」と「その処理が呼び出しの結果を変えるか」で決めます。データの移行、管理画面での修正、一括の取り込みなど、通常の画面と目的の違う呼び出し元があるなら、呼び出し側に書きます。件数や送るメールのような結果を変えるなら、呼び出し側に書きます。どちらにも当てはまらない処理は、宣言のまま残します。
          </p>
          <ul>
            <li>テーブル名・外部キー・テンプレートの対応は、規約に任せ、外れるときだけ書きます。</li>
            <li>値の整形（normalizes）やすべての画面に共通の検証は、モデルに宣言します。</li>
            <li>画面ごとに違う検証は、その画面の Form Object などに書きます。</li>
            <li>対象の行の絞り込みは、名前付きのスコープにして、呼び出し側で付けます。default_scope にはしません。</li>
            <li>メール・外部 API の呼び出し・別のモデルの更新は、名前の付いた操作のメソッドから呼びます。</li>
            <li>要求ごとの値（Current.user）は、業務の入力なら引数で渡します。</li>
          </ul>
          <p>
            規約による暗黙と、default_scope やコールバックによる隠れた副作用は、4つの観点で区別できます。知っている人の範囲は、規約なら Rails を使う人全員、隠れた副作用ならそのアプリのモデルを読んだ人だけです。決めることは、規約なら名前と場所の対応、隠れた副作用ならどの行を対象にするか、保存のときに外へ何をするかです。外れたときの失敗は、規約なら例外、隠れた副作用なら件数が少ない・メールが届くという結果になります。外し方も、規約なら self.table_name = のようにコードに残り、隠れた副作用では unscoped が関連の条件まで外すなど、呼び出しごとに違います。
          </p>
          <h3>Rails の代表例</h3>
          <p>
            注文のモデルに default_scope と after_save を書くと、月次の集計はキャンセルした注文を除いて4件になり、決済代行の明細の5件と合いませんでした。キャンセルした注文を ID で開くと RecordNotFound になり、データの移行では update! のたびにコールバックが走り、お客さま2人にメールが届きました。移行の対象を選ぶ検索にも default_scope が付き、キャンセルした注文は sent のまま残りました。
          </p>
          <Code
            lang="ruby"
            title="app/models/order.rb（適用後）"
            code={`
class Order < ApplicationRecord
  belongs_to :user

  scope :active,   -> { where(canceled_at: nil) }
  scope :canceled, -> { where.not(canceled_at: nil) }

  # 発送済みにして、注文した人に発送のお知らせを送る
  def ship!
    update!(status: "shipped")
    OrderMailer.with(order: self).shipped.deliver_later
  end
end
`}
          />
          <p>
            キャンセルした注文を除く条件は、active という名前のスコープにしました。呼び出し側が Order.active と書いたときだけ条件が加わります。メールは「状態が変わったら」という保存のたびの条件から外し、「発送する」という業務の操作に結び付けました。ship! を呼んだときだけメールが送られ、データの移行の update! や update_all では送られません。
          </p>
          <p>
            直した後の集計は、キャンセルを含む5件、有効な注文4件、キャンセル1件を別々に出せます。キャンセルした注文も ID で開けます。データの移行は update_all で3件を書き換え、メールは0通でした。ship! を呼んだときだけ、発送のお知らせが1通届きます。呼び出し側の担当者は Order のファイルを開かなくても、自分の書いたコードから結果を読めます。
          </p>
          <h3>当てはめすぎの注意</h3>
          <p>
            「暗黙をなくす」方針を Rails の規約にまで当てはめると、規約で決まる値をすべてコードに書くことになります。テーブル名・主キー・関連のクラス名・外部キーを書き出した ExplicitOrder は、Order と同じ SQL を出しました。動作は何も変わらないのに、読む人は書かれた値が規約と同じなのか、規約から外れているのかを1つずつ確かめることになります。規約の値は書かず、規約から外れるときだけ self.table_name = のように書くと、その記述自体が「ここは規約と違う」という印になります。
          </p>
          <p>
            もう1つの当てはめすぎは、宣言で済む処理まで呼び出し側に移すことです。メールアドレスを小文字にして前後の空白を除く normalizes をやめ、保存する側で EmailNormalizer.call を呼ぶ形にすると、会員登録の画面では呼べても、CSV からの取り込みでは呼び忘れました。先頭に空白が付いたままのアドレスが保存され、田中さんはログインできませんでした。MySQL の既定の照合順序は大文字と小文字を区別しないので、原因は先頭の空白です。どの経路でも同じ結果にしたい処理は、宣言のまま残します。
          </p>
          <p>
            コールバックそのものを避ける必要はありません。自分の属性の正規化や軽い導出値のように、すべての保存で同じ結果になる処理はコールバックに置けます。メールの送信や外部 API の呼び出しは、移行や管理画面で飛ばしたい経路があるなら、名前の付いた操作から呼びます。コールバックを消す変更と、明示的な呼び出しを足す変更は、メールが二重に送られる期間を作らないよう、同じリリースに入れます。
          </p>
        </>
      ),
    },
    {
      id: 'tradeoffs',
      title: 'トレードオフ：拡張点・依存の向き・明示の費用',
      body: (
        <>
          <p>
            4つの原則は、どれも変更の影響を小さくする方向を向いています。しかし、費用のかかる場所はそれぞれ違います。OCP は種類ごとのクラスと一覧、契約のテストを求めます。DIP は取り決め・Adapter・組み立てる場所・Fake・共通のテストを求めます。Composition over Inheritance は部品のクラスと、組み立てるコードを求めます。Explicit over Implicit は、呼び出し側に .active や ship! を書く繰り返しを求めます。どの原則も、変更が起きる見込みと、起きたときの被害の大きさに対して費用が見合う場合だけ使います。
          </p>
          <p>
            拡張点をどこに置くかは、OCP の判断基準と YAGNI（<ChapterLink n={58} />）・KISS（<ChapterLink n={57} />）で決めます。これまでに何度も種類が足され、次も足す予定があり、違いが複数の場所に出るなら、拡張点を作る価値があります。増える見込みが低い種類や、違いが1か所だけの種類には、case 文や Hash の一覧で足ります。将来のための拡張点や自動登録の仕組みは、使われないまま読み手の負担になることがあります。閉じる対象は、起こりやすい変更の方向に絞ります。
          </p>
          <p>
            依存の向きは、DIP の判断基準で決めます。変更を外部の会社が決め、実装を差し替える必要があり、業務の規則がその依存先を直接使うなら、上位の側に取り決めを置き、Adapter で詳細を包みます。1社だけの外部サービスなら、まず SDK を呼ぶコードを1つのクラスに集めるところまででも十分です。Rails が取り決めを持っている Active Job などは、その取り決めを使います。Active Record・現在時刻・ログのように、自分たちや Rails が変更を決めるものには、そのまま依存します。DI は依存先を渡す手法で、DIP は依存先の形を決める原則なので、DI を使っただけでは依存の向きは変わりません（<ChapterLink n={40} />）。
          </p>
          <p>
            暗黙を表に出す費用は、Explicit over Implicit の判断基準で決めます。データの移行や管理画面のように、その処理を飛ばしたい呼び出し元があるなら、呼び出し側に書きます。呼び出しの結果を変えるなら、名前付きのスコープや名前の付いた操作にします。どの経路でも同じ結果にしたい整形や検証は、normalizes や validates の宣言に残します。Rails の規約で決まる値は書かず、外れるときだけ書きます。明示にすると、呼び出し側の記述は増えますが、結果が読めるようになります。宣言に残すと、記述は減りますが、飛ばしたい経路では意図せず処理が走ります。
          </p>
          <p>
            4つを同時に最大限当てはめる必要はありません。まず、実際に起きた変更と、予定されている変更を確認します。次に、その変更がいくつの場所に影響するか、変更を誰が決めるか、飛ばしたい呼び出し元があるかを見ます。その結果、拡張点を作るか、取り決めを挟むか、部品に分けるか、呼び出し側に出すかを選びます。原則は判断の材料であって、当てはめる量を競うものではありません。迷ったときは、いま動いているコードを壊さずに変更できる範囲と、変更のたびに読むことになるコードの量を比べます。
          </p>
          <Figure title="依存の向きと変更の影響" caption="外部の変更を自分の側の取り決めに閉じ込めると、変更する場所を限定できる。">
            <div className="table-wrap">
              <table>
                <thead><tr><th scope="col">構成</th><th scope="col">依存の向き</th><th scope="col">変更時の影響</th></tr></thead>
                <tbody>
                  <tr><td>注文 → 倉庫 SDK</td><td>業務 → 外部</td><td>SDK の更新で注文のコードを直す</td></tr>
                  <tr><td>注文 → 取り決め ← Adapter → SDK</td><td>外部 → 取り決め</td><td>Adapter だけを直す</td></tr>
                  <tr><td>通知を継承で増やす</td><td>子 → 親</td><td>組み合わせごとにクラスが増える</td></tr>
                  <tr><td>通知を部品で組み合わせる</td><td>通知 → 部品</td><td>部品を足すだけで済む</td></tr>
                </tbody>
              </table>
            </div>
          </Figure>
        </>
      ),
    },
  ],
  sources: [
    {
      title: 'Design Patterns: Elements of Reusable Object-Oriented Software',
      publisher: 'Erich Gamma, Richard Helm, Ralph Johnson, John Vlissides／Addison-Wesley（InformIT の書籍ページ）',
      url: 'https://www.informit.com/store/design-patterns-elements-of-reusable-object-oriented-9780201633610',
      accessed: '2026-11-22',
      version: '1994年10月31日刊（著作権表記1995年）',
      note: '書籍の書誌情報（著者・出版年）。第1章の原則の文言は、書籍の本文ではなく出典2のインタビューで確かめた。',
    },
    {
      title: 'Design Principles from Design Patterns: A Conversation with Erich Gamma, Part III',
      publisher: 'Bill Venners／Artima',
      url: 'https://www.artima.com/articles/design-principles-from-design-patterns',
      accessed: '2026-11-22',
      version: '2005年6月6日（インタビューは2004年10月27日）',
      note: 'GoF の第1章（Introduction）にある2つの原則「Program to an interface, not an implementation」「Favor object composition over class inheritance」。継承は壊れやすく親子が強く結びつくこと、上書きを許すことは呼び出しを許すことより強い約束であること、ブラックボックスの再利用、Strategy が典型の例であること、継承では実行時に組み合わせられないこと、コンポジションも小さなインターフェースの継承を使うこと。',
    },
    { title: 'The Open-Closed Principle', publisher: 'Robert C. Martin / The C++ Report（テキサス大学の教員のサイトに置かれた複製）', url: 'https://cs.utexas.edu/~downing/papers/OCP-1996.pdf', accessed: '2026-11-21', version: '1996年（連載 Engineering Notebook の第1回）', note: 'Meyer の言葉の言い換え（拡張に対して開き、変更に対して閉じる）、1つの変更が依存するモジュールに広がる問題、抽象が要であること、DrawAllShapes の switch 文がアプリのあちこちに繰り返される例と抽象クラス Shape による解決、100%閉じることはできず閉じる対象を選ぶ戦略的な閉鎖、表を使って順序に対して閉じる方法。' },
    { title: 'The Open Closed Principle', publisher: 'The Clean Code Blog / Robert C. Martin', url: 'https://blog.cleancoder.com/uncle-bob/2014/05/12/TheOpenClosedPrinciple.html', accessed: '2026-11-21', version: '2014年5月12日', note: 'Meyer の『Object Oriented Software Construction』（1988年）の開いている・閉じているの定義の引用、その要点を「システムを書き換えずに振る舞いを拡張できるべきだ」とまとめたこと、Fowler の Shotgun Surgery、プラグインの仕組みが OCP の到達点であること。' },
    { title: 'The Dependency Inversion Principle', publisher: 'Robert C. Martin / The C++ Report（テキサス大学の教員のサイトに置かれた複製）', url: 'https://cs.utexas.edu/~downing/papers/DIP-1996.pdf', accessed: '2026-11-21', version: '1996年（連載 Engineering Notebook の3回目。前回の LSP の記事は1996年3月）', note: '原則の2つの文、OCP と LSP から導いたこと、Copy の例と stdio.h、「逆転」という言葉の理由、上位が下位に変更を強いるべきだという主張、硬さ・もろさ・移植しにくさ、層の推移的な依存。' },
    { title: 'PEP 20 – The Zen of Python', publisher: 'Python Software Foundation / Tim Peters', url: 'https://peps.python.org/pep-0020/', accessed: '2026-11-21', version: '2004年8月19日作成', note: '「Explicit is better than implicit.」をはじめとする19の文、Guido van Rossum の設計の指針を Tim Peters がまとめたこと、comp.lang.python の「The Way of Python」の投稿が元であること。' },
    { title: 'The Rails Doctrine', publisher: 'Ruby on Rails / David Heinemeier Hansson', url: 'https://rubyonrails.org/doctrine', accessed: '2026-11-21', note: 'Python の「方法は1つ」と Ruby の表現の豊かさの対比、Convention over Configuration（Person と people、初心者が理由を知らなくても恩恵を受けること、規約から外れる費用と判断の難しさ）、Provide sharp knives（concern の例）。' },
    { title: 'activejob/lib/active_job/queue_adapters/abstract_adapter.rb', publisher: 'rails/rails（GitHub）', url: `${GH}/activejob/lib/active_job/queue_adapters/abstract_adapter.rb#L5-L23`, accessed: '2026-11-21', version: 'Rails 8.1.4.1', note: 'AbstractAdapter が複数のキューのシステムを扱う抽象の層で、enqueue と enqueue_at を求めること。' },
  ],
}

export default chapter
