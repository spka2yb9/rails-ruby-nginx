require "rails_helper"

# 回答が20件あるときに、集計の画面が発行するSQLを数える。
RSpec.describe "集計の画面のSQL", type: :request do
  it "数えて保存する" do
    event = create_event
    20.times { |i| SurveyAnswer.create!(reservation: book(event, "参加者#{i + 1}"), rating: 5) }
    log_in(event.organizer)
    sql = []
    subscriber = ->(notice) { sql << notice.payload[:sql] unless notice.payload[:name].in?(["SCHEMA", "TRANSACTION"]) }
    ActiveSupport::Notifications.subscribed(subscriber, "sql.active_record") { get "/host/events/#{event.id}/survey" }
    expect(response).to have_http_status(:ok)
    File.write(ENV.fetch("LAB_OUT"), JSON.generate(sql))
  end
end
