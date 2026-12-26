# frozen_string_literal: true

# 例外が発生したリクエストとジョブについて、Sentryのgemが送る内容を記録する。
# 送信先はgemに用意されたテスト用のもの（DummyTransport）なので、外部には何も送らない。
require "rails"
require "active_record"
require "action_controller/railtie"
require "active_job/railtie"
require "action_dispatch/testing/integration"
require "sentry-rails"
require "json"
require "tmpdir"

DSN = "http://12345:67890@sentry.localdomain/sentry/42"
MODE = ARGV.fetch(0) # default、next（次のメジャーバージョンで予定されているデフォルト）、masked（next のデフォルトに sentry.rb を加える）のどれか
root = Dir.mktmpdir("error-report-")
at_exit { FileUtils.remove_entry(root) }

class ErrorApp < Rails::Application
  config.load_defaults 8.1
  config.secret_key_base = SecureRandom.hex(64)
  config.eager_load = false
  config.hosts << "www.example.com"
  config.logger = Logger.new(IO::NULL)
  config.consider_all_requests_local = false
  config.filter_parameters += [:passw, :email, :name]
  config.active_job.queue_adapter = :inline
  initializer("sentry") do
    ENV["SENTRY_DSN"] = DSN
    init = Sentry.method(:init)
    Sentry.define_singleton_method(:init) do |&block|
      init.call do |c|
        unless MODE == "default"
          # https://docs.sentry.io/platforms/ruby/guides/rails/configuration/options/#data_collection の 8.0.0 の欄
          c.data_collection.user_info = true
          c.data_collection.cookies = true
          c.data_collection.url_query_params = true
          c.data_collection.http_bodies = %i[incoming_request outgoing_request incoming_response outgoing_response]
          c.data_collection.database_query_data = true
          c.data_collection.queues = true
        end
        block&.call(c)
        c.transport.transport_class = Sentry::DummyTransport
        c.background_worker_threads = 0
      end
    end
    (MODE == "masked") ? load(File.join(__dir__, "sentry.rb")) : Sentry.init
  end
end
ErrorApp.config.root = root
ErrorApp.initialize!

ActiveRecord::Base.establish_connection(adapter: "mysql2", host: "127.0.0.1", port: Integer(ENV.fetch("LAB_PORT")),
                                        username: "recorder", password: ENV.fetch("LAB_PASSWORD"), database: "rails_lab_recording")
ActiveRecord::Migration.verbose = false
ActiveRecord::Schema.define do
  create_table(:accounts, force: true) { |t| t.string :email, null: false, index: {unique: true} }
end
class Account < ActiveRecord::Base; end
class SignupsController < ActionController::Base
  skip_forgery_protection
  def create = Account.create!(email: params[:email]).then { head :created }
end
class WelcomeJob < ActiveJob::Base
  def perform(email) = Account.create!(email:)
end
ErrorApp.routes.draw { post "/signups", to: "signups#create" }

def sent
  Sentry.get_current_client.transport.events.map { JSON.parse(JSON.generate(_1.to_h)) }.tap { Sentry.get_current_client.transport.clear }
end

# 送られた内容のうち、参加者の値が入っている項目と、その値。スタックトレースに付くソースの行は、この記録のファイル自身なので除く。
def leaks(value, path = [])
  case value
  when Hash then value.flat_map { |k, v| leaks(v, path + [k]) }
  when Array then value.each_with_index.flat_map { |v, i| leaks(v, path + [i]) }
  else !path.include?("stacktrace") && value.to_s.match?(/ito@example|伊藤/) ? [{path: path.join("."), value: value.to_s[0, 300]}] : []
  end
end

Account.create!(email: "ito@example.test")
session = ActionDispatch::Integration::Session.new(ErrorApp).tap(&:https!)
session.post "/signups?source=mail", params: {email: "ito@example.test", name: "伊藤", event_id: 7}
request = sent
begin
  WelcomeJob.perform_later("ito@example.test")
rescue ActiveRecord::RecordNotUnique
  nil
end
job = sent
Rails.error.handle(context: {payment_id: 5374}) { Account.create!(email: "ito@example.test") }
handled = sent
shape = lambda do |events|
  event = events.first || {}
  {count: events.size, message: event.dig("exception", "values")&.last&.fetch("value"), url: event.dig("request", "url"),
   data: event.dig("request", "data"), user: event["user"], arguments: event.dig("extra", "arguments"),
   context: event.dig("contexts", "rails.error")&.slice("payment_id").presence, leaks: leaks(event)}.compact
end
puts JSON.pretty_generate({mode: MODE, status: session.response.status, sentry: Sentry::Rails::VERSION, request: shape.(request), job: shape.(job), handled: shape.(handled)})
