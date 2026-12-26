require "rails_helper"

RSpec.describe SurveyMailer do
  it "予約番号の代わりに、トークンを入れたURLを送る" do
    reservation = book(create_event, "伊藤")
    mail = SurveyMailer.invite(reservation)
    expect(mail.subject).to eq("子ども工作教室のアンケートのお願い")
    expect(Reservation.find_by_token_for(:survey, mail.body.decoded[%r{/surveys/([^"]+)}, 1])).to eq(reservation)
  end
end
