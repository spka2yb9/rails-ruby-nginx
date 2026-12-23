# frozen_string_literal: true

require_relative "setup"

IGNORED = %w[SCHEMA TRANSACTION].freeze
# 実行したSQL、取得した行、作成したモデルを数える
def watch
  sqls, models = [], 0
  seen = lambda do |event|
    if event.name == "instantiation.active_record" then models += event.payload[:record_count]
    elsif !IGNORED.include?(event.payload[:name]) then sqls << event.payload.slice(:sql, :row_count, :cached)
    end
  end
  error = value = nil
  ActiveSupport::Notifications.subscribed(seen, /\A(sql|instantiation)\.active_record\z/) do
    value = yield
  rescue ActiveRecord::StatementInvalid => e
    error = e.message.delete("`")
  end
  {value:, error:, models:, sqls:}
end
def tidy(sql) = sql.delete("`").gsub(/IN \((\d+(?:, \d+){3,})\)/) { "IN (#{$1.split(", ").first(2).join(", ")}, …全#{$1.count(",") + 1}件)" }
# IDだけが違うSQLを1つにまとめる
def shapes(sqls)
  sqls.group_by { |s| tidy(s[:sql]).gsub(/ = \d+/, " = ?") }.map do |sql, all|
    fresh = all.reject { _1[:cached] }
    {sql:, count: fresh.size, cached: all.size - fresh.size, rows: fresh.sum { _1[:row_count].to_i }}
  end
end
def bytes_sent = ActiveRecord::Base.connection.select_rows("SHOW SESSION STATUS LIKE 'Bytes_sent'").dig(0, 1).to_i
# 計測用のSQLによって増える分
QUIET = -> { bytes_sent.then { |b| bytes_sent - b } }

data = {ruby: RUBY_VERSION, rails: Rails.version, mysql: Event.connection.select_value("SELECT VERSION()")}

RSpec.describe "名簿画面のN+1クエリを解消する", order: :defined do
  before(:all) do
    @page = ActionDispatch::Integration::Session.new(Rails.application).tap { |s| s.host = "events.example.com"; s.post "/login/1" }
    # カラムの定義を調べるSQLは最初の1回だけ実行されるので、先に実行しておく。
    @page.get "/events/7/roster?read=actor&show=actor"
  end
  def visit(people, read, show, strict = nil)
    log = ENV.fetch("RAILS_LOG_FILE")
    File.truncate(log, 0)
    seen = watch { @page.get "/events/#{EVENT_IDS[people]}/roster?read=#{read}&show=#{show}#{"&strict=1" if strict}" }
    lines = File.readlines(log, chomp: true)
    {status: @page.response.status, log: lines.join[/\d+ quer(?:y|ies), \d+ cached/], queries: shapes(seen[:sqls]),
     error: lines.grep(/strict_loading/).first&.sub(/\A(\[[\w-]+\] )+/, "")&.delete("`")&.strip}
  end

  it "表示する内容と人数を変えて、画面が発行するSQLを数える" do
    data[:pages] = %w[name history actor self].to_h do |show|
      [show, EVENT_IDS.keys.to_h { |people| [people, visit(people, "each", show).slice(:log, :queries)] }]
    end
    data[:fixed] = {history: "includes", actor: "actor", self: "includes"}.to_h do |show, read|
      [show, EVENT_IDS.keys.to_h { |people| [people, visit(people, read, show).slice(:log, :queries)] }]
    end
  end

  it "eager loadingの書き方と、絞り込みの有無を変える" do
    data[:ways] = {all: READERS.except(:actor), renamed: RENAMED}.to_h do |scope, ways|
      [scope, ways.to_h do |way, read|
        [way, [3, 300].to_h do |people|
          event = Event.find(EVENT_IDS[people])
          before = bytes_sent
          seen = watch { read.call(event).map { |t| [t.name, t.changes_log.map(&:action)] } }
          result = seen.slice(:error, :models).merge(queries: shapes(seen[:sqls]))
          result[:bytes] = bytes_sent - before - QUIET.call
          result[:tickets] = seen[:value] if people == 3
          [people, result.compact]
        end]
      end]
    end
  end

  it "読み込んだ関連データの使い方で、SQLが増える場合を調べる" do
    tickets = READERS[:includes].call(Event.find(8))
    data[:after] = {
      "ticket.changes_log.size" => -> { _1.changes_log.size },
      "ticket.changes_log.count" => -> { _1.changes_log.count },
      "ticket.changes_log.max_by(&:created_at)" => -> { _1.changes_log.max_by(&:created_at) },
      "ticket.changes_log.order(:created_at).last" => -> { _1.changes_log.order(:created_at).last },
      'ticket.changes_log.select { _1.action == "renamed" }' => ->(t) { t.changes_log.select { _1.action == "renamed" } },
      'ticket.changes_log.where(action: "renamed").to_a' => -> { _1.changes_log.where(action: "renamed").to_a }
    }.map { |code, use| [code, watch { tickets.reset.each(&use) }[:sqls].size] }
  end

  it "必要な値だけを取得する" do
    tickets = Event.find(12).reservations.confirmed
    data[:needs] = NEEDS.to_h do |need, ways|
      values = []
      [need, ways.to_h do |way, read|
        before = bytes_sent
        seen = watch { read.call(tickets.spawn) }
        bytes = bytes_sent - before - QUIET.call
        values << seen[:value]
        [way, {models: seen[:models], bytes:, queries: shapes(seen[:sqls])}]
      end].tap { expect(values.uniq.size).to eq(1) }
    end
    lacking = tickets.select(:id).first
    data[:missing] = begin
      lacking.name
    rescue ActiveModel::MissingAttributeError => e
      "#{e.class}: #{e.message}"
    end
    loaded = tickets.load
    data[:loaded_pluck] = watch { loaded.pluck(:name) }[:sqls].size
  end

  it "N+1クエリを検知する" do
    versions = {before: %w[includes history], forgot: %w[includes actor], fixed: %w[actor actor]}
    data[:checks] = versions.to_h do |version, (read, show)|
      out = IO.popen({"ROSTER" => "#{read}:#{show}"}, ["bundle", "exec", "rspec", "associations/roster_queries_spec.rb", "--no-color"], err: File::NULL, &:read)
      [version, {none: visit(30, read, show).except(:queries), strict: visit(30, read, show, true).except(:queries).compact,
        rspec: out.lines.map(&:rstrip).reject { _1.match?(/\A\s*#|Finished in|^\s*$|rspec \.\/|Failed examples|associations\//) }}]
    end
    event = Event.find(7).tap { _1.strict_loading!(mode: :n_plus_one_only) }
    data[:n_plus_one_only] = {organizer: event.organizer.id, tickets: event.reservations.to_a.size,
      history: begin; event.reservations.first.changes_log.to_a; rescue ActiveRecord::StrictLoadingViolationError => e; e.message.delete("`"); end}
  end

  after(:all) { File.write(File.join(__dir__, "records.json"), JSON.pretty_generate(data) + "\n") }
end
