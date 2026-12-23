# frozen_string_literal: true

# 重ならない架空の名前を作る。末尾の2人だけ、ほかの人と同じ名前を別の書き方にする。
FAMILY = %w[伊藤 青木 森 佐藤 鈴木 高橋 田中 渡辺 山本 中村 小林 加藤 吉田 山田 松本 井上 木村 清水 斎藤 石井].freeze
GIVEN = %w[葵 光 翼 遥 薫 渚 晶 悠 真 望 歩 蓮 瑞希 千尋 陽向].freeze
def lab_names(count)
  names = GIVEN.flat_map { |given| FAMILY.map { |family| "#{family} #{given}" } }.first(count)
  names[-2], names[-1] = names[0].tr(" ", "　"), names[1].delete(" ")
  names
end
