require "rails_helper"

#region table
# 並びは、ログインなし、参加者、担当の主催者、別の主催者
ACCESS = {
  "/up" => [200, 200, 200, 200],
  "/login" => [200, 200, 200, 200],
  "/events" => [200, 200, 200, 200],
  "/events/:id" => [200, 200, 200, 200],
  "/reservations/:id" => [302, 200, 404, 404],
  "/reservations/:id/cancel" => [302, 200, 404, 404],
  "/host/events/:event_id/reservations" => [302, 404, 200, 404],
  "/host/events/:event_id/roster_imports/:id" => [302, 404, 200, 404]
}.freeze
#endregion

#region spec
RSpec.describe "GETで開くページのアクセス権", type: :request do
  ACCESS.each do |path, expected|
    it path do
      expect(statuses(path)).to eq expected
    end
  end

  it "表に書いていないページがない" do
    expect(app_paths - ACCESS.keys).to be_empty
  end
end
#endregion
