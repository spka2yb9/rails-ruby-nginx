require "rails_helper"

RSpec.describe "予約の申し込み" do
  let(:event) { Event.create!(name: "天体観測会", starts_at: "2027-08-21 19:00", capacity: 1) }

  it "予約を保存し、完了画面へ移動する" do
    post "/events/#{event.id}/reservations", params: { name: "青木" }
    expect(response).to redirect_to(event.reservations.sole)
  end

  it "満席のときは409を返す" do
    event.reservations.create!(name: "森")
    post "/events/#{event.id}/reservations", params: { name: "青木" }
    expect(response).to have_http_status(:conflict)
  end
end
