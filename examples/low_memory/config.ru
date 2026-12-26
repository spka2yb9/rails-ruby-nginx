# frozen_string_literal: true

require_relative "no_database"

# 売上の明細のCSV。データベースから読み取った明細の代わりに、同じくらいの大きさの値を1行ずつ作る。
# 1万件ごとに、データベースのレスポンスを待つ時間として0.2秒待つ。
Sale = Data.define(:id, :event, :guest, :amount, :note)
module Sales
  ROWS = Integer(ENV.fetch("ROWS"))
  HEADER = "番号,イベント名,名前,金額,備考\n"
  def self.each
    ROWS.times do |i|
      sleep 0.2 if (i % 10_000).zero?
      yield Sale.new(id: i + 1, event: "夜の天体観測会", guest: "参加者#{i + 1}", amount: 1500, note: "望遠鏡の貸し出しを含みます。#{i}" * 8)
    end
  end
  def self.line(sale) = "#{sale.to_h.values.join(',')}\n"
end

class PagesController < ActionController::Base
  def event = render(plain: "event 12")

  # すべての行を配列に入れてから、1つの文字列にして返す。
  def all
    mark "start"
    rows = []
    Sales.each { |sale| rows << sale }
    send_data Sales::HEADER + rows.map { |sale| Sales.line(sale) }.join, filename: "sales.csv"
    mark "finish"
  end

  # 1行作るたびに書き出す。
  def lines
    mark "start"
    headers["content-type"] = "text/csv"
    headers["cache-control"] = "no-store"
    self.response_body = Enumerator.new do |out|
      out << Sales::HEADER
      Sales.each { |sale| out << Sales.line(sale) }
      mark "finish"
    end
  end

  private

  # どのワーカーが、いつCSVを作っていたかを記録する。
  def mark(text) = File.write("/srv/events/csv.log", "#{Process.clock_gettime(Process::CLOCK_REALTIME)} #{Process.pid} #{text}\n", mode: "a")
end

EventsApp.config.eager_load = true
EventsApp.initialize!
EventsApp.routes.draw do
  get "/up", to: ->(_) { [200, {}, ["ok"]] }
  get "/events/12", to: "pages#event"
  get "/sales.csv", to: "pages##{ENV.fetch('WAY')}"
end
run EventsApp
