# frozen_string_literal: true

require_relative "../member_setup"

ActiveRecord::Schema.define do
  change_table :events do |t|
    t.string :title, null: false
    t.datetime :starts_at, null: false
    t.datetime :ends_at, null: false
  end
end
Event.reset_column_information
require_relative "period"
require_relative "event"

DAY = Time.zone.local(2027, 8, 21)
# 同じ日のイベント。[イベントID, 名前, 開始, 終了]
EVENTS = [[20, "星図の教室", 10, 12], [21, "天文の写真展", 13, 20], [22, "星の絵本の会", 19.5, 20], [23, "月を撮る会", 21, 22]].freeze
def at(hour) = DAY + hour.hours

data = {ruby: RUBY_VERSION, rails: Rails.version, mysql: Event.lease_connection.select_value("SELECT VERSION()")}
data[:events] = EVENTS.map { |id, title, from, to| {id:, title:, from:, to:} }
stars = Period.new(at(19), at(21))
# 天体観測会と同じ時間に開かれるイベントを探す条件
FINDS = {
  closed: ["Event.where(starts_at: a..b)", -> { Event.where(starts_at: stars.starts_at..stars.ends_at) }],
  open: ["Event.where(starts_at: a...b)", -> { Event.where(starts_at: stars.starts_at...stars.ends_at) }],
  overlap: ["Event.overlapping(Period.new(a, b))", -> { Event.overlapping(stars) }]
}.freeze

RSpec.describe "イベントの時間帯" do
  before(:all) do
    Account.insert!({id: 4, email: "host@example.com", password_digest: "x"})
    [*EVENTS, [7, "夜の天体観測会", 19, 21], [24, "星座を探す会", 19, 21]].each do |id, title, from, to|
      Event.insert!({id:, title:, starts_at: at(from), ends_at: at(to), closes_at: at(from - 25), capacity: 3, organizer_id: 4})
    end
  end

  it "検索の条件で、見つかるイベントが変わる" do
    data[:finds] = FINDS.to_h do |key, (code, find)|
      relation = find.call.where.not(id: [7, 24]).order(:id)
      [key, {code:, sql: find.call.to_sql.delete("`"), ids: relation.pluck(:id)}]
    end
    # 見つかったイベントは、Rubyの Period#overlap? で調べた結果と同じ
    expect(data[:finds][:overlap][:ids]).to eq Event.where(id: 20..23).select { _1.period.overlap?(stars) }.map(&:id)
  end

  it "モデルは id で、Period は値で比べる" do
    a, b = Event.find(7), Event.find(24)
    data[:compare] = [
      "Event.find(7) == Event.find(7)",
      "Event.find(7).equal?(Event.find(7))",
      "Event.find(7) == Event.find(24)",
      "Event.find(7).period == Event.find(24).period",
      "Event.new == Event.new"
    ].map { |code| [code, eval(code)] }
    data[:hours] = a.period.hours
    expect([a, b].group_by(&:period).size).to eq 1
  end

  it "入力の途中の値からは Period を作れない" do
    data[:inputs] = {"終了が空欄" => nil, "開始と終了が逆" => at(17)}.map do |name, ends_at|
      event = Event.new(title: "秋の写真教室", organizer_id: 4, closes_at: at(0), capacity: 6, starts_at: at(19), ends_at:)
      error = begin event.period rescue $! end
      {name:, valid: event.valid?, errors: event.errors.map { [_1.attribute, _1.type] }, period: "#{error.class}: #{error.message}"}
    end
  end

  it "composed_of を使うと、Period を検索の条件に渡せる" do
    model = Class.new(ActiveRecord::Base) do
      self.table_name = "events"
      composed_of :period, mapping: {starts_at: :starts_at, ends_at: :ends_at}, constructor: ->(starts_at, ends_at) { Period.new(starts_at, ends_at) }
    end
    data[:composed] = {ids: model.where(period: stars).order(:id).ids, hours: model.find(7).period.hours}
  end

  it "コードに直接書いた文字列を変えると、Ruby 3.4 は警告を出せる" do
    code = %(label = "双眼鏡"\nlabel << "（貸出中）")
    data[:warning] = IO.popen([RbConfig.ruby, "-W:deprecated", "-e", code], err: %i[child out], &:read).sub("-e:", "options.rb:").strip
  end

  after(:all) { File.write(File.join(__dir__, "records.json"), JSON.pretty_generate(data) + "\n") }
end
