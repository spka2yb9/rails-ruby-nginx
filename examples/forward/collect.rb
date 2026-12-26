# frozen_string_literal: true

work = ARGV.first
table = ->(file, keys) { File.readlines(file, chomp: true).map { |l| keys.zip(l.split("\t", -1)).to_h } }
# ログの行から、日時とプロセスの番号を取り除く。
trim = ->(line) { line.sub(%r{\A\d{4}/\d\d/\d\d [\d:]+ \[(\w+)\] \d+#\d+: (?:\*\d+ )?}, '[\1] ').strip }
turns = %w[both one none].to_h { |k| [k, File.readlines("turn.#{k}", chomp: true).map { |l| %w[to upstream status].zip(l.split(" | ")).to_h }] }
stopped = File.readlines("error.none", chomp: true).map(&trim).grep(/\A\[error\]/)
headers = File.readlines("headers.jsonl", chomp: true).map do |l|
  r = JSON.parse(l)
  r.merge("nginx" => r["nginx"].split(" | ").first)
end
# PIDは実行するたびに変わるので、出てきた順に教材用の値に置き換える。
reloads = File.readlines("reload.jsonl", chomp: true).map { |l| JSON.parse(l) }.group_by { |r| r["case"] }.map do |name, steps|
  pids = {}
  { case: name, steps: steps.map do |s|
    out = s["out"].gsub("#{work}/", "/etc/nginx/").gsub("/etc/nginx/logs/", "/var/log/nginx/")
    out = out.lines(chomp: true).map do |l|
      l = l.sub(/\A\s*(\d+) .*(?=nginx: worker)/) { "#{pids[$1] ||= 2101 + pids.size} " }
      trim.(l)
    end
    { cmd: s["cmd"], code: s["code"].to_i, out: out.reject { |l| l.empty? || l.include?("initgroups") }.uniq }
  end }
end
puts JSON.pretty_generate({ ruby: RUBY_VERSION, rails: "8.1.2", puma: "7.2.0", nginx: "1.30.6",
                            locations: table.("location.tsv", %w[keep host path status location]),
                            rewrites: table.("rewrite.tsv", %w[location target status path]), turns:, stopped:, headers:, reloads: })
