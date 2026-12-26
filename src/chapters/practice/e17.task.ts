import type { ReviewTask, RubyTask } from '../../labs/tasks'

export const request = `去年の年末は、お休みの電話が鳴りっぱなしで、
箱詰めがなかなか終わりませんでした。
今年は何とかしたいです。
お客さまがネットで何でも変えられるようになると助かります。
12月には使えますか。`

export const answers = [
  [
    '去年の年末に起きたことを、順番に教えてください',
    '12月の4週間で、お休みの電話が310件あった。1件に4分かかり、箱詰めをする人が手を止めて電話に出た。内容を紙に書き、箱を詰めるときに見比べていたが、12軒を見落とし、留守の家に箱が届いた。今年の1月の配達からは、管理画面に登録している',
  ],
  ['お休みのほかには、どんな電話がありますか', '届け先と箱の大きさの変更が、1週に5件くらい。年末でも増えない'],
  ['いつまでに連絡があれば、箱を止められますか', '配達する週の月曜日17時まで。17時に箱詰めの一覧を作り、必要な野菜の数を農家へ連絡する。その後は止められない'],
  ['マイページを使っている方は、どのくらいいますか', '800軒のうち560軒。残りの240軒は電話だけ'],
  ['お客さまには、どうやって知らせますか', '12月3日の箱に案内の紙を入れる。原稿は11月24日に印刷へ出し、その後は直せない。空の箱は、次の配達のときに回収している'],
]

export const works = [
  ['お休みの登録と取り消しの画面', '3日', '4日', '6日', 'マイページに追加する'],
  ['月曜日17時より後の登録を受け付けない処理', '1日', '3日', '8日', '箱詰めの一覧を作るプログラムが、いつ登録を読み取るのかを知る人がいない'],
  ['受け付けたことを知らせるメール', '1日', '2日', '3日', '電話で受けたときのメールを使える'],
  ['届け先と箱の大きさの変更の画面', '5日', '8日', '12日', '変更した週の料金と、農家へ連絡する数も変わる'],
  ['デプロイと確認', '1日', '1日', '2日', '最後に行う'],
]

export const talk = [
  ['1人目のレビュアー', 'destroy は current_house.skips.find(params[:id]) に直してください。あと、全体に雑です'],
  ['後輩', '直して、テストも追加しました。全体も見直しましたが、どこが雑なのかは分かりませんでした'],
]

export const change: ReviewTask = {
  kind: 'review',
  title: 'マイページからお休みを登録できるようにする',
  diff: `@@ app/controllers/skips_controller.rb
+class SkipsController < ApplicationController
+  before_action :require_login
+
+  def create
+    house = House.find(params[:house_id])
+    skip = house.skips.create!(delivery_on: params[:delivery_on])
+    SkipMailer.accepted(skip).deliver_later
+    redirect_to mypage_path, notice: "お休みを受け付けました"
+  end
+
+  def destroy
+    current_house.skips.find(params[:id]).destroy!
+    redirect_to mypage_path, notice: "お休みを取り消しました"
+  end
+end
@@ app/views/mypages/show.html.erb
 <p>次の配達は <%= l @next_on %> です</p>
+<%# 配達する週の月曜日17時まで %>
+<% if Time.current < @next_on.beginning_of_week + 17.hours %>
+  <%= button_to "この週をお休みする",
+        skips_path(house_id: current_house.id, delivery_on: @next_on) %>
+<% end %>
+<% current_house.skips.each do |skip| %>
+  <%= button_to "#{l skip.delivery_on}のお休みを取り消す",
+        skip_path(skip), method: :delete %>
+<% end %>
@@ app/views/skip_mailer/accepted.text.erb
 <%= @skip.house.name %>様
-お電話で受け付けたお休みを登録しました。
+マイページで受け付けたお休みを登録しました。
 配達をお休みする日は <%= l @skip.delivery_on %> です。
@@ spec/requests/skips_spec.rb
+RSpec.describe "お休みの登録", type: :request do
+  let(:house) { create(:house) }
+
+  it "お休みを登録する" do
+    post skips_path, params: { house_id: house.id, delivery_on: "2026-12-31" }
+    expect(response).to have_http_status(:found)
+  end
+
+  it "ほかの家のお休みは取り消せない" do
+    other = create(:skip)
+    login_as house
+    delete skip_path(other)
+    expect(response).to have_http_status(:not_found)
+    expect(Skip.exists?(other.id)).to be true
+  end
+end`,
  notes: [
    {
      line: 5,
      label: '必ず直す',
      text: 'house_id を別の番号に変えて送ると、ほかの家のお休みを登録でき、その家に箱が届かなくなります。取り消しで直した問題と同じです。下の「ほかの家のお休みは取り消せない」と同じ形のテストを、登録にも書いて確認してください。ほかにもないかは git grep "find(params" で探せます。',
    },
    {
      line: 6,
      label: '質問',
      text: 'ボタンを2回続けて押すと、どうなりますか。この差分にはテーブルの定義がないので、skips に家と配達日の組のユニークインデックスがあるかを教えてください。なければ同じお休みが2件でき、あれば2回目がエラーになります。',
    },
    {
      line: 19,
      label: '必ず直す',
      text: '条件の式は仕様どおりですが、調べているのは画面を表示するときだけです。月曜日の16時50分に開いた画面で17時20分に押すと、受け付けたというメールが届き、その週の箱も届きます。取り消すボタンには条件がないので、17時を過ぎても表示されます。登録と取り消しの処理でも締め切りを調べ、16時59分59秒と17時のテストを書いてください。',
    },
    {
      line: 21,
      label: '提案',
      text: '提案です。登録の処理を current_house.skips に変えると、house_id は使わなくなります。ここからも消しておくと、次に読む人が、この番号を使う処理を探さずに済みます。',
    },
    {
      line: 30,
      label: '必ず直す',
      text: '消した行にあるとおり、このメールは電話で受けたお休みにも使っています。マイページを使わない方にも「マイページで受け付けた」と届くので、どちらでも合う文面にしてください。頼んだ変更に入っていない行なら、AIが変えた理由を確認して元に戻すか、別のプルリクエストに分けます。',
    },
    {
      line: 38,
      label: '必ず直す',
      text: 'このテストはログインしていないので、お休みを1件も登録していません。ログイン画面へのリダイレクトも302（found）なので、成功しています。login_as house を追加し、house.skips の件数が1件増えることを調べてください。直した後で create! の行を消し、テストが失敗することも確認してください。',
    },
    {
      line: 46,
      label: 'よい点',
      text: '404を返すことに加えて、ほかの家のお休みが残っていることまで調べています。権限のテストをこの形で書くと、エラーを返す前に削除していた、という間違いも見つかります。',
    },
  ],
}

export const trouble = [
  ['隔週の家', '12月31日に届いたのに、1月7日にも届いた', '94軒'],
  ['隔週の家', '12月24日の次は1月7日の予定なのに、届かなかった', '86軒'],
  ['お休みを頼んでいない家', '1月7日に届かなかった。どの家も、去年の1月1日の配達をお休みにしていた', '41軒'],
]

export const packing: RubyTask = {
  kind: 'ruby',
  file: 'app/models/packing_list.rb',
  start: `# 配達日ごとに、箱を詰める家を選ぶ
class PackingList
  def initialize(houses, skips)
    @houses = houses
    @skips = skips
  end

  # day に箱を届ける家を返す。配達は毎週木曜日
  def on(day)
    @houses.select do |house|
      house.start <= day &&
        turn?(house, day) && !skipped?(house, day)
    end
  end

  private

  # 隔週の家には、最初の配達が奇数週なら奇数週、
  # 偶数週なら偶数週に届ける
  def turn?(house, day)
    house.every == 1 ||
      house.start.cweek.odd? == day.cweek.odd?
  end

  # お休みを登録した週か
  def skipped?(house, day)
    @skips.any? do |skip|
      skip.house_id == house.id &&
        skip.day.cweek == day.cweek
    end
  end
end`,
  support: {
    file: 'lib/day.rb',
    code: `# every は何週ごとに届けるか、start は最初の配達日
House = Data.define(:id, :every, :start)

# day は、お休みを登録した配達日
Skip = Data.define(:house_id, :day)

# Date と同じ名前のメソッドを持つ、日付のクラス
class Day
  include Comparable
  attr_reader :time

  def initialize(year, month, day)
    @time = Time.utc(year, month, day)
  end

  def <=>(other) = time <=> other.time

  # 日付から日付を引くと、日数を返す
  def -(other) = (time - other.time).to_i / 86_400

  # 1年の中の、週の番号
  def cweek = time.strftime("%V").to_i

  def inspect = time.strftime("%Y-%m-%d")
end`,
  },
  spec: {
    file: 'spec/models/packing_list_spec.rb',
    code: `RSpec.describe PackingList do
  let(:dec24) { Day.new(2026, 12, 24) }
  let(:dec31) { Day.new(2026, 12, 31) }
  let(:jan7) { Day.new(2027, 1, 7) }
  let(:jan14) { Day.new(2027, 1, 14) }
  let(:jan21) { Day.new(2027, 1, 21) }

  # 岡さんと林さんは隔週、阿部さんは毎週
  let(:oka) { House.new(1, 2, dec24) }
  let(:hayashi) { House.new(2, 2, dec31) }
  let(:abe) do
    House.new(3, 1, Day.new(2025, 10, 2))
  end

  def list(day, house, skips = [])
    PackingList.new([house], skips).on(day)
  end

  it "12月31日の次は、1月14日に届ける" do
    expect(list(dec31, hayashi)).to eq([hayashi])
    expect(list(jan7, hayashi)).to eq([])
    expect(list(jan14, hayashi)).to eq([hayashi])
  end

  it "12月24日の次は、1月7日に届ける" do
    expect(list(jan7, oka)).to eq([oka])
    expect(list(jan14, oka)).to eq([])
  end

  it "2032年の年末も、14日ごとに届ける" do
    dec30 = Day.new(2032, 12, 30)
    jan6 = Day.new(2033, 1, 6)
    expect(list(dec30, hayashi)).to eq([])
    expect(list(jan6, hayashi)).to eq([hayashi])
  end

  it "去年の同じ時期のお休みは使わない" do
    off = Skip.new(3, Day.new(2026, 1, 1))
    expect(list(jan7, abe, [off])).to eq([abe])
  end

  it "お休みを登録した日には届けない" do
    off = Skip.new(3, jan7)
    expect(list(jan7, abe, [off])).to eq([])
    expect(list(jan14, abe, [off])).to eq([abe])
  end

  it "隔週の家がお休みしても、次の予定は同じ" do
    off = Skip.new(1, jan7)
    expect(list(jan14, oka, [off])).to eq([])
    expect(list(jan21, oka, [off])).to eq([oka])
  end

  it "最初の配達日より前には届けない" do
    dec10 = Day.new(2026, 12, 10)
    expect(list(dec10, oka)).to eq([])
  end
end`,
  },
  answer: `# 配達日ごとに、箱を詰める家を選ぶ
class PackingList
  def initialize(houses, skips)
    @houses = houses
    @skips = skips
  end

  # day に箱を届ける家を返す。配達は毎週木曜日
  def on(day)
    @houses.select do |house|
      house.start <= day &&
        turn?(house, day) && !skipped?(house, day)
    end
  end

  private

  # 最初の配達から数えて、every 週ごとに届ける
  def turn?(house, day)
    weeks = (day - house.start).to_i / 7
    (weeks % house.every).zero?
  end

  # お休みを登録した配達日か
  def skipped?(house, day)
    @skips.any? do |skip|
      skip.house_id == house.id && skip.day == day
    end
  end
end`,
  others: [
    `class PackingList
  def initialize(houses, skips)
    @houses = houses
    @skips = skips
  end

  def on(day)
    @houses.select do |house|
      house.start <= day &&
        ((day - house.start) % (7 * house.every)).zero? &&
        !@skips.include?(Skip.new(house.id, day))
    end
  end
end`,
  ],
}

export const next = [
  ['12月31日に届いた94軒', '12月31日、1月7日', '1月21日', '1月14日、1月28日'],
  ['12月24日に届いた86軒', '12月24日', '1月14日、1月28日', '1月21日'],
]

/** 請求書を作る処理について調べたこと */
export const billing = [
  ['動く日', '毎月末の23時。1月は31日（日）。800軒の請求書と、銀行へ送る引き落としのデータを作る'],
  ['金額', '箱の大きさで決まる料金に、その月の配達の回数を掛ける。1か月の合計は約640万円'],
  ['間違い', '週の番号の範囲で配達を読み込む。1月は53から4までになり、1件も見つからない'],
  ['これまでの請求書', '去年の4月から12月までの9か月分。金額が違うという連絡は1件もない'],
  ['引き落としのデータ', '列の順番と文字コードを銀行が決めている。違うと、800軒分を受け取ってもらえない'],
  ['テスト', '2件。どちらも4月の請求書を作る'],
  ['1月7日の221軒', '余分に届いた箱の代金をどうするかを、定期便の担当者が15日（金）までに決める'],
  ['試せる場所', 'ステージング環境。名前と住所を別の文字に変えた、800軒分のデータがある'],
]
