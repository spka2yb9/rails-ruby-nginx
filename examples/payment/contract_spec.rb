# frozen_string_literal: true

require_relative "app"
Minato.port = Integer(ENV.fetch("MINATO_PORT"))

#region contract
RSpec.shared_examples "ミナト決済のレスポンス" do
  let(:reference) { "contract-#{SecureRandom.uuid}" }
  let(:key) { SecureRandom.uuid }
  def charge(card) = minato.charge(amount: 500, reference:, card:, key:)

  it "支払いに成功すると、paid を返す" do
    expect(charge("card_ok")).to include("amount" => 500, "status" => "paid")
  end

  it "カードが拒否されると、failed を返す" do
    expect(charge("card_declined")).to include("status" => "failed")
  end

  it "同じキーなら1回だけ請求し、reference で検索できる" do
    id = charge("card_ok")["id"]
    expect(charge("card_ok")["id"]).to eq(id)
    expect(minato.find(reference)["id"]).to eq(id)
  end
end

RSpec.describe "スタブ" do
  let(:minato) { StubMinato.new }
  it_behaves_like "ミナト決済のレスポンス"
end

RSpec.describe "ミナト決済のテスト環境" do
  let(:minato) { Minato }
  it_behaves_like "ミナト決済のレスポンス"
end
#endregion
