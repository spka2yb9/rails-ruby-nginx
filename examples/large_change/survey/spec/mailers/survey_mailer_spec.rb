require "rails_helper"

RSpec.describe SurveyMailer do
  it "回答のURLを書いて送る" do
    reservation = book(create_event, "伊藤")
    mail = SurveyMailer.invite(reservation)
    expect(mail.subject).to eq("子ども工作教室のアンケートのお願い")
    expect(mail.body.decoded).to include("/reservations/#{reservation.id}/survey_answer/new")
  end
end
