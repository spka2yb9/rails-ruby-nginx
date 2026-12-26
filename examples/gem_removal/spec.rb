# 3つの画面の今の表示を期待値にした、第91章の仕様化テスト。
RSpec.describe "貸し出しの画面", type: :request do
  let(:title) { "伊藤 さん（双眼鏡A、9月4日まで）" }

  before do
    Loan.create!(id: 1, borrower: "伊藤", item: "双眼鏡A", due_on: "2027-09-04")
  end

  it "一覧に、借りた人と返す日を表示する" do
    get "/loans"
    expect(response.body).to include(title)
  end

  it "受け渡し票に、借りた人と返す日を表示する" do
    get "/loans/1/slip"
    expect(response.body).to include(title)
  end

  it "CSVに、借りた人と返す日を出力する" do
    get "/loans.csv"
    expect(response.body).to include("1,#{title}")
  end
end
