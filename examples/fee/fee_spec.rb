# frozen_string_literal: true

# 直す前と後のコードを同じテストで調べる。読み込むファイルは rspec の -r で指定する。
#region spec
RSpec.describe "写真教室の受講料" do
  # 種類、早期申し込み、カメラのレンタル、金額
  [
    ["general", false, false, 2000],
    ["general", true,  false, 1800],
    ["general", false, true,  2500],
    ["general", true,  true,  2300],
    ["student", false, false, 1000],
    ["student", true,  false, 900],
    ["student", false, true,  1500],
    ["student", true,  true,  1400],
    ["child",   false, false, 0],
    ["child",   true,  false, 0],
    ["child",   false, true,  500],
    ["child",   true,  true,  500]
  ].each do |kind, early, camera, yen|
    it "#{kind}、早期 #{early}、レンタル #{camera} なら#{yen}円" do
      expect(fee(kind, early:, camera:)).to eq yen
    end
  end
end
#endregion
