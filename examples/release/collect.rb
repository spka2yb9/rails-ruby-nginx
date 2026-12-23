require "json"

# レスポンスのうち、確認した項目だけを残す。Cookie、トークン、環境変数は保存しない。
def marked(file, pattern)
  File.read(file)[pattern] || abort("出力に見つかりませんでした　#{file} #{pattern}")
end

def response(id, code, version, body = nil)
  headers = "#{id}.headers"
  result = { status: marked(headers, /^HTTP\/1\.1 #{code} [A-Za-z ]+/) }
  if version
    marked(headers, /^x-events-release: #{version}\r?$/i)
    result[:version] = version
  end
  result[:body] = marked("#{id}.body", body) if body
  if code == 303
    result[:location] = marked(headers, %r{/reservations/2\b})
  end
  if %w[save receipt failed recovered].include?(id)
    result[:log] = marked("events/shared/log/staging.log", /^\[#{id}\] Completed #{code} [A-Za-z ]+ in \d+ms/)
    result[:ms] = (Float(File.read("#{id}.time")) * 1000).round(1)
  end
  result
end

def rows(file)
  File.readlines(file, chomp: true).map { |line| line.split("\t").map { |value| Integer(value) } }
end

steps = File.readlines("steps", chomp: true)
abort("タスクの記録に想定外の値が含まれています") unless steps.all? do |line|
  line.match?(%r{\A(?:deploy:(?:check|updating|reverting|publishing|finished)|events:prepare) (?:v[12]|-) (?:shared/log|-) (?:v[12]|-)\z})
end
abort("currentの切り替わる順番が想定と違います") unless steps.grep(/^deploy:publishing /).map { |step| step.split.last } == %w[v1 v2 v1]
abort("予約の行が想定と違います") unless rows("original.rows") == [[1, 7]] && rows("saved.rows") == [[1, 7], [2, 7]]

puts JSON.pretty_generate({
  capistrano: Gem::Specification.find_by_name("capistrano", "3.20.0").version.to_s,
  steps:,
  firstDir: marked("initial.path", /\d{14}$/), secondDir: marked("second.path", /\d{14}$/),
  wrongCwd: marked("wrong-cwd", %r{Could not locate Gemfile or \.bundle/ directory}),
  passed: marked("success.spec", /2 examples, 0 failures/),
  rejected: marked("failure.spec", /2 examples, 1 failure/),
  asset: marked("logs/access.log", %r{^GET /assets/events-[\da-f]+\.css 200 upstream=- upstream_status=-$}),
  before: response("before", 502, nil),
  first: response("first", 200, "v1", /天体観測会/),
  stale: response("stale", 200, "v1", /天体観測会/),
  second: response("second", 200, "v2", /天体観測会/),
  save: response("save", 303, "v2"),
  receipt: response("receipt", 200, "v2", /受付番号 2/),
  missing: response("missing", 200, "v2", /天体観測会/),
  failed: response("failed", 500, nil),
  detail: marked("events/shared/log/staging.log", /key not found: "RECEIPT_LABEL"/),
  pending: response("pending", 502, nil),
  back: response("back", 200, "v1", /天体観測会/),
  recovered: response("recovered", 200, "v1", /予約番号 2/),
  restoredEvent: marked("restored.event", /天体観測会/),
  original: rows("original.rows"), restored: rows("restored.rows"),
  saved: rows("saved.rows"), recoveredRows: rows("recovered.rows")
})
