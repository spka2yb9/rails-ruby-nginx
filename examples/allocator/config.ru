# frozen_string_literal: true

require "json"

# 名簿をJSONで返す処理の代わり。備考の長さは行ごとに違い、一部の文字列はリクエストの後もキャッシュに残る。
CACHE = Array.new(4000)
run(lambda do |env|
  random = Random.new(env["PATH_INFO"].delete_prefix("/").to_i)
  rows = Array.new(50 + random.rand(400)) do |i|
    {id: i, name: "参加者#{i}", note: "x" * random.rand(random.rand(20).zero? ? 20_000 : 900)}
  end
  8.times { CACHE[random.rand(CACHE.size)] = "k" * (700 + random.rand(3000)) }
  [200, {"content-type" => "application/json"}, [rows.map { |row| JSON.generate(row) }.join("\n")]]
end)
