# frozen_string_literal: true

run lambda { |env|
  sleep 1 if env["PATH_INFO"] == "/slow"
  [200, {"content-type" => "text/plain; charset=utf-8"}, ["流星群の観測会"]]
}
