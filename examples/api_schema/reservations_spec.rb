# frozen_string_literal: true

#region spec
RSpec.describe "予約API", type: :request do
  def apply
    post "/api/v1/events/7/reservations",
         params: {reservation: {email: "mori@example.test", name: "森"}},
         headers: {"Authorization" => "Bearer #{token}"}, as: :json
  end

  it "予約を登録する" do
    apply
    assert_response_schema_confirm(201)
  end

  it "満席なら409を返す" do
    event.update!(capacity: 1)
    apply
    assert_response_schema_confirm(409)
  end

  it "受付を停止していれば409を返す" do
    event.update!(paused: true)
    apply
    assert_response_schema_confirm(409)
  end
end
#endregion
