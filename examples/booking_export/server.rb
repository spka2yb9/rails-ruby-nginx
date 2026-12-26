# frozen_string_literal: true

require "socket"

# 書き方ごとに新しいPumaを起動し、curlでリクエストを送る。
class Server
  attr_reader :pid, :port

  def initialize(way, env = {})
    @port = TCPServer.open("127.0.0.1", 0) { |s| s.addr[1] }
    @log, @jar, @out = %w[puma.log cookies body].map { |name| File.join(WORK, name) }
    @pid = launch({"WAY" => way, "WEB_CONCURRENCY" => "0", **env}, "bundle", "exec", "puma", "-e", "staging", "-t", "5:5",
                  "-b", "tcp://127.0.0.1:#{@port}", File.join(__dir__, "measure.ru"), log: @log)
    100.times { return if open?; sleep 0.1 }
    raise "Pumaが起動しませんでした\n#{File.read(@log)}"
  end

  def open?
    TCPSocket.new("127.0.0.1", port).close
    true
  rescue Errno::ECONNREFUSED
    false
  end

  def curl(path, *options, out: @out)
    text = IO.popen(["curl", "-s", "-o", out, "-b", @jar, "-c", @jar, "-w", "%{http_code} %{time_starttransfer} %{time_total}", *options, "http://127.0.0.1:#{port}#{path}"], &:read)
    status, first, last = text.split
    {status: status.to_i, first: first.to_f.round(2), last: last.to_f.round(2), exit: $?.exitstatus, lines: body.count("\n"), bytes: body.bytesize}
  end

  def body = File.binread(@out)

  def login(id) = check("ログイン", curl("/login", "-d", "email=member#{id}@example.test", "-d", "password=#{PASSWORD}")[:status], 204)

  # 物理メモリの使用量（MB）。VmHWM は、forget_peak の後の最大値。
  def memory(name) = (File.read("/proc/#{pid}/status")[/^#{name}:\s+(\d+)/, 1].to_i / 1024.0).round

  def forget_peak = File.write("/proc/#{pid}/clear_refs", "5")

  def stop = halt(pid)
end
