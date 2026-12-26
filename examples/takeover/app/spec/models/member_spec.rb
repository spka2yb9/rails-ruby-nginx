RSpec.describe Member do
  it "名前がないと登録できない" do
    expect(Member.new(email: "aoi@example.test")).not_to be_valid
  end

  it "メールアドレスがないと登録できない" do
    expect(Member.new(name: "aoi")).not_to be_valid
  end

  it "同じメールアドレスは2回登録できない" do
    Member.create!(name: "aoi", email: "aoi@example.test")
    expect { Member.create!(name: "haru", email: "aoi@example.test") }.to raise_error ActiveRecord::RecordNotUnique
  end
end
