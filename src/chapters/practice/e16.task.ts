import type { ReviewTask, RubyTask } from '../../labs/tasks'

/** 4年前に書かれた、お預かり票の2行を作るクラス */
export const slip = `# お預かり票に印刷する2行を作る
class Slip
  def initialize(items, member:)
    @items = items
    @member = member
  end

  def lines
    count = @items.sum(&:tags)
    total = @items.sum(&:price)
    total = total * 9 / 10 if count >= 3
    total -= 100 if @member && total > 3000
    ["#{count}点", "合計 #{total}円"]
  end
end`

/** 仕様化テストで気づけるかを調べるために、1か所ずつ変えるコード。変えること、今のコード、変えた後のコードの順に書く。 */
export const changes = [
  ['3点ちょうどを割引の対象から外す', 'count >= 3', 'count > 3'],
  ['1円未満を四捨五入する', 'total * 9 / 10', '(total * 0.9).round'],
  ['3,000円ちょうどの会員も100円引く', 'total > 3000', 'total >= 3000'],
  ['会員でない人も100円引く', '@member && total > 3000', 'total > 3000'],
  ['1割引く前の合計を、3,000円と比べる', '@member && total > 3000', '@member && @items.sum(&:price) > 3000'],
  ['タグの枚数の代わりに、品物の数を数える', '@items.sum(&:tags)', '@items.size'],
]

export const records: RubyTask = {
  kind: 'ruby',
  file: 'spec/support/slip_records.rb',
  start: `# 品物、会員かどうか、お預かり票の2行
RECORDS = [
  [[item(3300)], false, ["1点", "合計 ?円"]],
]`,
  support: {
    file: 'spec/support/slip_changes.rb',
    code: `# 預かった品物。tags は付けるタグの枚数
Item = Data.define(:price, :tags)
def item(price, tags: 1) = Item.new(price, tags)

# 1か所だけ変えたクラスも作れるように、
# app/models/slip.rb のコードを文字列で用意する
SLIP = <<~'RUBY'
${slip.replace(/^(?=.)/gm, '  ')}
RUBY
eval SLIP

# before を after に変えた、別の Slip を作る
def changed_slip(before, after)
  code = SLIP.sub(before) { after }
  Module.new.module_eval(code + "Slip")
end

CHANGES = [
${changes.map((change) => `  [${change.map((text) => `"${text}"`).join(',\n   ')}],`).join('\n')}
]`,
  },
  spec: {
    file: 'spec/models/slip_spec.rb',
    code: `RSpec.describe Slip do
  it "今のコードの出力と同じ" do
    RECORDS.each do |items, member, expected|
      slip = Slip.new(items, member: member)
      expect(slip.lines).to eq(expected)
    end
  end

  # RECORDS の品物を渡したときの出力
  def outputs(slip_class)
    RECORDS.map do |items, member|
      slip_class.new(items, member: member).lines
    end
  end

  # コードを1か所だけ変えると、出力が変わるか
  CHANGES.each do |name, before, after|
    it "「#{name}」変更に気づける" do
      now = outputs(Slip)
      changed = changed_slip(before, after)
      expect(outputs(changed)).not_to eq(now)
    end
  end
end`,
  },
  answer: `# 品物、会員かどうか、お預かり票の2行
RECORDS = [
  # 会員でない人は、3,000円を超えても100円引かない
  [[item(3300)], false, ["1点", "合計 3300円"]],
  # 3点ちょうど。2,805円の9割で、端数が出る
  [[item(935)] * 3, false, ["3点", "合計 2524円"]],
  # 会員で、3,000円ちょうど
  [[item(3000)], true, ["1点", "合計 3000円"]],
  # 会員で、1割引くと3,000円以下になる
  [[item(1100)] * 3, true, ["3点", "合計 2970円"]],
  # 靴2足。タグが4枚なので割り引いている（不具合）
  [[item(2750, tags: 2)] * 2, false,
   ["4点", "合計 4950円"]],
]`,
  others: [
    `RECORDS = [
  [[item(4000)], false, ["1点", "合計 4000円"]],
  [[item(1111), item(1111), item(1112)], true,
   ["3点", "合計 3000円"]],
  [[item(1980, tags: 2)], false,
   ["2点", "合計 1980円"]],
]`,
  ],
}

export const words = [
  ['受付', '預かった品物の数。靴は1足で1点', '「3点以上で1割引き」と案内する'],
  ['工房', 'タグの枚数。靴は左右に付けるので、1足で2点', '届いた箱に入っているタグの枚数を、引き渡し表と比べる'],
]

export const discount: RubyTask = {
  kind: 'ruby',
  file: 'app/models/slip.rb',
  start: `# お預かり票に印刷する2行を作る
class Slip
  def initialize(items, member:)
    @items = items
    @member = member
  end

  # 点数。工房の引き渡し表も使う
  def count
    @items.sum(&:tags)
  end

  def total
    sum = @items.sum(&:price)
    sum = sum * 9 / 10 if count >= 3
    sum -= 100 if @member && sum > 3000
    sum
  end

  def lines
    ["#{count}点", "合計 #{total}円"]
  end
end`,
  support: {
    file: 'app/models/handover_sheet.rb',
    code: `# 預かった品物。tags は付けるタグの枚数
Item = Data.define(:price, :tags)

# 工房へ送る箱に入れる引き渡し表
class HandoverSheet
  def initialize(slips)
    @slips = slips
  end

  def line
    "合計 #{@slips.sum(&:count)}点"
  end
end`,
  },
  spec: {
    file: 'spec/models/slip_spec.rb',
    code: `RSpec.describe Slip do
  let(:bag) { Item.new(3300, 1) }
  let(:belt) { Item.new(935, 1) }
  let(:shoes) { Item.new(2750, 2) }

  def slip(*items, member: false)
    Slip.new(items, member: member)
  end

  it "靴2足は2点なので、割り引かない" do
    expect(slip(shoes, shoes).total).to eq(5500)
  end

  it "靴2足とかばん1つは3点なので、1割引く" do
    total = slip(shoes, shoes, bag).total
    expect(total).to eq(7920)
  end

  it "品物の数とタグの枚数を、分けて印刷する" do
    expect(slip(shoes, shoes).lines[0])
      .to eq("品物 2点（タグ 4枚）")
  end

  it "工房の引き渡し表は、タグの枚数を合計する" do
    slips = [slip(shoes), slip(bag)]
    sheet = HandoverSheet.new(slips)
    expect(sheet.line).to eq("合計 3点")
  end

  it "ベルト3本は1割引き、1円未満を切り捨てる" do
    belts = slip(belt, belt, belt)
    expect(belts.total).to eq(2524)
  end

  it "会員の100円引きは、前と同じ" do
    member = slip(bag, member: true)
    expect(member.total).to eq(3200)
  end
end`,
  },
  answer: `# お預かり票に印刷する2行を作る
class Slip
  def initialize(items, member:)
    @items = items
    @member = member
  end

  # 受付で数える品物の数。靴は1足で1点
  def pieces
    @items.size
  end

  # 品物に付けるタグの枚数。靴は1足で2枚
  def tags
    @items.sum(&:tags)
  end

  # 引き渡し表が tags を呼び出すようになったら消す
  def count
    tags
  end

  def total
    sum = @items.sum(&:price)
    sum = sum * 9 / 10 if pieces >= 3
    sum -= 100 if @member && sum > 3000
    sum
  end

  def lines
    ["品物 #{pieces}点（タグ #{tags}枚）", "合計 #{total}円"]
  end
end`,
}

export const company: ReviewTask = {
  kind: 'review',
  title: 'B社の店でも使えるようにする',
  diff: `@@ db/migrate/20260914010000_create_companies.rb
+    create_table :companies do |t|
+      t.string :name, null: false
+    end
+    add_reference :stores, :company, foreign_key: true
+    add_reference :users, :company, foreign_key: true
@@ app/controllers/orders_controller.rb
   def index
-    @orders = Order.where(store_id: params[:store_id])
+    store = current_user.company.stores.find(params[:store_id])
+    @orders = store.orders.order(:id)
   end
@@ app/models/order.rb
   belongs_to :store
+  validates :tel, presence: true
   scope :unclaimed, -> { where(status: "ready", ready_on: ..30.days.ago) }
@@ app/mailers/order_mailer.rb
-  def unclaimed
+  def unclaimed(company)
     @orders = Order.unclaimed.includes(:store)
-    mail to: User.manager.pluck(:email), subject: "引き取りのないお預かり"
+    mail to: company.users.manager.pluck(:email), subject: "引き取りのないお預かり"
   end
@@ app/models/store_ranking.rb
-  def self.today
+  def self.today(company)
     Rails.cache.fetch("store_ranking/#{Date.current}", expires_in: 1.day) do
-      Order.joins(:store).group("stores.name").count
+      company.orders.group("stores.name").count
     end
   end
@@ app/controllers/company_logins_controller.rb
+  def callback
+    claims = CompanyLogin.finish(session, params)
+    start_login User.find_by!(email: claims["email"])
+    redirect_to root_path
+  end
@@ app/models/slip.rb
     sum = @items.sum(&:price)
-    sum = sum * 9 / 10 if pieces >= 3
+    sum = (sum * 0.9).round if pieces >= 3
@@ spec/models/slip_spec.rb
-  it "ベルト3本は1割引き、1円未満を切り捨てる" do
+  it "ベルト3本は1割引く" do
     belts = slip(belt, belt, belt)
-    expect(belts.total).to eq(2524)
+    expect(belts.total).to eq(2525)
   end
@@ spec/requests/orders_spec.rb
+  it "ほかの会社の店のお預かりは開けない" do
+    login_as manager_b
+    get orders_path(store_id: store_a.id)
+    expect(response).to have_http_status(:not_found)
+  end`,
  notes: [
    {
      line: 4,
      label: '質問',
      text: '今ある12店舗とA社のユーザーには、いつ会社を設定しますか。このマイグレーションを実行した直後は company_id が空です。A社の人が一覧を開くと current_user.company が nil を返し、画面がエラーになります。会社を設定し、空の行が0件になったことを確認してから、一覧の検索を切り替えてください。',
    },
    {
      line: 9,
      label: 'よい点',
      text: '会社からたどっているので、store_id をほかの会社の店の番号に変えて送っても404になります。会社が違うかどうかを調べる if を、画面ごとに書く必要もありません。',
    },
    {
      line: 14,
      label: '必ず直す',
      text: 'A社には、電話番号が空のお預かりがあります。工房で直し終えたときの update! もこの確認で失敗するので、お客さまが受け取りに来ても、受付の画面では修理中のままです。A社の受付で、電話番号を聞かずに登録することもできなくなります。会社ごとの設定にし、B社の受付で登録するときだけ確認してください。',
    },
    {
      line: 19,
      label: '必ず直す',
      text: '変えていない行ですが、これからはB社のお預かりも入ります。このままではA社とB社の店長に同じ一覧が届き、ほかの会社のお客さまの名前と電話番号も読めます。company.orders.unclaimed のように、会社からたどってください。',
    },
    {
      line: 26,
      label: '必ず直す',
      text: 'キーに会社が入っていません。A社の人が先に開くと、その結果が1日保存され、B社の管理画面にもA社の店の名前と件数が表示されます。キーに company.id を加えてください。',
    },
    {
      line: 34,
      label: '必ず直す',
      text: 'B社の管理者がA社の店長のメールアドレスをB社のアカウントに登録すると、A社の店長としてログインでき、A社のお預かりをすべて開けます。IDトークンの iss と sub をユーザーと一緒に保存し、その組で探してください。メールアドレスを変えた人がログインできなくなることも防げます。',
    },
    {
      line: 46,
      label: '必ず直す',
      text: '読みやすくするだけの変更なら、テストの期待値は変わりません。テスト名からも「1円未満を切り捨てる」が消えました。計算が四捨五入に変わったので、A社でも合計が1円増える受付があります。このプルリクエストでは元の計算に戻してください。端数の扱いを変える場合は、A社と決めてから別のプルリクエストにします。',
    },
    {
      line: 49,
      label: '提案',
      text: 'メール、順位、ログインにも2つの会社のデータを使ったテストを追加してください。このテストで確認できるのは一覧だけです。',
    },
  ],
}

export const proposal = `工房の画面を、別のアプリとデータベースに分けたいです。

工房の画面だけを直したときも、受付と一緒にリリースするまで待っています。
受付のアプリが止まると、工房の画面も使えなくなります。
分ければ、どちらもなくなると考えました。

作業は14週間の見積もりです。11月2日に始めたいです。`

export const facts = [
  ['変更した画面', '60件のうち、受付だけの変更が27件、工房だけが15件、両方が18件'],
  ['リリースまでの日数', '工房だけの変更15件は完成してから平均4日待った。毎週水曜日に受付の画面を人が確認し、木曜日にまとめてリリースしている'],
  ['同じトランザクションの処理', '受付で仕上がり日を約束するときに、その日の工房の空きを確認して確保している'],
  ['アプリの停止', '1回、25分。工房では、印刷してある作業票を見て作業を続けた'],
  ['テーブルの使い方', '工房のコードが、受付の orders と order_items を11か所で直接更新している'],
  ['Railsのバージョン', '8.0。セキュリティ修正は2027年1月31日で終わる。8.1への更新は8週間の見積もり'],
  ['タグを印刷するgem', '2022年から新しいバージョンがなく、Rails 8.1では使えない。使っているのは1か所だけ'],
  ['開発チーム', '4人。夜間と休日の障害に対応できるのは2人'],
]

/** 会員ポイントのアプリを2週間で調べた結果 */
export const memo = [
  ['使う人と時期', '12店舗の店員が会計のときにポイントを付ける。開けるのは店のネットワークからだけ。一番混むのは12月'],
  ['バージョン', 'Ruby 2.7とRails 6.0。どちらも2023年に更新が終わり、脆弱性が見つかっても修正版は出ない'],
  [
    '定期実行',
    '毎月1日に、ポイントの残りを会員4,200人へメールで送る。12月1日のメールには年末に失効するポイントも書く。送信に使っているのは担当者のメールアカウントで、退職の日に削除される',
  ],
  [
    '手で行う作業',
    '12月31日に、1年以上使われていないポイントを失効させる。担当者がRailsコンソールで実行していて、手順書はない',
  ],
  ['ドメイン', '担当者個人の契約。次に更新する日は12月10日。契約者をA社に変える手続きは10日かかる'],
  ['バックアップ', '毎日3時に作り、アプリと同じサーバーのディスクに保存している。復元を試したことはない'],
  ['変更とテスト', 'この1年で一番多く変えたファイルは、ポイントを計算する points.rb の31回。テストは0件'],
  [
    '問い合わせ',
    '1か月に平均12件。失効の後の1月は30件。ほとんどが「ポイントが合わない」。店員がポイントを手で直しても記録が残らず、1件調べるのに40分かかる',
  ],
  ['A社の希望', '会員が自分のスマートフォンでポイントを見られるようにしたい'],
]

export const estimates = [
  ['バックアップを別の場所にも保存し、復元を試す', '2日。保存するだけなら1日'],
  ['メールの送信元とドメインの契約者を変える', '1日。ドメインの手続きが終わるまで10日'],
  ['年末の失効の手順書を作り、本番とは別のデータで試す', '3日'],
  ['店員がポイントを手で直した記録を残す', '2日'],
  ['ポイントの計算を書き直す', '15日'],
  ['会員がスマートフォンで見る画面を作る', '20日'],
  ['RubyとRailsを更新する', '40日'],
]

/** 解答例で、危険の順番を決めるときに比べたこと */
export const reasons = [
  ['バックアップ', '分からない', '戻せない', '1日（別の場所に保存する）'],
  ['担当者のアカウント', '12月1日と10日', 'メールは後から送れる。ドメインは戻せないことがある', '1日と、手続きの10日'],
  ['年末の失効', '12月31日。質問できるのは11月30日まで', '間違えて消したポイントは、バックアップがないと戻せない', '3日'],
  ['RubyとRails', '分からない。店の外からは開けない', '漏れた情報は戻せない', '40日'],
]

/** SMSを送る2つのサービスを比べた結果 */
export const services = [
  ['1通の料金', '8円', '11円'],
  ['毎月の基本料金', 'なし', '5,000円'],
  ['同じ依頼を2回送ったとき', '2通届く', '同じ番号を付けた依頼は、24時間以内なら1通だけ届く'],
  ['届かなかったSMSの確認', '管理画面で1通ずつ調べる', '届かなかった理由をWebhookで受け取れる'],
  ['電話番号と本文の保存', '2年間。解約しても残る', '30日。APIですぐに削除することもできる'],
  ['障害の公表', '公表していない', '記録を公開している。この1年に3回、合わせて5時間'],
  ['Rubyのgem', '個人が作ったgem。最後のリリースは2023年5月', '公式のgem。毎月リリースしている。条件は activesupport 8.0以下'],
  ['APIの種類', '送信だけ', '送信、予約、短縮URLなど8種類'],
]

export const forward: RubyTask = {
  kind: 'ruby',
  file: 'app/models/old_url.rb',
  start: `# お預かり票に印刷した前のURLから、転送先を決める
class OldUrl
  OLD_HOST = "azukari.example"
  HOSTS = {
    "A社" => "repair.a-bag.example",
    "B社" => "shuri.b-shoes.example"
  }

  def initialize(orders)
    @orders = orders
  end

  # 転送先のURLを返す。転送しないときは nil を返す
  def target(request)
    host = HOSTS["A社"]
    "https://#{host}#{request.path}#{query(request)}"
  end

  private

  # ? の後の値。なければ空文字
  def query(request)
    string = request.query_string
    string.empty? ? "" : "?#{string}"
  end
end`,
  support: {
    file: 'lib/request.rb',
    code: `# お預かり。code は、票に印刷した6文字の番号
Order = Data.define(:code, :company)

# Railsの request の代わり
Request = Data.define(:host, :path, :query_string)`,
  },
  spec: {
    file: 'spec/models/old_url_spec.rb',
    code: `RSpec.describe OldUrl do
  let(:orders) do
    [
      Order.new("7Q2M9K", "A社"),
      Order.new("X4T8PW", "B社")
    ]
  end
  let(:host) { "azukari.example" }
  let(:bag) { "https://repair.a-bag.example" }
  let(:shoes) { "https://shuri.b-shoes.example" }

  def target(path, query = "")
    request = Request.new(host, path, query)
    OldUrl.new(orders).target(request)
  end

  it "A社のお預かりは、A社の同じお預かりへ転送する" do
    expect(target("/orders/7Q2M9K"))
      .to eq("#{bag}/orders/7Q2M9K")
  end

  it "B社のお預かりは、B社の同じお預かりへ転送する" do
    expect(target("/orders/X4T8PW"))
      .to eq("#{shoes}/orders/X4T8PW")
  end

  it "3月までの票のURLも、1回で新しいURLへ転送する" do
    expect(target("/t/7Q2M9K"))
      .to eq("#{bag}/orders/7Q2M9K")
  end

  it "小文字で入力された番号でも見つける" do
    expect(target("/orders/x4t8pw"))
      .to eq("#{shoes}/orders/X4T8PW")
  end

  it "? の後の値を残す" do
    url = target("/orders/7Q2M9K", "from=slip")
    expect(url).to match(/7Q2M9K\\?from=slip\\z/)
  end

  it "お預かりが見つからなければ転送しない" do
    expect(target("/orders/ZZZZZZ")).to eq(nil)
    expect(target("/")).to eq(nil)
  end

  context "新しいドメインに届いたとき" do
    let(:host) { "shuri.b-shoes.example" }

    it "転送しない" do
      expect(target("/orders/X4T8PW")).to eq(nil)
    end
  end
end`,
  },
  answer: `# お預かり票に印刷した前のURLから、転送先を決める
class OldUrl
  OLD_HOST = "azukari.example"
  HOSTS = {
    "A社" => "repair.a-bag.example",
    "B社" => "shuri.b-shoes.example"
  }

  def initialize(orders)
    @orders = orders
  end

  # 転送先のURLを返す。転送しないときは nil を返す
  def target(request)
    return if request.host != OLD_HOST

    code = request.path[%r{\\A/(?:t|orders)/(\\w+)\\z}, 1]
    order = @orders.find { |o| o.code == code&.upcase }
    return unless order

    host = HOSTS.fetch(order.company)
    path = "/orders/#{order.code}"
    "https://#{host}#{path}#{query(request)}"
  end

  private

  # ? の後の値。なければ空文字
  def query(request)
    string = request.query_string
    string.empty? ? "" : "?#{string}"
  end
end`,
  others: [
    `class OldUrl
  HOSTS = {
    "A社" => "repair.a-bag.example",
    "B社" => "shuri.b-shoes.example"
  }

  def initialize(orders) = @orders = orders

  def target(request)
    _, kind, code = request.path.split("/")
    return if HOSTS.value?(request.host) || !%w[t orders].include?(kind)

    order = @orders.find { |o| o.code == code.to_s.upcase } or return
    url = "https://#{HOSTS[order.company]}/orders/#{order.code}"
    [url, request.query_string].reject(&:empty?).join("?")
  end
end`,
  ],
}
