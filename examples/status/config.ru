# frozen_string_literal: true

# 募集ページの代わりに文字列を返す。wait を付けると、外部のAPIを待つ代わりに、指定した秒数だけ止める。
run(lambda do |env|
  sleep env["QUERY_STRING"][/wait=(\d+)/, 1].to_i
  [200, {}, ["流星群の観測会\n"]]
end)
