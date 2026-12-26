require "rails_helper"

RSpec.describe "アンケートの集計", type: :request do
  let(:event) { create_event }

  it "回答した人の名前、満足度、感想を表示する" do
    SurveyAnswer.create!(reservation: book(event, "伊藤"), rating: 4, comment: "また参加したいです")
    log_in(event.organizer)
    get host_event_survey_path(event)
    expect(response.body).to include("伊藤", "満足", "また参加したいです")
  end

  it "回答がなければ、そのことを表示する" do
    log_in(event.organizer)
    get host_event_survey_path(event)
    expect(response.body).to include("回答はまだありません")
  end

  it "ほかの主催者には404を返す" do
    log_in(create_event.organizer)
    get host_event_survey_path(event)
    expect(response).to have_http_status(:not_found)
  end
end
