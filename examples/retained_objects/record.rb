# frozen_string_literal: true

require "bundler/setup"
require "action_controller/railtie"
require "json"
require "stringio"
require "memory_profiler"

class App < Rails::Application
  config.root = __dir__
  config.eager_load = false
  config.logger = Logger.new(nil)
  # 開発環境のRailsコンソールと同じ条件にする。
  config.hosts = ActionDispatch::HostAuthorization::ALLOWED_HOSTS_IN_DEVELOPMENT
  config.secret_key_base = "retained-objects"
end

# バックトレースに出るファイル名を、アプリの中のパスにそろえる。
eval(File.read(File.join(__dir__, "search_history.rb")), TOPLEVEL_BINDING, "app/models/search_history.rb") # rubocop:disable Security/Eval

class EventsController < ActionController::Base
  def index
    SearchHistory.add(params[:q])
    render plain: "イベントの一覧"
  end
end

App.initialize!
App.routes.draw { get "/events", to: "events#index" }

# Railsコンソールの app と同じホスト名で始める。
def app = @app ||= ActionDispatch::Integration::Session.new(App).tap { |s| s.host! "www.example.com" }

# 本文に載せるコードを回数だけ変えて実行し、残ったオブジェクトを作った行と数を取り出す。
def count(times)
  $stdout = StringIO.new
  eval(File.read(File.join(__dir__, "count.rb")).sub("100.times", "#{times}.times")) # rubocop:disable Security/Eval
  $stdout.string[/^retained objects by location\n-+\n(.*?)\n\n/m, 1]
    .lines.first(5).map { |line| line.split(" ", 2).then { |n, at| [at.strip, n.to_i] } }
ensure
  $stdout = STDOUT
end

blocked = app.get("/events")
count(1)
runs = [100, 200].to_h { |times| [times, count(times)] }

# 受け取った文字列をそのまま足す場合。文字列を作ったのはgemなので、表示される行が変わる。
SearchHistory.define_singleton_method(:add) { |word| @words << word }
as_is = count(100)

data = {ruby: RUBY_VERSION, rails: Rails.version, memory_profiler: MemoryProfiler::VERSION, blocked:, opened: app.response.status, runs:, as_is:}
File.write(File.join(__dir__, "records.json"), JSON.pretty_generate(data) << "\n")
puts JSON.pretty_generate(data)
