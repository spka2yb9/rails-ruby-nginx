# frozen_string_literal: true

# 1割に公開していた機能を止めた後の、3つの場面を記録する。APP_ROOT が直す前と直した後のコードを表す。
require_relative "boot"
require "active_support/testing/time_helpers"
include ActiveSupport::Testing::TimeHelpers

feature = Feature.create!(name: "car_visit", percentage: 10)
mori = Account.find(3)
result = {}

# 1　値を読み取った時刻が違う3台。止めてから、入力欄が消えるまでの秒数
start = Time.zone.local(2027, 7, 1, 10)
stores = {"app01" => 0, "app02" => 20, "app03" => 40}.to_h { |name, first| [name, [ActiveSupport::Cache::MemoryStore.new, first]] }
field = lambda do |store, second|
  Rails.cache = store
  travel_to(start + second) { Feature.enabled?(:car_visit, mori) }
end
stores.each_value { |store, first| field.(store, first) }
feature.update!(percentage: 0)
STOPPED = 45
result[:cache] = stores.transform_values { |store, _| (0..60).find { |after| !field.(store, STOPPED + after) } }
Rails.cache = ActiveSupport::Cache::MemoryStore.new

# 2　公開している間に開いた画面から、止めた後に申し込む
session = ActionDispatch::Integration::Session.new(Rails.application)
headers = {"X-Member" => "3"} # 森さん
text = -> { session.response.parsed_body.at("body").text.squish }
send_form = ->(form) { session.post("/events/7/reservations", params: {reservation: form}, headers:) }
answer = lambda do
  status = session.response.status
  session.follow_redirect!(headers:) if session.response.redirect?
  {status:, page: text.()}
end
feature.update!(percentage: 10)
Rails.cache.clear
session.get("/events/7/reservations/new", headers:)
result[:form] = {opened: text.()}
feature.update!(percentage: 0)
Rails.cache.clear
send_form.({name: "森", car_visit: "1"})
result[:form][:sent] = answer.()
result[:form][:booked] = Reservation.pluck(:name, :car_visit)
if Reservation.none?
  send_form.({name: "森"})
  result[:form][:again] = answer.()
  result[:form][:booked_again] = Reservation.pluck(:name, :car_visit)
end

# 3　公開している間に作ったジョブを、止めた後に実行する
Reservation.delete_all
feature.update!(percentage: 10)
Rails.cache.clear
send_form.({name: "森", car_visit: "1"})
queue = ActiveJob::Base.queue_adapter
result[:job] = {queued: queue.enqueued_jobs.size}
feature.update!(percentage: 0)
Rails.cache.clear
queue.enqueued_jobs.each { |job| ActiveJob::Base.execute(job) }
result[:job][:mails] = ActionMailer::Base.deliveries.map(&:subject)
result[:job][:car_visit] = Reservation.last.car_visit
puts JSON.generate(result)
