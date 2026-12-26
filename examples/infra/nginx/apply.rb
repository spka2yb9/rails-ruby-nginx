# frozen_string_literal: true

# apply.rb <リポジトリの設定ファイル>　app01〜app03のNginxの設定を、リポジトリのファイルと同じ内容にそろえる。
# 記録ではSSHの代わりに docker exec で、サーバーの代わりのコンテナに接続する。CONTAINER は、コンテナの名前の先頭の部分。
require "open3"

PATH = "/etc/nginx/conf.d/events.conf"

Server = Struct.new(:name) do
  def run(command, input = nil)
    Open3.capture2e("docker", "exec", "-i", "#{ENV.fetch("CONTAINER")}-#{name}", "sh", "-c", command, stdin_data: input)
  end

  def read = run("cat #{PATH}").first
  def write(text) = run("cat > #{PATH}", text)
  def valid? = run("nginx -t").last.success?
  def reload = run("nginx -s reload")
end

#region apply
wanted = File.read(ARGV.fetch(0))

%w[app01 app02 app03].each do |name|
  server = Server.new(name)
  current = server.read
  next puts("#{name} ok") if current == wanted

  server.write(wanted)
  if server.valid?
    server.reload
    puts "#{name} changed"
  else
    server.write(current)
    puts "#{name} failed"
    break
  end
end
#endregion
