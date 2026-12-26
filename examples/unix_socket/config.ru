# frozen_string_literal: true

# 募集ページの代わりに文字列を返す。wait を付けると、時間のかかる集計の代わりに、指定した秒数だけ止める。
run(lambda do |env|
  sleep env["QUERY_STRING"][/wait=(\d+)/, 1].to_i
  [200, {"content-type" => "text/plain; charset=utf-8"}, ["流星群の観測会"]]
end)
