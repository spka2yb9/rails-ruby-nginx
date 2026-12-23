# frozen_string_literal: true

require_relative "../measure_app/app"
require "action_dispatch/testing/integration"
EventsApp.initialize!
%w[controllers names roster request_trace sampler].each { require_relative _1 }
ApplicationController.prepend_view_path File.join(__dir__, "views")
EventsApp.routes.draw do
  post "/login/:id", to: "logins#create"
  post "/events/:event_id/reservations", to: "reservations#create"
  get "/events/:event_id/roster", to: "rosters#show"
end
RosterMarks = PairwiseRoster
LabTables.create
LabTables.fill(members: 330)

def clock(id = Process::CLOCK_MONOTONIC) = Process.clock_gettime(id)
def ms(seconds) = (seconds * 1000).round(1)
def people(ids, event_id, names)
  now = Time.current
  Reservation.insert_all!(ids.zip(names).map { |id, name| {event_id:, account_id: id, name:, created_at: now} })
end
def browser(id) = ActionDispatch::Integration::Session.new(Rails.application).tap { |s| s.host = "events.example.com"; s.post "/login/#{id}" }

data = {ruby: RUBY_VERSION, rails: Rails.version, mysql: Event.connection.select_value("SELECT VERSION()"), yjit: RubyVM::YJIT.enabled?}

RSpec.describe "遅い処理を特定する", order: :defined do
  before(:all) do
    # 7人が申し込むと、ちょうど300人になる。
    @names = lab_names(300)
    people(2..294, 12, @names.last(293))
  end

  it "8件のリクエストのログとトレースを記録する" do
    host = browser(1)
    guests = (295..302).map { browser(_1) }
    # 計測の前に1回ずつ実行し、最初の1回だけに必要な処理を済ませる。
    Event.insert!({id: 99, organizer_id: 1, title: "準備", capacity: 9, closes_at: 1.year.from_now, created_at: Time.current, updated_at: Time.current})
    guests.last.post "/events/99/reservations", params: {name: "準備"}
    host.get "/events/99/roster"
    Array.new(3) { ActiveRecord::Base.connection_pool.checkout.tap { |c| c.execute("SELECT 1") } }.each { ActiveRecord::Base.connection_pool.checkin(_1) }
    log = ENV.fetch("RAILS_LOG_FILE")
    ids = %w[5f3a91c2 8be04d17 c27790ae 1d64ef03 e07b25d4 41d8a6f9 b3925c70 9a4e61f8]
    asks = ids.each_with_index.map do |id, i|
      File.truncate(log, 0)
      holder = nil
      if i == 4
        ready = Queue.new
        # 名簿の取り込みが、イベントの行をロックしたまま400ミリ秒ほど続く場面
        holder = Thread.new { Event.transaction { Event.lock.find(12); ready << true; sleep 0.42 } }
        ready.pop
      end
      page = i == 7 ? host : guests[i]
      GC.start
      spans = RequestTrace.record(/\A(process_action|sql|render_\w+|mark_names|redirect_to)\./) do
        if i == 7 then page.get "/events/12/roster", headers: {"X-Request-Id" => id}
        else page.post "/events/12/reservations", params: {name: @names[i]}, headers: {"X-Request-Id" => id}
        end
      end
      holder&.join
      zero = spans.first.from
      {id:, status: page.response.status, lines: File.readlines(log, chomp: true).map { _1.sub(/ for 127.*/, "") },
       spans: spans.map do |s|
         {name: s.name, parent: s.parent, from: ms(s.from - zero), to: ms(s.to - zero),
          detail: s.payload[:sql]&.delete("`")&.gsub(/'\d{4}-\d\d-\d\d [\d:.]+'/, "'2027-07-03 01:15:00'") || s.payload[:identifier]&.then { File.basename(_1) }, rows: s.payload[:row_count]}.compact
       end}
    end
    expect(asks.map { _1[:status] }).to eq([303] * 7 + [200])
    expect(Reservation.where(event_id: 12).count).to eq(300)
    data[:asks] = asks
  end

  def objects_alive = ObjectSpace.count_objects.then { _1[:TOTAL] - _1[:FREE] }
  def tickets(count) = Reservation.where(event_id: 12).order(:id).limit(count).load

  it "経過時間、CPU時間、割り当てたオブジェクトの数を比べる" do
    list = tickets(300)
    expect(PairwiseRoster.new(list).marks).to eq(TalliedRoster.new(list).marks)
    data[:marked] = TalliedRoster.new(list).marks.count { _2 }
    locked = Queue.new
    holder = Thread.new { Event.transaction { Event.lock.find(12); locked << true; sleep 0.4 } }
    locked.pop
    jobs = {
      lock: -> { Event.transaction { Event.lock.find(12) } },
      pairwise: -> { PairwiseRoster.new(list).marks },
      tallied: -> { TalliedRoster.new(list).marks }
    }
    data[:costs] = jobs.to_h do |key, job|
      GC.start
      alive = objects_alive
      before = GC.stat
      from, cpu = clock, clock(Process::CLOCK_THREAD_CPUTIME_ID)
      result = job.call
      cost = {wall: ms(clock - from), cpu: ms(clock(Process::CLOCK_THREAD_CPUTIME_ID) - cpu)}
      after = GC.stat
      GC.start
      kept = objects_alive - alive
      raise "結果が空" if result.nil?
      [key, {**cost, objects: after[:total_allocated_objects] - before[:total_allocated_objects], gc: after[:count] - before[:count], kept:}]
    end
    holder.join
  end

  it "実行中の行をサンプリングする" do
    list = tickets(300)
    data[:samples] = {pairwise: PairwiseRoster, tallied: TalliedRoster}.to_h do |key, roster|
      rounds = key == :pairwise ? 5 : 500
      stacks = sample { rounds.times { roster.new(list).marks } }.compact
      top = ->(stack) { stack.first[/'([^']+)'/, 1] }
      mine = ->(stack) { stack.find { _1.include?("spans/roster.rb") }&.then { |l| l[/:(\d+):/, 1].to_i } }
      [key, {rounds:, total: stacks.size, top: stacks.map(&top).tally.sort_by { -_2 }.first(6), mine: stacks.filter_map(&mine).tally.sort_by { -_2 }.first(6)}]
    end
    data[:source] = File.readlines(File.join(__dir__, "roster.rb"), chomp: true)
  end

  it "同じ条件で30回ずつ計測する" do
    run = ->(roster, list) { GC.start; from = clock; roster.new(list).marks; ((clock - from) * 1000).round(3) }
    data[:rounds] = [30, 300].to_h do |count|
      list = tickets(count)
      # 2つの処理を交互に計測し、途中で条件が変わっても、片方だけに影響しないようにする。
      pairs = Array.new(30) { [run.(PairwiseRoster, list), run.(TalliedRoster, list)] }
      same = Array.new(30) { [run.(TalliedRoster, list), run.(TalliedRoster, list)] }
      [count, {change: pairs.transpose, same: same.transpose}]
    end
    data[:first] = JSON.parse(IO.popen([RbConfig.ruby, File.join(__dir__, "first.rb")], &:read))
  end

  after(:all) { File.write(File.join(__dir__, "records.json"), JSON.pretty_generate(data).gsub(/\[\s+([\d.,\s]+?)\s+\]/) { "[#{$1.split(/,\s*/).join(", ")}]" } + "\n") }
end
