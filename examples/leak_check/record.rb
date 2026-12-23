# frozen_string_literal: true

# 7月8日から14日までのリクエストを順番に実行し、停止する順番、入れ替える認証情報、数え方ごとの結果を記録する。
require_relative "setup"
WORK = ENV.fetch("WORK")
SQL = File.read(File.join(__dir__, "seen.sql"))
SHELL = File.read(File.join(__dir__, "count.sh"))
SAVED = File.join(WORK, "saved.json")
def sql(name, seen = nil)
  text = SQL[/-- #region #{name}\n(.+?);\n-- #endregion/m, 1]
  seen ? text.gsub("2027-07-12 13:41:20", seen) : text
end
def on(text) = travel_to(at(text))
def db = ActiveRecord::Base.lease_connection
# 途中で書き換えたデータベースを、呼び出す前の状態に戻す。
def trial
  result = nil
  ActiveRecord::Base.transaction(requires_new: true) do
    result = yield
    raise ActiveRecord::Rollback
  end
  SITE.reload
  HOST.reload
  result
end
data = {ruby: RUBY_VERSION, rails: Rails.version, mysql: db.select_value("SELECT VERSION()")}

guide, guide2, staff, host, unknown = [GUIDE, GUIDE2, STAFF_HOME, HOST_PLACE, UNKNOWN].map { |a| Sender.new(a) }
fetch_rosters = lambda do |day|
  on("#{day} 07:00:02")
  guide.login(PASSWORD)
  [7, 12].each { |event| travel(1.second); guide.roster(event) }
end
cancel = ->(id, time) { on(time); Reservation.find(id).then { |r| r.change!(actor: r.account, action: "cancelled") } }
db.execute("ALTER TABLE reservations AUTO_INCREMENT = 4990")

# 公開された7月8日19時12分から、電話を受けた7月13日10時20分まで
fetch_rosters["09"]
on("09 20:11:30")
assert("天体観測会の申し込み", guide.apply(TOKEN, 7, "guide@example.test").status, 201)
on("09 21:40:12")
staff.login(PASSWORD)
travel(18.seconds)
staff.roster(7)
fetch_rosters["10"]
book_rows((5001..5300).to_a, at("10 12:00:03"))
[[21, 5001], [38, 5002], [52, 5003], [74, 5004], [101, 5005], [133, 5006]].each do |second, id|
  travel_to(at("10 12:00:00") + second)
  # 案内サイトから申し込んだ人は、まだ予約していない会員。席は埋まっている。
  Account.create!(id: 2000 + id, email: "late#{id}@example.test", password: PASSWORD)
  assert("満席", guide.apply(TOKEN, 12, "late#{id}@example.test").status, 409)
end
on("10 14:21:10")
Reservation.create!(id: 5331, event_id: 7, account_id: owner(5331), name: "参加者5331")
on("10 14:24:40")
host.login(PASSWORD)
on("10 14:25:10")
host.roster(12)
on("10 15:36:05")
host.roster(12)
# 7月10日の夜までの予約とキャンセル。予約番号は第67・68章の記録に合わせる。
gone = (0..20).map { |i| 5011 + 13 * i } + [5187, 5203]
later = (5301..5379).to_a - [5331, 5338, 5346, 5361, 5374, 5376]
Event.find(12).update!(capacity: 350)
Reservation.where(id: gone).update_all(status: "cancelled")
book_rows(later, at("10 19:12:00"))
assert("7月10日の夜の予約", Reservation.confirmed.where(event_id: 12).count, 350)
9.times do |i|
  on("11 02:14:09")
  travel((i * 19).seconds)
  io = StringIO.new
  before, ActionController::Base.logger = ActionController::Base.logger, Logger.new(io, formatter: ->(_, _, _, m) { "#{m}\n" })
  unknown.apply(TOKEN, 12, i == 8 ? "member5120@example.test" : "nobody#{i}@example.test")
  ActionController::Base.logger = before
  data[:parameters] = io.string[/^ *(Parameters: .+)$/, 1]
end
fetch_rosters["11"]
cancel[5044, "11 09:20"]
on("11 10:02:27")
host.login(PASSWORD)
[12, 7].each { |event| travel(14.seconds); host.roster(event) }
on("11 18:40:55")
guide.apply(TOKEN, 7, "none@example.test")
cancel[5160, "11 21:05"]
fetch_rosters["12"]
cancel[5254, "12 13:30"]
cancel[5312, "12 18:47"]
on("12 20:15:33")
host.login(PASSWORD)
travel(9.seconds)
host.roster(12)
views = []
look = ->(time) { on(time); views << [time, JSON.parse(unknown.roster(12).body).map(&:first)] }
on("12 22:41:07")
unknown.login(PASSWORD)
look["12 22:41:20"]
on("12 22:42:02")
unknown.roster(8)
look["12 22:43:31"]
fetch_rosters["13"]
cancel[5085, "13 08:05"]
cancel[5228, "13 09:12"]
on("13 09:38:15")
unknown.login(PASSWORD)
look["13 09:38:29"]
data[:views] = views.map { |time, ids| {time:, people: ids.size} }

# 案内サイトから届いたハッシュ値を、保存してあるハッシュ値と照合する。
sent = IO.popen({"BOOKING_API_TOKEN" => TOKEN}, ["bash", "-c", SHELL[/#region digest\n(.+?)#endregion/m, 1]], &:read)
data[:digest] = {characters: sent[/\h+/].size, name: ApiClient.find_by(token_digest: sent[/\h+/])&.name}

# 対応の順番ごとに、10時20分より後の操作とリクエストを時刻の順に実行する。
asks = [["10:34:50", :apply, -> { unknown.apply(TOKEN, 12, "member5121@example.test") }],
        ["10:52:40", :roster, -> { unknown.roster(7) }]]
acts = {save: -> { StopAccess.save(SITE, SAVED) }, token: -> { StopAccess.token(SITE) }, account: -> { StopAccess.account(HOST) }}
unknown.quiet = true
data[:orders] = {late: %w[11:40 save 11:41 token 11:42 account], stop: %w[10:23 token 10:24 account 11:40 save],
                 save: %w[10:23 save 10:24 token 10:25 account]}.map do |way, plan|
  trial do
    todo = plan.each_slice(2).map { |time, key| [time, key.to_sym, acts.fetch(key.to_sym)] }
    steps = (todo + asks).sort_by(&:first).map do |time, key, work|
      on("13 #{time}")
      result = work.call
      request = result.respond_to?(:status)
      rows = JSON.parse(result.body).size if request && key == :roster && result.status == 200
      {at: time[0, 5], key:, **(request ? {status: result.status, rows:}.compact : {})}
    end
    saved = JSON.parse(File.read(SAVED))
    {way:, steps:, logins: saved["logins"].size, digest: saved["token_digest"] == ApiClient.digest(TOKEN)}
  end
end

# 認証情報を1つずつ入れ替え、漏れた認証情報と、ほかの参加者のCookieが使えるかを調べる。
on("13 10:24")
mori = Sender.new("192.0.2.150", quiet: true)
mori.login(PASSWORD, email: "mori@example.test")
with_secret = lambda do |secret, &work|
  # Cookieの暗号化に使う値を、別の secret_key_base で起動したときの値に入れ替える。
  new = {"action_dispatch.secret_key_base" => secret, "action_dispatch.key_generator" => MemberApp.key_generator(secret)}
  old = MemberApp.env_config.slice(*new.keys)
  MemberApp.env_config.merge!(new)
  work.call
ensure
  MemberApp.env_config.merge!(old)
end
data[:rotation] = trial do
  fresh = nil
  # 申し込みのたびに、まだ予約していない別の会員を使う。
  people = (5101..5120).map { |id| "member#{id}@example.test" }.each
  check = lambda do |step|
    {step:, token: unknown.apply(TOKEN, 7, people.next).status,
     password: Sender.new(UNKNOWN, quiet: true).login(PASSWORD).status,
     cookie: unknown.roster(12).status, member: mori.ticket(5041).status,
     fresh: fresh && Sender.new(GUIDE, quiet: true).apply(fresh, 7, people.next).status}
  end
  steps = [check[:none]]
  fresh = SITE.issue_token!
  steps << check[:token]
  HOST.update!(password: SecureRandom.base58(24))
  steps << check[:password]
  HOST.replace_password!(SecureRandom.base58(24))
  steps << check[:logins]
  steps << with_secret.call(SecureRandom.hex(64)) { check[:secret] }
end

# 漏れた認証情報と同じ権限で、できる操作を1つずつ試す。
data[:scope] = trial do
  user = Sender.new(UNKNOWN, quiet: true)
  # guide@example.test の会員は、流星群の観測会をまだ予約していない。
  by_token = {meteor: [12, "guide"], night: [7, "member5121"], photo: [8, "member5121"]}
             .transform_values { |event, name| user.apply(TOKEN, event, "#{name}@example.test").status }
  by_token[:roster] = user.session.get("/events/12/roster", headers: {"Authorization" => "Bearer #{TOKEN}"})
  user.login(PASSWORD)
  {token: by_token, host: {meteor: user.roster(12).status, night: user.roster(7).status, photo: user.roster(8).status,
                           ticket: user.ticket(5002).status, proxy: user.host_apply(7, "member5122@example.test").status}}
end

# 実際に行った対応。記録を保存してから止める。
unknown.quiet = false
on("13 10:23")
StopAccess.save(SITE, SAVED)
rows = db.select_rows(sql("logins"))
on("13 10:24")
StopAccess.token(SITE)
on("13 10:25")
StopAccess.account(HOST)
on("13 10:34:50")
unknown.apply(TOKEN, 12, "member5121@example.test")
on("13 10:48:12")
guide2.apply(TOKEN, 7, "none@example.test")
on("13 10:52:40")
unknown.roster(7)
cancel[5342, "13 10:47"]

# 保存したログイン記録と、ロードバランサーのログの POST /login を、時刻で照合する。
random = Random.new(69)
opened, closed = at("08 19:12:00"), at("13 11:30:00")
noise = Array.new(420) do |i|
  method, path, status = [["GET", "/events/12", 200], ["GET", "/reservations/#{5001 + random.rand(300)}", 200], ["POST", "/login", 204]][i % 3]
  {time: opened + random.rand(closed - opened).round, address: "192.0.2.#{100 + random.rand(100)}", method:, path:, status:}
end
lines = (BALANCER + noise).sort_by { |r| r[:time] }
data[:logins] = rows.map do |id, account, time|
  at_login = ActiveSupport::TimeZone["UTC"].local_to_utc(time).in_time_zone
  found = lines.select { |r| r[:path] == "/login" && r[:status] == 204 && (r[:time] - at_login).abs <= 1 }
  assert("ログイン記録#{id}と同じ時刻のログイン", found.size, 1)
  {id:, account:, time: at_login.strftime("%d %H:%M:%S"), address: found.first[:address]}
end
lines.group_by { |r| r[:time].strftime("%m%d") }.each do |day, group|
  File.write(File.join(WORK, "alb-#{day}.log"), group.map.with_index { |r, i|
    target = "10.0.1.1#{1 + i % 3}:80"
    ["https", (r[:time] + 0.2).utc.iso8601(6), "app/events/50dc6c495c0c9188", "#{r[:address]}:#{41_000 + i}", target, "0.001 0.082 0.000",
     r[:status], r[:status], 512, 1024, %("#{r[:method]} https://events.example.com:443#{r[:path]} HTTP/1.1"),
     %("-" - - - "-" "events.example.com" "-" 0), (r[:time] + 0.1).utc.iso8601(6), %("forward" "-" "-"), %("#{target}" "#{r[:status]}" "-" "-" TID_0)].join(" ")
  }.join("\n") + "\n")
end

# 連絡する相手の数え方を比べる。
on("13 11:00")
seen = views.flat_map(&:last).uniq
utc = ->(time) { at(time).utc.strftime("%F %T") }
now = Reservation.confirmed.where(event_id: 12).ids
data[:people] = {now: db.select_value(sql("now")), last: db.select_value(sql("seen", utc[views.last.first])),
                 views: seen.size, scope: (seen | Reservation.confirmed.where(event_id: 7).ids).size}
assert("閲覧された時刻の名簿", views.map { |time, _| db.select_value(sql("seen", utc[time])) }, views.map { |_, ids| ids.size })
data[:night] = Reservation.confirmed.where(event_id: 7).ids
data[:gone] = (seen - now).map { |id| {id:, at: BookingChange.find_by(reservation_id: id, action: "cancelled").created_at.in_time_zone.strftime("%d %H:%M")} }

# 再開した後のリクエスト。送信元のIPアドレスを確認する前と後を比べる。
on("14 14:05")
restart = lambda do |way|
  trial do
    fresh = SITE.issue_token!
    SITE.update!(allowed_addresses: [GUIDE, GUIDE2])
    from = ->(address, token, id) { Sender.new(address, quiet: true).apply(token, 7, "member#{id}@example.test").status }
    unknown.quiet = true
    {way:, guide: from[GUIDE, fresh, 5101], old: from[UNKNOWN, TOKEN, 5102], again: from[UNKNOWN, fresh, 5103],
     added: from[GUIDE3, fresh, 5104], cookie: unknown.roster(12).status}
  end
end
data[:restart] = [restart[:token]]
require_relative "check_address"
data[:restart] << restart[:address]
# IPアドレスを登録していない案内サイトは、例外にならずに拒否される。
data[:unregistered] = trial do
  fresh = SITE.issue_token!
  SITE.update!(allowed_addresses: nil)
  Sender.new(GUIDE, quiet: true).apply(fresh, 7, "member5101@example.test").status
end

# 名簿を開いた記録
require_relative "roster_view"
RosterView.create_table
on("14 14:20:31")
word = SecureRandom.base58(24)
HOST.replace_password!(word)
host.quiet = true
host.login(word)
host.roster(12)
data[:audit] = RosterView.all.map { |r| {time: r.created_at.in_time_zone.strftime("%d %H:%M:%S"), event: r.event_id, account: r.account_id, address: r.address, people: r.people} }

text = JSON.pretty_generate(data)
raise "認証情報が記録に残っています" if [TOKEN, PASSWORD, word, ApiClient.digest(TOKEN)].any? { |s| text.include?(s) }
File.write(File.join(WORK, "data.json"), text)
