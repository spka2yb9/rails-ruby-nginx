# frozen_string_literal: true

# 仮想マシンの中で取った記録から、教材で使う値だけを取り出して1つのJSONにまとめる。
# 使い方　ruby collect.rb <結果のディレクトリ>
require "json"

dir = ARGV[0]
read = ->(name) { File.readlines(File.join(dir, name), chomp: true) }
# 最後の行は、コマンドの終了コード
ran = ->(name) { *lines, code = read.(name); {lines:, code: code[/\d+/].to_i} }
key = ->(line) { line.match(/(SHA256:\S+) (\S+) \(/).captures.then { |print, name| [name, print] } }

owner, mode = read.("first_boot").first.split
scenes = %w[now_app03 now_app01 applied root_owner group_writable all_writable].to_h do |name|
  people = %w[kato matsumoto ishii github-actions].to_h { |person| [person, ran.("#{name}.#{person}")] }
  [name, {people:, log: read.("#{name}.log").grep(/\AAccepted|\AAuthentication refused|\ACould not open/)}]
end
sudo = %w[sudo_none sudo_one sudo_typo sudo_all].to_h do |name|
  [name.delete_prefix("sudo_"), {list: ran.("#{name}.list"), restart: ran.("#{name}.restart"), stop: ran.("#{name}.stop"), nginx: read.("#{name}.nginx").first}]
end
puts JSON.pretty_generate({
  versions: read.("versions"),
  first_boot: {owner:, mode:, keys: read.("first_boot").drop(1).to_h(&key), nginx: read.("first_boot_nginx").map(&:strip), ubuntu: read.("ubuntu_sudo").reject(&:empty?)},
  keys: read.("fingerprints").to_h(&key),
  fingerprints: read.("fingerprints"),
  scenes:, session: ran.("session"), forced: ran.("forced"), sudo:,
  check: {right: ran.("deploy_sudo.check"), typo: ran.("deploy_sudo_typo.check")}
}).gsub("/lab/", "")
