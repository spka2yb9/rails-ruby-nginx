# frozen_string_literal: true

require "json"

# 途中に続くSSHKitのバックトレースには、記録したマシンのパスが入る。コマンドの出力と、エラーの要点だけを残す。
cases = %w[login none empty agent deploy_key linked].to_h do |name|
  lines = File.readlines("#{ARGV.fetch(0)}/#{name}.txt", chomp: true).map { |l| l.gsub(/git-ssh-\h+/, "git-ssh-events").sub("deploy@127.0.0.1", "deploy@web01") }.reject { |l| l.strip.empty? }
  aborted = lines.index("cap aborted!")
  [name, {
    exit: File.read("#{ARGV.fetch(0)}/#{name}.exit").to_i,
    output: lines.take_while { |l| !l.start_with?("#<Thread", "cap aborted!", "(Backtrace") },
    aborted: aborted && lines[aborted, 2],
    tasks: lines.grep(/\ATasks: TOP/).last
  }.compact]
end
agent = %w[agent_empty agent_added].to_h { |name| [name, File.read("#{ARGV.fetch(0)}/#{name}.txt").chomp.sub(/SHA256:\S+/, "SHA256:（省略）")] }
puts JSON.pretty_generate({cases:, agent:})
