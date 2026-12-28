# frozen_string_literal: true

# 第50章の実行記録に使うRailsアプリの共通部分。APP_ROOT のディレクトリをアプリのルートとして読み込む。
# データベースは使わず、イベントと予約はこのプロセスのメモリに置く。
ENV["RAILS_ENV"] = "production"
require "bundler/setup"
require "rails"
require "active_model"
require "action_controller/railtie"
require "action_cable/engine"
require "active_support/core_ext/integer/time"
require "propshaft"
require "importmap-rails"
require "rack/cors"
require "securerandom"

class EventsApp < Rails::Application
  config.root = ENV.fetch("APP_ROOT")
  config.load_defaults 8.1
  config.secret_key_base = SecureRandom.hex(64)
  config.eager_load = true
  config.time_zone = "Tokyo"
  config.hosts = ["events.example.com", "kouza.example.org", "127.0.0.1"]
  config.consider_all_requests_local = false
  config.logger = Logger.new(ENV.fetch("RAILS_LOG_FILE", IO::NULL), formatter: ->(_, _, _, m) { "#{m}\n" })
  config.public_file_server.headers = {"cache-control" => "public, max-age=#{1.year.to_i}"}
  # config/initializers で追加するミドルウェアよりも外側で、届いたリクエストを記録する。
  initializer("recording", after: :load_config_initializers) do
    config.middleware.insert_before 0, Desk
    config.middleware.insert_before 0, Arrivals
    config.middleware.insert_before 0, GuideSite
  end
  config.session_store :cookie_store, key: "_booking", secure: true, httponly: true, same_site: :lax
end

# 予約の受付処理とイベント。第47章のデータベースの代わりに配列を使う。
module Reservation
  class Conflict < StandardError; end
end
Event = Struct.new(:id, :title, :schedule, :place, :capacity, :names) do
  extend ActiveModel::Naming
  include ActiveModel::Conversion

  def self.all = EVENTS.values
  def self.find(id) = EVENTS.fetch(Integer(id))
  def persisted? = true
  def seats_left = capacity - names.size
  def full? = seats_left.zero?
end
EVENTS = {
  7 => Event.new(7, "夜の天体観測会", "2027年8月21日 19:00〜21:00", "中央公園 東口", 3, ["伊藤"]),
  8 => Event.new(8, "写真教室", "2027年8月28日 10:00〜12:00", "市民会館 2階", 5, [])
}.freeze
Ticket = Struct.new(:id, :name)
Account = Struct.new(:id)
# 第13章の logins テーブルの代わり。期限が切れたログインは、記録の合間に取り除く。
Login = Struct.new(:account)
LOGINS = {}
module Logins
  private

  def current_login = LOGINS[session[:login_id]]

  def sign_in(account)
    session[:login_id] = LOGINS.size + 1
    LOGINS[session[:login_id]] = Login.new(account)
  end
end
module BookingIntake
  def self.call(event:, account:, name:, source:)
    raise Reservation::Conflict, "full" if event.full?
    event.names << name
    Ticket.new(event.names.size, name)
  end
end

# 届いたリクエストを、値を伏せて1行ずつ記録する。Cookieとトークンは、ありかなしかだけを残す。
class Arrivals
  SKIP = %r{\A/(up|_test|favicon)}
  def initialize(app) = @app = app
  def call(env)
    request = Rack::Request.new(env)
    status, headers, body = @app.call(env)
    unless request.path.match?(SKIP)
      row = {method: request.request_method, path: request.path, status:, origin: env["HTTP_ORIGIN"],
             cookie: env["HTTP_COOKIE"].to_s.include?("_booking="), csrf: env.key?("HTTP_X_CSRF_TOKEN"),
             bearer: env["HTTP_AUTHORIZATION"].to_s.start_with?("Bearer"),
             ask_method: env["HTTP_ACCESS_CONTROL_REQUEST_METHOD"],
             ask_headers: env["HTTP_ACCESS_CONTROL_REQUEST_HEADERS"]}.compact
      File.write(ENV.fetch("ARRIVALS"), "#{JSON.generate(row)}\n", mode: "a")
    end
    [status, headers, body]
  end
end
# 市民講座の案内サイト。別のホスト名で届いたリクエストに、HTMLとJavaScriptだけを返す。
class GuideSite
  FILES = {"/" => "index.html", "/guide.js" => "guide.js"}.freeze
  def initialize(app) = @app = app
  def call(env)
    return @app.call(env) unless env["HTTP_HOST"] == "kouza.example.org"
    file = FILES[env["PATH_INFO"]] or return [204, {}, []]
    type = file.end_with?(".js") ? "text/javascript" : "text/html"
    [200, {"content-type" => "#{type}; charset=utf-8"}, [File.read(File.join(__dir__, "guide", file))]]
  end
end
# 記録の合間に、予約済みの名前を入れ替えるか、ログインをすべて期限切れにする。
class Desk
  def initialize(app) = @app = app
  def call(env)
    request = Rack::Request.new(env)
    return [204, {}, []] if request.path == "/favicon.ico"
    return @app.call(env) unless request.path.start_with?("/_test/")
    LOGINS.transform_values! { nil } if request.path == "/_test/expire"
    if request.path == "/_test/names"
      Event.find(7).names.replace(JSON.parse(request.body.read))
      ActionCable.server.broadcast("seats:7", {seats_left: Event.find(7).seats_left})
    end
    [204, {}, []]
  end
end
Rails.application.initialize!
Rails.application.assets.processor.process
UNPINNED = Importmap::Map.new.draw { pin "application" }
