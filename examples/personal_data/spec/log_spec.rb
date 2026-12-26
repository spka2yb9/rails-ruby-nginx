# frozen_string_literal: true

require_relative "../app"
require "rspec/rails"

#region spec
RSpec.describe "予約の申し込み", type: :request do
  it "名前とメモをログに残さない" do
    log = StringIO.new
    Rails.logger.broadcast_to(ActiveSupport::Logger.new(log, level: :info))
    ticket = { name: "佐々木 遥", note: "双眼鏡を借りたい" }
    post "/events/7/reservations", params: { reservation: ticket }

    expect(response).to have_http_status(201)
    expect(log.string).to include("[FILTERED]")
    expect(log.string).not_to match(/佐々木|双眼鏡/)
  end
end
#endregion
