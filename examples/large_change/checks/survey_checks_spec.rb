require "rails_helper"
require "nokogiri"

RSpec.describe "レビューで足したテスト", type: :request do
  let(:event) { create_event }
  let!(:mine) { book(event, "伊藤") }
  let!(:others) { book(event, "森") }
  # メールに書いたURLのうち、ホスト名の後の部分
  def link(reservation) = URI(Nokogiri::HTML5(SurveyMailer.invite(reservation).body.decoded).at_css("a")["href"]).path
  def answer(path, rating)
    get path
    post Nokogiri::HTML5(response.body).at_css("form")["action"], params: {survey_answer: {rating:, comment: ""}}
  end

  it "同じメールから2回回答しても、保存するのは1件だけ" do
    [3, 5].each { |rating| answer(link(mine), rating) }
    expect(SurveyAnswer.where(reservation: mine).count).to eq(1)
  end

  it "URLの番号を1つ増やしても、ほかの人の名前は表示されない" do
    get link(mine).sub(/\d+/) { |number| number.to_i + 1 }
    expect(response.body).not_to include(others.name)
  end

  it "ほかの主催者は、回答を開けない" do
    log_in(create_event.organizer)
    get "/host/events/#{event.id}/survey"
    expect(response).to have_http_status(:not_found)
  end
end
