require "rails_helper"
require "nokogiri"

# 参加者に送ったメールのURLを開き、ステータスを保存する。メールの処理を取り消した後は、送ったときのURLを使う。
RSpec.describe "送ったメールのURL", type: :request do
  it "開いた結果を保存する" do
    reservation = book(create_event, "伊藤")
    path = "/reservations/#{reservation.id}/survey_answer/new"
    path = URI(Nokogiri::HTML5(SurveyMailer.invite(reservation).body.decoded).at_css("a")["href"]).path if File.exist?("app/mailers/survey_mailer.rb")
    status = begin
      get path
      response.status
    rescue ActionController::RoutingError
      404
    end
    File.write(ENV.fetch("LAB_OUT"), status)
  end
end
