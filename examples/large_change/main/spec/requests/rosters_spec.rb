require "rails_helper"

RSpec.describe "名簿", type: :request do
  let(:event) { create_event }

  it "主催者は名簿を開ける" do
    book(event, "伊藤")
    log_in(event.organizer)
    get "/host/events/#{event.id}/roster"
    expect(response.body).to include("伊藤")
  end

  it "ほかの主催者には404を返す" do
    log_in(create_event.organizer)
    get "/host/events/#{event.id}/roster"
    expect(response).to have_http_status(:not_found)
  end
end
