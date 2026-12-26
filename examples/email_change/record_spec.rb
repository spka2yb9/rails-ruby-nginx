# frozen_string_literal: true

require_relative "app"
require "active_support/testing/time_helpers"

MemberApp.routes.disable_clear_and_finalize = true
MemberApp.routes.draw do
  post "/login", to: "logins#create"
  #region routes
  resource :email, only: %i[edit update]
  resource :new_email, only: %i[show create]
  #endregion
  patch "/draft_email", to: "draft_emails#update"
  patch "/asking_draft_email", to: "asking_draft_emails#update"
  patch "/silent_email", to: "silent_emails#update"
end
MemberApp.routes.finalize!
[ActionMailer::Base, ActionController::Base].each { |base| base.prepend_view_path(File.join(__dir__, "views")) }
ActionMailer::Base.delivery_method = :test

PASSWORD = SecureRandom.hex(12)
# 保存する時期と、今のパスワードを聞くかの組み合わせ
PATHS = {%w[now silent] => "/draft_email", %w[now asked] => "/asking_draft_email",
         %w[confirmed silent] => "/silent_email", %w[confirmed asked] => "/email"}.freeze
# typo は伊藤さんが入力を間違えた場合、shared は伊藤さんがログインしたままのパソコンで他人が変更した場合、taken は登録済みのアドレスを入力した場合
SCENES = {
  "typo" => {typed: "ito@nwe.example.test", password: PASSWORD, opens: false},
  "shared" => {typed: "stranger@example.test", password: "wrong", opens: true},
  "taken" => {typed: "aoki@example.test", password: PASSWORD, opens: false}
}.freeze
data = {ruby: RUBY_VERSION, rails: Rails.version, mysql: ActiveRecord::Base.lease_connection.select_value("SELECT VERSION()"), scenes: [], links: []}

RSpec.describe "メールアドレスの変更", order: :defined do
  include ActiveSupport::Testing::TimeHelpers

  def ito = Account.find(1)
  def mails = ActionMailer::Base.deliveries

  def login(email, password = PASSWORD)
    ActionDispatch::Integration::Session.new(MemberApp).tap { |b| b.post("/login", params: {email:, password:}) }
  end

  def send_form(browser, path, typed, password: PASSWORD)
    now = path.include?("draft")
    account = {(now ? :email : :new_email) => typed}
    account[:password_challenge] = password unless path.match?(%r{/(draft|silent)_email})
    browser.patch(path, params: {account:})
  end

  def message(browser)
    browser.follow_redirect! if browser.response.redirect?
    browser.response.body[%r{<p role="status">(.+?)</p>}, 1]
  end

  # 新しいメールアドレスに届いたメールのURL
  def link = mails.reverse.find { |m| m.body.to_s.include?("new_email") }&.then { |m| URI(m.body.to_s[/https:\S+/]).request_uri }

  before do
    prepare_booking
    [1, 2].each { |id| Account.find(id).update!(password: PASSWORD) }
    mails.clear
  end

  PATHS.each do |(timing, password), path|
    SCENES.each do |scene, input|
      it "#{timing}　#{password}　#{scene}" do
        browser = login("ito@example.test")
        send_form(browser, path, input[:typed], password: input[:password])
        record = {timing:, password:, scene:, message: message(browser), mails: mails.map { |m| [m.to.first, m.subject] }}
        browser.post(link) if input[:opens] && link
        data[:scenes] << record.merge(account: ito.slice(:email, :new_email), login: login("ito@example.test").response.status == 204)
      end
    end
  end

  it "確認が終わるまで変更せず、今のパスワードを聞くと、3つの場面のどれでも困らない" do
    email = data[:scenes].to_h { |s| [[s[:timing], s[:password], s[:scene]], s[:account]["email"]] }
    kept = PATHS.keys.select { |t, p| SCENES.keys.all? { |s| email[[t, p, s]] == "ito@example.test" } }
    expect(kept).to eq([%w[confirmed asked]])
    known, unknown = %w[taken typo].map { |s| data[:scenes].last(3).find { |r| r[:scene] == s } }
    expect(known[:message].sub("aoki@example.test", "")).to eq(unknown[:message].sub("ito@nwe.example.test", ""))
  end

  # 申し込んだ後に届いたリンクを、いろいろな条件で開く。
  {
    "ok" => ->(_browser) {},
    "late" => ->(_browser) { travel 61.minutes },
    "twice" => ->(browser) { browser.post(link) },
    "replaced" => ->(browser) { send_form(browser, "/email", "ito@next.example.test") },
    "reset" => ->(_browser) { ito.replace_password!(PASSWORD) },
    "scanned" => ->(_browser) {}
  }.each do |name, change|
    it "リンク　#{name}" do
      browser = login("ito@example.test")
      send_form(browser, "/email", "Ito@New.example.test ")
      path = link
      instance_exec(browser, &change)
      browser = login(ito.email) if name == "reset"
      browser.public_send(name == "scanned" ? :get : :post, path)
      data[:links] << {name:, status: browser.response.status, email: ito.email}
    end
  end

  it "リンク　ほかの人" do
    send_form(login("ito@example.test"), "/email", "ito@new.example.test")
    visitors = {"guest" => ActionDispatch::Integration::Session.new(MemberApp), "other" => login("aoki@example.test")}
    visitors.each do |name, browser|
      browser.post(link)
      data[:links] << {name:, status: browser.response.status, email: ito.email}
    end
  end

  it "申し込んだ後に、別の会員が同じアドレスを登録した" do
    browser = login("ito@example.test")
    send_form(browser, "/email", "ito@new.example.test")
    Account.find(3).update!(email: "ito@new.example.test")
    browser.post(link)
    data[:meanwhile] = {message: message(browser), email: ito.email}
    expect(ito.email).to eq("ito@example.test")
  end

  it "お知らせを停止した人は、アドレスを変えても停止したまま" do
    MailStop.create!(email: "ito@example.test", reason: "unsubscribed")
    ito.tap { |account| account.update!(new_email: "ito@new.example.test") }.confirm_new_email!
    expect(MailStop.covers?("ito@new.example.test", news: true)).to be(true)
    expect(MailStop.covers?("ito@new.example.test", news: false)).to be(false)
  end

  it "リンクが使えるのは、本人が1時間以内に1回だけ" do
    result = data[:links].to_h { |l| [l[:name], [l[:status], l[:email]]] }
    old, new = "ito@example.test", "ito@new.example.test"
    expect(result).to eq("ok" => [302, new], "late" => [404, old], "twice" => [404, new], "replaced" => [404, old],
                         "reset" => [404, old], "scanned" => [200, old], "guest" => [401, old], "other" => [404, old])
  end

  after { travel_back }
  after(:all) { File.write(File.join(__dir__, "records.json"), JSON.pretty_generate(data) + "\n") }
end
