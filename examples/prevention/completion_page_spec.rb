# frozen_string_literal: true

# 第66章のアプリで完了画面のテストを実行する。環境変数 FIXED を指定すると、修正したコードを読み込む。
require "rack"
ENV["RAILS_LOG_FILE"] = File::NULL
Rack::Builder.parse_file(File.join(__dir__, "../full_disk/config.ru"))
if ENV["FIXED"].present?
  require_relative "reservations_controller"
  ActionController::Base.prepend_view_path(File.join(__dir__, "views"))
end
require "rspec/rails"

LabTables.create
ActiveRecord::Schema.define { add_column :events, :place, :string }
LabTables.fill(members: 1)
Event.update_all(place: "こもれび公園")

RSpec.describe "完了画面", type: :request do
  let(:reservation) { Reservation.create!(event_id: 12, account_id: 2, name: "伊藤") }
  before do
    stub_const("VenueMap::STORE", ActiveSupport::Cache::FileStore.new(Dir.mktmpdir))
    post "/login/2"
  end

  #region spec
  it "地図を保存できなくても、予約番号を表示する" do
    allow(MapService).to receive(:fetch).and_return("地図の画像")
    allow(File).to receive(:atomic_write).and_raise(Errno::ENOSPC)

    get "/reservations/#{reservation.id}"

    expect(response).to have_http_status(:ok)
    expect(response.body).to include("予約番号 #{reservation.id}")
  end
  #endregion

  it "地図サービスが応答しなくても、予約番号を表示する" do
    allow(MapService).to receive(:fetch).and_raise(Net::OpenTimeout)

    get "/reservations/#{reservation.id}"

    expect(response).to have_http_status(:ok)
    expect(response.body).to include("予約番号 #{reservation.id}", "会場はこもれび公園です")
  end
end
