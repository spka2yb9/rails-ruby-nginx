# frozen_string_literal: true

# 主催者向けのアプリの1つの画面に必要なデータを、4通りの方法で取得する。
require_relative "../intake/setup"
require "graphql"
ActiveRecord::Migration.verbose = false
ActiveRecord::Schema.define do
  add_column :events, :title, :string, null: false, default: ""
  add_column :events, :starts_at, :datetime
  create_table :api_clients do |t|
    t.string :name, null: false
    t.string :token_digest, index: {unique: true}
    t.references :organizer, null: false, foreign_key: {to_table: :accounts}
  end
end
[Event, Reservation].each(&:reset_column_information)
load File.join(__dir__, "../intake/gathered/booking_intake.rb")
%w[reservation api_client base_controller].each { |f| require_relative "../public_api/#{f}" }
require_relative "schema"
require_relative "controllers"
MemberApp.routes.disable_clear_and_finalize = true
MemberApp.routes.draw do
  scope "/api/v1/host" do
    get "events", to: "api/v1/host/events#index"
    get "events/summary", to: "api/v1/host/events#summary"
    get "events/:event_id/reservations", to: "api/v1/host/reservations#index"
  end
  post "/graphql", to: "graphql#execute"
end
MemberApp.routes.finalize!

at = ->(day, hour) { Time.zone.local(2027, 8, day, hour) }
[[7, "夜の天体観測会", 3, at[21, 19]], [9, "星図を読む会", 10, at[22, 18]], [12, "流星群の観測会", 300, at[12, 20]]].each do |id, title, capacity, starts_at|
  Event.create!(id:, title:, capacity:, starts_at:, organizer_id: 4, closes_at: starts_at.yesterday.change(hour: 18))
end
[[7, 1], [7, 2], [7, 3], [9, 3], [12, 1], [12, 2]].each.with_index(1) do |(event_id, account_id), id|
  Reservation.create!(id:, event_id:, account_id:, name: NAMES[account_id])
end
Reservation.create!(id: 7, event_id: 9, account_id: 2, name: NAMES[2], status: "cancelled")

TOKEN = ApiClient.create!(name: "主催者向けのアプリ", organizer_id: 4).issue_token!
SQL = []
ActiveSupport::Notifications.subscribe("sql.active_record") do |*, payload|
  sql = payload[:sql]
  SQL << sql.squish unless payload[:name] == "SCHEMA" || payload[:cached] || sql.match?(/`api_clients`|FROM `accounts`/)
end
def ask(method, path, query: nil)
  client = ActionDispatch::Integration::Session.new(MemberApp).tap(&:https!)
  headers = {"Authorization" => "Bearer #{TOKEN}"}
  headers["Content-Type"] = "application/json" if query
  client.public_send(method, path, params: query && JSON.generate(query:), headers:)
  body = client.response.body
  {line: "#{method.upcase} #{path}", status: client.response.status, bytes: body.bytesize, body: JSON.pretty_generate(JSON.parse(body))}
end
def gather
  SQL.clear
  {requests: yield, sql: SQL.map(&:dup)}
end

SCREEN = <<~QUERY
  {
    events {
      title
      reservations {
        name
      }
    }
  }
QUERY
fetches = []
fetches << {way: "resources", **gather {
  list = ask(:get, "/api/v1/host/events")
  [list, *JSON.parse(list[:body]).map { |e| ask(:get, "/api/v1/host/events/#{e["id"]}/reservations") }]
}}
fetches << {way: "screen", **gather { [ask(:get, "/api/v1/host/events/summary")] }}
fetches << {way: "graphql", **gather { [ask(:post, "/graphql", query: SCREEN)] }}
require_relative "batched"
fetches << {way: "batched", **gather { [ask(:post, "/graphql", query: SCREEN)] }}

# 運用で困る例。項目の間違い、深い入れ子、トークンの間違い。
typo = SCREEN.sub("name", "nickname")
deep = "{\n  events {\n    reservations {\n      event {\n        reservations {\n          event {\n            title\n          }\n        }\n      }\n    }\n  }\n}\n"
queries = [["ok", SCREEN], ["typo", typo], ["deep", deep]].map do |kind, query|
  SQL.clear
  {kind:, query:, **ask(:post, "/graphql", query:), sql: SQL.size}
end
# 上限を付けなかったときに、入れ子にしたクエリが返す量。
nested = (1..4).map do |level|
  inner = "title"
  level.times { inner = "title reservations { name event { #{inner} } }" }
  SQL.clear
  result = HostSchema.execute("{ events { #{inner} } }", context: {organizer: Account.find(4)}, max_depth: nil, max_complexity: nil)
  {level:, bytes: JSON.generate(result).bytesize, sql: SQL.size}
end

data = {**VERSIONS, graphql: GraphQL::VERSION, screen: SCREEN, fetches:, queries:, nested:}
text = JSON.pretty_generate(data) + "\n"
raise "トークンが記録に残っています" if text.include?(TOKEN)
File.write(File.join(__dir__, "records.json"), text)
puts "RESTとGraphQLの取得を記録しました"
