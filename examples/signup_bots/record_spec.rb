# frozen_string_literal: true

# 第45章の会員登録の画面に、プログラムから60件のリクエストを送る。
# CAPTCHAの確認には、Cloudflareが公開しているテスト用の秘密鍵を使う。送信するのは、その鍵と教材用のトークンだけ。
# https://developers.cloudflare.com/turnstile/troubleshooting/testing/
require_relative "../event_forms/setup"
require_relative "../event_forms/signup/account"
require_relative "../event_forms/signup/base_controller"
require_relative "../event_forms/signup/form/signup_form"
require_relative "captcha"
FORMS = File.expand_path("../event_forms/signup/form", __dir__)
TIMES = 60
PASSES, FAILS = %w[1 2].map { "#{_1}x#{"0" * 31}AA" }
ActionController::Base.cache_store = :memory_store

data = {rails: Rails.version, times: TIMES}

RSpec.describe "プログラムから届く会員登録", order: :defined do
  after(:all) { File.write(File.join(__dir__, "records.json"), JSON.pretty_generate(data) + "\n") }

  def controller(limit: false, captcha: false)
    Object.send(:remove_const, :SignupsController) if Object.const_defined?(:SignupsController)
    load File.join(FORMS, "signups_controller.rb")
    SignupsController.view_paths = [File.join(FORMS, "views")]
    SignupsController.rate_limit(to: 5, within: 1.minute, only: :create) if limit && !captcha
    load File.join(__dir__, "signups_controller.rb") if captcha
    Rails.cache.clear
    ActionController::Base.cache_store.clear
  end

  def secret(value) = Rails.application.credentials.define_singleton_method(:turnstile_secret!) { value }

  # 画面を開いてCSRFトークンを取り出し、同じURLに送信する。ブラウザは使わない。
  def sign_up(number, from:, token: nil)
    session = ActionDispatch::Integration::Session.new(MemberApp).tap(&:https!)
    session.remote_addr = from
    session.get "/form"
    form = {email: "visitor#{number}@example.net", password: PASSWORD, name: "参加者#{number}"}
    session.post "/events/7/signups", params: {signup_form: form, authenticity_token: session.response.body, "cf-turnstile-response": token}.compact
    {status: session.response.status, errors: Nokogiri::HTML5(session.response.body).css("li").map(&:text)}
  rescue ActionController::TooManyRequests => e
    # この記録のアプリは例外をそのまま返す設定なので、本番環境で返すステータスコードに直す。
    {status: ActionDispatch::ExceptionWrapper.status_code_for_exception(e.class.name), errors: []}
  end

  def fresh
    seed
    Event.find(7).update!(capacity: 100)
  end

  def bots(spread:)
    fresh
    replies = Array.new(TIMES) { |i| sign_up(i + 1, from: spread ? "203.0.113.#{i + 1}" : "203.0.113.1") }
    {statuses: replies.map { _1[:status] }.tally, reservations: Reservation.where(event_id: 7).count, accounts: Account.count - PEOPLE.size}
  end

  it "対策ごとに、登録された件数を数える" do
    controller
    data[:none] = bots(spread: false)
    controller(limit: true)
    data[:limit] = bots(spread: false)
    controller(limit: true)
    data[:limit_spread] = bots(spread: true)
    controller(captcha: true)
    data[:captcha_spread] = bots(spread: true)
  end

  it "CAPTCHAのサービスの返事ごとに、1件の登録を試す" do
    controller(captcha: true)
    secret(PASSES)
    fresh
    data[:person] = {**sign_up(1, from: "198.51.100.1", token: "XXXX.DUMMY.TOKEN.XXXX"), reservations: Reservation.count}
    secret(FAILS)
    fresh
    data[:refused] = {**sign_up(2, from: "198.51.100.2", token: "XXXX.DUMMY.TOKEN.XXXX"), reservations: Reservation.count}
  end

  it "CAPTCHAのサービスが応答しないときに、登録を受け付ける" do
    server = TCPServer.new("127.0.0.1", 0)
    stub_const("Captcha::URL", URI("https://127.0.0.1:#{server.addr[1]}/siteverify"))
    lines = StringIO.new
    before, Rails.logger = Rails.logger, Logger.new(lines, formatter: ->(_, _, _, message) { "#{message}\n" })
    fresh
    started = Process.clock_gettime(Process::CLOCK_MONOTONIC)
    reply = sign_up(3, from: "198.51.100.3", token: "XXXX.DUMMY.TOKEN.XXXX")
    seconds = (Process.clock_gettime(Process::CLOCK_MONOTONIC) - started).round
    data[:silent] = {**reply, reservations: Reservation.count, seconds:, log: lines.string.lines.grep(/captcha/).map(&:strip)}
  ensure
    Rails.logger = before
    server&.close
  end
end
