# frozen_string_literal: true

require_relative "setup"
READ, SHOW = ENV.fetch("ROSTER").split(":")

RSpec.describe "名簿のSQLの本数" do
  include ActionDispatch::Integration::Runner
  def app = Rails.application
  before { host! "events.example.com"; post "/login/1" }

  #region spec
  def queries_for(people)
    count = 0
    counter = ->(event) { count += 1 if event.payload[:name] != "SCHEMA" }
    ActiveSupport::Notifications.subscribed(counter, "sql.active_record") do
      get roster_path(people)
    end
    count
  end

  it "3人でも30人でも同じ本数になる" do
    expect(queries_for(30)).to eq(queries_for(3))
  end
  #endregion

  def roster_path(people) = "/events/#{EVENT_IDS[people]}/roster?read=#{READ}&show=#{SHOW}"
end
