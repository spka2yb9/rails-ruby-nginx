require "rails_helper"

RSpec.describe "アンケートの送信", type: :request do
  let(:event) { create_event }

  it "ボタンを押すと、送信のジョブを登録する" do
    log_in(event.organizer)
    expect { post host_event_survey_path(event) }.to have_enqueued_job(SendSurveysJob).with(event)
  end

  it "ほかの主催者には404を返す" do
    log_in(create_event.organizer)
    expect { post host_event_survey_path(event) }.not_to have_enqueued_job
    expect(response).to have_http_status(:not_found)
  end

  it "フラグをオンにするまで、ボタンを表示しない" do
    log_in(event.organizer)
    get host_event_roster_path(event)
    expect(response.body).not_to include("アンケートを送る")
    Feature.create!(name: "survey", hosts: true)
    get host_event_roster_path(event)
    expect(response.body).to include("アンケートを送る")
  end
end
