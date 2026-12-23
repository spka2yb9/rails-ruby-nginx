require "socket"

# テストの間だけ起動する、メールを受信するだけのSMTPサーバー。
class TestMailServer
  attr_reader :letters

  def self.start = new
  def port = @server.addr[1].to_s

  def initialize
    @letters = []
    @server = TCPServer.new("127.0.0.1", 0)
    Thread.new { loop { Thread.new(@server.accept) { |io| talk(io) } } }
  end

  private

  def talk(io)
    io.write("220 mail.example.test\r\n")
    letter = nil
    while (line = io.gets)
      if letter
        next letter << line unless line == ".\r\n"
        @letters << letter.join.force_encoding("UTF-8").gsub("\r\n", "\n").strip
        letter = nil
        io.write("250 OK\r\n")
      elsif line.start_with?("DATA")
        letter = []
        io.write("354 go\r\n")
      else
        io.write(line.start_with?("QUIT") ? "221 bye\r\n" : "250 OK\r\n")
      end
    end
  end
end
