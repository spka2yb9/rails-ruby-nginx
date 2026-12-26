# frozen_string_literal: true

# 担当者からの3つの依頼について、設定を変える前と後で同じ操作をする。引数は出力先のファイル。環境変数 OPTION で設定を1つ選ぶ。
require_relative "app"
require_relative "browser"

email = "aoki@example.com"
password = SecureRandom.alphanumeric(20)
User.create!(email:, password:)
log = StringIO.new
ActionController::Base.logger = ActiveSupport::Logger.new(log)

# ログイン画面を直接開いた場合と、ログインしていないときに予約の画面を開いた場合。
direct, asked = Array.new(2) { browser }
asked.get "/reservations/1"
[direct, asked].each { |http| sign_in(http, email, password) }

# ログインしてから29分後に開き、さらに31分後に開く。もう1台では「ログインしたままにする」を選ぶ。
# Deviseは、期限を過ぎると同じURLへ移してからログイン画面を表示するので、最後に開いた画面を残す。
opened = [false, true].to_h do |remember|
  http = browser
  sign_in(http, email, password, remember_me: remember ? "1" : "0")
  start = Time.current
  pages = [29.minutes, 60.minutes].map do |after|
    travel_to(start + after) do
      http.get "/reservations"
      http.follow_redirect! while http.response.redirect?
      http.request.path
    end
  end
  [remember ? "remember" : "plain", pages]
end

# 会員登録の画面に名前の欄を足して、名前も送る。
register(http = browser, "new@example.com", password, name: "森 光")

File.write(ARGV.fetch(0), JSON.generate(
  landing: {direct: answer(direct), asked: answer(asked)},
  timeout: opened,
  name: {status: http.response.status, saved: User.find_by!(email: "new@example.com").name, log: log.string[/Unpermitted parameters?: [^.]*/]}
))
