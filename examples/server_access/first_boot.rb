# frozen_string_literal: true

# 画面に載せるユーザーデータの（…の内容）を実際のファイルに置き換え、記録用のコマンドを足して、仮想マシンに渡すユーザーデータを作る。
# 使い方　ruby first_boot.rb <user_data.yaml> <events.conf> <deploy_keys> <記録用のユーザーデータ>
require "yaml"

shown, nginx, keys, lab = ARGV.map { |path| File.read(path) }
data = YAML.safe_load(shown)
data["write_files"][0]["content"] = nginx
data["users"][1]["ssh_authorized_keys"] = keys.lines(chomp: true)
data["runcmd"].concat(YAML.safe_load(lab)["runcmd"])
puts "#cloud-config", data.to_yaml.delete_prefix("---\n")
