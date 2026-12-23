require_relative "../member_setup"
require_relative "roster_controller"

# 第12〜17章のテストでは、例外をそのままテストに返す。ここではRailsが例外から作るHTTPレスポンスも調べる。
MemberApp.env_config["action_dispatch.show_exceptions"] = :all
MemberApp.env_config["action_dispatch.show_detailed_exceptions"] = false

# 第15章で青木さんが申し込み直した直後の状態を作る。変数の値を記録するのは架空の名簿だけ。
password = SecureRandom.hex(20)
%w[ito aoki host other].each_with_index do |name, i|
  Account.create!(id: i+1, email: "#{name}@example.test", password: password)
end
[7, 8].each do |id|
  Event.create!(id: id, organizer_id: id-4, capacity: 2, closes_at: 1.day.from_now)
end
[[7, 2, "青木 葵", "cancelled"], [7, 1, "伊藤", "confirmed"],
 [7, 2, "青木 葵", "confirmed"], [8, 1, "伊藤", "confirmed"]].each_with_index do |(event, account, name, status), i|
  Reservation.create!(id: i+1, event_id: event, account_id: account, name: name, status: status)
end

class Capture
  attr_reader :steps, :frames, :error

  def initialize
    @steps, @frames = [], []
    files = %w[roster_controller.rb roster.rb].map { |file| File.join(__dir__, file) }
    @trace = TracePoint.new(:line, :raise) do |point|
      next unless files.include?(point.path)
      file = File.basename(point.path)
      line = point.lineno
      bindings = point.binding
      if point.event == :raise
        exception = point.raised_exception
        next unless exception.is_a?(KeyError)
        @error = exception.class.name
        @frames = exception.backtrace_locations.filter_map do |location|
          path = File.basename(location.path)
          next unless %w[roster.rb roster_controller.rb].include?(path)
          {file: path, line: location.lineno, method: location.label}
        end
        next
      end
      next if @steps.last&.values_at(:file, :line) == [file, line]
      code = File.readlines(point.path)[line-1].strip
      # :line イベントは行を実行する直前に発生する。まだ代入されていない変数は記録しない。
      keys = case code
             when /^event =/ then []
             when /^rows =/ then [:number]
             when /^return render/ then [:rows]
             when /^index.fetch/ then [:number, :index]
             when /^return head/ then [:name]
             else next
             end
      values = keys.flat_map do |key|
        value = bindings.local_variable_get(key)
        if key == :index
          names = [["index.keys", value.keys.inspect, "Array"]]
          number = bindings.local_variable_get(:number)
          if %w[2 3].include?(number)
            position = number == "3" ? "last" : "first"
            example = value.keys.public_send(position)
            names << ["index.keys.#{position}", example.inspect, example.class.name]
          end
          names
        else
          [[key.to_s, value.inspect, value.class.name]]
        end
      end
      @steps << {file:, line:, code:, values:}
    end
  end

  def call(&block)
    @trace.enable(&block)
  end
end

def pluck_trace(mode)
  log = []
  query = Event.find(7).reservations.confirmed.order(:id)
  listener = ->(*args) do
    sql = args.last[:sql]
    log << sql.delete('`') if sql.match?(/SELECT .* FROM .reservations./)
  end
  before = 0
  result = nil
  ActiveSupport::Notifications.subscribed(listener, "sql.active_record") do
    receiver = case mode
               when :array then query.to_a
               when :loaded then query.load
               else query
               end
    before = log.length
    method = receiver.method(:pluck)
    file, line = method.source_location
    gem_name = file.split("/").find { |p| p.match?(/\Aactive(record|support)-\d/) }
    # 使用中のバージョンのRailsのソースから、pluckが実際に実行した行だけを抜き出す。
    calls = []
    branches = []
    trace = TracePoint.new(:call, :line) do |point|
      next unless point.method_id == :pluck
      if point.event == :call
        calls << point.defined_class.name
      elsif point.path == file
        source = File.readlines(file)[point.lineno-1].strip
        if source.match?(/^(if loaded\?|result = records\.pluck|relation\.select_values =|if keys\.many\?|map \{ \|element\| keys\.map)/)
          branches << [point.lineno, source]
        end
      end
    end
    rows = trace.enable { receiver.pluck(:id, :name) }
    result = {mode:, receiver: receiver.class.name, owner: method.owner.name,
              gem: gem_name, file: file.split("/lib/").last, line:,
              code: File.readlines(file)[line-1].strip,
              rows:, calls:, branches: branches.uniq}
  end
  result.merge(before: log.take(before), during: log.drop(before))
end

data = {ruby: RUBY_VERSION, rails: Rails.version, mysql: ActiveRecord::Base.lease_connection.select_value("SELECT VERSION()"),
        rspec: RSpec::Core::Version::STRING, cases: [], pluck: []}

RSpec.describe "名簿の番号検索", order: :defined do
  def login(role, password)
    client = ActionDispatch::Integration::Session.new(MemberApp)
    client.https!
    client.get "/form"
    client.post "/login", params: {email: "#{role}@example.test", password:, authenticity_token: client.response.body}
    expect(client.response.status).to eq(204)
    client
  end

  %w[before after].each do |version|
    it "#{version} 一覧と番号検索、別の主催者からのアクセスを同じ名簿で比較する" do
      MemberApp.routes.draw do
        get "/form", to: "logins#form"
        post "/login", to: "logins#create"
        get "/events/:event_id/roster", to: version == "before" ? "roster#show" : "fixed_roster#show"
      end
      %w[host other].each do |role|
        client = login(role, password)
        [nil, "2", "3", "1", "4", "2x"].each do |number|
          path = "/events/7/roster" + (number ? "?number=#{number}" : "")
          trace = Capture.new
          trace.call { client.get path }
          status = client.response.status
          body = status == 200 ? JSON.parse(client.response.body) : nil
          if role == "other"
            expect(status).to eq(404)
            expect(trace.steps.size).to eq(1)
          elsif !number
            expect(status).to eq(200)
            expect(body).to eq([[2,"伊藤"],[3,"青木 葵"]])
          elsif version == "before"
            expect(status).to eq(500)
            expect(trace.error).to eq("KeyError")
            expect(trace.frames.map { |f| f[:method] }).to eq(["Hash#fetch", "Roster#find_name", "RosterController#show"])
          elsif %w[2 3].include?(number)
            expect(status).to eq(200)
            expect(body).to eq("name" => number == "2" ? "伊藤" : "青木 葵")
          else
            expect(status).to eq(404)
          end
          expect(client.response.body).not_to match(/伊藤|青木|KeyError/) unless status == 200
          data[:cases] << {version:, role:, number:, path:, status:, body:, steps: trace.steps, error: trace.error, frames: trace.frames}
        end
      end
    end
  end

  it "整数の2を渡すテストだけでは、修正前の不具合を見つけられない" do
    expect(Roster.new.find_name([[2, "伊藤"]], 2)).to eq("伊藤")
    expect { Roster.new.find_name([[2, "伊藤"]], "2") }.to raise_error(KeyError)
    expect(FixedRoster.new.find_name([[2, "伊藤"]], "2")).to eq("伊藤")
  end

  it "呼び出されたpluckの定義と、SQLを発行したタイミングを記録する" do
    query, array, loaded = ActiveRecord::Base.uncached { %i[query array loaded].map { |mode| pluck_trace(mode) } }
    expect(query[:rows]).to eq([[2,"伊藤"],[3,"青木 葵"]])
    expect(array[:rows]).to eq(query[:rows])
    expect(query[:owner]).to eq("ActiveRecord::Calculations")
    expect(array[:owner]).to eq("Enumerable")
    expect([query, array].map { |r| [r[:before].size, r[:during].size] }).to eq([[0,1],[1,0]])
    expect(loaded[:rows]).to eq(query[:rows])
    expect(loaded[:before].size).to eq(1)
    expect(loaded[:during]).to be_empty
    expect(loaded[:owner]).to eq(query[:owner])
    expect(loaded[:calls]).to eq([query[:owner], array[:owner]])
    expect(query[:calls]).to eq([query[:owner]])
    expect(array[:calls]).to eq([array[:owner]])
    data[:pluck] = [query, array, loaded]
  end

  after(:context) do
    next unless data[:cases].size == 24 && data[:pluck].size == 3
    File.write(ENV.fetch("LAB_RESULTS"), JSON.pretty_generate(data))
  end
end
