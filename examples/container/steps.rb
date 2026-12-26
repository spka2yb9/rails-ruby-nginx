# frozen_string_literal: true

# steps.rb <docker build --progress=plain のログ> <Dockerfile>　Dockerfileの行ごとに、キャッシュを使ったかと、かかった秒数を取り出す。
require "json"
log, dockerfile = ARGV.map { File.read(it) }
numbers = log.scan(/^#(\d+) \[[^\]]*\] (.+)$/).to_h { |number, line| [line.squeeze(" "), number] }
stage = nil
steps = dockerfile.gsub(/\\\n\s*/, "").lines(chomp: true).filter_map do |line|
  stage = line[/ AS (\w+)/, 1] || (stage && "final") if line.start_with?("FROM")
  next unless line.match?(/\A(WORKDIR|RUN|COPY) /)
  number = numbers.fetch(line)
  {stage: stage, line: line[0, 60], cached: log.match?(/^##{number} CACHED$/), seconds: log[/^##{number} DONE ([\d.]+)s$/, 1].to_f}
end
puts JSON.generate(steps)
