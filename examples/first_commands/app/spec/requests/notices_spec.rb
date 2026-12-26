require "rails_helper"

RSpec.describe "募集ページ" do
  let(:path) { "/events/7" }
  before { get path }

  it "イベント名を表示する" do
    expect(response.status).to eq(200)
    expect(response.body).to include("夜の天体観測会")
  end

  it "開催日と開始・終了時刻を表示する" do
    expect(response.body).to include("8月21日 19:00〜21:00")
  end

  context "URLを間違えたとき" do
    let(:path) { "/event/7" }

    it "404を返す" do
      expect(response.status).to eq(404)
    end
  end
end
