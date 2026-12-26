# frozen_string_literal: true

# 届いた報告を1件ずつ再現する。引数に名前を渡すと、その報告だけを再現する。アプリはこのプロセスの中だけで動かす。
require_relative "boot"
require "action_dispatch/testing/integration"

DATA = {}
def report(name) = (DATA[name] = yield if ARGV.empty? || ARGV.include?(name.to_s))

# ログインの回数の上限に、ほかの報告の再現で使った回数を含めない。
def visitor(name = nil)
  Rails.cache.clear
  session = ActionDispatch::Integration::Session.new(Rails.application).tap(&:https!)
  session.host! "events.example.com"
  log_in(session, name) if name
  session
end

def log_in(session, name, password: ENV.fetch("LAB_LOGIN"), **params)
  session.get "/login"
  token = session.response.body[/name="authenticity_token" value="([^"]+)"/, 1]
  session.post "/login", params: {authenticity_token: token, email: "#{name}@example.test", password:, **params}
end

# 報告1　CSRFトークンを付けずに、APIへ送る。ログイン中のCookieだけの場合と、APIのトークンを付けた場合。
report(:api) do
  body = JSON.generate(reservation: {email: "mori@example.test", name: "森"})
  send = ->(session, headers) { session.post("/api/v1/events/7/reservations", params: body, headers: {"Content-Type" => "application/json", **headers}) }
  result = {cookie: send.(visitor("host"), {}), bearer: send.(visitor, {"Authorization" => "Bearer #{ENV.fetch("LAB_TOKEN")}"})}
  Reservation.where(account_id: 3).delete_all
  result
end

# 報告2　レスポンスヘッダー。Cookieは、名前と値を除いて属性だけを残す。
report(:headers) do
  page = visitor
  page.get "/events/7"
  names = %w[x-frame-options x-content-type-options referrer-policy strict-transport-security content-security-policy set-cookie]
  names.to_h { [it, page.response.headers[it]&.then { |v| Array(v).join("\n").sub(/\A_booking=[^;]+; /, "") }] }
end

# 報告3　ログインした後の移動先
report(:redirect) do
  session = visitor
  status = log_in(session, "aoki", return_to: "https://attacker.example.net/login")
  {status:, location: session.response.location}
end

# 報告5　写真教室（主催者はother）のインポート結果を、天体観測会の主催者（host）が開く。
report(:import) do
  %w[other host].to_h do |name|
    session = visitor(name)
    status = session.get("/host/events/8/roster_imports/1")
    rows = session.response.body.scan(%r{<tr>(.+?)</tr>}).map { |(cells)| cells.scan(%r{<td>(.*?)</td>}).flatten }
    [name, {status:, rows:}]
  end
end

# 報告6　間違ったパスワードを100回送る。
report(:guesses) do
  session = visitor
  Array.new(100) { log_in(session, "aoki", password: "wrong") }.tally
end

# 報告7　自分の予約番号、ほかの人の予約番号、存在しない番号
report(:numbers) do
  {own: 2, other: 1, missing: 999}.transform_values { |id| visitor("ito").get("/reservations/#{id}") }
end

puts JSON.pretty_generate(DATA)
