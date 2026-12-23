# frozen_string_literal: true

# 今の設定でログインのCookieを発行し、渡されたCookieを読み取れるかを調べる。Cookieの値は記録しない。
require_relative "boot"
require_relative "app"

issuer = ActionDispatch::Integration::Session.new(Rails.application)
issuer.post("/login")
read = JSON.parse($stdin.read).to_h do |name, cookie|
  reader = ActionDispatch::Integration::Session.new(Rails.application)
  reader.get("/me", headers: {"Cookie" => "_booking=#{cookie}"})
  [name, reader.response.status]
end
puts JSON.generate({cookie: issuer.response.headers["Set-Cookie"][/_booking=([^;]+)/, 1], read:})
