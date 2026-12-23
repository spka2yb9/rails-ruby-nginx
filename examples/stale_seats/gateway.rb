# frozen_string_literal: true

require "puma"
require "puma/server"
require "net/http"

# このプロセスのRailsをPumaで動かし、レスポンスをキャッシュするNginxを前に置く。
def with_nginx
  work = ENV.fetch("LAB_WORK")
  puma = Puma::Server.new(Rails.application, nil, log_writer: Puma::LogWriter.null)
  app = puma.add_tcp_listener("127.0.0.1", 0).addr[1]
  puma.run
  web = TCPServer.open("127.0.0.1", 0) { |s| s.addr[1] }
  File.write("#{work}/nginx.conf", File.read("#{__dir__}/shared.nginx.conf").gsub("LISTEN", "127.0.0.1:#{web}").gsub("APP", "127.0.0.1:#{app}"))
  nginx = spawn("#{work}/bin/ld-linux-x86-64.so.2", "--library-path", "#{work}/bin", "#{work}/bin/nginx",
                "-p", "#{work}/", "-c", "#{work}/nginx.conf", "-e", "#{work}/logs/error.log", "-g", "daemon off; master_process off;")
  50.times { TCPSocket.new("127.0.0.1", web).close; break } rescue (sleep 0.1; retry)
  yield Net::HTTP.new("127.0.0.1", web, nil)
ensure
  if nginx
    Process.kill(:TERM, nginx)
    Process.wait(nginx)
  end
  puma&.stop(true)
end
