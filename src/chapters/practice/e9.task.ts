import type { ReviewTask, RubyTask } from '../../labs/tasks'

export const night = `バス会社から届いた一覧
  管理番号,品名,見つけた日
  4,水筒,6/3
  5,青い傘,6/3
  6,,6/3

取り込みの結果
  登録 1件　登録済み 1件　エラー 1件
  3行目: 品名がありません

センターの画面で管理番号5を検索した結果
  黒い手袋　見つけた日 5/3`

export const intake: RubyTask = {
  kind: 'ruby',
  file: 'app/models/item_import.rb',
  start: `class ItemImport
  # 登録した件数、登録済みの件数、エラーメッセージ
  Report = Struct.new(:added, :known, :errors)

  # intake は忘れ物の受付処理
  def initialize(intake)
    @intake = intake
  end

  # rows は、1行目の列名を除いた一覧
  def call(rows)
    report = Report.new(0, 0, [])
    rows.each_with_index do |row, index|
      line = index + 1
      @intake.call(**row)
      report.added += 1
    rescue ItemIntake::NumberTaken
      report.known += 1
    rescue => e
      report.errors << "#{line}行目: #{e.message}"
    end
    report
  end
end`,
  support: {
    file: '受付処理の代わりのコード',
    code: `module ActiveRecord
  # データベースに接続できないときの例外
  class ConnectionNotEstablished < StandardError
  end
end

class ItemIntake
  # 登録できない内容だったときの例外
  Invalid = Class.new(StandardError)

  # 管理番号が使われていたときの例外
  class NumberTaken < StandardError
    # 先に登録されていた忘れ物
    attr_reader :item

    def initialize(item)
      @item = item
      super("番号が「#{item[:name]}」と同じです")
    end
  end

  attr_reader :items

  def initialize
    @items = {}
  end

  # 指定した件数を登録した後に、1回だけ接続を切る
  def disconnect_after(count)
    @limit = count
  end

  def call(number:, name:, found_on:)
    if @limit == @items.size
      @limit = nil
      raise ActiveRecord::ConnectionNotEstablished
    end
    raise Invalid, "品名がありません" if name.empty?

    taken = @items[number]
    raise NumberTaken.new(taken) if taken

    @items[number] = {number:, name:, found_on:}
  end
end`,
  },
  spec: {
    file: 'spec/models/item_import_spec.rb',
    code: `RSpec.describe ItemImport do
  let(:intake) { ItemIntake.new }
  let(:list) do
    [{number: 4, name: "水筒", found_on: "6/3"},
     {number: 5, name: "青い傘", found_on: "6/3"},
     {number: 6, name: "", found_on: "6/3"}]
  end

  def import_list
    ItemImport.new(intake).call(list)
  end

  it "エラーの行番号と理由を報告する" do
    report = import_list
    expect(report.added).to eq(2)
    expect(report.errors)
      .to eq(["4行目: 品名がありません"])
  end

  it "同じ一覧を取り込み直しても増えない" do
    import_list
    report = import_list
    expect(report.known).to eq(2)
    expect(intake.items.size).to eq(2)
  end

  it "番号が同じ別の忘れ物はエラーにする" do
    intake.call(number: 5, name: "黒い手袋",
                found_on: "5/3")
    report = import_list
    expect(report.known).to eq(0)
    expect(report.errors).to include(
      "3行目: 番号が「黒い手袋」と同じです"
    )
  end

  it "DBにつながらなければ途中で止める" do
    intake.disconnect_after(1)
    expect { import_list }.to raise_error(
      ActiveRecord::ConnectionNotEstablished
    )
    report = import_list
    expect(report.added).to eq(1)
    expect(report.known).to eq(1)
  end
end`,
  },
  answer: `class ItemImport
  # 登録した件数、登録済みの件数、エラーメッセージ
  Report = Struct.new(:added, :known, :errors)

  # intake は忘れ物の受付処理
  def initialize(intake)
    @intake = intake
  end

  # rows は、1行目の列名を除いた一覧
  def call(rows)
    report = Report.new(0, 0, [])
    rows.each_with_index do |row, index|
      line = index + 2
      @intake.call(**row)
      report.added += 1
    rescue ItemIntake::NumberTaken => e
      if e.item == row
        report.known += 1
      else
        report.errors << "#{line}行目: #{e.message}"
      end
    rescue ItemIntake::Invalid => e
      report.errors << "#{line}行目: #{e.message}"
    end
    report
  end
end`,
  others: [
    `class ItemImport
  Report = Struct.new(:added, :known, :errors)

  def initialize(intake)
    @intake = intake
  end

  def call(rows)
    report = Report.new(0, 0, [])
    rows.each_with_index do |row, index|
      @intake.call(**row)
      report.added += 1
    rescue => e
      raise if e.is_a?(ActiveRecord::ConnectionNotEstablished)

      same = e.is_a?(ItemIntake::NumberTaken) && e.item == row
      same ? report.known += 1 : report.errors << "#{index + 2}行目: #{e.message}"
    end
    report
  end
end`,
  ],
}

export const search: ReviewTask = {
  kind: 'review',
  title: '乗客が忘れ物を検索できるページを追加する',
  diff: `@@ app/controllers/items_controller.rb
 class ItemsController < ApplicationController
-  before_action :require_staff
+  skip_before_action :require_login
+
+  # 乗客の検索ページで使う
+  def index
+    render json: Item.where(found_on: params[:date])
+  end
 
   def update
     Item.find(params[:id]).update!(item_params)
     redirect_to staff_items_path
   end
@@ app/controllers/claims_controller.rb
+class ClaimsController < ApplicationController
+  def create
+    claim = current_account.claims.create!(claim_params)
+    redirect_to params[:back] || claim
+  end
+
+  def show
+    @claim = Claim.find(params[:id])
+  end
+end
@@ app/javascript/search.js
+  for (const item of await response.json()) {
+    const row = document.createElement("li")
+    row.innerHTML = \`\${item.name}（\${item.place}）\`
+    list.append(row)
+  }
@@ config/initializers/content_security_policy.rb
-    policy.script_src :self
+    # 動かないJavaScriptがあったので許可する
+    policy.script_src :self, :unsafe_inline
@@ config/brakeman.ignore
+      "warning_type": "Unscoped Find",
+      "file": "app/controllers/claims_controller.rb",
+      "note": "誤検知"
@@ spec/requests/claims_spec.rb
+  it "送った本人は問い合わせを開ける" do
+    get claim_path(claim)
+    expect(response).to have_http_status(:ok)
+  end`,
  notes: [
    {
      line: 2,
      label: '必ず直す',
      text: '係員かどうかの確認が update からも消えています。次の行でログインの確認も外したので、ログインしていない人が忘れ物の記録を書き換えられます。公開するのは index だけです。この行は残して except: :index を付け、index だけを確認の対象から外してください。次の行には only: :index を付けます。',
    },
    {
      line: 7,
      label: '必ず直す',
      text: '返す項目を指定していないので、feature もJSONに入ります。画面に表示しなくても、開発者ツールを開けば誰でも読め、持ち主でない人も窓口の質問に答えられます。as_json(only: [:name, :found_on, :place]) を付け、表示する項目だけを返してください。',
    },
    {
      line: 17,
      label: 'よい点',
      text: '問い合わせた人を、送信された値ではなくログイン中のアカウントから決めています。ほかの人の名前で問い合わせを送れません。',
    },
    {
      line: 18,
      label: '質問',
      text: 'back にはどのページのURLが入りますか。別のサイトのURLだと例外が発生し、500になります。問い合わせは保存された後なので、エラーを見た人がもう一度送るかもしれません。戻り先が必要なら url_from(params[:back]) || claim と書き、使わないなら back を消してください。',
    },
    {
      line: 22,
      label: '必ず直す',
      text: 'URLの番号を変えると、ほかの乗客の問い合わせを読めます。current_account.claims.find(params[:id]) に変え、ログイン中の乗客が送ったものだけを検索してください。係員が読む画面は、係員だけが開けるコントローラーに用意します。',
    },
    {
      line: 28,
      label: '必ず直す',
      text: '品名にはバス会社から届いた文字がそのまま入っています。HTMLが書かれていると、検索した人のブラウザでJavaScriptが実行されます。textContent に代入してください。',
    },
    {
      line: 34,
      label: '必ず直す',
      text: 'HTMLに直接書かれたJavaScriptを、すべてのページで許可しています。品名に書かれたJavaScriptも止まらなくなります。動かなかったのがどのJavaScriptかをConsoleで調べ、自分たちの <script> ならnonceを付けて許可してください。',
    },
    {
      line: 38,
      label: '必ず直す',
      text: 'この警告が指しているのは上の Claim.find です。誤検知ではありません。検索を直せば警告は出なくなるので、この記録は消してください。本当に誤検知だった警告には、問題がないと判断した理由を書きます。',
    },
    {
      line: 40,
      label: '必ず直す',
      text: '本人が開けることしか調べていないので、ほかの乗客に見えていても成功します。別の乗客が開くと404になるテストを加えてください。検索のJSONに feature が入っていないことのテストも必要です。',
    },
  ],
}
