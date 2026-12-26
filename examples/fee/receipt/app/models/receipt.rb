Receipt = Data.define(:yen, :early, :camera) do
  def text
    title = '写真教室'
    title << '（早期申し込み）' if early
    rental = '（カメラのレンタルを含む）' if camera
    "#{title} #{yen}円"
  end
end
