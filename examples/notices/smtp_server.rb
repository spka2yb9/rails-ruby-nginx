# frozen_string_literal: true

require "socket"

# 実行記録を作るための小さなSMTPサーバー。指定したレスポンスを返し、通信の内容と受信したメールを保持する。
# answers は {"RCPT" => "550 …"} の形で指定する。:silent を指定すると、レスポンスを返さない。
class SmtpServer
  Mail_ = Struct.new(:from, :to, :data, :at)
  attr_reader :port, :talk, :inbox
  # delay はメールを受け付ける前、hold は受け付けた後に、レスポンスを遅らせる秒数。
  # rate を指定すると、1秒間に受け付ける数を超えたメールを454で拒否する。
  attr_accessor :answers, :delay, :hold, :rate

  def initialize(answers = {}, delay: 0)
    @answers, @delay, @hold, @talk, @inbox = answers, delay, 0, [], []
    @accepted, @lock = [], Mutex.new
    @server = TCPServer.new("127.0.0.1", 0)
    @port = @server.addr[1]
    @thread = Thread.new { loop { Thread.new(@server.accept) { |s| serve(s) } } }
    @thread.report_on_exception = false
  end

  def reset(answers = {}) = (@answers, @talk, @inbox = answers, [], [])

  def close
    @server.close
    @thread.kill
  end

  private

  def serve(socket)
    say(socket, "CONNECT", "220 mail.example.test ESMTP")
    mail = Mail_.new(nil, [], nil)
    while (line = socket.gets("\r\n"))
      line.chomp!
      @talk << ["app", line]
      case verb = line[/\A\w+/].upcase
      when "MAIL" then mail.from = line[/<(.*?)>/, 1]
      when "RCPT" then mail.to << line[/<(.*?)>/, 1] unless @answers["RCPT"]
      end
      say(socket, verb, {"EHLO" => "250 mail.example.test", "DATA" => "354 End data with .", "QUIT" => "221 Bye"}.fetch(verb, "250 OK"))
      if verb == "DATA"
        mail.data = +""
        while (part = socket.gets("\r\n")) && part != ".\r\n"
          mail.data << part.delete_prefix(".")
        end
        @talk << ["app", "（本文）"] << ["app", "."]
        sleep @delay
        next say(socket, ".", "454 Throttling failure: Maximum sending rate exceeded") if @rate && full?
        mail.at = Process.clock_gettime(Process::CLOCK_MONOTONIC)
        @inbox << mail
        sleep @hold
        say(socket, ".", "250 OK queued as #{@inbox.size}")
      end
      break if verb == "QUIT"
    end
  rescue Errno::EPIPE, Errno::ECONNRESET, IOError
    nil
  ensure
    socket.close
  end

  def full?
    @lock.synchronize do
      now = Process.clock_gettime(Process::CLOCK_MONOTONIC)
      @accepted.reject! { |at| at <= now - 1 }
      next true if @accepted.size >= @rate
      @accepted << now
      false
    end
  end

  def say(socket, verb, text)
    text = @answers.fetch(verb, text)
    return @talk << ["server", nil] if text == :silent
    @talk << ["server", text]
    socket.write(text + "\r\n")
  end
end
