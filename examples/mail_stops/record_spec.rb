# frozen_string_literal: true

require_relative "app"

MemberApp.routes.disable_clear_and_finalize = true
MemberApp.routes.draw do
  get "/draft/unsubscribe", to: "draft_unsubscribes#show"
  #region routes
  resource :unsubscribe, only: %i[show create]
  #endregion
end
MemberApp.routes.finalize!
[ActionMailer::Base, ActionController::Base].each { |base| base.prepend_view_path(File.join(__dir__, "views")) }
ActionMailer::Base.delivery_method = :test

EMAIL = "ito@example.test"
person = [{emailAddress: EMAIL}]
NOTICES = {
  "gone" => {notificationType: "Bounce", bounce: {bounceType: "Permanent", bounceSubType: "General", bouncedRecipients: person}},
  "full" => {notificationType: "Bounce", bounce: {bounceType: "Transient", bounceSubType: "MailboxFull", bouncedRecipients: person}},
  "complaint" => {notificationType: "Complaint", complaint: {complainedRecipients: person}}
}.freeze
data = {ruby: RUBY_VERSION, rails: Rails.version, mysql: ActiveRecord::Base.lease_connection.select_value("SELECT VERSION()"),
        notice: NOTICES["gone"], headers: nil, scenes: []}

RSpec.describe "メールの送信を止める", order: :defined do
  def account = Account.find(1)
  def sent = ActionMailer::Base.deliveries.tap(&:clear).then { yield; ActionMailer::Base.deliveries.size == 1 }

  %w[before after].each do |code|
    %w[gone full complaint asked scanned].each do |scene|
      it "#{code}　#{scene}" do
        MailStop.delete_all
        prepare_booking
        reservation = Event.find(7).reserve!(account, "伊藤")
        news = NewsMailer.upcoming(account, Event.find(7))
        data[:headers] ||= %w[List-Unsubscribe List-Unsubscribe-Post].to_h { |name| [name, news.header[name].value.sub(/token=[^>]+/, "token=…")] }
        path = news.header["List-Unsubscribe"].value[%r{example\.com(/[^>]+)>}, 1]
        path = "/draft#{path}" if code == "before"
        browser = ActionDispatch::Integration::Session.new(MemberApp)

        DeliveryNotice.receive(NOTICES[scene]) if NOTICES[scene] && code == "after"
        browser.get(path) if scene == "scanned" || (scene == "asked" && code == "before")
        browser.post(path, params: {"List-Unsubscribe" => "One-Click"}) if scene == "asked" && code == "after"
        expect(browser.response.status).to eq(200) unless NOTICES[scene]

        data[:scenes] << {code:, scene:, reasons: MailStop.pluck(:reason),
                          confirm: sent { ReservationMailer.confirmed(reservation).deliver_now },
                          news: sent { NewsMailer.upcoming(account, Event.find(7)).deliver_now }}
      end
    end
  end

  it "結果が、修正の前後で変わる" do
    result = data[:scenes].group_by { |s| s[:code] }.transform_values { |list| list.map { |s| [s[:confirm], s[:news]] } }
    expect(result).to eq(
      "before" => [[true, true], [true, true], [true, true], [true, false], [true, false]],
      "after" => [[false, false], [true, true], [false, false], [true, false], [true, true]]
    )
  end

  it "誤ったトークンでは、404を返す" do
    browser = ActionDispatch::Integration::Session.new(MemberApp)
    browser.get("/unsubscribe?token=wrong")
    expect(browser.response.status).to eq(404)
  end

  after(:all) { File.write(File.join(__dir__, "records.json"), JSON.pretty_generate(data) + "\n") }
end
