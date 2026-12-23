GUIDE = ApiClient.find_or_create_by!(name: "市民講座の案内サイト", organizer_id: 4)
GUEST = {email: "mori@example.test", name: "森"}.freeze

RSpec.describe "画面とAPI" do
  before { reset_events }

  def call_api
    session = ActionDispatch::Integration::Session.new(MemberApp).tap(&:https!)
    headers = {"Authorization" => "Bearer #{GUIDE.issue_token!}", "Content-Type" => "application/json"}
    session.post("/api/v1/events/7/reservations", params: JSON.generate(reservation: GUEST), headers:)
    [session.response.status, session.response.parsed_body]
  end

  it "本人が申し込むと、予約の画面にリダイレクトする" do
    expect(Screen.new(3).post("/events/7/reservations", reservation: {name: "森"})).to eq(303)
  end

  it "主催者は、担当していないイベントに予約を登録できない" do
    expect(Screen.new(4).post("/host/events/8/reservations", reservation: GUEST)).to eq(404)
  end

  it "満席のとき、APIは409とfullを返す" do
    Event.find(7).update!(capacity: 1)
    status, body = call_api
    expect([status, body.dig("error", "code")]).to eq([409, "full"])
  end
end
