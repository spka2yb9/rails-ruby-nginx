# frozen_string_literal: true

require "rotp"

# 時刻から計算する6桁のコードを、RFC 6238の例とrotpの結果に照らし合わせ、受け付ける範囲を調べる。
module Codes
  RFC_SECRET = "12345678901234567890"
  RFC = {59 => "94287082", 1_111_111_109 => "07081804", 1_111_111_111 => "14050471", 1_234_567_890 => "89005924",
         2_000_000_000 => "69279037", 20_000_000_000 => "65353130"}.freeze
  SOURCE = File.read(File.join(Rails.root, "app/models/account.rb"))
  WINDOWS = {0 => "[step]", 1 => "[step, step - 1, step + 1]", 2 => "[step, step - 1, step + 1, step - 2, step + 2]"}.freeze

  module_function

  def rfc
    totp = Totp.new(RFC_SECRET, digits: 8)
    six = Totp.new(RFC_SECRET)
    base32 = ROTP::Base32.encode(RFC_SECRET)
    RFC.map do |seconds, expected|
      code = totp.code(Totp.step(Time.at(seconds)))
      raise "RFC 6238の例と違う" unless code == expected
      raise "rotpの結果と違う" unless ROTP::TOTP.new(base32).at(seconds) == six.code(Totp.step(Time.at(seconds)))

      {seconds:, step: Totp.step(Time.at(seconds)), code:}
    end
  end

  # 前後いくつまで受け付けるかを変える。
  def allow(window)
    code = SOURCE.sub(WINDOWS[1], WINDOWS.fetch(window))
    raise "範囲の行がない" unless code.include?(WINDOWS.fetch(window))

    Account.class_eval(code[/^  def accept_otp\?.*?^  end$/m])
  end

  # スマートフォンの時計のずれと、許す範囲ごとの結果。時刻は10時0分15秒に止める。
  def windows
    account = Account.find(4)
    account.update!(otp_secret: RFC_SECRET.unpack1("H*"))
    now = START + 15.seconds
    WINDOWS.keys.index_with do |window|
      allow(window)
      (-90..90).step(15).index_with do |offset|
        Account.where(id: 4).update_all(otp_last_step: 0)
        shown = Totp.new(RFC_SECRET).code(Totp.step(now + offset))
        {code: shown, accepted: account.accept_otp?(shown, now:)}
      end
    end
  ensure
    allow(1)
  end

  # 主催者がログインした直後に、同じコードを別のブラウザから送る。
  def reuse
    [true, false].index_with do |recorded|
      restore
      account = Account.find(4)
      account.update!(otp_secret: RFC_SECRET.unpack1("H*"))
      code = Totp.new(RFC_SECRET).code(Totp.step(Time.current))
      forget(!recorded)
      Array.new(2) { sign_in(code) }
    end
  ensure
    forget(false)
  end

  def forget(on)
    line = %(.where("otp_last_step < ?", found))
    source = SOURCE[/^  def accept_otp\?.*?^  end$/m]
    raise "使ったコードの行がない" unless source.include?(line)

    Account.class_eval(on ? source.sub(line, "") : source)
  end

  # パスワードとコードを順に送り、主催者のページを開く。
  def sign_in(code)
    browser = Browser.new
    browser.post("/login", email: "host@example.test", password: PASSWORD)
    before = browser.get("/organizations/1/events/7/roster").response.status
    browser.post("/login_code", code:)
    {after_password: before, code: browser.response.status, roster: browser.get("/organizations/1/events/7/roster").response.status}
  end

  # 偽の画面に入力された値を、別のブラウザから本物の予約サービスへ送る。
  def relayed
    restore
    browser = Browser.new
    browser.post("/login", email: "host@example.test", password: PASSWORD)
    password = browser.get("/organizations/1/events/7/roster").response.status
    Account.find(4).update!(otp_secret: RFC_SECRET.unpack1("H*"))
    {password:, totp: sign_in(Totp.new(RFC_SECRET).code(Totp.step(Time.current)))[:roster]}
  end

  # 同じコードを2つのリクエストが同時に使う。
  def race
    account = Account.find(4)
    account.update!(otp_secret: RFC_SECRET.unpack1("H*"))
    code = Totp.new(RFC_SECRET).code(Totp.step(Time.current))
    Array.new(10) do
      Account.where(id: 4).update_all(otp_last_step: 0)
      Array.new(2) { Thread.new { ActiveRecord::Base.connection_pool.with_connection { Account.find(4).accept_otp?(code) } } }.map(&:value).count(true)
    end.tally
  end

  def recovery
    restore
    account = Account.find(4)
    code = SecureRandom.alphanumeric(16)
    account.update!(otp_secret: RFC_SECRET.unpack1("H*"))
    account.recovery_codes.create!(digest: OpenSSL::Digest::SHA256.hexdigest(code))
    Array.new(2) { sign_in(code) }
  end

  # 間違ったコードを続けて送る。
  def guesses
    restore
    Account.find(4).update!(otp_secret: RFC_SECRET.unpack1("H*"))
    browser = Browser.new
    browser.post("/login", email: "host@example.test", password: PASSWORD)
    Array.new(7) { browser.post("/login_code", code: "000000").response.status }
  end
end
