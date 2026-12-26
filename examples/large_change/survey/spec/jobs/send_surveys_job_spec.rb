require "rails_helper"

RSpec.describe SendSurveysJob do
  it "確定した予約にだけ送る" do
    event = create_event
    book(event, "伊藤")
    book(event, "森", status: "cancelled")
    expect { SendSurveysJob.perform_now(event) }.to have_enqueued_mail(SurveyMailer, :invite).once
  end
end
