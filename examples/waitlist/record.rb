# frozen_string_literal: true

require_relative "setup"
require_relative "../turns"
require_relative "../boundaries/apart"
require_relative "../boundaries/trace"
require "tempfile"

# 会員ID 5は、キャンセル待ちに登録していない参加者。6は、仮予約したまま支払わなかった参加者。
BookingApp.accounts(13)
WAITING = [[2, "青木 葵"], [3, "森"]].freeze
def night = Event.find(7)
def account(id) = Account.find(id)
def enter(id, name) = night.waitlist_entries.create!(account: account(id), name:)
def book(id = 5, name = "参加者#{id}") = BookingIntake.call(event: night, account: account(id), name:, source: "web")

# 例外は、クラス名と理由コードに置き換える。
def outcome
  yield
rescue Reservation::Conflict, Reservation::Closed => e
  e.message
rescue ActiveRecord::RecordNotUnique => e
  e.class.name
rescue NoMethodError => e
  "#{e.class}: #{e.message}"
end

def state
  {
    reservations: Reservation.order(:id).map { |r| {id: r.id, name: r.name, status: r.status} },
    entries: WaitlistEntry.order(:id).map { |w| {name: w.name, state: w.state, until: w.offered_until&.strftime("%F %H:%M")} },
    history: BookingChange.order(:id).map { |c| {id: c.reservation_id, action: c.action, actor: c.actor_id} },
    messages: OutboundMessage.order(:id).map { |m| {kind: m.kind, to: m.waitlist_entry&.name || m.reservation.name, state: m.state, attempts: m.attempts} }
  }
end

# 伊藤さんの予約番号1と、待っている人を用意する。
def prepare(waiting: WAITING, others: 0, **)
  Waitlist.reset(capacity: 1 + others, **)
  travel_to at(8, 16, 12) do
    [[1, "伊藤"], [5, "参加者5"]].first(1 + others).each do |id, name|
      Reservation.create!(event: night, account: account(id), name:).changes_log.create!(action: "booked", actor: account(id))
    end
    waiting.each { |id, name| enter(id, name) }
  end
end
def cancel(id = 1) = Reservation.find(id).then { |r| r.cancel!(actor: r.account) }
# seats は、操作する直前に募集ページに表示されていた残席数。
def step(time, who, act)
  travel_to(time)
  seats, before = night.bookable_seats, WaitlistEntry.holding_seat.ids
  result = outcome { yield.then { |v| [true, false].include?(v) ? v : "ok" } }
  offered = WaitlistEntry.holding_seat.where.not(id: before).pluck(:name)
  {at: time.strftime("%F %H:%M"), who:, act:, seats:, result:, offered:}
end

data = {**BookingApp::VERSIONS, rules: [], own: [], overlaps: [], rollout: [], stops: [], outage: nil, effect: []}

# 申し込みを断る条件と、席が空いた理由の組み合わせ
SCENES = {
  expired: lambda {
    prepare
    [step(at(8, 16, 18), "伊藤", "cancel") { cancel },
     step(at(8, 18, 18, 5), "other", "book") { book },
     step(at(8, 18, 18, 20), "staff", "next") { night.offer_free_seats! },
     step(at(8, 20, 10), "森", "accept") { WaitlistEntry.find(2).accept! }]
  },
  held: lambda {
    Waitlist.reset
    [step(at(8, 17, 12), "holder", "hold") { night.hold!(account(6), "参加者6") },
     step(at(8, 17, 12, 5), "青木", "join") { night.join_waitlist!(account(2), "青木 葵") },
     step(at(8, 17, 12, 20), "other", "book") { book },
     step(at(8, 17, 18, 20), "staff", "next") { night.offer_free_seats! },
     step(at(8, 18, 9), "青木", "accept") { WaitlistEntry.find(1).accept! }]
  },
  alone: lambda {
    prepare(waiting: WAITING.first(1))
    [step(at(8, 16, 18), "伊藤", "cancel") { cancel },
     step(at(8, 18, 18, 5), "other", "book") { book }]
  }
}.freeze
{merged: :merged, until_moved: :until_moved, waiting: nil}.each do |rule, variant|
  SCENES.each do |scene, play|
    data[:rules] << apart { Waitlist.load_app(variant); {rule:, scene:, steps: play.call, **state} }
  end
end

# 案内中の青木さんの予約が、承諾する前に別の経路で確定する。
OWN = {
  # 待っている人は1人で、2席が空いた。青木さんに案内した席のほかに、募集ページにも1席が表示されている。
  page: lambda {
    prepare(waiting: WAITING.first(1), others: 1)
    [step(at(8, 16, 18), "伊藤", "cancel") { cancel },
     step(at(8, 16, 18, 10), "other", "cancel") { cancel(2) },
     step(at(8, 16, 18, 30), "青木", "join") { WaitlistEntry.create!(event: night, account: account(2), name: "青木 葵") },
     step(at(8, 16, 19), "青木", "book") { book(2, "青木 葵") },
     step(at(8, 16, 20), "青木", "accept") { WaitlistEntry.find(1).accept! }]
  },
  # 支払いの期限を過ぎてからキャンセル待ちに登録した後で、支払いの結果が届く。
  paid: lambda {
    prepare(waiting: [], others: 2)
    [step(at(8, 16, 17, 30), "青木", "hold") { night.hold!(account(2), "青木 葵") },
     step(at(8, 16, 17, 50), "青木", "join") { night.join_waitlist!(account(2), "青木 葵") },
     step(at(8, 16, 18), "伊藤", "cancel") { cancel },
     step(at(8, 16, 18, 5), "青木", "pay") { Reservation.find(3).confirm },
     step(at(8, 16, 19), "森", "join") { night.join_waitlist!(account(3), "森") },
     step(at(8, 16, 20), "青木", "accept") { WaitlistEntry.find(1).accept! }]
  }
}.freeze
[:merged, nil].product(OWN.keys).each do |variant, scene|
  data[:own] << apart { Waitlist.load_app(variant); {code: variant || :fixed, scene:, steps: OWN[scene].call, **state} }
end

# スレッドごとに現在の時刻を変える。期限の直前と直後の操作を重ねるために使う。
module ThreadClock
  def now(...) = Thread.current[:now] || super
end
# 期限の判定に使った時刻が分かるように、日時を置き換えずに記録する。
# マシンが遅いときに、待っていないSQLを「待った」と記録しないように、間隔は既定の0.12秒より長くする。
class ClockTurns < Turns
  def initialize = super(pause: 0.24)

  private

  def fill(payload)
    values = payload[:binds].map { |b| b.respond_to?(:value_for_database) ? b.value_for_database : b }
    payload[:sql].delete("`").gsub("?") { ActiveRecord::Base.connection.quote(values.shift) }
  end
end
# 2つの操作を同時に実行する。A は期限の1秒前、B は1秒後に始まる。
OVERLAPS = {
  next: lambda {
    entry, target = WaitlistEntry.find(1).tap(&:event), night
    [-> { entry.accept! }, -> { target.offer_free_seats! }]
  },
  booking: lambda {
    entry, target, guest = WaitlistEntry.find(1).tap(&:event), night, account(5)
    [-> { entry.accept! }, -> { BookingIntake.call(event: target, account: guest, name: "参加者5", source: "web") }]
  },
  cancels: lambda {
    [1, 2].map { |id| Reservation.find(id).tap { |r| r.event; r.account } }.map { |r| -> { r.cancel!(actor: r.account) } }
  },
  # 次の人への案内が先にロックを取得し、期限の前に始まった承諾が待つ。イベントの行をロックする場合だけ記録する。
  waited: lambda {
    entry, target = WaitlistEntry.find(1).tap(&:event), night
    [-> { target.offer_free_seats! }, -> { entry.accept! }]
  }
}.freeze
# 図に表示しないSQL。予約や待っている人の状態を変えず、ロックも取得しない。
SKIP = /\ASELECT (?:events|accounts)\.(?!.*FOR UPDATE)|INTO booking_changes|SELECT 1 AS one FROM (?:reservations|waitlist_entries).*state = 'offered'|SELECT 1 AS one FROM reservations/
[*%w[none entry event].product(OVERLAPS.keys - [:waited]), ["event", :waited]].each do |lock, overlap|
  data[:overlaps] << apart do
    Waitlist.load_app(lock == "event" ? nil : lock)
    Time.singleton_class.prepend(ThreadClock)
    prepare(waiting: overlap == :booking ? WAITING.first(1) : WAITING, others: overlap == :cancels ? 1 : 0)
    travel_to(at(8, 16, 18)) { cancel } unless overlap == :cancels
    times = overlap == :cancels ? [at(8, 16, 18)] * 2 : [at(8, 18, 17, 59, 59), at(8, 18, 18, 0, 1)]
    times.reverse! if overlap == :waited
    jobs = OVERLAPS[overlap].call.zip(times).map do |job, time|
      lambda do
        ActiveRecord::Base.lease_connection.connect!
        Thread.current[:now] = time
        job.call
      end
    end
    got = ClockTurns.new.run(%w[A B].zip(jobs).to_h)
    beats = got[:beats].reject { |b| b[:sql].match?(SKIP) }
    {lock:, overlap:, results: got[:results], beats:, **travel_to(at(8, 18, 18, 0, 2)) { state }}
  end
end

# サーバーごとに違うバージョンを使う。前のバージョンは、第76章までのコード。
MAILS = FakeDelivery.new
UP = WebServer.run(MAILS)
DOWN = TCPServer.open("127.0.0.1", 0) { |s| s.addr[1] }
def on_version(version)
  apart do
    version == "new" ? Waitlist.load_app : Dir[File.join(BookingApp::ROOT, "app/models/*.rb")].sort.each { |f| load f }
    DeliveryService.port = UP
    yield
  end
end
[false, true].product(%w[old new], %w[old new]).each do |enabled, web, job|
  apart { Waitlist.load_app; prepare(enabled:, waiting: enabled ? WAITING.first(1) : []) }
  travel_to(at(8, 16, 18))
  on_version("new") { cancel }
  travel_to(at(8, 16, 18, 5))
  booked = on_version(web) { outcome { book && "ok" } }
  travel_to(at(8, 16, 20))
  accepted = on_version("new") { WaitlistEntry.first&.accept! }
  travel_to(at(8, 16, 20, 1))
  sent = on_version(job) { outcome { DispatchMessagesJob.new.perform && "ok" } }
  data[:rollout] << {enabled:, web:, job:, booked:, accepted:, sent:, **on_version("new") { state }}
end

# キャンセルと案内の途中で、プロセスを強制終了する。その後、画面のボタンと1分ごとのジョブを実行する。
[["two_commits", [1, :finish]], ["one_commit", [1, :start]], ["one_commit", [1, :finish]]].each do |way, kill|
  load_way = -> { Waitlist.load_app(way == "one_commit" ? nil : way); DeliveryService.port = UP }
  apart { load_way.call; prepare }
  travel_to(at(8, 16, 18))
  apart { load_way.call; Trace.new(Tempfile.new.path, kill:).watch { cancel } }
  stopped = apart { load_way.call; state }
  travel_to(at(8, 16, 18, 10))
  resumed = apart { load_way.call; 2.times { night.offer_free_seats! }; DispatchMessagesJob.new.perform; state }
  data[:stops] << {way:, kill: kill.last, stopped:, resumed:}
end

# 配信サービスが8月16日の18時から翌朝8時40分まで停止した。DispatchMessagesJob は1分ごとに実行する。
Waitlist.load_app
prepare
travel_to(at(8, 16, 18)) { cancel }
offer = OutboundMessage.sole
tries, time = [], at(8, 16, 18)
while time < at(8, 17, 9)
  travel_to(time)
  DeliveryService.port = time < at(8, 17, 8, 40) ? DOWN : UP
  if time == at(8, 17, 8, 50)
    # 復旧した後に受け付けた、別のイベントの予約
    other = Event.create!(id: 8, title: "写真教室", capacity: 6, organizer_id: 4, starts_at: at(9, 5, 10), closes_at: at(9, 4, 18))
    BookingIntake.call(event: other, account: account(5), name: "参加者5", source: "web")
  end
  was = offer.reload.attempts
  DispatchMessagesJob.new.perform
  tries << time.strftime("%F %H:%M") if offer.reload.attempts > was
  time += 1.minute
end
left = state[:messages]
# 9時に送信し直す。返事の期限は、変えない、送信した後に延ばす、延ばしてから送信する、の3通り。
travel_to at(8, 17, 9)
entry, longer = offer.waitlist_entry, at(8, 19, 9)
limit = entry.offered_until
mails = %i[keep after before].to_h do |order|
  MAILS.reset
  entry.update!(offered_until: order == :before ? longer : limit)
  offer.update!(state: "pending", attempts: 0)
  DispatchMessagesJob.new.perform
  entry.update!(offered_until: longer) if order == :after
  [order, {mail: MAILS.sent.sole, state: offer.reload.state, until: entry.offered_until.strftime("%F %H:%M")}]
end
data[:outage] = {tries:, left:, mails:}

# 8月16日18時から締め切りまでを、返事の期限と、期限を過ぎた席を次の人に案内する方法を変えて実行する。
# 3件のキャンセルと、案内してから承諾するまでの時間は架空の値で、4回とも同じ。nil は返事をしない人。
CANCELS = [at(8, 16, 18), at(8, 18, 20), at(8, 19, 8)].freeze
REPLIES = [nil, 39.hours + 40.minutes, 2.hours, nil, nil, 14.hours, 3.hours].freeze
# 受付担当が1日1回画面を開き、期限を過ぎた案内があればボタンを押す時刻
PRESS = [18, 20].freeze
def effect(auto)
  prepare(waiting: [*WAITING, *(7..13).map { |id| [id, "参加者#{id}"] }], others: 2)
  Reservation.create!(event: night, account: account(6), name: "参加者6")
  # 席ごとに、案内した人を順番に入れる。
  seats, presses, time = [], 0, CANCELS.first
  while time <= night.closes_at
    travel_to(time)
    WaitlistEntry.holding_seat.each do |entry|
      reply = REPLIES[entry.id - 1]
      entry.accept! if reply && entry.outbound_messages.sole.created_at + reply <= time
    end
    if (freed = CANCELS.index(time))
      seats << []
      cancel(freed + 1)
    end
    overdue = WaitlistEntry.overdue.exists?
    pressed = !auto && overdue && [time.hour, time.min] == PRESS
    presses += 1 if pressed
    night.offer_free_seats! if auto || pressed
    WaitlistEntry.where(state: "offered").where.not(id: seats.flatten).order(:id).each do |entry|
      seats.find { |ids| ids.empty? || WaitlistEntry.find(ids.last).state == "expired" } << entry.id
    end
    time += 10.minutes
  end
  {presses:, booked: Reservation.confirmed.where(source: "waitlist").count, seats: seats.each_with_index.map do |ids, i|
    offers = WaitlistEntry.find(ids).map do |entry|
      from, got = entry.outbound_messages.sole.created_at, entry.state == "accepted"
      to = got ? from + REPLIES[entry.id - 1] : entry.offered_until
      late = REPLIES[entry.id - 1]&.in_minutes&.to_i unless got
      {who: entry.id, from: from.strftime("%F %H:%M"), to: to.strftime("%F %H:%M"), got:, late:}.compact
    end
    {freed: CANCELS[i].strftime("%F %H:%M"), offers:}
  end}
end
[2, 1].product([false, true]).each do |days, auto|
  data[:effect] << {days:, auto:, **apart { Waitlist.load_app(days == 1 ? :one_day : nil); effect(auto) }}
end
File.write(File.join(__dir__, "records.json"), JSON.pretty_generate(data) + "\n")
puts "申し込みを断る条件、同時の操作、デプロイの途中、停止と復旧、効果を記録しました"
