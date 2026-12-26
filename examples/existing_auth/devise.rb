# frozen_string_literal: true

# Deviseのログインを操作する。生成したアプリの bin/rails runner で実行する。
require_relative "browser"

password = SecureRandom.hex(12)
aoki = User.create!(email: "aoki@example.com", password:)
aoki.reservations.create!(name: "青木 葵")

phone, computer, visitor = Array.new(3) { Browser.new }
sign_in = lambda do |browser, given, **options|
  user = {email: "aoki@example.com", password: given, **options}
  browser.request(:post, "/users/sign_in", params: {user:, authenticity_token: browser.form_token("/users/sign_in")})
end
sign_out = ->(browser) { browser.request(:delete, "/users/sign_out", headers: {"X-CSRF-Token" => browser.page_token("/")}) }

visitor.body("/users/sign_in")
steps = {
  guest: phone.request(:get, "/reservations/1"),
  wrong: sign_in.call(phone, "wrong-password"),
  login: sign_in.call(phone, password),
  open: phone.request(:get, "/reservations/1")
}
sign_in.call(computer, password)
password = SecureRandom.hex(12)
reset = {reset_password_token: aoki.send(:set_reset_password_token), password:, password_confirmation: password}
steps[:reset] = visitor.request(:put, "/users/password", params: {user: reset}, headers: {"X-CSRF-Token" => visitor.page_token("/users/sign_in")})
steps[:after_reset] = computer.request(:get, "/reservations/1")
sign_in.call(phone, password)
steps[:logout] = sign_out.call(phone)

# 「ログインしたままにする」を選び、ブラウザを閉じてセッションのCookieがなくなった後にもう一度開く。
steps[:remember] = sign_in.call(phone, password, remember_me: "1")
phone.close
steps[:reopen] = phone.request(:get, "/reservations/1")

# 退会した会員の、ログイン中のブラウザ。
sign_in.call(computer, password)
aoki.update!(withdrawn_at: Time.current)
steps[:withdrawn] = computer.request(:get, "/reservations/1").slice(:status)
load File.join(__dir__, "club/fixed/app/models/user.rb")
steps[:fixed] = computer.request(:get, "/reservations/1").slice(:status, :location, :calls)
steps[:fixed_login] = sign_in.call(Browser.new, password).slice(:status, :location)

steps[:json] = Browser.new.request(:get, "/reservations/1", headers: {"Accept" => "application/json"}).slice(:status, :json)

# 再設定用のリンクを、時刻やトークンの内容を変えて使う。
ito = User.create!(email: "ito@example.com", password:)
issued = Time.current.change(usec: 0)
issue = -> { travel_to(issued) { ito.reload.send(:set_reset_password_token) } }
use = lambda do |token, at|
  use_link(ito, at:) do |browser, given|
    user = {reset_password_token: token, password: given, password_confirmation: given}
    [
      browser.request(:get, "/users/password/edit", params: {reset_password_token: token}),
      browser.request(:put, "/users/password", params: {user:}, headers: {"X-CSRF-Token" => browser.page_token("/users/sign_in")})
    ]
  end
end
token = issue.call
limit = Devise.reset_password_within
steps[:links] = {
  hours: limit.in_hours.to_i,
  stored: {token: ito.reset_password_token == token, digest: ito.reset_password_token == Devise.token_generator.digest(User, :reset_password_token, token)},
  fresh: use.call(token, issued),
  cleared: ito.reload.values_at(:reset_password_token, :reset_password_sent_at) == [nil, nil],
  used: use.call(token, issued),
  inside: use.call(issue.call, issued + limit),
  expired: use.call(issue.call, issued + limit + 1.second),
  rewritten: use.call(issue.call.then { |given| given.sub(given[0], (given[0] == "a") ? "b" : "a") }, issued),
  logged: File.read(Rails.root.join("log/development.log")).include?(token)
}

method = ReservationsController.new.method(:authenticate_user!)
steps[:source] = {owner: method.owner.to_s, file: method.source_location.first[%r{devise-.*}], line: method.source_location.last}
steps[:lines] = File.readlines(method.source_location.first)[method.source_location.last - 2, 6]

File.write(ARGV.fetch(0), JSON.pretty_generate(steps))
