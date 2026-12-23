# frozen_string_literal: true

require_relative "../intake/setup"
ActiveRecord::Migration.verbose = false
#region table
ActiveRecord::Schema.define do
  create_table :api_clients do |t|
    t.string :name, null: false
    t.string :token_digest, index: {unique: true}
    t.references :organizer, null: false, foreign_key: {to_table: :accounts}
  end
end
#endregion
load File.join(__dir__, "../intake/gathered/booking_intake.rb")
%w[reservation api_client base_controller api_reservations_controller limited_controller reservations_controller guide_site]
  .each { |f| require_relative f }

HERE = __dir__
MemberApp.routes.disable_clear_and_finalize = true
MemberApp.routes.draw do
  #region routes
  namespace :api do
    namespace :v1 do
      resources :events, only: [] do
        resources :reservations, only: [:create]
      end
    end
  end
  #endregion
  post "/limited/address", to: Api::V1::Limited::ByAddress.action(:create)
  post "/limited/client", to: Api::V1::Limited::ByClient.action(:create)
end
MemberApp.routes.finalize!

data = {**VERSIONS, answers: [], access: [], limits: [], changes: []}
SITE = ApiClient.create!(name: "市民講座の案内サイト", organizer_id: 4)
TOKEN = SITE.issue_token!
SECRETS = [TOKEN]
def hide(text) = SECRETS.reduce(text) { |t, s| t.gsub(s, "（トークン）") }

# JSONを送信するリクエスト。トークンは記録に残さない。
def api(token, path, body, address: "203.0.113.10")
  client = ActionDispatch::Integration::Session.new(MemberApp).tap(&:https!)
  client.remote_addr = address
  headers = {"Content-Type" => "application/json"}
  headers["Authorization"] = "Bearer #{token}" if token
  client.post(path, params: JSON.generate(body), headers:)
  client.response
end
def json(response) = JSON.parse(response.body)
def tell(response, *names)
  {status: response.status, reason: Rack::Utils::HTTP_STATUS_CODES[response.status],
   headers: names.filter_map { |n| [n, response.headers[n]] if response.headers[n] },
   cookie: !response.headers["Set-Cookie"].nil?}
end

# 画面とAPIから、同じ申し込みを送信する。
{"open" => "森", "full" => "森", "blank" => "", "again" => "森"}.each do |scene, name|
  %w[web api].each do |from|
    reset_events(capacity: scene == "full" ? 1 : 3)
    send_once = lambda do
      if from == "web"
        Screen.new(3).tap { |s| s.post("/events/7/reservations", reservation: {name:}) }.response
      else
        api(TOKEN, "/api/v1/events/7/reservations", {reservation: {email: "mori@example.test", name:}})
      end
    end
    send_once.call if scene == "again"
    response = send_once.call
    body = response.body.force_encoding("UTF-8")
    if from == "web"
      body = body.gsub(/<input type="hidden"[^>]+>/, %(<input type="hidden" name="authenticity_token" value="（CSRFトークン）">))
    end
    saved = Reservation.where(event_id: 7, account_id: 3).map { |r| r.attributes.slice("id", "name", "source") }
    data[:answers] << {scene:, from:, **tell(response, "content-type", "location"),
                       body: from == "api" ? JSON.pretty_generate(JSON.parse(body)) : body, saved:}
  end
end

# トークンとイベントの組み合わせ。
old = SITE.issue_token!
SECRETS << old
fresh = SITE.issue_token!
SECRETS << fresh
SECRETS << (wrong = fresh.sub(/.\z/) { |c| c == "0" ? "1" : "0" })
{"fresh" => fresh, "none" => nil, "wrong" => wrong, "old" => old}.each do |kind, token|
  [7, 8].each do |event|
    reset_events
    response = api(token, "/api/v1/events/#{event}/reservations", {reservation: {email: "mori@example.test", name: "森"}})
    data[:access] << {kind:, event:, status: response.status, code: json(response).dig("error", "code"), added: Reservation.where(account_id: 3).count}
  end
end
data[:log] = ENV.fetch("ACCESS_LOG").lines(chomp: true)
data[:stored] = {digest: SITE.token_digest.size, same: SITE.token_digest == fresh, columns: ApiClient.column_names}

# 数える単位を変えたレート制限。案内サイトは2台のサーバーから送信する。
other = ApiClient.create!(name: "学校の案内サイト", organizer_id: 4)
SECRETS << (second = other.issue_token!)
{"address" => "IPアドレス", "client" => "案内サイト"}.each_key do |by|
  Api::V1::Limited::STORE.clear
  calls = [["A", fresh, "203.0.113.10"], ["A", fresh, "203.0.113.10"], ["B", second, "203.0.113.10"], ["A", fresh, "203.0.113.11"]]
  data[:limits] << {by:, calls: calls.map do |who, token, address|
    response = api(token, "/limited/#{by}", {}, address:)
    {who:, address:, status: response.status, wait: response.headers["Retry-After"], code: response.body.empty? ? nil : json(response).dig("error", "code")}
  end}
end

# レスポンスを変更したときに、案内サイトの画面がどうなるか。
reset_events
booked = json(api(fresh, "/api/v1/events/7/reservations", {reservation: {email: "mori@example.test", name: "森"}}))
Event.find(7).update!(capacity: 2)
full = json(api(fresh, "/api/v1/events/7/reservations", {reservation: {email: "aoki@example.test", name: "青木 葵"}}))
ticket = booked["reservation"]
{"none" => [booked, full],
 "add" => [{"reservation" => ticket.merge("source" => "api")}, full],
 "rename" => [{"reservation" => {"reservation_id" => ticket["id"], **ticket.except("id")}}, full],
 "type" => [{"reservation" => ticket.merge("id" => ticket["id"].to_s)}, full],
 "wording" => [booked, {"error" => full["error"].merge("message" => "定員に達しました")}],
 "newcode" => [booked, {"error" => {"code" => "paused", "message" => "受付を停止しています"}}]}.each do |change, bodies|
  shown = %w[by_code by_text].to_h do |way|
    [way, bodies.map do |body|
      {text: GuideSite.public_send(way, body)}
    rescue NoMatchingPatternError, NoMatchingPatternKeyError => e
      {error: e.class.name}
    end]
  end
  data[:changes] << {change:, bodies: bodies.map { |b| JSON.pretty_generate(b) }, **shown}
end

text = hide(JSON.pretty_generate(data)) + "\n"
raise "トークンが記録に残っています" if SECRETS.any? { |s| text.include?(s) }
File.write(File.join(HERE, "records.json"), text)
puts "APIのレスポンスを記録しました"
