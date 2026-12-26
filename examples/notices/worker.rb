# frozen_string_literal: true

require "sidekiq/api"
require "tempfile"

# Sidekiqを別のプロセスで起動する。stop は、実行中のジョブが終わるのを待ってから戻る。
class Worker
  attr_reader :pid

  def initialize(file, smtp_port:, env: {}, queues: %w[mailers default], timeout: 25, threads: 5)
    @log = Tempfile.new("sidekiq")
    running = Sidekiq::ProcessSet.new.size
    @pid = spawn({"SMTP_PORT" => smtp_port.to_s, **env}, "bundle", "exec", "sidekiq", "-r", file, "-c", threads.to_s, "-t", timeout.to_s, *queues.flat_map { |q| ["-q", q] },
                 out: @log.path, err: @log.path)
    Worker.wait_until("Sidekiqの起動") { Sidekiq::ProcessSet.new.size > running || exited? }
    raise "Sidekiqが起動しませんでした\n#{log}" if exited?
  end

  def log = File.read(@log.path)

  # キューが空になるまで待ち、実行中のジョブが終わってから停止する。
  def drain
    Worker.wait_until("キューが空になる") { Sidekiq::Queue.all.sum(&:size).zero? || exited? }
    stop
  end

  def stop
    Process.kill(:TERM, @pid) unless exited?
    _, @status = Process.wait2(@pid) unless @status
    Sidekiq.redis { |r| r.del("processes") }
  end

  def self.wait_until(label, limit: 40)
    (limit * 10).times { return if yield; sleep 0.1 }
    raise "タイムアウト　#{label}"
  end

  def exited?
    return true if @status
    _, status = Process.wait2(@pid, Process::WNOHANG)
    @status = status
    !status.nil?
  end
end
