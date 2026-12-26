# frozen_string_literal: true

# 2つの書き方で作った同じ画面を、同じリクエストで試す。
RSpec.describe "持ち物のお知らせ" do
  let(:session) { ActionDispatch::Integration::Session.new(MemberApp) }
  let(:page) { session.get("/events/15") && session.response.body.force_encoding("UTF-8") }

  # 2つの書き方で、パラメーターの名前が違う。
  def save(**values)
    session.patch "/host/events/15/announcement", params: PLAIN ? {announcement: values} : values
    session.response.status
  end

  it "保存した文を、募集ページに表示する" do
    expect(save(body: "防寒着と飲み物")).to eq 302
    expect(page).to include("防寒着と飲み物")
  end

  it "200字を超える文は保存しない" do
    expect(save(body: "あ" * 201)).to eq 422
    expect(page).not_to include("あ")
  end

  # 集約とイベントを入れた書き方では、この1件だけが失敗する。
  it "エラーのときも、入力した文を編集画面に残す" do
    save(body: "あ" * 201)
    expect(session.response.body.force_encoding("UTF-8")).to include("あ" * 201)
  end

  it "終了日の翌日からは表示しない", :ends_on do
    save(body: "防寒着と飲み物", ends_on: "2027-07-31")
    travel_to(Time.zone.local(2027, 7, 31, 12)) { expect(page).to include("防寒着と飲み物") }
    session.reset!
    travel_to(Time.zone.local(2027, 8, 1, 12)) { expect(session.tap { |s| s.get("/events/15") }.response.body).not_to include("防寒着") }
  end

  it "終了日を空欄にすると、ずっと表示する", :ends_on do
    save(body: "防寒着と飲み物", ends_on: "")
    travel_to(Time.zone.local(2028, 1, 1)) { expect(page).to include("防寒着と飲み物") }
  end
end
