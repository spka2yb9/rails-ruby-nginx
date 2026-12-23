# frozen_string_literal: true

RSpec.describe "写真クラブの担当者が見られるデータ" do
  before do
    Tables.reset
    Rails.cache = ActiveSupport::Cache::MemoryStore.new
    ActionMailer::Base.deliveries.clear
  end

  let(:photo) { Screen.new(5) }

  #region only_own
  def expect_only_own(text)
    expect(text).to include("写真教室").or include("森")
    expect(text).not_to include("天体観測会", "流星群", "伊藤", "青木")
  end
  #endregion

  it "名簿の画面", :roster do
    expect_only_own(photo.get("/organizations/2/events/8/roster"))
    photo.get("/organizations/2/events/7/roster")
    expect(photo.response.status).to eq(404)
  end

  #region export
  it "CSVの出力", :export do
    expect_only_own(photo.get("/organizations/2/export", event_ids: [8, 7]))
  end
  #endregion

  #region digest
  it "週に1回のメール", :digest do
    WeeklyDigestJob.perform_now(5, 2)
    expect_only_own(ActionMailer::Base.deliveries.last.body.decoded.force_encoding("UTF-8"))
  end

  it "退会した担当者には送らない", :digest do
    Membership.find_by!(account_id: 5).destroy!
    WeeklyDigestJob.perform_now(5, 2)
    expect(ActionMailer::Base.deliveries.size).to eq(0)
  end
  #endregion

  #region summary
  it "予約数の一覧のキャッシュ", :summary do
    Screen.new(4).get("/organizations/1/summary")
    expect_only_own(photo.get("/organizations/2/summary"))
  end
  #endregion

  it "人気のイベント", :ranking do
    expect_only_own(photo.get("/organizations/2/ranking"))
  end
end
