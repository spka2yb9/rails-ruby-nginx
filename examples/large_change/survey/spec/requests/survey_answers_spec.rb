require "rails_helper"

RSpec.describe "アンケートへの回答", type: :request do
  let(:reservation) { book(create_event, "伊藤") }

  it "予約した人の名前を表示する" do
    get new_reservation_survey_answer_path(reservation)
    expect(response.body).to include("伊藤 さん")
  end

  it "回答を保存する" do
    post reservation_survey_answer_path(reservation), params: {survey_answer: {rating: 5, comment: "楽しかったです"}}
    expect(reservation.survey_answers.sole).to have_attributes(rating: 5, comment: "楽しかったです")
  end

  it "満足度を選んでいなければ、画面に戻してメッセージを表示する" do
    post reservation_survey_answer_path(reservation), params: {survey_answer: {rating: "", comment: ""}}
    expect(response).to have_http_status(:unprocessable_content)
    expect(response.body).to include('role="alert"')
  end
end
