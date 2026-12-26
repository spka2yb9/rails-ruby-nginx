# frozen_string_literal: true

require "open3"
require_relative "setup"
require_relative "lists"

ApplicationController.prepend_view_path File.join(__dir__, "views")
EventsApp.routes.draw do
  resources :events, only: :show
  %w[plain each together whole final].each { |way| get "/#{way}/events", to: "lists/#{way}#index" }
end
create_tables
fill

RECORDS = {}
RSpec.configure do |config|
  config.include ActiveSupport::Testing::TimeHelpers
  config.after { travel_back }
  config.after(:suite) do
    if RSpec.world.filtered_examples.values.flatten.all? { |e| e.execution_result.status == :passed }
      File.write("#{__dir__}/records.json", JSON.pretty_generate(RECORDS) + "\n")
    end
  end
end

# 変更ごとの、変わるイベントと変え方。読み取る場所は、カードのうち変わる部分。
CHANGES = {
  none: {at: "17:00:00", event: 7, part: %r{<a [^>]*>(.*?)</a>}, run: -> {}, undo: -> {}},
  title: {at: "17:00:00", event: 7, part: %r{<a [^>]*>(.*?)</a>},
          run: -> { Event.find(7).update!(title: "夏の星を見る会") }, undo: -> { Event.where(id: 7).update_all(title: TITLES[1]) }},
  guide: {at: "17:00:00", event: 3, part: /解説員 (.*?)</,
          run: -> { Guide.find(5).update!(name: "渡邊") }, undo: -> { Guide.where(id: 5).update_all(name: "渡辺") }},
  deadline: {at: "17:59:50", event: 1, part: %r{<strong>(.*?)</strong>}, run: -> {}, undo: -> {}}
}.freeze
WAYS = %w[plain each together whole final].freeze

RSpec.describe "イベントの一覧" do
  let(:http) { ActionDispatch::Integration::Session.new(Rails.application) }
  def open_list(way)
    DRAWN.clear
    _, seen = watch { http.get("/#{way}/events") }
    raise http.response.body unless http.response.status == 200
    seen.except(:exception).merge(drawn: DRAWN.uniq.sort)
  end
  def shown(change) = http.response.body.split("<article").find { |c| c.include?("/events/#{change[:event]}\"") }[change[:part], 1]

  it "保存のしかたと、前に開いてからの変更によって、描画する枚数と表示が変わる" do
    RECORDS[:lists] = WAYS.to_h do |way|
      Guide.after_update { events.touch_all } if way == "final"
      [way, CHANGES.transform_values do |change|
        runs = Array.new(9) do
          Rails.cache.clear
          Event.update_all(updated_at: OPENS_AT - 9.days)
          first = Time.zone.parse("2027-07-10 #{change[:at]}")
          travel_to(first)
          open_list(way)
          travel_to(first + 10)
          change[:run].call
          travel_to(first + 20)
          seen = open_list(way)
          now = shown(change)
          open_list("plain")
          actual = shown(change)
          travel_to(first + 80)
          open_list(way)
          later = shown(change)
          open_list("plain")
          change[:undo].call
          seen.merge(shown: now, actual:, later: [later, shown(change)].uniq)
        end
        last = runs.last(5)
        last.last.merge(milliseconds: last.map { |r| r[:milliseconds] }.sort[2].round(1))
      end]
    end
    drawn = RECORDS[:lists].transform_values { |r| r.values.map { |c| c[:drawn].size } }
    expect(drawn).to eq("plain" => [60] * 4, "each" => [0, 1, 0, 0], "together" => [0, 1, 0, 0], "whole" => [0, 1, 0, 0], "final" => [0, 1, 6, 0])
    wrong = RECORDS[:lists].transform_values { |r| r.filter_map { |name, c| name if c[:shown] != c[:actual] } }
    expect(wrong).to eq("plain" => [], "each" => %i[guide deadline], "together" => %i[guide deadline], "whole" => %i[guide deadline], "final" => %i[deadline])
    # 締め切りの70秒後。どの書き方でも正しければ、値は1つだけになる。
    expect(RECORDS[:lists].transform_values { |r| r[:deadline][:later].size }).to eq("plain" => 1, "each" => 2, "together" => 2, "whole" => 2, "final" => 1)
    expect(RECORDS[:lists].transform_values { |r| r[:none].values_at(:sql, :reads) }).to eq("plain" => [3, 0], "each" => [3, 60], "together" => [1, 1], "whole" => [1, 1], "final" => [1, 1])
  end

  it "キーには、ビューのダイジェストとイベントが入る" do
    travel_to(OPENS_AT)
    Rails.cache.clear
    %w[together final].each { |way| open_list(way) }
    keys = Rails.cache.redis.with { |r| r.keys("views/*") }
    pattern = %r{\Aviews/lists/together/_card:(\h{32,64})/events/7(/true)?\z}
    expect(keys.grep(pattern).size).to eq(2)
    RECORDS[:key] = {digest: keys.filter_map { |k| k[pattern, 1] }.uniq.sole, version: Event.find(7).cache_version}
    # 条件に現在時刻を使うと、開くたびに一覧のキーが変わる。
    RECORDS[:relation_keys] = {now: -> { Event.where(starts_at: Time.current..) }, day: -> { Event.where(starts_at: Time.current.beginning_of_day..) }}.transform_values do |events|
      Array.new(2) { |i| travel_to(OPENS_AT + i); events.call.cache_key }
    end
    expect(RECORDS[:relation_keys].transform_values { |k| k.uniq.size }).to eq(now: 2, day: 1)
  end

  it "uncacheable! を呼ぶと、cacheの中では例外が発生する" do
    view = ActionView::Base.with_empty_template_cache.with_view_paths([], {}, ApplicationController.new.tap { |c| c.request = ActionDispatch::TestRequest.create })
    RECORDS[:uncacheable] = {inside: (view.cache("top") { view.uncacheable! } rescue "#{$!.class}: #{$!.message}"), outside: view.uncacheable!}
    expect(RECORDS[:uncacheable]).to eq(inside: "ActionView::Helpers::CacheHelper::UncacheableFragmentError: can't be fragment cached", outside: nil)
  end
end

# 新旧のバージョンを別のプロセスで動かし、同じRedisとMySQLを使わせる。
class Server
  def initialize(name)
    @in, @out, @wait = Open3.popen2({"RAILS_LOG_FILE" => nil}, "ruby", "#{__dir__}/versions/app.rb", name)
  end
  def open(at, path)
    @in.puts JSON.generate([at, path])
    JSON.parse(@out.gets || raise("プロセスが終了しました"), symbolize_names: true)
  end
  def stop
    @in.close
    @wait.value
  end
end

RSpec.describe "新旧のバージョンが同じキャッシュを使う" do
  # 0秒と80秒は変更前のapp02、10秒と70秒は変更後のapp01が開く。
  def turns(old, new, old_path, new_path = old_path)
    [[0, old, old_path], [10, new, new_path], [70, new, new_path], [80, old, old_path]].map do |at, server, path|
      {at:, server: server == old ? "app02" : "app01"}.merge(server.open(at, path))
    end
  end

  it "値の形、ビュー、ヘルパーを変えたときの表示を比べる" do
    old, seats, template, helper, noted = %w[old seats template helper noted].map { |name| Server.new(name) }
    Reservation.insert_all!(Array.new(299) { |i| {event_id: 1, account_id: 1, name: "参加者#{i + 1}", created_at: OPENS_AT - 1.day} })
    RECORDS[:versions] = {
      shape: [seats, "/seats?shape=Number", "/seats?shape=WithTime"], versioned: [seats, "/seats?shape=Number", "/seats?shape=Versioned"],
      template: [template, "/index"], helper: [helper, "/index"], noted: [noted, "/index"]
    }.transform_values do |new, *paths|
      Rails.cache.clear
      turns(old, new, *paths)
    end
    # イベントのオブジェクトを保存した後で、会場のカラムを追加する。
    Reservation.insert_all!([[2, 3], [3, 2]].flat_map { |id, n| Array.new(n) { {event_id: id, account_id: 1, name: "参加者", created_at: OPENS_AT} } })
    Rails.cache.clear
    before = %w[Records Ids].to_h { |shape| [shape, old.open(0, "/popular?shape=#{shape}")] }
    DB.add_column :events, :venue, :string, null: false, default: "多目的広場"
    venue = Server.new("venue")
    RECORDS[:objects] = before.to_h { |shape, seen| [shape, {before: seen, after: venue.open(600, "/popular?shape=#{shape}")}] }
    expect([old, seats, template, helper, noted, venue].map { |s| s.stop.success? }).to all(be true)
    expect(RECORDS[:versions].transform_values { |r| r.map { |t| t[:status] } }).to eq(
      shape: [200, 500, 200, 500], versioned: [200] * 4, template: [200] * 4, helper: [200] * 4, noted: [200] * 4
    )
    expect(RECORDS[:versions].slice(:template, :helper, :noted).transform_values { |r| r.map { |t| t[:drawn] } }).to eq(template: [60, 60, 0, 0], helper: [60, 0, 0, 0], noted: [60, 60, 0, 0])
    expect(RECORDS[:objects].transform_values { |r| r[:after][:error]&.first }).to eq("Records" => "ActionView::Template::Error", "Ids" => nil)
  end
end
