# frozen_string_literal: true

# 第49章までのアプリに、7月13日の予約と案内サイトを用意する。
require_relative "../intake/setup"
%w[booking_intake host_reservations_controller].each { |f| require_relative "../intake/gathered/#{f}" }
ActiveRecord::Migration.verbose = false
ActiveRecord::Schema.define do
  create_table :api_clients do |t|
    t.string :name, null: false
    t.string :token_digest, index: {unique: true}
    t.references :organizer, null: false, foreign_key: {to_table: :accounts}
    t.json :allowed_addresses
  end
end
%w[reservation api_client base_controller api_reservations_controller].each { |f| require_relative "../public_api/#{f}" }
require_relative "stop_access"
include ActiveSupport::Testing::TimeHelpers

MemberApp.routes.disable_clear_and_finalize = true
MemberApp.routes.draw do
  get "/events/:event_id/roster", to: "reservations#roster"
  namespace :api do
    namespace :v1 do
      resources(:events, only: []) { resources :reservations, only: [:create] }
    end
  end
end
MemberApp.routes.finalize!

def at(text) = Time.zone.parse("2027-07-#{text}")
def assert(name, actual, expected) = actual == expected || abort("#{name}　#{actual.inspect} は #{expected.inspect} ではありません")

# 送信元のIPアドレス。どれも、文書や教材に使うための範囲から選んだ。
GUIDE, GUIDE2, GUIDE3 = "203.0.113.10", "203.0.113.11", "203.0.113.12"
HOST_PLACE, STAFF_HOME, UNKNOWN = "192.0.2.15", "192.0.2.44", "198.51.100.23"

HOST = Account.find(4)
SITE = ApiClient.create!(name: "市民講座の案内サイト", organizer: HOST)
TOKEN = SITE.issue_token!
Event.create!(id: 7, capacity: 50, organizer_id: 4, closes_at: Time.zone.parse("2027-08-20 18:00"))
Event.create!(id: 8, capacity: 20, organizer_id: 5, closes_at: Time.zone.parse("2027-08-20 18:00"))
Event.create!(id: 12, capacity: 300, organizer_id: 4, closes_at: Time.zone.parse("2027-08-11 18:00"))

# 予約番号5002、5034、5041は、第85章で問い合わせた伊藤さん、青木さん、森さん。
OWNERS = {5002 => 1, 5034 => 2, 5041 => 3}.freeze
def owner(id) = OWNERS.fetch(id) { id - 4000 }
Account.insert_all!((5001..5379).filter_map { |id| {id: owner(id), email: "member#{id}@example.test", password_digest: "-"} unless OWNERS.key?(id) })
Account.create!(id: 900, email: "guide@example.test", password: PASSWORD)

def book_rows(ids, time)
  Reservation.insert_all!(ids.map { |id| {id:, event_id: 12, account_id: owner(id), name: NAMES[owner(id)] || "参加者#{id}"} })
  BookingChange.insert_all!(ids.map { |id| {reservation_id: id, actor_id: owner(id), action: "booked", created_at: time, updated_at: time} })
end

# 1つの送信元。リクエストのたびに、ロードバランサーのログにするための記録を残す。
BALANCER = []
class Sender
  attr_reader :address, :session
  attr_accessor :quiet

  def initialize(address, quiet: false)
    @address, @quiet = address, quiet
    @session = ActionDispatch::Integration::Session.new(MemberApp).tap(&:https!)
    @session.remote_addr = address
  end

  def login(password, email: HOST.email) = form("/login", email:, password:)
  def roster(event) = request(:get, "/events/#{event}/roster")
  def ticket(id) = request(:get, "/reservations/#{id}")
  def host_apply(event, email) = form("/host/events/#{event}/reservations", reservation: {email:, name: "参加者"})

  def apply(token, event, email)
    headers = {"Content-Type" => "application/json", "Authorization" => "Bearer #{token}"}
    request(:post, "/api/v1/events/#{event}/reservations", params: {reservation: {email:, name: "参加者"}}.to_json, headers:)
  end

  private

  # CSRFトークンを取得するリクエストは、ログに含めない。
  def form(path, **params)
    @session.get "/form"
    request(:post, path, params: {**params, authenticity_token: @session.response.body})
  end

  def request(method, path, **options)
    @session.public_send(method, path, **options)
    status = @session.response.status
    BALANCER << {time: Time.current, address:, method: method.to_s.upcase, path:, status:} unless quiet
    @session.response
  end
end
