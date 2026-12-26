# curl で受け取った、同じ予約のレスポンスを検査する。
# テストの中ではPOSTを送信しない。
RSpec.describe "v2で受け付けた予約" do
  def status(id)
    File.open("#{id}.headers") { |file| Integer(file.readline.split[1]) }
  end

  it "予約が1件増え、予約番号2の完了画面にリダイレクトする" do
    expect(status("save")).to eq(303)
    expect(File.read("save.headers")).to include("/reservations/2")
    added = File.readlines("saved.rows").size - File.readlines("original.rows").size
    expect(added).to eq(1)
  end

  it "予約番号2の完了画面を表示できる" do
    id = ENV.fetch("LAB_RECEIPT")
    expect(status(id)).to eq(200)
    expect(File.read("#{id}.body")).to include("受付番号 2")
  end
end
