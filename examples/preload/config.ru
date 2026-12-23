# frozen_string_literal: true

require_relative "../waiting_tools/no_database"

# どのプロセスが何を読み込み、何を実行したかを順番に記録する。
module Loads
  def self.note(name) = File.write("loads.tsv", "#{Process.pid}\t#{name}\n", mode: "a")
end
Loads.note("config.ru")
EventsApp.config.root = __dir__
EventsApp.config.eager_load = ENV["EAGER"] == "1"
EventsApp.initialize!
EventsApp.routes.draw do
  get "/up", to: ->(_) { [200, {}, ["ok"]] }
  %w[event memory stock vacancy viewer].each { |name| get "/#{name}", to: "pages##{name}" }
end
if ENV["START"] == "parent"
  #region start
  Stock.connect
  Vacancy.start
  #endregion
end
run EventsApp
