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

  it "1つの予約に2件は保存できない" do
    SurveyAnswer.create!(reservation:, rating: 5)
    expect { SurveyAnswer.create!(reservation:, rating: 1) }.to raise_error(ActiveRecord::RecordNotUnique)
  end
end
