# frozen_string_literal: true

# リクエストIDは実行するたびに変わるので、決まった短い値に置き換える。
PATHS = { "show" => "GET /events/12", "asset" => "GET /assets/guide.txt", "missing" => "GET /events/99",
          "create" => "POST /events/12/reservations" }.freeze
NAMES = { "show" => %w[5f3a91c2 e07b25d4], "asset" => %w[8be04d17 8be04d17], "missing" => %w[c27790ae 41d8a6f9],
          "create" => %w[1d64ef03 b3925c70] }.freeze
modes = %w[pass none].map do |mode|
  # 先頭の日時と接続元は、実習に表示しないので取り除く。
  nginx = File.readlines("#{mode}/access.log", chomp: true).map { |l| l.split(" ", 3).last }
  rails = File.readlines("#{mode}/rails.log", chomp: true).reject { |l| l.empty? || l.match?(/Parameters:/) }
  mysql = File.readlines("#{mode}/slow.log", chomp: true).grep(/\A(?:SELECT.* FROM|INSERT INTO) `(?:events|reservations)`/)
  ids = {}
  PATHS.each do |key, path|
    ids[nginx.find { |l| l[33..].start_with?("#{path} ") }[/\A\h{32}/]] = NAMES[key][0]
    line = rails.find { |l| l.include?(%(Started #{path.sub(' ', ' "')}")) }
    ids[line[/\[([\w-]+)\]/, 1]] = NAMES[key][mode == "pass" ? 0 : 1] if line
  end
  tidy = lambda do |line|
    ids.each { |long, short| line = line.gsub(long, short) }
    abort "置き換えていないIDが残っています　#{line}" if line.match?(/\h{32}|\h{8}-\h{4}/)
    line.sub(/ for 127\.0\.0\.1 at .*/, "").sub(/ - \/.*/, "").sub(/ \((?:Views|ActiveRecord).*/, "")
  end
  heads = PATHS.keys.to_h { |k| [k, tidy.(File.read("#{mode}/#{k}.head")[/^x-request-id: (\S+)/i, 1].to_s)] }
  { mode:, heads:, nginx: nginx.map(&tidy), rails: rails.map(&tidy), mysql: mysql.map(&tidy) }
end
times = File.readlines("measured", chomp: true).map do |line|
  name, *pairs = line.split
  { name:, **pairs.to_h { |p| k, v = p.split("="); [k.to_sym, %w[status size].include?(k) ? v.to_i : (v.to_f * 1000).round(1)] } }
end
times = times.group_by { |t| t[:name] }.map { |_, all| all.min_by { |t| t[:total] } }
puts JSON.pretty_generate({ ruby: RUBY_VERSION, rails: "8.1.2", puma: "7.2.0", nginx: "1.30.6", curl: `curl --version`[/[\d.]+/],
                            body: File.read("pass/show.body"), modes:, times: })
