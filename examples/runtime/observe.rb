require "json"

# 一時ディレクトリにコピーしたアプリで実行する。調べるためのコードで、定数を先に読み込まないようにする。
def take_log
  LOAD_LOG.shift(LOAD_LOG.length)
end

def title_state
  return "waiting" if Object.autoload?(:RosterTitle)
  Object.const_defined?(:RosterTitle, false) ? "loaded" : "absent"
end

def failure(error)
  raise error unless error.message.include?("expected file") && error.message.include?("RosterTitle")
  {log: take_log, error: error.class.name, state: title_state}
end

def visit(client, previous = nil)
  client.get "/roster"
  now = RosterTitle
  [{log: take_log, status: client.response.status, body: client.response.body,
    state: title_state, same: previous && now.equal?(previous)}, now]
rescue Zeitwerk::NameError => e
  [failure(e), nil]
end

data = {}
begin
  require File.expand_path("config/environment")
  config = Rails.application.config
  data[:boot] = {log: take_log, state: title_state,
                 eager: config.eager_load, reload: config.enable_reloading}
rescue Zeitwerk::NameError => e
  data[:boot] = failure(e)
else
  require "action_dispatch/testing/integration"
  client = ActionDispatch::Integration::Session.new(Rails.application)
  data[:first], original = visit(client)
  if ARGV.first == "edit"
    change = JSON.parse(STDIN.read)
    file = change.fetch("file")
    current = File.read(file)
    raise "変更前の文字列が見つかりません" unless current.include?(change.fetch("from"))
    File.write(file, current.sub(change.fetch("from"), change.fetch("to")))
    data[:next], = visit(client, original)
  end
end
puts JSON.generate(data)
