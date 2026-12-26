# rspec-rails を使わずに実行するため、rails_helper の代わりにアプリを直接読み込む。
require_relative "../../config/environment"
require "action_dispatch/testing/integration"

RSpec.describe "主催者によるイベントの編集" do
  # 1件のテストで追加した行は、終わったら元に戻す。
  around do |example|
    ActiveRecord::Base.transaction do
      example.run
      raise ActiveRecord::Rollback
    end
  end

  #region setup
  let(:http) { ActionDispatch::Integration::Session.new(Rails.application) }
  let!(:event) do
    Event.create!(title: "夜の天体観測会", capacity: 3,
                  starts_at: "2027-08-21 19:00", ends_at: "2027-08-21 20:00")
  end
  #endregion

  #region update
  it "終了日時を21時に直せる" do
    http.patch "/events/#{event.id}",
               params: {event: {ends_at: "2027-08-21T21:00"}}
    expect(http.response.status).to eq(303)
    expect(event.reload.ends_at).to eq(Time.zone.local(2027, 8, 21, 21))
  end

  it "終了が開始より前なら保存せず、理由を表示する" do
    expect {
      http.patch "/events/#{event.id}",
                 params: {event: {ends_at: "2027-08-21T09:00"}}
    }.not_to change { event.reload.ends_at }
    expect(http.response.status).to eq(422)
    expect(http.response.body).to include("終了日時は開始日時より後にしてください")
  end
  #endregion

  #region destroy
  it "予約があるイベントは削除せず、予約も残す" do
    event.reservations.create!(name: "青木 葵")
    expect { http.delete "/events/#{event.id}" }
      .not_to change { [Event.count, Reservation.count] }
    expect(http.response.status).to eq(422)
    expect(http.response.body).to include("予約が存在しているので削除できません")
  end
  #endregion
end
