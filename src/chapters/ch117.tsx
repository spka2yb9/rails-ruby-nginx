import type { Chapter } from '../content/types'
import { ChapterLink, Code, Figure, Term } from '../components/content'

const chapter: Chapter = {
  number: 117,
  part: 8,
  title: '変更理由で分ける：SRP・SoC・高凝集・疎結合',
  summary:
    '注文モデルに経理の CSV と発送の通知を足した例、1つのアクションに権限・検証・保存・表示を混ぜた例、予約期間の計算が4か所に散らばった例、請求が会員の内部の列を読んだ例から、変更理由で分ける4つの原則を確かめます。',
  goals: [
    'SRP の「変更の理由」を、変更を求める人や業務の種類から説明できる',
    'SoC で権限・検証・保存・表示を分ける場所を決められる',
    '高凝集と疎結合を、モジュールの内部と外部の関係から説明できる',
    '分けすぎ・まとめすぎの費用を比べ、分ける範囲を決められる',
  ],
  prerequisites: [56, 59],
  sections: [
    {
      id: 'intro',
      title: '変更理由で分ける4つの原則',
      body: (
        <>
          <p>
            設計で迷ったときは、「このコードは誰の、どんな変更で直すことになるか」を先に考えます。変更を求める人が違うのに同じクラスやメソッドに置くと、片方の変更がもう片方を壊します。逆に、同じ理由で変わるものまで細かく分けると、変更のたびに複数のファイルを同じ形で直すことになります。
          </p>
          <p>
            この章では、変更理由に注目する4つの原則を扱います。<Term en="single responsibility principle">SRP</Term>は、1つのクラスが持つ変更理由を1つに絞る原則です。<Term en="separation of concerns">SoC</Term>は権限・検証・保存・表示のような関心を分けます。<Term en="cohesion">高凝集</Term>は関係の深い処理を同じ場所に集める状態で、<Term en="coupling">疎結合</Term>はほかのモジュールの内部に依存しない状態です。ここでのモジュールは、クラスや Ruby の module など、ひとまとまりのコードの単位を指します。
          </p>
          <p>
            分けるかどうかは、コードの行数ではなく、変更が来たときに直す場所とテストの範囲で決めます。1つの変更で直すファイルが少なく、テストの失敗がその変更の範囲に収まるなら、その分け方は仕事をしています。逆に、1つの変更で関係の薄いファイルを何個も直すなら、分け方が細かすぎるか、変更理由の違うものを同じ場所に置いています。
          </p>
          <Figure title="4つの原則が見る範囲" caption="同じ「変更の影響を小さくする」判断を、クラス・処理・モジュールの違う粒度で見たもの。">
            <div className="table-wrap">
              <table>
                <thead><tr><th scope="col">原則</th><th scope="col">見る範囲</th><th scope="col">典型的な症状</th><th scope="col">最初に確かめること</th></tr></thead>
                <tbody>
                  <tr><th scope="row">SRP</th><td>クラス</td><td>別々の人の要望で同じクラスが変わる</td><td>変更を求める人は誰か</td></tr>
                  <tr><th scope="row">SoC</th><td>1つの処理</td><td>1つのアクションに権限・検証・保存・表示が混ざる</td><td>関心ごとに置き場所を分けられるか</td></tr>
                  <tr><th scope="row">高凝集</th><td>モジュールの内側</td><td>同じ計算がモデル・サービス・ヘルパーに散らばる</td><td>同じ知識を使う処理はどれか</td></tr>
                  <tr><th scope="row">疎結合</th><td>モジュールの外側</td><td>列名の変更で関係の薄いモジュールが壊れる</td><td>公開された名前だけを使っているか</td></tr>
                </tbody>
              </table>
            </div>
          </Figure>
        </>
      ),
    },
    {
      id: 'srp',
      title: 'SRP：クラスを変更理由で分ける',
      body: (
        <>
          <p>
            SRP は「クラスを変更する理由は1つだけであるべき」という原則です。ここでいう理由は、コードの見た目ではなく、変更を求める人や業務です。経理の依頼で変わる計算と、倉庫の依頼で変わる通知は、たとえ同じ Order モデルの中で近くに書かれていても、変更理由が別です。
          </p>
          <Code
            lang="ruby"
            title="app/models/order.rb（分ける前）"
            code={`
class Order < ApplicationRecord
  # 経理が使う CSV。列の追加は経理の依頼で変わる
  def self.accounting_csv(orders)
    CSV.generate do |csv|
      csv << %w[注文番号 注文日 顧客名 金額 状態]
      orders.each { |o| csv << [o.number, o.ordered_at.to_date, o.customer_name, o.total, o.status_label] }
    end
  end

  # 倉庫と顧客に送る発送通知。文面は倉庫の依頼で変わる
  def notify_shipped!
    OrderMailer.shipped(self).deliver_later
    ShippingNotice.create!(order: self, tracking_number: tracking_number)
  end
end
`}
          />
          <p>
            このままでは、経理から「CSV に消費税の列を足したい」と言われた変更と、倉庫から「発送通知に追跡 URL を入れたい」と言われた変更が、同じ Order モデルに入ります。変更のたびに同じテストを直し、片方の変更がもう片方の通知を壊していないかを確かめることになります。
          </p>
          <p>
            分けるときは、変更を求める人ごとにクラスとテストを分けます。CSV は <code>Accounting::OrderCsv</code>、発送通知は <code>Shipping::ShippedNotice</code> に移し、Order は注文そのものの状態と金額を持ちます。ただし、注文の合計金額のように両方が使う知識は、Order の公開メソッドとして残します。何でもかんでも分けるのではなく、変更理由が同じものは同じ場所に残します。
          </p>
          <p>
            変更理由を確かめる質問は、「このクラスを最後に変えたのは誰か」「次に変えるとしたら、どのチームのどんな依頼か」です。答えが2つ以上に分かれるなら、そのクラスには複数の変更理由があります。逆に、質問の答えが1つしかないなら、テストの数が多くても、まだ分ける必要はありません。
          </p>
        </>
      ),
    },
    {
      id: 'soc',
      title: 'SoC：1つの処理に混ざった関心を分ける',
      body: (
        <>
          <p>
            <Term en="separation of concerns">関心の分離</Term>は、権限の確認、入力の検証、業務の状態の判定、保存、表示の整形のように、目的の違う処理を分けて書く原則です。Rails のコントローラーは、要求を受け取って応答を返す場所です。そこにすべてを書くと、別の画面やコンソールから同じ処理を使いたいときに、コードを写すことになります。
          </p>
          <p>
            次のコードは、会員が注文の配送先を変更するアクションです。権限の確認から応答の組み立てまでを、1つのメソッドに書いています。
          </p>
          <Code
            lang="ruby"
            title="app/controllers/mypage/shipping_addresses_controller.rb（混ざった例）"
            code={`
class Mypage::ShippingAddressesController < ApplicationController
  def update
    order = Order.find(params[:order_id])
    return render json: { error: "変更できません" }, status: :forbidden unless order.user_id == current_user.id
    return render json: { error: "発送準備中です" }, status: :unprocessable_content unless order.pending?

    before = order.shipping_address
    order.assign_attributes(params.expect(order: [:shipping_postal_code, :shipping_prefecture, :shipping_address_line]))
    return render json: { errors: order.errors }, status: :unprocessable_content unless order.save

    AddressChange.create!(order: order, changed_by: current_user, before: before, after: order.shipping_address)
    render json: { address: order.shipping_address }
  end
end
`}
          />
          <p>
            このアクションには、本人の注文かを確かめる権限、発送準備中かを確かめる業務の規則、入力の検証、保存、履歴の記録、JSON の整形が混ざっています。カスタマーサポート（CS）の管理画面から同じ変更をしたいとき、このコードを写すと、権限や状態の判定が画面ごとにずれます。
          </p>
          <p>
            分け先は、関心ごとに決めます。権限は Pundit など、認可のルールをクラスに書く仕組み（ポリシー）、業務の状態と保存はモデルのメソッド、入力の許可はコントローラーの Strong Parameters（許可した入力だけを受け取る仕組み）、表示は JSON を組み立てるシリアライザーやビューに置きます。コントローラーには「誰が、何を、どの順で呼ぶか」だけを残します。分けすぎて、1つの変更に5つのファイルが必要になるなら、その分け方は細かすぎます。変更理由が同じ処理は同じ場所にまとめます。
          </p>
        </>
      ),
    },
    {
      id: 'cohesion',
      title: '高凝集：関係の深い処理を同じ場所に集める',
      body: (
        <>
          <p>
            <Term en="cohesion">凝集</Term>は、1つのモジュールの中の要素がどれだけ関係し合っているかです。凝集が高いほど、そのモジュールは1つの仕事に集中し、変更理由も1つになります。逆に、関係の薄い処理が集まったモジュールは、変更のたびに無関係なテストを動かすことになります。
          </p>
          <p>
            予約の重なりを確かめる検証を、1つのモデルに書いた例です。この検証と、ほかの場所にある期間の判断が、同じ規則を使っています。
          </p>
          <Code
            lang="ruby"
            title="app/models/reservation.rb（期間の計算が散らばった例）"
            code={`
class Reservation < ApplicationRecord
  validate :not_overlapping

  private

  def not_overlapping
    overlapped = Reservation.where(room_id: room_id).where.not(id: id)
                            .where("check_in <= ? AND check_out >= ?", check_out, check_in)
    errors.add(:base, "期間がほかの予約と重なっています") if overlapped.exists?
  end
end

# ほかに、空室検索のサービス、料金のヘルパー、管理画面のユーティリティにも
# 「チェックアウトの日は泊まらない」という同じ判断が書かれている
`}
          />
          <p>
            予約の重なり、泊数、料金、キャンペーンとの重なりが、モデル・サービス・ヘルパー・ユーティリティに分かれています。どれも「チェックインからチェックアウトまで」という同じ期間の規則を使っていますが、境界の日の扱いが場所によって違います。たとえば、チェックアウトの日を泊数に含めるかどうかがそろっていません。これは凝集が低い状態です。
          </p>
          <p>
            期間の計算を <code>StayPeriod</code> という値オブジェクト（値の組を1つにまとめたクラス）に集め、<code>nights</code>、<code>overlaps?</code>、<code>includes?</code> のようなメソッドを1か所に置きます。予約モデルも空室検索も料金計算も、同じ <code>StayPeriod</code> を使います。集める対象は「同じ知識を使う処理」です。たまたま同じ日付型を使うだけの処理まで集めると、今度は関係の薄いメソッドが増えます。
          </p>
        </>
      ),
    },
    {
      id: 'coupling',
      title: '疎結合：ほかのモジュールの内部に依存しない',
      body: (
        <>
          <p>
            <Term en="coupling">結合</Term>は、あるモジュールがほかのモジュールをどれだけ知っているかです。結合が強いと、片方の内部の変更がもう片方を壊します。疎結合とは、結合がまったくないことではなく、公開された約束だけに依存している状態です。
          </p>
          <p>
            会員の列と private メソッドを、ほかのモジュールが直接使っている例です。
          </p>
          <Code
            lang="ruby"
            title="app/models/member.rb（内部を公開していた例）"
            code={`
class Member < ApplicationRecord
  enum :status, { active: 0, suspended: 1, withdrawn: 2 }
  # plan_code、billing_email、contact_email などの列
  private

  def contact_email
    billing_email.presence || email
  end
end

# 請求・メール・集計の各モジュールが、Member の列と private メソッドを直接読んでいる
`}
          />
          <p>
            請求のモジュールが <code>Member.where(status: 0)</code> や <code>member.plan_code</code>、<code>member.send(:contact_email)</code>（private メソッドも呼べる書き方）を直接使うと、会員チームが列の名前や private メソッドを変えるたびに、請求・メール・集計の3つを直すことになります。会員の内部の持ち方を、ほかのチームが知っている状態です。
          </p>
          <p>
            会員が公開する名前を決め、その名前だけを使わせます。請求の対象を <code>Member.billable</code>、請求に渡す情報を <code>Member::BillingProfile</code>、プラン別の人数を <code>Member.count_by_plan_name</code> にします。呼び出し側は列や private メソッドではなく、この公開された名前だけを使います。公開する名前を増やしすぎると、今度は会員側の変更理由が増えるので、実際に使う操作だけを公開します。
          </p>
        </>
      ),
    },
    {
      id: 'tradeoffs',
      title: '4つの原則を組み合わせる',
      body: (
        <>
          <p>
            4つの原則は、同じ変更を別の角度から見ています。SRP はクラスの変更理由、SoC は処理の関心、高凝集はモジュールの内側、疎結合はモジュールの外側です。どれか1つだけを当てはめるのではなく、変更を求める人、変更の頻度、呼び出し側の数を見て、分ける範囲を決めます。
          </p>
          <p>
            変更を求める人が違えば SRP と SoC、同じ知識を使う処理が散らばれば高凝集、ほかのモジュールの内部を読めば疎結合で分けます。1つの変更に多くのファイルが必要なら分けすぎを疑い、変更理由がまだ分からないものは無理に分けずに待ちます。
          </p>
          <Figure title="分ける・分けないの判断" caption="変更理由、同じ知識、公開範囲、変更の広がりで判断する。分けた結果、1つの変更に多くのファイルが必要なら、分けすぎを疑う。">
            <div className="table-wrap">
              <table>
                <thead><tr><th scope="col">状況</th><th scope="col">判断</th><th scope="col">理由</th></tr></thead>
                <tbody>
                  <tr><td>変更を求める人が違う</td><td>分ける</td><td>変更理由が別なので、片方の変更が他方を壊さないようにする</td></tr>
                  <tr><td>同じ知識を使う処理が散らばっている</td><td>集める</td><td>同じ規則を1か所に置き、高凝集にする</td></tr>
                  <tr><td>ほかのモジュールの内部を読んでいる</td><td>公開する名前を決める</td><td>内部の変更が外へ広がらないようにする</td></tr>
                  <tr><td>1つの変更で多くのファイルを直す</td><td>まとめ直す</td><td>分けすぎて、変更理由が同じものを分けている</td></tr>
                  <tr><td>変更理由がまだ分からない</td><td>待つ</td><td>材料が揃う前に分けると、後で戻す費用が増える</td></tr>
                </tbody>
              </table>
            </div>
          </Figure>
          <p>
            実際に適用するときは、まず SRP と SoC で「変更理由」と「関心」を分けます。次に、同じ知識を使う処理が散らばっていないかを高凝集の観点で確かめ、最後に、ほかのモジュールの内部を読んでいないかを疎結合の観点で確かめます。この順にすると、分ける理由がはっきりしてから、公開する名前と依存の形を決められます。
          </p>
          <p>
            分ける目的は、ファイルの数を増やすことではありません。変更したときに、どこを直し、どこをテストすればよいかを、読む人と直す人が同じように判断できる状態を作ることです。分けた単位ごとに、テストの名前が変更理由を表しているかも確かめます。分けた後に公開する名前が増えすぎたら、まず内部に戻せないかを考えます。
          </p>
          <p>
            DRY は<ChapterLink n={59} />で扱いました。WET は共通化を3つ目の例まで待つ目安、AHA は拙速な抽象化を避けて誤った共通化から戻る考え方で、どちらも<ChapterLink n={120} />で扱います。この章の「同じ知識を集めるか、似ているだけなら分けておくか」の判断と組み合わせて読みます。
          </p>
        </>
      ),
    },
  ],
  sources: [
    {
      title: 'The Single Responsibility Principle',
      publisher: 'The Clean Code Blog / Robert C. Martin',
      url: 'https://blog.cleancoder.com/uncle-bob/2014/05/08/SingleReponsibilityPrinciple.html',
      accessed: '2026-11-21',
      version: '2014年5月8日',
      note: 'SRP の定義、変更の理由は人であること、同じ理由で変わるものを集め、違う理由で変わるものを分けるという言い換え。',
    },
    {
      title: 'On the Criteria To Be Used in Decomposing Systems into Modules',
      publisher: 'D. L. Parnas / Communications of the ACM',
      url: 'https://www.win.tue.nl/~wstomv/edu/2ip30/references/criteria_for_modularization.pdf',
      accessed: '2026-11-21',
      version: '1972年12月号（Vol. 15, No. 12）',
      note: '変わりやすい設計判断を隠すようにモジュールを分けるという提案。',
    },
    {
      title: 'EWD447: On the role of scientific thought',
      publisher: 'E. W. Dijkstra Archive（The University of Texas at Austin）',
      url: 'https://www.cs.utexas.edu/~EWD/transcriptions/EWD04xx/EWD447.html',
      accessed: '2026-11-21',
      version: '1974年',
      note: '関心を切り離して考えること（separation of concerns）を説明した箇所。',
    },
    {
      title: 'Structured design',
      publisher: 'W. P. Stevens, G. J. Myers, L. L. Constantine / IBM Systems Journal',
      url: 'https://doi.org/10.1147/sj.132.0115',
      accessed: '2026-11-21',
      version: 'Vol. 13, No. 2, 1974, pp. 115–139',
      note: '凝集と結合の定義、凝集を高めるのは結合を下げるためという位置づけ、結合の要因。',
    },
    {
      title: 'The Rails Doctrine',
      publisher: 'Ruby on Rails / David Heinemeier Hansson',
      url: 'https://rubyonrails.org/doctrine',
      accessed: '2026-11-21',
      note: 'Active Record がデータベースとのやり取りと業務の規則を混ぜること、モデルの層で凝集を高め結合を低くすること、Concern の考え方。',
    },
  ],
}

export default chapter
