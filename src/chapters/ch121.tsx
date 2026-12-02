import type { Chapter } from '../content/types'
import { ChapterLink, Code, Figure, Term } from '../components/content'

const chapter: Chapter = {
  number: 121,
  part: 8,
  title: '失敗と状態：Fail Fast・Functional Core・Illegal States・Single Source of Truth',
  summary:
    '不正な状態を早く止める Fail Fast、計算と I/O を分ける Functional Core, Imperative Shell、不正な状態を作れなくする Make Illegal States Unrepresentable、情報の正本を1つに決める Single Source of Truth を、Rails のコードで確かめます。4つの原則の定義と判断基準、代表例、当てはめすぎを並べ、最後にどこで止めるかと DB 制約・正本の置き方をまとめます。',
  goals: [
    'Fail Fast の「早く」が時間と場所の2つを指すことと、問題の出どころで止める範囲を決める基準を説明できる',
    'Functional Core, Imperative Shell で、純粋な計算と DB・時計・外部サービスを分ける境目を判断できる',
    'Make Illegal States Unrepresentable の考え方をもとに、NOT NULL・CHECK 制約・別テーブル・モデルの検証を使い分けられる',
    'Single Source of Truth で、正本・派生データ・別の事実の記録を区別し、派生データを持つかを測って決められる',
    '4つの原則を同じコードに重ねるときの順序と、当てはめすぎになる条件を説明できる',
  ],
  prerequisites: [56, 14, 15, 27, 59],
  sections: [
    {
      id: 'intro',
      title: '失敗と状態を、4つの原則で整理する',
      body: (
        <>
          <p>
            この章では、失敗と状態にかかわる4つの原則をまとめて扱います。<Term en="Fail Fast">Fail Fast</Term> は、不正な状態や入力をできるだけ早く見つけ、問題を隠したまま処理を続けないという原則です。<Term en="Functional Core, Imperative Shell">Functional Core, Imperative Shell</Term>（FCIS）は、計算と判定を純粋なコアにまとめ、DB・時計・外部サービスとのやり取りをシェルに置きます。<Term en="Make Illegal States Unrepresentable">Make Illegal States Unrepresentable</Term> は、不正な組み合わせを後から弾くのではなく、そもそも書き表せないデータの形にします。<Term en="Single Source of Truth">Single Source of Truth</Term> は、同じ情報の正本を1つに決め、ほかは正本から作ります。
          </p>
          <p>
            4つは扱う対象が違うように見えます。Fail Fast は失敗に気づく時点と場所、FCIS は副作用の置き場所、Illegal States はデータの形、Single Source of Truth は値の重複を扱います。しかし、どれも「正しさをどこに置くか」という同じ問いに答えています。入力の境界で止めるのか、純粋な計算に閉じ込めるのか、テーブルの制約で受け付けないのか、正本を1つに決めるのか、という違いです。<ChapterLink n={56} /> で扱ったように、原則はコードの書き方を機械的に決める規則ではなく、場面に合わせて選ぶ判断の基準です。
          </p>
          <p>
            以下では各原則の定義、判断基準、Rails の代表例1つ、よくある当てはめすぎを見ます。最後に、4つを重ねるときの順序と、どこで止めるかをまとめます。
          </p>
          <Figure title="4つの原則が正しさを置く場所" caption="どれも正しさをどこに置くかを決めるが、止める場所・計算・データの形・正本の置き方が違う。">
            <div className="table-wrap">
              <table>
                <thead><tr><th scope="col">原則</th><th scope="col">正しさを置く場所</th><th scope="col">失敗したとき</th><th scope="col">代表例</th></tr></thead>
                <tbody>
                  <tr><th scope="row">Fail Fast</th><td>入力・設定の境界</td><td>すぐ止める</td><td><code>ENV.fetch</code></td></tr>
                  <tr><th scope="row">Functional Core</th><td>純粋な計算</td><td>値を返す</td><td>ポイントの計算</td></tr>
                  <tr><th scope="row">Illegal States</th><td>データの形・DB制約</td><td>保存させない</td><td><code>CHECK</code> 制約</td></tr>
                  <tr><th scope="row">Single Source</th><td>正本の1か所</td><td>派生を作り直す</td><td>注文の合計</td></tr>
                </tbody>
              </table>
            </div>
          </Figure>
        </>
      ),
    },
    {
      id: 'fail-fast',
      title: 'Fail Fast：問題を隠さず、見つけた場所で止める',
      body: (
        <>
          <h3>定義</h3>
          <p>
            Fail Fast は、不正な状態や入力をできるだけ早く検出し、問題を隠したまま処理を続けない原則です。ここでの「早く」には2つの意味があります。1つは時間で、問題が起きてから気づくまでの時間を短くすることです。もう1つは場所で、例外が起きる行と原因の行を近づけることです。
          </p>
          <p>
            「止める」はアプリ全体を止めることだけを指しません。起動時に見つけた設定の抜けならアプリを起動させず、注文の確定で見つけた入力の誤りならその要求だけを断ります。どちらも、問題を見つけた所で処理を先に進めず、失敗したことを見える形で伝えます。Jim Shore が2004年に IEEE Software の設計のコラムに書いた「Fail Fast」は、問題を自動的に回避して動き続けるソフトウェアを「failing slowly（ゆっくり失敗する）」と呼び、問題が起きたときに「immediately and visibly（すぐに、見える形で）」失敗することを勧めています。
          </p>
          <p>
            Shore は fail fast の中心を<Term en="assertion">アサーション</Term>に置きます。置き場所はシステムの境目と、引数をそのままインスタンス変数に入れるときです。メッセージには、直すために必要な情報（どの設定の、どのキーが無いか）を書きます。
          </p>
          <h3>判断基準</h3>
          <p>問題の出どころによって、止める範囲を次のように決めます。</p>
          <ul>
            <li>
              内部の不整合（必須の設定の抜け、プログラムの誤り、確かめた後の値で保存に失敗すること）：見つけた所で例外にして止めます。起動時に見つかるならアプリを起動させず、要求の途中で見つかるならその要求を 500 にして報告します。
            </li>
            <li>
              利用者の入力の誤り：受け取った時点で確かめ、その要求だけを 422 などで断って、何が誤りかを返します。アプリは止めず、例外の報告にも送りません。
            </li>
            <li>
              外部から届くデータ（Webhook・CSV）は境界で確かめます。外部サービスの障害は、決済のように欠かせないなら要求の失敗を伝え、おすすめ商品のように無くても続けられるならその部分だけを諦めます。
            </li>
          </ul>
          <p>止める範囲は、続けた場合に誤ったデータや外部への要求が残るか、止めた場合に関係のない処理まで止まるかで決めます。残るなら処理の前で止め、止まりすぎるなら1件・1つの機能に狭めます。</p>
          <p>
            必須の設定は <code>ENV.fetch</code> で起動時に読み、利用者の入力は <code>params.expect</code> と <code>invalid?</code> で請求の前に確かめ、プログラムが決めた値は <code>update!</code> のように失敗を例外にするメソッドで保存します。同じ検証を何度も書くと、規則を変えるときに直し漏れが起きます。
          </p>
          <h3>Rails の代表例：起動時に必須の設定を確かめる</h3>
          <p>
            決済の秘密鍵が無いままアプリが起動すると、最初の決済で原因を示さない例外になります。initializer で <code>ENV.fetch</code> を使えば、秘密鍵が無いときはアプリが起動しません。開発とテストだけは、決済代行会社のテスト用の既定値を使います。
          </p>
          <Code
            lang="ruby"
            title="config/initializers/payment.rb"
            code={`# 開発とテストでは決済代行会社のテスト用の値を使い、それ以外の環境では環境変数を必須にする
local = Rails.env.local?
Rails.configuration.x.payment.endpoint =
  local ? ENV.fetch("PAYMENT_ENDPOINT", "https://pay.example.com") : ENV.fetch("PAYMENT_ENDPOINT")
Rails.configuration.x.payment.secret =
  local ? ENV.fetch("PAYMENT_SECRET", "local-dummy-secret") : ENV.fetch("PAYMENT_SECRET")`}
          />
          <p>
            本番とステージングでは既定値を持たないので、値が無ければ起動の時点で <code>KeyError</code> になり、メッセージに足りない環境変数の名前が出ます。アプリが起動しないので、利用者の要求はこのサーバーに流れません。
          </p>
          <h3>当てはめすぎの注意</h3>
          <p>
            Fail Fast を「何でも例外にして止める」と読むと、問題と関係のない処理まで止まります。任意の設定を <code>ENV.fetch</code> で必須にすると、キーの設定を忘れただけでアプリが起動しません。起動時に外部サービスへの接続まで確かめると、その障害の間は再起動のたびに起動に失敗します。すべての代入の後に nil を確かめると、役に立たないアサーションで埋まります。バッチの1件の誤りで全体を止めると、関係のない会員への付与まで止まります。おすすめ商品の障害で支払い済みの注文の完了ページを 500 にするのも同じです。止める範囲は、その機能で起きる例外のクラスに絞ります。
          </p>
        </>
      ),
    },
    {
      id: 'functional-core',
      title: 'Functional Core, Imperative Shell：計算と I/O を分ける',
      body: (
        <>
          <h3>定義</h3>
          <p>
            Functional Core, Imperative Shell（FCIS）は、純粋なビジネスロジックと、副作用を伴う処理を分ける原則です。計算と判定を受け持つ部分を<Term en="functional core">コア</Term>と呼び、値を受け取って値を返すだけにします。DB・時計・外部のサービスとのやり取りは、その外側の<Term en="imperative shell">シェル</Term>にまとめます。こうすると、計算と判定の処理を、DB も時刻の固定も使わずに独立してテストできます。
          </p>
          <p>
            ここでの「純粋」は<Term en="pure function">純粋な関数</Term>の性質のことです。純粋な関数は同じ引数を渡せば必ず同じ結果を返し、関数の外のものを変えません。<Term en="side effect">副作用</Term>は値を返す以外に関数の外へ影響する動作で、DB への書き込み、メールの送信、外部の API の呼び出しなどです。この章では、DB の値や現在時刻のように関数の外にあるものを読む処理も副作用に含めます。同じ引数で呼んでも、読んだ時点によって結果が変わるからです。
          </p>
          <p>
            この名前は、Gary Bernhardt が Destroy All Software で2012年7月12日に公開したスクリーンキャストの題名です。Ruby 1.9.3 の Twitter のクライアントを例に、ツイートの管理や表示用の文字列の作成を関数型のコアで行い、その周りの命令型のシェルが、コアの作った値に基づいて標準入出力・データベース・ネットワークを操作します。
          </p>
          <h3>判断基準</h3>
          <ul>
            <li>コアは DB・現在時刻・設定を読まない。必要な値はすべて引数で受け取る。</li>
            <li>コアとシェルの間は、Active Record のオブジェクトではなく、整数や <code>Data</code> の値で受け渡す。</li>
            <li>どの時刻の値で計算するかは、シェルが業務の規則から選ぶ。基準の時刻は現在時刻とは限らず、注文した時刻のような業務が決めた時刻になる。</li>
            <li>SQL の絞り込みと集計はシェルに残し、集計した結果の値だけをコアに渡す。</li>
            <li>規則が多く、必要なデータが数個の値ならコアに分ける。規則が多くても必要なデータが大量の行なら、SQL で絞り・集計してからコアに渡す。規則が少ない処理は、データの量によらずシェルや SQL にそのまま書く。</li>
            <li>コアのテストは <code>rails_helper</code> を読み込まず、コアのファイルだけを読み込んで書く。シェルのテストは少数の統合テストにする。</li>
          </ul>

          <h3>Rails の代表例：ポイントの計算を値だけを受け取るモジュールに分ける</h3>
          <p>
            注文に付くポイントの計算を、値だけを受け取る <code>PointCalculation</code> に移します。支払額・過去1年の購入額・注文した時点で期間中のキャンペーンという3つの値から結果を決め、DB も時計も読みません。結果も <code>Data.define</code> で作った値で返します。
          </p>
          <Code
            lang="ruby"
            title="app/models/point_calculation.rb"
            code={`# Functional Core：ポイントの計算。引数の値だけから結果を決め、DB・現在時刻・設定を読まない
module PointCalculation
  Campaign = Data.define(:name, :multiplier)
  Result = Data.define(:rank, :rate, :base, :bonus, :campaign_name) do
    def points = base + bonus
  end

  RATES = { gold: 3, silver: 2, regular: 1 }.freeze # 購入額に対するポイントの率（%）
  BONUS_CAP = 1_000                                  # キャンペーンのボーナスの上限（1注文あたり）

  module_function

  # 過去1年間の購入額から会員のランクを決める
  def rank_for(past_year_total)
    if past_year_total >= 100_000 then :gold
    elsif past_year_total >= 30_000 then :silver
    else :regular
    end
  end

  # total：注文の支払額（円）、campaigns：注文した時点で期間中のキャンペーン（Campaign の配列）
  def calculate(total:, past_year_total:, campaigns:)
    rank = rank_for(past_year_total)
    rate = RATES.fetch(rank)
    base = total * rate / 100
    campaign = campaigns.max_by(&:multiplier) # 重なったときは倍率の高い1つだけ
    bonus = campaign ? [base * (campaign.multiplier - 1), BONUS_CAP].min : 0
    Result.new(rank:, rate:, base:, bonus:, campaign_name: campaign&.name)
  end
end`}
          />
          <p>
            呼び出す側のシェルは、注文した時刻 <code>ordered_at</code> を基準に DB から購入額とキャンペーンを読み、コアを1回呼び、結果を保存します。規則はすべてコアのファイルにあり、コアは Ruby の標準の機能だけで書いていて、Rails の機能を使っていません。
          </p>
          <h3>当てはめすぎの注意</h3>
          <p>
            FCIS を「計算と判定はすべてコアに置く」と読むと、DB の得意な処理までコアに移してしまいます。会員の注文をすべて読み込んでコアで合計すると、3,000件では SQL の 0.9 ミリ秒に対し 38.0 ミリ秒かかり、3,000件の <code>Order</code> を作りました。「1年前」の <code>1.year</code> も Active Support の機能なので、コアのテストに Active Support が必要になります。読み込みと保存しかない処理を分けると、渡した時刻がそのまま返ることを確かめるテストだけが増えます。時計のオブジェクトを渡すと、コアは呼んだ時刻によって結果を変えます。時刻そのものを渡します。テストのためだけに、呼び出し元が1つで規則も少ない計算をコアとして公開すると、内部の手順を外から呼べるようにします。
          </p>
        </>
      ),
    },
    {
      id: 'illegal-states',
      title: 'Make Illegal States Unrepresentable：不正な組み合わせを作れなくする',
      body: (
        <>
          <h3>定義</h3>
          <p>
            Make Illegal States Unrepresentable（不正な状態を表現できないようにする）は、型やデータ構造の形によって、無効な組み合わせを作れないようにする原則です。不正な値を見つけて弾くのではなく、不正な値を書き表す方法がない形にデータを決めます。注文の例では、状態の列と入金・発送・配達・キャンセルの日時の列の組み合わせに、80通りのうち74通りの不正な組み合わせを書き表す方法がありました。この原則に沿うと、テーブルが受け付ける組み合わせを業務の上で正しい6通りに近づけることになります。
          </p>
          <p>
            この言葉は、Jane Street で OCaml を使ってきた Yaron Minsky の2011年3月9日の記事「Effective ML Revisited」から広まりました。記事は、接続の状態と5つの <code>option</code> の項目を並べたレコードを、状態ごとに別の型に分けています。直した後の型では、その状態で意味のある項目だけを持てます。
          </p>
          <p>
            Ruby には OCaml や F# のような静的な型の検査がないので、Rails のアプリでこの原則の「データ構造」にあたるのは、主に DB のテーブルです。方法は、状態でしか使わない列を別テーブルに分ける、<code>NOT NULL</code> と <Term en="CHECK constraint">CHECK 制約</Term> で DB が拒否する、モデルの検証や遷移の処理でアプリが拒否する、の3つです。前の2つはどの経路の書き込みでも防げますが、3つ目はモデルを通る書き込みだけを防ぎます。
          </p>
          <h3>判断基準</h3>
          <p>規則の種類ごとに、置く場所の目安があります。</p>
          <ul>
            <li>どの状態でも必要な値は <code>NOT NULL</code> にする。</li>
            <li>1つの行の中の列の組み合わせは CHECK 制約にする。状態の定義そのもので、変わるのは状態や列を足すときだけ。</li>
            <li>その状態でしか使わない列の組（列が多い、1対多になる）は別テーブルにし、<code>NOT NULL</code> を付ける。</li>
            <li>同じ事実を2か所に持っているなら、片方をなくすか、CHECK 制約で一致させる。</li>
            <li>元の状態で決まる規則やテーブルをまたぐ規則は、遷移の処理に置く。MySQL の CHECK 制約は変更の後の行しか見ず、ほかのテーブルの列も使えない。</li>
            <li>変わりやすい規則や、時期によって対象が変わる規則（注文の上限金額）は、モデルの検証と設定の値に置く。</li>
          </ul>
          <p>
            迷ったときは、破られた行ができたときの手作業の大きさ、規則が状態や列の意味で決まるか、1つの行の今の値だけで判断できるか、書き込む経路がモデルのほかにいくつあるか、を確かめます。手作業が大きく、状態や列の意味で決まり、1つの行で判断できる規則ほど、CHECK 制約の候補になります。モデルの検証は <code>update_columns</code> や <code>update_all</code>、<code>insert_all</code> のように検証を通らない書き換えを止められません。
          </p>
          <h3>Rails の代表例：NOT NULL と CHECK 制約で状態ごとの列を守る</h3>
          <p>
            注文の状態ごとに、値がある列と空の列を決め、その表をマイグレーションに書きます。Rails の <code>add_check_constraint</code> は、条件の文字列を受け取って <code>ALTER TABLE … ADD CONSTRAINT … CHECK (…)</code> を実行します。
          </p>
          <Code
            lang="ruby"
            title="db/migrate/20261121000002_add_state_checks_to_orders.rb"
            code={`class AddStateChecksToOrders < ActiveRecord::Migration[8.1]
  def change
    change_column_null :orders, :status, false
    add_check_constraint :orders, "status IN ('pending', 'paid', 'shipped', 'delivered', 'cancelled')",
                         name: "orders_status"
    # 入金待ちなら入金日時が空、入金の後なら入金日時がある（キャンセルはどちらでもよい）
    add_check_constraint :orders, "status = 'cancelled' OR (status <> 'pending') = (paid_at IS NOT NULL)",
                         name: "orders_paid_at"
    # 発送済み・配達済みのときに限り、発送日時と追跡番号がある
    add_check_constraint :orders, "(status IN ('shipped', 'delivered')) = (shipped_at IS NOT NULL)",
                         name: "orders_shipped_at"
    add_check_constraint :orders, "(status IN ('shipped', 'delivered')) = (tracking_number IS NOT NULL)",
                         name: "orders_tracking_number"
    # 配達済みのときに限り配達日時が、キャンセルのときに限りキャンセルの日時がある
    add_check_constraint :orders, "(status = 'delivered') = (delivered_at IS NOT NULL)",
                         name: "orders_delivered_at"
    add_check_constraint :orders, "(status = 'cancelled') = (cancelled_at IS NOT NULL)",
                         name: "orders_cancelled_at"
  end
end`}
          />
          <p>
            制約を加える前に、状態を変える処理を、状態と日時の列を一緒に書き換える形にしておきます。既存の行のずれは、機械的に直さず、業務の担当者と1件ずつ決めます。
          </p>
          <h3>当てはめすぎの注意</h3>
          <p>
            CHECK 制約にした規則は変えるたびにマイグレーションが要り、テーブルのすべての行に当てはまります。「1回の注文は 50,000 円まで」を CHECK 制約にすると、上限を 30,000 円に下げるときに、上限が 50,000 円だった時期の 42,000 円の注文が邪魔をします。古い制約を消してから加える書き方では、失敗すると制約のない状態が残ります。MySQL 8.4 では、CHECK 制約を加える <code>ALTER TABLE</code> は <code>ALGORITHM=INPLACE</code> を受け付けず、<code>ALGORITHM=COPY</code> で実行され、その間はほかの INSERT・UPDATE・DELETE を受け付けません。
          </p>
          <p>
            状態ごとに pending_orders・paid_orders・shipped_orders のようなテーブルを分けると、状態が変わるたびに行を移すことになります。明細の外部キーは1つのテーブルしか指せず、一覧や件数は5つのテーブルを UNION で読むことになり、「1つの注文がどれか1つのテーブルにだけある」という規則もテーブルをまたぐので CHECK 制約では書けません。OCaml では型の宣言の数行で済む分け方も、Rails ではマイグレーション、関連、結合する SQL が増えます。
          </p>
          <p>
            Alexis King が「Parse, don't validate」で書いたように、この原則は目指す理想であって、必ず満たす要件ではありません。すべての規則をデータの形で表すことを目標にせず、破られたときの手作業の大きさと、規則の変わりやすさで選びます。
          </p>
        </>
      ),
    },
    {
      id: 'single-source',
      title: 'Single Source of Truth：正本を1つに決める',
      body: (
        <>
          <h3>定義</h3>
          <p>
            Single Source of Truth は、同じ情報の正本を複数持たないという原則です。正本を1つに決めることで、データの不整合（2か所の値が食い違うこと）や、更新の漏れ（片方だけを直し忘れること）を防ぎます。注文の合計では、明細の <code>unit_price</code> と <code>quantity</code> が正本です。
          </p>
          <p>この原則は、次の3つの判断として扱います。</p>
          <ul>
            <li>情報ごとに、正本を1つ決める。</li>
            <li>
              正本から計算や変換で作った値（<Term en="derived data">派生データ</Term>）は、正本からだけ作り、正本と別に書き換えない。失っても正本から作り直せるようにしておく。<code>total_amount</code>、売上の集計表、検索の索引、キャッシュが派生データです。
            </li>
            <li>
              値が同じに見えても、別の時点や別の主体が決めた値は、別の事実の記録として扱い、正本から作り直さない。明細の <code>unit_price</code>（注文した時点の価格）や <code>payments.amount</code>（決済サービスが確定した金額）が当たります。
            </li>
          </ul>
          <p>
            この言葉を最初に使った人や資料は、この章の調査では確かめられませんでした。ただし、Codd は1970年の論文で、ある関係の列の組がほかの列の組から導けるとき、その集まりを強い意味で冗長だと定義しました。Kent は1983年の論文で、正規化の規則が更新時の異常とデータの不整合を防ぐと説明し、Kleppmann は2017年の著書で、正式な値を持つ system of record と、そこから作る derived data に分けました。
          </p>
          <p>
            DRY はコード・スキーマ・ドキュメントに書いた知識の重複を扱い、Single Source of Truth はアプリが動いている間に保存される値の重複を扱います。合計の計算を1か所に書いていても、<code>total_amount</code> が明細とは別に残れば食い違います。<ChapterLink n={59} section="meaning" /> の DRY を守っていても、この原則には反することがあるのです。
          </p>
          <h3>判断基準</h3>
          <p>2か所にある値を見つけたら、次の2つの問いで扱いを決めます。</p>
          <ol>
            <li>
              片方が変わったら、もう片方も必ず同じに変わるべきか。<code>total_amount</code> は「はい」ですが、<code>payments.amount</code> と <code>unit_price</code> は「いいえ」で、別の事実の記録として残します。
            </li>
            <li>
              毎回正本から求めて、必要な速さに間に合うか。実際の件数に近いデータで測り、間に合うなら <code>Order#total</code> のようなメソッドで正本から求めます。
            </li>
          </ol>
          <p>
            派生データを持つときは、書く場所を1つにし、正本と同じトランザクションで作るか、作り直しのジョブを用意します。食い違いを見つけるクエリと、全体を作り直す処理も必要です。設定の値にも正本があり、送料が無料になる金額をテーブルとコードの定数の両方に持つと、片方を変えたときに表示が食い違います。
          </p>
          <h3>Rails の代表例：明細を正本にし、合計の列を同じトランザクションで作り直す</h3>
          <p>
            注文の合計の正本は明細です。金額を扱う処理は <code>Order#total</code> で明細から求め、一覧の並べ替えと絞り込みのための <code>total_amount</code> は派生データとして残します。<code>total_amount</code> を書くのは <code>recalculate_total!</code> だけにし、明細を変える処理は <code>change_items!</code> に渡すブロックの中で行います。
          </p>
          <Code
            lang="ruby"
            title="app/models/order.rb"
            code={`class Order < ApplicationRecord
  has_many :order_items
  has_one :payment

  # 合計の正本は明細（unit_price × quantity）。金額を扱う処理は、このメソッドで明細から求める
  def total = order_items.sum("unit_price * quantity")

  # 明細はこのメソッドに渡すブロックの中で変える。
  # 注文の行をロックし、同じトランザクションで total_amount を作り直す
  def change_items!
    with_lock do
      yield order_items
      recalculate_total!
    end
  end

  # total_amount は一覧の並べ替えと絞り込みのための派生データ。書くのはこのメソッドだけ
  def recalculate_total! = update!(total_amount: total)

  # total_amount が明細の合計と食い違っている注文
  scope :with_stale_total, -> {
    where(<<~SQL)
      orders.total_amount <> (SELECT SUM(unit_price * quantity) FROM order_items WHERE order_items.order_id = orders.id)
    SQL
  }

  # 食い違っている注文の total_amount を、明細から作り直す
  def self.rebuild_totals!
    with_stale_total.each { |order| order.with_lock { order.recalculate_total! } }
  end
end`}
          />
          <p>
            <code>with_lock</code> はトランザクションを始めて <code>SELECT … FOR UPDATE</code> で自分の行をロックしてからブロックを実行します。同じ注文の明細を変えるもう1つのジョブは、1つ目のジョブが COMMIT するまで待つので、待った後の SUM は両方の変更を含みます。
          </p>
          <h3>当てはめすぎの注意</h3>
          <p>
            Single Source of Truth を「同じ値に見えるものは、すべて1か所から求める」と受け取ると、別の事実まで正本に寄せてしまいます。反対に、派生データを一切持たないことにこだわると、遅い画面が残ります。
          </p>
          <p>
            <code>payments.amount</code> を消して <code>order.total</code> から求めると、3,754 円を請求したのに、欠品の後にアプリの「決済した金額」は 2,474 円に変わり、返金する金額は 0 円になりました。請求した金額の正本は決済サービスにあり、<code>payments.amount</code> は請求した時点で写した記録です。<code>unit_price</code> を消して <code>products.price</code> から求める形でも、商品の価格を直しただけで過去の注文の金額が変わります。2つの値は注文した瞬間には同じでも、別の事実です。
          </p>
          <p>
            反対に <code>total_amount</code> を消すと、管理画面の一覧は表示のたびに明細を集計して並べ替えることになります。注文20万件・明細40万件では、合計の大きい順に20件を取り出す時間の中央値が、列を使う場合 1.7 ミリ秒、明細から計算する場合 596.9 ミリ秒でした（4回の実行で 0.6〜2.1 ミリ秒と 597〜671 ミリ秒）。受け入れるかは画面の使われ方で決まります。
          </p>
        </>
      ),
    },
    {
      id: 'tradeoffs',
      title: '4つの原則を組み合わせ、止める場所を決める',
      body: (
        <>
          <h3>いつ止めるか</h3>
          <p>
            4つの原則は「正しさをどこに置くか」を決める道具です。置く場所を増やしすぎると読む量と直す量が増えるので、次のどれかに当てはまったら適用を止めるか、範囲を狭めます。
          </p>
          <ul>
            <li>Fail Fast で、止める範囲が問題の起きた1件・1つの機能を超えて広がったとき。任意の設定、外部サービスの障害、バッチの1件の誤りまで全体を止めるのは当てはめすぎです。</li>
            <li>FCIS で、規則が少ない処理や読み込みと保存しかない処理までコアに分けたとき。コアのテストが「渡した値がそのまま返る」ことを確かめるだけなら、分ける価値はありません。</li>
            <li>Illegal States で、変わりやすい業務の方針やテーブルをまたぐ規則まで CHECK 制約にしたとき。変えるたびにマイグレーションと表の写しが要ります。</li>
            <li>Single Source of Truth で、別の時点・別の主体が決めた値まで正本に寄せたとき、または測らずに派生データを消したとき。</li>
          </ul>
          <h3>計算と I/O をどう分けるか</h3>
          <p>
            FCIS では、シェルの手順を「読む → コアを呼ぶ → 書く」の順に並べます。シェルが最初に DB・設定・時刻を読み、業務の規則に合った基準の時刻を選んで値をコアに渡します。コアは1回だけ呼び、結果を値で返し、シェルが保存や表示を行います。コアに渡すのは Active Record のオブジェクトではなく、整数や <code>Data</code> の値です。SQL の絞り込みと集計は DB に任せ、結果の値だけを渡します。現在時刻ではなく、注文した時刻のような業務が決めた時刻をシェルで選びます。コアのテストは <code>rails_helper</code> なしで書き、シェルとのつなぎ目は少数の統合テストで確かめます。
          </p>
          <h3>DB 制約と正本の置き方</h3>
          <p>
            状態の定義そのもので、破られるとデータの意味が通らなくなる規則は DB に置きます。どの状態でも必要な値は <code>NOT NULL</code>、1つの行の中の列の組み合わせは CHECK 制約、その状態でしか使わない列の組は別テーブルです。DB に置くと、<code>update_columns</code> や <code>update_all</code> のようにモデルの検証を通らない書き換えも拒否できます。変わりやすい上限金額や、元の状態・ほかのテーブルに依存する規則は、モデルの検証や遷移の処理に置きます。<ChapterLink n={27} /> で扱ったように、既存の行を直してから制約を加える順序も必要です。
          </p>
          <p>
            正本は情報ごとに1つ決め、派生データは正本からだけ作ります。書く場所は1つにし、正本と同じトランザクションで作るか、作り直しのジョブを用意します。食い違いを見つけるクエリと、全体を作り直す処理も用意します。決済した金額や注文した時点の価格のように、別の時点・別の主体が決めた値は、派生データにせず記録として残します。<ChapterLink n={15} /> で扱った行のロックとトランザクションは、正本と派生データを一緒に変えるときに使います。
          </p>
          <Figure title="どこで止め、どこで表すか" caption="止める範囲は、問題の起きた1件・1つの機能を超えないようにする。">
            <div className="table-wrap">
              <table>
                <thead><tr><th scope="col">状況</th><th scope="col">止める</th><th scope="col">表す・続ける</th></tr></thead>
                <tbody>
                  <tr><td>設定の欠落</td><td>起動時に止める</td><td>既定値で隠さない</td></tr>
                  <tr><td>外部入力の不正</td><td>境界で拒否する</td><td>処理の内側で再確認しない</td></tr>
                  <tr><td>在庫不足</td><td>注文の確定を止める</td><td>商品ページは表示を続ける</td></tr>
                  <tr><td>一時的な外部障害</td><td>注文の確定は止める</td><td>おすすめは代替表示にする</td></tr>
                </tbody>
              </table>
            </div>
          </Figure>
          <p>
            マイグレーションはスキーマの正式な出典ではありません。データベースが source of truth で、<code>db/schema.rb</code> はデータベースの今の状態を書き出したものです。
          </p>
          <h3>4つを重ねるときの順序</h3>
          <ol>
            <li>まず Illegal States で、不正な組み合わせをデータの形から減らします。状態と日時の列がずれた行を作れなくすれば、Fail Fast で見つける誤りも減ります。</li>
            <li>次に Single Source of Truth で、同じ情報を2か所に持たないようにします。派生データを持つなら、書く場所を1つにし、正本と同じトランザクションで作り直します。</li>
            <li>計算と判定が多く、値でテストしたいなら、FCIS でコアとシェルに分けます。シェルは入力の境界で Fail Fast を使います。</li>
            <li>最後に Fail Fast で、残った境界（設定・利用者の入力・外部サービス）にアサーションを置きます。DB が拒否する規則をモデルやコントローラーで重ねて確かめるのは避けます。</li>
          </ol>
          <p>
            4つの原則をすべて同じ強さで適用する必要はありません。データの意味を守る規則は DB に、変わりやすい方針はモデルや設定に、計算はコアに、失敗の検知は境界に置きます。適用した結果、読むファイル・確かめる場所・直すときに開くファイルが増えすぎたら、その原則の適用を止める合図です。<ChapterLink n={56} /> で扱ったように、原則は目的ではなく、場面に合わせて選ぶ判断の基準です。
          </p>
        </>
      ),
    },
  ],
  sources: [
    { title: 'Fail Fast', publisher: 'Jim Shore / IEEE Software（martinfowler.com に置かれた複製）', url: 'https://www.martinfowler.com/ieeeSoftware/failFast.pdf', accessed: '2026-11-22', version: '2004年9・10月号（Design のコラム。編集は Martin Fowler）', note: '問題を自動で回避するソフトウェアは failing slowly になり、fail fast するソフトウェアは問題が起きたときにすぐに見える形で失敗すること。設定ファイルから値を読む例（既定値を返す書き方と例外を投げる書き方）。バグの数をすぐに減らすのではなく見つけやすくすること。アサーションの置き場所（コメントの代わり、システムの境目、引数をインスタンス変数に入れるとき）とメッセージに書く情報。本番でアサーションを無効にしないこと、クラッシュは適切でなく全体の例外ハンドラーを置くこと、バッチでは記録して管理者に知らせ次の処理に進むこと、ほかの場所で catch-all のハンドラーを避けること。' },
    { title: 'Functional Core, Imperative Shell', publisher: 'Gary Bernhardt／Destroy All Software', url: 'https://www.destroyallsoftware.com/screencasts/catalog/functional-core-imperative-shell', accessed: '2026-11-22', version: '2012年7月12日', note: '原則の名前の由来。Ruby 1.9.3 の Twitter のクライアントを例に、関数型のコアと、コアの値に基づいて標準入出力・データベース・ネットワークを操作する命令型のシェルに分けること。関数型の部分がテストダブルなしで単独にテストでき、シェルの条件分岐が減ること（紹介文）。' },
    { title: 'Effective ML Revisited', publisher: 'Yaron Minsky／Jane Street Tech Blog', url: 'https://blog.janestreet.com/effective-ml-revisited/', accessed: '2026-11-21', version: '2011年3月9日', note: 'Harvard の授業での2回目の講義のコードを載せた記事で、前年の講義の録画を見るように書いていること。見出し「Make illegal states unrepresentable」と、connection_info の直す前（option の項目を並べたレコード）と直した後（状態ごとの型）のコード。' },
    { title: "Parse, don't validate", publisher: 'Alexis King', url: 'https://lexi-lambda.github.io/blog/2019/11/05/parse-don-t-validate/', accessed: '2026-11-21', version: '2019年11月5日', note: '「Use a data structure that makes illegal states unrepresentable」を要点に挙げたこと。非正規化した表現は、複数の場所の食い違いという不正な状態を表現できてしまうこと。記事の原則は理想であって厳密な要件ではないこと。' },
    { title: 'CHECK Constraints', publisher: 'MySQL 8.4 Reference Manual', url: 'https://dev.mysql.com/doc/refman/8.4/en/create-table-check-constraints.html', accessed: '2026-11-21', version: 'MySQL 8.4', note: '条件が TRUE か UNKNOWN なら通り FALSE なら失敗すること。条件にほかのテーブルの列・副問い合わせ・NOW() のような非決定的な関数を使えないこと。' },
    { title: 'A Relational Model of Data for Large Shared Data Banks', publisher: 'E. F. Codd / Communications of the ACM（University of Pennsylvania の講義のページに置かれた複製）', url: 'https://www.seas.upenn.edu/~zives/03f/cis550/codd.pdf', accessed: '2026-11-22', version: '13巻6号（1970年6月）377〜387ページ（DOI 10.1145/362384.362685）', note: '2.2節の冗長性の定義（ある関係の射影がほかの射影から導けること）と employee(serial#, name, manager#, managername) の例、2.3節の一貫性の定義（制約を満たすかどうかで決まり、状態がどう作られたかに関係しないこと）、食い違いを挿入・削除・キーの更新のたびに確かめる方法と、1日1回などまとめて確かめる方法。' },
    { title: 'Designing Data-Intensive Applications（Part III. Derived Data）', publisher: 'Martin Kleppmann / O\'Reilly Media（O\'Reilly のページを Internet Archive に保存したもの）', url: 'https://web.archive.org/web/20250304091224/https://www.oreilly.com/library/view/designing-data-intensive-applications/9781491903063/part03.html', accessed: '2026-11-22', version: '2017年3月刊', note: 'データシステムを systems of record と derived data のシステムに分けること、system of record は source of truth とも呼ばれ、正式なデータを持つこと。公開部分で確かめられたのは、この冒頭の説明まで。' },
    { title: 'The Pragmatic Programmer, 20th Anniversary Edition（抜粋「DRY—The Evils of Duplication」）', publisher: 'The Pragmatic Bookshelf', url: 'https://media.pragprog.com/titles/tpp20/dry.pdf', accessed: '2026-11-22', version: '2019年9月刊（書籍ページ https://pragprog.com/titles/tpp20/ ）', note: '「DRY Violations in Data」の線のクラスの例（長さを計算で求める）、性能のために値を保存するときは影響をクラスの中に閉じ込め、クラスのメソッドだけが値をそろえること。' },
  ],
}

export default chapter
