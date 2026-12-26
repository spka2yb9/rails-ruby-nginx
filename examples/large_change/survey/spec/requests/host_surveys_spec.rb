require "rails_helper"

RSpec.describe "アンケートの集計", type: :request do
  let(:event) { create_event }
  before { log_in(event.organizer) }

  it "回答した人の名前、満足度、感想を表示する" do
    SurveyAnswer.create!(reservation: book(event, "伊藤"), rating: 4, comment: "また参加したいです")
    get host_event_survey_path(event)
    expect(response.body).to include("伊藤", "満足", "また参加したいです")
  end

  it "回答がなければ、そのことを表示する" do
    get host_event_survey_path(event)
    expect(response.body).to include("回答はまだありません")
  end

  it "ボタンを押すと、送信のジョブを登録する" do
    expect { post host_event_survey_path(event) }.to have_enqueued_job(SendSurveysJob).with(event)
  end
end
