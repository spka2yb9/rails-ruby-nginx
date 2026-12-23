# frozen_string_literal: true

# 募集ページの代わり。締め切りはリリースごとの設定から、地図の取得先は環境変数から読み込む。
release = File.basename(File.realpath(__dir__))
closes = File.read("#{__dir__}/closes").strip
run ->(_) do
  page = "変更の締め切り　#{closes}\n会場の地図　#{ENV.fetch("MAP_SERVICE_URL")}\n"
  [200, {"content-type" => "text/plain; charset=utf-8", "x-events-release" => release,
         "cache-control" => "public, max-age=60"}, [page]]
end
