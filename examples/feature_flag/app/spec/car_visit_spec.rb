require_relative "rails_helper"

#region spec
RSpec.describe "車で来場する参加者の申し込み", type: :request do
  def book(**form)
    post "/events/7/reservations", params: {reservation: {name: "森", **form}},
                                   headers: {"X-Member" => "3"}
    follow_redirect!
    response.parsed_body.at("main").text.squish
  end

  context "オンのとき" do
    before { Feature.create!(name: "car_visit", percentage: 100) }

    it "完了画面に、地図を送ることを表示する" do
      expect(book(car_visit: "1")).to include("駐車場の地図をメールで送ります")
    end
  end

  context "オフのとき" do
    before { Feature.create!(name: "car_visit", percentage: 0) }

    it "完了画面に、車の項目を表示しない" do
      expect(book).not_to include("車で来場する")
    end
  end
end
#endregion
