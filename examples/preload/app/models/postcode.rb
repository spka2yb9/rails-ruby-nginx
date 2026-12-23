# frozen_string_literal: true

Loads.note("postcode.rb")
# 起動中にメモリに読み込む、架空の住所の一覧
class Postcode
  ALL = Array.new(300_000) { |i| +"#{100_0000 + i} 架空の住所 #{i} 丁目と番地" }
end
