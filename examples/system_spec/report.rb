# 記録した時刻と、テストの出力をrecords.jsonにまとめる。所要時間と、一時ディレクトリのパスは除く。
require "json"
work = ARGV.fetch(0)
rows = File.readlines("#{work}/rows.jsonl").map { JSON.parse(_1) }
output = ->(app, kind) {
  text = File.read("#{work}/#{app}-#{kind}.txt")
  text.gsub(/^Finished in .*\n/, "").gsub(%r{/\S+?/(tmp/capybara/)\S+\.png}, '\1failures_….png').gsub(/ +$/, "").strip
}
middle = ->(values) { values.sort[values.size / 2] }
seconds = ->(way) { middle.(rows.select { _1["speed"] == "fast" && _1["way"] == way }.map { _1["milliseconds"] }) }
repeats = rows.reject { _1["way"] == "request" }.group_by { [_1["speed"], _1["way"]] }.map do |(speed, way), runs|
  {speed:, way:, runs: runs.map { _1.slice("server", "saved", "shown", "checked", "passed") },
   message: runs.filter_map { _1["message"] }.first&.strip}
end
connections = rows.filter_map { _1["same_connection"] }.uniq
apps = %w[before params script no_token no_token_default page_default].to_h do |app|
  [app, %w[requests system].to_h { |kind| [kind, output.(app, kind)] }.merge(
    console: File.read("#{work}/#{app}-console.txt").lines(chomp: true).map { _1.sub(%r{\Ahttp://[^/]+}, "") }
  )]
end
File.write(File.expand_path("records.json"), JSON.pretty_generate(
  repeats:, same_connection: connections, request_milliseconds: seconds.("request"), system_milliseconds: seconds.("text"), apps:
) << "\n")
puts "記録を書き出しました"
