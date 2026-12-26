# frozen_string_literal: true

# Railsの認証ジェネレーターで作ったログインを操作する。生成したアプリの bin/rails runner で実行する。
require_relative "browser"

User.has_many :reservations
password = SecureRandom.hex(12)
aoki = User.create!(email_address: "aoki@example.com", password:)
aoki.reservations.create!(name: "青木 葵")

phone, computer, visitor = Array.new(3) { Browser.new }
sign_in = lambda do |browser, given, email_address = "aoki@example.com"|
  browser.request(:post, "/session", params: {email_address:, password: given, authenticity_token: browser.form_token("/session/new")})
end

visitor.body("/session/new")
steps = {
  guest: phone.request(:get, "/reservations/1"),
  wrong: sign_in.call(phone, "wrong-password"),
  login: sign_in.call(phone, password),
  open: phone.request(:get, "/reservations/1")
}
sign_in.call(computer, password)
password = SecureRandom.hex(12)
reset = {password:, password_confirmation: password, authenticity_token: visitor.form_token("/passwords/new")}
steps[:reset] = visitor.request(:patch, "/passwords/#{aoki.password_reset_token}", params: reset, headers: {"X-CSRF-Token" => visitor.page_token("/passwords/new")})
steps[:reset][:request] = "PATCH /passwords/（トークン）"
steps[:after_reset] = computer.request(:get, "/reservations/1")
sign_in.call(phone, password)
steps[:logout] = phone.request(:delete, "/session", headers: {"X-CSRF-Token" => phone.page_token("/")})

# 退会した会員の、ログイン中のブラウザ。
sign_in.call(computer, password)
aoki.update!(withdrawn_at: Time.current)
steps[:withdrawn] = computer.request(:get, "/reservations/1").slice(:status)
# 退会の処理でログイン記録を削除し、照合の対象からも退会した会員を除く。
aoki.sessions.destroy_all
steps[:closed] = computer.request(:get, "/reservations/1").slice(:status, :location)
steps[:closed_login] = User.where(withdrawn_at: nil).authenticate_by(email_address: aoki.email_address, password:).present?

steps[:json] = Browser.new.request(:get, "/reservations/1", headers: {"Accept" => "application/json"}).slice(:status, :location)

# 再設定用のリンクを、時刻やトークンの内容を変えて使う。
ito = User.create!(email_address: "ito@example.com", password:)
issued = Time.current.change(usec: 0)
issue = -> { travel_to(issued) { ito.reload.password_reset_token } }
use = lambda do |user, token, at|
  use_link(user, at:) do |browser, given|
    path = "/passwords/#{CGI.escape(token)}"
    [
      browser.request(:get, "#{path}/edit"),
      browser.request(:patch, path, params: {password: given, password_confirmation: given}, headers: {"X-CSRF-Token" => browser.page_token("/passwords/new")})
    ]
  end
end
token = issue.call
body, signature = token.split("--")
content = JSON.parse(Base64.decode64(body)).fetch("_rails")
encode = ->(value) { Base64.strict_encode64(JSON.generate("_rails" => value)) }
abort "トークンの形式が想定と違います" unless encode.call(content) == body
steps[:links] = {
  content: {
    account: content["data"].first == ito.id, salt: content["data"].last == ito.password_salt.last(10),
    minutes: (Time.iso8601(content["exp"]) - issued).to_i / 60
  },
  fresh: use.call(ito, token, issued),
  used: use.call(ito, token, issued),
  inside: use.call(ito, issue.call, issued + 15.minutes - 1.second),
  expired: use.call(ito, issue.call, issued + 15.minutes),
  # 署名はそのままにして、会員IDだけを青木さんのIDに書き換える。
  rewritten: use.call(aoki, "#{encode.call(content.merge("data" => [aoki.id, aoki.password_salt.last(10)]))}--#{signature}", issued),
  logged: File.read(Rails.root.join("log/development.log")).include?(CGI.escape(token))
}

# Rails 8.0が作る update には、ログイン記録を削除する行がない。その行を除いたメソッドに置き換えて再設定し、ログイン中の別の端末で画面を開く。
update = Rails.root.join("app/controllers/passwords_controller.rb").read[/^  def update\n.*?^  end\n/m]
update.sub!(/^ *@user\.sessions\.destroy_all\n/, "") or abort "ログイン記録を削除する行が見つかりません"
PasswordsController.class_eval(update)
sato = User.create!(email_address: "sato@example.com", password:)
booking = sato.reservations.create!(name: "佐藤 陸")
sign_in.call(computer, password, sato.email_address)
changed = use.call(sato, sato.password_reset_token, Time.current).fetch(:changed)
steps[:without_destroy] = {changed:, status: computer.request(:get, "/reservations/#{booking.id}").fetch(:status)}

File.write(ARGV.fetch(0), JSON.pretty_generate(steps))
