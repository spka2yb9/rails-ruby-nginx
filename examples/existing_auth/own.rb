# frozen_string_literal: true

# 第13章で自分で書いたログインを操作する。
require_relative "../member_setup"
require_relative "browser"

# head だけを書いて return を付けなかった場合と、head を2回呼び出した場合に発生する例外を調べる。
class HeadController < MemberController
  def without_return
    account = nil
    head 401 unless account
    account.logins.create!(expires_at: 2.hours.from_now)
  end

  def twice
    head 401
    head 204
  end
end
error_of = lambda do |action|
  HeadController.action(action).call(Rack::MockRequest.env_for("https://www.example.com/"))
rescue NoMethodError, AbstractController::DoubleRenderError => error
  [error.class.name, error.message[/[^.]+/]]
end

password = SecureRandom.hex(12)
aoki = Account.create!(email: "aoki@example.com", password:)
host = Account.create!(email: "host@example.com", password:)
event = Event.create!(organizer: host, closes_at: 1.day.from_now, capacity: 3)
event.reservations.create!(account: aoki, name: "青木 葵")

phone, computer = Array.new(2) { Browser.new(host: "www.example.com") }
sign_in = lambda do |browser, given|
  browser.request(:post, "/login", params: {email: "aoki@example.com", password: given, authenticity_token: browser.body("/form")})
end

steps = {
  guest: phone.request(:get, "/reservations/1"),
  wrong: sign_in.call(phone, "wrong-password"),
  login: sign_in.call(phone, password),
  open: phone.request(:get, "/reservations/1")
}
sign_in.call(computer, password)
steps[:reset] = Watch.run { aoki.replace_password!(password = SecureRandom.hex(12)) }
steps[:after_reset] = computer.request(:get, "/reservations/1")
sign_in.call(phone, password)
steps[:logout] = phone.request(:delete, "/logout", headers: {"X-CSRF-Token" => phone.body("/form")})

steps[:errors] = {without_return: error_of.call(:without_return), twice: error_of.call(:twice)}
steps[:digests] = [aoki, Account.create!(email: "ito@example.com", password:)].map(&:password_digest).uniq.size

File.write(ARGV.fetch(0), JSON.pretty_generate(steps))
