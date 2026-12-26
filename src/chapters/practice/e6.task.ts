import type { ReviewTask, RubyTask } from '../../labs/tasks'

export const invoices: RubyTask = {
  kind: 'ruby',
  file: 'app/models/invoice.rb',
  start: `Invoice = Data.define(:company, :count, :yen)

# 会社ごとの請求書を、金額の大きい順に返す
def invoices(reservations)
  groups = Hash.new([])
  reservations.reject!(&:cancelled?)
  reservations.each { |r| groups[r.company] << r }

  groups.map do |company, list|
    yen = list.sum(&:yen)
    Invoice.new(company:, count: list.size, yen:)
  end
end`,
  support: {
    file: '予約の代わりのコード',
    code: `Reservation = Data.define(
  :company, :yen, :status
) do
  def cancelled? = status == "cancelled"
end`,
  },
  spec: {
    file: 'spec/models/invoice_spec.rb',
    code: `RSpec.describe "会社ごとの請求書" do
  let(:list) do
    [
      Reservation.new("鈴木設計", 6000, "used"),
      Reservation.new("みどり商事", 4000, "used"),
      Reservation.new("青空塾", 2000, "cancelled"),
      Reservation.new("みどり商事", 9000, "used")
    ]
  end

  it "利用した回数と金額を会社ごとに合計する" do
    midori = Invoice.new(
      company: "みどり商事", count: 2, yen: 13000
    )
    expect(invoices(list)).to include(midori)
  end

  it "利用した会社だけを、金額の大きい順に並べる" do
    names = invoices(list).map(&:company)
    expect(names).to eq(["みどり商事", "鈴木設計"])
  end

  it "受け取った予約の一覧を変えない" do
    invoices(list)
    expect(list.size).to eq(4)
  end
end`,
  },
  answer: `Invoice = Data.define(:company, :count, :yen)

# 会社ごとの請求書を、金額の大きい順に返す
def invoices(reservations)
  used = reservations.reject(&:cancelled?)
  rows = used.group_by(&:company).map do |company, list|
    yen = list.sum(&:yen)
    Invoice.new(company:, count: list.size, yen:)
  end
  rows.sort_by { |row| -row.yen }
end`,
  others: [
    `Invoice = Data.define(:company, :count, :yen)

def invoices(reservations)
  groups = Hash.new { |hash, key| hash[key] = [] }
  used = reservations.reject(&:cancelled?)
  used.each { |r| groups[r.company] << r }

  rows = groups.map do |company, list|
    yen = list.sum(&:yen)
    Invoice.new(company:, count: list.size, yen:)
  end
  rows.sort_by { |row| -row.yen }
end`,
  ],
}

export const intake: RubyTask = {
  kind: 'ruby',
  file: 'app/models/phone_bookings.rb',
  start: `# 1行ずつ予約を作り、渡されたブロックで保存する
def import(text)
  errors = []
  text.lines(chomp: true).each do |line|
    begin
      room, hours, company = line.split(",")
      ROOMS.fetch(room)
      hours = Integer(hours)
      yield Booking.new(room, hours, company)
    rescue => e
      next
    end
  end
  errors
end`,
  support: {
    file: '予約と会議室の代わりのコード',
    code: `ROOMS = {
  "A" => "小会議室", "B" => "大会議室"
}.freeze
Booking = Data.define(:room, :hours, :company)`,
  },
  spec: {
    file: 'spec/models/phone_bookings_spec.rb',
    code: `TEXT = <<~CSV
  A,3,鈴木設計
  B,三,みどり商事
  Z,2,青空塾
  B,2,鈴木設計
CSV

RSpec.describe "電話予約の取り込み" do
  let(:saved) { [] }

  it "予約にできる行を保存する" do
    import(TEXT) { |booking| saved << booking }
    expect(saved).to eq([
      Booking.new("A", 3, "鈴木設計"),
      Booking.new("B", 2, "鈴木設計")
    ])
  end

  it "直してほしい行と理由を返す" do
    errors = import(TEXT) { |b| saved << b }
    expect(errors).to eq([
      "2行目: 時間は数字で書いてください",
      "3行目: 会議室Zはありません"
    ])
  end

  it "保存できないときは、例外を呼び出し元へ伝える" do
    expect { import(TEXT) { raise IOError } }
      .to raise_error(IOError)
  end
end`,
  },
  answer: `# 1行ずつ予約を作り、渡されたブロックで保存する
def import(text)
  errors = []
  text.lines(chomp: true).each_with_index do |line, i|
    room, hours, company = line.split(",")
    reason = mistake(room, hours)
    if reason
      errors << "#{i + 1}行目: #{reason}"
    else
      yield Booking.new(room, Integer(hours), company)
    end
  end
  errors
end

# 予約にできない理由。間違いがなければ nil を返す
def mistake(room, hours)
  if !ROOMS.key?(room)
    "会議室#{room}はありません"
  elsif Integer(hours, exception: false).nil?
    "時間は数字で書いてください"
  end
end`,
  others: [
    `class RowError < StandardError; end

def import(text)
  errors = []
  text.lines(chomp: true).each_with_index do |line, i|
    begin
      booking = parse(line)
    rescue RowError => e
      errors << "#{i + 1}行目: #{e.message}"
      next
    end
    yield booking
  end
  errors
end

def parse(line)
  room, hours, company = line.split(",")
  unless ROOMS.key?(room)
    raise RowError, "会議室#{room}はありません"
  end

  Booking.new(room, parse_hours(hours), company)
end

def parse_hours(text)
  Integer(text)
rescue ArgumentError, TypeError
  raise RowError, "時間は数字で書いてください"
end`,
  ],
}

export const plans: RubyTask = {
  kind: 'ruby',
  file: 'app/models/plan.rb',
  start: `def plan_name(plan)
  case plan
  when "hourly" then "時間貸し"
  when "daily" then "1日貸し"
  when "night" then "夜間貸し"
  end
end

def fee(plan, hours)
  case plan
  when "hourly" then hours * 2000
  when "daily" then 12000
  when "night" then 8000
  end
end

# days は、利用日の何日前にキャンセルしたか
def cancel_fee(plan, hours, days)
  case plan
  when "hourly"
    days >= 1 ? 0 : fee(plan, hours) / 2
  when "daily"
    days >= 7 ? 0 : fee(plan, hours)
  end
end`,
  spec: {
    file: 'spec/models/plan_spec.rb',
    code: `RSpec.describe "プランごとの料金" do
  it "時間貸しは今までと同じ" do
    expect(fee("hourly", 3)).to eq(6000)
    expect(cancel_fee("hourly", 3, 1)).to eq(0)
    expect(cancel_fee("hourly", 3, 0)).to eq(3000)
  end

  it "1日貸しは今までと同じ" do
    expect(fee("daily", 8)).to eq(12000)
    expect(cancel_fee("daily", 8, 7)).to eq(0)
    expect(cancel_fee("daily", 8, 6)).to eq(12000)
  end

  it "夜間貸しは3日前まで無料、その後は全額" do
    expect(cancel_fee("night", 4, 3)).to eq(0)
    expect(cancel_fee("night", 4, 2)).to eq(8000)
  end

  it "半日貸しを加える" do
    expect(plan_name("half")).to eq("半日貸し")
    expect(fee("half", 4)).to eq(7000)
    expect(cancel_fee("half", 4, 3)).to eq(0)
    expect(cancel_fee("half", 4, 2)).to eq(7000)
  end

  it "登録していないプランは KeyError になる" do
    expect { cancel_fee("weekly", 4, 0) }
      .to raise_error(KeyError)
  end
end`,
  },
  answer: `# 時間数を掛けるプラン
Hourly = Data.define(:name, :price) do
  def fee(hours) = price * hours

  def cancel_fee(hours, days)
    days >= 1 ? 0 : fee(hours) / 2
  end
end

# 時間数に関係なく、金額が決まっているプラン
Flat = Data.define(:name, :price, :free_until) do
  def fee(hours) = price

  def cancel_fee(hours, days)
    days >= free_until ? 0 : price
  end
end

PLANS = {
  "hourly" => Hourly.new(name: "時間貸し", price: 2000),
  "daily" => Flat.new(
    name: "1日貸し", price: 12000, free_until: 7
  ),
  "night" => Flat.new(
    name: "夜間貸し", price: 8000, free_until: 3
  ),
  "half" => Flat.new(
    name: "半日貸し", price: 7000, free_until: 3
  )
}.freeze

def plan_name(plan) = PLANS.fetch(plan).name
def fee(plan, hours) = PLANS.fetch(plan).fee(hours)

def cancel_fee(plan, hours, days)
  PLANS.fetch(plan).cancel_fee(hours, days)
end`,
  others: [
    `Plan = Data.define(
  :name, :price, :by_hour, :free_until, :percent
) do
  def fee(hours) = by_hour ? price * hours : price

  def cancel_fee(hours, days)
    days >= free_until ? 0 : fee(hours) * percent / 100
  end
end

PLANS = {
  "hourly" => Plan.new("時間貸し", 2000, true, 1, 50),
  "daily" => Plan.new("1日貸し", 12000, false, 7, 100),
  "night" => Plan.new("夜間貸し", 8000, false, 3, 100),
  "half" => Plan.new("半日貸し", 7000, false, 3, 100)
}.freeze

def plan_name(plan) = PLANS.fetch(plan).name
def fee(plan, hours) = PLANS.fetch(plan).fee(hours)

def cancel_fee(plan, hours, days)
  PLANS.fetch(plan).cancel_fee(hours, days)
end`,
  ],
}

export const discount: ReviewTask = {
  kind: 'review',
  title: '10回以上使った会社の割引と、請求書の備考を追加',
  diff: `@@ app/models/invoice.rb
 class Invoice
+  NOTES = ["月末までにお支払いください"]
+
   def initialize(company, reservations)
     @company = company
     @reservations = reservations
   end

   def total
-    @reservations.sum(&:yen)
+    yen = @reservations.sort_by!(&:day).sum(&:yen)
+    return yen unless discount?
+
+    yen * 0.9
   end
+
+  def notes
+    notes = NOTES
+    notes << "10回以上のご利用で1割引き" if discount?
+    notes
+  end
+
+  private
+
+  def discount? = @reservations.size >= 10
 end
@@ lib/tasks/invoices.rake
+  companies.each do |company|
+    save_pdf(invoice_of(company))
+  rescue => e
+    puts "PDFを作れない会社がありました"
+  end
@@ spec/models/invoice_spec.rb
+  it "10回なら1割引きになる" do
+    invoice = Invoice.new("鈴木設計", bookings(10, yen: 2000))
+    expect(invoice.total).to eq(18000)
+  end`,
  notes: [
    {
      line: 11,
      label: '必ず直す',
      text: '合計を計算するだけなら、並べ替えは不要です。sort_by! は受け取った配列の順番を変えるので、同じ配列を使う予約の一覧まで日付順に変わります。sort_by! を消し、sum だけにしてください。',
    },
    {
      line: 12,
      label: 'よい点',
      text: '割引しない場合を先に返しているので、続く行は割引の計算だけを考えて読めます。10回以上という条件も discount? の1か所にまとまっています。',
    },
    {
      line: 14,
      label: '必ず直す',
      text: '0.9 を掛けると結果が 18000.0 になり、請求書に「18000.0円」と表示されます。yen * 9 / 10 と書いてください。1円未満を切り捨ててよいかは、経理の担当者に確認が必要です。',
    },
    {
      line: 19,
      label: '必ず直す',
      text: 'notes = NOTES は配列をコピーしません。1社目で加えた割引の備考が定数に残り、割引しない会社の請求書にも表示されます。NOTES に freeze を付け、NOTES + ["10回以上のご利用で1割引き"] のように新しい配列を作ってください。',
    },
    {
      line: 30,
      label: '必ず直す',
      text: 'どの例外も受け取り、会社の名前も例外の内容も残していません。PDFを作る処理に書き間違いがあると全社分が失敗しますが、出力からは原因が分かりません。会社の名前と例外のクラス、メッセージを記録し、失敗した会社の一覧を最後に表示してください。',
    },
    {
      line: 36,
      label: '提案',
      text: 'eq は 18000 と 18000.0 を同じ値と判定するので、小数になっていても成功します。eql(18000) なら失敗します。9回では割引されないことと、割引した会社の次に作った請求書に備考が残らないことも確認してください。',
    },
  ],
}

/** 改定が1回だけのときの、料金の選び方 */
export const oneRevision = `def price_on(day)
  day < "2027-04-01" ? 2000 : 2200
end`

const table = `# 1時間の料金。from は、その料金を使い始める日
Price = Data.define(:from, :yen)
PRICES = [
  Price.new(from: "2025-04-01", yen: 2000),
  Price.new(from: "2027-04-01", yen: 2200)
].freeze

# 使った日の料金を返す
def price_on(day)
  started = PRICES.select { |price| price.from <= day }
  started.max_by(&:from).yen
end`

const correction = `Invoice = Data.define(
  :no, :original_no, :company, :month, :yen
)

# 請求書を作り、番号をキーにして保存する
def issue(invoices, company, month, reservations)
  no = invoices.size + 1
  invoices[no] = Invoice.new(
    no:, original_no: nil, company:, month:,
    yen: total(reservations)
  )
end

# 元の請求書を残し、訂正した請求書を新しい番号で加える
def correct(invoices, no, reservations)
  new_no = invoices.size + 1
  invoices[new_no] = invoices.fetch(no).with(
    no: new_no, original_no: no,
    yen: total(reservations)
  )
end

def total(reservations)
  reservations.sum { |r| price_on(r.day) * r.hours }
end`

export const corrections: RubyTask = {
  kind: 'ruby',
  file: 'app/models/invoice.rb',
  start: `# 1時間の料金。4月1日に 2000 から書き換えた
PRICE_PER_HOUR = 2200

Invoice = Data.define(:no, :company, :month, :yen)

# 請求書を作り、番号をキーにして保存する
def issue(invoices, company, month, reservations)
  no = invoices.size + 1
  yen = total(reservations)
  invoices[no] =
    Invoice.new(no:, company:, month:, yen:)
end

# 番号が no の請求書を、直した予約で作り直す
def correct(invoices, no, reservations)
  yen = total(reservations)
  invoices[no] = invoices.fetch(no).with(yen:)
end

def total(reservations)
  reservations.sum { |r| PRICE_PER_HOUR * r.hours }
end`,
  support: {
    file: '予約の代わりのコード',
    code: `# 会議室を使う日と、時間数
Reservation = Data.define(:day, :hours)`,
  },
  spec: {
    file: 'spec/models/invoice_spec.rb',
    code: `RSpec.describe "料金の改定と請求書の訂正" do
  # みどり商事の3月の予約。12日の時間数を渡す
  def march(hours)
    [
      Reservation.new("2027-03-05", 6),
      Reservation.new("2027-03-12", hours),
      Reservation.new("2027-03-31", 4)
    ]
  end

  let(:invoices) { {} }

  before do
    issue(invoices, "みどり商事", "3月", march(5))
    issue(invoices, "鈴木設計", "3月",
          [Reservation.new("2027-03-18", 4)])
  end

  it "3月31日までの分は、1時間2,000円で計算する" do
    expect(invoices[1].yen).to eq(30000)
  end

  it "4月1日からの分は、1時間2,200円で計算する" do
    april = [Reservation.new("2027-04-01", 3)]
    issue(invoices, "鈴木設計", "4月", april)
    expect(invoices[3].yen).to eq(6600)
  end

  it "訂正しても、渡した請求書は変わらない" do
    before = invoices[1]
    correct(invoices, 1, march(4))
    expect(invoices[1]).to eq(before)
  end

  it "訂正した請求書を、新しい番号で加える" do
    correct(invoices, 1, march(4))
    yen = invoices.transform_values(&:yen)
    expect(yen).to eq(
      { 1 => 30000, 2 => 8000, 3 => 28000 }
    )
  end

  it "訂正した請求書から、元の番号と会社が分かる" do
    correct(invoices, 1, march(4))
    corrected = invoices.values.last
    expect(corrected).to have_attributes(
      original_no: 1, company: "みどり商事",
      month: "3月"
    )
  end
end`,
  },
  answer: table + '\n\n' + correction,
  others: [oneRevision + '\n\n' + correction],
}

/** 訂正した請求書を渡す前に調べたこと */
export const survey = [
  ['みどり商事の支払い', '4月2日（金）に、30,000円が振り込まれた'],
  [
    '4月に作り直した、ほかの請求書',
    '青空塾の3月分。4月2日に宛名を直して作り直し、そのまま渡した。最初の請求書は26,000円、渡した請求書は28,600円。支払いはまだない',
  ],
  ['3月のうちに申し込んだ、4月からの予約', '18件。申し込んだ人に送った確認メールに「1時間2,000円」と書いてある'],
  ['4月分の請求書を作る日', '4月30日（金）'],
]
