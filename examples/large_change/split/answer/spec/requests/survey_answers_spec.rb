require "rails_helper"

RSpec.describe "アンケートへの回答", type: :request do
  let(:reservation) { book(create_event, "伊藤") }
  let(:token) { reservation.generate_token_for(:survey) }

  it "予約した人の名前を表示する" do
    get survey_path(token)
    expect(response.body).to include("伊藤 さん")
  end

  it "2回送ると、後の回答だけを残す" do
    [3, 5].each { |rating| post survey_path(token), params: {survey_answer: {rating:, comment: ""}} }
    expect(SurveyAnswer.sole.rating).to eq(5)
  end

  it "満足度を選んでいなければ、画面に戻してメッセージを表示する" do
    post survey_path(token), params: {survey_answer: {rating: "", comment: ""}}
    expect(response).to have_http_status(:unprocessable_content)
    expect(response.body).to include('role="alert"')
  end

  it "予約番号や、書き換えたトークンでは開けない" do
    [reservation.id, token.sub(/\A./) { |c| c == "e" ? "f" : "e" }].each do |wrong|
      get survey_path(wrong)
      expect(response).to have_http_status(:not_found)
    end
  end
end
