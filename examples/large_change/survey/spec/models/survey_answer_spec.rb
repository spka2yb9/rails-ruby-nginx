require "rails_helper"

RSpec.describe SurveyAnswer do
  let(:reservation) { book(create_event, "伊藤") }

  it "満足度を選ばないと保存できない" do
    expect(SurveyAnswer.new(reservation:)).not_to be_valid
  end

  it "感想は500文字まで保存できる" do
    expect(SurveyAnswer.new(reservation:, rating: 5, comment: "あ" * 500)).to be_valid
    expect(SurveyAnswer.new(reservation:, rating: 5, comment: "あ" * 501)).not_to be_valid
  end

  it "イベントごとに平均を計算する" do
    [5, 4, 4].each { |rating| SurveyAnswer.create!(reservation: book(reservation.event, "参加者"), rating:) }
    expect(reservation.event.average_rating).to eq(4.3)
  end
end
