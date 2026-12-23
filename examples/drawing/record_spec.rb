require "active_record"

# 通常のRailsアプリでは起動時に有効になる。日時を取得するときに、設定したタイムゾーンへ変換する。
ActiveRecord::Base.time_zone_aware_attributes = true
require_relative "../member_setup"

# ステータスコードも調べるため、このテストでは例外をHTTPレスポンスに変換する。
MemberApp.env_config["action_dispatch.show_exceptions"] = :all
MemberApp.env_config["action_dispatch.show_detailed_exceptions"] = false
MemberApp.routes.draw do
  get "/form", to: "logins#form"
  post "/login", to: "logins#create"
  get "/events/:event_id/roster", to: "roster#show"
end

password = SecureRandom.hex(20)
%w[ito aoki host other].each_with_index do |name, i|
  Account.create!(id: i+1, email: "#{name}@example.test", password: password)
end
closing = Time.zone.local(2027, 8, 20, 18)
[7, 8].each { |id| Event.create!(id: id, organizer_id: id-4, capacity: 2, closes_at: closing) }
[[7, 2, "青木 葵", "cancelled"], [7, 1, "伊藤", "confirmed"],
 [7, 2, "青木 葵", "confirmed"], [8, 1, "伊藤", "confirmed"]].each_with_index do |(event, account, name, status), i|
  Reservation.create!(id: i+1, event_id: event, account_id: account, name: name, status: status)
end

APP = File.join(RECORDING_ROOT, "app")
CONTROLLER = File.join(APP, "controllers/roster_controller.rb")
FileUtils.mkdir_p(File.dirname(CONTROLLER))
SOURCE = File.read(File.join(__dir__, "roster_controller.rb"))
VIEW = File.read(File.join(__dir__, "views/show.html.erb"))
PARTIAL = File.read(File.join(__dir__, "views/_reservation.html.erb"))

def view_source(count, place)
  return VIEW if count == "none"
  line = "<p>予約は<%= @reservations.#{count} %>人です。</p>\n"
  place == "before" ? VIEW.sub("<ol>\n", line + "<ol>\n") : VIEW + line
end

# アプリのファイルで実行した行とSQLを順に記録する。同じ行が続くときは1回だけ記録する。
class Timeline
  attr_reader :events

  def initialize(files)
    @events = []
    @files = files
    @lines = files.keys.to_h { |path| [path, File.readlines(path, chomp: true)] }
    @trace = TracePoint.new(:line) do |tp|
      name = files[tp.path] or next
      code = @lines[tp.path][tp.lineno-1].to_s.strip
      # ERBの最後の行を過ぎたら、次の1人分を新しい処理として記録する。
      next @last = nil if code.empty?
      next if @last == [name, tp.lineno] || (name == "controller" && !code.start_with?("@"))
      @last = [name, tp.lineno]
      event = {at: "line", file: name, line: tp.lineno, code:}
      event[:name] = tp.binding.local_variable_get(:local_assigns)[:reservation].name if name == "partial"
      @events << event
    end
  end

  def watch
    sql = ->(*, data) do
      text = data[:sql].delete("`")
      next unless text.match?(/ FROM reservations /)
      @events << {at: "sql", sql: fill(text, data[:type_casted_binds]), rows: data[:row_count]}
    end
    collection = ->(*, data) { @events << {at: "rendered", count: data[:count]} }
    ActiveSupport::Notifications.subscribed(sql, "sql.active_record") do
      ActiveSupport::Notifications.subscribed(collection, "render_collection.action_view") do
        @trace.enable { yield }
      end
    end
  end

  private

  def fill(text, binds)
    values = (binds.respond_to?(:call) ? binds.call : binds).to_a.dup
    text.gsub("?") { ActiveRecord::Base.connection.quote(values.shift) }
  end
end

data = {ruby: RUBY_VERSION, rails: Rails.version, rspec: RSpec::Core::Version::STRING,
        mysql: ActiveRecord::Base.lease_connection.select_value("SELECT VERSION()"),
        pages: [], casts: [], templates: []}

RSpec.describe "名簿を表示するまで", order: :defined do
  def login(role, password)
    client = ActionDispatch::Integration::Session.new(MemberApp)
    client.https!
    client.get "/form"
    client.post "/login", params: {email: "#{role}@example.test", password:, authenticity_token: client.response.body}
    expect(client.response.status).to eq(204)
    client
  end

  def install(views, controller = SOURCE)
    dir = Dir.mktmpdir("views-", RECORDING_ROOT)
    views.each do |path, text|
      file = File.join(dir, path)
      FileUtils.mkdir_p(File.dirname(file))
      File.write(file, text)
    end
    File.write(CONTROLLER, controller)
    RosterController.remove_method(:show) if defined?(RosterController) && RosterController.method_defined?(:show, false)
    load CONTROLLER
    RosterController.view_paths = [dir]
    dir
  end

  [false, true].each do |early|
    [%w[none before], *%w[size count length].product(%w[before after])].each do |count, place|
      it "人数=#{count} 位置=#{place} 先に読み込む=#{early}" do
        controller = early ? SOURCE.sub("order(:id)", "order(:id).load") : SOURCE
        view = view_source(count, place)
        dir = install({"roster/show.html.erb" => view, "roster/_reservation.html.erb" => PARTIAL}, controller)
        files = {CONTROLLER => "controller", File.join(dir, "roster/show.html.erb") => "view",
                 File.join(dir, "roster/_reservation.html.erb") => "partial"}
        client = login("host", password)
        timeline = Timeline.new(files)
        timeline.watch { client.get "/events/7/roster" }
        expect(client.response.status).to eq(200)
        body = client.response.body.force_encoding("UTF-8")
        expect(body.scan("<li>").size).to eq(2)
        expect(body).to include("予約は2人です。") unless count == "none"
        data[:pages] << {count:, place:, early:, view:, events: timeline.events, body:}
      end
    end
  end

  it "検索に渡した値と、取得した値の型を調べる" do
    ["7", "007", "7x", "past", "", nil, 7].each do |value|
      sql = Event.where(id: value).to_sql.delete("`")
      data[:casts] << {input: value.inspect, klass: value.class.name, sql:,
                       found: Event.where(id: value).pluck(:id)}
    end
    event = Event.find(7)
    raw = ActiveRecord::Base.lease_connection.select_one("SELECT id, CAST(closes_at AS CHAR) AS closes_at FROM events WHERE id = 7")
    data[:columns] = Event.columns_hash.slice("id", "closes_at").map do |name, column|
      value = event.public_send(name)
      {name:, sql_type: column.sql_type, stored: raw[name].to_s, value: value.to_s, klass: value.class.name, type: Event.type_for_attribute(name).class.name}
    end
    data[:unknown] = Event.where(closes_at: "明日").to_sql.delete("`")
  end

  # ビューの保存場所とリクエストの形式を変え、実際に使われたファイルとレスポンスを比べる。
  [[true, true], [true, false], [false, true], [false, false]].each do |own, parent|
    %w[html json].each do |format|
      it "自分のビュー=#{own} 親のビュー=#{parent} 形式=#{format}" do
        views = {"unused.txt" => ""}
        views["roster/show.html.erb"] = "名簿用のビュー" if own
        views["member/show.html.erb"] = "共通のビュー" if parent
        dir = install(views)
        client = login("host", password)
        errors, chosen = [], []
        trace = TracePoint.new(:raise) { |tp| errors << tp.raised_exception if tp.raised_exception.is_a?(ActionController::ActionControllerError) }
        listen = ->(*, payload) { chosen << payload[:identifier].delete_prefix(dir + "/") }
        ActiveSupport::Notifications.subscribed(listen, "render_template.action_view") do
          trace.enable { client.get "/events/7/roster" + (format == "json" ? ".json" : "") }
        end
        data[:templates] << {own:, parent:, format:, status: client.response.status, chosen: chosen.first,
                             error: errors.first&.class&.name, message: errors.first&.message&.lines&.first&.strip}
      end
    end
  end

  it "ビューを探すディレクトリの順番を記録する" do
    data[:prefixes] = RosterController._prefixes
    expect(data[:prefixes]).to eq(%w[roster member])
  end

  it "開発環境と同じ設定で、SQLを発行した行をログに出力する" do
    dir = install({"roster/show.html.erb" => VIEW, "roster/_reservation.html.erb" => PARTIAL})
    client = login("host", password)
    cleaner = Rails::BacktraceCleaner.new
    cleaner.add_filter { |line| line.sub("#{File.basename(dir)}/", "app/views/") }
    log = StringIO.new
    before = [ActiveRecord.verbose_query_logs, ActiveRecord::LogSubscriber.backtrace_cleaner, ActiveRecord::Base.logger]
    begin
      ActiveRecord.verbose_query_logs = true
      ActiveRecord::LogSubscriber.backtrace_cleaner = cleaner
      ActiveRecord::Base.logger = Logger.new(log, formatter: ->(*, text) { text+"\n" })
      client.get "/events/7/roster"
    ensure
      ActiveRecord.verbose_query_logs, ActiveRecord::LogSubscriber.backtrace_cleaner, ActiveRecord::Base.logger = before
    end
    # 所要時間と文字の色は実行するたびに変わるので省く。
    lines = log.string.gsub(/\e\[\d+m/, "").delete("`").gsub(/ \(\d+\.\d+ms\)/, "").lines(chomp: true).map(&:strip)
    at = lines.index { |line| line.start_with?("Reservation Load") }
    data[:source] = lines[at, 2]
    expect(data[:source].last).to eq("↳ app/views/roster/show.html.erb:3")
  end

  it "コンソールで表示する場合と、件数を制限した場合のSQLを記録する" do
    query = Event.find(7).reservations.confirmed.order(:id)
    sql = ->(&work) do
      sent = []
      listen = ->(*, payload) { sent << payload[:sql].delete("`") }
      ActiveSupport::Notifications.subscribed(listen, "sql.active_record", &work)
      sent
    end
    data[:inspect] = sql.call { query.inspect }
    expect(query).not_to be_loaded
    page = query.limit(1)
    data[:limited] = {size: page.size, count: query.count, sql: sql.call { page.size }}
    expect(data[:limited]).to include(size: 1, count: 2)
  end

  after(:context) do
    next unless self.class.examples.all? { |e| e.execution_result.status == :passed }
    next unless data[:pages].size == 14 && data[:templates].size == 8 && data[:prefixes] && data[:source] && data[:limited]
    File.write(File.join(__dir__, "records.json"), JSON.pretty_generate(data)+"\n")
  end
end
