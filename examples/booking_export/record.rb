# frozen_string_literal: true

# 第60章。CSVの書き方、途中で例外が起きたときのレスポンス、ジョブでの作成と再開、ダウンロードの権限を記録する。
require_relative "boot"
require_relative "server"
require "sidekiq/api"
require "rake"
require "action_dispatch/testing/integration"
require "active_support/testing/time_helpers"
include ActiveSupport::Testing::TimeHelpers

data = {rails: Rails::VERSION::STRING, sidekiq: Sidekiq::VERSION, csv: CSV::VERSION}
fill({HOST => 100_000})
JST = Time.zone
EVENT = Event.create!(id: 7, organizer_id: NEXT_HOST, title: "夜の天体観測会", starts_at: JST.local(2027, 8, 21, 19))
def sample(id, name, note = nil) = Reservation.create!(id:, event: EVENT, account_id: id, name:, note:)

# 1行ずつ読み直し、列の値か、読み取れなかった理由を返す。
def reread(text) = CSV.parse_line(text) || []
def lines(text)
  text.lines.map do |line|
    {fields: reread(line)}
  rescue CSV::MalformedCSVError => e
    {error: e.message}
  end
end

# 0節。値の中のコンマ、引用符、改行。
First = Class.new.tap { |sandbox| sandbox.class_eval(File.read(File.join(__dir__, "ways/first/booking_csv.rb"))) }::BookingCsv
rows = [sample(1, "伊藤"), sample(2, "星の会, 青木 葵", "3人で参加します"), sample(3, "森", "\"土星の輪\"を見たいです"), sample(4, "岡田", "双眼鏡を借りたいです\n車で行きます")]
data[:small] = %i[joined generated].to_h do |way|
  text = CSV.generate_line(First::HEADER) + rows.map { |row| First.public_send(way, row) }.join
  read = way == :joined ? lines(text) : CSV.parse(text).map { |fields| {fields:} }
  [way, {text:, read:}]
end
Reservation.where(event: EVENT).delete_all

# 1節。表計算ソフトが別の意味に読み取る値。
FORMULA = '=HYPERLINK("https://example.test/?n="&D2,"地図はこちら")'
rows = [sample(1, "伊藤", "09012345678"), sample(2, "青木 葵", "2-3"), sample(3, "森", "+819012345678"), sample(4, "岡田", FORMULA)]
data[:cells] = {plain: First.method(:generated), safe: BookingCsv.method(:line)}.transform_values do |line|
  rows.map { |row| text = line.call(row); {text:, value: CSV.parse_line(text).last, same: CSV.parse_line(text).last == row.note} }
end
text = BookingCsv.head + BookingCsv.line(rows.first)
data[:bom] = text.byteslice(0, 3).unpack1("H*").scan(/../).join(" ").upcase
data[:cp932] = begin
  "星が好き🔭".encode("CP932")
rescue Encoding::UndefinedConversionError => e
  "#{e.class}: #{e.message}"
end
Reservation.where(event: EVENT).delete_all

# 2節。4万件を書いた後に例外が発生したときのレスポンス。
data[:broken] = %w[all batches stream].to_h do |way|
  server = Server.new(way, {"LAB_FAIL_AT" => "41000"})
  server.login(HOST)
  result = server.curl("/host/booking_csv").slice(:status, :exit, :lines)
  server.stop
  [way, result]
end

READ_LOG, SIDEKIQ_LOG = File.join(WORK, "read.log"), File.join(WORK, "sidekiq.log")
Rails.application.load_tasks
ActiveStorage::Current.url_options = {protocol: "https", host: "events.example.com"}

def wait_until(what, seconds: 60)
  (seconds * 10).times { return if yield; sleep 0.1 }
  raise "タイムアウト　#{what}\n#{File.read(SIDEKIQ_LOG).lines.last(20).join}"
end

# Sidekiqを別のプロセスで起動する。timeout は、TERMを受け取った後にジョブが終わるのを待つ秒数。
# 空いているスレッドは最長2秒キューを待つ。それより短くすると、戻したジョブを停止中のスレッドが受け取り、失われることがある。
def sidekiq(way, stop: nil, timeout: 25, storage: ENV.fetch("STORAGE_ROOT"))
  env = {"LAB_WAY" => way, "LAB_STOP" => stop, "READ_LOG" => READ_LOG, "STORAGE_ROOT" => storage}
  launch(env, "bundle", "exec", "sidekiq", "-r", File.join(__dir__, "worker.rb"), "-c", "5", "-t", timeout.to_s, "-q", "mailers", "-q", "default", log: SIDEKIQ_LOG)
end

def finish(pid)
  yield
  halt(pid)
end

def visitor(id = nil)
  ActionDispatch::Integration::Session.new(Rails.application).tap do |session|
    session.host! "events.example.com"
    session.https!
    session.post "/login", params: {email: "member#{id}@example.test", password: PASSWORD} if id
  end
end

def run(name) = Rake::Task[name].tap(&:reenable).invoke
def queued = Sidekiq::Queue.all.sum(&:size)
def read = File.exist?(READ_LOG) ? File.readlines(READ_LOG).sum(&:to_i) : 0
def mails = Dir[File.join(ENV.fetch("MAIL_DIR"), "*")].sum { |file| File.read(file).scan("Subject:").size }
def screen(session, export)
  session.get "/host/booking_exports/#{export.id}"
  Nokogiri::HTML(session.response.body).at("body").text.squish
end

# 画面から作成を依頼する。前の依頼、ファイル、キューは消しておく。
def request_export(session)
  [READ_LOG, *Dir[File.join(ENV.fetch("MAIL_DIR"), "*")]].each { |file| FileUtils.rm_f(file) }
  Sidekiq.redis(&:flushall)
  ActiveStorage::Attachment.all.each(&:purge)
  ActiveStorage::Blob.all.each(&:purge)
  BookingExport.delete_all
  session.post "/host/booking_exports", params: {year: 2026}
  BookingExport.last
end

def state(session, export)
  export.reload
  {state: export.state, written: export.written, parts: export.parts.count, queued:, read:, mails:, screen: screen(session, export)}
end

def contents(export)
  ids = CSV.parse(export.reload.file.download.force_encoding("UTF-8").delete_prefix("\uFEFF"), headers: true).map { |row| row["予約番号"].to_i }
  {rows: ids.size, repeated: ids.size - ids.uniq.size, missing: export.total - ids.uniq.size, unused: ActiveStorage::Blob.unattached.count}
end

host = visitor(HOST)
done = ->(export) { wait_until("作成の完了とメールの送信") { export.reload.state == "finished" && mails == 1 } }

# 3節。最後まで動いた場合、例外が3回続いた場合、強制終了された場合。
export = request_export(host)
asked = state(host, export)
finish(sidekiq("scratch")) { done[export] }
data[:job] = {asked:, finished: state(host, export).merge(file: contents(export))}
host.post "/host/booking_exports", params: {year: 2026}
data[:job][:again] = {after_finished: BookingExport.count}
Sidekiq.redis(&:flushall)
host.post "/host/booking_exports", params: {year: 2026}
data[:job][:again][:while_requested] = BookingExport.count

locked = File.join(WORK, "locked").tap { |dir| Dir.mkdir(dir, 0o500) }
export = request_export(host)
finish(sidekiq("scratch", storage: locked)) do
  2.times do
    wait_until("リトライの予約") { Sidekiq::ScheduledSet.new.size == 1 }
    Sidekiq::ScheduledSet.new.each(&:add_to_queue)
  end
  wait_until("作成の失敗") { export.reload.state == "failed" }
end
data[:job][:failed] = state(host, export)

# 4節。4万件を書き終えたところで止める。止め方と、作成の方法を変える。
data[:resume] = %w[scratch parts].product(%w[TERM KILL]).to_h do |way, signal|
  export = request_export(host)
  Process.wait(sidekiq(way, stop: way == "parts" && signal == "KILL" ? "KILL@upload" : "#{signal}@40000", timeout: 4))
  stopped = state(host, export)
  if signal == "KILL"
    # ワーカーを起動し直しても、キューにはジョブがない。11分後に、定期実行のタスクがもう一度エンキューする。
    travel(11.minutes) { run("booking_exports:resume") }
  end
  requeued = queued
  finish(sidekiq(way)) { done[export] }
  ["#{way}_#{signal}", {stopped:, requeued:, finished: state(host, export), file: contents(export)}]
end

# 2つのジョブが、同じ部分を保存しようとした場合。
export = request_export(host)
first, second = Array.new(2) { BookingExport.find(export.id) }
rows = first.reservations.order(:id).limit(BookingExport::PART).to_a
first.save_part(rows)
data[:duplicated] = begin
  second.save_part(rows)
rescue BookingExport::AlreadySaved => e
  {error: e.class.name, parts: export.reload.parts.count, written: export.written}
end

# 5節。URLの渡し方と、開く人を変える。
export = request_export(host)
finish(sidekiq("parts")) { done[export] }
file_path = "/host/booking_exports/#{export.id}/file"
fetch = ->(session, path) do
  session.get path
  session.get session.response.location if session.response.redirect?
  {status: session.response.status, csv: session.response.body.b.include?("予約番号".b)}
end
export.reload
now = Time.current
mailed = travel_to(now) { URI(export.file.url(expires_in: 7.days)).request_uri }
signed = travel_to(now) { export.file.signed_id(expires_in: 7.days) }
guest, nobody = visitor(GUEST), visitor
at = ->(time, session, path) { travel_to(now + time) { fetch[session, path] } }
data[:access] = {mail: {host: at[1.hour, host, mailed], guest: at[1.day, guest, mailed], nobody: at[1.day, nobody, mailed]},
                 page: {host: at[1.hour, host, file_path], guest: at[1.day, guest, file_path], nobody: at[1.day, nobody, file_path]}}
short = travel_to(now) { host.get(file_path); URI(host.response.location).request_uri }
data[:access][:short] = {within: at[30.seconds, nobody, short], after: at[2.minutes, nobody, short]}
# 期限を1年後に書き換え、署名は元のまま残したURL。
token = URI.decode_uri_component(mailed[%r{/disk/([^/]+)/}, 1])
body, signature = token.split("--")
later = JSON.parse(Base64.urlsafe_decode64(body)).tap { |message| message.fetch("_rails").merge!("exp" => 1.year.from_now.iso8601(3)) }
data[:access][:rewritten] = at[1.hour, host, mailed.sub(%r{/disk/[^/]+/}) { "/disk/#{Base64.urlsafe_encode64(later.to_json)}--#{signature}/" }]
data[:access][:signed_id] = {within: travel_to(now + 1.day) { !ActiveStorage::Blob.find_signed(signed).nil? }, after: travel_to(now + 8.days) { !ActiveStorage::Blob.find_signed(signed).nil? }}
Event.where(organizer_id: HOST).update_all(organizer_id: NEXT_HOST)
data[:access][:mail][:left] = at[1.day, host, mailed]
data[:access][:page][:left] = at[1.day, host, file_path].merge(screen: travel_to(now + 1.day) { screen(host, export) })
Event.where(organizer_id: NEXT_HOST).where.not(id: EVENT.id).update_all(organizer_id: HOST)
data[:access][:mail][:late] = at[8.days, host, mailed]
travel_to(now + 8.days) { run("booking_exports:purge") }
data[:access][:page][:late] = at[8.days, host, file_path].merge(screen: travel_to(now + 8.days) { screen(host, export) })
data[:access][:mail][:purged] = at[1.day, host, mailed]

save("records.json", data)
puts "第60章の実行記録を作成しました"
