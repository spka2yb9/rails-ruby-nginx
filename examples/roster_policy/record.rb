# frozen_string_literal: true

require_relative "setup"
require "nokogiri"

PASSWORD = SecureRandom.hex(12)
PEOPLE = [
  [:owner, 101, "本人"], [:visitor, 102, "別の参加者"], [:host, 103, "主催者"],
  [:staff, 106, "スタッフ"], [:other, 104, "別のイベントの主催者"]
].freeze
PEOPLE.each { |key, id| Account.create!(id:, email: "#{key}@example.com", password: PASSWORD) }
Event.create!(id: 7, organizer_id: 103, capacity: 3, closes_at: 1.year.from_now)
Event.create!(id: 8, organizer_id: 104, capacity: 5, closes_at: 1.year.from_now)
EventStaff.create!(event_id: 7, account_id: 106)
NAMES = {1 => "青木 葵", 2 => "伊藤"}.freeze
NAMES.each { |id, name| Reservation.create!(id:, event_id: 7, account_id: id + 100, name:) }

# 例外が発生したときも、本番環境と同じように500のレスポンスを受け取る。
MemberApp.env_config.merge!("action_dispatch.show_exceptions" => :all, "action_dispatch.show_detailed_exceptions" => false)

# 操作の間に実行されたSQL、ポリシーの判定、発生した例外を集める。
module Watch
  ERRORS = [ActiveRecord::RecordNotFound, Pundit::NotAuthorizedError, Pundit::AuthorizationNotPerformedError].freeze

  def self.run
    sql, checks, errors = [], [], []
    listener = ActiveSupport::Notifications.subscribe("sql.active_record") do |event|
      sql << event.payload[:sql].delete("`") unless event.payload[:name] == "SCHEMA"
    end
    policies = [ReservationPolicy, EventPolicy]
    trace = TracePoint.new(:return, :raise) do |tp|
      if tp.event == :raise then errors << tp.raised_exception.class.name if ERRORS.include?(tp.raised_exception.class)
      elsif policies.include?(tp.defined_class) && tp.method_id.end_with?("?") && tp.defined_class.public_method_defined?(tp.method_id)
        checks << ["#{tp.defined_class}##{tp.method_id}", tp.return_value]
      end
    end
    trace.enable { yield }
    {sql:, checks:, error: errors.uniq.first}
  ensure
    ActiveSupport::Notifications.unsubscribe(listener)
  end
end

# 1人のブラウザ。ログインしてから、画面を開くか、フォームを使わずにリクエストを送る。
class Browser
  def initialize(id)
    @http = ActionDispatch::Integration::Session.new(MemberApp).tap(&:https!)
    @http.host! "www.example.com"
    @http.post "/login", params: {email: Account.find(id).email, password: PASSWORD, authenticity_token: token}
  end

  def token
    @http.get "/form"
    @http.response.body
  end

  def get(path)
    watched = Watch.run { @http.get(path) }
    links = Nokogiri::HTML5(@http.response.body).css("a").map { |a| a["href"] }
    {status: @http.response.status, link: links.include?("/reservations/1/edit"), body: @http.response.body, **watched}
  end

  def send(verb, path, params = {})
    params = {**params, authenticity_token: token}
    Watch.run { @http.public_send(verb, path, params:) }.merge(status: @http.response.status)
  end
end

# どの操作も、同じデータから始める。
def reset
  BookingChange.delete_all
  NAMES.each { |id, name| Reservation.find(id).update!(name:, arrived_at: nil) }
end
RENAME = {reservation: {name: "青木 あおい"}}.freeze

# 書き方ごとに、5人が同じ画面を開き、同じリクエストを送る。
def permissions(space)
  use(space)
  PEOPLE.to_h do |key, id|
    reset
    browser = Browser.new(id)
    show, roster, edit = ["/reservations/1", "/events/7/roster", "/reservations/1/edit"].map { |path| browser.get(path).slice(:status, :link) }
    update = browser.send(:patch, "/reservations/1", RENAME)
    ticket = Reservation.find(1)
    [key, {show:, roster:, edit: edit[:status], update: update[:status], checks: update[:checks], name: ticket.name, actor: ticket.changes_log.pick(:actor_id)}]
  end
end

# ビューと update に書いた条件を、それぞれの人で実行した値。
def conditions
  event, ticket = Event.find(7), Reservation.find(1)
  PEOPLE.to_h do |key, id|
    account = Account.find(id)
    [key, {view: event.organizer == account, action: ticket.account == account || account.manages?(ticket.event), policy: ReservationPolicy.new(account, ticket).update?}]
  end
end

# Punditを使うアプリで、判定の順番と、書き忘れたときの動作を調べる。
def requests(space)
  use(space)
  PEOPLE.to_h do |key, id|
    browser = Browser.new(id)
    [key, {
      update: [:patch, "/reservations/1", RENAME], roster: [:get, "/events/7/roster"], check_in: [:post, "/reservations/1/check_in"]
    }.transform_values do |verb, path, params|
      reset
      result = verb == :get ? browser.get(path).except(:link, :body) : browser.send(verb, path, params || {})
      result[:sql] = result[:sql].grep(/\ASELECT (events|reservations)\.\* .*(\.id = \d+|\.id = \d+ LIMIT 1)/).first(1)
      ticket = Reservation.find(1)
      {**result, name: ticket.name, arrived: !ticket.arrived_at.nil?}
    end]
  end
end

# 名簿を3つの形式で受け取り、メールアドレスが含まれているかを調べる。
def columns(space)
  use(space)
  %i[host staff].to_h do |key|
    browser = Browser.new(PEOPLE.assoc(key)[1])
    [key, {html: "", json: ".json", csv: ".csv"}.transform_values do |suffix|
      seen = browser.get("/events/7/roster#{suffix}")
      {status: seen[:status], email: seen[:body].include?("@example.com"), name: seen[:body].include?(NAMES[1])}
    end]
  end
end

# ポリシーのテストを実行し、時間とファイルの場所を除いた出力を残す。
def run_spec
  out = StringIO.new
  RSpec.reset
  RSpec::Core::Runner.run(["#{__dir__}/policy_spec.rb", "--format", "documentation", "--no-color", "--order", "defined"], out, out)
  out.string.lines.map(&:rstrip).grep_v(/\A(Finished in|Failed examples:|rspec )|\A +# /).join("\n").squeeze("\n").strip
end

pundit = Pundit::Authorization.instance_method(:authorize)
file, line = pundit.source_location
source = File.readlines(file).drop(line - 1).take_while { |text| text !~ /\A    end\b/ }.map { |text| text.delete_prefix("    ") }.push("end\n").join

records = {
  environment: {ruby: RUBY_VERSION, rails: Rails.version, pundit: Pundit::VERSION, mysql: ActiveRecord::Base.lease_connection.select_value("SELECT VERSION()")},
  permissions: {scattered: permissions(Scattered), plain: permissions(Plain)},
  conditions:,
  pundit: {off: requests(WithPundit), on: requests(Checked)},
  columns: {hidden: columns(Hidden), chosen: columns(Chosen)},
  source: {file: file[%r{pundit-.*}], line:, code: source},
  spec: run_spec
}
# スタッフにも名前の変更を許してしまった場合。
ReservationPolicy.class_eval { def update? = owner? || organizer? || @reservation.event.staff?(@account) }
records[:broken_spec] = run_spec

File.write("#{__dir__}/records.json", JSON.pretty_generate(records))
