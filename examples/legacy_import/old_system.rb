# frozen_string_literal: true

# 前のシステムの代わりに、教材用の3つのCSVと、集計画面に表示される数を作る。
# 乱数の種を固定しているので、毎回同じ内容になる。人の名前と連絡先は架空のもの。
class OldSystem
  FAMILY = %w[安藤 井上 上田 遠藤 大野 加藤 菊地 久保 近藤 斎藤 清水 杉山 高木 千葉 土屋 中野 西村 野口 橋本 平野 福田 松本 宮崎 山口].freeze
  GIVEN = %w[葉月 翼 薫 光 千尋 真琴 優 渚 歩 忍 和希 伊織 晶 泉 要 悠 巡 梓 司 望 昴 円 直 碧].freeze
  WALKS = {2 => ["冬芽の観察会", 500], 3 => ["早春の里山を歩く会", 500], 4 => ["春の野草の観察会", 1000],
           5 => ["野鳥の観察会", 1000], 6 => ["ホタルの観察会", 1500], 7 => ["カブトムシの観察会", 1500],
           9 => ["秋の虫の観察会", 1000], 10 => ["きのこの観察会", 1500], 11 => ["落ち葉の観察会", 1000],
           12 => ["冬鳥の観察会", 500]}.freeze
  UPCOMING = [[2027, 9, 25], [2027, 10, 9], [2027, 10, 23], [2027, 11, 6], [2027, 11, 20], [2027, 12, 4]].map { Date.new(*_1) }.freeze
  COUNTS = {events: 78, members: 412, bookings: 1248}.freeze

  attr_reader :events, :members, :bookings

  def initialize
    @random = Random.new(92)
    make_events
    make_members
    make_bookings
    raise "行数が違います" unless COUNTS.all? { |name, count| public_send(name).size == count }
  end

  # 集計画面に表示される数。CSVの文字ではなく、前のシステムが保存している値から数える。
  def totals(now)
    {events: events.size, upcoming: events.count { |e| e[:date]&.after?(now.to_date) }, members: members.size,
     active: bookings.count { |b| %w[受付 出席 欠席].include?(b[:status]) },
     cancelled: bookings.count { |b| b[:status] == "取消" }, held: bookings.count { |b| b[:status] == "保留" },
     paid: bookings.sum { |b| b[:paid] }}
  end

  def write(dir)
    save(dir, "events", %w[番号 名前 開催日 開始 定員]) { events.map { |e| [e[:no], e[:title], written_day(e[:date]), "9:00", 30] } }
    save(dir, "members", %w[番号 名前 メール 電話番号]) { members.map { |m| m.values_at(:no, :name, :email, :tel) } }
    save(dir, "bookings", %w[番号 観察会 会員 名前 状態 入金額 申込日時 備考]) do
      bookings.map { |b| [*b.values_at(:no, :event, :member, :name, :status), written_yen(b), b[:at].strftime("%Y/%-m/%-d %-H:%M"), b[:note]] }
    end
  end

  # 1週間の間に、申し込み14件、取り消し3件、入金4件があった。
  def one_week_later!
    open = bookings.select { |b| b[:status] == "受付" }
    paid, unpaid = open.partition { |b| b[:paid].positive? }
    paid.last(3).each { |b| b.update(status: "取消", paid: 0) }
    unpaid.last(4).each { |b| b[:paid] = fee(b[:event]) }
    booked = open.group_by { |b| b[:event] }.transform_values { |list| list.map { |b| b[:member] } }
    fresh = @plain.reject { |m| booked.values.flatten.include?(m[:no]) }.sample(14, random: @random)
    fresh.each.with_index { |m, i| book(events[-1 - (i % 6)], m, "受付", at: Time.new(2027, 9, 7 + (i / 3), 9 + i)) }
    number!
  end

  private

  def pick(range) = @random.rand(range)
  def fee(event_no) = events.find { |e| e[:no] == event_no }[:fee]

  def make_events
    months = (Date.new(2020, 7)..Date.new(2027, 7)).select { |d| d.day == 1 && WALKS.key?(d.month) }
    past = months.map { |first| (first..first + 6).find(&:saturday?) + (7 * pick(1..2)) }
    @events = [*past.last(71), nil, *UPCOMING].map.with_index(1) do |date, i|
      title, fee = date ? WALKS[date.month] : ["冬の野鳥の観察会", 500]
      {no: format("E%02d", i), title:, date:, fee:}
    end
  end

  # 2024年の5回だけは、別の担当者が令和で入力した。
  def written_day(date)
    return "未定" unless date
    return date.strftime("%Y/%-m/%-d") unless date.year == 2024 && [4, 5, 6, 9, 10].include?(date.month)

    "令和6年#{date.month}月#{date.day}日"
  end

  # 2025年4月に画面が変わり、入金額の書き方も変わった。
  def written_yen(booking)
    return booking[:paid].to_s if booking[:at] < Time.new(2025, 4)

    "#{booking[:paid].to_s.gsub(/(?<=\d)(?=(\d{3})+\z)/, ",")}円"
  end

  def make_members
    names = FAMILY.product(GIVEN).shuffle(random: @random).map { |f, g| "#{f} #{g}" }
    person = ->(name, email, tel) { {name:, email:, tel:} }
    tel = ->(i) { format("090-0000-%04d", i) }
    known = [person["伊藤", "ito@example.test", tel[1]], person["青木 葵", "aoki@example.test", tel[2]]]
    # 同じ人が、大文字や空白だけ違うメールアドレスでもう一度登録した。
    @twice = Array.new(10) do |i|
      email = i.zero? ? "tanaka@example.test" : format("walker%02d@example.test", i)
      name = i.zero? ? "田中 光" : names.pop
      [email, i.even? ? email.capitalize : "#{email} "].map { |e| person[name, e, tel[10 + i]] }
    end
    # 家族が、同じメールアドレスで1人ずつ登録した。
    @families = [["中村 優", "中村 渚", "nakamura"], ["石川 歩", "石川 望", "ishikawa"], ["藤田 直", "藤田 碧", "fujita"]].map.with_index do |(a, b, mail), i|
      [a, b].map { |name| person[name, "#{mail}@example.test", tel[30 + i]] }
    end
    # 名前と電話番号が同じで、メールアドレスが違う。
    @moved = Array.new(4) do |i|
      name = i.zero? ? "小林 薫" : names.pop
      ["#{%w[kobayashi leaf river stone][i]}@example.test", "#{%w[kaoru leaf river stone][i]}@mail.example.test"].map { |e| person[name, e, tel[40 + i]] }
    end
    @no_mail = Array.new(18) { |i| person[names.pop, nil, tel[50 + i]] }
    single = Array.new(COUNTS[:members] - 2 - 20 - 6 - 8 - 18) { |i| person[names.pop, format("member%03d@example.test", i + 1), tel[100 + i]] }
    @plain = known + single
    rows = (known + single.take(180) + @twice.map(&:first) + @families.map(&:first) + @moved.map(&:first) + @no_mail +
            single.drop(180) + @twice.map(&:last) + @families.map(&:last) + @moved.map(&:last))
    # 退会した2人の番号は、欠番になっている。
    numbers = (1..(rows.size + 2)).to_a - [57, 203]
    @members = rows.each.with_index { |m, i| m[:no] = format("M%03d", numbers[i]) }
  end

  def make_bookings
    @bookings = []
    past, coming = events.select { |e| e[:date] }.partition { |e| e[:date] < Date.new(2027, 8) }
    walkers = @plain + @twice + @families.map(&:first) + @moved
    special = 43 + 2 + 8 + 5 + 2 + 4
    room = COUNTS[:bookings] - special - 96
    sizes = past.map { pick(12..19) }
    sizes[pick(0...sizes.size)] += room <=> sizes.sum until sizes.sum == room
    past.zip(sizes) { |event, size| walkers.sample(size, random: @random).each { |w| book(event, w, visit) } }
    coming.each { |event| walkers.sample(16, random: @random).each { |w| book(event, w, pick(0..15).zero? ? "取消" : "受付") } }

    43.times { |i| book(past[(i * 5) % past.size], @no_mail[i % 18], visit) }
    [0, 3].each { |i| book(coming[i], @no_mail[i], "受付") }
    8.times { |i| book(i < 7 ? past[60 + i] : coming[1], @families[i % 3].last, i < 7 ? "出席" : "受付") }
    5.times { |i| book(past[10 + i], {no: i < 3 ? "M057" : "M203", name: "（退会）"}, "出席") }
    [2, 4].each { |i| book(coming[i], @plain[200 + i], "保留") }
    # 同じ人が、2つの会員番号で同じ観察会に申し込んだ。
    [[past[64], @twice[0]], [coming[5], @twice[1]]].each do |event, rows|
      bookings.reject! { |b| b[:event] == event[:no] && rows.any? { |r| r[:no] == b[:member] } }
      rows.each { |r| book(event, r, event == coming[5] ? "受付" : "出席") }
    end
    # 上で入れ替えて減った分を追加する。
    until bookings.size >= COUNTS[:bookings]
      event = past.sample(random: @random)
      guest = @plain.sample(random: @random)
      book(event, guest, "出席") unless bookings.any? { |b| b[:event] == event[:no] && b[:member] == guest[:no] }
    end
    number!
  end

  def visit = {0 => "取消", 1 => "欠席"}.fetch(pick(0..15), "出席")

  # 2行ある人は、2024年までは1行目、その後は2行目の番号で申し込んでいる。
  def book(event, member, status, at: nil)
    member = member[event[:date].year > 2024 ? 1 : 0] if member.is_a?(Array)
    last = [event[:date] - 2, Date.new(2027, 7, 31)].min
    at ||= (last - pick(1..24)).to_time + (pick(7..21) * 3600) + (pick(0..59) * 60)
    paid = {"取消" => 0, "保留" => 0, "受付" => pick(0..9) < 7 ? event[:fee] : 0}.fetch(status, event[:fee])
    note = ["双眼鏡を借りたい", "子ども1人と参加します"].sample(random: @random) if pick(0..11).zero?
    bookings << {event: event[:no], member: member[:no], name: member[:name], status:, paid:, at:, note:}
  end

  # 予約番号は、申し込んだ順に付いている。
  def number!
    bookings.sort_by! { |b| [b[:at], b[:event], b[:member]] }
    bookings.reject { |b| b[:no] }.each.with_index(bookings.count { |b| b[:no] } + 1) { |b, i| b[:no] = format("R%04d", i) }
  end

  def save(dir, name, headers)
    CSV.open(File.join(dir, "#{name}.csv"), "w") { |csv| [headers, *yield].each { |row| csv << row } }
  end
end
