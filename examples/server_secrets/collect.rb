# frozen_string_literal: true

# 仮想マシンが残したファイルを1つのJSONにまとめ、値を伏せたまま確認できることを調べる。
require "json"
out, aws = ARGV
read = ->(name) { File.read("#{out}/#{name}").strip }
scenes = %w[started changed phased offline restarted rebooted blocked recovered].to_h do |name|
  [name, JSON.parse(read["#{name}.json"]).slice("manager", "file", "puma", "active")]
end
abort "ハッシュが違う" unless read["hash"] == read["hash.expected"].lines.last.strip
abort "cronか Parameter Store の結果が違う" unless [read["cron"], read["parameters"]] == %w[after same]
puts JSON.pretty_generate(
  aws_cli: aws, scenes:, mode: read["mode"], filesystem: read["filesystem"],
  quote: {status: read["quote.status"].to_i, file: read["quote.file"], message: read["quote.log"].lines.last.strip},
  user_manager: read["who"], unlimited_log: read["unlimited.log"],
  seconds: %w[offline unlimited restarted recovered].to_h { |name| [name, read["#{name}.seconds"].to_f] },
  offline_log: read["offline.log"].lines.last.to_s.strip.sub(%r{http://[\d.]+:5000}, "https://secretsmanager.ap-northeast-1.amazonaws.com"),
  blocked_log: read["blocked.log"].lines.map(&:strip).grep_v(/Consumed/).first(6).map { |line| line.sub(%r{http://[\d.]+:5000}, "https://secretsmanager.ap-northeast-1.amazonaws.com") }
)
